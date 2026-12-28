import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';

const script=readFileSync(new URL('../language-stats.sql',import.meta.url),'utf8');
function fixture(){
  const sql=new DatabaseSync(':memory:');
  for(const prefix of ['', 'burmese_', 'karen_']){
    sql.exec(`CREATE TABLE ${prefix}progress(email TEXT PRIMARY KEY,rev INTEGER,data TEXT);
    CREATE TABLE ${prefix}sessions(token TEXT PRIMARY KEY,email TEXT,expires INTEGER);`);
  }
  sql.exec('CREATE TABLE punjabi_accounts(id TEXT PRIMARY KEY,rev INTEGER,data TEXT,created INTEGER); CREATE TABLE punjabi_emails(email TEXT PRIMARY KEY,account_id TEXT UNIQUE); CREATE TABLE punjabi_sessions(token TEXT PRIMARY KEY,account_id TEXT,expires INTEGER);');
  const db={prepare(query){const stmt=sql.prepare(query);let args=[];const q={bind(...v){args=v;return q},async all(){return {results:stmt.all(...args)}},async first(){return stmt.get(...args)||null}};return q}};
  return {sql,db};
}
async function hash(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')}
test('language page only returns masked email and aggregate metrics to an existing owner session',async()=>{
  const {sql,db}=fixture();
  const portal=new DatabaseSync(':memory:');
  portal.exec('CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,email TEXT,expires_at INTEGER)');
  const expiry=Date.now()+86400000;
  const admin='a'.repeat(64),client='b'.repeat(64);
  portal.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hash(admin),'owner@example.org',expiry);
  portal.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hash(client),'client@example.org',expiry);
  const env={DB:{prepare(q){return {bind(...args){return {async first(){return portal.prepare(q).get(...args)}}}}},},LANGUAGE_STATS_DB:db,UPLOADS:{},AUTH_PEPPER:'fixture-only-example',ADMIN_EMAILS:'owner@example.org'};
  const req=(token,path='/api/admin/languages',method='GET')=>worker.fetch(new Request('https://portal.prunusmedia.com'+path,{method,headers:token?{cookie:'__Host-prunus_session='+token,origin:'https://portal.prunusmedia.com'}:{}}),env,{});
  sql.prepare('INSERT INTO progress VALUES(?,?,?)').run('Alice@Example.org',1,'{"private":"private-study-data"}');
  sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run('old-session','alice@example.org',expiry);
  sql.exec(script);
  sql.prepare('INSERT INTO burmese_sessions VALUES(?,?,?)').run('new-session','alice@example.org',expiry);
  sql.prepare('INSERT INTO burmese_sessions VALUES(?,?,?)').run('other-session','bob@example.org',expiry);
  sql.prepare('INSERT INTO burmese_progress VALUES(?,?,?)').run('bob@example.org',1,'{}');
  sql.prepare('UPDATE burmese_progress SET rev=2 WHERE email=?').run('bob@example.org');
  sql.prepare('UPDATE burmese_progress SET data=? WHERE email=?').run('{}','bob@example.org');
  sql.prepare('INSERT INTO punjabi_accounts VALUES(?,?,?,?)').run('private-id',0,'{}',Date.now());
  sql.prepare('INSERT INTO punjabi_sessions VALUES(?,?,?)').run('punjabi-secret','private-id',expiry);
  sql.prepare('INSERT INTO punjabi_emails VALUES(?,?)').run('bob@example.org','private-id');
  sql.prepare('UPDATE punjabi_accounts SET rev=1 WHERE id=?').run('private-id');
  assert.equal((await req()).status,401);
  assert.equal((await req(client)).status,403);
  assert.equal((await req(admin,'/api/admin/languages','POST')).status,405);
  assert.equal((await req(admin,'/api/admin/languages?page=0')).status,400);
  const result=await req(admin);assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');
  const data=await result.json();
  assert.equal(data.unique_emails,2);
  assert.equal(data.courses.find(x=>x.slug==='thai').emails,1);
  assert.equal(data.courses.find(x=>x.slug==='burmese').emails,2);
  assert.equal(data.courses.find(x=>x.slug==='punjabi').signed_in,1);
  assert.equal(data.emails.length,2);
  assert.deepEqual(data.emails.map(x=>x.masked_email),['a***@e***','b***@e***']);
  assert.equal(data.emails[0].thai,1);assert.equal(data.emails[0].burmese,1);
  assert.equal(data.emails[1].punjabi,1);
  assert.equal(data.daily.find(x=>x.course==='burmese').signins,2);
  assert.equal(data.daily.find(x=>x.course==='burmese').syncs,2);
  assert.equal(data.daily.find(x=>x.course==='punjabi').syncs,1);
  assert.equal(data.daily.some(x=>x.course==='thai'),false);
  assert.doesNotMatch(JSON.stringify(data),/alice@example\.org|bob@example\.org|private-id|session-secret|private-study-data|new-session|punjabi-secret/i);
  assert.ok(data.tracking_started_at);
  sql.exec(script);
  const repeat=await (await req(admin)).json();
  assert.equal(repeat.tracking_started_at,data.tracking_started_at);
  delete env.LANGUAGE_STATS_DB;
  assert.equal((await req(admin)).status,503);
});
test('language links appear in desktop and mobile More but never in client routes',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const router=readFileSync(new URL('../public/portal-pages.js',import.meta.url),'utf8');
  assert.equal((html.match(/data-portal-route="languages" data-context="agency" data-permission="admin"/g)||[]).length,2);
  assert.match(html,/id="screen-languages" class="portal-screen" hidden/);
  assert.match(router,/const agencyViews=new Set\(\[.*'languages'\]/);
  assert.doesNotMatch(router.match(/const clientViews=.*;/)[0],/languages/);
});
