'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
function harness(){
 let seq=0;const intervals=new Map(),timeouts=new Map(),events={},docs={};
 const c={console,document:{hidden:false,visibilityState:'visible',readyState:'loading',addEventListener:(k,f)=>(docs[k]??=[]).push(f)},addEventListener:(k,f)=>(events[k]??=[]).push(f),setInterval:(f,ms)=>{intervals.set(++seq,{f,ms});return seq},clearInterval:i=>intervals.delete(i),setTimeout:(f,ms)=>{timeouts.set(++seq,{f,ms});return seq},clearTimeout:i=>timeouts.delete(i)};
 c.root=c;c.window=c;vm.createContext(c);
 const event=k=>(events[k]||[]).forEach(f=>f()),doc=k=>(docs[k]||[]).forEach(f=>f()),hide=()=>{c.document.hidden=true;c.document.visibilityState='hidden';doc('visibilitychange')},show=()=>{c.document.hidden=false;c.document.visibilityState='visible';doc('visibilitychange')};
 return {c,intervals,timeouts,event,doc,hide,show,tick:()=>[...intervals.values()].forEach(x=>x.f())};
}
{
 const h=harness(),c=h.c;let snapshots=0,polls=0,badges=0,network=0;
 Object.assign(c,{statusTimer:0,ensureUi(){},patchUpdates(){},status:()=>badges++,networkStatus:()=>network++,currentManual:()=>false,currentQuick:()=>false,photoBusy:false,persistChangedCore:()=>polls++,snapshotAllEditors:()=>snapshots++});
 const s=read('app/modules/stability.v6-core.js');vm.runInContext(s.slice(s.indexOf('  function stopStatusPoll(){'),s.lastIndexOf('})(window);')),c);
 h.doc('DOMContentLoaded');assert.equal(h.intervals.size,1);assert.equal([...h.intervals.values()][0].ms,2000);
 h.tick();assert.equal(polls,1);assert.equal(network,1);
 h.hide();assert.equal(snapshots,1);assert.equal(h.intervals.size,0);for(let i=0;i<60;i++)h.tick();assert.equal(polls,1);
 h.event('pagehide');assert.equal(snapshots,2);h.event('blur');h.doc('freeze');assert.equal(snapshots,4);
 h.show();h.event('pageshow');h.show();assert.equal(h.intervals.size,1);h.tick();assert.equal(polls,2);
 c.photoBusy=true;h.tick();assert.equal(polls,2,'photo operation remains protected');assert(badges>0);
}
{
 const h=harness(),c=h.c;let full=0,checks=0,queued=[],wakes=0;const pendingMirrors=new Map([['A',{full:true,ids:new Set(['OLD'])}]]);
 Object.assign(c,{S:String,accountScope:()=> 'A',pendingMirrors,loggedIn:()=>true,diagStartup(){},traceInstall(){},installShadowWriteHook(){},ensureUi(){},scheduleFullMirrorIfDue(){full++},warnActiveReset(){checks++},currentFlightSessionMeta:()=>({id:'F1'}),scheduleMirror:(reason,delay,ids)=>{queued.push({reason,delay,ids:[...ids]});for(const id of ids)pendingMirrors.get('A').ids.add(id)},armMirror:()=>wakes++});
 const s=read('app/modules/indexeddb-flight-store.v1.js');vm.runInContext(s.slice(s.indexOf('  let maintenanceTimer=0;'),s.indexOf('  function mirrorLabel(rep)'))+';start();',c);
 assert.equal(h.intervals.size,1);assert.equal([...h.intervals.values()][0].ms,30000);h.tick();assert.equal(full,2);
 h.hide();assert.equal(h.intervals.size,0);assert.equal(queued.length,1);assert.deepEqual(queued[0].ids,['F1']);assert.equal(queued[0].delay,0);assert(pendingMirrors.get('A').full);assert(pendingMirrors.get('A').ids.has('OLD'));assert(pendingMirrors.get('A').ids.has('F1'));
 const n=full;h.tick();h.event('pageshow');h.event('sags:flightchange');for(const t of h.timeouts.values())t.f();assert.equal(full,n);assert.equal(checks,1);assert.equal(h.intervals.size,0);
 h.show();assert.equal(wakes,1);assert.equal(h.intervals.size,1);h.event('pageshow');assert.equal(h.intervals.size,1);h.event('pagehide');assert.equal(h.intervals.size,0);
}
{
 const h=harness(),c=h.c,frames=[];let painted=0,refresh=0,removed=0;
 const shown={visible:true},hidden={visible:false};
 const canvases=[{parentElement:shown,width:1241,height:1755,remove(){throw Error('visible canvas removed')}},{parentElement:hidden,width:1241,height:1755,remove(){removed++}}];
 const paintedPages=new WeakMap(canvases.map(x=>[x,{}]));
 Object.assign(c,{paintedPages,visiblePage:p=>p.visible,registry:{forms:[{}]},paintQueued:false,refreshRegistry:()=>refresh++,managedPages:()=>[1],paintPage:()=>painted++,requestAnimationFrame:f=>frames.push(f)});
 c.document.querySelectorAll=()=>canvases;
 const s=read('app/modules/form-registry-runtime.v647.js');vm.runInContext(s.slice(s.indexOf('function releaseHiddenCanvases(){'),s.indexOf('function installCanonicalStyle(){')),c);
 c.queuePaint();c.queuePaint();assert.equal(frames.length,1);
 h.hide();frames.shift()();assert.equal(painted,0);assert.equal(refresh,0);assert.equal(removed,0);
 c.queuePaint();assert.equal(frames.length,0);
 h.show();c.queuePaint();frames.shift()();assert.equal(painted,1);assert.equal(removed,1);assert.equal(canvases[0].width,1241);assert.equal(canvases[1].width,1);assert.equal(canvases[1].height,1);assert.equal(paintedPages.has(canvases[1]),false);
 assert(s.includes("document.addEventListener('visibilitychange',()=>{if(!document.hidden)queuePaint()})"));
}
console.log('V1.58 foreground lifecycle: no background periodic timers, final snapshot preserved, pending IDB work retained, no duplicate timers on resume, hidden paint skipped, offscreen canvas backing store released');
