import { randomUUID } from 'node:crypto';
import { audit,one,rows,transaction } from './repository.mjs';
import { requireRule,formatMoney,toUnits,roundRatio } from './rules.mjs';

// Evaluate the deadline on every catalog read and inside the locked checkout query.
const sale = "s.is_discounted AND (s.discount_ends_at IS NULL OR s.discount_ends_at > clock_timestamp())";
export const effectiveRate = `CASE WHEN ${sale} THEN s.price ELSE s.original_price END`;

function percentage(value,max) {
  requireRule(/^\d{1,6}(?:\.\d{1,2})?$/.test(String(value)) && Number(value)<=max,400,'percentage_invalid');
  return BigInt(Math.round(Number(value)*100));
}
function retail(cost,markup) {
  const result=roundRatio(cost*(10000n+markup),10000n);
  requireRule(result<=9999999999n,400,'amount_invalid');
  return formatMoney(result);
}

export function providerCatalog(pool,integrations) {
  async function lookup(id) {
    requireRule(/^[1-9]\d{0,8}$/.test(String(id)),400,'provider_invalid');
    const provider=await one(pool,"SELECT * FROM providers WHERE id=$1 AND status='ACTIVE'",[id]);
    const adapter=provider && integrations.providers.get(provider.code);
    requireRule(adapter?.services,503,'provider_unavailable');
    requireRule(provider.currency==='USD',400,'currency_invalid');
    let list;
    try { list=await adapter.services(); } catch { requireRule(false,502,'provider_unavailable'); }
    requireRule(Array.isArray(list),502,'catalog_invalid');
    const seen=new Set();
    return list.map(row=>{
      const key=String(row?.service ?? '');
      const min=Number(row?.min),max=Number(row?.max);
      requireRule(/^[\w.-]{1,100}$/.test(key) && !seen.has(key) && typeof row.name==='string' && row.name.trim().length>0 &&
        row.name.length<=255 && typeof row.category==='string' && row.category.trim().length>0 && row.category.length<=100 &&
        Number.isSafeInteger(min) && min>0 && Number.isSafeInteger(max) && max>=min && max<=2147483647,502,'catalog_invalid');
      seen.add(key);
      const cost=toUnits(row.rate);
      requireRule(cost>=0n && cost<=9999999999n,502,'catalog_invalid');
      return { key,name:row.name.trim(),category:row.category.trim(),rate:formatMoney(cost),min,max };
    });
  }

  async function compare(id) {
    const remote=await lookup(id);
    const added=new Set((await rows(pool,'SELECT provider_service_id FROM services WHERE provider_id=$1',[id])).map(s=>s.provider_service_id));
    return remote.map(s=>({...s,added:added.has(s.key)}));
  }

  async function importService(id,data,context) {
    const markup=percentage(data.markup,999999);
    const item=(await lookup(id)).find(row=>row.key===data.key);
    requireRule(item,404,'service_invalid');
    return transaction(pool,async db=>{
      requireRule(await one(db,"SELECT id FROM providers WHERE id=$1 AND status='ACTIVE' FOR UPDATE",[id]),409,'provider_unavailable');
      requireRule(!await one(db,'SELECT id FROM services WHERE provider_id=$1 AND provider_service_id=$2',[id,item.key]),409,'already_imported');
      const row=await one(db,`INSERT INTO services(code,category_name,service_name,name_ar,icon,provider_id,provider_service_id,
        rate_per_1000,cost_per_1000,min_quantity,max_quantity,pricing_unit,markup_percentage)
        VALUES($1,$2,$3,$3,'◆',$4,$5,$6,$7,$8,$9,1000,$10) RETURNING id,code`,
        [randomUUID(),item.category,item.name,id,item.key,retail(toUnits(item.rate),markup),item.rate,item.min,item.max,data.markup]);
      await audit(db,'SERVICE_IMPORTED','service',row.id,context,{ provider:id,key:item.key });
      return row;
    });
  }

  async function sync(id) {
    const remote=new Map((await lookup(id)).map(row=>[row.key,row]));
    await transaction(pool,async db=>{
      if (!await one(db,"SELECT id FROM providers WHERE id=$1 AND status='ACTIVE' FOR UPDATE",[id])) return;
      for (const service of await rows(db,'SELECT * FROM services WHERE provider_id=$1 FOR UPDATE',[id])) {
        const item=remote.get(service.provider_service_id);
        let price=service.rate_per_1000,markup=service.markup_percentage;
        if (item && service.auto_sync_price && item.rate!==service.cost_per_1000) {
          // Existing hand-priced services have no recorded margin. Preserve their price on first sync.
          if (markup===null && toUnits(item.rate)>0n) {
            const cost=toUnits(service.cost_per_1000) || toUnits(item.rate);
            const margin=roundRatio(toUnits(price)*10000n,cost)-10000n;
            if (margin>=0n && margin<=99999999n) markup=Number(margin)/100;
          }
          if (markup!==null && (service.markup_percentage!==null || toUnits(service.cost_per_1000)>0n)) price=retail(toUnits(item.rate),percentage(markup,999999.99));
        }
        await db.query(`UPDATE services SET provider_available=$2,cost_per_1000=$3,rate_per_1000=$4,markup_percentage=$5 WHERE id=$1`,
          [service.id,Boolean(item),item && service.auto_sync_price ? item.rate : service.cost_per_1000,price,markup]);
      }
    });
  }
  return { compare,importService,sync };
}

export async function discount(pool,id,data,context) {
  requireRule(/^[1-9]\d{0,8}$/.test(id) && ['off','percent','fixed'].includes(data.mode),400,'service_invalid');
  return transaction(pool,async db=>{
    const service=await one(db,'SELECT * FROM services WHERE id=$1 FOR UPDATE',[id]);
    requireRule(service,404,'service_invalid');
    const on=data.mode!=='off';
    const ends=on && data.ends ? new Date(data.ends) : null;
    requireRule(!ends || ends.getTime()>Date.now(),400,'deadline_invalid');
    let percent=null,fixed=null;
    if (on) {
      const base=toUnits(service.original_price);
      requireRule(base>0n,400,'amount_invalid');
      if (data.mode==='fixed') {
        const value=toUnits(data.value);
        requireRule(value>=0n && value<base,400,'amount_invalid');
        fixed=formatMoney(value);
        percent=Number(roundRatio((base-value)*10000n,base))/100;
      } else {
        const points=percentage(data.value,100);
        requireRule(points>0n,400,'percentage_invalid');
        percent=Number(points)/100;
      }
    }
    await db.query('UPDATE services SET is_discounted=$2,discount_percentage=$3,fixed_sale_price=$4,discount_ends_at=$5 WHERE id=$1',
      [id,on,percent,fixed,ends]);
    await audit(db,'SERVICE_DISCOUNT_CHANGED','service',id,context,{ mode:data.mode,percent,fixed,ends });
    return { ok:true };
  });
}
