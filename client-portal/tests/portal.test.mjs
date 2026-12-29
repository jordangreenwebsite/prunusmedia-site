import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { normalizeWebsiteDomain } from '../src/website-domain.js';

const base = 'https://portal.prunusmedia.com';
function environment(extraMigrations=[]) {
  const sqlite = new DatabaseSync(':memory:');
  for(const file of ['0001_initial.sql','0002_editorial.sql','0003_integrations.sql','0004_workspaces.sql','0005_lead_customers.sql','0017_owned_enquiry_recipients.sql','0018_enquiry_triage.sql',...extraMigrations])
    sqlite.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      let args = [];
      const query = {
        bind(...values) { args = values; return query; },
        async first() { return stmt.get(...args) || null; },
        async all() { return { results: stmt.all(...args) }; },
        async run() { const r=stmt.run(...args);return {...r,meta:{changes:Number(r.changes)}}; }
      };
      return query;
    },
    async batch(queries) {
      sqlite.exec('BEGIN');
      try {
        const results=[];
        for (const q of queries) results.push(await q.run());
        sqlite.exec('COMMIT');
        return results;
      } catch(err) { sqlite.exec('ROLLBACK'); throw err; }
    }
  };
  const files = new Map();
  const uploads = {
    async put(key,buffer) { files.set(key,buffer); },
    async get(key) { const v=files.get(key); return v ? {body:new Blob([v])} : null; },
    async delete(key) { files.delete(key); }
  };
  return { DB:db,UPLOADS:uploads,__files:files,ASSETS:{fetch:async()=>new Response('portal')},
    ADMIN_EMAILS:'admin@prunusmedia.com',ADMIN_NOTIFY_EMAIL:'admin@prunusmedia.com',
    AUTH_PEPPER:'test pepper must be securely generated in production',
    PRUNUS_TURNSTILE_SECRET:'test-only-secret',RESEND_API_KEY:'fake',OTP_FROM_EMAIL:'portal@contact.prunusmedia.com' };
}
function harness(env) {
  const outbound = [],pending = [];
  globalThis.fetch = async (url, options) => {
    if(url==='https://challenges.cloudflare.com/turnstile/v0/siteverify')return new Response(JSON.stringify({success:options.body.get('response')==='valid-test-token',hostname:'prunusmedia.com',action:'prunus-contact'}),{status:200});
    assert.equal(url,'https://api.resend.com/emails');
    outbound.push(JSON.parse(options.body));
    return new Response(JSON.stringify({id:'message-id'}),{status:200});
  };
  async function call(path,{method='GET',data,body,cookie='',origin=base,headers={}}={}) {
    const h = new Headers(headers);
    if(origin!==null)h.set('origin',origin);
    if(cookie)h.set('cookie',cookie);
    if(data!==undefined){h.set('content-type','application/json');body=JSON.stringify(data);}
    const req=new Request(base+path,{method,headers:h,body});
    const res=await worker.fetch(req,env,{waitUntil(p){pending.push(p);}});
    let json=null;
    if((res.headers.get('content-type')||'').includes('application/json')) json=await res.json();
    return {res,json};
  }
  async function login(email) {
    const before=outbound.length;
    const sent=await call('/api/auth/request-code',{method:'POST',data:{email}});
    assert.equal(sent.res.status,200);
    assert.equal(outbound.length,before+1,'Known account should receive OTP email');
    const last=outbound.at(-1);
    assert.equal(last.to[0],email);
    const code=last.text.match(/\b(\d{6})\b/)[1];
    const ok=await call('/api/auth/verify',{method:'POST',data:{email,code}});
    assert.equal(ok.res.status,200);
    const cookie=ok.res.headers.get('set-cookie').split(';')[0];
    assert.match(cookie,/^__Host-prunus_session=/);
    return {cookie,code};
  }
  return {call,login,outbound,pending,files:env.__files};
}
test('tenant isolation, invited email codes, private PDFs and trusted lead intake',async()=>{
  const env=environment(),h=harness(env);
  const unknown=await h.call('/api/auth/request-code',{method:'POST',data:{email:'stranger@example.com'}});
  assert.equal(unknown.res.status,200);
  assert.equal(h.outbound.length,0);
  const admin=await h.login('admin@prunusmedia.com');
  const reused=await h.call('/api/auth/verify',{method:'POST',data:{email:'admin@prunusmedia.com',code:admin.code}});
  assert.equal(reused.res.status,401,'OTP must be consumed once');
  const first=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,
    data:{name:'Residential Roofing & Fascias',slug:'residential-roofing-fascias',domain:'www.residentialroofingandfascias.co.uk',owner_email:'roofer@example.com'}});
  assert.equal(first.res.status,201);
  assert.match(first.json.ingest_token,/^[0-9a-f]{64}$/);
  const second=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,
    data:{name:'Example Flower Studio',slug:'example-flower-studio',domain:'flowers.example.com',owner_email:'flowers@example.com'}});
  assert.equal(second.res.status,201);
  const a=first.json.client_id,b=second.json.client_id;
  const roofer=await h.login('roofer@example.com');
  const florist=await h.login('flowers@example.com');
  let r=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(r.res.status,200);
  assert.equal(r.json.client.name,'Residential Roofing & Fascias');
  r=await h.call('/api/dashboard?client='+b,{cookie:roofer.cookie});
  assert.equal(r.res.status,404,'Client cannot query another tenant');
  r=await h.call('/api/requests/change',{method:'POST',cookie:roofer.cookie,
    data:{client_id:b,title:'Unapproved edit',body:'Try editing another business website.'}});
  assert.equal(r.res.status,404,'Client cannot write to another tenant');
  r=await h.call('/api/admin/clients',{method:'POST',cookie:roofer.cookie,
    data:{name:'Bad',slug:'bad',domain:'bad.example.com',owner_email:'bad@example.com'}});
  assert.equal(r.res.status,403,'Client is not agency admin');
  r=await h.call('/api/requests/change',{method:'POST',cookie:roofer.cookie,origin:'https://evil.example.com',
    data:{client_id:a,title:'Cross-origin edit',body:'Must not be accepted by the Worker.'}});
  assert.equal(r.res.status,403,'CSRF write must be blocked');
  const change=await h.call('/api/requests/change',{method:'POST',cookie:roofer.cookie,
    data:{client_id:a,title:'New opening hours',page_url:'/contact/',body:'Please show our revised opening times on the contact page.'}});
  assert.equal(change.res.status,201);
  const forged=await h.call('/api/ingest/lead',{method:'POST',origin:null,
    headers:{authorization:'Bearer '+second.json.ingest_token},
    data:{external_id:'roofing-form-123',name:'Person One',phone:'07700900123',postcode:'GL7 1AA',service:'Roofing',message:'Repair',source_page:'/',client_id:a}});
  assert.equal(forged.res.status,201);
  const bview=await h.call('/api/dashboard?client='+b,{cookie:florist.cookie});
  assert.equal(bview.json.leads.length,1,'Token B must always save to tenant B');
  const aview=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(aview.json.leads.length,0,'Tenant A cannot read tenant B leads');
  assert.equal(aview.json.requests.length,1);
  // A client may move only their own leads through the pipeline.
  const forbiddenLead=await h.call('/api/leads/'+bview.json.leads[0].id+'/status',{method:'PATCH',cookie:roofer.cookie,data:{status:'contacted'}});
  assert.equal(forbiddenLead.res.status,404,'Cannot change another tenant lead status');
  const ownLead=await h.call('/api/leads/'+bview.json.leads[0].id+'/status',{method:'PATCH',cookie:florist.cookie,data:{status:'contacted'}});
  assert.equal(ownLead.res.status,200);
  assert.equal(ownLead.json.status,'contacted');
  const invalidLead=await h.call('/api/leads/'+bview.json.leads[0].id+'/status',{method:'PATCH',cookie:florist.cookie,data:{status:'deleted'}});
  assert.equal(invalidLead.res.status,400,'Only documented pipeline statuses are allowed');
  const flowerLead=bview.json.leads[0].id;
  const noCrossCustomer=await h.call('/api/leads/'+flowerLead+'/customer',{method:'POST',cookie:roofer.cookie});
  assert.equal(noCrossCustomer.res.status,404,'One client cannot turn another client lead into their customer');
  const converted=await h.call('/api/leads/'+flowerLead+'/customer',{method:'POST',cookie:florist.cookie});
  assert.equal(converted.res.status,200);
  const repeated=await h.call('/api/leads/'+flowerLead+'/customer',{method:'POST',cookie:florist.cookie});
  assert.equal(repeated.res.status,200,'Adding same customer twice is idempotent');
  const customerView=await h.call('/api/dashboard?client='+b,{cookie:florist.cookie});
  assert.equal(customerView.json.customers.length,1);
  assert.equal(customerView.json.leads[0].is_customer,1);
  const otherCustomerView=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(otherCustomerView.json.customers.length,0,'Other business has no access to customer record');
  const reverted=await h.call('/api/leads/'+flowerLead+'/customer',{method:'DELETE',cookie:florist.cookie});
  assert.equal(reverted.res.status,200);
  const afterRemove=await h.call('/api/dashboard?client='+b,{cookie:florist.cookie});
  assert.equal(afterRemove.json.customers.length,0);
  assert.equal(afterRemove.json.leads.length,1,'Original lead remains when removed from customers');
  const updatedB=await h.call('/api/dashboard?client='+b,{cookie:florist.cookie});
  assert.equal(updatedB.json.leads[0].status,'contacted');
  const crossOrigin=await h.call('/api/leads/'+bview.json.leads[0].id+'/status',{method:'PATCH',cookie:florist.cookie,origin:'https://external.invalid',data:{status:'dealt-with'}});
  assert.equal(crossOrigin.res.status,403,'Pipeline status writes require a same-origin request');

  const validLead=await h.call('/api/ingest/lead',{method:'POST',origin:null,
    headers:{authorization:'Bearer '+first.json.ingest_token},
    data:{external_id:'roofing-form-124',name:'Roofer Lead',phone:'07700900123',postcode:'GL7 1AA',source_page:'/contact/',message:'Please call me'}});
  assert.equal(validLead.res.status,201);
  const duplicated=await h.call('/api/ingest/lead',{method:'POST',origin:null,
    headers:{authorization:'Bearer '+first.json.ingest_token},
    data:{external_id:'roofing-form-124',name:'Roofer Lead',phone:'07700900123',source_page:'/contact/'}});
  assert.equal(duplicated.res.status,201);
  r=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(r.json.leads.length,1,'Idempotent integration should not duplicate leads');
  const badFile=new FormData();badFile.set('client_id',a);badFile.set('title','Bad document');
  badFile.set('file',new File(['not a real pdf'],'blog.pdf',{type:'application/pdf'}));
  r=await h.call('/api/requests/blog',{method:'POST',cookie:roofer.cookie,body:badFile});
  assert.equal(r.res.status,415);
  const form=new FormData();form.set('client_id',a);form.set('title','A complete roof blog');
  form.set('body','Original article supplied by the customer for review.');
  form.set('file',new File(['%PDF-1.4\nThis is test data'],'full-draft.pdf',{type:'application/pdf'}));
  const article=await h.call('/api/requests/blog',{method:'POST',cookie:roofer.cookie,body:form});
  assert.equal(article.res.status,201);
  assert.equal(h.files.size,1,'PDF is stored privately');
  const wrong=await h.call('/api/files/'+article.json.id,{cookie:florist.cookie});
  assert.equal(wrong.res.status,404,'PDF cannot be downloaded across tenants');
  const correct=await h.call('/api/files/'+article.json.id,{cookie:roofer.cookie});
  assert.equal(correct.res.status,200);
  assert.match(correct.res.headers.get('content-disposition'),/^attachment/);
  assert.match(await correct.res.text(),/^%PDF-/);
  const status=await h.call('/api/admin/requests/'+article.json.id,{method:'PATCH',cookie:admin.cookie,
    data:{status:'working',staff_note:'Reviewing the article now.'}});
  assert.equal(status.res.status,200);
  const requestList=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(requestList.json.requests.find(x=>x.id===article.json.id).status,'working');
  assert.ok(requestList.json.requests.find(x=>x.id===article.json.id).staff_note);
  const signedOut=await h.call('/api/auth/logout',{method:'POST',cookie:roofer.cookie,data:{}});
  assert.equal(signedOut.res.status,200);
  r=await h.call('/api/dashboard?client='+a,{cookie:roofer.cookie});
  assert.equal(r.res.status,401);
  await Promise.all(h.pending);
});


