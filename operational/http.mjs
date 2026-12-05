import { discount,providerCatalog } from './service-pricing.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { createAdmin } from './admin.mjs';
import { cookies, createAuth } from './auth.mjs';
import { createMarket } from './market.mjs';
import { one, rows } from './repository.mjs';
import { Fault, requireRule, uuid } from './rules.mjs';

const files = new Map([
  ['/cairo.ttf',['cairo.ttf','font/ttf']], ['/tajawal.ttf',['tajawal.ttf','font/ttf']],
  ['/app.js',['app.js','text/javascript']], ['/locales.js',['locales.js','text/javascript']], ['/styles.css',['styles.css','text/css']],
  ['/admin.js',['admin.js','text/javascript']],
]);
for (const page of ['/','/services','/free-trials','/sign-in','/sign-up','/reset-password','/verify-email','/terms','/privacy','/privacy-policy','/refund-policy','/return','/faq','/contact','/blog','/reviews']) {
  files.set(page,['index.html','text/html']);
}
for (const page of ['/admin','/admin/deposits','/admin/services','/admin/providers','/admin/audit-logs']) files.set(page,['admin.html','text/html']);

function clientAddress(req, trustProxy) {
  const peer = (req.socket.remoteAddress ?? '').replace(/^::ffff:(?=\d+\.)/,'');
  if (trustProxy && ['127.0.0.1','::1'].includes(peer)) {
    const forwarded = typeof req.headers['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].trim();
    // The local proxy must overwrite the header with one address.
    if (forwarded && isIP(forwarded) && !forwarded.includes('%')) return forwarded;
  }
  return isIP(peer) ? peer : '0.0.0.0';
}

async function body(req) {
  requireRule(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? ''),415,'json_required');
  const chunks=[];
  let length=0;
  for await (const chunk of req) {
    length+=chunk.length;
    if (length<=16384) chunks.push(chunk);
  }
  requireRule(length<=16384,413,'body_too_large');
  const raw=Buffer.concat(chunks);
  let data;
  try { data=JSON.parse(raw); } catch { throw new Fault(400,'invalid_json'); }
  requireRule(data && typeof data==='object' && !Array.isArray(data),400,'invalid_json');
  return { data,raw };
}

