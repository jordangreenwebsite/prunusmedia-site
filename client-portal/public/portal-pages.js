'use strict';
/*
 * Portal v3 screen router. Each ?view=...&client=... is a distinct, bookmarkable
 * workspace page with only one content screen shown at a time.
 * The existing authentication and server-enforced tenant boundaries remain the source
 * of authority. Navigation state never grants server permissions.
 */
const agencyViews=new Set(['dashboard','businesses','ai','team','sales','my-enquiries','invoices','languages']);
const businessViews=new Set(['overview','calendar','editorial','content','change','submissions','enquiries','customers','files','performance','reports','billing','insights','settings']);
const clientViews=new Set(['overview','calendar','content','change','submissions','enquiries','customers','files','performance','reports','billing']);
let portalMounted=false,portalBusy=false,portalAiLoaded=false,portalGbpClient='',portalPublishingClient='',portalSigninClient='';
const portalView=()=>new URL(location.href).searchParams.get('view')||'';
const portalId=()=>new URL(location.href).searchParams.get('client')||'';
function mountPortal(){
  if(portalMounted)return;
  portalMounted=true;
  const move=(id,where)=>{
    const el=$(id),slot=$(where);
    if(el&&slot)slot.append(el);
  };
  move('calendar','business-calendar-slot');
  move('seo','business-seo-slot');
  move('enquiries','business-enquiry-slot');
  move('changes','business-change-slot');
  move('editorial','editorial-slot');
  move('uploads','business-files-slot');
  move('requests-panel','business-submissions-slot');
  move('profile','business-details-slot');
  move('client-form','client-create-slot');
  move('admin-message','client-create-slot');
  move('integration-token','client-create-slot');
  move('research-queue-now','ai-research-slot');
  move('research-message','ai-research-slot');
  move('research-queue','ai-research-slot');
  move('agency-lead-areas','ai-lead-areas-slot');
  move('client-settings','business-settings-slot');
  move('notification-errors','team-alerts-slot');
  move('member-form','team-form-slot');
  move('member-message','team-form-slot');
  $('admin-panel').classList.add('portal-legacy-hidden');
  document.querySelector('.two-col').classList.add('portal-legacy-hidden');
  $('screen-dashboard').parentElement.insertBefore($('overview'),$('screen-dashboard'));
  $('overview').classList.add('portal-business-heading');
  $('client-picker').closest('.account-picker').hidden=true;
  const addButton=document.createElement('button');
  addButton.id='portal-calendar-add';
  addButton.className='secondary';
  addButton.type='button';
  addButton.textContent='+ Plan a blog';
  $('calendar').querySelector('.calendar-widget-head').append(addButton);
  addButton.addEventListener('click',()=>{
    const y=calendarState.selectedDay||new Date().toISOString().slice(0,10);
    openCalendarComposer(y);
  });
  $('calendar-day-grid').addEventListener('click',event=>{
    const day=event.target.closest('button[data-date]');
    if(day&&state.session?.admin)openCalendarComposer(day.dataset.date);
  });
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[data-portal-route],a[data-back-businesses]');
    if(!anchor||!state.session)return;
    event.preventDefault();
    if(anchor.hasAttribute('data-back-businesses')){portalNavigate('businesses');return;}
    const view=anchor.dataset.portalRoute;
    portalNavigate(view,agencyViews.has(view)?'':state.clientId);
  });
  window.addEventListener('popstate',()=>{
    if(state.session)portalSyncFromUrl(true);
  });
  // Existing section shortcuts use #anchors. Convert them to a real page route.
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#"]');
    if(!link||!state.session)return;
    const alias={
      '#overview':'overview','#calendar':'calendar','#editorial':'editorial',
      '#agency-clients':'businesses','#research-queue':'ai','#admin-panel':'team',
      '#enquiries':'enquiries','#changes':'change','#blogs':'content','#uploads':'files',
      '#requests-panel':'submissions','#profile':'overview','#seo':'insights'
    };
    if(alias[link.getAttribute('href')]){
      event.preventDefault();
      const chosen=alias[link.getAttribute('href')];
      portalNavigate(!state.session.admin&&chosen==='editorial'?'submissions':chosen);
    }
  });
  $('content-request-files').addEventListener('change',showFileNames);
  const drop=$('content-upload-drop');
  for(const type of ['dragenter','dragover']){
    drop.addEventListener(type,event=>{event.preventDefault();drop.classList.add('drag-active');});
  }
  for(const type of ['dragleave','drop'])drop.addEventListener(type,event=>{event.preventDefault();drop.classList.remove('drag-active');});
  drop.addEventListener('drop',event=>{
    if(event.dataTransfer?.files?.length){
      $('content-request-files').files=event.dataTransfer.files;
      showFileNames();
    }
  });
  $('content-request-form').addEventListener('submit',submitContentRequest);
  $('calendar-create-form').addEventListener('submit',submitCalendarIdea);
  $('calendar-new-cancel').addEventListener('click',()=>{$('calendar-new-post').hidden=true;});
  $('portal-ai-form').addEventListener('submit',saveAiSettings);
  $('publishing-settings-form').addEventListener('submit',savePublishingSettings);
  $('business-domain-form').addEventListener('submit',saveBusinessDomain);
  $('owned-recipient-form').addEventListener('submit',saveOwnedRecipient);
  $('gbp-connect').addEventListener('click',()=>{
    if(!state.session?.admin||!state.clientId)return;
    location.assign('/api/admin/gbp/connect?client='+encodeURIComponent(state.clientId));
  });
  $('gbp-disconnect').addEventListener('click',disconnectGbp);
  $('gbp-location-save').addEventListener('click',saveGbpLocation);
  for(const id of ['my-enquiry-business','my-enquiry-filter'])$(id).addEventListener('change',()=>{myEnquiryPage=1;void loadMyEnquiries();});
  $('my-enquiry-prev').addEventListener('click',()=>{if(myEnquiryPage>1){myEnquiryPage--;void loadMyEnquiries();}});
  $('my-enquiry-next').addEventListener('click',()=>{myEnquiryPage++;void loadMyEnquiries();});
  $('my-enquiry-refresh').addEventListener('click',()=>void loadMyEnquiries());
}
function showFileNames(){
  const names=Array.from($('content-request-files').files||[]).map(x=>x.name);
  $('content-file-summary').textContent=names.length?names.length+' attached: '+names.join(', '):'No files attached yet.';
}
function ownEnquiryWorkspace(id=state.clientId){
  const client=state.session?.clients?.find(c=>c.id===id);
  return client?.owned===true;
}
function allowedView(view,admin,id=state.clientId){
  return admin ? agencyViews.has(view)||businessViews.has(view)&&view!=='change'&&(!['enquiries','customers'].includes(view)||ownEnquiryWorkspace(id))
    :clientViews.has(view)&&(view!=='billing'||state.session?.clients?.find(c=>c.id===id)?.role==='owner');
}
function portalSyncFromUrl(fromHistory=false){
  if(!state.session)return;
  const admin=!!state.session.admin;
  const entries=state.session.clients||[];
  let view=portalView()||(admin?'dashboard':'overview');
  let target=portalId();
  const known=entries.some(e=>e.id===target);
  if(agencyViews.has(view)&&!admin)view='overview';
  if(businessViews.has(view)&&(!known||!allowedView(view,admin,target))){
    view=admin?'dashboard':'overview';
  }
  if(!allowedView(view,admin,target))view=admin?'dashboard':'overview';
  if(businessViews.has(view)){
    const client=entries.find(x=>x.id===target)||(!admin?entries[0]:null);
    if(!client){view=admin?'dashboard':'overview';}
    else{
      if(state.clientId!==client.id){
        state.clientId=client.id;
        $('client-picker').value=client.id;
        // The permitted content is fetched by the API before it becomes visible.
        portalClearScreens();
        loadDashboard().then(()=>portalRender()).catch(()=>{});
      }
      target=client.id;
    }
  }
  if(!fromHistory){
    const url=new URL(location.href);
    url.searchParams.set('view',view);
    if(agencyViews.has(view))url.searchParams.delete('client');
    else if(target)url.searchParams.set('client',target);
    history.replaceState({},'',url);
  }
  portalRender();
}
function portalClearScreens(){
  document.querySelectorAll('.portal-screen').forEach(el=>el.hidden=true);
}
async function portalNavigate(view,requestedClient){
  if(!state.session)return;
  const admin=state.session.admin;
  const next=allowedView(view,admin,requestedClient||state.clientId)?view:(admin?'dashboard':'overview');
  const id=agencyViews.has(next)?'':requestedClient||state.clientId||state.session.clients[0]?.id;
  if(businessViews.has(next)&&!state.session.clients.some(x=>x.id===id))return;
  const url=new URL(location.href);
  url.searchParams.set('view',next);
  if(id)url.searchParams.set('client',id);else url.searchParams.delete('client');
  history.pushState({},'',url);
  showMobileMore(false);
  if(id&&state.clientId!==id){
    state.clientId=id;
    $('client-picker').value=id;
    portalClearScreens();
    await loadDashboard();
  }
  portalRender();
  window.scrollTo({top:0,behavior:'auto'});
}
function portalRender(){
  if(!state.session||!portalMounted)return;
  const admin=!!state.session.admin;
  document.body.classList.toggle('portal-admin',admin);
  document.body.classList.toggle('portal-client',!admin);
  let view=portalView()||(admin?'dashboard':'overview');
  if(!allowedView(view,admin))view=admin?'dashboard':'overview';
  if(businessViews.has(view)&&!state.clientId)view=admin?'dashboard':'overview';
  const agency=agencyViews.has(view);
  const approvalsTarget=$(admin?'editorial-slot':'client-approval-slot');
  if(approvalsTarget&&$('editorial').parentElement!==approvalsTarget)
    approvalsTarget.append($('editorial'));
  portalClearScreens();
  const page=$('screen-'+view)||$('screen-'+(admin?'dashboard':'overview'));
  page.hidden=false;
  if(admin&&view==='dashboard')void renderSeoManager();
  if(admin&&view==='insights')openSeoDashboard();
  if(typeof loadClientPerformance==='function'){
    if(view==='performance')void loadClientPerformance();else clearClientPerformance();
  }
  if(typeof loadClientBilling==='function'){if(view==='billing')void loadClientBilling();else clearClientBilling();}
  if(typeof loadClientReports==='function'){if(view==='reports')void loadClientReports();else clearClientReports();}
  if(view==='sales'&&admin&&typeof loadWebsiteSales==='function')void loadWebsiteSales();
  if(view==='my-enquiries'&&admin)void loadMyEnquiries();
  if(typeof loadOwnerInvoices==='function'){if(view==='invoices'&&admin){void loadOwnerInvoices();void loadBillingRequests();}else clearOwnerInvoices();}
  if(view==='languages'&&admin&&typeof loadLanguageStats==='function')void loadLanguageStats();
  $('overview').hidden=agency;
  $('sidebar-agency-heading').hidden=!agency;
  $('sidebar-business-heading').hidden=agency;
  $('sidebar-context').textContent=agency?'Agency':'Business';
  $('portal-calendar-add').hidden=!admin;
  $('calendar-new-post').hidden=true;
  $('business-details-slot').hidden=!admin;
  for(const item of document.querySelectorAll('[data-portal-route]')){
    const permission=item.dataset.permission;
    const context=item.dataset.context;
    const permitted=(permission==='both'||(admin&&permission==='admin')||(!admin&&permission==='client')||(permission==='own-enquiries'&&(!admin||ownEnquiryWorkspace()))) &&
      (context==='agency'?admin:true);
    const isCurrent=context===(agency?'agency':'business');
    item.hidden=!(permitted&&isCurrent&&(item.dataset.portalRoute!=='billing'||allowedView('billing',admin)));
    item.classList.toggle('is-active',item.dataset.portalRoute===view);
    if(item.dataset.portalRoute===view)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  document.querySelectorAll('[data-back-businesses]').forEach(a=>{a.hidden=!admin||agency;});
  // External admin dashboard: normal same-tab navigation, never routed through the SPA.
  document.querySelectorAll('[data-private-audit-link]').forEach(a=>{
    const inSidebar=a.closest('#workspace-sidebar');
    a.hidden=!admin||!!(inSidebar&&((a.dataset.auditContext==='business')===agency));
  });
  // Use a four-icon bottom navigation plus More, not a scrolled menu.
  const tabs=Array.from(document.querySelectorAll('#workspace-mobile-nav a[data-portal-route]'));
  const picks=agency?['dashboard','businesses','my-enquiries']:admin?['overview','calendar','editorial','settings']:['overview','calendar','content','submissions'];
  for(const item of tabs)item.hidden=!picks.includes(item.dataset.portalRoute);
  $('sidebar-context').textContent=agency?'Agency workspace':(state.dashboard?.client?.name||'Your business');
  const names={dashboard:'Your businesses',businesses:'All businesses','my-enquiries':'My enquiries',ai:'AI & MCP',team:'Team and alerts',languages:'Learn languages',invoices:'Invoicing',
    overview:'Overview',calendar:'Calendar',editorial:'Blog planner',content:'Content request',
    change:'Request a change',submissions:'Submissions',enquiries:'Enquiries',customers:'Customers',files:'Photos and documents',
    performance:'Website performance',reports:'Website reports',billing:'Billing',insights:'SEO Dashboard',settings:'Business settings'};
  document.title=names[view]+' | Client portal';
  if(admin&&agency)renderAgencyHome();
  if(businessViews.has(view))renderBusinessHome();
  if(admin&&view==='ai'&&!portalAiLoaded)loadAiSettings();
  if(view!=='settings'){$('business-domain-token').textContent='';$('business-domain-token').hidden=true;}
  if(admin&&view==='settings'&&portalPublishingClient!==state.clientId){$('business-domain-form').elements.domain.value=state.dashboard?.client?.domain||'';$('business-domain-token').textContent='';$('business-domain-token').hidden=true;loadPublishingSettings();}
  if(admin&&view==='settings'&&portalSigninClient!==state.clientId){loadClientSigninMembers();void loadWelcomeStatus();}
  $('owned-recipient-panel').hidden=!(admin&&ownEnquiryWorkspace());
  if(admin&&view==='settings'&&ownEnquiryWorkspace()&&recipientClient!==state.clientId)void loadOwnedRecipient();
  if(admin&&view==='team'){renderTeamOptions();void loadDriveSyncStatus();}
  if(view==='calendar'&&admin){
    fillCalendarBusinessOptions();
    const selected=$('calendar-client-filter');
    if(selected.value!==state.clientId){
      selected.value=state.clientId;
      loadCompactCalendar();
    }
  }
  if(!admin){
    $('idea-form').hidden=true;
    $('editorial').querySelector('.panel-heading h2').textContent='Articles for your review';
  }else{
    $('editorial').querySelector('.panel-heading h2').textContent='Blog calendar';
  }
}
function stat(parent,label,value,helper){
  const wrap=add(parent,'div',null,'portal-stat');
  add(wrap,'span',label,'portal-stat-label');
  add(wrap,'strong',String(value),'portal-stat-number');
  if(helper)add(wrap,'small',helper);
}
function agencyCard(client){
  const card=element('button',null,'portal-business-card');
  card.type='button';
  card.setAttribute('aria-label','Open '+client.name+' workspace');
  const top=add(card,'span',null,'portal-business-card-head');
  add(top,'strong',client.name);
  add(top,'span','→','portal-card-arrow');
  add(card,'span',String(client.domain||'').startsWith('pending:')?'Website not connected':client.domain||'Website not connected','portal-business-domain');
  const meta=add(card,'span',null,'portal-business-card-stats');
  add(meta,'span',(client.blog_published||0)+' published');
  add(meta,'span',(client.blog_planned||0)+' planned');
  if(client.blog_awaiting)add(meta,'span',client.blog_awaiting+' awaiting verification');
  add(meta,'span',(client.lead_last30||0)+' enquiries (30 days)');
  card.addEventListener('click',()=>portalNavigate('overview',client.id));
  return card;
}
function renderAgencyHome(){
  if(!state.session?.admin)return;
  const clients=agencyData.clients||[];
  const metrics=$('agency-stat-cards');metrics.replaceChildren();
  stat(metrics,'Active businesses',clients.length,'Your managed websites');
  stat(metrics,'Blogs published',clients.reduce((n,c)=>n+(c.blog_published||0),0),'Across client content calendars');
  const sync=agencyData.blog_schedule_sync;
  stat(metrics,'Blogs planned',clients.reduce((n,c)=>n+(c.blog_planned||0),0),sync&&sync.status!=='connected'?'Master schedule '+(sync.status==='not-configured'?'not connected':sync.status==='stale'?'last retrieved':'unavailable'):'With a target publication date');
  stat(metrics,'In progress',clients.reduce((n,c)=>n+(c.blog_open||0),0),'Ideas, drafts and reviews');
  const studio=add(metrics,'a',null,'portal-stat');
  studio.href='/marketing-studio';
  add(studio,'strong','Marketing Studio','portal-stat-number');
  add(studio,'small','Content360 connection and publishing history (owner access)');
  const languages=add(metrics,'a',null,'portal-stat');
  languages.href='/?view=languages';languages.dataset.portalRoute='languages';
  languages.dataset.permission='admin';languages.dataset.context='agency';
  add(languages,'strong','Learn languages','portal-stat-number');
  add(languages,'small','Learner accounts and daily course activity');

  for(const id of ['agency-dashboard-cards','agency-business-list']){
    const wrap=$(id);wrap.replaceChildren();
    if(!clients.length){
      const empty=add(wrap,'p','No businesses added yet. Open Businesses to create your first client.','empty');
      continue;
    }
    for(const [label,owned] of [['My businesses',true],['Client businesses',false]]){
      const group=clients.filter(c=>state.session.clients.some(s=>s.id===c.id&&s.owned===true)===owned);
      const section=add(wrap,'section',null,'portal-business-group'),heading=add(section,'div',null,'portal-screen-head');add(heading,'h2',label);
      if(owned){const button=add(heading,'button','My enquiries','secondary');button.type='button';button.addEventListener('click',()=>portalNavigate('my-enquiries'));}
      const grid=add(section,'div',null,'portal-business-grid');
      if(!group.length)add(grid,'p',owned?'No owned websites connected.':'No client websites added.','empty');
      for(const client of group)grid.append(agencyCard(client));
    }
  }
}
let myEnquiryPage=1,myEnquiryRequest=0;
async function loadMyEnquiries(){
  if(!state.session?.admin||portalView()!=='my-enquiries')return;
  const request=++myEnquiryRequest,root=$('my-enquiry-list'),business=$('my-enquiry-business'),filter=$('my-enquiry-filter'),selected=business.value;
  const query=new URLSearchParams({page:String(myEnquiryPage),filter:filter.value});
  if(selected)query.set('client',selected);
  root.replaceChildren();add(root,'p','Loading enquiries…','empty');
  $('my-enquiry-prev').disabled=true;$('my-enquiry-next').disabled=true;
  try{
    const result=await api('/api/admin/owned-enquiries?'+query);
    if(request!==myEnquiryRequest||!state.session?.admin||portalView()!=='my-enquiries')return;
    business.replaceChildren();const all=add(business,'option','All my websites');all.value='';
    for(const item of result.businesses){const option=add(business,'option',item.name);option.value=item.id;}
    business.value=selected;root.replaceChildren();
    $('my-enquiry-page').textContent='Page '+result.page;
    $('my-enquiry-prev').disabled=result.page<=1;$('my-enquiry-next').disabled=!result.has_more;
    if(!result.leads.length)add(root,'p','No matching enquiries yet. New connected website submissions will appear here.','empty');
    for(const lead of result.leads){
      const card=add(root,'article',null,'item lead-card'),top=add(card,'div',null,'row');
      add(top,'strong',lead.full_name);add(top,'span',lead.business_name,'tag');
      add(card,'div',date(lead.created_at)+' · '+(lead.service||'Website enquiry')+' · '+lead.status.replaceAll('-',' '),'meta');
      if(lead.message)add(card,'p',lead.message);
      if(lead.source_page)add(card,'div','Page: '+lead.source_page,'meta');
      const contacts=add(card,'div',null,'contact-actions'),phone=String(lead.phone||'').replace(/[^+\d]/g,''),email=String(lead.email||'');
      if(/^\+?\d{9,15}$/.test(phone))contactAction(contacts,'Call','tel:'+phone,'call');
      if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))contactAction(contacts,'Email','mailto:'+encodeURIComponent(email).replace(/%40/g,'@'),'email');
      const wa=ukWhatsApp(lead.phone);if(wa)contactAction(contacts,'WhatsApp','https://wa.me/'+wa,'whatsapp',true);
      if(lead.triage&&lead.triage!=='active'){
        if(lead.spam_reason)add(card,'p',lead.spam_reason==='manual'?'Marked spam by owner':lead.spam_reason,'meta');
        addEnquiryTriage(card,lead,loadMyEnquiries);continue;
      }
      addEnquiryTriage(card,lead,loadMyEnquiries);
      const actions=add(card,'div',null,'lead-workflow'),label=add(actions,'label','Progress'),select=add(label,'select');
      for(const status of ['new','contacted','dealt-with']){const o=add(select,'option',status.replaceAll('-',' '));o.value=status;}
      select.value=lead.status;
      const customer=add(actions,'button',lead.is_customer?'Remove from customers':'Add to customers','secondary');customer.type='button';
      const open=add(actions,'button','Open website workspace','secondary');open.type='button';open.addEventListener('click',()=>portalNavigate('enquiries',lead.client_id));
      const message=add(actions,'span','','meta');
      async function update(action){
        select.disabled=true;customer.disabled=true;
        try{await action();await loadMyEnquiries();}catch(e){message.textContent=e.message;select.value=lead.status;select.disabled=false;customer.disabled=false;}
      }
      select.addEventListener('change',()=>void update(()=>jsonPost('/api/leads/'+encodeURIComponent(lead.id)+'/status',{status:select.value},'PATCH')));
      customer.addEventListener('click',()=>void update(()=>api('/api/leads/'+encodeURIComponent(lead.id)+'/customer',{method:lead.is_customer?'DELETE':'POST'})));
    }
  }catch(e){if(request===myEnquiryRequest&&portalView()==='my-enquiries'){root.replaceChildren();add(root,'p',e.message,'error');}}
}
function businessShortcut(parent,view,title,sub){
  const button=add(parent,'button',null,'portal-shortcut');
  button.type='button';
  add(button,'strong',title);
  add(button,'span',sub);
  button.addEventListener('click',()=>portalNavigate(view,state.clientId));
}
function renderBusinessHome(){
  if(!state.dashboard?.client||!state.session)return;
  const admin=state.session.admin,posts=editorialData.posts||[],requests=state.dashboard.requests||[];
  const stats=$('business-stat-cards');stats.replaceChildren();
  const current=(agencyData.clients||[]).find(x=>x.id===state.clientId);
  stat(stats,'Blogs published',posts.filter(p=>p.status==='published').length,'Confirmed live articles');
  stat(stats,'Blog plans',posts.filter(p=>!!p.scheduled_at&&p.status!=='published'&&p.status!=='rejected'&&p.mirror_status!=='awaiting').length,posts.some(p=>p.mirror_status==='awaiting')?posts.filter(p=>p.mirror_status==='awaiting').length+' awaiting live verification':'With a date in the calendar');
  stat(stats,'Open requests',requests.filter(r=>r.status!=='complete').length,'Content and website changes');
  stat(stats,admin?'Enquiries (30 days)':'New enquiries',admin?current?.lead_last30||0:(state.dashboard.leads||[]).filter(l=>l.status==='new').length,'From connected forms');
  if(Array.isArray(state.dashboard.calculator_activity)){
    const events=state.dashboard.calculator_activity;
    for(const [kind,label] of [['calculation','Calculations'],['email_result_request','Email result requests'],['marketing_opt_in','Marketing opt-ins'],['cleaner_feedback','Cleaner feedback']]){
      const item=events.find(e=>e.event_type===kind);
      stat(stats,label+' (30 days)',Number(item?.last30||0),'Recorded activity · '+Number(item?.total||0)+' all time');
    }
  }
  if(Array.isArray(state.dashboard.flower_activity)){
    for(const [kind,label] of [['whatsapp_click','WhatsApp clicks'],['phone_click','Phone clicks'],['email_click','Email clicks'],['checkout_click','Purchase link clicks']]){
      const item=state.dashboard.flower_activity.find(e=>e.event_type===kind);
      stat(stats,label+' (30 days)',Number(item?.last30||0),'Intent only, not confirmed sales · '+Number(item?.total||0)+' all time');
    }
  }
  const links=$('business-quick-links');links.replaceChildren();
  if(String(state.dashboard.client.domain||'').replace(/^www\./,'')==='mysweetpeaflowers.com'){
    const button=add(links,'button','My flower shop','secondary');button.type='button';button.addEventListener('click',()=>void openFlowerShop());
  }
  businessShortcut(links,'reports','Website reports','Download previous reports and see the reporting history');
  businessShortcut(links,'performance','Website performance','See your visitors, search visibility and enquiries');
  businessShortcut(links,'calendar','Calendar','See what is coming up');
  businessShortcut(links,admin?'editorial':'content',admin?'Blog planner':'Request content',admin?'Manage articles and approvals':'Ideas, words and files in one form');
  businessShortcut(links,'submissions','Submissions','Follow the progress of requests');
  if(admin&&ownEnquiryWorkspace())businessShortcut(links,'enquiries','Website enquiries','View and manage this website’s enquiries');
  businessShortcut(links,admin?'settings':'change',admin?'Business settings':'Request a change',admin?'Website and Google connections':'Ask for a website update');
  const next=$('business-next-items');next.replaceChildren();
  const items=(calendarState.posts||[]).filter(x=>x.client_id===state.clientId&&x.status!=='published'&&x.day>=new Date().toISOString().slice(0,10))
    .sort((a,b)=>a.day.localeCompare(b.day)).slice(0,5);
  if(!items.length)add(next,'p','Nothing dated yet. Planned blogs will appear here once scheduled.','empty');
  for(const item of items){
    const row=add(next,'div',null,'portal-next-row');
    add(row,'strong',item.title);
    add(row,'span',item.day+' · '+(item.mirror_status==='awaiting'?'awaiting live verification':item.status.replaceAll('-',' ')),'meta');
    row.addEventListener('click',()=>portalNavigate('calendar'));
  }
}
function renderTeamOptions(){
  const select=$('team-business-select');const prev=select.value;select.replaceChildren();
  for(const c of state.session?.clients||[]){
    const o=add(select,'option',c.name);o.value=c.id;
  }
  select.value=state.session.clients.some(c=>c.id===prev)?prev:state.clientId;
}
function fillCalendarBusinessOptions(){
  const select=$('calendar-create-business');const prev=select.value;select.replaceChildren();
  for(const c of state.session?.clients||[]){const o=add(select,'option',c.name);o.value=c.id;}
  select.value=state.session.clients.some(c=>c.id===prev)?prev:state.clientId;
}
function openCalendarComposer(day){
  if(!state.session?.admin)return;
  fillCalendarBusinessOptions();
  $('calendar-new-post').hidden=false;
  const form=$('calendar-create-form');
  form.elements.namedItem('date').value=day;
  form.scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function submitCalendarIdea(event){
  event.preventDefault();
  if(!state.session?.admin)return;
  const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
  const data=Object.fromEntries(new FormData(form).entries());
  const day=data.date,time=data.time,clientId=data.client_id;
  if(!state.session.clients.some(c=>c.id===clientId))return;
  button.disabled=true;
  try{
    const date=new Date(day+'T'+time+':00Z');
    if(!Number.isFinite(date.getTime()))throw Error('Choose a valid date and time.');
    await jsonPost('/api/editorial',{client_id:clientId,title:data.title,
      audience_question:data.audience_question,scheduled_at:date.toISOString()});
    showMessage('calendar-create-message','Planned idea saved for '+day+'. It will not publish automatically.');
    form.reset();
    $('calendar-new-post').hidden=true;
    await loadCompactCalendar();
    if(state.clientId===clientId)await loadEditorial();
    await loadAgencyOverview();
  }catch(err){showMessage('calendar-create-message',err.message,true);}
  finally{button.disabled=false;}
}
async function submitContentRequest(event){
  event.preventDefault();
  if(!state.session?.clients.some(x=>x.id===state.clientId))return;
  const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
  const data=new FormData(form);
  data.set('client_id',state.clientId);
  button.disabled=true;
  try{
    const r=await api('/api/content-requests',{method:'POST',body:data});
    form.reset();showFileNames();
    showMessage('content-request-message',r.message);
    await loadDashboard();
    if(state.session.admin)await loadAgencyOverview();
  }catch(err){showMessage('content-request-message',err.message,true);}
  finally{button.disabled=false;}
}
async function loadAiSettings(){
  if(!state.session?.admin)return;
  const box=$('ai-connection-cards');
  box.replaceChildren();
  try{
    const data=await api('/api/admin/ai-settings');
    portalAiLoaded=true;
    const form=$('portal-ai-form');
    for(const key of ['mcp_enabled','expose_search','expose_editorial','expose_research'])
      form.elements.namedItem(key).checked=!!data.settings[key];
    for(const [key,label] of [['mcp_token','MCP token'],['gsc','Search Console'],['research','Source discovery'],
      ['github_pr','GitHub review PRs'],['gbp_oauth','Google Business Profile OAuth']]){
      stat(box,label,data.connections[key]?'Configured':'Not connected',
        data.connections[key]?'Credentials detected, check permissions separately':'Add credentials in protected GitHub environment');
    }
    showMessage('ai-settings-message',data.settings.mcp_enabled?'Read-only MCP is enabled.':'MCP is switched off.');
  }catch(err){showMessage('ai-settings-message',err.message,true);}
}
async function saveAiSettings(event){
  event.preventDefault();
  if(!state.session?.admin)return;
  const form=event.currentTarget,button=form.querySelector('button');
  const fields={};
  for(const key of ['mcp_enabled','expose_search','expose_editorial','expose_research'])
    fields[key]=form.elements.namedItem(key).checked;
  button.disabled=true;
  try{
    const r=await jsonPost('/api/admin/ai-settings',fields,'PATCH');
    showMessage('ai-settings-message',r.message);
  }catch(err){showMessage('ai-settings-message',err.message,true);}
  finally{button.disabled=false;}
}
let recipientClient='';
async function loadOwnedRecipient(){
  const id=state.clientId,form=$('owned-recipient-form'),button=form.querySelector('button');
  recipientClient=id;button.disabled=true;form.elements.email.value='';showMessage('owned-recipient-message','Loading…');
  try{
    const result=await api('/api/admin/owned-enquiry-recipient/'+encodeURIComponent(id));
    if(state.clientId!==id||recipientClient!==id)return;
    form.elements.email.value=result.email;button.disabled=false;showMessage('owned-recipient-message','');
  }catch(e){if(state.clientId===id){recipientClient='';showMessage('owned-recipient-message',e.message,true);}}
}
async function saveOwnedRecipient(event){
  event.preventDefault();
  const id=state.clientId,form=event.currentTarget,button=form.querySelector('button');
  if(!state.session?.admin||!ownEnquiryWorkspace()||recipientClient!==id)return;
  button.disabled=true;
  try{
    const r=await jsonPost('/api/admin/owned-enquiry-recipient/'+encodeURIComponent(id),{email:form.elements.email.value},'PATCH');
    if(state.clientId===id){form.elements.email.value=r.email;showMessage('owned-recipient-message',r.message);}
  }catch(e){if(state.clientId===id)showMessage('owned-recipient-message',e.message,true);}
  finally{if(state.clientId===id)button.disabled=false;}
}
async function loadClientSigninMembers(){
  if(!state.session?.admin||!state.clientId)return;
  const clientId=state.clientId;
  portalSigninClient=clientId;
  const list=$('client-signin-members');
  list.replaceChildren();
  showMessage('client-signin-message','');
  add(list,'p','Loading sign-in accounts…','subtle');
  try{
    const data=await api('/api/admin/clients/'+encodeURIComponent(clientId)+'/members');
    if(state.clientId!==clientId)return;
    list.replaceChildren();
    if(!data.members.length){
      add(list,'p','No active sign-in accounts found for this business.','subtle');
      return;
    }
    for(const member of data.members){
      const form=add(list,'form',null,'portal-member-account');
      const heading=add(form,'div',null,'portal-member-account-heading');
      add(heading,'strong',member.role==='owner'?'Business owner':'Team member');
      add(heading,'span','Current: '+member.email,'subtle');
      const label=add(form,'label','Sign-in email');
      const input=add(label,'input');
      input.name='email';
      input.type='email';
      input.autocomplete='off';
      input.maxLength=254;
      input.required=true;
      input.value=member.email;
      input.setAttribute('aria-label','Sign-in email for '+(member.role==='owner'?'business owner':'team member'));
      const actions=add(form,'div',null,'portal-actions');
      const button=add(actions,'button','Save sign-in email','secondary');
      button.type='submit';
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(!state.session?.admin||state.clientId!==clientId)return;
        const address=input.value.trim().toLowerCase();
        if(address===member.email){showMessage('client-signin-message','No changes to save.');return;}
        if(!input.checkValidity()){input.reportValidity();return;}
        if(!confirm('Change this '+(member.role==='owner'?'owner':'team member')+' sign-in from '+member.email+' to '+address+'? The old login will be signed out. The new address will need an email sign-in code.'))return;
        button.disabled=true;
        try{
          const result=await jsonPost('/api/admin/clients/'+encodeURIComponent(clientId)+'/members/'+encodeURIComponent(member.id),{email:address},'PATCH');
          await loadClientSigninMembers();
          if(state.clientId===clientId)showMessage('client-signin-message',result.message);
        }catch(err){
          if(state.clientId===clientId)showMessage('client-signin-message',err.message,true);
        }finally{button.disabled=false;}
      });
    }
  }catch(err){
    if(state.clientId!==clientId)return;
    portalSigninClient='';
    list.replaceChildren();
    const retry=add(list,'button','Try loading accounts again','secondary');
    retry.type='button';
    retry.addEventListener('click',loadClientSigninMembers);
    showMessage('client-signin-message',err.message,true);
  }
}
async function loadPublishingSettings(){
  if(!state.session?.admin||!state.clientId)return;
  const business=state.clientId;
  try{
    const data=await api('/api/admin/clients/'+business+'/publishing');
    if(state.clientId!==business)return;
    portalPublishingClient=business;
    const form=$('publishing-settings-form');
    form.elements.namedItem('repo').value=data.publishing.repo||'';
    form.elements.namedItem('path').value=data.publishing.path||'src/content/blog/';
    form.elements.namedItem('branch').value=data.publishing.branch||'main';
    $('gbp-url-input').value=data.client.google_business_profile_url||'';
    showMessage('publishing-settings-message',data.publishing.note);
    await loadGbpStatus();
  }catch(err){showMessage('publishing-settings-message',err.message,true);}
}
async function savePublishingSettings(event){
  event.preventDefault();if(!state.session?.admin)return;
  const form=event.currentTarget,button=form.querySelector('button');
  const details=Object.fromEntries(new FormData(form).entries());
  details.gbp_url=$('gbp-url-input').value.trim();
  button.disabled=true;
  try{
    const r=await jsonPost('/api/admin/clients/'+state.clientId+'/publishing',details,'PATCH');
    showMessage('publishing-settings-message',r.message);
  }catch(err){showMessage('publishing-settings-message',err.message,true);}
  finally{button.disabled=false;}
}
async function loadGbpStatus(){
  if(!state.session?.admin||!state.clientId)return;
  const target=state.clientId;
  const info=$('gbp-status');
  info.textContent='Checking this business connection…';
  $('gbp-location-controls').hidden=true;
  try{
    const r=await api('/api/admin/gbp/status?client='+encodeURIComponent(target));
    if(state.clientId!==target)return;
    info.textContent=r.connected?'Connected to Google'+(r.title?': '+r.title:'; choose a listing below.'):r.message;
    $('gbp-connect').disabled=!r.configured;
    $('gbp-connect').textContent=r.connected?'Reconnect Google account':'Connect with Google';
    $('gbp-disconnect').hidden=!r.connected;
    if(r.connected){
      try{
        const list=await api('/api/admin/gbp/locations?client='+encodeURIComponent(target));
        const select=$('gbp-location-select');select.replaceChildren();
        for(const loc of list.locations){
          const opt=add(select,'option',loc.title+(loc.websiteUri?' · '+loc.websiteUri:''));opt.value=loc.name;
        }
        if(r.location)select.value=r.location;
        $('gbp-location-controls').hidden=!list.locations.length;
        if(list.has_more)showMessage('gbp-message','More Google locations exist than currently listed. Narrow selection in Google Business Profile first.');
      }catch(err){showMessage('gbp-message',err.message,true);}
    }
  }catch(err){info.textContent=err.message;}
}
async function saveGbpLocation(){
  if(!state.session?.admin)return;
  try{
    const r=await jsonPost('/api/admin/gbp/location?client='+encodeURIComponent(state.clientId),
      {name:$('gbp-location-select').value},'PATCH');
    showMessage('gbp-message',r.message);
    await loadGbpStatus();
  }catch(err){showMessage('gbp-message',err.message,true);}
}
async function disconnectGbp(){
  if(!state.session?.admin||!confirm('Disconnect Google Business Profile from this business?'))return;
  try{
    const r=await api('/api/admin/gbp/disconnect?client='+encodeURIComponent(state.clientId),{method:'DELETE'});
    showMessage('gbp-message',r.message);
    await loadGbpStatus();
  }catch(err){showMessage('gbp-message',err.message,true);}
}
// Called at the end of the existing session and business data loaders.
window.portalPagesReady=function(){
  mountPortal();
  // Client user has only their own business; admin opens agency dashboard first.
  if(!portalView()) {
    const url=new URL(location.href);
    url.searchParams.set('view',state.session?.admin?'dashboard':'overview');
    if(!state.session?.admin&&state.clientId)url.searchParams.set('client',state.clientId);
    history.replaceState({},'',url);
  }
  portalSyncFromUrl(false);
};
window.portalBusinessDataReady=function(){
  if(!state.session||!portalMounted)return;
  if(portalView()==='overview')renderBusinessHome();
  if(state.session.admin&&agencyViews.has(portalView()))renderAgencyHome();
};
window.portalAgencyDataReady=function(){
  if(!state.session||!portalMounted)return;
  renderAgencyHome();
  if(portalView()==='overview')renderBusinessHome();
};
mountPortal();

