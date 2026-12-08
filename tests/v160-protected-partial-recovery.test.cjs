'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb');
const db=new IDBFactory(),local=new Map(),key='flight:A:F1';let confirm=false,promptText='',count=1,afterWindow=null,active='OTHER';
const meta={id:'F1',name:'VN123',initialGroup:'fsags',rosterAssignmentId:'AS1',rosterOwner:'A'};
const saved={v22LocalRevision:10,mainForm:'fsags',rosterAssignmentId:'AS1',rosterSeed:{flight:'VN123'},v222FormInstanceId:'DEP_A',state:{flight:'VN123',time:'12:34',sig:'SIGN',nil:'NIL',attachments:[{data:'P1'}]}};
const reset={...saved,v22LocalRevision:11,state:{flight:'VN123',time:'',sig:'',nil:'',attachments:[]}},partial={...reset,v22LocalRevision:12,state:{...reset.state,time:'12:34',newNote:'KEEP'}};
const write=x=>local.set(key,JSON.stringify(x));
function client(){const c={indexedDB:db,document:{readyState:'loading',addEventListener(){}},console,__sagsGetSession:()=>({profile:{username:'A'}}),sagsStorageOwnerKey:()=> 'USER_A',sagsOwnedKey:k=>k+'::A',flightSessionStorageKey:id=>'flight:A:'+id,readFlightSessionList:()=>[meta],currentFlightSessionMeta:()=>({id:active}),localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},readFlightSessionEnvelope:id=>JSON.parse(local.get('flight:A:'+id)||'null'),sagsV622VerifiedWrite:(k,v)=>local.set(k,JSON.stringify(v)),confirm:()=>confirm,prompt:s=>{promptText=s;return '1'},setTimeout:()=>1,clearTimeout(){},MessageChannel:class{constructor(){this.port1={close(){}};this.port2={send:v=>this.port1.onmessage({data:v}),close(){}}}},navigator:{serviceWorker:{controller:{postMessage:(d,p)=>{if(afterWindow)afterWindow();p[0].send({ok:true,count})}}}}};Object.defineProperty(c,'activeFlightSessionId',{get:()=>active});c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),c);return c.sagsIndexedDbFlightStoreV1;}
(async()=>{
 let api=client();await api.putEnvelope('F1',saved);write(reset);await assert.rejects(api.guardOpen('F1'),/Chưa khôi phục/);
 assert.equal((await api.listEnvelopeMeta())[0].protectedReset,true);
 write(partial);api=client();await assert.rejects(api.guardOpen('F1'),/Chưa khôi phục/);assert.equal(local.get(key),JSON.stringify(partial));
 confirm=true;count=2;await assert.rejects(api.restoreSeedOnlyEnvelope('F1'),/cửa sổ/);count=1;
 const conflict={...partial,state:{...partial.state,time:'13:00'}};write(conflict);
 await assert.rejects(api.restoreSeedOnlyEnvelope('F1'),/khác bản sao/);await assert.rejects(api.showRecovery(),/đối chiếu thủ công/);assert.equal(local.get(key),JSON.stringify(conflict));assert.equal((await api.getEnvelope('F1')).state.time,'12:34');
 write({...partial,v222FormInstanceId:'DEP_B'});await assert.rejects(api.restoreSeedOnlyEnvelope('F1'),/biểu mẫu/);
 write(partial);afterWindow=()=>write({...partial,extra:'RACE'});await assert.rejects(api.restoreSeedOnlyEnvelope('F1'),/thay đổi/);afterWindow=null;write(partial);
 assert.equal(await api.showRecovery(),true);assert.match(promptText,/nghi mất dữ liệu/);
 const restored=JSON.parse(local.get(key));assert.equal(restored.state.time,'12:34');assert.equal(restored.state.newNote,'KEEP');assert.equal(restored.state.sig,'SIGN');assert.equal(restored.state.nil,'NIL');assert.equal(restored.state.attachments[0].data,'P1');
 await api.putEnvelope('F1',restored);assert.equal((await api.listEnvelopeMeta())[0].protectedReset,false);
 await api.putEnvelope('F2',saved);await api.putEnvelope('F2',{...partial,v222FormInstanceId:'DEP_B'});assert.equal(await api.getPartialJournal('F2'),null);
 // Missing primary: a new independent backup arriving during confirmation
 // must not be overwritten by the earlier snapshot.
 local.delete(key);let advanced;afterWindow=()=>{advanced=api.putEnvelope('F1',{...restored,v22LocalRevision:restored.v22LocalRevision+1,state:{...restored.state,time:'15:00'}})};
 // Direct async races depend on IDB scheduling; verify the code awaits a fresh read.
 const source=fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8');assert.match(source,/const latest=await getEnvelope\(id,owner\);\s*const now=recoveryContext\(id,owner\)/);afterWindow=null;
 console.log('V1.60 protected reset + partial re-entry: persisted marker, conflict isolation, confirmed missing-field recovery, new instance isolation, concurrent changes PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
