'use strict';
const fs=require('fs'),assert=require('assert/strict'),vm=require('vm');
const source=fs.readFileSync('app/modules/stability.v6-core.js','utf8');
const start=source.indexOf('let assetJob=null'),end=source.indexOf('  root.sagsPrepareFlightAssets=',start);
let messages=0,replyBuild='B';const worker={postMessage(data,ports){messages++;ports[0].send({ok:true,build:replyBuild,groups:['fsags'],ready:2,total:2})}};
class Channel{constructor(){this.port1={close(){}};this.port2={send:data=>this.port1.onmessage({data})}}}
const context={navigator:{serviceWorker:{getRegistration:async()=>({active:worker})}},document:{querySelector:()=>({content:'B'})},MessageChannel:Channel,setTimeout,clearTimeout};
vm.createContext(context);vm.runInContext(source.slice(start,end)+';this.run=prepareAssets',context);
(async()=>{
 const r=await context.run(['fsags']);assert.equal(r.ok,true);assert.equal(messages,1);
 replyBuild='OLD';const wrong=await context.run(['fsags']);assert.equal(wrong.ok,false);
 context.navigator.serviceWorker.getRegistration=async()=>null;const missing=await context.run(['fsags']);assert.equal(missing.ok,false);
 const shift=source.slice(source.indexOf('root.sagsPrepareShiftOffline='),source.indexOf('function showPending'));
 assert(!shift.includes('alert(msg)'),'shift result must use inline status, not blocking modal');
 const idb=fs.readFileSync('app/modules/indexeddb-flight-store.v1.js','utf8');
 assert(idb.includes('lastFullAttemptByScope.set(scope,Date.now())'));
 assert(idb.includes("scheduleMirror('visibility-hidden',0,active?[active]:[])"));
 console.log('V1.36 active-worker fallback, exact release guard and lightweight background policy PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
