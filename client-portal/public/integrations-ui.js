'use strict';
// Portal integration UI. Every value comes from authenticated, tenant-scoped APIs.
let seoRequest=0;
const number=(v)=>Number(v||0).toLocaleString('en-GB');
function measure(parent,label,value,footnote){
  const card=add(parent,'div',null,'seo-measure');
  add(card,'span',label,'seo-measure-label');
  add(card,'strong',value,'seo-measure-number');
  if(footnote)add(card,'small',footnote);
}
function seoDelta(current,previous){
  if(!previous)return current?'No previous baseline yet':'No recorded activity in either period';
  const pct=(current-previous)/previous*100;
  return (pct>0?'+':'')+pct.toFixed(1)+'% from previous period';
}
function seoPercent(fraction){return (100*Number(fraction||0)).toFixed(1)+'%';}
function seoDuration(seconds){
  const s=Math.max(0,Math.round(Number(seconds||0)));
  return s<60?s+'s':Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s';
}
function seoRow(parent,values){
  const row=add(parent,'tr');
  for(const value of values)add(row,'td',String(value));
  return row;
}
function seoEmptyRow(parent,message,columnCount){
  const row=add(parent,'tr');
  const cell=add(row,'td',message);
  cell.colSpan=columnCount;
}
function seoBarChart(node,values,dateKey,countKey,description){
  node.replaceChildren();
  const valuesInOrder=(values||[]).slice().sort((a,b)=>String(a[dateKey]).localeCompare(String(b[dateKey])));
  const points=valuesInOrder.filter(d=>Number.isFinite(Number(d[countKey]))).slice(-90);
  if(!points.length){
    node.setAttribute('aria-label','No '+description.toLowerCase()+' recorded for this period.');
    add(node,'p','There is not enough dated data to draw a trend yet.','subtle');
    return;
  }
  const sum=points.reduce((acc,p)=>acc+Number(p[countKey]),0);
  node.setAttribute('aria-label',description+': '+points.length+' reported days, '+number(sum)+' total.');
  const max=Math.max(1,...points.map(p=>Number(p[countKey])));
  const bars=add(node,'div',null,'seo-chart-bars');
  for(const point of points){
    const wrap=add(bars,'div',null,'seo-chart-col');
    const date=String(point[dateKey]);
    const amount=Number(point[countKey]);
    const bar=add(wrap,'div',null,'seo-chart-bar');
    bar.style.height=Math.max(3,amount/max*100)+'%';
    bar.title=date+': '+number(amount);
    bar.setAttribute('aria-hidden','true');
  }
  const axis=add(node,'div',null,'seo-chart-labels');
  add(axis,'span',String(points[0][dateKey]));
  add(axis,'span',String(points[points.length-1][dateKey]));
}
async function loadSeoInsights(){
  const target=$('seo-status'),grid=$('seo-metrics');
  const requestId=++seoRequest;
  grid.replaceChildren();
  $('seo-measurements').hidden=true;
  target.classList.remove('error');
  if(!state.clientId){target.textContent='Select a website to see measured search performance.';return;}
  target.textContent='Checking Search Console…';
  try{
    const data=await api('/api/seo?client='+encodeURIComponent(state.clientId)+'&days='+seoDays());
    if(requestId!==seoRequest)return;
    if(!data.configured){
      target.textContent=data.reason||'Search Console is not connected for this website.';
      return;
    }
    target.textContent='';
    $('seo-measurements').hidden=false;
    $('seo-period').textContent=data.period.start+' to '+data.period.end+
      ' · Finalised Search Console data · Comparison with preceding '+seoDays()+' days';
    $('seo-source-note').textContent=(data.autoDetected?'Automatically matched shared property: ':'Search Console property: ')+data.property;
    const gscWarning=$('seo-partial-warning');
    gscWarning.hidden=!data.warnings?.length;
    gscWarning.textContent=(data.warnings||[]).join(' ');
    measure(grid,'Search clicks',number(data.current.clicks),seoDelta(data.current.clicks,data.previous.clicks));
    measure(grid,'Search impressions',number(data.current.impressions),seoDelta(data.current.impressions,data.previous.impressions));
    measure(grid,'Average CTR',seoPercent(data.current.ctr),'Share of impressions generating Google clicks');
    measure(grid,'Average position',data.current.position?data.current.position.toFixed(1):'—','Average across search impressions, not a fixed keyword ranking');
    seoChanges(grid,data);
    const opportunities=$('seo-opportunities');
    opportunities.replaceChildren();
    if(data.current.clicks<data.previous.clicks)
      add(opportunities,'p','Clicks fell by '+number(data.previous.clicks-data.current.clicks)+'. Review the Pages report for high-visibility pages with few clicks.');
    for(const item of (data.opportunityQueries||[]).slice(0,3)){
      const card=add(opportunities,'div',null,'seo-opportunity-item');
      add(card,'strong',(item.clicks?'Review page content for “':'Check the title and description for “')+item.query+'”');
      add(card,'span',number(item.impressions)+' impressions · '+number(item.clicks)+
        ' clicks · Avg. position '+item.position.toFixed(1),'subtle');
    }
    if(!data.opportunityQueries?.length&&!opportunities.children.length){
      add(opportunities,'p','No qualifying opportunities yet. We will surface search terms once Google has enough impressions and position data.','subtle');
    }
    seoBarChart($('seo-trend'),data.daily,'date','clicks','Google Search clicks');
    const pages=data.pages||[];
    $('seo-page-order').onchange=()=>renderSearchPages(pages);
    renderSearchPages(pages);
  }catch(err){
    if(requestId!==seoRequest)return;
    target.textContent='Search Console unavailable: '+err.message;
    target.classList.add('error');
  }
}