async function openFlowerShop(){
 const client=state.clientId;if(!client)return;
 document.getElementById('flower-shop-dialog')?.remove();
 const dialog=document.createElement('dialog');dialog.id='flower-shop-dialog';document.body.append(dialog);
 const head=add(dialog,'div',null,'flower-shop-actions');add(head,'h2','My flower shop');const close=add(head,'button','Close','secondary');close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove());
 add(dialog,'p','Add your flowers to the website. Leave the price blank for price on request. New products are ordered through WhatsApp for now.');
 const form=add(dialog,'form',null,'flower-shop-form');const title=add(form,'h3','Add a product');
 const field=(label,key,type)=>{const l=add(form,'label',label),i=add(l,'input',null);i.name=key;i.type=type;return i};
 const name=field('Product name','name','text');name.required=true;name.maxLength=100;
 const cat=add(add(form,'label','Category'),'select',null);cat.name='category';for(const c of ['Winter wreaths','Bouquets','Flower buckets','Other flowers']){const o=add(cat,'option',c);o.value=c}
 const addCategory=add(form,'button','+ Add category','secondary');addCategory.type='button';
 const price=field('Price (£), optional','price','number');price.min='0.01';price.step='0.01';
 const qty=field('Quantity available','stock','number');qty.value='1';qty.min='1';qty.max='10000';qty.required=true;
 const photo=field('Photograph','photo','file');photo.accept='image/jpeg,image/png,image/webp';photo.required=true;
 const label=add(form,'label','Description (optional)');label.htmlFor='flower-description';
 const toolbar=add(form,'div',null,'flower-shop-actions');const editor=add(form,'div',null,'flower-description-editor');editor.id='flower-description';editor.contentEditable='true';editor.setAttribute('role','textbox');editor.setAttribute('aria-label','Description');editor.setAttribute('aria-multiline','true');
 for(const [command,tag] of [['bold','strong'],['italic','em']]){const b=add(toolbar,'button',null,'secondary');b.type='button';add(b,tag,command==='bold'?'Bold':'Italic');b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>{editor.focus();document.execCommand(command,false)})}
 editor.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData?.getData('text/plain')||'')});
 add(form,'small','Press Enter for a new line. Font and size match your website automatically.');
 function restore(runs){for(const r of runs){let n=document.createTextNode(r.text);if(r.bold){const b=document.createElement('strong');b.append(n);n=b}if(r.italic){const i=document.createElement('em');i.append(n);n=i}editor.append(n)}}
 function getRuns(){const runs=[];const push=(text,bold,italic)=>{if(!text)return;const last=runs.at(-1);if(last&&last.bold===bold&&last.italic===italic)last.text+=text;else runs.push({text,bold,italic})};function walk(n,b=false,i=false){if(n.nodeType===3){push(n.textContent,b,i);return}if(!(n instanceof HTMLElement))return;if(n.tagName==='BR'){push('\n',false,false);return}const block=n!==editor&&['DIV','P'].includes(n.tagName);if(block&&runs.length&&!runs.at(-1).text.endsWith('\n'))push('\n',false,false);for(const child of n.childNodes)walk(child,b||['B','STRONG'].includes(n.tagName)||['bold','700'].includes(n.style.fontWeight),i||['I','EM'].includes(n.tagName)||n.style.fontStyle==='italic');if(block&&!runs.at(-1)?.text.endsWith('\n'))push('\n',false,false)}walk(editor);return runs}
 let editing=null,busy=false;
 const actions=add(form,'div',null,'flower-shop-actions');const save=add(actions,'button','Publish to website');save.type='submit';const cancel=add(actions,'button','Cancel edit','secondary');cancel.type='button';cancel.hidden=true;
 const status=add(dialog,'p','');status.setAttribute('role','status');const list=add(dialog,'div',null,'flower-shop-list');
 const endpoint='/api/flower-shop?client='+encodeURIComponent(client),itemUrl=id=>'/api/flower-shop/'+id+'?client='+encodeURIComponent(client);
 addCategory.addEventListener('click',async()=>{const name=prompt('New category name');if(!name?.trim())return;try{await jsonPost('/api/flower-shop/categories?client='+encodeURIComponent(client),{name:name.trim()});await refresh();const option=[...cat.options].find(o=>o.value.toLowerCase()===name.trim().toLowerCase());if(option)cat.value=option.value;status.textContent='Category added.'}catch(e){status.textContent=e.message||'Unable to add category.'}});
 function reset(){editing=null;form.reset();editor.replaceChildren();qty.value='1';qty.min='1';qty.required=true;photo.required=true;photo.parentElement.hidden=false;save.textContent='Publish to website';title.textContent='Add a product';cancel.hidden=true}
 cancel.addEventListener('click',reset);
 function edit(p){editing=p;name.value=p.name;cat.value=p.category;price.value=p.price_pence==null?'':String(p.price_pence/100);qty.min='0';qty.required=p.stock_known!==0;qty.value=p.stock_known===0?'':String(p.stock);photo.required=false;photo.parentElement.hidden=false;photo.value='';editor.replaceChildren();try{if(p.description_rich)restore(JSON.parse(p.description_rich));else editor.textContent=p.description||''}catch{editor.textContent=p.description||''}title.textContent='Edit '+p.name;save.textContent='Save changes';cancel.hidden=false;name.focus();form.scrollIntoView({block:'nearest'})}
 async function act(p,data,remove=false){if(busy)return;busy=true;try{if(remove)await api(itemUrl(p.id),{method:'DELETE'});else await jsonPost(itemUrl(p.id),data,'PATCH');if(editing?.id===p.id)reset();status.textContent=remove?'Product deleted.':'Product updated.';await refresh()}catch(e){status.textContent=e.message||'Unable to update.'}finally{busy=false}}
 async function refresh(){list.replaceChildren();try{const result=await api(endpoint);const selected=cat.value;cat.replaceChildren();for(const c of [...new Set([...(result.categories||[]),...(result.products||[]).map(p=>p.category)])]){const opt=add(cat,'option',c);opt.value=c}if([...cat.options].some(o=>o.value===selected))cat.value=selected;if(!result.products?.length)add(list,'p','No products yet. Add your first product above.');for(const p of result.products||[]){const row=add(list,'div',null,'flower-shop-product');add(row,'strong',p.name);if(p.legacy_slug)add(row,'small','Imported from your existing website. Enter the quantity available below, or edit the photograph.');add(row,'span',(p.price_pence==null?'Price on request':'£'+(p.price_pence/100).toFixed(2))+' · '+(p.stock_known===0?'Quantity not set':p.stock+' available')+' · '+(p.active?'Published':'Hidden'));const a=add(row,'div',null,'flower-shop-actions');const button=(label,fn)=>{const b=add(a,'button',label,'secondary');b.type='button';b.addEventListener('click',fn);return b};const stockLabel=add(row,'label','Quantity available');const stockInput=add(stockLabel,'input',null);stockInput.type='number';stockInput.min='0';stockInput.max='10000';stockInput.placeholder='Enter quantity';stockInput.value=p.stock_known===0?'':String(p.stock);button('Save quantity',()=>{if(stockInput.value===''||!stockInput.checkValidity()||!Number.isInteger(Number(stockInput.value))){status.textContent='Enter a whole quantity from 0 to 10,000.';return}void act(p,{stock:Number(stockInput.value),active:Number(stockInput.value)>0})});button('Edit',()=>edit(p));button('Sold one',()=>act(p,{action:'sold-one'})).disabled=p.stock_known===0||p.stock<1;button(p.active?'Hide':'Show',()=>act(p,{stock:p.stock_known===0?null:p.stock,active:!p.active})).disabled=!p.active&&p.stock_known!==0&&p.stock<1;button('Delete',()=>{if(confirm('Permanently delete '+p.name+'?'))void act(p,null,true)})}}catch(e){status.textContent='Could not load products.'}}
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const runs=getRuns();if(runs.map(r=>r.text).join('').length>1000){status.textContent='Description must be under 1,000 characters.';return}busy=true;save.disabled=true;try{const data=new FormData(form);data.set('description_rich',JSON.stringify(runs));if(editing){data.set('action','edit');data.set('active',String(!!editing.active));await api(itemUrl(editing.id),{method:'PATCH',body:data});}else await api(endpoint,{method:'POST',body:data});status.textContent=editing?'Changes saved.':'Product published.';reset();await refresh()}catch(e){status.textContent=e.message||'Unable to save.'}finally{busy=false;save.disabled=false}});
 dialog.showModal();await refresh();
}

