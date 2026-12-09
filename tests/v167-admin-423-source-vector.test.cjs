'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process');
cp.execFileSync(process.execPath,['tools/build-423-vector.cjs','--check'],{stdio:'inherit'});
const lab=fs.readFileSync('app/modules/admin-svg423-lab.v1.js','utf8'),schema=JSON.parse(fs.readFileSync('data/fsags423-vector-lab.v1.json')),reg=JSON.parse(fs.readFileSync('forms/forms.registry.json')).forms.find(x=>x.id==='fsags423');
let bytes=0,old=0;
for(let i=0;i<2;i++){
 const path='data/fsags423-vector-page-'+(i+1)+'.json',v=JSON.parse(fs.readFileSync(path));
 assert.equal(v.width,1241);assert.equal(v.height,1755);assert(v.paths.length<100);
 assert(v.metrics.segments<v.metrics.rawSegments);assert(v.metrics.meanChannelErrorBeforeSimplification<5);assert(v.metrics.logoMeanChannelErrorBeforeSimplification<2);
 assert(v.paths.every(([c,d])=>/^#[0-9a-f]{6}$/.test(c)&&/^[Mhlvz0-9 -]+$/.test(d)));
 bytes+=fs.statSync(path).size;old+=fs.statSync(v.source).size;
 const fields=reg.fields.filter(f=>f.pageId===reg.pages[i].id);
 fields.forEach((f,j)=>{const s=schema.pages[i].fields[j];assert.deepEqual(s.slice(3,7),[f.x,f.y,f.w,f.h]);assert.equal(s[7].font,f.fontSize);assert.equal(s[7].align,f.align)});
}
assert(bytes<old,'traced payload must stay smaller than source PNGs');
assert(!lab.includes('sectionBands('));assert(!lab.includes('SAGS · CAM RANH INTERNATIONAL AIRPORT'));
assert(lab.includes('"fill-rule":"evenodd"'));assert(lab.includes('pointer-events'));assert(lab.includes('vectorPages.clear()'));
assert(!lab.includes('createElement("img")'));assert(!lab.includes('new Image('));
assert(!fs.readFileSync('service-worker.js','utf8').match(/const SAGS_BOOTSTRAP=.*fsags423-vector-page/));
console.log('V1.67 exact source regeneration, field coordinates/fonts, lazy vector pages, '+bytes+' bytes vs '+old+' source PNG bytes PASS');
