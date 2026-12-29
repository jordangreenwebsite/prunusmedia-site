'use strict';
let performanceGeneration=0;
let performanceLoaded='';
function clearClientPerformance(){
  performanceGeneration++;
  performanceLoaded='';
  const root=$('performance-results');
  if(root)root.replaceChildren();
  const message=$('performance-status');
  if(message)message.textContent='';
}
function performanceNum(value){return Number.isFinite(value)?new Intl.NumberFormat('en-GB').format(value):'—';}
function performancePeriod(period){return period?.start&&period?.end?period.start+' to '+period.end:'';}
function performanceCards(parent,stats){
  const grid=add(parent,'div',null,'portal-stat-grid');
  for(const [label,value,description] of stats)stat(grid,label,value,description);
}
function performanceChange(current,previous){
  if(!Number.isFinite(current)||!Number.isFinite(previous))return 'Previous period unavailable';
  if(!previous)return 'Previous period: '+performanceNum(previous);
  const change=Math.round((current-previous)/previous*100);
  return (change>0?'+':'')+change+'% vs previous period';
}
function performancePanel(parent,title,initial){
  const panel=add(parent,'section',null,'panel performance-panel');
  add(panel,'h2',title);
  if(initial)add(panel,'p',initial,'subtle');
  return panel;
}
function performanceTable(parent,title,headers,rows,empty){
  add(parent,'h3',title);
  if(!rows.length){add(parent,'p',empty,'subtle');return;}
  const table=add(add(parent,'div',null,'performance-table-wrap'),'table',null,'performance-table');
  const head=add(add(table,'thead'),'tr');
  headers.forEach(label=>{const th=add(head,'th',label);th.scope='col';});
  const body=add(table,'tbody');
  for(const row of rows){const tr=add(body,'tr');row.forEach(v=>add(tr,'td',v));}
}
function performanceTrend(parent,title,rows,field,dateField){
  add(parent,'h3',title);
  if(!rows.length){add(parent,'p','No recorded daily data for this period.','subtle');return;}
  const chart=add(parent,'div',null,'performance-trend');
  chart.setAttribute('role','img');
  chart.setAttribute('aria-label',title+': '+rows.map(r=>r[dateField]+' '+r[field]).join(', '));
  const sorted=[...rows].sort((a,b)=>a[dateField].localeCompare(b[dateField])),max=Math.max(1,...sorted.map(r=>r[field]));
  // Native meter avoids inline CSS (blocked by the portal's content security policy).
  for(const row of sorted){
    const bar=add(chart,'meter',null,'performance-meter');
    bar.min=0;bar.max=max;bar.value=row[field];bar.title=row[dateField]+': '+row[field];
    bar.setAttribute('aria-label',bar.title);
  }
  add(parent,'p',sorted[0][dateField]+' to '+sorted.at(-1)[dateField]+' · highest day '+performanceNum(max===1&&sorted.every(r=>!r[field])?0:max),'subtle');
}
function renderClientPerformance(data){
  const root=$('performance-results');root.replaceChildren();
  const g=data.analytics,s=data.search;
  const a=performancePanel(root,'Website visitors','Google Analytics · '+(g.status==='ready'?performancePeriod(g.period):'measured website activity'));
  if(g.status==='ready'){
    const c=g.current,p=g.previous;
    performanceCards(a,[['Active visitors',performanceNum(c.users),performanceChange(c.users,p.users)],
      ['Visits (sessions)',performanceNum(c.sessions),performanceChange(c.sessions,p.sessions)],
      ['Page views',performanceNum(c.pageViews),performanceChange(c.pageViews,p.pageViews)],
      ['Engaged visits',Math.round(c.engagementRate*100)+'%','Share of visits that were engaged']]);
    performanceTable(a,'Where visitors came from',['Traffic source','Visits'],g.channels.map(r=>[r.channel,performanceNum(r.sessions)]),'No recorded visits yet.');
    add(a,'p','Direct includes typed addresses, bookmarks and visits without an identifiable source. Analytics measures visitors after consent; it is not a server request count.','subtle');
    performanceTrend(a,'Daily website visits',g.dailySessions.map(r=>({...r,day:r.day.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')})),'sessions','day');
    performanceTable(a,'Top entry pages',['Page','Visits'],g.landingPages.map(r=>[r.path,performanceNum(r.sessions)]),'No recorded entry pages yet.');
    for(const warning of g.warnings||[])add(a,'p',warning,'subtle');
  }else add(a,'p',g.status==='not_connected'?'Analytics is not connected yet.':'Analytics is temporarily unavailable. Please check again later.','subtle');
  const search=performancePanel(root,'Google search visibility','Google Search Console · '+(s.status==='ready'?performancePeriod(s.period):'Google search results'));
  if(s.status==='ready'){
    const c=s.current,p=s.previous;
    performanceCards(search,[['Search clicks',performanceNum(c.clicks),performanceChange(c.clicks,p.clicks)],
      ['Search appearances',performanceNum(c.impressions),performanceChange(c.impressions,p.impressions)],
      ['Click-through rate',(c.ctr*100).toFixed(1)+'%','Clicks divided by appearances'],
      ['Average Google position',c.impressions?c.position.toFixed(1):'—','Average, not a fixed ranking']]);
    performanceTrend(search,'Daily Google search clicks',s.daily,'clicks','date');
    performanceTable(search,'Search terms people used',['Search term','Clicks','Appearances','Avg. position'],s.queries.map(r=>[r.query,performanceNum(r.clicks),performanceNum(r.impressions),r.impressions?r.position.toFixed(1):'—']),'Google has not returned any visible search terms for this period.');
    add(search,'p','Search Console reports Google search only, typically with a delay. It does not include direct visits or every possible search term.','subtle');
    for(const warning of s.warnings||[])add(search,'p',warning,'subtle');
  }else add(search,'p',s.status==='not_connected'?'Search Console is not connected yet.':'Search Console is temporarily unavailable. Please check again later.','subtle');
  const enquiries=performancePanel(root,'Enquiries from your website',performancePeriod(data.enquiries.period));
  performanceCards(enquiries,[['Recorded enquiries',performanceNum(data.enquiries.count),'Non-spam enquiries in the portal']]);
  add(enquiries,'p','Only enquiries received by connected portal forms are included; phone calls and other enquiries may not be counted.','subtle');
}
async function loadClientPerformance(force=false){
  const session=state.session,client=state.clientId;
  if(!session||!client||portalView()!=='performance')return;
  const days=$('performance-days').value,key=client+':'+days;
  if(!force&&performanceLoaded===key)return;
  clearClientPerformance();
  const request=performanceGeneration;
  performanceLoaded=key;
  const valid=()=>request===performanceGeneration&&state.session===session&&state.clientId===client&&portalView()==='performance';
  $('performance-status').textContent='Loading your website’s reports…';
  try{
    const report=await api('/api/client-performance?client='+encodeURIComponent(client)+'&days='+encodeURIComponent(days));
    if(!valid()||report.client_id!==client)return;
    renderClientPerformance(report);
    $('performance-status').textContent='Last checked '+date(report.fetchedAt)+'. Reporting periods are shown separately below.';
  }catch{
    if(!valid())return;
    performanceLoaded='';
    $('performance-status').textContent='We couldn’t load your report just now. Please try again.';
  }
}
$('performance-days').addEventListener('change',()=>void loadClientPerformance(true));
$('performance-retry').addEventListener('click',()=>void loadClientPerformance(true));
