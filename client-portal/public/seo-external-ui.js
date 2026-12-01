'use strict';
// Optional paid SEO intelligence. All content is text-only DOM; API credentials
// never enter browser state and only the authorised agency can use this view.
let dfsData=null,dfsRequest=0;
const dfsEl=id=>document.getElementById('seo-dfs-'+id);
const dfsDollars=cents=>'
const dfsMoney=usd=>'$'+Number(usd||0).toFixed(4);
const dfsNumber=v=>v===null||v===undefined?'Not available':Number(v).toLocaleString('en-GB');
const dfsUrl=value=>{
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}
  catch{return null;}
};
function dfsState(message,error=false){
  const el=dfsEl('status');
  el.textContent=message;el.classList.toggle('error',error);
}
function dfsReportTable(parent,headers,rows){
  const scroll=add(parent,'div',null,'seo-table-wrap');
  const table=add(scroll,'table',null,'seo-query-table');
  const head=add(table,'thead');const hrow=add(head,'tr');
  for(const key of headers)add(hrow,'th',key);
  const body=add(table,'tbody');
  for(const row of rows){
    const tr=add(body,'tr');
    for(const value of row)add(tr,'td',value??'—');
  }
  if(!rows.length){
    const tr=add(body,'tr');const td=add(tr,'td','This source did not return matching records.','subtle');
    td.colSpan=headers.length;
  }
}
function dfsItemLink(parent,label,url){
  const verified=dfsUrl(url);
  if(!verified){add(parent,'span',label);return;}
  const a=add(parent,'a',label);
  a.href=verified;a.target='_blank';a.rel='noopener noreferrer';
}
function dfsReportCard(parent,report){
  const card=add(parent,'article',null,'seo-dfs-result');
  const meta=add(card,'div',null,'seo-dfs-result-head');
  const titles={overview:'Keyword demand and difficulty',suggestions:'Keyword ideas',
    serp:'Google organic top 10',competitor:'Competitor ranked keywords',backlinks:'Backlinks profile'};
  add(meta,'h4',titles[report.kind]||report.kind);
  add(meta,'span',report.observedAt?.slice(0,16).replace('T',' ')+' UTC · '+report.location+
    (report.kind==='serp'?' · '+report.device:'')+' · API cost '+dfsMoney(report.costUsd),'subtle');
  add(card,'p','Lookup: '+report.lookup,'seo-dfs-report-lookup');
  const result=report.result||{};
  if(['overview','suggestions'].includes(report.kind)){
    dfsReportTable(card,['Keyword','Est. monthly searches','Provider difficulty /100','CPC (provider currency)','Search intent'],
      (result.items||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),
        dfsNumber(x.keywordDifficulty),x.cpc===null?'—':Number(x.cpc).toFixed(2),x.intent||'—']));
    add(card,'p','Provider estimates for the selected market. Paid-ad competition is not the same as organic keyword difficulty.','subtle');
  }else if(report.kind==='serp'){
    add(card,'strong',result.ownPosition
      ?('Your site appears at organic position '+result.ownPosition+' in this check.')
      :('Your site did not appear in the inspected top '+(result.checkedTop||10)+'.'));
    add(card,'p','Google results vary by location, device and time. This does not replace Search Console’s average position.','subtle');
    const block=add(card,'div',null,'seo-table-wrap');
    const table=add(block,'table',null,'seo-query-table');
    const head=add(table,'thead'),header=add(head,'tr');
    for(const title of ['Organic rank','Website','Result'])add(header,'th',title);
    const body=add(table,'tbody');
    for(const item of result.all||[]){
      const row=add(body,'tr');
      add(row,'td',item.position);
      add(row,'td',item.domain||'Unknown');
      const cell=add(row,'td');
      dfsItemLink(cell,(item.title||item.url||'Search result').slice(0,125),item.url);
      if(item.isOwnSite)row.classList.add('seo-dfs-own-row');
    }
  }else if(report.kind==='competitor'){
    add(card,'p','Keyword rankings from the provider’s database; these are not this client’s Search Console queries.','subtle');
    dfsReportTable(card,['Competitor keyword','Estimated searches','Provider difficulty','Organic position'],
      (result.rows||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),dfsNumber(x.difficulty),
        dfsNumber(x.competitorPosition)]));
  }else if(report.kind==='backlinks'){
    const stats=add(card,'div',null,'seo-dfs-stat-grid');
    for(const [label,value] of [
      ['Indexed backlinks',result.backlinks],['Referring domains',result.referringDomains],
      ['Referring main domains',result.referringMainDomains],['Broken backlinks',result.brokenBacklinks],
      ['Provider spam score',result.spamScore]
    ]){
      const item=add(stats,'div',null,'seo-dfs-stat');
      add(item,'small',label);add(item,'strong',dfsNumber(value));
    }
    add(card,'p','Provider index coverage and scoring. Not an official Google ranking factor or complete inventory of the internet.','subtle');
  }
}
function dfsRender(){
  const root=dfsEl('reports');root.replaceChildren();
  if(!dfsData)return;
  dfsEl('connection').textContent=dfsData.connected?'API credentials connected':'API credentials not configured';
  const budget=dfsData.budget||{month:'',capCents:0,reservedCents:0,spentCents:0};
  dfsEl('spend').textContent='This month ('+budget.month+'): '+dfsSpent(budget.spentCents)+
    ' charged · '+dfsDollars(budget.reservedCents)+' reserved · '+dfsDollars(budget.capCents)+' approved maximum.';
  dfsEl('budget').value=(budget.capCents/100).toFixed(2);
  dfsEl('run').disabled=!dfsData.connected||budget.capCents<=0;
  dfsEl('test').disabled=!dfsData.connected;
  dfsFormMode();
  if(!dfsData.reports?.length){
    add(root,'p','No external reports purchased for this website yet. Google Search Console and GA4 remain available without DataForSEO.','subtle');
  }else{
    for(const report of dfsData.reports.slice(0,15))dfsReportCard(root,report);
  }
}
function dfsFormMode(){
  const kind=dfsEl('kind').value;
  dfsEl('keyword-label').hidden=['competitor','backlinks'].includes(kind);
  dfsEl('competitor-label').hidden=!['competitor','backlinks'].includes(kind);
  dfsEl('device-label').hidden=kind!=='serp';
  const kindInfo=(dfsData?.types||[]).find(x=>x.kind===kind);
  dfsEl('reserve-note').textContent=kindInfo
    ?'Up to '+dfsDollars(kindInfo.holdCents)+' reserved before this one request. Actual API charge may differ.'
    :'';
}
async function loadExternalSeo(){
  const n=++dfsRequest;
  if(!state.clientId){dfsState('Choose a website.');return;}
  dfsState('Loading provider budget and saved reports…');
  try{
    const data=await api('/api/seo/external?client='+encodeURIComponent(state.clientId));
    if(n!==dfsRequest)return;
    dfsData=data;dfsRender();
    dfsState(data.connected?'DataForSEO adapter ready. Paid research remains off until you approve a budget.':
      'Add the two protected DataForSEO API credentials in the GitHub portal-production environment.');
  }catch(e){if(n===dfsRequest)dfsState('Unable to open external SEO reports: '+e.message,true);}
}
function dfsResetLocations(){
  const select=dfsEl('location-select');
  select.replaceChildren();
  const option=add(select,'option','Country-wide (default)');
  option.value='';
  dfsEl('location-message').textContent='Use the free location search to pick a specific supported town or city.';
}
dfsResetLocations();
document.querySelector('#seo-dfs-research-form [name="market"]').addEventListener('change',dfsResetLocations);
dfsEl('location-search').addEventListener('click',async()=>{
  if(!state.clientId)return;
  const q=dfsEl('location-query').value.trim();
  if(q.length<2){dfsEl('location-message').textContent='Type at least two letters of a town or city.';return;}
  const market=document.querySelector('#seo-dfs-research-form [name="market"]').value;
  const button=dfsEl('location-search');button.disabled=true;
  dfsEl('location-message').textContent='Checking supported Google locations (free request)…';
  try{
    const data=await api('/api/seo/external/locations?client='+encodeURIComponent(state.clientId)+
      '&market='+encodeURIComponent(market)+'&q='+encodeURIComponent(q));
    const select=dfsEl('location-select');dfsResetLocations();
    for(const loc of data.locations||[]){
      const option=add(select,'option',loc.name);option.value=String(loc.code);
    }
    dfsEl('location-message').textContent=data.locations?.length
      ?('Found '+data.locations.length+' supported locations. Select the precise one to check.')
      :'No supported locations matched. Country-level checks are still available.';
  }catch(e){dfsEl('location-message').textContent='Location search unavailable: '+e.message;}
  finally{button.disabled=false;}
});

