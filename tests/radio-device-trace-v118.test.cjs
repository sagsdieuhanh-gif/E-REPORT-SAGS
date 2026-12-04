'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('app/modules/radio-custody.v1.js','utf8');
const css=fs.readFileSync('app/styles/radio-custody.v1.css','utf8');
assert.match(code,/id="radioTraceTabButton" hidden/);
assert.match(code,/id="radioTraceDevice"/);
assert.match(code,/id="radioTraceMore"/);
assert.match(code,/if\(t==='trace'&&!canMonitor\(currentUser\(\)\)\)t='devices'/);
assert.match(code,/traceButton\.hidden=!admin/);
assert.match(code,/if\(traceBusy\|\|!canMonitor\(currentUser\(\)\)\)return/);
assert.match(code,/\.where\('deviceCode','==',selected\)\.limit\(TRACE_BATCH\+1\)/);
assert.match(code,/\.get\(\{source:'server'\}\)/);
assert.match(code,/traceMore=snap\.docs\.length>TRACE_BATCH/);
assert.match(code,/if\(snap\.metadata\?\.fromCache\)throw/);
assert.match(code,/hasSignature:!!data\.signature,__radioTrace:true/);
assert.match(code,/if\(!e&&canMonitor\(currentUser\(\)\)\)e=traceRows\.find/);
assert.match(code,/load only visible/);
assert.match(css,/\.radioTraceCard\{/);
assert.match(css,/@media\(max-width:560px\).*radioTraceCard/s);
const from=code.indexOf('const TRACE_BATCH=40;');
const to=code.indexOf('function radioShiftDeviceMatrix(',from);
assert(from>0&&to>from,'trace logic area');
const dom={};
for(const id of ['radioTraceDevice','radioTraceMeta','radioTraceList','radioTraceMore']){
 dom[id]={value:id==='radioTraceDevice'?'DH01':'',hidden:false,disabled:false,textContent:'',innerHTML:'',dataset:{}};
}
const serverMs=Date.parse('2026-12-04T08:00:00+07:00');
const event=(id,action,ms)=>({
 id,deviceCode:'DH01',action,shift:'AM',actorUid:'staff-a',actorName:'Người ký',
 personUid:'staff-a',personName:'Người giữ',deviceVersion:Number(id.replace(/\D/g,''))||1,
 signature:'data:image/jpeg;base64,AAAA',details:'',
 at:{toMillis:()=>ms,toDate:()=>new Date(ms)}
});
const row=[event('ev1','ISSUE',serverMs),event('ev2','RETURN',serverMs+5000)];
const pages=[[...row,...Array.from({length:39},(_,i)=>event('ev'+(i+3),'ISSUE',serverMs+i))],[event('ev42','RETURN',serverMs+10000)]];
let queryCalls=0,cursorCalls=0,reads=0,authorized=true;
const fakeDb={
 collection(name){assert.equal(name,'sags_radio_events_v1');return{
   where(field,op,value){assert.deepEqual([field,op,value],['deviceCode','==','DH01']);return this},
   limit(number){assert.equal(number,41);return this},
   startAfter(v){assert(v?.id);cursorCalls++;return this},
   async get(params){
     assert.equal(params.source,'server');
     const items=pages[queryCalls++]||[];
     return {metadata:{fromCache:false},docs:items.map(e=>({id:e.id,data:()=>e}))}
   }
 }}
};
const context={
 EVENTS:'sags_radio_events_v1',TRACE_BATCH:40,traceDeviceCode:'',traceRows:[],traceCursor:null,traceMore:false,traceBusy:false,
 traceToken:0,devices:[{code:'DH01',status:'OUT',holderName:'A'}],
 $:id=>dom[id],canMonitor:()=>authorized,currentUser:()=>({uid:'manager'}),
 connected:true,navigator:{onLine:true},S:v=>String(v??'').trim(),
 notify:()=>{},fs:()=>fakeDb,STATUSES:{OUT:'Đang sử dụng'},ACTS:{ISSUE:'Nhận máy',RETURN:'Trả máy'},
 label:v=>'ĐH '+String(v).replace(/^DH0?/,''),fmt:v=>new Date(v).toISOString(),
 esc:v=>String(v??'').replace(/[&"<>]/g,' '),errText:e=>String(e?.message||e),Date,Number,Map
};
vm.createContext(context);
vm.runInContext(code.slice(from,to)+'\nthis.load=traceLoad;this.render=traceRender;this.reset=traceReset;this.sort=traceSort;',context);
(async()=>{
 await context.load(true);
 assert.equal(context.traceRows.length,40,'first page bounded');
 assert.equal(context.traceMore,true,'more pages recognized');
 assert.equal(context.traceCursor.id,'ev40');
 assert.match(dom.radioTraceList.innerHTML,/Ảnh ký nhận/);
 assert.match(dom.radioTraceList.innerHTML,/data-radio-proof="ev1"/);
 assert.match(dom.radioTraceMeta.textContent,/Chưa hết lịch sử/);
 await context.load(false);
 assert.equal(context.traceRows.length,41,'second batch is appended once');
 assert.equal(context.traceMore,false,'no more when last page short');
 assert.equal(cursorCalls,1,'stable server cursor used');
 assert.equal(reads,0);
 assert.match(dom.radioTraceMeta.textContent,/Đã tải hết lịch sử/);
 context.reset(true);
 assert.equal(context.traceRows.length,0);
 assert.equal(context.traceDeviceCode,'');
 authorized=false;
 dom.radioTraceDevice.value='DH01';
 await context.load(true);
 assert.equal(queryCalls,2,'non monitor never queries the other staff signatures');
 console.log('Device trace: exact-code Firestore query, pagination, server read, photo evidence, admin gate and responsive style PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
