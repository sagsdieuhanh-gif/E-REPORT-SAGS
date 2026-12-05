'use strict';
const fs=require('fs'),assert=require('assert/strict');
const src=fs.readFileSync('app/core/phases/core-tools.js','utf8'),shared=fs.readFileSync('app/core/phases/core-shared.js','utf8'),html=fs.readFileSync('index.html','utf8');
const a=src.indexOf('function ensureButton(){const bar=document.getElementById("bbbtViewTabs")'),b=src.indexOf('function injectUserGuide()',a);
assert(a>0&&b>a);
const button=()=>({textContent:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}});
const bar={dataset:{},parentElement:{dataset:{}},hidden:true,firstElementChild:button(),lastElementChild:button()},page={classList:{contains:()=>false},style:{display:'block'}};
const document={getElementById:id=>id==='page4'?page:id==='bbbtViewTabs'?bar:null};
const test=Function('document','bar','page','assert',`let activeFormGroup='fsags421',activeFlightSessionId='A',currentRole='DH',allowed=true;const canUse=()=>allowed,roleCanForm=()=>allowed,getActiveFlightMainForm=()=> 'tvjgof035';`+src.slice(a,b)+`
ensureButton();assert.equal(bar.hidden,false);assert.equal(bar.dataset.main,'fsags421');assert.equal(bar.dataset.mode,'main');assert.equal(bar.parentElement.dataset.mode,'main');
activeFormGroup='bbbt';ensureButton();assert.equal(bar.dataset.mode,'bbbt');assert.equal(bar.parentElement.dataset.mode,'bbbt');assert.equal(bar.dataset.main,'fsags421');assert.equal(bar.lastElementChild.getAttribute('aria-current'),'true');
activeFlightSessionId='B';ensureButton();assert.equal(bar.dataset.main,'tvjgof035','new flight never inherits main form');
activeFormGroup='loading208';ensureButton();assert.equal(bar.hidden,true);assert.equal(bar.dataset.mode,'');
activeFormGroup='tvjgof035';ensureButton();assert.equal(bar.hidden,false);allowed=false;ensureButton();assert.equal(bar.hidden,true);allowed=true;activeFlightSessionId='';ensureButton();assert.equal(bar.hidden,true);
`);
test(document,bar,page,assert);
assert(html.includes('selectFormGroup(this.parentElement.dataset.main)'));assert(html.includes("selectFormGroup('bbbt')"));assert(html.includes('#sagsFormTabRow[data-mode="main"] ~ #page4'));assert(html.includes('#sagsFormTabRow[data-mode="main"] ~ #page5'));
assert(shared.includes('if(g==="bbbt")return root.BBBTQuickEntry?.open()'));assert(shared.includes('return root.sendReport("bbbt")'));assert(src.includes('if(!sameBbbtContext())'));assert(src.includes('persist()===false'));assert.equal(src,fs.readFileSync('app/generated/core-tools.js','utf8'));assert.equal(shared,fs.readFileSync('app/generated/core-shared.js','utf8'));
console.log('Flight form/BBBT tabs: group selection, scoped return, permissions, dedicated quick and PDF PASS');
