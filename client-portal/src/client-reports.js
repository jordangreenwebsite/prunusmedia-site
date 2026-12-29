// Scheduled client report drafts, sealed owner approval, and private archive.
import {allowedClient,getGscMetrics,validProperty} from './gsc.js';
import {getGa4Metrics,validGa4Property} from './ga4.js';
import {publicSearch,publicAnalytics} from './client-performance.js';
import {loadBlogMirror,domainKey} from './blog-schedule-mirror.js';
import {reportPDF} from './client-report-pdf.js';
const uuid=/^[a-f0-9-]{36}$/i, validDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const themes=['roofing','detailing','training','caring','pawprints','prunus'];
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private,no-store','x-content-type-options':'nosniff'}});
const err=(error,status=400)=>json({error},status);
const clean=(v,n=1500)=>String(v??'').trim().slice(0,n);
const iso=v=>new Date(v).toISOString().slice(0,10);
const days=(date,n)=>iso(Date.parse(date)+n*86400000);
function months(date,n){const d=new Date(date),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return iso(d);}
export function dueFor(settings,today){
 if(!settings.cadence||!validDate(settings.anchor_date)||today<settings.anchor_date)return '';
 let due=settings.anchor_date;
 for(let i=0;i<240;i++){const next=months(settings.anchor_date,(i+1)*settings.cadence);if(next>today)return due;due=next;}
 return '';
}
function ukNow(now){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',hourCycle:'h23',minute:'2-digit'}).formatToParts(new Date(now));return Object.fromEntries(parts.map(x=>[x.type,x.value]));}
const ukDate=now=>{const p=ukNow(now);return p.year+'-'+p.month+'-'+p.day;};
export function canSend(now){const p=ukNow(now),minutes=Number(p.hour)*60+Number(p.minute);return !['Sat','Sun'].includes(p.weekday)&&minutes>=510&&minutes<1020;}
async function collect(env,client,setting,due,now){
 const start=months(due,-(setting.cadence||1)),end=days(due,-1),today=ukDate(now);
 const period={start,end:[end,days(today,-3)].sort()[0]},previousPeriod={start:months(start,-(setting.cadence||1)),end:days(start,-1)};
 const duration=Math.round((Date.parse(period.end)-Date.parse(start))/86400000)+1;
 previousPeriod.start=days(period.start,-duration); // like-for-like number of days
 const provider=async(fn)=>{try{return await fn();}catch{return {status:'unavailable'};}};
 const [search,analytics,mirror]=await Promise.all([
  client.gsc_property&&validProperty(client.gsc_property,client.domain)&&duration>0?provider(async()=>publicSearch(await getGscMetrics(env,client,duration,{exactHost:true,period,previousPeriod}))):{status:'not_connected'},
  validGa4Property(client.ga4_property)&&duration>0?provider(async()=>publicAnalytics(await getGa4Metrics(env,client,duration,{hostname:client.domain,period,previousPeriod}))):{status:'not_connected'},
  loadBlogMirror(env)
 ]);
 const count=await env.DB.prepare("SELECT COUNT(*) n FROM leads WHERE client_id=? AND triage='active' AND created_at>=? AND created_at<?").bind(client.id,start,days(end,1)).first();
 const business=mirror.businesses?.find(b=>b.domain===domainKey(client.domain));
 const published=(mirror.status==='connected'?business?.articles||[]:[]).filter(a=>a.status==='published'&&a.url&&a.date>=start&&a.date<=end).map(({date,title,url})=>({date,title,url}));
 const planned=(mirror.status==='connected'?business?.articles||[]:[]).filter(a=>a.status==='planned'&&a.date>=due).slice(0,8).map(({date,title})=>({date,title}));
 return {name:client.name,domain:client.domain,search,analytics,enquiries:Number(count?.n||0),contentStatus:business&&mirror.status==='connected'?'connected':'unavailable',published,planned,period,createdAt:new Date(now).toISOString()};
}
async function prepare(env,client,setting,due,now=Date.now()){
 const existing=await env.DB.prepare('SELECT id,status FROM client_reports WHERE client_id=? AND due_date=?').bind(client.id,due).first();
 if(existing)return existing;
 const payload=await collect(env,client,setting,due,now);
 const id=crypto.randomUUID(),start=months(due,-(setting.cadence||1)),end=days(due,-1);
 const result=await env.DB.prepare("INSERT OR IGNORE INTO client_reports(id,client_id,due_date,period_start,period_end,kind,theme,format,payload,status) VALUES(?,?,?,?,?,?,?,?,?,'draft')").bind(id,client.id,due,start,end,setting.kind,setting.theme,setting.format,JSON.stringify(payload)).run();
 if(result.meta?.changes===1)return {id,status:'draft',new:true};
 return await env.DB.prepare('SELECT id,status FROM client_reports WHERE client_id=? AND due_date=?').bind(client.id,due).first();
}
async function rowFor(env,id){return env.DB.prepare('SELECT r.*,c.active,c.domain,c.name FROM client_reports r JOIN clients c ON c.id=r.client_id WHERE r.id=?').bind(id).first();}
const emailOk=e=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e);
async function validRecipient(env,id,email){
 if(!emailOk(email))return false;
 return !!await env.DB.prepare("SELECT 1 FROM client_members WHERE client_id=? AND lower(email)=? AND active=1 UNION SELECT 1 FROM clients WHERE id=? AND lower(contact_email)=? AND active=1").bind(id,email,id,email).first();
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(s);}
async function sealedPDF(env,r){const file=await env.UPLOADS.get(r.original_key);if(!file)throw Error('Approved file missing');return new Uint8Array(await new Response(file.body).arrayBuffer());}
async function sendApproved(env,r,now,fetcher=fetch){
 if(!r||!r.active||r.status!=='approved'||!r.original_key||!canSend(now))return false;
 // A stale approval is not silently re-sent after provider's 24h idempotency window.
 if(!r.approved_at||now-Date.parse(r.approved_at)>7*86400000)return false;
 if(!await validRecipient(env,r.client_id,r.recipient)||!env.RESEND_API_KEY||!env.OTP_FROM_EMAIL)return false;
 const sender=clean(env.OTP_FROM_EMAIL,200);
 if(!/^[^@<>\s]+@([a-z0-9-]+\.)*prunusmedia\.com$/i.test(sender))return false;
 // Reserve once. If delivery is ambiguous, hold for owner reconciliation, no auto-resend.
 const marker='pending:'+new Date(now).toISOString();
 const reserve=await env.DB.prepare("UPDATE client_reports SET provider_id=? WHERE id=? AND status='approved' AND revision=? AND provider_id IS NULL").bind(marker,r.id,r.revision).run();
 if(reserve.meta?.changes!==1)return false;
 try{
 const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json','Idempotency-Key':'prunus-report/'+r.id+'/'+r.revision},body:JSON.stringify({from:'Prunus Media <'+sender+'>',to:[r.recipient],subject:r.subject,text:r.email_body,attachments:[{filename:'Website-report-'+r.due_date+'.pdf',content:base64(await sealedPDF(env,r))}]})});
 const body=await response.json().catch(()=>({}));
 if(!response.ok||!body.id)return false;
 await env.DB.prepare("UPDATE client_reports SET status='sent',sent_at=?,provider_id=? WHERE id=? AND status='approved' AND provider_id=?").bind(new Date(now).toISOString(),body.id,r.id,marker).run();
 return true;
 }catch{return false;}
}
export async function runClientReports(env,now=Date.now()){
 const today=ukDate(now);
 const settings=(await env.DB.prepare('SELECT s.*,c.name,c.domain,c.active,c.gsc_property,c.ga4_property FROM client_report_settings s JOIN clients c ON c.id=s.client_id WHERE c.active=1 AND s.cadence>0 ORDER BY s.anchor_date LIMIT 50').all()).results;
 // The report is prepared after the reporting period has ended. One per client and due date.
 let generated=0;for(const s of settings){const due=dueFor(s,today);if(!due||generated>=3)continue;try{const result=await prepare(env,{...s,id:s.client_id},s,due,now);if(result?.new)generated++;}catch{console.error('Client report preparation failed');}}
 if(canSend(now)){
 const queue=(await env.DB.prepare("SELECT r.*,c.active FROM client_reports r JOIN clients c ON c.id=r.client_id WHERE r.status='approved' AND r.provider_id IS NULL AND c.active=1 ORDER BY approved_at LIMIT 5").all()).results;
 for(const r of queue)try{await sendApproved(env,r,now);}catch{console.error('Client report delivery failed');}
 }
}
export async function clientReportsRoute(request,env,user,url){
 const path=url.pathname;if(path!=='/api/client-reports'&&!path.startsWith('/api/client-reports/'))return null;
 if(!user)return err('Sign in required.',401);
 const action=path.split('/')[3]||'',id=path.split('/')[4]||'',method=request.method;
 if(!user.admin&&!(method==='GET'&&(!action||action==='pdf')))return err('Forbidden.',403);
 if(method==='GET'&&!action){
  const clientId=url.searchParams.get('client')||'';
  if(!uuid.test(clientId)||!await allowedClient(env,user,clientId))return err('Not found.',404);
  const cutoff=months(ukDate(Date.now()),-12);
  const settings=user.admin?await env.DB.prepare('SELECT * FROM client_report_settings WHERE client_id=?').bind(clientId).first():null;
  const cols=user.admin?'id,due_date,period_start,period_end,kind,theme,format,status,revision,recipient,subject,email_body,summary,next_steps,approved_at,sent_at,provider_id,original_key':'id,due_date,period_start,period_end,kind,status,sent_at';
  const rows=(await env.DB.prepare('SELECT '+cols+' FROM client_reports WHERE client_id=? AND due_date>=?'+(user.admin?'':" AND status IN ('approved','sent','historical')")+' ORDER BY due_date DESC LIMIT 30').bind(clientId,cutoff).all()).results;
  return json({reports:rows,...(user.admin?{settings}:{} )});
 }
 if(method==='GET'&&action==='pdf'&&uuid.test(id)){
  const r=await rowFor(env,id);if(!r||!r.active||!await allowedClient(env,user,r.client_id)||r.due_date<months(ukDate(Date.now()),-12)||(!user.admin&&!['approved','sent','historical'].includes(r.status)))return err('Not found.',404);
  const bytes=r.original_key?(await env.UPLOADS.get(r.original_key))?.body:reportPDF(r);
  if(!bytes)return err('Report file unavailable.',404);
  return new Response(bytes,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="Website-report-'+r.due_date+'.pdf"','cache-control':'private,no-store','x-content-type-options':'nosniff'}});
 }
 if(method!=='POST')return err('Method not allowed.',405);
 if(action==='import'){
  const form=await request.formData(),client=String(form.get('client_id')||''),date=String(form.get('due_date')||''),file=form.get('file');
  if(!uuid.test(client)||!validDate(date)||date>ukDate(Date.now())||date<months(ukDate(Date.now()),-12)||!await allowedClient(env,user,client))return err('Invalid business or date.');
  if(!(file instanceof File)||file.size<8||file.size>8*1024*1024)return err('Choose a PDF up to 8 MB.');
  const data=await file.arrayBuffer();if(new TextDecoder().decode(data.slice(0,5))!=='%PDF-')return err('Invalid PDF.');
  if(await env.DB.prepare('SELECT id FROM client_reports WHERE client_id=? AND due_date=?').bind(client,date).first())return err('A report already exists for that date.',409);
  const rid=crypto.randomUUID(),key='client-reports/'+client+'/'+rid+'.pdf';
  await env.UPLOADS.put(key,data);
  const setting=await env.DB.prepare('SELECT * FROM client_report_settings WHERE client_id=?').bind(client).first();
  try{await env.DB.prepare("INSERT INTO client_reports(id,client_id,due_date,period_start,period_end,kind,theme,format,payload,status,original_key) VALUES(?,?,?,?,?,?,?,?, '{}','historical',?)").bind(rid,client,date,date,date,setting?.kind||'care',setting?.theme||'prunus',setting?.format||'visual',key).run();}catch(e){await env.UPLOADS.delete(key);return err('Could not archive the report.',409);}
  return json({id:rid});
 }
 if(!request.headers.get('content-type')?.includes('application/json'))return err('Use JSON.');
 const raw=await request.text();if(raw.length>16000)return err('Request too large.',413);
 let data;try{data=JSON.parse(raw);}catch{return err('Invalid JSON.');}
 if(action==='settings'){
  const client=clean(data.client_id,50),cadence=Number(data.cadence),anchor=clean(data.anchor_date,10),kind=data.kind,theme=data.theme,format=data.format,recipient=clean(data.recipient,254).toLowerCase();
  if(!uuid.test(client)||!await allowedClient(env,user,client)||![0,1,4].includes(cadence)||!validDate(anchor)||!['seo','care'].includes(kind)||!themes.includes(theme)||!['visual','detailed'].includes(format)||recipient&&!await validRecipient(env,client,recipient))return err('Invalid settings or recipient. Use an existing verified client contact.');
  await env.DB.prepare('INSERT INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format,recipient) VALUES(?,?,?,?,?,?,?) ON CONFLICT(client_id) DO UPDATE SET cadence=excluded.cadence,anchor_date=excluded.anchor_date,kind=excluded.kind,theme=excluded.theme,format=excluded.format,recipient=excluded.recipient').bind(client,cadence,anchor,kind,theme,format,recipient).run();
  return json({message:'Schedule saved.'});
 }
 if(action==='generate'){
  const client=clean(data.client_id,50),due=clean(data.due_date,10);
  if(!uuid.test(client)||!validDate(due)||due>ukDate(Date.now())||due<months(ukDate(Date.now()),-12)||!await allowedClient(env,user,client))return err('Invalid business or report date.');
  const c=await env.DB.prepare('SELECT id,name,domain,gsc_property,ga4_property FROM clients WHERE id=? AND active=1').bind(client).first();
  const setting=await env.DB.prepare('SELECT * FROM client_report_settings WHERE client_id=?').bind(client).first()||{cadence:1,kind:'care',theme:'prunus',format:'visual'};
  return json(await prepare(env,c,setting,due));
 }
 if(!uuid.test(id))return err('Not found.',404);
 const r=await rowFor(env,id);if(!r||!r.active)return err('Not found.',404);
 const revision=Number(data.revision);
 if(action==='reopen'){
  const u=await env.DB.prepare("UPDATE client_reports SET status='draft',revision=revision+1,approved_at=NULL,original_key=NULL WHERE id=? AND revision=? AND status='approved' AND provider_id IS NULL").bind(id,revision).run();
  if(u.meta?.changes!==1)return err('Report already sending or changed.',409);
  if(r.original_key)await env.UPLOADS.delete(r.original_key);
  return json({message:'Approval withdrawn.'});
 }
 if(r.revision!==revision||r.status!=='draft')return err('Report changed or is no longer editable.',409);
 if(action==='edit'){
  const recipient=clean(data.recipient,254).toLowerCase(),subject=clean(data.subject,160),body=clean(data.email_body,2000);
  if(recipient&&!await validRecipient(env,r.client_id,recipient))return err('Choose a verified client contact.');
  const update=await env.DB.prepare("UPDATE client_reports SET summary=?,next_steps=?,recipient=?,subject=?,email_body=?,revision=revision+1 WHERE id=? AND revision=? AND status='draft'").bind(clean(data.summary,750),clean(data.next_steps,750),recipient,subject,body,id,revision).run();
  return update.meta?.changes===1?json({message:'Draft saved.'}):err('Report changed.',409);
 }
 if(action==='approve'){
  if(data.confirm!==true||!r.subject||!r.email_body||!await validRecipient(env,r.client_id,r.recipient))return err('Review the PDF and confirm the exact recipient, subject and email text first.');
  const key='client-reports/'+r.client_id+'/'+r.id+'-r'+revision+'-'+crypto.randomUUID()+'.pdf';
  await env.UPLOADS.put(key,reportPDF({...r,status:'approved'}));
  const update=await env.DB.prepare("UPDATE client_reports SET status='approved',approved_at=?,original_key=? WHERE id=? AND revision=? AND status='draft'").bind(new Date().toISOString(),key,id,revision).run();
  if(update.meta?.changes!==1){await env.UPLOADS.delete(key);return err('Report changed.',409);}
  return json({message:'Approved. Queued for UK working hours.'});
 }
 return err('Not found.',404);
}
