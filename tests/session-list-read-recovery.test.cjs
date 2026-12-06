'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('app/boot/05-legacy.js','utf8');let raw,writes=0;
const c={sagsOwnedKey:k=>k,FLIGHT_SESSION_LIST_KEY:'list',console:{warn(){}},localStorage:{getItem:()=>raw},sagsV622VerifiedWrite:(k,v)=>{writes++;raw=JSON.stringify(v)}};
vm.createContext(c);vm.runInContext(s.slice(s.indexOf('function readFlightSessionList('),s.indexOf('function flightSessionStorageKey(')),c);
vm.runInContext(s.slice(s.indexOf('function ensureInitialFlightSession('),s.indexOf('let activeFlightSessionId=ensureInitialFlightSession')),c);
for(const bad of ['','{','null','{}','[null]','[{"id":" "}]','[{"id":"F"},{"id":"F"}]']){raw=bad;assert.throws(()=>c.readFlightSessionList(true));assert.equal(c.ensureInitialFlightSession(),'');assert.throws(()=>c.writeFlightSessionList([]));assert.equal(raw,bad);}
assert.equal(writes,0);raw=null;assert.equal(c.readFlightSessionList(true),null);c.writeFlightSessionList([{id:'F'}]);assert.equal(c.readFlightSessionList(true)[0].id,'F');c.writeFlightSessionList([]);assert.equal(JSON.stringify(c.readFlightSessionList(true)),'[]');
console.log('Damaged list remains unchanged; explicit empty list still supported');
