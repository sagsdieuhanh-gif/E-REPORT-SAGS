'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{IDBFactory}=require('fake-indexeddb');
const source=fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8'),db=new IDBFactory(),ss=new Map(),ls=new Map(),sent=new Map();let uid='A',id='F1',now=1796700000000,online=false,role='DH';
const firestore=()=>({collection:()=>({doc:u=>({set:async x=>sent.set(u,x)}),orderBy(){return this},limit(){return this},get:async()=>({forEach:fn=>sent.forEach((x,u)=>fn({id:u,data:()=>({...x,receivedAt:{toMillis:()=>now}})}))})})});firestore.FieldValue={serverTimestamp:()=> 'SERVER'};
function client(){const c={indexedDB:db,Date:class extends Date{static now(){return now}},document:{readyState:'loading',hidden:false,addEventListener(){},querySelector:()=>({content:'V1.62'})},console,navigator:{get onLine(){return online},userAgent:'iPhone Safari'},firebase:{auth:()=>({currentUser:{uid}}),firestore},__sagsGetSession:()=>({role,profile:{username:uid}}),currentFlightSessionMeta:()=>({id,rosterFlightId:'VN123'}),readFlightSessionList:()=>[{id,rosterFlightId:'VN123'}],sessionStorage:{getItem:k=>ss.get(k)??null,setItem:(k,v)=>ss.set(k,v)},localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v)},state:{time:'PRIVATE',signature:'PRIVATE_SIG',empty:'',check:false,images:['PRIVATE_IMAGE']},setTimeout(){return 1},clearTimeout(){}};c.window=c;vm.createContext(c);vm.runInContext(source,c);return c;}
(async()=>{
 let c=client();c.sagsTrace('OPEN');now++;c.sagsTrace('NA');now++;c.sagsTrace('SAVE',c.state);now++;c.sagsTrace('SAVED',c.state);now++;
 id='F2';c.sagsTrace('SIGN');id='F1';uid='B';c.sagsTrace('PHOTO');uid='A';now++;
 c=client();c.sagsTrace('RELOAD');now++;c.sagsTrace('SAVE',c.state);now++;c.sagsTrace('SAVE_FAIL');c.SAGSSaveDiagnostics.record('LOCAL_SAVE_FAIL',{name:'QuotaExceededError'},'F1');await c.SAGSSaveDiagnostics.ownText();
 online=true;assert.equal(await c.SAGSSaveDiagnostics.flush(true),'SENT');const row=sent.get('A');assert.equal(row.account,'A');assert.match(row.trace,/NA:-1/);assert.match(row.trace,/SAVED:3/);assert.match(row.trace,/RELOAD:-1/);assert.match(row.trace,/SAVE_FAIL:-1/);assert(!row.trace.includes('SIGN'));assert(!row.trace.includes('PHOTO'));assert(!JSON.stringify(row).includes('PRIVATE'));
 assert.match(await c.SAGSSaveDiagnostics.ownText(),/Truy vết/);role='AD';assert.match(await c.SAGSSaveDiagnostics.adminText(),/UID A/);
 uid='C';online=false;for(let i=0;i<40;i++){now++;c.sagsTrace('QUICK')}now++;c.SAGSSaveDiagnostics.record('PARTIAL_LOSS');await c.SAGSSaveDiagnostics.ownText();online=true;await c.SAGSSaveDiagnostics.flush(true);assert.equal(sent.get('C').trace.split(';').length,12);assert.equal(JSON.parse(ss.get('sags-save-trace-v1::C')).length,32);assert.match(await c.SAGSSaveDiagnostics.ownText(),/DẤU HIỆU/);
 const rules=fs.readFileSync('firebase/firestore.rules','utf8');assert.match(rules,/request.resource.data.trace.size\(\) <= 768/);assert(rules.includes("'receivedAt','account','trace'"));
 console.log('V1.62 trace: per-account/session isolation, reload continuity, value-free counts, bounded trace, incident upload and severity PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

// The actual persist wrapper preserves this, args, return and thrown errors.
{
 const events=[],incidents=[];let shouldThrow=false,result=false,called=0;
 const c={S:String,diagUid:()=> 'A',traceEvent:(...args)=>events.push(args),diagRecord:(...args)=>incidents.push(args),state:{x:'SECRET'},persist:function(x){called++;assert.equal(x,7);if(shouldThrow)throw Error('quota');return result},currentFlightSessionMeta:()=>({id:'F1'})};c.root=c;vm.createContext(c);vm.runInContext(source.slice(source.indexOf('  function traceInstall(){'),source.indexOf('  root.sagsTrace=traceEvent;'))+';traceInstall();traceInstall();',c);
 assert.equal(c.persist(7),false);assert.equal(called,1);assert.equal(events.at(-1)[0],'SAVE_FAIL');assert.equal(incidents.length,1);result=undefined;assert.equal(c.persist(7),undefined);assert.equal(events.at(-1)[0],'SAVED');shouldThrow=true;assert.throws(()=>c.persist(7),/quota/);assert.equal(incidents.length,2);assert.equal(called,3);
}
