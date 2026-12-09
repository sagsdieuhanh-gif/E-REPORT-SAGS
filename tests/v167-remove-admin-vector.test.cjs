'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('index.html'),sw=read('service-worker.js'),manifest=JSON.parse(read('asset-manifest.json'));
const files=['app/modules/admin-svg423-lab.v1.js','data/fsags423-vector-lab.v1.json','docs/ADMIN_423_SVG_VECTOR_LAB_V122.md','tests/admin-423-svg-vector-lab-v122.test.cjs','tests/admin-423-standalone-home-v123.test.cjs','tests/admin-423-visible-v124.test.cjs'];
for(const p of files){assert.equal(fs.existsSync(p),false,p);assert.equal(manifest.assets['./'+p],undefined);assert(!html.includes(p));assert(!sw.includes(p))}
assert.doesNotMatch(html,/sags-admin-svg423-lazy-loader|v423HomeEntry|sagsAdminSvg423Open|SAGSAdminVector423Lab/);
assert.doesNotMatch(read('app/styles/aviation-reference.v1.css'),/v423HomeEntry|AD SVG 42\.3 lab/);
assert.match(html,/sags-admin-423-lazy-loader/);
assert.ok(fs.existsSync('app/modules/admin-423-replacement.v1.js'));
assert.ok(JSON.parse(read('forms/forms.registry.json')).forms.some(f=>f.id==='fsags423'));
console.log('Admin Vector removal, offline assets and official 42.3 regression PASS');
