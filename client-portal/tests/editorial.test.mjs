import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { validProperty } from '../src/gsc.js';
import { safeResult } from '../src/research.js';
import worker from '../src/index.js';
import { enqueueWeeklyResearch } from '../src/editorial.js';

const base='https://portal.prunusmedia.com';
const A='00000000-0000-4000-8000-00000000000a', B='00000000-0000-4000-8000-00000000000b';
function harness() {
  const sqlite=new DatabaseSync(':memory:');
  for(const name of ['0001_initial.sql','0002_editorial.sql','0003_integrations.sql','0004_workspaces.sql','0005_lead_customers.sql','0018_enquiry_triage.sql','0096_ga4_reporting.sql','0097_seo_keyword_studio.sql','0098_prunus_initial_target_keywords.sql','0099_dataforseo_optional_provider.sql','0111_client_performance_cache.sql','0118_google_ai_search_cache.sql'])
    sqlite.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
  const db={
    prepare(sql) {
      const stmt=sqlite.prepare(sql);let values=[];
      const q={bind(...args){values=args;return q;},
        async first(){return stmt.get(...values)||null;},
        async all(){return {results:stmt.all(...values)};},
        async run(){const x=stmt.run(...values);return {meta:{changes:x.changes}};}};
      return q;
    },
    async batch(queries) {
      sqlite.exec('BEGIN');
      try{const results=[];for(const q of queries)results.push(await q.run());sqlite.exec('COMMIT');return results;}
      catch(e){sqlite.exec('ROLLBACK');throw e;}
    }
  };
  const objects=new Map();
  const env={DB:db,AUTH_PEPPER:'unit test secret',ADMIN_EMAILS:'admin@prunusmedia.com',
    UPLOADS:{
      async put(key,bytes){objects.set(key,bytes);},
      async get(key){return objects.has(key)?{body:new Blob([objects.get(key)])}:null;},
      async delete(key){objects.delete(key);}
    },ASSETS:{fetch:async()=>new Response('portal')}};
  function seed(clientId,name,domain,email) {
    sqlite.prepare('INSERT INTO clients (id,slug,name,domain,contact_email) VALUES (?,?,?,?,?)')
      .run(clientId,clientId,name,domain,email);
    sqlite.prepare("INSERT INTO client_members (id,client_id,email,role) VALUES (?, ?, ?,'owner')").run('membership-'+clientId,clientId,email);
  }
  seed(A,'Residential Roofing & Fascias','roofer.example.co.uk','roofer@example.co.uk');
  seed(B,'PP Power Detailing','detailing.example.co.uk','detailer@example.co.uk');
  const cookies=new Map();
  for(const email of ['admin@prunusmedia.com','roofer@example.co.uk','detailer@example.co.uk']){
    const raw=createHash('sha256').update('session:'+email).digest('hex');
    const hashed=createHash('sha256').update(raw).digest('hex');
    sqlite.prepare('INSERT INTO sessions (token_hash,email,expires_at) VALUES (?,?,?)')
      .run(hashed,email,Date.now()+60*60*1000);
    cookies.set(email,'__Host-prunus_session='+raw);
  }
  async function call(path,{email='admin@prunusmedia.com',method='GET',data,form,origin=base}={}) {
    const headers={origin,cookie:cookies.get(email)};
    if(data!==undefined)headers['content-type']='application/json';
    const body=data!==undefined?JSON.stringify(data):form;
    const res=await worker.fetch(new Request(base+path,{method,headers,body}),env,{waitUntil(){}});
    const json=res.headers.get('content-type')?.includes('application/json')?await res.json():null;
    return {res,json};
  }
  return {env,sqlite,call,objects};
}
test('private editorial calendar, duplicate control, approvals and release gate',async()=>{
  const h=harness();
  let r=await h.call('/api/admin/clients/'+A+'/settings',{method:'PATCH',data:{
    brand:'uk-trades',industry:'Roofing',service_area:'Cirencester and Swindon',voice_notes:'Clear and helpful',
    requires_blog_approval:true,allow_client_ideas:true,allow_client_uploads:true,search_console_url:''}});
  assert.equal(r.res.status,200);
  const idea={client_id:A,title:'How can you tell a roof leak from a gutter leak?',audience_question:'Where should I look for damp signs?'};
  r=await h.call('/api/editorial',{method:'POST',email:'roofer@example.co.uk',data:idea});
  assert.equal(r.res.status,201);
  const post=r.json.id;
  r=await h.call('/api/editorial',{method:'POST',email:'roofer@example.co.uk',data:idea});
  assert.equal(r.res.status,409);
  r=await h.call('/api/editorial?client='+A,{email:'detailer@example.co.uk'});
  assert.equal(r.res.status,404);
  r=await h.call('/api/admin/editorial/'+post,{method:'PATCH',email:'roofer@example.co.uk',data:{status:'published'}});
  assert.equal(r.res.status,403);
  const draft=('Look for internal water marks and carefully inspect visible gutter joints. ').repeat(12);
  r=await h.call('/api/admin/editorial/'+post,{method:'PATCH',data:{status:'client-review',
    brief:'A practical homeowner checklist comparing likely roof ingress with overflowing rainwater goods and when to call a professional.',
    draft,evidence_note:'Checked source advice and local client review for practical accuracy.',
    sources:[{title:'Official weather advice',url:'https://www.metoffice.gov.uk/',checked_at:'2026-11-09'}]}});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  r=await h.call('/api/editorial?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.json.posts[0].draft,draft.trim());
  r=await h.call('/api/editorial/'+post+'/decision',{method:'POST',email:'detailer@example.co.uk',data:{approve:true}});
  assert.equal(r.res.status,404);
  r=await h.call('/api/editorial/'+post+'/decision',{method:'POST',email:'roofer@example.co.uk',data:{approve:true}});
  assert.equal(r.res.status,200);
  r=await h.call('/api/admin/editorial/'+post,{method:'PATCH',data:{status:'scheduled',draft:draft+'Unapproved addition.',scheduled_at:'2028-02-01T12:00:00.000Z'}});
  assert.equal(r.res.status,400,'A changed draft cannot reuse client approval');
  r=await h.call('/api/admin/editorial/'+post,{method:'PATCH',data:{status:'scheduled',scheduled_at:'2028-02-01T12:00:00.000Z'}});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  r=await h.call('/api/editorial?client='+A,{email:'detailer@example.co.uk'});
  assert.equal(r.res.status,404);
});
test('general files stay private to tenant and admin receives only lead summaries',async()=>{
  const h=harness();
  const form=new FormData();
  form.set('client_id',A);form.set('notes','Photo for our service page');
  form.set('file',new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0])],'roof.png',{type:'image/png'}));
  let r=await h.call('/api/uploads',{method:'POST',email:'roofer@example.co.uk',form});
  assert.equal(r.res.status,201,JSON.stringify(r.json));
  const uploadId=r.json.id;
  r=await h.call('/api/uploads/'+uploadId,{email:'detailer@example.co.uk'});
  assert.equal(r.res.status,404);
  r=await h.call('/api/uploads/'+uploadId,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,200);
  assert.match(r.res.headers.get('content-disposition'),/^attachment/);
  h.sqlite.prepare("INSERT INTO sites (id,client_id,domain) VALUES ('s','00000000-0000-4000-8000-00000000000a','roofer2.example.co.uk')").run();
  h.sqlite.prepare("INSERT INTO leads (id,client_id,site_id,external_id,full_name,email,phone,postcode,message,source_page) VALUES ('l','00000000-0000-4000-8000-00000000000a','s','client-12345','Private Person','private@example.co.uk','07700900123','GL7 1AA','Secret details','/contact/')").run();
  r=await h.call('/api/admin/overview');
  assert.equal(r.res.status,200);
  assert.equal(r.json.clients.find(c=>c.id===A).lead_total,1);
  assert.equal(r.json.lead_areas[0].area,'GL7');
  assert.ok(!JSON.stringify(r.json).includes('Private Person'));
  assert.ok(!JSON.stringify(r.json).includes('private@example.co.uk'));
  assert.ok(!JSON.stringify(r.json).includes('Secret details'));
  r=await h.call('/api/dashboard?client='+A);
  assert.equal(r.res.status,200);
  assert.equal(r.json.leads.length,0,'Admin does not see individual lead contact details');
  r=await h.call('/api/dashboard?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.json.leads[0].full_name,'Private Person','Client can follow up on own submissions');
});
test('weekly research jobs enqueue once per client per week, never publish',async()=>{
  const h=harness();
  assert.equal(await enqueueWeeklyResearch(h.env),2);
  assert.equal(await enqueueWeeklyResearch(h.env),0);
  const jobs=h.sqlite.prepare('SELECT * FROM research_jobs').all();
  assert.equal(jobs.length,2);
  assert.ok(jobs.every(j=>j.status==='queued'));
  const r=await h.call('/api/admin/research/'+jobs[0].id,{method:'PATCH',data:{status:'complete',research_note:'Source checked: https://www.metoffice.gov.uk/ and first-party repair questions.'}});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
});


