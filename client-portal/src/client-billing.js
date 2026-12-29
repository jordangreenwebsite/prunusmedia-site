import { websiteStripe, WEBSITE_STRIPE } from './website-sales-billing.js';
const json=(d,s=200)=>new Response(JSON.stringify({ok:s<400,...d}),{status:s,headers:{'content-type':'application/json','cache-control':'private,no-store','x-content-type-options':'nosniff'}});
const err=(error,s=400)=>json({error},s);
const uuid=/^[a-f0-9-]{36}$/;
const goodDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000;
const q=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
async function billingAccess(env,user,id){
 const c=await q(env,'SELECT id,name,slug FROM clients WHERE id=? AND active=1',id).first();
 if(!c)return null;
 if(user?.admin)return c;
 if(!user)return null;
 return await q(env,"SELECT 1 FROM client_members WHERE client_id=? AND email=? AND active=1 AND role='owner'",id,user.email).first()?c:null;
}
async function readStripe(env,subId,clientId,expectedCustomer=null,stripe=websiteStripe){
 if(!env.STRIPE_WEBSITES_SECRET_KEY||!/^sub_[A-Za-z0-9]+$/.test(subId))throw Error('Stripe unavailable');
 const sub=await stripe(env,'subscriptions/'+subId);
 if(sub.id!==subId||sub.livemode!==true||typeof sub.customer!=='string'||!/^cus_[A-Za-z0-9]+$/.test(sub.customer)||expectedCustomer&&sub.customer!==expectedCustomer)throw Error('Stripe identity mismatch');
 if(sub.metadata?.integration!=='prunus_website_sales'&&!(sub.items?.data?.length&&sub.items.data.every(i=>Object.values(WEBSITE_STRIPE).includes(i.price?.id))))throw Error('Subscription is not in the website billing catalogue');
 const customer=await stripe(env,'customers/'+sub.customer);
 if(customer.id!==sub.customer||customer.deleted||customer.livemode!==true||!customer.email)throw Error('Customer not verified');
 if(!await q(env,"SELECT 1 FROM client_members WHERE client_id=? AND email=? AND active=1 AND role='owner'",clientId,customer.email.trim().toLowerCase()).first())throw Error('Stripe customer email must match an active billing owner');
 return {sub,customerId:sub.customer};
}
function stripeLink(v){
 try{const u=new URL(v);if(u.protocol==='https:'&&['invoice.stripe.com','pay.stripe.com'].includes(u.hostname))return u.href;}catch{}return null;
}
export async function stripeSnapshot(env,settings,clientId,stripe=websiteStripe){
 const {sub}=await readStripe(env,settings.subscription_id,clientId,settings.stripe_customer_id,stripe);
 const list=await stripe(env,'invoices',{subscription:sub.id,customer:sub.customer,limit:100});
 const invoices=(list.data||[]).filter(i=>i.livemode===true&&i.customer===sub.customer&&(i.subscription===sub.id||i.parent?.subscription_details?.subscription===sub.id)&&i.status!=='draft'&&i.currency==='gbp').map(i=>({
  number:i.number||'Stripe invoice',date:new Date(i.created*1000).toISOString().slice(0,10),amount_pence:i.total,status:i.status,amount_paid:i.amount_paid,amount_remaining:i.amount_remaining,url:stripeLink(i.hosted_invoice_url)
 }));
 const prices=(sub.items?.data||[]).map(x=>({name:x.price?.nickname||'Recurring service',amount_pence:x.price?.unit_amount,interval:x.price?.recurring?.interval,interval_count:x.price?.recurring?.interval_count,quantity:x.quantity,currency:x.price?.currency}));
 return {status:sub.status,cancel_at_period_end:!!sub.cancel_at_period_end,prices,invoices,more:!!list.has_more,checked_at:new Date().toISOString()};
}
async function audit(env,user,event,c,id){await q(env,'INSERT INTO audit_log(id,actor_email,event,client_id,resource_id) VALUES (?,?,?,?,?)',crypto.randomUUID(),user.email,event,c,id).run();}
export async function clientBillingRoute(request,env,user,url,stripe=websiteStripe){
 const m=url.pathname.match(/^\/api\/client-billing\/([a-f0-9-]{36})(?:\/(settings|archive|request|pdf|payment|resolve)(?:\/([a-f0-9-]{36}))?)?$/);
 if(url.pathname==='/api/admin/billing-requests'){if(!user?.admin)return err('Forbidden.',403);if(request.method!=='GET')return err('Method not allowed.',405);return json({requests:(await q(env,"SELECT r.id,r.client_id,r.kind,r.note,r.created_at,c.name FROM client_billing_requests r JOIN clients c ON c.id=r.client_id AND c.active=1 WHERE r.status='open' ORDER BY r.created_at LIMIT 100").all()).results});}
 if(!m)return null;const [,id,action,invoiceId]=m,method=request.method;
 if(!await billingAccess(env,user,id))return err('Not found.',404);
 if(method!=='GET'&&request.headers.get('origin')!==url.origin)return err('Origin not permitted.',403);
 const settings=await q(env,'SELECT * FROM client_billing_settings WHERE client_id=?',id).first();
 if(!action&&method==='GET'){
  const invoices=(await q(env,'SELECT id,invoice_number,issue_date,amount_pence,payment_status FROM client_billing_invoices WHERE client_id=? ORDER BY issue_date DESC LIMIT 150',id).all()).results;
  let stripeData=null,stripe_status='not_connected';
  if(settings?.subscription_id){try{stripeData=await stripeSnapshot(env,settings,id,stripe);stripe_status='connected';}catch{stripe_status='unavailable';}}
  const requests=(await q(env,"SELECT id,kind,note,status,created_at FROM client_billing_requests WHERE client_id=? ORDER BY created_at DESC LIMIT 20",id).all()).results;
  return json({settings:settings?{plan_name:settings.plan_name,monthly_pence:settings.monthly_pence,payment_method:settings.payment_method,...(user.admin?{subscription_id:settings.subscription_id}: {})}:null,invoices,stripe:stripeData,stripe_status,requests});
 }
 if(action==='pdf'&&method==='GET'&&uuid.test(invoiceId||'')){
  const row=await q(env,'SELECT pdf_key FROM client_billing_invoices WHERE id=? AND client_id=?',invoiceId,id).first();if(!row)return err('Not found.',404);
  const pdf=await env.UPLOADS.get(row.pdf_key);if(!pdf)return err('Not found.',404);
  return new Response(pdf.body,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="Invoice.pdf"','cache-control':'private,no-store','x-content-type-options':'nosniff'}});
 }
 if(action==='request'&&method==='POST'){
  if(Number(request.headers.get('content-length')||0)>8192)return err('Request too large.',413);
  const data=await request.json().catch(()=>null);const kind=clean(data?.kind,30),note=clean(data?.note,1000);
  if(!['upgrade','downgrade','billing question'].includes(kind)||!note)return err('Explain what you would like to change.');
  const rid=crypto.randomUUID();
  try{await q(env,'INSERT INTO client_billing_requests(id,client_id,kind,note) VALUES(?,?,?,?)',rid,id,kind,note).run();}catch(e){if(/UNIQUE/i.test(String(e)))return err('An active request of this type is already recorded.',409);throw e;}
  await audit(env,user,'billing.request',id,rid);
  return json({id:rid},201);
 }
 if(!user.admin)return err('Forbidden.',403);
 if(action==='resolve'&&method==='POST'&&uuid.test(invoiceId||'')){const d=await request.json().catch(()=>null);if(d?.confirm!==true)return err('Confirm resolution.');const r=await q(env,"UPDATE client_billing_requests SET status='complete',completed_at=datetime('now') WHERE id=? AND client_id=? AND status='open'",invoiceId,id).run();if(!r.meta?.changes)return err('Not found.',404);await audit(env,user,'billing.request.complete',id,invoiceId);return json({});}
 if(action==='settings'&&method==='POST'){
  const data=await request.json().catch(()=>null);if(!data||data.confirm!==true)return err('Confirm your billing details.');
  const plan=clean(data.plan_name,120),pence=data.monthly_pence===null?null:Number(data.monthly_pence),pm=clean(data.payment_method,20),sid=clean(data.subscription_id,100);
  if(!plan||pence!==null&&!money(pence)||!['other','bank','direct_debit','stripe','none'].includes(pm))return err('Invalid subscription details.');
  let customerId=null;
  if(sid){if(pm!=='stripe')return err('Select Stripe as the payment method.');try{customerId=(await readStripe(env,sid,id,null,stripe)).customerId;}catch{return err('Stripe subscription could not be verified against this client owner.');}}
  try{await q(env,"INSERT INTO client_billing_settings(client_id,plan_name,monthly_pence,payment_method,subscription_id,stripe_customer_id) VALUES(?,?,?,?,?,?) ON CONFLICT(client_id) DO UPDATE SET plan_name=excluded.plan_name,monthly_pence=excluded.monthly_pence,payment_method=excluded.payment_method,subscription_id=excluded.subscription_id,stripe_customer_id=excluded.stripe_customer_id,updated_at=datetime('now')",id,plan,pence,pm,sid||null,customerId).run();}catch(e){if(/UNIQUE/i.test(String(e)))return err('Stripe account already assigned to another workspace.',409);throw e;}
  await audit(env,user,'billing.settings',id,id);return json({});
 }
 if(action==='archive'&&method==='POST'){
  const max=10*1024*1024;if(Number(request.headers.get('content-length')||0)>max+65536)return err('PDF too large.',413);
  const form=await request.formData(),file=form.get('file'),number=clean(form.get('invoice_number'),60),date=clean(form.get('issue_date'),10),amount=Number(form.get('amount_pence')),status=clean(form.get('payment_status'),10);
  if(form.get('confirm')!=='yes'||!number||!goodDate(date)||!money(amount)||!['unknown','unpaid','paid'].includes(status)||!file||typeof file.arrayBuffer!=='function'||file.size<5||file.size>max||file.type!=='application/pdf')return err('Select an original sent PDF and confirm invoice details.');
  const bytes=await file.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')return err('Invalid PDF.');
  const iid=crypto.randomUUID(),key='billing/'+id+'/'+iid+'.pdf';
  await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});
  try{await q(env,'INSERT INTO client_billing_invoices(id,client_id,invoice_number,issue_date,amount_pence,payment_status,pdf_key) VALUES(?,?,?,?,?,?,?)',iid,id,number,date,amount,status,key).run();}catch(e){await env.UPLOADS.delete(key);if(/UNIQUE/i.test(String(e)))return err('Invoice already archived.',409);throw e;}
  await audit(env,user,'billing.archive',id,iid);return json({id:iid},201);
 }
 if(action==='payment'&&method==='POST'&&uuid.test(invoiceId||'')){
  const d=await request.json().catch(()=>null);if(d?.confirm!==true||!['paid','unpaid','unknown'].includes(d.status))return err('Confirm the payment status.');
  const result=await q(env,'UPDATE client_billing_invoices SET payment_status=? WHERE id=? AND client_id=?',d.status,invoiceId,id).run();
  if(!result.meta?.changes)return err('Not found.',404);
  await audit(env,user,'billing.payment.'+d.status,id,invoiceId);return json({});
 }
 return err('Method not allowed.',405);
}
