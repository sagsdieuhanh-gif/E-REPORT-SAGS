'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
async function reads(){
 let uid='A',requests=[],events={};
 const root={firebase:{auth:()=>({currentUser:uid?{uid}:null})},addEventListener:(e,f)=>events[e]=f,sagsV470Ref:path=>({toString:()=> 'https://db.example/'+path.split('/').filter(Boolean).join('/'),once:(...a)=>new Promise((resolve,reject)=>requests.push({uid,path,a,resolve,reject}))})};
 vm.runInNewContext(read('app/modules/firebase-read-coalescer.v1.js'),{window:root,setTimeout(){}});
 const get=p=>root.sagsV470Ref(p).once('value');
 const a=get('/flight/1'),b=get('flight/1/');assert.equal(a,b);assert.equal(requests.length,1);assert.equal(requests[0].uid,'A','network starts in the invoking account');
 uid='B';const c=get('flight/1');assert.notEqual(c,a);assert.equal(requests.length,2);
 uid='A';events['sags:logout']();events['sags:login']();const d=get('flight/1');assert.notEqual(d,a);assert.equal(requests.length,3);
 for(const r of requests)r.resolve({});await Promise.all([a,b,c,d]);assert.equal(root.sagsFirebaseReadCoalescer.active(),0);
 const fresh=get('flight/1');assert.equal(requests.length,4);requests.at(-1).reject(Error('offline'));await assert.rejects(fresh,/offline/);
 const retry=get('flight/1');assert.equal(requests.length,5);requests.at(-1).resolve({});await retry;
 uid=null;const x=get('flight/1'),y=get('flight/1');assert.notEqual(x,y);assert.equal(requests.length,7);requests.slice(-2).forEach(r=>r.resolve({}));await Promise.all([x,y]);
 uid='A';const q=root.sagsV470Ref('flight/1').once('value',()=>{}),z=get('flight/1');assert.notEqual(q,z);assert.equal(requests.length,9);requests.slice(-2).forEach(r=>r.resolve({}));await Promise.all([q,z]);
}
async function writes(){
 let epoch=1,requests=[],account='A';const c={chains:new Map,queuedVersions:new Map,capture:()=>({epoch}),version:e=>e.version,Promise,console,syncEntry:e=>new Promise((resolve,reject)=>requests.push({e,resolve,reject}))};
 const s=read('app/modules/cloud-draft-sync.v2.js');
 vm.runInNewContext(s.slice(s.indexOf('  function enqueue(entry){'),s.indexOf('  function scheduleCloud(')),c);
 const row={key:'A|F|field',account:'A',flightSessionId:'F',rosterAssignmentId:'RA',field:'time',part:'manual',atMs:100,version:{atMs:100,counter:0,writer:'T'},value:'12:34',updatedAtMs:100,pendingSync:true};
 const settle=()=>new Promise(r=>setImmediate(r));
 const a=c.enqueue(row),b=c.enqueue({...row});assert.equal(a,b);await settle();assert.equal(requests.length,1);
 const changed={...row,atMs:101,version:{...row.version,atMs:101},value:'12:35'};
 const d=c.enqueue(changed),e=c.enqueue({...changed});assert.equal(d,e);assert.notEqual(d,a);await settle();assert.equal(requests.length,1,'new version waits its turn');
 requests[0].resolve(true);await a;await settle();assert.equal(requests.length,2);assert.equal(requests[1].e.value,'12:35');
 requests[1].resolve(false);await d;await settle();assert.equal(c.queuedVersions.size,0);assert.equal(c.chains.size,0);
 const retry=c.enqueue(changed);await settle();assert.equal(requests.length,3,'failed version can be retried');
 epoch++;const after=c.enqueue(changed);assert.notEqual(after,retry,'no reuse after context changes');requests[2].resolve(false);await retry;await settle();assert.equal(requests.length,4);requests[3].resolve(true);await after;
 let handler,offs=0,ons=0;const ref={on:(e,h)=>{ons++;handler=h},off:(e,h)=>{assert.equal(e,'value');assert.equal(h,handler);offs++}};
 const ctx={offsetRef:null,offsetHandler:null,serverOffset:0,account:()=>account,root:{firebase:{database:()=>({ref:()=>ref})}}};
 vm.runInNewContext(s.slice(s.indexOf('  function stopClock(){'),s.indexOf('  function openDb(){')),ctx);
 ctx.installClock();ctx.installClock();assert.equal(ons,1);handler({val:()=>50});assert.equal(ctx.serverOffset,50);const old=handler;ctx.stopClock();ctx.stopClock();assert.equal(offs,1);old({val:()=>999});assert.equal(ctx.serverOffset,50);account='';ctx.installClock();assert.equal(ons,1);account='B';ctx.installClock();assert.equal(ons,2);old({val:()=>999});assert.equal(ctx.serverOffset,50);ctx.stopClock();
}
(async()=>{await reads();await writes();console.log('V1.59 Firebase: canonical simultaneous read coalescing, UID/session isolation, fresh retry, identical draft write dedup, version ordering and owned clock listener cleanup PASS')})().catch(e=>{console.error(e);process.exitCode=1});
