'use strict';
const fs=require('fs'),assert=require('assert/strict');
async function run(source,assert){
 const start=source.indexOf('const S=v=>'),end=source.indexOf('function ensureHomeButton');
 assert(start>=0&&end>start,'mailbox source boundaries');
 const init=Function('root','localStorage','setTimeout','clearTimeout','document',source.slice(start,end)+'\nreturn root;');
 const d='2026-12-05',u='TEST_A',key='sags:mail-day:v478:'+u+':'+d;
 const data={A:{assignmentId:'A',targetUser:u,opDate:d,flightId:'F1',active:true},B:{assignmentId:'B',targetUser:'TEST_B',opDate:d,flightId:'F2',active:true}};
 function env(online,cache,serverData){
   const storage=new Map(cache===undefined?[]:[[key,JSON.stringify({user:u,date:d,items:cache})]]);
   let calls=0,timers=0,person=u;
   const root={navigator:{onLine:online},__sagsGetSession:()=>({role:'DH',profile:{username:person}}),sagsV470Ref:()=>{calls++;return {orderByChild(){return this},equalTo(){return this},once(){return Promise.resolve({val:()=>serverData||{}})}}}};
   init(root,{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},()=>{timers++;return 1},()=>{},{getElementById:()=>null});
   return {root,storage,calls:()=>calls,timers:()=>timers,person:v=>{person=v}};
 }
 const e=env(false,data);let m=await e.root.sagsV478ManifestForWorker(d);
 assert(m.fromDeviceCache&&Object.keys(m.items).join()==='A','offline cached roster scoped to account');
 assert(e.calls()===0&&e.timers()===0,'offline no network or timeout');
 assert(e.root.sagsV478GetAssignmentFast('A',d)===null,'offline cache never authorizes claim');
 e.person('TEST_B');let rejected=false;try{await e.root.sagsV478ManifestForWorker(d)}catch(_){rejected=true}assert(rejected&&e.calls()===0,'different account cannot read cache');
 const n=env(false);rejected=false;try{await n.root.sagsV478ManifestForWorker(d)}catch(_){rejected=true}assert(rejected&&n.calls()===0&&n.timers()===0,'offline without preload fails immediately');
 const o=env(true,undefined,{});await assert.rejects(o.root.sagsV478ManifestForWorker(d),/TẢI PHÂN CHUYẾN/);assert.equal(o.calls(),0,'first open must not fetch');m=await o.root.sagsV478ManifestForWorker(d,true);assert(!m.fromDeviceCache&&o.storage.has(key),'first empty server roster is cached');
 o.root.navigator.onLine=false;m=await o.root.sagsV478ManifestForWorker(d);assert(m.fromDeviceCache&&o.calls()===1,'warm in-memory roster marked offline');
 const r=env(false,data,{A:{...data.A,bay:'42'}});await r.root.sagsV478ManifestForWorker(d);r.root.navigator.onLine=true;m=await r.root.sagsV478ManifestForWorker(d);assert(m.fromDeviceCache&&r.calls()===0,'reconnect does not fetch');m=await r.root.sagsV478ManifestForWorker(d,true);assert(!m.fromDeviceCache&&m.items.A.bay==='42'&&r.calls()===1,'manual refresh fetches changed assignment');m=await r.root.sagsV478ManifestForWorker(d);assert(m.fromDeviceCache&&r.calls()===1,'reopen reuses snapshot');
 const fail=env(false,data,{A:{...data.A,bay:'NEW'}});await fail.root.sagsV478ManifestForWorker(d);fail.root.navigator.onLine=true;
 const before=fail.storage.get(key);const original=fail.storage.set;fail.storage.set=()=>{throw Error('quota')};
 m=await fail.root.sagsV478ManifestForWorker(d,true);assert(m.fromDeviceCache);assert.equal(m.items.A.bay,undefined);assert.equal(fail.storage.get(key),before);fail.storage.set=original;
 return 11;
}
run(fs.readFileSync('app/modules/roster-lite.v5.js','utf8'),assert).then(n=>console.log('Offline roster: '+n+' assertions passed')).catch(e=>{console.error(e);process.exitCode=1});
