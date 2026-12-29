import {normalizeWebsiteDomain} from './website-domain.js';
const json=(data,status=200)=>new Response(JSON.stringify({ok:status<400,...data}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private,no-store','x-content-type-options':'nosniff'}});
export const isPendingDomain=domain=>String(domain||'').startsWith('pending:');
export const displayDomain=domain=>isPendingDomain(domain)?'':domain;
export async function clientDomainRoute(request,env,user,url){
 const match=url.pathname.match(/^\/api\/admin\/clients\/([a-f0-9-]{36})\/domain$/i);
 if(!match)return null;
 if(!user?.admin)return json({error:'Forbidden.'},403);
 if(request.method!=='PATCH')return json({error:'Method not allowed.'},405);
 const id=match[1],client=await env.DB.prepare('SELECT id,domain FROM clients WHERE id=? AND active=1').bind(id).first();
 if(!client)return json({error:'Not found.'},404);
 let data;try{const text=await request.text();if(text.length>2000)throw Error();data=JSON.parse(text);}catch{return json({error:'Invalid details.'},400);}
 if(typeof data.domain!=='string')return json({error:'Enter a valid website address.'},400);
 const requested=data.domain.trim();
 const normalized=requested?normalizeWebsiteDomain(requested):{domain:'pending:'+id};
 if(normalized.error)return json({error:normalized.error},400);
 const domain=normalized.domain;
 if(client.domain===domain)return json({domain:displayDomain(domain),message:'No change needed.'});
 if(!isPendingDomain(client.domain)&&(data.confirm!==true||data.previous_domain!==client.domain))return json({error:'Confirm disconnecting the old domain and resetting its live integrations.'},409);
 const other=await env.DB.prepare('SELECT id FROM clients WHERE (domain=? OR domain=?) AND id<>? LIMIT 1').bind(domain,domain.startsWith('www.')?domain.slice(4):'www.'+domain,id).first();
 if(other)return json({error:'That website belongs to another business.'},409);
 const occupied=await env.DB.prepare('SELECT id,client_id FROM sites WHERE domain=?').bind(domain).first();
 if(occupied&&occupied.client_id!==id)return json({error:'That website belongs to another workspace.'},409);
 let siteId=null,raw=null;
 const statements=[
  env.DB.prepare("UPDATE clients SET domain=CASE WHEN domain=? AND active=1 THEN ? ELSE NULL END,gsc_property='',ga4_property='',search_console_url='',publishing_repo='',google_business_profile_url='' WHERE id=?").bind(client.domain,domain,id),
  env.DB.prepare('UPDATE sites SET active=0 WHERE client_id=?').bind(id),
  env.DB.prepare('DELETE FROM site_tokens WHERE site_id IN (SELECT id FROM sites WHERE client_id=?)').bind(id),
  env.DB.prepare('DELETE FROM seo_keyword_cache WHERE client_id=?').bind(id),
  env.DB.prepare('DELETE FROM client_performance_cache WHERE client_id=?').bind(id),
  env.DB.prepare('DELETE FROM gbp_connections WHERE client_id=?').bind(id),
  env.DB.prepare('DELETE FROM gbp_oauth_pending WHERE client_id=?').bind(id),
  env.DB.prepare("UPDATE client_reports SET status='draft',approved_at=NULL,original_key=NULL,revision=revision+1 WHERE client_id=? AND status='approved' AND provider_id IS NULL").bind(id)
 ];
 if(requested){siteId=occupied?.id||crypto.randomUUID();raw=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  const hashed=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
  statements.push(occupied?env.DB.prepare('UPDATE sites SET active=1 WHERE id=? AND client_id=?').bind(siteId,id):env.DB.prepare('INSERT INTO sites(id,client_id,domain) VALUES(?,?,?)').bind(siteId,id,domain));
  statements.push(env.DB.prepare('INSERT INTO site_tokens(id,site_id,token_hash) VALUES(?,?,?)').bind(crypto.randomUUID(),siteId,hashed));
 }
 statements.push(env.DB.prepare('INSERT INTO audit_log(id,actor_email,event,client_id,resource_id) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),user.email,'client.domain_changed',id,siteId));
 try{await env.DB.batch(statements);}catch{return json({error:'Unable to update this website connection.'},409);}
 return json({domain:displayDomain(domain),ingest_token:raw,message:requested?'Website saved. Reconnect website analytics and form integration as needed.':'Domain removed. Client login and files stay intact.'});
}