test('monthly calendar is tenant-scoped and admin sees only dated editorial/research work',async()=>{
  const h=harness();
  const insert=h.sqlite.prepare(
    "INSERT INTO editorial_posts (id,client_id,topic_key,title,suggested_by,audience_question,status,scheduled_at) VALUES (?,?,?,?,?,?,?,?)"
  );
  insert.run('post-A',A,'roofing advice','Roofing inspection checklist','admin@example.co.uk','How should a homeowner check their roof?','scheduled','2026-11-19T09:00:00.000Z');
  insert.run('post-B',B,'winter cleaning','Winter detailing tips','admin@example.co.uk','How do I clean my car in winter?','approved','2026-11-23T10:00:00.000Z');
  insert.run('post-rejected',B,'cancelled draft','Cancelled article','admin@example.co.uk','What was cancelled?','rejected','2026-11-23T09:00:00.000Z');
  h.sqlite.prepare("INSERT INTO research_jobs (id,client_id,week_start,status) VALUES (?,?,?,'queued')")
    .run('research-A',A,'2026-11-16');
  h.sqlite.prepare("INSERT INTO research_jobs (id,client_id,week_start,status) VALUES (?,?,?,'working')")
    .run('research-B',B,'2026-11-23');
  let r=await h.call('/api/calendar?month=2026-11&client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  assert.equal(r.json.posts.length,1);
  assert.equal(r.json.posts[0].title,'Roofing inspection checklist');
  assert.equal(r.json.research.length,0,'Clients must not see internal research jobs');
  assert.ok(!JSON.stringify(r.json).includes('Winter detailing'));
  r=await h.call('/api/calendar?month=2026-11&client='+B,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,404,'Clients cannot request another company calendar');
  r=await h.call('/api/calendar?month=2026-11',{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,404,'Clients may not request all-agency calendar');
  r=await h.call('/api/calendar?month=2026-11');
  assert.equal(r.res.status,200);
  assert.equal(r.json.posts.length,2,'Admin sees dated articles across connected companies');
  assert.equal(r.json.research.length,2,'Admin sees weekly research queue');
  assert.ok(!JSON.stringify(r.json).includes('Cancelled article'),'Rejected work is not upcoming');
  r=await h.call('/api/calendar?month=2026-11&client='+B);
  assert.equal(r.res.status,200);
  assert.equal(r.json.posts.length,1);
  assert.equal(r.json.research.length,1);
  assert.equal(r.json.research[0].client_id,B);
  r=await h.call('/api/calendar?month=2026-12');
  assert.equal(r.res.status,200);
  assert.equal(r.json.posts.length,0,'No fabricated calendar events');
  r=await h.call('/api/calendar?month=2026-13');
  assert.equal(r.res.status,400);
  r=await h.call('/api/calendar?month=2026-11',{email:'uninvited@example.co.uk'});
  assert.equal(r.res.status,401);
});


test('GSC properties must belong to the specific client website',()=>{
  assert.equal(validProperty('sc-domain:example.co.uk','www.example.co.uk'),true);
  assert.equal(validProperty('https://www.example.co.uk/','example.co.uk'),true);
  assert.equal(validProperty('sc-domain:another.co.uk','example.co.uk'),false);
  assert.equal(validProperty('https://other.co.uk/','example.co.uk'),false);
  assert.equal(validProperty('http://example.co.uk/','example.co.uk'),false);
});
test('research candidates never masquerade as checked evidence',()=>{
  assert.equal(safeResult({title:'Unsafe result title',url:'http://example.com/topic'}),null);
  assert.equal(safeResult({title:'Local address forbidden',url:'https://localhost/private'}),null);
  const candidate=safeResult({title:'Official HSE construction guidance',
    url:'https://www.hse.gov.uk/construction/',description:'Result preview only'});
  assert.equal(candidate.status,'candidate-not-verified');
  assert.equal(candidate.checked_at,null);
});
test('unconfigured GSC remains clear and tenant scoped',async()=>{
  const h=harness();
  let r=await h.call('/api/seo?client='+A);
  assert.equal(r.res.status,200);
  assert.equal(r.json.configured,false);
  r=await h.call('/api/seo?client='+A,{email:'detailer@example.co.uk'});
  assert.equal(r.res.status,403);
});


test('MCP is off without its own token and exposes read-only tools only',async()=>{
  const h=harness(),url=base+'/mcp';
  const token='m'.repeat(64);
  const headers={
    'content-type':'application/json','accept':'application/json, text/event-stream',
    'mcp-protocol-version':'2026-07-28','mcp-method':'tools/list',
    authorization:'Bearer '+token
  };
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'});
  let res=await worker.fetch(new Request(url,{method:'POST',headers,body}),h.env,{waitUntil(){}});
  assert.equal(res.status,503);
  h.env.MCP_ADMIN_TOKEN=token;
  h.sqlite.prepare('UPDATE portal_ai_settings SET mcp_enabled=1 WHERE id=1').run();
  res=await worker.fetch(new Request(url,{method:'POST',headers:{...headers,origin:'https://other.example'},body}),h.env,{waitUntil(){}});
  assert.equal(res.status,403);
  res=await worker.fetch(new Request(url,{method:'POST',headers,body}),h.env,{waitUntil(){}});
  assert.equal(res.status,200);
  const tools=(await res.json()).result.tools;
  assert.equal(tools.length,4);
  assert.ok(tools.every(t=>t.annotations.readOnlyHint===true));
  assert.ok(!tools.some(t=>/publish|write|delete/i.test(t.name)));
  const other=await worker.fetch(new Request(url,{method:'POST',headers:{...headers,authorization:'Bearer '+'n'.repeat(64)},body}),h.env,{waitUntil(){}});
  assert.equal(other.status,401);
});


test('Brave discovery creates source candidates, not verified citations or blogs',async()=>{
  const h=harness(),fetchBefore=globalThis.fetch;
  h.env.BRAVE_SEARCH_API_KEY='fixture-key';
  h.sqlite.prepare('UPDATE clients SET industry=?,service_area=? WHERE id=?')
    .run('Roofing and fascias','Cirencester',A);
  const jobId='00000000-0000-4000-8000-000000000222';
  h.sqlite.prepare("INSERT INTO research_jobs (id,client_id,week_start,status) VALUES (?,?,?,'queued')")
    .run(jobId,A,'2026-11-09');
  globalThis.fetch=async(url,options)=>{
    assert.match(String(url),/api\.search\.brave\.com\/res\/v1\/web\/search/);
    assert.equal(options.headers['x-subscription-token'],'fixture-key');
    return new Response(JSON.stringify({web:{results:[
      {title:'Official construction safety guidance',url:'https://www.hse.gov.uk/construction/',description:'Search summary only.'},
      {title:'Unsafe local result skipped',url:'https://localhost/unsafe'}
    ]}}),{status:200});
  };
  try{
    let r=await h.call('/api/admin/research/'+jobId+'/discover',{method:'POST',email:'roofer@example.co.uk',data:{}});
    assert.equal(r.res.status,403);
    r=await h.call('/api/admin/research/'+jobId+'/discover',{method:'POST',data:{}});
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.sources.length,1);
    assert.equal(r.json.sources[0].status,'candidate-not-verified');
    assert.equal(r.json.sources[0].checked_at,null);
    const record=h.sqlite.prepare('SELECT status,candidate_sources_json FROM research_jobs WHERE id=?').get(jobId);
    assert.equal(record.status,'working');
    assert.equal(JSON.parse(record.candidate_sources_json).length,1);
    assert.equal(h.sqlite.prepare('SELECT COUNT(*) n FROM editorial_posts').get().n,0);
  }finally{globalThis.fetch=fetchBefore;}
});


test('Google Search Console data comes from an authorised API call, not made-up metrics',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({
    type:'service_account',client_email:'site-reports@prunus-tests.iam.gserviceaccount.com',
    private_key_id:'test',private_key:privateKey.export({type:'pkcs8',format:'pem'})
  });
  h.sqlite.prepare('UPDATE clients SET gsc_property=? WHERE id=?').run('sc-domain:roofer.example.co.uk',A);
  let analytics=0;
  globalThis.fetch=async(url,options)=>{
    if(String(url)==='https://oauth2.googleapis.com/token')
      return new Response(JSON.stringify({access_token:'fixture-token'}),{status:200});
    assert.match(String(url),/www\.googleapis\.com\/webmasters\/v3\/sites\/sc-domain%3Aroofer/);
    assert.equal(options.headers.authorization,'Bearer fixture-token');
    analytics++;
    const dimension=JSON.parse(options.body).dimensions?.[0];
    if(dimension==='query')
      return new Response(JSON.stringify({rows:[{keys:['roof cleaning'],clicks:7,impressions:200,ctr:.035,position:9.1}]}),{status:200});
    if(dimension==='page')
      return new Response(JSON.stringify({rows:[{keys:['https://roofer.example.co.uk/roof-cleaning/'],
        clicks:5,impressions:90,ctr:.055,position:10.3}]}),{status:200});
    if(dimension==='date')
      return new Response(JSON.stringify({rows:[{keys:['2026-11-28'],clicks:2,impressions:10,ctr:.2,position:8.3}]}),{status:200});
    return new Response(JSON.stringify({rows:[{clicks:30,impressions:500,ctr:.06,position:12.3}]}),{status:200});
  };
  try{
    let r=await h.call('/api/seo?client='+A);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.current.clicks,30);
    assert.equal(r.json.queries[0].query,'roof cleaning');
    assert.equal(analytics,5);
    assert.equal(r.json.pages[0].path,'/roof-cleaning/');
    assert.equal(r.json.opportunityQueries[0].query,'roof cleaning');
    assert.equal(r.json.daily.length,1);
    r=await h.call('/api/seo?client='+A,{email:'detailer@example.co.uk'});
    assert.equal(r.res.status,403,'Clients have no Search Console access in the redesigned workspace');
  }finally{globalThis.fetch=original;}
});


