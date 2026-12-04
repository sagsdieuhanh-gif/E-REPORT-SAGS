'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const lookup=fs.readFileSync('app/modules/radio-device-lookup.v1.js','utf8');
const radio=fs.readFileSync('app/modules/radio-custody.v1.js','utf8');
const rules=fs.readFileSync('firebase/firestore.rules','utf8');
const pause=()=>new Promise(resolve=>setImmediate(resolve));
const ms=t=>Date.parse('2026-12-04T'+t+':00+07:00');
const event=(id,action,time,actor,holder,code='DH01')=>({
 id,data:()=>({at:{toMillis:()=>ms(time)},action,deviceCode:code,
  actorUid:actor,actorName:'Ký '+actor,personUid:holder,personName:'Giữ '+holder,
  shift:'AM',deviceVersion:1,signature:'data:image/jpeg;base64,/9j/AA==',details:'Đã kiểm tra'})});
function harness(authorized=true){
 const controls={};
 for(const id of ['radioLookupInput','radioLookupSearchBtn','radioLookupCodes',
   'radioLookupState','radioLookupResults','radioLookupMore']){
  controls['#'+id]={value:'',hidden:false,innerHTML:'',textContent:'',
   dataset:{},replaceChildren(){this.innerHTML=''}};
 }
 const host={hidden:false,innerHTML:'',querySelector(selector){
  if(controls[selector])return this.innerHTML.includes('id="radioLookupInput"')?controls[selector]:null;
  if(selector.startsWith('[data-radio-lookup-image'))return null;
  return null;
 }};
 let scans=0;
 const docs=[
  event('ret1','RETURN','09:05','admin','staff-a'),
  event('old1','ISSUE','07:55','staff-a','staff-a'),
  event('other','ISSUE','10:00','staff-b','staff-b','DH02'),
  event('new1','ISSUE','10:10','staff-b','staff-b')
 ];
 const db={collection(name){
  assert.equal(name,'sags_radio_events_v1');
  return {where(field,operator,code){
   assert.equal(field,'deviceCode');
   assert.equal(operator,'==');
   assert.equal(code,'DH01');
   return {limit(n){assert.equal(n,80);return this},
    async get(){
     scans++;
     return{metadata:{fromCache:false},docs:docs.filter(x=>x.data().deviceCode===code)}
    }};
  }};
 }};
 const root={navigator:{onLine:true},requestAnimationFrame(cb){cb()}};
 const sandbox={window:root,console,Promise,Intl,Date,Map,Set};
 vm.runInNewContext(lookup,sandbox);
 const api=root.SAGSRadioDeviceLookupV1;
 api.mount({host,devices:()=>[{code:'DH01'},{code:'DH02'}],
  db:()=>db,currentUser:()=>({uid:'staff'}),canMonitor:()=>authorized});
 return {root,api,host,controls,scans:()=>scans};
}
(async()=>{
 new Function(lookup);
 const env=harness(true);
 const api=env.api;
 assert.equal(api.byNumber('01',['DH01','DH02']),'DH01');
 assert.equal(api.byNumber('DH01',['DH01','DH02']),'DH01');
 assert.equal(api.byNumber('02',['DH01','DH02']),'DH02');
 assert.equal(api.byNumber('999',['DH01','DH02']),'');
 assert.match(env.controls['#radioLookupCodes'].innerHTML,/ĐH 01/);
 env.controls['#radioLookupInput'].value='01';
 env.controls['#radioLookupSearchBtn'].onclick();
 await pause();await pause();
 assert.equal(env.scans(),1,'query only the selected machine, not entire event collection');
 assert.equal(api.currentCode(),'DH01');
 assert.equal(api.hasResult('ret1'),true);
 assert.equal(api.hasResult('other'),false,'never include another machine');
 assert.match(env.controls['#radioLookupState'].textContent,/Đã xác minh 3 sự kiện/);
 const html=env.controls['#radioLookupResults'].innerHTML;
 assert(html.indexOf('new1')>=0&&html.indexOf('ret1')>=0&&html.indexOf('old1')>=0);
 assert(html.indexOf('new1')<html.indexOf('ret1')&&html.indexOf('ret1')<html.indexOf('old1'),
  'client sort only after entire selected machine history was fetched');
 assert.match(html,/Giữ staff-a/);
 assert.match(html,/Ký admin/);
 assert.match(html,/ký hộ/);
 assert.match(html,/data-radio-lookup-image=/,'gallery has photo previews');
 assert.doesNotMatch(html,/Giữ staff-b.*Ký staff-b.*10:00/,'different machine excluded');
 api.stop();
 assert.equal(api.hasResult('ret1'),false,'close/leave erases private result scope');
 const denied=harness(false);
 assert.equal(denied.host.hidden,true,'lookup hidden for non-manager');
 assert.equal(denied.api.hasResult('ret1'),false);
 assert.match(radio,/id="radioLookupTabButton" hidden/,'lookup menu is hidden by default');
 assert.match(radio,/if\(t==='lookup'\)void showRadioLookup\(\)/);
 assert.match(radio,/if\(t!=='lookup'\)root\.SAGSRadioDeviceLookupV1\?\.stop\(\)/);
 assert.match(radio,/root\.SAGSRadioDeviceLookupV1\?\.hasResult\(id\)/);
 assert.match(rules,/match \/sags_radio_events_v1\/\{eventId\}/);
 assert.match(rules,/allow read: if radioMember\(\) && \(radioMonitor\(\) \|\| resource\.data\.actorUid == request\.auth\.uid\)/);
 assert.doesNotMatch(lookup,/indexedDB\.deleteDatabase|localStorage\.clear/);
 assert.doesNotMatch(lookup,/orderBy\(['"]at['"]/,'index-free equality query cannot silently require a composite index');
 console.log('Radio device number lookup, full-machine filtering, chronology, signer/holder, proof gallery and monitor permissions PASS');
})().catch(error=>{console.error(error);process.exitCode=1});
