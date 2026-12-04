const origins=new Set(['https://mysweetpeaflowers.com','https://www.mysweetpeaflowers.com']);
const kinds=new Set(['whatsapp_click','phone_click','email_click','checkout_click']);
export async function flowerActivity(request,env){
 const origin=request.headers.get('origin')||'';
 const headers={'cache-control':'no-store','vary':'Origin'};
 if(!origins.has(origin))return new Response(null,{status:403,headers});
 headers['access-control-allow-origin']=origin;
 const reply=status=>new Response(null,{status,headers});
 if(request.method!=='POST')return reply(405);
 if(!env.AUTH_PEPPER||!env.DB)return reply(503);
 if(!request.body||Number(request.headers.get('content-length')||0)>1024)return reply(400);
 const reader=request.body.getReader();let size=0,raw='';const decoder=new TextDecoder();
 for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return reply(400)}raw+=decoder.decode(value,{stream:true})}
 let d;try{d=JSON.parse(raw+decoder.decode())}catch{return reply(400)}
 if(!d||!kinds.has(d.kind)||typeof d.id!=='string'||!/^[0-9a-f-]{36}$/i.test(d.id)||typeof d.path!=='string'||!/^\/[a-z0-9/-]{0,200}$/i.test(d.path))return reply(400);
 const ip=request.headers.get('cf-connecting-ip')||'unknown',enc=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',enc.encode(env.AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const mac=await crypto.subtle.sign('HMAC',key,enc.encode('flower-activity:'+ip));
 const hash=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join(''),window=Math.floor(Date.now()/3600000);
 const rate=await env.DB.prepare('INSERT INTO otp_ip_limits (ip_hash,window_start,requests) VALUES (?,?,1) ON CONFLICT(ip_hash,window_start) DO UPDATE SET requests=requests+1 RETURNING requests').bind(hash,window).first();
 if(rate.requests>100)return reply(429);
 const rows=(await env.DB.prepare("SELECT s.id,s.client_id FROM sites s JOIN clients c ON c.id=s.client_id WHERE c.active=1 AND s.active=1 AND lower(c.domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com') AND lower(s.domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com')").all()).results;
 if(rows.length!==1)return reply(503);
 const site=rows[0];
 await env.DB.prepare('INSERT INTO flower_activity(site_id,client_id,external_id,event_type,source_page) VALUES(?,?,?,?,?) ON CONFLICT(site_id,external_id,event_type) DO NOTHING').bind(site.id,site.client_id,d.id,d.kind,d.path).run();
 return reply(204);
}
