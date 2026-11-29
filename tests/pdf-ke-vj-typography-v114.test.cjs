'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const runtime=fs.readFileSync('app/core/runtime.v503hf2.bundle.js','utf8');
const registry=JSON.parse(fs.readFileSync('forms/forms.registry.json','utf8'));
const from=runtime.indexOf('function fmV114PdfStandardStyle('),to=runtime.indexOf('function fmPaintCanonicalPageV495(',from);
assert(from>=0&&to>from,'KE-style PDF typography helper must exist in canonical runtime');
const source=runtime.slice(from,to);
const scope={Math,Number,String,fmIsMultiV489:f=>['textarea','static-text'].includes(String(f?.type||'').toLowerCase())};
vm.createContext(scope);vm.runInContext(source+'\nthis.standard=fmV114PdfStandardStyle;',scope);
const style=(f,height)=>scope.standard(f,{fontFamily:f.fontFamily,fontWeight:f.fontWeight,fontSize:f.fontSize,fontStyle:f.fontStyle||'normal'},height);
const find=(form,key)=>{
 const owner=registry.forms.find(f=>f.id===form),field=owner?.fields.find(f=>f.key===key);
 assert(owner&&field,'Missing actual form field '+form+'/'+key);
 const page=owner.pages.find(p=>p.id===field.pageId);
 return {field,height:Number(field.h)*Number(page.height),page};
};
const keys=[
 ['fsags423','date'],['fsags423','fltBefore'],['fsags423','regn'],
 ['fsags421','f421_date'],['fsags421','f421_fltBefore'],['fsags421','f421_regn']
];
for(const [id,key] of keys){
 const {field,height}=find(id,key),s=style(field,height);
 assert.equal(s.fontFamily,'Times New Roman',id+'/'+key);
 assert.equal(s.fontWeight,'700',id+'/'+key);
 assert.equal(s.fontSize,23,id+'/'+key+' should be printed at KE headline size');
}
const dateKE=style(...(()=>{const a=find('fsags423','date');return[a.field,a.height]})());
const dateVJ=style(...(()=>{const a=find('fsags421','f421_date');return[a.field,a.height]})());
assert.equal(dateKE.fontSize,dateVJ.fontSize,'KE and VJ headline data should have identical type size');
const tight={type:'text',fontFamily:'Georgia',fontWeight:'400',fontSize:20,key:'tight'};
assert.equal(style(tight,19).fontSize,20,'Short field must not enlarge or clip its printed border');
assert.equal(style({...tight,fontSize:14},42).fontSize,14,'Previously deliberate small caption stays small');
assert.equal(style({...tight,type:'textarea'},42).fontSize,20,'Multi-line fit must remain unchanged');
assert.equal(style({...tight,type:'signature'},42).fontFamily,'Georgia','Signatures must retain independent rendering');
assert.equal(style({...tight,type:'checkbox'},42).fontSize,20,'Checkbox geometry is not altered');
const painter=runtime.slice(to,runtime.indexOf('function fmManagedPageV495(',to));
assert(painter.includes('const st=fmV114PdfStandardStyle(fld,fmStyleV487(fld),phField)'),'Live PDF path must invoke unified helper');
assert(painter.includes('ctx.rect(px,py-unicodeNamePad,pwField,phField+unicodeNamePad*2)'),'Original clipping rectangles must remain');
assert(painter.includes('fmV6119DrawLine(ctx,line,tx,baseline,st,available)'),'Do not bypass field-fit or text baseline');
assert(!source.includes('fld.x=')&&!source.includes('fld.y='),'Typography cannot rewrite field coordinates');
console.log('V1.14 KE/VJ PDF typography PASS: 23px bold Times for both headers, small fields safe, unchanged signatures, clipping and coordinates');
