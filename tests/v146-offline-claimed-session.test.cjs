'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const s=fs.readFileSync('app/modules/stability.v6-core.js','utf8'),start=s.indexOf('  const offlineOwner='),end=s.indexOf('  let shiftBusy=false;',start);
let uid='U1',owner='A',date='2026-12-06',online=true,now=Date.parse(date+'T10:00:00+07:00'),active='',opens=0,reads=0,radio=0;
const data=new Map(),group='fsags',item={assignmentId:'AS1',flightId:'FL1',opDate:date,targetUser:owner,formGroup:group,active:true},meta={id:'L1',rosterAutoReceived:true,rosterAssignmentId:'AS1',rosterFlightId:'FL1',rosterOpDate:date,rosterOwner:owner,initialGroup:group},env={state:{sig:'SIGN'},rosterAssignmentId:'AS1',mainForm:group};
data.set('flight:L1',JSON.stringify(env));
const c={console,Date:class extends Date{static now(){return now}},navigator:{get onLine(){return online},serviceWorker:{controller:{}}},document:{querySelector:()=>({content:'BUILD'})},localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},sagsOwnedKey:k=>k+'::'+owner,flightSessionStorageKey:id=>'flight:'+id,readFlightSessionList:()=>[meta],readFlightSessionEnvelope:()=>env,setTimeout,clearTimeout,__sagsGetSession:()=>({profile:{username:owner}}),firebase:{auth:()=>({currentUser:{uid}}),database:()=>({ref:()=>({once:async()=>({val:()=>online})})})},SAGSRosterOpenGuard:{requireRadio:async()=>{radio++;return {uid,currentShift:date+'/AM'}}},sagsV470Ref:()=>({once:async()=>{reads++;return {val:()=>({claimedBy:owner,claimStatus:'CLAIMED',claimedAtMs:1})}}}),sagsV478ManifestForWorker:async()=>({items:{AS1:item}}),switchFlightSession:id=>{opens++;active=id},currentFlightSessionMeta:()=>({id:active})};c.root=c;
vm.createContext(c);vm.runInContext(s.slice(start,end)+';this.prepare=prepareOfflineClaims;',c);
(async()=>{
 const assets={ok:true,build:'BUILD',groups:[group]};
 assert.equal(await c.prepare(date,[item],assets),1);assert.equal(radio,1);assert.equal(reads,1);
 online=false;assert.equal(await c.sagsOfflineOpen('AS1','FL1',date),true);assert.equal(opens,1);assert.equal(reads,1);assert.equal(radio,1);
 await assert.rejects(c.sagsOfflineOpen('AS1','OTHER',date),/điều kiện/);uid='U2';await assert.rejects(c.sagsOfflineOpen('AS1','FL1',date),/điều kiện/);uid='U1';
 item.reassignedAtMs=2;await assert.rejects(c.sagsOfflineOpen('AS1','FL1',date),/điều kiện/);delete item.reassignedAtMs;
 data.delete('flight:L1');await assert.rejects(c.sagsOfflineOpen('AS1','FL1',date),/điều kiện/);data.set('flight:L1',JSON.stringify(env));
 now=Date.parse(date+'T19:01:00+07:00');await assert.rejects(c.sagsOfflineOpen('AS1','FL1',date),/điều kiện/);
 assert.equal(opens,1);assert.equal(reads,1);
 console.log('Offline: exact claimed local draft opens without Firebase claim/read; wrong identity, assignment, missing data and expired shift rejected');
})().catch(e=>{console.error(e);process.exitCode=1});
