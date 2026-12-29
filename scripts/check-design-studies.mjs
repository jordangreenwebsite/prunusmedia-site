// Run after npm run build against a static server on localhost. --capture updates
// the actual 1080x742 gallery images; rebuild afterwards to include them in dist.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { previews } from '../src/data/sectors/previews.mjs';

const base = 'http://127.0.0.1:8090';
const capture = process.argv.includes('--capture');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const sitemap=readFileSync('dist/page-sitemap.xml','utf8');
const gallery=readFileSync('dist/our-work/concepts/index.html','utf8');
const directory=readFileSync('dist/industries/index.html','utf8');
const problems = [];
try {
  if (capture) mkdirSync('public/images/design-studies/previews',{recursive:true});
  for (const width of [1080,390,320,820]) {
    const page=await browser.newPage({viewport:{width,height:742},reducedMotion:'reduce'});
    await page.route('**/*', route => route.request().url().startsWith(base+'/') ? route.continue() : route.abort());
    page.on('pageerror',e=>problems.push([page.url(),String(e)]));
    for(const item of previews){
      const {url,industry,screenshot,checkout,slug}=item;
      const landing=readFileSync('dist'+industry+'index.html','utf8');
      for(const source of [landing,gallery]) {
        assert(source.includes('href="'+url+'"') && source.includes(screenshot),slug+' missing preview');
      }
      assert(directory.includes('href="'+industry+'"') && sitemap.includes(industry+'</loc>') && !sitemap.includes(url+'</loc>'));
      assert(!landing.includes('noindex') && landing.includes('rel="canonical" href="https://prunusmedia.com'+industry+'"'));
      assert(landing.replaceAll(/&(?:amp|#38);/g,'&').includes(checkout));
      assert((await page.goto(base+url)).ok());
      await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode()}))});
      const bad=await page.evaluate(checkout=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page width');
        for(const node of document.querySelectorAll('h1,h2,h3,.identity,summary,a,p')) {
          if(node.getBoundingClientRect().width && node.scrollWidth>node.clientWidth+3 && node.clientWidth)issues.push(node.textContent.slice(0,35));
        }
        if(document.querySelectorAll('a[href="'+checkout+'"]').length<2)issues.push('checkout');
        for(const a of document.querySelectorAll('a[href^="#"]')) if(!document.getElementById(a.hash.slice(1)))issues.push(a.hash);
        return issues;
      },checkout);
      if(bad.length) problems.push({slug,width,bad});
      if(width===1080 && capture) await sharp(await page.screenshot()).webp({quality:84}).toFile('public'+screenshot);
      if(!capture) assert(existsSync('dist'+screenshot));
      if(width===390){
        await page.locator('#menu summary').click();
        await page.locator('#menu a[href="#services"]').click();
        assert(!await page.locator('#menu').evaluate(e=>e.open));
      }
      if(width===1080){
        await page.locator('.wide summary').first().click();
        assert(await page.locator('.wide [href="#services-0"]').isVisible());
        await page.keyboard.press('Escape');
      }
      await page.locator('.questions summary').first().click();
      assert(await page.locator('.questions p').first().isVisible());
    }
    await page.close();
    console.log(previews.length+' designs tested at '+width+'px');
  }
} finally { await browser.close(); }
assert.deepEqual(problems,[]);