test('GitHub reviewer PRs can target the live Prunus site only and remain drafts',async()=>{
  const h=harness(),original=globalThis.fetch;
  const postId='00000000-0000-4000-8000-000000000333';
  h.sqlite.prepare(
    "INSERT INTO editorial_posts (id,client_id,topic_key,title,suggested_by,audience_question,brief,draft,evidence_note,status) VALUES (?,?,?,?,?,?,?,?,?,'approved')"
  ).run(postId,A,'prunus article','A practical website speed guide','admin@prunusmedia.com',
    'How can a business improve its website speed?',
    'A researched explanation of pages, loading and accessibility using real client data and measured SEO checks.',
    ('Check real site performance and prioritise accessible mobile pages before changing code.\n').repeat(10),
    'First-party interview and original evidence from client performance checks.');
  let r=await h.call('/api/admin/editorial/'+postId+'/create-pr',{method:'POST',data:{}});
  assert.equal(r.res.status,503,'Without separate GitHub secret no repository writes occur');
  h.env.GITHUB_PRUNUS_CONTENT_TOKEN='fixture-for-test';
  r=await h.call('/api/admin/editorial/'+postId+'/create-pr',{method:'POST',data:{}});
  assert.equal(r.res.status,403,'Client roofing sites are never authorised in the Prunus repository writer');
  h.sqlite.prepare('UPDATE clients SET domain=?,brand=? WHERE id=?').run('prunusmedia.com','prunus',A);
  const calls=[];
  globalThis.fetch=async(url,options)=>{
    calls.push({url:String(url),method:options.method,body:options.body?JSON.parse(options.body):null});
    if(String(url).endsWith('/git/ref/heads/main'))
      return new Response(JSON.stringify({object:{sha:'a'.repeat(40)}}),{status:200});
    if(String(url).endsWith('/pulls'))
      return new Response(JSON.stringify({number:15,html_url:'https://github.com/jordangreenwebsite/prunusmedia-site/pull/15'}),{status:201});
    return new Response(JSON.stringify({ok:true}),{status:201});
  };
  try{
    r=await h.call('/api/admin/editorial/'+postId+'/create-pr',{method:'POST',data:{}});
    assert.equal(r.res.status,201,JSON.stringify(r.json));
    assert.equal(calls.length,4);
    assert.ok(calls.every(x=>x.url.startsWith('https://api.github.com/repos/jordangreenwebsite/prunusmedia-site/')));
    assert.equal(calls.at(-1).body.draft,true);
    const content=Buffer.from(calls.find(x=>x.method==='PUT').body.content,'base64').toString();
    assert.match(content,/draft: true/);
    assert.equal(h.sqlite.prepare('SELECT github_pr_number FROM editorial_posts WHERE id=?').get(postId).github_pr_number,15);
  }finally{globalThis.fetch=original;}
});