export function operationalServer(pool, config) {
  const { integrations, proofOrigin, publicOrigin, trustProxy, geoLookup, production=false, minimumDepositCents=500, report=()=>{} } = config;
  const market=createMarket(pool,integrations,{ minimumDepositCents });
  const auth=createAuth(pool,{ ...config,deliverReset:integrations.deliverReset,deliverVerification:integrations.deliverVerification });
  const catalogs=providerCatalog(pool,integrations);
  const admin=createAdmin(pool,market);
  const limits=new Map();
  const cashMethods=[...integrations.methods].map(([method,value])=>({ method,label:value.label,minimum:minimumDepositCents }));
  if (proofOrigin) cashMethods.push({ method:'MANUAL_BANK',label:'Manual bank transfer',manual:true,minimum:500 });
  let readiness;
  async function databaseReady() {
    if (readiness) return readiness;
    let timeout;
    const check=pool.query('SELECT 1').then(()=>true,()=>false).finally(()=>{ readiness=undefined; });
    readiness=Promise.race([check,new Promise(resolve=>{ timeout=setTimeout(()=>resolve(false),1500); })]).finally(()=>clearTimeout(timeout));
    return readiness;
  }
  function throttle(key, count, window=60000) {
    const now=Date.now();
    const current=limits.get(key) ?? { count:0,expires:now+window };
    if (current.expires<=now) Object.assign(current,{ count:0,expires:now+window });
    limits.set(key,current);
    requireRule(++current.count<=count,429,'rate_limited');
  }
  async function geo(ip) {
    try { return { ...await geoLookup?.(ip),ip }; }
    catch { return { ip }; }
  }
  const cleanup=setInterval(()=>{
    const now=Date.now();
    for (const [key,limit] of limits) if (limit.expires<=now) limits.delete(key);
    pool.query(`DELETE FROM login_attempts WHERE last_seen < now()-interval '1 day'`).catch(()=>{});
  },60000);
  cleanup.unref();
  const server=createServer(async (req,res)=>{
    const send=(data,status=200)=>{
      res.writeHead(status,{ 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store' });
      res.end(JSON.stringify(data));
    };
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'${proofOrigin ? ` ${proofOrigin}` : ''}; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`);
    try {
      const url=new URL(req.url,'http://localhost');
      const path=url.pathname;
      const method=req.method;
      if (method==='GET' && path==='/health/live') return send({ status:'ok' });
      if (method==='GET' && path==='/health/ready') {
        const ready=await databaseReady();
        return send({ status:ready ? 'ok' : 'unavailable' },ready ? 200 : 503);
      }
      if (method==='GET' && files.has(path)) {
        const [file,type]=files.get(path);
        res.writeHead(200,{ 'Content-Type':`${type}; charset=utf-8`,'Cache-Control':'no-cache' });
        return res.end(await readFile(new URL(`../public/${file}`,import.meta.url)));
      }
      requireRule(path.startsWith('/api/'),404,'not_found');
      const ip=clientAddress(req,trustProxy);
      const context={ ip,agent:req.headers['user-agent']?.slice(0,500) ?? null };
      context.device = !context.agent ? 'unknown' : /ipad|tablet|android(?!.*mobile)/i.test(context.agent) ? 'tablet' : /mobile|iphone/i.test(context.agent) ? 'mobile' : 'desktop';
      throttle(`ip:${ip}`,240);
      requireRule(!/^\/api\/(?:v1|key)(?:\/|$)/.test(path),404,'not_found');
      if (method!=='GET' && req.headers.origin) requireRule(req.headers.origin===publicOrigin,403,'origin_invalid');
      const { data,raw }=['POST','PATCH'].includes(method) ? await body(req) : {};
      const access=/(?:^|;\s*)madar_access=([\w.-]+)(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      const refresh=/(?:^|;\s*)madar_refresh=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      if (method==='POST' && path==='/api/webhooks/payment') return send(await market.paymentEvent(data,raw,req.headers['x-madar-signature'],ip));
      if (method==='GET' && path==='/api/services') return send({ services:await market.catalog(),demo:false,operational:true,production,methods:cashMethods });
      if (method==='GET' && path==='/api/reviews') return send({ reviews:await rows(pool,`SELECT r.rating,r.message,s.code AS service,
        (extract(epoch FROM r.created_at)*1000)::float8 AS created,(extract(epoch FROM o.finished_at-o.created_at)*1000)::float8 AS duration
        FROM reviews r JOIN orders o ON o.id=r.order_id JOIN services s ON s.id=o.service_id ORDER BY r.created_at DESC LIMIT 50`) });
      if (method==='POST' && ['/api/signup','/api/login'].includes(path)) {
        if (path.endsWith('/signup')) throttle(`signup:${ip}`,8,3600000);
        Object.assign(context,await geo(ip));
        const { tokens,...session }=await (path.endsWith('/signup') ? auth.signup(data,context) : auth.login(data,context));
        if (tokens) res.setHeader('Set-Cookie',cookies(tokens));
        return send(session,path.endsWith('/signup') ? 201 : 200);
      }
      if (method==='POST' && path==='/api/verification/request') {
        throttle(`verify-request:${ip}`,5,3600000);
        await auth.resendVerification(data.email);
        return send({ ok:true },202);
      }
      if (method==='POST' && path==='/api/verification/confirm') {
        throttle(`verify-confirm:${ip}`,15,3600000);
        return send(await auth.verifyEmail(data.token,context));
      }
      if (method==='POST' && path==='/api/refresh') {
        throttle(`refresh:${ip}`,40);
        res.setHeader('Set-Cookie',cookies(await auth.refresh(refresh)));
        return send({ ok:true });
      }
      if (method==='POST' && path==='/api/logout') {
        await auth.logout(access,refresh,context);
        res.setHeader('Set-Cookie',cookies());
        return send({ ok:true });
      }
      if (method==='POST' && path==='/api/reset/request') {
        throttle(`reset:${ip}`,10,3600000);
        await auth.requestReset(data.email);
        return send({ ok:true },202);
      }
      if (method==='POST' && path==='/api/reset/confirm') {
        throttle(`reset-confirm:${ip}`,15,3600000);
        await auth.confirmReset(data,context);
        res.setHeader('Set-Cookie',cookies());
        return send({ ok:true });
      }
      const user=await auth.account(access);
      if (method==='GET' && path==='/api/session') return send({ user:user ? auth.view(user) : null,refresh:!user && Boolean(refresh) });
      requireRule(user,401,'unauthorized');
      context.actor=user.id;
      if (path.startsWith('/api/admin/')) {
        requireRule(user.role==='ADMIN',403,'forbidden');
        if (method==='GET' && path==='/api/admin/deposits') return send({ items:await admin.listDeposits() });
        if (method==='GET' && path==='/api/admin/services') return send({ items:await admin.listServices(),providers:await admin.listProviders() });
        if (method==='GET' && path==='/api/admin/providers') return send({ items:await admin.listProviders() });
        if (method==='GET' && path==='/api/admin/audit-logs') return send({ items:await admin.listAudit(url.searchParams) });
        const catalogRoute=/^\/api\/admin\/providers\/(\d+)\/(fetch-services|import)$/.exec(path);
        if (catalogRoute && method==='GET' && catalogRoute[2]==='fetch-services') return send({ items:await catalogs.compare(catalogRoute[1]) });
        if (catalogRoute && method==='POST' && catalogRoute[2]==='import') return send(await catalogs.importService(catalogRoute[1],data,context),201);
        const saleRoute=/^\/api\/admin\/services\/(\d+)\/discount$/.exec(path);
        if (saleRoute && method==='PATCH') return send(await discount(pool,saleRoute[1],data,context));
        const change=/^\/api\/admin\/(deposits|services|providers)\/([\w-]+)$/.exec(path);
        if (change && method==='PATCH') {
          const fn={ deposits:admin.reviewDeposit,services:admin.editService,providers:admin.editProvider }[change[1]];
          return send(await fn(change[2],data,{ ...context,...await geo(ip) }));
        }
        throw new Fault(404,'not_found');
      }
      if (method==='GET' && path==='/api/wallet') return send(await market.wallet(user.id));
      if (method==='POST' && path==='/api/payments') {
        throttle(`payment:${user.id}`,20,3600000);
        return send(await market.createDeposit(user.id,data,{ ...await geo(ip),device:context.device },proofOrigin),201);
      }
      if (method==='POST' && path==='/api/payments/checkout') return send(await market.checkout(user.id,data.id));
      if (path==='/api/orders') {
        if (method==='GET') return send(await market.listOrders(user.id));
        if (method==='POST') {
          const key=req.headers['idempotency-key'];
          return send(await market.place(user.id,data,key,{ ...await geo(ip),device:context.device }),201);
        }
      }
      const order=/^\/api\/orders\/([\w-]+)$/.exec(path);
      if (method==='GET' && order) return send(await market.order(user.id,order[1]));
      if (method==='GET' && path==='/api/tickets') return send({ tickets:await rows(pool,`SELECT t.id,t.subject,t.message,t.status,o.public_id AS order_id,
        (extract(epoch FROM t.created_at)*1000)::float8 AS created FROM tickets t LEFT JOIN orders o ON o.id=t.order_id WHERE t.user_id=$1 ORDER BY t.created_at DESC LIMIT 100`,[user.id]) });
      if (method==='POST' && path==='/api/tickets') {
        throttle(`tickets:${user.id}`,12,3600000);
        requireRule(typeof data.subject==='string' && data.subject.trim().length>=3 && data.subject.length<=120 &&
          typeof data.message==='string' && data.message.trim().length>=5 && data.message.length<=2000,400,'ticket_invalid');
        let related=null;
        if (data.orderId) {
          requireRule(uuid(data.orderId),404,'order_missing');
          related=(await market.fetchOrder(pool,user.id,data.orderId)).id;
        }
        const id=randomUUID();
        await pool.query('INSERT INTO tickets(id,user_id,order_id,subject,message) VALUES($1,$2,$3,$4,$5)',[id,user.id,related,data.subject.trim(),data.message.trim()]);
        return send({ id },201);
      }
      if (method==='POST' && path==='/api/reviews') {
        throttle(`reviews:${user.id}`,10,3600000);
        requireRule(uuid(data.orderId) && Number.isInteger(data.rating) && data.rating>=1 && data.rating<=5 &&
          typeof data.message==='string' && data.message.trim().length>=5 && data.message.length<=400,400,'review_invalid');
        const item=await market.fetchOrder(pool,user.id,data.orderId);
        requireRule(item.status==='COMPLETED',400,'review_invalid');
        requireRule(await one(pool,'INSERT INTO reviews(order_id,rating,message) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING order_id',
          [item.id,data.rating,data.message.trim()]),409,'review_exists');
        return send({ ok:true },201);
      }
      if (method==='POST' && path==='/api/otp/setup') return send({ secret:await auth.setupOtp(user) });
      if (method==='POST' && path==='/api/otp/enable') {
        await auth.enableOtp(user,data.otp,auth.sessionId(access),context);
        return send({ ok:true });
      }
      throw new Fault(404,'not_found');
    } catch (error) {
      if (!(error instanceof Fault)) report('http.request',error);
      if (!res.headersSent) send({ error:error instanceof Fault ? error.message : 'server_error' },error instanceof Fault ? error.status : 500);
      else res.destroy();
    }
  });
  server.requestTimeout=20000;
  server.headersTimeout=12000;
  server.on('close',()=>clearInterval(cleanup));
  return server;
}
