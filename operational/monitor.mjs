export function createReporter(destination, { send=fetch, log=console.error } = {}) {
  let endpoint;
  try { endpoint=destination ? new URL(destination) : null; } catch { throw new Error('Invalid MADAR_ERROR_WEBHOOK URL.'); }
  if (endpoint && (endpoint.protocol!=='https:' || endpoint.username || endpoint.password || endpoint.hash)) throw new Error('The error webhook must use HTTPS.');
  const recent=new Map();
  return (scope,error)=>{
    const code=typeof error?.code==='string' && /^[A-Z\d_]{1,32}$/.test(error.code) ? error.code : undefined;
    const name=typeof error?.name==='string' && /^[A-Za-z\d_]{1,48}$/.test(error.name) ? error.name : 'Error';
    const frame=typeof error?.stack==='string' ? /[\\/]operational[\\/]([\w-]+\.mjs):(\d+):(\d+)/.exec(error.stack)?.slice(1).join(':') : undefined;
    const event={ timestamp:new Date().toISOString(),service:'madar',level:'error',scope,name,code,frame };
    log(JSON.stringify(event));
    if (!endpoint) return;
    const fingerprint=JSON.stringify([scope,name,code,frame]);
    const now=Date.now();
    for (const [key,expires] of recent) if (expires<=now) recent.delete(key);
    if (recent.has(fingerprint) || recent.size>=100) return;
    recent.set(fingerprint,now+60000);
    Promise.resolve().then(()=>send(endpoint,{ method:'POST',headers:{ 'Content-Type':'application/json' },body:JSON.stringify(event),
      redirect:'error',signal:AbortSignal.timeout(3500) })).then(response=>{
      if (!response.ok) throw new Error();
      return response.body?.cancel();
    }).catch(()=>log(JSON.stringify({ service:'madar',level:'error',scope:'monitor.delivery' })));
  };
}