test('admin dashboard reports published/planned blogs without exposing enquiry contacts',async()=>{
  const h=harness();
  h.sqlite.prepare("INSERT INTO editorial_posts (id,client_id,topic_key,title,suggested_by,audience_question,status,scheduled_at) VALUES (?,?,?,?,?,?,?,?)")
    .run('post-live',A,'live roofing','Useful roofing guide','admin@prunusmedia.com','What is a good roof?','published',null);
  h.sqlite.prepare("INSERT INTO editorial_posts (id,client_id,topic_key,title,suggested_by,audience_question,status,scheduled_at) VALUES (?,?,?,?,?,?,?,?)")
    .run('post-plan',A,'winter roofing','Winter roof maintenance','admin@prunusmedia.com','What needs checking?','idea','2026-12-09T09:00:00Z');
  let r=await h.call('/api/admin/overview');
  assert.equal(r.res.status,200);
  const client=r.json.clients.find(c=>c.id===A);
  assert.equal(client.blog_published,1);
  assert.equal(client.blog_planned,1);
  assert.ok(!JSON.stringify(client).includes('roofer@example.co.uk')||client.contact_email==='roofer@example.co.uk');
  r=await h.call('/api/calendar?client='+A+'&month=2026-12');
  assert.equal(r.json.posts[0].title,'Winter roof maintenance');
});
test('one private content request holds mixed attachments and is tenant isolated',async()=>{
  const h=harness();
  const form=new FormData();
  form.set('client_id',A);form.set('purpose','blog');form.set('title','Winter roofing checklist');
  form.set('description','Please write a practical seasonal guide for local homeowners with our photos.');
  form.set('page_url','/blogs/winter-roofing/');
  form.append('files',new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'roof.png',{type:'image/png'}));
  let r=await h.call('/api/content-requests',{method:'POST',form,email:'roofer@example.co.uk'});
  assert.equal(r.res.status,201,JSON.stringify(r.json));
  assert.equal(r.json.files,1);
  const ticket=r.json.id;
  r=await h.call('/api/dashboard?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,200);
  const work=r.json.requests.find(x=>x.id===ticket);
  assert.ok(work);
  assert.equal(work.attachments.length,1);
  const file=work.attachments[0].id;
  r=await h.call('/api/content-attachments/'+file,{email:'detailer@example.co.uk'});
  assert.equal(r.res.status,404);
  r=await h.call('/api/content-attachments/'+file,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,200);
  assert.match(r.res.headers.get('content-disposition'),/^attachment/);
  r=await h.call('/api/content-requests',{method:'POST',form,email:'detailer@example.co.uk'});
  assert.equal(r.res.status,404);
});
test('agency controls repository mapping and MCP toggles, clients cannot access them',async()=>{
  const h=harness();
  let r=await h.call('/api/admin/ai-settings');
  assert.equal(r.res.status,200);
  assert.equal(r.json.settings.mcp_enabled,false);
  assert.equal(r.json.connections.mcp_token,false);
  r=await h.call('/api/admin/ai-settings',{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,403);
  const settings={mcp_enabled:true,expose_search:true,expose_editorial:true,expose_research:false};
  r=await h.call('/api/admin/ai-settings',{method:'PATCH',data:settings});
  assert.equal(r.res.status,409,'MCP stays off until a new token is set');
  h.env.MCP_ADMIN_TOKEN='a'.repeat(64);
  r=await h.call('/api/admin/ai-settings',{method:'PATCH',data:settings});
  assert.equal(r.res.status,200);
  assert.equal(h.sqlite.prepare('SELECT expose_research FROM portal_ai_settings WHERE id=1').get().expose_research,0);
  const p={repo:'agency/customer-site',path:'src/content/blog/',branch:'main',gbp_url:'https://business.google.com/locations'};
  r=await h.call('/api/admin/clients/'+A+'/publishing',{email:'roofer@example.co.uk',method:'PATCH',data:p});
  assert.equal(r.res.status,403);
  r=await h.call('/api/admin/clients/'+A+'/publishing',{method:'PATCH',data:p});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  r=await h.call('/api/admin/clients/'+A+'/publishing');
  assert.equal(r.json.publishing.repo,'agency/customer-site');
  assert.equal(r.json.publishing.active_git_writer,false);
  const invalid={...p,repo:'../../certificates'};
  r=await h.call('/api/admin/clients/'+A+'/publishing',{method:'PATCH',data:invalid});
  assert.equal(r.res.status,400);
});
test('Google Business Profile correctly requires OAuth configuration and never accepts a bare key',async()=>{
  const h=harness();
  let r=await h.call('/api/admin/gbp/status?client='+A);
  assert.equal(r.res.status,200);
  assert.equal(r.json.configured,false);
  assert.equal(r.json.connected,false);
  r=await h.call('/api/admin/gbp/status?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,403);
  r=await h.call('/api/admin/gbp/connect?client='+A);
  assert.equal(r.res.status,503);
});


test('internal agency article ideas do not appear in client submissions until released',async()=>{
  const h=harness();
  const planned={client_id:A,title:'When to inspect roofing and gutters in winter',
    audience_question:'What should homeowners check before cold weather?',
    scheduled_at:'2026-12-11T09:00:00.000Z'};
  let r=await h.call('/api/editorial',{method:'POST',data:planned});
  assert.equal(r.res.status,201,JSON.stringify(r.json));
  r=await h.call('/api/editorial?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(r.res.status,200);
  assert.equal(r.json.posts.length,0,'Internal editorial idea cannot be read in client submissions');
  r=await h.call('/api/calendar?month=2026-12&client='+A);
  assert.equal(r.res.status,200);
  assert.equal(r.json.posts.length,1,'Admin calendar sees planned editorial idea');
});


test('GA4 reports are real, per-client, agency-only and read-only',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({
    type:'service_account',client_email:'site-reports@prunus-tests.iam.gserviceaccount.com',
    private_key_id:'test',private_key:privateKey.export({type:'pkcs8',format:'pem'})
  });
  const setting=await h.call('/api/admin/clients/'+A+'/settings',{method:'PATCH',data:{
    brand:'prunus',industry:'Roofing',service_area:'Swindon',voice_notes:'',
    ga4_property:'565830517',requires_blog_approval:false,allow_client_ideas:true,allow_client_uploads:true
  }});
  assert.equal(setting.res.status,200,JSON.stringify(setting.json));
  assert.equal(h.sqlite.prepare('SELECT ga4_property FROM clients WHERE id=?').get(A).ga4_property,'565830517');
  assert.equal(h.sqlite.prepare('SELECT ga4_property FROM clients WHERE id=?').get(B).ga4_property,'',
    'Another tenant must remain unconnected');
  let response=await h.call('/api/ga4?client='+A,{email:'roofer@example.co.uk'});
  assert.equal(response.res.status,403,'Clients cannot query GA4 from the private admin dashboard');
  response=await h.call('/api/ga4?client='+B);
  assert.equal(response.res.status,200);
  assert.equal(response.json.configured,false,'Missing tenant property must not borrow another site');
  const invalid=await h.call('/api/admin/clients/'+A+'/settings',{method:'PATCH',data:{
    brand:'prunus',ga4_property:'G-QGL84J7V81'
  }});
  assert.equal(invalid.res.status,400,'A GA4 measurement ID is not a numeric property ID');
  assert.equal(h.sqlite.prepare('SELECT ga4_property FROM clients WHERE id=?').get(A).ga4_property,
    '565830517','Invalid changes must not corrupt saved property');
  let tokenRequests=0,reportRequests=0;
  globalThis.fetch=async(url,options)=>{
    if(String(url)==='https://oauth2.googleapis.com/token'){
      tokenRequests++;
      const assertion=new URLSearchParams(options.body).get('assertion');
      const claims=JSON.parse(Buffer.from(assertion.split('.')[1],'base64url').toString('utf8'));
      assert.equal(claims.scope,'https://www.googleapis.com/auth/analytics.readonly');
      return new Response(JSON.stringify({access_token:'ga4-test-token'}),{status:200});
    }
    assert.equal(String(url),'https://analyticsdata.googleapis.com/v1beta/properties/565830517:runReport');
    assert.equal(options.headers.authorization,'Bearer ga4-test-token');
    const body=JSON.parse(options.body); reportRequests++;
    const dimension=body.dimensions[0]?.name;
    if(dimension==='sessionDefaultChannelGroup')
      return new Response(JSON.stringify({rows:[
        {dimensionValues:[{value:'Organic Search'}],metricValues:[{value:'24'},{value:'2'}]},
        {dimensionValues:[{value:'Direct'}],metricValues:[{value:'6'},{value:'1'}]}
      ]}),{status:200});
    if(dimension==='landingPage')
      return new Response(JSON.stringify({rows:[
        {dimensionValues:[{value:'/website-design/'}],
          metricValues:[{value:'11'},{value:'0.65'},{value:'1'}]}
      ]}),{status:200});
    if(dimension==='date')
      return new Response(JSON.stringify({rows:[
        {dimensionValues:[{value:'20261128'}],metricValues:[{value:'2'}]}
      ]}),{status:200});
    const prior=body.dateRanges[0].startDate==='56daysAgo';
    return new Response(JSON.stringify({rows:[{metricValues:(prior?['11','17','29','1','0.5','22.3']:
      ['26','34','61','3','0.75','58.2']).map(value=>({value}))}]}),{status:200});
  };
  try{
    response=await h.call('/api/ga4?client='+A);
    assert.equal(response.res.status,200,JSON.stringify(response.json));
    assert.equal(response.json.configured,true);
    assert.equal(response.json.property,'565830517');
    assert.equal(response.json.current.users,26);
    assert.equal(response.json.current.sessions,34);
    assert.equal(response.json.current.pageViews,61);
    assert.equal(response.json.current.keyEvents,3);
    assert.equal(response.json.previous.sessions,17);
    assert.deepEqual(response.json.channels,[
      {channel:'Organic Search',sessions:24,keyEvents:2},
      {channel:'Direct',sessions:6,keyEvents:1}
    ]);
    assert.equal(response.json.current.engagementRate,.75);
    assert.equal(response.json.current.avgSessionSeconds,58.2);
    assert.equal(response.json.landingPages[0].path,'/website-design/');
    assert.equal(response.json.landingPages[0].engagementRate,.65);
    assert.equal(response.json.dailySessions[0].sessions,2);
    assert.equal(tokenRequests,1);
    assert.equal(reportRequests,5);
    for(const days of [7,90]){
      const report=await h.call('/api/ga4?client='+A+'&days='+days);
      const {start,end}=report.json.period;
      assert.equal((Date.parse(end)-Date.parse(start))/86400000+1,days);
    }
  }finally{globalThis.fetch=original;}
});


test('Search Console discovers only an explicitly shared, domain-matching property',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({
    type:'service_account',client_email:'site-reports@prunus-tests.iam.gserviceaccount.com',
    private_key_id:'test',private_key:privateKey.export({type:'pkcs8',format:'pem'})
  });
  assert.equal(h.sqlite.prepare('SELECT gsc_property FROM clients WHERE id=?').get(A).gsc_property,'');
  let listCalls=0;
  globalThis.fetch=async(url,options)=>{
    if(String(url)==='https://oauth2.googleapis.com/token')
      return new Response(JSON.stringify({access_token:'gsc-test-token'}),{status:200});
    if(String(url)==='https://www.googleapis.com/webmasters/v3/sites'){
      listCalls++;
      assert.equal(options.headers.authorization,'Bearer gsc-test-token');
      return new Response(JSON.stringify({siteEntry:[
        {siteUrl:'sc-domain:unrelated.example.org',permissionLevel:'siteOwner'},
        {siteUrl:'sc-domain:roofer.example.co.uk',permissionLevel:'siteRestrictedUser'},
        {siteUrl:'https://roofer.example.co.uk/',permissionLevel:'siteRestrictedUser'}
      ]}),{status:200});
    }
    assert.match(String(url),/www\.googleapis\.com\/webmasters\/v3\/sites\/sc-domain%3Aroofer\.example\.co\.uk/);
    const dimension=JSON.parse(options.body).dimensions?.[0];
    if(dimension==='page')return new Response(JSON.stringify({rows:[
      {keys:['https://roofer.example.co.uk/roof/'],clicks:8,impressions:42,ctr:.19,position:7},
      {keys:['https://another-client.example.org/private/'],clicks:99,impressions:700,ctr:.14,position:2}
    ]}),{status:200});
    if(dimension==='query')return new Response(JSON.stringify({rows:[
      {keys:['roof service'],clicks:2,impressions:45,ctr:.044,position:11}
    ]}),{status:200});
    return new Response(JSON.stringify({rows:[{keys:['2026-11-28'],clicks:2,impressions:12,ctr:.16,position:10}]}),{status:200});
  };
  try{
    const r=await h.call('/api/seo?client='+A);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.property,'sc-domain:roofer.example.co.uk');
    assert.equal(r.json.autoDetected,true);
    assert.equal(r.json.pages.length,1,'Off-domain landing pages cannot be exposed');
    assert.equal(r.json.pages[0].path,'/roof/');
    assert.equal(listCalls,1);
    assert.equal(h.sqlite.prepare('SELECT gsc_property FROM clients WHERE id=?').get(A).gsc_property,'',
      'Read-only discovery must not silently rewrite client settings');
    const other=await h.call('/api/seo?client='+B);
    assert.equal(other.res.status,200);
    assert.equal(other.json.configured,false,'Another client must not inherit this shared property');
  }finally{globalThis.fetch=original;}
});


