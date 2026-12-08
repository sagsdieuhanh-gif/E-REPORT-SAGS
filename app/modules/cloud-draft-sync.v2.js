/* Three-layer draft recovery. Identity is captured at input; RTDB writes are atomic.
 * Conflict order: server-adjusted HLC (atMs, counter), writer, tombstone, value.
 * Disconnected devices cannot infer real wall-clock order; ties are deterministic.
 * Legacy atMs-only records remain readable; no draft store is reset or migrated away.
 */
(function(root){
  'use strict';
  if(root.__SAGS_DRAFT_SYNC_V2__)return;
  root.__SAGS_DRAFT_SYNC_V2__=true;
  const DB_NAME='sags-draft-recovery-v2',DB_VERSION=1,STORE='drafts';
  const S=v=>String(v??'').trim();
  const safe=v=>S(v).replace(/[.#$\[\]\/]/g,'_').replace(/\s+/g,'_').slice(0,96);
  const hash=v=>{let h=2166136261;for(const ch of String(v||'')){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return h.toString(36)};
  const writer=root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const timers=new Map(),chains=new Map(),clocks=new Map(),pulls=new Map(),queuedVersions=new Map();
  let idleCloudTimer=0,wakeTimer=0,lastWakeScope='',reconnectPending=false;
  let dbPromise=null,offsetRef=null,offsetHandler=null,serverOffset=0,epoch=0,lastContext='',wrapped=false,suppress=false;
  let lastCloudSyncAtMs=0,lastCloudError='',lastPullAtMs=0,cloudWrites=0,idbWrites=0;
  const wrapState={originalRecord:null,originalForget:null};
  const fallback=new Map();
  let lastLocalBackupError="",localBackupWrites=0;
  let lastOfflineNoticeScope='',lastCloudFailureNoticeAt=0,lastLocalFailureNoticeAt=0;
  function notifyDraftState(phase,details={}){
    const i=identity();if(!i.account||!i.flightSessionId)return;
    try{root.dispatchEvent?.(new CustomEvent('sags:draft-sync-notice',{detail:{
      phase,scope:scopeOf(i),atMs:Date.now(),...details
    }}))}catch(_){}
  }
  function notifyOfflineOnce(){
    if(navigator.onLine!==false)return;
    const i=identity(),scope=scopeOf(i);
    if(!i.account||!i.flightSessionId||lastOfflineNoticeScope===scope)return;
    lastOfflineNoticeScope=scope;
    notifyDraftState('offline');
  }
  function account(){
    try{if(typeof root.firebase?.auth==='function')return safe(root.firebase.auth().currentUser?.uid||'')}catch(_){}
    const p=root.__sagsGetSession?.()?.profile||root.currentUserProfile||{};
    return safe(p.firebaseUid||p.uid||p.username||p.userName||p.code||'');
  }
  function meta(){try{return (typeof currentFlightSessionMeta==='function'?currentFlightSessionMeta():root.currentFlightSessionMeta?.())||null}catch(_){return null}}
  function identity(){
    const m=meta();let f='';try{f=S(typeof activeFlightSessionId!=='undefined'?activeFlightSessionId:root.activeFlightSessionId)}catch(_){}
    let aid=S(m?.rosterAssignmentId);if(!aid&&m?.id)aid=S(root.readFlightSessionEnvelope?.(m.id)?.rosterAssignmentId);
    return Object.freeze({account:account(),flightSessionId:safe(f||m?.id||''),rosterAssignmentId:safe(aid)});
  }
  const scopeOf=i=>[i.account,i.flightSessionId,i.rosterAssignmentId].join('|');
  function capture(){const i=identity(),s=scopeOf(i);if(s!==lastContext){lastContext=s;epoch++}return {...i,epoch}}
  function active(i){const current=capture();return current.epoch===i.epoch&&scopeOf(current)===scopeOf(i)}
  function fieldToken(field,part){return safe(field).slice(0,58)+'__'+safe(part||'manual').slice(0,18)+'__'+hash(S(field)+'|'+S(part||'manual'))}
  function baseFor(i){return i?.account&&i?.rosterAssignmentId?'roster_sessions/'+safe(i.rosterAssignmentId)+'/draftRecoveryV2/'+safe(i.account):''}
  function keyFor(i,field,part){return [i.account,i.flightSessionId,fieldToken(field,part)].join('|')}
  function valid(entry){return !!(entry?.account&&entry.flightSessionId&&entry.rosterAssignmentId&&entry.field&&entry.key===keyFor(entry,entry.field,entry.part))}
  function matches(row,i){return row&&(!row.account||row.account===i.account)&&row.flightSessionId===i.flightSessionId&&row.rosterAssignmentId===i.rosterAssignmentId}
  function version(e){return {atMs:Number(e?.version?.atMs??e?.atMs)||0,counter:Number(e?.version?.counter)||0,writer:S(e?.version?.writer)}}
  function compare(a,b){const x=version(a),y=version(b);return x.atMs-y.atMs||x.counter-y.counter||(x.writer<y.writer?-1:x.writer>y.writer?1:0)||Number(!!a?.deleted)-Number(!!b?.deleted)||(String(a?.value??'')<String(b?.value??'')?-1:String(a?.value??'')>String(b?.value??'')?1:0)}
  function observe(key,e){const prior=clocks.get(key);if(!prior||compare(e,prior)>0){clocks.set(key,e);try{const saved=JSON.parse(localStorage.getItem("sagsDraftClockV27:"+key)||"null");if(!saved||compare(e,saved)>=0)localStorage.setItem("sagsDraftClockV27:"+key,JSON.stringify({version:version(e)}))}catch(_){}}}
  function tick(key,base){let saved=null;try{saved=JSON.parse(localStorage.getItem("sagsDraftClockV27:"+key)||"null")}catch(_){}const prior=clocks.get(key),p=version(prior),b=version(saved||base?.version&&base),wall=Math.max(1,Math.trunc(Date.now()+serverOffset));const atMs=Math.max(wall,p.atMs,b.atMs);const counter=Math.max(atMs===p.atMs?p.counter:-1,atMs===b.atMs?b.counter:-1)+1;return {atMs,counter,writer}}
  function stopClock(){
    const ref=offsetRef,handler=offsetHandler;
    offsetRef=null;offsetHandler=null;
    if(ref&&handler)try{ref.off('value',handler)}catch(_){}
  }
  function installClock(){
    if(offsetRef||!account())return;
    try{
      const ref=root.firebase?.database?.().ref('.info/serverTimeOffset');if(!ref?.on)return;
      const handler=s=>{if(offsetRef!==ref||offsetHandler!==handler)return;const n=Number(s.val());if(Number.isFinite(n))serverOffset=n};
      offsetRef=ref;offsetHandler=handler;ref.on('value',handler);
    }catch(_){stopClock()}
  }
  function openDb(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{try{const q=indexedDB.open(DB_NAME,DB_VERSION);q.onupgradeneeded=()=>{const db=q.result;if(!db.objectStoreNames.contains(STORE)){const s=db.createObjectStore(STORE,{keyPath:'key'});s.createIndex('scope','scope',{unique:false});s.createIndex('pendingSync','pendingSync',{unique:false})}};q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();dbPromise=null};resolve(q.result)};q.onerror=()=>reject(q.error)}catch(e){reject(e)}}).catch(e=>{dbPromise=null;throw e});
    return dbPromise;
  }
  async function idbPut(entry,syncedOnly=false){
    try{const db=await openDb();return await new Promise((res,rej)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),q=store.get(entry.key);let written=false;q.onsuccess=()=>{const old=q.result;if(syncedOnly){if(!old||compare(old,entry)!==0)return;store.put({...old,pendingSync:false,syncedAtMs:Date.now()});written=true}else if(!old||compare(entry,old)>=0){store.put(entry);written=true}};tx.oncomplete=()=>{if(written)idbWrites++;res(written)};tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||Error('Draft transaction aborted'))})}catch(e){lastCloudError=S(e?.message||e);if(account()===entry.account)root.SAGSSaveDiagnostics?.record('IDB_DRAFT_FAIL',e,entry.flightSessionId);console.warn('Draft IndexedDB write',lastCloudError);return false}
  }
  async function idbGet(key){try{const db=await openDb();return await new Promise((res,rej)=>{const q=db.transaction(STORE,'readonly').objectStore(STORE).get(key);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error)})}catch(_){return null}}
  async function pendingFor(user,strict=false){
    try{const db=await openDb();return await new Promise((res,rej)=>{
      // Recovery keys start with the account and a literal pipe. The next code point
      // after the pipe bounds every suffix, including legacy rows without a scope index.
      const keys=IDBKeyRange.bound(user+'|',user+'}',false,true);
      const q=db.transaction(STORE,'readonly').objectStore(STORE).getAll(keys);
      q.onsuccess=()=>res((q.result||[]).filter(e=>e.account===user&&e.pendingSync&&valid(e)));
      q.onerror=()=>rej(q.error);
    })}catch(e){if(strict)throw e;return[]}
  }
  // A localStorage quota failure must not disable the independent IDB/cloud layers.
  async function protect(entry){
    const saved=await idbPut(entry);
    if(saved){
      localBackupWrites++;lastLocalBackupError='';
      if(navigator.onLine===false)notifyDraftState('local-saved');
    }else{
      lastLocalBackupError='IndexedDB chưa xác nhận bản nháp';
      if(Date.now()-lastLocalFailureNoticeAt>60000){
        lastLocalFailureNoticeAt=Date.now();
        notifyDraftState('local-failed');
      }
    }
    scheduleCloud(entry,saved?8000:0);
    return saved;
  }
  async function restoreLocal(){
    const i=capture();if(!i.account||!i.flightSessionId)return false;
    try{
      const db=await openDb();
      const rows=await new Promise((resolve,reject)=>{
        const store=db.transaction(STORE,'readonly').objectStore(STORE);
        const q=store.index('scope').getAll(i.account+'|'+i.flightSessionId+'|');
        q.onsuccess=()=>resolve(q.result||[]);q.onerror=()=>reject(q.error);
      });
      for(const row of rows){
        if(!active(i))return false;
        if(!matches(row,i)||row.account!==i.account||row.key!==keyFor(i,row.field,row.part))continue;
        const known=clocks.get(row.key);
        if(known&&compare(known,row)>0)continue;
        const local=wrapState.originalRead?.(row.field,row.part);
        // Legacy local-only input may be newer than the IDB mirror.
        if(local&&Number(local.atMs)+serverOffset>version(row).atMs)continue;
        observe(row.key,row);
        if(row.deleted){wrapState.originalForget?.(row.field,row.part);fallback.delete(row.key);continue;}
        if(wrapState.originalRecord?.(row.field,row.value,row.part))fallback.delete(row.key);
        else fallback.set(row.key,row);
      }
      return true;
    }catch(e){lastLocalBackupError=S(e?.message||e);return false;}
  }
  function makeEntry(i,field,value,part,base,deleted=false){
    const key=keyFor(i,field,part),v=tick(key,base);
    const entry=Object.freeze({schema:3,key,scope:i.account+'|'+i.flightSessionId+'|',account:i.account,flightSessionId:i.flightSessionId,rosterAssignmentId:i.rosterAssignmentId,field:S(field),part:S(part||'manual'),value:root.SAGSBusinessText?.draft(field,String(value??''))??String(value??''),atMs:v.atMs,version:Object.freeze(v),deleted:!!deleted,pendingSync:!!i.rosterAssignmentId,updatedAtMs:Date.now()});observe(key,entry);return entry;
  }
  function committed(field){try{const m=meta();return String(root.readFlightSessionEnvelope?.(m?.id)?.state?.[field]??'')}catch(_){return''}}
  async function mergeRemote(remote,i){
    if(!active(i)||!matches(remote,i)||!remote.field||!Number(remote.atMs))return false;
    const api=root.sagsV61Draft,key=keyFor(i,remote.field,remote.part),stored=await idbGet(key);
    if(!active(i)||!api)return false;
    const local=api.read?.(remote.field,remote.part)||null;
    // Local input can race the IDB read. The in-memory clock is advanced synchronously.
    const known=[stored,clocks.get(key)].filter(Boolean);const candidates=known.length?known:[local&&{...local,atMs:Number(local.atMs)+serverOffset}].filter(Boolean);const newest=candidates.sort((a,b)=>compare(b,a))[0];
    if(newest&&compare(newest,remote)>0)return false;
    observe(key,remote);
    if(!remote.deleted&&['manual','quick','quickTime'].includes(remote.part)&&String(remote.value??'')===committed(remote.field))return false;
    if(!active(i))return false;
    suppress=true;try{if(remote.deleted){wrapState.originalForget?.(remote.field,remote.part);fallback.delete(key)}else if(wrapState.originalRecord?.(remote.field,String(remote.value??''),remote.part))fallback.delete(key);else fallback.set(key,{...remote,key,account:i.account})}finally{suppress=false}
    const entry={...remote,value:root.SAGSBusinessText?.draft(remote.field,remote.value)??remote.value,key,scope:i.account+'|'+i.flightSessionId+'|',account:i.account,pendingSync:false,cloudAtMs:Number(remote.atMs)};
    await idbPut(entry);
    if(!active(i))return false;
    try{root.dispatchEvent?.(new CustomEvent('sags:draft-cloud-restored',{detail:{field:remote.field,part:remote.part,atMs:remote.atMs}}))}catch(_){}
    return true;
  }
  async function syncEntry(entry){
    if(!valid(entry)||!entry.pendingSync||navigator.onLine===false||account()!==entry.account||typeof root.sagsV470Ref!=='function')return false;
    const i=capture();
    try{
      const ref=root.sagsV470Ref(baseFor(entry)+'/'+fieldToken(entry.field,entry.part));
      if(typeof ref?.transaction!=='function')throw Error('Atomic draft transaction unavailable');
      const payload={schema:3,account:entry.account,field:entry.field,part:entry.part,value:entry.deleted?'':entry.value,atMs:entry.atMs,version:entry.version||version(entry),deleted:!!entry.deleted,flightSessionId:entry.flightSessionId,rosterAssignmentId:entry.rosterAssignmentId,updatedAtMs:entry.updatedAtMs};
      const result=await ref.transaction(remote=>{
        if(account()!==entry.account||navigator.onLine===false)return;
        // Never rebase a queued write on a newer remote: that would make stale data win.
        if(remote&&(!matches(remote,entry)||remote.field!==entry.field||remote.part!==entry.part||compare(remote,payload)>=0))return;
        return payload;
      },undefined,false);
      if(account()!==entry.account)return false;
      const remote=result.snapshot?.val?.();
      if(result.committed){
        cloudWrites++;lastCloudSyncAtMs=Date.now();lastCloudError='';
        await idbPut(entry,true);return true;
      }
      if(remote&&(!matches(remote,entry)||remote.field!==entry.field||remote.part!==entry.part)){lastCloudError="Cloud draft identity mismatch; local draft remains pending";root.SAGSSaveDiagnostics?.record("CLOUD_CONFLICT",null,entry.flightSessionId);return false}
      if(remote&&compare(remote,entry)>=0){
        if(active(i)&&matches(entry,i))await mergeRemote(remote,i);
        if(account()===entry.account)await idbPut(entry,true);
      }
      return false;
    }catch(e){
      lastCloudError=S(e?.message||e);
      if(account()===entry.account)root.SAGSSaveDiagnostics?.record('CLOUD_FAIL',e,entry.flightSessionId);
      console.info('Draft cloud pending',lastCloudError);
      if(navigator.onLine===false)notifyOfflineOnce();
      else if(Date.now()-lastCloudFailureNoticeAt>60000){
        lastCloudFailureNoticeAt=Date.now();
        notifyDraftState('failed');
      }
      return false;
    }
  }
  function enqueue(entry){
    // Concurrent idle flush / reconnect / manual sync can enumerate the same
    // durable row. Share only an identical still-queued version in this epoch.
    // Never skip a newer version or a retry after the earlier attempt settles.
    const generation=capture().epoch;
    const signature=JSON.stringify([entry.account,entry.flightSessionId,entry.rosterAssignmentId,entry.field,entry.part,entry.atMs,entry.version||version(entry),entry.deleted,entry.value,entry.updatedAtMs,entry.pendingSync]);
    const queued=queuedVersions.get(entry.key);
    if(queued?.generation===generation&&queued.signature===signature)return queued.run;
    const previous=chains.get(entry.key)||Promise.resolve();
    const run=previous.catch(()=>{}).then(()=>syncEntry(entry));chains.set(entry.key,run);
    queuedVersions.set(entry.key,{generation,signature,run});
    const clear=()=>{if(chains.get(entry.key)===run)chains.delete(entry.key);if(queuedVersions.get(entry.key)?.run===run)queuedVersions.delete(entry.key)};
    void run.then(clear,clear);return run;
  }
  function scheduleCloud(entry,delay=8000){
    if(!valid(entry))return;
    // The queue is durable before this timer. Quota failure still gets an immediate
    // field-specific attempt; ordinary typing shares one trailing idle flush.
    if(delay===0){void enqueue(entry);return}
    clearTimeout(idleCloudTimer);
    idleCloudTimer=setTimeout(()=>{idleCloudTimer=0;void flushPending()},8000);
  }
  async function flushPending(strict=false){
    const user=account();if(!user)return false;
    const rows=await pendingFor(user,strict);if(account()!==user)return false;
    await Promise.all(rows.map(e=>{observe(e.key,e);return enqueue(e)}));return true;
  }
  function pullCloud(){
    const i=capture(),base=baseFor(i);if(!base||navigator.onLine===false||typeof root.sagsV470Ref!=='function')return Promise.resolve(false);
    const key=scopeOf(i)+'|'+i.epoch;if(pulls.has(key))return pulls.get(key);
    const run=(async()=>{try{const snap=await root.sagsV470Ref(base).once('value');if(!active(i))return false;lastPullAtMs=Date.now();for(const row of Object.values(snap.val()||{})){if(!active(i))return false;await mergeRemote(row,i)}if(!active(i))return false;lastCloudError='';return true}catch(e){lastCloudError=S(e?.message||e);return false}})();pulls.set(key,run);void run.finally(()=>{if(pulls.get(key)===run)pulls.delete(key)});return run;
  }
  function installWrap(){
    installClock();const api=root.sagsV61Draft;if(!api||typeof api.record!=='function'||api.record.__sagsV2)return false;
    wrapState.originalRecord=api.record.bind(api);wrapState.originalForget=api.forget.bind(api);
    wrapState.originalRead=api.read.bind(api);
    api.read=function(field,part='manual'){
      const row=fallback.get(keyFor(identity(),field,part));
      return row&&!row.deleted?{field:row.field,part:row.part,value:row.value,atMs:row.atMs}:wrapState.originalRead(field,part);
    };
    const record=function(field,value,part='manual'){
      value=root.SAGSBusinessText?.draft(field,value)??value;
      const i=capture(),ok=wrapState.originalRecord(field,value,part);if(suppress)return ok;
      const local=wrapState.originalRead(field,part),entry=makeEntry(i,field,value,part,local,ok&&!local);
      if(!ok)fallback.set(entry.key,entry);else fallback.delete(entry.key);
      // Return the synchronous local result honestly; protection continues even on failure.
      if(i.account&&i.flightSessionId)void protect(entry);
      return ok;
    };record.__sagsV2=true;
    const forget=function(field,part='manual'){
      const i=capture(),before=api.read?.(field,part),out=wrapState.originalForget(field,part);if(suppress)return out;
      const entry=makeEntry(i,field,'',part,before,true);fallback.delete(entry.key);void idbPut(entry).then(saved=>scheduleCloud(entry,saved?8000:0));return out;
    };forget.__sagsV2=true;api.record=record;api.forget=forget;wrapped=true;return true;
  }
  function wake(delay=0,reconnected=false){
    reconnectPending=reconnectPending||reconnected;clearTimeout(wakeTimer);
    wakeTimer=setTimeout(async()=>{
      const reconnect=reconnectPending;reconnectPending=false;wakeTimer=0;
      installWrap();
      const context=capture();
      await restoreLocal();
      if(!active(context))return;
      if(navigator.onLine===false){notifyOfflineOnce();return}
      if(!reconnect){const key=scopeOf(context);if(lastWakeScope!==key){lastWakeScope=key;void pullCloud()}return}
      void pullCloud();
      try{
        // IDB reads are strict for user-visible results: an unreadable queue
        // must never be reported as a successful Firebase synchronization.
        const queued=await pendingFor(context.account,true);
        if(!active(context))return;
        if(!queued.length){notifyDraftState('connected');return}
        notifyDraftState('syncing',{queued:queued.length});
        await flushPending(true);
        if(!active(context)||navigator.onLine===false)return;
        const remaining=await pendingFor(context.account,true);
        if(!active(context))return;
        notifyDraftState(remaining.length?'failed':'synced',{queued:queued.length,pending:remaining.length});
      }catch(e){
        lastCloudError=S(e?.message||e);
        if(active(context))notifyDraftState('failed');
      }
    },delay);
  }
  function start(){
    installWrap();wake(700);
    root.addEventListener?.('offline',()=>{
      lastOfflineNoticeScope='';
      notifyOfflineOnce();
    },{passive:true});
    root.addEventListener?.('online',()=>{
      lastOfflineNoticeScope='';
      notifyDraftState('reconnecting');
      wake(40,true);
    },{passive:true});
    root.addEventListener?.('pageshow',()=>wake(180),{passive:true});
    ['sags:login','sags:logout','sags:rolechange','sags:profilechange','sags:personal-roster-updated','sags:flightchange'].forEach(name=>root.addEventListener?.(name,()=>{epoch++;wake(250)}));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake(80)},{passive:true});
    root.addEventListener?.('sags:logout',()=>{lastWakeScope='';clearTimeout(idleCloudTimer);stopClock()},{passive:true});
    root.addEventListener?.('pagehide',stopClock,{passive:true});
  }
  root.sagsDraftV2SyncNow=()=>wake(0,true);
  root.sagsDraftV2RestoreLocal=restoreLocal;root.sagsDraftV2Pull=pullCloud;root.sagsDraftV2Flush=flushPending;
  root.sagsDraftV2Status=()=>({build:'V2.1',wrapped,cloudCapable:!!(baseFor(identity())&&typeof root.sagsV470Ref==='function'),online:navigator.onLine!==false,...identity(),lastCloudSyncAtMs,lastPullAtMs,lastCloudError,cloudWrites,idbWrites,lastLocalBackupError,localBackupWrites,writing:chains.size,reading:pulls.size});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(typeof window!=='undefined'?window:globalThis);
