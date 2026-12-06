/* E-REPORT/SAGS · IndexedDB flight shadow storage V1
 * Production shadow mode: existing localStorage remains the source of truth.
 * This module copies flight-session data into IndexedDB, verifies read-back,
 * and reports storage usage. It never deletes or overwrites localStorage data.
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
  const utf8Bytes=s=>{let n=0;for(const ch of String(s)){const cp=ch.codePointAt(0);n+=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;}return n;};
  const json=v=>JSON.stringify(v??null);
  const bytes=s=>utf8Bytes(String(s));
  const safe=v=>S(v).toUpperCase().replace(/\s+/g,'').replace(/[^A-Z0-9._-]/g,'_').slice(0,64)||'NO_ACCOUNT';
  const clone=v=>JSON.parse(JSON.stringify(v));
  let mirrorTimer=0,mirrorRunning=false,lastMirrorAt=0,lastFullMirrorAt=0,lastMirrorResult=null,hookInstalled=false;
  const pendingMirrors=new Map(),lastFullAttemptByScope=new Map();
  function scheduleFullMirrorIfDue(reason,delay=800){
    if(!loggedIn())return;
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

  async function putSessionList(list,scope=accountScope()){
    if(!Array.isArray(list)||list.some(row=>!row||typeof row.id!=='string'||!row.id.trim()))throw Error('Danh sách chuyến không hợp lệ; giữ nguyên bản sao IndexedDB.');
    const payload=json(list),record={scope,payload,bytes:bytes(payload),mirroredAtMs:Date.now()};
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_LISTS],'readwrite');
      const store=tx.objectStore(STORE_LISTS),previous=await req(store.get(scope));
      if(previous?.payload===payload){await txDone(tx);return {scope,bytes:record.bytes,count:list.length,unchanged:true};}
      store.put(record);
      await txDone(tx);
      return {scope,bytes:record.bytes,count:Array.isArray(list)?list.length:0};
    }finally{db.close();}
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
  }
  async function putEnvelope(sessionId,envelope,scope=accountScope()){
    sessionId=S(sessionId);if(!sessionId)throw new Error('Thiếu sessionId.');
    validateEnvelopeForMirror(envelope,null);
    const payload=json(envelope),key=scope+'::'+sessionId;
    const record={key,scope,sessionId,payload,bytes:bytes(payload),mirroredAtMs:Date.now()};
    const db=await openDb();
    try{
      const tx=db.transaction([STORE_ENVELOPES],'readwrite');
      const store=tx.objectStore(STORE_ENVELOPES),previous=await req(store.get(key));
      if(previous?.payload!==payload){try{validateEnvelopeForMirror(JSON.parse(payload),previous?JSON.parse(previous.payload):null)}catch(error){await txDone(tx);throw error;}}
      if(previous?.payload===payload){await txDone(tx);return {key,bytes:record.bytes,unchanged:true};}
      store.put(record);
      await txDone(tx);
      return {key,bytes:record.bytes};
    }finally{db.close();}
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
      const rows=await req(index.getAll(scope));
      await txDone(tx);
      return (rows||[]).map(x=>({sessionId:x.sessionId,bytes:Number(x.bytes||0),mirroredAtMs:Number(x.mirroredAtMs||0)}));
    }finally{db.close();}
  }

  async function mirrorCurrentLocalStorage(sessionIds=null,scope=accountScope()){
    if(!loggedIn())throw new Error('Chưa đăng nhập hoặc chưa tải đủ flight session.');
    if(scope!==accountScope())return {skipped:true,reason:'account-changed',errors:[],listVerified:false};
    const list=clone(root.readFlightSessionList(true)),errors=[];
    const selected=sessionIds===null?null:new Set(sessionIds);
    await putSessionList(list,scope);
    let mirrored=0,totalBytes=0;
    for(const meta of list){
      const id=S(meta?.id);if(!id||selected&&!selected.has(id))continue;
      if(scope!==accountScope())return {skipped:true,reason:'account-changed',errors:[],listVerified:false};
      try{
        const env=root.readFlightSessionEnvelope(id)||{};
        const out=await putEnvelope(id,env,scope);
        const verify=await getEnvelope(id,scope);
        if(!(root.sagsV61Draft?.sameSavedState||((a,b)=>json(a)===json(b)))(verify,env))throw new Error('Read-back không khớp');
        mirrored++;totalBytes+=out.bytes;
      }catch(error){errors.push({sessionId:id,error:S(error?.message||error)});}
    }
    const verifyList=await getSessionList(scope);
    const listVerified=json(verifyList)===json(list);
    return {scope,sessionCount:list.length,mirrored,totalBytes,listVerified,errors,deletedLocalStorage:false};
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
    const [idbRows,estimate]=await Promise.all([listEnvelopeMeta().catch(()=>[]),storageEstimate()]);
    const local=inventoryLocalStorage();
    return {build:'V6.1.26-IDB-SHADOW-01',scope:accountScope(),localStorage:local,indexedDb:{sessions:idbRows,totalBytes:idbRows.reduce((n,x)=>n+x.bytes,0)},storageEstimate:estimate,lastMirrorResult};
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
      lastMirrorResult={reason,atMs:Date.now(),error:S(error?.message||error)};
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
  async function restoreUnreadableList(){
    const scope=accountScope();
    if(scope==='NO_ACCOUNT')return false;
    const list=await getSessionList(scope);
    if(scope!==accountScope()||!loggedIn())return false;
    return root.restoreUnreadableFlightSessionList(list);
  }
  async function showStorageReport(){
    const r=await report(),local=r.localStorage||{},idb=r.indexedDb||{},est=r.storageEstimate||{};
    let modal=$('sagsStorageModal');
    if(!modal){
      modal=document.createElement('div');modal.id='sagsStorageModal';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Bộ nhớ thiết bị');
      modal.style.cssText='display:none;position:fixed;inset:0;background:#07192dcc';
      modal.innerHTML='<section class="sagsStorageCard"><h3>Bộ nhớ thiết bị</h3><p>Dung lượng E-REPORT đang lưu trên thiết bị này.</p><pre id="sagsStorageReport"></pre><button type="button" id="sagsRestoreList" hidden>Khôi phục danh sách chuyến từ máy này</button><button type="button" id="sagsStorageClose">Đóng</button></section>';
      document.body.appendChild(modal);
      const restore=$('sagsRestoreList');
      restore.onclick=async()=>{
        restore.disabled=true;
        try{
          const ok=await restoreUnreadableList();
          $('sagsStorageReport').textContent=ok?'Đã khôi phục danh sách. Mở lại mục chuyến bay để kiểm tra.':'Chưa thể xác minh đầy đủ bản sao và hồ sơ của tài khoản hiện tại.';
          if(ok)restore.hidden=true;
        }catch(error){$('sagsStorageReport').textContent='Khôi phục chưa hoàn tất. '+S(error?.message||error);}
        finally{restore.disabled=false;}
      };
      const close=()=>{modal.style.display='none';};$('sagsStorageClose').onclick=close;modal.addEventListener('click',e=>{if(e.target===modal)close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.style.display!=='none')close();});
    }
    const restore=$('sagsRestoreList');
    restore.hidden=true;
    try{root.readFlightSessionList(true);}catch(error){restore.hidden=!loggedIn();}
    const verified=lastMirrorResult?.listVerified&&!lastMirrorResult?.errors?.length;
    $('sagsStorageReport').textContent='Dữ liệu lưu trên máy: '+fmtMb(local.totalBytes)+'\nBản lưu chuyến: '+fmtMb(idb.totalBytes)+'\nSố chuyến được lưu: '+(idb.sessions?.length||0)+(est.supported?'\nTổng dung lượng website: '+fmtMb(est.usage)+'\nGiới hạn trình duyệt: '+fmtMb(est.quota):'')+'\n\n'+(verified?'Đã kiểm tra bản lưu chuyến.':'Chưa có kết quả kiểm tra bản lưu chuyến.');
    modal.style.display='flex';$('sagsStorageClose').focus({preventScroll:true});
  }
  function ensureUi(){
    if($('sagsIdbStorageBtn')||!document.body)return;
    const b=document.createElement('button');b.type='button';b.id='sagsIdbStorageBtn';b.textContent='💾 BỘ NHỚ';
    b.hidden=true;b.className='sagsUtilityButton';
    b.title='Xem dung lượng lưu E-REPORT trên thiết bị này';
    b.addEventListener('click',()=>void showStorageReport());
    document.body.appendChild(b);
  }
  function start(){
    const attempt=()=>{installShadowWriteHook();ensureUi();scheduleFullMirrorIfDue('startup',800);};
    attempt();setTimeout(attempt,1200);setTimeout(attempt,3500);
    root.addEventListener?.('pageshow',()=>{attempt()},{passive:true});
    document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState==='hidden'&&loggedIn()){
      let active='';try{active=S(root.currentFlightSessionMeta?.()?.id)}catch(_){}
      // Keep pending IDs; only add the current flight rather than reread every attachment.
      scheduleMirror('visibility-hidden',0,active?[active]:[]);
    }});
    setInterval(()=>{installShadowWriteHook();scheduleFullMirrorIfDue('periodic',800)},30000);
  }

  root.sagsIndexedDbFlightStoreV1={
    DB_NAME,DB_VERSION,accountScope,openDb,putSessionList,getSessionList,putEnvelope,getEnvelope,
    listEnvelopeMeta,mirrorCurrentLocalStorage,inventoryLocalStorage,storageEstimate,report,mirrorNow,
    scheduleMirror,installShadowWriteHook,showStorageReport
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window!=='undefined'?window:globalThis);
