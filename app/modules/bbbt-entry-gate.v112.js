/* V1.12: BBBT is a child of a claimed, started Ramp assignment. Do not create standalone BBBT. */
(function(root){
'use strict';
if(root.SAGSBBBTAcceptedFlightGateV112)return;
const S=s=>String(s??'').trim(), U=s=>S(s).toUpperCase();
const allowedGroups=new Set(['fsags','tvjgof035','fsags421','fsags551']);
let verified=null,verifying=null,allowReplay=false,lastNotice=0;
function selected(){
 try{
  const m=currentFlightSessionMeta?.(),sid=S(typeof activeFlightSessionId==='undefined'?'':activeFlightSessionId);
  if(!m||!sid||S(m.id)!==sid)return null;
  const group=S(m.initialGroup||readFlightSessionEnvelope(sid)?.mainForm||'fsags').toLowerCase();
  const p=typeof currentUserProfile==='undefined'?{}:currentUserProfile||{};
  return {sid,assignment:S(m.rosterAssignmentId),group,username:U(p.username),meta:m};
 }catch(_){return null}
}
function has(v){if(typeof v==='boolean')return v;if(v===null||v===undefined)return false;const x=U(v);return !!x&&!['N/A','NIL','NA','NULL','UNDEFINED','—','-'].includes(x)}
function milestones(info,values){
 const s=values||{},prefix=info?.group==='fsags421'?'f421_':info?.group==='fsags551'?'f551_':'',key=k=>s[prefix+k];
 const missing=[];
 if(!info||!allowedGroups.has(info.group)||!info.assignment)missing.push('Chọn chuyến đã được phân công trên MY FLIGHT và bấm NHẬN CHUYẾN');
 if(!has(key('date')))missing.push('Ngày khai thác (DATE)');
 if(!has(key('fltBefore'))&&!has(key('fltAfter')))missing.push('Số hiệu chuyến bay đến hoặc đi (FLIGHT NO.)');
 if(!has(key('regn')))missing.push('Số đăng ký tàu bay (A/C REGN)');
 if(!has(key('route1'))&&!has(key('route3')))missing.push('Tuyến bay (ROUTE)');
 if(!has(key('sta'))&&!has(key('std')))missing.push('Giờ kế hoạch STA hoặc STD');
 const operational=Object.keys(s).some(k=>{
  if(!k.startsWith(prefix)||!has(s[k]))return false;
  const short=k.slice(prefix.length);
  if(info?.group==='fsags551')return /^(ata[12]|atd[12]|briefing|arrFCBag|arrYBag|arrCargo|arrMail|depCargo|depMail|offPcs|offCompleted|handlingNotes|offTag)$/.test(short);
  return /^h\d+(Start|Finish)$/.test(short)||/^(onloadCargoMailTime|checkInClosedTime|offloadInfo|boardTime[123]|offPcs|offCompleted|offNotified|arrRemarks|depRemarks|b[123](ADL|CHD|INF))$/.test(short);
 });
 if(!operational)missing.push('Nhập ít nhất một mốc xử lý thực tế trên 42.1/42.3/55.1 (giờ thao tác, boarding, loading, offload hoặc dữ liệu khai thác)');
 return {ok:missing.length===0,missing};
}
function liveState(){try{return typeof state==='object'&&state||{}}catch(_){return{}}}
function explain(items){return 'CHƯA ĐỦ ĐIỀU KIỆN LẬP BBBT\n\n'+items.map((x,i)=>(i+1)+'. '+x).join('\n')+'\n\nBBBT chỉ mở sau khi NHẬN CHUYẾN và bắt đầu nhập biểu mẫu Ramp; không yêu cầu hoàn tất cả chuyến.'}
function notice(msg){
 const now=Date.now();if(now-lastNotice<1000)return;lastNotice=now;
 root.alert?.(msg);
}
function localCheck(){
 const info=selected(),result=milestones(info,liveState());
 if(typeof currentRole!=='undefined'&&currentRole==='VIEWER')return {ok:false,missing:['Tài khoản chỉ xem không thể tạo BBBT']};
 if(typeof root.v485Can==='function'&&!root.v485Can('BBBT'))return {ok:false,missing:['Tài khoản chưa được AD cấp quyền BBBT']};
 if(!info?.username)return {ok:false,missing:['Đăng nhập tài khoản cá nhân hợp lệ']};
 return {...result,info};
}
async function authorize({silent=false,refresh=false}={}){
 const local=localCheck();if(!local.ok){if(!silent)notice(explain(local.missing));return false}
 const {info}=local,token=info.sid+'|'+info.assignment+'|'+info.username;
 if(root.navigator?.onLine===false){if(!silent)notice('Cần kết nối Firebase để xác minh NHẬN CHUYẾN trước khi lập BBBT.');return false}
 if(!refresh&&verified?.token===token&&Date.now()-verified.at<30000)return true;
 if(verifying?.token===token)return verifying.promise;
 const promise=(async()=>{
  try{
   if(typeof sagsV470Ref!=='function')throw Error('Chưa kết nối Daily Roster');
   const snap=await sagsV470Ref('roster_sessions/'+S(info.assignment).replace(/[^A-Za-z0-9_-]/g,'_')).once('value');
   const d=snap?.val?.()||{};
   const owner=U(d.claimedBy),co=U(d.coClaimedBy),status=U(d.claimStatus);
   if(!Number(d.claimedAtMs||0)||!['CLAIMED','PART_COMPLETED','COMPLETED','HANDED_OVER'].includes(status)||(owner!==info.username&&co!==info.username)||d.skippedNoEform===true||d.autoSkippedByNextUser===true)throw Error('Chuyến chưa được chính tài khoản này NHẬN trên Firebase hoặc quyền nhận đã thay đổi');
   // Reject stale validation if the user switched flight while Firebase was loading.
   const latest=selected();
   if(!latest||latest.sid!==info.sid||latest.assignment!==info.assignment||latest.username!==info.username)throw Error('Chuyến đang mở đã thay đổi');
   const latestData=milestones(latest,liveState());
   if(!latestData.ok)throw Error(latestData.missing.join('; '));
   verified={token,at:Date.now()};return true;
  }catch(e){
   verified=null;
   if(!silent)notice('CHƯA MỞ ĐƯỢC BBBT\n\n'+S(e?.message||e)+'\n\nVào MY FLIGHT → NHẬN CHUYẾN, sau đó nhập thông tin Ramp tối thiểu.');
   return false;
  }finally{verifying=null}
 })();
 verifying={token,promise};return promise;
}
function intercept(event){
 const el=event.target?.closest?.('#bbbtQuickEntryBtn,#formMenuBBBT,#page4,#page5,#v18ManualBBBTModal [data-bbbt-save]');
 if(!el||allowReplay)return;
 const local=localCheck(),info=local.info,token=info?info.sid+'|'+info.assignment+'|'+info.username:'';
 if(local.ok&&verified?.token===token&&Date.now()-verified.at<30000&&root.navigator?.onLine!==false)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(event.type!=='click')return;
 void authorize().then(ok=>{if(ok&&(el.id==='bbbtQuickEntryBtn'||el.id==='formMenuBBBT')){allowReplay=true;try{el.click()}finally{allowReplay=false}}else if(ok)notice('✓ Đã xác minh đủ điều kiện. Chọn lại ô BBBT để nhập.')});
}
function install(){
 if(typeof root.showFormGroup==='function'&&!root.showFormGroup.__sagsBBBTGate){
  const base=root.showFormGroup,wrapped=function(group,...args){if(S(group).toLowerCase()!=='bbbt')return base.call(this,group,...args);return authorize().then(ok=>ok?base.call(this,group,...args):false)};
  wrapped.__sagsBBBTGate=true;root.showFormGroup=wrapped;try{showFormGroup=wrapped}catch(_){}
 }
 for(const evt of ['click'])document.addEventListener(evt,intercept,true);
 root.addEventListener('sags:flightchange',()=>{verified=null});
}
root.SAGSBBBTAcceptedFlightGateV112=Object.freeze({milestones,authorize,localCheck});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})(window);