test('website domain validation accepts a pasted homepage URL but rejects unsafe addresses',()=>{
  for(const [entered,expected] of [
    ['https://www.pppowerdetailing.com','www.pppowerdetailing.com'],
    ['HTTPS://WWW.PPPOWERDETAILING.COM/','www.pppowerdetailing.com'],
    ['http://example.co.uk/','example.co.uk'],
    ['www.example.co.uk','www.example.co.uk'],
    ['example.co.uk/','example.co.uk'],
    ['  https://example.co.uk  ','example.co.uk']
  ]){
    const result=normalizeWebsiteDomain(entered);
    assert.equal(result.error,null,'Should accept '+entered);
    assert.equal(result.domain,expected);
  }
  for(const entered of [
    'https://example.co.uk/blog',
    'https://example.co.uk/?token=abc',
    'https://example.co.uk/#section',
    'https://user:password@example.co.uk',
    'https://example.co.uk:8080/',
    'https://localhost/',
    'https://127.0.0.1/',
    'https://site..co.uk/',
    'javascript:alert(1)',
    '//example.co.uk/',
    'https://intranet/'
  ]){
    assert.ok(normalizeWebsiteDomain(entered).error,'Should reject '+entered);
  }
});
test('admin can create PP Power Detailing from a complete URL without touching another tenant',async()=>{
  const env=environment(),h=harness(env);
  const admin=await h.login('admin@prunusmedia.com');
  const created=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{
    name:'PP Power Detailing',slug:'pp-power-detailing',domain:'https://www.pppowerdetailing.com',
    owner_email:'info@pppowerdetailing.com'
  }});
  assert.equal(created.res.status,201,JSON.stringify(created.json));
  const dashboard=await h.call('/api/dashboard?client='+created.json.client_id,{cookie:admin.cookie});
  assert.equal(dashboard.res.status,200);
  assert.equal(dashboard.json.client.domain,'www.pppowerdetailing.com');
  const duplicate=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{
    name:'Different client',slug:'new-unique-client',domain:'https://www.pppowerdetailing.com/',
    owner_email:'owner@example.co.uk'
  }});
  assert.equal(duplicate.res.status,409);
  assert.match(duplicate.json.error,/already connected/i);
  const invalid=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{
    name:'Wrong URL',slug:'wrong-url',domain:'https://www.pppowerdetailing.com/private',
    owner_email:'owner@example.co.uk'
  }});
  assert.equal(invalid.res.status,400);
  assert.match(invalid.json.error,/homepage address only/i);
  await Promise.all(h.pending);
});

