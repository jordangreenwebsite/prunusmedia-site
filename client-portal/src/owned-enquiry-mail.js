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

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function flowerEmail(name,lead){
 const esc=escapeHtml;
 const phone=String(lead.phone||'').trim();
 let digits=phone.replace(/[\s().-]/g,'');
 if(/^07\d{9}$/.test(digits))digits='44'+digits.slice(1);else if(/^\+\d{8,15}$/.test(digits))digits=digits.slice(1);else if(/^00\d{8,15}$/.test(digits))digits=digits.slice(2);else digits='';
 const btn=(label,href)=>'<a style="display:inline-block;padding:12px 17px;margin:4px 6px 4px 0;background:#394d3c;color:#fff;border-radius:6px;text-decoration:none;font-weight:bold" href="'+esc(href)+'">'+esc(label)+'</a>';
 const rows=[['Name',lead.name],['Email',lead.email],['Telephone',phone],['Enquiry type',lead.service],['Page',lead.source]].filter(([,v])=>v).map(([k,v])=>'<tr><td style="padding:9px 12px;border-bottom:1px solid #e7e3dc;color:#687267;font-size:13px;vertical-align:top">'+esc(k)+'</td><td style="padding:9px 12px;border-bottom:1px solid #e7e3dc;overflow-wrap:anywhere">'+esc(v)+'</td></tr>').join('');
 const emailButton=validNotificationEmail(lead.email)?btn('Reply by email','mailto:'+lead.email+'?subject='+encodeURIComponent('Re: Your My Sweet Pea Flowers enquiry')):'';
 const whats=digits?btn('Reply on WhatsApp','https://wa.me/'+digits+'?text='+encodeURIComponent('Hello '+String(lead.name||'').split(' ')[0]+', thank you for your enquiry with My Sweet Pea Flowers.')):'';
 return '<!doctype html><html lang="en-GB"><body style="margin:0;background:#f3f0ea;color:#2e3830;font-family:Arial,sans-serif;font-size:15px;line-height:1.6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:600px;background:#fff;border:1px solid #deded3;border-radius:12px;overflow:hidden" cellpadding="0" cellspacing="0"><tr><td style="background:#e6e9dd;padding:24px 26px"><p style="margin:0;color:#566b50;font-size:12px;letter-spacing:2px">PRUNUS MEDIA</p><h1 style="margin:10px 0 0;font:normal 32px Georgia,serif;color:#314837">New website enquiry</h1><p style="margin:6px 0 0">'+esc(name)+'</p></td></tr><tr><td style="padding:24px"><p style="margin-top:0">A customer has been in touch through your website.</p><table width="100%" cellpadding="0" cellspacing="0">'+rows+'</table><h2 style="font:normal 24px Georgia,serif;margin:24px 0 8px">Message</h2><div style="background:#f7f5f0;padding:16px;border:1px solid #e6e2da;overflow-wrap:anywhere">'+esc(lead.message||'').replace(/\r?\n/g,'<br>')+'</div><p style="margin:20px 0 12px">'+emailButton+whats+'</p><a href="https://portal.prunusmedia.com/" style="color:#3c553f">View enquiry in your business portal</a><div style="margin-top:25px;padding:14px;background:#edf1e8;font-size:13px"><strong>Recommended next step</strong><br>Reply as soon as you can, confirm flower availability and agree collection arrangements before taking payment.</div></td></tr><tr><td style="padding:16px 24px;border-top:1px solid #e4e0d7;font-size:12px;color:#737a70">Website enquiries powered by <a href="https://prunusmedia.com/" style="color:#3b563f">Prunus Media</a>.</td></tr></table></td></tr></table></body></html>';
}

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
    if(canonicalDomain(site.domain)==='mysweetpeaflowers.com'){if(recipient.toLowerCase()!==ownerCopy)payload.cc=[ownerCopy];payload.html=flowerEmail(name,lead);}
    if(validNotificationEmail(lead.email))payload.reply_to=lead.email;
    const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':'owned-enquiry/'+lead.id},body:JSON.stringify(payload)});
    if(!res.ok)throw Error('Resend rejected request: '+res.status);
  }catch(e){status='failed';failure=String(e.message||'Delivery failed').slice(0,180);console.error('Owned enquiry email failed');}
  try{await env.DB.prepare('INSERT INTO notifications (id,client_id,event,status,error_message) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),site.client_id,'website.enquiry',status,failure).run();}
  catch{console.error('Owned enquiry notification log unavailable');}
  return status;
}
