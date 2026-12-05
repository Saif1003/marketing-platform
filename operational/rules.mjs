import { isIP } from 'node:net';

export class Fault extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
export function requireRule(condition, status, code) {
  if (!condition) throw new Fault(status, code);
}

export const MAX_UNITS = 999999999999n;
export function toUnits(value) {
  const match = /^(-?)(\d{1,8})(?:\.(\d{1,4}))?$/.exec(String(value));
  requireRule(match, 400, 'amount_invalid');
  const units = BigInt(match[2]) * 10000n + BigInt((match[3] ?? '').padEnd(4, '0'));
  return match[1] ? -units : units;
}
export function formatMoney(units) {
  const sign = units < 0n ? '-' : '';
  const absolute = units < 0n ? -units : units;
  return `${sign}${absolute / 10000n}.${String(absolute % 10000n).padStart(4, '0')}`;
}
export function roundRatio(numerator, denominator) { return (numerator + denominator / 2n) / denominator; }
export const cents = value => Number(value) * 100;
export const uuid = value => typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
export const numericId = value => typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
export const emailValid = email => typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const passwordValid = secret => typeof secret === 'string' && secret.length >= 12 && secret.length <= 128;

const domains = { instagram: ['instagram.com'], tiktok: ['tiktok.com'], youtube: ['youtube.com','youtu.be'], facebook: ['facebook.com','fb.watch'],
  telegram: ['t.me','telegram.me'], x: ['x.com','twitter.com'] };
export function publicTarget(value, category) {
  requireRule(typeof value === 'string' && value.length <= 2048, 400, 'target_invalid');
  let url;
  try { url = new URL(value.trim()); } catch { throw new Fault(400, 'target_invalid'); }
  const host = url.hostname;
  requireRule(url.protocol === 'https:' && !url.username && !url.password && !url.port && host.includes('.') && !isIP(host) &&
    !/\.(local|localhost|internal|test|invalid)$/.test(host), 400, 'target_invalid');
  const allowed = Object.hasOwn(domains,category) ? domains[category] : undefined;
  requireRule(!allowed || allowed.some(domain => host === domain || host.endsWith(`.${domain}`)), 400, 'target_invalid');
  const video = category === 'youtube' && url.pathname === '/watch' ? url.searchParams.get('v') : null;
  url.search = ''; url.hash = '';
  if (video) {
    requireRule(/^[\w-]{11}$/.test(video), 400, 'target_invalid');
    url.searchParams.set('v', video);
  }
  return url.href;
}

export function proofUrl(value, origin) {
  requireRule(origin && typeof value === 'string' && value.length <= 2000, 400, 'proof_invalid');
  let url;
  try { url = new URL(value); } catch { throw new Fault(400, 'proof_invalid'); }
  requireRule(url.origin === origin && url.protocol === 'https:' && !url.username && !url.password && !url.hash, 400, 'proof_invalid');
  return url.href;
}
