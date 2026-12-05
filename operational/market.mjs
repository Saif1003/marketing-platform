import { effectiveRate } from './service-pricing.mjs';
import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { audit, lockUser, one, postMovement, requestGeo, rows, transaction } from './repository.mjs';
import { cents, formatMoney, MAX_UNITS, proofUrl, publicTarget, requireRule, roundRatio, toUnits, uuid } from './rules.mjs';

const fields = `o.*,s.code AS service, EXISTS(SELECT 1 FROM reviews WHERE order_id=o.id) AS reviewed`;
const activeStatuses = ['PENDING','PROCESSING','IN_PROGRESS'];
const orderStatus = { PENDING: 'pending', PROCESSING: 'in_progress', IN_PROGRESS: 'in_progress', COMPLETED: 'completed', PARTIAL: 'partial', CANCELLED: 'canceled', REFUNDED: 'refunded', FAIL: 'canceled' };
const millis = value => value ? new Date(value).getTime() : null;
const orderView = row => ({ id: row.public_id, service: row.service, target: row.link, quantity: row.quantity, cost: cents(row.charge),
  trial: row.trial, status: orderStatus[row.status], created: millis(row.created_at), delivered: activeStatuses.includes(row.status) ? null : row.quantity-row.remains,
  refunded: cents(row.refunded), finished: millis(row.finished_at), reviewed: row.reviewed, failureReason: row.error_message });