test('agency owner can safely correct a client sign-in email without moving the workspace',async()=>{
  const env=environment(),h=harness(env);
  const admin=await h.login('admin@prunusmedia.com');
  const a=(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,
    data:{name:'Art Studio',slug:'art-studio',domain:'art.example.com',owner_email:'artist@old.example.com'}})).json.client_id;
  const b=(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,
    data:{name:'Other Studio',slug:'other-studio',domain:'other.example.com',owner_email:'other@example.com'}})).json.client_id;
  const previous=await h.login('artist@old.example.com');
  const other=await h.login('other@example.com');
  let r=await h.call('/api/admin/clients/'+a+'/members',{cookie:admin.cookie});
  assert.equal(r.res.status,200);
  assert.deepEqual(r.json.members.map(m=>m.email),['artist@old.example.com']);
  const member=r.json.members[0];
  assert.equal(member.role,'owner');

  // A normal client can neither enumerate accounts nor edit any sign-in identity.
  r=await h.call('/api/admin/clients/'+a+'/members',{cookie:previous.cookie});
  assert.equal(r.res.status,403);
  r=await h.call('/api/admin/clients/'+a+'/members/'+member.id,{
    method:'PATCH',cookie:other.cookie,data:{email:'attacker@example.com'}});
  assert.equal(r.res.status,403);
  r=await h.call('/api/admin/clients/'+a+'/members/'+member.id,{
    method:'PATCH',cookie:admin.cookie,origin:'https://attacker.example.com',data:{email:'attacker@example.com'}});
  assert.equal(r.res.status,403);
  r=await h.call('/api/admin/clients/'+a+'/members/'+member.id,{
    method:'PATCH',cookie:admin.cookie,data:{email:'invalid'}});
  assert.equal(r.res.status,400);

  // Existing team membership cannot be silently merged or overwritten.
  r=await h.call('/api/admin/members',{method:'POST',cookie:admin.cookie,
    data:{client_id:a,email:'editor@example.com'}});
  assert.equal(r.res.status,200);
  r=await h.call('/api/admin/clients/'+a+'/members/'+member.id,{
    method:'PATCH',cookie:admin.cookie,data:{email:'editor@example.com'}});
  assert.equal(r.res.status,409);

  // A code issued before the change must not be usable afterwards.
  r=await h.call('/api/auth/request-code',{method:'POST',data:{email:'artist@old.example.com'}});
  assert.equal(r.res.status,200);
  const oldCode=h.outbound.at(-1).text.match(/\b(\d{6})\b/)[1];

  r=await h.call('/api/admin/clients/'+a+'/members/'+member.id,{
    method:'PATCH',cookie:admin.cookie,data:{email:'Artist@NEW.example.com'}});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  assert.equal(r.json.member.email,'artist@new.example.com');
  r=await h.call('/api/dashboard?client='+a,{cookie:previous.cookie});
  assert.equal(r.res.status,401,'Existing login session at old email is revoked');
  r=await h.call('/api/auth/verify',{method:'POST',data:{email:'artist@old.example.com',code:oldCode}});
  assert.equal(r.res.status,401,'Unspent codes for previous email are revoked');
  const before=h.outbound.length;
  r=await h.call('/api/auth/request-code',{method:'POST',data:{email:'artist@old.example.com'}});
  assert.equal(r.res.status,200);
  assert.equal(h.outbound.length,before,'Old address is no longer invited');
  const newUser=await h.login('artist@new.example.com');
  r=await h.call('/api/dashboard?client='+a,{cookie:newUser.cookie});
  assert.equal(r.res.status,200);
  assert.equal(r.json.client.contact_email,'artist@old.example.com','Contact address is independent of login');
  r=await h.call('/api/dashboard?client='+b,{cookie:newUser.cookie});
  assert.equal(r.res.status,404,'Renamed member gains no other tenant');
  r=await h.call('/api/dashboard?client='+b,{cookie:other.cookie});
  assert.equal(r.res.status,200,'Another tenant remains accessible');

  // Admin audit identifies who changed the account and the old/new addresses.
  r=await h.call('/api/admin/clients/'+a+'/members',{cookie:admin.cookie});
  assert.deepEqual(r.json.members.map(m=>m.email),['artist@new.example.com','editor@example.com']);
  const audit=await env.DB.prepare("SELECT * FROM audit_log WHERE event='member.signin_email_changed' AND client_id=?").bind(a).first();
  assert.equal(audit.actor_email,'admin@prunusmedia.com');
  assert.match(audit.resource_id,/artist@old.example.com\|artist@new.example.com/);
});


