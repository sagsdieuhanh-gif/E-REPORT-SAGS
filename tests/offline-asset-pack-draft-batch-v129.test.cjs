'use strict';
const fs=require('fs'),assert=require('assert/strict');
const sw=fs.readFileSync('service-worker.js','utf8'),cloud=fs.readFileSync('app/modules/cloud-draft-sync.v2.js','utf8');
const start=sw.indexOf('async function prepareFlightAssets('),end=sw.indexOf("self.addEventListener('message'",start);
const keys=['./forms/fsags42.1/page-01.png','./pdf-bg/fsags42.1/page-01.jpg','./forms/bbbt/page-01.png','./forms/tvj/page-01.png','./forms/forms.registry.json','./assets/branding/logo.png'];
const cache=new Map(),fetched=[],checked=[];
const run=Function('readManifest','BUILD','caches','CACHE_NAME','sagsPriorShellNames','scopeUrl','checksum','sagsPriorAsset','fetchFresh',sw.slice(start,end)+';return prepareFlightAssets')(
 async()=>({build:'B',assets:Object.fromEntries(keys.map(k=>[k,{}]))}),'B',{open:async()=>({match:async k=>cache.get(k),put:async(k,v)=>cache.set(k,v),delete:async k=>cache.delete(k)})},'C',async()=>[],x=>x,async(r,m,p)=>{checked.push(p);assert.equal(r.path,p)},async()=>null,async p=>{fetched.push(p);return {path:p,clone(){return this}}});
(async()=>{
 const a=await run('fsags421');assert(a.ok);assert.equal(a.total,5);assert(!fetched.includes(keys[3]));assert(fetched.includes(keys[4]));
 const again=await run('fsags421');assert(again.ok);assert.equal(fetched.length,5,'second prepare reads verified cached bytes');const shift=await run(['fsags421','tvjgof035','fsags421']);assert(shift.ok);assert.equal(shift.total,6);assert.equal(shift.groups.length,2);assert.equal(fetched.length,6);
 await assert.rejects(()=>run('../../other'),/Unsupported/);
 assert.match(cloud,/scheduleCloud\(entry,saved\?8000:0\)/);assert.match(cloud,/clearTimeout\(idleCloudTimer\)/);assert.match(cloud,/lastWakeScope!==key/);
 console.log('Offline pack scoped and verified; batched drafts PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
