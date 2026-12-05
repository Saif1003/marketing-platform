import { readFile } from 'node:fs/promises';
import { services } from '../catalog.mjs';
import { formatMoney, toUnits } from './rules.mjs';

export const rows = async (db, sql, values = []) => (await db.query(sql, values)).rows;
export const one = async (db, sql, values = []) => (await rows(db, sql, values))[0];

export async function transaction(pool, work) {
  const client = await pool.connect();
  let releaseError;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (rollbackError) { releaseError = rollbackError; }
    throw error;
  } finally { client.release(releaseError); }
}

export async function migrate(pool, { providerConfig = {} } = {}) {
  const schema = await readFile(new URL('../postgres/operational.sql', import.meta.url), 'utf8');
  return transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(6934182)');
    const old = await one(db, "SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='users' AND column_name='password'");
    if (old) throw new Error('Use a fresh database for the operational schema. The older prototype schema needs a data migration.');
    await db.query(schema);
    for (const [code, provider] of Object.entries(providerConfig)) {
      await db.query(`INSERT INTO providers(code,name,api_url,credential_ref,currency) VALUES($1,$2,$3,$1,$4)
        ON CONFLICT(code) DO UPDATE SET api_url=excluded.api_url`, [code, provider.name ?? code, provider.url, provider.currency ?? 'USD']);
    }
    for (const service of services) {
      const routes = Object.entries(providerConfig).filter(([, config]) => Object.hasOwn(config.services ?? {}, service.id));
      if (routes.length > 1) throw new Error(`Service ${service.id} has more than one configured provider.`);
      const [provider, config] = routes[0] ?? [];
      await db.query(`INSERT INTO services(code,category_name,service_name,name_ar,icon,provider_id,provider_service_id,rate_per_1000,min_quantity,max_quantity,pricing_unit,trial)
        VALUES($1,$2,$3,$4,$5,(SELECT id FROM providers WHERE code=$6),$7,$8,$9,$10,$11,$12)
        ON CONFLICT(code) DO UPDATE SET provider_id=excluded.provider_id,provider_service_id=excluded.provider_service_id
        WHERE services.provider_id IS NULL AND excluded.provider_id IS NOT NULL`, [service.id, service.group, service.en, service.ar, service.icon,
        provider ?? null, config ? String(config.services[service.id]) : null, formatMoney(BigInt(service.ratePer1000) * 100n), service.min, service.max, service.pricingUnit, service.trial]);
    }
  });
}

export function audit(db, action, entity, id, context, details = {}) {
  return db.query('INSERT INTO audit_logs(actor_id,action_type,target_entity,entity_id,details,ip_address,created_at) VALUES($1,$2,$3,$4,$5,$6,clock_timestamp())',
    [context.actor ?? null, action, entity, id, JSON.stringify({ ...details, country:context.country ?? null, city:context.city ?? null, device:context.device ?? null }), context.ip]);
}

export const lockUser = (db, userId) => one(db, 'SELECT id,status,balance FROM users WHERE id=$1 FOR UPDATE', [userId]);

export async function postMovement(db, user, delta, type, id, geo) {
  const before = toUnits(user.balance);
  const after = formatMoney(before + delta);
  await db.query('UPDATE users SET balance=$2,updated_at=now() WHERE id=$1', [user.id, after]);
  await db.query(`INSERT INTO financial_transactions(user_id,transaction_type,amount,balance_before,balance_after,reference_id,ip_address,country,city,device_type)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [user.id, type, formatMoney(delta), user.balance, after, id, geo.ip, geo.country ?? null, geo.city ?? null, geo.device ?? null]);
}

export const requestGeo = row => ({ ip: row.request_ip, country: row.request_country, city: row.request_city, device: row.request_device });
