'use strict';
let languagePage=1,languageRequest=0;
function languageTable(root,headers,rows,empty){
  root.replaceChildren();
  if(!rows.length){add(root,'p',empty,'empty');return;}
  const table=add(root,'table',null,'seo-query-table');
  const head=add(add(table,'thead'),'tr');
  headers.forEach(label=>{const th=add(head,'th',label);th.scope='col';});
  const body=add(table,'tbody');
  rows.forEach(values=>{const row=add(body,'tr');values.forEach(value=>add(row,'td',value));});
}
function clearLanguageStats(){
  languageRequest++;languagePage=1;
  for(const id of ['language-stat-cards','language-courses','language-daily','language-emails']) $(id).replaceChildren();
  $('language-stats-state').textContent='';$('language-coverage').textContent='';
}
async function loadLanguageStats(){
  if(!state.session?.admin||portalView()!=='languages')return;
  const requested=++languageRequest;
  const status=$('language-stats-state');
  status.textContent='Loading learner statistics…';
  $('language-stat-cards').replaceChildren();
  $('language-courses').replaceChildren();
  $('language-daily').replaceChildren();
  $('language-emails').replaceChildren();
  $('language-coverage').textContent='';
  $('language-prev').disabled=true;$('language-next').disabled=true;
  try{
    const data=await api('/api/admin/languages?page='+languagePage);
    if(requested!==languageRequest||!state.session?.admin||portalView()!=='languages')return;
    const metrics=$('language-stat-cards');
    const tracked=!!data.tracking_started_at;
    const todayRows=data.daily.filter(row=>row.day===data.today);
    const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
    stat(metrics,'Unique learner emails',data.unique_emails,'Across all four courses');
    stat(metrics,'Accounts with valid sessions',sum(data.courses,'signed_in'),'Course accounts with an unexpired session');
    stat(metrics,'Sign-ins today',tracked?sum(todayRows,'signins'):'Unavailable','New successful sign-ins today');
    stat(metrics,'Progress syncs today',tracked?sum(todayRows,'syncs'):'Unavailable','Successful progress saves, not unique people');
    const cards=$('language-courses');
    for(const course of data.courses){
      const card=add(cards,'article',null,'portal-stat');
      add(card,'h3',course.name);
      add(card,'strong',course.emails+' learner emails','portal-stat-number');
      add(card,'small',course.saved_accounts+' saved accounts · '+course.signed_in+' with valid sessions');
      add(card,'small',tracked?sum(todayRows.filter(r=>r.course===course.slug),'signins')+' sign-ins today · '+sum(todayRows.filter(r=>r.course===course.slug),'syncs')+' progress syncs today':'Daily activity not yet available');
    }
    const start=tracked?data.tracking_started_at.slice(0,10):null;
    $('language-coverage').textContent=tracked?'Tracking began '+new Date(data.tracking_started_at).toLocaleString('en-GB',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC. Earlier activity is not available.':'Daily tracking is not configured.';
    const dates=[];
    if(tracked){
      for(let day=data.today;day>=data.since&&day>=start;day=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10))dates.push(day);
    }
    const daily=dates.map(day=>{
      const rows=data.daily.filter(r=>r.day===day);
      return [day,sum(rows,'signins'),sum(rows,'syncs'),...data.courses.map(c=>{const entries=rows.filter(r=>r.course===c.slug);return sum(entries,'signins')+' / '+sum(entries,'syncs');})];
    });
    languageTable($('language-daily'),['Date (UTC)','Sign-ins','Progress syncs',...data.courses.map(c=>c.name+' (sign-ins / syncs)')],daily,'No tracked activity yet.');
    languageTable($('language-emails'),['Masked email','Courses'],data.emails.map(e=>[e.masked_email,data.courses.filter(c=>e[c.slug]).map(c=>c.name).join(', ')]),'No learner emails recorded.');
    $('language-page').textContent='Page '+data.page+' of '+Math.max(1,Math.ceil(data.unique_emails/data.page_size));
    $('language-prev').disabled=data.page<=1;$('language-next').disabled=data.page*data.page_size>=data.unique_emails;
    status.textContent='Updated '+new Date(data.as_of).toLocaleString('en-GB');
  }catch(e){if(requested===languageRequest&&state.session?.admin&&portalView()==='languages')status.textContent=e.message;}
}
$('language-stats-refresh').addEventListener('click',()=>loadLanguageStats());
$('language-prev').addEventListener('click',()=>{languagePage=Math.max(1,languagePage-1);loadLanguageStats();});
$('language-next').addEventListener('click',()=>{languagePage++;loadLanguageStats();});
