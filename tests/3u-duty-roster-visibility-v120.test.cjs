'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app/boot/11-v476-core.js','utf8');
const a=source.indexOf('function v120ThreeUActiveContext(){');
const b=source.indexOf('window.v476Refresh3UButton=function(){',a);
assert.ok(a>=0&&b>a,'V1.20 roster context must exist');
const gate=source.slice(a,b);
function check(overrides={}){
 const meta={id:'f1',name:'3U8374 / 8375',rosterAssignmentId:'a1',rosterOpDate:'2026-12-05',
   rosterFlightId:'fid1',rosterOwner:'kiennt',rosterSourceColumn:'Grnd_Cor',...overrides.meta};
 const row={active:true,user:'kiennt',flightId:'fid1',opDate:'2026-12-05',sourceColumn:'Grnd_Cor',...overrides.row};
 const elements={roleHomeIdle:{id:'roleHomeIdle',hidden:false,style:{display:overrides.home?'block':'none'}},
   roleLoginModal:{id:'roleLoginModal',hidden:false,style:{display:'none'}},
   ...(overrides.modal?{fwcModal:{id:'fwcModal',hidden:false,style:{display:'flex'},classList:{contains:()=>true},getAttribute:()=>null}}:{})};
 const doc={body:{classList:{contains:k=>k==='v157-authenticated'?!overrides.loggedOut:k==='v157-home'?!!overrides.home:false}},
   getElementById:id=>elements[id]||null,
   querySelector:()=>overrides.noSheet?null:{style:{display:'block'}}};
 const w={__sagsGetSession:()=>({role:overrides.role||'DH',profile:{username:overrides.user||'kiennt'}}),
   normalizePersonalUsername:x=>String(x).toLowerCase(),
   sagsV478GetAssignmentFast:()=>overrides.noRow?null:row};
 const ctx={window:w,document:doc,currentFlightSessionMeta:()=>meta,
   activeFlightSessionId:overrides.activeId||'f1',activeFormGroup:overrides.group||'fsags',
   getComputedStyle:el=>({display:el.style?.display||'block',visibility:'visible'})};
 return vm.runInNewContext(gate+'\n v120ThreeUActiveContext()',ctx);
}
assert.equal(check(),true,'assigned DH on open 3U form');
assert.equal(check({role:'AD'}),false,'AD is not the assigned DH operator');
assert.equal(check({role:'CBTT'}),false,'other roles are excluded');
assert.equal(check({user:'other'}),false,'other DH users are excluded');
assert.equal(check({home:true}),false,'hide on home');
assert.equal(check({modal:true}),false,'hide on My Flight overlay');
assert.equal(check({noSheet:true}),false,'not outside a form');
assert.equal(check({group:'bbbt'}),false,'only Ramp forms');
assert.equal(check({meta:{name:'VJ123/VJ124'}}),false,'only 3U');
assert.equal(check({meta:{rosterAssignmentId:''}}),false,'no roster assignment');
assert.equal(check({meta:{rosterOwner:'other'}}),false,'not another owner');
assert.equal(check({meta:{rosterSourceColumn:'Grnd_Ls'}}),false,'not CBTT');
assert.equal(check({row:{active:false}}),false,'revoked roster assignment');
assert.equal(check({row:{user:'other'}}),false,'reassigned roster owner');
assert.equal(check({activeId:'f2'}),false,'not another open flight');
assert.equal(check({loggedOut:true}),false,'not after logout');
assert.equal(check({noRow:true}),true,'owned roster session while live cache loads');
for(const name of ['v476Open3UComposer','v479Open3UActions','v479Share3U','v476Copy3UReport'])
 {const start=source.indexOf('window.'+name+'=');assert.ok(start>=0,'missing action '+name);assert.ok(source.slice(start,start+260).includes('v120ThreeUActiveContext()'),'gate 3U action '+name);}
assert.match(source,/button\.classList\.toggle\("ready",show\)/);
assert.match(source,/actions\.setAttribute\("aria-hidden","true"\)/);
assert.match(source,/document\.addEventListener\("click",\(\)=>setTimeout\(v476Refresh3UButton,60\),true\)/);
console.log('3U V1.20 DH roster-only form visibility and action guard PASS');
