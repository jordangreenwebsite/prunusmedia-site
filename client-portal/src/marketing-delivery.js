// Narrow, owner-authorised Facebook text delivery pilot. No HTTP write endpoint.
// The private Business OS manifest is data, not executable instructions.
// All media, other brands/accounts and immediate posting are intentionally excluded.
import {config,provider,validTarget,draftPayload} from './marketing-drafts.js';
import {checkedPost,scheduleTime} from './marketing-schedule.js';

export const MARKETING_CRON='*/30 * * * *';
const TARGET='178796';
const SOURCE='https://api.github.com/repos/jordangreenwebsite/business-os/contents/growth/marketing-dispatch-pilot.json?ref=main';
const TESTS=[{id:'5723332',uuid:'41b31356-5679-47bc-a2dd-23e4ec2cf0fe'},{id:'5723863',uuid:'d0505b88-eb45-4984-ac9a-aab6ce39b881'}];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const timestamp=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,'0')).join('');
const accountId=a=>String(typeof a==='object'?a?.id:a);
const norm=s=>String(s).replace(/<br\s*\/?>/gi,' ').replace(/<\/?(?:div|p|span)>/gi,' ').replace(/&amp;/g,'&').replace(/&#39;|&#x27;|&apos;/gi,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
async function raw(c,endpoint,method,f,body){
 const r=await provider(c,endpoint,method,f,body);
 if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('provider-response');
 return await r.json();
}
async function post(c,endpoint,method,f,body){const r=await raw(c,endpoint,method,f,body);return r?.data??r;}
function external(a){
 try{const u=new URL(a?.external_url);return u.protocol==='https:'&&['facebook.com','www.facebook.com','m.facebook.com'].includes(u.hostname)&&!u.username&&!u.password&&u.pathname!=='/'?u.href:null;}catch{return null;}
}
export function deliveryState(p,t){
 if(!p||p.uuid!==t.uuid||String(p.id)!==t.id||!Array.isArray(p.accounts)||p.accounts.length!==1||accountId(p.accounts[0])!==TARGET)return {status:'identity-unverified',published_at:null,external_url:null};
 const a=p.accounts[0],time=typeof p.published_at==='string'&&timestamp.test(p.published_at)?p.published_at:null,url=external(a);
 const status=['draft','scheduled','published','failed','needs_approval','trash'].includes(p.status)?p.status:'unknown';
 const verified=status==='published'&&time&&url&&Array.isArray(a.errors)&&a.errors.length===0;
 return {status:verified?'delivered':status==='published'?'published-unverified':status,published_at:time,external_url:verified?url:null};
}
async function saveCheck(env,t,d){
 await env.DB.prepare("INSERT INTO marketing_delivery_checks(provider_post_uuid,provider_post_id,status,published_at,external_url,checked_at) VALUES(?,?,?,?,?,datetime('now')) ON CONFLICT(provider_post_uuid) DO UPDATE SET status=excluded.status,published_at=excluded.published_at,external_url=excluded.external_url,checked_at=excluded.checked_at").bind(t.uuid,t.id,d.status,d.published_at,d.external_url).run();
}
async function checkDelivery(env,c,t,f){
 let d;try{d=deliveryState(await post(c,'posts/'+t.uuid,'GET',f),t);}catch{d={status:'unavailable',published_at:null,external_url:null};}
 await saveCheck(env,t,d);return d;
}
export function validateManifest(m,now){
 if(!m||m.version!==1||m.mode!=='approved-text-pilot'||m.approval!=='owner-approved-prunus-media-facebook-text-pilot'||m.brand!=='prunus-media'||m.platform!=='facebook'||String(m.account_id)!==TARGET)return null;
 if(typeof m.id!=='string'||!/^pm-text-pilot-\d{8}$/.test(m.id)||typeof m.copy!=='string'||m.copy!==m.copy.trim()||!m.copy||m.copy.length>2000||/[<>]/.test(m.copy)||typeof m.evidence!=='string'||!m.evidence.trim()||m.evidence.length>1000)return null;
 // Only the Prunus Media homepage may be linked in this pilot, no external destinations.
 if(/https?:\/\/|www\./i.test(m.copy))return null;
 const expected=scheduleTime(m.date,m.time,now);if(!expected||m.id!=='pm-text-pilot-'+m.date.replace(/-/g,''))return null;
 // One very short authorisation window; no automatic recovery of stale batches.
 const expires=Date.parse(m.expires_at);if(!Number.isFinite(expires)||expires<=now||expires>Date.parse(m.date+'T'+m.time+':00Z')-15*60000||expires>now+7*86400000)return null;
 return {...m,expected};
}
async function manifest(env,f,now){
 const token=String(env.BLOG_SCHEDULE_READ_TOKEN||'').trim();if(!token)return null;
 try{const r=await f(SOURCE,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github.raw+json','User-Agent':'Prunus-Portal'},redirect:'manual',signal:AbortSignal.timeout(8000)});if(!r.ok)return null;const text=await r.text();if(text.length>12000)return null;return validateManifest(JSON.parse(text),now);}catch{return null;}
}
async function duplicate(c,copy,f){
 // Require the complete paginated provider listing; no untrusted next URLs.
 // Fail closed if pagination exceeds the bounded scan or the shape is unknown.
 let pages=null;const wanted=norm(copy);
 for(let page=1;page<=25;page++){
  const r=await raw(c,'posts?page='+page,'GET',f);
  if(!Array.isArray(r.data)||r.meta?.current_page!==page||!Number.isInteger(r.meta?.last_page)||r.meta.last_page<page||r.meta.last_page>25||(pages!==null&&pages!==r.meta.last_page))throw Error('history-incomplete');
  pages=r.meta.last_page;
  for(const p of r.data){
   if(!Array.isArray(p.accounts))throw Error('history-incomplete');
   if(!p.accounts.some(a=>accountId(a)===TARGET))continue;
   if(!Array.isArray(p.versions)||!p.versions.length)throw Error('history-incomplete');
   for(const v of p.versions){
    if(!Array.isArray(v.content))throw Error('history-incomplete');
    for(const t of v.content){if(typeof t.body!=='string')throw Error('history-incomplete');if(norm(t.body)===wanted)return true;}
   }
  }
  if(page===pages)return false;
 }
 throw Error('history-incomplete');
}
async function dispatch(env,c,m,f){
 const digest=await hash([c.workspace,c.id,m.copy]);
 const previous=await env.DB.prepare('SELECT state FROM marketing_dispatch_attempts WHERE id=? OR digest=?').bind(m.id,digest).first();
 if(previous)return 'already-attempted';
 // Check cross-path ledger and complete provider history before any write.
 if(await env.DB.prepare('SELECT state FROM marketing_draft_attempts WHERE digest=?').bind(digest).first())return 'duplicate-ledger';
 try{if(await duplicate(c,m.copy,f))return 'duplicate-provider';}catch{return 'history-unverified';}
 const reserved=await env.DB.prepare("INSERT INTO marketing_dispatch_attempts(id,digest,scheduled_at,state) VALUES(?,?,?,'pending') ON CONFLICT DO NOTHING RETURNING id").bind(m.id,digest,m.expected).first();
 if(!reserved)return 'already-attempted';
 let remoteId=null,remoteUuid=null,draftConfirmed=false,snapshot=null,state='uncertain';
 try{
  const draft=await env.DB.prepare("INSERT INTO marketing_draft_attempts(digest,actor_email,state,queue_item_id) VALUES(?,'marketing-pilot@prunusmedia.com','pending',?) ON CONFLICT DO NOTHING RETURNING digest").bind(digest,m.id).first();
  if(!draft)throw Error('reservation-conflict');
  const d=await post(c,'posts','POST',f,draftPayload(c.id,m.copy));
  if(d?.status!=='draft'||!/^\d+$/.test(String(d.id))||typeof d.uuid!=='string'||!uuid.test(d.uuid)||d.scheduled_at||d.published_at)throw Error('draft-unverified');
  remoteId=String(d.id);remoteUuid=d.uuid;
  await env.DB.prepare("UPDATE marketing_dispatch_attempts SET provider_post_id=?,provider_post_uuid=?,updated_at=datetime('now') WHERE id=?").bind(remoteId,remoteUuid,m.id).run();
  const row={provider_post_id:remoteId,provider_post_uuid:remoteUuid};
  const endpoint='posts/'+remoteUuid;
  const canonical=checkedPost(await post(c,endpoint,'GET',f),row,c,'draft',null);
  if(norm(canonical.versions[0].content[0].body)!==norm(m.copy))throw Error('draft-copy-mismatch');
  snapshot=await hash(canonical);
  const schedule=await env.DB.prepare("INSERT INTO marketing_schedule_attempts(provider_post_uuid,actor_email,approved_snapshot,scheduled_at,state) VALUES(?,'marketing-pilot@prunusmedia.com',?,?,'pending') ON CONFLICT DO NOTHING RETURNING provider_post_uuid").bind(remoteUuid,snapshot,m.expected).first();
  if(!schedule)throw Error('schedule-reservation-conflict');
  draftConfirmed=true;
  const updated=await post(c,endpoint,'PUT',f,{date:m.date,time:m.time,timezone:'Europe/London',...canonical});if(updated?.success!==true)throw Error('date-unverified');
  if(await hash(checkedPost(await post(c,endpoint,'GET',f),row,c,'draft',m.expected))!==snapshot)throw Error('dated-copy-mismatch');
  const s=await post(c,'posts/schedule/'+remoteUuid,'POST',f,{postNow:false});
  if(s?.success!==true||s.scheduled_at!==m.expected||s.needs_approval!==false)throw Error('schedule-unverified');
  if(await hash(checkedPost(await post(c,endpoint,'GET',f),row,c,'scheduled',m.expected))!==snapshot)throw Error('scheduled-copy-mismatch');
  state='confirmed';
 }catch{/* A write may have reached the provider. Never automatically retry. */}
 // Do not overwrite any independent manual draft row if reservation failed.
 await env.DB.prepare("UPDATE marketing_draft_attempts SET state=?,provider_post_id=?,provider_post_uuid=?,updated_at=datetime('now') WHERE digest=? AND queue_item_id=? AND actor_email='marketing-pilot@prunusmedia.com'").bind(draftConfirmed?'confirmed':'uncertain',remoteId,remoteUuid,digest,m.id).run();
 if(draftConfirmed)await env.DB.prepare("UPDATE marketing_schedule_attempts SET state=?,updated_at=datetime('now') WHERE provider_post_uuid=? AND actor_email='marketing-pilot@prunusmedia.com'").bind(state,remoteUuid).run();
 await env.DB.prepare("UPDATE marketing_dispatch_attempts SET state=?,updated_at=datetime('now') WHERE id=?").bind(state,m.id).run();
 return state;
}
export async function runMarketingDelivery(env,f=fetch,now=Date.now()){
 const c=config(env);if(!env.DB||!c||c.id!==TARGET)return 'connection-unverified';
 if(!(await validTarget(c,f)))return 'account-unverified';
 // Reconcile both known historical tests and any successfully scheduled pilot.
 let latest;for(const t of TESTS)latest=await checkDelivery(env,c,t,f);
 const rows=await env.DB.prepare("SELECT provider_post_id AS id,provider_post_uuid AS uuid FROM marketing_dispatch_attempts WHERE state='confirmed' AND provider_post_uuid IS NOT NULL ORDER BY created_at DESC LIMIT 10").all();
 for(const t of rows.results||[])await checkDelivery(env,c,t,f);
 // The exact 1 December test must demonstrate actual provider delivery first.
 if(latest?.status!=='delivered')return 'awaiting-delivery-verification';
 const m=await manifest(env,f,now);if(!m)return 'no-approved-pilot';
 return dispatch(env,c,m,f);
}
