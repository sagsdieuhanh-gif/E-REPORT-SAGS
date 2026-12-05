'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8'),src=read('app/modules/admin-423-vector-lab.v1.js'),html=read('index.html');
const reg=JSON.parse(read('forms/forms.registry.json')).forms.find(x=>x.id==='fsags423');
const pilot=JSON.parse(read('data/fsags423-vector-lab.v1.json'));
assert.equal(pilot.form,'FSAGS42.3');assert.equal(pilot.fields.length,206);
assert.equal(reg.fields.length,pilot.fields.length);assert.equal(pilot.fields.filter(x=>x.p===1).length,144);
assert.equal(pilot.fields.filter(x=>x.p===2).length,62);
for(const original of reg.fields){
 const x=pilot.fields.find(f=>f.k===original.key&&f.p===(original.pageId==='p2'?2:1));
 assert.ok(x,'missing original field '+original.key);assert.equal(x.t,original.type);assert.equal(x.l,original.label);
 assert.ok(Math.abs(x.x-original.x*1241)<=.1&&Math.abs(x.y-original.y*1755)<=.1,'field coordinate mismatch '+original.key);
}
assert.match(src,/createElementNS/,'SVG must be native vector');
assert.match(src,/allowed\(\)/,'Admin session check');
assert.match(src,/role==="ADMIN"/);
assert.match(src,/document\.body\.classList\.contains\("v157-authenticated"\)/);
for(const disallowed of ['<img','localStorage','sessionStorage','firebase.','sagsV470Ref','persist(','page-01.png','toDataURL'])assert.ok(!src.includes(disallowed),'pilot must be isolated: '+disallowed);
assert.ok(html.includes('id="v423VectorLabOpenBtn"'));
assert.ok(html.includes('id="sags-admin-423-vector-lab-lazy"'));
assert.ok(![...html.matchAll(/<script[^>]*src="([^"]*admin-423-vector-lab[^"]*)"/g)].length,'module must be loaded on Admin click only');
const sw=read('service-worker.js');assert.ok(sw.includes('./app/modules/admin-423-vector-lab.v1.js'));assert.ok(sw.includes('./data/fsags423-vector-lab.v1.json'));
assert.equal((html.match(/<link[^>]*rel="stylesheet"/g)||[]).length,6);
assert.equal(JSON.parse(read('version.json')).version,'V1.22');
console.log('Admin SVG 42.3 prototype: 206 exact field identities, 2 pages, no image/state writes, lazy Admin-only access PASS');