dfsEl('refresh').addEventListener('click',()=>loadExternalSeo());
dfsEl('kind').addEventListener('change',dfsFormMode);
dfsEl('test').addEventListener('click',async()=>{
  if(!state.clientId)return;
  dfsState('Checking credentials through DataForSEO’s free account endpoint…');
  dfsEl('test').disabled=true;
  try{
    const r=await jsonPost('/api/seo/external/connection?client='+encodeURIComponent(state.clientId),{});
    dfsState('Credentials verified. Provider balance: '+(r.balance===null||r.balance===undefined?
      'check DataForSEO dashboard':r.balance+' '+r.currency)+'. No paid lookup was made.');
  }catch(e){dfsState('Connection test failed: '+e.message,true);}
  finally{dfsEl('test').disabled=false;}
});
dfsEl('budget-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const amount=Number(dfsEl('budget').value);
  if(!Number.isFinite(amount)||amount<0||amount>60){
    dfsEl('budget-status').textContent='Choose between $0 and $60.';return;
  }
  const capCents=Math.round(amount*100);
  const previous=dfsData?.budget?.capCents??0;
  if(capCents>previous&&!confirm('Approve a maximum of '+dfsDollars(capCents)+
    ' in DataForSEO research for the current UTC month, across ALL your websites? This allows future requests only when you confirm each one.'))return;
  try{
    await jsonPost('/api/seo/external/budget?client='+encodeURIComponent(state.clientId),{capCents});
    dfsEl('budget-status').textContent='Research budget saved. Each lookup still requires confirmation.';
    await loadExternalSeo();
  }catch(e){dfsEl('budget-status').textContent=e.message;}
});
dfsEl('research-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const form=Object.fromEntries(new FormData(event.currentTarget).entries());
  const type=(dfsData?.types||[]).find(x=>x.kind===form.kind);
  const locationOption=dfsEl('location-select').selectedOptions?.[0];
  form.locationLabel=form.locationCode?locationOption?.textContent||'':'';
  if(!type)return;
  const lookup=['competitor','backlinks'].includes(form.kind)
    ?form.competitor||'(selected website)':form.keyword;
  if(!confirm('Run one billable DataForSEO request?\n\n'+type.label+
      '\nLookup: '+lookup+'\nMarket: '+form.market+(form.locationLabel?' / '+form.locationLabel:' (country-wide)')+
      '\nConservative budget reservation: '+dfsDollars(type.holdCents)+
      '\n\nActual provider charges can differ. Check the provider account-wide spending limit too.'))return;
  const button=dfsEl('run');button.disabled=true;dfsState('Requesting one paid report from DataForSEO…');
  try{
    await jsonPost('/api/seo/external/run?client='+encodeURIComponent(state.clientId),
      {...form,explicitApproval:true,requestId:crypto.randomUUID()});
    dfsState('Report received and saved. Review the source, date and API cost below.');
    await loadExternalSeo();
  }catch(e){
    dfsState('Lookup unsuccessful: '+e.message+
      '. If the provider may have billed this request, reserved budget remains held until reconciled.',true);
    await loadExternalSeo();
  }finally{button.disabled=false;}
});
+(Number(cents||0)/100).toFixed(2);
const dfsSpent=cents=>'
const dfsMoney=usd=>'$'+Number(usd||0).toFixed(4);
const dfsNumber=v=>v===null||v===undefined?'Not available':Number(v).toLocaleString('en-GB');
const dfsUrl=value=>{
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}
  catch{return null;}
};
function dfsState(message,error=false){
  const el=dfsEl('status');
  el.textContent=message;el.classList.toggle('error',error);
}
function dfsReportTable(parent,headers,rows){
  const scroll=add(parent,'div',null,'seo-table-wrap');
  const table=add(scroll,'table',null,'seo-query-table');
  const head=add(table,'thead');const hrow=add(head,'tr');
  for(const key of headers)add(hrow,'th',key);
  const body=add(table,'tbody');
  for(const row of rows){
    const tr=add(body,'tr');
    for(const value of row)add(tr,'td',value??'—');
  }
  if(!rows.length){
    const tr=add(body,'tr');const td=add(tr,'td','This source did not return matching records.','subtle');
    td.colSpan=headers.length;
  }
}
function dfsItemLink(parent,label,url){
  const verified=dfsUrl(url);
  if(!verified){add(parent,'span',label);return;}
  const a=add(parent,'a',label);
  a.href=verified;a.target='_blank';a.rel='noopener noreferrer';
}
function dfsReportCard(parent,report){
  const card=add(parent,'article',null,'seo-dfs-result');
  const meta=add(card,'div',null,'seo-dfs-result-head');
  const titles={overview:'Keyword demand and difficulty',suggestions:'Keyword ideas',
    serp:'Google organic top 10',competitor:'Competitor ranked keywords',backlinks:'Backlinks profile'};
  add(meta,'h4',titles[report.kind]||report.kind);
  add(meta,'span',report.observedAt?.slice(0,16).replace('T',' ')+' UTC · '+report.location+
    (report.kind==='serp'?' · '+report.device:'')+' · API cost '+dfsMoney(report.costUsd),'subtle');
  add(card,'p','Lookup: '+report.lookup,'seo-dfs-report-lookup');
  const result=report.result||{};
  if(['overview','suggestions'].includes(report.kind)){
    dfsReportTable(card,['Keyword','Est. monthly searches','Provider difficulty /100','CPC (provider currency)','Search intent'],
      (result.items||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),
        dfsNumber(x.keywordDifficulty),x.cpc===null?'—':Number(x.cpc).toFixed(2),x.intent||'—']));
    add(card,'p','Provider estimates for the selected market. Paid-ad competition is not the same as organic keyword difficulty.','subtle');
  }else if(report.kind==='serp'){
    add(card,'strong',result.ownPosition
      ?('Your site appears at organic position '+result.ownPosition+' in this check.')
      :('Your site did not appear in the inspected top '+(result.checkedTop||10)+'.'));
    add(card,'p','Google results vary by location, device and time. This does not replace Search Console’s average position.','subtle');
    const block=add(card,'div',null,'seo-table-wrap');
    const table=add(block,'table',null,'seo-query-table');
    const head=add(table,'thead'),header=add(head,'tr');
    for(const title of ['Organic rank','Website','Result'])add(header,'th',title);
    const body=add(table,'tbody');
    for(const item of result.all||[]){
      const row=add(body,'tr');
      add(row,'td',item.position);
      add(row,'td',item.domain||'Unknown');
      const cell=add(row,'td');
      dfsItemLink(cell,(item.title||item.url||'Search result').slice(0,125),item.url);
      if(item.isOwnSite)row.classList.add('seo-dfs-own-row');
    }
  }else if(report.kind==='competitor'){
    add(card,'p','Keyword rankings from the provider’s database; these are not this client’s Search Console queries.','subtle');
    dfsReportTable(card,['Competitor keyword','Estimated searches','Provider difficulty','Organic position'],
      (result.rows||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),dfsNumber(x.difficulty),
        dfsNumber(x.competitorPosition)]));
  }else if(report.kind==='backlinks'){
    const stats=add(card,'div',null,'seo-dfs-stat-grid');
    for(const [label,value] of [
      ['Indexed backlinks',result.backlinks],['Referring domains',result.referringDomains],
      ['Referring main domains',result.referringMainDomains],['Broken backlinks',result.brokenBacklinks],
      ['Provider spam score',result.spamScore]
    ]){
      const item=add(stats,'div',null,'seo-dfs-stat');
      add(item,'small',label);add(item,'strong',dfsNumber(value));
    }
    add(card,'p','Provider index coverage and scoring. Not an official Google ranking factor or complete inventory of the internet.','subtle');
  }
}
function dfsRender(){
  const root=dfsEl('reports');root.replaceChildren();
  if(!dfsData)return;
  dfsEl('connection').textContent=dfsData.connected?'API credentials connected':'API credentials not configured';
  const budget=dfsData.budget||{month:'',capCents:0,reservedCents:0,spentCents:0};
  dfsEl('spend').textContent='This month ('+budget.month+'): '+dfsDollars(budget.spentCents)+
    ' charged · '+dfsDollars(budget.reservedCents)+' reserved · '+dfsDollars(budget.capCents)+' approved maximum.';
  dfsEl('budget').value=(budget.capCents/100).toFixed(2);
  dfsEl('run').disabled=!dfsData.connected||budget.capCents<=0;
  dfsEl('test').disabled=!dfsData.connected;
  dfsFormMode();
  if(!dfsData.reports?.length){
    add(root,'p','No external reports purchased for this website yet. Google Search Console and GA4 remain available without DataForSEO.','subtle');
  }else{
    for(const report of dfsData.reports.slice(0,15))dfsReportCard(root,report);
  }
}
function dfsFormMode(){
  const kind=dfsEl('kind').value;
  dfsEl('keyword-label').hidden=['competitor','backlinks'].includes(kind);
  dfsEl('competitor-label').hidden=!['competitor','backlinks'].includes(kind);
  dfsEl('device-label').hidden=kind!=='serp';
  const kindInfo=(dfsData?.types||[]).find(x=>x.kind===kind);
  dfsEl('reserve-note').textContent=kindInfo
    ?'Up to '+dfsDollars(kindInfo.holdCents)+' reserved before this one request. Actual API charge may differ.'
    :'';
}
async function loadExternalSeo(){
  const n=++dfsRequest;
  if(!state.clientId){dfsState('Choose a website.');return;}
  dfsState('Loading provider budget and saved reports…');
  try{
    const data=await api('/api/seo/external?client='+encodeURIComponent(state.clientId));
    if(n!==dfsRequest)return;
    dfsData=data;dfsRender();
    dfsState(data.connected?'DataForSEO adapter ready. Paid research remains off until you approve a budget.':
      'Add the two protected DataForSEO API credentials in the GitHub portal-production environment.');
  }catch(e){if(n===dfsRequest)dfsState('Unable to open external SEO reports: '+e.message,true);}
}
function dfsResetLocations(){
  const select=dfsEl('location-select');
  select.replaceChildren();
  const option=add(select,'option','Country-wide (default)');
  option.value='';
  dfsEl('location-message').textContent='Use the free location search to pick a specific supported town or city.';
}
dfsResetLocations();
document.querySelector('#seo-dfs-research-form [name="market"]').addEventListener('change',dfsResetLocations);
dfsEl('location-search').addEventListener('click',async()=>{
  if(!state.clientId)return;
  const q=dfsEl('location-query').value.trim();
  if(q.length<2){dfsEl('location-message').textContent='Type at least two letters of a town or city.';return;}
  const market=document.querySelector('#seo-dfs-research-form [name="market"]').value;
  const button=dfsEl('location-search');button.disabled=true;
  dfsEl('location-message').textContent='Checking supported Google locations (free request)…';
  try{
    const data=await api('/api/seo/external/locations?client='+encodeURIComponent(state.clientId)+
      '&market='+encodeURIComponent(market)+'&q='+encodeURIComponent(q));
    const select=dfsEl('location-select');dfsResetLocations();
    for(const loc of data.locations||[]){
      const option=add(select,'option',loc.name);option.value=String(loc.code);
    }
    dfsEl('location-message').textContent=data.locations?.length
      ?('Found '+data.locations.length+' supported locations. Select the precise one to check.')
      :'No supported locations matched. Country-level checks are still available.';
  }catch(e){dfsEl('location-message').textContent='Location search unavailable: '+e.message;}
  finally{button.disabled=false;}
});

