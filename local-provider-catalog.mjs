import { readFile,writeFile,rename } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ProviderApiClient } from './operational/kd1s.mjs';

export async function localProviderCatalog(directory,key) {
  const path=join(directory,'kd1s-services.json');
  const api=new ProviderApiClient(key);
  let current=new Map();
  function install(rows) {
    current=new Map(rows.map(row=>{
      const service={id:'kd1s-'+row.service,icon:'◆',group:row.category,ar:row.name,en:row.name,
        ratePer1000:Number(row.rate)*100,price:Number(row.rate)/10,pricingUnit:1000,min:Number(row.min),max:Number(row.max),trial:false};
      return [service.id,service];
    }));
  }
  async function refresh() {
    const rows=await api.services();
    const temp=path+'.'+randomUUID()+'.tmp';
    await writeFile(temp,JSON.stringify(rows),{mode:0o600});
    await rename(temp,path);
    install(rows);
  }
  const retry=()=>refresh().catch(()=>console.warn('Provider catalog refresh unavailable.'));
  try { install(JSON.parse(await readFile(path,'utf8'))); void retry(); }
  catch { await refresh(); }
  setInterval(retry,6*60*60*1000).unref();
  return {current:()=>current};
}