async function saveBusinessDomain(event){
 event.preventDefault();if(!state.session?.admin||!state.clientId)return;
 const client=state.clientId,domain=event.currentTarget.elements.domain.value.trim(),current=state.dashboard?.client?.domain||'';
 if(current&&domain!==current&&!confirm('Changing the domain disconnects the previous website forms, Analytics, Search Console and publishing destination. The client account, files and report archive remain. Continue?'))return;
 try{const result=await jsonPost('/api/admin/clients/'+client+'/domain',{domain,previous_domain:current,confirm:true},'PATCH');
 if(state.clientId!==client)return;
 portalPublishingClient='';await loadSession();if(result.ingest_token){displayToken(result.ingest_token);$('business-domain-message').textContent=result.message;const tokenBox=$('business-domain-token');tokenBox.textContent=result.ingest_token;tokenBox.hidden=false;}else $('business-domain-message').textContent=result.message;
 }catch(e){$('business-domain-message').textContent=e.message;}
}

async function loadDriveSyncStatus(){
 if(!state.session?.admin||portalView()!=='team')return;
 const session=state.session;
 try{const result=await api('/api/admin/drive-sync');if(state.session!==session||portalView()!=='team')return;
 const counts=(result.counts||[]).map(x=>x.count+' '+x.status).join(' · ');
 $('drive-sync-status').textContent=(!result.configured?'Google Drive connection requires a one-time setup. Files already save privately in the portal.':!result.connected?'Google Drive not connected yet.':!result.enabled?'Google connected, syncing disabled until the private destination is verified.':'Private Drive sync active.')+(counts?' '+counts:'');
 $('drive-sync-connect').disabled=!result.configured;$('drive-sync-retry').disabled=!result.enabled||!result.connected;
 }catch(e){$('drive-sync-status').textContent=e.message;}
}
$('drive-sync-connect').addEventListener('click',async()=>{if(!state.session?.admin)return;try{const result=await jsonPost('/api/admin/drive-sync/connect',{});const u=new URL(result.authorisation_url);if(u.origin==='https://accounts.google.com')location.assign(u.href);}catch(e){$('drive-sync-status').textContent=e.message;}});
$('drive-sync-retry').addEventListener('click',async()=>{if(!state.session?.admin)return;try{await jsonPost('/api/admin/drive-sync/retry',{});await loadDriveSyncStatus();}catch(e){$('drive-sync-status').textContent=e.message;}});

async function loadWelcomeStatus(){
 if(!state.session?.admin||!state.clientId)return;
 const id=state.clientId,session=state.session;
 try{const r=await api('/api/admin/clients/'+encodeURIComponent(id)+'/welcome');if(state.session!==session||state.clientId!==id)return;
 const w=r.welcome;$('client-welcome-status').textContent=!w?'No welcome email recorded.':w.status==='sent'?'Welcome email accepted by provider for '+w.recipient+'.':'Welcome email not confirmed ('+w.status+'). Check delivery before resending.';
 }catch(e){if(state.clientId===id)$('client-welcome-status').textContent='Welcome email status unavailable.';}
}
