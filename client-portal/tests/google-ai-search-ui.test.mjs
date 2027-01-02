import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js=readFileSync(new URL('../public/seo-dashboard.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
class El{
  constructor(){this.value='28';this.children=[];this.textContent='';this.classList={add(){},remove(){},toggle(){}};}
  replaceChildren(){this.children=[];this.textContent='';}
  addEventListener(){}
  setAttribute(){}
}
test('AI tab renders separated measured data, empty/error states, and guards against a stale tenant response',async()=>{
  assert.match(html,/data-report="google-ai"/);assert.match(html,/not additional traffic/);
  const els=new Map(),$=id=>{if(!els.has(id))els.set(id,new El());return els.get(id)};
  const state={clientId:'A',session:{admin:true}};
  let resolve,path;
  const add=(p,t,v)=>{const e=new El();e.textContent=v;p.children.push(e);return e;};
  const ctx=vm.createContext({$,state,document:{querySelectorAll:()=>[]},number:String,date:String,
    seoDelta:()=>'',seoPercent:v=>Math.round(v*100)+'%',measure:(p,a,b)=>add(p,'div',a+' '+b),
    seoRow:(p,v)=>add(p,'tr',v.join(' ')),seoEmptyRow:(p,v)=>add(p,'tr',v),
    api:x=>{path=x;return new Promise(r=>resolve=r)}});
  vm.runInContext(js,ctx);
  vm.runInContext("seoSection='google-ai'",ctx);
  const data={client_id:'A',status:'ready',host:'a.example.com',period:{start:'2026-12-01',end:'2026-12-28'},
    current:{clicks:4,impressions:70,ctr:.057},previous:null,pages:[{path:'/service/',clicks:4,impressions:70,ctr:.057}]};
  let req=ctx.loadGoogleAiSearch();assert.equal(path,'/api/seo/google-ai?client=A&days=28');
  resolve(data);await req;
  assert.equal($('seo-google-ai-metrics').children[0].textContent,'AI search clicks 4');
  assert.ok($('seo-google-ai-rows').children[0].textContent.includes('/service/'));
  req=ctx.loadGoogleAiSearch();state.clientId='B';resolve(data);await req;
  assert.equal($('seo-google-ai-metrics').children.length,0);
  req=ctx.loadGoogleAiSearch();resolve({...data,client_id:'B',status:'no_data',current:null});await req;
  assert.match($('seo-google-ai-status').textContent,/no AI search impressions/);
  req=ctx.loadGoogleAiSearch();resolve({client_id:'B',status:'unavailable',reason:'Provider unavailable'});await req;
  assert.equal($('seo-google-ai-status').textContent,'Provider unavailable');
});
