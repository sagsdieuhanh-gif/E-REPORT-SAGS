'use strict';
const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync('app/modules/quick-entry.v1.js','utf8');
const {quickCalculate:f,quickSlashAllowed:s,quickNAAdvance:n}=Function(source.slice(source.indexOf('  function quickCalculate'),source.indexOf('  function ensureUi'))+';return {quickCalculate,quickSlashAllowed,quickNAAdvance}')();
assert(f('12','+','34')==='46');assert(f('12','×','3')==='36');assert(f('12','÷','3')==='4');assert(f('3','÷','2')===null);assert(f('4','÷','0')===null);assert(f('2','-','3')===null);assert(f('1;alert(1)','+','2')===null);assert(f('9007199254740991','+','1')===null);
const pcs={kind:'bag',key:'b1TotalBags',part:'pcs'},kg={kind:'bag',key:'b1TotalBags',part:'kg'};
assert(s(pcs,kg));assert(!s(pcs,{...kg,key:'b2TotalBags'}));assert(n(pcs,kg)===2);assert(n(kg,pcs)===1);
const b=fs.readFileSync('app/core/phases/core-tools.js','utf8');assert(b.includes('data-bq-photo'));assert(b.includes('if(photo&&sameBbbtContext())openAttachmentPickerFor("bbbt")'));assert(b.includes('if(!sameBbbtContext())'));assert.equal(b,fs.readFileSync('app/generated/core-tools.js','utf8'));
console.log('Quick-entry arithmetic, slash, N/A skip and BBBT source contracts passed');
