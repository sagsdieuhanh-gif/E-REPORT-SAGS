'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb');
const db=new IDBFactory(),local=new Map(),key='flight:A:F1',cpKey='sagsV22LocalCheckpoint::F1::A';let owner='A',active='OTHER',confirm=false,count=1,chosen='1',promptText='',afterWindow=null;
const meta={id:'F1',name:'VN123',initialGroup:'fsags',rosterAssignmentId:'AS1',rosterOwner:'A'};
const saved={v22LocalRevision:10,mainForm:'fsags',rosterAssignmentId:'AS1',rosterSeed:{flight:'VN123'},state:{flight:'VN123',time:'12:34',sig:'SIGN',nil:'NIL',checked:true,other:'KEEP',attachments:[{data:'P1'},{data:'P2'}]}};
const partial={...saved,v22LocalRevision:11,state:{...saved.state,time:'',sig:'',nil:'N/A',checked:false,other:'NEW',attachments:[{data:'P1'}]}};
const write=x=>local.set(key,JSON.stringify(x));
function client(){const c={indexedDB:db,document:{readyState:'loading',addEventListener(){}},console,__sagsGetSession:()=>({profile:{username:owner}}),sagsStorageOwnerKey:()=> 'USER_'+owner,sagsOwnedKey:k=>k+'::'+owner,flightSessionStorageKey:id=>'flight:'+owner+':'+id,readFlightSessionList:()=>[meta],currentFlightSessionMeta:()=>({id:active}),localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},readFlightSessionEnvelope:id=>JSON.parse(local.get('flight:'+owner+':'+id)||'null'),sagsV622VerifiedWrite:(k,v)=>local.set(k,JSON.stringify(v)),confirm:()=>confirm,prompt:s=>{promptText=s;return chosen},setTimeout:()=>1,clearTimeout(){},MessageChannel:class{constructor(){this.port1={close(){}};this.port2={send:v=>this.port1.onmessage({data:v}),close(){}}}},navigator:{serviceWorker:{controller:{postMessage:(d,p)=>{if(afterWindow)afterWindow();p[0].send({ok:true,count})}}}}};Object.defineProperty(c,'activeFlightSessionId',{get:()=>active});c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),c);return c.sagsIndexedDbFlightStoreV1;}
(async()=>{
 let api=client();await api.putEnvelope('F1',saved);write(partial);
 const out=await api.putEnvelope('F1',partial);assert.equal(out.partialCount,4);assert.equal((await api.getEnvelope('F1')).state.nil,'N/A','ordinary save remains valid');
 api=client();let j=await api.getPartialJournal('F1');assert.equal(j.state.sig,'SIGN');assert.equal(j.state.time,'12:34');assert.equal(j.state.checked,true);assert.equal(j.state.attachments.length,2);assert(!('nil' in j.state));assert(!('flight' in j.state));
 const later={...partial,v22LocalRevision:12,state:{...partial.state,other:''}};write(later);await api.putEnvelope('F1',later);j=await api.getPartialJournal('F1');assert.equal(j.state.other,'NEW');assert.equal(j.state.sig,'SIGN');
 const rows=await api.listEnvelopeMeta();assert.equal(rows[0].partialCount,5);assert(rows[0].bytes>JSON.stringify(later).length);assert.match(api.mirrorLabel({indexedDb:{sessions:rows}}),/bản sao từng phần/);
 assert.equal(await api.restorePartialEnvelope('F1'),false);assert.equal(local.get(key),JSON.stringify(later));confirm=true;
 count=2;await assert.rejects(api.restorePartialEnvelope('F1'),/cửa sổ/);count=1;
 active='F1';await assert.rejects(api.restorePartialEnvelope('F1'),/đang mở/);active='OTHER';
 local.set(cpKey,JSON.stringify({localRevision:13,sessionId:'F1',rosterAssignmentId:'AS1',envelope:later}));await assert.rejects(api.restorePartialEnvelope('F1'),/Checkpoint/);local.delete(cpKey);
 afterWindow=()=>write({...later,custom:'CHANGED'});await assert.rejects(api.restorePartialEnvelope('F1'),/thay đổi/);afterWindow=null;write(later);
 assert.equal(await api.showRecovery(),true);assert.match(promptText,/4 ô đã trống/);
 const restored=JSON.parse(local.get(key));assert.equal(restored.state.sig,'SIGN');assert.equal(restored.state.time,'12:34');assert.equal(restored.state.checked,true);assert.equal(restored.state.other,'NEW');assert.equal(restored.state.nil,'N/A');assert.equal(restored.state.attachments.length,1,'nonempty photo list is not overwritten');assert(restored.v22LocalRevision>12);
 await api.putEnvelope('F1',restored);j=await api.getPartialJournal('F1');assert.deepEqual(Object.keys(j.state),['attachments']);await assert.rejects(api.restorePartialEnvelope('F1'),/Không có ô trống/);
 owner='B';assert.equal(await api.getPartialJournal('F1'),null);owner='A';
 await api.putEnvelope('F2',saved);await api.putEnvelope('F2',{...partial,v22FormInstanceId:'NEW'});assert.equal(await api.getPartialJournal('F2'),null);
 await api.putEnvelope('F3',saved);await assert.rejects(api.putEnvelope('F3',{...partial,v22LocalRevision:9}),/cũ hơn/);assert.equal(await api.getPartialJournal('F3'),null);
 await api.putEnvelope('F4',saved);await api.putEnvelope('F4',partial);await api.putEnvelope('F4',{...partial,v22LocalRevision:12,state:{...partial.state,time:'13:00'}});assert.equal((await api.getPartialJournal('F4')).state.time,'12:34');
 console.log('V1.55 partial journal: ordinary edit, durable field loss archive, no overwrite of nonempty media, incremental losses, confirmed recovery, account/instance/revision isolation PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
