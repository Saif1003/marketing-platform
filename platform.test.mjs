import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { createPlatform } from './server.mjs';

const webhookSecret = 'test-key-never-used-outside-tests';
const password = 'my-example-password-2026';
const target = 'https://www.instagram.com/example/?tracking=remove';

async function open(t, { demo = true, ...options } = {}) {
  const { server, takeReset } = createPlatform({ demo, webhookSecret, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  async function call(path, method = 'GET', data, headers = {}) {
    const options = { method, headers: { ...headers } };
    if (data !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(data);
    }
    const response = await fetch(`${url}/api${path}`, options);
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], body: await response.json() };
  }
  async function signup(email) {
    const account = await call('/signup', 'POST', { email, name: 'Example Person', password });
    assert.equal(account.status, 201);
    return (path, method, data, headers) => call(path, method, data, { cookie: account.cookie, ...headers });
  }
  return { url, call, signup, takeReset };
}

test('static entry, authenticated wallet, duplicate delivery, concurrent debits, order progress and ticket isolation', async t => {
  const { url, call, signup } = await open(t);
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<html lang="ar" dir="rtl">/);
  assert.equal((await fetch(`${url}/app.js`)).status, 200);
  assert.equal((await fetch(`${url}/styles.css`)).status, 200);
  for (const route of ['/services', '/free-trials', '/sign-in', '/sign-up', '/reset-password', '/faq', '/contact', '/blog', '/reviews']) {
    assert.equal((await fetch(`${url}${route}`)).status, 200);
  }
  assert.equal((await call('/orders')).status, 401);
  const user = await signup('first@example.org');
  const outsider = await signup('second@example.org');
  const payment = await user('/payments', 'POST', { amount: 500 });
  const event = { eventId: 'settlement-test', paymentId: payment.body.id, amount: 500, currency: 'USD', status: 'paid' };
  assert.equal((await call('/webhooks/payment', 'POST', event, { 'x-madar-signature': 'bad' })).status, 401);
  const signature = createHmac('sha256', webhookSecret).update(JSON.stringify(event)).digest('hex');
  assert.equal((await call('/webhooks/payment', 'POST', event, { 'x-madar-signature': signature })).status, 200);
  assert.equal((await user('/demo/confirm', 'POST', { id: payment.body.id })).status, 200);
  assert.equal((await user('/wallet')).body.balance, 500);
  const payload = { service: 'ig-reach', target, quantity: 100 };
  const parallel = await Promise.all(['order-first', 'order-second'].map(key => user('/orders', 'POST', payload, { 'Idempotency-Key': key })));
  assert.deepEqual(parallel.map(result => result.status).sort(), [201, 409]);
  const index = parallel.findIndex(result => result.status === 201);
  const order = parallel[index].body;
  const retry = await user('/orders', 'POST', payload, { 'Idempotency-Key': index === 0 ? 'order-first' : 'order-second' });
  assert.equal(retry.body.id, order.id);
  assert.equal(order.target, 'https://www.instagram.com/example/');
  assert.equal((await user('/wallet')).body.balance, 200);
  assert.equal((await outsider(`/orders/${order.id}`)).status, 404);
  assert.equal((await outsider('/tickets', 'POST', { subject: 'Order issue', message: 'Please review.', orderId: order.id })).status, 404);
  assert.equal((await user('/tickets', 'POST', { subject: 'Order issue', message: 'Please review.', orderId: order.id })).status, 201);
  const statuses = new Set([order.status]);
  const deadline = Date.now() + 14000;
  while (!statuses.has('completed') && Date.now() < deadline) {
    await pause(350);
    statuses.add((await user(`/orders/${order.id}`)).body.status);
  }
  assert.deepEqual([...statuses], ['pending', 'in_progress', 'completed']);
  const review = { orderId: order.id, rating: 5, message: 'Completed as expected.' };
  assert.equal((await outsider('/reviews', 'POST', review)).status, 404);
  assert.equal((await user('/reviews', 'POST', review)).status, 201);
  assert.equal((await user('/reviews', 'POST', review)).status, 409);
  const published = (await call('/reviews')).body.reviews[0];
  assert.equal(published.rating, 5);
  assert.equal(published.service, order.service);
  assert.ok(published.duration >= 0);
  assert.equal(published.order_id, undefined);
});