test('native Prunus enquiry saves once, sends to existing Gmail and exposes only owned leads',async()=>{
  const env=environment(),h=harness(env);
  // Simulate the production provisioning migration in the existing test D1.
  await env.DB.prepare('INSERT INTO clients(id,slug,name,domain,contact_email) VALUES (?,?,?,?,?)').bind('own','prunus-media','Prunus Media','prunusmedia.com','contactprunusmedia@gmail.com').run();
  await env.DB.prepare('INSERT INTO sites(id,client_id,domain) VALUES (?,?,?)').bind('own-site','own','prunusmedia.com').run();
  const admin=await h.login('admin@prunusmedia.com');
  const other=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'Other',slug:'other',domain:'other.example.com',owner_email:'other@example.com'}});
  const data=new URLSearchParams({external_id:'550e8400-e29b-41d4-a716-446655440000','cf-turnstile-response':'valid-test-token',name:'Test Person',email:'person@example.com',service:'SEO',message:'Please help',business:'Test business',website:'https://example.com',stage:'Not getting found',client_id:other.json.client_id});
  const send=(origin,body=data)=>h.call('/api/public/prunus-enquiry',{method:'POST',origin,body,headers:{'accept':'application/json','cf-connecting-ip':'192.0.2.1'}});
  assert.equal((await send('https://evil.example.com')).res.status,403);
  const before=h.outbound.length;
  const missing=new URLSearchParams(data);missing.delete('cf-turnstile-response');
  assert.equal((await send('https://prunusmedia.com',missing)).res.status,400);
  const invalid=new URLSearchParams(data);invalid.set('cf-turnstile-response','bad-token');
  assert.equal((await send('https://prunusmedia.com',invalid)).res.status,400);
  assert.equal(h.outbound.length,before);
  const result=await send('https://prunusmedia.com');
  assert.equal(result.res.status,200);
  assert.equal(result.res.headers.get('access-control-allow-origin'),'https://prunusmedia.com');
  assert.equal(h.outbound.length,before+1);
  assert.equal(h.outbound.at(-1).to[0],'contactprunusmedia@gmail.com');assert.equal(h.outbound.at(-1).bcc,undefined);
  assert.equal(h.outbound.at(-1).reply_to,'person@example.com');
  assert.match(h.outbound.at(-1).text,/Test business/);
  assert.equal((await send('https://prunusmedia.com')).res.status,200);
  assert.equal(h.outbound.length,before+1);
  const owned=await h.call('/api/dashboard?client=own',{cookie:admin.cookie});
  assert.equal(owned.json.leads.length,1);
  assert.equal(owned.json.can_manage_enquiries,true);
  const external=await h.call('/api/dashboard?client='+other.json.client_id,{cookie:admin.cookie});
  assert.equal(external.json.leads.length,0);
  assert.equal(external.json.can_manage_enquiries,false);
  const outsider=await h.login('other@example.com');
  assert.equal((await h.call('/api/dashboard?client=own',{cookie:outsider.cookie})).res.status,404);
  assert.equal((await h.call('/api/leads/'+owned.json.leads[0].id+'/status',{method:'PATCH',cookie:admin.cookie,data:{status:'contacted'}})).res.status,200);
  const spam=new URLSearchParams(data);spam.set('company_fax','bot');spam.set('external_id',crypto.randomUUID());
  assert.equal((await send('https://prunusmedia.com',spam)).res.status,200);
  assert.equal((await h.call('/api/dashboard?client=own',{cookie:admin.cookie})).json.leads.length,1);
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'?previousFetch(url,options):new Response('',{status:503});
  const failed=new URLSearchParams(data);failed.set('external_id',crypto.randomUUID());
  assert.equal((await send('https://prunusmedia.com',failed)).res.status,200);
  assert.equal((await h.call('/api/dashboard?client=own',{cookie:admin.cookie})).json.leads.length,2);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS total FROM notifications WHERE event='website.enquiry' AND status='failed'").first()).total,1);
});

test('owner inbox includes all five approved businesses and excludes private clients',async()=>{
  const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
  const add=async(name,slug,domain,email)=>(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name,slug,domain,owner_email:email}})).json;
  const pm=await add('Prunus Media','prunus-media','prunusmedia.com','owner@example.com'),uk=await add('UK Trade Websites','uk-trade-websites','www.uktradewebsites.co.uk','owner@example.com'),other=await add('Private client','private-client','client.example.com','private@example.com');
  const jpc=await add('J Piper Cleaning','jpiper-cleaning','jpipercleaning.com','owner@example.com');
  const wcc=await add('Window Cleaning Calculator','window-cleaning-calculator','windowcleaningcalculator.co.uk','owner@example.com');
  const art=await add('Michal Rebekah Art','michal-rebekah-art','www.michalrebekahart.com','owner@example.com');
  for(const [item,name] of [[pm,'Prunus lead'],[uk,'Trades lead'],[jpc,'Cleaning lead'],[wcc,'Calculator lead'],[art,'Art lead'],[other,'Private lead']]){
    const r=await h.call('/api/ingest/lead',{method:'POST',origin:null,headers:{authorization:'Bearer '+item.ingest_token},data:{external_id:crypto.randomUUID(),name,email:'lead@example.com',source_page:'/contact/'}});
    assert.equal(r.res.status,201);
  }
  const all=await h.call('/api/admin/owned-enquiries',{cookie:admin.cookie});
  assert.equal(all.res.status,200);assert.deepEqual(all.json.leads.map(l=>l.full_name).sort(),['Art lead','Calculator lead','Cleaning lead','Prunus lead','Trades lead']);
  const session=await h.call('/api/session',{cookie:admin.cookie});assert.equal(session.json.clients.filter(c=>c.owned).length,5);
  assert.equal(all.json.businesses.length,5);
  for(const item of [jpc,wcc,art]){
    const own=await h.call('/api/admin/owned-enquiries?client='+item.client_id,{cookie:admin.cookie});
    assert.equal(own.res.status,200);assert.equal(own.json.leads.length,1);
  }
  const trades=await h.call('/api/dashboard?client='+uk.client_id,{cookie:admin.cookie});assert.equal(trades.json.leads.length,1);assert.equal(trades.json.can_manage_enquiries,true);
  const privateAdmin=await h.call('/api/dashboard?client='+other.client_id,{cookie:admin.cookie});assert.equal(privateAdmin.json.leads.length,0);
  assert.equal((await h.call('/api/admin/owned-enquiries?client='+other.client_id,{cookie:admin.cookie})).res.status,404);
  const person=await h.login('private@example.com');assert.equal((await h.call('/api/admin/owned-enquiries',{cookie:person.cookie})).res.status,403);
  const privateView=await h.call('/api/dashboard?client='+other.client_id,{cookie:person.cookie});assert.equal(privateView.json.leads.length,1);
  const privateId=privateView.json.leads[0].id,tradeId=trades.json.leads[0].id;
  assert.equal((await h.call('/api/leads/'+privateId+'/status',{method:'PATCH',cookie:admin.cookie,data:{status:'contacted'}})).res.status,404);
  assert.equal((await h.call('/api/leads/'+privateId+'/customer',{method:'POST',cookie:admin.cookie})).res.status,403);
  assert.equal((await h.call('/api/leads/'+tradeId+'/status',{method:'PATCH',cookie:admin.cookie,data:{status:'contacted'}})).res.status,200);
  assert.equal((await h.call('/api/leads/'+tradeId+'/customer',{method:'POST',cookie:admin.cookie})).res.status,200);
  const customers=await h.call('/api/admin/owned-enquiries?filter=customers',{cookie:admin.cookie});assert.deepEqual(customers.json.leads.map(l=>l.full_name),['Trades lead']);
  const filtered=await h.call('/api/admin/owned-enquiries?client='+pm.client_id,{cookie:admin.cookie});assert.deepEqual(filtered.json.leads.map(l=>l.full_name),['Prunus lead']);
});