test('SEO Keyword Studio target CRUD is agency-only, tenant isolated and validates landing pages',async()=>{
  const h=harness();
  const target=await h.call('/api/seo/targets?client='+A,{method:'POST',data:{
    keyword:'Roof Repair Swindon',intent:'local',priority:'high',
    target_path:'/roof-repair/',market:'Swindon',notes:'Service lead keyword'
  }});
  assert.equal(target.res.status,201,JSON.stringify(target.json));
  const id=target.json.id;
  let r=await h.call('/api/seo/targets?client='+A,{method:'POST',data:{
    keyword:'  ROOF  repair SWINDON  '
  }});
  assert.equal(r.res.status,409,'Normalised duplicate keyword must be rejected per website');
  r=await h.call('/api/seo/targets?client='+A,{method:'POST',email:'roofer@example.co.uk',data:{keyword:'forbidden'}});
  assert.equal(r.res.status,403,'Customer cannot write the agency keyword plans');
  r=await h.call('/api/seo/targets/'+id+'?client='+B,{method:'DELETE'});
  assert.equal(r.res.status,404,'Another website cannot remove or inspect this target');
  r=await h.call('/api/seo/targets/'+id+'?client='+A,{method:'PATCH',data:{target_path:'https://external.example.org/'}});
  assert.equal(r.res.status,400,'External URLs cannot be assigned as a target landing page');
  r=await h.call('/api/seo/targets/'+id+'?client='+A,{method:'PATCH',data:{status:'paused',priority:'low'}});
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  assert.equal(h.sqlite.prepare('SELECT status,priority,target_path FROM seo_target_keywords WHERE id=?').get(id).status,'paused');
  r=await h.call('/api/seo/keywords?client='+A);
  assert.equal(r.res.status,200,JSON.stringify(r.json));
  assert.equal(r.json.configured,false,'Missing credentials must not show invented keyword metrics');
  assert.equal(r.json.targets[0].observation,'not-connected');
  r=await h.call('/api/seo/targets/'+id+'?client='+A,{method:'DELETE'});
  assert.equal(r.res.status,200);
  assert.equal(h.sqlite.prepare('SELECT COUNT(*) n FROM seo_target_keywords WHERE client_id=?').get(A).n,0);
});

