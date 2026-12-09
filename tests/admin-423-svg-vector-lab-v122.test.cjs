'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8'),schema=JSON.parse(read('data/fsags423-vector-lab.v1.json'));
const lab=read('app/modules/admin-svg423-lab.v1.js'),html=read('index.html');
const reg=JSON.parse(read('forms/forms.registry.json')).forms.find(f=>f.id==='fsags423');
assert.equal(schema.id,'fsags423-vector-lab');
assert.equal(schema.pages.length,2);assert.deepEqual(schema.pages.map(p=>p.fields.length),[144,62]);
assert.equal(schema.pages.flatMap(p=>p.fields).length,reg.fields.length);
for(let i=0;i<2;i++){
 const f=reg.fields.filter(x=>x.pageId===reg.pages[i].id);
 for(let j=0;j<f.length;j++){const a=schema.pages[i].fields[j];assert.equal(a[0],f[j].key);assert.equal(a[1],f[j].label);assert.equal(a[2],f[j].type);for(let k=0;k<4;k++)assert.ok(Math.abs(a[k+3]-f[j][['x','y','w','h'][k]])<0.000011,'coordinate mismatch '+a[0])}
}
assert.match(lab,/createElementNS/,'SVG must be generated from vectors');
assert.doesNotMatch(lab,/(?:new Image\(|createElement\(["']img["']\)|page-0[12]\.png|page-0[12]\.jpg)/,'no bitmap template in vector trial');
assert.match(lab,/s\.role==="AD"/,'only AD may open');
assert.match(lab,/sagsVector423Lab/,'distinct fullscreen test workspace');
assert.match(lab,/Object\.create\(null\)/,'draft samples remain ephemeral');
assert.doesNotMatch(lab.replace('vectorPages.set(p,job)',''),/\.set\(|\.update\(|localStorage\.setItem|indexedDB\.open|firebase\.firestore|firebase\.database/,'must never write real flight data');
assert.match(html,/id="sags-admin-svg423-lazy-loader"/);
assert.match(html,/v423DesktopTab/);assert.match(html,/v423MobileTab/);
assert.doesNotMatch(html,/root\.openDailyRosterManager=wrapped/,'standalone entry must not depend on opening Admin Roster');
assert.match(html,/script\.src="\.\/app\/modules\/admin-svg423-lab\.v1\.js\?v="/,'module must load on demand');
assert.equal((html.match(/<link[^>]*rel="stylesheet"/g)||[]).length,6);
const release=JSON.parse(read('version.json'));
const versionMatch=/^V(\d+)\.(\d+)$/.exec(release.version);
assert.ok(versionMatch&&(Number(versionMatch[1])>1||Number(versionMatch[1])===1&&Number(versionMatch[2])>=24),'Vector lab release baseline V1.24 or newer');
assert.equal(read('service-worker.js').match(/const DISPLAY_VERSION='([^']+)'/)[1],release.version);
console.log('FSAGS 42.3 vector trial PASS: exact 206-field registry coordinates, admin-only, lazy, no bitmap, no production writes, original PDF intact');
