/* E-REPORT/SAGS · IndexedDB flight shadow storage V1
 * Production shadow mode: existing localStorage remains the source of truth.
 * This module copies flight-session data into IndexedDB, verifies read-back,
 * and reports storage usage. Explicit recovery can recreate a missing inactive
 * envelope or merge confirmed seed-only reset fields; never deletes a primary.
 */
(function(root){
  'use strict';
  if(root.__SAGS_INDEXEDDB_FLIGHT_STORE_V1__)return;
  root.__SAGS_INDEXEDDB_FLIGHT_STORE_V1__=true;

  const DB_NAME='sags-ereport-device-v1';
  const DB_VERSION=1;
  const STORE_LISTS='sessionLists';
  const STORE_ENVELOPES='flightEnvelopes';
  const STORE_META='meta';
  const $=id=>document.getElementById(id);
  const S=v=>String(v??'').trim();
  const utf8Bytes=s=>{s=String(s);let n=s.length;for(const [ch] of s.matchAll(/[^\x00-\x7f]/gu))n+=ch.codePointAt(0)<=0x7ff?1:2;return n;};
  const json=v=>JSON.stringify(v??null);
  const bytes=s=>utf8Bytes(String(s));
  const safe=v=>S(v).toUpperCase().replace(/\s+/g,'').replace(/[^A-Z0-9._-]/g,'_').slice(0,64)||'NO_ACCOUNT';
  const clone=v=>JSON.parse(JSON.stringify(v));
  let mirrorTimer=0,mirrorRunning=false,lastMirrorAt=0,lastFullMirrorAt=0,lastMirrorResult=null,hookInstalled=false;
  const pendingMirrors=new Map(),lastFullAttemptByScope=new Map();
  function scheduleFullMirrorIfDue(reason,delay=800){
    if(document.hidden||!loggedIn())return;
    const scope=accountScope(),last=lastFullAttemptByScope.get(scope);
    if(last!==undefined&&Date.now()-last<300000)return;
    if(pendingMirrors.get(scope)?.full)return;
    scheduleMirror(reason,delay);
  }

  function accountScope(){
    try{
      const session=root.__sagsGetSession?.()||{};
      return safe(root.currentUserProfile?.username||session.profile?.username||session.username||'NO_ACCOUNT');
    }catch(_){return 'NO_ACCOUNT';}
  }
  function loggedIn(){return accountScope()!=='NO_ACCOUNT'&&typeof root.readFlightSessionList==='function'&&typeof root.readFlightSessionEnvelope==='function';}

  function req(request){
    return new Promise((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('IndexedDB request failed'));
    });
  }
  function txDone(tx){
    return new Promise((resolve,reject)=>{
      tx.oncomplete=()=>resolve(true);
      tx.onabort=()=>reject(tx.error||new Error('IndexedDB transaction aborted'));
      tx.onerror=()=>reject(tx.error||new Error('IndexedDB transaction failed'));
    });
  }
  function openDb(){
    if(!root.indexedDB)return Promise.reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
    return new Promise((resolve,reject)=>{
      const request=root.indexedDB.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains(STORE_LISTS))db.createObjectStore(STORE_LISTS,{keyPath:'scope'});
        if(!db.objectStoreNames.contains(STORE_ENVELOPES)){
          const store=db.createObjectStore(STORE_ENVELOPES,{keyPath:'key'});
          store.createIndex('scope','scope',{unique:false});
          store.createIndex('sessionId','sessionId',{unique:false});
        }
        if(!db.objectStoreNames.contains(STORE_META))db.createObjectStore(STORE_META,{keyPath:'key'});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('Không mở được IndexedDB.'));
      request.onblocked=()=>reject(new Error('IndexedDB đang bị một tab khác khóa nâng cấp.'));
    });
  }

  async function readStoredRecord(db,storeName,key){
    const tx=db.transaction([storeName],'readonly'),done=txDone(tx);
    const [rec]=await Promise.all([req(tx.objectStore(storeName).get(key)),done]);
    return rec;
  }
  // A mirror pass borrows one connection. Standalone calls still own theirs.
  async function putSessionList(list,scope=accountScope(),connection=null){
    if(!Array.isArray(list)||list.some(r=>typeof r?.id!=='string'||!r.id.trim())||new Set(list.map(r=>r.id)).size!==list.length)throw Error('Danh sách chuyến không hợp lệ; giữ nguyên bản sao.');
    const payload=json(list),count=list.length;
    const db=connection||await openDb();
    try{
      const tx=db.transaction([STORE_LISTS],'readwrite');
      const store=tx.objectStore(STORE_LISTS),previous=await req(store.get(scope));
      if(previous?.payload===payload){await txDone(tx);return {scope,bytes:previous.bytes??bytes(payload),count,unchanged:true};}
      const record={scope,payload,bytes:bytes(payload),mirroredAtMs:Date.now()};
      store.put(record);
      await txDone(tx);
      return {scope,bytes:record.bytes,count};
    }finally{if(!connection)db.close();}
  }
  async function getSessionList(scope=accountScope()){
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_LISTS],'readonly');
      const rec=await req(tx.objectStore(STORE_LISTS).get(scope));
      await txDone(tx);
      return rec?JSON.parse(rec.payload):null;
    }finally{db.close();}
  }
  // A roster seed is not evidence of actual work. A reset can retain flight
  // number, date and aircraft while losing every operational field.
  function rosterWorkPresent(env,seed){
    return Object.entries(env?.state||{}).some(([k,v])=>{
      if(v===null||v===undefined||v===false)return false;
      if(typeof v==='string'&&!v.trim()||Array.isArray(v)&&!v.length||typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length)return false;
      if(Object.prototype.hasOwnProperty.call(seed,k)&&json(v)===json(seed[k]))return false;
      return true;
    });
  }
  function rosterSeedReset(envelope,previous){
    const aid=S(previous?.rosterAssignmentId);
    if(!aid||aid!==S(envelope?.rosterAssignmentId))return false;
    const oldSeed=previous.rosterSeed,newSeed=envelope.rosterSeed;
    if(!oldSeed||typeof oldSeed!=='object'||Array.isArray(oldSeed)||!Object.keys(oldSeed).length)return false;
    const effectiveSeed=newSeed&&typeof newSeed==='object'&&!Array.isArray(newSeed)&&Object.keys(newSeed).length?newSeed:oldSeed;
    return rosterWorkPresent(previous,oldSeed)&&!rosterWorkPresent(envelope,effectiveSeed);
  }
  // A failed local read returns {}. Never let it erase a valid recovery copy.
  function validateEnvelopeForMirror(envelope,previous){
    if(!envelope||typeof envelope.state!=='object'||!envelope.state||Array.isArray(envelope.state))throw new Error('Bản lưu cục bộ không hợp lệ; giữ nguyên bản sao IndexedDB.');
    const revision=x=>{
      const value=x?.v22LocalRevision??x?.v22LocalSavedAtMs;
      if(value===undefined||value===null||value===0)return 0;
      if(!Number.isSafeInteger(value)||value<0)throw new Error('Revision bản lưu không hợp lệ; giữ nguyên bản sao IndexedDB.');
      return value;
    };
    const incoming=revision(envelope),existing=revision(previous);
    // Legacy unversioned envelopes remain readable and may be mirrored until
    // a verified versioned copy exists. Never downgrade that copy.
    if(existing>0&&incoming===0)throw new Error('Bản lưu cục bộ thiếu revision; giữ nguyên bản sao IndexedDB.');
    if(existing>0&&incoming<existing)throw new Error('Bản lưu cục bộ cũ hơn IndexedDB; giữ nguyên bản sao mới hơn.');
    if(previous&&existing>0&&incoming===existing)throw new Error('Xung đột cùng revision; giữ nguyên bản sao IndexedDB.');
    if(previous&&Object.keys(previous.state||{}).length>0&&!Object.keys(envelope.state).length)throw new Error('Bản lưu bị rỗng; giữ nguyên bản sao IndexedDB.');
    if(rosterSeedReset(envelope,previous))throw new Error('Hồ sơ chỉ còn thông tin roster; giữ nguyên bản sao dữ liệu đã nhập trong IndexedDB.');
  }
  // A reset marker lives in the existing IDB record, not in a transient
  // tab variable. Partial re-entry cannot silently replace the protected copy.
  function sameRecoveryIdentity(a,b){
    return !!S(a?.rosterAssignmentId)&&S(a.rosterAssignmentId)===S(b?.rosterAssignmentId)&&S(a.mainForm)===S(b?.mainForm)&&sameInstance(a,b)&&['rosterFlightId','rosterOpDate'].every(k=>!S(a[k])||!S(b[k])||S(a[k])===S(b[k]));
  }
  function protectedWorkRestored(current,backup){
    if(!sameRecoveryIdentity(current,backup))return false;
    const seed=backup.rosterSeed||{},nextSeed=current.rosterSeed||{};
    const work=Object.entries(backup.state||{}).filter(([k,v])=>!own(seed,k)&&!own(nextSeed,k)&&rosterWorkPresent({state:{[k]:v}},{}));
    return work.length>0&&work.every(([k,v])=>own(current.state,k)&&json(current.state[k])===json(v));
  }
  const protectedError=()=>Error('Nghi mất dữ liệu roster; bản sao IndexedDB đang được bảo vệ. Khôi phục hồ sơ trước khi nhập lại.');
  async function protectSuspected(id,scope,current){
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readwrite'),store=tx.objectStore(STORE_ENVELOPES);
      const previous=await req(store.get(scope+'::'+id));
      let suspected=false;
      if(previous&&accountScope()===scope){
        const backup=JSON.parse(previous.payload);
        suspected=sameRecoveryIdentity(current,backup)&&(rosterSeedReset(current,backup)||(previous.protectedReset===true&&(protectedMergeFields(current,backup)?.length||0)>0));
        if(suspected&&!previous.protectedReset)store.put({...previous,protectedReset:true});
      }
      await txDone(tx);if(suspected&&!previous?.protectedReset&&scope===accountScope())diagRecord('RESET_PROTECTED',null,id);return suspected;
    }finally{db.close();}
  }
  async function detectReset(id){
    const scope=accountScope();
    if(scope==='NO_ACCOUNT'||root.sagsStorageOwnerKey?.()!=='USER_'+scope.slice(0,48)||!root.indexedDB)return false;
    const meta=root.readFlightSessionList(true)?.find(x=>S(x.id)===id);
    if(!meta?.rosterAssignmentId)return false;
    const current=root.readFlightSessionEnvelope(id),seed=current?.rosterSeed;
    if(!current?.state||!seed||typeof seed!=='object'||Array.isArray(seed)||!Object.keys(seed).length)return false;
    if(S(meta.rosterAssignmentId)!==S(current.rosterAssignmentId)||S(meta.initialGroup)!==S(current.mainForm))return false;
    const before=json(current);
    let suspected=false;
    try{suspected=await protectSuspected(id,scope,current)}catch(e){console.warn('Không kiểm tra được bản sao trước khi mở chuyến',e);}
    if(scope!==accountScope())throw Error('Tài khoản đã thay đổi; mở lại chuyến.');
    if(suspected&&json(root.readFlightSessionEnvelope(id))!==before)throw Error('Hồ sơ đã thay đổi trong khi kiểm tra; mở lại chuyến.');
    return suspected;
  }
  async function guardOpen(id){
    id=S(id);const scope=accountScope();
    if(!await detectReset(id))return true;
    if(scope!==accountScope())throw Error('Tài khoản đã thay đổi; mở lại chuyến.');
    if(typeof activeFlightSessionId!=='undefined'&&String(activeFlightSessionId)===id)throw Error('Nghi mất dữ liệu. Không nhập lại biểu mẫu trắng. Mở chuyến khác rồi vào Cài đặt → Khôi phục hồ sơ / danh sách.');
    if(!await restoreSeedOnlyEnvelope(id))throw Error('Chưa khôi phục dữ liệu; bản sao tốt vẫn được giữ.');
    if(scope!==accountScope())throw Error('Tài khoản đã thay đổi; mở lại chuyến.');
    return true;
  }
  const warnedReset=new Set();
  async function warnActiveReset(){
    const scope=accountScope(),id=S(root.currentFlightSessionMeta?.()?.id),key=scope+'::'+id;
    if(document.hidden||!id||warnedReset.has(key))return;
    try{
      if(await detectReset(id)&&!document.hidden&&scope===accountScope()&&S(root.currentFlightSessionMeta?.()?.id)===id&&!warnedReset.has(key)){
        warnedReset.add(key);
        root.alert?.('CẢNH BÁO: Chuyến đang mở có dấu hiệu mất dữ liệu. Không nhập lại trên biểu mẫu trắng. Bản sao tốt được giữ trên máy. Mở chuyến khác rồi vào Cài đặt → Khôi phục hồ sơ / danh sách.');
      }
    }catch(e){console.warn('Kiểm tra khôi phục chuyến',e);}
  }
  // Keep one unresolved recovery value per field in the same IDB record.
  // Clearing an input can be intentional: retain evidence without blocking edits.
  function partialLossKeys(current,backup){
    if(!sameRecoveryIdentity(current,backup)||!S(current.mainForm)||!current.rosterSeed||!backup.rosterSeed)return [];
    return Object.entries(backup.state||{}).filter(([k,v])=>{
      if(own(current.rosterSeed,k)||own(backup.rosterSeed,k)||['__proto__','prototype','constructor'].includes(k))return false;
      if(!rosterWorkPresent({state:{[k]:v}},{}))return false;
      const next=current.state?.[k];
      return !rosterWorkPresent({state:{[k]:next}},{} )||Array.isArray(v)&&Array.isArray(next)&&next.length<v.length;
    }).map(([k])=>k);
  }
  function carryPartialJournal(record,previous,incoming,backup){
    if(!sameRecoveryIdentity(incoming,backup))return;
    const old=previous.partialJournal;
    const held=old&&sameRecoveryIdentity(incoming,old)?Object.fromEntries(Object.entries(old.state||{})): {};
    for(const k of partialLossKeys(incoming,backup)){
      if(!own(held,k))held[k]=backup.state[k];
    }
    // Keep the original lost value even after partial re-entry; remove only
    // a value actually restored, or a field now controlled by the roster.
    const unresolved=Object.keys(held).filter(k=>!own(incoming.rosterSeed,k)&&json(incoming.state?.[k])!==json(held[k]));
    if(!unresolved.length)return;
    const journal={rosterAssignmentId:incoming.rosterAssignmentId,mainForm:incoming.mainForm,rosterSeed:incoming.rosterSeed||{},rosterFlightId:incoming.rosterFlightId,rosterOpDate:incoming.rosterOpDate,v22FormInstanceId:incoming.v22FormInstanceId,v222FormInstanceId:incoming.v222FormInstanceId,v22FormInstanceMode:incoming.v22FormInstanceMode,v22DepNewSheet:incoming.v22DepNewSheet,v222DepNewSheet:incoming.v222DepNewSheet,state:Object.fromEntries(unresolved.map(k=>[k,held[k]]))};
    record.partialJournal=journal;record.partialBytes=bytes(json(journal));
  }
  async function getPartialJournal(sessionId,scope=accountScope()){
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readonly');
      const rec=await req(tx.objectStore(STORE_ENVELOPES).get(scope+'::'+S(sessionId)));
      await txDone(tx);return rec?.partialJournal||null;
    }finally{db.close();}
  }
  async function putEnvelope(sessionId,envelope,scope=accountScope(),connection=null){
    sessionId=S(sessionId);if(!sessionId)throw new Error('Thiếu sessionId.');
    validateEnvelopeForMirror(envelope,null);
    const payload=json(envelope),key=scope+'::'+sessionId;
    const db=connection||await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readwrite');
      const store=tx.objectStore(STORE_ENVELOPES),previous=await req(store.get(key));
      // Exact stored bytes already verify an unchanged envelope. Do not
      // decode, count UTF-8 bytes, write, or fetch this large payload again.
      if(previous?.payload===payload){await txDone(tx);return {key,bytes:(previous.bytes??bytes(payload))+Number(previous.partialBytes||0),partialCount:Object.keys(previous.partialJournal?.state||{}).length,unchanged:true,verified:true};}
      const record={key,scope,sessionId,payload,bytes:bytes(payload),mirroredAtMs:Date.now()};
      {
        const incoming=JSON.parse(payload),backup=previous?JSON.parse(previous.payload):null;
        if(previous&&sameRecoveryIdentity(incoming,backup)&&rosterSeedReset(incoming,backup)){
          if(!previous.protectedReset)store.put({...previous,protectedReset:true});
          await txDone(tx);if(!previous.protectedReset&&scope===accountScope())diagRecord('RESET_PROTECTED',null,sessionId);throw protectedError();
        }
        if(previous?.protectedReset&&!protectedWorkRestored(incoming,backup)){await txDone(tx);throw protectedError();}
        try{validateEnvelopeForMirror(incoming,backup)}catch(error){await txDone(tx);throw error;}
        if(previous&&backup)carryPartialJournal(record,previous,incoming,backup);
      }
      store.put(record);
      await txDone(tx);
      // Fresh transaction after commit; verify the exact payload AND journal,
      // without parsing the photo-heavy payload or serializing it again.
      const verify=await readStoredRecord(db,STORE_ENVELOPES,key);
      if(verify?.payload!==payload||verify.bytes!==record.bytes||verify.scope!==scope||verify.sessionId!==sessionId||verify.key!==key||verify.protectedReset||Number(verify.partialBytes||0)!==Number(record.partialBytes||0)||json(verify.partialJournal)!==json(record.partialJournal))throw Error('Read-back không khớp');
      if(scope===accountScope()&&Object.keys(record.partialJournal?.state||{}).some(k=>!own(previous?.partialJournal?.state,k)))diagRecord('PARTIAL_LOSS',null,sessionId);
      return {key,bytes:record.bytes+Number(record.partialBytes||0),partialCount:Object.keys(record.partialJournal?.state||{}).length,verified:true};
    }finally{if(!connection)db.close();}
  }
  async function getEnvelope(sessionId,scope=accountScope()){
    sessionId=S(sessionId);if(!sessionId)return null;
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readonly');
      const rec=await req(tx.objectStore(STORE_ENVELOPES).get(scope+'::'+sessionId));
      await txDone(tx);
      return rec?JSON.parse(rec.payload):null;
    }finally{db.close();}
  }
  async function listEnvelopeMeta(scope=accountScope()){
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readonly'),store=tx.objectStore(STORE_ENVELOPES),index=store.index('scope');
      const rows=[],r=index.openCursor(scope);
      await Promise.all([txDone(tx),new Promise((ok,fail)=>{
        r.onerror=()=>fail(r.error);
        r.onsuccess=()=>{try{const c=r.result;if(!c)return ok();const x=c.value;rows.push({sessionId:x.sessionId,bytes:Number(x.bytes||0)+Number(x.partialBytes||0),partialCount:Object.keys(x.partialJournal?.state||{}).length,protectedReset:x.protectedReset===true,mirroredAtMs:Number(x.mirroredAtMs||0)});c.continue()}catch(e){fail(e)}};
      })]);return rows;
    }finally{db.close();}
  }

  async function mirrorCurrentLocalStorage(sessionIds=null,scope=accountScope()){
    if(!loggedIn())throw new Error('Chưa đăng nhập hoặc chưa tải đủ flight session.');
    const skipped=()=>({skipped:true,reason:'account-changed',errors:[],listVerified:false});
    if(scope!==accountScope())return skipped();
    const list=clone(root.readFlightSessionList(true)),errors=[];
    const selected=sessionIds===null?null:new Set(sessionIds);
    const db=await openDb();
    try{
      if(scope!==accountScope())return skipped();
      await putSessionList(list,scope,db);
      let mirrored=0,totalBytes=0,partialCount=0,unchanged=0;
      for(const meta of list){
        const id=S(meta?.id);if(!id||selected&&!selected.has(id))continue;
        if(scope!==accountScope())return skipped();
        try{
          const env=root.readFlightSessionEnvelope(id)||{};
          if(scope!==accountScope())return skipped();
          const out=await putEnvelope(id,env,scope,db);
          if(!out.verified)throw new Error('Read-back không khớp');
          mirrored++;totalBytes+=out.bytes;partialCount+=out.partialCount||0;
          if(out.unchanged)unchanged++;else if(scope===accountScope())traceEvent('IDB_OK',env.state,id);
        }catch(error){if(scope===accountScope())diagRecord('IDB_MIRROR_FAIL',error,id);errors.push({sessionId:id,error:S(error?.message||error)});}
      }
      if(scope!==accountScope())return skipped();
      const verifyList=await readStoredRecord(db,STORE_LISTS,scope);
      if(scope!==accountScope())return skipped();
      const listVerified=verifyList?.payload===json(list)&&verifyList.scope===scope;
      return {scope,sessionCount:list.length,mirrored,totalBytes,partialCount,unchanged,listVerified,errors,deletedLocalStorage:false};
    }finally{db.close();}
  }

  // Recovery is opt-in and only for a still-listed inactive flight.
  // The missing-primary path remains separate from the seed-only merge.
  function recoveryContext(id,owner,allowExisting=false){
    if(owner==='NO_ACCOUNT'||accountScope()!==owner||root.sagsStorageOwnerKey?.()!=='USER_'+owner.slice(0,48))throw Error('Tài khoản đã thay đổi.');
    if(typeof activeFlightSessionId==='undefined'||String(activeFlightSessionId)===id)throw Error('Không khôi phục chuyến đang mở.');
    const meta=root.readFlightSessionList(true)?.find(x=>S(x.id)===id);
    if(!meta)throw Error('Chuyến không còn trong danh sách.');
    const key=root.flightSessionStorageKey(id);
    // Standalone sheets have separate storage contracts.
    for(const k of ['sagsFS09SheetListV11','sagsKH208ListV1']){
      const rows=JSON.parse(root.localStorage.getItem(root.sagsOwnedKey(k))||'[]');
      if(!Array.isArray(rows)||rows.some(x=>S(x.id)===id))throw Error('Không hỗ trợ khôi phục biểu mẫu riêng bằng chức năng này.');
    }
    const raw=root.localStorage.getItem(key);
    if(!allowExisting&&raw!==null)throw Error('Hồ sơ gốc vẫn tồn tại; không ghi đè.');
    return {meta,key,raw};
  }
  async function onlyWindow(){
    const worker=root.navigator?.serviceWorker?.controller;
    if(!worker||typeof MessageChannel!=='function')return false;
    return new Promise(resolve=>{
      const ch=new MessageChannel();let done=false;
      const finish=ok=>{if(done)return;done=true;clearTimeout(timer);ch.port1.close();ch.port2.close();resolve(ok)};
      const timer=setTimeout(()=>finish(false),3000);
      ch.port1.onmessage=e=>finish(e.data?.ok===true&&e.data.count===1);
      try{worker.postMessage({type:'SAGS_STORAGE_CLIENT_COUNT'},[ch.port2])}catch(_){finish(false)}
    });
  }
  async function restoreMissingEnvelope(id){
    id=S(id);const owner=accountScope(),before=recoveryContext(id,owner),metaBytes=json(before.meta);
    const rows=await listEnvelopeMeta(owner),record=rows.find(x=>x.sessionId===id);
    const backup=await getEnvelope(id,owner);
    validateEnvelopeForMirror(backup,null);
    const rev=backup.v22LocalRevision??backup.v22LocalSavedAtMs;
    if(!Number.isSafeInteger(rev)||rev<=0||!Object.keys(backup.state).length||!record||record.mirroredAtMs<Number(before.meta.updatedAt||0))throw Error('Bản sao thiếu dữ liệu hoặc chưa đủ mới.');
    if(S(before.meta.rosterAssignmentId)!==S(backup.rosterAssignmentId))throw Error('Mã phân công không khớp.');
    if(before.meta.initialGroup&&before.meta.initialGroup!==backup.mainForm)throw Error('Loại biểu mẫu không khớp.');
    if(!root.confirm('Khôi phục bản sao IndexedDB của chuyến '+S(before.meta.name||id)+'? Không ghi đè hồ sơ hiện có.'))return false;
    if(!await onlyWindow())throw Error('Hãy đóng các cửa sổ E-REPORT khác và mở lại bằng bản hiện tại.');
    const latest=await getEnvelope(id,owner);
    const now=recoveryContext(id,owner);
    if(mirrorRunning||json(now.meta)!==metaBytes||json(latest)!==json(backup))throw Error('Thông tin chuyến hoặc bản sao đã thay đổi.');
    const cp=JSON.parse(root.localStorage.getItem(root.sagsOwnedKey('sagsV22LocalCheckpoint::'+id))||'null');
    if(cp&&(!Number.isSafeInteger(cp.localRevision||cp.atMs)||Number(cp.localRevision||cp.atMs)>rev))throw Error('Có checkpoint mới hơn hoặc chưa xác minh; không tự khôi phục.');
    // No await between the final missing-key check and verified write.
    root.sagsV622VerifiedWrite(now.key,backup);
    if(json(root.readFlightSessionEnvelope(id))!==json(backup))throw Error('Chưa xác minh được hồ sơ khôi phục; bản sao IndexedDB được giữ.');
    return true;
  }
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj||{},key);
  const positiveRevision=env=>{
    const rev=env?.v22LocalRevision??env?.v22LocalSavedAtMs;
    if(!Number.isSafeInteger(rev)||rev<=0||rev>=Number.MAX_SAFE_INTEGER)throw Error('Revision hồ sơ không xác minh được.');
    return rev;
  };
  const sameInstance=(a,b)=>['v22FormInstanceId','v222FormInstanceId','v22FormInstanceMode','v22DepNewSheet','v222DepNewSheet'].every(k=>json(a?.[k])===json(b?.[k]));
  async function recoveryRecord(id,owner){
    const db=await openDb();
    try{return await readStoredRecord(db,STORE_ENVELOPES,owner+'::'+id);}
    finally{db.close();}
  }
  // For an already marked reset, allow compatible partial re-entry only.
  // No automatic choice between two different nonempty operational values.
  function protectedMergeFields(current,backup){
    if(!sameRecoveryIdentity(current,backup))return null;
    const fields=[];
    for(const [k,v] of Object.entries(backup.state||{})){
      if(own(current.rosterSeed,k)||own(backup.rosterSeed,k)||!rosterWorkPresent({state:{[k]:v}},{}))continue;
      if(['__proto__','prototype','constructor'].includes(k))return null;
      const next=current.state[k];
      if(json(next)===json(v))continue;
      if(rosterWorkPresent({state:{[k]:next}},{}))return null;
      fields.push([k,v]);
    }
    return fields;
  }
  function seedOnlyContext(ctx,backup,owner,protectedReset=false){
    if(ctx.raw===null)throw Error('Không có hồ sơ gốc; dùng chức năng khôi phục hồ sơ thiếu.');
    const current=JSON.parse(ctx.raw);
    validateEnvelopeForMirror(current,null);validateEnvelopeForMirror(backup,null);
    const aid=S(ctx.meta.rosterAssignmentId),group=S(ctx.meta.initialGroup);
    if(!aid||aid!==S(current.rosterAssignmentId)||aid!==S(backup.rosterAssignmentId))throw Error('Mã phân công không khớp.');
    if(ctx.meta.rosterOwner&&safe(ctx.meta.rosterOwner)!==owner)throw Error('Tài khoản phân chuyến không khớp.');
    if(!group||group!==S(current.mainForm)||group!==S(backup.mainForm)||!sameInstance(current,backup))throw Error('Loại hoặc phiên bản biểu mẫu không khớp.');
    for(const key of ['rosterFlightId','rosterOpDate']){
      const values=[ctx.meta[key],current[key],backup[key]].map(S).filter(Boolean);
      if(new Set(values).size>1)throw Error('Thông tin chuyến không khớp.');
    }
    const seed=current.rosterSeed;
    if(!seed||typeof seed!=='object'||Array.isArray(seed)||!Object.keys(seed).length||(!protectedReset&&!rosterSeedReset(current,backup)))throw Error('Hồ sơ không phải biểu mẫu chỉ còn roster; không ghi đè.');
    if(json(root.readFlightSessionEnvelope(ctx.meta.id))!==json(current))throw Error('Bản lưu đang đọc khác hồ sơ gốc; cần kiểm tra checkpoint.');
    const currentRev=positiveRevision(current),backupRev=positiveRevision(backup);
    // Keep current roster header and metadata; merge only meaningful work.
    const fields=protectedMergeFields(current,backup);
    if(fields===null)throw Error('Dữ liệu nhập lại khác bản sao bảo vệ; giữ cả hai, không ghi đè. Cần đối chiếu thủ công.');
    if(!fields.length)throw Error('Không có ô nghiệp vụ phù hợp để khôi phục.');
    const cpRaw=root.localStorage.getItem(root.sagsOwnedKey('sagsV22LocalCheckpoint::'+ctx.meta.id));
    let cpRev=0;
    if(cpRaw!==null){
      const cp=JSON.parse(cpRaw);
      cpRev=cp?.localRevision||cp?.atMs;
      if(!Number.isSafeInteger(cpRev)||cpRev<=0||cpRev>currentRev||S(cp.sessionId)!==S(ctx.meta.id)||S(cp.rosterAssignmentId||cp.envelope?.rosterAssignmentId)!==aid||!cp.envelope?.state||typeof cp.envelope.state!=='object'||Array.isArray(cp.envelope.state)||!sameInstance(cp.envelope,current))throw Error('Checkpoint khác chuyến hoặc mới hơn; không khôi phục.');
      for(const [k,v] of Object.entries(cp.envelope.state)){
        if(rosterWorkPresent({state:{[k]:v}},seed)&&json(v)!==json(backup.state[k])&&json(v)!==json(current.state[k]))throw Error('Checkpoint có dữ liệu khác; không khôi phục.');
      }
      for(const [k,n] of Object.entries(cp.photoCountsV623||{})){
        if(!Number.isSafeInteger(n)||n<0||n>(Array.isArray(backup.state[k])?backup.state[k].length:0))throw Error('Checkpoint có ảnh chưa xác minh; không khôi phục.');
      }
    }
    const restored={...current,state:{...current.state,...Object.fromEntries(fields)},v22LocalRevision:Math.max(Date.now(),currentRev+1,backupRev+1,cpRev+1),v22LocalSavedAtMs:Date.now()};
    if(!Number.isSafeInteger(restored.v22LocalRevision))throw Error('Revision mới không hợp lệ.');
    return {restored,fieldCount:fields.length,cpRaw};
  }
  async function restoreSeedOnlyEnvelope(id){
    id=S(id);const owner=accountScope(),before=recoveryContext(id,owner,true),metaBytes=json(before.meta);
    const record=await recoveryRecord(id,owner),backup=record?JSON.parse(record.payload):null;
    if(accountScope()!==owner||mirrorRunning)throw Error('Đang đồng bộ hoặc tài khoản đã đổi. Thử lại.');
    const first=seedOnlyContext(before,backup,owner,record?.protectedReset===true);
    if(!root.confirm('Chuyến '+S(before.meta.name||id)+' có bản sao dữ liệu được bảo vệ. Khôi phục '+first.fieldCount+' ô từ bản sao trên máy? Giữ thông tin phân chuyến hiện tại. Chỉ chọn OK nếu dữ liệu thực sự bị mất.'))return false;
    if(!await onlyWindow())throw Error('Hãy đóng các cửa sổ E-REPORT khác và mở lại bằng bản hiện tại.');
    const latest=await recoveryRecord(id,owner);
    const now=recoveryContext(id,owner,true);
    if(mirrorRunning||now.raw!==before.raw||json(now.meta)!==metaBytes||json(latest)!==json(record))throw Error('Hồ sơ hoặc bản sao đã thay đổi. Thử lại.');
    const final=seedOnlyContext(now,JSON.parse(latest.payload),owner,latest.protectedReset===true);
    if(final.cpRaw!==first.cpRaw)throw Error('Checkpoint đã thay đổi. Thử lại.');
    // Synchronous final comparison and write; keep the verified IDB backup.
    root.sagsV622VerifiedWrite(now.key,final.restored);
    if(json(root.readFlightSessionEnvelope(id))!==json(final.restored))throw Error('Chưa xác minh được dữ liệu khôi phục; bản sao IndexedDB vẫn được giữ.');
    scheduleMirror('seed-only-recovery',700,[id]);
    return true;
  }
  function partialRecoveryContext(ctx,journal,owner){
    if(ctx.raw===null||!journal)throw Error('Không có bản sao từng phần phù hợp.');
    const current=JSON.parse(ctx.raw);validateEnvelopeForMirror(current,null);
    if(!sameRecoveryIdentity(current,journal)||S(ctx.meta.rosterAssignmentId)!==S(current.rosterAssignmentId)||S(ctx.meta.initialGroup)!==S(current.mainForm)||ctx.meta.rosterOwner&&safe(ctx.meta.rosterOwner)!==owner)throw Error('Tài khoản, phân công hoặc biểu mẫu không khớp.');
    if(json(root.readFlightSessionEnvelope(ctx.meta.id))!==json(current))throw Error('Bản lưu đang đọc khác hồ sơ gốc; cần kiểm tra checkpoint.');
    const keys=partialLossKeys(current,journal);
    // Never replace a nonempty field or a partially edited photo list.
    const recoverable=keys.filter(k=>!rosterWorkPresent({state:{[k]:current.state[k]}},{}));
    if(!recoverable.length)throw Error('Không có ô trống phù hợp; không ghi đè dữ liệu hiện có.');
    const rev=positiveRevision(current),cpRaw=root.localStorage.getItem(root.sagsOwnedKey('sagsV22LocalCheckpoint::'+ctx.meta.id));
    if(cpRaw!==null){
      const cp=JSON.parse(cpRaw),cpRev=cp?.localRevision||cp?.atMs;
      if(!Number.isSafeInteger(cpRev)||cpRev<=0||cpRev>rev||S(cp.sessionId)!==S(ctx.meta.id)||S(cp.rosterAssignmentId||cp.envelope?.rosterAssignmentId)!==S(current.rosterAssignmentId)||!cp.envelope?.state||!sameInstance(cp.envelope,current))throw Error('Checkpoint khác chuyến hoặc mới hơn; không khôi phục.');
      for(const k of recoverable){
        const v=cp.envelope.state[k];
        if(rosterWorkPresent({state:{[k]:v}},{} )&&json(v)!==json(journal.state[k]))throw Error('Checkpoint có dữ liệu khác; không khôi phục.');
        if(Number(cp.photoCountsV623?.[k]||0)>(Array.isArray(journal.state[k])?journal.state[k].length:0))throw Error('Checkpoint có ảnh chưa xác minh.');
      }
    }
    const restored={...current,state:{...current.state,...Object.fromEntries(recoverable.map(k=>[k,journal.state[k]]))},v22LocalRevision:Math.max(Date.now(),rev+1),v22LocalSavedAtMs:Date.now()};
    return {restored,recoverable,cpRaw};
  }
  async function restorePartialEnvelope(id){
    id=S(id);const owner=accountScope(),before=recoveryContext(id,owner,true),journal=await getPartialJournal(id,owner);
    if(accountScope()!==owner||mirrorRunning)throw Error('Đang đồng bộ hoặc tài khoản đã đổi. Thử lại.');
    const first=partialRecoveryContext(before,journal,owner);
    if(!root.confirm('Chuyến '+S(before.meta.name||id)+' có '+first.recoverable.length+' ô trống từng có dữ liệu. Khôi phục các ô này? Không chọn OK nếu bạn đã chủ động xóa. Các ô còn dữ liệu sẽ không bị thay đổi.'))return false;
    if(!await onlyWindow())throw Error('Hãy đóng các cửa sổ E-REPORT khác trước khi khôi phục.');
    const latest=await getPartialJournal(id,owner),now=recoveryContext(id,owner,true);
    if(mirrorRunning||now.raw!==before.raw||json(now.meta)!==json(before.meta)||json(latest)!==json(journal))throw Error('Hồ sơ hoặc bản sao đã thay đổi. Thử lại.');
    const final=partialRecoveryContext(now,latest,owner);
    if(final.cpRaw!==first.cpRaw)throw Error('Checkpoint đã thay đổi. Thử lại.');
    root.sagsV622VerifiedWrite(now.key,final.restored);
    if(json(root.readFlightSessionEnvelope(id))!==json(final.restored))throw Error('Chưa xác minh được dữ liệu khôi phục; bản sao vẫn được giữ.');
    scheduleMirror('partial-recovery',700,[id]);return true;
  }
  async function restoreUnreadableList(){
    const owner=accountScope(),key=root.sagsOwnedKey('sagsFlightSessionsV1');
    const sameOwner=()=>owner!=='NO_ACCOUNT'&&owner===accountScope()&&root.sagsStorageOwnerKey?.()==='USER_'+owner.slice(0,48);
    if(!sameOwner())throw Error('Tài khoản chưa xác minh.');
    const raw=root.localStorage.getItem(key);
    if(raw===null)throw Error('Không có danh sách gốc để xác minh; cần quản trị kiểm tra.');
    let damaged=false;try{root.readFlightSessionList(true)}catch(_){damaged=true}
    if(!damaged)throw Error('Danh sách hiện tại hợp lệ; không ghi đè.');
    const list=await getSessionList(owner);
    if(!Array.isArray(list)||!list.length||list.some(r=>typeof r?.id!=='string'||!r.id.trim())||new Set(list.map(r=>r.id)).size!==list.length)throw Error('Không có bản sao danh sách hợp lệ.');
    if(!sameOwner()||!root.confirm('Khôi phục danh sách '+list.length+' chuyến từ IndexedDB? Giữ nguyên hồ sơ và lưu riêng danh sách lỗi.'))return false;
    if(!await onlyWindow())throw Error('Đóng các cửa sổ E-REPORT khác trước khi khôi phục.');
    if(!sameOwner()||root.localStorage.getItem(key)!==raw)throw Error('Tài khoản hoặc danh sách đã thay đổi.');
    const ids=new Set(list.map(r=>r.id)),prefix=root.flightSessionStorageKey('');
    for(let i=0;i<root.localStorage.length;i++){
      const k=root.localStorage.key(i);
      if(k?.startsWith(prefix)&&!ids.has(k.slice(prefix.length)))throw Error('Có hồ sơ ngoài bản sao danh sách; cần kiểm tra thêm.');
    }
    for(const row of list){
      const env=JSON.parse(root.localStorage.getItem(root.flightSessionStorageKey(row.id))||'null');
      validateEnvelopeForMirror(env,null);
      if(S(row.rosterAssignmentId)!==S(env.rosterAssignmentId))throw Error('Mã phân công không khớp.');
    }
    const archive=key+'::unreadable::'+Date.now()+'-'+Math.random().toString(36).slice(2);
    root.localStorage.setItem(archive,raw);
    if(root.localStorage.getItem(archive)!==raw||root.localStorage.getItem(key)!==raw)throw Error('Chưa xác minh được bản sao danh sách lỗi.');
    root.sagsV622VerifiedWrite(key,list);
    if(json(root.readFlightSessionList(true))!==json(list))throw Error('Chưa xác minh được danh sách khôi phục.');
    return true;
  }
  async function showRecovery(){
    try{root.readFlightSessionList(true)}catch(_){return restoreUnreadableList()}
    const owner=accountScope(),rows=await listEnvelopeMeta(owner);
    if(accountScope()!==owner)throw Error('Tài khoản đã thay đổi.');
    const choices=[];let conflicts=0;
    for(const row of rows){try{
      const c=recoveryContext(row.sessionId,owner,true),name=S(c.meta.name||row.sessionId);
      if(c.raw===null){choices.push({id:row.sessionId,name:name+' · thiếu hồ sơ',kind:'missing'});continue;}
      const current=JSON.parse(c.raw),seed=current?.rosterSeed;
      if(row.protectedReset||seed&&typeof seed==='object'&&!Array.isArray(seed)&&Object.keys(seed).length&&!rosterWorkPresent(current,seed)){
        const backup=await getEnvelope(row.sessionId,owner);
        if(accountScope()!==owner)throw Error('Tài khoản đã thay đổi.');
        try{seedOnlyContext(c,backup,owner,row.protectedReset);choices.push({id:row.sessionId,name:name+' · nghi mất dữ liệu',kind:'seed-only'});continue;}catch(e){if(row.protectedReset){conflicts++;continue;}}
      }
      if(row.partialCount){
        const journal=await getPartialJournal(row.sessionId,owner);
        if(accountScope()!==owner)throw Error('Tài khoản đã thay đổi.');
        const plan=partialRecoveryContext(c,journal,owner);
        choices.push({id:row.sessionId,name:name+' · '+plan.recoverable.length+' ô đã trống',kind:'partial'});
      }
    }catch(_){}}
    if(accountScope()!==owner)throw Error('Tài khoản đã thay đổi.');
    if(!choices.length)throw Error(conflicts?'Có hồ sơ được bảo vệ nhưng chưa đủ điều kiện khôi phục an toàn; không ghi đè. Cần đối chiếu thủ công.':'Không có chuyến chưa mở nào đủ điều kiện khôi phục từ bản sao trên máy.');
    const picked=root.prompt((conflicts?'Có '+conflicts+' hồ sơ cần đối chiếu thủ công; bản sao vẫn được giữ.\n':'')+'Chọn số thứ tự chuyến cần khôi phục:\n'+choices.map((x,i)=>(i+1)+'. '+x.name).join('\n'),'');
    if(picked===null)return false;
    const choice=choices[Number(picked)-1];
    if(!choice||accountScope()!==owner)throw Error('Lựa chọn không hợp lệ hoặc tài khoản đã đổi.');
    return choice.kind==='seed-only'?restoreSeedOnlyEnvelope(choice.id):choice.kind==='partial'?restorePartialEnvelope(choice.id):restoreMissingEnvelope(choice.id);
  }

  function categoryForKey(key){
    const k=S(key).toLowerCase();
    if(/flight|session|workspace|roster/.test(k))return 'flight/session';
    if(/draft|uncommitted|recovery/.test(k))return 'draft/recovery';
    if(/attach|image|photo|signature|pdf/.test(k))return 'attachment/media';
    if(/auth|login|account|profile|role/.test(k))return 'auth/profile';
    if(/cache|version|update|manifest/.test(k))return 'cache/update';
    return 'other';
  }
  function inventoryLocalStorage(){
    const top=[],groups={};let totalBytes=0;
    try{
      for(let i=0;i<root.localStorage.length;i++){
        const key=root.localStorage.key(i)||'',value=root.localStorage.getItem(key)||'',size=bytes(key)+bytes(value),category=categoryForKey(key);
        totalBytes+=size;groups[category]=(groups[category]||0)+size;top.push({key,bytes:size,category});
      }
    }catch(error){return {ok:false,error:S(error?.message||error),totalBytes,groups,top:[]};}
    top.sort((a,b)=>b.bytes-a.bytes);
    return {ok:true,totalBytes,groups,top:top.slice(0,20)};
  }
  async function storageEstimate(){
    try{
      if(!root.navigator?.storage?.estimate)return {supported:false};
      const x=await root.navigator.storage.estimate();
      return {supported:true,usage:Number(x.usage||0),quota:Number(x.quota||0),percent:x.quota?Number(x.usage||0)/Number(x.quota)*100:null};
    }catch(error){return {supported:false,error:S(error?.message||error)};}
  }
  async function report(){
    const scope=accountScope(),[idbRows,estimate]=await Promise.all([listEnvelopeMeta(scope),storageEstimate()]);
    if(scope!==accountScope())throw Error('Tài khoản đã thay đổi.');
    const local=inventoryLocalStorage();
    return {build:'V6.1.26-IDB-SHADOW-01',scope:accountScope(),localStorage:local,indexedDb:{sessions:idbRows,totalBytes:idbRows.reduce((n,x)=>n+x.bytes,0)},storageEstimate:estimate,lastMirrorResult:lastMirrorResult?.scope===scope?lastMirrorResult:null};
  }

  async function mirrorNow(reason='auto'){
    if(mirrorRunning||!loggedIn())return {skipped:true,reason};
    const scope=accountScope(),job=pendingMirrors.get(scope);
    pendingMirrors.delete(scope);mirrorRunning=true;
    if(job?.full!==false)lastFullAttemptByScope.set(scope,Date.now());
    try{
      const out=await mirrorCurrentLocalStorage(job?.full===false?[...job.ids]:null,scope);
      if(out.skipped)return out;
      out.reason=reason;out.atMs=Date.now();lastMirrorResult=out;lastMirrorAt=out.atMs;
      if(job?.full!==false&&out.listVerified&&!out.errors.length)lastFullMirrorAt=out.atMs;
      if(!out.listVerified||out.errors.length)console.warn('E-REPORT IndexedDB shadow verify',out);
      return out;
    }catch(error){
      lastMirrorResult={scope,reason,atMs:Date.now(),error:S(error?.message||error)};
      if(scope===accountScope())diagRecord('IDB_MIRROR_FAIL',error);
      console.warn('E-REPORT IndexedDB shadow mirror failed',error);
      return lastMirrorResult;
    }finally{
      mirrorRunning=false;
      // A save during an in-flight mirror must receive its own pass.
      if(pendingMirrors.has(accountScope()))armMirror('queued-save',700);
    }
  }
  function armMirror(reason,delay){
    clearTimeout(mirrorTimer);
    mirrorTimer=setTimeout(()=>{mirrorTimer=0;void mirrorNow(reason);},Math.max(0,Number(delay)||0));
  }
  function scheduleMirror(reason='change',delay=700,sessionIds=null){
    const scope=accountScope();if(scope==='NO_ACCOUNT')return;
    const job=pendingMirrors.get(scope)||{full:false,ids:new Set()};
    if(sessionIds===null)job.full=true;
    else for(const id of sessionIds)if(id)job.ids.add(S(id));
    pendingMirrors.set(scope,job);armMirror(reason,delay);
  }
  function installShadowWriteHook(){
    if(hookInstalled)return true;
    const original=root.writeFlightSessionList;
    if(typeof original!=='function'||original.__sagsIdbShadow)return false;
    const wrapped=function(list){
      let before=new Map();
      try{before=new Map((root.readFlightSessionList?.()||[]).map(x=>[S(x.id),json(x)]))}catch(_){}
      const result=original.apply(this,arguments);
      if(result===false)return result;
      const changed=(Array.isArray(list)?list:[]).filter(x=>before.get(S(x.id))!==json(x)).map(x=>S(x.id));
      let active='';try{active=S(root.currentFlightSessionMeta?.()?.id)}catch(_){}
      if(active&&!changed.includes(active))changed.push(active);
      // Mirror metadata plus changed flights; do not parse photos of other flights.
      scheduleMirror('session-list-write',700,changed);
      return result;
    };
    wrapped.__sagsIdbShadow=true;wrapped.__sagsOriginal=original;root.writeFlightSessionList=wrapped;hookInstalled=true;
    return true;
  }

  function fmtMb(n){return (Number(n||0)/1048576).toFixed(2)+' MB';}
  async function showStorageReport(){
    const r=await report(),local=r.localStorage||{},idb=r.indexedDb||{},est=r.storageEstimate||{};
    let modal=$('sagsStorageModal');
    if(!modal){
      modal=document.createElement('div');modal.id='sagsStorageModal';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Bộ nhớ thiết bị');
      modal.style.cssText='display:none;position:fixed;inset:0;background:#07192dcc';
      modal.innerHTML='<section class="sagsStorageCard"><h3>Bộ nhớ thiết bị</h3><p>Dung lượng E-REPORT đang lưu trên thiết bị này.</p><pre id="sagsStorageReport"></pre><button type="button" id="sagsStorageClose">Đóng</button></section>';
      document.body.appendChild(modal);
      const close=()=>{modal.style.display='none';};$('sagsStorageClose').onclick=close;modal.addEventListener('click',e=>{if(e.target===modal)close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.style.display!=='none')close();});
    }
    const verified=lastMirrorResult?.scope===accountScope()&&lastMirrorResult.listVerified&&!lastMirrorResult.errors?.length;
    $('sagsStorageReport').textContent='Dữ liệu lưu trên máy: '+fmtMb(local.totalBytes)+'\nBản lưu chuyến: '+fmtMb(idb.totalBytes)+'\nSố chuyến được lưu: '+(idb.sessions?.length||0)+(est.supported?'\nTổng dung lượng website: '+fmtMb(est.usage)+'\nGiới hạn trình duyệt: '+fmtMb(est.quota):'')+'\n\n'+(verified?'Đã kiểm tra bản lưu chuyến.':'Chưa có kết quả kiểm tra bản lưu chuyến.');
    modal.style.display='flex';$('sagsStorageClose').focus({preventScroll:true});
  }
  function ensureUi(){
    if($('sagsIdbStorageBtn')||!document.body)return;
    const b=document.createElement('button');b.type='button';b.id='sagsIdbStorageBtn';b.textContent='💾 BỘ NHỚ';
    b.hidden=true;b.className='sagsUtilityButton';
    b.title='Xem dung lượng lưu E-REPORT trên thiết bị này';
    b.addEventListener('click',()=>showStorageReport().catch(e=>alert(S(e?.message||e))));
    document.body.appendChild(b);
  }
  // V1.61: bounded, metadata-only, best-effort incident recording.
  // This must never delay or change an operational save or recovery.
  const DIAG_COLLECTION='sags_save_incidents_v1',DIAG_MAX=24,DIAG_AGE=48*3600000;
  const diagKinds=new Set(['LOCAL_DRAFT_FAIL','LOCAL_SAVE_FAIL','IDB_DRAFT_FAIL','IDB_MIRROR_FAIL','RESET_PROTECTED','PARTIAL_LOSS','CLOUD_FAIL','CLOUD_CONFLICT','RELOAD']);
  const diagMemory=new Map(),diagJobs=new Map(),diagAttempt=new Map(),diagSending=new Map(),diagSent=new Map();
  const diagUid=()=>{try{return S(root.firebase?.auth?.().currentUser?.uid)}catch(_){return ''}};
  const diagToken=v=>S(v).replace(/[^A-Za-z0-9_.:-]/g,'_').slice(0,96);
  const diagKey=uid=>'save-incidents-v1::'+uid;
  const diagCause=e=>{const s=String(e?.name||'')+' '+String(e?.code||'')+' '+String(e?.message||'');return /quota|disk.full|storage.full|exceeded/i.test(s)?'QUOTA':/revision|xung đột|cũ hơn|roster|mismatch|không khớp/i.test(s)?'CONFLICT':/permission|denied|unauthor/i.test(s)?'PERMISSION':/offline|network|disconnect|timeout/i.test(s)?'NETWORK':/verify|xác minh|read.back/i.test(s)?'VERIFY':'UNKNOWN'};
  // Bounded per-tab breadcrumbs, copied only into incident metadata.
  const TRACE_KINDS=new Set('OPEN|NA|NIL|SIGN|PHOTO|QUICK|SAVE|SAVED|SAVE_FAIL|IDB_OK|HIDE|SHOW|RELOAD'.split('|')),TRACE_MAX=32;
  const traceCache=new Map();
  const traceKey=uid=>'sags-save-trace-v1::'+uid;
  const tracePattern=/^\d{13}:(OPEN|NA|NIL|SIGN|PHOTO|QUICK|SAVE|SAVED|SAVE_FAIL|IDB_OK|HIDE|SHOW|RELOAD):(?:-1|\d{1,4})$/;
  function traceClean(value){return S(value).split(';').filter(v=>tracePattern.test(v)).slice(-12).join(';')}
  function traceRows(uid){
    if(traceCache.has(uid))return traceCache.get(uid);
    let rows=[];try{rows=JSON.parse(root.sessionStorage.getItem(traceKey(uid))||'[]')}catch(_){}
    rows=(Array.isArray(rows)?rows:[]).filter(x=>x&&x.uid===uid&&typeof x.sessionId==='string'&&tracePattern.test(x.event)&&Number(x.event.split(':')[0])>=Date.now()-DIAG_AGE).slice(-TRACE_MAX);
    traceCache.set(uid,rows);return rows;
  }
  function traceCount(values){
    if(!values||typeof values!=='object')return -1;
    let n=0;for(const k of Object.keys(values)){
      const v=values[k];
      if(v!==null&&v!==undefined&&v!==false&&v!==''&&(!Array.isArray(v)||v.length)&&(!(typeof v==='object'&&!Array.isArray(v))||Object.keys(v).length))n++;
      if(n>=9999)return 9999;
    }return n;
  }
  function traceEvent(kind,values=null,id=''){
    try{
      if(!TRACE_KINDS.has(kind))return;
      const uid=diagUid();if(!uid)return;
      const sessionId=diagToken(id||root.currentFlightSessionMeta?.()?.id);if(!sessionId||diagUid()!==uid)return;
      const rows=traceRows(uid),event=Date.now()+':'+kind+':'+traceCount(values);
      if(rows.at(-1)?.sessionId===sessionId&&rows.at(-1)?.event===event)return;
      const next=[...rows,{uid,sessionId,event}].slice(-TRACE_MAX);
      traceCache.set(uid,next);
      try{root.sessionStorage.setItem(traceKey(uid),json(next))}catch(_){}
    }catch(_){}
  }
  function traceFor(uid,id){
    return traceClean(traceRows(uid).filter(x=>x.sessionId===id&&Number(x.event.split(':')[0])>=Date.now()-DIAG_AGE).map(x=>x.event).join(';'));
  }
  function traceInstall(){
    const original=root.persist;
    if(typeof original!=='function'||original.__sagsTrace)return;
    const wrapped=function(){
      let id='',uid='',values=null;
      try{id=S(root.currentFlightSessionMeta?.()?.id);uid=diagUid();values=typeof state!=='undefined'?state:root.state}catch(_){}
      traceEvent('SAVE',values,id);
      try{
        const out=original.apply(this,arguments);
        if(uid&&uid===diagUid()&&id){
          traceEvent(out===false?'SAVE_FAIL':'SAVED',values,id);
          if(out===false)diagRecord('LOCAL_SAVE_FAIL',null,id);
        }
        return out;
      }catch(e){if(uid&&uid===diagUid()&&id){traceEvent('SAVE_FAIL',null,id);diagRecord('LOCAL_SAVE_FAIL',e,id)}throw e}
    };
    wrapped.__sagsTrace=true;root.persist=wrapped;try{persist=wrapped}catch(_){}
  }
  root.sagsTrace=traceEvent;
  function diagDevice(){
    const n=root.navigator||{},ua=S(n.userAgent);
    const os=/iPhone|iPad|iPod/.test(ua)||n.platform==='MacIntel'&&n.maxTouchPoints>1?'iOS':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Macintosh/i.test(ua)?'macOS':'Other';
    const browser=/Edg|EdgiOS|EdgA/.test(ua)?'Edge':/CriOS|Chrome/.test(ua)?'Chrome':/FxiOS|Firefox/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'Other';
    return {os,browser};
  }
  // Re-project even persisted rows; never forward arbitrary stored properties.
  function diagClean(x,uid){
    if(!x||x.uid!==uid||!diagKinds.has(x.kind)||!Number.isSafeInteger(x.atMs))return null;
    const choice=(v,values,d)=>values.includes(v)?v:d;
    return {id:diagToken(x.id),uid,account:diagToken(x.account),trace:traceClean(x.trace),kind:x.kind,cause:choice(x.cause,['QUOTA','CONFLICT','PERMISSION','NETWORK','VERIFY','UNKNOWN'],'UNKNOWN'),atMs:x.atMs,sessionId:diagToken(x.sessionId),assignmentId:diagToken(x.assignmentId),flightId:diagToken(x.flightId),opDate:diagToken(x.opDate),build:diagToken(x.build),os:choice(x.os,['iOS','Android','Windows','macOS','Other'],'Other'),browser:choice(x.browser,['Edge','Chrome','Firefox','Safari','Other'],'Other'),online:x.online===true,hidden:x.hidden===true,localBlocked:x.localBlocked===true,idbAvailable:x.idbAvailable===true,cloudReady:x.cloudReady===true};
  }
  function diagRows(rows,uid){
    return (Array.isArray(rows)?rows:[]).map(x=>diagClean(x,uid)).filter(x=>x&&x.atMs>=Date.now()-DIAG_AGE&&x.atMs<=Date.now()+60000).sort((a,b)=>a.atMs-b.atMs).slice(-DIAG_MAX);
  }
  async function diagLoad(uid){
    let rows=diagMemory.get(uid)||[];
    try{const db=await openDb();try{const rec=await readStoredRecord(db,STORE_META,diagKey(uid));rows=rows.concat(rec?.rows||[])}finally{db.close()}}catch(_){}
    try{rows=rows.concat(JSON.parse(root.localStorage.getItem(diagKey(uid))||'[]'))}catch(_){}
    return diagRows([...new Map(rows.map(x=>[x?.id,x])).values()],uid);
  }
  async function diagStore(row){
    const uid=row.uid,db=await openDb();
    try{
      const tx=db.transaction([STORE_META],'readwrite'),store=tx.objectStore(STORE_META),done=txDone(tx);
      const old=await req(store.get(diagKey(uid))),rows=diagRows([...(old?.rows||[]),row],uid);
      store.put({key:diagKey(uid),rows});await done;
    }finally{db.close()}
  }
  function diagCloud(){try{return root.firebase?.firestore?.().collection(DIAG_COLLECTION)||null}catch(_){return null}}
  async function diagFlush(force=false){
    const uid=diagUid();if(!uid||root.navigator?.onLine===false)return 'OFFLINE';
    if(diagSending.has(uid))return diagSending.get(uid);
    const last=diagAttempt.get(uid);if(!force&&last!==undefined&&Date.now()-last<60000)return 'WAIT';
    const run=(async()=>{
      const rows=await diagLoad(uid),row=rows.filter(x=>x.kind!=='RELOAD').at(-1);
      if(diagUid()!==uid||!row)return 'EMPTY';
      if(diagSent.get(uid)===row.id)return 'SENT';
      const col=diagCloud(),stamp=root.firebase?.firestore?.FieldValue?.serverTimestamp;
      if(!col||typeof stamp!=='function')return 'UNAVAILABLE';
      diagAttempt.set(uid,Date.now());
      // One fixed document per authenticated account, not an unbounded event collection.
      // No original error strings, stacks, field values, signature or photos are uploaded.
      try{const {id,...payload}=row;await col.doc(uid).set({...payload,receivedAt:stamp()});diagSent.set(uid,id);return 'SENT'}catch(_){return 'UNAVAILABLE'}
    })().catch(()=> 'UNAVAILABLE');
    diagSending.set(uid,run);void run.then(()=>{if(diagSending.get(uid)===run)diagSending.delete(uid)});return run;
  }
  function diagRecord(kind,error=null,id=''){
    try{
      if(!diagKinds.has(kind))return;
      const uid=diagUid();if(!uid)return;
      let meta=null;try{meta=id?root.readFlightSessionList?.(true)?.find(x=>S(x.id)===S(id)):root.currentFlightSessionMeta?.()}catch(_){}
      if(diagUid()!==uid)return;
      const sessionId=diagToken(id||meta?.id),cause=kind==='RELOAD'?'UNKNOWN':diagCause(error);
      const last=diagMemory.get(uid)||[],atMs=Date.now();
      if(last.some(x=>x.kind===kind&&x.cause===cause&&x.sessionId===sessionId&&atMs-x.atMs<60000))return;
      const row={id:atMs+'-'+Math.random().toString(36).slice(2,10),uid,account:accountScope(),trace:traceFor(uid,sessionId),kind,cause,atMs,sessionId,assignmentId:diagToken(meta?.rosterAssignmentId),flightId:diagToken(meta?.rosterFlightId),opDate:diagToken(meta?.rosterOpDate),build:diagToken(document.querySelector?.('meta[name="sags-release-build"]')?.content||'unknown'),...diagDevice(),online:root.navigator?.onLine!==false,hidden:document.hidden===true,localBlocked:root.sagsV622StorageBlocked===true||kind==='LOCAL_DRAFT_FAIL'||kind==='LOCAL_SAVE_FAIL',idbAvailable:!!root.indexedDB,cloudReady:typeof root.sagsV470Ref==='function'};
      diagMemory.set(uid,diagRows([...last,row],uid));
      const previous=diagJobs.get(uid)||Promise.resolve();
      const job=previous.catch(()=>{}).then(async()=>{try{await diagStore(row)}catch(_){try{const prior=JSON.parse(root.localStorage.getItem(diagKey(uid))||'[]');root.localStorage.setItem(diagKey(uid),json(diagRows([...prior,row],uid)))}catch(_){}}if(diagUid()===uid&&kind!=='RELOAD')void diagFlush();});
      diagJobs.set(uid,job);void job.then(()=>{if(diagJobs.get(uid)===job)diagJobs.delete(uid)});
    }catch(_){}
  }
  const diagLine=x=>[new Date(x.atMs).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),(x.account||x.uid)+' [UID '+x.uid+']',x.kind,/^(RESET_PROTECTED|PARTIAL_LOSS|RELOAD)$/.test(x.kind)?'DẤU HIỆU':'LỖI GHI NHẬN',x.cause,x.os+'/'+x.browser,x.online?'ONLINE':'OFFLINE',x.hidden?'NỀN':'ĐANG MỞ',x.sessionId,x.assignmentId,x.flightId,x.opDate,x.build,'Local lỗi:'+x.localBlocked,'IDB có:'+x.idbAvailable,'RTDB sẵn sàng:'+x.cloudReady].join(' | ')+(x.trace?'\n  Truy vết (giờ VN · thao tác · số ô có giá trị): '+x.trace.split(';').map(v=>{const [t,k,n]=v.split(':');return new Date(Number(t)).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' '+k+(n==='-1'?'':'('+n+')')}).join(' → '):'');
  async function diagOwnText(){
    const uid=diagUid();if(!uid)return 'Chưa đăng nhập.';
    await diagJobs.get(uid);const rows=await diagLoad(uid);if(diagUid()!==uid)return 'Tài khoản đã đổi.';
    return 'E-REPORT · sự cố trên thiết bị (48h, tối đa 24)\n'+(rows.map(diagLine).join('\n')||'Chưa có sự cố được ghi nhận.');
  }
  function diagAdmin(){try{const s=root.__sagsGetSession?.()||{};return ['AD','ADMIN'].includes(S(s.role||s.profile?.role||root.currentRole).toUpperCase())}catch(_){return false}}
  async function diagAdminText(){
    const uid=diagUid();if(!uid||!diagAdmin())return 'Chỉ ADMIN được xem báo cáo tập trung.';
    const own=await diagOwnText();
    if(diagUid()!==uid||!diagAdmin())return 'Tài khoản hoặc quyền đã đổi.';
    try{
      const col=diagCloud();if(!col)throw Error('unavailable');
      const snap=await col.orderBy('receivedAt','desc').limit(100).get({source:'server'});
      if(diagUid()!==uid||!diagAdmin())return 'Tài khoản hoặc quyền đã đổi.';
      const cutoff=Date.now()-DIAG_AGE,rows=[];
      snap.forEach(doc=>{const raw=doc.data(),x=diagClean(raw,doc.id);if(x&&Number(raw.receivedAt?.toMillis?.())>=cutoff)rows.push(x)});
      return 'SỰ CỐ GẦN NHẤT THEO TÀI KHOẢN · tối đa 100 · 48h\n'+(rows.map(diagLine).join('\n')||'Chưa có báo cáo.')+'\n\n'+own;
    }catch(_){return diagUid()===uid&&diagAdmin()?'Chưa đọc được báo cáo tập trung (mạng hoặc Firestore Rules).\n\n'+own:'Tài khoản hoặc quyền đã đổi.'}
  }
  root.SAGSSaveDiagnostics={record:diagRecord,ownText:diagOwnText,adminText:diagAdminText,flush:diagFlush};
  function diagStartup(){
    root.addEventListener?.('online',()=>void diagFlush(),{passive:true});
    root.addEventListener?.('sags:login',()=>{traceInstall();void diagFlush()},{passive:true});
    root.addEventListener?.('sags:flightchange',()=>traceEvent('OPEN'),{passive:true});
    root.addEventListener?.('pageshow',()=>{traceInstall();traceEvent('SHOW');void diagFlush()},{passive:true});
    document.addEventListener?.('visibilitychange',()=>{traceEvent(document.hidden?'HIDE':'SHOW');if(!document.hidden)void diagFlush()},{passive:true});
    traceInstall();
    // Reload is context, not evidence that the OS killed the tab or data was lost.
    if(root.performance?.getEntriesByType?.('navigation')?.[0]?.type==='reload'){traceEvent('RELOAD');diagRecord('RELOAD');}
  }

  let maintenanceTimer=0;
  function stopMaintenance(){
    if(maintenanceTimer){clearInterval(maintenanceTimer);maintenanceTimer=0;}
  }
  function resumeMaintenance(){
    if(document.hidden||maintenanceTimer)return;
    maintenanceTimer=setInterval(()=>{
      if(document.hidden)return;
      installShadowWriteHook();scheduleFullMirrorIfDue('periodic',800);
    },30000);
  }
  function start(){
    diagStartup();
    const attempt=()=>{installShadowWriteHook();traceInstall();ensureUi();if(document.hidden)return;scheduleFullMirrorIfDue('startup',800);void warnActiveReset();resumeMaintenance();};
    attempt();setTimeout(attempt,1200);setTimeout(attempt,3500);
    root.addEventListener?.('pageshow',attempt,{passive:true});
    root.addEventListener?.('pagehide',stopMaintenance,{passive:true});
    root.addEventListener?.('sags:flightchange',()=>{if(!document.hidden)setTimeout(()=>void warnActiveReset(),0)});
    document.addEventListener?.('visibilitychange',()=>{
      if(!document.hidden&&document.visibilityState!=='hidden'){
        attempt();
        // Timers can be throttled while hidden; wake any pending save.
        if(pendingMirrors.has(accountScope()))armMirror('visibility-resume',0);
        return;
      }
      stopMaintenance();
      if(loggedIn()){
        let active='';try{active=S(root.currentFlightSessionMeta?.()?.id)}catch(_){}
        // Preserve existing full/changed jobs, and the final snapshot of the active flight.
        scheduleMirror('visibility-hidden',0,active?[active]:[]);
      }
    });
  }

  function mirrorLabel(rep){
    const mr=rep?.lastMirrorResult;
    return mr&&(mr.error||mr.errors?.length||mr.listVerified===false)?'⚠ Bản sao cần kiểm tra':rep?.indexedDb?.sessions?.some(x=>x.partialCount>0)?'⚠ Có bản sao từng phần':rep?.indexedDb?String(rep.indexedDb.sessions.length)+' chuyến':'Chưa có báo cáo';
  }
  function syncMessage(mirrorResult,ds){
    if(!mirrorResult||mirrorResult.skipped||mirrorResult.error||mirrorResult.errors?.length||mirrorResult.listVerified!==true)return '⚠ Chưa xác minh được bản sao chuyến. Kiểm tra mục Dữ liệu và đồng bộ.';
    if(mirrorResult.partialCount)return '⚠ Có bản sao từng phần; chỉ khôi phục nếu mất ngoài ý muốn.';
    if(ds?.lastCloudError)return '⚠ Đã kiểm tra bản sao trên máy; RTDB còn chờ đồng bộ.';
    return root.navigator?.onLine?'Đã kiểm tra bản sao trên máy; xem trạng thái RTDB để xác nhận đồng bộ.':'Đang Offline · bản sao trên máy đã được kiểm tra.';
  }

  root.sagsIndexedDbFlightStoreV1={
    mirrorLabel,syncMessage,guardOpen,warnActiveReset,getPartialJournal,restorePartialEnvelope,
    DB_NAME,DB_VERSION,accountScope,openDb,putSessionList,getSessionList,putEnvelope,getEnvelope,
    listEnvelopeMeta,mirrorCurrentLocalStorage,inventoryLocalStorage,storageEstimate,report,mirrorNow,
    scheduleMirror,installShadowWriteHook,showStorageReport,restoreMissingEnvelope,restoreSeedOnlyEnvelope,showRecovery,restoreUnreadableList
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window!=='undefined'?window:globalThis);