test('Keyword Studio uses measured GSC queries, compares periods and creates dated snapshots',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({
    type:'service_account',client_email:'keyword-reports@prunus-tests.iam.gserviceaccount.com',
    private_key_id:'test',private_key:privateKey.export({type:'pkcs8',format:'pem'})
  });
  let r=await h.call('/api/seo/targets?client='+A,{method:'POST',data:{
    keyword:'roof repair swindon',priority:'high',intent:'local',target_path:'/roof-repair/'
  }});
  assert.equal(r.res.status,201);
  const counters={token:0,sites:0,query:0,page:0};
  globalThis.fetch=async(url,options)=>{
    const u=String(url);
    if(u==='https://oauth2.googleapis.com/token'){
      counters.token++;
      return new Response(JSON.stringify({access_token:'keyword-test-token'}),{status:200});
    }
    if(u==='https://www.googleapis.com/webmasters/v3/sites'){
      counters.sites++;
      return new Response(JSON.stringify({siteEntry:[
        {siteUrl:'sc-domain:unrelated.example.com',permissionLevel:'siteOwner'},
        {siteUrl:'sc-domain:roofer.example.co.uk',permissionLevel:'siteRestrictedUser'}
      ]}),{status:200});
    }
    assert.match(u,/webmasters\/v3\/sites\/sc-domain%3Aroofer\.example\.co\.uk\/searchAnalytics\/query/);
    assert.equal(options.headers.authorization,'Bearer keyword-test-token');
    const body=JSON.parse(options.body);
    if(!body.dimensions.length){
      return Response.json({rows:[{clicks:17,impressions:230,position:8,ctr:.074}]});
    }
    if(body.dimensions.length===2){
      counters.page++;
      return new Response(JSON.stringify({rows:[
        {keys:['roof repair swindon','https://roofer.example.co.uk/roof-repair/'],
          clicks:4,impressions:70,position:11.2,ctr:.057},
        {keys:['roof repair swindon','https://otherclient.example.com/'],
          clicks:90,impressions:500,position:2,ctr:.18}
      ]}),{status:200});
    }
    counters.query++;
    const previous=Date.parse(body.startDate)<Date.now()-50*86400000;
    return new Response(JSON.stringify({rows:previous?[
      {keys:['roof repair swindon'],clicks:2,impressions:45,position:13.4,ctr:.044}
    ]:[
      {keys:['roof repair swindon'],clicks:4,impressions:70,position:11.2,ctr:.057},
      {keys:['roofing quote guide'],clicks:0,impressions:55,position:7.3,ctr:0}
    ]}),{status:200});
  };
  try{
    r=await h.call('/api/seo/keywords?client='+A);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.configured,true);
    assert.equal(r.json.property,'sc-domain:roofer.example.co.uk');
    assert.equal(r.json.queries.length,2);
    assert.equal(r.json.queries[0].prior.clicks,2);
    assert.equal(r.json.targets[0].observation,'observed');
    assert.equal(r.json.targets[0].pageAlignment,'matched');
    assert.equal(r.json.opportunities[0].type,'Near-page-one');
    assert.equal(r.json.queries[0].pages.length,1,'An off-site ranking page cannot leak into a client report');
    assert.equal(counters.query,2);
    assert.equal(counters.page,1);
    assert.equal(counters.sites,1);
    assert.equal(h.sqlite.prepare('SELECT COUNT(*) n FROM seo_keyword_snapshots WHERE client_id=?').get(A).n,2);
    r=await h.call('/api/seo/keywords?client='+A);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.fromCache,true);
    assert.equal(counters.query,2,'Fresh repeat views should use the cache, not duplicate Google API requests');
    assert.ok(r.json.history.some(x=>x.keyword_norm==='roof repair swindon'));
    r=await h.call('/api/seo/keywords?client='+B);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.json.configured,false,'No access to other client Google data without a matching authorised property');
    assert.equal(r.json.targets.length,0);
    assert.equal(counters.sites,2);
    const manager=await h.call('/api/seo/manager');
    assert.equal(manager.json.sites.find(x=>x.id===A).current.clicks,17);
    assert.equal(manager.json.sites.find(x=>x.id===B).current,undefined);
    assert.equal((await h.call('/api/seo/manager',{email:'roofer@example.co.uk'})).res.status,403);
    for(const endpoint of ['seo','ga4','seo/keywords']){
      assert.equal((await h.call('/api/'+endpoint+'?client='+A+'&days=365')).res.status,400);
    }
    for(const days of [7,90]){
      const kw=await h.call('/api/seo/keywords?client='+A+'&days='+days);
      assert.equal(kw.json.periodDays,days);
      const report=await h.call('/api/seo?client='+A+'&days='+days);
      const {start,end}=report.json.period;
      assert.equal((Date.parse(end)-Date.parse(start))/86400000+1,days);
    }

    r=await h.call('/api/seo/keywords?client='+A,{email:'roofer@example.co.uk'});
    assert.equal(r.res.status,403,'The keyword research console is admin-only');
    const {captureKeywordSnapshots}=await import('../src/seo-keywords.js');
    h.sqlite.exec('DELETE FROM seo_keyword_cache');
    const requests=counters.query;
    await captureKeywordSnapshots(h.env,1800000);
    assert.equal(counters.query,requests,'Later slots skip the first four sites');
    await captureKeywordSnapshots(h.env,0);
    assert.equal(counters.query,requests+2,'The daily batch discovers shared properties');
    h.sqlite.prepare('UPDATE clients SET gsc_property=? WHERE id=?').run('https://roofer.example.co.uk/',A);
    const changed=await h.call('/api/seo/manager');
    assert.equal(changed.json.sites.find(x=>x.id===A).current,undefined,'Ignore a former property');
  }finally{globalThis.fetch=original;}
});


test('DataForSEO provider defaults to no paid requests, uses manual approvals and isolates websites',async()=>{
  const h=harness(),original=globalThis.fetch;
  let response=await h.call('/api/seo/external?client='+A);
  assert.equal(response.res.status,200,JSON.stringify(response.json));
  assert.equal(response.json.connected,false);
  assert.equal(response.json.budget.capCents,0,'All paid requests must start disabled');
  response=await h.call('/api/seo/external/budget?client='+A,{method:'POST',
    email:'roofer@example.co.uk',data:{capCents:2500}});
  assert.equal(response.res.status,403,'Client owner cannot approve third-party spend');
  response=await h.call('/api/seo/external/budget?client='+A,{method:'POST',data:{capCents:999999}});
  assert.equal(response.res.status,400,'Provider cap must never exceed the configured ceiling');
  h.env.DATAFORSEO_LOGIN='api_user@example.test';
  h.env.DATAFORSEO_API_PASSWORD='legacy-password';
  response=await h.call('/api/seo/external?client='+A);
  assert.equal(response.json.connected,false,'Do not mix incomplete credential pairs');
  h.env.DATAFORSEO_PASSWORD='api-generated-password';
  h.env.DATAFORSEO_API_LOGIN='legacy@example.test';
  response=await h.call('/api/seo/external?client='+A);
  assert.equal(response.json.connected,true,'Owner-configured Worker pair is supported');
  let providerCalls=0;
  globalThis.fetch=async(url,options)=>{
    providerCalls++;
    assert.equal(String(url),'https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_overview/live');
    assert.equal(options.headers.authorization,
      'Basic '+Buffer.from('api_user@example.test:api-generated-password').toString('base64'));
    const body=JSON.parse(options.body);
    assert.equal(body.length,1);
    assert.equal(body[0].location_code,2826);
    assert.deepEqual(body[0].keywords,['roof repair swindon']);
    return new Response(JSON.stringify({status_code:20000,tasks:[{
      status_code:20000,cost:0.012,result:[{items:[{
        keyword:'roof repair swindon',
        keyword_info:{search_volume:320,cpc:1.23,competition:0.43},
        keyword_properties:{keyword_difficulty:24},
        search_intent_info:{main_intent:'commercial'}
      }]}]
    }]}),{status:200});
  };
  try{
    const id='10000000-0000-4000-8000-000000000001';
    response=await h.call('/api/seo/external/run?client='+A,{method:'POST',data:{
      kind:'overview',keyword:'roof repair swindon',requestId:id,explicitApproval:true
    }});
    assert.equal(response.res.status,409,'Budget zero must block billable lookup before fetch');
    assert.equal(providerCalls,0);
    response=await h.call('/api/seo/external/budget?client='+A,{method:'POST',data:{capCents:300}});
    assert.equal(response.res.status,200,JSON.stringify(response.json));
    response=await h.call('/api/seo/external/run?client='+A,{method:'POST',data:{
      kind:'overview',keyword:'roof repair swindon',requestId:id
    }});
    assert.equal(response.res.status,400,'A paid lookup requires per-call explicit approval');
    response=await h.call('/api/seo/external/run?client='+A,{method:'POST',data:{
      kind:'overview',keyword:'roof repair swindon',requestId:id,explicitApproval:true
    }});
    assert.equal(response.res.status,200,JSON.stringify(response.json));
    assert.equal(response.json.report.result.items[0].searchVolume,320);
    assert.equal(response.json.report.result.items[0].keywordDifficulty,24);
    assert.equal(response.json.budget.reservedCents,0);
    assert.equal(response.json.budget.spentCents,1.2);
    assert.equal(providerCalls,1);
    response=await h.call('/api/seo/external/run?client='+A,{method:'POST',data:{
      kind:'overview',keyword:'roof repair swindon',requestId:id,explicitApproval:true
    }});
    assert.equal(response.res.status,409,'Duplicate idempotency key must not trigger another paid lookup');
    assert.equal(providerCalls,1);
    response=await h.call('/api/seo/external?client='+B);
    assert.equal(response.res.status,200);
    assert.equal(response.json.reports.length,0,'Other website cannot read the purchased report');
    response=await h.call('/api/seo/external?client='+A);
    assert.equal(response.json.reports.length,1);
    assert.equal(response.json.reports[0].result.items[0].keyword,'roof repair swindon');
    response=await h.call('/api/seo/external/budget?client='+A,{method:'POST',data:{capCents:0}});
    assert.equal(response.res.status,409,'Cannot retroactively erase charged budget');
    response=await h.call('/api/seo/external/run?client='+B,{method:'POST',email:'detailer@example.co.uk',
      data:{kind:'overview',keyword:'car valeting swindon',requestId:crypto.randomUUID(),explicitApproval:true}});
    assert.equal(response.res.status,403,'Client users cannot initiate paid lookups');
  }finally{globalThis.fetch=original;}
});