test('owned workspace migrations preserve existing records and are idempotent',()=>{
  const sqlite=new DatabaseSync(':memory:');
  for(const file of ['0001_initial.sql','0002_editorial.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  sqlite.exec("INSERT INTO clients(id,slug,name,domain,contact_email) VALUES ('existing-art','art-existing','My existing art workspace','www.michalrebekahart.com','art@example.com'); INSERT INTO sites(id,client_id,domain) VALUES ('existing-site','existing-art','www.michalrebekahart.com'); INSERT INTO clients(id,slug,name,domain,contact_email) VALUES ('client','client','Private client','example.com','private@example.com');");
  for(let i=0;i<2;i++)for(const file of ['0014_prunus_own_enquiries.sql','0015_uk_trades_owned_workspace.sql','0016_additional_owned_workspaces.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM clients').get().total,6);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM sites').get().total,5);
  assert.equal(sqlite.prepare("SELECT contact_email FROM clients WHERE id='existing-art'").get().contact_email,'art@example.com');
  assert.equal(sqlite.prepare("SELECT name FROM clients WHERE id='existing-art'").get().name,'My existing art workspace');
  assert.equal(sqlite.prepare("SELECT client_id FROM sites WHERE id='existing-site'").get().client_id,'existing-art');
  for(const site of sqlite.prepare("SELECT id FROM sites WHERE id!='existing-site'").all())assert.match(site.id,/^[a-f0-9-]{36}$/);
  sqlite.close();
});

test('owned notification settings and explicit email intake preserve client privacy and existing storage-only route',async()=>{
  const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
  const add=async(name,slug,domain,email)=>(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name,slug,domain,owner_email:email}})).json;
  const uk=await add('UK Trade Websites','uk-trade-websites','www.uktradewebsites.co.uk','owner@example.com');
  const art=await add('Art','art','michalrebekahart.com','owner@example.com');
  const other=await add('Private','private','private.example.com','private@example.com');
  const route=id=>'/api/admin/owned-enquiry-recipient/'+id;
  assert.equal((await h.call(route(uk.client_id),{cookie:admin.cookie})).json.email,'uktradewebsites@gmail.com');
  assert.equal((await h.call(route(art.client_id),{cookie:admin.cookie})).json.email,'michalrebekahart@hotmail.com');
  assert.equal((await h.call(route(other.client_id),{cookie:admin.cookie})).res.status,404);
  const privateUser=await h.login('private@example.com');
  assert.equal((await h.call(route(uk.client_id),{cookie:privateUser.cookie})).res.status,403);
  assert.equal((await h.call(route(uk.client_id),{method:'PATCH',cookie:admin.cookie,data:{email:'bad'}})).res.status,400);
  assert.equal((await h.call(route(uk.client_id),{method:'PATCH',cookie:admin.cookie,data:{email:'new@example.com'}})).res.status,200);
  const payload={external_id:crypto.randomUUID(),name:'Test lead',email:'reply@example.com',source_page:'/contact/',message:'test',recipient:'evil@example.com'};
  const send=(item,path,data=payload)=>h.call(path,{method:'POST',origin:null,headers:{authorization:'Bearer '+item.ingest_token},data});
  const before=h.outbound.length;
  assert.equal((await send(uk,'/api/ingest/owned-lead')).res.status,201);
  assert.equal(h.outbound.length,before+1);assert.equal(h.outbound.at(-1).to[0],'new@example.com');assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);assert.equal(h.outbound.at(-1).reply_to,'reply@example.com');
  assert.equal((await send(uk,'/api/ingest/owned-lead')).res.status,201);assert.equal(h.outbound.length,before+1);
  assert.equal((await send(other,'/api/ingest/owned-lead')).res.status,401);
  assert.equal((await send(art,'/api/ingest/lead')).res.status,201);assert.equal(h.outbound.length,before+1);
  assert.equal((await send(art,'/api/ingest/owned-lead',{...payload,external_id:crypto.randomUUID()})).res.status,201);
  assert.equal(h.outbound.at(-1).to[0],'michalrebekahart@hotmail.com');assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);
  assert.equal((await h.call('/api/dashboard?client='+uk.client_id,{cookie:admin.cookie})).json.client.contact_email,'owner@example.com');
});

test('owner can delete, mark spam, quarantine repeat senders and restore without exposing clients',async()=>{
  const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
  const add=async(name,slug,domain,email)=>(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name,slug,domain,owner_email:email}})).json;
  const uk=await add('Trades','trades','uktradewebsites.co.uk','owner@example.com'),privateClient=await add('Private','private','private.example.com','client@example.com');
  const send=(item,email,message,path='/api/ingest/owned-lead')=>h.call(path,{method:'POST',origin:null,headers:{authorization:'Bearer '+item.ingest_token},data:{external_id:crypto.randomUUID(),name:'Example Person',email,source_page:'/contact/',message}});
  const inbox=filter=>h.call('/api/admin/owned-enquiries?filter='+filter,{cookie:admin.cookie});
  const triage=(id,action,cookie=admin.cookie)=>h.call('/api/leads/'+id+'/triage',{method:'PATCH',cookie,data:{action}});
  assert.equal((await send(uk,'junk@example.com','Hello')).res.status,201);
  const first=(await inbox('all')).json.leads[0];
  assert.equal((await triage(first.id,'spam')).res.status,200);
  assert.equal((await inbox('all')).json.leads.length,0);
  assert.equal((await inbox('spam')).json.leads.length,1);
  const before=h.outbound.length;
  assert.equal((await send(uk,'junk@example.com','Another message')).res.status,201);
  assert.equal(h.outbound.length,before);assert.equal((await inbox('spam')).json.leads.length,2);
  assert.equal((await send(uk,'other@example.com','https://a.test https://b.test https://c.test https://d.test')).res.status,201);
  assert.equal(h.outbound.length,before);assert.equal((await inbox('spam')).json.leads.length,3);
  assert.equal((await send(uk,'real@example.com','I need help with SEO for my website https://example.com')).res.status,201);
  assert.equal(h.outbound.length,before+1);
  const real=(await inbox('all')).json.leads[0];
  assert.equal((await triage(real.id,'delete')).res.status,200);
  assert.equal((await inbox('all')).json.leads.length,0);
  assert.equal((await inbox('deleted')).json.leads.length,1);
  assert.equal((await triage(real.id,'restore')).res.status,200);
  assert.equal((await inbox('all')).json.leads.length,1);
  assert.equal((await triage(first.id,'restore')).res.status,200);
  assert.equal((await send(uk,'junk@example.com','Genuine follow up')).res.status,201);
  assert.equal(h.outbound.length,before+2);
  assert.equal((await send(privateClient,'junk@example.com','Private message','/api/ingest/lead')).res.status,201);
  const client=await h.login('client@example.com'),privateView=await h.call('/api/dashboard?client='+privateClient.client_id,{cookie:client.cookie});
  assert.equal(privateView.json.leads.length,1);
  assert.equal((await triage(privateView.json.leads[0].id,'delete')).res.status,404);
  assert.equal((await triage(real.id,'spam',client.cookie)).res.status,403);
  assert.equal((await h.call('/api/leads/'+real.id+'/customer',{method:'POST',cookie:admin.cookie})).res.status,200);
  assert.equal((await triage(real.id,'delete')).res.status,409);
});

