'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8'),lab=fs.readFileSync('app/modules/admin-svg423-lab.v1.js','utf8');
assert.match(html,/BIỂU MẪU THỬ NGHIỆM/);assert.match(html,/v6494Nav/);assert.match(html,/v6494MobileMenu/);assert.match(html,/v423DesktopTab/);assert.match(html,/v423MobileTab/);assert.doesNotMatch(html,/hero\.insertAdjacentElement\("afterend",button\)/);
assert.match(lab,/role="tablist"/);assert.match(lab,/42\.3 · Trang 1/);assert.match(lab,/42\.3 · Trang 2/);
assert.match(lab,/s\.role==="AD"/);assert.match(lab,/sags:logout/);
assert.equal((html.match(/<link[^>]*rel="stylesheet"/g)||[]).length,6);
console.log('V1.67 42.3 form tabs, no legacy banner, no new render-blocking stylesheet PASS');
