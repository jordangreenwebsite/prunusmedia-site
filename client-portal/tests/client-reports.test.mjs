import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {clientReportsRoute,dueFor,canSend,runClientReports} from '../src/client-reports.js';
import {reportPDF} from '../src/client-report-pdf.js';
const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b';
function harness(){
 const sql=new DatabaseSync(':memory:');
 for(const x of ['0001_initial.sql','0002_editorial.sql','0003_integrations.sql','0004_workspaces.sql','0018_enquiry_triage.sql','0096_ga4_reporting.sql','0112_client_reports.sql'])sql.exec(readFileSync(new URL('../migrations/'+x,import.meta.url),'utf8'));
 for(const [id,name,domain,email] of [[A,'Roofing','residential-roofing.co.uk','roofer@example.com'],[B,'Care','caringcompanionspetcare.co.uk','care@example.com']]){
 sql.prepare('INSERT INTO clients(id,slug,name,domain,contact_email) VALUES(?,?,?,?,?)').run(id,id,name,domain,email);
 sql.prepare("INSERT INTO client_members(id,client_id,email,role) VALUES(?,?,?,'owner')").run(id,id,email);}
 const DB={prepare(s){const q=sql.prepare(s);let params=[];const api={bind(...a){params=a;return api},async first(){return q.get(...params)||null},async all(){return {results:q.all(...params)}},async run(){return {meta:{changes:q.run(...params).changes}}}};return api;}};
 const files=new Map(),env={DB,UPLOADS:{get:async k=>files.has(k)?{body:files.get(k)}:null,put:async(k,v)=>files.set(k,v),delete:async k=>files.delete(k)}};
 const admin={admin:true,email:'owner@example.com'},a={admin:false,email:'roofer@example.com'},b={admin:false,email:'care@example.com'};
 async function call(path,user=admin,data=null,method=data?'POST':'GET'){
 const url=new URL('https://portal.prunusmedia.com'+path),request=new Request(url,{method,headers:data?{'content-type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
 const r=await clientReportsRoute(request,env,user,url);return {status:r.status,json:r.headers.get('content-type').includes('json')?await r.json():null,r};
 }
 return {sql,env,call,admin,a,b};
}
test('exact calendar cadence and UK weekday delivery window',()=>{
 assert.equal(dueFor({cadence:4,anchor_date:'2027-01-01'},'2027-04-30'),'2027-01-01');
 assert.equal(dueFor({cadence:4,anchor_date:'2027-01-01'},'2027-05-01'),'2027-05-01');
 assert.equal(dueFor({cadence:1,anchor_date:'2027-01-11'},'2027-02-10'),'2027-01-11');
 assert.equal(dueFor({cadence:1,anchor_date:'2027-01-31'},'2027-02-28'),'2027-02-28');
 assert.equal(dueFor({cadence:0,anchor_date:'2027-01-01'},'2027-05-01'),'');
 assert.equal(canSend(Date.parse('2027-01-04T08:29:00Z')),false);
 assert.equal(canSend(Date.parse('2027-01-04T08:30:00Z')),true);
 assert.equal(canSend(Date.parse('2027-01-03T10:00:00Z')),false);
 assert.equal(canSend(Date.parse('2027-07-05T07:30:00Z')),true);
});
test('reports are immutable after approval, tenant-safe, private, and need exact saved recipient',async()=>{
 const h=harness(),today=new Date().toISOString().slice(0,10);
 let r=await h.call('/api/client-reports/generate',h.admin,{client_id:A,due_date:today});
 assert.equal(r.status,200);const id=r.json.id;
 assert.equal((await h.call('/api/client-reports/generate',h.admin,{client_id:A,due_date:today})).json.id,id);
 assert.equal((await h.call('/api/client-reports?client='+A,h.a)).json.reports.length,0);
 assert.equal((await h.call('/api/client-reports/pdf/'+id,h.a)).status,404);
 assert.equal((await h.call('/api/client-reports?client='+A,h.b)).status,404);
 assert.equal((await h.call('/api/client-reports/pdf/'+id,h.b)).status,404);
 assert.equal((await h.call('/api/client-reports/approve/'+id,h.a,{revision:1,confirm:true})).status,403);
 assert.equal((await h.call('/api/client-reports/approve/'+id,h.admin,{revision:1,confirm:true})).status,400);
 assert.equal((await h.call('/api/client-reports/edit/'+id,h.admin,{revision:1,recipient:'care@example.com',subject:'Report',email_body:'Report'})).status,400);
 assert.equal((await h.call('/api/client-reports/edit/'+id,h.admin,{revision:1,recipient:'roofer@example.com',subject:'Report',email_body:'Hi Jason',summary:'Verified test summary'})).status,200);
 assert.equal((await h.call('/api/client-reports/approve/'+id,h.admin,{revision:1,confirm:true})).status,409);
 assert.equal((await h.call('/api/client-reports/approve/'+id,h.admin,{revision:2,confirm:true})).status,200);
 assert.equal((await h.call('/api/client-reports/edit/'+id,h.admin,{revision:2,recipient:'roofer@example.com'})).status,409);
 assert.equal((await h.call('/api/client-reports?client='+A,h.a)).json.reports.length,1);
 assert.equal((await h.call('/api/client-reports?client='+A,h.a)).json.reports[0].recipient,undefined);
 const pdf=await h.call('/api/client-reports/pdf/'+id,h.a);assert.equal(pdf.status,200);assert.match(await pdf.r.text(),/^%PDF/);
 assert.equal((await h.call('/api/client-reports/pdf/'+id,h.b)).status,404);
 assert.equal((await h.call('/api/client-reports/reopen/'+id,h.admin,{revision:2})).status,200);
 assert.equal((await h.call('/api/client-reports/pdf/'+id,h.a)).status,404);
});
test('scheduled run creates each due report once, never sends a draft, no synthetic data',async()=>{
 const h=harness();h.sql.prepare("INSERT INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format) VALUES(?,1,'2027-01-11','seo','roofing','visual')").run(A);
 await runClientReports(h.env,Date.parse('2027-01-11T09:00:00Z'));
 await runClientReports(h.env,Date.parse('2027-01-11T09:30:00Z'));
 assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM client_reports').get().n,1);
 const r=h.sql.prepare('SELECT * FROM client_reports').get();
 assert.equal(r.status,'draft');assert.equal(JSON.parse(r.payload).search.status,'not_connected');assert.equal(r.period_start,'2026-12-11');assert.equal(r.period_end,'2027-01-10');
 const pdf=reportPDF(r);assert.match(new TextDecoder().decode(pdf),/^%PDF-1.4/);
});
test('explicit reviewed approval queues one sealed PDF, rejected or uncertain send never repeats',async()=>{
 const h=harness(),now=Date.now(),today=new Date().toISOString().slice(0,10);
 const created=await h.call('/api/client-reports/generate',h.admin,{client_id:A,due_date:today});
 const id=created.json.id;
 await h.call('/api/client-reports/edit/'+id,h.admin,{revision:1,recipient:'roofer@example.com',subject:'Reviewed report',email_body:'Approved message'});
 await h.call('/api/client-reports/approve/'+id,h.admin,{revision:2,confirm:true});
 const row=h.sql.prepare('SELECT * FROM client_reports WHERE id=?').get(id);
 assert.ok(row.original_key);assert.equal(row.provider_id,null);
 const actual=await h.env.UPLOADS.get(row.original_key);assert.match(new TextDecoder().decode(actual.body),/^%PDF/);
 h.env.RESEND_API_KEY='mock-only';h.env.OTP_FROM_EMAIL='portal@contact.prunusmedia.com';
 let sends=0;const old=globalThis.fetch;
 const monday=new Date(now);while(monday.getUTCDay()===0||monday.getUTCDay()===6)monday.setUTCDate(monday.getUTCDate()+1);monday.setUTCHours(12,0,0,0);
 // Keep the synthetic approval fresh, without changing the actual sealed document.
 h.sql.prepare('UPDATE client_reports SET approved_at=? WHERE id=?').run(new Date(monday.getTime()-60000).toISOString(),id);
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sends++;const body=JSON.parse(opts.body);assert.deepEqual(body.to,['roofer@example.com']);assert.equal(body.text,'Approved message');assert.deepEqual(Buffer.from(body.attachments[0].content,'base64'),Buffer.from(actual.body));throw Error('simulated network ambiguity')};
 try{await runClientReports(h.env,monday.getTime());await runClientReports(h.env,monday.getTime()+1800000);assert.equal(sends,1);assert.match(h.sql.prepare('SELECT provider_id FROM client_reports WHERE id=?').get(id).provider_id,/^pending:/);}finally{globalThis.fetch=old;}
});