dfsEl('refresh').addEventListener('click',()=>loadExternalSeo());
dfsEl('kind').addEventListener('change',dfsFormMode);
dfsEl('test').addEventListener('click',async()=>{
  if(!state.clientId)return;
  dfsState('Checking credentials through DataForSEO’s free account endpoint…');
  dfsEl('test').disabled=true;
  try{
    const r=await jsonPost('/api/seo/external/connection?client='+encodeURIComponent(state.clientId),{});
    dfsState('Credentials verified. Provider balance: '+(r.balance===null||r.balance===undefined?
      'check DataForSEO dashboard':r.balance+' '+r.currency)+'. No paid lookup was made.');
  }catch(e){dfsState('Connection test failed: '+e.message,true);}
  finally{dfsEl('test').disabled=false;}
});
dfsEl('budget-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const amount=Number(dfsEl('budget').value);
  if(!Number.isFinite(amount)||amount<0||amount>60){
    dfsEl('budget-status').textContent='Choose between $0 and $60.';return;
  }
  const capCents=Math.round(amount*100);
  const previous=dfsData?.budget?.capCents??0;
  if(capCents>previous&&!confirm('Approve a maximum of '+dfsDollars(capCents)+
    ' in DataForSEO research for the current UTC month, across ALL your websites? This allows future requests only when you confirm each one.'))return;
  try{
    await jsonPost('/api/seo/external/budget?client='+encodeURIComponent(state.clientId),{capCents});
    dfsEl('budget-status').textContent='Research budget saved. Each lookup still requires confirmation.';
    await loadExternalSeo();
  }catch(e){dfsEl('budget-status').textContent=e.message;}
});
dfsEl('research-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const form=Object.fromEntries(new FormData(event.currentTarget).entries());
  const type=(dfsData?.types||[]).find(x=>x.kind===form.kind);
  const locationOption=dfsEl('location-select').selectedOptions?.[0];
  form.locationLabel=form.locationCode?locationOption?.textContent||'':'';
  if(!type)return;
  const lookup=['competitor','backlinks'].includes(form.kind)
    ?form.competitor||'(selected website)':form.keyword;
  if(!confirm('Run one billable DataForSEO request?\n\n'+type.label+
      '\nLookup: '+lookup+'\nMarket: '+form.market+(form.locationLabel?' / '+form.locationLabel:' (country-wide)')+
      '\nConservative budget reservation: '+dfsDollars(type.holdCents)+
      '\n\nActual provider charges can differ. Check the provider account-wide spending limit too.'))return;
  const button=dfsEl('run');button.disabled=true;dfsState('Requesting one paid report from DataForSEO…');
  try{
    await jsonPost('/api/seo/external/run?client='+encodeURIComponent(state.clientId),
      {...form,explicitApproval:true,requestId:crypto.randomUUID()});
    dfsState('Report received and saved. Review the source, date and API cost below.');
    await loadExternalSeo();
  }catch(e){
    dfsState('Lookup unsuccessful: '+e.message+
      '. If the provider may have billed this request, reserved budget remains held until reconciled.',true);
    await loadExternalSeo();
  }finally{button.disabled=false;}
});
+(Number(cents||0)/100).toFixed(4);
const dfsMoney=usd=>'$'+Number(usd||0).toFixed(4);
const dfsNumber=v=>v===null||v===undefined?'Not available':Number(v).toLocaleString('en-GB');
const dfsUrl=value=>{
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:null;}
  catch{return null;}
};
function dfsState(message,error=false){
  const el=dfsEl('status');
  el.textContent=message;el.classList.toggle('error',error);
}
function dfsReportTable(parent,headers,rows){
  const scroll=add(parent,'div',null,'seo-table-wrap');
  const table=add(scroll,'table',null,'seo-query-table');
  const head=add(table,'thead');const hrow=add(head,'tr');
  for(const key of headers)add(hrow,'th',key);
  const body=add(table,'tbody');
  for(const row of rows){
    const tr=add(body,'tr');
    for(const value of row)add(tr,'td',value??'—');
  }
  if(!rows.length){
    const tr=add(body,'tr');const td=add(tr,'td','This source did not return matching records.','subtle');
    td.colSpan=headers.length;
  }
}
function dfsItemLink(parent,label,url){
  const verified=dfsUrl(url);
  if(!verified){add(parent,'span',label);return;}
  const a=add(parent,'a',label);
  a.href=verified;a.target='_blank';a.rel='noopener noreferrer';
}
function dfsReportCard(parent,report){
  const card=add(parent,'article',null,'seo-dfs-result');
  const meta=add(card,'div',null,'seo-dfs-result-head');
  const titles={overview:'Keyword demand and difficulty',suggestions:'Keyword ideas',
    serp:'Google organic top 10',competitor:'Competitor ranked keywords',backlinks:'Backlinks profile'};
  add(meta,'h4',titles[report.kind]||report.kind);
  add(meta,'span',report.observedAt?.slice(0,16).replace('T',' ')+' UTC · '+report.location+
    (report.kind==='serp'?' · '+report.device:'')+' · API cost '+dfsMoney(report.costUsd),'subtle');
  add(card,'p','Lookup: '+report.lookup,'seo-dfs-report-lookup');
  const result=report.result||{};
  if(['overview','suggestions'].includes(report.kind)){
    dfsReportTable(card,['Keyword','Est. monthly searches','Provider difficulty /100','CPC (provider currency)','Search intent'],
      (result.items||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),
        dfsNumber(x.keywordDifficulty),x.cpc===null?'—':Number(x.cpc).toFixed(2),x.intent||'—']));
    add(card,'p','Provider estimates for the selected market. Paid-ad competition is not the same as organic keyword difficulty.','subtle');
  }else if(report.kind==='serp'){
    add(card,'strong',result.ownPosition
      ?('Your site appears at organic position '+result.ownPosition+' in this check.')
      :('Your site did not appear in the inspected top '+(result.checkedTop||10)+'.'));
    add(card,'p','Google results vary by location, device and time. This does not replace Search Console’s average position.','subtle');
    const block=add(card,'div',null,'seo-table-wrap');
    const table=add(block,'table',null,'seo-query-table');
    const head=add(table,'thead'),header=add(head,'tr');
    for(const title of ['Organic rank','Website','Result'])add(header,'th',title);
    const body=add(table,'tbody');
    for(const item of result.all||[]){
      const row=add(body,'tr');
      add(row,'td',item.position);
      add(row,'td',item.domain||'Unknown');
      const cell=add(row,'td');
      dfsItemLink(cell,(item.title||item.url||'Search result').slice(0,125),item.url);
      if(item.isOwnSite)row.classList.add('seo-dfs-own-row');
    }
  }else if(report.kind==='competitor'){
    add(card,'p','Keyword rankings from the provider’s database; these are not this client’s Search Console queries.','subtle');
    dfsReportTable(card,['Competitor keyword','Estimated searches','Provider difficulty','Organic position'],
      (result.rows||[]).map(x=>[x.keyword,dfsNumber(x.searchVolume),dfsNumber(x.difficulty),
        dfsNumber(x.competitorPosition)]));
  }else if(report.kind==='backlinks'){
    const stats=add(card,'div',null,'seo-dfs-stat-grid');
    for(const [label,value] of [
      ['Indexed backlinks',result.backlinks],['Referring domains',result.referringDomains],
      ['Referring main domains',result.referringMainDomains],['Broken backlinks',result.brokenBacklinks],
      ['Provider spam score',result.spamScore]
    ]){
      const item=add(stats,'div',null,'seo-dfs-stat');
      add(item,'small',label);add(item,'strong',dfsNumber(value));
    }
    add(card,'p','Provider index coverage and scoring. Not an official Google ranking factor or complete inventory of the internet.','subtle');
  }
}
function dfsRender(){
  const root=dfsEl('reports');root.replaceChildren();
  if(!dfsData)return;
  dfsEl('connection').textContent=dfsData.connected?'API credentials connected':'API credentials not configured';
  const budget=dfsData.budget||{month:'',capCents:0,reservedCents:0,spentCents:0};
  dfsEl('spend').textContent='This month ('+budget.month+'): '+dfsDollars(budget.spentCents)+
    ' charged · '+dfsDollars(budget.reservedCents)+' reserved · '+dfsDollars(budget.capCents)+' approved maximum.';
  dfsEl('budget').value=(budget.capCents/100).toFixed(2);
  dfsEl('run').disabled=!dfsData.connected||budget.capCents<=0;
  dfsEl('test').disabled=!dfsData.connected;
  dfsFormMode();
  if(!dfsData.reports?.length){
    add(root,'p','No external reports purchased for this website yet. Google Search Console and GA4 remain available without DataForSEO.','subtle');
  }else{
    for(const report of dfsData.reports.slice(0,15))dfsReportCard(root,report);
  }
}
function dfsFormMode(){
  const kind=dfsEl('kind').value;
  dfsEl('keyword-label').hidden=['competitor','backlinks'].includes(kind);
  dfsEl('competitor-label').hidden=!['competitor','backlinks'].includes(kind);
  dfsEl('device-label').hidden=kind!=='serp';
  const kindInfo=(dfsData?.types||[]).find(x=>x.kind===kind);
  dfsEl('reserve-note').textContent=kindInfo
    ?'Up to '+dfsDollars(kindInfo.holdCents)+' reserved before this one request. Actual API charge may differ.'
    :'';
}
async function loadExternalSeo(){
  const n=++dfsRequest;
  if(!state.clientId){dfsState('Choose a website.');return;}
  dfsState('Loading provider budget and saved reports…');
  try{
    const data=await api('/api/seo/external?client='+encodeURIComponent(state.clientId));
    if(n!==dfsRequest)return;
    dfsData=data;dfsRender();
    dfsState(data.connected?'DataForSEO adapter ready. Paid research remains off until you approve a budget.':
      'Add the two protected DataForSEO API credentials in the GitHub portal-production environment.');
  }catch(e){if(n===dfsRequest)dfsState('Unable to open external SEO reports: '+e.message,true);}
}
function dfsResetLocations(){
  const select=dfsEl('location-select');
  select.replaceChildren();
  const option=add(select,'option','Country-wide (default)');
  option.value='';
  dfsEl('location-message').textContent='Use the free location search to pick a specific supported town or city.';
}
dfsResetLocations();
document.querySelector('#seo-dfs-research-form [name="market"]').addEventListener('change',dfsResetLocations);
dfsEl('location-search').addEventListener('click',async()=>{
  if(!state.clientId)return;
  const q=dfsEl('location-query').value.trim();
  if(q.length<2){dfsEl('location-message').textContent='Type at least two letters of a town or city.';return;}
  const market=document.querySelector('#seo-dfs-research-form [name="market"]').value;
  const button=dfsEl('location-search');button.disabled=true;
  dfsEl('location-message').textContent='Checking supported Google locations (free request)…';
  try{
    const data=await api('/api/seo/external/locations?client='+encodeURIComponent(state.clientId)+
      '&market='+encodeURIComponent(market)+'&q='+encodeURIComponent(q));
    const select=dfsEl('location-select');dfsResetLocations();
    for(const loc of data.locations||[]){
      const option=add(select,'option',loc.name);option.value=String(loc.code);
    }
    dfsEl('location-message').textContent=data.locations?.length
      ?('Found '+data.locations.length+' supported locations. Select the precise one to check.')
      :'No supported locations matched. Country-level checks are still available.';
  }catch(e){dfsEl('location-message').textContent='Location search unavailable: '+e.message;}
  finally{button.disabled=false;}
});

