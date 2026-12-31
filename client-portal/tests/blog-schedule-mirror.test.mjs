import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateMirror,mirrorPosts,mirrorInfo,domainKey,loadBlogMirror} from '../src/blog-schedule-mirror.js';
const data={version:1,as_of:'2026-11-19',businesses:[{domain:'one.example.com',articles:[{id:'one',title:'A planned guide',date:'2026-11-19',status:'awaiting',url:'https://one.example.com/blog/a/'},{id:'two',title:'A published guide',date:'2026-11-16',status:'published',url:'https://one.example.com/blog/b/'}]},{domain:'other.example.com',articles:[{id:'three',title:'Private other tenant',date:'2027-01-01',status:'planned'}]}]};
test('mirror stays scoped to registered domain, deduplicates native posts and does not mislabel unverified releases',()=>{
 const mirror=validateMirror(data);
 const posts=mirrorPosts(mirror,{id:'client',domain:'www.one.example.com',name:'One'},[]);
 assert.equal(posts.length,2);assert.equal(posts[0].status,'scheduled');assert.equal(posts[0].mirror_status,'awaiting');assert.equal(posts[0].published_url,'');assert.equal(posts[1].status,'published');assert.equal(posts[0].read_only,true);assert.equal(posts[0].client_id,'client');
 assert.equal(mirrorPosts(mirror,{domain:'one.example.com'},[{title:'A planned guide'}]).length,1);
 assert.deepEqual(mirrorPosts(mirror,{domain:'unknown.example.com'}),[]);
 assert.equal(mirrorInfo(mirror,'other.example.com').registered,true);
 assert.equal(domainKey('www.one.example.com'),'one.example.com');
});
test('rejects cross-tenant links and published items with no link',()=>{
 const bad=structuredClone(data);bad.businesses[0].articles[0].url='https://other.example.com/blog/a/';assert.throws(()=>validateMirror(bad));
 const noLink=structuredClone(data);delete noLink.businesses[0].articles[1].url;assert.throws(()=>validateMirror(noLink));
});
test('no token does not attempt remote access',async()=>assert.equal((await loadBlogMirror({})).status,'not-configured'));

test('accepts established journal and guide routes only for their registered domains',()=>{
 const article={id:'a',title:'Verified article',date:'2026-12-03',status:'published'};
 const fixture={version:1,as_of:'2026-12-03',businesses:[{domain:'michalrebekahart.com',articles:[{...article,url:'https://www.michalrebekahart.com/journal/example/'}]},{domain:'windowcleaningcalculator.co.uk',articles:[{...article,url:'https://windowcleaningcalculator.co.uk/guides/example/'}]}]};
 assert.equal(validateMirror(fixture).businesses.length,2);
 const wrong=structuredClone(fixture);wrong.businesses[0].articles[0].url='https://michalrebekahart.com/guides/example/';assert.throws(()=>validateMirror(wrong));
 const foreign=structuredClone(fixture);foreign.businesses[0].articles[0].url='https://windowcleaningcalculator.co.uk/guides/example/';assert.throws(()=>validateMirror(foreign));
});

test('accepts flower journal only within the registered Sweet Pea domain',()=>{
 const article={id:'flowers-one',title:'Verified flower journal',date:'2026-12-24',status:'published'};
 const fixture={version:1,as_of:'2026-12-24',businesses:[{domain:'mysweetpeaflowers.com',articles:[{...article,url:'https://www.mysweetpeaflowers.com/flower-journal/example/'}]},{domain:'other.example.com',articles:[{...article,url:'https://other.example.com/blog/example/'}]}]};
 const result=validateMirror(fixture);assert.equal(result.businesses[0].articles[0].url,fixture.businesses[0].articles[0].url);
 assert.equal(mirrorPosts(result,{id:'flowers',domain:'www.mysweetpeaflowers.com'}).length,1);
 const wrong=structuredClone(fixture);wrong.businesses[1].articles[0].url='https://other.example.com/flower-journal/example/';assert.throws(()=>validateMirror(wrong));
 const foreign=structuredClone(fixture);foreign.businesses[0].articles[0].url='https://other.example.com/flower-journal/example/';assert.throws(()=>validateMirror(foreign));
 const prefix=structuredClone(fixture);prefix.businesses[0].articles[0].url='https://mysweetpeaflowers.com/flower-journal-invalid/example/';assert.throws(()=>validateMirror(prefix));
});

test('keeps skipped row IDs in the mirror but never renders a scheduled post',()=>{
 const fixture=structuredClone(data);fixture.businesses[0].articles.push({id:'skipped-guide',title:'Skipped overlapping guide',date:'2026-12-31',status:'skipped'});
 const mirror=validateMirror(fixture);assert.equal(mirror.businesses[0].articles.length,3);assert.equal(mirror.businesses[0].articles[2].id,'skipped-guide');
 assert.equal(mirrorPosts(mirror,{domain:'one.example.com'}).length,2);assert.equal(mirrorPosts(mirror,{domain:'other.example.com'}).length,1);
 const foreign=structuredClone(fixture);foreign.businesses[0].articles[2].url='https://other.example.com/blog/foreign/';assert.throws(()=>validateMirror(foreign));
 const unknown=structuredClone(fixture);unknown.businesses[0].articles[2].status='unknown';assert.throws(()=>validateMirror(unknown));
});
