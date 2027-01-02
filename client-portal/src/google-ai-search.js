// Agency-only Google AI Overviews/AI Mode measurement. Uses existing read-only credentials.
import {allowedClient,validProperty,gscToken,querySearchConsole} from './gsc.js';
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}
});
const day=(n)=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
const period=(days)=>({start:day(days+2),end:day(3)});
const previousPeriod=(days)=>({start:day(days*2+2),end:day(days+3)});
const metric=(row)=>row&&!Object.hasOwn(row,'position')&&[row.clicks,row.impressions,row.ctr].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)&&row.ctr<=1
  ?{clicks:row.clicks,impressions:row.impressions,ctr:row.ctr}:null;
function pageRow(row,host){
  try{
    const url=new URL(row.keys?.[0]),metrics=metric(row);
    if(!metrics||url.protocol!=='https:'||url.port||url.username||url.password||
      ![host,'www.'+host].includes(url.hostname)||url.search||url.hash||
      /^\/(?:api|admin|account|login|sign-in|checkout|buy-now|portal|private|concept-websites)(?:\/|$)/i.test(url.pathname))
      return null;
    return {path:url.pathname.slice(0,220),...metrics};
  }catch{return null;}
}
export async function getGoogleAiSearch(env,client,days){
  if(!client.gsc_property||!validProperty(client.gsc_property,client.domain)||!env.GSC_SERVICE_ACCOUNT_JSON)
    return {status:'not_connected',reason:'Connect an approved Search Console property for this website.'};
  const host=String(client.domain).toLowerCase().replace(/^www\./,'');
  const filter='(?i)^https://(?:www\\.)?'+host.replaceAll('.','\\.')+'(?:/|$)';
  const start=period(days),previous=previousPeriod(days);
  const key=JSON.stringify([host,client.gsc_property,start.start,start.end,previous.start,previous.end]);
  let cached;
  try{cached=await env.DB.prepare('SELECT property_key,payload,fetched_at FROM google_ai_search_cache WHERE client_id=? AND period_days=?').bind(client.id,days).first();}catch{}
  if(cached?.property_key===key&&Date.now()-Date.parse(cached.fetched_at)<8*3600000){
    try{return {...JSON.parse(cached.payload),fetchedAt:cached.fetched_at,cached:true};}catch{}
  }
  const token=await gscToken(env);
  const query=(p,dimensions,limit)=>querySearchConsole(token,client.gsc_property,p.start,p.end,dimensions,limit,filter,'generativeAi');
  const [current,prior,pages]=await Promise.allSettled([query(start,[],1),query(previous,[],1),query(start,['page'],50)]);
  if(current.status!=='fulfilled')return {status:'unavailable',reason:'Google AI search data could not be retrieved. Check this property in Search Console.'};
  const value=metric(current.value.rows?.[0]);
  if(current.value.rows?.length&&!value)return {status:'unavailable',reason:'Google returned an unexpected AI report.'};
  const warnings=[];
  if(prior.status!=='fulfilled'||(prior.value?.rows?.length&&!metric(prior.value.rows[0])))warnings.push('Previous-period AI figures are unavailable.');
  if(pages.status!=='fulfilled')warnings.push('AI landing-page breakdown is unavailable.');
  const result={status:value?'ready':'no_data',period:start,previousPeriod:previous,property:client.gsc_property,host,
    current:value,previous:prior.status==='fulfilled'?metric(prior.value.rows?.[0]):null,
    pages:pages.status==='fulfilled'?(pages.value.rows||[]).map(row=>pageRow(row,host)).filter(Boolean).slice(0,50):[],warnings};
  const fetchedAt=new Date().toISOString();
  // Cache only complete, bounded reports. This is a private D1 table, not a shared HTTP cache.
  if(!warnings.length)try{await env.DB.prepare('INSERT INTO google_ai_search_cache(client_id,period_days,property_key,payload,fetched_at) VALUES(?,?,?,?,?) ON CONFLICT(client_id,period_days) DO UPDATE SET property_key=excluded.property_key,payload=excluded.payload,fetched_at=excluded.fetched_at').bind(client.id,days,key,JSON.stringify(result),fetchedAt).run();}catch{}
  return {...result,fetchedAt,cached:false};
}
export async function googleAiSearchRoute(request,env,user,url){
  if(url.pathname!=='/api/seo/google-ai')return null;
  if(!user)return json({error:'Sign in required.'},401);
  if(!user.admin)return json({error:'AI Search is an agency-only view.'},403);
  if(request.method!=='GET')return json({error:'Method not allowed.'},405);
  const id=String(url.searchParams.get('client')||'');
  const days=Number(url.searchParams.get('days')??28);
  if(![7,28,90].includes(days))return json({error:'Choose 7, 28 or 90 days.'},400);
  if(!/^[a-f0-9-]{36}$/i.test(id))return json({error:'Not found.'},404);
  const client=await allowedClient(env,user,id);
  if(!client)return json({error:'Not found.'},404);
  let result;
  try{result=await getGoogleAiSearch(env,client,days);}
  catch{result={status:'unavailable',reason:'Google AI search data could not be retrieved. Check this property in Search Console.'};}
  const latest=await allowedClient(env,user,id);
  if(!latest||latest.domain!==client.domain||latest.gsc_property!==client.gsc_property)
    return json({error:'Website connection changed. Reopen the report.'},409);
  return json({client_id:id,...result});
}
