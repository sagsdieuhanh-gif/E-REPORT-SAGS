'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb');
const db=new IDBFactory(),local=new Map();let owner='A',active='OTHER',confirm=false,alerts=0,timers=0;
const meta={id:'F1',name:'VN123',initialGroup:'fsags',rosterAssignmentId:'AS1',rosterOwner:'A'};
const saved={v22LocalRevision:10,mainForm:'fsags',rosterAssignmentId:'AS1',rosterSeed:{flight:'VN123'},state:{flight:'VN123',time:'12:34',sig:'SIGN',attachments:[{data:'PHOTO'}]}};
const reset={...saved,v22LocalRevision:11,state:{flight:'VN123',time:'',sig:'',attachments:[]}},key='flight:A:F1',write=x=>local.set(key,JSON.stringify(x));
function client(){const c={indexedDB:db,document:{readyState:'loading',addEventListener(){}},console,__sagsGetSession:()=>({profile:{username:owner}}),sagsStorageOwnerKey:()=> 'USER_'+owner,sagsOwnedKey:k=>k+'::'+owner,flightSessionStorageKey:id=>'flight:'+owner+':'+id,readFlightSessionList:()=>[meta],currentFlightSessionMeta:()=>({id:active}),localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},readFlightSessionEnvelope:id=>JSON.parse(local.get('flight:'+owner+':'+id)||'null'),sagsV622VerifiedWrite:(k,v)=>local.set(k,JSON.stringify(v)),confirm:()=>confirm,alert:()=>alerts++,setTimeout:()=>++timers,clearTimeout(){},MessageChannel:class{constructor(){this.port1={close(){}};this.port2={send:v=>this.port1.onmessage({data:v}),close(){}}}},navigator:{serviceWorker:{controller:{postMessage:(d,p)=>p[0].send({ok:true,count:1})}}}};
 Object.defineProperty(c,'activeFlightSessionId',{get:()=>active});c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),c);return c.sagsIndexedDbFlightStoreV1;}
(async()=>{
 let api=client();await api.putEnvelope('F1',saved);write(reset);
 await assert.rejects(api.guardOpen('F1'),/Chưa khôi phục/);assert.equal(local.get(key),JSON.stringify(reset));
 const partial={...reset,v22LocalRevision:12,state:{...reset.state,time:'13:00'}};
 api=client();await assert.rejects(api.putEnvelope('F1',partial),/roster/);assert.equal((await api.getEnvelope('F1')).state.sig,'SIGN','persisted protection survives restart');
 active='F1';await api.warnActiveReset();await api.warnActiveReset();assert.equal(alerts,1);await assert.rejects(api.guardOpen('F1'),/Không nhập lại/);
 active='OTHER';confirm=true;assert.equal(await api.guardOpen('F1'),true);const restored=JSON.parse(local.get(key));assert.equal(restored.state.sig,'SIGN');assert.equal(restored.state.attachments[0].data,'PHOTO');
 await api.putEnvelope('F1',restored);const next={...restored,v22LocalRevision:restored.v22LocalRevision+1,state:{...restored.state,time:'14:00'}};await api.putEnvelope('F1',next);assert.equal((await api.getEnvelope('F1')).state.time,'14:00');
 write({...reset,v22FormInstanceId:'DIFFERENT'});assert.equal(await api.guardOpen('F1'),true,'different form instance must not trigger recovery');
 write(reset);owner='B';assert.equal(await api.guardOpen('F1'),true);assert.equal(await api.getEnvelope('F1'),null);owner='A';
 const shared=fs.readFileSync('app/core/phases/core-shared.js','utf8'),rt=fs.readFileSync('app/core/runtime.v503hf2.bundle.js','utf8');assert(shared.includes('guardOpen(meta.id);await root.switchFlightSession'));assert(rt.includes('guardOpen(meta.id);root.switchFlightSession'));
 console.log('V1.54 pre-open reset guard, confirmed recovery, restart protection, instance/account isolation PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
