import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { passwordHash } from './operational/auth.mjs';
import { operationalServer } from './operational/http.mjs';
import { migrate } from './operational/repository.mjs';
import { createWorker } from './operational/worker.mjs';
import { createReporter } from './operational/monitor.mjs';

test('password hashes match the Argon2id format and digest used by existing accounts', async () => {
  const salt = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
  const stored = 'argon2id:00112233445566778899aabbccddeeff:cb8a6f309c0d5fb3c521e93b49172103c39c17614f11bb097405f8fb5388ec18';
  assert.equal(await passwordHash('compatibility fixture', salt), stored);
});

function embeddedPool(database) {
  let tail=Promise.resolve();
  async function connect() {
    const previous=tail;
    let release;
    tail=new Promise(resolve=>{ release=resolve; });
    await previous;
    return { release,query:(sql,values)=>values?.length ? database.query(sql,values) : database.exec(sql).then(results=>results[0]) };
  }
  async function query(sql,values) {
    const client=await connect();
    try { return await client.query(sql,values); } finally { client.release(); }
  }
  return { connect,query };
}

async function testPool(t) {
  const connectionString=process.env.MADAR_TEST_DATABASE_URL;
  if (!connectionString) {
    const database=await PGlite.create();
    t.after(()=>database.close());
    return embeddedPool(database);
  }
  const admin=new pg.Pool({ connectionString });
  const schema=`madar_test_${randomUUID().replaceAll('-','')}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool=new pg.Pool({ connectionString,options:`-c search_path=${schema}` });
  t.after(async()=>{
    await pool.end();
    try { await admin.query(`DROP SCHEMA ${schema} CASCADE`); } finally { await admin.end(); }
  });
  return pool;
}

test('PostgreSQL operational HTTP, sessions, manual and signed deposits, audited controls and worker settlement',async t=>{
  const pool=await testPool(t);
  const providerConfig={ sample:{ url:'https://provider.example.org',services:{ 'ig-reach':'37' } } };
  await migrate(pool,{ providerConfig });
  await migrate(pool,{ providerConfig });
  let remoteCatalog=[{ service:73,name:'Catalog service',category:'instagram',rate:'2.0000',min:10,max:1000 }];
  const submissions=[];
  const batches=[];
  const messages=new Map();
  const faults=[];
  const revoked = new Set();
  const revocations = { has:async sid=>revoked.has(sid),add:async sid=>revoked.add(sid) };
  const webhookSecret='only-for-the-signed-test-webhook-2026';
  const integrations={ providers:new Map([['sample',{
    services:async ()=>remoteCatalog,
    submit(order) { submissions.push(order); return { id:`external-${submissions.length}` }; },
    statuses(ids) { batches.push(ids); return { orders:ids.map(id=>submissions[Number(id.slice(9))-1].target.includes('private-example') ?
      { id,status:'FAIL',reason_code:'PRIVATE_TARGET' } : { id,status:'PARTIAL',delivered:25,start_count:20 }) }; },
    balance() { return { balance:'31.3456',currency:'USD' }; },
  }]]),methods:new Map([['card',{ label:'Card',webhookSecret,checkout:({ id })=>`https://checkout.example.org/${id}` }]]),
    deliverVerification:async ({ email,link })=>messages.set(email,link) };
  const server=operationalServer(pool,{ integrations,jwtKey:'operational-test-secret-at-least-32-bytes',publicOrigin:'https://madar.example.org',
    proofOrigin:'https://receipts.example.org',production:true,revocations,minimumDepositCents:100,
    trustProxy:true,geoLookup:async ()=>({ country:'Iraq',city:'Baghdad' }),report:(_scope,error)=>faults.push(error) });
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const root=`http://127.0.0.1:${server.address().port}`;
  const ip='203.0.113.10';
  async function call(path,method='GET',data,options={}) {
    const headers={ 'User-Agent':'iPhone Mobile', 'X-Forwarded-For':options.ip ?? ip, ...options.headers };
    if (options.cookie) headers.Cookie=options.cookie;
    if (data!==undefined) headers['Content-Type']='application/json';
    const response=await fetch(`${root}/api${path}`,{ method,headers,body:data===undefined ? undefined : JSON.stringify(data) });
    const cookies=response.headers.getSetCookie();
    return { status:response.status,data:await response.json(),cookies,cookie:cookies.map(value=>value.split(';')[0]).join('; ') };
  }
  const password='An example password 2026';
  const blank=await call('/signup','POST',{ name:'Consent',email:'consent@example.org',password });
  assert.deepEqual([blank.status,blank.data.error],[400,'terms_required']);
  const signup=async (email,username)=>{
    const response=await call('/signup','POST',{ name:username, username,email,password,acceptTerms:true });
    assert.equal(response.status,201,faults.at(-1)?.message);
    assert.equal(response.data.verificationRequired,true);
    assert.equal(response.cookies.length,0);
    assert.equal((await call('/login','POST',{ email,password })).data.error,'verification_required');
    const verification=new URL(messages.get(email));
    assert.equal(verification.pathname,'/verify-email');
    const token=verification.hash.split('=')[1];
    assert.equal((await call('/verification/confirm','POST',{ token })).status,200);
    assert.equal((await call('/verification/confirm','POST',{ token })).status,400);
    const session=await call('/login','POST',{ email,password });
    assert.equal(session.status,200);
    return session;
  };
  const ordinary=await signup('customer@example.org','customer');
  const elevated=await signup('admin@example.org','manager');
  await pool.query("UPDATE users SET role='ADMIN' WHERE email='admin@example.org'");
  const user=async (path,method,data,headers)=>call(path,method,data,{ cookie:ordinary.cookie,headers });
  const admin=async (path,method,data)=>call(path,method,data,{ cookie:elevated.cookie });
  assert.equal((await fetch(`${root}/admin/deposits`)).status,200);
  assert.equal((await fetch(`${root}/admin.js`)).status,200);
  for (const path of ['/health/live','/health/ready','/terms','/privacy-policy','/return','/verify-email']) assert.equal((await fetch(`${root}${path}`)).status,200);
  assert.equal((await user('/admin/deposits')).status,403);
  assert.equal((await call('/admin/audit-logs')).status,401);
  assert.ok(ordinary.cookies.every(value=>/HttpOnly; Secure; SameSite=Strict/.test(value)));
  assert.match(ordinary.cookies[0],/Max-Age=900/);
  const stored=await pool.query('SELECT password_hash FROM users WHERE email=$1',['customer@example.org']);
  assert.match(stored.rows[0].password_hash,/^argon2id:[a-f0-9]{32}:[a-f0-9]{64}$/);
  const session=await call('/refresh','POST',{}, { cookie:ordinary.cookie });
  assert.equal(session.status,200);
  assert.notEqual(session.cookie,ordinary.cookie);
  assert.equal((await call('/refresh','POST',{}, { cookie:ordinary.cookie })).status,401);
  assert.equal((await call('/wallet','GET',undefined,{ cookie:session.cookie,headers:{ 'X-Forwarded-For':'203.0.113.12' } })).status,200);
  for (let count=0;count<5;count++) assert.equal((await call('/login','POST',{ email:'customer@example.org',password:`${password}-incorrect` },{ ip:'203.0.113.100' })).status,401);
  assert.equal((await call('/login','POST',{ email:'customer@example.org',password },{ ip:'203.0.113.100' })).status,429);
  assert.equal((await user('/key','POST',{})).status,404);
  assert.equal((await call('/v1/balance')).status,404);

  const methods=(await call('/services')).data.methods;
  assert.deepEqual(methods.map(item=>item.method),['card','MANUAL_BANK']);
  assert.equal(methods[0].minimum,100);
  assert.equal((await user('/payments','POST',{ method:'card',amount:99 })).status,400);
  const transfer=await user('/payments','POST',{ method:'MANUAL_BANK',amountUsd:'15.1234',proof:'https://receipts.example.org/deposit.png' });
  assert.equal(transfer.status,201);
  assert.equal((await user('/payments','POST',{ method:'MANUAL_BANK',amountUsd:'5',proof:'https://untrusted.example.org/image.png' })).status,400);
  assert.equal((await admin('/admin/deposits')).data.items[0].proof_image_url,'https://receipts.example.org/deposit.png');
  const depositPath=`/admin/deposits/${transfer.data.id}`;
  const approvals=await Promise.all([admin(depositPath,'PATCH',{ decision:'approve' }),admin(depositPath,'PATCH',{ decision:'approve' })]);
  assert.deepEqual(approvals.map(result=>result.status).sort(),[200,409]);
  assert.equal((await user('/wallet')).data.ledger[0].after,'15.1234');
  const rejected=await user('/payments','POST',{ method:'MANUAL_BANK',amountUsd:'5.0000',proof:'https://receipts.example.org/second.png' });
  assert.equal((await admin(`/admin/deposits/${rejected.data.id}`,'PATCH',{ decision:'reject' })).status,400);
  assert.equal((await admin(`/admin/deposits/${rejected.data.id}`,'PATCH',{ decision:'reject',reason:'Reference cannot be verified' })).status,200);

  const card=await user('/payments','POST',{ method:'card',amount:100 });
  assert.equal(card.status,201);
  const checkout=await user('/payments/checkout','POST',{ id:card.data.id });
  assert.ok(checkout.data.checkout.endsWith(card.data.id));
  const event={ eventId:'proof-of-payment',paymentId:card.data.id,amount:100,currency:'USD',status:'paid' };
  assert.equal((await call('/webhooks/payment','POST',event,{ headers:{ 'X-Madar-Signature':'bad' } })).status,401);
  const signature=createHmac('sha256',webhookSecret).update(JSON.stringify(event)).digest('hex');
  for (let count=0;count<2;count++) assert.equal((await call('/webhooks/payment','POST',event,{ headers:{ 'X-Madar-Signature':signature } })).status,200);

  const service=(await admin('/admin/services')).data.items.find(item=>item.provider_id);
  const servicePath=`/admin/services/${service.id}`;
  assert.equal((await admin(servicePath,'PATCH',{ status:'ACTIVE',rate:'30.1234',cost:'12.4567',min:100,max:10000,
    provider:service.provider_id,providerService:'37' })).status,200,faults.at(-1)?.message);
  const request={ service:'ig-reach',target:'https://www.instagram.com/someone/',quantity:100 };
  for (const quantity of [-1,0,99,10001,100.5]) assert.equal((await user('/orders','POST',{ ...request,quantity })).status,400);
  for (const quantity of [-1,0]) assert.equal((await user('/orders','POST',{ ...request,quantity,trial:true })).status,400);
  const key={ 'Idempotency-Key':'unique-order-key' };
  const order=await user('/orders','POST',request,key);
  assert.equal(order.status,201);
  assert.ok(Math.abs(order.data.cost-301.23)<1e-8);
  assert.equal((await user('/orders','POST',request,key)).data.id,order.data.id);
  const next=await user('/orders','POST',request,{ 'Idempotency-Key':'other-order-key' });
  assert.equal(next.status,201);
  const cannotPay=await user('/orders','POST',{ ...request,quantity:10000 });
  assert.equal(cannotPay.data.error,'balance_low');
  const alerts=[];
  const worker=createWorker(pool,integrations,{ active:false,syncMs:0,notify:async record=>{ alerts.push(record); } });
  await worker.runDispatch();
  await worker.runSync();
  await worker.runSync();
  await worker.monitorBalances();
  await worker.monitorBalances();
  assert.equal(submissions.length,2);
  assert.equal(batches.length,1);
  assert.equal(batches[0].length,2);
  assert.equal(alerts.length,1);
  assert.equal(alerts[0].balance,'31.3456');
  const partial=await user(`/orders/${order.data.id}`);
  assert.equal(partial.data.status,'partial');
  assert.equal(partial.data.delivered,25);
  assert.ok(Math.abs(partial.data.refunded-225.92)<1e-8);
  const financial=await pool.query('SELECT transaction_type,amount,balance_before,balance_after,host(ip_address) AS ip,country,city,device_type FROM financial_transactions ORDER BY id');
  assert.equal(financial.rows.length,6);
  assert.ok(financial.rows.every(row=>row.ip===ip && row.device_type==='mobile' && row.city==='Baghdad' && row.country==='Iraq'));
  assert.equal(financial.rows.at(-1).balance_after,'14.6172');
  const audit=(await admin(`/admin/audit-logs?actor=manager&action=DEPOSIT_APPROVED&ip=${ip}`)).data.items;
  assert.equal(audit.length,1);
  assert.equal((await admin('/admin/audit-logs?action=ORDER_CREATED')).data.items.length,2);
  const concurrent=await Promise.all(['concurrent-one','concurrent-two'].map(onceKey=>user('/orders','POST',{ ...request,quantity:300 },{ 'Idempotency-Key':onceKey })));
  assert.deepEqual(concurrent.map(result=>result.status).sort(),[201,409]);
  const privateOrder=await user('/orders','POST',{ ...request,target:'https://www.instagram.com/private-example/' });
  await worker.runDispatch(); await worker.runSync();
  const blocked=await user(`/orders/${privateOrder.data.id}`);
  assert.deepEqual([blocked.data.failureReason,blocked.data.refunded],['PRIVATE_TARGET',0]);
  assert.equal((await admin(servicePath,'PATCH',{ status:'DISABLED' })).status,200);
  assert.equal((await call('/services')).data.services.length,0);
  assert.equal((await user('/orders','POST',request)).data.error,'provider_unavailable');
  const providerPath='/admin/providers/'+service.provider_id;
  const fetchPath=providerPath+'/fetch-services';
  assert.equal((await user(fetchPath)).status,403);
  assert.equal((await admin(fetchPath)).data.items[0].added,false);
  const imported=await admin(providerPath+'/import','POST',{key:'73',markup:'50',rate:'0'});
  assert.equal(imported.status,201,faults.at(-1)?.message);
  assert.equal((await admin(providerPath+'/import','POST',{key:'73',markup:'50'})).status,409);
  assert.equal((await admin(fetchPath)).data.items[0].added,true);
  const salePath='/admin/services/'+imported.data.id+'/discount';
  const importedView=async ()=>(await call('/services')).data.services.find(row=>row.id===imported.data.code);
  assert.equal((await importedView()).original_price_per_1000,3);
  assert.equal((await admin(salePath,'PATCH',{mode:'percent',value:'25'})).status,200);
  assert.equal((await importedView()).current_price_per_1000,2.25);
  const sampleOrder={...request,service:imported.data.code,quantity:100,price:0};
  assert.equal((await user('/orders','POST',sampleOrder)).data.cost,22.5);
  remoteCatalog[0].rate='4.0000';
  await worker.syncCatalogs();
  assert.equal((await importedView()).current_price_per_1000,4.5);
  assert.equal((await admin(salePath,'PATCH',{mode:'fixed',value:'1.5000',ends:new Date(Date.now()+60000).toISOString()})).status,200);
  assert.equal((await importedView()).discount_percentage,75);
  await pool.query("UPDATE services SET discount_ends_at=now()-interval '1 second' WHERE id=$1",[imported.data.id]);
  assert.equal((await importedView()).is_discounted,false);
  assert.equal((await user('/orders','POST',sampleOrder)).data.cost,60);
  await worker.expireDiscounts();
  assert.equal((await pool.query('SELECT is_discounted FROM services WHERE id=$1',[imported.data.id])).rows[0].is_discounted,false);
  remoteCatalog=null;
  await worker.syncCatalogs();
  assert.ok(await importedView());
  remoteCatalog=[];
  await worker.syncCatalogs();
  assert.equal(await importedView(),undefined);
  assert.equal((await user('/orders','POST',sampleOrder)).status,503);
  const sid=(await pool.query("SELECT s.id FROM user_sessions s JOIN users u ON s.user_id=u.id WHERE u.email='customer@example.org' AND NOT s.is_revoked")).rows[0].id;
  revoked.add(sid);
  assert.equal((await user('/wallet')).status,401);
  assert.equal((await call('/refresh','POST',{}, {cookie:session.cookie})).status,401);
  revoked.delete(sid);
  assert.equal((await call('/logout','POST',{}, { cookie:session.cookie })).status,200);
  assert.equal((await user('/wallet')).status,401);
  assert.ok(revoked.has(sid));
});


test('error notifications omit input and are deduplicated',async()=>{
  const logs=[];
  const events=[];
  const report=createReporter('https://collector.example.org/',{ log:line=>logs.push(line),send:async (_url,options)=>{
    events.push(JSON.parse(options.body));
    return { ok:true };
  } });
  for (let i=0;i<2;i++) report('http.request',new Error('secret body user@example.org'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(logs.length,2);
  assert.equal(events.length,1);
  assert.ok(!JSON.stringify([logs,events]).includes('user@example.org'));
});

test('readiness reports an unavailable database without terminating HTTP',async t=>{
  const pool={ query:async()=>{ throw new Error('example database connection refused'); } };
  const server=operationalServer(pool,{ integrations:{ providers:new Map(),methods:new Map() },jwtKey:'operational-readiness-jwt-key-test',publicOrigin:'https://madar.example.org' });
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base=`http://127.0.0.1:${server.address().port}/health`;
  const failed=await fetch(`${base}/ready`);
  assert.equal(failed.status,503);
  assert.deepEqual(await failed.json(),{ status:'unavailable' });
  assert.equal((await fetch(`${base}/live`)).status,200);
});
