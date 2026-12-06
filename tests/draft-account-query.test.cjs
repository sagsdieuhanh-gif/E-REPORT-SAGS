'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {indexedDB, IDBKeyRange} = require('fake-indexeddb');
const source = fs.readFileSync('app/modules/cloud-draft-sync.v2.js', 'utf8');
const start = source.indexOf('async function pendingFor(');
const end = source.indexOf('// A localStorage quota failure', start);
async function check() {
  const open = indexedDB.open('account-query');
  open.onupgradeneeded = () => open.result.createObjectStore('drafts', {keyPath:'key'});
  const db = await new Promise((resolve,reject) => {
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const tx = db.transaction('drafts','readwrite');
  const store = tx.objectStore('drafts');
  const rows = [
    ['A|flight|field','A',true], ['A|flight|done','A',false],
    ['AB|flight|field','AB',true], ['A|wrong-owner','B',true],
    ['A|航班|field','A',true], ['B|flight|field','B',true]
  ];
  for (const [key,account,pendingSync] of rows) store.put({key,account,pendingSync});
  await new Promise((resolve,reject) => {tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);});
  const ctx = {openDb: async()=>db, STORE:'drafts', IDBKeyRange, valid:()=>true};
  vm.runInNewContext(source.slice(start,end),ctx);
  assert.deepEqual((await ctx.pendingFor('A',true)).map(x=>x.key), ['A|flight|field','A|航班|field']);
  db.close();
}
check().catch(e=>{console.error(e);process.exitCode=1;});
