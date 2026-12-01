import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {deliveryState,validateManifest,runMarketingDelivery} from '../src/marketing-delivery.js';
const target='178796',workspace='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',old='41b31356-5679-47bc-a2dd-23e4ec2cf0fe',recent='d0505b88-eb45-4984-ac9a-aab6ce39b881',id='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',now=Date.parse('2026-12-01T10:00Z'),expected='2026-12-02 09:00:00';
const manifest={version:1,mode:'approved-text-pilot',approval:'owner-approved-prunus-media-facebook-text-pilot',brand:'prunus-media',platform:'facebook',account_id:target,id:'pm-text-pilot-20261202',date:'2026-12-02',time:'09:00',expires_at:'2026-12-02T08:30:00Z',copy:'Useful advice for small businesses.',evidence:'Reviewed owner-approved pilot.'};
function setup(){
 const db=new DatabaseSync(':memory:');
 for(const p of ['0011_marketing_studio_drafts.sql','0012_marketing_queue_review.sql','0013_marketing_schedule.sql','0095_marketing_delivery_pilot.sql'])db.exec(readFileSync(new URL('../migrations/'+p,import.meta.url),'utf8'));
 const DB={prepare(sql){const wrap=args=>({first:async()=>db.prepare(sql).get(...args),run:async()=>db.prepare(sql).run(...args),all:async()=>({results:db.prepare(sql).all(...args)})});return {...wrap([]),bind(...args){return wrap(args)}}}};
 return {db,env:{DB,CONTENT360_API_TOKEN:'test-secret',CONTENT360_WORKSPACE_ID:workspace,CONTENT360_DRAFT_ACCOUNT_ID:target,BLOG_SCHEDULE_READ_TOKEN:'read-token'}};
}
const json=d=>new Response(JSON.stringify(d),{headers:{'content-type':'application/json'}});
const account={id:Number(target),provider:'facebook_page',name:'Prunus.media',authorized:true,external_url:'https://www.facebook.com/prunus.media/posts/123',errors:[]};
const past=(uuid,postId,delivered=true)=>({uuid,id:Number(postId),accounts:[structuredClone(account)],status:delivered?'published':'scheduled',published_at:delivered?'2026-12-01 09:00:04':null});
const draftVersion=()=>({account_id:0,is_original:true,content:[{body:'<div>'+manifest.copy+'</div>',media:[],url:'',opened:true}],options:{facebook_page:{type:'post',share_to_story:false}}});
function mock(opts={}){
 let p={id:99,uuid:id,status:'draft',accounts:[{id:Number(target)}],tags:[],versions:[draftVersion()],scheduled_at:null,published_at:null};
 const writes=[],reads=[];
 const f=async(u,o)=>{
  assert.equal(o.redirect,'manual');
  if(u.startsWith('https://api.github.com/')){
   assert.equal(o.headers.Authorization,'Bearer read-token');reads.push('manifest');return json(opts.manifest??manifest);
  }
  assert.equal(o.headers.Authorization,'Bearer test-secret');assert.ok(u.startsWith('https://app.content360.io/os/api/'+workspace+'/'));
  const endpoint=u.split(workspace+'/')[1];
  if(o.method==='GET'){
   reads.push(endpoint);
   if(endpoint==='accounts')return json({data:[{...account,authorized:!opts.badAccount}]});
   if(endpoint==='posts/'+old)return json(past(old,'5723332'));
   if(endpoint==='posts/'+recent)return json(past(recent,'5723863',!opts.notDelivered));
   if(endpoint==='posts?page=1'){
    if(opts.badHistory)return json({data:[]});
    return json({data:opts.duplicate?[{accounts:[account],versions:[draftVersion()]}]:[],meta:{current_page:1,last_page:1}});
   }
   if(endpoint==='posts/'+id)return json(p);
   throw Error('unexpected read');
  }
  writes.push({endpoint,method:o.method,body:JSON.parse(o.body)});
  if(endpoint==='posts'&&o.method==='POST'){
   if(opts.draftFail)return new Response('{}',{status:500,headers:{'content-type':'application/json'}});
   return json(p);
  }
  if(endpoint==='posts/'+id&&o.method==='PUT'){
   p={...p,scheduled_at:expected};
   if(opts.drift)p.versions[0].content[0].body='<div>Different</div>';
   return json({success:true});
  }
  if(endpoint==='posts/schedule/'+id&&o.method==='POST'){
   if(opts.scheduleFail)return new Response('{}',{status:422,headers:{'content-type':'application/json'}});
   p={...p,status:'scheduled'};return json({success:true,scheduled_at:expected,needs_approval:false});
  }
  throw Error('unexpected write');
 };
 return {f,reads,writes};
}
test('delivery requires correct identity, Facebook link, published time and no errors',()=>{
 const p=past(recent,'5723863'),t={uuid:recent,id:'5723863'};
 assert.equal(deliveryState(p,t).status,'delivered');
 assert.equal(deliveryState({...p,id:12},t).status,'identity-unverified');
 assert.equal(deliveryState({...p,accounts:[{...account,id:12}]},t).status,'identity-unverified');
 assert.equal(deliveryState({...p,accounts:[{...account,external_url:'https://evil.example/'}]},t).status,'published-unverified');
 assert.equal(deliveryState({...p,accounts:[{...account,errors:['failed']}]},t).status,'published-unverified');
 assert.equal(deliveryState({...p,published_at:null},t).status,'published-unverified');
});
test('manifest only narrow explicit approval, future GMT and expiry',()=>{
 assert.equal(validateManifest(manifest,now).expected,expected);
 for(const x of [{mode:'dry-run'},{approval:'no'},{brand:'uk-trade-websites'},{account_id:'12'},{platform:'instagram'},{copy:'<img>'},{copy:'https://example.org'},{expires_at:'2026-12-01T09:00:00Z'},{date:'2026-11-30'},{time:'03:00'},{id:'wrong'}])assert.equal(validateManifest({...manifest,...x},now),null);
});
test('no writes before actual known delivery or without approval, correct account or complete history',async()=>{
 for(const [opts,result] of [[{notDelivered:true},'awaiting-delivery-verification'],[{manifest:{...manifest,mode:'dry-run'}},'no-approved-pilot'],[{badAccount:true},'account-unverified'],[{badHistory:true},'history-unverified'],[{duplicate:true},'duplicate-provider']]){
  const {env,db}=setup(),m=mock(opts);assert.equal(await runMarketingDelivery(env,m.f,now),result);assert.equal(m.writes.length,0);
  if(!opts.badAccount)assert.equal(db.prepare('SELECT COUNT(*) n FROM marketing_delivery_checks').get().n,2);
 }
});
test('one approved draft, verified date, exact schedule, duplicate blocked on subsequent run',async()=>{
 const {db,env}=setup(),m=mock();assert.equal(await runMarketingDelivery(env,m.f,now),'confirmed');
 assert.deepEqual(m.writes.map(x=>x.method),['POST','PUT','POST']);
 assert.deepEqual(m.writes[2].body,{postNow:false});assert.equal(m.writes[1].body.timezone,'Europe/London');
 assert.equal(db.prepare('SELECT state FROM marketing_dispatch_attempts').get().state,'confirmed');
 assert.equal(db.prepare('SELECT state FROM marketing_draft_attempts').get().state,'confirmed');
 assert.equal(db.prepare('SELECT state FROM marketing_schedule_attempts').get().state,'confirmed');
 assert.equal(await runMarketingDelivery(env,m.f,now),'already-attempted');assert.equal(m.writes.length,3);
});
test('uncertain result never retries, including provider body drift and failed draft',async()=>{
 for(const [opts,count] of [[{draftFail:true},1],[{drift:true},2],[{scheduleFail:true},3]]){
  const {db,env}=setup(),m=mock(opts);assert.equal(await runMarketingDelivery(env,m.f,now),'uncertain');assert.equal(m.writes.length,count);
  assert.equal(db.prepare('SELECT state FROM marketing_dispatch_attempts').get().state,'uncertain');
  assert.equal(await runMarketingDelivery(env,m.f,now),'already-attempted');assert.equal(m.writes.length,count);
 }
});
