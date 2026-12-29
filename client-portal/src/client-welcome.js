// Transactional, explicitly requested welcome email. No passwords, OTPs or marketing.
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PORTAL='https://portal.prunusmedia.com/';
export function welcomeMessage(name){
 const subject='Welcome to your website workspace | Prunus Media & UK Trade Websites';
 const text='Hi there,\n\nWelcome to Prunus Media and UK Trade Websites! We have set up a private website workspace for '+name+'.\n\nYou can use it to:\n- Upload original photos and documents for your website.\n- Submit blog ideas, images and website change requests.\n- Follow your requests and upcoming content.\n- View your website performance, reports and enquiries when these are connected.\n\nSign in at '+PORTAL+' using this email address. We will send you a one-time sign-in code. You do not need a password, GitHub account or live domain to get started.\n\nIf you need a hand, just get in touch at contactprunusmedia@gmail.com.\n\nJordan & Mikie\nPrunus Media | UK Trade Websites';
 const html=`<!doctype html><html lang="en-GB"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head><body style="margin:0;background:#f8f2e9;color:#293c3d;font:16px Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8f2e9"><tr><td align="center" style="padding:22px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;border:1px solid #e5d9cf;background:#fffdf8;border-radius:10px;overflow:hidden"><tr><td style="padding:25px 22px;background:#f4ebe6;border-bottom:1px solid #e5d9cf"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="width:50%;padding-right:12px;color:#73565e;font-family:Georgia,serif;font-size:27px;line-height:1.1">prunus<br><span style="font:700 10px Arial,sans-serif;letter-spacing:3px">MEDIA</span></td><td style="width:50%;padding:10px 12px;background:#122f68;color:#fff;font-weight:700;font-size:17px;line-height:1.2">UK TRADE<br><span style="color:#fdb875">WEBSITES</span></td></tr></table></td></tr><tr><td style="padding:30px 25px"><p style="margin:0 0 10px;color:#657b61;font-size:11px;font-weight:bold;letter-spacing:2px">YOUR PRIVATE WEBSITE WORKSPACE</p><h1 style="font:normal 33px/1.1 Georgia,serif;color:#293c3d;margin:0 0 22px">Welcome to your website workspace.</h1><p style="line-height:1.65">Hi there,</p><p style="line-height:1.65">Welcome to Prunus Media and UK Trade Websites! We have set up a private website workspace for <strong>${escape(name)}</strong>.</p><h2 style="font:normal 23px Georgia,serif;margin:26px 0 10px">Everything in one place</h2><ul style="padding-left:20px;line-height:1.8"><li>Upload original photos and documents for your website.</li><li>Submit blog ideas, images and website change requests.</li><li>Follow requests and upcoming content.</li><li>View website performance, reports and enquiries when connected.</li></ul><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="border-radius:5px;background:#365747"><a href="${PORTAL}" style="display:inline-block;padding:15px 25px;color:#fff;font-weight:bold;text-decoration:none">Sign in to your workspace</a></td></tr></table><p style="line-height:1.65">Use this email address to sign in. We'll send a one-time code; there is no password to remember. You don't need a GitHub account or live domain to get started.</p><p style="line-height:1.65">If you need a hand, just get in touch at <a href="mailto:contactprunusmedia@gmail.com" style="color:#365747">contactprunusmedia@gmail.com</a>.</p><p>Jordan &amp; Mikie<br><span style="color:#657b61">Prunus Media | UK Trade Websites</span></p></td></tr><tr><td style="padding:18px 25px;background:#f4ebe6;font-size:12px;color:#575f57">This service email was sent because your private client workspace was created. No payment or subscription is started by signing in.</td></tr></table></td></tr></table></body></html>`;
 return {subject,text,html};
}
export async function deliverWelcome(env,clientId,fetcher=fetch){
 if(!env.RESEND_API_KEY||!env.OTP_FROM_EMAIL)return 'queued';
 const sender=String(env.OTP_FROM_EMAIL).trim();
 if(!/^[^@<>\s]+@([a-z0-9-]+\.)*prunusmedia\.com$/i.test(sender))return 'queued';
 const row=await env.DB.prepare("SELECT w.recipient,w.status,c.name,c.domain FROM client_welcome w JOIN clients c ON c.id=w.client_id AND c.active=1 JOIN client_members m ON m.client_id=c.id AND m.email=w.recipient AND m.active=1 AND m.role='owner' WHERE w.client_id=?").bind(clientId).first();
 if(!row||row.status!=='queued')return row?.status||'held';
 // A persistent reservation avoids duplicate mail when delivery response is ambiguous.
 const reserved=await env.DB.prepare("UPDATE client_welcome SET status='sending' WHERE client_id=? AND status='queued'").bind(clientId).run();
 if(reserved.meta?.changes!==1)return 'held';
 try{
  const content=welcomeMessage(row.name);
  const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.RESEND_API_KEY,'Idempotency-Key':'prunus-welcome/'+clientId},body:JSON.stringify({from:'Prunus Media <'+sender+'>',to:[row.recipient],reply_to:'contactprunusmedia@gmail.com',...content})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.id)throw Error('Provider did not confirm');
  await env.DB.prepare("UPDATE client_welcome SET status='sent',provider_id=?,sent_at=datetime('now') WHERE client_id=? AND status='sending'").bind(d.id,clientId).run();return 'sent';
 }catch{
  await env.DB.prepare("UPDATE client_welcome SET status='held' WHERE client_id=? AND status='sending'").bind(clientId).run();return 'held';
 }
}

export async function welcomeStatusRoute(request,env,user,url){
 const match=url.pathname.match(/^\/api\/admin\/clients\/([a-f0-9-]{36})\/welcome$/);
 if(!match)return null;
 const response=(body,status=200)=>new Response(JSON.stringify({ok:status<400,...body}),{status,headers:{'content-type':'application/json','cache-control':'private,no-store'}});
 if(!user?.admin)return response({error:'Forbidden.'},403);
 if(request.method!=='GET')return response({error:'Method not allowed.'},405);
 const client=await env.DB.prepare('SELECT id FROM clients WHERE id=? AND active=1').bind(match[1]).first();
 if(!client)return response({error:'Not found.'},404);
 const row=await env.DB.prepare('SELECT status,recipient,sent_at FROM client_welcome WHERE client_id=?').bind(match[1]).first();
 return response({welcome:row||null});
}
