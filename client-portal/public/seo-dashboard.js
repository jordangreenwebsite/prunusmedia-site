'use strict';
const seoDays=()=>Number($('seo-kw-period').value);
let seoBusiness='',seoSection='overview',seoGeneration=0,managerGeneration=0;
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
}
async function refreshSeoDashboard(force=false){
  const generation=++seoGeneration;
  const button=$('seo-refresh');
  button.disabled=true;button.textContent='Updating…';
  try{await Promise.all([loadSeoInsights(),loadGa4Insights(),loadKeywordStudio(force)]);}
  finally{if(generation===seoGeneration){button.disabled=false;button.textContent='Refresh Google data';}}
}
function openSeoDashboard(){
  if(seoBusiness!==state.clientId){
    seoBusiness=state.clientId;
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
