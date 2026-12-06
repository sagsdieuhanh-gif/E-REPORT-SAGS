'use strict';
const fs=require('fs'),assert=require('assert/strict'),read=p=>fs.readFileSync(p,'utf8');
const sw=read('service-worker.js'),roster=read('app/modules/roster-lite.v5.js'),runtime=read('app/generated/runtime-4.js'),legacy=read('app/boot/05-legacy.js'),stability=read('app/modules/stability.v6-core.js');
assert(roster.includes('TẢI / CẬP NHẬT CHUYẾN'));assert(!roster.includes('id="v130Pack"'));assert(roster.includes('sagsPrepareShiftOffline?.(date())'));assert(stability.includes('prepareAssets(groups)'));
assert.match(sw,/async function deviceRegistry/);assert.match(sw,/await checksum\(hit,m.assets\[path\],path\)/);assert.match(sw,/url.searchParams.has\('__sags_device'\)/);assert.match(sw,/__sags_strict/);
assert(runtime.includes('if(!isAD()&&published?.forms?.length)return published'));assert(legacy.includes('offlineBBBT?Promise.resolve(null):allocateGlobalBBBTCxrNo()'));assert(legacy.includes('DRAFT - NO CXR NO.'));assert(legacy.includes('offlineBBBT?"DRAFT_":""'));assert(legacy.includes('if(!offlineBBBT&&(kind==="bbbt"||kind==="all"))v481DeferredPersistAfterPdf()'));
console.log('Shift pack, pinned worker registry, and offline BBBT draft contract PASS');
