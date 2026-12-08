'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const src=fs.readFileSync('app/modules/radio-custody.v1.js','utf8');
const start=src.indexOf('async function acceptNativePhoto(');
const end=src.indexOf('async function normalizeLargeDraftPhoto(',start);
const errStart=src.indexOf('function draftError(');
const errEnd=src.indexOf('function radioNativeDraftDb(',errStart);
assert(start>0&&end>start&&errStart>0&&errEnd>errStart);
assert(src.includes('id="radioRetryDraftPhoto"'),'UI must offer retry without opening the camera');
assert(src.includes('pendingNativeCapture={file,receivedAt,uid:activeUid,code:activeCode}'));
assert(src.includes("if(!/radio-draft-(?:QuotaExceededError|DataCloneError)/.test(S(error?.code)))throw error"));
assert(src.includes("canvas.toBlob(resolve,'image/jpeg',.85)"));
assert(src.includes('await saveNativeDraft(file,next,[])'),'photo is persisted once on healthy devices');
assert(!src.includes('await saveNativeDraft(file,next,[]);\n   nativeDraft=next;'),'no duplicate full-photo write');
assert(src.includes('db.onclose=()=>{nativeDraftDb=null}'),'stale Safari IDB connections must be released');
assert(src.includes("if(!request.result.objectStoreNames.contains('drafts'))"),'IDB upgrade is idempotent');
assert(src.includes("{name:'BlockedError'}"),'blocked transaction has explicit classification');
assert(!src.includes('indexedDB.deleteDatabase('),'never delete local evidence on failure');
assert(!src.includes('localStorage.clear('),'never clear other drafts');
const draftError=new Function('S','console',
  src.slice(errStart,errEnd)+';return draftError;')(
  v=>String(v??'').trim(),{warn(){}});
assert.match(draftError({name:'QuotaExceededError'}),/Bộ nhớ website/);
assert.match(draftError({name:'SecurityError'}),/từ chối IndexedDB/);
assert.match(draftError({name:'InvalidStateError'}),/gián đoạn giao dịch/);
assert.match(draftError({name:'DataCloneError'}),/JPEG tối ưu/);
assert.match(draftError({name:'BlockedError'}),/tab E-REPORT khác/);
assert.doesNotMatch(draftError({name:'UnknownError'}),/website E-REPORT trong Safari không đủ/);

function fixture(errorCode=''){
 const uid='u1',code='DH01',created=Date.parse('2026-11-30T20:40:00+07:00');
 const original=new Blob(['REAL CAMERA FILE'],{type:'image/heic'});
 const successes=[],attempts=[],notifications=[],decodings=[];
 let fail=Boolean(errorCode),compressions=0,failedSnapshot=null;
 const c={width:0,height:0,getContext(){return{drawImage(){},imageSmoothingQuality:'',imageSmoothingEnabled:false}},toBlob(cb,mime,quality){
   assert.equal(mime,'image/jpeg');assert.equal(quality,.85);
   assert.equal(Math.max(this.width,this.height),1600);
   compressions++;
   cb(new Blob(['COMPACT CAMERA JPEG'],{type:mime}));
 }};
 const scope={busy:false,choice:{code,version:4},signingUid:uid,mode:'RETURN',nativeDraft:null,
  pendingNativeCapture:null,DRAFT_MAX_PHOTO_BYTES:24*1024*1024,EVENTS:'events',
  S:v=>String(v??'').trim(),currentUser:()=>({uid}),nativeMode:()=>true,
  setBusy(v){scope.busy=v},readCaptureClock:async()=>({at:created,source:'EXIF',offset:'+07:00'}),
  fs:()=>({collection:()=>({doc:()=>({id:'event-one'})})}),
  saveNativeDraft:async(file,draft,strokes)=>{
   attempts.push({file,draft,strokes});
   if(fail){fail=false;failedSnapshot={file,draft};throw Object.assign(Error('failure'),{code:errorCode})}
   successes.push({file,draft,strokes});
  },
  decodeNativePhoto:async(file,clock,radio)=>{
   decodings.push({file,clock,radio});
   return {file,image:{},preview:'blob:simulated',captureWidth:3024,captureHeight:4032,
    clock,at:clock.at,code:radio}
  },
  document:{createElement:()=>c},URL:{revokeObjectURL(){}},Blob,Date,Math,
  clearSignature(){},
  setNativePhoto(photo){
   assert(scope.pendingNativeCapture,'original shot remains in memory until save verified');
   assert.equal(photo.clock.at,created);
  },
  notify:(message,isError)=>notifications.push([message,Boolean(isError)])
 };
 vm.createContext(scope);
 vm.runInContext(src.slice(src.indexOf('function radioCustodyAnchor('),end)+'\nthis.accept=acceptNativePhoto;',scope);
 return{scope,original,created,attempts,successes,notifications,decodings,
   get compressed(){return compressions}};
}
(async()=>{
 const normal=fixture();
 await normal.scope.accept(normal.original,normal.created);
 assert.equal(normal.attempts.length,1,'normal Safari stores only one File, not two');
 assert.equal(normal.successes[0].file,normal.original,'normal image remains original HEIC/JPEG');
 assert.equal(normal.scope.pendingNativeCapture,null,'successful capture clears only in-memory retry');
 assert.equal(normal.scope.nativeDraft.id,'event-one');
 assert.equal(normal.compressed,0,'do not compress when storage works');
 assert.equal(normal.scope.busy,false);

 const quota=fixture('radio-draft-QuotaExceededError');
 await quota.scope.accept(quota.original,quota.created);
 assert.equal(quota.attempts.length,2,'retry exactly once on genuine quota failure');
 assert.equal(quota.successes.length,1);
 assert.equal(quota.successes[0].file.type,'image/jpeg');
 assert.equal(quota.compressed,1);
 assert.equal(quota.scope.nativeDraft.clock.at,quota.created,'capture time preserved');
 assert.equal(quota.scope.pendingNativeCapture,null);
 assert.equal(quota.scope.busy,false);

 const denied=fixture('radio-draft-SecurityError');
 await denied.scope.accept(denied.original,denied.created);
 assert.equal(denied.attempts.length,1,'never compress or misdiagnose permission error as quota');
 assert.equal(denied.scope.nativeDraft,null,'never sign without durable photo');
 assert.equal(denied.scope.pendingNativeCapture.file,denied.original,'keep exact original for retry');
 assert.equal(denied.scope.pendingNativeCapture.receivedAt,denied.created);
 assert.equal(denied.scope.busy,false);
 assert.equal(denied.notifications.at(-1)[1],true);
 // When Safari recovers, an operator can retry the SAME original camera shot.
 await denied.scope.accept(denied.scope.pendingNativeCapture.file,denied.created);
 assert.equal(denied.successes.length,1);
 assert.equal(denied.scope.nativeDraft.clock.at,denied.created);
 assert.equal(denied.scope.pendingNativeCapture,null);

 console.log('Safari radio draft: one atomic photo write, quota-only JPEG fallback, native HEIC, retry without retake, error taxonomy, no deletion PASS');
})().catch(e=>{console.error(e);process.exitCode=1});