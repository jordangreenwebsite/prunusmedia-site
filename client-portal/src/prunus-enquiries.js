// Public intake is limited to the agency's own website; other sites retain their
// authenticated server-to-server token integration. No browser receives a secret.
const origins = new Set(['https://prunusmedia.com','https://www.prunusmedia.com']);
const recipient = 'contactprunusmedia@gmail.com'; // existing public contact address
const encoder = new TextEncoder();
export const isPrunusDomain = domain => String(domain||'').toLowerCase().replace(/^www\./,'') === 'prunusmedia.com';
const clean = (v,n) => String(v??'').trim().slice(0,n);
const emailValid = v => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
const services = new Set(['New website','Website redesign','Ecommerce website','Landing page','Website care and hosting','SEO','Local SEO','Social media marketing','SEO content','Brand identity','Content creation','Several services','Not sure']);
const stages = new Set(['','No website yet','Existing website needs improving','Not getting found','Need more enquiries','Growing business','Specific project','Need advice']);
async function boundedBody(request) {
  if (!request.body || Number(request.headers.get('content-length')||0)>24000) throw Error('size');
  const reader=request.body.getReader(); const decoder=new TextDecoder(); let size=0, raw='';
  for (;;) { const {done,value}=await reader.read(); if(done)break; size+=value.byteLength;
    if(size>24000){await reader.cancel();throw Error('size');} raw+=decoder.decode(value,{stream:true}); }
  return raw+decoder.decode();
}
async function hashIP(secret, ip) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=await crypto.subtle.sign('HMAC',key,encoder.encode('prunus-enquiry:'+ip));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
function result(request,origin,status,error) {
  const headers={'cache-control':'no-store','x-content-type-options':'nosniff',vary:'Origin'};
  if(origins.has(origin))headers['access-control-allow-origin']=origin;
  if ((request.headers.get('accept')||'').includes('application/json') || !origins.has(origin))
    return new Response(JSON.stringify(error?{ok:false,error}:{ok:true}),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
  // Native HTML fallback, without exposing lead contents or redirecting to user input.
  if(!error)return new Response(null,{status:303,headers:{...headers,location:origin+'/contact/?enquiry=sent'}});
  return new Response('Your enquiry could not be sent. Please go back and try again, or email contactprunusmedia@gmail.com.',{status,headers:{...headers,'content-type':'text/plain; charset=utf-8'}});
}
export async function prunusEnquiry(request,env) {
  const origin=request.headers.get('origin')||'';
  const fail=(status,message)=>result(request,origin,status,message);
  const ok=()=>result(request,origin,200);
  if(!origins.has(origin))return fail(403,'Origin not permitted.');
  if(request.method!=='POST')return fail(405,'Method not permitted.');
  if(!env.DB||!env.AUTH_PEPPER)return fail(503,'Enquiries are temporarily unavailable. Please email us.');
  if(!(request.headers.get('content-type')||'').startsWith('application/x-www-form-urlencoded'))return fail(415,'Invalid form.');
  let data;
  try{data=new URLSearchParams(await boundedBody(request));}catch{return fail(400,'Invalid or oversized form.');}
  if(clean(data.get('company_fax'),100))return ok(); // honeypot
  const name=clean(data.get('name'),120),email=clean(data.get('email'),254),service=clean(data.get('service'),160),
    message=clean(data.get('message'),4000),business=clean(data.get('business'),160),website=clean(data.get('website'),300),stage=clean(data.get('stage'),100);
  if(name.length<2||!emailValid(email)||!services.has(service)||!stages.has(stage)||!message)
    return fail(400,'Please enter your name, email, service and message.');
  if(website){try{const u=new URL(website);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('url');}catch{return fail(400,'Please enter a valid website URL.');}}
  const id=clean(data.get('external_id'),100)||crypto.randomUUID();
  if(!/^[a-f0-9-]{36}$/i.test(id))return fail(400,'Invalid submission reference.');
  const rows=(await env.DB.prepare("SELECT s.id,s.client_id FROM sites s JOIN clients c ON c.id=s.client_id WHERE s.active=1 AND c.active=1 AND s.domain IN ('prunusmedia.com','www.prunusmedia.com') AND c.domain IN ('prunusmedia.com','www.prunusmedia.com')").all()).results;
  if(rows.length!==1)return fail(503,'Enquiries are temporarily unavailable. Please email us.');
  const site=rows[0];
  const previous=await env.DB.prepare('SELECT id FROM leads WHERE site_id=? AND external_id=?').bind(site.id,id).first();
  if(previous)return ok();
  const ip=clean(request.headers.get('cf-connecting-ip')||'unknown',100);
  const key=await hashIP(env.AUTH_PEPPER,ip),window=Math.floor(Date.now()/3600000);
  await env.DB.prepare('INSERT INTO otp_ip_limits (ip_hash,window_start,requests) VALUES (?,?,1) ON CONFLICT(ip_hash,window_start) DO UPDATE SET requests=requests+1').bind(key,window).run();
  const rate=await env.DB.prepare('SELECT requests FROM otp_ip_limits WHERE ip_hash=? AND window_start=?').bind(key,window).first();
  if(rate.requests>8)return fail(429,'Too many enquiries. Please try again later or email us.');
  const details=[business&&'Business: '+business,website&&'Website: '+website,stage&&'Project stage: '+stage,message].filter(Boolean).join('\n\n');
  const lead=await env.DB.prepare('INSERT INTO leads (id,client_id,site_id,external_id,full_name,email,phone,postcode,service,message,source_page) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(site_id,external_id) DO NOTHING RETURNING id')
    .bind(crypto.randomUUID(),site.client_id,site.id,id,name,email,'','',service,details,'/contact/').first();
  if(!lead)return ok();
  let status='sent',failure=null;
  try{
    const sender=clean(env.OTP_FROM_EMAIL,200);
    if(!env.RESEND_API_KEY||!/^[^@<>\s]+@([a-z0-9-]+\.)*prunusmedia\.com$/i.test(sender))throw Error('Email delivery not configured');
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':'prunus-enquiry/'+id},
      body:JSON.stringify({from:'Prunus Media <'+sender+'>',to:[recipient],reply_to:email,subject:'New Prunus Media website enquiry',text:'Name: '+name+'\nEmail: '+email+'\nService: '+service+'\n\n'+details+'\n\nView your saved enquiries at https://portal.prunusmedia.com/'})});
    if(!response.ok)throw Error('Resend rejected request: '+response.status);
  }catch(e){status='failed';failure=clean(e.message,180);console.error('Prunus enquiry email failed');}
  // The enquiry is already safely stored. A mail failure must not lose it or
  // cause visitors to resend; the existing agency alerts screen flags failures.
  try{await env.DB.prepare('INSERT INTO notifications (id,client_id,event,status,error_message) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(),site.client_id,'website.enquiry',status,failure).run();}catch{console.error('Prunus enquiry notification log unavailable');}
  return ok();
}
