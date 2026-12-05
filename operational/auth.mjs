import { argon2, createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { audit, one, transaction } from './repository.mjs';
import { emailValid, passwordValid, requireRule, uuid } from './rules.mjs';

const derive = promisify(argon2);
const accessLife = 15 * 60;
const refreshLife = 14 * 86400;
const header = Buffer.from('{"alg":"dir","enc":"A256GCM","typ":"JWT"}').toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('hex');
const opaque = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export async function passwordHash(password, salt = randomBytes(16)) {
  const result = await derive('argon2id', { message: Buffer.from(password), nonce: salt, parallelism: 1, memory: 65536, passes: 3, tagLength: 32 });
  return `argon2id:${salt.toString('hex')}:${result.toString('hex')}`;
}

function equal(left, right) {
  return Buffer.byteLength(left) === Buffer.byteLength(right) && timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function sealAccess(key, user, sid) {
  const iat = Math.floor(Date.now()/1000);
  const claims = { iss:'madar', aud:'madar-api', sub:String(user.id), sid, iat, exp:iat+accessLife };
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(header));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(claims),'utf8'),cipher.final()]);
  return [header,'',iv.toString('base64url'),ciphertext.toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.');
}

function readAccess(key,value) {
  if (typeof value !== 'string' || value.length > 1000) return null;
  const parts = value.split('.');
  if (parts.length !== 5 || parts[0] !== header || parts[1] !== '') return null;
  try {
    const [iv,ciphertext,tag] = parts.slice(2).map(part=>Buffer.from(part,'base64url'));
    if (iv.length !== 12 || tag.length !== 16) return null;
    const cipher = createDecipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(header));
    cipher.setAuthTag(tag);
    const body = JSON.parse(Buffer.concat([cipher.update(ciphertext),cipher.final()]).toString('utf8'));
    const now = Math.floor(Date.now()/1000);
    return body.iss === 'madar' && body.aud === 'madar-api' && /^\d{1,19}$/.test(body.sub) && uuid(body.sid) &&
      Number.isInteger(body.iat) && body.iat <= now && body.exp === body.iat + accessLife && body.exp > now ? body : null;
  } catch { return null; }
}

