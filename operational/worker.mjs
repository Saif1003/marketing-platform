import { PlacementRejected } from './kd1s.mjs';
import { providerCatalog } from './service-pricing.mjs';
import { randomUUID } from 'node:crypto';
import { audit, lockUser, one, postMovement, requestGeo, rows, transaction } from './repository.mjs';
import { MAX_UNITS, roundRatio, toUnits, formatMoney } from './rules.mjs';

const syncDelay = 180_000;
const monitorDelay = 1_800_000;

export function createWorker(pool, integrations, { notify, report=()=>{}, active = true, dispatchMs = 5000, syncMs = syncDelay, balanceMs = monitorDelay } = {}) {
  async function claim(dispatch) {
    const lease = randomUUID();
    const side = dispatch ? 'IS NULL' : 'IS NOT NULL';
    return rows(pool, `WITH due AS (
      SELECT j.order_id FROM order_jobs j JOIN orders o ON o.id=j.order_id JOIN providers p ON p.id=o.provider_id
      WHERE j.run_at<=now() AND o.provider_order_id ${side} ${dispatch ? "AND p.status='ACTIVE'" : ''}
      ORDER BY j.run_at,j.order_id LIMIT ${dispatch ? 50 : 100} FOR UPDATE OF j SKIP LOCKED
    ), claimed AS (
      UPDATE order_jobs j SET lease=$1,run_at=now()+interval '2 minutes' FROM due d WHERE d.order_id=j.order_id RETURNING j.*
    ) SELECT o.*,s.code AS service,p.code AS provider_code,c.lease,c.attempts FROM claimed c JOIN orders o ON o.id=c.order_id
      JOIN services s ON s.id=o.service_id JOIN providers p ON p.id=o.provider_id`, [lease]);
  }

  async function retry(job, delay) {
    await pool.query(`UPDATE order_jobs SET attempts=attempts+1,lease=NULL,run_at=now()+$3::int*interval '1 millisecond'
      WHERE order_id=$1 AND lease=$2`, [job.id,job.lease,delay]);
  }

  async function withJob(job, action) {
    return transaction(pool, async db => {
      if (!await one(db,'SELECT 1 FROM order_jobs WHERE order_id=$1 AND lease=$2 FOR UPDATE',[job.id,job.lease])) return;
      return action(db);
    });
  }

  async function dispatch(job) {
    const provider = integrations.providers.get(job.provider_code);
    try {
      if (provider?.singleAttempt) {
        // The provider has no idempotency key. Persist the fence before starting the POST.
        const armed=await withJob(job,async db=>{
          await db.query("UPDATE order_jobs SET run_at='infinity' WHERE order_id=$1",[job.id]);
          await db.query("UPDATE orders SET error_message='PROVIDER_CONFIRMATION_PENDING' WHERE id=$1",[job.id]);
          return true;
        });
        if (!armed) return;
      }
      const result = await provider.submit({ ...job,id:job.public_id,target:job.link });
      const receipt = typeof result.id === 'number' && Number.isSafeInteger(result.id) ? String(result.id) : result.id;
      if (typeof receipt !== 'string' || !/^[\w-]{1,180}$/.test(receipt)) throw new Error('Invalid execution reference.');
      await withJob(job,async db => {
        await db.query(`UPDATE orders SET status=$3,provider_order_id=$2,error_message=NULL,updated_at=now() WHERE id=$1`,[job.id,receipt,provider.singleAttempt ? 'PENDING' : 'PROCESSING']);
        await db.query(`UPDATE order_jobs SET run_at=now(),attempts=0,lease=NULL WHERE order_id=$1`,[job.id]);
      });
    } catch (error) {
      report('worker.dispatch',error);
      if (provider?.singleAttempt) {
        if (error instanceof PlacementRejected) await update(job,{status:'CANCELLED',error:'KD1S: '+error.message});
        else await withJob(job,async db=>{
          await audit(db,'PROVIDER_CONFIRMATION_REQUIRED','order',job.id,requestGeo(job));
        });
        return;
      }
      await retry(job,Math.min(300000,dispatchMs*2**Math.min(job.attempts+1,8)));
    }
  }

  async function update(job, result) {
    const status = String(result.status ?? '').toUpperCase().replace('CANCELED','CANCELLED');
    const terminal = ['COMPLETED','PARTIAL','CANCELLED','REFUNDED','FAIL'].includes(status);
    if (!terminal && !['PENDING','PROCESSING','IN_PROGRESS'].includes(status)) throw new Error('Invalid provider status.');
    const delivered = status === 'COMPLETED' ? job.quantity : terminal ? result.delivered ?? (status === 'PARTIAL' && Number.isSafeInteger(result.remains) ? job.quantity-result.remains : status==='PARTIAL' ? -1 : 0) : null;
    if (terminal && (!Number.isSafeInteger(delivered) || delivered < 0 || delivered > job.quantity)) {
      throw new Error('Invalid provider delivery count.');
    }
    const start = Number.isSafeInteger(result.start_count) && result.start_count >= 0 && result.start_count <= 2147483647 ? result.start_count : null;
    await withJob(job,async db => {
      if (!terminal) {
        await db.query(`UPDATE orders SET status=$2,start_count=COALESCE($3,start_count),remains=COALESCE($4,remains),updated_at=now() WHERE id=$1`,[job.id,status,start,Number.isSafeInteger(result.remains) && result.remains>=0 && result.remains<=job.quantity ? result.remains : null]);
        await db.query(`UPDATE order_jobs SET run_at=now()+$2::int*interval '1 millisecond',attempts=0,lease=NULL WHERE order_id=$1`,[job.id,Math.max(0,syncMs-1000)]);
        return;
      }
      const { charge } = await one(db,'SELECT charge FROM orders WHERE id=$1 FOR UPDATE',[job.id]);
      const paid = toUnits(charge);
      const invalidTarget=['FAIL','CANCELLED'].includes(status) && ['INVALID_TARGET','PRIVATE_TARGET'].includes(result.reason_code) ? result.reason_code : null;
      const refund = invalidTarget ? 0n : paid - roundRatio(paid*BigInt(delivered), BigInt(job.quantity));
      if (refund > 0n) {
        const user = await lockUser(db,job.user_id);
        if (toUnits(user.balance)+refund > MAX_UNITS) throw new Error('Refund would exceed the wallet range.');
        await postMovement(db,user,refund,'REFUND',job.id,requestGeo(job));
      }
      await db.query(`UPDATE orders SET status=$2,start_count=COALESCE($3,start_count),remains=$4,refunded=$5,error_message=$6,finished_at=now(),updated_at=now() WHERE id=$1`,
        [job.id,status,start,job.quantity-delivered,formatMoney(refund),result.error ?? invalidTarget]);
      await audit(db,`ORDER_${status}`,'order',job.id,requestGeo(job),{ delivered,reason:invalidTarget });
      await db.query('DELETE FROM order_jobs WHERE order_id=$1',[job.id]);
    });
  }

  async function runDispatch() {
    const jobs = await claim(true);
    for (let i=0;i<jobs.length;i+=10) await Promise.all(jobs.slice(i,i+10).map(dispatch));
  }

  async function runSync() {
    const batches = new Map();
    for (const job of await claim(false)) {
      if (!batches.has(job.provider_code)) batches.set(job.provider_code,[]);
      batches.get(job.provider_code).push(job);
    }
    await Promise.all([...batches].map(async ([code,jobs]) => {
      let results;
      try {
        const result = await integrations.providers.get(code).statuses(jobs.map(job => job.provider_order_id));
        results = new Map(result.orders.map(order => [String(order.id),order]));
      } catch (error) { report('worker.status-batch',error); results = new Map(); }
      await Promise.all(jobs.map(async job => {
        try { await update(job,results.get(job.provider_order_id)); }
        catch (error) { if (results.has(job.provider_order_id)) report('worker.settlement',error); await retry(job,syncMs); }
      }));
    }));
  }

  async function monitorBalances() {
    const providers = await rows(pool,"SELECT * FROM providers WHERE status='ACTIVE' ORDER BY id");
    for (const provider of providers) {
      try {
        const result = await integrations.providers.get(provider.code).balance();
        if (result.currency !== provider.currency) throw new Error('Unexpected provider currency.');
        const balance = toUnits(result.balance);
        if (balance < 0n) throw new Error('Invalid provider balance.');
        await transaction(pool,async db => {
          const current = await one(db,'SELECT * FROM providers WHERE id=$1 FOR UPDATE',[provider.id]);
          if (current.status !== 'ACTIVE') return;
          if (result.currency !== current.currency) return;
          const low = balance < toUnits(current.low_balance_threshold);
          let alerted = low && current.low_balance_alerted;
          if (low && !alerted && notify) {
            try { await notify({ name:current.name,balance:formatMoney(balance),currency:result.currency }); alerted = true; }
            catch (error) { report('worker.provider-alert',error); }
          }
          await db.query('UPDATE providers SET balance=$2,last_balance_check=now(),low_balance_alerted=$3 WHERE id=$1',[provider.id,formatMoney(balance),alerted]);
        });
      } catch (error) { report('worker.provider-balance',error); }
    }
  }

  const catalogs=providerCatalog(pool,integrations);
  async function syncCatalogs() {
    for (const provider of await rows(pool,"SELECT id FROM providers WHERE status='ACTIVE' ORDER BY id")) {
      try { await catalogs.sync(provider.id); } catch(error) { report('worker.catalog',error); }
    }
  }
  const expireDiscounts=()=>pool.query(`UPDATE services SET is_discounted=false,discount_percentage=NULL,fixed_sale_price=NULL,discount_ends_at=NULL
    WHERE is_discounted AND discount_ends_at<=clock_timestamp()`);
  const timers = [];
  const running = new Set();
  if (active) for (const [work, interval] of [[runDispatch,dispatchMs],[runSync,syncMs],[monitorBalances,balanceMs],[syncCatalogs,21600000],[expireDiscounts,60000]]) {
    let pending;
    const tick = () => {
      if (pending) return;
      pending = work().catch(error => report('worker.cycle',error)).finally(() => { running.delete(pending); pending = null; });
      running.add(pending);
    };
    timers.push(setInterval(tick,interval));
    tick();
  }
  return { runDispatch,runSync,syncCatalogs,expireDiscounts,monitorBalances, async stop() { timers.forEach(clearInterval); await Promise.allSettled(running); } };
}