test('DataForSEO parser distinguishes independent SERP ranks, competitor data and backlink estimates',async()=>{
  const {parseDataForSeo}=await import('../src/dataforseo.js');
  const client={domain:'prunusmedia.com'};
  let result=parseDataForSeo('serp',{result:[{items:[
    {type:'organic',rank_group:1,rank_absolute:2,domain:'example.org',url:'https://example.org',title:'Competitor'},
    {type:'organic',rank_group:2,rank_absolute:3,domain:'prunusmedia.com',
      url:'https://prunusmedia.com/industries/accountants/',title:'Websites for accountants'},
    {type:'paid',rank_group:1,rank_absolute:1,domain:'prunusmedia.com',url:'https://prunusmedia.com',title:'Ad'}
  ]}]},client,'website design');
  assert.equal(result.checkedTop,10);
  assert.equal(result.ownPosition,2);
  assert.equal(result.ownUrl,'https://prunusmedia.com/industries/accountants/');
  assert.equal(result.all.length,2,'Ad rank is not an organic position');
  result=parseDataForSeo('serp',{result:[{items:[
    {type:'organic',rank_group:1,domain:'example.org',url:'https://example.org',title:'Other'}
  ]}]},client,'website design');
  assert.equal(result.ownPosition,null);
  assert.match(result.status,/not evidence of no ranking/i);
  result=parseDataForSeo('competitor',{result:[{items:[
    {keyword_data:{keyword:'web design business',keyword_info:{search_volume:250},
      keyword_properties:{keyword_difficulty:35}},
      ranked_serp_element:{serp_item:{rank_group:7,url:'https://competitor.co.uk/blog'}}}
  ]}]},client,'competitor.co.uk');
  assert.deepEqual(result.rows[0],{
    keyword:'web design business',searchVolume:250,difficulty:35,competitorPosition:7,
    url:'https://competitor.co.uk/blog'
  });
  result=parseDataForSeo('backlinks',{result:[{backlinks:145,referring_domains:20,
    referring_main_domains:13,broken_backlinks:3,backlinks_spam_score:10}]},client,'prunusmedia.com');
  assert.equal(result.referringDomains,20);
  assert.equal(result.backlinks,145);
});


test('DataForSEO free locations lookup returns verified towns and no billable tasks',async()=>{
  const h=harness(),original=globalThis.fetch;
  h.env.DATAFORSEO_API_LOGIN='test-login';
  h.env.DATAFORSEO_API_PASSWORD='test-secret';
  let calls=0;
  globalThis.fetch=async(url,options)=>{
    calls++;
    assert.equal(String(url),'https://api.dataforseo.com/v3/serp/google/locations/GB');
    assert.equal(options.method,'GET');
    return new Response(JSON.stringify({status_code:20000,tasks:[{
      status_code:20000,cost:0,result:[
        {location_code:1012345,location_name:'Swindon,England,United Kingdom',country_iso_code:'GB'},
        {location_code:1012346,location_name:'Cirencester,England,United Kingdom',country_iso_code:'GB'},
        {location_code:2840,location_name:'Swindon,Massachusetts,United States',country_iso_code:'US'}
      ]
    }]}),{status:200});
  };
  try{
    const r=await h.call('/api/seo/external/locations?client='+A+'&market=uk&q=Swindon');
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.deepEqual(r.json.locations,[{code:1012345,name:'Swindon,England,United Kingdom'}]);
    assert.equal(r.json.free,true);
    assert.equal(calls,1);
    assert.equal(h.sqlite.prepare('SELECT COUNT(*) AS n FROM seo_provider_calls').get().n,0,
      'Free locations should not consume budget or create a billable ledger entry');
  }finally{globalThis.fetch=original;}
});

test('Paid DataForSEO request keeps its budget reservation on uncertain external failure',async()=>{
  const h=harness(),original=globalThis.fetch;
  h.env.DATAFORSEO_API_LOGIN='test-login';
  h.env.DATAFORSEO_API_PASSWORD='test-secret';
  await h.call('/api/seo/external/budget?client='+A,{method:'POST',data:{capCents:150}});
  globalThis.fetch=async()=>{throw new Error('Simulated remote timeout');};
  try{
    const r=await h.call('/api/seo/external/run?client='+A,{method:'POST',data:{
      kind:'overview',keyword:'roofing company',requestId:'20000000-0000-4000-8000-000000000001',
      explicitApproval:true
    }});
    assert.equal(r.res.status,502,JSON.stringify(r.json));
    const status=await h.call('/api/seo/external?client='+A);
    assert.equal(status.json.budget.reservedCents,100,
      'Unknown charges retain conservative reservation until reconciliation');
    assert.equal(status.json.budget.spentCents,0);
    assert.equal(h.sqlite.prepare('SELECT state FROM seo_provider_calls').get().state,'uncertain');
  }finally{globalThis.fetch=original;}
});

