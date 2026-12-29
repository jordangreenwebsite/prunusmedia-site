'use strict';
let billingGeneration=0;
function clearClientBilling(){billingGeneration++;$('billing-content')?.replaceChildren();$('billing-message').textContent='';}
function billingField(parent,label,type,value,options){
 const l=add(parent,'label',label);const e=add(l,options?'select':type==='textarea'?'textarea':'input');
 if(options){for(const [v,t] of options){const o=add(e,'option',t);o.value=v;}}else if(type!=='textarea')e.type=type;
 e.value=value??'';return e;
}
function billingButton(parent,label,fn){const b=add(parent,'button',label,'secondary');b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){$('billing-message').textContent=e.message;}finally{b.disabled=false;}};return b;}
const billingMoney=n=>Number.isSafeInteger(n)?new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100):'Not recorded';
const billingMethods=[['other','Other / not recorded'],['bank','Bank transfer'],['direct_debit','Direct debit'],['stripe','Stripe'],['none','No paid subscription']];
const billingStatuses=[['unknown','Not confirmed'],['unpaid','Unpaid'],['paid','Paid']];
async function loadClientBilling(){
 const id=state.clientId,session=state.session,gen=++billingGeneration,root=$('billing-content'),msg=$('billing-message');
 root.replaceChildren();msg.textContent='Loading billing…';
 if(!id||!session)return;
 const current=()=>state.session===session&&state.clientId===id&&portalView()==='billing'&&gen===billingGeneration;
 const path='/api/client-billing/'+encodeURIComponent(id);
 const post=async(action,data)=>{if(!current())return;await jsonPost(path+'/'+action,data);if(current())await loadClientBilling();};
 try{
  const data=await api(path);if(!current())return;msg.textContent='';
  const s=data.settings||{},plan=add(root,'section',null,'panel');
  add(plan,'h2','Your current package');add(plan,'h3',s.plan_name||'Package not yet recorded');
  add(plan,'p',s.monthly_pence==null?'Contact us for your agreed price':billingMoney(s.monthly_pence)+' per month');
  if(s.payment_method)add(plan,'p','Payment method: '+(billingMethods.find(x=>x[0]===s.payment_method)?.[1]||'Not recorded'));
  const stripe=data.stripe;
  if(stripe){
   add(plan,'p','Stripe subscription: '+stripe.status.replaceAll('_',' '));
   if(stripe.cancel_at_period_end)add(plan,'p','Scheduled to end at the current billing period.');
   for(const p of stripe.prices)add(plan,'p',(p.currency==='gbp'?billingMoney(p.amount_pence):'See Stripe invoice')+' × '+(p.quantity||1)+' / '+(p.interval_count>1?p.interval_count+' ':'')+(p.interval||'period'));
   add(plan,'p','Stripe checked '+date(stripe.checked_at),'subtle');
  }else if(data.stripe_status==='unavailable')add(plan,'p','Stripe could not be verified right now. Payment status is not assumed.','subtle');
  if(session.admin){
   const edit=add(plan,'details');add(edit,'summary','Edit billing details or connect Stripe');
   const f=add(edit,'div',null,'form-stack'),name=billingField(f,'Agreed package','text',s.plan_name),price=billingField(f,'Agreed monthly price (£), optional','number',s.monthly_pence==null?'':(s.monthly_pence/100).toFixed(2)),method=billingField(f,'Payment method','',s.payment_method||'other',billingMethods),sid=billingField(f,'Verified Stripe subscription ID (optional)','text',s.subscription_id||'');
   price.min='0';price.step='0.01';sid.placeholder='sub_…';
   add(f,'p','Only link a subscription belonging to this business. Its Stripe email must match a current workspace owner. Saving does not change or charge any Stripe subscription.','subtle');
   billingButton(f,'Save billing details',()=>{if(confirm('Save the displayed package for this business? No payments will be taken.'))return post('settings',{confirm:true,plan_name:name.value,monthly_pence:price.value===''?null:Math.round(Number(price.value)*100),payment_method:method.value,subscription_id:sid.value});});
  }
  const req=add(root,'section',null,'panel');add(req,'h2','Request a package change');
  add(req,'p','We will review your request and agree the price and timing with you. Nothing changes automatically.');
  const form=add(req,'div',null,'form-stack'),kind=billingField(form,'Request','', 'upgrade',[['upgrade','Upgrade my package'],['downgrade','Downgrade my package'],['billing question','Ask a billing question']]),note=billingField(form,'What would you like to change?','textarea','');note.maxLength=1000;
  billingButton(form,'Submit request',()=>post('request',{kind:kind.value,note:note.value}));
  for(const r of data.requests){const part=add(req,'article',null,'portal-stat');add(part,'h3',r.kind+' · '+r.status);add(part,'p',r.note);add(part,'p',date(r.created_at),'subtle');if(session.admin&&r.status==='open')billingButton(part,'Mark handled',()=>{if(confirm('Mark this request handled? This does not change the package.'))return post('resolve/'+r.id,{confirm:true});});}
  const invoices=add(root,'section',null,'panel');add(invoices,'h2','Invoice history');
  if(!data.invoices.length&&!stripe?.invoices?.length)add(invoices,'p','No sent invoices have been added yet.','subtle');
  for(const i of data.invoices){
   const box=add(invoices,'article',null,'portal-stat');add(box,'h3','Invoice '+i.invoice_number);add(box,'p',i.issue_date+' · '+billingMoney(i.amount_pence));add(box,'p',billingStatuses.find(x=>x[0]===i.payment_status)?.[1]||'Not confirmed');
   const a=add(box,'a','Download original PDF','secondary');a.href=path+'/pdf/'+encodeURIComponent(i.id);
   if(session.admin){const st=billingField(box,'Payment status','',i.payment_status,billingStatuses);billingButton(box,'Save payment status',()=>{if(confirm('Record '+st.value+' for invoice '+i.invoice_number+'?'))return post('payment/'+i.id,{confirm:true,status:st.value});});}
  }
  for(const i of stripe?.invoices||[]){
   const box=add(invoices,'article',null,'portal-stat');add(box,'h3',i.number);add(box,'p',i.date+' · '+billingMoney(i.amount_pence));add(box,'p','Stripe: '+i.status+' · '+billingMoney(i.amount_remaining)+' remaining');
   if(i.url){const a=add(box,'a','View Stripe invoice','secondary');a.href=i.url;a.target='_blank';a.rel='noopener noreferrer';}
  }
  if(stripe?.more)add(invoices,'p','Showing latest 100 Stripe invoices.','subtle');
  if(session.admin){
   const arc=add(invoices,'details');add(arc,'summary','Archive an invoice already sent');const f=add(arc,'div',null,'form-stack');
   const number=billingField(f,'Invoice number','text',''),issued=billingField(f,'Issue date','date',''),amount=billingField(f,'Invoice total (£)','number',''),status=billingField(f,'Payment status','','unknown',billingStatuses),file=billingField(f,'Original sent PDF','file','');file.accept='application/pdf';amount.min='0';amount.step='.01';
   add(f,'p','The original document will be visible only to the selected business owner. Review that it is the correct client before uploading.','subtle');
   billingButton(f,'Publish sent invoice to this client',async()=>{if(!current()||!file.files?.[0]||amount.value==='')return;if(!confirm('Confirm this is the original invoice already sent to this business, and make it visible to its owner?'))return;const fd=new FormData();for(const [k,v] of Object.entries({invoice_number:number.value,issue_date:issued.value,amount_pence:String(Math.round(Number(amount.value)*100)),payment_status:status.value,confirm:'yes'}))fd.set(k,v);fd.set('file',file.files[0]);await api(path+'/archive',{method:'POST',body:fd});if(current())await loadClientBilling();});
  }
 }catch(e){if(current())msg.textContent=e.message;}
}

async function loadBillingRequests(){
 const root=$('billing-owner-requests'),session=state.session;if(!root||!session?.admin)return;
 root.replaceChildren();
 try{const data=await api('/api/admin/billing-requests');if(state.session!==session||portalView()!=='invoices')return;
 add(root,'h2','Open package requests');
 if(!data.requests.length)add(root,'p','No open billing requests.','subtle');
 for(const r of data.requests){const box=add(root,'article',null,'portal-stat');add(box,'h3',r.name+' · '+r.kind);add(box,'p',r.note);const b=add(box,'button','Review client billing','secondary');b.type='button';b.onclick=()=>portalNavigate('billing',r.client_id);}
 }catch(e){if(state.session===session&&portalView()==='invoices')add(root,'p','Billing requests unavailable.','subtle');}
}