test('shared public intake routes only the two approved websites, verifies hostname/action and preserves quote details',async()=>{
  const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
  const add=async(name,slug,domain)=>(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name,slug,domain,owner_email:'owner@example.com'}})).json;
  const uk=await add('Trades','trades','uktradewebsites.co.uk'),jpc=await add('Cleaning','cleaning','jpipercleaning.com');
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    if(url==='https://challenges.cloudflare.com/turnstile/v0/siteverify'){
      const token=options.body.get('response');
      const values={'uk-valid':['uktradewebsites.co.uk','utw-contact'],'jpc-valid':['jpipercleaning.com','jpc-contact'],'bad-action':['jpipercleaning.com','utw-contact']};
      const pair=values[token];
      return new Response(JSON.stringify({success:!!pair,hostname:pair?.[0],action:pair?.[1]}),{status:200});
    }
    return previousFetch(url,options);
  };
  const id=crypto.randomUUID();
  const send=(origin,token,extra={})=>h.call('/api/public/owned-enquiry',{method:'POST',origin,body:new URLSearchParams({name:'Test Customer',email:'reply@example.com',phone:'07700900123',external_id:id,'cf-turnstile-response':token,message:'Please quote',...extra}),headers:{accept:'application/json','content-type':'application/x-www-form-urlencoded'}});
  const before=h.outbound.length;
  assert.equal((await send('https://invalid.example.com','uk-valid')).res.status,403);
  assert.equal((await send('https://jpipercleaning.com','uk-valid')).res.status,400);
  assert.equal((await send('https://jpipercleaning.com','bad-action')).res.status,400);
  assert.equal((await send('https://uktradewebsites.co.uk','uk-valid',{package:'Website and SEO'})).res.status,200);
  assert.equal(h.outbound.at(-1).to[0],'uktradewebsites@gmail.com');assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);
  assert.equal((await send('https://uktradewebsites.co.uk','uk-valid')).res.status,200);
  assert.equal(h.outbound.length,before+1);
  assert.equal((await send('https://jpipercleaning.com','jpc-valid',{quote_breakdown:'Estimate £60',source_page:'/request-a-quote/'})).res.status,200);
  assert.equal(h.outbound.at(-1).to[0],'jordanjpiper@aol.com');assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);
  const dashboard=await h.call('/api/dashboard?client='+jpc.client_id,{cookie:admin.cookie});
  assert.equal(dashboard.json.leads.length,1);assert.match(dashboard.json.leads[0].message,/Estimate £60/);
});

test('Caring Companions public form preserves tenant privacy and fixed client recipient',async()=>{
 const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
 const created=(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'Caring Companions',slug:'caring-companions',domain:'caringcompanionspetcare.co.uk',owner_email:'client@example.com'}})).json;
 const previous=globalThis.fetch;
 globalThis.fetch=async(url,options)=>url.includes('siteverify')?new Response(JSON.stringify({success:true,hostname:'caringcompanionspetcare.co.uk',action:'caring-contact'})):previous(url,options);
 const data=new URLSearchParams({name:'Test Visitor',email:'visitor@example.com',phone:'07700900123',postcode:'NP22 1AA',cancellation_policy_accepted:'Yes',external_id:crypto.randomUUID(),'cf-turnstile-response':'valid','services[]':'Pet sitting',message:'Please send details',recipient:'attacker@example.com'});
 const result=await h.call('/api/public/owned-enquiry',{method:'POST',origin:'https://caringcompanionspetcare.co.uk',headers:{accept:'application/json','content-type':'application/x-www-form-urlencoded'},body:data});
 assert.equal(result.res.status,200);
 assert.equal(h.outbound.at(-1).to[0],'caringcompanionspetsitting@outlook.com');assert.equal(h.outbound.at(-1).bcc,undefined);
 assert.equal((await h.call('/api/dashboard?client='+created.client_id,{cookie:admin.cookie})).json.leads.length,0);
 const client=await h.login('client@example.com');
 const leads=(await h.call('/api/dashboard?client='+created.client_id,{cookie:client.cookie})).json.leads;
 assert.equal(leads.length,1);assert.match(leads[0].message,/Pet sitting/);
 assert.ok(!(await h.call('/api/admin/owned-enquiries',{cookie:admin.cookie})).json.businesses.some(x=>x.id===created.client_id));
});

test('owner copy only covers the five owned domains and avoids a duplicate to the same address',async()=>{
  const {notifyOwnedEnquiry}=await import('../src/owned-enquiry-mail.js');
  const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
  const add=async(name,slug,domain)=>(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name,slug,domain,owner_email:'owner@example.com'}})).json;
  const calc=await add('Calculator','calculator','www.windowcleaningcalculator.co.uk');
  const send=()=>h.call('/api/ingest/owned-lead',{method:'POST',origin:null,headers:{authorization:'Bearer '+calc.ingest_token},data:{external_id:crypto.randomUUID(),name:'Test enquiry',email:'visitor@example.com',message:'Test only',source_page:'/'}});
  assert.equal((await send()).res.status,201);
  assert.deepEqual(h.outbound.at(-1).to,['uktradewebsites@gmail.com']);
  assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);
  await h.call('/api/admin/owned-enquiry-recipient/'+calc.client_id,{method:'PATCH',cookie:admin.cookie,data:{email:'ContactPrunusMedia@gmail.com'}});
  assert.equal((await send()).res.status,201);
  assert.deepEqual(h.outbound.at(-1).to,['ContactPrunusMedia@gmail.com']);
  assert.equal(h.outbound.at(-1).bcc,undefined);
  await notifyOwnedEnquiry(env,{domain:'private.example.com',name:'Private',client_id:calc.client_id},{id:crypto.randomUUID(),name:'Test',email:'visitor@example.com',source:'/'},'private@example.com');
  assert.deepEqual(h.outbound.at(-1).to,['private@example.com']);
  assert.equal(h.outbound.at(-1).bcc,undefined);
});

