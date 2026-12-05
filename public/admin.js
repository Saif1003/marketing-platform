const node=id=>document.getElementById(id);
const section=location.pathname.split('/')[2] ?? 'deposits';
const names={ deposits:'طلبات الشحن اليدوي',services:'الخدمات والأسعار',providers:'المزودون', 'audit-logs':'سجل التدقيق' };
const statusText={ ACTIVE:'نشط',DISABLED:'معطّل' };
let items=[];
let providers=[];
let comparing=null;
let remoteItems=[];
let auditQuery=new URLSearchParams();
let adminAuthTried=false;
const dialog=node('admin-dialog');
const escape=value=>String(value ?? '').replace(/[&<>"']/g,character=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[character]));
const date=value=>value ? new Intl.DateTimeFormat('ar-IQ',{ dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Baghdad' }).format(new Date(value)) : '—';
const button=(label,action,id,kind='secondary')=>`<button type="button" class="button ${kind}" data-action="${action}" data-id="${escape(id)}">${label}</button>`;
const field=(label,input)=>`<label class="field"><span>${label}</span>${input}</label>`;
const option=(value,label,current)=>`<option value="${escape(value)}" ${String(value)===String(current) ? 'selected' : ''}>${escape(label)}</option>`;
const table=(headers,rows)=>`<div class="panel admin-table"><table><thead><tr>${headers.map(header=>`<th scope="col">${header}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td data-label="${headers[i]}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const say=value=>{ node('admin-status').textContent=value; };

async function api(path,method='GET',data,retry=true) {
  const response=await fetch(`/api${path}`,{ method,headers:data ? { 'Content-Type':'application/json' } : {},body:data ? JSON.stringify(data) : undefined });
  const result=await response.json();
  if (response.status===401 && retry && !adminAuthTried) {
    adminAuthTried=true;
    try { await api('/refresh','POST',{},false); } catch { throw new Error('unauthorized'); }
    return api(path,method,data,false);
  }
  if (!response.ok) throw new Error(result.error);
  adminAuthTried=false;
  return result;
}

function page() {
  if (section==='deposits') return table(['العميل','المبلغ (USD)','الإيصال','التاريخ','المراجعة'],items.map(item=>[
    `${escape(item.username)}<br><bdi>${escape(item.email)}</bdi>`,`<bdi>${escape(item.amount)}</bdi>`,
    `<a href="${escape(item.proof_image_url)}" target="_blank" rel="noreferrer noopener"><img class="proof-thumb" src="${escape(item.proof_image_url)}" alt="إيصال التحويل" loading="lazy"></a>`,date(item.created_at),
    `<div class="actions">${button('موافقة','approve',item.public_id,'primary')}${button('رفض','reject',item.public_id)}</div>`,
  ]));
  if (section==='services') return table(['الخدمة','المزوّد','سعر الألف (USD)','تكلفة الألف (USD)','حدود الكمية','الحالة','الإدارة'],items.map(item=>[
    escape(item.service_name),escape(item.provider ?? '—'),(Number(item.effective)<Number(item.rate_per_1000) ? `<span class="sale-price"><del>${escape(item.rate_per_1000)}</del><strong>${escape(item.effective)}</strong></span>` : escape(item.rate_per_1000)),escape(item.cost_per_1000),`${item.min_quantity} – ${item.max_quantity}`,(item.provider_available ? statusText[item.status] : 'غير متاحة لدى المزود'),
    `<div class="actions">${button('الخصم','discount',item.id)}${button('تعديل','edit',item.id,'primary')}${button(item.status==='ACTIVE' ? 'تعطيل' : 'تفعيل','toggle',item.id)}</div>`,
  ]));
  if (section==='providers' && comparing) return `<h2>خدمات ${escape(items.find(p=>String(p.id)===comparing)?.name)}</h2>${button('العودة إلى المزودين','back','')}${table(['الخدمة','الفئة','التكلفة لكل ألف (USD)','الكمية','المتجر'],remoteItems.map(row=>[escape(row.name),escape(row.category),escape(row.rate),`${row.min} – ${row.max}`,row.added ? 'مضافة' : button('إضافة لمتجري','import',row.key,'primary')]))}`;
  if (section==='providers') return table(['المزوّد','الرصيد','حد التنبيه','آخر فحص','الحالة','الإدارة'],items.map(item=>[
    escape(item.name),`<bdi>${escape(item.balance ?? '—')} ${escape(item.currency)}</bdi>`,escape(item.low_balance_threshold),date(item.last_balance_check),statusText[item.status],
    `<div class="actions">${item.status==='ACTIVE' ? button('استيراد الخدمات','compare',item.id,'primary') : ''}${button('تعديل الحد','edit',item.id)}${button(item.status==='ACTIVE' ? 'تعطيل' : 'تفعيل','toggle',item.id)}</div>`,
  ]));
  const query=`<form class="actions audit-filters" id="audit-filter">${field('اسم المستخدم','<input name="actor" maxlength="50" dir="ltr">')}${field('نوع الحركة','<input name="action" maxlength="100" dir="ltr">')}${field('عنوان IP','<input name="ip" maxlength="45" dir="ltr">')}<button class="button primary">تصفية</button></form>`;
  const grid=table(['المشرف أو الحساب','نوع العملية','السجل','عنوان IP','التاريخ','التفاصيل'],items.map(item=>[
    escape(item.actor ?? 'النظام'),escape(item.action_type),escape(`${item.target_entity ?? '—'} ${item.entity_id ?? ''}`),`<bdi>${escape(item.ip ?? '—')}</bdi>`,date(item.created_at),
    `<details><summary>عرض</summary><pre class="code" dir="ltr">${escape(JSON.stringify(item.details ?? {},null,2))}</pre></details>`,
  ]));
  return `${query}${grid}${items.length===100 ? button('السجلات الأقدم','older',items.at(-1).id) : ''}`;
}

async function load() {
  say('جارٍ التحميل…');
  try {
    const result=await api(`/admin/${section}${auditQuery.size ? `?${auditQuery}` : ''}`);
    items=result.items;
    if (comparing) remoteItems=(await api('/admin/providers/'+comparing+'/fetch-services')).items;
    providers=result.providers ?? [];
    node('admin-content').innerHTML=page();
    const filter=node('audit-filter');
    if (filter) for (const key of ['actor','action','ip']) filter.elements[key].value=auditQuery.get(key) ?? '';
    say(comparing && !remoteItems.length ? 'كتالوج المزود فارغ.' : items.length ? '' : 'لا توجد سجلات للعرض.');
  } catch (error) {
    say(error.message==='forbidden' ? 'هذه الصفحة مخصّصة للمشرفين.' : error.message==='unauthorized' ? 'سجّل الدخول بحساب مشرف للمتابعة.' : 'تعذّر تحميل الصفحة.');
    if (comparing) {
      comparing=null;
      node('admin-content').innerHTML=page();
      say('تعذّر جلب كتالوج المزود. تحقق من الاتصال وعملة التسعير ثم أعد المحاولة.');
    }
    if (error.message==='unauthorized') node('admin-content').innerHTML='<a class="button primary" href="/sign-in">تسجيل الدخول</a>';
  }
}

function showForm(title,fields,label,handler) {
  dialog.querySelector('section').innerHTML=`<h2 id="review-title">${title}</h2><form class="form">${fields}<p role="alert" class="form-error" hidden></p><div class="actions"><button class="button primary" type="submit">${label}</button><button class="button secondary" type="button" data-action="close">إغلاق</button></div></form>`;
  const form=dialog.querySelector('form');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const submit=form.querySelector('[type=submit]');
    const failure=form.querySelector('[role=alert]');
    submit.disabled=true;
    failure.hidden=true;
    try { await handler(Object.fromEntries(new FormData(form))); dialog.close(); await load(); }
    catch (error) {
      failure.textContent=error.message==='deposit_final' ? 'سبق اتخاذ قرار في هذا الطلب.' : 'تعذّر حفظ التغيير. راجع القيم المدخلة.';
      failure.hidden=false;
    } finally { submit.disabled=false; }
  });
  dialog.showModal();
}

function edit(item) {
  const value=(name,type,raw,attributes='')=>`<input name="${name}" type="${type}" dir="ltr" value="${escape(raw)}" ${attributes} required>`;
  const mass='min="0" step="0.0001"';
  const path=`/admin/${section}/${item.id}`;
  if (section==='providers') return showForm('حد تنبيه الرصيد',field('الحد',value('threshold','number',item.low_balance_threshold,mass)), 'حفظ',
    data=>api(path,'PATCH',{ status:item.status,threshold:data.threshold }));
  const placement=`<select name="provider">${option('','بدون مزوّد',item.provider_id ?? '')}${providers.map(provider=>option(provider.id,provider.name,item.provider_id)).join('')}</select>`;
  const fields=field('مزامنة السعر تلقائياً',`<input type="checkbox" name="autoSync" ${item.auto_sync_price ? 'checked' : ''}>`)+
    field('هامش الربح للمزامنة (%)',`<input type="number" name="markup" min="0" max="999999.99" step="0.01" value="${escape(item.markup_percentage)}">`)+field('سعر البيع الأصلي لكل ألف',value('rate','number',item.rate_per_1000,mass))+
    field('التكلفة لكل ألف',value('cost','number',item.cost_per_1000,mass))+
    field('أقل كمية',value('min','number',item.min_quantity,'min="1" step="1"'))+
    field('أعلى كمية',value('max','number',item.max_quantity,'min="1" step="1"'))+field('المزوّد',placement)+
    field('رمز الخدمة لدى المزوّد',`<input name="providerService" value="${escape(item.provider_service_id)}" maxlength="100" dir="ltr">`);
  showForm('تعديل الخدمة',fields,'حفظ',data=>api(path,'PATCH',{ ...data, autoSync:data.autoSync==='on',markup:data.markup || null,status:item.status,min:Number(data.min),max:Number(data.max),provider:data.provider || null }));
}

document.addEventListener('click',async event=>{
  const target=event.target.closest('[data-action]');
  if (!target) return;
  const { action,id }=target.dataset;
  if (action==='close') return dialog.close();
  if (action==='older') { auditQuery.set('before',id); return load(); }
  if (['approve','reject'].includes(action)) {
    const item=items.find(deposit=>deposit.public_id===id);
    const fields=action==='approve' ? `<p>إضافة <bdi>${escape(item.amount)} USD</bdi> إلى رصيد ${escape(item.username)}.</p>` :
      field('سبب الرفض','<textarea name="reason" required minlength="3" maxlength="500"></textarea>');
    return showForm(action==='approve' ? 'تأكيد الشحن' : 'رفض الشحن',fields,action==='approve' ? 'تأكيد الموافقة' : 'تأكيد الرفض',
      data=>api(`/admin/deposits/${id}`,'PATCH',{ decision:action,reason:data.reason }));
  }
  const item=items.find(record=>String(record.id)===id);
  if (action==='back') { comparing=null; return load(); }
  if (action==='compare') { comparing=id; return load(); }
  if (action==='import') {
    const row=remoteItems.find(s=>s.key===id);
    return showForm('استيراد الخدمة',`<p>${escape(row.name)} · ${escape(row.rate)} USD / 1000</p>`+
      field('هامش الربح (%)','<input type="number" name="markup" value="50" step="0.01" min="0" max="999999" required>'),'إضافة لمتجري',
      data=>api('/admin/providers/'+comparing+'/import','POST',{ key:id,markup:data.markup }));
  }
  if (action==='discount') {
    const mode=item.is_discounted ? (item.fixed_sale_price===null ? 'percent' : 'fixed') : 'off';
    const end=item.discount_ends_at ? new Date(item.discount_ends_at) : null;
    const local=end ? new Date(end.getTime()-end.getTimezoneOffset()*60000).toISOString().slice(0,16) : '';
    return showForm('خصم الخدمة',`<p>${escape(item.service_name)} · السعر الأصلي ${escape(item.rate_per_1000)} USD لكل ألف</p>`+
      field('نوع الخصم',`<select name="mode">${option('off','بدون خصم',mode)}${option('percent','نسبة مئوية',mode)}${option('fixed','سعر البيع المخفض بالدولار',mode)}</select>`)+
      field('النسبة أو السعر المخفض',`<input type="number" name="value" step="0.0001" min="0" value="${escape(item.fixed_sale_price ?? item.discount_percentage)}">`)+
      field('انتهاء الخصم بالتوقيت المحلي (اختياري)',`<input type="datetime-local" name="ends" value="${local}">`),'حفظ',
      data=>api('/admin/services/'+id+'/discount','PATCH',{...data,ends:data.ends ? new Date(data.ends).toISOString() : null}));
  }
  if (action==='edit') return edit(item);
  if (action==='toggle') {
    target.disabled=true;
    try { await api(`/admin/${section}/${id}`,'PATCH',{ status:item.status==='ACTIVE' ? 'DISABLED' : 'ACTIVE' }); await load(); }
    catch { say('تعذّر تغيير الحالة.'); }
    finally { target.disabled=false; }
  }
});
document.addEventListener('submit',event=>{
  if (event.target?.id!=='audit-filter') return;
  event.preventDefault();
  auditQuery=new URLSearchParams(new FormData(event.target));
  load();
});
node('admin-title').textContent=names[section] ?? 'الإدارة';
document.querySelector(`nav a[href="/admin/${section}"]`)?.setAttribute('aria-current','page');
load();
