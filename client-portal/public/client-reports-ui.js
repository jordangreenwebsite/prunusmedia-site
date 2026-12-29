'use strict';
let reportsGeneration=0,reportClient='';
function clearClientReports(){reportsGeneration++;reportClient='';$('report-list')?.replaceChildren();$('report-settings')?.replaceChildren();}
function reportButton(parent,label,action){const b=add(parent,'button',label,'secondary');b.type='button';b.addEventListener('click',()=>void action(b));return b;}
function reportField(parent,label,type,value,options){const l=add(parent,'label',label);const f=add(l,type==='textarea'?'textarea':options?'select':'input');if(options)for(const [v,t] of options){const o=add(f,'option',t);o.value=v;}else if(type!=='textarea')f.type=type;f.value=value??'';return f;}
function reportLink(parent,id,label){const a=add(parent,'a',label,'secondary report-download');a.href='/api/client-reports/pdf/'+encodeURIComponent(id);return a;}
async function reportAction(path,data,button,refresh=true){button.disabled=true;try{await jsonPost(path,data);if(refresh)await loadClientReports(true);}catch(e){$('reports-message').textContent=e.message;}finally{button.disabled=false;}}
function renderReportSettings(settings,client){
 const root=$('report-settings');root.replaceChildren();
 const panel=add(root,'section',null,'panel');add(panel,'h2','Reporting schedule');
 const form=add(panel,'div',null,'form-stack');
 const s=settings||{};
 const cadence=reportField(form,'Automatic reports','',s.cadence??0,[[0,'Off / manual only'],[1,'Monthly'],[4,'Every four months']]);
 const anchor=reportField(form,'First due date','date',s.anchor_date||new Date().toISOString().slice(0,10));
 const kind=reportField(form,'Report type','',s.kind||'care',[['seo','SEO performance'],['care','Website care']]);
 const theme=reportField(form,'Brand colours','',s.theme||'prunus',[['prunus','Cream and green'],['roofing','Roofing blue'],['detailing','Detailing charcoal and aqua'],['training','Training sage'],['caring','Caring green and pink'],['pawprints','Pawprints sage and cream']]);
 const format=reportField(form,'Layout','',s.format||'visual',[['visual','Visual / fewer words'],['detailed','Detailed SEO']]);
 const recipient=reportField(form,'Approved client contact email (optional default)','email',s.recipient||'');
 reportButton(form,'Save schedule',b=>reportAction('/api/client-reports/settings',{client_id:client,cadence:Number(cadence.value),anchor_date:anchor.value,kind:kind.value,theme:theme.value,format:format.value,recipient:recipient.value},b));
 const due=reportField(form,'Generate report for due date','date',new Date().toISOString().slice(0,10));
 reportButton(form,'Generate draft',b=>reportAction('/api/client-reports/generate',{client_id:client,due_date:due.value},b));
 const archive=add(panel,'details');add(archive,'summary','Archive existing report PDF');
 const uploadDate=reportField(archive,'Original report date','date','');const file=reportField(archive,'Original PDF','file','');file.accept='application/pdf';
 reportButton(archive,'Import original',async b=>{if(!file.files?.[0])return;$('reports-message').textContent='';b.disabled=true;try{const fd=new FormData();fd.set('client_id',client);fd.set('due_date',uploadDate.value);fd.set('file',file.files[0]);await api('/api/client-reports/import',{method:'POST',body:fd});await loadClientReports(true);}catch(e){$('reports-message').textContent=e.message;}finally{b.disabled=false;}});
}
function renderClientReports(data,client){
 const root=$('report-list');root.replaceChildren();$('report-settings').hidden=!state.session.admin;
 if(state.session.admin)renderReportSettings(data.settings,client);
 if(!data.reports.length){add(root,'p','No reports in the last 12 months yet.','subtle');return;}
 for(const r of data.reports){
  const box=add(root,'article',null,'panel');add(box,'h2',(r.kind==='seo'?'SEO report':'Website report')+' · '+r.due_date);
  if(r.status!=='historical')add(box,'p',r.period_start+' to '+r.period_end,'subtle');
  add(box,'p',r.status==='draft'?'Awaiting your review':r.status==='approved'?(r.provider_id?'Delivery requires reconciliation':'Approved for delivery'):r.status==='sent'?'Accepted by email provider':'Original archived report','subtle');
  const pdf=reportLink(box,r.id,r.status==='draft'?'Download draft PDF':'Download report PDF');
  if(state.session.admin&&r.status==='approved'&&!r.provider_id)reportButton(box,'Withdraw approval',b=>reportAction('/api/client-reports/reopen/'+r.id,{revision:r.revision},b));
  if(state.session.admin&&r.status==='draft'){
   const fields=add(box,'div',null,'form-stack');
   const summary=reportField(fields,'Owner summary / work completed','textarea',r.summary);
   const next=reportField(fields,'Next steps','textarea',r.next_steps);
   const recipient=reportField(fields,'Recipient (must be an existing client contact)','email',r.recipient||data.settings?.recipient);
   const subject=reportField(fields,'Email subject','text',r.subject||'Your website performance report');
   const body=reportField(fields,'Email message','textarea',r.email_body||"Hi,\n\nHere's your latest website report. Let me know if you'd like to talk through any of the results.\n\nJordan");
   reportButton(fields,'Save draft and email',b=>reportAction('/api/client-reports/edit/'+r.id,{revision:r.revision,summary:summary.value,next_steps:next.value,recipient:recipient.value,subject:subject.value,email_body:body.value},b));
   if(r.recipient&&r.subject&&r.email_body){const review=add(box,'div',null,'report-approval');add(review,'p','Saved recipient: '+r.recipient);add(review,'p','Saved subject: '+r.subject);add(review,'p',r.email_body,'report-email-preview');
    const approve=reportButton(review,'Approve saved PDF & email',async b=>{if(!confirm('Approve the saved report and email to '+r.recipient+'? It will be sent during UK working hours. Save any edits before approving.'))return;await reportAction('/api/client-reports/approve/'+r.id,{revision:r.revision,confirm:true},b);});approve.disabled=true;pdf.addEventListener('click',()=>{approve.disabled=false;});add(review,'p','Open the saved PDF before approving.','subtle');}
  }
 }
}
async function loadClientReports(force=false){
 const client=state.clientId,session=state.session;if(!client||!session||portalView()!=='reports')return;
 if(!force&&reportClient===client)return;
 clearClientReports();reportClient=client;const ticket=reportsGeneration;
 $('reports-message').textContent='Loading reports…';
 try{const result=await api('/api/client-reports?client='+encodeURIComponent(client));if(ticket!==reportsGeneration||state.session!==session||state.clientId!==client||portalView()!=='reports')return;$('reports-message').textContent='';renderClientReports(result,client);}
 catch(e){if(ticket===reportsGeneration){reportClient='';$('reports-message').textContent=e.message;}}
}
