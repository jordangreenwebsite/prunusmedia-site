// Shared intake for the two owner sites still using Formspree. Domain, not a
// visitor-supplied destination, determines the workspace and notification email.
import { spamReason } from './enquiry-spam.js';
import { notifyOwnedEnquiry } from './owned-enquiry-mail.js';
const configs={
  'mysweetpeaflowers.com':{action:'sweetpea-contact',success:'/contact-us/?enquiry=sent',fallback:'mysweetpeaflowers@gmail.com',clientRecipient:'mysweetpeaflowers@gmail.com',defaultService:'Flower enquiry',extras:{event_date:'Requested date',quantity:'Approximate quantity',collection:'Collection or delivery enquiry'}},
  'caringcompanionspetcare.co.uk':{action:'caring-contact',success:'/contact/?enquiry=sent',fallback:'caringcompanionspetsitting@outlook.com',clientRecipient:'caringcompanionspetsitting@outlook.com',defaultService:'Pet care enquiry',extras:{'services[]':'Services selected',selected_services_summary:'Service summary',guide_price_summary:'Guide price',number_of_pets:'Number of pets',pet_type:'Pet type',pet_names_breeds_ages:'Pet names, breeds and ages',about_pets:'About the pets',frequency:'Frequency',preferred_start_date:'Preferred start date',dates_times:'Dates and times',cancellation_policy_accepted:'Cancellation policy accepted'}},
  'uktradewebsites.co.uk':{action:'utw-contact',success:'/thank-you/',fallback:'uktradewebsites@gmail.com',defaultService:'Website enquiry',extras:{business:'Business',package:'Selected package'}},
  'jpipercleaning.com':{action:'jpc-contact',success:'/request-a-quote/?enquiry=sent',fallback:'jpipercleaning@gmail.com',defaultService:'Cleaning enquiry',extras:{company:'Company',property_type:'Property type',location:'Location',number_of_sites:'Number of sites',frequency:'Frequency',storeys:'Storeys',selected_service_windows:'Window cleaning',selected_service_gutters:'Gutter cleaning',selected_service_fascia:'Fascia cleaning',selected_service_pressure:'Pressure washing',small_windows:'Small windows',standard_windows:'Standard windows',large_windows_doors:'Large windows and doors',bay_windows:'Bay windows',velux_windows:'Velux windows',window_clean_type:'Window clean type',window_frequency:'Window frequency',last_professional_window_clean:'Last professional clean',window_condition:'Window condition',window_access:'Window access',conservatory_roof:'Conservatory roof',gutter_metres:'Gutter metres',fascia_soffit_metres:'Fascia/soffit metres',pressure_washing_sq_m:'Pressure washing area',pressure_washing_condition:'Pressure washing condition',property_address:'Property address',customer_notes:'Customer notes',pricing_region:'Pricing region',quote_status:'Quote status',estimated_first_visit:'Estimated first visit',estimated_regular_window_clean:'Estimated regular clean',quote_breakdown:'Quote breakdown',source_page_title:'Page title',form_type:'Form type'}}
};
const clean=(value,max)=>String(value||'').trim().slice(0,max);
const emailValid=value=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
async function readBody(request){
  if(!request.body||Number(request.headers.get('content-length')||0)>32000)throw Error('size');
  const reader=request.body.getReader();let size=0,raw='';const decoder=new TextDecoder();
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>32000){await reader.cancel();throw Error('size');}raw+=decoder.decode(value,{stream:true});}
  return new URLSearchParams(raw+decoder.decode());
}
export async function ownedPublicEnquiry(request,env){
  const origin=request.headers.get('origin')||'';
  let host='',domain='',cfg;
  try{const u=new URL(origin);host=u.hostname;domain=host.replace(/^www\./,'');cfg=configs[domain];if(u.protocol!=='https:'||u.origin!==origin||!cfg||![domain,'www.'+domain].includes(host))cfg=null;}catch{}
  const reply=(status,error)=>{
    const headers={'cache-control':'no-store','x-content-type-options':'nosniff','vary':'Origin'};
    if(cfg)headers['access-control-allow-origin']=origin;
    if(!error&&cfg&&!(request.headers.get('accept')||'').includes('application/json'))return new Response(null,{status:303,headers:{...headers,location:origin+cfg.success}});
    return new Response(JSON.stringify(error?{ok:false,error,message:error}:{ok:true,message:'Your enquiry has been received.'}),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
  };
  if(!cfg)return reply(403,'Origin not permitted.');
  if(request.method!=='POST')return reply(405,'Method not permitted.');
  if(!env.PRUNUS_TURNSTILE_SECRET||!env.AUTH_PEPPER||!env.DB)return reply(503,'Online enquiries are temporarily unavailable. Please email '+cfg.fallback+'.');
  if(!(request.headers.get('content-type')||'').startsWith('application/x-www-form-urlencoded'))return reply(415,'Invalid form format.');
  let data;try{data=await readBody(request);}catch{return reply(400,'Invalid form.');}
  if(clean(data.get('_gotcha'),100)||clean(data.get('company_fax'),100))return reply(200);
  const name=clean(data.get('name'),120),email=clean(data.get('email'),254),phone=clean(data.get('phone'),50),postcode=clean(data.get('postcode'),20);
  if(name.length<2||!emailValid(email)||(domain==='jpipercleaning.com'&&phone&&!/^[+()\d .-]{7,50}$/.test(phone)))return reply(400,'Please enter your name and valid contact details.');
  if(domain==='jpipercleaning.com'&&data.get('form_type')!=='Domestic Quote Calculator'&&!clean(data.get('message'),4000))return reply(400,'Please tell us how we can help.');
  if(domain==='caringcompanionspetcare.co.uk'&&(!/^[+()\d .-]{7,50}$/.test(phone)||!postcode||!data.getAll('services[]').some(v=>clean(v,100))||data.get('cancellation_policy_accepted')!=='Yes'))return reply(400,'Please check your contact details, selected services and cancellation policy.');
  if(domain==='mysweetpeaflowers.com'&&!clean(data.get('message'),4000))return reply(400,'Please tell us what flowers you are looking for.');
  const id=clean(data.get('external_id'),100)||crypto.randomUUID();
  if(!/^[a-f0-9-]{36}$/i.test(id))return reply(400,'Invalid submission reference.');
  const rows=(await env.DB.prepare("SELECT s.id,s.client_id,c.domain,c.name FROM sites s JOIN clients c ON c.id=s.client_id WHERE c.active=1 AND s.active=1 AND lower(c.domain) IN (?,?) AND lower(s.domain) IN (?,?)").bind(domain,'www.'+domain,domain,'www.'+domain).all()).results;
  if(rows.length!==1)return reply(503,'Online enquiries are temporarily unavailable. Please email '+cfg.fallback+'.');
  const site=rows[0];
  if(await env.DB.prepare('SELECT id FROM leads WHERE site_id=? AND external_id=?').bind(site.id,id).first())return reply(200);
  const ip=clean(request.headers.get('cf-connecting-ip')||'unknown',100),enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(env.AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac=await crypto.subtle.sign('HMAC',key,enc.encode(domain+':enquiry:'+ip));
  const hash=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join(''),window=Math.floor(Date.now()/3600000);
  const rate=await env.DB.prepare('INSERT INTO otp_ip_limits (ip_hash,window_start,requests) VALUES (?,?,1) ON CONFLICT(ip_hash,window_start) DO UPDATE SET requests=requests+1 RETURNING requests').bind(hash,window).first();
  if(rate.requests>8)return reply(429,'Too many enquiries. Please try again later.');
  const challenge=clean(data.get('cf-turnstile-response'),2048);
  if(!challenge)return reply(400,'Please complete the security check.');
  try{
    const body=new URLSearchParams({secret:env.PRUNUS_TURNSTILE_SECRET,response:challenge});
    if(ip!=='unknown')body.set('remoteip',ip);
    const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body,signal:AbortSignal.timeout(8000)});
    if(!r.ok)return reply(503,'Security verification temporarily unavailable.');
    const v=await r.json();
    if(v.success!==true||v.hostname!==host||v.action!==cfg.action)return reply(400,'Security check failed. Please try again.');
  }catch{return reply(503,'Security verification temporarily unavailable.');}
  let source='/';
  try{const u=new URL(data.get('source_page')||'/',origin);if(u.origin===origin&&u.pathname.length<=300)source=u.pathname;}catch{}
  const service=clean(data.get('service'),160)||cfg.defaultService;
  const rawMessage=clean(data.get('message'),4000);
  const extras=Object.entries(cfg.extras).map(([k,label])=>{const v=clean(data.getAll(k).join(', '),k==='quote_breakdown'?1800:300);return v?label+': '+v:'';}).filter(Boolean);
  const message=[rawMessage,...extras].filter(Boolean).join('\n').slice(0,5000);
  const reason=await spamReason(env,site.client_id,email,[rawMessage,clean(data.get('customer_notes'),4000)].join('\n'));
  const lead=await env.DB.prepare('INSERT INTO leads (id,client_id,site_id,external_id,full_name,email,phone,postcode,service,message,source_page,triage,spam_reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(site_id,external_id) DO NOTHING RETURNING id').bind(crypto.randomUUID(),site.client_id,site.id,id,name,email,phone,postcode,service,message,source,reason?'spam':'active',reason).first();
  if(lead&&!reason)await notifyOwnedEnquiry(env,site,{id:lead.id,name,email,phone,postcode,service,message,source},cfg.clientRecipient);
  return reply(200);
}
