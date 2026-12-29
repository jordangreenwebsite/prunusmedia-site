'use strict';
const $ = id => document.getElementById(id);
const state = { email: '', session: null, clientId: null, dashboard: null };
function element(tag, text, className) {
  const e = document.createElement(tag);
  if (text !== undefined && text !== null) e.textContent = String(text);
  if (className) e.className = className;
  return e;
}
function add(parent, tag, text, className) { const e = element(tag,text,className); parent.append(e); return e; }
function showMessage(id, text, bad = false) {
  const e = $(id); e.textContent = text || ''; e.classList.toggle('error', bad);
}
function date(value) {
  if (!value) return '';
  const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
}
async function api(path, opts = {}) {
  const sessionAtRequest=state.session;
  const response = await fetch(path,{credentials:'same-origin',...opts});
  const result = await response.json().catch(()=>({ok:false,error:'Unexpected server response.'}));
  if(response.status===401&&sessionAtRequest&&state.session===sessionAtRequest&&path!=='/api/auth/verify'&&path!=='/api/auth/password'){
    state.session=null;state.dashboard=null;state.clientId=null;
    showLoginMethod('email');openLogin();showMessage('login-message','Your session expired. Please sign in again.',true);
  }
  if (!response.ok || !result.ok) throw Error(result.error || 'Request failed.');
  return result;
}
function jsonPost(path,data, method = 'POST') {
  return api(path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
}
function value(form, name) { return String(new FormData(form).get(name) || '').trim(); }
function busy(button, isBusy) {
  button.disabled = isBusy;
  if (isBusy) button.dataset.before = button.textContent;
  button.textContent = isBusy ? 'Sending…' : (button.dataset.before || button.textContent);
}
function showLoginMethod(method){
  $('email-form').hidden=method!=='email';
  $('code-form').hidden=method!=='code';
  $('password-form').hidden=method!=='password';
  $('password-choice').hidden=method!=='email';
  if(method!=='password')$('owner-password').value='';
  if(method!=='code'){$('code').value='';$('new-owner-password').value='';}
}
function openLogin() {
  const domainToken=$('business-domain-token');if(domainToken){domainToken.textContent='';domainToken.hidden=true;}
  if(typeof clearOwnerInvoices==='function')clearOwnerInvoices();
  if(typeof clearClientReports==='function')clearClientReports();
  if(typeof clearClientPerformance==='function')clearClientPerformance();
  if(typeof clearLanguageStats==='function')clearLanguageStats();
  $('login-panel').hidden = false; $('dashboard-panel').hidden = true; $('logout').hidden = true;
  const label=$('portal-header-label');
  if(label)label.textContent='PRUNUS MEDIA · UK TRADE WEBSITES';
  const footer=$('portal-footer-label');
  if(footer)footer.textContent='Prunus Media & UK Trade Websites · Secure client workspace';
  document.title='Client sign in | Prunus Media & UK Trade Websites';
}
async function loadNotifications() {
  const root=$('notification-errors');root.replaceChildren();
  try {
    const result=await api('/api/admin/notifications');
    if(!result.failed.length){add(root,'p','No failed email alerts recorded.','empty');return;}
    for(const n of result.failed){
      const box=add(root,'div',null,'item');
      add(box,'strong',(n.client_name||'Prunus')+' · '+n.event);
      add(box,'p',n.error_message||'Email delivery failed');
      add(box,'span',date(n.created_at),'meta');
    }
  } catch(err) {add(root,'p','Unable to load delivery alerts.','empty');}
}
async function loadSession() {
  try {
    state.session = await api('/api/session');
    if (!state.session.clients.length && !state.session.admin) {
      openLogin();showMessage('login-message','Your account has no active business assigned.',true);return;
    }
    $('login-panel').hidden = true; $('dashboard-panel').hidden = false; $('logout').hidden = false;
    // Keep the signed-in experience agency-neutral. Both brands meet only at sign-in.
    const label=$('portal-header-label');
    if(label)label.textContent='YOUR WEBSITE WORKSPACE';
    const footer=$('portal-footer-label');
    if(footer)footer.textContent='Secure website client workspace';
    document.title='Client workspace | Your website';
    $('admin-panel').hidden = !state.session.admin;
    if(state.session.admin) { await loadNotifications(); await loadAgencyOverview(); }
    $('enquiries').hidden=state.session.admin;
    const hasClients=state.session.clients.length>0;
    $('client-picker').disabled=!hasClients;
    $('back-to-website').hidden=!hasClients;
    document.querySelector('.two-col').hidden=!hasClients;
    $('editorial').hidden=!hasClients;
    $('seo').hidden=!hasClients;
    $('uploads').hidden=!hasClients;
    $('requests-panel').hidden=!hasClients;
    $('profile').hidden=!hasClients;
    updateWorkspaceNavigation();
    if(!hasClients) {
      $('business-title').textContent='Create your first client';
      $('business-subtitle').textContent='No websites have been connected yet. Use the agency admin form below to add your first client.';
      await loadCompactCalendar();
      if(window.portalPagesReady)window.portalPagesReady();
      return;
    }
    const picker = $('client-picker'); picker.replaceChildren();
    for (const client of state.session.clients) {
      const option = element('option', client.name);
      option.value=client.id; picker.append(option);
    }
    const slug=new URL(location.href).searchParams.get('site');
    const requested=state.session.clients.find(c=>c.slug===slug);
    if (!state.clientId || !state.session.clients.some(c=>c.id===state.clientId)) state.clientId=(requested||state.session.clients[0]).id;
    picker.value=state.clientId;
    await loadDashboard();
    if(window.portalPagesReady)window.portalPagesReady();
  } catch { state.session=null;openLogin(); }
}
async function loadDashboard() {
  if (!state.clientId) return;
  try {
    const data=await api('/api/dashboard?client='+encodeURIComponent(state.clientId));
    state.dashboard=data;
    $('business-title').textContent=data.client.name;
    $('business-subtitle').textContent=data.client.domain?'Your website: '+data.client.domain:'Pre-launch workspace · website not connected';
    const back=$('back-to-website');
    // Domain comes from the authorised account record, never from a URL query string.
    const domain=String(data.client.domain||'').toLowerCase();
    const validDomain=/^(?=.{4,200}$)[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(domain) && !domain.includes('..');
    back.hidden=!validDomain;
    if(validDomain) back.href='https://'+domain+'/';
    $('enquiries').hidden=!data.can_manage_enquiries;
    renderLeads(data.leads);
    renderCustomers(data.customers||[]);
    renderRequests(data.requests);
    renderProfile(data);
    await loadExtended();

    if(state.session.admin) renderAgencyOverview();
    if(window.portalBusinessDataReady)window.portalBusinessDataReady();
  } catch (e) { showMessage('change-message',e.message,true); }
}
function ukWhatsApp(phone) {
  let digits=String(phone||'').replace(/\D/g,'');
  if (digits.startsWith('0044')) digits=digits.slice(2);
  else if (/^07\d{9}$/.test(digits)) digits='44'+digits.slice(1);
  return /^447\d{9}$/.test(digits) ? digits : null;
}
function contactAction(parent, title, href, className, newWindow = false) {
  const a=add(parent,'a',title,'contact-action '+className);
  a.href=href;
  if(newWindow) {a.target='_blank';a.rel='noopener noreferrer';}
  return a;
}
// Owner-only actions. Both the per-website and combined inbox use the same API.
function addEnquiryTriage(parent,lead,refresh){
  if(!state.session?.admin)return;
  const controls=add(parent,'div',null,'contact-actions');
  const message=add(controls,'span','','meta');
  const actions=lead.triage&&lead.triage!=='active'?[['Restore','restore']]:[['Delete','delete'],['Mark spam','spam']];
  for(const [label,action] of actions){
    const button=add(controls,'button',label,'secondary enquiry-triage-action');button.type='button';
    button.disabled=!!lead.is_customer&&action!=='restore';
    if(button.disabled)button.title='Remove from Customers first';
    button.addEventListener('click',async()=>{
      if(action==='spam'&&!confirm('Mark as spam? Future submissions from this exact email to this website will go to Spam.'))return;
      for(const b of controls.querySelectorAll('button'))b.disabled=true;
      try{await jsonPost('/api/leads/'+encodeURIComponent(lead.id)+'/triage',{action},'PATCH');await refresh();}
      catch(e){message.textContent=e.message;for(const b of controls.querySelectorAll('button'))b.disabled=false;}
    });
  }
}
function renderLeads(leads) {
  const statuses=['new','contacted','dealt-with'];
  const totals=Object.fromEntries(statuses.map(s=>[s,leads.filter(l=>l.status===s).length]));
  $('lead-count').textContent=String(leads.length);
  $('pipeline-summary').textContent=totals.new+' new · '+totals.contacted+' contacted · '+totals['dealt-with']+' dealt with';
  const filter=$('lead-filter').value;
  const shown=filter==='all'?leads:leads.filter(l=>l.status===filter);
  const root=$('lead-list'); root.replaceChildren();
  if (!shown.length) {
    add(root,'p',leads.length?'No enquiries in this stage.':'No saved enquiries yet. New submissions will appear when the website form is connected.','empty');
    return;
  }
  for (const lead of shown) {
    const box=add(root,'article',null,'item lead-card');
    const top=add(box,'div',null,'row');
    add(top,'strong',lead.full_name);
    add(top,'span',(lead.status||'new').replace(/-/g,' '),'tag');
    add(box,'div',date(lead.created_at)+' · '+(lead.service||'Website enquiry')+(lead.postcode?' · '+lead.postcode:''),'meta');
    if(lead.message) add(box,'p',lead.message);
    if(lead.source_page) add(box,'div','Page: '+lead.source_page,'meta');
    const contacts=add(box,'div',null,'contact-actions');
    const phone=String(lead.phone||'').trim();
    const phoneHref=phone.replace(/[^+\d]/g,'');
    const email=String(lead.email||'').trim();
    const wa=ukWhatsApp(phone);
    if (wa) contactAction(contacts,'WhatsApp','https://wa.me/'+wa,'whatsapp',true);
    if (/^\+?\d{9,15}$/.test(phoneHref)) contactAction(contacts,'Call','tel:'+phoneHref,'call');
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      contactAction(contacts,'Email','mailto:'+encodeURIComponent(email).replace(/%40/g,'@')+'?subject='+encodeURIComponent('Re: Your website enquiry'),'email');
    if (!contacts.children.length) add(contacts,'span','No direct contact details supplied.','meta');
    const workflow=add(box,'div',null,'lead-workflow');
    const label=add(workflow,'label','Progress');
    const select=add(label,'select');
    select.setAttribute('aria-label','Progress for '+lead.full_name);
    for(const status of statuses){
      const option=element('option',status.replace(/-/g,' '));
      option.value=status;
      select.append(option);
    }
    select.value=statuses.includes(lead.status)?lead.status:'new';
    const asCustomer=add(workflow,'button',lead.is_customer?'✓ In customers':'+ Add to customers','secondary');
    asCustomer.type='button';
    asCustomer.setAttribute('aria-pressed',String(!!lead.is_customer));
    asCustomer.addEventListener('click',async()=>{
      const addCustomer=!lead.is_customer;
      asCustomer.disabled=true;
      try{
        await api('/api/leads/'+encodeURIComponent(lead.id)+'/customer',{method:addCustomer?'POST':'DELETE'});
        lead.is_customer=addCustomer?1:0;
        const customers=state.dashboard.customers||[];
        if(addCustomer&&!customers.some(c=>c.id===lead.id))customers.unshift({...lead,customer_since:new Date().toISOString()});
        if(!addCustomer){const i=customers.findIndex(c=>c.id===lead.id);if(i>=0)customers.splice(i,1);}
        state.dashboard.customers=customers;
        renderLeads(state.dashboard.leads);
        renderCustomers(customers);
      }catch(e){asCustomer.disabled=false;asCustomer.textContent=e.message;}
    });
    if(state.session?.admin&&state.dashboard?.can_manage_enquiries)addEnquiryTriage(box,lead,loadDashboard);
    const message=add(workflow,'span','','meta');
    select.addEventListener('change',async()=>{
      const previous=lead.status;
      select.disabled=true;
      message.textContent='Saving…';
      try {
        await jsonPost('/api/leads/'+encodeURIComponent(lead.id)+'/status',{status:select.value},'PATCH');
        lead.status=select.value;
        message.textContent='Saved';
        renderLeads(state.dashboard.leads);
      } catch(err) {
        select.value=previous;
        message.textContent=err.message;
        message.classList.add('error');
        select.disabled=false;
      }
    });
  }
}
function renderCustomers(customers){
  const list=$('customer-list'),count=$('customer-count');
  if(!list||!count)return;
  list.replaceChildren();
  count.textContent=customers.length+' customers';
  if(!customers.length){add(list,'p','No customers added yet. Open Enquiries and select Add to customers when someone becomes a customer.','empty');return;}
  for(const customer of customers){
    const card=add(list,'article',null,'item lead-card');
    add(card,'strong',customer.full_name||'Customer');
    add(card,'p',(customer.service||'Website booking')+' · '+date(customer.customer_since),'meta');
    if(customer.postcode)add(card,'p',customer.postcode,'meta');
    const links=add(card,'div',null,'contact-actions');
    const phone=String(customer.phone||'').trim();
    const tel=phone.replace(/[^+\d]/g,'');
    const email=String(customer.email||'').trim();
    if(/^\+?\d{9,15}$/.test(tel))contactAction(links,'Call','tel:'+tel,'call');
    if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))contactAction(links,'Email','mailto:'+encodeURIComponent(email).replace(/%40/g,'@'),'email');
    const wa=ukWhatsApp(phone);
    if(wa)contactAction(links,'WhatsApp','https://wa.me/'+wa,'whatsapp',true);
  }
}
// A client-scoped work request stores the tracker as readable, pipe-separated rows.
// Status | organisation | date | activity | optional verified source URL
function renderBacklinks(root, item) {
  const rows = (item.body || '').split('\n').map(line => line.split('|').map(v => v.trim()));
  const card = add(root, 'article', null, 'item');
  add(card, 'h3', 'Backlink tracker');
  add(card, 'p', 'Updated ' + date(item.updated_at) + ' · Includes backlink and referral enquiries', 'meta');
  const stats = add(card, 'div', null, 'portal-stat-grid');
  for (const [label, statuses] of [['Live links', ['Live']], ['Accepted', ['Accepted']], ['Awaiting reply', ['Sent']], ['To do', ['Planned', 'Needs access']]]) {
    const metric = add(stats, 'div', null, 'portal-stat');
    add(metric, 'span', label, 'portal-stat-label');
    add(metric, 'strong', String(rows.filter(row => statuses.includes(row[0]) && row[1]).length), 'portal-stat-number');
  }
  for (const status of ['Live', 'Accepted', 'Sent', 'Needs access', 'Planned', 'Bounced', 'Declined', 'Removed']) {
    const group = rows.filter(row => row[0] === status && row[1]);
    if (!group.length && ['Needs access','Planned','Bounced','Declined','Removed'].includes(status)) continue;
    const section = add(card, 'details');
    section.open = group.length > 0;
    const summary = add(section, 'summary');
    add(summary, 'strong', ({Planned:'Planned directory submissions','Needs access':'Needs business account access',Bounced:'Email delivery failed',Live:'Live links', Accepted:'Accepted · awaiting publication', Sent:'Sent · awaiting reply'}[status] || status) + ' (' + group.length + ')');
    for (const [,name,when,note,url] of group) {
      const entry = add(section,'div',null,'item');
      add(entry,'strong',name);
      add(entry,'div',[when,note].filter(Boolean).join(' · '),'meta');
      if (['Live', 'Needs access', 'Planned'].includes(status) && url) {
        try {
          const target = new URL(url);
          if (target.protocol !== 'https:' || target.username || target.password) continue;
          const link = add(entry,'a',(status === 'Live' ? 'View live link on ' : 'View directory on ') + target.hostname);
          link.href = target.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        } catch { /* Invalid source stays plain text. */ }
      }
    }
  }
}

