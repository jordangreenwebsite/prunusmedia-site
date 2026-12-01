/**
 * Prunus Media portal: measured Google Analytics 4 Data API reports.
 * Agency-only and per-website. No user-level analytics or client cross-access.
 * Reuses the existing protected GSC service account with a separate read-only scope.
 */
import { gscToken } from './gsc.js';

const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{
  status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff'}
});
export const validGa4Property=value=>/^[1-9][0-9]{5,14}$/.test(String(value||'').trim());

function metric(row,index){
  return Math.max(0,Math.round(Number(row?.metricValues?.[index]?.value)||0));
}
function total(response){
  const first=response?.rows?.[0];
  return {users:metric(first,0),sessions:metric(first,1),
    pageViews:metric(first,2),keyEvents:metric(first,3)};
}
function utcDate(daysBack){
  return new Date(Date.now()-daysBack*86400000).toISOString().slice(0,10);
}
async function report(token,property,dates,dimensions=[],metrics=['activeUsers','sessions','screenPageViews','keyEvents']){
  const res=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{
    method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({dateRanges:[dates],dimensions:dimensions.map(name=>({name})),
      metrics:metrics.map(name=>({name})),limit:50})
  });
  if(!res.ok){
    if(res.status===403)throw Error('Google Analytics access denied. Enable the Google Analytics Data API for Prunus SEO Audit and confirm service-account Viewer access to this property.');
    if(res.status===404)throw Error('Google Analytics property not found. Check the numeric GA4 property ID.');
    if(res.status===429)throw Error('Google Analytics API quota reached. Try again later.');
    throw Error('Google Analytics request failed ('+res.status+').');
  }
  return res.json();
}
export async function getGa4Metrics(env,client){
  const property=String(client?.ga4_property||'').trim();
  if(!property)return {configured:false,reason:'Add the numeric GA4 property ID in this website’s client settings.'};
  if(!validGa4Property(property))return {configured:false,reason:'GA4 property ID must be numeric (not a G- measurement ID).'};
  if(!env.GSC_SERVICE_ACCOUNT_JSON)return {configured:false,reason:'Add PRUNUS_GSC_SERVICE_ACCOUNT_JSON to GitHub portal-production environment secrets.'};
  const token=await gscToken(env,'https://www.googleapis.com/auth/analytics.readonly');
  const currentDates={startDate:'28daysAgo',endDate:'yesterday'};
  const previousDates={startDate:'56daysAgo',endDate:'29daysAgo'};
  const [current,previous,channels]=await Promise.all([
    report(token,property,currentDates),
    report(token,property,previousDates),
    report(token,property,currentDates,['sessionDefaultChannelGroup'],['sessions'])
  ]);
  return {
    configured:true,property,
    period:{start:utcDate(28),end:utcDate(1)},
    previousPeriod:{start:utcDate(56),end:utcDate(29)},
    current:total(current),previous:total(previous),
    channels:(channels.rows||[]).slice(0,20).map(row=>({
      channel:String(row.dimensionValues?.[0]?.value||'Unassigned').slice(0,85),
      sessions:metric(row,0)
    }))
  };
}
export async function ga4Route(request,env,user,url){
  if(url.pathname!=='/api/ga4'||request.method!=='GET')return null;
  if(!user?.admin)return json({error:'Analytics is an agency-only view.'},403);
  const clientId=String(url.searchParams.get('client')||'').trim().slice(0,100);
  if(!/^[a-f0-9-]{36}$/i.test(clientId))return json({error:'Not found.'},404);
  const client=await env.DB.prepare(
    'SELECT id,name,domain,ga4_property FROM clients WHERE id=? AND active=1'
  ).bind(clientId).first();
  if(!client)return json({error:'Not found.'},404);
  try{return json({client_id:client.id,...await getGa4Metrics(env,client)});}
  catch(err){
    const message=String(err?.message||'');
    return json({error:message.startsWith('Google')?message:'Unable to load Google Analytics data.'},502);
  }
}
