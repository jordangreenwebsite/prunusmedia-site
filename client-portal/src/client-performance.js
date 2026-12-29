// Read-only, tenant-scoped client performance. Owner SEO APIs remain unchanged.
import { allowedClient, getGscMetrics, validProperty } from './gsc.js';
import { getGa4Metrics, validGa4Property } from './ga4.js';

const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}
});
const unavailable=()=>({status:'unavailable'});
const pending=()=>({status:'not_connected'});
const safeTerm=value=>typeof value==='string'&&!/@|(?:\+?\d[\s().-]*){8,}/.test(value);
function safePath(value){
  if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//'))return false;
  try{value=decodeURIComponent(value);}catch{return false;}
  return safeTerm(value)&&!/[?#@\\]/.test(value)&&
    !/^\/(?:api|admin|account|login|sign-in|checkout|buy-now|portal|private|concept-websites)(?:\/|$)/i.test(value);
}
const bounded=(rows,limit)=>Array.isArray(rows)?rows.slice(0,limit):[];
export function publicSearch(report){
  if(!report.configured)return pending();
  return {status:'ready',period:report.period,previousPeriod:report.previousPeriod,current:report.current,previous:report.previous,
    queries:bounded(report.queries,25).filter(row=>safeTerm(row.query)),
    daily:bounded(report.daily,90),warnings:bounded(report.warnings,4)};
}
export function publicAnalytics(report){
  if(!report.configured)return pending();
  return {status:'ready',period:report.period,previousPeriod:report.previousPeriod,current:report.current,previous:report.previous,
    channels:bounded(report.channels,20),landingPages:bounded(report.landingPages,12).filter(row=>safePath(row.path)),
    dailySessions:bounded(report.dailySessions,90),warnings:bounded(report.warnings,4)};
}
async function tryReport(fn){try{return await fn();}catch{return unavailable();}}
export async function clientPerformanceRoute(request,env,user,url){
  if(url.pathname!=='/api/client-performance')return null;
  if(request.method!=='GET')return json({error:'Method not allowed.'},405);
  if(!user)return json({error:'Sign in required.'},401);
  const id=String(url.searchParams.get('client')||'');
  if(!/^[a-f0-9-]{36}$/i.test(id))return json({error:'Not found.'},404);
  const client=await allowedClient(env,user,id);
  if(!client)return json({error:'Not found.'},404);
  const days=Number(url.searchParams.get('days')??28);
  if(![7,28,90].includes(days))return json({error:'Choose 7, 28 or 90 days.'},400);
  // Explicitly mapped properties only; no discovery or caller-supplied property IDs.
  const property=(await env.DB.prepare('SELECT ga4_property FROM clients WHERE id=? AND active=1').bind(id).first())?.ga4_property||'';
  const key=JSON.stringify([client.domain,client.gsc_property||'',property]);
  let cached=null;
  try{cached=await env.DB.prepare('SELECT payload,fetched_at,property_key FROM client_performance_cache WHERE client_id=? AND period_days=?').bind(id,days).first();}catch{}
  let reports=null,fetchedAt=null;
  if(cached?.property_key===key){
    try{
      const data=JSON.parse(cached.payload);
      const maxAge=data.search.status==='unavailable'||data.analytics.status==='unavailable'?15*60000:8*3600000;
      if(Date.now()-Date.parse(cached.fetched_at)<maxAge){reports=data;fetchedAt=cached.fetched_at;}
    }catch{}
  }
  if(!reports){
    const [search,analytics]=await Promise.all([
      client.gsc_property&&validProperty(client.gsc_property,client.domain)
        ?tryReport(async()=>publicSearch(await getGscMetrics(env,client,days,{exactHost:true}))):pending(),
      validGa4Property(property)
        ?tryReport(async()=>publicAnalytics(await getGa4Metrics(env,{...client,ga4_property:property},days,{hostname:client.domain}))):pending()
    ]);
    reports={search,analytics};fetchedAt=new Date().toISOString();
    try{await env.DB.prepare('INSERT INTO client_performance_cache(client_id,period_days,property_key,payload,fetched_at) VALUES(?,?,?,?,?) ON CONFLICT(client_id,period_days) DO UPDATE SET property_key=excluded.property_key,payload=excluded.payload,fetched_at=excluded.fetched_at').bind(id,days,key,JSON.stringify(reports),fetchedAt).run();}catch{}
  }
  // Authorisation is checked again after asynchronous provider calls.
  const finalClient=await allowedClient(env,user,id);
  if(!finalClient)return json({error:'Not found.'},404);
  const finalProperty=(await env.DB.prepare('SELECT ga4_property FROM clients WHERE id=? AND active=1').bind(id).first())?.ga4_property||'';
  if(JSON.stringify([finalClient.domain,finalClient.gsc_property||'',finalProperty])!==key)
    return json({error:'Website connection changed. Reopen the report.'},409);
  const end=new Date();end.setUTCHours(0,0,0,0);
  const start=new Date(end.getTime()-days*86400000);
  const range={start:start.toISOString().slice(0,10),end:new Date(end.getTime()-86400000).toISOString().slice(0,10)};
  const leads=await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE client_id=? AND triage='active' AND created_at>=? AND created_at<?").bind(id,range.start,end.toISOString().slice(0,10)).first();
  return json({client_id:id,days,fetchedAt,...reports,enquiries:{count:Number(leads?.n||0),period:range}});
}