test('client performance is aggregate, read-only, exact-domain filtered and never crosses tenants',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({type:'service_account',client_email:'site-reports@prunus-tests.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})});
  h.sqlite.prepare('UPDATE clients SET gsc_property=?,ga4_property=? WHERE id=?').run('sc-domain:roofer.example.co.uk','565830517',A);
  const today=new Date(Date.now()-86400000).toISOString().slice(0,10);
  for(const [client,site] of [[A,'site-a'],[B,'site-b']])h.sqlite.prepare('INSERT INTO sites(id,client_id,domain) VALUES(?,?,?)').run(site,client,site+'.example.test');
  for(const [id,client,site,triage] of [['lead-a',A,'site-a','active'],['spam-a',A,'site-a','spam'],['lead-b',B,'site-b','active']])h.sqlite.prepare('INSERT INTO leads(id,client_id,site_id,external_id,full_name,phone,source_page,created_at,triage) VALUES(?,?,?,?,?,?,?,?,?)').run(id,client,site,id,'Test','000','/',today+' 12:00:00',triage);
  let calls=0;
  globalThis.fetch=async(url,opts)=>{
    calls++;
    if(String(url)==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test'});
    const body=JSON.parse(opts.body);
    if(String(url).includes('analyticsdata.googleapis.com')){
      assert.match(String(url),/properties\/565830517:runReport$/);
      assert.deepEqual(body.dimensionFilter.filter.inListFilter.values,['roofer.example.co.uk','www.roofer.example.co.uk']);
      const dim=body.dimensions[0]?.name;
      const row=(d,values)=>({dimensionValues:[{value:d}],metricValues:values.map(value=>({value:String(value)}))});
      if(dim==='sessionDefaultChannelGroup')return Response.json({rows:[row('Direct',[4,0]),row('Organic Search',[7,1])]});
      if(dim==='landingPage')return Response.json({rows:[row('/roofing/',[7,.5,1]),row('/checkout/private',[9,.5,0]),row('/?email=secret@example.com',[5,1,0])]});
      if(dim==='date')return Response.json({rows:[row('20261227',[11])]});
      return Response.json({rows:[row('',[9,11,18,1,.5,30])]});
    }
    assert.match(String(url),/sites\/sc-domain%3Aroofer\.example\.co\.uk/);
    const regex=body.dimensionFilterGroups[0].filters[0].expression;
    const re=new RegExp(regex.replace('(?i)',''),'i');
    assert.ok(re.test('https://www.roofer.example.co.uk/roof/'));
    assert.ok(!re.test('https://other.roofer.example.co.uk/'));
    assert.ok(!re.test('https://roofer.example.co.uk.evil.test/'));
    const dimension=body.dimensions[0];
    if(dimension==='query')return Response.json({rows:[{keys:['roof repairs'],clicks:3,impressions:17,ctr:.17,position:9},{keys:['secret@example.com'],clicks:1,impressions:3,ctr:.33,position:4}]});
    if(dimension==='date')return Response.json({rows:[{keys:['2026-12-25'],clicks:3,impressions:17,ctr:.17,position:9}]});
    return Response.json({rows:[{clicks:3,impressions:17,ctr:.17,position:9}]});
  };
  try{
    const own={email:'roofer@example.co.uk'},other={email:'detailer@example.co.uk'};
    const endpoint='/api/client-performance?client='+A;
    assert.equal((await h.call(endpoint,{email:'stranger@example.com'})).res.status,401);
    assert.equal((await h.call(endpoint,other)).res.status,404);
    assert.equal((await h.call(endpoint,{...own,method:'POST',data:{}})).res.status,405);
    assert.equal((await h.call(endpoint+'&days=999',own)).res.status,400);
    assert.equal(calls,0);
    let r=await h.call(endpoint+'&property=evil',own);
    assert.equal(r.res.status,200,JSON.stringify(r.json));
    assert.equal(r.res.headers.get('cache-control'),'private, no-store');
    assert.equal(r.json.client_id,A);
    assert.equal(r.json.analytics.current.users,9);
    assert.equal(r.json.analytics.channels[0].channel,'Direct');
    assert.deepEqual(r.json.analytics.landingPages.map(x=>x.path),['/roofing/']);
    assert.equal(r.json.search.current.clicks,3);
    assert.deepEqual(r.json.search.queries.map(x=>x.query),['roof repairs']);
    assert.equal(r.json.enquiries.count,1);
    assert.ok(!JSON.stringify(r.json).includes('lead-a'));
    assert.equal(r.json.analytics.property,undefined);
    assert.equal(r.json.search.property,undefined);
    assert.equal(r.json.analytics.reason,undefined);
    assert.equal(calls,12);
    assert.equal((await h.call(endpoint,own)).res.status,200);
    assert.equal(calls,12,'Fresh cache prevents repeat provider requests');
    assert.equal((await h.call(endpoint,other)).res.status,404,'Cache cannot bypass membership');
    r=await h.call('/api/client-performance?client='+B,other);
    assert.equal(r.json.analytics.status,'not_connected');
    assert.equal(r.json.search.status,'not_connected');
    assert.equal(calls,12);
    for(const path of ['/api/ga4','/api/seo','/api/seo/keywords','/api/seo/manager','/api/seo/external'])
      assert.equal((await h.call(path+'?client='+A,own)).res.status,403);
    h.sqlite.prepare('UPDATE client_members SET active=0 WHERE client_id=?').run(A);
    assert.equal((await h.call(endpoint,own)).res.status,404);
    h.sqlite.prepare('UPDATE client_members SET active=1 WHERE client_id=?').run(A);
    h.sqlite.prepare('UPDATE clients SET ga4_property=?,gsc_property=? WHERE id=?').run('','',A);
    r=await h.call(endpoint,own);
    assert.equal(r.json.analytics.status,'not_connected');
    assert.equal(r.json.search.status,'not_connected');
    assert.equal(calls,12);
  }finally{globalThis.fetch=original;}
});

test('Google AI Search route is owner-only, host-scoped, cached and uses only measured AI data',async()=>{
  const h=harness(),original=globalThis.fetch;
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  h.env.GSC_SERVICE_ACCOUNT_JSON=JSON.stringify({type:'service_account',
    client_email:'site-reports@prunus-tests.iam.gserviceaccount.com',
    private_key:privateKey.export({type:'pkcs8',format:'pem'})});
  h.sqlite.prepare('UPDATE clients SET gsc_property=? WHERE id=?').run('sc-domain:roofer.example.co.uk',A);
  const route='/api/seo/google-ai?client='+A;
  let calls=0,mode='ready';
  globalThis.fetch=async(url,options)=>{
    if(String(url)==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test-token'});
    calls++;
    assert.match(String(url),/sc-domain%3Aroofer\.example\.co\.uk\/searchAnalytics\/query$/);
    const body=JSON.parse(options.body);
    assert.equal(body.scope,'generativeAi');assert.equal(body.type,'web');
    assert.ok(!body.dimensions.includes('query'));
    const filter=body.dimensionFilterGroups[0].filters[0];
    assert.equal(filter.dimension,'page');assert.equal(filter.operator,'includingRegex');
    assert.match(filter.expression,/roofer/);
    if(mode==='error')return new Response('provider denied',{status:403});
    if(mode==='empty')return Response.json({responseAggregationType:'byPage'});
    if(mode==='overall')return Response.json({rows:[{clicks:4,impressions:70,ctr:4/70,position:7}]});
    if(body.dimensions[0]==='page')return Response.json({rows:[
      {keys:['https://roofer.example.co.uk/roof-repairs/'],clicks:3,impressions:50,ctr:.06},
      {keys:['https://other.roofer.example.co.uk/private'],clicks:5,impressions:300,ctr:.02},
      {keys:['https://roofer.example.co.uk/checkout/'],clicks:1,impressions:10,ctr:.1}]});
    return Response.json({rows:[{clicks:4,impressions:70,ctr:4/70}]});
  };
  try{
    let r=await h.call(route,{email:'roofer@example.co.uk'});assert.equal(r.res.status,403);
    assert.equal(calls,0);
    r=await h.call(route);assert.equal(r.res.status,200,JSON.stringify(r.json));assert.equal(r.json.status,'ready');
    assert.deepEqual(r.json.current,{clicks:4,impressions:70,ctr:4/70});assert.equal(calls,3);
    assert.deepEqual(r.json.pages.map(p=>p.path),['/roof-repairs/']);assert.ok(!('position' in r.json.current));
    assert.match(r.res.headers.get('cache-control'),/no-store/);
    r=await h.call(route);assert.equal(r.json.cached,true);assert.equal(calls,3);
    mode='empty';r=await h.call(route+'&days=7');assert.equal(r.json.status,'no_data');assert.equal(r.json.current,null);
    mode='error';r=await h.call(route+'&days=90');assert.equal(r.json.status,'unavailable');assert.ok(!r.json.current);
    mode='overall';r=await h.call(route+'&days=90');assert.equal(r.json.status,'unavailable');
    r=await h.call(route+'&days=999');assert.equal(r.res.status,400);
    r=await h.call('/api/seo/google-ai?client='+B);assert.equal(r.json.status,'not_connected');
    h.sqlite.prepare('UPDATE clients SET gsc_property=? WHERE id=?').run('sc-domain:other.example.co.uk',A);
    r=await h.call(route);assert.equal(r.json.status,'not_connected');
  }finally{globalThis.fetch=original;}
});