dfsEl('refresh').addEventListener('click',()=>loadExternalSeo());
dfsEl('kind').addEventListener('change',dfsFormMode);
dfsEl('test').addEventListener('click',async()=>{
  if(!state.clientId)return;
  dfsState('Checking credentials through DataForSEO’s free account endpoint…');
  dfsEl('test').disabled=true;
  try{
    const r=await jsonPost('/api/seo/external/connection?client='+encodeURIComponent(state.clientId),{});
    dfsState('Credentials verified. Provider balance: '+(r.balance===null||r.balance===undefined?
      'check DataForSEO dashboard':r.balance+' '+r.currency)+'. No paid lookup was made.');
  }catch(e){dfsState('Connection test failed: '+e.message,true);}
  finally{dfsEl('test').disabled=false;}
});
dfsEl('budget-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const amount=Number(dfsEl('budget').value);
  if(!Number.isFinite(amount)||amount<0||amount>60){
    dfsEl('budget-status').textContent='Choose between $0 and $60.';return;
  }
  const capCents=Math.round(amount*100);
  const previous=dfsData?.budget?.capCents??0;
  if(capCents>previous&&!confirm('Approve a maximum of '+dfsDollars(capCents)+
    ' in DataForSEO research for the current UTC month, across ALL your websites? This allows future requests only when you confirm each one.'))return;
  try{
    await jsonPost('/api/seo/external/budget?client='+encodeURIComponent(state.clientId),{capCents});
    dfsEl('budget-status').textContent='Research budget saved. Each lookup still requires confirmation.';
    await loadExternalSeo();
  }catch(e){dfsEl('budget-status').textContent=e.message;}
});
dfsEl('research-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.clientId)return;
  const form=Object.fromEntries(new FormData(event.currentTarget).entries());
  const type=(dfsData?.types||[]).find(x=>x.kind===form.kind);
  const locationOption=dfsEl('location-select').selectedOptions?.[0];
  form.locationLabel=form.locationCode?locationOption?.textContent||'':'';
  if(!type)return;
  const lookup=['competitor','backlinks'].includes(form.kind)
    ?form.competitor||'(selected website)':form.keyword;
  if(!confirm('Run one billable DataForSEO request?\n\n'+type.label+
      '\nLookup: '+lookup+'\nMarket: '+form.market+(form.locationLabel?' / '+form.locationLabel:' (country-wide)')+
      '\nConservative budget reservation: '+dfsDollars(type.holdCents)+
      '\n\nActual provider charges can differ. Check the provider account-wide spending limit too.'))return;
  const button=dfsEl('run');button.disabled=true;dfsState('Requesting one paid report from DataForSEO…');
  try{
    await jsonPost('/api/seo/external/run?client='+encodeURIComponent(state.clientId),
      {...form,explicitApproval:true,requestId:crypto.randomUUID()});
    dfsState('Report received and saved. Review the source, date and API cost below.');
    await loadExternalSeo();
  }catch(e){
    dfsState('Lookup unsuccessful: '+e.message+
      '. If the provider may have billed this request, reserved budget remains held until reconciled.',true);
    await loadExternalSeo();
  }finally{button.disabled=false;}
});
