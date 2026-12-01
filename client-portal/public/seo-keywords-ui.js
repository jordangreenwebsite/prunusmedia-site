'use strict';
// Prunus owner-only Keyword Studio. Source metrics are measured Search Console
// data. No estimated volumes, SERP rank claims, competitor numbers or AI filler.
let kwData=null,kwRequest=0,kwTab='discovered',kwVisible=150;
const kwNum=value=>Number(value||0).toLocaleString('en-GB');
const kwPct=value=>(Number(value||0)*100).toFixed(1)+'%';
const kwNorm=value=>String(value||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const kwPos=value=>Number(value)>0?Number(value).toFixed(1):'—';
const kwGet=name=>document.getElementById('seo-kw-'+name);
function kwMessage(value,error=false){
  const node=kwGet('status');node.textContent=value||'';node.classList.toggle('error',error);
}
function kwCell(row,text){return add(row,'td',String(text??''));}
function kwEmpty(body,message,cols){
  const row=add(body,'tr');const cell=kwCell(row,message);cell.colSpan=cols;
}
function kwButton(parent,label,action,className='secondary'){
  const button=add(parent,'button',label,className);
  button.type='button';button.addEventListener('click',action);return button;
}
function kwTabShow(tab){
  kwTab=tab;
  for(const button of document.querySelectorAll('[data-kw-tab]')){
    const yes=button.dataset.kwTab===tab;
    button.classList.toggle('is-selected',yes);
    button.setAttribute('aria-pressed',String(yes));
  }
  for(const panel of document.querySelectorAll('[data-kw-panel]'))
    panel.hidden=panel.dataset.kwPanel!==tab;
}
function kwMetric(label,value,description){
  const box=add(kwGet('stats'),'div',null,'seo-measure');
  add(box,'span',label,'seo-measure-label');
  add(box,'strong',String(value),'seo-measure-number');
  if(description)add(box,'small',description);
}
function kwRenderSummary(){
  kwGet('stats').replaceChildren();
  if(!kwData?.configured)return;
  const q=kwData.queries||[],tr=kwData.targets||[];
  const observed=tr.filter(t=>t.observation==='observed').length;
  const quick=q.filter(x=>x.impressions>=10&&x.position>=5&&x.position<=20).length;
  kwMetric('Reported queries',kwNum(q.length),'Top queries Google makes available');
  kwMetric('Target keywords',kwNum(tr.filter(t=>t.status==='active').length),
    observed+' observed in the returned sample');
  kwMetric('Possible quick wins',kwNum(quick),'At least 10 impressions, average positions 5–20');
  kwMetric('Reporting window',kwData.periodDays+' days','Finalised Google Search Console data');
}
function kwPositionChange(query){
  if(!query?.prior)return 'No previous query data';
  const delta=Number(query.prior.position)-Number(query.position);
  if(!query.position||!query.prior.position)return 'Insufficient position data';
  if(Math.abs(delta)<.05)return 'Position unchanged';
  return (delta>0?'Avg. position improved ':'Avg. position fell ')+Math.abs(delta).toFixed(1);
}
function kwPageLink(cell,path){
  if(!path){cell.textContent='Not in top page sample';return;}
  const a=add(cell,'a',path);a.href='https://'+kwData.domain+path;
  a.rel='noopener noreferrer';a.target='_blank';
}
function kwRows(){
  if(!kwData)return;
  const root=kwGet('rows');root.replaceChildren();
  const value=kwGet('filter').value.trim().toLowerCase();
  const sort=kwGet('sort').value;
  const existing=new Set((kwData.targets||[]).map(t=>t.keyword_norm));
  const scores=new Map((kwData.opportunities||[]).map(o=>[kwNorm(o.query),o.score]));
  const rows=(kwData.queries||[]).filter(row=>row.query.toLowerCase().includes(value));
  rows.sort((a,b)=>{
    if(sort==='clicks')return b.clicks-a.clicks||b.impressions-a.impressions;
    if(sort==='position')return (a.position||999)-(b.position||999);
    if(sort==='decline'){
      const diff=q=>q.prior?Math.max(0,q.prior.clicks-q.clicks):0;
      return diff(b)-diff(a)||b.impressions-a.impressions;
    }
    if(sort==='opportunity')return (scores.get(b.norm)||0)-(scores.get(a.norm)||0)||b.impressions-a.impressions;
    return b.impressions-a.impressions||b.clicks-a.clicks;
  });
  for(const item of rows.slice(0,kwVisible)){
    const row=add(root,'tr');
    const name=kwCell(row,item.query);
    name.className='seo-kw-query-cell';
    kwCell(row,kwNum(item.impressions));
    kwCell(row,kwNum(item.clicks));
    kwCell(row,kwPct(item.ctr));
    kwCell(row,kwPos(item.position));
    kwCell(row,kwPositionChange(item));
    const url=add(row,'td');
    kwPageLink(url,item.pages?.[0]?.path);
    const actions=add(row,'td');
    if(existing.has(item.norm))add(actions,'span','Tracked','seo-kw-track-state');
    else kwButton(actions,'Track',()=>kwTrack(item.query,item.pages?.[0]?.path||''),'secondary seo-kw-tiny');
  }
  if(!rows.length)kwEmpty(root,'No Google queries match that filter in the available data.',8);
  kwGet('result-note').textContent='Showing '+Math.min(kwVisible,rows.length)+' of '+
    kwNum(rows.length)+' returned queries. Google omits anonymised searches and may return only its leading queries. “Avg. position” is not a daily rank.';
  const more=kwGet('more');
  more.hidden=kwVisible>=rows.length;
}
function kwOpportunities(){
  const root=kwGet('opportunities');root.replaceChildren();
  const tracked=new Set((kwData?.targets||[]).map(x=>x.keyword_norm));
  for(const item of kwData?.opportunities||[]){
    const card=add(root,'article',null,'seo-kw-opportunity');
    const top=add(card,'div',null,'seo-kw-opportunity-top');
    add(top,'strong',item.query);
    add(top,'span',item.type+' · Priority signal '+item.score+'/100','seo-kw-score');
    add(card,'p',item.reason,'subtle');
    add(card,'p',kwNum(item.impressions)+' impressions · '+kwNum(item.clicks)+
      ' clicks · '+kwPct(item.ctr)+' CTR · Avg. position '+kwPos(item.position),'seo-kw-data-note');
    const foot=add(card,'div',null,'seo-kw-opportunity-foot');
    if(item.pages?.[0]?.path){
      const url=add(foot,'a','Leading page: '+item.pages[0].path);
      url.href='https://'+kwData.domain+item.pages[0].path;url.target='_blank';url.rel='noopener noreferrer';
    }
    if(!tracked.has(kwNorm(item.query)))
      kwButton(foot,'Add to targets',()=>kwTrack(item.query,item.pages?.[0]?.path||''),'secondary seo-kw-tiny');
  }
  if(!kwData?.opportunities?.length)add(root,'p','No measured opportunities meet the current screening thresholds. That is common on a new website or low-volume account.','subtle');
}
function kwResetTarget(){
  const form=kwGet('target-form');form.reset();form.elements.namedItem('id').value='';
  kwGet('save').textContent='Save target keyword';kwGet('cancel').hidden=true;
}
function kwTargetRows(){
  const root=kwGet('target-rows');root.replaceChildren();
  for(const item of kwData?.targets||[]){
    const row=add(root,'tr');
    const name=add(row,'td');
    add(name,'strong',item.keyword);
    const meta=add(name,'div',null,'seo-kw-meta');
    meta.textContent=item.target_path||'No target page assigned';
    if(item.market)add(name,'small',item.market);
    kwCell(row,item.priority+' · '+item.intent+(item.status==='paused'?' · Paused':''));
    const metric=add(row,'td');
    if(item.performance){
      add(metric,'strong','Avg. '+kwPos(item.performance.position));
      add(metric,'div',kwNum(item.performance.impressions)+' impressions · '+
        kwNum(item.performance.clicks)+' clicks','seo-kw-meta');
      add(metric,'div',kwPositionChange(item.performance),'seo-kw-meta');
    }else add(metric,'span',item.observation==='not-connected'?'Google not connected':'Not observed in the returned query sample','subtle');
    kwCell(row,item.pageAlignment==='matched'?'Target in returned pages':
      item.pageAlignment==='not-in-sample'?'Target not among returned pages':
      item.pageAlignment==='not-set'?'No target set':'Insufficient evidence');
    const actions=add(row,'td');const group=add(actions,'div',null,'seo-kw-action-row');
    kwButton(group,'Edit',()=>{
      kwTabShow('targets');
      const form=kwGet('target-form');
      for(const key of ['id','keyword','intent','priority','target_path','market','notes']){
        const field=form.elements.namedItem(key);if(field)field.value=item[key]??'';
      }
      form.elements.namedItem('id').value=item.id;
      kwGet('save').textContent='Update target';
      kwGet('cancel').hidden=false;
      form.elements.namedItem('keyword').focus();
    },'secondary seo-kw-tiny');
    kwButton(group,item.status==='paused'?'Resume':'Pause',()=>kwTargetAction('PATCH',item.id,{status:item.status==='paused'?'active':'paused'}),'secondary seo-kw-tiny');
    kwButton(group,'Remove',()=>{
      if(confirm('Remove the keyword “'+item.keyword+'” from your target list? Historical Google data will remain available.'))
        kwTargetAction('DELETE',item.id,{});
    },'secondary seo-kw-tiny');
  }
  if(!kwData?.targets?.length)kwEmpty(root,'No target keywords yet. Add your first commercial, service or local SEO keyword above.',5);
}
function kwHistory(){
  const select=kwGet('history-keyword'),value=select.value;
  select.replaceChildren();
  const names=new Map((kwData?.targets||[]).map(t=>[t.keyword_norm,t.keyword]));
  for(const item of kwData?.history||[]){
    if(!names.has(item.keyword_norm))names.set(item.keyword_norm,item.keyword_norm);
  }
  for(const [norm,display] of names){
    const option=add(select,'option',display);option.value=norm;
  }
  if(value&&names.has(value))select.value=value;
  kwHistoryDraw();
}
function kwHistoryDraw(){
  const selected=kwGet('history-keyword').value;
  const points=(kwData?.history||[]).filter(item=>item.keyword_norm===selected&&item.avg_position>0)
    .sort((a,b)=>a.snapshot_date.localeCompare(b.snapshot_date)).slice(-40);
  const root=kwGet('history-chart'),table=kwGet('history-rows');
  root.replaceChildren();table.replaceChildren();
  if(!points.length){
    root.setAttribute('aria-label','No historical position snapshots yet.');
    add(root,'p','Position history becomes available after successful dated Google snapshots. A missing query is never treated as rank zero.','subtle');
    kwEmpty(table,'No recorded snapshots for this keyword yet.',4);
    return;
  }
  const values=points.map(p=>Number(p.avg_position));
  const min=Math.max(1,Math.min(...values)-1),max=Math.max(min+1,Math.max(...values)+1);
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 640 160');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Rolling 28-day average position from '+points[0].snapshot_date+' to '+points.at(-1).snapshot_date);
  svg.classList.add('seo-kw-history-svg');
  const poly=document.createElementNS(ns,'polyline');
  poly.setAttribute('fill','none');
  poly.setAttribute('stroke','currentColor');
  poly.setAttribute('stroke-width','3');
  poly.setAttribute('stroke-linejoin','round');
  poly.setAttribute('points',points.map((p,i)=>{
    const x=14+(points.length===1?.5:i/(points.length-1))*612;
    const y=10+(Number(p.avg_position)-min)/(max-min)*138;
    return x.toFixed(1)+','+y.toFixed(1);
  }).join(' '));
  svg.appendChild(poly);root.appendChild(svg);
  const label=add(root,'p','Lower average position is generally better. This is a rolling 28-day measurement, not a daily SERP rank.','subtle');
  label.className='seo-kw-meta';
  for(const point of points.slice().reverse().slice(0,40))
    kwTableRow(table,[point.snapshot_date,kwPos(point.avg_position),
      kwNum(point.impressions),kwNum(point.clicks)]);
}
function kwTableRow(body,values){const row=add(body,'tr');for(const v of values)kwCell(row,v);}
function kwRender(){
  const loaded=!!kwData;
  kwGet('report').hidden=!loaded;
  kwGet('csv').disabled=!loaded||!kwData?.queries?.length;
  if(!loaded)return;
  kwGet('source').textContent=kwData.configured
    ?('Verified property: '+kwData.property+' · '+kwData.period.start+' to '+kwData.period.end+
      ' · '+(kwData.fromCache?'Saved API results':'Fetched from Google')+
      (kwData.stale?' · Stale cache':'')+
      ' · Google reports top queries, not every search or a precise daily SERP position.')
    :String(kwData.reason||'Google Search Console is not connected.');
  kwRenderSummary();kwRows();kwOpportunities();kwTargetRows();kwHistory();
  if(!kwData.configured)kwTabShow('targets');
  else kwTabShow(kwTab);
}
async function loadKeywordStudio(refresh=false){
  const seq=++kwRequest;
  kwData=null;kwGet('report').hidden=true;
  if(!state.clientId){kwMessage('Select a website.');return;}
  kwMessage('Reading measured Google keyword data…');
  kwGet('refresh').disabled=true;
  try{
    const query='/api/seo/keywords?client='+encodeURIComponent(state.clientId)+
      '&days='+encodeURIComponent(kwGet('period').value)+(refresh?'&refresh=1':'');
    const data=await api(query);
    if(seq!==kwRequest)return;
    kwData=data;kwVisible=150;kwRender();
    kwMessage(data.configured
      ?('Google returned '+kwNum(data.queries?.length||0)+' visible queries. '+(data.stale?'Cached data is older than expected.':'')
        +(data.warnings?.length?' '+data.warnings.join(' '):''))
      :'Connect Search Console to see measured keywords. You can still plan targets.');
  }catch(error){
    if(seq!==kwRequest)return;
    kwMessage('Keyword Studio unavailable: '+error.message,true);
  }finally{if(seq===kwRequest)kwGet('refresh').disabled=false;}
}
async function kwTargetAction(method,id,payload){
  if(!state.clientId)return;
  kwGet('target-message').textContent='Saving keyword changes…';
  try{
    await jsonPost('/api/seo/targets/'+encodeURIComponent(id)+
      '?client='+encodeURIComponent(state.clientId),payload,method);
    kwResetTarget();
    await loadKeywordStudio();
    kwTabShow('targets');
    kwGet('target-message').textContent='Keyword changes saved.';
  }catch(err){kwGet('target-message').textContent=err.message;kwGet('target-message').classList.add('error');}
}
async function kwTrack(keyword,targetPath){
  if(!state.clientId)return;
  try{
    await jsonPost('/api/seo/targets?client='+encodeURIComponent(state.clientId),{
      keyword,priority:'medium',intent:'commercial',target_path:targetPath||''
    });
    kwResetTarget();
    await loadKeywordStudio();kwTabShow('targets');
    kwGet('target-message').textContent='Added '+keyword+' to target keywords.';
  }catch(err){kwMessage('Unable to track keyword: '+err.message,true);}
}
function kwExport(){
  if(!kwData?.queries?.length)return;
  const columns=['Keyword','Impressions','Clicks','CTR','Average position','Previous clicks','Previous impressions','Previous average position','Leading page'];
  const cells=[columns,...kwData.queries.map(q=>[
    q.query,q.impressions,q.clicks,q.ctr,q.position,q.prior?.clicks??'',
    q.prior?.impressions??'',q.prior?.position??'',q.pages?.[0]?.path||''
  ])];
  const safe=v=>{
    let text=String(v??'');
    // Protect spreadsheet consumers from CSV formula execution.
    if(/^[\s]*[=+@\-]/.test(text)&&!/^[-+]?[0-9]+(?:\.[0-9]+)?$/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const csv='\ufeff'+cells.map(row=>row.map(safe).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='prunus-seo-'+kwData.domain+'-'+kwData.periodDays+'d.csv';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
for(const button of document.querySelectorAll('[data-kw-tab]'))
  button.addEventListener('click',()=>kwTabShow(button.dataset.kwTab));
kwGet('period').addEventListener('change',()=>loadKeywordStudio());
kwGet('refresh').addEventListener('click',()=>loadKeywordStudio(true));
kwGet('filter').addEventListener('input',()=>{kwVisible=150;kwRows();});
kwGet('sort').addEventListener('change',()=>{kwVisible=150;kwRows();});
kwGet('history-keyword').addEventListener('change',kwHistoryDraw);
kwGet('csv').addEventListener('click',kwExport);
kwGet('more').addEventListener('click',()=>{kwVisible+=150;kwRows();});
kwGet('cancel').addEventListener('click',kwResetTarget);
kwGet('target-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!state.clientId)return;
  const form=event.currentTarget;
  const data=Object.fromEntries(new FormData(form).entries());
  const id=data.id;delete data.id;
  const method=id?'PATCH':'POST';
  const endpoint=id?'/api/seo/targets/'+encodeURIComponent(id):'/api/seo/targets';
  const button=kwGet('save');button.disabled=true;
  kwGet('target-message').classList.remove('error');
  try{
    await jsonPost(endpoint+'?client='+encodeURIComponent(state.clientId),data,method);
    kwResetTarget();await loadKeywordStudio();kwTabShow('targets');
    kwGet('target-message').textContent=id?'Target updated.':'Keyword added to targets.';
  }catch(err){
    kwGet('target-message').textContent=err.message;
    kwGet('target-message').classList.add('error');
  }finally{button.disabled=false;}
});