// Independent GA4 panel; an unconnected Search Console property must not
// prevent measured website engagement from loading, and vice versa.
let ga4Request=0;
async function loadGa4Insights(){
  const target=$('ga4-status'),grid=$('ga4-metrics'),rows=$('ga4-channel-rows');
  const requestId=++ga4Request;
  grid.replaceChildren();rows.replaceChildren();
  $('ga4-measurements').hidden=true;
  target.classList.remove('error');
  if(!state.clientId){target.textContent='Select a website to view its Analytics report.';return;}
  target.textContent='Checking Google Analytics…';
  try{
    const data=await api('/api/ga4?client='+encodeURIComponent(state.clientId)+'&days='+seoDays());
    if(requestId!==ga4Request)return;
    if(!data.configured){
      target.textContent=data.reason||'Google Analytics is not connected for this website.';
      return;
    }
    target.textContent='';
    $('ga4-measurements').hidden=false;
    $('ga4-period').textContent=data.period.start+' to '+data.period.end+
      ' · Analytics · Compared with the previous '+seoDays()+' days';
    const organicSessions=(data.channels||[]).filter(item=>item.channel==='Organic Search')
      .reduce((sum,item)=>sum+Number(item.sessions||0),0);
    measure(grid,'Active users',number(data.current.users),seoDelta(data.current.users,data.previous.users));
    measure(grid,'Sessions',number(data.current.sessions),seoDelta(data.current.sessions,data.previous.sessions));
    measure(grid,'Organic Search sessions',number(organicSessions),'Search-engine visits, not Search Console clicks');
    measure(grid,'Page views',number(data.current.pageViews),seoDelta(data.current.pageViews,data.previous.pageViews));
    measure(grid,'Engagement rate',seoPercent(data.current.engagementRate),
      'Share of sessions Google considers engaged');
    measure(grid,'Avg. session duration',seoDuration(data.current.avgSessionSeconds),'Time per recorded session');
    measure(grid,'Key events',number(data.current.keyEvents),'Events marked as key events in this GA4 property');
    const notes=[];
    if(data.current.sessions<10)notes.push('Early data: fewer than ten sessions. Trends are not yet reliable.');
    if(!data.current.keyEvents)notes.push('No key events recorded. Successful enquiry submissions should be tracked as leads before judging conversion performance.');
    $('ga4-action-note').textContent=notes.join(' ');
    const ga4Warning=$('ga4-partial-warning');
    ga4Warning.hidden=!data.warnings?.length;
    ga4Warning.textContent=(data.warnings||[]).join(' ');
    seoBarChart($('ga4-trend'),data.dailySessions,'day','sessions','Website sessions');
    for(const item of data.channels||[])seoRow(rows,[item.channel,number(item.sessions),number(item.keyEvents)]);
    if(!data.channels?.length)seoEmptyRow(rows,'No recorded sessions for this reporting period.',3);
    const pages=$('ga4-page-rows');
    pages.replaceChildren();
    for(const item of data.landingPages||[]){
      seoRow(pages,[item.path,number(item.sessions),seoPercent(item.engagementRate),number(item.keyEvents)]);
    }
    if(!data.landingPages?.length)seoEmptyRow(pages,'Not enough recorded landing-page data for this period.',4);
  }catch(err){
    if(requestId!==ga4Request)return;
    target.textContent='Google Analytics unavailable: '+err.message;
    target.classList.add('error');
  }
}



// A reviewed PR is only available for the current live Prunus Media website.
// No client website repository integration or automatic publication is implied.
function renderGitHubPrControl(box,post){
  if(!state.session?.admin)return;
  const client=state.dashboard?.client;
  if(!client||!['prunusmedia.com','www.prunusmedia.com'].includes(String(client.domain).toLowerCase()))return;
  if(editorialData.config?.brand!=='prunus')return;
  if(post.github_pr_url){
    const link=add(box,'a','Review GitHub draft PR #'+post.github_pr_number,'pr-review-link');
    link.href=post.github_pr_url;link.target='_blank';link.rel='noopener noreferrer';
    return;
  }
  if(!['approved','scheduled'].includes(post.status))return;
  const controls=add(box,'div',null,'pr-create-controls');
  add(controls,'p','Prunus site only. Prepares a private review pull request with draft: true; never publishes.','subtle');
  const button=add(controls,'button','Prepare GitHub draft PR','secondary');
  button.type='button';
  const message=add(controls,'p','','message');
  button.addEventListener('click',async()=>{
    if(!confirm('Create a draft review PR in jordangreenwebsite/prunusmedia-site? No website page will be published automatically.'))return;
    button.disabled=true;message.classList.remove('error');
    try{
      const r=await jsonPost('/api/admin/editorial/'+post.id+'/create-pr',{});
      const link=add(controls,'a','Open review PR #'+r.number,'pr-review-link');
      link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';
      message.textContent='Draft PR created. Review and approve it separately in GitHub.';
      button.hidden=true;
    }catch(err){message.textContent=err.message;message.classList.add('error');}
    finally{button.disabled=false;}
  });
}

function renderSearchPages(pages){
    const key=$('seo-page-order').value;
    pages.sort((a,b)=>key==='low'?a.clicks-b.clicks||b.impressions-a.impressions:b[key]-a[key]);
    const pageRows=$('seo-page-rows');
    pageRows.replaceChildren();
    for(const item of pages){
      const row=add(pageRows,'tr'),cell=add(row,'td');
      const link=add(cell,'a',item.path||'/');
      link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
      add(row,'td',number(item.clicks));
      add(row,'td',number(item.impressions));
      add(row,'td',seoPercent(item.ctr));
      add(row,'td',item.position.toFixed(1));
    }
    if(!pages.length)seoEmptyRow(pageRows,'No Google Search page data reported for this period.',5);
}
