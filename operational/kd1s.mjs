export const providerUrl='https://kd1s.com/api/v2';

export class PlacementRejected extends Error {}

export class ProviderApiClient {
  #key;
  constructor(key) {
    if (!key?.trim()) throw new Error('Missing KD1S provider credential');
    this.#key=key;
  }

  async #request(action,fields={}) {
    const response=await fetch(providerUrl,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      body:new URLSearchParams({key:this.#key,action,...fields})
    });
    const data=await response.json();
    if (response.ok && typeof data?.error==='string' && action==='add') {
      throw new PlacementRejected(data.error.replaceAll(this.#key,'[redacted]').slice(0,240));
    }
    if (!response.ok || !data || typeof data!=='object' || data.error) throw new Error('KD1S provider request failed: '+action);
    return data;
  }
  fetchServices() { return this.#request('services'); }
  getBalance() { return this.#request('balance'); }
  async placeOrder(service,link,quantity) {
    const result=await this.#request('add',{service,link,quantity});
    if (!/^\d{1,50}$/.test(String(result.order)) || (typeof result.order==='number' && !Number.isSafeInteger(result.order))) throw new Error('Missing KD1S order reference');
    return {id:String(result.order)};
  }
  async getOrdersStatus(ids) {
    const orders=[];
    for (let i=0;i<ids.length;i+=100) {
      const batch=ids.slice(i,i+100);
      const data=await this.#request('status',{orders:batch.join(',')});
      for (const id of batch) {
        const row=data[id];
        if (!row || row.error || typeof row.status!=='string') continue;
        const count=value=>/^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
        orders.push({id,status:row.status.trim().toUpperCase().replace(/\s+/g,'_'),remains:count(row.remains),start_count:count(row.start_count)});
      }
    }
    return {orders};
  }
  async services() {
    const list=await this.fetchServices();
    if (!Array.isArray(list)) throw new Error('Invalid KD1S catalog');
    return list.filter(row=>row?.type==='Default' && /^\d{1,6}(?:\.\d{1,4})?$/.test(String(row.rate)) &&
      typeof row.name==='string' && row.name.trim() && row.name.length<=255 &&
      /^[\w.-]{1,100}$/.test(String(row.service ?? '')) && Number.isSafeInteger(Number(row.min)) &&
      Number(row.min)>0 && Number(row.min)<=2147483647 && Number.isSafeInteger(Number(row.max)) && Number(row.max)>=Number(row.min)
    ).map(row=>({
      ...row,category:row.category?.trim() || 'General',
      max:Number.isSafeInteger(Number(row.max)) ? Math.min(Number(row.max),2147483647) : row.max
    }));
  }
  balance() { return this.getBalance(); }
  submit(order) { return this.placeOrder(order.provider_service_id,order.target,order.quantity); }
  statuses(ids) { return this.getOrdersStatus(ids); }
  get singleAttempt() { return true; }
}
