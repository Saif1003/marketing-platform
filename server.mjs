import { localProviderCatalog } from './local-provider-catalog.mjs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { promisify } from 'node:util';
import { services } from './catalog.mjs';
import { costFor, createIntegrations } from './commerce.mjs';

const derive = promisify(scrypt);
const hour = 3_600_000;
const usdMin = 500;
const usdMax = 100000;
const token = () => randomBytes(32).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');
const compare = (a, b) => typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;
function normalizeIp(value) {
  if (typeof value !== 'string') return null;
  const unmapped = value.replace(/^::ffff:/i, '');
  const address = isIP(unmapped) === 4 ? unmapped : value;
  const version = isIP(address);
  if (version === 4) return address;
  if (version === 6 && !address.includes('%')) return new URL(`http://[${address}]`).hostname.slice(1, -1);
  return null;
}
const domains = { instagram: ['instagram.com'], tiktok: ['tiktok.com'], youtube: ['youtube.com', 'youtu.be'],
  facebook: ['facebook.com', 'fb.watch'], telegram: ['t.me', 'telegram.me'], x: ['x.com', 'twitter.com'] };
const schema = `
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL, balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0), otp_secret TEXT);
  CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS resets (digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
    amount INTEGER NOT NULL, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, payment_id TEXT NOT NULL REFERENCES payments(id));
  CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), service TEXT NOT NULL,
    target TEXT NOT NULL, quantity INTEGER NOT NULL, cost INTEGER NOT NULL, trial INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, request_key TEXT, UNIQUE(user_id, request_key));
  CREATE UNIQUE INDEX IF NOT EXISTS one_trial ON orders(user_id) WHERE trial = 1;
  CREATE TABLE IF NOT EXISTS jobs (order_id TEXT PRIMARY KEY REFERENCES orders(id), run_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS jobs_due ON jobs(run_at);
  CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user_id, created DESC);
  CREATE INDEX IF NOT EXISTS ledger_by_user ON ledger(user_id, created DESC);
  CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), order_id TEXT REFERENCES orders(id),
    subject TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS otp_used (user_id TEXT PRIMARY KEY REFERENCES users(id), step INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS otp_pending (user_id TEXT PRIMARY KEY REFERENCES users(id), secret TEXT NOT NULL, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS reviews (order_id TEXT PRIMARY KEY REFERENCES orders(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    message TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS reviews_recent ON reviews(created DESC);
`;

const orderFields = `id, service, target, quantity, cost, trial, status, created, delivered, refunded, finished,
  EXISTS(SELECT 1 FROM reviews WHERE order_id = orders.id) AS reviewed`;

class RequestError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}

function enforce(condition, status, code) {
  if (!condition) throw new RequestError(status, code);
}

async function encodePassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}

function base32(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...Buffer.from(secret, 'hex')].map(byte => byte.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map(chunk => alphabet[parseInt(chunk.padEnd(5, '0'), 2)]).join('');
}