test('J Piper contact and calculator accept enquiries without a phone and keep security and notification routing',async()=>{
 const env=environment(),h=harness(env),admin=await h.login('admin@prunusmedia.com');
 const jpc=(await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'Cleaning',slug:'cleaning',domain:'jpipercleaning.com',owner_email:'owner@example.com'}})).json;
 await h.call('/api/admin/owned-enquiry-recipient/'+jpc.client_id,{method:'PATCH',cookie:admin.cookie,data:{email:'jpipercleaning@gmail.com'}});
 const previous=globalThis.fetch;
 try{
 globalThis.fetch=async(url,options)=>url.includes('siteverify')?new Response(JSON.stringify({success:true,hostname:'jpipercleaning.com',action:'jpc-contact'})):previous(url,options);
 const send=(extra={})=>h.call('/api/public/owned-enquiry',{method:'POST',origin:'https://jpipercleaning.com',headers:{accept:'application/json','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({name:'Test Visitor',email:'visitor@example.com',message:'Could you contact me about cleaning?',external_id:crypto.randomUUID(),'cf-turnstile-response':'valid',...extra})});
 const before=h.outbound.length;
 assert.equal((await send({phone:'invalid'})).res.status,400);
 assert.equal((await send({message:''})).res.status,400);
 assert.equal((await send({'cf-turnstile-response':''})).res.status,400);
 assert.equal(h.outbound.length,before);
 assert.equal((await send()).res.status,200);
 assert.deepEqual(h.outbound.at(-1).to,['jpipercleaning@gmail.com']);
 assert.deepEqual(h.outbound.at(-1).bcc,['contactprunusmedia@gmail.com']);
 assert.equal((await send({message:'',form_type:'Domestic Quote Calculator',postcode:'GL7 1AA',property_type:'Detached',storeys:'2',quote_breakdown:'Estimate £60'})).res.status,200);
 const dashboard=await h.call('/api/dashboard?client='+jpc.client_id,{cookie:admin.cookie});
 assert.equal(dashboard.json.leads.length,2);
 assert.ok(dashboard.json.leads.every(l=>!l.phone));
 assert.ok(dashboard.json.leads.some(l=>l.message.includes('Estimate £60')));
 }finally{globalThis.fetch=previous;}
});

test('My Sweet Pea owner sign-in, product publishing, private sale and tenant isolation',async()=>{
 const env=environment(['0100_my_sweet_pea_workspace.sql','0101_flower_products.sql','0102_flower_description_rich.sql','0103_flower_catalogue_fields.sql','0105_flower_categories.sql']);
 const {call,login,files}=harness(env);
 const owner=await login('mysweetpeaflowers@gmail.com');
 const session=await call('/api/session',{cookie:owner.cookie});
 assert.equal(session.json.clients.length,1);
 const client=session.json.clients[0].id;
 assert.ok(client);
 const path='/api/flower-shop?client='+encodeURIComponent(client);
 const anonymous=await call(path);
 assert.equal(anonymous.res.status,401);
 const missing=await call('/api/flower-shop?client=another-tenant',{cookie:owner.cookie});
 assert.equal(missing.res.status,404);
 const form=new FormData();
 form.set('name','Test wreath');form.set('description','Test only');form.set('category','Winter wreaths');form.set('price','35');form.set('stock','1');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR3sAAAAASUVORK5CYII=','base64');
 form.set('photo',new Blob([png],{type:'image/png'}),'wreath.png');
 const added=await call(path,{method:'POST',body:form,cookie:owner.cookie});
 assert.equal(added.res.status,201,JSON.stringify(added.json));
 const id=added.json.id;
 assert.equal(files.size,1);
 const publicPath='/api/public/flower-shop';
 const list=await call(publicPath,{origin:'https://www.mysweetpeaflowers.com'});
 assert.equal(list.res.status,200);
 assert.equal(list.res.headers.get('access-control-allow-origin'),'https://www.mysweetpeaflowers.com');
 assert.equal(list.json.products.length,1);
 assert.equal(list.json.products[0].price_pence,3500);
 assert.equal(list.json.products[0].photo_key,undefined);
 assert.equal((await call(publicPath+'/photo/'+id)).res.status,200);
 const itemPath='/api/flower-shop/'+id+'?client='+encodeURIComponent(client);
 const rich=[{text:'New wreath',bold:true,italic:false},{text:'\nNatural foliage',bold:false,italic:true}];
 const edit=await call(itemPath,{method:'PATCH',cookie:owner.cookie,data:{action:'edit',name:'Updated wreath',category:'Winter wreaths',price:'39.50',stock:2,active:true,description_rich:rich}});
 assert.equal(edit.res.status,200,JSON.stringify(edit.json));
 const updated=(await call(publicPath)).json.products[0];assert.equal(updated.price_pence,3950);assert.equal(updated.stock,2);assert.deepEqual(JSON.parse(updated.description_rich),rich);
 assert.equal((await call(itemPath,{method:'PATCH',cookie:owner.cookie,data:{action:'edit',name:'Bad',category:'Winter wreaths',stock:1,active:true,description_rich:[{text:'bad',bold:true,italic:false,html:'<script>'}]}})).res.status,400);
 const one=await call(itemPath,{method:'PATCH',cookie:owner.cookie,data:{action:'sold-one'}});assert.equal(one.json.stock,1);
 const sold=await call(itemPath,{method:'PATCH',cookie:owner.cookie,data:{action:'sold-one'}});
 assert.equal(sold.res.status,200);
 assert.equal((await call(publicPath)).json.products.length,0);
 assert.equal((await call(publicPath+'/photo/'+id)).res.status,404);
 const ownList=await call(path,{cookie:owner.cookie});
 assert.equal(ownList.json.products[0].stock,0);
 assert.equal(ownList.json.products[0].active,0);
 assert.equal((await call(itemPath,{method:'DELETE',cookie:owner.cookie})).res.status,200);assert.equal(files.size,0);assert.equal((await call(path,{cookie:owner.cookie})).json.products.length,0);
});

test('My Sweet Pea enquiry sends Andrea the message and CCs the agency owner only',async()=>{
 const env=environment(['0100_my_sweet_pea_workspace.sql','0101_flower_products.sql','0102_flower_description_rich.sql','0103_flower_catalogue_fields.sql','0105_flower_categories.sql']);
 const h=harness(env);
 const previous=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
 if(url==='https://challenges.cloudflare.com/turnstile/v0/siteverify')return new Response(JSON.stringify({success:true,hostname:'www.mysweetpeaflowers.com',action:'sweetpea-contact'}),{status:200});
 return previous(url,options);
 };
 try{
 const result=await h.call('/api/public/owned-enquiry',{method:'POST',origin:'https://www.mysweetpeaflowers.com',headers:{'content-type':'application/x-www-form-urlencoded','accept':'application/json'},body:new URLSearchParams({name:'Test Customer',email:'test@example.com',message:'Test flower enquiry',service:'Winter wreaths',source_page:'/contact-us/','cf-turnstile-response':'test-token'}).toString()});
 assert.equal(result.res.status,200,JSON.stringify(result.json));
 const sent=h.outbound.at(-1);assert.deepEqual(sent.to,['mysweetpeaflowers@gmail.com']);assert.deepEqual(sent.cc,['contactprunusmedia@gmail.com']);assert.equal(sent.bcc,undefined);assert.equal(sent.reply_to,'test@example.com');assert.match(sent.html,/PRUNUS MEDIA/);assert.match(sent.html,/Reply by email/);assert.match(sent.html,/Recommended next step/);assert.doesNotMatch(sent.html,/Reply on WhatsApp/);
 }finally{globalThis.fetch=previous}
});

