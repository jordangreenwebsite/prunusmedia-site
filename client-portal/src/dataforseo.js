/**
 * DataForSEO adapter: paid lookups are OFF until an agency admin supplies API
 * credentials AND explicitly approves a monthly budget in the portal.
 * Fixed endpoint allowlist; no arbitrary URLs, billable automation or secrets
 * in database/front-end. Google organic SERPs are location/device-specific.
 */
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff'}
});
const clean=(x,n=180)=>String(x??'').trim().slice(0,n);
const validUuid=x=>/^[a-f0-9-]{36}$/i.test(String(x||''));
const month=()=>new Date().toISOString().slice(0,7);
const safeNum=x=>Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;
const maxReports=30;
// Conservative per-task admission reserves; actual cost is read from DataForSEO.
// These are NOT provider price quotes or an external-account hard limit.
const reserves={overview:100,suggestions:150,serp:50,competitor:250,backlinks:250};
const endpoint={
  overview:'dataforseo_labs/google/keyword_overview/live',
  suggestions:'dataforseo_labs/google/keyword_suggestions/live',
  serp:'serp/google/organic/live/advanced',
  competitor:'dataforseo_labs/google/ranked_keywords/live',
  backlinks:'backlinks/summary/live'
};
const market={
  uk:{location_code:2826,language_code:'en',label:'United Kingdom'},
  us:{location_code:2840,language_code:'en',label:'United States'}
};
function checkedDomain(raw){
  const value=clean(raw,180).toLowerCase();
  if(value.length>150||!(/^(?!-)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(value))||
    /(^|\.)localhost$|\.local$|\.internal$/.test(value)||value.includes('..'))return null;
  return value.replace(/^www\./,'');
}
function checkedKeyword(raw){
  const value=clean(raw,82).replace(/\s+/g,' ');
  // Operators such as site: can trigger extra DataForSEO SERP charges.
  if(value.length<2||value.length>80||value.split(' ').length>10||/[\x00-\x1f<>:*]/.test(value))return null;
  return value;
}
function ownUrl(candidate,domain){
  try{
    const url=new URL(candidate);
    const host=url.hostname.toLowerCase().replace(/^www\./,'');
    if(url.protocol==='https:'&&host===domain&&!url.username&&!url.password)
      return url.origin+url.pathname;
  }catch{}
  return null;
}
export function parseDataForSeo(kind,task,client,lookup){
  const result=task?.result?.[0]||{};
  const items=Array.isArray(result.items)?result.items:[];
  const keywordInfo=item=>({
    keyword:clean(item?.keyword,160),
    searchVolume:safeNum(item?.keyword_info?.search_volume),
    cpc:safeNum(item?.keyword_info?.cpc),
    paidCompetition:safeNum(item?.keyword_info?.competition),
    keywordDifficulty:safeNum(item?.keyword_properties?.keyword_difficulty),
    intent:clean(item?.search_intent_info?.main_intent,30)||null,
    lastUpdated:clean(item?.keyword_info?.last_updated_time||item?.serp_info?.last_updated_time,50)||null
  });
  if(kind==='overview'||kind==='suggestions'){
    return {items:items.slice(0,25).map(item=>keywordInfo(item)).
      filter(item=>item.keyword),unit:'estimated monthly search volume',market:result.location_code||null};
  }
  if(kind==='serp'){
    const entries=items.filter(item=>item?.type==='organic'&&item.url&&Number.isInteger(item.rank_group))
      .slice(0,10).map(item=>{
        let url='';
        try{
          const u=new URL(item.url);
          if(u.protocol==='https:'||u.protocol==='http:')url=u.origin+u.pathname;
        }catch{}
        return {position:item.rank_group,absolutePosition:item.rank_absolute??null,
          domain:checkedDomain(item.domain)||null,url,title:clean(item.title,150),
          isOwnSite:!!ownUrl(item.url,checkedDomain(client.domain))}
      });
    const own=entries.find(x=>x.isOwnSite)||null;
    return {keyword:lookup,ownPosition:own?.position??null,ownUrl:own?.url||null,
      checkedTop:10,competitors:entries.filter(x=>!x.isOwnSite),all:entries,
      status:own?'Found in inspected Google top 10':'Not found in inspected Google top 10; not evidence of no ranking'};
  }
  if(kind==='competitor'){
    return {domain:lookup,rows:items.slice(0,25).map(item=>{
      const data=item?.keyword_data||{},serp=item?.ranked_serp_element?.serp_item||{};
      const link=clean(serp.url,500);
      let url;
      try{
        const parsed=new URL(link);
        if(!['https:','http:'].includes(parsed.protocol))throw Error();
        url=parsed.origin+parsed.pathname;
      }catch{url=null;}
      return {keyword:clean(data.keyword,160),searchVolume:safeNum(data.keyword_info?.search_volume),
        difficulty:safeNum(data.keyword_properties?.keyword_difficulty),
        competitorPosition:safeNum(serp.rank_group),
        url};
    }).filter(item=>item.keyword)};
  }
  if(kind==='backlinks'){
    return {domain:lookup,backlinks:safeNum(result.backlinks),
      referringDomains:safeNum(result.referring_domains),
      referringMainDomains:safeNum(result.referring_main_domains),
      referringIps:safeNum(result.referring_ips),
      brokenBacklinks:safeNum(result.broken_backlinks),
      spamScore:safeNum(result.backlinks_spam_score),
      source:'DataForSEO Backlinks Index (estimated index coverage)'};
  }
  throw Error('Unsupported DataForSEO report.');
}
// Prefer the owner-configured Worker pair; retain the previous deployment
// convention as a fallback. Never combine credentials from different pairs.
function credentialPair(env){
  for(const [rawLogin,rawPass] of [
    [env.DATAFORSEO_LOGIN,env.DATAFORSEO_PASSWORD],
    [env.DATAFORSEO_API_LOGIN,env.DATAFORSEO_API_PASSWORD]
  ]){
    const login=clean(rawLogin,200),pass=clean(rawPass,400);
    if(login&&pass)return {login,pass};
  }
  return null;
}
function credentials(env){
  return !!credentialPair(env);
}
function auth(env){
  const pair=credentialPair(env);
  if(!pair)throw Error('Configure DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD in Cloudflare Worker settings.');
  return 'Basic '+btoa(pair.login+':'+pair.pass);
}
async function providerApi(env,path,payload){
  const url='https://api.dataforseo.com/v3/'+path;
  const res=await fetch(url,{
    method:payload===null?'GET':'POST',
    headers:{authorization:auth(env),'content-type':'application/json'},
    ...(payload===null?{}:{body:JSON.stringify([payload])})
  });
  if(!res.ok)throw Error('DataForSEO connection returned HTTP '+res.status+'.');
  const root=await res.json();
  if(root.status_code!==20000)throw Error('DataForSEO returned '+root.status_code+': '+clean(root.status_message,100));
  if(path==='appendix/user_data'||path.startsWith('serp/google/locations/'))return {response:root,cost:0};
  const task=root.tasks?.[0];
  if(!task)throw Error('DataForSEO returned no task result.');
  if(task.status_code!==20000)throw Error('DataForSEO task returned '+task.status_code+': '+clean(task.status_message,100));
  return {task,cost:safeNum(task.cost)??0};
}
async function budgetFor(env){
  const current=month();
  await env.DB.prepare('INSERT OR IGNORE INTO seo_provider_budget(month,cap_cents,reserved_cents,spent_cents) VALUES(?,0,0,0)')
    .bind(current).run();
  const row=await env.DB.prepare(
    'SELECT cap_cents,reserved_cents,spent_cents FROM seo_provider_budget WHERE month=?'
  ).bind(current).first();
  return {month:current,capCents:row?.cap_cents??0,reservedCents:row?.reserved_cents??0,spentCents:row?.spent_cents??0};
}
async function latestReports(env,clientId){
  const rows=(await env.DB.prepare(
    'SELECT kind,lookup,location,device,result_json,observed_at,cost_usd FROM seo_provider_reports WHERE client_id=? ORDER BY observed_at DESC LIMIT 30'
  ).bind(clientId).all()).results;
  return rows.map(row=>{
    let result=null;try{result=JSON.parse(row.result_json);}catch{}
    return {kind:row.kind,lookup:row.lookup,location:row.location,device:row.device,
      result,observedAt:row.observed_at,costUsd:row.cost_usd};
  }).filter(x=>x.result);
}
function options(kind,payload,domain){
  const baseMarket=market[payload.market||'uk'];
  const requestedCode=payload.locationCode===''||payload.locationCode===undefined
    ?null:Number(payload.locationCode);
  if(requestedCode!==null&&(!Number.isInteger(requestedCode)||requestedCode<1000||requestedCode>999999999))
    return {error:'Choose a location returned by the free Google locations lookup.'};
  const location=baseMarket&&{
    location_code:requestedCode??baseMarket.location_code,
    language_code:'en'
  };
  const locationLabel=requestedCode?clean(payload.locationLabel,95):baseMarket?.label;
  const locationDisplay=(payload.market||'uk')+(requestedCode?' · '+(locationLabel||String(requestedCode)):'');
  const device=payload.device||'desktop';
  const raw=checkedKeyword(payload.keyword);
  const competitor=checkedDomain(payload.competitor);
  if(!location||!['desktop','mobile'].includes(device))return {error:'Select a supported country and device.'};
  if(kind==='overview'){
    if(!raw)return {error:'Enter a keyword of 2–80 characters (maximum 10 words).'};
    return {path:endpoint.overview,task:{keywords:[raw],...location},lookup:raw,location:locationDisplay,device};
  }
  if(kind==='suggestions'){
    if(!raw)return {error:'Enter a seed keyword of 2–80 characters (maximum 10 words).'};
    return {path:endpoint.suggestions,task:{keyword:raw,...location,
      limit:20,include_serp_info:false,include_clickstream_data:false},
      lookup:raw,location:locationDisplay,device};
  }
  if(kind==='serp'){
    if(!raw)return {error:'Enter a keyword for the location-based Google search.'};
    return {path:endpoint.serp,task:{keyword:raw,...location,device,depth:10},
      lookup:raw,location:locationDisplay,device};
  }
  if(kind==='competitor'){
    if(!competitor)return {error:'Enter the competitor domain only, for example competitor.co.uk.'};
    if(competitor===checkedDomain(domain))return {error:'Enter another domain for competitor research.'};
    return {path:endpoint.competitor,task:{target:competitor,...location,
      limit:20,include_clickstream_data:false},
      lookup:competitor,location:locationDisplay,device};
  }
  if(kind==='backlinks'){
    const target=competitor||checkedDomain(domain);
    if(!target)return {error:'Enter a valid public domain.'};
    return {path:endpoint.backlinks,task:{target,include_subdomains:true,
      backlinks_status_type:'live',internal_list_limit:10},
      lookup:target,location:locationDisplay,device};
  }
  return {error:'Unsupported report type.'};
}
async function reconcile(env,reservation,actualCents,state){
  await env.DB.prepare('UPDATE seo_provider_budget SET reserved_cents=MAX(0,reserved_cents-?),spent_cents=spent_cents+?,updated_at=datetime(\'now\') WHERE month=?')
    .bind(reservation.reservedCents,actualCents,reservation.month).run();
  await env.DB.prepare('UPDATE seo_provider_calls SET actual_cents=?,state=?,completed_at=datetime(\'now\') WHERE request_id=?')
    .bind(actualCents,state,reservation.id).run();
}
async function reserve(env,clientId,kind,lookup,location,device,id){
  const thisMonth=month(),amount=reserves[kind];
  await budgetFor(env);
  const row=await env.DB.prepare('SELECT request_id FROM seo_provider_calls WHERE request_id=?').bind(id).first();
  if(row)return {error:'This lookup request has already been submitted. Refresh reports before retrying.'};
  // One conditional budget update is atomic in D1. No paid requests if cap=0.
  const result=await env.DB.prepare(
    'UPDATE seo_provider_budget SET reserved_cents=reserved_cents+?,updated_at=datetime(\'now\') WHERE month=? AND cap_cents>0 AND spent_cents+reserved_cents+?<=cap_cents'
  ).bind(amount,thisMonth,amount).run();
  if(!result.meta?.changes)return {error:'Monthly paid research cap reached or disabled. Review your approved budget first.'};
  try{
    await env.DB.prepare(
      'INSERT INTO seo_provider_calls(request_id,client_id,month,kind,lookup,location,device,reserved_cents,state) VALUES(?,?,?,?,?,?,?,?,\'reserved\')'
    ).bind(id,clientId,thisMonth,kind,lookup,location,device,amount).run();
  }catch{
    await env.DB.prepare('UPDATE seo_provider_budget SET reserved_cents=MAX(0,reserved_cents-?) WHERE month=?')
      .bind(amount,thisMonth).run();
    return {error:'Duplicate request or unable to record research authorisation.'};
  }
  return {id,month:thisMonth,reservedCents:amount};
}
async function doPaid(env,client,kind,payload){
  const task=options(kind,payload,client.domain);
  if(task.error)return json({error:task.error},400);
  if(!credentials(env))return json({error:'DataForSEO is not connected. Add the API login and API password secrets.'},503);
  const requestId=clean(payload.requestId,80);
  if(!validUuid(requestId))return json({error:'Unique request ID required before a paid lookup.'},400);
  const reservation=await reserve(env,client.id,kind,task.lookup,task.location,task.device,requestId);
  if(reservation.error)return json({error:reservation.error},409);
  try{
    const {task:apiTask,cost}=await providerApi(env,task.path,task.task);
    // Preserve fractional cents. SERP API calls can cost less than one cent.
    const actual=Math.max(0,Math.round(cost*100000)/1000);
    const report=parseDataForSeo(kind,apiTask,client,task.lookup);
    await reconcile(env,reservation,actual,'succeeded');
    const observedAt=new Date().toISOString(),reportId=crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO seo_provider_reports(id,client_id,kind,lookup,location,device,result_json,observed_at,cost_usd) VALUES(?,?,?,?,?,?,?,?,?)'
    ).bind(reportId,client.id,kind,task.lookup,task.location,task.device,
      JSON.stringify(report),observedAt,cost).run();
    return json({report:{kind,lookup:task.lookup,location:task.location,device:task.device,
      result:report,observedAt,costUsd:cost},budget:await budgetFor(env)});
  }catch(err){
    // The remote call may have been charged even if a timeout prevented a
    // response. Hold the reservation for manual reconciliation; do not refund.
    await env.DB.prepare(
      "UPDATE seo_provider_calls SET state='uncertain',completed_at=datetime('now') WHERE request_id=? AND state='reserved'"
    ).bind(requestId).run();
    return json({error:clean(err.message,150)||'DataForSEO request failed. Reserved budget retained until checked.'},502);
  }
}
async function status(env,client){
  const budget=await budgetFor(env);
  return {connected:credentials(env),budget,
    types:[
      {kind:'overview',label:'Keyword volume & difficulty',holdCents:reserves.overview},
      {kind:'suggestions',label:'New keyword ideas',holdCents:reserves.suggestions},
      {kind:'serp',label:'Google top 10 by country/device',holdCents:reserves.serp},
      {kind:'competitor',label:'Competitor keyword portfolio',holdCents:reserves.competitor},
      {kind:'backlinks',label:'Backlink profile summary',holdCents:reserves.backlinks}
    ],
    reports:await latestReports(env,client.id)};
}
export async function dataForSeoRoute(request,env,user,url){
  const path=url.pathname,method=request.method;
  if(!path.startsWith('/api/seo/external'))return null;
  if(!user?.admin)return json({error:'Paid SEO research is restricted to the agency owner.'},403);
  const id=clean(url.searchParams.get('client'),100);
  if(!validUuid(id))return json({error:'Select an authorised website.'},404);
  const client=await env.DB.prepare('SELECT id,domain,name FROM clients WHERE id=? AND active=1')
    .bind(id).first();
  if(!client)return json({error:'Website not found.'},404);
  if(path==='/api/seo/external'&&method==='GET')return json(await status(env,client));
  if(path==='/api/seo/external/locations'&&method==='GET'){
    if(!credentials(env))return json({error:'Connect DataForSEO API credentials to search locations.'},503);
    const selectedMarket=url.searchParams.get('market')||'uk';
    if(!market[selectedMarket])return json({error:'Choose the UK or US market.'},400);
    const search=clean(url.searchParams.get('q'),60).toLowerCase();
    if(search.length<2)return json({error:'Enter at least two letters of a city or town.'},400);
    const country=selectedMarket==='uk'?'GB':'US';
    try{
      const {response}=await providerApi(env,'serp/google/locations/'+country,null);
      const locations=response.tasks?.[0]?.result||[];
      return json({free:true,locations:(Array.isArray(locations)?locations:[])
        .filter(item=>String(item.location_name||'').toLowerCase().includes(search)&&
          item.country_iso_code===country&&Number.isInteger(item.location_code))
        .slice(0,35).map(item=>({code:item.location_code,name:clean(item.location_name,110)}))});
    }catch(e){return json({error:'Unable to retrieve free Google locations: '+clean(e.message,120)},502);}
  }

  if(path==='/api/seo/external/connection'&&method==='POST'){
    if(!credentials(env))return json({error:'DataForSEO API login/password are not yet configured.'},503);
    try{
      const {response}=await providerApi(env,'appendix/user_data',null);
      const a=response.tasks?.[0]?.result?.[0]||{};
      return json({connected:true,balance:safeNum(a.money?.balance),currency:a.money?.currency||'USD',
        note:'Read-only free connection check; no paid keyword research was run.'});
    }catch(e){return json({error:clean(e.message,160)},502);}
  }
  if(path==='/api/seo/external/budget'&&method==='POST'){
    let body;try{body=await request.json();}catch{return json({error:'Invalid budget request.'},400);}
    const cents=Number(body.capCents);
    if(!Number.isInteger(cents)||cents<0||cents>6000)return json({error:'Choose an approved monthly cap from $0 to $60.'},400);
    const budget=await budgetFor(env);
    if(cents<budget.spentCents+budget.reservedCents)
      return json({error:'Cannot set a cap below already spent and reserved research.'},409);
    await env.DB.prepare('UPDATE seo_provider_budget SET cap_cents=?,updated_at=datetime(\'now\') WHERE month=?')
      .bind(cents,budget.month).run();
    return json({budget:await budgetFor(env)});
  }
  if(path==='/api/seo/external/run'&&method==='POST'){
    let body;try{
      const raw=await request.text();if(raw.length>2500)throw Error();
      body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
    }catch{return json({error:'Enter one valid research request.'},400);}
    if(!reserves[body.kind])return json({error:'Choose a supported report type.'},400);
    if(body.explicitApproval!==true)return json({error:'This paid API lookup requires explicit one-time approval.'},400);
    return doPaid(env,client,body.kind,body);
  }
  return json({error:'Method not allowed.'},405);
}
