// Conservative, recoverable quarantine. Never block entire email domains.
export async function spamReason(env,clientId,email,message){
  const sender=String(email||'').trim().toLowerCase();
  if(sender){
    const known=await env.DB.prepare("SELECT 1 FROM leads WHERE client_id=? AND lower(email)=? AND triage='spam' AND spam_reason='manual' LIMIT 1").bind(clientId,sender).first();
    if(known)return 'Previously marked spam sender';
  }
  const body=String(message||'');
  const links=body.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi)||[];
  if(links.length>=4)return 'Unusually many links';
  // Specific combinations only; a normal SEO or website enquiry is not spam.
  if(/\b(?:buy|purchase|selling|guaranteed|bulk|cheap)\b/i.test(body)&&/\b(?:backlinks?|guest posts?|link placements?|traffic packages?)\b/i.test(body)&&links.length>=1)
    return 'Unsolicited link sales pattern';
  return '';
}