export function createMarket(pool, integrations,{ minimumDepositCents=500 }={}) {
  async function fetchOrder(db, userId, publicId) {
    const item = await one(db, `SELECT ${fields} FROM orders o JOIN services s ON s.id=o.service_id WHERE o.user_id=$1 AND o.public_id=$2`, [userId, publicId]);
    requireRule(item, 404, 'order_missing');
    return item;
  }

  async function catalog() {
    const list = await rows(pool, `SELECT s.*,${effectiveRate} AS effective FROM services s JOIN providers p ON p.id=s.provider_id WHERE s.status='ACTIVE' AND s.provider_available AND p.status='ACTIVE' ORDER BY s.id`);
    return list.map(s => ({ id: s.code, icon: s.icon, group: s.category_name, ar: s.name_ar, en: s.service_name, price: cents(s.effective)/1000,
      service_id:s.id,name:s.service_name,category:s.category_name,currency:'USD',original_price_per_1000:Number(s.original_price),
      current_price_per_1000:Number(s.effective),is_discounted:Number(s.effective)<Number(s.original_price),discount_ends_at:s.discount_ends_at,
      discount_percentage:Number(s.effective)<Number(s.original_price) ? (s.fixed_sale_price===null ? Number(s.discount_percentage) : Number(roundRatio((toUnits(s.original_price)-toUnits(s.effective))*10000n,toUnits(s.original_price)))/100) : 0,
      ratePer1000: cents(s.effective), pricingUnit: s.pricing_unit, min: s.min_quantity, max: s.max_quantity, trial: s.trial, precise: true }));
  }

  async function place(userId, data, key, geo) {
    requireRule(typeof data.service === 'string' && data.service.length <= 80 && (data.trial === undefined || typeof data.trial === 'boolean'), 400, 'service_invalid');
    requireRule(key === undefined || (typeof key === 'string' && /^[\w-]{8,100}$/.test(key)), 400, 'idempotency_invalid');
    const trial = data.trial === true;
    requireRule((trial && data.quantity === undefined) || (Number.isSafeInteger(data.quantity) && data.quantity > 0 && data.quantity <= 2147483647), 400, 'quantity_invalid');
    return transaction(pool, async db => {
      const user = await lockUser(db, userId);
      requireRule(user?.status === 'ACTIVE', 401, 'unauthorized');
      const service = await one(db, `SELECT s.*,p.status AS provider_status FROM services s LEFT JOIN providers p ON p.id=s.provider_id WHERE s.code=$1`, [data.service]);
      requireRule(service, 400, 'service_invalid');
      const target = publicTarget(data.target, service.category_name);
      if (key) {
        const prior = await one(db, `SELECT ${fields} FROM orders o JOIN services s ON s.id=o.service_id WHERE o.user_id=$1 AND o.request_key=$2`, [user.id, key]);
        if (prior) {
          requireRule(prior.service === data.service && prior.link === target && (trial || prior.quantity === data.quantity) && prior.trial === trial, 409, 'idempotency_conflict');
          return orderView(prior);
        }
      }
      const available = await one(db, `SELECT s.*,${effectiveRate} AS effective,p.code AS provider_code FROM services s JOIN providers p ON p.id=s.provider_id
        WHERE s.id=$1 AND s.status='ACTIVE' AND s.provider_available AND p.status='ACTIVE' FOR SHARE OF s,p`, [service.id]);
      requireRule(available && integrations.providers.has(available.provider_code), 503, 'provider_unavailable');
      const quantity = trial ? available.min_quantity : data.quantity;
      requireRule(quantity >= available.min_quantity && quantity <= available.max_quantity, 400, 'quantity_invalid');
      if (trial) requireRule(available.trial && !await one(db, 'SELECT 1 FROM orders WHERE user_id=$1 AND trial', [user.id]), 409, 'trial_used');
      const cost = trial ? 0n : roundRatio(BigInt(quantity) * toUnits(available.effective), 1000n);
      requireRule(toUnits(user.balance) >= cost, 409, 'balance_low');
      const order = await one(db, `INSERT INTO orders(public_id,user_id,service_id,link,quantity,charge,remains,trial,provider_id,provider_service_id,request_key,request_ip,request_country,request_city,request_device)
        VALUES($1,$2,$3,$4,$5,$6,$5,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`, [randomUUID(),user.id,available.id,target,quantity,formatMoney(cost),trial,
        available.provider_id,available.provider_service_id,key ?? null,geo.ip,geo.country ?? null,geo.city ?? null,geo.device ?? null]);
      if (cost) await postMovement(db, user, -cost, 'ORDER_DEDUCTION', order.id, geo);
      await db.query('INSERT INTO order_jobs(order_id) VALUES($1)', [order.id]);
      await audit(db,'ORDER_CREATED','order',order.id,{ ...geo,actor:user.id },{ quantity,service:available.code });
      return orderView({ ...order, service: available.code, reviewed: false });
    });
  }

  async function wallet(userId) {
    return transaction(pool, async db => {
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const user = await one(db, 'SELECT balance FROM users WHERE id=$1', [userId]);
      const ledger = await rows(db, `SELECT * FROM financial_transactions WHERE user_id=$1 ORDER BY id DESC LIMIT 50`, [userId]);
      const types = { DEPOSIT: 'topup', ORDER_DEDUCTION: 'order', REFUND: 'refund', MANUAL_ADJUSTMENT: 'adjustment' };
      return { balance: cents(user.balance), currency: 'USD', ledger: ledger.map(item => ({ id: item.id, kind: types[item.transaction_type], amount: cents(item.amount),
        before: item.balance_before, after: item.balance_after, created: millis(item.created_at) })) };
    });
  }

  async function listOrders(userId) {
    const list = await rows(pool, `SELECT ${fields} FROM orders o JOIN services s ON s.id=o.service_id WHERE o.user_id=$1 ORDER BY o.id DESC LIMIT 100`, [userId]);
    const stats = await one(pool, `SELECT count(*)::int AS total,count(*) FILTER(WHERE status IN ('PENDING','PROCESSING','IN_PROGRESS'))::int AS active,
      count(*) FILTER(WHERE status='COMPLETED')::int AS completed FROM orders WHERE user_id=$1`, [userId]);
    return { orders: list.map(orderView), stats };
  }

  async function createDeposit(userId, data, geo, proofOrigin) {
    const method = data.method;
    const manual = method === 'MANUAL_BANK';
    requireRule((manual && proofOrigin) || integrations.methods.has(method), 400, 'payment_invalid');
    const amount = Number.isSafeInteger(data.amount) ? BigInt(data.amount) * 100n : toUnits(data.amountUsd);
    requireRule(amount >= BigInt(manual ? 500 : minimumDepositCents)*100n && amount <= 10000000n, 400, 'amount_invalid');
    // Automated gateways operate in cents. Manual transfers keep all four decimals.
    requireRule(manual || amount % 100n === 0n, 400, 'amount_invalid');
    const proof = manual ? proofUrl(data.proof, proofOrigin) : null;
    const deposit = await transaction(pool, async db => {
      const row = await one(db, `INSERT INTO deposits(public_id,user_id,payment_method,amount,proof_image_url,request_ip,request_country,request_city,request_device)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,public_id`, [randomUUID(),userId,method,formatMoney(amount),proof,geo.ip,geo.country ?? null,geo.city ?? null,geo.device ?? null]);
      await audit(db,'DEPOSIT_REQUESTED','deposit',row.id,{ ...geo,actor:userId });
      return row;
    });
    return { id: deposit.public_id, amount: Number(amount)/100, currency: 'USD', status: 'pending', method };
  }

  async function checkout(userId, id) {
    requireRule(uuid(id), 400, 'payment_invalid');
    const deposit = await one(pool, 'SELECT * FROM deposits WHERE user_id=$1 AND public_id=$2 AND status=\'PENDING\'', [userId,id]);
    const method = deposit && integrations.methods.get(deposit.payment_method);
    requireRule(method, 404, 'payment_invalid');
    if (deposit.checkout_url) return { checkout: deposit.checkout_url };
    const url = await method.checkout({ id: deposit.public_id, amount: cents(deposit.amount) });
    const updated = await one(pool, 'UPDATE deposits SET checkout_url=COALESCE(checkout_url,$2) WHERE id=$1 RETURNING checkout_url', [deposit.id,url]);
    return { checkout: updated.checkout_url };
  }

  async function settleDeposit(db, deposit, approval, context, reason) {
    const finalStatus = approval ? 'APPROVED' : 'REJECTED';
    requireRule(deposit.status === 'PENDING', 409, 'deposit_final');
    if (approval) {
      const user = await lockUser(db, deposit.user_id);
      const amount = toUnits(deposit.amount);
      requireRule(toUnits(user.balance) + amount <= MAX_UNITS, 409, 'amount_invalid');
      await postMovement(db, user, amount, 'DEPOSIT', deposit.id, requestGeo(deposit));
    }
    await db.query('UPDATE deposits SET status=$2,admin_notes=$3,processed_by=$4,updated_at=now() WHERE id=$1', [deposit.id,finalStatus,reason,context.actor ?? null]);
    await audit(db, `DEPOSIT_${finalStatus}`, 'deposit', deposit.id, context, reason ? { reason } : {});
    return { status: finalStatus };
  }

  async function paymentEvent(event, raw, signature, ip) {
    requireRule(uuid(event.paymentId) && typeof event.eventId === 'string' && /^[\w-]{8,100}$/.test(event.eventId) &&
      Number.isSafeInteger(event.amount) && event.currency === 'USD' && event.status === 'paid', 400, 'payment_invalid');
    const deposit = await one(pool, 'SELECT payment_method FROM deposits WHERE public_id=$1', [event.paymentId]);
    const secret = deposit && integrations.methods.get(deposit.payment_method)?.webhookSecret;
    requireRule(secret && typeof signature === 'string' && /^[a-f\d]{64}$/.test(signature), 401, 'signature_invalid');
    requireRule(timingSafeEqual(createHmac('sha256',secret).update(raw).digest(),Buffer.from(signature,'hex')), 401, 'signature_invalid');
    return transaction(pool, async db => {
      const locked = await one(db, 'SELECT * FROM deposits WHERE public_id=$1 FOR UPDATE', [event.paymentId]);
      requireRule(toUnits(locked.amount) === BigInt(event.amount)*100n, 400, 'payment_invalid');
      const inserted = await one(db, `INSERT INTO deposit_events VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING deposit_id`, [locked.payment_method,event.eventId,locked.id]);
      if (!inserted) {
        const previous = await one(db, 'SELECT deposit_id FROM deposit_events WHERE payment_method=$1 AND event_id=$2', [locked.payment_method,event.eventId]);
        requireRule(String(previous.deposit_id) === String(locked.id), 409, 'payment_invalid');
      }
      if (locked.status !== 'APPROVED') await settleDeposit(db,locked,true,{ ip },null);
      return { paid: true };
    });
  }

  return { catalog, place, wallet, listOrders, createDeposit, checkout, settleDeposit, paymentEvent, fetchOrder,
    async order(userId,id) { requireRule(uuid(id),404,'order_missing'); return orderView(await fetchOrder(pool,userId,id)); } };
}