test('Imported flower catalogue preserves prices and checkout links without inventing stock',async()=>{const env=environment(['0100_my_sweet_pea_workspace.sql','0101_flower_products.sql','0102_flower_description_rich.sql','0103_flower_catalogue_fields.sql','0104_import_flower_catalogue.sql','0105_flower_categories.sql']);const h=harness(env);const list=await h.call('/api/public/flower-shop');assert.equal(list.json.products.length,6);assert.ok(list.json.products.every(p=>p.stock_known===0));assert.equal(list.json.products.find(p=>p.legacy_slug==='seasonal-bouquet').checkout_url,'https://pay.sumup.com/b2c/QAGT6KMI');const owner=await h.login('mysweetpeaflowers@gmail.com');const session=await h.call('/api/session',{cookie:owner.cookie});const id=list.json.products[0].id;const item='/api/flower-shop/'+id+'?client='+session.json.clients[0].id;assert.equal((await h.call(item,{method:'PATCH',cookie:owner.cookie,data:{stock:0,active:true}})).res.status,200);assert.equal((await h.call('/api/public/flower-shop')).json.products.length,5);assert.equal((await h.call(item,{method:'DELETE',cookie:owner.cookie})).res.status,200);});

test('flower owner can add reusable custom categories and set real inventory',async()=>{const env=environment(['0100_my_sweet_pea_workspace.sql','0101_flower_products.sql','0102_flower_description_rich.sql','0103_flower_catalogue_fields.sql','0104_import_flower_catalogue.sql','0105_flower_categories.sql']);const h=harness(env);const owner=await h.login('mysweetpeaflowers@gmail.com');const session=await h.call('/api/session',{cookie:owner.cookie});const client=session.json.clients[0].id;const query='?client='+client;const route='/api/flower-shop/categories'+query;assert.equal((await h.call(route,{method:'POST',cookie:owner.cookie,data:{name:'Dried flowers'}})).res.status,201);const list=await h.call('/api/flower-shop'+query,{cookie:owner.cookie});assert.ok(list.json.categories.includes('Dried flowers'));const p=list.json.products[0];const edit=await h.call('/api/flower-shop/'+p.id+query,{method:'PATCH',cookie:owner.cookie,data:{action:'edit',name:p.name,category:'Dried flowers',price:'35',stock:4,active:true}});assert.equal(edit.res.status,200);const updated=(await h.call('/api/public/flower-shop')).json.products.find(x=>x.id===p.id);assert.equal(updated.stock,4);assert.equal(updated.category,'Dried flowers');assert.equal(updated.stock_known,1);});

test('pre-launch client signs in with email only, keeps workspace on domain changes',async()=>{
 const env=environment(['0096_ga4_reporting.sql','0097_seo_keyword_studio.sql','0111_client_performance_cache.sql','0112_client_reports.sql']),h=harness(env),admin=await h.login('admin@prunusmedia.com');
 const r=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'New client',slug:'new-pending',owner_email:'new@example.com',domain:''}});
 assert.equal(r.res.status,201,JSON.stringify(r.json));assert.equal(r.json.ingest_token,null);
 const id=r.json.client_id,newUser=await h.login('new@example.com');
 let v=await h.call('/api/dashboard?client='+id,{cookie:newUser.cookie});assert.equal(v.json.client.domain,'');assert.deepEqual(v.json.sites,[]);
 const form=new FormData();form.set('client_id',id);form.set('title','New photos');form.set('description','Please use these for the website.');form.set('purpose','blog');
 form.append('files',new File([new Uint8Array([255,216,255,0,0,0,0,0,0,0])],'photo.jpg',{type:'image/jpeg'}));
 const sub=await h.call('/api/content-requests',{method:'POST',body:form,cookie:newUser.cookie});assert.equal(sub.res.status,201,JSON.stringify(sub.json));
 v=await h.call('/api/admin/clients/'+id+'/domain',{method:'PATCH',cookie:newUser.cookie,data:{domain:'example.com'}});assert.equal(v.res.status,403);
 v=await h.call('/api/admin/clients/'+id+'/domain',{method:'PATCH',cookie:admin.cookie,data:{domain:'new.example.com',confirm:true}});assert.equal(v.res.status,200,JSON.stringify(v.json));assert.match(v.json.ingest_token,/^[a-f0-9]{64}$/);
 const second=await h.call('/api/admin/clients/'+id+'/domain',{method:'PATCH',cookie:admin.cookie,data:{domain:'changed.example.com',confirm:true,previous_domain:'new.example.com'}});assert.equal(second.res.status,200,JSON.stringify(second.json));
 v=await h.call('/api/dashboard?client='+id,{cookie:newUser.cookie});assert.equal(v.json.client.domain,'changed.example.com');assert.equal(v.json.requests[0].title,'New photos');assert.equal(v.json.requests[0].attachments.length,1);
});

test('new account welcome is explicit, branded, one-time and does not expose a password or token',async()=>{
 const env=environment(['0115_client_welcome.sql']),h=harness(env),admin=await h.login('admin@prunusmedia.com');
 const before=h.outbound.length;
 let r=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'Visual & Friendly <Studio>',slug:'welcome-test',owner_email:'welcome@example.com',domain:'',send_welcome:'yes'}});
 assert.equal(r.res.status,201,JSON.stringify(r.json));assert.equal(r.json.welcome_status,'sent');assert.equal(h.outbound.length,before+1);
 const msg=h.outbound.at(-1);assert.deepEqual(msg.to,['welcome@example.com']);assert.match(msg.html,/UK TRADE/);assert.match(msg.html,/prunus/);assert.match(msg.html,/https:\/\/portal\.prunusmedia\.com\//);assert.match(msg.html,/&lt;Studio&gt;/);assert.ok(!msg.html.includes('<Studio>'));assert.match(msg.text,/one-time sign-in code/);assert.match(msg.text,/Upload original photos/);
 const {deliverWelcome}=await import('../src/client-welcome.js');
 assert.equal(await deliverWelcome(env,r.json.client_id),'sent');assert.equal(h.outbound.length,before+1);
 const other=await h.call('/api/admin/clients',{method:'POST',cookie:admin.cookie,data:{name:'No email client',slug:'no-welcome',owner_email:'no@example.com',domain:''}});assert.equal(other.json.welcome_status,'not_requested');assert.equal(h.outbound.length,before+1);
});
