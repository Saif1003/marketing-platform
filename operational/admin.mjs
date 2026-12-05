import { effectiveRate } from './service-pricing.mjs';
import { audit, one, rows, transaction } from './repository.mjs';
import { formatMoney, numericId, requireRule, toUnits, uuid } from './rules.mjs';
import { isIP } from 'node:net';

export function createAdmin(pool, market) {
  const smallId = value => numericId(value) && Number(value) <= 2147483647;
  const listDeposits = () => rows(pool, `SELECT d.public_id,d.amount,d.proof_image_url,d.status,d.created_at,u.username,u.email
    FROM deposits d JOIN users u ON u.id=d.user_id WHERE d.payment_method='MANUAL_BANK' AND d.status='PENDING' ORDER BY d.id LIMIT 100`);

  async function reviewDeposit(id, data, context) {
    requireRule(uuid(id) && (data.decision === 'approve' || data.decision === 'reject'),400,'payment_invalid');
    const approve = data.decision === 'approve';
    const reason = approve ? null : typeof data.reason === 'string' ? data.reason.trim() : '';
    requireRule(approve || reason.length >= 3 && reason.length <= 500,400,'reason_required');
    return transaction(pool,async db => {
      const deposit = await one(db,"SELECT * FROM deposits WHERE public_id=$1 AND payment_method='MANUAL_BANK' FOR UPDATE",[id]);
      requireRule(deposit,404,'payment_invalid');
      return market.settleDeposit(db,deposit,approve,context,reason);
    });
  }

  const listServices = () => rows(pool, `SELECT ${effectiveRate} AS effective,s.is_discounted,s.fixed_sale_price,s.discount_percentage,s.discount_ends_at,s.auto_sync_price,s.provider_available,s.markup_percentage,s.id,s.service_name,s.rate_per_1000,s.cost_per_1000,s.min_quantity,s.max_quantity,s.status,s.provider_id,s.provider_service_id,p.name AS provider
    FROM services s LEFT JOIN providers p ON p.id=s.provider_id ORDER BY s.id`);
  const listProviders = () => rows(pool,`SELECT id,name,status,balance,currency,low_balance_threshold,last_balance_check FROM providers ORDER BY id`);

  async function editService(id,data,context) {
    requireRule(smallId(id),400,'service_invalid');
    requireRule(['ACTIVE','DISABLED'].includes(data.status),400,'service_invalid');
    const onlyStatus = Object.keys(data).length === 1;
    return transaction(pool,async db => {
      const current = await one(db,'SELECT * FROM services WHERE id=$1 FOR UPDATE',[id]);
      requireRule(current,404,'service_invalid');
      const change = { status:data.status };
      if (!onlyStatus) {
        const rate = toUnits(data.rate);
        const cost = toUnits(data.cost);
        const { min, max } = data;
        const provider = data.provider === null ? null : String(data.provider);
        const providerService = data.providerService;
        requireRule(rate>=0n && rate<=9999999999n && cost>=0n && cost<=9999999999n,400,'amount_invalid');
        requireRule(Number.isSafeInteger(min) && Number.isSafeInteger(max) && min>0 && max>=min && max<=2147483647,400,'quantity_invalid');
        requireRule(provider===null ? !providerService : smallId(provider) && typeof providerService==='string' && /^[\w.-]{1,100}$/.test(providerService),400,'service_invalid');
        if (provider) requireRule(await one(db,'SELECT 1 FROM providers WHERE id=$1',[provider]),400,'service_invalid');
        requireRule(data.autoSync===undefined || typeof data.autoSync==='boolean',400,'service_invalid');
        requireRule(data.markup==null || /^\d{1,6}(?:\.\d{1,2})?$/.test(String(data.markup)),400,'percentage_invalid');
        Object.assign(change,{ rate:formatMoney(rate),cost:formatMoney(cost),min,max,provider,providerService:provider ? providerService : null });
        await db.query(`UPDATE services SET rate_per_1000=$2,cost_per_1000=$3,min_quantity=$4,max_quantity=$5,provider_id=$6,provider_service_id=$7::varchar,status=$8,auto_sync_price=coalesce($9,auto_sync_price),markup_percentage=coalesce($10,markup_percentage),provider_available=CASE WHEN provider_id IS DISTINCT FROM $6 OR provider_service_id IS DISTINCT FROM $7::varchar THEN true ELSE provider_available END WHERE id=$1`,
          [id,change.rate,change.cost,min,max,provider,change.providerService,change.status,data.autoSync ?? null,data.markup ?? null]);
      } else await db.query('UPDATE services SET status=$2 WHERE id=$1',[id,change.status]);
      await audit(db,'SERVICE_CHANGED','service',id,context,change);
      return { ok:true };
    });
  }

  async function editProvider(id,data,context) {
    requireRule(smallId(id) && ['ACTIVE','DISABLED'].includes(data.status),400,'provider_invalid');
    const threshold = data.threshold === undefined ? null : toUnits(data.threshold);
    requireRule(threshold===null || threshold>=0n,400,'amount_invalid');
    return transaction(pool,async db => {
      const provider = await one(db,`UPDATE providers SET status=$2,low_balance_threshold=COALESCE($3,low_balance_threshold)
        WHERE id=$1 RETURNING id`,[id,data.status,threshold===null ? null : formatMoney(threshold)]);
      requireRule(provider,404,'provider_invalid');
      await audit(db,'PROVIDER_CHANGED','provider',id,context,{ status:data.status,threshold:data.threshold });
      return { ok:true };
    });
  }

  async function listAudit(filters) {
    const actor = filters.get('actor');
    const action = filters.get('action');
    const ip = filters.get('ip');
    const before = filters.get('before');
    requireRule((!actor || /^[\w]{1,50}$/.test(actor)) && (!action || /^[A-Z_]{1,100}$/.test(action)) && (!before || numericId(before)) &&
      (!ip || (isIP(ip) && !ip.includes('%'))),400,'filter_invalid');
    return rows(pool, `SELECT a.*,u.username AS actor,host(a.ip_address) AS ip FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id
      WHERE ($1::text IS NULL OR lower(u.username)=$1) AND ($2::text IS NULL OR a.action_type=$2)
      AND ($3::inet IS NULL OR a.ip_address=$3) AND ($4::bigint IS NULL OR a.id<$4) ORDER BY a.id DESC LIMIT 100`,
      [actor?.toLowerCase() || null,action || null,ip || null,before || null]);
  }

  return { listDeposits,reviewDeposit,listServices,listProviders,editService,editProvider,listAudit };
}
