import { ProviderApiClient,providerUrl } from './kd1s.mjs';
import { redisRevocations } from './revocations.mjs';
import pg from 'pg';
import { createIntegrations } from '../commerce.mjs';
import { operationalServer } from './http.mjs';
import { audit, migrate, one, transaction } from './repository.mjs';
import { createWorker } from './worker.mjs';
import { createReporter } from './monitor.mjs';

function httpsUrl(setting, originOnly=false) {
  let url;
  try { url=new URL(process.env[setting]); } catch { throw new Error(`Set ${setting} to a valid HTTPS URL.`); }
  if (url.protocol!=='https:' || url.username || url.password || url.hash || url.search || (originOnly && url.pathname!=='/')) {
    throw new Error(`${setting} must be an HTTPS ${originOnly ? 'origin without a path' : 'URL'} without credentials, query or fragment.`);
  }
  return originOnly ? url.origin : url;
}

function geoResolver() {
  if (!process.env.MADAR_GEO_URL) return undefined;
  const base=httpsUrl('MADAR_GEO_URL');
  return async ip=>{
    const url=new URL(base);
    url.searchParams.set('ip',ip);
    const response=await fetch(url,{ redirect:'error',signal:AbortSignal.timeout(1300),headers:process.env.MADAR_GEO_TOKEN ?
      { Authorization:`Bearer ${process.env.MADAR_GEO_TOKEN}` } : {} });
    if (!response.ok) throw new Error('Geo-IP unavailable.');
    const data=await response.json();
    const field=key=>typeof data[key]==='string' && data[key].trim() ? data[key].trim().slice(0,100) : null;
    return { country:field('country'),city:field('city') };
  };
}

function telegramNotifier() {
  const token=process.env.MADAR_TELEGRAM_TOKEN;
  const chat=process.env.MADAR_TELEGRAM_CHAT;
  if (!token && !chat) return undefined;
  if (!/^\d+:\w[\w-]+$/.test(token ?? '') || !/^-?\d+$/.test(chat ?? '')) throw new Error('Invalid Telegram alert configuration.');
  return async ({ name,balance,currency })=>{
    const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{ method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{ 'Content-Type':'application/json' },body:JSON.stringify({ chat_id:chat,text:`Madar: ${name} balance is ${balance} ${currency}.` }) });
    if (!response.ok || !(await response.json()).ok) throw new Error('Telegram rejected the alert.');
  };
}

const command=process.argv[2] ?? 'serve';
if (!['serve','worker','migrate','promote-admin'].includes(command)) throw new Error('Unknown operational command.');
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for the PostgreSQL runtime.');
let external,integrations;
try {
  external=JSON.parse(process.env.MADAR_INTEGRATIONS ?? '{}');
  integrations=createIntegrations(external);
  if (process.env.KD1S_PROVIDER_API_KEY) {
    integrations.providers.set('kd1s',new ProviderApiClient(process.env.KD1S_PROVIDER_API_KEY));
    external.providers={...external.providers,kd1s:{...external.providers?.kd1s,name:'KD1S',url:providerUrl}};
  }
} catch { throw new Error('Invalid MADAR_INTEGRATIONS configuration.'); }
const deployment=process.env.MADAR_DEPLOYMENT ?? 'staging';
if (!['staging','production'].includes(deployment)) throw new Error('MADAR_DEPLOYMENT must be staging or production.');
const production=deployment==='production';
const revocations=redisRevocations(process.env.MADAR_REDIS_REST_URL,process.env.MADAR_REDIS_REST_TOKEN);
const report=createReporter(process.env.MADAR_ERROR_WEBHOOK);
const minimumDepositCents=Number(process.env.MADAR_MIN_DEPOSIT_CENTS ?? 500);
if (!Number.isSafeInteger(minimumDepositCents) || minimumDepositCents<100 || minimumDepositCents>100000) throw new Error('Invalid MADAR_MIN_DEPOSIT_CENTS.');
for (const [code,method] of integrations.methods) {
  if (code==='MANUAL_BANK' || !/^[\w-]{1,50}$/.test(code) || typeof method.webhookSecret!=='string' || Buffer.byteLength(method.webhookSecret)<32) {
    throw new Error(`Payment adapter ${code} needs a distinct method code and a webhook secret of at least 32 bytes.`);
  }
  if (production && (method.environment!=='live' || /^(sk|rk|pk)_test_/i.test(external.payments[code].key))) {
    throw new Error(`Payment adapter ${code} must be configured in live mode.`);
  }
}
if (production && command==='serve' && !integrations.methods.size && !process.env.MADAR_PROOF_ORIGIN) throw new Error('Configure a live checkout or manual payment method.');

