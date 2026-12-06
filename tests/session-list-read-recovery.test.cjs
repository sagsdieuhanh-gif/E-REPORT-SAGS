'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/boot/05-legacy.js','utf8');
let raw;
let writes = 0;
const ctx = {
  sagsOwnedKey: key=>key,
  FLIGHT_SESSION_LIST_KEY:'list',
  console:{warn(){}},
  localStorage:{getItem:()=>raw,setItem:(_,value)=>{writes++;raw=value;}}
};
vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('function readFlightSessionList('),source.indexOf('function flightSessionStorageKey(')),ctx);
vm.runInContext(source.slice(source.indexOf('function ensureInitialFlightSession('),source.indexOf('let activeFlightSessionId=ensureInitialFlightSession')),ctx);
for(const value of ['','{','null','{}','[null]','[{"id":" "}]']){
  raw=value;
  assert.throws(()=>ctx.readFlightSessionList(true));
  assert.equal(ctx.ensureInitialFlightSession(),'');
  assert.throws(()=>ctx.writeFlightSessionList([]));
  assert.equal(JSON.stringify(ctx.readFlightSessionList()),'[]');
  assert.equal(raw,value);
}
assert.equal(writes,0);
raw=null;
assert.equal(ctx.readFlightSessionList(true),null);
ctx.writeFlightSessionList([{id:'F1'}]);
assert.equal(ctx.readFlightSessionList(true)[0].id,'F1');
ctx.writeFlightSessionList([]);
assert.equal(JSON.stringify(ctx.readFlightSessionList(true)),'[]');

const bytes=new Map([['list','{broken']]);
ctx.localStorage={getItem:k=>bytes.has(k)?bytes.get(k):null,setItem:(k,v)=>bytes.set(k,v)};
ctx.readFlightSessionEnvelope=id=>id==='F1'?{state:{signature:'signed'}}:{};
assert.equal(ctx.restoreUnreadableFlightSessionList([{id:'absent'}]),false);
assert.equal(ctx.restoreUnreadableFlightSessionList([{id:'F1'},{id:'F1'}]),false);
assert.equal(bytes.size,1);
assert.equal(ctx.restoreUnreadableFlightSessionList([{id:'F1'}]),true);
assert.equal(ctx.readFlightSessionList(true)[0].id,'F1');
assert.equal([...bytes].find(([key])=>key.startsWith('list::unreadable::'))[1],'{broken');
assert.equal(ctx.restoreUnreadableFlightSessionList([{id:'F1'}]),false);
