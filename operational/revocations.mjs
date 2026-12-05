export function redisRevocations(endpoint, token) {
  if (!endpoint && !token) return undefined;
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || !token) throw new Error('Configure a Redis HTTPS endpoint and access token.');
  async function command(args) {
    const response = await fetch(url, {
      method:'POST',redirect:'error',signal:AbortSignal.timeout(3000),
      headers:{ Authorization:'Bearer '+token,'Content-Type':'application/json' },body:JSON.stringify(args)
    });
    if (!response.ok) throw new Error('Redis session service unavailable');
    const reply = await response.json();
    if (reply.error || reply.result === undefined) throw new Error('Redis session command failed');
    return reply.result;
  }
  const key = sid => 'kd1s:revoked:'+sid;
  return {
    has:async sid => (await command(['EXISTS',key(sid)])) === 1,
    add:(sid,ttl) => command(['SET',key(sid),'1','EX',ttl])
  };
}
