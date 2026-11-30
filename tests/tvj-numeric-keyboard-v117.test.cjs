'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const tvj=fs.readFileSync('app/modules/tvj-gof-035.v632.js','utf8');
const registry=JSON.parse(fs.readFileSync('forms/forms.registry.json','utf8'))
  .forms.find(x=>x.id==='tvj_gof_035');
assert(registry&&registry.fields.length===132,'TVJ must retain all 132 original fields');
const begin=tvj.indexOf('const TVJ_CLOCK_TEXT_KEYS=');
const end=tvj.indexOf('function accountProfile(',begin);
assert(begin>0&&end>begin,'TVJ keyboard classifier not found');
const cellStart=tvj.indexOf('function cell(f){');
const cellEnd=tvj.indexOf('function render(){',cellStart);
assert(cellStart>0&&cellEnd>cellStart,'TVJ quick-entry renderer not found');
const context={
 S:v=>String(v??'').trim(),
 E:v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),
 draft:{},DAMAGE_KEY:'vz_damageFound',isNil:v=>/^(?:NIL|N\/A)$/i.test(String(v))
};
vm.createContext(context);
vm.runInContext(tvj.slice(begin,end)+'\nthis.mode=tvjKeyboardMode;this.clock=tvjClockField;',context);
vm.runInContext(tvj.slice(cellStart,cellEnd)+'\nthis.cell=cell;',context);
function field(k){
 const f=registry.fields.find(x=>x.bind===k);
 assert(f,'Missing TVJ field '+k);
 return {k:f.bind,key:f.key,type:f.type==='checkbox'?'check':
   f.type==='textarea'?'textarea':f.type,label:f.label};
}
function assertMode(key,mode){
 const f=field(key);
 assert.equal(context.mode(f),mode,key+' keyboard');
 if(f.type==='check')return;
 const html=context.cell(f);
 assert.ok(html.includes('type="text" inputmode="'+mode+'"'),key+' HTML inputmode');
 assert.ok(html.includes('enterkeyhint="next"'),key+' NEXT');
}
for(const key of [
 'vz_ata','vz_arrCoordinatorStandby','vz_baggageUnloadFirstCart',
 'vz_lirPresent','vz_gpuComplete','vz_fwdDividerNetTime','vz_offloadDeliveryTime',
 'vz_sta','vz_eta','vz_std','vz_etd','vz_totalPaxLdm','vz_psaBaggageKgs',
 'vz_finalAdult','vz_finalInfant','vz_zone0A','vz_parkingPosition'
])assertMode(key,'numeric');
for(const key of [
 'vz_flightNumber','vz_acRegistration','vz_station','vz_routing',
 'vz_arrBaggageLoadedIn','vz_arrCargoLoadedIn','vz_offloadBagTags',
 'acuStart_copy','Name_copy','vz_date'
])assertMode(key,'text');
// Tractor/cart IDs are normally digits on the printed form; ABC remains
// available for exceptional alphanumeric equipment codes.
for(const key of [
 'vz_baggageUnloadFirstTractor','vz_baggageUnloadCartNo',
 'vz_baggageLoadLastTractor','vz_cargoLoadFirstTractor',
 'vz_cargoUnloadCartNo','vz_offloadTractorNo'
]){
 const f=field(key);
 assert.equal(context.mode(f),'numeric',key);
 assert.equal(context.mode(f,true),'text','native text fallback '+key);
 const html=context.cell(f);
 assert.match(html,/inputmode="numeric"/);
 assert.match(html,/vz632SwitchKeyboard\(this\)/);
 assert.match(html,/>ABC<\/button>/);
}
// Existing NIL values, slash markers and free-text notes remain strings.
context.draft.vz_totalPaxLdm='NIL';
assert.match(context.cell(field('vz_totalPaxLdm')),/value="NIL"/);
context.draft.vz_sta='/';
assert.match(context.cell(field('vz_sta')),/value="\/"/);
assert.equal(context.clock(field('vz_sta')),true);
assert.equal(context.clock(field('vz_std')),true);
assert.equal(context.clock(field('vz_arrBaggageLoadedIn')),false);
assert.match(tvj,/if\(tvjClockField\(f\)\&\&!isMarker\)\{v=norm\(v\)/,
  'legacy text schedule times must format 4 digit HHMM on quick save');
assert.match(tvj,/window\.vz632FillNIL=/,'retain original NIL quick fill');
assert.match(tvj,/window\.vz632Next=/,'retain NEXT navigation');
assert.match(tvj,/window\.vz632SwitchKeyboard=/,'retain ABC switch');
assert.doesNotMatch(tvj,/type="number"/,'do not use HTML number inputs: NIL and slash must remain possible');
const editable=registry.fields.filter(f=>!['checkbox','textarea'].includes(f.type));
const numeric=editable.filter(f=>context.mode({key:f.key,type:f.type})==='numeric');
assert(numeric.length>editable.length/2,'numeric should be majority of single-line TVJ inputs');
console.log('TVJ-GOF-035 keyboard mapping: '+numeric.length+'/'+editable.length+
 ' numeric-first; NIL, slash, free text, 4 digit times, ABC switch and NEXT preserved PASS');
