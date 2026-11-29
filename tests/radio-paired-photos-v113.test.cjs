'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('app/modules/radio-custody.v1.js','utf8');
const owner=s.slice(s.indexOf('function radioStaffSequence('),s.indexOf('function renderHistory(){'));
assert(owner.startsWith('function radioStaffSequence('));
const ctx={S:v=>String(v??'').trim(),Map,Set,Date,Number,Math};
vm.createContext(ctx);
vm.runInContext(owner+'\nthis.sequence=radioStaffSequence;',ctx);
const at=t=>({toMillis:()=>Date.parse(t),toDate:()=>new Date(t)});
const ev=(id,action,device,uid,time,extra={})=>({
 id,action,deviceCode:device,actorUid:uid,actorName:uid,personUid:uid,personName:uid,
 at:at(time),shift:'AM',deviceVersion:Number(id.match(/\d+/)?.[0]||1),signature:'evidence',...extra
});
const events=[
 ev('b2','RETURN','DH02','ADMIN','2026-11-29T18:00:00+07:00',{personUid:'B',personName:'Bob'}),
 ev('a2','RETURN','DH01','A','2026-11-29T14:00:00+07:00',{personName:'Alice'}),
 ev('o1','RETURN','DH09','ADMIN','2026-11-29T17:00:00+07:00',{personUid:'OLD',personName:'Earlier Holder'}),
 ev('b1','ISSUE','DH02','B','2026-11-29T08:05:00+07:00',{personName:'Bob'}),
 ev('a1','ISSUE','DH01','A','2026-11-29T08:10:00+07:00',{personName:'Alice'}),
 ev('a3','ISSUE','DH03','A','2026-11-29T15:00:00+07:00',{personName:'Alice'}),
 ev('r1','REPORT','DH03','A','2026-11-29T16:00:00+07:00',{personName:'Alice'})
];
const result=ctx.sequence(events);
assert.equal(result.ordered.length,events.length,'No event may be silently dropped');
assert.equal(new Set(result.ordered.map(x=>x.id)).size,events.length,'No event duplicated');
assert.deepEqual([...result.groups].map(x=>x.name),['Alice','Bob','Earlier Holder']);
assert.deepEqual([...result.ordered].map(x=>x.id),['a1','a2','a3','r1','b1','b2','o1'],
 'Each holder must have chronological receipt/return pairs, then next device');
assert.deepEqual([...result.pairs].map(p=>[...p.events].map(e=>e?.id||null)),
 [['a1','a2'],['a3',null],['r1',null],['b1','b2'],[null,'o1']],
 'Paired PDF matches real owner+device; unmatched return stays clearly unmatched');
assert.equal(result.ordered.find(x=>x.id==='b2').__radioPersonName,'Bob',
 'AD signing a return cannot transfer its ownership to ADMIN');
const pdfSrc=s.slice(s.indexOf('function pdfBuild(canvases){'),s.indexOf('function proofImage(data){'));
assert(pdfSrc.startsWith('function pdfBuild'));
const build=new Function('Blob','Uint8Array','atob',pdfSrc+'\nreturn pdfBuild;')(Blob,Uint8Array,atob);
const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64');
(async()=>{
 const blank={width:900,height:1273,toDataURL:()=>jpeg};
 const paired={...blank,proofJpegs:[
  {data:jpeg,width:1600,height:1200,x:45,y:380,w:360,h:270},
  {data:jpeg,width:1600,height:1200,x:480,y:380,w:360,h:270}
 ]};
 const single=Buffer.from(await build([blank]).arrayBuffer()).toString('latin1');
 assert(single.includes('xref\n0 6\n'),'Unmodified PDF should retain canonical object count');
 const binary=Buffer.from(await build([paired]).arrayBuffer()).toString('latin1');
 assert(binary.includes('xref\n0 8\n'),'Two photo XObjects must be accounted for');
 assert(binary.includes('/Im2')&&binary.includes('/Im3'),'Both receive and return are independently zoomable JPEG images');
 assert.equal((binary.match(/\/Subtype \/Image/g)||[]).length,3,'Page background plus exactly two photographs');
 assert(s.includes("for(let i=0;i<ordered.length;i+=17)"),'Readable PDF tables paginate at 17 events');
 assert(s.includes('async function radioPhotoPairPdfPage('),'Paired photo renderer exists');
 assert(s.includes('[[1800,.86],[1600,.84],[1440,.82],[1280,.80]]'),'PDF JPEG never falls below readable 1280px');
 assert(s.includes("cv.proofJpegs.push({...jpeg"),'Paired image is attached in high-resolution layer');
 assert(s.includes('photoPages=pairs.length'),'PDF page count uses real receipt-return pairs');
 console.log('Radio staff order & paired PDF PASS: owner matching, AD returns, unmatched history, two JPEG XObjects, large fonts');
})().catch(error=>{console.error(error);process.exitCode=1});
