import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {driveSyncRoutes,syncDriveQueue} from '../src/drive-sync.js';
const db=new DatabaseSync(':memory:');
db.exec("CREATE TABLE clients(id TEXT PRIMARY KEY,name TEXT,active INTEGER); CREATE TABLE work_requests(id TEXT PRIMARY KEY,client_id TEXT,file_key TEXT,file_name TEXT,file_size INTEGER); CREATE TABLE request_attachments(id TEXT PRIMARY KEY,request_id TEXT,client_id TEXT,file_key TEXT,file_name TEXT,file_type TEXT,file_size INTEGER); CREATE TABLE client_uploads(id TEXT PRIMARY KEY,client_id TEXT,file_key TEXT,file_name TEXT,file_type TEXT,file_size INTEGER);");
db.exec(readFileSync(new URL('../migrations/0114_private_drive_sync.sql',import.meta.url),'utf8'));
const D1={prepare(sql){const st=db.prepare(sql);const ops=(args=[])=>({first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>st.run(...args)});return{...ops(),bind(...args){return ops(args)}}}};
const cfg={DB:D1,DRIVE_SYNC_CREATE_ROOT:'true',DRIVE_SYNC_ENABLED:'true',DRIVE_OAUTH_CLIENT_ID:'test-client',DRIVE_OAUTH_CLIENT_SECRET:'secret',DRIVE_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64url'),DRIVE_SYNC_OWNER_EMAIL:'owner@example.com',DRIVE_SYNC_GOOGLE_EMAIL:'drive@example.com'};
const owner={admin:true,email:'owner@example.com'},notOwner={admin:true,email:'other@example.com'};
const scope='https://www.googleapis.com/auth/drive.file';
let uploads=0, generated=0, ambiguous=true, permissionConflict=false, files=new Map(), session=new Map();
const send=(o,status=200,headers={})=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json',...headers}});
const json=(o,status=200,headers={})=>send(o,status,headers);
const fakeFetch=async (url,options={})=>{
 const u=new URL(url),p=u.pathname,m=options.method||'GET';
 if(u.hostname==='oauth2.googleapis.com')return json({access_token:'token',refresh_token:'refresh',scope});
 assert.equal(options.headers.authorization,'Bearer token');
 if(p.endsWith('/about'))return json({user:{emailAddress:'drive@example.com'}});
 if(p.endsWith('/generateIds'))return json({ids:['generated-'+(++generated)]});
 if(p.endsWith('/permissions'))return json({permissions:permissionConflict?[{type:'user',role:'owner',emailAddress:'drive@example.com'},{type:'anyone',role:'reader'}]:[{type:'user',role:'owner',emailAddress:'drive@example.com'}]});
 if(p==='/drive/v3/files'&&m==='POST'){const d=JSON.parse(options.body);files.set(d.id,d);return json({id:d.id});}
 if(p.includes('/upload/drive/v3/files')&&m==='POST'){const d=JSON.parse(options.body);session.set(d.id,d);return json({},200,{location:'https://www.googleapis.com/upload/drive/v3/files?upload_id='+d.id});}
 if(p.includes('/upload/drive/v3/files')&&m==='PUT'){
   const id=u.searchParams.get('upload_id'),d=session.get(id),bytes=options.body;
   const sum=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
   files.set(id,{...d,size:String(bytes.byteLength),sha256Checksum:sum});uploads++;
   if(ambiguous){ambiguous=false;throw Error('simulated response lost');}
   return json({id});
 }
 const id=p.split('/').at(-1);return files.has(id)?json(files.get(id)):json({},404);
};
const origin='https://portal.prunusmedia.com';
const route=(path,method,user=owner,originHeader=origin)=>driveSyncRoutes(new Request(origin+path,{method,headers:{origin:originHeader}}),cfg,user,new URL(origin+path),fakeFetch);
assert.equal((await route('/api/admin/drive-sync','GET',notOwner)).status,403);
assert.equal((await route('/api/admin/drive-sync/connect','POST',owner,'https://evil.example')).status,403);
const start=await (await route('/api/admin/drive-sync/connect','POST')).json();const auth=new URL(start.authorisation_url);
assert.equal(auth.searchParams.get('scope'),scope);
assert.equal(auth.searchParams.get('code_challenge_method'),'S256');
const cb='/api/admin/drive-sync/callback?state='+auth.searchParams.get('state')+'&code=authorized';
assert.match((await route(cb,'GET')).headers.get('location'),/connected/);
assert.equal((await route(cb,'GET')).status,403);
const expiredStart=await (await route('/api/admin/drive-sync/connect','POST')).json();
const expiredAuth=new URL(expiredStart.authorisation_url);
db.exec('UPDATE drive_sync_oauth_pending SET expires_at=0');
assert.equal((await route('/api/admin/drive-sync/callback?state='+expiredAuth.searchParams.get('state')+'&code=expired','GET')).status,403);
const c=db.prepare('SELECT * FROM drive_sync_connection').get();
assert.notEqual(c.token_ciphertext,'refresh');assert.equal(c.account_email,'drive@example.com');
db.exec("INSERT INTO clients VALUES('tenant1','First Client',1),('tenant2','Second Client',1); INSERT INTO work_requests VALUES('request1','tenant1',NULL,NULL,NULL),('request2','tenant2','tenant2/legacy.pdf','legacy.pdf',8); INSERT INTO request_attachments VALUES('attachment1','request1','tenant1','tenant1/file1','test.pdf','application/pdf',8);");
db.exec("INSERT INTO client_uploads VALUES('upload1','tenant1','tenant1/assets/photo','dog.png','image/png',8);");
assert.equal(db.prepare('SELECT COUNT(*) AS c FROM drive_sync_jobs').get().c,3);
assert.equal(db.prepare("SELECT source_type FROM drive_sync_jobs WHERE source_id='upload1'").get().source_type,'upload');
const bytes=new TextEncoder().encode('%PDF-123');
cfg.UPLOADS={get:async()=>({size:bytes.length,arrayBuffer:async()=>bytes.buffer})};
assert.equal((await syncDriveQueue({...cfg,DRIVE_SYNC_ENABLED:'false'},{fetcher:fakeFetch})).processed,0);
await syncDriveQueue(cfg,{clientId:'tenant1',fetcher:fakeFetch});
let row=db.prepare("SELECT * FROM drive_sync_jobs WHERE source_id='upload1'").get();assert.equal(row.status,'queued');assert.equal(uploads,1);assert.ok(row.drive_id);
db.exec("UPDATE drive_sync_jobs SET next_at=0 WHERE source_id='upload1'; UPDATE drive_sync_jobs SET next_at=9999999999999 WHERE source_id='attachment1'");
await syncDriveQueue(cfg,{clientId:'tenant1',fetcher:fakeFetch});
row=db.prepare("SELECT * FROM drive_sync_jobs WHERE source_id='upload1'").get();assert.equal(row.status,'synced');assert.equal(uploads,1);
db.exec("UPDATE drive_sync_jobs SET next_at=0 WHERE source_id='attachment1'");
await syncDriveQueue(cfg,{clientId:'tenant1',fetcher:fakeFetch});
assert.equal(db.prepare("SELECT status FROM drive_sync_jobs WHERE source_id='attachment1'").get().status,'synced');assert.equal(uploads,2);
permissionConflict=true;
await syncDriveQueue(cfg,{clientId:'tenant2',fetcher:fakeFetch});
row=db.prepare("SELECT * FROM drive_sync_jobs WHERE client_id='tenant2'").get();assert.equal(row.status,'blocked');assert.equal(row.error_code,'destination_not_private');assert.equal(uploads,2);
console.log('Drive sync: owner access, CSRF, PKCE single use, encrypted token, SQL enqueue, fail-closed sharing, durable retry/no duplicate passed.');
