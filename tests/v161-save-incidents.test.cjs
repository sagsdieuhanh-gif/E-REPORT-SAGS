'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb');
const db=new IDBFactory(),storage=new Map(),server=new Map();let uid='A',role='DH',now=Date.now(),online=true,writes=0,reads=0,deny=false;
const firestore=()=>({collection:name=>{assert.equal(name,'sags_save_incidents_v1');return {doc:id=>({set:async x=>{if(deny)throw Error('permission denied');assert.equal(id,uid);assert.equal(x.uid,uid);writes++;server.set(id,{...x,receivedAt:{toMillis:()=>now}})}}),orderBy(){return this},limit(){return this},get:async()=>{reads++;if(role!=='AD'||deny)throw Error('permission denied');return {forEach:fn=>server.forEach((x,id)=>fn({id,data:()=>x}))}}}}});firestore.FieldValue={serverTimestamp:()=> 'SERVER'};
const c={indexedDB:db,document:{readyState:'loading',hidden:false,addEventListener(){},querySelector:()=>({content:'V1.61'})},Date:class extends Date{static now(){return now}},console,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},firebase:{auth:()=>({currentUser:uid?{uid}:null}),firestore},navigator:{get onLine(){return online},userAgent:'iPhone Safari'},__sagsGetSession:()=>({role,profile:{username:uid}}),currentFlightSessionMeta:()=>({id:'F1',rosterAssignmentId:'A1',rosterFlightId:'VN123',rosterOpDate:'2026-12-08'}),readFlightSessionList:()=>[],setTimeout(){return 1},clearTimeout(){}};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),c);
const api=c.SAGSSaveDiagnostics,settle=async()=>{for(let i=0;i<30;i++)await new Promise(r=>setImmediate(r))};
(async()=>{
 api.record('LOCAL_SAVE_FAIL',{name:'QuotaExceededError',message:'PRIVATE_FORM_VALUE SIGNATURE data:image/jpeg;base64,SECRET'});await api.ownText();await settle();assert.equal(writes,1);assert.equal(server.get('A').cause,'QUOTA');assert.equal(server.get('A').browser,'Safari');assert.equal(server.get('A').flightId,'VN123');assert(!JSON.stringify(server.get('A')).includes('SECRET'));
 api.record('LOCAL_SAVE_FAIL',{name:'QuotaExceededError'});await settle();assert.equal(writes,1);assert.equal((await api.ownText()).split('\n').length,2);
 assert.match(await api.adminText(),/Chỉ ADMIN/);assert.equal(reads,0);
 online=false;now+=61000;api.record('RESET_PROTECTED');await api.ownText();await settle();assert.equal(writes,1);
 online=true;assert.equal(await api.flush(true),'SENT');assert.equal(writes,2);assert.equal(server.get('A').kind,'RESET_PROTECTED');
 uid='B';assert.match(await api.ownText(),/Chưa có/);now+=61000;deny=true;api.record('CLOUD_FAIL',{code:'permission-denied'});await api.ownText();await settle();assert.match(await api.ownText(),/PERMISSION/);assert.equal(writes,2);
 role='AD';deny=false;assert.match(await api.adminText(),/RESET_PROTECTED/);assert.equal(reads,1);
 // Persisted data must be projected to an allowlist, even after a malicious or
 // legacy local record. Reload context must not replace the latest incident.
 uid='C';role='DH';online=true;storage.set('save-incidents-v1::C',JSON.stringify([{id:'old',uid:'C',kind:'CLOUD_FAIL',cause:'NETWORK',atMs:now,signature:'PRIVATE_RAW',extra:'SECRET'}]));
 api.record('RELOAD');await api.ownText();assert.equal(await api.flush(true),'SENT');assert.equal(server.get('C').kind,'CLOUD_FAIL');assert(!JSON.stringify(server.get('C')).includes('PRIVATE_RAW'));assert(!('extra' in server.get('C')));
 uid='A';role='DH';online=false;for(let i=0;i<30;i++){now+=61000;api.record('IDB_MIRROR_FAIL');}await api.ownText();assert.equal((await api.ownText()).split('\n').length,25);
 now+=49*3600000;assert.match(await api.ownText(),/Chưa có/);
 const rules=fs.readFileSync('firebase/firestore.rules','utf8');const block=rules.slice(rules.indexOf('match /sags_save_incidents_v1/'),rules.indexOf('    // E-REPORT radio asset custody v1:'));assert.match(block,/allow read: if isAdmin\(\)/);assert.match(block,/activeUser\(\) && request.auth.uid == uid/);assert.match(block,/hasOnly/);assert.match(block,/receivedAt == request.time/);assert(!block.includes("'signature'"));
 console.log('V1.61 incident metadata only, quota classification, rate limiting, offline queue, account isolation, local retention, admin read guard and rule shape PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