function matchingStep(secret, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(Date.now() / 30000);
  for (const step of [current, current - 1, current + 1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const digest = createHmac('sha1', Buffer.from(secret, 'hex')).update(counter).digest();
    const offset = digest.at(-1) & 15;
    const expected = String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
    if (compare(expected, code)) return step;
  }
  return null;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  let exceeded = false;
  for await (const chunk of req) {
    size += chunk.length;
    exceeded ||= size > 16_384;
    if (!exceeded) chunks.push(chunk);
  }
  enforce(!exceeded, 413, 'body_too_large');
  enforce(/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''), 415, 'json_required');
  const raw = Buffer.concat(chunks);
  let data;
  try { data = JSON.parse(raw); } catch { throw new RequestError(400, 'invalid_json'); }
  enforce(data && typeof data === 'object' && !Array.isArray(data), 400, 'invalid_json');
  return { data, raw };
}

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/cairo.ttf',['cairo.ttf','font/ttf']], ['/tajawal.ttf',['tajawal.ttf','font/ttf']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/locales.js', ['locales.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);
for (const page of ['/services', '/free-trials', '/sign-in', '/sign-up', '/reset-password', '/terms', '/privacy', '/privacy-policy',
  '/refund-policy', '/return', '/faq', '/contact', '/blog', '/reviews']) assets.set(page, assets.get('/'));

export function createPlatform({ database = ':memory:', demo = false, providerCatalog, webhookSecret = randomBytes(32), secureCookie = false,
  integrations = createIntegrations({}), publicOrigin, trustProxy = false, pollMs = 1000, dispatchDelay = 3000, statusDelay = 7000 } = {}) {
  const db = new DatabaseSync(database);
  db.exec(schema);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const limits = new Map();
  const resetOutbox = new Map();

  function atomic(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }

  atomic(() => {
    const columns = {
      users: { role: "TEXT NOT NULL DEFAULT 'USER'" },
      orders: { provider: 'TEXT', external_order_id: 'TEXT', delivered: 'INTEGER', refunded: 'INTEGER NOT NULL DEFAULT 0', finished: 'INTEGER' },
      jobs: { claim: 'TEXT', attempts: 'INTEGER NOT NULL DEFAULT 0' },
      payments: { method: "TEXT NOT NULL DEFAULT 'local'", checkout_url: 'TEXT' },
    };
    for (const [table, definitions] of Object.entries(columns)) {
      const existing = new Set(all(`PRAGMA table_info(${table})`).map(column => column.name));
      for (const [column, definition] of Object.entries(definitions)) {
        if (!existing.has(column)) run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }
    run("UPDATE orders SET delivered = quantity WHERE status = 'completed' AND delivered IS NULL");
  });

  const activeServices = demo || !integrations.serviceRoutes.size ? services : services.filter(service => integrations.serviceRoutes.has(service.id));
  const localServices = new Map(activeServices.map(service=>[service.id,service]));
  const methods = demo ? [] : [...integrations.methods].map(([method, value]) => ({ method, label: value.label }));

  function throttle(key, limit, window) {
    const now = Date.now();
    let entry = limits.get(key);
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + window };
      limits.set(key, entry);
    }
    enforce(++entry.count <= limit, 429, 'rate_limited');
  }

  function send(res, data, status = 200) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  }

  function cookie(res, value, ttl) {
    res.setHeader('Set-Cookie', `madar_session=${value}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${ttl}${secureCookie ? '; Secure' : ''}`);
  }

  function createSession(res, user) {
    const secret = token();
    run('INSERT INTO sessions VALUES (?, ?, ?)', hash(secret), user.id, Date.now() + 24 * hour);
    cookie(res, secret, 86400);
  }

  function acceptOtp(userId, secret, code) {
    const step = matchingStep(secret, code);
    enforce(step !== null, 401, 'otp_invalid');
    const update = run(`INSERT INTO otp_used VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET step = excluded.step
      WHERE excluded.step > otp_used.step`, userId, step);
    enforce(update.changes === 1, 401, 'otp_invalid');
  }

  function postPayment(event) {
    enforce(typeof event.eventId === 'string' && /^[\w-]{8,100}$/.test(event.eventId) &&
      typeof event.paymentId === 'string' && Number.isSafeInteger(event.amount) && event.currency === 'USD' &&
      event.status === 'paid', 400, 'payment_invalid');
    return atomic(() => {
      const payment = get('SELECT * FROM payments WHERE id = ?', event.paymentId);
      enforce(payment && payment.amount === event.amount, 400, 'payment_invalid');
      const existing = get('SELECT payment_id FROM events WHERE id = ?', event.eventId);
      enforce(!existing || existing.payment_id === payment.id, 409, 'payment_invalid');
      if (existing) return { paid: true };
      run('INSERT INTO events VALUES (?, ?)', event.eventId, payment.id);
      if (payment.status === 'paid') return { paid: true };
      run("UPDATE payments SET status = 'paid' WHERE id = ?", payment.id);
      run('UPDATE users SET balance = balance + ? WHERE id = ?', payment.amount, payment.user_id);
      run('INSERT INTO ledger VALUES (?, ?, ?, ?, ?)', payment.id, payment.user_id, 'topup', payment.amount, Date.now());
      return { paid: true };
    });
  }

  function orderFor(userId, id) {
    const order = typeof id === 'string' && get(`SELECT ${orderFields}
      FROM orders WHERE id = ? AND user_id = ?`, id, userId);
    enforce(order, 404, 'order_missing');
    return order;
  }

  function createOrder(userId, data, key) {
    const service = (providerCatalog?.current() ?? localServices).get(data.service);
    enforce(service, 400, 'service_invalid');
    enforce(data.trial === undefined || typeof data.trial === 'boolean', 400, 'service_invalid');
    const trial = data.trial === true;
    enforce(!trial || service.trial, 400, 'trial_invalid');
    const quantity = trial ? service.min : data.quantity;
    enforce(Number.isSafeInteger(quantity) && quantity >= service.min && quantity <= service.max, 400, 'quantity_invalid');
    enforce(typeof data.target === 'string' && data.target.length <= 2048, 400, 'target_invalid');
    let target;
    try { target = new URL(data.target.trim()); } catch { throw new RequestError(400, 'target_invalid'); }
    enforce(target.protocol === 'https:' && target.hostname.includes('.') && !isIP(target.hostname) &&
      !target.username && !target.password && !target.port &&
      !/\.(local|localhost|internal|test|invalid)$/.test(target.hostname), 400, 'target_invalid');
    const allowedDomains = Object.hasOwn(domains,service.group) ? domains[service.group] : null;
    enforce(!allowedDomains || allowedDomains.some(domain => target.hostname === domain || target.hostname.endsWith(`.${domain}`)), 400, 'target_invalid');
    const video = service.group === 'youtube' && target.pathname === '/watch' ? target.searchParams.get('v') : null;
    target.search = '';
    target.hash = '';
    if (video) {
      enforce(/^[\w-]{11}$/.test(video), 400, 'target_invalid');
      target.searchParams.set('v', video);
    }
    enforce(key === undefined || /^[\w-]{8,100}$/.test(key), 400, 'idempotency_invalid');
    const cost = trial ? 0 : costFor(quantity, service.ratePer1000);
    const targetUrl = target.href;
    return atomic(() => {
      if (key) {
        const prior = get('SELECT id, service, target, quantity, trial FROM orders WHERE user_id = ? AND request_key = ?', userId, key);
        if (prior) {
          enforce(prior.service === service.id && prior.target === targetUrl && prior.quantity === quantity && Boolean(prior.trial) === trial, 409, 'idempotency_conflict');
          return orderFor(userId, prior.id);
        }
      }
      const provider = demo ? 'demo' : integrations.serviceRoutes.get(service.id);
      enforce(provider, 503, 'provider_unavailable');
      if (trial) enforce(!get('SELECT id FROM orders WHERE user_id = ? AND trial = 1', userId), 409, 'trial_used');
      if (cost) {
        const result = run('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?', cost, userId, cost);
        enforce(result.changes === 1, 409, 'balance_low');
      }
      const id = randomUUID();
      const now = Date.now();
      run(`INSERT INTO orders (id,user_id,service,target,quantity,cost,trial,created,request_key,provider) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        id, userId, service.id, targetUrl, quantity, cost, Number(trial), now, key ?? null, provider);
      if (cost) run('INSERT INTO ledger VALUES (?, ?, ?, ?, ?)', id, userId, 'order', -cost, now);
      run('INSERT INTO jobs (order_id,run_at) VALUES (?, ?)', id, now + dispatchDelay);
      return orderFor(userId, id);
    });
  }

  function settle(job, status, delivered) {
    const refund = job.cost - Math.round(job.cost * delivered / job.quantity);
    const now = Date.now();
    run('UPDATE orders SET status=?,delivered=?,refunded=?,finished=? WHERE id=?', status, delivered, refund, now, job.id);
    if (refund > 0) {
      run('UPDATE users SET balance=balance+? WHERE id=?', refund, job.user_id);
      run('INSERT INTO ledger VALUES (?,?,?,?,?)', `refund:${job.id}`, job.user_id, 'refund', refund, now);
    }
    run('DELETE FROM jobs WHERE order_id=?', job.id);
  }

  async function processJob(job) {
    const local = demo && (!job.provider || job.provider === 'demo');
    const provider = integrations.providers.get(job.provider);
    const submitting = job.status === 'pending';
    try {
      if (!local && !provider) throw new Error('Order provider is unavailable.');
      const result = submitting ? (local ? { id: `demo-${job.id}` } : await provider.submit(job)) :
        (local ? { status: 'completed' } : await provider.status(job.external_order_id));
      atomic(() => {
        if (!get('SELECT 1 FROM jobs WHERE order_id=? AND claim=?', job.id, job.claim)) return;
        if (submitting) {
          if (typeof result.id !== 'string' || !/^[\w-]{1,120}$/.test(result.id)) throw new Error('Invalid external order ID.');
          run("UPDATE orders SET status='in_progress',external_order_id=? WHERE id=?", result.id, job.id);
        } else if (['completed', 'partial', 'canceled'].includes(result.status)) {
          const delivered = result.status === 'completed' ? job.quantity : result.status === 'canceled' ? (result.delivered ?? 0) : result.delivered;
          if (!Number.isSafeInteger(delivered) || delivered < 0 || delivered > job.quantity ||
              (result.status === 'partial' && (delivered === 0 || delivered === job.quantity))) throw new Error('Invalid delivered quantity.');
          return settle(job, result.status, delivered);
        } else if (!['pending', 'processing', 'in_progress'].includes(result.status)) {
          throw new Error('Invalid provider status.');
        }
        run('UPDATE jobs SET run_at=?,claim=NULL,attempts=0 WHERE order_id=?', Date.now() + statusDelay, job.id);
      });
    } catch {
      const delay = Math.min(300_000, Math.max(statusDelay, 1000) * (2 ** Math.min(job.attempts, 8)));
      run('UPDATE jobs SET run_at=?,claim=NULL,attempts=attempts+1 WHERE order_id=? AND claim=?', Date.now() + delay, job.id, job.claim);
    }
  }

  function clientIp(req) {
    const peer = normalizeIp(req.socket.remoteAddress) ?? 'unknown';
    if (trustProxy && (peer === '127.0.0.1' || peer === '::1')) return normalizeIp(req.headers['x-real-ip']) ?? peer;
    return peer;
  }

  function readUser(session) {
    return session && get(`SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE digest = ? AND expires > ?`, hash(session), Date.now());
  }

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (secureCookie) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      const method = req.method;
      if (method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        const body = readFileSync(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
        return res.end(body);
      }
      enforce(path.startsWith('/api/'), 404, 'not_found');
      const ip = clientIp(req);
      throttle(`ip:${ip}`, 240, 60_000);
      const session = /(?:^|;\s*)madar_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
      enforce(!/^\/api\/(?:v1|key)(?:\/|$)/.test(path), 404, 'not_found');
      if (method !== 'GET' && req.headers.origin) {
        const expected = publicOrigin ?? `${secureCookie ? 'https' : 'http'}://${req.headers.host}`;
        enforce(req.headers.origin === expected, 403, 'origin_invalid');
      }
      const { data, raw } = method === 'POST' ? await readBody(req) : {};
      if (method === 'POST' && path === '/api/webhooks/payment') {
        const payment = typeof data.paymentId === 'string' && get('SELECT method FROM payments WHERE id=?', data.paymentId);
        const secret = integrations.methods.get(payment?.method)?.webhookSecret ?? webhookSecret;
        const signature = createHmac('sha256', secret).update(raw).digest('hex');
        enforce(compare(signature, req.headers['x-madar-signature']), 401, 'signature_invalid');
        return send(res, postPayment(data));
      }
      if (method === 'GET' && path === '/api/services') return send(res, { services: providerCatalog ? [...providerCatalog.current().values()] : activeServices, demo, methods });
      if (method === 'GET' && path === '/api/reviews') return send(res, { reviews: all(`SELECT rating,message,service,reviews.created,
        CASE WHEN finished IS NULL THEN NULL ELSE finished - orders.created END AS duration
        FROM reviews JOIN orders ON orders.id=reviews.order_id ORDER BY reviews.created DESC LIMIT 50`) });
      const user = readUser(session);
      if (method === 'GET' && path === '/api/session') {
        return send(res, { user: user ? { id: user.id, name: user.name, email: user.email, role:user.role, otp: Boolean(user.otp_secret) } : null });
      }
      if (method === 'POST' && path === '/api/signup') {
        throttle(`signup:${ip}`, 8, hour);
        enforce(validEmail(data.email) && validPassword(data.password) && typeof data.name === 'string' &&
          data.name.trim().length >= 2 && data.name.trim().length <= 80, 400, 'signup_invalid');
        const email = data.email.toLowerCase();
        const password = await encodePassword(data.password);
        const account = { id: randomUUID(), name: data.name.trim(), email };
        atomic(() => {
          const result = run('INSERT INTO users (id,name,email,password) VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING', account.id, account.name, email, password);
          enforce(result.changes === 1, 409, 'email_exists');
          createSession(res, account);
        });
        return send(res, { user: account }, 201);
      }
      if (method === 'POST' && path === '/api/login') {
        enforce(validEmail(data.email) && validPassword(data.password), 401, 'login_invalid');
        const email = data.email.toLowerCase();
        throttle(`login-ip:${ip}`, 30, 15 * 60_000);
        throttle(`login-email:${email}`, 10, 15 * 60_000);
        const account = get('SELECT * FROM users WHERE email = ?', email);
        const candidate = await encodePassword(data.password, account?.password.split(':')[0] ?? '0000000000000000');
        enforce(account && compare(candidate, account.password), 401, 'login_invalid');
        atomic(() => {
          const current = get('SELECT * FROM users WHERE id = ?', account.id);
          enforce(current.password === account.password, 401, 'login_invalid');
          if (current.otp_secret) {
            enforce(data.otp, 401, 'otp_required');
            acceptOtp(current.id, current.otp_secret, data.otp);
          }
          createSession(res, current);
        });
        return send(res, { ok: true });
      }
      if (method === 'POST' && path === '/api/logout') {
        if (session) run('DELETE FROM sessions WHERE digest = ?', hash(session));
        cookie(res, '', 0);
        return send(res, { ok: true });
      }
      if (method === 'POST' && path === '/api/reset/request') {
        throttle(`reset:${ip}`, 10, hour);
        enforce(validEmail(data.email), 400, 'email_invalid');
        const account = get('SELECT id,email FROM users WHERE email = ?', data.email.toLowerCase());
        if (account && (demo || (publicOrigin && integrations.deliverReset))) {
          const reset = token();
          atomic(() => {
            run('DELETE FROM resets WHERE user_id = ?', account.id);
            run('INSERT INTO resets VALUES (?,?,?)', hash(reset), account.id, Date.now() + hour / 4);
          });
          if (demo) resetOutbox.set(account.email, { reset, expires: Date.now() + hour / 4 });
          else integrations.deliverReset({ email: account.email, link: `${publicOrigin}/reset-password#reset=${reset}` })
            .catch(() => console.error('Unable to deliver a password reset email.'));
        }
        return send(res, { ok: true }, 202);
      }
      if (method === 'POST' && path === '/api/reset/confirm') {
        throttle(`reset-confirm:${ip}`, 15, hour);
        enforce(typeof data.token === 'string' && /^[a-f0-9]{64}$/.test(data.token) && validPassword(data.password), 400, 'reset_invalid');
        const digest = hash(data.token);
        const password = await encodePassword(data.password);
        atomic(() => {
          const reset = get('SELECT user_id FROM resets WHERE digest = ? AND expires > ?', digest, Date.now());
          enforce(reset, 400, 'reset_invalid');
          run('UPDATE users SET password = ? WHERE id = ?', password, reset.user_id);
          run('DELETE FROM resets WHERE user_id = ?', reset.user_id);
          run('DELETE FROM sessions WHERE user_id = ?', reset.user_id);
        });
        return send(res, { ok: true });
      }
      enforce(user, 401, 'unauthorized');
      if (method === 'GET' && (path === '/api/wallet')) {
        const balance = { balance: user.balance, currency: 'USD' };
        balance.ledger = all('SELECT id,kind,amount,created FROM ledger WHERE user_id = ? ORDER BY created DESC,rowid DESC LIMIT 50', user.id);
        return send(res, balance);
      }
      if (method === 'POST' && path === '/api/payments') {
        throttle(`payment:${user.id}`, 20, hour);
        enforce(Number.isSafeInteger(data.amount) && data.amount >= usdMin && data.amount <= usdMax, 400, 'amount_invalid');
        const paymentMethod = demo ? 'demo' : data.method ?? 'local';
        enforce(demo || (methods.length ? integrations.methods.has(paymentMethod) : paymentMethod === 'local'), 400, 'payment_invalid');
        const id = randomUUID();
        run('INSERT INTO payments (id,user_id,amount,created,method) VALUES (?,?,?,?,?)', id, user.id, data.amount, Date.now(), paymentMethod);
        return send(res, { id, amount: data.amount, currency: 'USD', status: 'pending', method: paymentMethod }, 201);
      }
      if (method === 'POST' && path === '/api/payments/checkout') {
        enforce(!demo, 404, 'not_found');
        const payment = typeof data.id === 'string' && get('SELECT * FROM payments WHERE id=? AND user_id=?', data.id, user.id);
        enforce(payment?.status === 'pending', 404, 'payment_invalid');
        const integration = integrations.methods.get(payment.method);
        enforce(integration, 503, 'payment_unavailable');
        let checkout = payment.checkout_url;
        if (!checkout) {
          try { checkout = await integration.checkout(payment); }
          catch { throw new RequestError(502, 'payment_unavailable'); }
          run('UPDATE payments SET checkout_url=? WHERE id=? AND checkout_url IS NULL', checkout, payment.id);
          checkout = get('SELECT checkout_url FROM payments WHERE id=?', payment.id).checkout_url;
        }
        return send(res, { checkout });
      }
      if (method === 'POST' && path === '/api/demo/confirm') {
        enforce(demo, 404, 'not_found');
        const payment = typeof data.id === 'string' && get("SELECT * FROM payments WHERE id = ? AND user_id = ? AND method IN ('demo','local')", data.id, user.id);
        enforce(payment, 404, 'payment_invalid');
        return send(res, postPayment({ eventId: `demo-${payment.id}`, paymentId: payment.id, amount: payment.amount, currency: 'USD', status: 'paid' }));
      }
      if ((path === '/api/orders') && method === 'POST') {
        return send(res, createOrder(user.id, data, req.headers['idempotency-key']), 201);
      }
      if ((path === '/api/orders') && method === 'GET') {
        const orders = all(`SELECT ${orderFields} FROM orders WHERE user_id = ? ORDER BY created DESC,rowid DESC LIMIT 100`, user.id);
        const stats = get(`SELECT count(*) AS total, count(CASE WHEN status IN ('pending','in_progress') THEN 1 END) AS active,
          count(CASE WHEN status = 'completed' THEN 1 END) AS completed FROM orders WHERE user_id = ?`, user.id);
        return send(res, { orders, stats });
      }
      const orderMatch = /^\/api\/orders\/([a-f0-9-]{36})$/.exec(path);
      if (method === 'GET' && orderMatch) return send(res, orderFor(user.id, orderMatch[1]));
      if (method === 'POST' && path === '/api/reviews') {
        throttle(`reviews:${user.id}`, 10, hour);
        const order = orderFor(user.id, data.orderId);
        enforce(order.status === 'completed' && Number.isSafeInteger(data.rating) && data.rating >= 1 && data.rating <= 5 &&
          typeof data.message === 'string' && data.message.trim().length >= 5 && data.message.length <= 400, 400, 'review_invalid');
        const result = run('INSERT INTO reviews VALUES (?,?,?,?) ON CONFLICT(order_id) DO NOTHING', order.id, data.rating, data.message.trim(), Date.now());
        enforce(result.changes === 1, 409, 'review_exists');
        return send(res, { ok: true }, 201);
      }
      if (method === 'GET' && path === '/api/tickets') return send(res, { tickets: all(`SELECT * FROM tickets WHERE user_id = ? ORDER BY created DESC,rowid DESC LIMIT 100`, user.id) });
      if (method === 'POST' && path === '/api/tickets') {
        throttle(`tickets:${user.id}`, 12, hour);
        enforce(typeof data.subject === 'string' && data.subject.trim().length >= 3 && data.subject.length <= 120 &&
          typeof data.message === 'string' && data.message.trim().length >= 5 && data.message.length <= 2000, 400, 'ticket_invalid');
        if (data.orderId) orderFor(user.id, data.orderId);
        const id = randomUUID();
        run('INSERT INTO tickets(id,user_id,order_id,subject,message,created) VALUES (?,?,?,?,?,?)', id, user.id, data.orderId || null, data.subject.trim(), data.message.trim(), Date.now());
        return send(res, { id }, 201);
      }
      if (method === 'POST' && path === '/api/otp/setup') {
        enforce(!user.otp_secret, 409, 'otp_enabled');
        const secret = randomBytes(20).toString('hex');
        run(`INSERT INTO otp_pending VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,expires=excluded.expires`, user.id, secret, Date.now() + 600_000);
        return send(res, { secret: base32(secret) });
      }
      if (method === 'POST' && path === '/api/otp/enable') {
        atomic(() => {
          const setup = get(`SELECT secret FROM otp_pending WHERE user_id = ? AND expires > ?`, user.id, Date.now());
          enforce(!user.otp_secret && setup, 400, 'otp_setup_invalid');
          acceptOtp(user.id, setup.secret, data.otp);
          run('UPDATE users SET otp_secret = ? WHERE id = ?', setup.secret, user.id);
          run('DELETE FROM otp_pending WHERE user_id = ?', user.id);
          run('DELETE FROM sessions WHERE user_id = ? AND digest <> ?', user.id, hash(session));
        });
        return send(res, { ok: true });
      }
      throw new RequestError(404, 'not_found');
    } catch (error) {
      if (!(error instanceof RequestError)) console.error(error);
      send(res, { error: error instanceof RequestError ? error.message : 'server_error' }, error.status || 500);
    }
  });
  server.requestTimeout = 20_000;
  server.headersTimeout = 12_000;

  let working = null;
  const work = setInterval(() => {
    if (working || (!demo && !integrations.providers.size)) return;
    try {
      const now = Date.now();
      const selected = atomic(() => {
        const scope = demo ? "(provider IS NULL OR provider='demo')" : "provider <> 'demo'";
        const jobs = all(`SELECT orders.*,jobs.attempts FROM jobs JOIN orders ON orders.id=jobs.order_id
          WHERE run_at <= ? AND ${scope} ORDER BY run_at LIMIT 10`, now);
        for (const job of jobs) {
          job.claim = randomUUID();
          run('UPDATE jobs SET claim=?,run_at=? WHERE order_id=?', job.claim, now + 30_000, job.id);
        }
        return jobs;
      });
      if (selected.length) working = Promise.allSettled(selected.map(processJob)).finally(() => { working = null; });
    } catch (error) { console.error(error); }
  }, pollMs);
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of limits) if (entry.until <= now) limits.delete(key);
    for (const [key, entry] of resetOutbox) if (entry.expires <= now) resetOutbox.delete(key);
    for (const table of ['sessions', 'resets', 'otp_pending']) run(`DELETE FROM ${table} WHERE expires <= ?`, now);
  }, 60_000);
  work.unref(); cleanup.unref();
  server.on('close', () => {
    clearInterval(work); clearInterval(cleanup);
    if (working) working.finally(() => db.close()); else db.close();
  });
  return { server, takeReset(email) { const entry = resetOutbox.get(email); resetOutbox.delete(email); return entry?.expires > Date.now() ? entry.reset : null; } };
}

