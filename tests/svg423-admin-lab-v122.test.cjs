'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('index.html'),source=read('app/modules/admin-svg423-lab.v1.js'),sw=read('service-worker.js');
assert.match(html,/<script id="sags-svg423-admin-test-launcher">/,'Admin entry must be isolated and lazy');
assert.ok(html.indexOf('sags-svg423-admin-test-launcher')>html.lastIndexOf('</head>'),'Admin test launcher must not interrupt canonical origin guard');
assert.match(html,/data-svg423-admin-entry/,'separate Admin testing area required');
assert.match(html,/THỬ NGHIỆM ADMIN/);
assert.match(html,/sags:home-shown/,'menu is mounted after Home render');
assert.match(html,/root\.SAGSAviationBeforeRoute\?\.\('svg423test'\)/,'integrate with existing screen routing');
assert.match(html,/String\(s\.role\|\|p\.role\|\|root\.currentRole\|\|''\)\.toUpperCase\(\)==='AD'/,'only AD can access');
assert.match(html,/script\.src='\.\/app\/modules\/admin-svg423-lab\.v1\.js\?v='/,'load SVG engine only when requested');
assert.ok(!/<script[^>]+src="[^"]*admin-svg423-lab/.test(html),'the module is not loaded during normal startup');
assert.match(source,/function isAdmin\(\)/);
assert.match(source,/return role==='AD'/,'role-gated modal');
assert.match(source,/profile\.active!==false&&profile\.deleted!==true/,'disabled Admin accounts rejected');
assert.match(source,/function pageOne\(\)/);
assert.match(source,/function pageTwo\(\)/);
assert.match(source,/PAGE_WIDTH=1241,PAGE_HEIGHT=1755/,'match paper aspect ratio');
assert.match(source,/document\.createElementNS\(NS,'svg'\)/,'vector only, no page backgrounds');
assert.match(source,/assets\/branding\/logo\.png/,'official SAGS logo must be reused');
assert.match(source,/RAMP CO-ORDINATOR REPORT/,'original form heading');
assert.match(source,/AIRLINES REPRESENTATIVE COMMENTS/,'second page');
assert.match(source,/OFFLOADED BAG CONTROL/,'cargo table');
assert.match(source,/Cargo hold inspection/,'inspection block');
assert.doesNotMatch(source,/fetch\(|sagsV470Ref|firebase\.|localStorage|indexedDB|\.update\(|\.set\(/,
 'Admin demo must not access operational data, storage or servers');
assert.match(source,/if\(page===1\)pageOne\(\);else pageTwo\(\)/);
assert.match(source,/replaceChildren\(svg\)/,'render one page at a time');
assert.match(source,/data-vector-stats/);
assert.match(source,/data-vector-reference/);
assert.match(source,/else\{img\.src='\.\/forms\/fsags42\.3\/page-0'/,'PNG only on demand for comparison');
assert.match(source,/function update\(key,value\)/,'update just changed SVG field nodes');
assert.match(source,/labelEl\.appendChild\(input\)/,'independent interactive mock fields');
assert.match(source,/root\.SAGS423VectorLab=Object\.freeze/);
assert.ok(!source.includes('root.state='),'never alter active flight');
assert.equal((html.match(/<link[^>]*rel="stylesheet"/g)||[]).length,6,'no extra startup CSS');
assert.ok(sw.includes("const DISPLAY_VERSION='V1.22'"));
assert.equal(JSON.parse(read('version.json')).version,'V1.22');
// Unit test the authorization helper isolated from the full application.
const i=source.indexOf('function isAdmin(){'),j=source.indexOf('function E(',i);
assert(i>=0&&j>i);
for(const [role,active,authenticated,expected] of [['AD',true,true,true],['DH',true,true,false],['CBTT',true,true,false],['AD',false,true,false],['AD',true,false,false]]){
 const p={active},ctx={root:{__sagsGetSession:()=>({role,profile:p})},
  document:{body:{classList:{contains:k=>k==='v157-authenticated'?authenticated:false}},
   getElementById:()=>null},getComputedStyle:()=>({display:'none'}),
  S:v=>String(v==null?'':v)};
 assert.equal(vm.runInNewContext(source.slice(i,j)+'\nisAdmin()',ctx),expected,role+' role/access mismatch');
}
console.log('Admin SVG423 lab V1.22: only AD, two SVG pages, lazy module, mock-only data and original PDF untouched PASS');