function otpStep(secret, otp) {
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return null;
  const now = Math.floor(Date.now()/30000);
  for (const step of [now,now-1,now+1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const bytes = createHmac('sha1',Buffer.from(secret,'hex')).update(counter).digest();
    const number = (bytes.readUInt32BE(bytes.at(-1)&15)&0x7fffffff)%1000000;
    if (equal(String(number).padStart(6,'0'),otp)) return step;
  }
  return null;
}

async function consumeOtp(db, userId, secret, code) {
  const step = otpStep(secret,code);
  if (step === null) return false;
  return Boolean(await one(db, `INSERT INTO otp_used VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET step=excluded.step
    WHERE excluded.step>otp_used.step RETURNING step`, [userId,step]));
}

export const termsVersion='2026-11-19';

export function createAuth(pool, { jwtKey, publicOrigin, deliverReset, deliverVerification, production=false, revocations, report=()=>{} }) {
  if (typeof jwtKey !== 'string' || Buffer.byteLength(jwtKey) < 32) throw new Error('MADAR_JWT_SECRET must contain at least 32 bytes.');
  const sessionKey = createHash('sha256').update(jwtKey).digest();
  if (production && !deliverVerification) throw new Error('A verification email integration is required in production.');

  async function issue(db, user, context) {
    const refresh = token();
    const sid = randomUUID();
    await db.query(`INSERT INTO user_sessions(id,user_id,refresh_token_hash,ip_address,user_agent,expires_at)
      VALUES($1,$2,$3,$4,$5,now()+interval '14 days')`, [sid,user.id,digest(refresh),context.ip,context.agent]);
    return { access: sealAccess(sessionKey,user,sid), refresh };
  }

  function view(user) { return { id: String(user.id), name: user.display_name, username: user.username, email: user.email, role: user.role, otp: user.two_factor_enabled }; }

  async function signup(data, context) {
    requireRule(emailValid(data.email) && passwordValid(data.password) && typeof data.name === 'string' &&
      data.name.trim().length >= 2 && data.name.trim().length <= 80, 400, 'signup_invalid');
    requireRule(!production || data.acceptTerms===true,400,'terms_required');
    const email = data.email.toLowerCase();
    const username = data.username ?? `${email.split('@')[0].replace(/[^a-z0-9_]/g,'').slice(0,35) || 'user'}_${randomBytes(4).toString('hex')}`;
    requireRule(typeof username === 'string' && /^[\w]{3,50}$/.test(username), 400, 'signup_invalid');
    const encoded = await passwordHash(data.password);
    const result=await transaction(pool, async db => {
      const user = await one(db, `INSERT INTO users(username,email,display_name,password_hash,status,terms_version,terms_accepted_at)
        VALUES($1,$2,$3,$4,$5,$6::varchar,CASE WHEN $6::varchar IS NULL THEN NULL ELSE now() END) ON CONFLICT DO NOTHING RETURNING *`,
        [username.toLowerCase(),email,data.name.trim(),encoded,production ? 'PENDING' : 'ACTIVE',data.acceptTerms===true ? termsVersion : null]);
      requireRule(user,409,'email_exists');
      await audit(db,'ACCOUNT_CREATED','user',user.id,{ ...context,actor:user.id });
      if (production) return { pending:user };
      return { user:view(user), tokens:await issue(db,user,context) };
    });
    if (!result.pending) return result;
    await sendVerification(result.pending);
    return { verificationRequired:true };
  }

  async function sendVerification(user) {
    const proof=token();
    const staged=await one(pool,`INSERT INTO email_verifications(digest,user_id,expires_at) VALUES($1,$2,now()+interval '30 minutes')
      ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at,issued_at=clock_timestamp()
      WHERE email_verifications.issued_at<clock_timestamp()-interval '1 minute' RETURNING digest`,[digest(proof),user.id]);
    if (!staged) return;
    try { await deliverVerification({ email:user.email,link:`${publicOrigin}/verify-email#verify=${proof}` }); }
    catch (error) { report('mail.verify',error); }
  }

  async function resendVerification(email) {
    requireRule(emailValid(email),400,'email_invalid');
    if (!production) return;
    const user=await one(pool,`SELECT id,email FROM users WHERE email=$1 AND status IN ('ACTIVE','PENDING') AND email_verified_at IS NULL`,[email.toLowerCase()]);
    if (user) await sendVerification(user);
  }

  async function verifyEmail(value,context) {
    requireRule(production && opaque(value),400,'verification_invalid');
    return transaction(pool,async db=>{
      const proof=await one(db,'DELETE FROM email_verifications WHERE digest=$1 AND expires_at>now() RETURNING user_id',[digest(value)]);
      requireRule(proof,400,'verification_invalid');
      const user=await one(db,`UPDATE users SET email_verified_at=now(),status='ACTIVE',updated_at=now()
        WHERE id=$1 AND status IN ('ACTIVE','PENDING') AND email_verified_at IS NULL RETURNING id`,[proof.user_id]);
      requireRule(user,400,'verification_invalid');
      await audit(db,'EMAIL_VERIFIED','user',user.id,{ ...context,actor:user.id });
      return { ok:true };
    });
  }

  async function login(data, context) {
    const result = await transaction(pool, async db => {
      await db.query(`INSERT INTO login_attempts(ip_address) VALUES($1) ON CONFLICT(ip_address)
        DO UPDATE SET last_seen=clock_timestamp()`,[context.ip]);
      const { failures } = await one(db,`SELECT count(*)::int AS failures FROM audit_logs
        WHERE ip_address=$1 AND action_type='LOGIN_FAILED' AND created_at>clock_timestamp()-interval '15 minutes'`,[context.ip]);
      if (failures >= 5) return { failure:'rate_limited',status:429 };
      const valid = emailValid(data.email) && passwordValid(data.password);
      const user = valid && await one(db,'SELECT * FROM users WHERE email=$1',[data.email.toLowerCase()]);
      const salt = user ? Buffer.from(user.password_hash.split(':')[1],'hex') : Buffer.alloc(16);
      const candidate = valid ? await passwordHash(data.password,salt) : '';
      const validCredentials=user && equal(user.password_hash,candidate);
      if (production && validCredentials && !user.email_verified_at && ['PENDING','ACTIVE'].includes(user.status)) {
        return { failure:'verification_required',status:403 };
      }
      let failure = user?.status === 'ACTIVE' && validCredentials ? null : 'login_invalid';
      if (!failure) {
        const locked = await one(db,'SELECT * FROM users WHERE id=$1 FOR UPDATE',[user.id]);
        if (locked.password_hash !== user.password_hash || locked.status !== 'ACTIVE' || locked.two_factor_enabled !== user.two_factor_enabled) failure = 'login_invalid';
      }
      if (!failure && user.two_factor_enabled) {
        if (!data.otp) return { failure:'otp_required',status:401 };
        if (!await consumeOtp(db,user.id,user.two_factor_secret,data.otp)) failure = 'otp_invalid';
      }
      if (failure) {
        await audit(db,'LOGIN_FAILED','user',user?.id ?? null,context);
        return { failure,status:401 };
      }
      await audit(db,'LOGIN_SUCCEEDED','user',user.id,{ ...context,actor:user.id });
      return { user:view(user), tokens:await issue(db,user,context) };
    });
    requireRule(!result.failure,result.status,result.failure);
    return result;
  }

  async function refresh(value) {
    requireRule(opaque(value),401,'unauthorized');
    return transaction(pool, async db => {
      const row = await one(db, `SELECT u.*,s.id AS session_id,s.expires_at FROM user_sessions s JOIN users u ON u.id=s.user_id
        WHERE s.refresh_token_hash=$1 AND NOT s.is_revoked AND s.expires_at>now() AND u.status='ACTIVE'
        AND (NOT $2::boolean OR u.email_verified_at IS NOT NULL) FOR UPDATE OF s`,[digest(value),production]);
      requireRule(row && !await revocations?.has(row.session_id),401,'unauthorized');
      const next = token();
      await db.query('UPDATE user_sessions SET refresh_token_hash=$2 WHERE id=$1',[row.session_id,digest(next)]);
      return { access:sealAccess(sessionKey,row,row.session_id),refresh:next, remaining:Math.max(1,Math.floor((new Date(row.expires_at)-Date.now())/1000)) };
    });
  }

  async function account(value) {
    const payload = readAccess(sessionKey,value);
    if (!payload || await revocations?.has(payload.sid)) return null;
    return await one(pool, `SELECT u.* FROM users u JOIN user_sessions s ON s.user_id=u.id
      WHERE u.id=$1 AND s.id=$2 AND NOT s.is_revoked AND s.expires_at>now() AND u.status='ACTIVE'
      AND (NOT $3::boolean OR u.email_verified_at IS NOT NULL)`,[payload.sub,payload.sid,production]) ?? null;
  }

  async function logout(access, refresh, context) {
    const parsed = readAccess(sessionKey,access);
    if (!parsed && !opaque(refresh)) return;
    const sid = await transaction(pool, async db => {
      const revoked = parsed ? await one(db,`UPDATE user_sessions SET is_revoked=true WHERE NOT is_revoked AND id=$1 RETURNING id,user_id`,[parsed.sid]) :
        await one(db,`UPDATE user_sessions SET is_revoked=true WHERE NOT is_revoked AND refresh_token_hash=$1 RETURNING id,user_id`,[digest(refresh)]);
      if (revoked) await audit(db,'LOGOUT','user',revoked.user_id,{ ...context,actor:revoked.user_id });
      return revoked?.id;
    });
    if (sid && revocations) await revocations.add(sid,refreshLife).catch(error=>report('session.revocation',error));
  }

  async function requestReset(email) {
    requireRule(emailValid(email),400,'email_invalid');
    if (!deliverReset) return;
    const user = await one(pool,'SELECT id,email FROM users WHERE email=$1 AND status=\'ACTIVE\'',[email.toLowerCase()]);
    if (!user) return;
    const reset = token();
    await pool.query(`INSERT INTO password_resets VALUES($1,$2,now()+interval '15 minutes') ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at`,[digest(reset),user.id]);
    Promise.resolve().then(() => deliverReset({ email:user.email,link:`${publicOrigin}/reset-password#reset=${reset}` })).catch(error=>report('mail.reset',error));
  }

  async function confirmReset(data, context) {
    requireRule(opaque(data.token) && passwordValid(data.password),400,'reset_invalid');
    const encoded = await passwordHash(data.password);
    await transaction(pool,async db => {
      const reset = await one(db,'DELETE FROM password_resets WHERE digest=$1 AND expires_at>now() RETURNING user_id',[digest(data.token)]);
      requireRule(reset,400,'reset_invalid');
      await db.query('UPDATE users SET password_hash=$2,updated_at=now() WHERE id=$1',[reset.user_id,encoded]);
      await db.query('UPDATE user_sessions SET is_revoked=true WHERE user_id=$1',[reset.user_id]);
      await audit(db,'PASSWORD_RESET','user',reset.user_id,{ ...context,actor:reset.user_id });
    });
  }

  async function setupOtp(user) {
    requireRule(!user.two_factor_enabled,409,'otp_enabled');
    const raw = randomBytes(20);
    await pool.query(`INSERT INTO otp_pending VALUES($1,$2,now()+interval '10 minutes') ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,expires_at=excluded.expires_at`,[user.id,raw.toString('hex')]);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bits = [...raw].map(byte => byte.toString(2).padStart(8,'0')).join('');
    return bits.match(/.{5}/g).map(group => alphabet[parseInt(group,2)]).join('');
  }

  async function enableOtp(user, code, sid, context) {
    await transaction(pool, async db => {
      const current = await one(db,'SELECT two_factor_enabled FROM users WHERE id=$1 FOR UPDATE',[user.id]);
      const pending = await one(db,'DELETE FROM otp_pending WHERE user_id=$1 AND expires_at>now() RETURNING secret',[user.id]);
      requireRule(!current.two_factor_enabled && pending,400,'otp_setup_invalid');
      requireRule(await consumeOtp(db,user.id,pending.secret,code),401,'otp_invalid');
      await db.query('UPDATE users SET two_factor_enabled=true,two_factor_secret=$2,updated_at=now() WHERE id=$1',[user.id,pending.secret]);
      await db.query('UPDATE user_sessions SET is_revoked=true WHERE user_id=$1 AND id<>$2',[user.id,sid]);
      await audit(db,'OTP_ENABLED','user',user.id,{ ...context,actor:user.id });
    });
  }

  return { view, signup, login, refresh, account, logout, requestReset, confirmReset, resendVerification, verifyEmail, setupOtp, enableOtp,
    sessionId: value => readAccess(sessionKey,value)?.sid };
}

export function cookies(tokens) {
  const flags = 'Path=/api; HttpOnly; Secure; SameSite=Strict';
  return [`madar_access=${tokens?.access ?? ''}; ${flags}; Max-Age=${tokens ? accessLife : 0}`,
    `madar_refresh=${tokens?.refresh ?? ''}; ${flags}; Max-Age=${tokens ? tokens.remaining ?? refreshLife : 0}`];
}
