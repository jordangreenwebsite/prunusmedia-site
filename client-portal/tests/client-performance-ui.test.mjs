import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const router=readFileSync(new URL('../public/portal-pages.js',import.meta.url),'utf8');
const js=readFileSync(new URL('../public/client-performance-ui.js',import.meta.url),'utf8');
class El{
  constructor(tag='div',text=''){this.tag=tag;this.textContent=text;this.children=[];this.events={};this.value='28';}
  append(el){this.children.push(el);}
  replaceChildren(){this.children=[];this.textContent='';}
  setAttribute(){}
  addEventListener(name,fn){this.events[name]=fn;}
  get text(){return this.textContent+' '+this.children.map(el=>el.text).join(' ');}
}
test('client performance entry points and actual view render, switch period and clear stale private data',async()=>{
  assert.equal((html.match(/data-portal-route="performance" data-context="business" data-permission="both"/g)||[]).length,2);
  assert.match(router,/clientViews=new Set\(\[[^\]]*'performance'/);
  assert.match(router,/businessShortcut\(links,'performance'/);
  const els=new Map();
  const $=id=>{if(!els.has(id))els.set(id,new El());return els.get(id)};
  const add=(p,t,v='')=>{const e=new El(t,v??'');p.append(e);return e};
  const state={session:{admin:false},clientId:'A'};
  let resolver,route='performance',requestPath;
  const ctx=vm.createContext({$,add,state,portalView:()=>route,stat:(p,a,b,c)=>add(p,'div',[a,b,c].join(' ')),
    date:v=>v,api:path=>{requestPath=path;return new Promise(resolve=>resolver=resolve);}});
  vm.runInContext(js,ctx);
  const report={client_id:'A',fetchedAt:'2026-12-29',analytics:{status:'ready',period:{start:'2026-12-01',end:'2026-12-28'},
    current:{users:9,sessions:11,pageViews:18,engagementRate:.5},previous:{users:4,sessions:6,pageViews:8},
    channels:[{channel:'Direct',sessions:4}],landingPages:[{path:'/roofing/',sessions:7}],dailySessions:[{day:'20261227',sessions:11}]},
    search:{status:'ready',period:{start:'2026-11-29',end:'2026-12-26'},current:{clicks:3,impressions:17,ctr:.17,position:9},
      previous:{clicks:2,impressions:10},queries:[{query:'roof repairs',clicks:3,impressions:17,position:9}],daily:[{date:'2026-12-25',clicks:3}]},
    enquiries:{count:2,period:{start:'2026-12-01',end:'2026-12-28'}}};
  const first=ctx.loadClientPerformance();
  assert.equal(requestPath,'/api/client-performance?client=A&days=28');
  resolver(report);await first;
  const text=$('performance-results').text;
  for(const value of ['Active visitors 9','Direct','/roofing/','Search clicks 3','roof repairs','Recorded enquiries 2','2026-12-27'])assert.ok(text.includes(value),value);
  $('performance-days').value='7';
  const pending=ctx.loadClientPerformance(true);
  assert.ok(requestPath.endsWith('days=7'));
  state.clientId='B';ctx.clearClientPerformance();
  resolver(report);await pending;
  assert.equal($('performance-results').children.length,0);
  const second=ctx.loadClientPerformance();
  resolver({client_id:'B',fetchedAt:'today',analytics:{status:'not_connected'},search:{status:'unavailable'},enquiries:{count:0,period:{}}});
  await second;
  assert.ok($('performance-results').text.includes('Analytics is not connected'));
  assert.ok($('performance-results').text.includes('Search Console is temporarily unavailable'));
  assert.ok(!$('performance-results').text.includes('roof repairs'));
  route='overview';ctx.clearClientPerformance();
  assert.equal($('performance-results').children.length,0);
});
