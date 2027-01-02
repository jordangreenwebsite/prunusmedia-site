'use strict';
const seoDays=()=>Number($('seo-kw-period').value);
let seoBusiness='',seoSection='overview',seoGeneration=0,managerGeneration=0,googleAiGeneration=0;
function rankColour(el,row){
  if(row?.prior?.position&&row.position&&row.prior.position!==row.position)
    el.classList.add(row.position<row.prior.position?'gain':'loss');
}
function seoChanges(grid,{current:c,previous:p}){
  const set=(index,change,unit)=>{
    const note=grid.children[index].querySelector('small');
    if(change==null){note.textContent='No previous comparison';return;}
    const value=Number(change.toFixed(1));
    note.textContent=value?(value>0?'Up ':'Down ')+Math.abs(value)+unit:'No change';
    if(value)note.className=value>0?'gain':'loss';
  };
  set(2,p.impressions&&c.impressions?(c.ctr-p.ctr)*100:null,' percentage points');
  set(3,p.position&&c.position?p.position-c.position:null,' places');
  for(const [i,key] of ['clicks','impressions'].entries()){
    if(p[key]&&c[key]!==p[key])grid.children[i].querySelector('small').className=c[key]>p[key]?'gain':'loss';
  }
}
function showSeoSection(name){
  seoSection=name;
  const overview=name==='overview',pages=name==='pages',ideas=name==='opportunities';
  for(const button of document.querySelectorAll('[data-report]'))
    button.setAttribute('aria-pressed',String(button.dataset.report===name));
  $('seo-controls').hidden=name==='research';
  $('seo-google-ai').hidden=name!=='google-ai';
  $('search-summary').hidden=!overview&&!pages;
  $('seo-measurements').classList.toggle('show-pages',pages);
  $('ga4-heading').closest('.seo-analytics').hidden=!overview;
  $('seo-external').hidden=name!=='research';
  $('seo-studio').hidden=!ideas&&name!=='keywords';
  $('seo-studio-heading').textContent=ideas?'Opportunities':'Keywords';
  $('seo-studio').querySelector('.seo-studio-tabs').hidden=ideas;
  $('seo-kw-stats').hidden=ideas;
  $('seo-kw-csv').hidden=ideas;
  if(ideas)kwTabShow('opportunities');
  if(name==='keywords'&&kwTab==='opportunities')kwTabShow(kwData?.configured===false?'targets':'discovered');
  if(name==='google-ai')void loadGoogleAiSearch();
}
function clearGoogleAiSearch(){
  ++googleAiGeneration;
  for(const id of ['status','period','note'])$('seo-google-ai-'+id).textContent='';
  $('seo-google-ai-metrics').replaceChildren();
  $('seo-google-ai-rows').replaceChildren();
  $('seo-google-ai-pages').hidden=true;
}
async function loadGoogleAiSearch(){
  clearGoogleAiSearch();
  const generation=googleAiGeneration,client=state.clientId,days=seoDays(),session=state.session;
  if(!client||!session?.admin)return;
  const valid=()=>generation===googleAiGeneration&&state.clientId===client&&state.session===session&&seoSection==='google-ai';
  const status=$('seo-google-ai-status');
  status.textContent='Reading Google AI search performance…';
  status.classList.remove('error');
  try{
    const data=await api('/api/seo/google-ai?client='+encodeURIComponent(client)+'&days='+days);
    if(!valid()||data.client_id!==client)return;
    if(data.status==='not_connected'||data.status==='unavailable'){
      status.textContent=data.reason;
      status.classList.toggle('error',data.status==='unavailable');return;
    }
    $('seo-google-ai-period').textContent=data.period.start+' to '+data.period.end+' · Finalised Google data';
    $('seo-google-ai-note').textContent='Website: '+data.host+' · '+(data.cached?'Saved report':'Fetched report')+
      ' · '+date(data.fetchedAt)+ (data.warnings?.length?' · '+data.warnings.join(' '):'');
    if(data.status==='no_data'){status.textContent='Google returned no AI search impressions for this period. This is not a ranking estimate.';return;}
    status.textContent='';
    const grid=$('seo-google-ai-metrics'),previous=data.previous;
    for(const [key,label] of [['clicks','AI search clicks'],['impressions','AI search impressions']])
      measure(grid,label,number(data.current[key]),previous?seoDelta(data.current[key],previous[key]):'No previous comparison');
    measure(grid,'AI search CTR',seoPercent(data.current.ctr),'Clicks per AI search impression');
    const rows=$('seo-google-ai-rows');
    for(const page of data.pages||[])seoRow(rows,[page.path,number(page.clicks),number(page.impressions),seoPercent(page.ctr)]);
    if(!rows.children.length)seoEmptyRow(rows,'No page breakdown reported.',4);
    $('seo-google-ai-pages').hidden=false;
  }catch{
    if(valid()){status.textContent='Google AI search data is temporarily unavailable.';status.classList.add('error');}
  }
}

