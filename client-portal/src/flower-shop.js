const domain='mysweetpeaflowers.com';
const categories=new Set(['Winter wreaths','Bouquets','Flower buckets','Other flowers']);
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
const fail=(message,status=400)=>json({ok:false,error:message},status);
const idPattern=/^[a-f0-9-]{36}$/i;
const publicOrigins=new Set(['https://mysweetpeaflowers.com','https://www.mysweetpeaflowers.com','https://mysweetpea-astro-preview.pages.dev','https://mysweetpea-flowers.pages.dev','https://mysweetpea-editorial-review.pages.dev']);
const publicFields='id,name,description,description_rich,category,price_pence,stock,stock_known,has_photo,legacy_image,legacy_slug,checkout_url,checkout_price_pence,min_qty,updated_at';
const validCategory=name=>typeof name==='string'&&name===name.trim()&&name.length>=1&&name.length<=60&&!/[\x00-\x1f\x7f<>]/.test(name);
async function allowedCategory(env,clientId,name){return categories.has(name)||!!(await env.DB.prepare('SELECT 1 FROM flower_categories WHERE client_id=? AND name=? COLLATE NOCASE').bind(clientId,name).first())}
function details(d){
 const name=String(d.name||'').trim(),category=String(d.category||''),price=String(d.price??'').trim();
 let rich=null,description=String(d.description||'').trim();
 if(d.description_rich!=null){try{const runs=typeof d.description_rich==='string'?JSON.parse(d.description_rich):d.description_rich;if(!Array.isArray(runs)||runs.length>250||runs.some(r=>!r||typeof r.text!=='string'||Object.keys(r).some(k=>!['text','bold','italic'].includes(k))||typeof r.bold!=='boolean'||typeof r.italic!=='boolean'))return null;description=runs.map(r=>r.text).join('');rich=JSON.stringify(runs);}catch{return null}}
 if(!name||name.length>100||description.length>1000||!validCategory(category)||price&&!/^\d{1,5}(\.\d{1,2})?$/.test(price)||price&&Number(price)<=0)return null;
 return {name,category,description,rich,price:price?Math.round(Number(price)*100):null};
}
export async function publicFlowerShop(request,env,url){
 if(!url.pathname.startsWith('/api/public/flower-shop'))return null;
 if(request.method!=='GET')return fail('Method not permitted',405);
 const origin=request.headers.get('origin')||'';
 const headers=publicOrigins.has(origin)?{'access-control-allow-origin':origin,'vary':'Origin'}:{'vary':'Origin'};
 if(url.pathname==='/api/public/flower-shop'){
 const rows=(await env.DB.prepare("SELECT "+publicFields+" FROM flower_products WHERE active=1 AND (stock>0 OR stock_known=0) ORDER BY updated_at DESC LIMIT 100").all()).results;
 return json({ok:true,products:rows},200,headers);
 }
 const match=url.pathname.match(/^\/api\/public\/flower-shop\/photo\/([a-f0-9-]{36})$/i);
 if(!match)return fail('Not found',404);
 const row=await env.DB.prepare('SELECT photo_key FROM flower_products WHERE id=? AND active=1 AND (stock>0 OR stock_known=0) AND has_photo=1').bind(match[1]).first();
 if(!row)return fail('Not found',404);
 const object=await env.UPLOADS.get(row.photo_key);if(!object)return fail('Not found',404);
 return new Response(object.body,{headers:{'content-type':object.httpMetadata?.contentType||'image/jpeg','cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
}
function imageType(b){if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)return 'image/png';if(String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';return null}
export async function flowerShopAdmin(request,env,user,url,access){
 if(!url.pathname.startsWith('/api/flower-shop'))return null;
 const clientId=url.searchParams.get('client')||'';
 if(!await access(env,user,clientId))return fail('Not found',404);
 const client=await env.DB.prepare('SELECT id,domain FROM clients WHERE id=? AND active=1').bind(clientId).first();
 if(!client||String(client.domain).toLowerCase().replace(/^www\./,'')!==domain)return fail('Not found',404);
 if(!user.admin&&!await env.DB.prepare("SELECT 1 FROM client_members WHERE client_id=? AND email=? AND role='owner' AND active=1").bind(clientId,user.email).first())return fail('Forbidden',403);
 if(request.method==='POST'&&url.pathname==='/api/flower-shop/categories'){if(Number(request.headers.get('content-length')||0)>2048)return fail('Invalid request',413);const data=await request.json(),name=typeof data.name==='string'?data.name.trim():'';if(!validCategory(name))return fail('Enter a category name of up to 60 characters.');if([...categories].some(c=>c.toLowerCase()===name.toLowerCase()))return json({ok:true});const count=await env.DB.prepare('SELECT count(*) AS n FROM flower_categories WHERE client_id=?').bind(clientId).first();if(count.n>=100)return fail('Category limit reached.');await env.DB.prepare('INSERT OR IGNORE INTO flower_categories(client_id,name) VALUES(?,?)').bind(clientId,name).run();return json({ok:true},201)}
 if(request.method==='GET'&&url.pathname==='/api/flower-shop')return json({ok:true,categories:[...categories,...(await env.DB.prepare('SELECT name FROM flower_categories WHERE client_id=? ORDER BY name COLLATE NOCASE').bind(clientId).all()).results.map(r=>r.name)],products:(await env.DB.prepare('SELECT '+publicFields+',active FROM flower_products WHERE client_id=? ORDER BY updated_at DESC LIMIT 200').bind(clientId).all()).results});
 if(request.method==='POST'&&url.pathname==='/api/flower-shop'){
  if(Number(request.headers.get('content-length')||0)>15000000)return fail('Photo too large',413);
  const data=await request.formData();const d=details(Object.fromEntries(data));const stock=Number(data.get('stock'));if(!d||!await allowedCategory(env,clientId,d.category)||!Number.isInteger(stock)||stock<1||stock>10000)return fail('Check product details and quantity.');
  const photo=data.get('photo');if(!photo||typeof photo.arrayBuffer!=='function'||photo.size<12||photo.size>5000000)return fail('Upload a JPEG, PNG or WebP photo up to 5 MB.');
  const bytes=new Uint8Array(await photo.arrayBuffer()),type=imageType(bytes);if(!type)return fail('Unsupported photo format.');
  const id=crypto.randomUUID(),key='flower-shop/'+clientId+'/'+id;
  await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:type}});
  try{await env.DB.prepare('INSERT INTO flower_products(id,client_id,name,description,description_rich,category,price_pence,stock,active,photo_key,has_photo) VALUES(?,?,?,?,?,?,?,?,?,?,1)').bind(id,clientId,d.name,d.description,d.rich,d.category,d.price,stock,1,key).run()}catch(e){await env.UPLOADS.delete(key);throw e}
  return json({ok:true,id},201);
 }
 const match=url.pathname.match(/^\/api\/flower-shop\/([a-f0-9-]{36})$/i);
 if(!match||!idPattern.test(match[1]))return fail('Not found',404);
 const id=match[1];
 if(request.method==='DELETE'){
 const row=await env.DB.prepare('DELETE FROM flower_products WHERE id=? AND client_id=? RETURNING photo_key').bind(id,clientId).first();
 if(!row)return fail('Not found',404);
 try{if(row.photo_key)await env.UPLOADS.delete(row.photo_key)}catch{console.error('Flower photo cleanup required')}
 return json({ok:true});
 }
 if(request.method!=='PATCH')return fail('Method not permitted',405);
 if(Number(request.headers.get('content-length')||0)>((request.headers.get('content-type')||'').includes('multipart/form-data')?6000000:24000))return fail('Invalid request',413);
 const data=(request.headers.get('content-type')||'').includes('multipart/form-data')?Object.fromEntries(await request.formData()):await request.json();
 if(data.action==='sold-one'){const row=await env.DB.prepare("UPDATE flower_products SET stock=MAX(0,stock-1),active=CASE WHEN stock<=1 THEN 0 ELSE active END,updated_at=datetime('now') WHERE id=? AND client_id=? AND stock_known=1 RETURNING id,stock").bind(id,clientId).first();return row?json({ok:true,stock:row.stock}):fail('Not found',404)}
 const known=data.stock!==null&&data.stock!==''&&data.stock!==undefined,stock=known?Number(data.stock):0,active=data.active==='true'?true:data.active==='false'?false:data.active;
 if(!Number.isInteger(stock)||stock<0||stock>10000||typeof active!=='boolean')return fail('Invalid quantity.');
 let row;
 if(data.action==='edit'){
 const d=details(data);if(!d||!await allowedCategory(env,clientId,d.category))return fail('Check product details.');
 const current=await env.DB.prepare('SELECT photo_key FROM flower_products WHERE id=? AND client_id=?').bind(id,clientId).first();if(!current)return fail('Not found',404);
 let key=null;const photo=data.photo;if(photo&&typeof photo.arrayBuffer==='function'&&photo.size){if(photo.size<12||photo.size>5000000)return fail('Upload a JPEG, PNG or WebP photo up to 5 MB.');const bytes=new Uint8Array(await photo.arrayBuffer()),type=imageType(bytes);if(!type)return fail('Unsupported photo format.');key='flower-shop/'+clientId+'/'+crypto.randomUUID();await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:type}})}
 try{row=await env.DB.prepare("UPDATE flower_products SET name=?,description=?,description_rich=?,category=?,price_pence=?,stock=?,stock_known=?,active=?,photo_key=COALESCE(?,photo_key),has_photo=CASE WHEN ? IS NULL THEN has_photo ELSE 1 END,updated_at=datetime('now') WHERE id=? AND client_id=? RETURNING id").bind(d.name,d.description,d.rich,d.category,d.price,stock,known?1:0,active&&(!known||stock>0)?1:0,key,key,id,clientId).first()}catch(e){if(key)await env.UPLOADS.delete(key);throw e}
 if(key&&current.photo_key)try{await env.UPLOADS.delete(current.photo_key)}catch{console.error('Old flower photo cleanup required')}
 }else row=await env.DB.prepare("UPDATE flower_products SET stock=?,stock_known=?,active=?,updated_at=datetime('now') WHERE id=? AND client_id=? RETURNING id").bind(stock,known?1:0,active&&(!known||stock>0)?1:0,id,clientId).first();
 return row?json({ok:true}):fail('Not found',404);
}
