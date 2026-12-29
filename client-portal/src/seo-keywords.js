/**
 * SEO Keyword Studio (agency only).
 * Search Console is measured first-party visibility, NOT a third-party SERP
 * rank tracker, search-volume database, or keyword difficulty estimator.
 * Every query, target, cache row and snapshot is scoped by client ID.
 */
import {gscToken,discoverGscProperty,validProperty} from './gsc.js';

const WINDOW_OPTIONS=[7,28,90];
const CACHE_MS=8*60*60*1000;
const MAX_KEYWORDS=2000,MAX_PAGE_PAIRS=800,MAX_TARGETS=120;
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff'}
});
const clean=(value,max=200)=>String(value??'').trim().slice(0,max);
export const normaliseKeyword=value=>clean(value,180).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const utcDate=days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10);
const number=value=>Math.max(0,Number(value)||0);
const metric=row=>({
  clicks:Math.round(number(row?.clicks)),impressions:Math.round(number(row?.impressions)),
  ctr:Number(number(row?.ctr).toFixed(4)),
  position:Number(number(row?.position).toFixed(1))
});
const isUuid=id=>/^[a-f0-9-]{36}$/i.test(String(id||''));
const validIntent=new Set(['commercial','informational','navigational','transactional','local']);
const validPriority=new Set(['high','medium','low']);
const validStatus=new Set(['active','paused']);

