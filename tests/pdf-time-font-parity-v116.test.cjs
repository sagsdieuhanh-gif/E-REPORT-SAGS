'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const runtime=fs.readFileSync('app/core/runtime.v503hf2.bundle.js','utf8'),
 forms=JSON.parse(fs.readFileSync('forms/forms.registry.json','utf8')).forms;
const from=runtime.indexOf('function fmV114PdfStandardStyle('),to=runtime.indexOf('function fmPaintCanonicalPageV495(',from);
assert(from>0&&to>from,'Shared PDF typeface helper must exist');
const ctx={fmIsMultiV489:fld=>['textarea','static-text'].includes(String(fld.type||'').toLowerCase())};
vm.createContext(ctx);vm.runInContext(runtime.slice(from,to)+';this.choose=fmV114PdfStandardStyle;',ctx);
function field(form,key){const f=forms.find(x=>x.id===form),v=f?.fields.find(x=>x.key===key),p=f?.pages.find(x=>x.id===v?.pageId);assert(v&&p,form+'/'+key);return {v,p,height:v.h*p.height}}
function sty(field,content='09:55',canvas,top=100,page=0){
 return ctx.choose(field.v,{fontSize:field.v.fontSize,fontFamily:field.v.fontFamily,fontWeight:field.v.fontWeight,fontStyle:'normal',lineHeight:1.08},field.height,canvas,top,page,content);
}
for(const [form,key] of [
 ['fsags423','h5Start'],['fsags423','h9Finish'],
 ['fsags421','f421_h5Start'],['fsags421','f421_h9Finish']
]){
 const f=field(form,key);
 const s=sty(f);
 assert.equal(s.fontFamily,'Times New Roman',form+'/'+key+' serif font family');
 assert.equal(s.fontWeight,'700',form+'/'+key+' exact bold font');
 assert.equal(s.fontSize,23,form+'/'+key+' time columns should equal KE headline size (23px) when safe');
 const na=sty(f,'N/A');assert.equal(na.fontSize,23,form+'/'+key+' N/A should use identical font size');
}
const number=sty({v:{type:'number',key:'quantity',fontSize:20,fontFamily:'Arial',fontWeight:'400'},height:23},'273');
assert.equal(number.fontSize,23);assert.equal(number.fontFamily,'Times New Roman');assert.equal(number.fontWeight,'700');
const na=sty({v:{type:'text',key:'na',fontSize:20,fontFamily:'Arial',fontWeight:'400'},height:23},'N/A');
assert.equal(na.fontSize,23,'N/A in a standard text field matches time numbers');
const low=sty({v:{type:'time',key:'tight',fontSize:20,fontFamily:'Times New Roman',fontWeight:'700'},height:19});
assert.equal(low.fontSize,20,'Never enlarge into a too-short printed cell');
ctx.fmV6119Baseline=()=>118;
const vj=field('fsags421','f421_h5Start');
const mock={
 save(){},restore(){},font:'',
 measureText(){return {actualBoundingBoxAscent:17,actualBoundingBoxDescent:4}}
};
assert.equal(sty(vj,'09:55',mock,100,6).fontSize,23,'Dotted form time should enlarge when measured glyph fits');
ctx.fmV6119Baseline=()=>102;
assert.equal(sty(vj,'09:55',mock,100,6).fontSize,20,'Strict 42.1 PDF must fall back rather than cut glyph');
const painter=runtime.slice(to,runtime.indexOf('function fmManagedPageV495(',to));
assert(painter.includes('fmV114PdfStandardStyle(fld,fmStyleV487(fld),phField,ctx,py,Number(p.sourcePage||pageNoV45(p)),v)'));
assert(painter.includes('fmV6119DrawLine(ctx,line,tx,baseline,st,available)'),'Canonical field width-fit remains');
console.log('PDF time typography V1.16 PASS: actual KE/VJ time, N/A, number same Times New Roman Bold 23px with strict clipping safety.');
