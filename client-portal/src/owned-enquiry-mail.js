export const canonicalDomain=domain=>String(domain||'').toLowerCase().replace(/^www\./,'');
export const validNotificationEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email);
export async function recipientFor(env,domain){
  const row=await env.DB.prepare('SELECT email FROM owned_enquiry_recipients WHERE domain=?').bind(canonicalDomain(domain)).first();
  return row?.email||'';
}
// Owner-approved copy recipient. Only the five explicitly owned websites
// qualify; the fixed-recipient client route must never receive this copy.
const ownerCopy='contactprunusmedia@gmail.com';
const copyDomains=new Set(['prunusmedia.com','uktradewebsites.co.uk','jpipercleaning.com','windowcleaningcalculator.co.uk','michalrebekahart.com']);
// Called only after a new lead has been committed. No visitor-controlled destination.
export async function notifyOwnedEnquiry(env,site,lead,serverRecipient){
  let status='sent',failure=null;
  try{
    const recipient=serverRecipient||await recipientFor(env,site.domain),sender=String(env.OTP_FROM_EMAIL||'').trim();
    if(!validNotificationEmail(recipient)||!env.RESEND_API_KEY||!/^[^@<>\s]+@([a-z0-9-]+\.)*prunusmedia\.com$/i.test(sender))throw Error('Enquiry email not configured');
    const name=String(site.name||'Website').replace(/[\r\n]/g,' ').slice(0,150);
    const payload={from:'Prunus Media <'+sender+'>',to:[recipient],subject:'New '+name+' website enquiry',text:[
      'Name: '+lead.name,'Email: '+(lead.email||'Not supplied'),'Phone: '+(lead.phone||'Not supplied'),
      'Service: '+(lead.service||'Website enquiry'),'Postcode: '+(lead.postcode||'Not supplied'),
      'Page: '+lead.source,'',lead.message||'','View your enquiries: https://portal.prunusmedia.com/'
    ].join('\n')};
    if(!serverRecipient&&copyDomains.has(canonicalDomain(site.domain))&&recipient.toLowerCase()!==ownerCopy)payload.bcc=[ownerCopy];
    // Explicit owner-approved CC for My Sweet Pea only, not other managed clients.
    if(canonicalDomain(site.domain)==='mysweetpeaflowers.com'&&recipient.toLowerCase()!==ownerCopy)payload.cc=[ownerCopy];
    if(validNotificationEmail(lead.email))payload.reply_to=lead.email;
    const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':'owned-enquiry/'+lead.id},body:JSON.stringify(payload)});
    if(!res.ok)throw Error('Resend rejected request: '+res.status);
  }catch(e){status='failed';failure=String(e.message||'Delivery failed').slice(0,180);console.error('Owned enquiry email failed');}
  try{await env.DB.prepare('INSERT INTO notifications (id,client_id,event,status,error_message) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),site.client_id,'website.enquiry',status,failure).run();}
  catch{console.error('Owned enquiry notification log unavailable');}
  return status;
}
