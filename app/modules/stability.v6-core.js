/* V6.1 STABILITY: local-only edit recovery and non-interruptive optional updates.
   No new Firebase reads/writes. Never claim a local Ramp draft is cloud-synced. */
(function(root){
  'use strict';
  if(root.__SAGS_V61_STABILITY__)return;
  root.__SAGS_V61_STABILITY__=true;
  const PREFIX='sagsV61Uncommitted:';
  const $=id=>document.getElementById(id);
  const text=x=>String(x??'');
  const failedDrafts=new Map();
  let lastVerifiedDraft=null;
  let lastManualCompare=null;
  let scanFailed=false,storageError=false, lastCore='', statusTimer=0, reloading=false, warnedStorage=false, statusRefreshTimer=0;
  function scope(){
    try{return sagsOwnedPrefix(PREFIX)+String(activeFlightSessionId||'')+':';}
    catch(_){return PREFIX+'NO_ACCOUNT:NO_FLIGHT:';}
  }
  function key(field,part='manual'){return scope()+encodeURIComponent(text(field))+':'+part;}
  function read(field,part='manual'){
    try{const x=JSON.parse(localStorage.getItem(key(field,part))||'null');
      return x&&x.field===field&&x.part===part&&typeof x.value==='string'?{...x,value:root.SAGSBusinessText?.draft(field,x.value)??x.value}:null;
    }catch(_){return null;}
  }
  function committedFields(){
    const fields=readFlightSessionEnvelope(activeFlightSessionId)?.state;
    return fields&&typeof fields==='object'&&!Array.isArray(fields)?fields:null;
  }
  function record(field,value,part='manual'){
    if(!field)return false;
    try{
      const k=key(field,part),v=root.SAGSBusinessText?.draft(field,text(value))??text(value);
      // Compare to the durable envelope, NOT mutable in-memory state: a failed
      // SAVE must never trick the recovery layer into deleting its only copy.
      // During continuous typing, a previous verified committed value cannot
      // equal a *new, different* keystroke. Skip repeated full-envelope JSON
      // parsing in that case. A stale comparison can only retain an extra
      // recovery draft; it must NEVER delete a potentially uncommitted one.
      // Identical value events and values matching the cached baseline always
      // re-read the durable envelope before any draft can be deleted.
      let matchesCommitted=false;
      if(part==='manual'){
        const prev=lastManualCompare;
        if(prev?.key===k&&prev.input!==v&&prev.committed!==v){
          lastManualCompare={key:k,input:v,committed:prev.committed};
        }else{
          const fields=committedFields();
          const committed=fields?text(fields[field]):null;
          lastManualCompare={key:k,input:v,committed};
          matchesCommitted=v===committed;
        }
      }
      if(matchesCommitted){localStorage.removeItem(k);failedDrafts.delete(k);storageError=failedDrafts.size>0;scheduleStatus();return true;}
      // Repeated input/change/snapshot events need no new write if the exact
      // bytes still exist now. A fresh read also catches another tab, deletion,
      // corruption and storage failures; never trust the in-memory memo alone.
      if(lastVerifiedDraft?.key===k&&lastVerifiedDraft.value===v&&localStorage.getItem(k)===lastVerifiedDraft.encoded){
        failedDrafts.delete(k);storageError=failedDrafts.size>0;scheduleStatus();return true;
      }
      const encoded=JSON.stringify({field,part,value:v,atMs:Date.now()});
      localStorage.setItem(k,encoded);
      if(localStorage.getItem(k)!==encoded)throw new Error('DRAFT_WRITE_VERIFY');
      lastVerifiedDraft=encoded.length<=65536?{key:k,value:v,encoded}:null;
      failedDrafts.delete(k);storageError=failedDrafts.size>0;scheduleStatus();return true;
    }catch(e){failedDrafts.set(key(field,part),{field,value:text(value),part,scope:scope()});storageError=true;status();if(!warnedStorage){warnedStorage=true;
      alert('Bộ nhớ trình duyệt không ghi được bản nháp. Hãy giữ màn hình này và báo quản trị; KHÔNG cập nhật hoặc xóa dữ liệu trình duyệt.');
    }root.SAGSSaveDiagnostics?.record('LOCAL_DRAFT_FAIL',e);console.warn('V6.1 draft write failed',e);return false;}
  }
  function forget(field,part='manual'){
    if(!field)return;try{localStorage.removeItem(key(field,part));failedDrafts.delete(key(field,part));storageError=failedDrafts.size>0;}catch(e){storageError=true;}
    status();
  }
  function pending(){
    const prefix=scope(),out=[],stale=[];let committedState;scanFailed=false;
    try{for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(k?.startsWith(prefix)){
        const x=JSON.parse(localStorage.getItem(k)||'null');
        if(!x?.field||typeof x.part!=='string'||typeof x.value!=='string'||key(x.field,x.part)!==k)throw Error('Bản nháp không hợp lệ');
        x.part=x.part||'manual';x.value=root.SAGSBusinessText?.draft(x.field,x.value)??x.value;
        // A manual recovery record that is already identical to committed state
        // is stale, not unfinished work. Prune it lazily so it cannot block UI.
        if((x.part||'manual')==='manual'){
          if(committedState===undefined)committedState=committedFields();
          if(committedState&&x.value===text(committedState[x.field])){stale.push(k);continue;}
        }
        out.push(x);
      }
    }
    for(const k of stale)localStorage.removeItem(k);
    }catch(e){scanFailed=storageError=true;console.warn('V6.1 pending draft read failed',e);}
    return out;
  }
  function verifyPending(items){
    const fresh=pending();
    if(scanFailed||failedDrafts.size)return false;
    try{
      for(const x of [...(items||[]),...fresh]){
        const part=x.part||'manual',r=read(x.field,part);
        if(!r||r.value!==(root.SAGSBusinessText?.draft(x.field,x.value)??x.value)||r.field!==x.field||r.part!==part)return false;
      }
      // A previous transient failure is not permanent. Clear it only after
      // the current durable envelope and all pending fields verify again.
      if(storageError){
        const saved=committedFields();
        if(!activeFlightSessionId||!saved||!sameSavedState(saved,state))return false;
        storageError=false;
      }
      return true;
    }catch(e){storageError=true;console.warn('V6.1 pending draft verify failed',e);return false;}
  }
  function currentManual(){
    try{return editing?.key&&$('entry')?.style.display!=='none'?editing:null;}catch(_){return null;}
  }
  function currentQuick(){try{return root.sagsQuickEntryStatus?.()||null;}catch(_){return null;}}
  function blockReason(){
    if($('sagsProvisionalEditor'))return 'Hãy lưu và đóng nháp tạm trước khi cập nhật.';
    if(photoBusy)return 'Đang xử lý ảnh. Hoàn tất lưu ảnh trước khi cập nhật.';
    if(root.sagsV622StorageBlocked||(storageError&&!verifyPending()))return 'Trình duyệt chưa lưu được bản nháp hoặc FINAL. Giữ nguyên màn hình để xử lý.';
    if(currentManual())return 'Bạn đang nhập một ô. Hãy bấm LƯU hoặc ĐÓNG ô đó trước khi cập nhật.';
    if(currentQuick())return 'Bạn đang nhập nhanh. Hãy hoàn tất hoặc đóng nhập nhanh trước khi cập nhật.';
    try{
      const layout=$('v368LayoutPanel'),guide=$('csgMgr');
      if(layout?.classList?.contains('show')||guide?.classList?.contains('open'))return 'Đang mở phần chỉnh sửa bố cục hoặc Sổ tay. Hãy lưu/đóng phần chỉnh sửa trước khi cập nhật.';
      for(const id of ['quickTimeModal','fs09QuickModal']){
        const el=$(id);if(el&&typeof getComputedStyle==='function'&&getComputedStyle(el).display!=='none')return 'Đang nhập dữ liệu trong bảng nhập nhanh. Hãy lưu/đóng bảng này trước khi cập nhật.';
      }
    }catch(_){}
    const items=pending();
    // Local recovery drafts survive a Service Worker/app update because the
    // update replaces cached code, not this origin's localStorage. Do not force
    // the operator to reopen/save every draft before updating; only block if
    // the stored recovery copy itself cannot be verified by immediate read-back.
    if(!verifyPending(items))return 'Không xác minh được bản nháp khôi phục trên máy. Giữ nguyên màn hình và thử lại.';
    try{if(typeof readOfflineQueue==='function'&&readOfflineQueue().length)return 'Vẫn còn thao tác chính thức chờ đồng bộ. Hãy đợi đồng bộ thành công.';}catch(_){return 'Chưa kiểm tra được hàng đợi đồng bộ.';}
    if(navigator.onLine===false)return 'Máy đang ngoại tuyến. Hãy thử lại khi có mạng.';
    return '';
  }
  function scheduleStatus(){
    // Trailing debounce: a fast typist must not rescan every draft while typing.
    if(statusRefreshTimer)clearTimeout(statusRefreshTimer);
    statusRefreshTimer=setTimeout(()=>{statusRefreshTimer=0;status();},350);
  }
  function networkStatus(){
    const badge=$('sagsV61DraftStatus');if(!badge||document.hidden||badge.hidden)return;
    const cloud=root.sagsDraftV2Status?.()||{},mail=root.sagsV478MailboxStats?.()||{};
    const mode=storageError||root.sagsV622StorageBlocked?'error':navigator.onLine===false?'offline':cloud.writing?'sync':assetJob||shiftBusy||mail.busy||cloud.reading||root.sagsFirebaseReadCoalescer?.active?.()?'online':'local';
    const labels={error:'LỖI LƯU',offline:'MẤT MẠNG',sync:'ĐỒNG BỘ',online:'ONLINE',local:'LOCAL'};
    if(badge.dataset.network!==mode)badge.dataset.network=mode;
    if(badge.dataset.networkLabel!==labels[mode])badge.dataset.networkLabel=labels[mode];
  }
  root.sagsRefreshNetworkBadge=networkStatus;
  function status(){
    const badge=$('sagsV61DraftStatus');if(!badge||document.hidden)return;
    const set=(key,value)=>{if(badge[key]!==value)badge[key]=value};
    const level=value=>{if(badge.dataset.level!==value)badge.dataset.level=value};
    let logged=false;try{logged=!!currentUserProfile?.username;}catch(_){}
    set('hidden',!logged);if(!logged)return;
    if(storageError||root.sagsV622StorageBlocked){set('textContent','⚠ Không lưu được nháp');level('error');networkStatus();return;}
    const manual=!!currentManual(),quick=!!currentQuick();
    const focus=document.activeElement;
    const quickTimeTyping=!!focus?.matches?.('input,textarea')&&!!focus.closest?.('#quickTimeModal,#fs09QuickModal');
    // The recovery record is verified on each input; scanning all localStorage
    // during focused typing adds contention without improving durability.
    // Once the editor closes, pending() runs again and prunes committed drafts.
    const p=manual||quick||quickTimeTyping?[]:pending();
    const cloud=root.sagsDraftV2Status?.()||{},cloudReady=cloud.cloudCapable===true,cloudVerified=cloud.cloudWrites>0&&cloud.lastCloudSyncAtMs>0&&!cloud.lastCloudError;
    set('textContent',p.length||manual||quick||quickTimeTyping?'📝 Nháp đang lưu trên thiết bị':'✓ Nháp lưu trên thiết bị');
    networkStatus();
    level(p.length||manual||quick||quickTimeTyping?'pending':'local');
    set('title',cloudVerified?'Bản nháp được lưu trên thiết bị. Firebase đã xác nhận một lần đồng bộ trước đó ('+new Date(cloud.lastCloudSyncAtMs).toLocaleTimeString('vi-VN')+'); dữ liệu mới có thể vẫn đang chờ.':cloudReady?'Nháp đang được bảo vệ trên thiết bị; Firebase đồng bộ sau khi ngừng nhập, khi kết nối lại hoặc khi bấm trạng thái nháp. Chưa xác nhận đã lưu trên máy chủ.':'Bản nháp đang được lưu trên thiết bị này. Chưa xác nhận lưu lên Firebase.');
  }
  let assetJob=null,assetReady=null;
  async function prepareAssets(group){
    group=Array.isArray(group)?[...new Set(group.map(v=>String(v||'').toLowerCase()))].sort():String(group||'').toLowerCase();const build=document.querySelector('meta[name="sags-release-build"]')?.content;
    let controller=navigator.serviceWorker?.controller;
    if(!controller){try{controller=(await navigator.serviceWorker?.getRegistration?.('./'))?.active}catch(_){}}
    if(!controller||!build||!group||typeof MessageChannel!=='function')return {ok:false,error:'Bản offline đang chuẩn bị. Có thể tiếp tục sử dụng online; tải lại offline sau khi cập nhật.'};
    const key=build+'|'+group;
    if(assetJob?.key===key)return assetJob.promise;
    const promise=new Promise(resolve=>{const channel=new MessageChannel();let timer;const finish=r=>{clearTimeout(timer);channel.port1.close();if(r?.ok&&r.build===build)assetReady={key,...r};resolve(r?.build===build?r:{ok:false,error:r?.error||'Chưa xác nhận đúng phiên bản tài nguyên.'})};
      channel.port1.onmessage=e=>finish(e.data);timer=setTimeout(()=>finish({ok:false,error:'Quá thời gian tải tài nguyên.'}),Array.isArray(group)?180000:60000);
      try{controller.postMessage({type:'SAGS_PREPARE_FLIGHT_ASSETS',group},[channel.port2])}catch(_){finish({ok:false})}
    });
    assetJob={key,promise};void promise.finally(()=>{if(assetJob?.promise===promise)assetJob=null});return promise;
  }
  root.sagsPrepareFlightAssets=prepareAssets;
  const offlineOwner=()=>String(root.__sagsGetSession?.()?.profile?.username||root.currentUserProfile?.username||'').trim().toUpperCase();
  const offlineUid=()=>String(root.firebase?.auth?.()?.currentUser?.uid||'');
  const offlineBuild=()=>document.querySelector('meta[name="sags-release-build"]')?.content||'';
  const offlineKey=d=>sagsOwnedKey('sagsOfflinePreparedV146:'+d);
  const offlineForm=v=>{const g=String(v||'').toLowerCase();return g==='fsags423'?'fsags':g};
  const offlineSupported=new Set(['fsags','fsags421','fsags551']);
  function offlineMailbox(d){
    try{const u=offlineOwner(),safe=v=>String(v).replace(/[.#$\[\]\/]/g,'_'),x=JSON.parse(localStorage.getItem('sags:mail-day:v478:'+safe(u)+':'+safe(d))||'null');
      return x?.user===u&&x.date===d&&typeof x.generation==='string'&&x.generation&&Number.isFinite(x.atMs)&&x.items?x:null
    }catch(_){return null}
  }
  function offlinePack(d){
    try{
      const p=JSON.parse(localStorage.getItem(offlineKey(d))||'null'),now=Date.now();
      if(!p||!p.mailGeneration||p.mailGeneration!==offlineMailbox(d)?.generation||!offlineUid()||p.uid!==offlineUid()||p.owner!==offlineOwner()||p.date!==d||p.build!==offlineBuild()||!Number.isFinite(p.at)||!Number.isFinite(p.until)||now<p.at||now>=p.until||!p.items)return null;
      return p;
    }catch(_){return null}
  }
  function localOfflineMeta(item,date){
    const owner=offlineOwner(),group=offlineForm(item.formGroup),aid=String(item.assignmentId||''),fid=String(item.flightId||'');
    if(!owner||!aid||!fid||!offlineSupported.has(group)||String(item.targetUser||item.user||'').trim().toUpperCase()!==owner||item.active===false||item.duplicateInactive===true||String(item.opDate)!==date)return null;
    const list=readFlightSessionList(true);
    if(!Array.isArray(list))return null;
    const found=list.filter(m=>m.rosterAutoReceived===true&&String(m.rosterAssignmentId)===aid&&String(m.rosterFlightId)===fid&&String(m.rosterOpDate)===date&&String(m.rosterOwner||'').trim().toUpperCase()===owner&&offlineForm(m.initialGroup)===group);
    if(found.length!==1)return null;
    const meta=found[0],raw=JSON.parse(localStorage.getItem(flightSessionStorageKey(meta.id))||'null'),env=readFlightSessionEnvelope(meta.id);
    if(!raw?.state||typeof raw.state!=='object'||Array.isArray(raw.state)||!env?.state||typeof env.state!=='object'||Array.isArray(env.state)||String(raw.rosterAssignmentId)!==aid||String(env.rosterAssignmentId)!==aid||offlineForm(raw.mainForm)!==group||offlineForm(env.mainForm)!==group)return null;
    return meta;
  }
  function offlineEntry(item,date){
    try{
      const p=offlinePack(date),e=p?.items?.[item.assignmentId];
      if(!e||e.fid!==String(item.flightId)||e.group!==offlineForm(item.formGroup)||e.reassigned!==Number(item.reassignedAtMs||0))return null;
      if(e.provisional)return provisionalEligible(item,date)&&!hasRosterSession(item)?e:null;
      const m=localOfflineMeta(item,date);return m&&e.id===m.id?e:null;
    }catch(_){return null}
  }
  function claimedForOffline(st,owner){
    const status=String(st?.taskStatusV333||st?.taskStatus||st?.workPartStatus||st?.claimStatus||'').toUpperCase().replace(/[ -]+/g,'_');
    const claimant=String(st?.claimedBy||'').trim().toUpperCase(),claimed=Number(st?.claimedAtMs||0),reassigned=Number(st?.reassignedAtMs||0);
    return ['CLAIMED','IN_PROGRESS','ACTIVE','WORKING'].includes(status)&&claimant===owner&&claimed>0&&claimed>reassigned&&!st.flightCloseoutV6445&&!st.skippedNoEform&&!st.autoSkippedByNextUser;
  }
  // A provisional draft is NOT a flight session. It has no rosterAssignmentId
  // in the session registry, no claim, no cloud recovery or automatic publish.
  const provisionalPrefix=()=>sagsOwnedKey('sagsProvisionalV147:'+encodeURIComponent(offlineUid())+':');
  const provisionalIdentity=(item,date)=>JSON.stringify([offlineUid(),offlineOwner(),date,String(item.assignmentId),String(item.flightId),offlineForm(item.formGroup),Number(item.reassignedAtMs||0)]);
  const provisionalKey=(item,date)=>provisionalPrefix()+encodeURIComponent(provisionalIdentity(item,date));
  function provisionalEligible(item,date){
    return !!offlineUid()&&!!offlineOwner()&&!!item.assignmentId&&!!item.flightId&&String(item.targetUser||item.user||'').trim().toUpperCase()===offlineOwner()&&String(item.opDate)===date&&item.active!==false&&item.duplicateInactive!==true&&offlineSupported.has(offlineForm(item.formGroup));
  }
  function hasRosterSession(item){
    const list=readFlightSessionList(true);
    // A missing or unreadable list is never evidence of an absent session.
    return !Array.isArray(list)||list.some(m=>String(m.rosterAssignmentId)===String(item.assignmentId));
  }
  function unclaimedForOffline(st,owner){
    if(st===null||st===undefined)return true;
    if(!st||typeof st!=='object'||Array.isArray(st))return false;
    const status=String(st.taskStatusV333||st.taskStatus||st.workPartStatus||st.claimStatus||'').toUpperCase();
    return ['UNCLAIMED','READY'].includes(status)&&!st.claimedBy&&!st.claimedAtMs&&!st.coClaimedBy&&!st.flightCloseoutV6445&&!st.skippedNoEform&&!st.autoSkippedByNextUser&&!st.envelope&&(!st.ownerUser||String(st.ownerUser).toUpperCase()===owner);
  }
  function provisionalFields(group){
    const pages=({fsags:[1,2],fsags421:[6,7],fsags551:[9,10]})[group]||[];
    return (typeof fields==='undefined'?[]:fields).filter(f=>pages.includes(Number(f.page))&&/^[A-Za-z][A-Za-z0-9_]*$/.test(f.key)&&['text','number','timeNow','dateAuto'].includes(f.type)&&!/(TOTAL|sig|signature|name|fullname)/i.test(f.key)&&(!f.filter||['number','time','date','upper7'].includes(f.filter)));
  }
  function readProvisional(item,date){
    const raw=localStorage.getItem(provisionalKey(item,date));
    if(raw===null)return {identity:provisionalIdentity(item,date),values:{},label:String(item.flightName||item.flightRaw||item.flightId),group:offlineForm(item.formGroup),date};
    const r=JSON.parse(raw);
    if(r?.identity!==provisionalIdentity(item,date)||!r.values||typeof r.values!=='object'||Array.isArray(r.values))throw Error('Nháp tạm không hợp lệ; giữ nguyên bản lưu.');
    return r;
  }
  function listProvisional(){
    const uid=offlineUid(),owner=offlineOwner(),prefix=provisionalPrefix(),rows=[];
    if(!uid||!owner)return rows;
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;
      try{
        const id=JSON.parse(decodeURIComponent(k.slice(prefix.length))),r=JSON.parse(localStorage.getItem(k));
        if(!Array.isArray(id)||id.length!==7||id[0]!==uid||id[1]!==owner||r?.identity!==JSON.stringify(id)||r.date!==id[2]||r.group!==id[5]||!r.values||typeof r.values!=='object'||Array.isArray(r.values))continue;
        rows.push({identity:id,label:String(r.label||id[4]),date:id[2],group:id[5],values:Object.fromEntries(Object.entries(r.values).filter(([k,v])=>typeof v==='string'))});
      }catch(e){console.warn('Không đọc được một nháp tạm; giữ nguyên bản lưu.')}
    }
    return rows.sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.label.localeCompare(b.label));
  }
  root.sagsReviewProvisional=()=>{
    const owner=offlineOwner(),uid=offlineUid(),rows=listProvisional();
    if(!rows.length)return alert('Không có nháp tạm đọc được của tài khoản này trên máy.');
    const picked=prompt('NHÁP TẠM ĐÃ LƯU (kể cả chuyến đã đổi phân công)\n'+rows.map((r,i)=>(i+1)+'. '+r.date+' · '+r.label+' · '+r.group+' · '+Object.values(r.values).filter(v=>v.trim()).length+' ô').join('\n')+'\nNhập số thứ tự để xem:','');
    if(picked===null||owner!==offlineOwner()||uid!==offlineUid())return;
    const r=rows[Number(picked)-1];if(!r)return alert('Số thứ tự không hợp lệ.');
    const labels=new Map(provisionalFields(r.group).map(f=>[f.key,f.label||f.key]));
    const content=[r.date+' · '+r.label+' · '+r.group,'NHÁP TẠM — KHÔNG PHẢI HỒ SƠ ĐÃ NHẬN',...Object.entries(r.values).filter(([,v])=>v.trim()).map(([k,v])=>(labels.get(k)||k)+' ['+k+']: '+v)].join('\n');
    // Native prompt permits review/copy without creating a persistent overlay
    // that could outlive a logout. No writes, no import, no deletion here.
    prompt('Xem / sao chép nháp tạm. Không ghi đè hồ sơ chính thức.',content);
  };
  function saveProvisional(item,date,record,expected){
    if(record.identity!==provisionalIdentity(item,date)||!offlineEntry(item,date)?.provisional)throw Error('Quyền làm nháp đã thay đổi.');
    const k=provisionalKey(item,date),raw=localStorage.getItem(k);
    if(raw!==expected)throw Error('Nháp đã thay đổi ở cửa sổ khác.');
    const value=JSON.stringify(record);
    localStorage.setItem(k,value);
    if(localStorage.getItem(k)!==value)throw Error('Chưa xác minh được nháp tạm.');
    return value;
  }
  function openProvisional(item,date){
    if(!offlineEntry(item,date)?.provisional)throw Error('Nháp tạm chưa đủ điều kiện.');
    if($('sagsProvisionalEditor'))throw Error('Đóng nháp tạm đang mở trước.');
    const list=provisionalFields(offlineForm(item.formGroup));if(!list.length)throw Error('Chưa có danh mục ô nhập.');
    const record=readProvisional(item,date),k=provisionalKey(item,date);let expected=localStorage.getItem(k),dirty=false;
    const panel=document.createElement('div');panel.id='sagsProvisionalEditor';
    panel.style.cssText='position:fixed;inset:0;z-index:2147483645;background:#fff;color:#18354b;padding:16px;overflow:auto;font:14px system-ui;box-sizing:border-box';
    const heading=document.createElement('h3');heading.textContent='NHÁP TẠM – CHƯA NHẬN · '+record.label;panel.appendChild(heading);
    const note=document.createElement('p');note.textContent='Chỉ lưu chữ, số, giờ trên máy. Không phải báo cáo đã nhận. Chữ ký, ảnh, dấu tích và BBBT thực hiện sau khi nhận chính thức.';panel.appendChild(note);
    const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Nháp riêng trên thiết bị';panel.appendChild(status);
    const save=()=>{try{expected=saveProvisional(item,date,record,expected);dirty=false;status.textContent='Đã lưu và xác minh nháp tạm';return true}catch(e){dirty=true;status.textContent='CHƯA LƯU: '+String(e.message||e);return false}};
    const close=document.createElement('button');close.textContent='LƯU & ĐÓNG';close.onclick=()=>{if(!dirty||save())panel.remove()};panel.appendChild(close);
    for(const f of list){
      const label=document.createElement('label');label.style.cssText='display:block;margin:10px 0';label.textContent='Trang '+f.page+' · '+(f.label||f.key)+' ';
      const input=document.createElement('input');input.style.cssText='display:block;width:100%;box-sizing:border-box;min-height:40px;font-size:16px';input.type='text';input.maxLength=500;input.inputMode=f.filter==='time'||f.filter==='number'?'numeric':'text';input.value=String(record.values[f.key]??'');
      input.oninput=()=>{record.values[f.key]=input.value;dirty=true;save()};label.appendChild(input);panel.appendChild(label);
    }
    document.body.appendChild(panel);return true;
  }
  // Strict subset: do not import dates, checkboxes, signatures, or derived
  // values. Values outside canonical formats remain in the separate draft.
  function provisionalMergePlan(record,group,saved){
    const known=new Map(provisionalFields(group).map(f=>[f.key,f])),changes={},conflicts=[];
    for(const [k,v] of Object.entries(record.values)){
      if(typeof v!=='string'||!v.trim())continue;
      const f=known.get(k),value=(root.SAGSBusinessText?.draft(k,v)??v).trim();
      if(!f||f.type==='dateAuto'||f.filter==='date'||value.length>500||
        (f.filter==='number'||f.type==='number')&&!/^(?:\d+|N\/A)$/.test(value)||
        (f.filter==='time'||f.type==='timeNow')&&!/^(?:(?:[01]\d|2[0-3]):[0-5]\d|N\/A)$/.test(value)||
        f.filter==='upper7'&&!/^[A-Z0-9]{1,7}$/.test(value)){conflicts.push(k);continue}
      if(saved[k]!==undefined&&saved[k]!==null&&saved[k]!==''&&String(saved[k])!==value){conflicts.push(k);continue}
      if(String(saved[k]??'')!==value)changes[k]=value;
    }
    // Validate the proposed final state using existing time-pair rules, not
    // a new business policy. Remove invalid proposed values only.
    if(typeof v22TimeRuleForKey==='function'&&typeof v26IsEqualOrLater==='function'){
      for(const k of Object.keys(changes)){
        const rule=v22TimeRuleForKey(k);if(!rule)continue;
        const final={...saved,...changes},a=String(final[rule.early]??''),b=String(final[rule.late]??'');
        if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(b)||v26IsEqualOrLater(a,b))continue;
        for(const field of [rule.early,rule.late])if(Object.prototype.hasOwnProperty.call(changes,field)){delete changes[field];if(!conflicts.includes(field))conflicts.push(field)}
      }
    }
    return {changes,conflicts};
  }
  // Called only after the ordinary online claim/open flow. Require a fresh
  // owned claim and the exact active durable session, then explicit approval.
  // Never erase the provisional source, even after a successful merge.
  root.sagsOfferProvisionalMerge=async(item,date)=>{
    if(navigator.onLine===false||!provisionalEligible(item,date)||localStorage.getItem(provisionalKey(item,date))===null)return false;
    const record=readProvisional(item,date),owner=offlineOwner(),uid=offlineUid(),meta=localOfflineMeta(item,date);
    if(!meta||root.currentFlightSessionMeta?.()?.id!==meta.id)return false;
    const bounded=async job=>{let timer;try{return await Promise.race([job,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Chưa đối chiếu được nháp với máy chủ. Nháp tạm được giữ.')),8000)})])}finally{clearTimeout(timer)}};
    const verify=async()=>{
      if(navigator.onLine===false)return false;
      const connected=(await bounded(root.firebase.database().ref('.info/connected').once('value'))).val();
      if(connected!==true)return false;
      const safe=v=>String(v).replace(/[.#$\[\]\/]/g,'_');
      const mail=(await bounded(root.sagsV470Ref('roster_mail/'+safe(owner)+'/items').orderByChild('opDate').equalTo(date).once('value'))).val()||{};
      const rows=Object.values(mail).filter(x=>String(x?.assignmentId)===String(item.assignmentId));
      if(rows.length!==1||!provisionalEligible(rows[0],date)||provisionalIdentity(rows[0],date)!==record.identity||root.sagsAirlineFormPolicy?.allowed(rows[0],rows[0].formGroup)!==true)return false;
      const st=(await bounded(root.sagsV470Ref('roster_sessions/'+safe(item.assignmentId)).once('value'))).val();
      return claimedForOffline(st,owner)&&Number(st.claimedAtMs)>Number(item.reassignedAtMs||0)&&(await bounded(root.firebase.database().ref('.info/connected').once('value'))).val()===true;
    };
    if(!await verify())return false;
    const same=()=>navigator.onLine!==false&&owner===offlineOwner()&&uid===offlineUid()&&root.currentFlightSessionMeta?.()?.id===meta.id&&localOfflineMeta(item,date)?.id===meta.id;
    if(!same())return false;
    if(typeof editing!=='undefined'&&editing||typeof signing!=='undefined'&&signing||!root.sagsV61Draft?.verifyPending?.())throw Error('Đóng ô nhập và xác minh nháp trước khi chuyển dữ liệu.');
    const saved=readFlightSessionEnvelope(meta.id).state;
    if(!sameSavedState(saved,state))throw Error('Hồ sơ đang có nội dung chưa xác minh.');
    const {changes,conflicts}=provisionalMergePlan(record,offlineForm(item.formGroup),saved),keys=Object.keys(changes);
    if(!keys.length){if(conflicts.length)alert('Nháp tạm còn '+conflicts.length+' ô khác dữ liệu chính thức. Không ghi đè; bản nháp được giữ.');return false}
    if(!confirm('Chuyển '+keys.length+' ô nháp vào các ô trống của hồ sơ đã nhận? '+conflicts.length+' ô không hợp lệ hoặc xung đột sẽ được giữ riêng.'))return false;
    if(!await verify()||!same()||!sameSavedState(saved,state)||!sameSavedState(saved,readFlightSessionEnvelope(meta.id).state)||!sameSavedState(record,readProvisional(item,date)))throw Error('Hồ sơ hoặc phân công đã thay đổi. Nháp tạm vẫn được giữ.');
    const previous={...state};
    Object.assign(state,changes);
    try{
      if(typeof updateBagTotals==='function')updateBagTotals();
      if(persist()===false||!sameSavedState(state,readFlightSessionEnvelope(meta.id).state))throw Error('Chưa xác minh lưu dữ liệu chuyển vào.');
    }catch(e){
      // Keep both durable copies; never rollback a possibly committed write.
      const durable=readFlightSessionEnvelope(meta.id)?.state;
      if(sameSavedState(durable,previous)){for(const k of Object.keys(state))delete state[k];Object.assign(state,previous)}
      throw e;
    }
    if(typeof draw==='function')draw();
    alert('Đã chuyển '+keys.length+' ô. Nháp tạm vẫn được giữ trên máy.');
    return true;
  };
  async function prepareOfflineClaims(date,rows,assets){
    const owner=offlineOwner(),uid=offlineUid(),build=offlineBuild(),mail=offlineMailbox(date);
    const same=()=>owner&&uid&&build&&mail&&mail.generation===offlineMailbox(date)?.generation&&owner===offlineOwner()&&uid===offlineUid()&&build===offlineBuild()&&navigator.onLine!==false;
    if(!same()||!assets?.ok||assets.build!==build||!navigator.serviceWorker?.controller)throw Error('Chưa xác minh đủ phiên bản offline trên máy.');
    const radio=await root.SAGSRosterOpenGuard.requireRadio();
    if(!same()||radio.uid!==uid)throw Error('Tài khoản đã thay đổi.');
    const [day,shift]=String(radio.currentShift||'').split('/');
    const until=Date.parse(day+'T'+(shift==='AM'?'19:01:00':'08:30:00')+'+07:00')+(shift==='PM'?86400000:0);
    if(!['AM','PM'].includes(shift)||!Number.isFinite(until)||until<=Date.now())throw Error('Chưa xác minh ca bộ đàm.');
    // RTDB connectivity is required for preparing a permit; a mailbox alone
    // never authorizes a claim. Timeouts only cancel reads, never writes.
    const bounded=async job=>{let t;try{return await Promise.race([job,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('Máy chủ chưa phản hồi.')),12000)})])}finally{clearTimeout(t)}};
    const connected=()=>bounded(root.firebase.database().ref('.info/connected').once('value')).then(s=>s.val()===true);
    if(!await connected())throw Error('Chưa kết nối Firebase.');
    const items=Object.create(null);
    for(const row of rows){
      if(!same())throw Error('Đã đổi tài khoản hoặc mất mạng.');
      try{
        if(!provisionalEligible(row,date))continue;
        const meta=localOfflineMeta(row,date),group=offlineForm(row.formGroup);
        if(!assets.groups?.some(g=>offlineForm(g)===group))continue;
        const st=(await bounded(root.sagsV470Ref('roster_sessions/'+String(row.assignmentId).replace(/[.#$\[\]\/]/g,'_')).once('value'))).val();
        if(!same())continue;
        const entry={fid:String(row.flightId),group,reassigned:Number(row.reassignedAtMs||0)};
        if(meta&&claimedForOffline(st,owner)&&Number(st.claimedAtMs)>entry.reassigned)items[row.assignmentId]={...entry,id:meta.id,claimedAtMs:Number(st.claimedAtMs)};
        else if(!hasRosterSession(row)&&unclaimedForOffline(st,owner))items[row.assignmentId]={...entry,provisional:true};
      }catch(e){console.warn('Offline claim check',e?.message||e)}
    }
    if(!same()||!await connected()||!same()||Date.now()>=until)throw Error('Chưa xác minh kết nối hoặc ca đã thay đổi.');
    const pack={owner,uid,build,date,mailGeneration:mail.generation,at:Date.now(),until,items},encoded=JSON.stringify(pack),key=offlineKey(date);
    localStorage.setItem(key,encoded);
    if(localStorage.getItem(key)!==encoded)throw Error('Chưa lưu được danh sách sẵn sàng offline.');
    return Object.keys(items).length;
  }
  root.sagsOfflineClaimState=(item,date)=>offlineEntry(item,date)?.id?{...item,claimStatus:'CLAIMED',workPartStatus:'IN_PROGRESS',taskStatusV333:'IN_PROGRESS',claimedBy:offlineOwner()}:null;
  root.sagsOfflineCard=(g,date,esc,label,formLabel)=>{
    const x=g.primary,buttons=g.items.map(item=>{
      const ready=offlineEntry(item,date),title=ready?.provisional?'NHÁP TẠM – CHƯA NHẬN':ready?'MỞ NHÁP OFFLINE':'CẦN MẠNG';
      return '<button type="button" class="v1199TaskBtn" data-task-aid="'+esc(item.assignmentId)+'" data-task-fid="'+esc(item.flightId)+'" data-task-date="'+esc(date)+'" data-task-completed="0" '+(ready?'':'disabled')+'>'+title+' · '+esc(formLabel(item))+'</button>';
    }).join('');
    return '<article class="v1199Card"><div class="v1199Title">'+esc(label(x))+'</div><div class="v1199Meta">Ngoại tuyến · nháp tạm hoặc hồ sơ đã nhận</div><div class="v1199Tasks">'+buttons+'</div></article>';
  };
  root.sagsOfflineOpen=async(aid,fid,date)=>{
    if(navigator.onLine!==false)throw Error('Đã có mạng; mở chuyến theo quy trình bình thường.');
    const man=await root.sagsV478ManifestForWorker(date),item=Object.values(man.items||{}).find(x=>String(x.assignmentId)===String(aid)&&String(x.flightId)===String(fid));
    const e=item&&offlineEntry(item,date);
    if(!e||!navigator.serviceWorker?.controller)throw Error('Chuyến chưa đủ điều kiện làm offline; kết nối mạng và tải đầu ca lại.');
    if(navigator.onLine!==false||!offlineEntry(item,date))throw Error('Trạng thái đã thay đổi; mở lại chuyến.');
    if(e.provisional)return openProvisional(item,date);
    // Only open the existing local session. The canonical switch still verifies
    // the current draft; do not claim, hydrate, reset or reopen server status.
    await root.sagsIndexedDbFlightStoreV1?.guardOpen(e.id);
    if(navigator.onLine!==false||offlineEntry(item,date)?.id!==e.id)throw Error('Trạng thái đã thay đổi; mở lại chuyến.');
    if(root.switchFlightSession(e.id)===false||root.currentFlightSessionMeta?.()?.id!==e.id)throw Error('Chưa mở được hồ sơ; giữ nguyên bản nháp.');
    root.sagsFlightDossierClose?.();root.flightWorkspaceClose?.();
    return true;
  };
  let shiftBusy=false;
  root.sagsPrepareShiftOffline=async d=>{
    if(shiftBusy)return;if(navigator.onLine===false)return alert('Cần mạng để tải phân chuyến đầu ca.');
    const user=()=>String(root.__sagsGetSession?.()?.profile?.username||root.currentUserProfile?.username||'').trim().toUpperCase();
    const owner=user(),same=()=>!!owner&&user()===owner;
    const current=()=>same()&&document.getElementById('fwcModal')?.classList.contains('show')&&document.getElementById('fwcDate')?.value===d;
    const status=text=>{if(current()){const e=$('fwcStatus');if(e)e.textContent=text}};
    const busy=on=>{if(current()){const btn=$('v477Refresh');if(btn){btn.disabled=on;btn.textContent=on?'ĐANG TẢI CHUYẾN…':'TẢI / CẬP NHẬT CHUYẾN'}}};
    shiftBusy=true;busy(true);status('Đang tải danh sách phân chuyến…');
    try{
      const man=await root.sagsV478ManifestForWorker(d,true);
      if(!same())return;if(man.fromDeviceCache)throw Error('Chưa lấy được roster mới; đang giữ bản đã lưu.');
      const rows=Object.values(man.items),groups=[...new Set(rows.map(x=>root.sagsAirlineFormPolicy?.canon(x.formGroup)||String(x.formGroup||'').toLowerCase()).filter(x=>x&&!['final','unit_task'].includes(x)))];
      if(current()){await root.__SAGS_DAILY_ROSTER_FINAL_V1199?.renderPersonal?.(d,false,true);busy(true)}
      if(!same())return;
      if(!groups.length){status(rows.length+' phân công · không có nhóm biểu mẫu cần tải.');return}
      status(rows.length+' phân công đã lưu trên máy · đang chuẩn bị tài nguyên…');
      const result=await prepareAssets(groups);
      if(!same())return;
      let ready=0;
      if(result?.ok){status('Đang xác minh hồ sơ đã nhận và bộ đàm…');ready=await prepareOfflineClaims(d,rows,result)}
      const msg=result?.ok?'Đã tải '+rows.length+' phân công · '+ready+'/'+rows.length+' đủ điều kiện mở nháp offline · '+result.ready+'/'+result.total+' tài nguyên. Nháp tạm chưa nhận chỉ lưu chữ, số, giờ; nhận chính thức cần mạng.':'Đã tải '+rows.length+' phân công · chưa đủ tài nguyên: '+(result?.error||result?.failed?.join(', ')||'hãy tải lại.');
      status(msg+(result?.ok&&!navigator.serviceWorker?.controller?' · Mở lại ứng dụng khi thuận tiện để kích hoạt chế độ offline.':''));
    }catch(e){status('Chưa hoàn tất tải / cập nhật chuyến: '+String(e?.message||e)+'. Dữ liệu nhập trước đó được giữ nguyên.')}finally{shiftBusy=false;busy(false)}
  };
  function showPending(){
    const g=String(typeof activeFormGroup==='undefined'?'':activeFormGroup),cloud=root.sagsDraftV2Status?.()||{},mail=root.sagsV478MailboxStats?.()||{};
    const ready=assetReady?.ok&&assetReady.groups?.includes(g),p=pending();
    const date=v=>v?new Date(v).toLocaleString('vi-VN'):'Chưa ghi nhận';
    const detail=['TRẠNG THÁI DỮ LIỆU', 'Chế độ: '+($('sagsV61DraftStatus')?.dataset.networkLabel||'—'),'Internet (trình duyệt): '+(navigator.onLine===false?'Mất mạng':'Có mạng; chưa xác nhận máy chủ'),'Phân công đã tải: '+(mail.loaded||mail.local?mail.items:'Chưa tải')+(mail.date?' · '+mail.date:''),'Tài nguyên lần kiểm tra gần nhất: '+(assetReady?.ok?assetReady.ready+'/'+assetReady.total+(ready?' · đúng nhóm hiện tại':' · nhóm '+assetReady.group):'Chưa xác nhận'),'Nháp chưa chốt trên máy: '+p.length,'Lỗi lưu cục bộ: '+(storageError||cloud.lastLocalBackupError?'Có':'Chưa phát hiện'),'Lần ghi nháp Firebase thành công: '+date(cloud.lastCloudSyncAtMs),'Lần đọc nháp Firebase: '+date(cloud.lastPullAtMs),cloud.lastCloudError?'Lỗi đồng bộ: '+cloud.lastCloudError:'','LOCAL chỉ phản ánh các tác vụ được theo dõi, không phải ngắt mạng hoàn toàn.'].filter(Boolean).join('\n');
    if(!confirm(detail+'\n\nOK = ĐỒNG BỘ NGAY · Hủy = đóng'))return;
    if(navigator.onLine===false)return alert('Đang mất mạng. Giữ nguyên dữ liệu trên máy.');
    root.sagsDraftV2SyncNow?.();if(g)void prepareAssets(g);networkStatus();
  }
  function ensureUi(){
    if($('sagsV61DraftStatus'))return;
    const st=document.createElement('style');st.id='sagsV61Style';st.textContent=`
      #sagsV61DraftStatus{position:fixed;right:max(6px,env(safe-area-inset-right));top:calc(70px + env(safe-area-inset-top));bottom:auto;z-index:14910;max-width:112px;min-height:32px;border:1px solid #9bc8e3;background:#dbeafe;color:#164e77;border-radius:7px;padding:3px 7px;font:800 11px/1.1 Arial;box-shadow:none;white-space:nowrap;text-align:center}body.v157-home #sagsV61DraftStatus{top:calc(70px + env(safe-area-inset-top))}
      body.v163-operational:not(.v157-home) #sagsFormTabRow>#sagsV61DraftStatus{position:static!important;inset:auto!important;flex:0 0 auto;max-width:112px;min-height:32px;margin:0 0 0 auto;box-sizing:border-box}
      @media print{#sagsV61DraftStatus{display:none!important}}#sagsV61DraftStatus[data-network="online"]{background:#dcfce7;color:#166534}#sagsV61DraftStatus[data-network="sync"]{background:#fff7e6;color:#92400e}#sagsV61DraftStatus[data-network="offline"]{background:#fee2e2;color:#991b1b}
      #sagsV61DraftStatus[data-level="pending"]{border-style:dashed} #sagsV61DraftStatus[data-network-label]{font-size:0} #sagsV61DraftStatus[data-network-label]::before{content:attr(data-network-label);font:800 11px/1.1 Arial}
      #sagsV61DraftStatus[data-level="error"]{border-color:#ef4444;background:#fef2f2;color:#991b1b}
      #sagsV61DraftStatus[hidden]{display:none!important}
      #sagsV61Restore{display:none;border:1px solid #93c5fd;background:#eff6ff;color:#1e40af;border-radius:8px;padding:8px;margin:8px 0;font:700 12px Arial}
      #sagsV61Restore button{margin-left:7px;min-height:32px;border:1px solid #3b82f6;background:#fff;border-radius:7px;color:#1d4ed8;font:800 12px Arial}
      @media(max-width:430px){#sagsV61DraftStatus{padding:3px 5px}}
    `;document.head.appendChild(st);
    const badge=document.createElement('button');badge.type='button';badge.id='sagsV61DraftStatus';badge.hidden=true;
    badge.addEventListener('click',showPending);($('sagsFormTabRow')||document.body).appendChild(badge);
    const textarea=$('entryText');if(textarea){
      const box=document.createElement('div');box.id='sagsV61Restore';box.setAttribute('role','status');
      box.innerHTML='<span>Có nội dung nhập dở đã lưu trên máy.</span> <button type="button" id="sagsV61RestoreYes">Khôi phục</button> <button type="button" id="sagsV61RestoreNo">Bỏ nháp</button>';
      textarea.insertAdjacentElement('afterend',box);
      $('sagsV61RestoreYes').addEventListener('click',()=>{
        const f=currentManual(),r=f&&read(f.key);if(!r)return;
        textarea.value=r.value;root.sagsV622EntryDraftRestored?.(r.value);
        box.style.display='none';textarea.focus();
      });
      $('sagsV61RestoreNo').addEventListener('click',()=>{const f=currentManual();if(f)root.sagsV61Draft.forget(f.key);box.style.display='none';textarea.focus();});
      textarea.addEventListener('focusin',()=>{
        const f=currentManual();if(!f)return;
        const r=read(f.key),committed=text(readFlightSessionEnvelope(activeFlightSessionId)?.state?.[f.key]);
        if(r&&r.value===committed){root.sagsV61Draft.forget(f.key);box.style.display='none';return;}
        if(r&&textarea.value===committed){
          textarea.value=r.value;root.sagsV622EntryDraftRestored?.(r.value);
          try{textarea.setSelectionRange(r.value.length,r.value.length);}catch(_e){}
          box.style.display='none';status();return;
        }
        // Different unsaved text is already in the editor: never overwrite it.
        box.style.display=r&&r.value!==textarea.value?'block':'none';
      });
      for(const event of ['input','change','compositionend'])textarea.addEventListener(event,()=>{const f=currentManual();if(f)root.sagsV61Draft.record(f.key,textarea.value);});
    }
    status();
  }
  function saveManualNow(){const f=currentManual(),v=$('entryText')?.value;if(f&&typeof v==='string')root.sagsV61Draft.record(f.key,v);}
  function snapshotAllEditors(){
    saveManualNow();
    try{root.sagsQuickEntrySnapshot?.();}catch(e){console.warn('Quick entry snapshot failed',e);}
    try{root.SAGSFS09DraftSnapshot?.();}catch(e){console.warn('PVHK draft snapshot failed',e);}
    try{root.SAGSMobileDraftRecovery?.snapshotVisibleDirty();}catch(e){console.warn('Mobile draft snapshot failed',e);}
    persistChangedCore();
  }
  // Compare JSON-compatible data structurally without copying large base64
  // strings. Nested mutations are checked too; unsupported shapes use JSON.
  const CORE_UNSUPPORTED=Symbol('unsupported core snapshot');
  let coreSnapshot=CORE_UNSUPPORTED,coreSnapshotScope='';
  function captureCoreSnapshot(value){
    let budget=8192;
    function visit(v,depth){
      if(--budget<0||depth>16)throw CORE_UNSUPPORTED;
      if(v===null||['string','boolean','undefined'].includes(typeof v))return v;
      if(typeof v==='number'&&Number.isFinite(v))return v;
      if(typeof v!=='object')throw CORE_UNSUPPORTED;
      const array=Array.isArray(v),proto=Object.getPrototypeOf(v);
      if((array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)||'toJSON' in v)throw CORE_UNSUPPORTED;
      const keys=Object.keys(v);if(keys.length>budget)throw CORE_UNSUPPORTED;
      if(array&&(keys.length<v.length||keys.slice(0,v.length).some((k,i)=>k!==String(i))))throw CORE_UNSUPPORTED;
      const values=keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(!d||!('value' in d))throw CORE_UNSUPPORTED;return visit(d.value,depth+1)});
      return {array,length:array?v.length:0,keys,values};
    }
    try{return visit(value,0)}catch(_){return CORE_UNSUPPORTED}
  }
  function matchesCoreSnapshot(value,snapshot){
    if(snapshot===CORE_UNSUPPORTED)return false;
    function equal(v,s){
      if(s===null||typeof s!=='object')return Object.is(v,s);
      if(!v||typeof v!=='object'||Array.isArray(v)!==s.array||'toJSON' in v)return false;
      const proto=Object.getPrototypeOf(v);
      if(s.array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)return false;
      if(s.array&&v.length!==s.length)return false;
      const keys=Object.keys(v);if(keys.length!==s.keys.length)return false;
      for(let i=0;i<keys.length;i++){
        if(keys[i]!==s.keys[i])return false;
        const d=Object.getOwnPropertyDescriptor(v,keys[i]);
        if(!d||!('value' in d)||!equal(d.value,s.values[i]))return false;
      }
      return true;
    }
    try{return equal(value,snapshot)}catch(_){return false}
  }
  // Reuse the structural comparison already used by autosave. If the shape
  // is unsupported or differs, preserve the previous JSON equivalence check.
  function sameSavedState(a,b){return matchesCoreSnapshot(a,captureCoreSnapshot(b))||JSON.stringify(a)===JSON.stringify(b);}
  function persistChangedCore(){
    try{
      if(!activeFlightSessionId){status();return;}
      const currentScope=scope();
      if(currentScope===coreSnapshotScope&&matchesCoreSnapshot(state,coreSnapshot)){status();return;}
      root.SAGSBusinessText?.normalizeState(state,typeof fields==='undefined'?[]:fields);
      const expected=captureCoreSnapshot(state),serialized=expected===CORE_UNSUPPORTED?JSON.stringify(state):null;
      if(currentScope===coreSnapshotScope&&coreSnapshot===CORE_UNSUPPORTED&&serialized!==null&&serialized===lastCore){status();return;}
      // A prior explicit SAVE (including N/A or photo batch) may already have
      // written these exact fields. Never skip on an outstanding storage error.
      if(!storageError&&currentScope===coreSnapshotScope){
        const saved=committedFields();
        if(saved&&sameSavedState(saved,state)){
          coreSnapshot=expected;lastCore=expected===CORE_UNSUPPORTED?serialized:'';
          status();return;
        }
      }
      // Verify against a pre-save snapshot, preserving exact JSON fallback for unsupported state.
      if(persist()===false)throw new Error('Lưu nháp chuyến thất bại');
      const saved=readFlightSessionEnvelope(activeFlightSessionId);
      if(expected===CORE_UNSUPPORTED?JSON.stringify(saved.state)!==serialized:!matchesCoreSnapshot(saved.state,expected)&&!(matchesCoreSnapshot(state,expected)&&sameSavedState(saved.state,state)))throw new Error('Lưu nháp chuyến không khớp');
      coreSnapshot=captureCoreSnapshot(state);coreSnapshotScope=currentScope;
      lastCore=coreSnapshot===CORE_UNSUPPORTED?JSON.stringify(state):'';storageError=failedDrafts.size>0;
    }catch(e){storageError=true;root.SAGSSaveDiagnostics?.record('LOCAL_SAVE_FAIL',e);console.warn('V6.1 local persist failed',e);}
    status();
  }
  function deferPromptWhileTyping(){
    if(currentManual()||currentQuick())return true;
    const active=document.activeElement;
    return !!(active&&active!==document.body&&active.matches?.('input,textarea,[contenteditable="true"]')&&!active.closest?.('#appUpdateModal'));
  }
  function cancelReload(reason){
    appUpdateApplyRequested=false;reloading=false;
    try{sessionStorage.removeItem(APP_UPDATE_EXPLICIT_KEY);localStorage.removeItem('pdh-update-applying');}catch(_){}
    const btn=$('appUpdateNowBtn');if(btn){btn.disabled=false;btn.textContent='CẬP NHẬT NGAY';}
    const badge=$('sagsDeferredUpdate');if(badge)badge.hidden=false;
    if(reason)alert('Chưa cập nhật để bảo vệ dữ liệu. '+reason);
  }
  function patchUpdates(){
    if(typeof openAppUpdatePrompt==='function'){
      const original=openAppUpdatePrompt;
      openAppUpdatePrompt=function(build){
        if($('sagsProvisionalEditor')||deferPromptWhileTyping()){
          appUpdateTarget=build;
          const badge=$('sagsDeferredUpdate');if(badge)badge.hidden=false;
          return;
        }
        return original(build);
      };
    }
    if(typeof applyAppUpdate==='function'){
      const original=applyAppUpdate;
      applyAppUpdate=async function(){
        saveManualNow();persistChangedCore();
        const reason=blockReason();if(reason){alert('Chưa thể cập nhật. '+reason);return;}
        return original();
      };
    }
    if(typeof sagsSaveBeforeAppUpdate==='function'){
      // The original helper swallowed failed writes and returned success. Require a real local read-back.
      sagsSaveBeforeAppUpdate=async function(){
        try{
          saveManualNow();if(blockReason())return false;
          if(activeFlightSessionId){
            persist();const saved=readFlightSessionEnvelope(activeFlightSessionId);
            if(JSON.stringify(saved.state)!==JSON.stringify(state))return false;
          }
          // Uncommitted field recovery records are intentionally allowed across
          // update, but require exact localStorage read-back before reload.
          const drafts=pending();if(!verifyPending(drafts))return false;
          return !blockReason();
        }catch(e){storageError=true;status();console.warn('V6.1 pre-update save failed',e);return false;}
      };
    }
    if(typeof reloadIntoBuild==='function'){
      reloadIntoBuild=function(target){
        if(reloading||!appUpdateApplyRequested)return false;
        let explicitAt=0;try{explicitAt=Number(sessionStorage.getItem(APP_UPDATE_EXPLICIT_KEY)||0);}catch(_){}
        if(!explicitAt||Date.now()-explicitAt>45000){cancelReload();return false;}
        const reason=blockReason();if(reason){cancelReload(reason);return false;}
        reloading=true;
        void (async()=>{
          const ok=await sagsSaveBeforeAppUpdate();
          const nextReason=blockReason();
          if(!ok||nextReason){cancelReload(nextReason||'Chưa xác minh được bản lưu nháp trên máy.');return;}
          try{if(activeFlightSessionId)flightTabActiveSet(activeFlightSessionId);}catch(_){}
          const u=new URL(location.href);u.searchParams.set('_build',target||Date.now().toString());u.searchParams.set('_upd',Date.now().toString());
          location.replace(u.toString());
        })().catch(e=>cancelReload(String(e?.message||e)));
        return true;
      };
    }
  }

  // Durable batches of at most three photos; no asynchronous mutation may
  // cross the original user/session. Existing files retain the old quality.
  let photoBusy=false;
  // Encode only the final JPEG to Base64. Reuse the rendered canvas during
  // quality retries; retain the original size/quality policy and legacy fallback.
  // FINAL paper capture and radio evidence keep their existing encoders.
  async function encodeAttachmentPhoto(file,check=()=>{}){
    if(typeof Image!=='function'||typeof FileReader!=='function'||typeof document.createElement!=='function')return ffFileToFinalPaperDataURL(file);
    const canvas=document.createElement('canvas');
    if(typeof canvas.toBlob!=='function')return ffFileToFinalPaperDataURL(file);
    let url;
    try{
      url=URL.createObjectURL(file);
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Không đọc được ảnh'));img.src=url});
      check();
      if(!img.naturalWidth||!img.naturalHeight)throw Error('Kích thước ảnh không hợp lệ');
      const scale=Math.min(1,1100/Math.max(img.naturalWidth,img.naturalHeight));
      let w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale)),quality=.68,blob;
      let drawnW=0,drawnH=0;
      for(let pass=0;pass<8;pass++){
        check();
        if(drawnW!==w||drawnH!==h){
          canvas.width=w;canvas.height=h;
          const ctx=canvas.getContext('2d',{alpha:false});
          if(!ctx)throw Error('Không tạo được vùng xử lý ảnh');
          ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
          drawnW=w;drawnH=h;
        }
        blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.size>0&&b.type==='image/jpeg'?resolve(b):reject(Error('Không mã hóa được JPEG')),'image/jpeg',quality));
        check();
        if(blob.size<=140*1024)break;
        if(quality>.52){quality=Math.max(.52,quality-.06);continue}
        if(blob.size<=150*1024)break;
        w=Math.max(800,Math.round(w*.88));h=Math.max(600,Math.round(h*.88));quality=.58;
      }
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reader.onabort=()=>reject(Error('Không đọc được JPEG'));reader.readAsDataURL(blob)});
      check();
      if(typeof data!=='string'||!data.startsWith('data:image/jpeg;base64,')||dataUrlByteSize(data)!==blob.size)throw Error('Dữ liệu JPEG không khớp');
      return data;
    }catch(error){
      check();
      // Release the scratch canvas before the older Safari-compatible path.
      canvas.width=canvas.height=1;
      if(url){URL.revokeObjectURL(url);url=null}
      return ffFileToFinalPaperDataURL(file);
    }finally{canvas.width=canvas.height=1;if(url)URL.revokeObjectURL(url)}
  }
  async function ingestAttachmentBatch(fileList,target){
    if(photoBusy)return;
    const files=[...fileList].filter(f=>f.type?.startsWith('image/'));
    if(!files.length||!activeFlightSessionId)return;
    const id=activeFlightSessionId,owner=scope(),same=()=>activeFlightSessionId===id&&scope()===owner;
    const key=({bbbt:'bbbtAttachments',fsags421:'fsags421Attachments',fsags551:'fsags551Attachments'})[target]||'attachments';
    const list=()=>Array.isArray(state[key])?state[key]:[];
    const selected=files.slice(0,Math.max(0,20-list().length));
    if(!selected.length){alert('Đã đủ 20 ảnh. Ảnh cũ được giữ.');return;}
    const paint=()=>({bbbtAttachments:renderBBBTAttachments,fsags421Attachments:renderFSAGS421Attachments,fsags551Attachments:renderFSAGS551Attachments,attachments:renderAttachments})[key]();
    let added=0,batch=[],notice=null;photoBusy=true;
    const check=()=>{if(!same())throw Error('Đã đổi chuyến hoặc tài khoản. Giữ ảnh gốc để thêm lại.');};
    const progress=()=>{if(notice)notice.textContent='Ảnh đã lưu: '+added+'/'+selected.length;};
    function commit(rows){
      check();const before=list().slice(),candidate=before.concat(rows);
      if(candidate.length>20)throw Error('Đã đủ 20 ảnh.');
      globalThis.sagsTrace?.('PHOTO',null,id);state[key]=candidate;
      try{if(persist()===false)throw Error('Lỗi lưu ảnh');}
      catch(e){
        let durable=false;
        try{durable=sameSavedState(readFlightSessionEnvelope(id)?.state?.[key],candidate)}catch(_){}
        if(!durable){state[key]=before;throw e;}
      }
      added+=rows.length;progress();
    }
    async function flush(){
      if(!batch.length)return;const rows=batch;batch=[];
      try{commit(rows);return}catch(e){check();}
      // On quota failure preserve any successfully committed photos, retry
      // individual files with the previous compression limits, never erase old ones.
      for(const row of rows){
        let data=row.data,error;
        for(const limit of [0,110*1024,90*1024]){
          if(limit)data=await sagsV623FitPhoto(data,limit);
          check();
          try{commit([{name:row.name,data}]);error=null;break}catch(e){error=e;}
        }
        if(error)throw error;
      }
    }
    try{
      if(document.body?.appendChild){notice=document.createElement('div');notice.setAttribute('role','status');notice.style.cssText='position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:59999;padding:8px 12px;background:#173b59;color:white;border-radius:8px;font:700 13px system-ui;pointer-events:none';document.body.appendChild(notice);progress();}
      for(const file of selected){
        check();let data;
        try{data=await encodeAttachmentPhoto(file,check)}catch(e){await flush();throw e;}
        check();batch.push({name:file.name||'Ảnh đính kèm',data});
        if(batch.length===3)await flush();
        await new Promise(r=>setTimeout(r,0));
      }
      await flush();
    }catch(e){alert('Đã lưu '+added+'/'+selected.length+' ảnh. '+String(e?.message||e)+'. Giữ ảnh gốc; không xóa dữ liệu ứng dụng.');}
    finally{photoBusy=false;notice?.remove();if(same())paint();}
    return added;
  }
  root.sagsIngestAttachmentBatch=ingestAttachmentBatch;
  function retryFailed(){
    for(const item of [...failedDrafts.values()])if(item.scope===scope())root.sagsV61Draft.record(item.field,item.value,item.part);
    persistChangedCore();status();return !storageError;
  }
  root.sagsV61Draft={retryFailed,hasStorageError:()=>storageError||failedDrafts.size>0,read,record,forget,pending,verifyPending,blockReason,status,saveManualNow,persistChangedCore,sameSavedState,snapshotAllEditors,contextKey:scope};
  // SAVE clears a verified draft; closing an unfinished editor retains it.
  root.sagsStabilityForgetManualDraft=function(field){if(field)root.sagsV61Draft.forget(field);const b=$('sagsV61Restore');if(b)b.style.display='none';};
  try{coreSnapshot=captureCoreSnapshot(state);coreSnapshotScope=scope();lastCore=coreSnapshot===CORE_UNSUPPORTED?JSON.stringify(state):'';}catch(_){lastCore='';}
  function stopStatusPoll(){
    if(statusTimer){clearInterval(statusTimer);statusTimer=0;}
  }
  function resumeStatusPoll(){
    if(document.hidden||statusTimer)return;
    statusTimer=setInterval(()=>{
      if(!document.hidden)networkStatus();
      if(!document.hidden&&!currentManual()&&!currentQuick()&&!photoBusy)persistChangedCore();
    },2000);
  }
  function boot(){ensureUi();patchUpdates();status();resumeStatusPoll();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      stopStatusPoll();
      // Never cancel the final editor snapshot or a durable write on hide.
      snapshotAllEditors();
    }else{status();resumeStatusPoll();}
  });
  window.addEventListener('pageshow',()=>{status();resumeStatusPoll();});
  window.addEventListener('pagehide',stopStatusPoll);
  window.addEventListener('pagehide',snapshotAllEditors);
  window.addEventListener('blur',snapshotAllEditors);
  document.addEventListener('freeze',snapshotAllEditors,{capture:true});
  window.addEventListener('online',status);window.addEventListener('offline',status);
})(window);
