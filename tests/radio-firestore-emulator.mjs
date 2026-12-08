// E-REPORT radio custody Firebase Rules emulator: NO production connection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {initializeTestEnvironment, assertFails, assertSucceeds} from '@firebase/rules-unit-testing';
import {collection, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, query, where, runTransaction, serverTimestamp} from 'firebase/firestore';

const projectId='demo-e-report-radio-rules';
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firebase/firestore.rules','utf8'),host:'127.0.0.1',port:8080}});
const getDb=uid=>uid?env.authenticatedContext(uid).firestore():env.unauthenticatedContext().firestore();
const root='sags_radio_devices_v1',audit='sags_radio_events_v1';
const d=code=>doc(getDb('admin'),root,code);
const sig='data:image/webp;base64,'+'a'.repeat(180);
const jpegWithin=limit=>{
 const prefix='data:image/jpeg;base64,';
 return prefix+'A'.repeat(4*Math.floor((limit-prefix.length)/4));
};
const names={admin:'Quản trị',alice:'Nhân viên A',bob:'Nhân viên B',radioGranted:'Nhân viên được AD cấp quyền bộ đàm',radioManager:'Quản lý bộ đàm'};
const baseDevice=(code,eventId)=>({
 schemaVersion:1,code,label:code,status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'UNKNOWN',
 version:0,lastEventId:eventId,updatedAt:serverTimestamp()
});
const event=(uid,action,deviceCode,beforeStatus,afterStatus,version,extra={})=>({
 schemaVersion:1,action,deviceCode,actorUid:uid,actorName:names[uid],personUid:'',personName:'',
 shift:'AM',reasonCode:'',details:'',signature:['INIT','RELEASE','STORE','DEPLOY'].includes(action)?'':sig,
 beforeStatus,afterStatus,deviceVersion:version,relatedDeviceCode:'',swapId:'',at:serverTimestamp(),...extra
});
function actor(uid){return getDb(uid)}
async function seedUsers(){
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const [uid,role,active] of [['admin','ADMIN',true],['alice','DH',true],['bob','DH',true],['radioGranted','DH',true],['radioManager','RADIO_MANAGER',true],['radioInactive','RADIO_MANAGER',false],['inactive','DH',false]]){
   await setDoc(doc(db,'users',uid),{role,active,username:uid,email:uid+'@example.test'});
  }
 });
}
async function createRadio(uid='admin',code='DH01'){
 const db=actor(uid),ref=doc(db,root,code),eRef=doc(collection(db,audit));
 return runTransaction(db,async tx=>{
  const old=await tx.get(ref);
  if(old.exists())throw Error('Already provisioned');
  tx.set(ref,baseDevice(code,eRef.id));
  tx.set(eRef,event(uid,'INIT',code,'','READY',0,{shift:''}));
 });
}
async function transition(uid,code,action,mutations={},opts={}){
 const db=actor(uid),ref=doc(db,root,code),evRef=doc(collection(db,audit));
 const {fullProof,...eventExtras}=opts;
 return runTransaction(db,async tx=>{
  const existing=await tx.get(ref);
  if(!existing.exists())throw Error('No device');
  const old=existing.data();
  const update={...mutations,version:old.version+1,lastEventId:evRef.id,updatedAt:serverTimestamp()};
  const newStatus=update.status||old.status;
  update.heldSince=newStatus!=='OUT'?null:old.status==='OUT'?(old.heldSince||old.updatedAt):serverTimestamp();
  const data=event(uid,action,code,old.status,newStatus,old.version+1,{
   personUid:action==='ISSUE'?uid:old.holderUid,
   personName:action==='ISSUE'?names[uid]:old.holderName,
   reasonCode:update.faultCode||'',...eventExtras
  });
  tx.update(ref,update);
  tx.set(evRef,data);
  if(fullProof)tx.set(doc(db,'sags_radio_proofs_v22',evRef.id),{
   schemaVersion:2,eventId:evRef.id,actorUid:uid,deviceCode:code,action,
   capturedAtMs:Date.now(),image:fullProof
  });
  return evRef.id;
 });
}
async function atomicSwap(uid,oldCode,newCode){
 const db=actor(uid),oldRef=doc(db,root,oldCode),newRef=doc(db,root,newCode);
 const oldEv=doc(collection(db,audit)),newEv=doc(collection(db,audit));
 const swapId=doc(collection(db,audit)).id;
 return runTransaction(db,async tx=>{
  const [oldSnap,newSnap]=await Promise.all([tx.get(oldRef),tx.get(newRef)]);
  const old=oldSnap.data(),next=newSnap.data();
  assert.equal(old.status,'OUT');assert.ok(['READY','FAULT','CHARGING'].includes(next.status));
  const oldState={status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'BATTERY_EMPTY',faultDetail:'Hết pin trong ca trực',battery:'EMPTY',heldSince:null,version:old.version+1,lastEventId:oldEv.id,updatedAt:serverTimestamp()};
  const newState={status:'OUT',holderUid:uid,holderName:names[uid],shift:'AM',faultCode:next.faultCode,faultDetail:next.faultDetail,battery:'LOW',heldSince:serverTimestamp(),version:next.version+1,lastEventId:newEv.id,updatedAt:serverTimestamp()};
  tx.update(oldRef,oldState);
  tx.update(newRef,newState);
  tx.set(oldEv,event(uid,'SWAP_OUT',oldCode,'OUT','READY',oldState.version,{
   personUid:uid,personName:names[uid],reasonCode:'BATTERY_EMPTY',
   details:'Hết pin trong ca trực',relatedDeviceCode:newCode,swapId
  }));
  tx.set(newEv,event(uid,'SWAP_IN',newCode,next.status,'OUT',newState.version,{
   personUid:uid,personName:names[uid],reasonCode:'BATTERY_EMPTY',
   details:'Thay máy do bộ cũ hết pin',relatedDeviceCode:oldCode,swapId
  }));
 });
}
async function main(){
 await seedUsers();
 // Metadata-only diagnostics: staff write their own latest record, only ADMIN reads.
 const incidents='sags_save_incidents_v1';
 const row=uid=>({uid,kind:'LOCAL_SAVE_FAIL',cause:'QUOTA',atMs:Date.now(),sessionId:'F1',assignmentId:'A1',flightId:'VN123',opDate:'2026-12-08',build:'V1.61',os:'iOS',browser:'Safari',online:true,hidden:false,localBlocked:true,idbAvailable:true,cloudReady:true,receivedAt:serverTimestamp()});
 const incident=(actorUid,docUid)=>doc(getDb(actorUid),incidents,docUid);
 await assertSucceeds(setDoc(incident('alice','alice'),row('alice')));
 await assertSucceeds(setDoc(incident('alice','alice'),{...row('alice'),account:'ALICE',trace:'1796700000000:NA:-1;1796700001000:SAVE:35;1796700002000:SAVE_FAIL:-1'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),trace:'1796700000000:PRIVATE:1'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),trace:'1796700000000:SAVE:SECRET'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),trace:Array(13).fill('1796700000000:SAVE:35').join(';')}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),account:'A'.repeat(97)}));
 await assertSucceeds(setDoc(incident('alice','alice'),{...row('alice'),cause:'VERIFY'}));
 await assertFails(setDoc(incident('alice','bob'),row('bob')));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),uid:'bob'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),signature:'sensitive'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),kind:'unknown'}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),sessionId:'x'.repeat(97)}));
 await assertFails(setDoc(incident('alice','alice'),{...row('alice'),receivedAt:new Date(0)}));
 await assertFails(setDoc(incident('inactive','inactive'),row('inactive')));
 await assertFails(setDoc(incident('radioManager','radioManager'),row('radioManager')));
 await assertFails(setDoc(incident(null,'alice'),row('alice')));
 await assertFails(getDoc(incident('alice','alice')));
 await assertFails(getDocs(collection(getDb('bob'),incidents)));
 await assertFails(getDocs(collection(getDb('radioManager'),incidents)));
 await assertFails(getDoc(incident(null,'alice')));
 await assertSucceeds(getDocs(collection(getDb('admin'),incidents)));
 await assertFails(deleteDoc(incident('alice','alice')));
 await assertSucceeds(deleteDoc(incident('admin','alice')));
 console.log('V1.61 incident rules emulator PASS');
 await assertFails(getDoc(doc(getDb(),root,'DH01')));
 await assertFails(getDoc(doc(getDb('inactive'),root,'DH01')));
 await assertFails(createRadio('alice','DH02')); // staff must not initialize asset master
 await assertSucceeds(createRadio('admin','DH01'));
 // A normal DH retains its flight role and gets monitoring only when AD grants it.
 await assertFails(getDocs(collection(getDb('radioGranted'),audit)));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'users','radioGranted'),{
  featureOverridesV485:{RADIO_MANAGE:true}
 }));
 await assertSucceeds(getDocs(collection(getDb('radioGranted'),audit)));
 await assertFails(getDoc(doc(getDb('radioGranted'),'users','admin')));
 await assertFails(createRadio('radioGranted','DH44')); // radio grant is not ADMIN
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'users','radioGranted'),{
  featureOverridesV485:{}
 }));
 await assertFails(getDocs(collection(getDb('radioGranted'),audit))); // revocation
 // RADIO_MANAGER can monitor radios but cannot read operational/business data.
 await assertSucceeds(getDoc(doc(getDb('radioManager'),root,'DH01')));
 await assertSucceeds(getDoc(doc(getDb('radioManager'),'users','radioManager')));
 await assertFails(getDoc(doc(getDb('radioManager'),'users','admin')));
 await assertFails(getDoc(doc(getDb('radioManager'),'sags_handovers','FLIGHT_TEST')));
 await assertFails(setDoc(doc(getDb('radioManager'),'sags_handovers','FLIGHT_TEST'),{kind:'airline_final_form'}));
 await assertFails(getDoc(doc(getDb('radioInactive'),root,'DH01')));
 await assertFails(createRadio('radioManager','DH20'));
 await assertFails(deleteDoc(doc(getDb('radioManager'),root,'DH01')));
 await assertSucceeds(createRadio('admin','DH07'));
 // Self-signing remains available, but no ability to impersonate another holder.
 await assertSucceeds(transition('radioManager','DH07','ISSUE',{
  status:'OUT',holderUid:'radioManager',holderName:names.radioManager,shift:'AM',
  faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertFails(transition('alice','DH07','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertSucceeds(transition('radioManager','DH07','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertSucceeds(getDocs(collection(getDb('radioManager'),audit)));
 // V2.2 high-quality photo is an immutable, private atomic companion to
 // the existing receipt; old readers continue reading event.signature.
 await assertSucceeds(createRadio('admin','DH09'));
 const proofId=await assertSucceeds(transition('alice','DH09','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',
  faultCode:'',faultDetail:'',battery:'GOOD'
 },{fullProof:jpegWithin(700000),signature:jpegWithin(44000)}));
 const proofDb='sags_radio_proofs_v22';
 await assertSucceeds(getDoc(doc(getDb('admin'),proofDb,proofId)));
 await assertSucceeds(getDoc(doc(getDb('radioManager'),proofDb,proofId)));
 await assertFails(getDoc(doc(getDb('radioInactive'),proofDb,proofId)));
 await assertFails(getDocs(collection(getDb('radioManager'),proofDb)));
 await assertSucceeds(getDoc(doc(getDb('alice'),proofDb,proofId)));
 await assertFails(getDoc(doc(getDb('bob'),proofDb,proofId)));
 await assertFails(getDoc(doc(getDb(),proofDb,proofId)));
 await assertFails(getDocs(collection(getDb('alice'),proofDb)));
 await assertFails(updateDoc(doc(getDb('alice'),proofDb,proofId),{image:'FAKE'}));
 await assertFails(deleteDoc(doc(getDb('admin'),proofDb,proofId)));
 await assertFails(setDoc(doc(getDb('alice'),proofDb,'FAKE_EVENT'),{
  schemaVersion:2,eventId:'FAKE_EVENT',actorUid:'alice',deviceCode:'DH09',
  action:'ISSUE',capturedAtMs:Date.now(),image:'data:image/jpeg;base64,'+'A'.repeat(18000)
 }));
 await assertFails(transition('radioManager','DH09','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 const returnDevice={status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'};
 await assertFails(transition('alice','DH09','RETURN',returnDevice,{
  fullProof:jpegWithin(701000),signature:jpegWithin(44000)
 }));
 assert.equal((await getDoc(d('DH09'))).data().status,'OUT','rejected evidence leaves custody intact');
 const returnId=await assertSucceeds(transition('alice','DH09','RETURN',returnDevice,{
  fullProof:jpegWithin(235000),signature:jpegWithin(44000)
 }));
 assert.equal((await getDoc(doc(getDb('admin'),proofDb,returnId))).data().image.length,jpegWithin(235000).length);
 assert.equal((await getDoc(d('DH09'))).data().lastEventId,returnId);
 // Legacy DH10 scenario: old non-battery fault + low battery + blank fault details.
 // The old client added a new battery description on RETURN while keeping MIC,
 // which Firestore correctly rejects as a mismatched historical fault update.
 await assertSucceeds(createRadio('admin','DH10'));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH10'),{
  faultCode:'MIC',faultDetail:'',battery:'LOW'
 }));
 await assertSucceeds(transition('alice','DH10','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',
  faultCode:'MIC',faultDetail:'',battery:'LOW'
 }));
 await assertFails(transition('alice','DH10','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',
  faultCode:'MIC',faultDetail:'Pin yếu/hết pin đã được ghi nhận trước đó',battery:'LOW'
 }));
 assert.equal((await getDoc(d('DH10'))).data().status,'OUT','Rejected return must keep DH10 in custody');
 await assertSucceeds(transition('alice','DH10','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',
  faultCode:'MIC',faultDetail:'',battery:'LOW'
 }));
 assert.equal((await getDoc(d('DH10'))).data().status,'READY');
 // V1.64: old devices with missing/null fault fields, not real faults.
 await assertSucceeds(createRadio('admin','DH41'));
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),root,'DH41'),{...baseDevice('DH41','OLD'),faultCode:null,faultDetail:null}));
 await assertSucceeds(transition('alice','DH41','ISSUE',{status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH41'),{faultCode:null,faultDetail:null,battery:'LOW'}));
 await assertFails(transition('bob','DH41','RETURN',{status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'BATTERY_WEAK',faultDetail:'Pin yếu',battery:'LOW'}));
 await assertSucceeds(transition('alice','DH41','RETURN',{status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'BATTERY_WEAK',faultDetail:'Pin yếu',battery:'LOW'}));
 await env.withSecurityRulesDisabled(async c=>{const d={...baseDevice('DH42','OLD')};delete d.faultCode;delete d.faultDetail;await setDoc(doc(c.firestore(),root,'DH42'),d)});
 await assertSucceeds(transition('alice','DH42','ISSUE',{status:'OUT',holderUid:'alice',holderName:names.alice,shift:'PM',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH42'),{faultCode:'MIC',faultDetail:null}));
 await assertFails(transition('alice','DH42','RETURN',{status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await assertSucceeds(transition('alice','DH42','RETURN',{status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'MIC',faultDetail:'',battery:'GOOD'}));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH42'),{faultCode:'MIC',faultDetail:'Lỗi mic vẫn cần theo dõi'}));
 await assertFails(transition('alice','DH42','ISSUE',{status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',faultCode:'MIC',faultDetail:'',battery:'GOOD'}));
 console.log('V1.64 legacy empty fault fields accepted, real faults and ownership protected');
 await assertSucceeds(getDoc(doc(getDb('alice'),root,'DH01')));
 await assertSucceeds(transition('alice','DH01','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',
  faultCode:'',faultDetail:'',battery:'GOOD'},{signature:'data:image/jpeg;base64,'+'A'.repeat(180)}));
 await assertFails(transition('bob','DH01','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await assertSucceeds(transition('alice','DH01','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await assertSucceeds(transition('alice','DH01','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'PM',faultCode:'',faultDetail:'',battery:'GOOD'}));
 await assertFails(transition('alice','DH01','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'LOW'}));
 await assertSucceeds(transition('alice','DH01','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'BATTERY_WEAK',faultDetail:'Pin yếu ghi nhận',battery:'LOW'}));
 await assertFails(transition('alice','DH01','RELEASE',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'}, {signature:'',details:'Đã sạc và kiểm tra đạt'}));
 await assertSucceeds(transition('admin','DH01','RELEASE',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'LOW'}, {signature:'',details:'Đã tiếp nhận và xử lý thông tin lỗi'}));
 await assertFails(updateDoc(doc(getDb('alice'),root,'DH01'),{label:'HACK'}));
 const own=query(collection(getDb('alice'),audit),where('actorUid','==','alice'));
 await assertSucceeds(getDocs(own));
 await assertFails(getDocs(collection(getDb('alice'),audit))); // cannot dump all signatures
 await assertSucceeds(getDocs(collection(getDb('admin'),audit)));
 const one=await getDocs(own);
 assert(one.docs.length>=3);
 await assertFails(updateDoc(one.docs[0].ref,{details:'Sửa lịch sử trái phép'}));
 await assertFails(deleteDoc(one.docs[0].ref));
 await assertFails(setDoc(doc(getDb('alice'),'sags_radio_mail_runs_v1','daily_2026-11-01'),{status:'SENT'}));
 const initial=(await getDoc(doc(getDb('admin'),root,'DH01'))).data();
 assert.equal(initial.status,'READY');
 assert.equal(initial.version,5);
 // Low battery is advisory and cannot prevent receipt, even though the user must inspect it.
 await assertSucceeds(createRadio('admin','DH02'));
 await assertSucceeds(transition('bob','DH02','ISSUE',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',faultCode:'',faultDetail:'',battery:'LOW'
 }));
 await assertSucceeds(transition('bob','DH02','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertSucceeds(transition('alice','DH01','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',faultCode:'',faultDetail:'',battery:'GOOD'
 },{signature:'data:image/png;base64,'+'b'.repeat(180)}));
 // An old CHARGING record can be received as the second leg of an atomic swap.
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH02'),{
  status:'CHARGING',faultCode:'CHARGING',faultDetail:'Ghi nhận lỗi sạc từ phiên bản cũ'
 }));
 await assertSucceeds(atomicSwap('alice','DH01','DH02'));
 const old=(await getDoc(doc(getDb('admin'),root,'DH01'))).data();
 const newer=(await getDoc(doc(getDb('admin'),root,'DH02'))).data();
 assert.equal(old.status,'READY');
 assert.equal(old.faultCode,'BATTERY_EMPTY','Fault details remain visible but not isolated');
 assert.equal(old.version,7);
 assert.equal(newer.status,'OUT');
 assert.equal(newer.holderUid,'alice');
 assert.equal(newer.battery,'LOW');
 assert.equal(newer.faultCode,'CHARGING');
 assert.equal(newer.version,3);
 await assertFails(transition('bob','DH02','ISSUE',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',faultCode:'',faultDetail:'',battery:'GOOD'
 }));

 // Fault reports must never alter current custody or require an admin unlock.
 await assertSucceeds(createRadio('admin','DH03'));
 await assertSucceeds(transition('alice','DH03','REPORT',{
  status:'READY',holderUid:'',holderName:'',shift:'',
  faultCode:'MIC',faultDetail:'Micro rè, kiểm tra sau',battery:'LOW'
 },{details:'Micro rè, kiểm tra sau'}));
 assert.equal((await getDoc(d('DH03'))).data().status,'READY');
 await assertSucceeds(transition('bob','DH03','ISSUE',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',
  faultCode:'MIC',faultDetail:'Micro rè, kiểm tra sau',battery:'LOW'
 }));
 const received=(await getDoc(d('DH03'))).data();
 await assertFails(transition('alice','DH03','REPORT',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',
  faultCode:'PTT',faultDetail:'Lỗi nút PTT',battery:'LOW'
 },{details:'Lỗi nút PTT'}));
 await assertFails(transition('bob','DH03','REPORT',{
  status:'READY',holderUid:'',holderName:'',shift:'',
  faultCode:'PTT',faultDetail:'Lỗi nút PTT',battery:'LOW'
 },{details:'Không được tự động trả máy'}));
 await assertSucceeds(transition('bob','DH03','REPORT',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',
  faultCode:'PTT',faultDetail:'Lỗi nút PTT',battery:'LOW'
 },{details:'Lỗi nút PTT'}));
 const reported=(await getDoc(d('DH03'))).data();
 assert.equal(reported.status,'OUT');
 assert.equal(reported.holderUid,'bob','Reporting a defect must preserve the current owner');
 assert.equal(reported.holderName,names.bob);
 assert.equal(reported.shift,'AM');
 assert.equal(reported.heldSince.toMillis(),received.heldSince.toMillis());
 assert.ok(reported.updatedAt.toMillis()>reported.heldSince.toMillis());
 await assertSucceeds(transition('bob','DH03','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',
  faultCode:'PTT',faultDetail:'Lỗi nút PTT',battery:'LOW'
 }));
 await assertSucceeds(transition('alice','DH03','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'PM',
  faultCode:'PTT',faultDetail:'Lỗi nút PTT',battery:'LOW'
 }));
 // A lost device is physically unavailable, unlike a damaged one.
 await assertSucceeds(createRadio('admin','DH04'));
 await assertSucceeds(transition('alice','DH04','REPORT',{
  status:'LOST',holderUid:'',holderName:'',shift:'',
  faultCode:'LOST',faultDetail:'Mất thiết bị cần xác minh',battery:'UNKNOWN'
 },{details:'Mất thiết bị cần xác minh'}));
 await assertFails(transition('bob','DH04','ISSUE',{
  status:'OUT',holderUid:'bob',holderName:names.bob,shift:'AM',
  faultCode:'LOST',faultDetail:'Mất thiết bị cần xác minh',battery:'GOOD'
 }));

 await assertFails(transition('bob','DH04','RELEASE',{...returnDevice,battery:'UNKNOWN'},
  {details:'Xác nhận đã tìm thấy bộ đàm tại phòng trực'}));
 await assertSucceeds(transition('admin','DH04','RELEASE',{...returnDevice,battery:'UNKNOWN'},
  {details:'Xác nhận đã tìm thấy bộ đàm tại phòng trực'}));
 await assertSucceeds(createRadio('admin','DH05'));
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),root,'DH05'),{
  status:'FAULT',faultCode:'AUDIO',faultDetail:'Loa rè'
 }));
 const contenders=await Promise.allSettled([[ 'alice','PM'],['bob','AM']].map(([uid,shift])=>
  transition(uid,'DH05','ISSUE',{status:'OUT',holderUid:uid,holderName:names[uid],shift,
   faultCode:'AUDIO',faultDetail:'Loa rè',battery:'EMPTY'})
 ));
 assert.equal(contenders.filter(result=>result.status==='fulfilled').length,1);
 assert.equal(contenders.find(result=>result.status==='rejected').reason.code,'permission-denied');


// AD/RADIO_MANAGER may move only unheld, non-lost stock. All moves are immutable.
 console.log('[STOCK-PHASE] before positive #1: '+"await assertSucceeds(createRadio('admin','DH51'));");
 await assertSucceeds(createRadio('admin','DH51'));
 await assertFails(transition('alice','DH51','STORE',{stockStatus:'IN_STORE'},
  {shift:'',reasonCode:'',details:'Nhân viên không được cất kho',personUid:'',personName:''}));
 console.log('[STOCK-PHASE] before positive #2: '+"await assertSucceeds(transition('radioManager','DH51','STORE',{stockStatus:'IN_STORE'},");
 await assertSucceeds(transition('radioManager','DH51','STORE',{stockStatus:'IN_STORE'},
  {shift:'',reasonCode:'',details:'Dư máy, đưa vào kho dự phòng',personUid:'',personName:''}));
 assert.equal((await getDoc(d('DH51'))).data().stockStatus,'IN_STORE');
 await assertFails(transition('alice','DH51','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertFails(transition('bob','DH51','DEPLOY',{stockStatus:'IN_SERVICE'},
  {shift:'',reasonCode:'',details:'Nhân viên không được xuất kho',personUid:'',personName:''}));
 await assertFails(transition('radioManager','DH51','DEPLOY',{
  stockStatus:'IN_SERVICE',status:'OUT',holderUid:'radioManager',holderName:names.radioManager,shift:'AM'
 },{shift:'',reasonCode:'',details:'Không thể vừa xuất kho vừa nhận máy',personUid:'',personName:''}));
 console.log('[STOCK-PHASE] before positive #3: '+"await assertSucceeds(transition('admin','DH51','DEPLOY',{stockStatus:'IN_SERVICE'},");
 await assertSucceeds(transition('admin','DH51','DEPLOY',{stockStatus:'IN_SERVICE'},
  {shift:'',reasonCode:'',details:'Thiếu máy trực ca, xuất bổ sung',personUid:'',personName:''}));
 console.log('[STOCK-PHASE] before positive #4: '+"await assertSucceeds(transition('alice','DH51','ISSUE',{");
 await assertSucceeds(transition('alice','DH51','ISSUE',{
  status:'OUT',holderUid:'alice',holderName:names.alice,shift:'AM',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 await assertFails(transition('radioManager','DH51','STORE',{stockStatus:'IN_STORE'},
  {shift:'',reasonCode:'',details:'Không được cất máy đang có người giữ',personUid:'',personName:''}));
 console.log('[STOCK-PHASE] before positive #5: '+"await assertSucceeds(transition('alice','DH51','RETURN',{");
 await assertSucceeds(transition('alice','DH51','RETURN',{
  status:'READY',holderUid:'',holderName:'',shift:'',faultCode:'',faultDetail:'',battery:'GOOD'
 }));
 console.log('[STOCK-PHASE] before positive #6: '+"await assertSucceeds(transition('radioManager','DH51','STORE',{stockStatus:'IN_STORE'},");
 await assertSucceeds(transition('radioManager','DH51','STORE',{stockStatus:'IN_STORE'},
  {shift:'',reasonCode:'',details:'Dư máy sau ca, nhập kho an toàn',personUid:'',personName:''}));
 console.log('[STOCK-PHASE] before positive #7: '+"await assertSucceeds(createRadio('admin','DH52'));");
 await assertSucceeds(createRadio('admin','DH52'));
 console.log('[STOCK-PHASE] before positive #8: '+"await assertSucceeds(transition('alice','DH52','REPORT',{status:'READY',faultCode:'MIC',faultDe");
 await assertSucceeds(transition('alice','DH52','REPORT',{status:'READY',faultCode:'MIC',faultDetail:'Micro rè trong ca',battery:'GOOD'},
  {details:'Micro rè trong ca'}));
 console.log('[STOCK-PHASE] before positive #9: '+"await assertSucceeds(transition('radioManager','DH52','STORE',{stockStatus:'IN_STORE'},");
 await assertSucceeds(transition('radioManager','DH52','STORE',{stockStatus:'IN_STORE'},
  {shift:'',reasonCode:'',details:'Dư máy có ghi lỗi, cất kho',personUid:'',personName:''}));
 assert.equal((await getDoc(d('DH52'))).data().faultCode,'MIC');
 console.log('[STOCK-PHASE] before positive #10: '+"await assertSucceeds(transition('radioManager','DH52','DEPLOY',{stockStatus:'IN_SERVICE'},");
 await assertSucceeds(transition('radioManager','DH52','DEPLOY',{stockStatus:'IN_SERVICE'},
  {shift:'',reasonCode:'',details:'Xuất máy ghi nhận lỗi để tiếp tục sử dụng',personUid:'',personName:''}));
 assert.equal((await getDoc(d('DH52'))).data().faultCode,'MIC');
 const stockEvents=await getDocs(query(collection(getDb('radioManager'),audit),where('action','==','STORE')));
 assert(stockEvents.size>=1);
 await assertFails(deleteDoc(stockEvents.docs[0].ref));

 console.log('Firebase emulator PASS: signed custody, roles, stock moves, immutable audit');
}
try{await main()}finally{await env.cleanup()}
