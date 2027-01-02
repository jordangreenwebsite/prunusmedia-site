// Google Search Console read-only integration. No OAuth browser flow, no client
// passwords and no shared credentials with Prunus Certificates.
// Google Cloud service account must be invited as a Search Console property user.
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}
});
const clean=(value,max=200)=>String(value??'').trim().slice(0,max);

export function validProperty(property,registeredDomain){
  const value=clean(property,250),domain=clean(registeredDomain,250).toLowerCase().replace(/^www\./,'');
  if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)||domain.includes('..'))return false;
  if(value.startsWith('sc-domain:')){
    const host=value.slice('sc-domain:'.length).toLowerCase();
    return host===domain||host==='www.'+domain;
  }
  try{
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return false;
    const host=url.hostname.toLowerCase();
    return (host===domain||host==='www.'+domain) && url.pathname==='/';
  }catch{return false;}
}
export async function allowedClient(env,user,clientId){
  if(!user||!clientId)return null;
  const row=await env.DB.prepare(
    'SELECT c.id,c.domain,c.name,c.gsc_property,c.brand,c.industry,c.service_area,c.voice_notes FROM clients c WHERE c.id=? AND c.active=1'
  ).bind(clientId).first();
  if(!row)return null;
  if(user.admin)return row;
  const membership=await env.DB.prepare(
    'SELECT 1 FROM client_members WHERE client_id=? AND email=? AND active=1'
  ).bind(clientId,user.email).first();
  return membership?row:null;
}
const encode64url=bytes=>{
  let s='';for(const x of bytes)s+=String.fromCharCode(x);
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
};
const as64=value=>encode64url(new TextEncoder().encode(value));
function serviceCredentials(env){
  const raw=clean(env.GSC_SERVICE_ACCOUNT_JSON,12000);
  if(!raw)return null;
  let parsed;
  try{parsed=JSON.parse(raw);}catch{throw Error('Invalid GSC service-account configuration');}
  if(parsed.type!=='service_account'||!/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(parsed.client_email)||!parsed.private_key?.includes('BEGIN PRIVATE KEY')) {
    throw Error('Invalid GSC service-account configuration');
  }
  return parsed;
}
export async function gscToken(env,scope='https://www.googleapis.com/auth/webmasters.readonly'){
  if(!['https://www.googleapis.com/auth/webmasters.readonly','https://www.googleapis.com/auth/analytics.readonly'].includes(scope))
    throw Error('Unsupported Google read-only permission.');
  const creds=serviceCredentials(env);
  if(!creds)return null;
  const now=Math.floor(Date.now()/1000);
  const head=as64(JSON.stringify({alg:'RS256',typ:'JWT',kid:creds.private_key_id||undefined}));
  const claims=as64(JSON.stringify({
    iss:creds.client_email,scope,
    aud:'https://oauth2.googleapis.com/token',iat:now-20,exp:now+3400
  }));
  const keyBytes=Uint8Array.from(atob(creds.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('pkcs8',keyBytes,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const signed=await crypto.subtle.sign({name:'RSASSA-PKCS1-v1_5'},key,new TextEncoder().encode(head+'.'+claims));
  const assertion=head+'.'+claims+'.'+encode64url(new Uint8Array(signed));
  const res=await fetch('https://oauth2.googleapis.com/token',{
    method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})
  });
  if(!res.ok)throw Error('Google credential exchange failed ('+res.status+').');
  const body=await res.json();
  if(!body.access_token)throw Error('Google did not provide an access token.');
  return body.access_token;
}
function utcDate(daysBack){
  const d=new Date(Date.now()-daysBack*86400000);
  return d.toISOString().slice(0,10);
}
export async function querySearchConsole(accessToken,property,startDate,endDate,dimensions=[],limit=1,domainFilter=null,scope=null){
  const url='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query';
  const result=await fetch(url,{
    method:'POST',
    headers:{authorization:'Bearer '+accessToken,'content-type':'application/json'},
    body:JSON.stringify({startDate,endDate,dimensions,rowLimit:limit,type:'web',dataState:'final',
      ...(scope==='generativeAi'?{scope}:{}),
      ...(domainFilter?{dimensionFilterGroups:[{filters:[{dimension:'page',operator:'includingRegex',expression:domainFilter}]}]}:{})})
  });
  if(!result.ok){
    if(result.status===403||result.status===404)throw Error('Search Console property not shared with the portal service account.');
    throw Error('Search Console request failed ('+result.status+').');
  }
  return result.json();
}
function summary(row){
  return {clicks:Math.round(Number(row?.clicks)||0),impressions:Math.round(Number(row?.impressions)||0),
    ctr:Number((Number(row?.ctr)||0).toFixed(4)),position:Number((Number(row?.position)||0).toFixed(1))};
}
// Match only properties that Google reports this service account can access,
// and only properties belonging to the selected website's exact domain.
// Never treat the service account's access to another client as authorisation.
export async function discoverGscProperty(token,domain){
  const result=await fetch('https://www.googleapis.com/webmasters/v3/sites',{
    headers:{authorization:'Bearer '+token}
  });
  if(!result.ok){
    if(result.status===403)throw Error('Search Console property discovery was denied by Google.');
    throw Error('Search Console property discovery failed ('+result.status+').');
  }
  const body=await result.json();
  const matches=(body.siteEntry||[])
    .filter(entry=>entry.permissionLevel!=='siteUnverifiedUser'&&validProperty(entry.siteUrl,domain))
    .map(entry=>String(entry.siteUrl));
  const normalised=String(domain||'').toLowerCase().replace(/^www\./,'');
  const domainProperty='sc-domain:'+normalised;
  if(matches.includes(domainProperty))return domainProperty;
  const exact='https://'+normalised+'/';
  if(matches.includes(exact))return exact;
  const unique=[...new Set(matches)];
  return unique.length===1?unique[0]:'';
}
function pageResult(row,domain){
  const original=String(row?.keys?.[0]||'');
  try{
    const url=new URL(original);
    const host=url.hostname.toLowerCase();
    const canonical=String(domain||'').toLowerCase().replace(/^www\./,'');
    if(url.protocol!=='https:'||!(host===canonical||host==='www.'+canonical))return null;
    return {url:url.origin+url.pathname,path:url.pathname.slice(0,220),...summary(row)};
  }catch{return null;}
}
export async function getGscMetrics(env,client,days=28,options={}){
  if(String(client.domain||'').startsWith('pending:'))return {configured:false,reason:'Add a website domain first.'};
  const host=String(client.domain||'').toLowerCase().replace(/^www\./,'');
  const domainFilter=options.exactHost?'(?i)^https://(?:www\\.)?'+host.replaceAll('.','\\.')+'(?:/|$)':null;
  if(!env.GSC_SERVICE_ACCOUNT_JSON)return {configured:false,reason:'Connect the separate Google Search Console service account in GitHub secrets.'};
  if(client?.gsc_property&&!validProperty(client.gsc_property,client.domain))
    return {configured:false,reason:'The Search Console property does not match this client website.'};
  const accessToken=await gscToken(env);
  const autoDetected=!client?.gsc_property;
  const property=client.gsc_property||await discoverGscProperty(accessToken,client.domain);
  if(!property)return {configured:false,reason:'No accessible Search Console property was found for this website. Add the exact property in Business settings, or share it with the Prunus service account.'};
  const from=options.period?.start||utcDate(days+2),to=options.period?.end||utcDate(3),prevFrom=options.previousPeriod?.start||utcDate(days*2+2),prevTo=options.previousPeriod?.end||utcDate(days+3);
  const [current,previous,queries]=await Promise.all([
    querySearchConsole(accessToken,property,from,to,[],1,domainFilter),
    querySearchConsole(accessToken,property,prevFrom,prevTo,[],1,domainFilter),
    querySearchConsole(accessToken,property,from,to,['query'],25,domainFilter)
  ]);
  const [pagesResult,dailyResult]=await Promise.allSettled([
    querySearchConsole(accessToken,property,from,to,['page'],100,domainFilter),
    querySearchConsole(accessToken,property,from,to,['date'],days,domainFilter)
  ]);
  const queryRows=(queries.rows||[]).slice(0,25).map(r=>({query:clean(r.keys?.[0],180),...summary(r)}));
  const opportunityQueries=queryRows.filter(r=>r.impressions>=10&&r.position>=5&&r.position<=20)
    .sort((a,b)=>b.impressions-a.impressions).slice(0,6);
  const warnings=[];
  if(pagesResult.status!=='fulfilled')warnings.push('Search landing-page breakdown is temporarily unavailable.');
  if(dailyResult.status!=='fulfilled')warnings.push('Daily Search Console trend is temporarily unavailable.');
  return {configured:true,property,autoDetected,period:{start:from,end:to},
    previousPeriod:{start:prevFrom,end:prevTo},
    current:summary(current.rows?.[0]),previous:summary(previous.rows?.[0]),
    queries:queryRows,opportunityQueries,
    pages:pagesResult.status==='fulfilled'
      ?(pagesResult.value.rows||[]).map(row=>pageResult(row,client.domain)).filter(Boolean).slice(0,100)
      :[],
    daily:dailyResult.status==='fulfilled'
      ?(dailyResult.value.rows||[])
          .filter(row=>/^\d{4}-\d{2}-\d{2}$/.test(String(row?.keys?.[0]||'')))
          .slice(0,days).map(row=>({date:row.keys[0],...summary(row)}))
      :[],
    warnings};
}
export async function gscRoute(request,env,user,url){
  if(url.pathname!=='/api/seo'||request.method!=='GET')return null;
  if(!user.admin)return json({error:'Search Console is an agency-only view.'},403);
  const days=Number(url.searchParams.get('days')??28);
  if(![7,28,90].includes(days))return json({error:'Choose 7, 28 or 90 days.'},400);
  const clientId=clean(url.searchParams.get('client'),100);
  const client=await allowedClient(env,user,clientId);
  if(!client)return json({error:'Not found.'},404);
  try{
    return json({client_id:client.id,...await getGscMetrics(env,client,days)});
  }catch(err){
    const message=clean(err.message,180);
    return json({error:message.startsWith('Search Console')||message.startsWith('Google')?message:'Unable to load Search Console data.'},502);
  }
}
