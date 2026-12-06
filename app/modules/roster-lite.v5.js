/* Manual roster snapshots per user and selected day; no live subscription.
 * Form envelopes are NEVER included in this list or its on-device cache.
 * Admin continues using the original daily roster / flight hub view.
 */
(function(root){
'use strict';
const S=v=>String(v??'').trim(),U=v=>S(v).toUpperCase();
const safe=v=>S(v).replace(/[.#$\[\]\/]/g,'_');
const fields=['assignmentId','targetUser','user','opDate','date','flightId','flightRaw','flightName','arrFlight','depFlight','sta','std','eta','etd','staSortMinute','stdSortMinute','route','acReg','acType','bay','formGroup','sourceColumn','roleKey','assignmentLeg','assignmentFlight','assignmentTime','dutyStart','dutyEnd','shiftStart','shiftEnd','endShift','shiftEndTime','startShift','assignmentScope','workPartOrder','workPartTotal','coAssigneeGroupId','coAssigneeMode','coAssigneeRank','coAssigneeTotal','workspaceKey','rosterWorkspaceKey','rosterWorkSlotKey','publishedAtMs','updatedAtMs','reassignedAtMs','originalTargetUser','manualOverride','active','duplicateInactive','claimStatus','workPartStatus','taskStatusV333','taskAvailabilityV333','completedPushback','pushbackEditReopened','claimedBy','ownerUser'];
const norm=v=>{try{return typeof root.normalizePersonalUsername==='function'?root.normalizePersonalUsername(v):U(v).replace(/\s+/g,'').replace(/[^A-Z0-9._-]/g,'_').slice(0,40)}catch(_){return U(v).replace(/\s+/g,'').replace(/[^A-Z0-9._-]/g,'_').slice(0,40)}};
const session=()=>{try{return root.__sagsGetSession?.()||{role:root.currentRole||'',profile:root.currentUserProfile||{}}}catch(_){return {role:root.currentRole||'',profile:root.currentUserProfile||{}}}};
const role=()=>U(session().role||session().profile?.role);const isCargoRole=()=>{const s=session(),p=s.profile||{},text=U([role(),p.role,p.roleCode,p.groupCode,p.departmentCode,p.systemDepartment,p.department,p.group,p.jobTitle].filter(Boolean).join(" "));return["KH","CARGO"].includes(role())||/(KHO HÀNG|KHO HANG|CARGO)/.test(text)};
const me=()=>norm(session().profile?.username||root.currentUserProfile?.username||(role()==='AD'?'AD':''));
function dateNow(){const d=new Date();if(d.getHours()<4)d.setDate(d.getDate()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const date=()=>S(document.getElementById('fwcDate')?.value)||S(sessionStorage.getItem('sagsV36FwcDate'))||dateNow();
const cacheKey=(u,d)=>'sags:mail-day:v478:'+safe(u)+':'+safe(d);
function compact(raw,u,d){const out={};for(const [id,v] of Object.entries(raw||{})){
  if(!v||typeof v!=='object'||Array.isArray(v))continue;
  if(norm(v.targetUser||v.user)!==u||S(v.opDate)!==d)continue;
  const x={};for(const k of fields){const z=v[k];if(typeof z==='string')x[k]=z.slice(0,250);else if(typeof z==='boolean'||typeof z==='number')x[k]=z;}
  x.assignmentId=S(x.assignmentId||id);x.targetUser=u;x.user=u;
  if(x.assignmentId&&x.flightId)out[id]=x;
}return out}
let live={user:'',date:'',items:{},loaded:false,local:false,promise:null};
function visible(){const m=document.getElementById('fwcModal');return !!m?.classList.contains('show')&&!!document.getElementById('fwcList')}
function teardown(){live={user:'',date:'',items:{},loaded:false,local:false,promise:null}}
function localRead(user,d){try{const o=JSON.parse(localStorage.getItem(cacheKey(user,d))||'null');if(o?.user===user&&o.date===d&&o.items&&typeof o.items==='object')return compact(o.items,user,d)}catch(_){}return null}
async function ensureMailbox(d,force=false){
 d=S(d)||dateNow();const u=me();if(!u||role()==='AD')throw Error('Chưa xác định được tài khoản nhận phân công.');
 if(live.user!==u||live.date!==d){teardown();live.user=u;live.date=d;const cached=localRead(u,d);if(cached){live.items=cached;live.local=true}}
 if(!force&&(live.loaded||live.local)||root.navigator?.onLine===false){if(live.loaded||live.local){live.local=true;return live.items}throw Error('Chưa có phân công đã lưu. Kết nối mạng và bấm TẢI PHÂN CHUYẾN.')}
 if(live.promise)return live.promise;
 if(!force)throw Error('Bấm TẢI PHÂN CHUYẾN để lấy danh sách.');
 const scope=live;
 const read=(async()=>{let timer;try{
 const ref=root.sagsV470Ref(`roster_mail/${safe(u)}/items`).orderByChild('opDate').equalTo(d);
 const snap=await Promise.race([ref.once('value'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tải phân chuyến quá thời gian.')),12000)})]);
 if(scope!==live||me()!==u)throw Error('Đã đổi tài khoản hoặc ngày.');
 const items=compact(snap?.val?.()||{},u,d);scope.items=items;scope.loaded=true;scope.local=false;
 try{const k=cacheKey(u,d),v=JSON.stringify({user:u,date:d,atMs:Date.now(),items});localStorage.setItem(k,v);if(localStorage.getItem(k)!==v)scope.local=true}catch(_){scope.local=true}
 root.sagsV477InvalidateQueueStatus?.();return items;
 }catch(e){if(scope===live&&me()===u&&(scope.loaded||scope.local)){scope.local=true;return scope.items}throw e}finally{clearTimeout(timer)}})();
 scope.promise=read;try{return await read}finally{if(scope.promise===read)scope.promise=null}
}
root.sagsV478ManifestForWorker=async function(opDate,force=false){
  const d=S(opDate)||dateNow(),u=me(),all=await ensureMailbox(d,force),items={};
  for(const [id,item] of Object.entries(all)){
    if(S(item.opDate)!==d||item.active===false||item.duplicateInactive===true)continue;
    items[id]={...item,user:u,targetUser:u};
  }
  return {opDate:d,items,mailboxLite:true,fromDeviceCache:live.local||root.navigator?.onLine===false};
};
root.sagsV477ManifestForWorker=root.sagsV478ManifestForWorker;
root.sagsV478MailboxStats=()=>({user:live.user,date:live.date,loaded:live.loaded,local:live.local,busy:!!live.promise,items:Object.keys(live.items).length,query:'opDate == selected day'});
root.sagsV478GetAssignmentFast=()=>null;
function ensureHomeButton(modal){
  if(!modal)return;
  const head=modal.querySelector('.fwcHead');if(!head)return;
  let home=head.querySelector('#v479MyFlightHome');
  if(!home){
    home=document.createElement('button');home.id='v479MyFlightHome';
    home.type='button';home.className='fwcBtn gray';home.textContent='← QUAY LẠI';
    const close=head.querySelector('#v477Close')||Array.from(head.querySelectorAll('button')).find(b=>/ĐÓNG/i.test(b.textContent||''));
    head.insertBefore(home,close||null);
  }
  home.onclick=()=>{
    if(typeof root.sagsV479GoHome==='function')root.sagsV479GoHome();
    else{root.flightWorkspaceClose?.();root.showRoleHomeIdle?.();}
  };
  if(!document.getElementById('v479MyFlightHomeStyle')){
    const css=document.createElement('style');css.id='v479MyFlightHomeStyle';
    css.textContent='#v479MyFlightHome{min-height:40px;white-space:nowrap;flex-shrink:0}'+
      '@media(max-width:620px){#fwcModal .fwcHead{flex-wrap:wrap}#fwcModal .fwcHead>div:first-child{flex:1 1 100%}}';
    document.head.appendChild(css);
  }
}
function ensureModal(){
  let modal=document.getElementById('fwcModal');if(modal){ensureHomeButton(modal);return modal;}
  modal=document.createElement('div');modal.id='fwcModal';modal.className='';
  modal.innerHTML='<div class="fwcPanel"><div class="fwcHead"><h3>MY FLIGHT</h3><button class="fwcBtn gray" type="button" id="v477Close">ĐÓNG</button></div><div id="fwcBody"></div></div>';
  document.body.appendChild(modal);document.getElementById('v477Close').onclick=()=>root.flightWorkspaceClose?.();ensureHomeButton(modal);return modal;
}
function normalizeFlightDossierCards(){
 if(typeof root.sagsV338OpenDossier!=='function')return;
 const list=document.getElementById('fwcList');if(!list)return;
 for(const card of list.querySelectorAll('.fwcFlight')){
  const b=card.querySelector('button[onclick*="flightWorkspaceOpenFlight"]');if(!b)continue;
  const code=S(b.getAttribute('onclick')),match=code.match(/flightWorkspaceOpenFlight\(['"]([^'"]+)['"]\)/);if(!match)continue;const fid=match[1];
  if(b.textContent!=='HỒ SƠ CHUYẾN')b.textContent='HỒ SƠ CHUYẾN';b.onclick=()=>root.sagsV338OpenDossier(date(),fid);
  card.querySelectorAll('.v350CardDossierBtn').forEach(x=>x.remove());
 }
}
function normalizeFlightSearch(v){return String(v||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'')}
function filterFlightCards(){
  const input=document.getElementById('sagsFlightSearch'),list=document.getElementById('fwcList');if(!input||!list)return 0;
  const q=normalizeFlightSearch(input.value);let visible=0;
  for(const card of list.querySelectorAll('.fwcFlight,.v1199Card')){
    const title=card.querySelector('.fwcFlightTitle,.v1199Title');
    const hay=normalizeFlightSearch(title?.textContent||card.textContent||'');
    card.hidden=!!q&&!hay.includes(q);if(!card.hidden)visible++;
  }
  return visible;
}
function applyFlightSearch(){
  const input=document.getElementById('sagsFlightSearch'),list=document.getElementById('fwcList');if(!input||!list)return;
  const q=normalizeFlightSearch(input.value),canonical=list.classList.contains('v478CanonicalQueue');
  if(canonical){
    const tabs=list.querySelector(':scope > .v478RoleTabs'),owner=list.querySelector(':scope > .v478RoleOwner');
    if(tabs)tabs.hidden=!!q;if(owner)owner.hidden=!!q;
    if(!q){v478ApplyRoleFilter();return}
  }
  const visible=filterFlightCards();
  if(canonical){
    const empty=list.querySelector('.v478RoleEmpty');
    if(empty){empty.hidden=visible>0;empty.textContent='Không tìm thấy chuyến phù hợp.'}
  }
}
document.addEventListener('input',e=>{if(e.target?.id==='sagsFlightSearch')applyFlightSearch()},true);
document.addEventListener('search',e=>{if(e.target?.id==='sagsFlightSearch')applyFlightSearch()},true);
let flightFilterFrame=0,flightListObserver=null;
function installFlightListObserver(){
  const host=document.getElementById('fwcBody');if(!host)return;
  if(flightListObserver&&flightListObserver.__host===host)return;
  try{flightListObserver&&flightListObserver.disconnect()}catch(_){}
  flightListObserver=new MutationObserver(records=>{
    if(!records.some(x=>x.type==='childList'))return;
    if(flightFilterFrame)return;
    flightFilterFrame=requestAnimationFrame(()=>{flightFilterFrame=0;normalizeFlightDossierCards();applyFlightSearch()});
  });
  flightListObserver.__host=host;flightListObserver.observe(host,{childList:true,subtree:true});
}
function drawShell(d){
  const modal=ensureModal();modal.hidden=false;modal.style.removeProperty('display');modal.classList.add('show');root.sagsOverlayLayout?.refresh();
  const host=document.getElementById('fwcBody');if(!host)return false;installFlightListObserver();
  host.innerHTML='<div class="fwcTools"><input id="fwcDate" type="date"><input id="sagsFlightSearch" type="search" placeholder="Tìm chuyến" aria-label="Tìm số hiệu chuyến bay" autocomplete="off"><button class="fwcBtn" id="v477Refresh" type="button" aria-label="Tải phân chuyến" title="Tải phân chuyến">TẢI CHUYẾN</button></div><button type="button" class="fwcBtn" id="v130Pack">TẢI OFFLINE ĐẦU CA</button><div class="fwcStatus" id="fwcStatus" role="status">Đang tải công việc…</div><div id="fwcList" class="v1199Queue"></div>';
  const inp=document.getElementById('fwcDate');inp.value=d;inp.onchange=()=>root.flightWorkspaceOpenList?.(inp.value);
  document.getElementById('v477Refresh').onclick=()=>root.flightWorkspaceRefresh?.();
  document.getElementById('v130Pack').onclick=()=>{if(root.sagsPrepareShiftOffline)return root.sagsPrepareShiftOffline(d);alert('Tải lại ứng dụng để dùng offline.')};
  try{sessionStorage.setItem('sagsV36FwcDate',d)}catch(_){}
  return true;
}
let v478RoleTab='pending';
function ensureCanonicalRoleViewStyle(){
  if(document.getElementById('v478CanonicalRoleViewStyle'))return;
  const st=document.createElement('style');st.id='v478CanonicalRoleViewStyle';
  st.textContent=`
#fwcList.v478CanonicalQueue{display:block!important}
#fwcList.v478CanonicalQueue>.v1199Tabs{display:grid!important;grid-template-columns:1fr 1fr!important;gap:7px!important;margin:8px 0 9px!important}
#fwcList.v478CanonicalQueue>.v1199OwnerNote{margin:0 2px 8px!important}
#fwcList.v478CanonicalQueue>.v1199FlightGrid.v478RoleGrid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))!important;gap:12px!important}
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard[hidden]{display:none!important}\n#fwcList.v478CanonicalQueue .v478CanonicalRoleCard{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:0!important;min-width:0!important;border:1px solid #d4dee8!important;border-radius:12px!important;background:#fff!important;padding:11px!important;margin:0!important;box-shadow:0 2px 7px rgba(0,0,0,.04)!important}
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard:hover{background:#fff!important}
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard .fwcFlightTitle{font:900 17px Arial!important;color:#0b4f91!important}
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard .fwcMeta{font:12px/1.45 Arial!important;color:#5d6f80!important;margin-top:4px!important}
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard .v478TechMeta,
#fwcList.v478CanonicalQueue .v478CanonicalRoleCard .fwcDeptStatuses{display:none!important}
#fwcList.v478CanonicalQueue .v478RoleModuleWrap{display:block!important;min-width:0!important}
#fwcList.v478CanonicalQueue .v478RoleModules{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important;margin:9px 0!important;max-width:none!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge{display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:center!important;gap:3px!important;min-height:54px!important;padding:8px!important;border:1px solid #cbdbe6!important;border-radius:10px!important;background:#eef4f9!important;color:#314a61!important;font:800 10px/1.25 Arial!important;white-space:normal!important;text-align:left!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge b{display:block!important;color:inherit!important;font:900 11px/1.15 Arial!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge small{display:block!important;color:inherit!important;opacity:.82!important;font:800 9px/1.25 Arial!important;overflow-wrap:anywhere!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge.done{border-color:#4c9c76!important;background:#e7f6ed!important;color:#14633a!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge.working{border-color:#6aaed8!important;background:#eaf6ff!important;color:#135c86!important}
#fwcList.v478CanonicalQueue .v478RoleModules .fwcBadge.warn{border-color:#e4bd72!important;background:#fff7e6!important;color:#8a4b00!important}
#fwcList.v478CanonicalQueue .v478RoleActions{display:grid!important;grid-template-columns:1fr!important;gap:7px!important;margin-top:auto!important}
#fwcList.v478CanonicalQueue .v478RoleActions>.fwcBtn{width:100%!important;min-height:42px!important;margin:0!important;border-radius:9px!important}
@media(max-width:720px){
 #fwcList.v478CanonicalQueue>.v1199FlightGrid.v478RoleGrid{grid-template-columns:1fr!important;gap:8px!important}
 #fwcList.v478CanonicalQueue .v478CanonicalRoleCard{padding:10px!important}
 #fwcList.v478CanonicalQueue .v478RoleModules{grid-template-columns:repeat(2,minmax(0,1fr))!important}
}
`;document.head.appendChild(st);
}
function v478CardState(card){
  const states=Array.from(card.querySelectorAll('.fwcDeptStatus'));
  return states.length&&states.every(x=>x.classList.contains('done')||x.classList.contains('na'))?'completed':'pending';
}
function v478ApplyRoleFilter(){
  const list=document.getElementById('fwcList');if(!list?.classList.contains('v478CanonicalQueue'))return;
  let pending=0,completed=0;
  const cards=Array.from(list.querySelectorAll('.v478CanonicalRoleCard'));
  for(const card of cards){
    const state=card.dataset.v478State||v478CardState(card);card.dataset.v478State=state;
    state==='completed'?completed++:pending++;
    card.hidden=v478RoleTab==='completed'?state!=='completed':state==='completed';
  }
  list.querySelectorAll('[data-v478-tab]').forEach(btn=>{
    const active=btn.dataset.v478Tab===v478RoleTab;btn.classList.toggle('active',active);
    btn.setAttribute('aria-pressed',active?'true':'false');
    const count=btn.querySelector('.v1199Count');if(count)count.textContent=btn.dataset.v478Tab==='completed'?completed:pending;
  });
  const empty=list.querySelector('.v478RoleEmpty');
  if(empty){empty.hidden=cards.some(card=>!card.hidden);if(!empty.hidden)empty.textContent='Không có chuyến trong trạng thái này.'}
}function v478EnsureTabs(list){
  let tabs=list.querySelector(':scope > .v478RoleTabs');
  if(!tabs){
    tabs=document.createElement('div');tabs.className='v1199Tabs v478RoleTabs';
    tabs.innerHTML='<button type="button" class="v1199Tab" data-v478-tab="pending">ĐANG LÀM <span class="v1199Count">0</span></button><button type="button" class="v1199Tab" data-v478-tab="completed">CHUYẾN ĐÃ HOÀN TẤT <span class="v1199Count">0</span></button>';
    tabs.querySelectorAll('[data-v478-tab]').forEach(btn=>btn.onclick=()=>{v478RoleTab=btn.dataset.v478Tab==='completed'?'completed':'pending';v478ApplyRoleFilter()});
    list.prepend(tabs);
  }
  let note=list.querySelector(':scope > .v478RoleOwner');
  if(!note){note=document.createElement('div');note.className='v1199OwnerNote v478RoleOwner';tabs.after(note)}
  return note;
}
function canonicalizeRoleView(d){
  const modal=ensureModal();ensureHomeButton(modal);ensureCanonicalRoleViewStyle();
  const host=document.getElementById('fwcBody');if(!host)return false;
  const existingDate=S(host.querySelector('#fwcDate')?.value)||S(d)||dateNow();
  const h=modal.querySelector('.fwcHead h3');if(h)h.textContent='MY FLIGHT';
  const sub=modal.querySelector('.fwcHead .fwcSub');if(sub)sub.textContent=`Công việc của tôi · ${existingDate}`;
  const tools=host.querySelector('.fwcTools');
  if(tools){
    if(tools.dataset.v478Canonical!=='1'){
      tools.innerHTML='<input id="fwcDate" type="date"><input id="sagsFlightSearch" type="search" placeholder="Tìm chuyến" aria-label="Tìm số hiệu chuyến bay" autocomplete="off"><button class="fwcBtn" id="v477Refresh" type="button" aria-label="Tải phân chuyến" title="Tải phân chuyến">↻</button>';
      tools.dataset.v478Canonical='1';
    }
    const inp=tools.querySelector('#fwcDate');if(inp){inp.value=existingDate;inp.onchange=()=>root.flightWorkspaceOpenList?.(inp.value)}
    const refresh=tools.querySelector('#v477Refresh');if(refresh)refresh.onclick=()=>root.flightWorkspaceRefresh?.();
  }
  const status=document.getElementById('fwcStatus');
  if(status){status.textContent='Công việc theo quyền tài khoản';status.style.display='block'}
  const list=document.getElementById('fwcList');
  if(!list)return false;
  list.classList.add('v1199Queue','v478CanonicalQueue');
  const cards=Array.from(list.querySelectorAll('.fwcFlight'));
  let grid=list.querySelector(':scope > .v1199FlightGrid.v478RoleGrid');
  if(!grid){grid=document.createElement('div');grid.className='v1199FlightGrid v478RoleGrid';list.appendChild(grid)}
  for(const card of cards){
    if(card.parentElement!==grid)grid.appendChild(card);
    card.classList.add('v1199Card','v478CanonicalRoleCard');
    card.dataset.v478State=v478CardState(card);
    const title=card.querySelector('.fwcFlightTitle');if(title)title.classList.add('v1199Title');
    const metas=card.querySelectorAll('.fwcMeta');metas.forEach(x=>x.classList.add('v1199Meta'));if(metas[1])metas[1].classList.add('v478TechMeta');
    const badges=card.querySelector('.fwcBadges');
    if(badges){badges.classList.add('v478RoleModules');const wrap=badges.parentElement;if(wrap)wrap.classList.add('v478RoleModuleWrap')}
    let actions=card.querySelector(':scope > .v478RoleActions');
    if(!actions){actions=document.createElement('div');actions.className='v1199FlightActions v478RoleActions';Array.from(card.children).filter(x=>x.tagName==='BUTTON').forEach(x=>actions.appendChild(x));card.appendChild(actions)}
    actions.querySelectorAll('.fwcBtn').forEach(btn=>btn.classList.add('v1199Action'));
  }
  normalizeFlightDossierCards();
  grid.querySelectorAll('.v478RoleActions>.fwcBtn').forEach(btn=>btn.textContent='HỒ SƠ CHUYẾN');
  list.querySelectorAll('.fwcEmpty').forEach(x=>x.classList.add('v1199Empty'));
  let empty=list.querySelector(':scope > .v478RoleEmpty');
  if(!empty){empty=list.querySelector(':scope > .fwcEmpty');if(empty)empty.classList.add('v478RoleEmpty');else{empty=document.createElement('div');empty.className='v1199Empty v478RoleEmpty';list.appendChild(empty)}}
  if(!empty.textContent)empty.textContent='Không có chuyến trong trạng thái này.';
  const note=v478EnsureTabs(list);note.textContent=`${me()||role()} · ${existingDate} · ${cards.length} chuyến`;
  applyFlightSearch();root.sagsOverlayLayout?.refresh();
  return true;
}
function scheduleCanonicalRoleView(d){[0,120,450,900,1900].forEach(ms=>setTimeout(()=>{if(visible())canonicalizeRoleView(d)},ms))}
const baseOpen=root.flightWorkspaceOpenList,baseRefresh=root.flightWorkspaceRefresh;
async function openLite(requestedDate,force=false){
  const d=S(requestedDate)||dateNow();
  if(role()==='AD'||isCargoRole()){
    const result=await baseOpen?.call(root,d);scheduleCanonicalRoleView(d);return result;
  }
  if(!drawShell(d))return false;
  try{
    if(force)void root.sagsAirlineFormPolicy?.ready(true).catch(console.warn);
    const man=await root.sagsV478ManifestForWorker(d,force);
    const status=document.getElementById('fwcStatus');
    if(status)status.textContent=man.fromDeviceCache?'Danh sách đã lưu · bấm TẢI CHUYẾN để cập nhật.':'Đã tải phân chuyến · có thể xem lại offline.';
    let renderer=root.__SAGS_DAILY_ROSTER_FINAL_V1199?.renderPersonal;
    for(let i=0;typeof renderer!=='function'&&i<20;i++){await new Promise(r=>setTimeout(r,50));renderer=root.__SAGS_DAILY_ROSTER_FINAL_V1199?.renderPersonal}
    if(typeof renderer!=='function')throw new Error('MY FLIGHT renderer mới chưa sẵn sàng; không dùng giao diện legacy.');
    await renderer(d,false,!man.fromDeviceCache);return true;
  }catch(e){console.warn('My Flight read failed',e);const el=document.getElementById('fwcStatus');if(el)el.textContent=S(e?.message||e)+' · Bấm TẢI CHUYẾN hoặc TẢI OFFLINE ĐẦU CA.';return false}
}
openLite.__v477MailboxLite=true;
async function refreshLite(){
  if(role()==='AD'||isCargoRole()){
    const d=date(),result=await baseRefresh?.call(root);scheduleCanonicalRoleView(d);return result;
  }
  return openLite(date(),true);
}
refreshLite.__v477MailboxLite=true;
function renderCanonicalIfVisible(){if(visible()&&(role()==='AD'||isCargoRole()))canonicalizeRoleView(date())}
function install(){installFlightListObserver();if(root.flightWorkspaceOpenList!==openLite)root.flightWorkspaceOpenList=openLite;if(root.flightWorkspaceRefresh!==refreshLite)root.flightWorkspaceRefresh=refreshLite;const b=document.getElementById('roleBtnRosterFlights');if(b){b.textContent='MY FLIGHT';b.onclick=()=>openLite(dateNow())}}
function assertCanonical(){if(live.user&&(me()!==live.user||role()==='AD'||isCargoRole()))teardown();install();renderCanonicalIfVisible()}
let canonicalCheckTimer=0;
function scheduleCanonicalCheck(delay=80){
  if(canonicalCheckTimer)clearTimeout(canonicalCheckTimer);
  canonicalCheckTimer=setTimeout(()=>{canonicalCheckTimer=0;assertCanonical()},delay);
}
root.sagsV478OpenMyFlightLite=openLite;root.sagsV478RefreshMyFlightLite=refreshLite;root.sagsV478InstallCanonicalMyFlight=assertCanonical;
const baseApplyRoleUI=root.applyRoleUI;if(typeof baseApplyRoleUI==='function'&&!baseApplyRoleUI.__v6424MyFlightAuthority){const wrapped=function(){const out=baseApplyRoleUI.apply(this,arguments);scheduleCanonicalCheck(90);return out};wrapped.__v6424MyFlightAuthority=true;wrapped.__v6424Base=baseApplyRoleUI;root.applyRoleUI=wrapped;try{applyRoleUI=wrapped}catch(_){}}
install();scheduleCanonicalCheck(150);setTimeout(()=>scheduleCanonicalCheck(80),1200);root.addEventListener?.('pageshow',()=>scheduleCanonicalCheck(70),{passive:true});root.addEventListener?.('focus',()=>scheduleCanonicalCheck(70),{passive:true});root.addEventListener?.('online',()=>scheduleCanonicalCheck(70),{passive:true});document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)scheduleCanonicalCheck(80)},{passive:true});
root.sagsV477MailboxStats=root.sagsV478MailboxStats;
})(typeof window!=='undefined'?window:globalThis);
