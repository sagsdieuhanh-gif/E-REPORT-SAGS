'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('app/modules/stability.v6-core.js','utf8'),start=s.indexOf('  async function encodeAttachmentPhoto('),end=s.indexOf('  async function ingestAttachmentBatch(',start);
let sizes=[],calls=[],draws=0,readers=0,releases=0,fallback=0,canvas,afterEncode=null;
const c={Image:class{constructor(){this.naturalWidth=2000;this.naturalHeight=1500}set src(v){this.onload()}},FileReader:class{readAsDataURL(b){readers++;this.result='data:image/jpeg;base64,'+Buffer.alloc(b.size).toString('base64');this.onload()}},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>releases++},document:{createElement:()=>canvas={width:0,height:0,getContext:()=>({fillRect(){},drawImage(){draws++}}),toBlob(cb,type,q){calls.push([this.width,this.height,q]);const size=sizes.shift();queueMicrotask(()=>{if(afterEncode)afterEncode();cb(size?{size,type}:null)})}}},ffFileToFinalPaperDataURL:async()=>{fallback++;return 'LEGACY'},dataUrlByteSize:s=>Buffer.from(s.split(',')[1],'base64').length};
vm.createContext(c);vm.runInContext(s.slice(start,end),c);
(async()=>{
 sizes=[200000,180000,140000];let data=await c.encodeAttachmentPhoto({});assert.equal(c.dataUrlByteSize(data),140000);assert.equal(draws,1);assert.equal(readers,1);assert.deepEqual(calls.map(x=>x.slice(0,2)),[[1100,825],[1100,825],[1100,825]]);assert.equal(calls[0][2],.68);assert.equal(canvas.width,1);assert.equal(canvas.height,1);assert.equal(releases,1);assert.equal(fallback,0);
 sizes=[0];assert.equal(await c.encodeAttachmentPhoto({}),'LEGACY');assert.equal(fallback,1);assert.equal(canvas.width,1);assert.equal(releases,2);
 sizes=[100000];let valid=true;afterEncode=()=>{valid=false};await assert.rejects(c.encodeAttachmentPhoto({},()=>{if(!valid)throw Error('changed flight')}),/changed flight/);assert.equal(fallback,1);assert.equal(canvas.width,1);assert.equal(releases,3);
 console.log('V1.45 async JPEG: same quality policy, draw once per size, single final Base64 conversion, fallback and scope cancellation');
})().catch(e=>{console.error(e);process.exitCode=1});
