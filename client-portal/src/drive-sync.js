// Owner-only Drive mirror; private R2 remains the source of truth.
// No credentials, account tokens, file names or Google error bodies are logged.
const CALLBACK='https://portal.prunusmedia.com/api/admin/drive-sync/callback';
const SCOPE='https://www.googleapis.com/auth/drive.file';
const BASE='https://www.googleapis.com/drive/v3/';
const enc=new TextEncoder(), dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const un64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const uid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{8,200}$/.test(s);
const mail=s=>String(s||'').trim().toLowerCase();
const enabled=e=>e.DRIVE_SYNC_ENABLED==='true';
const configured=e=>!!(e.DRIVE_OAUTH_CLIENT_ID&&e.DRIVE_OAUTH_CLIENT_SECRET&&e.DRIVE_TOKEN_ENCRYPTION_KEY&&e.DRIVE_SYNC_OWNER_EMAIL&&e.DRIVE_SYNC_GOOGLE_EMAIL);
const owner=(e,u)=>!!u?.admin&&mail(u.email)===mail(e.DRIVE_SYNC_OWNER_EMAIL)&&!!mail(e.DRIVE_SYNC_OWNER_EMAIL);
const result=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}});
const redirect=u=>new Response(null,{status:303,headers:{location:u,'cache-control':'no-store','referrer-policy':'no-referrer'}});
const routeHome=outcome=>redirect('https://portal.prunusmedia.com/?view=team&drive_sync='+outcome);
class SyncError extends Error{constructor(code,retry=true){super(code);this.code=code;this.retry=retry;}}
async function key(e){
 const raw=un64(e.DRIVE_TOKEN_ENCRYPTION_KEY);
 if(raw.length!==32)throw new SyncError('configuration',false);
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
async function encrypt(e,token,account){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(account)},await key(e),enc.encode(token)));
 return {iv:b64(iv),ct:b64(ct)};
}
async function decrypt(e,c){
 return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(c.token_iv),additionalData:enc.encode(c.account_email)},await key(e),un64(c.token_ciphertext)));
}
async function tokenRequest(e,fields,fetcher){
 const r=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...fields,client_id:e.DRIVE_OAUTH_CLIENT_ID,client_secret:e.DRIVE_OAUTH_CLIENT_SECRET})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.access_token)throw new SyncError(r.status===400||r.status===401?'oauth_reconnect':'oauth_unavailable',true);
 if(d.scope&&d.scope.trim()!==SCOPE)throw new SyncError('unexpected_oauth_scope',false);
 return d;
}
async function api(token,path,opts={},fetcher=fetch){
 const u=new URL(path,BASE);
 if(u.protocol!=='https:'||u.hostname!=='www.googleapis.com')throw new SyncError('invalid_google_endpoint',false);
 const r=await fetcher(u.href,{...opts,redirect:'error',headers:{authorization:'Bearer '+token,accept:'application/json',...opts.headers}});
 return r;
}
async function data(r,code='drive_unavailable'){
 if(!r.ok)throw new SyncError(r.status===401?'oauth_reconnect':r.status===403||r.status===429?'drive_permission_or_quota':code,true);
 return r.json();
}
async function identify(token,fetcher){
 const d=await data(await api(token,'about?fields=user(emailAddress)',{},fetcher));
 return mail(d.user?.emailAddress);
}
export async function driveSyncRoutes(request,env,user,url,fetcher=fetch){
 const path=url.pathname;
 if(!['/api/admin/drive-sync','/api/admin/drive-sync/connect','/api/admin/drive-sync/callback','/api/admin/drive-sync/retry'].includes(path))return null;
 if(!user?.admin)return result({error:'Forbidden.'},403);
 if(!owner(env,user)&&!(path==='/api/admin/drive-sync'&&request.method==='GET'&&!configured(env)))return result({error:'Forbidden.'},403);
 if(path.endsWith('/connect')&&request.method==='POST'){
   if(request.headers.get('origin')!=='https://portal.prunusmedia.com')return result({error:'Forbidden.'},403);
   if(!configured(env))return result({error:'Drive connection is not configured.'},503);
   const state=random(),verifier=random(),challenge=await hash(verifier);
   await env.DB.prepare('DELETE FROM drive_sync_oauth_pending WHERE expires_at<?').bind(Date.now()).run();
   await env.DB.prepare('INSERT INTO drive_sync_oauth_pending(state_hash,actor_email,verifier,expires_at) VALUES(?,?,?,?)').bind(await hash(state),user.email,verifier,Date.now()+600000).run();
   const dest=new URL('https://accounts.google.com/o/oauth2/v2/auth');
   for(const [k,v] of Object.entries({client_id:env.DRIVE_OAUTH_CLIENT_ID,redirect_uri:CALLBACK,response_type:'code',access_type:'offline',prompt:'consent',scope:SCOPE,login_hint:env.DRIVE_SYNC_GOOGLE_EMAIL,state,code_challenge:challenge,code_challenge_method:'S256'}))dest.searchParams.set(k,v);
   return result({authorisation_url:dest.href});
 }
 if(path.endsWith('/callback')&&request.method==='GET'){
   const state=url.searchParams.get('state')||'';
   if(!/^[a-zA-Z0-9_-]{43}$/.test(state)||!configured(env))return result({error:'Invalid OAuth state.'},400);
   const pending=await env.DB.prepare('DELETE FROM drive_sync_oauth_pending WHERE state_hash=? AND actor_email=? AND expires_at>? RETURNING verifier').bind(await hash(state),user.email,Date.now()).first();
   if(!pending)return result({error:'Expired or invalid OAuth link.'},403);
   if(url.searchParams.has('error'))return routeHome('denied');
   const code=url.searchParams.get('code')||'';
   if(!code||code.length>3000)return routeHome('failed');
   try{
     const d=await tokenRequest(env,{grant_type:'authorization_code',code,redirect_uri:CALLBACK,code_verifier:pending.verifier},fetcher);
     const account=await identify(d.access_token,fetcher);
     if(!d.refresh_token||!account||account!==mail(env.DRIVE_SYNC_GOOGLE_EMAIL))return routeHome('wrong_account');
     const old=await env.DB.prepare('SELECT account_email FROM drive_sync_connection WHERE id=1').first();
     if(old&&old.account_email!==account)return routeHome('wrong_account');
     const ct=await encrypt(env,d.refresh_token,account);
     await env.DB.prepare('INSERT INTO drive_sync_connection(id,account_email,token_ciphertext,token_iv,updated_at) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET token_ciphertext=excluded.token_ciphertext,token_iv=excluded.token_iv,updated_at=excluded.updated_at WHERE drive_sync_connection.account_email=excluded.account_email').bind(account,ct.ct,ct.iv,Date.now()).run();
     return routeHome('connected');
   }catch{return routeHome('failed');}
 }
 if(path.endsWith('/retry')&&request.method==='POST'){
   if(request.headers.get('origin')!=='https://portal.prunusmedia.com')return result({error:'Forbidden.'},403);
   await env.DB.prepare("UPDATE drive_sync_jobs SET status='queued',next_at=0,error_code=NULL WHERE status='blocked' AND lease_until=0").run();
   return result({message:'Blocked sync jobs queued for recheck.'});
 }
 if(path==='/api/admin/drive-sync'&&request.method==='GET'){
   const row=await env.DB.prepare('SELECT account_email,updated_at FROM drive_sync_connection WHERE id=1').first();
   const counts=(await env.DB.prepare('SELECT status,COUNT(*) AS count FROM drive_sync_jobs GROUP BY status').all()).results;
   const errors=(await env.DB.prepare('SELECT error_code,COUNT(*) AS count FROM drive_sync_jobs WHERE error_code IS NOT NULL GROUP BY error_code').all()).results;
   return result({configured:configured(env),enabled:enabled(env),connected:!!row,account:row?.account_email||null,counts,errors});
 }
 return result({error:'Method not allowed.'},405);
}
async function generateId(token,fetcher){
 const d=await data(await api(token,'files/generateIds?count=1&space=drive&type=files',{},fetcher));
 if(!uid(d.ids?.[0]))throw new SyncError('invalid_drive_id',false);
 return d.ids[0];
}
const props=(kind,tenant)=>({prunusMirror:'portal-v1',kind,tenant});
async function privateOwned(token,id,account,fetcher){
 const d=await data(await api(token,'files/'+encodeURIComponent(id)+'/permissions?fields=nextPageToken,permissions(type,role,emailAddress)&pageSize=100',{},fetcher));
 if(d.nextPageToken||d.permissions?.length!==1||d.permissions[0].type!=='user'||d.permissions[0].role!=='owner'||mail(d.permissions[0].emailAddress)!==account)
   throw new SyncError('destination_not_private',false);
}
async function meta(token,id,fetcher){
 const r=await api(token,'files/'+encodeURIComponent(id)+'?fields=id,parents,trashed,mimeType,appProperties,size,sha256Checksum',{},fetcher);
 if(r.status===404)return null;
 return data(r);
}
function verifyMeta(d,expected){
 if(!d||d.id!==expected.id||d.trashed||d.mimeType!==expected.mimeType||Object.entries(expected.appProperties).some(([k,v])=>d.appProperties?.[k]!==v)|| (expected.parents&&(!d.parents||d.parents.length!==1||d.parents[0]!==expected.parents[0])))
   throw new SyncError('destination_mismatch',false);
 if(expected.size!==undefined&&(String(d.size)!==String(expected.size)||d.sha256Checksum!==expected.sha256Checksum))throw new SyncError('upload_integrity',false);
}
async function folder(token,metadata,account,fetcher){
 let d=await meta(token,metadata.id,fetcher);
 if(!d){
   const r=await api(token,'files?fields=id',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(metadata)},fetcher);
   if(r.status!==409)await data(r);
   d=await meta(token,metadata.id,fetcher);
 }
 verifyMeta(d,metadata);
 await privateOwned(token,metadata.id,account,fetcher);
 return metadata.id;
}
async function rootFolder(env,connection,token,fetcher){
 let id=connection.root_folder_id;
 // Optional pre-existing destination must be explicitly opened by the owner
 // in this same OAuth application's Google Picker (drive.file). Fail closed if
 // it is not visible/private; never silently choose another folder when set.
 if(env.DRIVE_SYNC_ROOT_FOLDER_ID){
   const preferred=env.DRIVE_SYNC_ROOT_FOLDER_ID;
   if(!uid(preferred)|| (id&&id!==preferred))throw new SyncError('destination_change_requires_review',false);
   const d=await meta(token,preferred,fetcher);
   if(!d||d.trashed||d.mimeType!=='application/vnd.google-apps.folder')throw new SyncError('destination_requires_owner_picker',false);
   await privateOwned(token,preferred,connection.account_email,fetcher);
   await env.DB.prepare('UPDATE drive_sync_connection SET root_folder_id=COALESCE(root_folder_id,?) WHERE id=1 AND account_email=?').bind(preferred,connection.account_email).run();
   return preferred;
 }
 if(!id&&env.DRIVE_SYNC_CREATE_ROOT!=='true')throw new SyncError('destination_requires_owner_picker',false);
 if(!id){
   const candidate=await generateId(token,fetcher);
   const row=await env.DB.prepare('UPDATE drive_sync_connection SET root_folder_id=COALESCE(root_folder_id,?) WHERE id=1 AND account_email=? RETURNING root_folder_id').bind(candidate,connection.account_email).first();
   id=row?.root_folder_id;
 }
 if(!uid(id))throw new SyncError('invalid_root_id',false);
 return folder(token,{id,name:'Prunus Portal Client Uploads',mimeType:'application/vnd.google-apps.folder',appProperties:props('root','owner')},connection.account_email,fetcher);
}
async function tenantFolder(env,job,root,token,account,fetcher){
 let row=await env.DB.prepare('SELECT drive_id FROM drive_sync_folders WHERE client_id=?').bind(job.client_id).first();
 if(!row){
   const candidate=await generateId(token,fetcher);
   await env.DB.prepare('INSERT OR IGNORE INTO drive_sync_folders(client_id,drive_id) VALUES(?,?)').bind(job.client_id,candidate).run();
   row=await env.DB.prepare('SELECT drive_id FROM drive_sync_folders WHERE client_id=?').bind(job.client_id).first();
 }
 if(!uid(row?.drive_id))throw new SyncError('invalid_tenant_folder',false);
 return folder(token,{id:row.drive_id,name:job.client_name+' ['+job.client_id+']',parents:[root],mimeType:'application/vnd.google-apps.folder',appProperties:props('client',job.client_id)},account,fetcher);
}
async function source(env,job){
 const sql=job.source_type==='attachment'
  ?'SELECT a.file_key,a.file_name,a.file_type,a.file_size FROM request_attachments a JOIN work_requests w ON w.id=a.request_id AND w.client_id=a.client_id WHERE a.id=? AND a.client_id=? AND a.file_key=?'
  :job.source_type==='upload'
  ?'SELECT file_key,file_name,file_type,file_size FROM client_uploads WHERE id=? AND client_id=? AND file_key=?'
  :"SELECT file_key,file_name,'application/pdf' AS file_type,file_size FROM work_requests WHERE id=? AND client_id=? AND file_key=?";
 const row=await env.DB.prepare(sql).bind(job.source_id,job.client_id,job.file_key).first();
 if(!row||!row.file_key.startsWith(job.client_id+'/'))throw new SyncError('source_not_found',false);
 if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(row.file_type)||!Number.isInteger(row.file_size)||row.file_size<1||row.file_size>8*1024*1024)throw new SyncError('source_invalid',false);
 const object=await env.UPLOADS.get(row.file_key);
 if(!object||object.size!==row.file_size)throw new SyncError('source_unavailable',false);
 const bytes=await object.arrayBuffer();
 if(bytes.byteLength!==row.file_size)throw new SyncError('source_invalid',false);
 return {bytes,name:String(row.file_name||'file').replace(/[\r\n\x00-\x1f/\\]/g,'_').slice(0,150),type:row.file_type,size:row.file_size,checksum:await hex(bytes)};
}
async function upload(token,metadata,file,fetcher){
 const existing=await meta(token,metadata.id,fetcher);
 if(existing){verifyMeta(existing,{...metadata,size:file.size,sha256Checksum:file.checksum});return;}
 // A single bounded 8MB transfer via a resumable session. A retry uses the same
 // durable pre-generated Drive ID; ambiguous responses cannot create duplicates.
 const init=await api(token,'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,sha256Checksum',{
 method:'POST',headers:{'content-type':'application/json','x-upload-content-type':file.type,'x-upload-content-length':String(file.size)},body:JSON.stringify(metadata)},fetcher);
 if(init.status!==409){
   if(!init.ok)await data(init);
   const session=init.headers.get('location');
   let target;
   try{target=new URL(session);}catch{throw new SyncError('upload_session',true);}
   if(target.origin!=='https://www.googleapis.com'||!target.pathname.startsWith('/upload/drive/v3/files'))throw new SyncError('upload_session',false);
   const sent=await api(token,target.href,{method:'PUT',headers:{'content-type':file.type,'content-range':'bytes 0-'+(file.size-1)+'/'+file.size},body:file.bytes},fetcher);
   if(!sent.ok&&sent.status!==409)await data(sent);
 }
 const created=await meta(token,metadata.id,fetcher);
 verifyMeta(created,{...metadata,size:file.size,sha256Checksum:file.checksum});
}
async function claim(env,clientId){
 const now=Date.now(),lease=crypto.randomUUID();
 const filter=clientId?' AND j.client_id=?':'';
 const bind=[now,now,...(clientId?[clientId]:[])];
 const job=await env.DB.prepare("SELECT j.*,c.name AS client_name FROM drive_sync_jobs j JOIN clients c ON c.id=j.client_id AND c.active=1 WHERE j.status IN ('queued','syncing') AND j.next_at<=? AND j.lease_until<=?"+filter+" ORDER BY j.next_at,j.file_key LIMIT 1").bind(...bind).first();
 if(!job)return null;
 const row=await env.DB.prepare("UPDATE drive_sync_jobs SET status='syncing',lease_id=?,lease_until=?,attempts=attempts+1 WHERE file_key=? AND lease_until<=? AND status IN ('queued','syncing') RETURNING attempts").bind(lease,now+10*60*1000,job.file_key,now).first();
 return row?{...job,lease_id:lease,attempts:row.attempts}:null;
}
async function setJob(env,job,status,error=null){
 const next=Date.now()+Math.min(86400000,60000*2**Math.min(10,job.attempts));
 await env.DB.prepare('UPDATE drive_sync_jobs SET status=?,error_code=?,next_at=?,lease_id=NULL,lease_until=0,synced_at=? WHERE file_key=? AND lease_id=?').bind(status,error,next,status==='synced'?Date.now():null,job.file_key,job.lease_id).run();
}
export async function syncDriveQueue(env,{clientId=null,limit=1,fetcher=fetch}={}){
 if(!enabled(env)||!configured(env))return {processed:0};
 const c=await env.DB.prepare('SELECT * FROM drive_sync_connection WHERE id=1').first();
 if(!c||c.account_email!==mail(env.DRIVE_SYNC_GOOGLE_EMAIL))return {processed:0};
 let processed=0;
 for(let i=0;i<Math.min(2,Math.max(1,limit));i++){
   const job=await claim(env,clientId);if(!job)break;
   try{
     const file=await source(env,job);
     const d=await tokenRequest(env,{grant_type:'refresh_token',refresh_token:await decrypt(env,c)},fetcher);
     const token=d.access_token;
     if(await identify(token,fetcher)!==c.account_email)throw new SyncError('wrong_account',false);
     const root=await rootFolder(env,c,token,fetcher);
     const parent=await tenantFolder(env,job,root,token,c.account_email,fetcher);
     let id=job.drive_id;
     if(!id){
       const candidate=await generateId(token,fetcher);
       const reservation=await env.DB.prepare('UPDATE drive_sync_jobs SET drive_id=COALESCE(drive_id,?) WHERE file_key=? AND lease_id=? RETURNING drive_id').bind(candidate,job.file_key,job.lease_id).first();
       id=reservation?.drive_id;
     }
     if(!uid(id))throw new SyncError('lease_lost',true);
     await upload(token,{id,name:file.name,mimeType:file.type,parents:[parent],appProperties:props('file',job.client_id)},file,fetcher);
     await privateOwned(token,id,c.account_email,fetcher);
     await setJob(env,job,'synced');
   }catch(e){
     const code=e instanceof SyncError?e.code:'temporary_failure';
     await setJob(env,job,e instanceof SyncError&&!e.retry?'blocked':'queued',code);
   }
   processed++;
 }
 return {processed};
}