async function startLocalServer() {
  const demo = process.env.MADAR_DEMO !== '0';
  const configuredDirectory = process.env.MADAR_DATA_DIR || process.env.DATA_DIR;
  const directory = configuredDirectory ? resolve(configuredDirectory) : join(tmpdir(), demo ? 'data' : 'data/live');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const secretPath = join(directory, 'webhook.key');
  const options = { database: join(directory, 'madar.sqlite'), demo };
  if (demo && process.env.KD1S_PROVIDER_API_KEY) options.providerCatalog=await localProviderCatalog(directory,process.env.KD1S_PROVIDER_API_KEY);
  if (!demo && process.env.MADAR_INTEGRATIONS) options.integrations = createIntegrations(JSON.parse(process.env.MADAR_INTEGRATIONS));
  if (!demo && process.env.MADAR_PUBLIC_ORIGIN) {
    const origin = new URL(process.env.MADAR_PUBLIC_ORIGIN);
    if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
      throw new Error('MADAR_PUBLIC_ORIGIN must be a public HTTPS origin.');
    }
    Object.assign(options, { publicOrigin: origin.origin, secureCookie: true, trustProxy: process.env.MADAR_TRUST_PROXY === '1' });
  }
  if (process.env.MADAR_WEBHOOK_SECRET) options.webhookSecret = process.env.MADAR_WEBHOOK_SECRET;
  else {
    try { writeFileSync(secretPath, token(), { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    options.webhookSecret = readFileSync(secretPath, 'utf8');
  }
  const { server, takeReset } = createPlatform(options);
  const port = Number(process.env.MADAR_PORT || 4173);
  server.listen(port, '127.0.0.1', () => console.log(`Madar • http://127.0.0.1:${server.address().port}`));
  if (demo && process.stdin.isTTY) {
    const { createInterface } = await import('node:readline');
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    terminal.on('line', line => {
      const email = /^reset\s+(\S+)\s*$/.exec(line)?.[1];
      if (email) {
        const reset = takeReset(email.toLowerCase());
        console.log(reset ? `http://127.0.0.1:${server.address().port}/#reset=${reset}` : 'No active reset request.');
      }
    });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.DATABASE_URL) await import('./operational/main.mjs');
  else await startLocalServer();
}
