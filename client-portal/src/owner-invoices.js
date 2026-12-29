// Authenticated owner-only invoices. No email, Stripe, or payment-status operations.
const clients = {
  'response-training':{name:'Response Training',recipient:'Response Training',amount_pence:3900,day:1,description:'Website hosting, maintenance & ongoing updates',last_known:'1',previous:null},
  'residential-roofing':{name:'Residential Roofing & Fascias',recipient:'Jason, Residential Roofing & Fascias',amount_pence:19500,day:11,description:'Monthly SEO & website management',last_known:'2',previous:null}
};
const encoder = new TextEncoder(), decoder = new TextDecoder();
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const fail=(error,status=400)=>json({ok:false,error},status);
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const dateValid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(env) {
 const digest=await crypto.subtle.digest('SHA-256',encoder.encode('prunus-invoices-v1:'+env.AUTH_PEPPER));
 return crypto.subtle.importKey('raw',digest,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
async function seal(env,obj){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),encoder.encode(JSON.stringify(obj)));
 return b64(iv)+'.'+b64(data);
}
async function open(env,cipher){
 const [iv,data]=cipher.split('.');
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(iv)},await key(env),un64(data))));
}
function period(client,month){
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return null;
 const [y,m]=month.split('-').map(Number);
 const start=new Date(Date.UTC(y,m-1,clients[client].day));
 const end=new Date(Date.UTC(y,m,clients[client].day-1));
 return {period_start:start.toISOString().slice(0,10),period_end:end.toISOString().slice(0,10)};
}
async function version(row,cipher){return b64(await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify([row.id,row.invoice_number,row.recipient,row.description,row.amount_pence,row.issue_date,row.due_date,row.period_start,row.period_end,row.client_key,row.status,cipher]))));}
const invoiceCols='id,client_key,invoice_number,recipient,description,amount_pence,issue_date,due_date,period_start,period_end,status,created_at,approved_at';
function details(data){
 const client_key=clean(data.client_key,40);
 if(!Object.hasOwn(clients,client_key))return null;
 const times=period(client_key,clean(data.month,7)); if(!times)return null;
 const invoice_number=clean(data.invoice_number,40), recipient=clean(data.recipient,180), description=clean(data.description,200);
 const issue_date=clean(data.issue_date,10),due_date=clean(data.due_date,10);
 const amount_pence=Number(data.amount_pence);
 if(!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$/.test(invoice_number)||!recipient||!description||!dateValid(issue_date)||!dateValid(due_date)||due_date<issue_date||!Number.isSafeInteger(amount_pence)||amount_pence<1||amount_pence>10000000)return null;
 if(invoice_number.startsWith('DRAFT-')||Object.values(clients).some(c=>c.last_known===invoice_number))return null;
 return {client_key,invoice_number,recipient,description,amount_pence,issue_date,due_date,...times};
}
function settings(data){
 const bank=clean(data.bank,80),account_name=clean(data.account_name,100),sort_code=clean(data.sort_code,12).replace(/[^0-9]/g,''),account_number=clean(data.account_number,12).replace(/[^0-9]/g,'');
 if(!bank||!account_name||!/^\d{6}$/.test(sort_code)||!/^\d{8}$/.test(account_number))return null;
 return {bank,account_name,sort_code,account_number};
}
async function body(request){
 const length=Number(request.headers.get('content-length')||0); if(length>8192)return null;
 const text=await request.text(); if(text.length>8192)return null;
 try{return JSON.parse(text)}catch{return null}
}
export async function invoiceRoute(request,env,user,url=new URL(request.url)){
 const prefix='/api/admin/invoices';
 if(url.pathname!==prefix&&!url.pathname.startsWith(prefix+'/'))return null;
 if(!user?.admin)return fail('Forbidden.',403);
 const method=request.method, action=url.pathname.slice(prefix.length);
 if(method!=='GET' && request.headers.get('origin')!==url.origin)return fail('Origin not permitted.',403);
 if(action===''&&method==='GET'){
   const rows=(await env.DB.prepare('SELECT '+invoiceCols+' FROM owner_invoices ORDER BY issue_date DESC,created_at DESC LIMIT 120').all()).results;
   const configured=!!await env.DB.prepare('SELECT id FROM owner_invoice_settings WHERE id=1').first();
   return json({ok:true,clients,rows,configured});
 }
 if(action==='/settings'&&method==='PUT'){
   const data=await body(request),payment=data&&settings(data);
   if(!payment)return fail('Enter the bank name, account name, six-digit sort code and eight-digit account number.');
   const cipher=await seal(env,payment);
   await env.DB.prepare("INSERT INTO owner_invoice_settings(id,payment_cipher) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payment_cipher=excluded.payment_cipher,changed_at=datetime('now')").bind(cipher).run();
   return json({ok:true});
 }
 if(action===''&&method==='POST'){
   const data=await body(request), d=data&&details(data); if(!d)return fail('Check the invoice details. Numbers 1 and 2 are reserved for existing records.');
   const id=crypto.randomUUID();
   try{
     await env.DB.prepare("INSERT INTO owner_invoices(id,client_key,invoice_number,recipient,description,amount_pence,issue_date,due_date,period_start,period_end,status) VALUES(?,?,?,?,?,?,?,?,?,?,'draft')").bind(id,d.client_key,d.invoice_number,d.recipient,d.description,d.amount_pence,d.issue_date,d.due_date,d.period_start,d.period_end).run();
   }catch(e){if(/UNIQUE constraint/i.test(String(e)))return fail('An invoice number or client billing period is already recorded.',409);throw e}
   return json({ok:true,id},201);
 }
 const match=action.match(/^\/([0-9a-f-]{36})(?:\/(approve|document))?$/);
 if(!match)return fail('Not found.',404);
 const [,id,operation]=match;
 const row=await env.DB.prepare('SELECT '+invoiceCols+',payment_cipher FROM owner_invoices WHERE id=?').bind(id).first();
 if(!row)return fail('Invoice not found.',404);
 if(!operation&&method==='PUT'){
   if(row.status!=='draft')return fail('Approved invoices cannot be edited.',409);
   const data=await body(request),d=data&&details(data); if(!d)return fail('Check invoice number, dates and amount.');
   try{
     const res=await env.DB.prepare("UPDATE owner_invoices SET client_key=?,invoice_number=?,recipient=?,description=?,amount_pence=?,issue_date=?,due_date=?,period_start=?,period_end=? WHERE id=? AND status='draft'").bind(d.client_key,d.invoice_number,d.recipient,d.description,d.amount_pence,d.issue_date,d.due_date,d.period_start,d.period_end,id).run();
     if(!res.meta?.changes)return fail('Invoice was changed.',409);
   }catch(e){if(/UNIQUE constraint/i.test(String(e)))return fail('An invoice number or client billing period is already recorded.',409);throw e}
   return json({ok:true});
 }
 if(operation==='approve'&&method==='POST'){
   if(row.status!=='draft')return fail('Invoice already approved.',409);
   if(row.invoice_number.startsWith('DRAFT-'))return fail('Assign the next unused invoice number before approval.',409);
   const data=await body(request); if(data?.confirm!==true)return fail('Explicit confirmation is required.');
   const config=await env.DB.prepare('SELECT payment_cipher FROM owner_invoice_settings WHERE id=1').first();
   if(!config)return fail('Save your bank details privately before approving.',409);
   if(data.version!==await version(row,config.payment_cipher))return fail('The invoice or payment details changed. Review the current draft before approving.',409);
   // Validate encrypted settings before committing an immutable payment snapshot.
   await open(env,config.payment_cipher);
   const res=await env.DB.prepare("UPDATE owner_invoices SET status='approved',payment_cipher=?,approved_at=datetime('now'),approved_by=? WHERE id=? AND status='draft' AND invoice_number=? AND recipient=? AND description=? AND amount_pence=? AND issue_date=? AND due_date=? AND period_start=? AND period_end=? AND client_key=?").bind(config.payment_cipher,user.email,id,row.invoice_number,row.recipient,row.description,row.amount_pence,row.issue_date,row.due_date,row.period_start,row.period_end,row.client_key).run();
   if(!res.meta?.changes)return fail('Invoice changed. Review it again before approval.',409);
   return json({ok:true});
 }
 if(operation==='document'&&method==='GET'){
   const cipher=row.status==='approved'?row.payment_cipher:(await env.DB.prepare('SELECT payment_cipher FROM owner_invoice_settings WHERE id=1').first())?.payment_cipher;
   const payment=cipher?await open(env,cipher):null;
   delete row.payment_cipher;
   return json({ok:true,invoice:row,payment,version:await version(row,cipher)});
 }
 return fail('Method not allowed.',405);
}
// Automatically create drafts only. Never guess the user's global invoice numbering.
export async function runOwnerInvoices(env,now=Date.now()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const month=p.year+'-'+p.month;
 for(const [client,c] of Object.entries(clients)){
  if(Number(p.day)<c.day||month<'2027-01')continue;
  const times=period(client,month);
  const date=times.period_start;
  await env.DB.prepare("INSERT OR IGNORE INTO owner_invoices(id,client_key,invoice_number,recipient,description,amount_pence,issue_date,due_date,period_start,period_end,status) VALUES(?,?,?,?,?,?,?,?,?,?,'draft')")
   .bind(crypto.randomUUID(),client,'DRAFT-'+client+'-'+month,c.recipient,c.description,c.amount_pence,date,date,times.period_start,times.period_end).run();
 }
}
export {clients,period,details,settings,seal,open};
