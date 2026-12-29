import {deliverWelcome} from './client-welcome.js';
import {websiteStripe,isWebsiteObject} from './website-sales-billing.js';
const q=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
const validEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)&&e.length<=254;
export async function onboardPaidWebsite(env,order,{stripe=websiteStripe,sendWelcome=deliverWelcome}={}){
 if(!order||!['seo_active','financed_active','hosting_active','deposit_paid'].includes(order.status)||!order.first_paid_ms||!order.customer_id)return null;
 const quote=JSON.parse(order.quote_json);
 if(!quote.agreement_accepted_ms||!quote.agreement_version)return null;
 // Never merge into an existing client based on an email address.
 const email=String(order.customer_email||'').trim().toLowerCase();
 if(!validEmail(email)||String(env.ADMIN_EMAILS||'').toLowerCase().split(',').map(x=>x.trim()).includes(email))return null;
 const customer=await stripe(env,'customers/'+order.customer_id);
 if(customer.id!==order.customer_id||customer.livemode!==true||customer.deleted||String(customer.email||'').toLowerCase()!==email)throw Error('Customer mismatch');
 if(order.subscription_id){
  const sub=await stripe(env,'subscriptions/'+order.subscription_id);
  if(sub.id!==order.subscription_id||sub.livemode!==true||sub.customer!==customer.id||!isWebsiteObject(sub,order))throw Error('Subscription identity mismatch');
 }
 const linked=await q(env,'SELECT client_id FROM website_order_workspaces WHERE order_id=?',order.id).first();
 if(linked){
  if(order.subscription_id)await q(env,"UPDATE client_billing_settings SET subscription_id=?,stripe_customer_id=?,payment_method='stripe' WHERE client_id=? AND (subscription_id IS NULL OR subscription_id=?)",order.subscription_id,order.customer_id,linked.client_id,order.subscription_id).run();
  return linked.client_id;
 }
 const existing=await q(env,'SELECT client_id FROM client_members WHERE email=? AND active=1',email).first();
 if(existing){await q(env,"UPDATE website_sales_orders SET billing_issue='Existing portal email: owner review required before linking new order' WHERE id=?",order.id).run();return null;}
 const p=await q(env,'SELECT name FROM website_sales_prospects WHERE token=?',order.prospect_token).first();
 const name=String(p?.name==='Public website purchase'?customer.name||'New website customer':p?.name||customer.name||'New website customer').slice(0,150);
 const client=crypto.randomUUID(),slug='website-'+client;
 try{
  await env.DB.batch([
   q(env,'INSERT INTO clients(id,slug,name,domain,contact_email) VALUES(?,?,?,?,?)',client,slug,name,'pending:'+client,email),
   q(env,"INSERT INTO client_members(id,client_id,email,role) VALUES(?,?,?,'owner')",crypto.randomUUID(),client,email),
   q(env,'INSERT INTO website_order_workspaces(order_id,client_id) VALUES(?,?)',order.id,client),
   q(env,"INSERT INTO client_billing_settings(client_id,plan_name,monthly_pence,payment_method,subscription_id,stripe_customer_id) VALUES(?,?,?,'stripe',?,?)",client,String(quote.name||order.plan).slice(0,120),Number.isSafeInteger(quote.monthly)?quote.monthly:null,order.subscription_id||null,order.subscription_id?order.customer_id:null),
   q(env,"INSERT INTO client_welcome(client_id,recipient,status) VALUES(?,?,'queued')",client,email)
  ]);
 }catch(e){const found=await q(env,'SELECT client_id FROM website_order_workspaces WHERE order_id=?',order.id).first();if(found)return found.client_id;throw e;}
 // Existing audited welcome reservation and no duplicate delivery.
 try{await sendWelcome(env,client);}catch{}
 return client;
}
