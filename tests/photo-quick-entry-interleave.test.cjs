'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {setup} = require('./flight-switch-draft-isolation.test.cjs');
const read = path => fs.readFileSync(path, 'utf8');
const legacy = read('app/boot/05-legacy.js');
const quick = read('app/modules/quick-entry.v1.js');
const stability = read('app/modules/stability.v6-core.js');
const batch = stability.slice(stability.indexOf('let photoBusy=false'), stability.indexOf('  root.sagsIngestAttachmentBatch='));
async function checkBatch(count) {
  const t = setup(legacy, quick);
  const {c} = t;
  c.state.sigArr = 'saved signature';
  c.scope = () => c.activeFlightSessionId;
  c.setTimeout = setTimeout;
  c.renderFSAGS551Attachments = () => {};
  const createElement = c.document.createElement;
  c.document.createElement = tag => Object.assign(createElement(tag), {remove() {}});
  assert(t.open());
  const files = Array.from({length: count}, (_, i) => ({type:'image/jpeg', name:'photo-' + i}));
  let decoded = 0;
  c.ffFileToFinalPaperDataURL = async file => {
    if (++decoded === count) {
      t.type('N/A');
      t.commit();
    }
    return 'data:image/jpeg;base64,' + Buffer.from(file.name).toString('base64');
  };
  vm.runInContext(batch, c);
  assert.equal(await c.ingestAttachmentBatch(files, 'bbbt'), count);
  assert.deepEqual(t.alerts, []);
  c.switchFlightSession('KE');
  assert.equal(c.state.b1ADL, '20');
  assert.equal(c.state.bbbtAttachments, undefined);
  c.switchFlightSession('BX');
  assert.equal(c.state.b1ADL, 'N/A');
  assert.equal(c.state.sigArr, 'saved signature');
  assert.deepEqual(Array.from(c.state.bbbtAttachments, row => Buffer.from(row.data.split(',')[1], 'base64').toString()), files.map(f => f.name));
}
(async () => { for (const count of [1,5,10,20]) await checkBatch(count); })().catch(error => { console.error(error); process.exitCode = 1; });