test('retired partner endpoints, trial quota, reset token and session invalidation', async t => {
  const { call, signup, takeReset } = await open(t);
  const email = 'partner@example.org';
  const user = await signup(email);
  assert.equal((await user('/key','POST',{})).status,404);
  assert.equal((await call('/v1/orders')).status,404);
  const payload = { service:'ig-reach',target,trial:true };
  assert.equal((await user('/orders','POST',payload)).body.cost,0);
  assert.equal((await user('/orders','POST',payload)).body.error,'trial_used');
  assert.equal((await call('/reset/request', 'POST', { email })).status, 202);
  const reset = takeReset(email);
  assert.equal(typeof reset, 'string');
  assert.equal((await call('/reset/confirm', 'POST', { token: reset, password: `${password}-new` })).status, 200);
  assert.equal((await call('/reset/confirm', 'POST', { token: reset, password })).status, 400);
  assert.equal((await user('/wallet')).status, 401);
  assert.equal((await call('/login', 'POST', { email, password })).status, 401);
  assert.equal((await call('/login', 'POST', { email, password: `${password}-new` })).status, 200);
});

test('demo credit is disabled when configured off', async t => {
  const { signup } = await open(t, { demo: false });
  const user = await signup('off@example.org');
  const payment = await user('/payments', 'POST', { amount: 500 });
  assert.equal((await user('/demo/confirm', 'POST', { id: payment.body.id })).status, 404);
  assert.equal((await user('/wallet')).body.balance, 0);
});

test('two-factor enrollment and rejection of reused TOTP codes', async t => {
  const { call, signup } = await open(t);
  const email = 'authenticator@example.org';
  const user = await signup(email);
  const { body: { secret } } = await user('/otp/setup', 'POST', {});
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret].map(character => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(byte => parseInt(byte, 2)));
  const step = Math.floor(Date.now() / 30000);
  function codeAt(index) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(index));
    const digest = createHmac('sha1', key).update(counter).digest();
    return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
  }
  const enrollmentCode = codeAt(step);
  assert.equal((await user('/otp/enable', 'POST', { otp: enrollmentCode })).status, 200);
  assert.equal((await user('/session')).body.user.otp, true);
  assert.equal((await call('/login', 'POST', { email, password })).body.error, 'otp_required');
  assert.equal((await call('/login', 'POST', { email, password, otp: enrollmentCode })).body.error, 'otp_invalid');
  assert.equal((await call('/login', 'POST', { email, password, otp: codeAt(step + 1) })).status, 200);
});

test('checkout settles only once, and a provider cancellation or partial order refunds undelivered units', async t => {
  const submissions = new Map();
  const integrations = {
    serviceRoutes: new Map([['ig-reach', 'test']]),
    providers: new Map([['test', {
      submit(order) { submissions.set(order.id, order.target); return { id: order.id }; },
      status(id) { return submissions.get(id).includes('partial') ? { status: 'partial', delivered: 25 } : { status: 'canceled' }; },
    }]]),
    methods: new Map([['card', { label: 'Card', checkout: payment => `https://checkout.example.org/${payment.id}` }]]),
  };
  const { call, signup } = await open(t, { demo: false, integrations, pollMs: 10, dispatchDelay: 0, statusDelay: 10 });
  const user = await signup('settlements@example.org');
  const outsider = await signup('another@example.org');
  const { body: payment } = await user('/payments', 'POST', { amount: 1000, method: 'card' });
  assert.equal((await outsider('/payments/checkout', 'POST', { id: payment.id })).status, 404);
  const first = await user('/payments/checkout', 'POST', { id: payment.id });
  const again = await user('/payments/checkout', 'POST', { id: payment.id });
  assert.equal(first.body.checkout, `https://checkout.example.org/${payment.id}`);
  assert.deepEqual(first.body, again.body);
  assert.equal((await user('/wallet')).body.balance, 0);
  const event = { eventId: 'gateway-event-1', paymentId: payment.id, amount: 1000, currency: 'USD', status: 'paid' };
  const signature = createHmac('sha256', webhookSecret).update(JSON.stringify(event)).digest('hex');
  const notify = () => call('/webhooks/payment', 'POST', event, { 'x-madar-signature': signature });
  assert.equal((await notify()).status, 200);
  assert.equal((await notify()).status, 200);
  const orderIds = [];
  for (const slug of ['partial', 'canceled']) {
    const order = await user('/orders', 'POST', { service: 'ig-reach', target: `https://www.instagram.com/${slug}/`, quantity: 100 });
    assert.equal(order.status, 201);
    assert.equal(order.body.cost, 300);
    orderIds.push(order.body.id);
  }
  let orders = [];
  const until = Date.now() + 2500;
  do {
    await pause(30);
    orders = await Promise.all(orderIds.map(async id => (await user(`/orders/${id}`)).body));
  } while (orders.some(order => !['partial', 'canceled'].includes(order.status)) && Date.now() < until);
  assert.deepEqual(orders.map(order => [order.status, order.delivered, order.refunded]), [['partial', 25, 225], ['canceled', 0, 300]]);
  assert.equal((await user('/orders')).body.stats.active, 0);
  const { body: wallet } = await user('/wallet');
  assert.equal(wallet.balance, 925);
  assert.deepEqual(wallet.ledger.filter(entry => entry.kind === 'refund').map(entry => entry.amount).sort(), [225, 300]);
});
