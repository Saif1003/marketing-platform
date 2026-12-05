import test from 'node:test';
import assert from 'node:assert/strict';
import {ProviderApiClient,PlacementRejected,providerUrl} from './operational/kd1s.mjs';

test('KD1S v2 form actions, catalog eligibility, explicit rejection and batched status',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,providerUrl);
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    const data=Object.fromEntries(options.body);
    assert.equal(data.key,'test-only');
    calls.push(data);
    const replies={services:[{type:'Default',name:'Example',service:'1',rate:'1.0000',min:1,category:' ',max:'9999999999'},{type:'Custom Comments'}],balance:{currency:'USD',balance:'5.50'},
      add:data.service==='bad'?{error:'Incorrect service ID'}:{order:23501},status:{23501:{status:'In progress',remains:'50',start_count:'10'}}};
    return Response.json(replies[data.action]);
  });
  const api=new ProviderApiClient('test-only');
  assert.deepEqual(await api.services(),[{type:'Default',name:'Example',service:'1',rate:'1.0000',min:1,category:'General',max:2147483647}]);
  assert.equal((await api.balance()).currency,'USD');
  assert.deepEqual(await api.placeOrder('1','https://example.org/a',100),{id:'23501'});
  assert.deepEqual(calls.at(-1),{key:'test-only',action:'add',service:'1',link:'https://example.org/a',quantity:'100'});
  await assert.rejects(api.placeOrder('bad','https://example.org/a',100),PlacementRejected);
  const ids=Array.from({length:101},(_,i)=>String(23501+i));
  assert.deepEqual((await api.statuses(ids)).orders,[{id:'23501',status:'IN_PROGRESS',remains:50,start_count:10}]);
  assert.deepEqual(calls.slice(-2).map(c=>c.orders.split(',').length),[100,1]);
});
