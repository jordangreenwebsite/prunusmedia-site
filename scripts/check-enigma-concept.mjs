import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist');
const base='/concept-websites/enigma-electrical/';
const routes=['','products/','commercial-lighting/','specialist-lamps/','sourcing/','trade-accounts/','trade-portal/','about/','scope/','team/','downloads/','credit-application/','bulk-enquiry/','contact/','why-this-website/'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.webp':'image/webp','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{let route=new URL(req.url,'http://localhost').pathname;if(route.endsWith('/'))route+='index.html';const p=path.resolve(root,'.'+route);if(!p.startsWith(root+path.sep))throw Error('invalid');const data=await readFile(p);res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end('Not found')}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+base;
const browser=await chromium.launch({headless:true});
try{
 const sitemap=await readFile(path.join(root,'page-sitemap.xml'),'utf8');assert(!sitemap.includes(base),'Concept in sitemap');
 const errors=[];
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url))errors.push(r.url()+' '+r.status())});
  for(const route of routes){
   const response=await page.goto(url+route);assert.equal(response.status(),200,route);
   assert.equal(await page.locator('h1').count(),1,route);
   assert.match(await page.locator('meta[name=robots]').getAttribute('content'),/noindex,nofollow,noarchive/);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' overflow at '+width);
   assert(await page.locator('.wordmark img').evaluate(img=>img.complete&&img.naturalWidth>0),'logo not loaded');
   assert(!await page.locator('script[src*="analytics-consent"]').count(),'agency analytics attached');
   if(width===390){const m=page.locator('#menu');await m.click();assert.equal(await m.getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await m.getAttribute('aria-expanded'),'false');}
  }
  if(width===390){
   await page.goto(url);await page.locator('.hero a[href="./why-this-website/"]').click();assert.match(await page.locator('h1').textContent(),/Why choose this website/i);assert.match(await page.locator('.audit-box').textContent(),/526/);
   await page.goto(url+'products/?family=LED%20lighting');assert.equal(await page.locator('#count').textContent(),'1 product family');
   await page.goto(url+'sourcing/');await page.locator('#example').click();assert.equal(await page.locator('#reference').inputValue(),'DEMO-01');await page.locator('#source-form button[type=submit]').click();assert.match(await page.locator('#source-result').textContent(),/No request has been sent/);
   await page.goto(url+'bulk-enquiry/');await page.locator('#bulk-example').click();await page.locator('#bulk-form button[type=submit],#bulk-form button.button.accent').click();assert.match(await page.locator('#bulk-result').textContent(),/3 product lines, 42 units/);
   await page.goto(url+'credit-application/');await page.locator('#credit-form input[type=checkbox]').check();await page.locator('#credit-form button.button.accent').click();await page.locator('#credit-approve').click();assert.match(await page.locator('#credit-decision').textContent(),/fictional approval/);
   await page.goto(url+'trade-portal/');await page.locator('#enter').click();await page.locator('[data-tab=requests]').click();await page.locator('#portal-form input[name=ref]').fill('DEMO-TEST');await page.locator('#portal-form button').click();assert.match(await page.locator('#request-list').textContent(),/DEMO-TEST/);await page.locator('[data-tab=staff]').click();await page.locator('#staff-list button').first().click();await page.locator('[data-tab=requests]').click();assert.match(await page.locator('#request-list').textContent(),/Quote prepared/);
  }
  await page.close();
 }
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('Enigma: 15 routes, 3 viewport widths, mobile navigation, sample barcode, product family filtering, CSV, credit, trade workflow and sitemap checks passed.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
