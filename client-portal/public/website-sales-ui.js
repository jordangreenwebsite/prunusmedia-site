'use strict';
(function(){
 const get=id=>document.getElementById(id);
 const add=(parent,tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=String(value);parent.append(e);return e;};
 const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
 const fmt=n=>new Date(n).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'})+' UK';
 const endpoint='/api/admin/website-sales';
 async function request(path='',data){
  const r=await fetch(endpoint+path,data===undefined?{credentials:'same-origin'}:{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Request failed.');return j;
 }
 function status(message){get('sales-state').textContent=message;}
 function item(parent,title,detail){const e=add(parent,'article');e.className='website-sales-item';add(e,'strong',title);add(e,'p',detail);return e;}
 function action(box,label,fn){const b=add(box,'button',label);b.type='button';b.className='secondary';b.addEventListener('click',async()=>{b.disabled=true;try{await fn();}catch(e){status(e.message);}finally{b.disabled=false;}});return b;}
 window.loadWebsiteSales=async function(){
  try{
   const j=await request();status(j.enabled?'Live payment options: '+(j.enabled_plans||[]).length+' available. Prunus SEO requires a separately agreed build or existing website. Paid website orders can create a private client workspace.':'Payments disabled pending configuration and verification.');
   get('sales-prospect-count').textContent=j.prospects.length;
   get('sales-paid-count').textContent=j.orders.filter(o=>['deposit_paid','seo_active','financed_active','hosting_active','handover_pending','bank_received'].includes(o.status)).length;
   const now=Date.now();get('sales-offer-count').textContent=j.offers.filter(o=>o.active&&o.start_ms<=now&&now<o.end_ms).length;
   const bank=get('sales-bank-controls');if(bank){bank.replaceChildren();add(bank,'p',j.standing_order?'Bank transfer / standing order is available at checkout.':j.standing_order_configured?'Bank payment details are saved privately; checkout option is disabled.':'Save your receiving account in Invoicing before enabling bank payments.');if(j.standing_order||j.standing_order_configured)action(bank,j.standing_order?'Disable bank checkout':'Enable bank checkout',async()=>{if(!confirm(j.standing_order?'Disable bank checkout?':'Show the saved receiving account details to customers after they confirm a bank order?'))return;await request('/standing-order',{enabled:!j.standing_order,confirm:true});await window.loadWebsiteSales();});}
   const prospects=get('sales-prospects'),offers=get('sales-offers'),orders=get('sales-orders'),extras=get('sales-extras');
   if(extras){extras.replaceChildren();for(const e of j.extras||[]){const box=item(extras,e.title,e.price+' · '+(e.enabled?'Shown':'Hidden'));action(box,e.enabled?'Hide':'Show',async()=>{await request('/extras',{id:e.id,enabled:!e.enabled});await window.loadWebsiteSales();});}}
   for(const x of [prospects,offers,orders])x.replaceChildren();
   for(const p of j.prospects){
    const box=item(prospects,p.name,p.brand+' · '+(p.active?'Active':'Paused'));
    if(p.journey){
      try{
        const state=JSON.parse(p.journey);
        const label={view:'Viewed checkout',package:'Chose package',features:'Reviewed features',agency:'Explored Prunus',quote:'Opened quote link',checkout:'Opened Stripe'}[state.stage];
        if(label)add(box,'p',[label,state.plan,...state.selections,fmt(state.time)].join(' · '));
        if(['agency','quote'].includes(state.stage))add(box,'small','Check for a message before following up. This is a click, not a confirmed enquiry.');
      }catch{}
    }
    const url='https://prunusmedia.com/buy-now/?ref='+p.token;
    const link=add(box,'a','Open checkout preview');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
    action(box,'Copy link',async()=>{await navigator.clipboard.writeText(url);status('Link copied.');});
    action(box,p.active?'Pause':'Resume',async()=>{await request('/prospect-status',{token:p.token,active:!p.active});await window.loadWebsiteSales();});
   }
   for(const o of j.offers){
    const state=!o.active?'Paused':now<o.start_ms?'Scheduled':now>=o.end_ms?'Expired':'Active';
    const detail=o.plan+' · '+(o.kind==='percent'?o.value+'% off':money(o.value)+(o.kind==='fixed'?' off':' price'))+' · '+state;
    const box=item(offers,o.name,detail);add(box,'p',fmt(o.start_ms)+' to '+fmt(o.end_ms));
    action(box,o.active?'Pause':'Resume',async()=>{await request('/offer-status',{id:o.id,active:!o.active});await window.loadWebsiteSales();});
   }
   for(const o of j.orders){const quote=JSON.parse(o.quote_json);const box=item(orders,o.name,o.plan+' · '+o.status.replaceAll('_',' ')+' · '+money(quote.today)+' initial · '+money(quote.handover)+' handover · '+money(quote.monthly)+'/month');
    if(o.customer_email){const contact=add(box,'a',o.customer_email);contact.href='mailto:'+o.customer_email;}
    if(quote.referral)add(box,'p','Heard about us: '+quote.referral);
    for(const [id,answer] of Object.entries(quote.extras||{}))if(answer==='unsure')add(box,'p','Discuss optional extra: '+((j.extras||[]).find(e=>e.id===id)?.title||id));
    if(o.billing_issue)add(box,'p',o.billing_issue);
    if(['seo','pm-seo','uk-financed'].includes(o.plan))add(box,'p',String(o.paid_invoices||0)+' verified subscription invoices');
    if(o.plan==='uk-financed')add(box,'p',o.schedule_id?'£39 hosting transition scheduled':'Financed transition awaiting verification');
    if(['seo','pm-seo'].includes(o.plan)&&!o.schedule_id&&Number(o.paid_invoices)>=(Number(quote.minimumMonths)||(o.plan==='seo'?6:3))&&o.status==='seo_active')action(box,'Schedule requested hosting downgrade',async()=>{if(!window.confirm('Confirm the customer requested the hosting-only downgrade at their next billing date.'))return;await request('/downgrade-seo',{id:o.id,confirm:true});await window.loadWebsiteSales();});
    if(o.status==='bank_pending'){add(box,'p','Bank reference: '+(quote.reference||'Not available'));action(box,'Confirm bank payment received',async()=>{if(!confirm('Confirm '+money(quote.today)+' was actually received in your bank. This will not create a Stripe charge.'))return;await request('/bank-received',{id:o.id,confirm:true});await window.loadWebsiteSales();});}
    if(o.status==='bank_received')add(box,'p','Initial bank payment confirmed; create or assign a client workspace after reviewing the order.');
    if(o.status==='deposit_paid')action(box,'Complete handover',async()=>{if(!window.confirm('Charge '+money(quote.handover)+' now and start '+money(quote.monthly)+'/month hosting?'))return;await request('/handover',{id:o.id,confirm:true});await window.loadWebsiteSales();});
    if(o.invoice_url){try{const url=new URL(o.invoice_url);if(url.protocol==='https:'&&url.hostname==='invoice.stripe.com'){const a=add(box,'a','Open Stripe invoice');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';}}catch{}}
   }
   if(!j.prospects.length)add(prospects,'p','No concepts registered yet.');
   if(!j.offers.length)add(offers,'p','No offers created yet.');
   if(!j.orders.length)add(orders,'p','No orders recorded yet.');
  }catch(e){status(e.message);}
 };
 function bind(formId,fn){const form=get(formId);if(!form)return;form.addEventListener('submit',async e=>{
  e.preventDefault();const button=form.querySelector('button[type=submit],button');button.disabled=true;
  try{await fn(Object.fromEntries(new FormData(form)));form.reset();await window.loadWebsiteSales();}
  catch(e){status(e.message);}finally{button.disabled=false;}
 });}
 bind('sales-prospect-form',async d=>{
  const result=await request('/prospects',d),p=get('sales-link');p.replaceChildren();const a=add(p,'a','Open or copy your new purchase link');a.href=result.link;a.target='_blank';a.rel='noopener noreferrer';
 });
 bind('sales-offer-form',async d=>{
  if(d.kind==='percent'&&!Number.isInteger(Number(d.value)))throw Error('Use a whole percentage.');
  await request('/offers',{...d,value:d.kind==='percent'?Number(d.value):Math.round(Number(d.value)*100),start:new Date(d.start).getTime(),end:new Date(d.end).getTime()});
 });
})();