async function clientFor(env,clientId){
  if(!isUuid(clientId))return null;
  return env.DB.prepare('SELECT id,name,domain,gsc_property FROM clients WHERE id=? AND active=1')
    .bind(clientId).first();
}
async function readTargets(env,id){
  return (await env.DB.prepare(
    'SELECT id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status,created_at,updated_at FROM seo_target_keywords WHERE client_id=? ORDER BY CASE priority WHEN \'high\' THEN 0 WHEN \'medium\' THEN 1 ELSE 2 END,keyword_norm LIMIT 121'
  ).bind(id).all()).results.slice(0,MAX_TARGETS);
}
function validTargetPath(value){
  const path=clean(value,220);
  if(!path)return '';
  if(!path.startsWith('/')||path.startsWith('//')||/[?#\\<>]/.test(path)||
      path.split('/').includes('..')||path.includes('//')||/[\x00-\x1f]/.test(path))return null;
  return path;
}
function rowQuery(row){
  const query=clean(row?.keys?.[0],180),norm=normaliseKeyword(query);
  if(!norm)return null;
  return {query,norm,...metric(row)};
}
function pageOnSite(value,domain){
  try{
    const url=new URL(value);
    const base=String(domain).toLowerCase().replace(/^www\./,'');
    if(url.protocol!=='https:'||!([base,'www.'+base].includes(url.hostname.toLowerCase())))return null;
    return url.pathname;
  }catch{return null;}
}
async function gscRows(token,property,startDate,endDate,dimensions,rowLimit){
  const path='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query';
  const result=await fetch(path,{
    method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({startDate,endDate,dimensions,rowLimit,type:'web',dataState:'final'})
  });
  if(!result.ok){
    if(result.status===403||result.status===404)throw Error('Search Console property is not shared with the Prunus SEO service account.');
    if(result.status===429)throw Error('Search Console request quota reached. Use the cached report and retry later.');
    throw Error('Search Console keyword report failed ('+result.status+').');
  }
  const body=await result.json();
  return Array.isArray(body.rows)?body.rows:[];
}
async function fetchFromGoogle(env,client,days,existingProperty=''){
  if(!env.GSC_SERVICE_ACCOUNT_JSON)return {configured:false,reason:'Connect the protected Google service-account credential to the portal.'};
  const token=await gscToken(env);
  const property=client.gsc_property||existingProperty||
    await discoverGscProperty(token,client.domain);
  if(!property||!validProperty(property,client.domain))
    return {configured:false,reason:'No Search Console property was found for this website. Share the exact site with the service account or enter its property in Business settings.'};
  const end=utcDate(3),start=utcDate(days+2),
    previousEnd=utcDate(days+3),previousStart=utcDate(days*2+2);
  const [current,previous]=await Promise.all([
    gscRows(token,property,start,end,['query'],MAX_KEYWORDS),
    gscRows(token,property,previousStart,previousEnd,['query'],MAX_KEYWORDS)
  ]);
  const pagesResult=await Promise.allSettled([
    gscRows(token,property,start,end,['query','page'],MAX_PAGE_PAIRS)
  ]);
  const warnings=[];
  if(pagesResult[0].status!=='fulfilled')
    warnings.push('Keyword-to-page breakdown temporarily unavailable. Main keyword metrics are still valid.');
  const pageMap=new Map();
  for(const item of pagesResult[0].status==='fulfilled'?pagesResult[0].value:[]){
    const keyword=normaliseKeyword(item?.keys?.[0]);
    const path=pageOnSite(String(item?.keys?.[1]||''),client.domain);
    if(!keyword||!path)continue;
    if(!pageMap.has(keyword))pageMap.set(keyword,[]);
    const mapped=pageMap.get(keyword);
    if(mapped.length<5)mapped.push({path,...metric(item)});
  }
  const priorMap=new Map((previous.map(rowQuery).filter(Boolean)).map(row=>[row.norm,row]));
  const queries=current.map(rowQuery).filter(Boolean).map(row=>{
    const prior=priorMap.get(row.norm);
    return {...row,prior:prior?metric(prior):null,pages:pageMap.get(row.norm)||[]};
  });
  let overview=null;
  if(days===28){
    try{
      const [now,before]=await Promise.all([
        gscRows(token,property,start,end,[],1),
        gscRows(token,property,previousStart,previousEnd,[],1)
      ]);
      const best=queries.map(opportunity).filter(Boolean).sort((a,b)=>b.score-a.score)[0];
      overview={end,current:metric(now[0]),previous:metric(before[0]),focus:best?.query||''};
    }catch{warnings.push('Agency summary unavailable.');}
  }
  return {configured:true,overview,property,periodDays:days,period:{start,end},previousPeriod:{
    start:previousStart,end:previousEnd},queries,warnings,
    coverage:{returned:queries.length,maxRequested:MAX_KEYWORDS,
      possiblyTruncated:current.length>=MAX_KEYWORDS,notExhaustive:true,
      message:'Search Console supplies leading visible queries, omits anonymised searches, and does not provide every search term.'},
    fetchedAt:new Date().toISOString()};
}
function opportunity(query){
  const impressions=query.impressions,position=query.position,ctr=query.ctr;
  if(impressions<10||!position)return null;
  let type,reason;
  if(position>=5&&position<=20){
    type='Near-page-one';
    reason='Already receiving impressions around average positions 5–20. Review search intent, page content and internal links.';
  }else if(position<5&&impressions>=30&&ctr<.025){
    type='CTR review';
    reason='Prominent average visibility but a low observed click-through rate. Review title, description and SERP intent.';
  }else if(query.prior?.clicks>=8&&query.clicks<=query.prior.clicks*.65&&impressions>=15){
    type='Traffic decline';
    reason='Clicks have fallen between the two measured periods. Check changes in impressions and ranking before acting.';
  }else return null;
  const score=Math.min(100,Math.round(Math.log1p(impressions)*11+
    (position>=5&&position<=20?18:position<=5?10:0)+
    (type==='Traffic decline'?12:0)));
  return {type,reason,score,query:query.query,clicks:query.clicks,
    impressions,position,ctr,prior:query.prior,pages:query.pages.slice(0,2)};
}
function prepareReport(data,targets,snapshots){
  if(!data.configured)return {...data,targets:targets.map(t=>({...t,observation:'not-connected',performance:null})),history:[]};
  const byNorm=new Map(data.queries.map(query=>[query.norm,query]));
  const tracked=targets.map(t=>{
    const observed=byNorm.get(t.keyword_norm);
    const page=observed?.pages?.[0]?.path||null;
    return {...t,observation:observed?'observed':'not-observed',
      performance:observed||null,
      pageAlignment:!observed?'unknown':!t.target_path?'not-set':
        observed.pages.some(p=>p.path===t.target_path)?'matched':'not-in-sample',
      leadingPage:page};
  });
  const opportunities=data.queries.map(opportunity).filter(Boolean)
    .sort((a,b)=>b.score-a.score||b.impressions-a.impressions).slice(0,40);
  return {...data,targets:tracked,opportunities,history:snapshots};
}
async function historyFor(env,clientId){
  const cutoff=utcDate(75);
  return (await env.DB.prepare(
    'SELECT keyword_norm,snapshot_date,clicks,impressions,ctr,avg_position FROM seo_keyword_snapshots WHERE client_id=? AND period_days=28 AND snapshot_date>=? ORDER BY snapshot_date DESC LIMIT 2500'
  ).bind(clientId,cutoff).all()).results;
}
async function snapshotReport(env,clientId,report){
  if(!report.configured||report.periodDays!==28)return;
  const targets=await readTargets(env,clientId);
  const known=new Set(targets.map(t=>t.keyword_norm));
  const rows=report.queries.filter((row,index)=>index<65||known.has(row.norm)).slice(0,MAX_TARGETS+65);
  if(!rows.length)return;
  const day=utcDate(0);
  const operations=rows.map(row=>env.DB.prepare(
    'INSERT INTO seo_keyword_snapshots(client_id,keyword_norm,snapshot_date,period_days,clicks,impressions,ctr,avg_position) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(client_id,keyword_norm,snapshot_date,period_days) DO UPDATE SET clicks=excluded.clicks,impressions=excluded.impressions,ctr=excluded.ctr,avg_position=excluded.avg_position'
  ).bind(clientId,row.norm,day,28,row.clicks,row.impressions,row.ctr,row.position));
  await env.DB.batch(operations);
}
async function keywordReport(env,client,days,refresh=false){
  // The existing D1 cache accepts 28 and 90 only.
  if(days===7)return fetchFromGoogle(env,client,days);
  const cached=await env.DB.prepare(
    'SELECT payload,fetched_at,property FROM seo_keyword_cache WHERE client_id=? AND period_days=?'
  ).bind(client.id,days).first();
  let old=null;
  try{if(cached)old=JSON.parse(cached.payload);}catch{}
  if(old&&validProperty(cached.property,client.domain)&&
      (!client.gsc_property||client.gsc_property===cached.property)&&
      !refresh&&(days!==28||old.overview)&&Date.now()-Date.parse(cached.fetched_at)<CACHE_MS){
    return {...old,fromCache:true};
  }
  try{
    const fetched=await fetchFromGoogle(env,client,days,
      validProperty(cached?.property,client.domain)?cached.property:'');
    if(!fetched.configured)return fetched;
    await env.DB.prepare(
      'INSERT INTO seo_keyword_cache(client_id,period_days,property,payload,fetched_at) VALUES(?,?,?,?,?) ON CONFLICT(client_id,period_days) DO UPDATE SET property=excluded.property,payload=excluded.payload,fetched_at=excluded.fetched_at'
    ).bind(client.id,days,fetched.property,JSON.stringify(fetched),fetched.fetchedAt).run();
    if(days===28){
      // Optional historical persistence must not hide valid live Google data.
      try{await snapshotReport(env,client.id,fetched);}
      catch{console.error('SEO rolling snapshot write unavailable.');}
    }
    return {...fetched,fromCache:false};
  }catch(err){
    if(old&&validProperty(cached.property,client.domain)&&
        (!client.gsc_property||client.gsc_property===cached.property)&&
        Date.now()-Date.parse(cached.fetched_at)<7*86400000){
      return {...old,fromCache:true,stale:true,warnings:[
        ...(old.warnings||[]),'Google refresh failed; showing cached figures from '+cached.fetched_at+'.'
      ]};
    }
    throw err;
  }
}
function validateTarget(body,existing=null){
  const keyword=clean(body.keyword??existing?.keyword,180),norm=normaliseKeyword(keyword);
  if(norm.length<2||norm.length>160)return {error:'Enter a keyword of 2–160 characters.'};
  const intent=clean(body.intent??existing?.intent??'commercial',30);
  const priority=clean(body.priority??existing?.priority??'medium',20);
  const status=clean(body.status??existing?.status??'active',20);
  const targetPath=validTargetPath(body.target_path??existing?.target_path??'');
  if(!validIntent.has(intent)||!validPriority.has(priority)||!validStatus.has(status))
    return {error:'Choose a valid search intent, priority and status.'};
  if(targetPath===null)return {error:'Target page must be a relative URL path on this website (for example /website-design/).'};
  return {keyword,norm,intent,priority,status,targetPath,
    market:clean(body.market??existing?.market,90),notes:clean(body.notes??existing?.notes,900)};
}
async function targetWrite(request,env,client,existing){
  let body;try{
    if(!(request.headers.get('content-type')||'').startsWith('application/json'))throw Error();
    const raw=await request.text();
    if(raw.length>5000)throw Error();
    body=JSON.parse(raw);
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
  }catch{return json({error:'Send valid keyword settings as JSON.'},400);}
  const data=validateTarget(body,existing);
  if(data.error)return json({error:data.error},400);
  if(!existing){
    const count=await env.DB.prepare('SELECT COUNT(*) count FROM seo_target_keywords WHERE client_id=?')
      .bind(client.id).first();
    if(Number(count?.count)>=MAX_TARGETS)return json({error:'This website has reached the 120 tracked-keyword planning limit.'},409);
  }
  try{
    const id=existing?.id||crypto.randomUUID();
    if(existing){
      const updated=await env.DB.prepare(
        'UPDATE seo_target_keywords SET keyword=?,keyword_norm=?,intent=?,priority=?,target_path=?,market=?,notes=?,status=?,updated_at=datetime(\'now\') WHERE id=? AND client_id=?'
      ).bind(data.keyword,data.norm,data.intent,data.priority,data.targetPath,data.market,
        data.notes,data.status,id,client.id).run();
      if(!updated.meta?.changes)return json({error:'Keyword not found.'},404);
    }else{
      await env.DB.prepare(
        'INSERT INTO seo_target_keywords(id,client_id,keyword,keyword_norm,intent,priority,target_path,market,notes,status) VALUES(?,?,?,?,?,?,?,?,?,?)'
      ).bind(id,client.id,data.keyword,data.norm,data.intent,data.priority,data.targetPath,
        data.market,data.notes,data.status).run();
    }
    return json({id,keyword:data.keyword,message:existing?'Target keyword updated.':'Target keyword saved.'},existing?200:201);
  }catch(err){
    const message=String(err?.message||'');
    if(/UNIQUE|constraint/i.test(message))return json({error:'This website already tracks that exact keyword.'},409);
    throw err;
  }
}
export async function keywordStudioRoute(request,env,user,url){
  const path=url.pathname,method=request.method;
  if(path==='/api/seo/manager'&&method==='GET'){
    if(!user?.admin)return json({error:'Agency access required.'},403);
    return manager(env);
  }
  const valid=path==='/api/seo/keywords'||path==='/api/seo/targets'||
    /^\/api\/seo\/targets\/[a-f0-9-]{36}$/i.test(path);
  if(!valid)return null;
  if(!user?.admin)return json({error:'Keyword Studio is restricted to agency administrators.'},403);
  const client=await clientFor(env,clean(url.searchParams.get('client'),100));
  if(!client)return json({error:'Website not found.'},404);
  if(path==='/api/seo/keywords'&&method==='GET'){
    const days=Number(url.searchParams.get('days')||28);
    if(!WINDOW_OPTIONS.includes(days))return json({error:'Choose 7, 28 or 90 days.'},400);
    try{
      const [data,targets]=await Promise.all([
        keywordReport(env,client,days,url.searchParams.get('refresh')==='1'),
        readTargets(env,client.id)
      ]);
      // Load history after a fresh fetch so newly saved snapshots appear at once.
      const snapshots=await historyFor(env,client.id);
      return json({client_id:client.id,domain:client.domain,...prepareReport(data,targets,snapshots)});
    }catch(err){
      const message=String(err?.message||'');
      return json({error:message.startsWith('Google')||message.startsWith('Search Console')?
        message:'Keyword performance is temporarily unavailable.'},502);
    }
  }
  if(path==='/api/seo/targets'&&method==='POST')return targetWrite(request,env,client,null);
  const match=path.match(/^\/api\/seo\/targets\/([a-f0-9-]{36})$/i);
  if(match&&['PATCH','DELETE'].includes(method)){
    const existing=await env.DB.prepare(
      'SELECT * FROM seo_target_keywords WHERE id=? AND client_id=?'
    ).bind(match[1],client.id).first();
    if(!existing)return json({error:'Keyword not found for this website.'},404);
    if(method==='PATCH')return targetWrite(request,env,client,existing);
    await env.DB.prepare('DELETE FROM seo_target_keywords WHERE id=? AND client_id=?')
      .bind(match[1],client.id).run();
    return json({deleted:true});
  }
  return json({error:'Method not allowed.'},405);
}

// Four sites per half hour. The existing trigger runs 48 times per UTC day.
export async function captureKeywordSnapshots(env,time=Date.now()){
  if(!env.DB||!env.GSC_SERVICE_ACCOUNT_JSON)return;
  const slot=Math.floor(time/1800000)%48;
  const {results}=await env.DB.prepare(
    'SELECT id,name,domain,gsc_property FROM clients WHERE active=1 AND domain NOT LIKE \'pending:%\' ORDER BY id LIMIT 4 OFFSET ?'
  ).bind(slot*4).all();
  for(const client of results){
    try{await keywordReport(env,client,28,true);}
    catch{console.error('Daily SEO snapshot unavailable for one authorised website.');}
  }
}

// Only return summary figures, never query lists or credentials across sites.
async function manager(env){
  const {results}=await env.DB.prepare(`
    SELECT c.id,c.domain,c.gsc_property,k.property,k.fetched_at,
      CASE WHEN json_valid(k.payload) THEN json_extract(k.payload,'$.overview') END AS overview
    FROM clients c LEFT JOIN seo_keyword_cache k ON k.client_id=c.id AND k.period_days=28
    WHERE c.active=1 ORDER BY c.name`).all();
  return json({sites:results.map(r=>{
    if(!r.overview||!validProperty(r.property,r.domain)||
      (r.gsc_property&&r.gsc_property!==r.property))return {id:r.id};
    return {id:r.id,updated:r.fetched_at,...JSON.parse(r.overview)};
  })});
}