async function refreshSeoDashboard(force=false){
  const generation=++seoGeneration;
  const button=$('seo-refresh');
  button.disabled=true;button.textContent='Updating…';
  try{if(seoSection==='google-ai')await loadGoogleAiSearch();
    else await Promise.all([loadSeoInsights(),loadGa4Insights(),loadKeywordStudio(force)]);}
  finally{if(generation===seoGeneration){button.disabled=false;button.textContent='Refresh Google data';}}
}
function openSeoDashboard(){
  if(seoBusiness!==state.clientId){
    seoBusiness=state.clientId;
    clearGoogleAiSearch();
    kwResetTarget();kwTabShow('discovered');kwGet('filter').value='';
    $('seo-kw-period').value='28';
    $('seo-kw-target-message').textContent='';
    dfsData=null;dfsRender();
    for(const form of $('seo-external').querySelectorAll('form'))form.reset();
    for(const key of ['connection','spend'])dfsEl(key).textContent='';
    dfsEl('run').disabled=true;dfsEl('test').disabled=true;
    showSeoSection('overview');
  }
  void refreshSeoDashboard();
  void loadExternalSeo();
}
for(const button of document.querySelectorAll('[data-report]'))
  button.addEventListener('click',()=>showSeoSection(button.dataset.report));
$('seo-refresh').addEventListener('click',()=>refreshSeoDashboard(true));
$('seo-kw-period').addEventListener('change',()=>refreshSeoDashboard());

async function renderSeoManager(){
  const generation=++managerGeneration,root=$('seo-roster');
  root.textContent='Reading saved Google reports…';
  try{
    const {sites}=await api('/api/seo/manager');
    if(generation!==managerGeneration||!state.session?.admin)return;
    const byId=new Map(sites.map(s=>[s.id,s]));
    const entries=state.session.clients.map(client=>{
      const report=byId.get(client.id);
      const stale=report?.updated&&Date.now()-Date.parse(report.updated)>36*3600000;
      const drop=report?.current?.clicks<report?.previous?.clicks;
      const work=agencyData?.clients?.find(c=>c.id===client.id)?.blog_open||0;
      const action=!report?.current?'Open to check Google access':stale?'Refresh this report':
        drop?'Review falling clicks':report.focus?'Review “'+report.focus+'”':'No priority flagged';
      return {client,report,work,action,priority:drop?0:stale||work||report?.focus?1:report?.current?3:2};
    }).sort((a,b)=>a.priority-b.priority);
    root.replaceChildren();
    for(const {client,report:r,work,action} of entries){
      const link=add(root,'a',null,'seo-business');
      link.href='/?view=insights&client='+encodeURIComponent(client.id);
      const identity=add(link,'span');
      add(identity,'strong',client.name);
      add(identity,'small',r?.updated?'Updated '+new Date(r.updated).toLocaleDateString('en-GB'):'Awaiting first report');
      const results=add(link,'span');
      if(r?.current){
        const delta=r.current.clicks-r.previous.clicks;
        add(results,'strong',number(r.current.clicks)+' clicks');
        add(results,'small',number(r.current.impressions)+' impressions');
        add(link,'span',delta? (delta>0?'+':'')+delta+' clicks':'Unchanged',delta>0?'gain':delta<0?'loss':'');
      }else{results.textContent='No saved figures';add(link,'span');}
      const task=add(link,'span',action);
      if(work)add(task,'small',work+' content items in progress');
    }
    if(!entries.length)root.textContent='No active websites.';
  }catch{if(generation===managerGeneration)root.textContent='Saved reports unavailable. Open a business to check its live results.';}
}
