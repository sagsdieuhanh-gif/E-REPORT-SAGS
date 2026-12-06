'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');const {indexedDB}=require('fake-indexeddb');
let username='TEST_A',list=[{id:'F1',updatedAt:1},{id:'F2',updatedAt:1},{id:'F3',updatedAt:1}],reads=[],race=null;
const envs={F1:{state:{note:'ONE'}},F2:{state:{note:'TWO'}},F3:{state:{note:'THREE'}}},timers=new Map();let seq=0;
const c={indexedDB,document:{readyState:'loading',getElementById:()=>null,addEventListener(){}},console,addEventListener(){},__sagsGetSession:()=>({profile:{username}}),readFlightSessionList:()=>structuredClone(list),writeFlightSessionList:value=>{list=structuredClone(value)},readFlightSessionEnvelope:id=>{reads.push(id);if(race){const run=race;race=null;run()}return structuredClone(envs[id])},setTimeout:fn=>{timers.set(++seq,fn);return seq},clearTimeout:id=>timers.delete(id)};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),c);
(async()=>{
 const api=c.sagsIndexedDbFlightStoreV1;await api.mirrorNow('initial');assert.deepEqual(reads,['F1','F2','F3']);assert(api.installShadowWriteHook());
 const goodList=JSON.stringify(await api.getSessionList());
 const {IDBIndex}=require('fake-indexeddb'),getAll=IDBIndex.prototype.getAll;
 IDBIndex.prototype.getAll=function(){throw Error('Do not materialize all image envelopes')};
 try{
   const media={state:{sig:'KÝ TÊN 🇻🇳',text:'é漢😀',attachments:[{data:'data:image/jpeg;base64,'+'A'.repeat(200000)}]}};
   const written=await api.putEnvelope('MEDIA',media);
   assert.equal(written.bytes,Buffer.byteLength(JSON.stringify(media),'utf8'));
   const rows=await api.listEnvelopeMeta();assert.equal(rows.find(x=>x.sessionId==='MEDIA').bytes,written.bytes);
   assert.equal(JSON.stringify(await api.getEnvelope('MEDIA')),JSON.stringify(media));
   username='TEST_B';assert.equal((await api.listEnvelopeMeta()).length,0);username='TEST_A';
 }finally{IDBIndex.prototype.getAll=getAll;username='TEST_A'}

 for(const bad of [null,{},[null],[{id:''}],[{id:'F1'},{id:'F1'}]]){await assert.rejects(api.putSessionList(bad));assert.equal(JSON.stringify(await api.getSessionList()),goodList);}
 const readList=c.readFlightSessionList;c.readFlightSessionList=strict=>strict?null:[];
 await assert.rejects(api.mirrorCurrentLocalStorage());assert.equal(JSON.stringify(await api.getSessionList()),goodList);
 c.readFlightSessionList=readList;
 reads=[];envs.F2.state.note='NEW';c.writeFlightSessionList(list.map(x=>({...x,updatedAt:x.id==='F2'?2:x.updatedAt})));await api.mirrorNow('one-save');assert.deepEqual(reads,['F2'],'saving F2 does not parse photos from F1/F3');assert.equal((await api.getEnvelope('F2')).state.note,'NEW');assert.equal((await api.getEnvelope('F1')).state.note,'ONE');
 reads=[];c.writeFlightSessionList(list.map(x=>({...x,updatedAt:x.id==='F1'?3:x.updatedAt})));race=()=>{envs.F1.state.note='DURING MIRROR';c.writeFlightSessionList(list.map(x=>({...x,updatedAt:x.id==='F1'?4:x.updatedAt})))};await api.mirrorNow('first-pass');await api.mirrorNow('queued-pass');assert.deepEqual(reads,['F1','F1'],'save arriving during mirror receives a second pass');assert.equal((await api.getEnvelope('F1')).state.note,'DURING MIRROR');
 reads=[];const changing=api.mirrorCurrentLocalStorage(null,'TEST_A');username='TEST_B';const result=await changing;assert.equal(result.skipped,true);assert.deepEqual(reads,[],'account change prevents reading another account into old scope');assert.equal(await api.getEnvelope('F1'),null,'new account has no leaked envelope');
 username='TEST_A';assert.equal((await api.getEnvelope('F2')).state.note,'NEW');
 // Corrupt or missing localStorage must never destroy the independent backup.
 envs.F2={};let damaged=await api.mirrorCurrentLocalStorage(['F2']);assert.equal(damaged.errors.length,1);assert.equal((await api.getEnvelope('F2')).state.note,'NEW');
 envs.F2={state:null};damaged=await api.mirrorCurrentLocalStorage(['F2']);assert.equal(damaged.errors.length,1);assert.equal((await api.getEnvelope('F2')).state.note,'NEW');
 envs.F2={v22LocalRevision:20,state:{note:'SIGNED',sigArr:'SIGNATURE',remarks:'N/A'}};await api.mirrorCurrentLocalStorage(['F2']);
 envs.F2={v22LocalRevision:19,state:{note:'STALE'}};damaged=await api.mirrorCurrentLocalStorage(['F2']);assert.equal(damaged.errors.length,1);assert.equal((await api.getEnvelope('F2')).state.sigArr,'SIGNATURE');
 // Missing, zero, malformed and non-integer revisions cannot overwrite a signed version.
 for(const invalid of [undefined,null,0,-1,NaN,Infinity,20.5,'21']){
   const incoming={state:{}};if(invalid!==undefined)incoming.v22LocalRevision=invalid;
   envs.F2=incoming;damaged=await api.mirrorCurrentLocalStorage(['F2']);assert.equal(damaged.errors.length,1,'reject unsafe revision '+String(invalid));assert.equal((await api.getEnvelope('F2')).state.sigArr,'SIGNATURE');
 }
 await assert.rejects(api.putEnvelope('F2',{state:{}}),/revision/i);
 assert.equal((await api.getEnvelope('F2')).state.sigArr,'SIGNATURE');
 envs.F3={state:{}};damaged=await api.mirrorCurrentLocalStorage(['F3']);assert.equal(damaged.errors.length,1);assert.equal((await api.getEnvelope('F3')).state.note,'THREE');
 await api.putEnvelope('LEGACY_NEW',{state:{}});assert.equal(JSON.stringify((await api.getEnvelope('LEGACY_NEW')).state),'{}');
 await api.putEnvelope('STAMP',{v22LocalSavedAtMs:25,state:{note:'timestamp fallback'}});await assert.rejects(api.putEnvelope('STAMP',{state:{}}),/revision/i);
 const signed=await api.getEnvelope('F2');
 assert.equal((await api.putEnvelope('F2',signed)).unchanged,true);
 await assert.rejects(api.putEnvelope('F2',{v22LocalRevision:20,state:{note:'other tab'}}),/revision/i);
 await assert.rejects(api.putEnvelope('F2',{v22LocalRevision:21,state:{}}),/rỗng/);
 const inFlight={v22LocalRevision:19,state:{note:'stale snapshot'}};
 const writing=api.putEnvelope('F2',inFlight);
 inFlight.v22LocalRevision=22;
 await assert.rejects(writing,/cũ hơn/);
 assert.equal((await api.getEnvelope('F2')).state.sigArr,'SIGNATURE');
 envs.F2={v22LocalRevision:21,state:{note:''}};const newer=await api.mirrorCurrentLocalStorage(['F2']);assert.equal(newer.errors.length,0);assert.equal((await api.getEnvelope('F2')).state.note,'','explicit newer clearing remains allowed');
 // Recovery cannot overwrite a primary, restore an active/deleted session, or cross accounts.
 const local=new Map();c.localStorage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)};
 c.sagsStorageOwnerKey=()=> 'USER_'+username;c.sagsOwnedKey=k=>k+'::'+username;
 c.flightSessionStorageKey=id=>'flight:'+username+':'+id;c.activeFlightSessionId='F1';
 c.confirm=()=>true;c.sagsV622VerifiedWrite=(k,v)=>{local.set(k,JSON.stringify(v));envs[k.split(':').pop()]=JSON.parse(JSON.stringify(v))};
 c.MessageChannel=class{constructor(){this.port1={close(){}};this.port2={send:v=>this.port1.onmessage({data:v}),close(){}}}};
 let count=1;c.navigator={serviceWorker:{controller:{postMessage:(d,p)=>p[0].send({ok:true,count})}}};
 list.push({id:'REC',updatedAt:1,initialGroup:'fsags',rosterAssignmentId:'A'});
 await api.putEnvelope('REC',{v22LocalRevision:100,mainForm:'fsags',rosterAssignmentId:'A',state:{sig:'SIGN',attachments:[{data:'PHOTO'}]}});
 await assert.rejects(api.restoreMissingEnvelope('F1'),/đang mở/);
 await assert.rejects(api.restoreMissingEnvelope('DELETED'),/danh sách/);
 local.set(c.flightSessionStorageKey('REC'),'DAMAGED');await assert.rejects(api.restoreMissingEnvelope('REC'),/không ghi đè/);assert.equal(local.get(c.flightSessionStorageKey('REC')),'DAMAGED');
 local.delete(c.flightSessionStorageKey('REC'));count=2;await assert.rejects(api.restoreMissingEnvelope('REC'),/cửa sổ/);assert.equal(local.size,0);
 count=1;assert.equal(await api.restoreMissingEnvelope('REC'),true);assert.equal(JSON.parse(local.get(c.flightSessionStorageKey('REC'))).state.sig,'SIGN');
 assert.equal(JSON.parse(local.get(c.flightSessionStorageKey('REC'))).state.attachments[0].data,'PHOTO');
 assert.equal((await api.getEnvelope('REC')).state.sig,'SIGN');
 await assert.rejects(api.restoreMissingEnvelope('REC'),/không ghi đè/);
 // Restore a damaged list only when every primary envelope still exists.
 const listKey=c.sagsOwnedKey('sagsFlightSessionsV1');
 await api.putSessionList([{id:'REC',rosterAssignmentId:'A'}]);
 local.set(listKey,'{broken');
 c.readFlightSessionList=strict=>{try{return JSON.parse(local.get(listKey))}catch(e){if(strict)throw e;return []}};
 const write=c.sagsV622VerifiedWrite;c.sagsV622VerifiedWrite=(k,v)=>{if(k===listKey)local.set(k,JSON.stringify(v));else write(k,v)};
 count=2;await assert.rejects(api.restoreUnreadableList(),/cửa sổ/);assert.equal(local.get(listKey),'{broken');
 count=1;const primaryKey=c.flightSessionStorageKey('REC'),primary=local.get(primaryKey);local.delete(primaryKey);
 await assert.rejects(api.restoreUnreadableList());assert.equal(local.get(listKey),'{broken');
 local.set(primaryKey,primary);assert.equal(await api.restoreUnreadableList(),true);
 assert.equal(JSON.parse(local.get(listKey))[0].id,'REC');assert.equal(local.get(primaryKey),primary);
 assert.equal([...local].find(([k])=>k.startsWith(listKey+'::unreadable::'))[1],'{broken');
 await assert.rejects(api.restoreUnreadableList(),/hợp lệ/);
 console.log('V2.5.33 IndexedDB: changed-flight-only mirror, queued save follow-up, retained other flights and account-switch isolation passed');
})().catch(e=>{console.error(e);process.exitCode=1});
