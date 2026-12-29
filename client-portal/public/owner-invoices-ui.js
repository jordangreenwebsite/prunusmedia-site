'use strict';
(() => {
 const root='/api/admin/invoices';
 const $id=id=>document.getElementById(id);
 let revision=0, rows=[], clients={}, active=null, ready=false;
 const dom=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;return e};
 const money=p=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100);
 const date=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const status=t=>{$id('invoice-status').textContent=t};
 const allowed=()=>state.session?.admin&&portalView()==='invoices';
 async function request(path='',method='GET',data){
  return api(root+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
 }
 function button(text,fn){const b=dom('button',text,'secondary');b.type='button';b.addEventListener('click',fn);return b}
 function ukMonth(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7)}
 function ukDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
 function currentDefaults(){
  const c=clients[$id('invoice-client').value]; if(!c)return;
  $id('invoice-recipient').value=c.recipient;
  $id('invoice-description').value=c.description;
  $id('invoice-amount').value=(c.amount_pence/100).toFixed(2);
  $id('invoice-issue').value=ukDate();$id('invoice-due').value=ukDate();
 }
 function clearForm(){
  active=null; $id('invoice-form').reset(); $id('invoice-month').value=ukMonth();
  $id('invoice-form-title').textContent='New monthly draft'; $id('invoice-edit-cancel').hidden=true;
  currentDefaults();
 }
 function formValues(){
  return {client_key:$id('invoice-client').value,month:$id('invoice-month').value,invoice_number:$id('invoice-number').value,recipient:$id('invoice-recipient').value,description:$id('invoice-description').value,amount_pence:Math.round(Number($id('invoice-amount').value)*100),issue_date:$id('invoice-issue').value,due_date:$id('invoice-due').value};
 }
 function edit(row){
  if(!allowed()||row.status!=='draft')return;
  active=row.id;$id('invoice-client').value=row.client_key;$id('invoice-month').value=row.period_start.slice(0,7);
  for(const [id,key] of [['number','invoice_number'],['recipient','recipient'],['description','description'],['issue','issue_date'],['due','due_date']])$id('invoice-'+id).value=row[key];
  if(row.invoice_number.startsWith('DRAFT-'))$id('invoice-number').value='';
  $id('invoice-amount').value=(row.amount_pence/100).toFixed(2);
  $id('invoice-form-title').textContent='Edit draft '+row.invoice_number;
  $id('invoice-edit-cancel').hidden=false;$id('invoice-number').focus();
 }
 function render(){
  const list=$id('invoice-records');list.replaceChildren();
  if(!rows.length)list.append(dom('p','No drafts created in the portal yet.','empty'));
  for(const row of rows){
   const card=dom('article',null,'portal-stat');card.append(dom('h3',(row.invoice_number.startsWith('DRAFT-')?'Number required':row.invoice_number)+' · '+clients[row.client_key].name));
   card.append(dom('strong',money(row.amount_pence),'portal-stat-number'),dom('p',date(row.period_start)+' to '+date(row.period_end)),dom('p',row.status==='draft'?'Draft, not sent':'Approved, not sent'));
   const controls=dom('div',null,'invoice-row-controls');
   if(row.status==='draft')controls.append(button('Edit',()=>edit(row)));
   controls.append(button(row.status==='draft'?'Review draft':'View / save PDF',()=>documentFor(row.id)));card.append(controls);list.append(card);
  }
 }
 function hideDoc(){
  $id('invoice-document').replaceChildren();$id('invoice-document-panel').hidden=true;
  $id('invoice-confirm').checked=false;$id('invoice-approve').hidden=true;$id('invoice-confirm-label').hidden=true;
 }
 async function documentFor(id){
  if(!allowed())return;const requestId=++revision;hideDoc();
  try{
   const data=await request('/'+id+'/document');if(requestId!==revision||!allowed())return;
   const row=data.invoice,p=data.payment, article=$id('invoice-document');
   const ornament=dom('div',null,'invoice-ornament'); ornament.setAttribute('aria-hidden','true'); ornament.append(dom('span','INVOICE','invoice-seal')); article.append(ornament);
   article.append(dom('p','PRUNUS MEDIA','invoice-brand'),dom('h2',row.status==='draft'?'DRAFT INVOICE':'INVOICE','invoice-title'),dom('p',row.invoice_number.startsWith('DRAFT-')?'Invoice number not assigned':'No. '+row.invoice_number),dom('p','Issue date: '+date(row.issue_date)),dom('p','Payment due: '+date(row.due_date)),dom('h3','INVOICE TO:'),dom('p',row.recipient,'invoice-recipient'));
   
   const table=dom('table',null,'invoice-table'), head=dom('thead'),headrow=dom('tr');for(const h of ['DESCRIPTION','TOTAL']){const th=dom('th',h);th.scope='col';headrow.append(th)}head.append(headrow);table.append(head);
   const body=dom('tbody'),tr=dom('tr'),desc=dom('td');desc.append(dom('strong',row.description),dom('p',date(row.period_start)+' to '+date(row.period_end)));tr.append(desc,dom('td',money(row.amount_pence)));body.append(tr);table.append(body);article.append(table,dom('h3','TOTAL AMOUNT DUE    '+money(row.amount_pence),'invoice-total'));
   article.append(dom('h3','SEND PAYMENTS TO:'));
   if(p)article.append(dom('p',p.bank),dom('p','Account name: '+p.account_name),dom('p','Sort code: '+p.sort_code.match(/.{2}/g).join('-')),dom('p','Account number: '+p.account_number),dom('p','Payment reference: Invoice '+row.invoice_number));else article.append(dom('p','Not configured. Save payment details before approval.'));
   article.append(dom('p','Thank you for your continued business.','invoice-thanks'),dom('p','Prunus Media | contactprunusmedia@gmail.com | prunusmedia.com','invoice-footer'));
   $id('invoice-document-panel').hidden=false;
   const canApprove=row.status==='draft'&&!!p&&!row.invoice_number.startsWith('DRAFT-');$id('invoice-confirm-label').hidden=!canApprove;$id('invoice-approve').hidden=!canApprove;
   $id('invoice-approve').onclick=async()=>{if(!allowed()||!$id('invoice-confirm').checked){status('Confirm you have reviewed the invoice first.');return}try{await request('/'+id+'/approve','POST',{confirm:true,version:data.version});await load();await documentFor(id);status('Approved. Nothing has been sent.')}catch(e){status(e.message)}};
   $id('invoice-print').hidden=row.status!=='approved';
   $id('invoice-print').onclick=()=>{if(allowed()&&row.status==='approved')window.print()};
   $id('invoice-document-panel').scrollIntoView({block:'start'});
  }catch(e){if(allowed())status(e.message)}
 }
 async function load(){
  if(!allowed())return;const requestId=++revision;status('Loading invoices…');hideDoc();
  try{
   const data=await request();if(requestId!==revision||!allowed())return;
   rows=data.rows;clients=data.clients;
   $id('invoice-settings-state').textContent=data.configured?'Payment details saved privately. Enter replacements only if they change.':'Payment details not yet configured.';
   if(!ready){$id('invoice-client').replaceChildren();for(const [key,c] of Object.entries(clients)){const opt=dom('option',c.name);opt.value=key;$id('invoice-client').append(opt)}clearForm();ready=true}
   render();status('Invoices stay private until you send them yourself.');
  }catch(e){if(requestId===revision&&allowed())status(e.message)}
 }
 function clear(){revision++;rows=[];clients={};active=null;ready=false;hideDoc();$id('invoice-records').replaceChildren();$id('invoice-payment-form').reset();$id('invoice-form').reset();status('')}
 window.loadOwnerInvoices=load;window.clearOwnerInvoices=clear;
 $id('invoice-client').addEventListener('change',currentDefaults);
 $id('invoice-edit-cancel').addEventListener('click',clearForm);
 $id('invoice-refresh').addEventListener('click',load);
 $id('invoice-document-close').addEventListener('click',hideDoc);
 $id('invoice-form').addEventListener('submit',async e=>{e.preventDefault();if(!allowed())return;try{await request(active?'/'+active:'',active?'PUT':'POST',formValues());clearForm();await load();status('Draft saved. Nothing has been sent.')}catch(err){status(err.message)}});
 $id('invoice-payment-form').addEventListener('submit',async e=>{e.preventDefault();if(!allowed())return;try{await request('/settings','PUT',Object.fromEntries(new FormData(e.target)));e.target.reset();await load();status('Payment details saved privately.')}catch(err){status(err.message)}});
})();