const pool=new pg.Pool({ connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:5000, statement_timeout:10000, max:12 });
pool.on('error',error=>report('postgres.connection',error));
try {
  const originSetting=['MADAR_PUBLIC_ORIGIN','PUBLIC_URL','APP_URL'].find(name=>process.env[name]) ?? 'MADAR_PUBLIC_ORIGIN';
  const publicOrigin=command==='serve' ? httpsUrl(originSetting,true) : null;
  await migrate(pool,{ providerConfig:external.providers });
  if (command==='migrate') {
    const email=process.env.KD1S_OWNER_EMAIL;
    const hash=process.env.KD1S_OWNER_PASSWORD_HASH;
    if (email && hash) await transaction(pool,async db=>{
      if (!/^argon2id:[a-f0-9]{32}:[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid owner password hash');
      const owner=await one(db,`INSERT INTO users(username,display_name,email,password_hash,role,email_verified_at) VALUES('kd1s_owner','KD1S Owner',$1,$2,'ADMIN',now()) ON CONFLICT(email) DO NOTHING RETURNING id`,[email.toLowerCase(),hash]);
      if (owner) await audit(db,'ADMIN_GRANTED','user',owner.id,{ip:null});
      else if (!await one(db, "SELECT id FROM users WHERE email=$1 AND role='ADMIN'",[email.toLowerCase()])) throw new Error('Owner email already registered; verify account before promotion');
    });
    console.log('Madar PostgreSQL schema is ready.');
    await pool.end();
  } else if (command==='promote-admin') {
    const email=process.argv[3]?.toLowerCase();
    if (!email) throw new Error('Supply the email of an existing account.');
    await transaction(pool,async db=>{
      const user=await one(db,`UPDATE users SET role='ADMIN',updated_at=now() WHERE email=$1 AND status='ACTIVE' AND (NOT $2::boolean OR email_verified_at IS NOT NULL) RETURNING id`,[email,production]);
      if (!user) throw new Error('No active account matches that email.');
      await audit(db,'ADMIN_GRANTED','user',user.id,{ ip:null });
    });
    console.log('Administrator access granted.');
    await pool.end();
  } else {
    const runningWorker=command==='worker';
    const server=runningWorker ? null : operationalServer(pool,{ integrations,jwtKey:process.env.MADAR_JWT_SECRET,production,revocations,report,minimumDepositCents,
      publicOrigin, proofOrigin:process.env.MADAR_PROOF_ORIGIN ? httpsUrl('MADAR_PROOF_ORIGIN',true) : null,
      trustProxy:process.env.MADAR_TRUST_PROXY==='1',geoLookup:geoResolver() });
    const worker=createWorker(pool,integrations,{ notify:telegramNotifier(),active:runningWorker,report });
    if (server) {
      const host=process.env.PORT ? '0.0.0.0' : '127.0.0.1';
      const port=Number(process.env.PORT || process.env.MADAR_PORT || 4173);
      await new Promise((ready,fail)=>{
        server.once('error',fail);
        server.listen(port,host,ready);
      });
      console.log(`Madar PostgreSQL API listening on ${host}:${server.address().port}`);
    } else console.log('Madar PostgreSQL worker is running.');
    let stopping=false;
    const stop=async()=>{
      if (stopping) return;
      stopping=true;
      if (server) await new Promise(resolve=>server.close(resolve));
      await worker.stop();
      await pool.end();
    };
    process.once('SIGINT',stop);
    process.once('SIGTERM',stop);
  }
} catch (error) {
  console.error('Madar could not start.',error.code ?? error.message);
  await pool.end();
  process.exitCode=1;
}