function renderRequests(requests) {
  const root=$('request-list'); root.replaceChildren();
  if (!requests.length) { add(root,'p','No website changes or blog drafts submitted yet.','empty');return; }
  for (const item of requests) {
    if (String(item.id).startsWith('backlinks-')) {
      renderBacklinks(root, item);
      continue;
    }
    const box=add(root,'article',null,'item');
    const top=add(box,'div',null,'row');
    add(top,'strong',item.title);
    add(top,'span',item.status.replace(/-/g,' '),'tag');
    add(box,'div',(item.type==='blog'?'Content request':'Website change')+' · '+date(item.created_at),'meta');
    if(item.page_url) add(box,'p','Page: '+item.page_url);
    if(item.body) add(box,'p',item.body.length>250?item.body.slice(0,250)+'…':item.body);
    if(item.file_name) {
      const link=add(box,'a','Download '+item.file_name+' (PDF)');
      link.href='/api/files/'+encodeURIComponent(item.id);
      link.rel='nofollow';
      link.download=item.file_name;
    }
    for(const file of item.attachments||[]){
      const link=add(box,'a','Download '+file.file_name);
      link.href='/api/content-attachments/'+file.id;
      link.rel='nofollow';link.download=file.file_name;
      link.className='portal-request-attachment';
    }
    if(item.staff_note) add(box,'p','Prunus update: '+item.staff_note);
    if(state.session.admin) {
      const form=add(box,'form',null,'admin-update');
      const statuses=['open','working','awaiting-approval','complete'];
      const select=add(form,'select');select.setAttribute('aria-label','Request status');
      for(const status of statuses){const opt=element('option',status.replace(/-/g,' '));opt.value=status;select.append(opt);}
      select.value=item.status;
      const input=add(form,'input');input.setAttribute('aria-label','Update to client');input.placeholder='Progress note';input.maxLength=1000;input.value=item.staff_note||'';
      const button=add(form,'button','Update','secondary');button.type='submit';
      form.addEventListener('submit',async e=>{
        e.preventDefault();busy(button,true);
        try { await jsonPost('/api/admin/requests/'+item.id,{status:select.value,staff_note:input.value},'PATCH');await loadDashboard(); }
        catch(err) { alert(err.message); } finally {busy(button,false);}
      });
    }
  }
}
function renderProfile(data) {
  const root=$('profile-details'); root.replaceChildren();
  add(root,'p','Business: '+data.client.name);
  add(root,'p','Website: '+(data.client.domain||'Not connected'));
  add(root,'p','Contact email: '+data.client.contact_email);
  if (state.session.admin && data.sites.length) {
    const section=add(root,'div',null);
    add(section,'p','Site integration (admin only): '+data.sites[0].domain);
    const button=add(section,'button','Rotate site integration token','secondary');
    button.addEventListener('click',async()=>{
      if(!confirm('Rotate this token? The current website integration will stop storing leads until its secret is updated.'))return;
      button.disabled=true;
      try {
        const r=await jsonPost('/api/admin/sites/'+data.sites[0].id+'/rotate',{});
        displayToken(r.ingest_token);
      } catch(e) { alert(e.message); } finally {button.disabled=false;}
    });
  }
}
function displayToken(token) {
  const el=$('integration-token');el.hidden=false;el.replaceChildren();
  add(el,'strong','Site integration token (shown once):');
  add(el,'div',token);
  add(el,'p','Save this as PORTAL_INGEST_TOKEN in the website Cloudflare Pages secrets. Do not share it or put it in HTML. Reloading hides it.');
}
$('email-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type=submit]');
  state.email=value(form,'email').toLowerCase();
  busy(button,true);
  try {
    const data=await jsonPost('/api/auth/request-code',{email:state.email});
    showLoginMethod('code');
    showMessage('login-message',data.message);$('code').focus();
  } catch(err){showMessage('login-message',err.message,true);}
  finally{busy(button,false);}
});
$('code-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type=submit]');
  busy(button,true);
  try {
    const password=$('new-owner-password').value,payload={email:state.email,code:value(form,'code')};
    if(password)payload.password=password;
    await jsonPost('/api/auth/verify',payload);$('code').value='';$('new-owner-password').value='';showLoginMethod('email');await loadSession();
  }
  catch(err){showMessage('login-message',err.message,true);}
  finally{busy(button,false);}
});
$('change-email').addEventListener('click',()=>{
  showLoginMethod('email');showMessage('login-message','');
});
$('password-choice').addEventListener('click',()=>{
  $('owner-email').value=$('email').value;showLoginMethod('password');$('owner-email').focus();
});
$('password-use-code').addEventListener('click',()=>{
  $('email').value=$('owner-email').value;showLoginMethod('email');$('email').focus();
});
$('password-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type=submit]');
  busy(button,true);
  try{
    await jsonPost('/api/auth/password',{email:value(form,'email'),password:$('owner-password').value});
    showLoginMethod('email');await loadSession();
  }catch(err){showMessage('login-message',err.message,true);}
  finally{$('owner-password').value='';busy(button,false);}
});
$('logout').addEventListener('click',async()=>{
  try{await jsonPost('/api/auth/logout',{});}catch{}
  state.session=null;state.clientId=null;showMobileMore(false);showLoginMethod('email');openLogin();showMessage('login-message','Signed out.');
});
$('client-picker').addEventListener('change',async e=>{state.clientId=e.target.value;await loadDashboard();});
$('lead-filter').addEventListener('change',()=>{if(state.dashboard)renderLeads(state.dashboard.leads);});
$('change-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');
  busy(btn,true);
  try {
    const result=await jsonPost('/api/requests/change',{client_id:state.clientId,title:value(form,'title'),page_url:value(form,'page_url'),body:value(form,'body')});
    form.reset();showMessage('change-message',result.message);await loadDashboard();
  } catch(err){showMessage('change-message',err.message,true);}
  finally{busy(btn,false);}
});
$('blog-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');
  const data=new FormData(form);data.set('client_id',state.clientId);
  if(!String(data.get('body')||'').trim() && (!data.get('file')||!data.get('file').size)){showMessage('blog-message','Add your complete blog text or choose a PDF.',true);return;}
  busy(btn,true);
  try {
    const result=await api('/api/requests/blog',{method:'POST',body:data});
    form.reset();showMessage('blog-message',result.message);await loadDashboard();
  } catch(err){showMessage('blog-message',err.message,true);}
  finally{busy(btn,false);}
});
$('client-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');
  busy(btn,true);
  try{
    const data=Object.fromEntries(new FormData(form).entries());
    // The server independently validates and normalises the full pasted URL.
    // Keeping the original here means error messages refer to exactly what was entered.
    const result=await jsonPost('/api/admin/clients',data);
    if(result.ingest_token)displayToken(result.ingest_token);else $('integration-token').hidden=true;form.reset();
    const mailStatus=result.welcome_status==='sent'?' Welcome email accepted by the email provider.':result.welcome_status==='held'||result.welcome_status==='queued'?' Welcome email not confirmed; check delivery before retrying.':'';
    showMessage('admin-message',(result.ingest_token?'Client created. The owner can sign in; connect the website secret when ready.':'Client created. They can sign in and upload files now.')+mailStatus);
    state.clientId=result.client_id;await loadSession();
  }catch(err){showMessage('admin-message',err.message,true);}finally{busy(btn,false);}
});
$('member-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');
  busy(btn,true);
  try{await jsonPost('/api/admin/members',{client_id:$('team-business-select').value,email:value(form,'email')});form.reset();showMessage('member-message','Team member can now sign in to that business with their email code.');}
  catch(err){showMessage('member-message',err.message,true);}finally{busy(btn,false);}
});
loadSession();
