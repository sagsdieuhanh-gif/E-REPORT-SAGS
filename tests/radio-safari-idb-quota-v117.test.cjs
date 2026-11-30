'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync('app/modules/radio-custody.v1.js','utf8');
const css=fs.readFileSync('app/styles/radio-custody.v1.css','utf8');
const from=app.indexOf('async function acceptNativePhoto(file){');
const to=app.indexOf('async function normalizeLargeDraftPhoto(',from);
assert(from>0&&to>from,'native camera photo intake must remain available');
const capture=app.slice(from,to);
const photoType='image/jpeg';
const fakePhoto={size:2100000,type:photoType};
function simulate({first=true,quota=false,hardFail=false}={}){
 let busy=false,stored=[],showing=[],notice=[],compressed=0,cleared=0;
 const previous=first?null:{id:'receipt-01',uid:'staff',code:'DH01',action:'RETURN',
  deviceVersion:3,receivedAt:100,clock:{at:100}};
 const context={
  busy,choice:{code:'DH01',version:3},mode:'RETURN',signingUid:'staff',
  nativeMode:()=>true,currentUser:()=>({uid:'staff'}),DRAFT_MAX_PHOTO_BYTES:24*1024*1024,
  nativeDraft:previous,nativeMemoryOnly:false,nativeDraftPersisted:!first,
  fs:()=>({collection:()=>({doc:()=>({id:'receipt-01'})})}),
  setBusy:v=>{context.busy=v},readCaptureClock:async()=>({at:100,source:'EXIF'}),
  saveNativeDraft:async(file,draft,ink)=>{
   stored.push({file,draft,ink});
   if(hardFail||quota&&stored.length===1){
    const e=new Error(hardFail?'IDB unavailable':'No more space');
    e.name=hardFail?'UnknownError':'QuotaExceededError';e.quota=quota;
    throw e;
   }
  },
  radioDraftQuotaError:e=>e?.quota||e?.name==='QuotaExceededError',
  radioCanDirectSave:()=>true,
  radioDraftJpegRetry:async(original,draft,clock)=>{
   compressed++;
   const compact={size:1400000,type:photoType};
   await context.saveNativeDraft(compact,{...draft,clock},[]);
   context.nativeDraftPersisted=true;
   return compact;
  },
  enableDirectRadioSave:()=>{context.nativeMemoryOnly=true},
  decodeNativePhoto:async(file,clock,code)=>({
   file,clock,code,preview:'blob:test',captureWidth:1600,captureHeight:1200
  }),
  normalizeLargeDraftPhoto:async file=>file,
  clearSignature:()=>{cleared++},setNativePhoto:photo=>{showing.push(photo)},
  notify:(msg,fail)=>notice.push({msg,fail}),S:v=>String(v||''),
  URL:{revokeObjectURL(){}},Date,Error
 };
 vm.createContext(context);
 vm.runInContext(capture+';this.accept=acceptNativePhoto;',context);
 return {async run(){await context.accept(fakePhoto);return {context,stored,showing,notice,compressed,cleared}}};
}
(async()=>{
 const success=await simulate().run();
 assert.equal(success.showing.length,1,'normally persisted photo displayed');
 assert.equal(success.stored.length,2,'first shot saves image then metadata');
 assert.equal(success.stored[0].file,fakePhoto,'original file persisted first');
 assert.equal(success.stored[1].file,null,'metadata must not rewrite photo a second time');
 assert.equal(success.context.nativeMemoryOnly,false);
 assert.equal(success.context.nativeDraftPersisted,true);

 const quota=await simulate({quota:true}).run();
 assert.equal(quota.compressed,1,'quota triggers one adaptive JPEG retry');
 assert.equal(quota.showing.length,1,'successful retry permits signing');
 assert.equal(quota.stored[1].file.type,'image/jpeg','quota retry stores compact JPEG');
 assert.equal(quota.stored[2].file,null,'metadata does not re-store compressed JPEG');
 assert.equal(quota.context.nativeMemoryOnly,false);

 const fail=await simulate({hardFail:true}).run();
 assert.equal(fail.context.nativeMemoryOnly,true,'IDB unavailable selects online-only fallback');
 assert.equal(fail.showing.length,1,'camera evidence remains in current page');
 assert.equal(fail.cleared,1,'old ink cleared before new signing');
 assert.equal(fail.context.nativeDraft.id,'receipt-01',
  'same stable event ID is used for an atomic Firebase transaction');
 assert.equal(fail.context.nativeDraftPersisted,false,
  'never misrepresent memory as a stored draft');
 assert.equal(fail.stored.length,1,'no further IndexedDB writes when blocked');

 const retake=await simulate({first:false}).run();
 assert.equal(retake.stored.length,1,'retake replaces photo only once');
 assert.equal(retake.stored[0].file,fakePhoto,'retake must persist NEW photo');
 assert.equal(retake.context.nativeDraftPersisted,true);

 assert.match(app,/if\(nativeDraftPersisted\).*removeNativeDraft/s,
  'server-confirmed event removes previously stored pending draft');
 assert.match(app,/if\(!nativeMemoryOnly\)\{try\{await saveNativeDraft\(\)\}/,
  'direct Firebase fallback bypasses broken local draft write');
 assert.match(app,/eventId:nativeDraft\?\.id/,'atomic transaction reuses stable proof ID');
 assert.match(app,/if\(busy\|\|!canDiscardDirectSave\(\)\)return/,
  'cannot exit silently with unsigned unsaved emergency photo');
 assert.match(app,/if\(nativeMemoryOnly&&nativeDraft&&photos\.old\)/,
  'page exit gets best-effort protection');
 assert.match(app,/if\(!photosReady\(\)\)throw Error/,
  'photo remains mandatory');
 assert.match(app,/signature\(\);if\(needsPhoto\(mode\)\)/,
  'handwritten signature remains mandatory');
 assert.match(app,/await db\.runTransaction\(async tx=>/,
  'Firebase signed receipt and custody still run atomically');
 assert.match(css,/#radioDraftStorageWarning:not\(\[hidden\]\)/,
  'Safari warning must be prominent on mobile');
 assert.doesNotMatch(app,/indexedDB\.deleteDatabase\(/,
  'never delete unsynced user photo drafts to recover quota');
 console.log('Safari IDB first photo, quota compression, direct online fallback, retake, event idempotency and no-draft-loss guard PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
