/* Admin-only SVG 42.3 vector prototype. No real flight records or PDF changes. */
(function(root){
'use strict';
if(root.SAGS423VectorLab)return;
const NS='http://www.w3.org/2000/svg',ID='sags423VectorLab',STYLE_ID='sags423VectorLabStyle';
const PAGE_WIDTH=1241,PAGE_HEIGHT=1755;
const S=v=>String(v==null?'':v),PAGES=[1,2];
const initial=()=>({
 date:'05/12/2026',fltBefore:'3U3939',fltAfter:'3U3940',acType:'A320',
 regn:'B-0000',bayBefore:'08',bayAfter:'08',route1:'TFU',route2:'CXR',route3:'TFU',
 arrPaxTTL:'182',arrPaxC:'8',arrPaxY:'174',arrPaxI:'0',
 depPaxTTL:'180',depPaxC:'8',depPaxY:'172',depPaxI:'0',
 sta:'14:35',eta:'14:36',std:'16:20',etd:'16:25',priorityBag:'12',
 yBag:'154',arrCargo:'2.1T',arrMail:'NIL',depCargo:'1.8T',
 depMail:'NIL',estimatedBag:'160',special:'NIL',
 turnaround:true,fodArr:true,fodDep:true,arrivalRemarks:'',depRemarks:''
});
let values=initial(),page=1,host=null,svg=null,actionsBound=false,exampleImage=null;
function isAdmin(){
 const session=root.__sagsGetSession?.()||{},profile=session.profile||root.currentUserProfile||{};
 const role=S(session.role||profile.role||root.currentRole).toUpperCase();
 const login=document.getElementById('roleLoginModal');
 return role==='AD'&&document.body.classList.contains('v157-authenticated')
   &&profile.active!==false&&profile.deleted!==true
   &&(!login||getComputedStyle(login).display==='none');
}
function E(parent,tag,attrs,textContent){
 const node=document.createElementNS(NS,tag);
 for(const [name,value] of Object.entries(attrs||{}))node.setAttribute(name,S(value));
 if(textContent!=null)node.textContent=S(textContent);
 if(parent)parent.appendChild(node);
 return node;
}
function rect(x,y,w,h,fill='#fff',stroke='#242424',width=1){
 return E(svg,'rect',{x,y,width:w,height:h,fill,stroke,'stroke-width':width});
}
function line(x1,y1,x2,y2,w=1,stroke='#242424',dash=''){
 const a={x1,y1,x2,y2,stroke,'stroke-width':w};
 if(dash)a['stroke-dasharray']=dash;
 return E(svg,'line',a);
}
function text(x,y,label,size=20,opts={}){
 const attrs={x,y,'font-size':size,'font-family':'Times New Roman,serif',
  'fill':opts.color||'#111','font-weight':opts.bold?'700':'400'};
 if(opts.anchor)attrs['text-anchor']=opts.anchor;
 if(opts.italic)attrs['font-style']='italic';
 return E(svg,'text',attrs,label);
}
function field(key,x,y,size=20,anchor='start'){
 const el=text(x,y,values[key]||'',size,{color:'#075f9b',bold:true,anchor});
 el.dataset.vectorField=key;return el;
}
function tick(key,x,y,w=20){
 rect(x,y,w,w,'#fff','#111',1.3);
 const path=E(svg,'path',{d:'M'+(x+4)+' '+(y+10)+' l5 5 l9 -11',
  fill:'none',stroke:'#066a9e','stroke-width':2.7,'stroke-linecap':'round'});
 path.dataset.vectorTick=key;path.style.display=values[key]?'':'none';
}
function dots(x1,x2,y){line(x1,y,x2,y,1.8,'#222','1 4')}
function heading(n){
 rect(0,0,PAGE_WIDTH,PAGE_HEIGHT,'#fff','none',0);
 // Official asset only: never reinterpret or redraw the SAGS logotype.
 E(svg,'image',{href:'./assets/branding/logo.png?v=2',x:86,y:33,width:180,height:134,
  preserveAspectRatio:'xMinYMid meet'});
 text(600,114,'RAMP CO-ORDINATOR REPORT',31,{bold:true,anchor:'middle'});
 [['Page: '+n+'/2',50],['Revision No.: 04',77],['Issuing date: 04Jun26',105],
  ['Effective date: 07Jun26',132],['Code: F/SAGS-CXR/42.3',157]]
  .forEach(r=>text(942,r[1],r[0],21));
 line(75,168,1200,168);
 line(75,1667,1210,1667);
 text(639,1691,'Verify that this is the correct version before use',23,
  {italic:true,anchor:'middle'});
}
function band(y,h,label){
 rect(75,y,1123,h,'#fff');
 text(637,y+h-7,label,22,{bold:true,anchor:'middle'});
}
function layoutRow(y,xs,labels,fontsize=20,height=28){
 xs.forEach((x,i)=>{line(x,y,x,y+height);
  if(labels[i])text(x+7,y+height-7,labels[i],fontsize)});
 line(xs[xs.length-1],y,xs[xs.length-1],y+height);
 line(xs[0],y,xs[xs.length-1],y);
 line(xs[0],y+height,xs[xs.length-1],y+height);
}
function pageOne(){
 heading(1);
 rect(75,197,1123,134);
 [311,607,814,1034].forEach(x=>line(x,197,x,244));
 line(75,244,1198,244);line(75,288,1198,288);
 [429,901].forEach(x=>line(x,244,x,331));
 text(86,226,'DATE:',20);field('date',157,226,19);
 text(320,226,'FLT No:',20);field('fltBefore',405,226,19);
 text(492,226,'/',20);field('fltAfter',515,226,19);
 text(618,226,'A/C TYPE:',19);field('acType',729,226,19);
 text(826,226,'REGN:',19);field('regn',906,226,19);
 text(1044,226,'BAY:',19);field('bayBefore',1101,226,19);text(1142,226,'/',20);field('bayAfter',1162,226,19);
 text(86,272,'ROUTE:',21);field('route1',171,272,19);text(237,272,'/',20);field('route2',254,272,19);text(310,272,'/',20);field('route3',333,272,19);
 text(440,272,'ARR PAX: TTL:',20);field('arrPaxTTL',604,272,18);
 text(664,272,'/C:',18);field('arrPaxC',704,272,18);
 text(751,272,'/Y:',18);field('arrPaxY',786,272,18);
 text(912,272,'STA:',19);field('sta',960,272,17);text(1038,272,'ETA:',19);field('eta',1098,272,17);
 text(86,315,'BOOKING: F........ /C........ /Y.........',20);
 text(440,315,'DEP PAX: TTL:',20);field('depPaxTTL',604,315,18);
 text(664,315,'/C:',18);field('depPaxC',704,315,18);
 text(751,315,'/Y:',18);field('depPaxY',786,315,18);
 text(912,315,'STD:',19);field('std',960,315,17);text(1038,315,'ETD:',19);field('etd',1098,315,17);
 rect(75,331,1123,29,'#fff');
 tick('turnaround',185,335,20);text(211,352,'TURNAROUND',20);
 tick('departure',551,335,20);text(577,352,'DEPARTURE',20);
 tick('nightStop',919,335,20);text(944,352,'NIGHT STOP',20);
 band(360,28,'PREPARATION');
 rect(75,388,1123,108,'#fff');
 line(75,442,1198,442);
 [429,842].forEach(x=>line(x,388,x,496));
 text(86,423,'ARR Information',22);
 text(441,415,'Priority Bag:',19);field('priorityBag',566,415,17);
 text(645,415,'Y Bag:',19);field('yBag',710,415,17);
 text(441,436,'Cargo:',18);field('arrCargo',516,436,18);
 text(651,436,'Mail:',18);field('arrMail',709,436,18);
 text(854,415,'Special Load/D.G:',18);text(854,437,'Transit: .......................',18);
 text(86,462,'DEP Information',22);text(86,485,'LIR/NOTOC receive at: .............',18);
 text(441,461,'Cargo:',18);field('depCargo',511,461,18);
 text(653,461,'Mail:',18);field('depMail',711,461,18);
 text(441,485,'Estimated Bag:',18);field('estimatedBag',609,485,18);
 text(854,461,'Special Load/D.G:',18);
 rect(75,496,1123,52,'#fff');
 text(86,518,'Special information: (WCHR........../UM........../INAD........../STCH........../VIP............)',19,{italic:true});
 text(86,541,'Others: ..........................................................................................................................',18,{italic:true});
 rect(75,548,1123,200,'#fff');
 line(75,603,1198,603);[118,473,562,650].forEach(x=>line(x,548,x,748));
 line(75,631,650,631);line(75,670,650,670);line(75,710,650,710);
 [473,562].forEach(x=>line(x,603,x,748));
 text(86,582,'#',20,{bold:true});text(196,585,'AT PARKING BAY',21,{bold:true});
 text(515,585,'ARR',21,{bold:true,anchor:'middle'});
 text(607,585,'DEP',21,{bold:true,anchor:'middle'});
 text(924,583,'NOTES',21,{bold:true});
 const bay=['FOD Inspection','Man power (PPE) & Equipment','Pre flight briefing','VDGS/Marshaller'];
 for(let i=0;i<4;i++){const yy=[623,654,696,737][i];
  text(87,yy,(i+1)+'.',19);text(130,yy,bay[i],20);
  tick(i===0?'fodArr':'bayA'+i,507,yy-21,20);
  if(i<3)tick(i===0?'fodDep':'bayD'+i,596,yy-21,20);
 }
 text(664,645,'Personnel stay outside ERA when anti-collision lights are on',18);
 text(664,695,'RED Name .....................',19);
 rect(562,710,88,38,'#111','#111');
 rect(75,748,1123,102,'#fff');
 text(86,771,'Ramp Manpower & Equipment:',21,{bold:true});
 text(86,798,'Operator: ___ / ___    Porter: ___ / ___    Passenger step: ___ / ___',19);
 text(630,798,'Conveyor belt: ___ / ___    Tractor: ___ / ___',19);
 text(86,837,'GPU □          ACU □          ASU □          Highlift □        Lavatory □       Potable water □',20);
 rect(75,850,1123,56,'#fff');
 [118,473,562,650,1020,1107].forEach(x=>line(x,850,x,906));
 line(473,878,650,878);line(1020,878,1198,878);
 text(250,884,'HANDLING',21,{bold:true});text(560,874,'Time check',20,{bold:true,anchor:'middle'});
 text(557,899,'Start     Finish',17,{bold:true,anchor:'middle'});
 text(794,884,'HANDLING',21,{bold:true});text(1104,874,'Time Check',20,{bold:true,anchor:'middle'});
 text(1110,899,'Start     Finish',17,{bold:true,anchor:'middle'});
 const tasks=[
 'A/C chocked & coned','Perform walk around check (see B)','Door Open and Receive Documents',
 'Pax Disembarkation (i)','Refuelling (ii)','Catering (if any)',
 'Cabin Cleaning (if any)','Crew on Board (if any)','Flight plan Check (if any)',
 'Boarding call','Check latest LIR before loading','Confirm Baggage matched',
 'Pax Embarkation (ii)','Confirm final load with W&B','Final info provided to Crew',
 'Cargo holds door closed','Cabin door closed','Equipment, chocks/cones removed',
 'Perform walk around check (see B)','Pushback','Post-departure activities conducted'];
 const startY=906,rowH=31;
 for(let i=0;i<tasks.length;i++){
  const y=startY+i*rowH;
  line(75,y+rowH,650,y+rowH);
  text(87,y+22,(i+5)+'.',17);
  text(130,y+22,tasks[i],Math.min(20,tasks[i].length>36?17:20));
  line(118,y,118,y+rowH);line(473,y,473,y+rowH);
  line(562,y,562,y+rowH);
 }
 // The right-hand handling column is divided into operational blocks, not per-left row.
 rect(650,906,548,193,'#fff');
 [935,962,989,1016,1099].forEach(y=>line(650,y,1198,y));
 text(662,927,'Offload From 1st to last Bag',19);
 text(662,956,'Offload last cargo',19);
 text(662,1050,'Cargo hold inspection (See A):  ARR □  DEP □',17);
 text(662,1080,'Loaded/unloaded in correct sequence: ARR □  DEP □',17);
 rect(650,1099,548,326,'#fff');
 bandRight(1099,36,'ONLOAD');
 ['Cargo/mail check','From 1st to last cargo','From 1st to last bag','Check-in closed']
  .forEach((x,i)=>{const y=1140+i*28;line(650,y,1198,y);text(663,y-7,x,18)});
 text(665,1260,'The 1st:             The 2nd:             The 3rd:',19);
 text(662,1300,'ADL: ......          ADL: ......          ADL: ......',19);
 text(662,1330,'CHD: ......         CHD: ......         CHD: ......',19);
 text(662,1360,'INF:  ......          INF:  ......          INF:  ......',19);
 text(663,1410,'Total Bags        Total Bags          Total Bags',18);
 rect(650,1425,548,121,'#fff');
 text(663,1453,'LMC Details (if any)',20,{italic:true});
 [1474,1499,1524].forEach(y=>dots(662,1187,y));
 // Working left panel masks, reproduced as vector rectangles.
 rect(562,1099,88,211,'#111','#111');
 rect(562,1363,88,182,'#111','#111');
 rect(75,1550,1123,110,'#fff');
 text(86,1574,'Special information: (WCHR........ /UM........ /INAD........ /STCH........ /VIP........)',18,{italic:true});
 text(86,1603,'DEP Delay:  No □  Yes □  Delay ........ mins due to ...................................................',18,{italic:true});
 text(86,1634,'Remarks: ...................................................................................................................',18,{italic:true});
}
function bandRight(y,h,label){rect(650,y,548,h,'#fff');text(922,y+h-9,label,21,{bold:true,anchor:'middle'})}
function pageTwo(){
 heading(2);
 rect(75,197,1123,476,'#fff');
 for(let i=0;i<5;i++)dots(86,1189,216+i*26);
 text(86,352,'AIRLINES REPRESENTATIVE COMMENTS',22,{bold:true});
 for(let i=0;i<6;i++)dots(86,1189,377+i*27);
 text(86,539,'Representative or Ground Engineer  (if any)',21,{bold:true});
 text(86,664,'Full name: ...................................................',20);
 rect(75,701,1123,139,'#fff');
 line(650,701,650,840);line(75,734,1198,734);
 text(86,726,'A. Cargo hold inspection',21,{bold:true,italic:true,color:'#122bb9'});
 text(662,726,'B. Ground Servicing Panels & Aircraft access doors',20,{bold:true,italic:true});
 text(88,759,'▪  Cargo door; Door seal; Ceiling; Sidewalls; Floor;',19,{italic:true});
 text(122,785,'Compartment Nets/ Divider Nets.',19,{italic:true});
 text(88,810,'▪  Check cargo hold prior to unloading/after loading',19,{italic:true,color:'#163de2'});
 text(664,759,'▪  Electrical; Air conditioning; Pneumatic; Potable',18,{italic:true});
 text(705,785,'water; Lavatory (forward & after)',18,{italic:true});
 text(664,810,'▪  FWD, AFT & BULK cargo door; Cabin doors',18,{italic:true});
 text(75,893,'Notes:',20,{bold:true,color:'#143bd7'});
 text(75,919,'- All personnel follow Ramp safety procedure',19,{color:'#143bd7'});
 text(75,971,'i. Passenger walkways are clear of obstacles; passenger movement is supervised when walking on ramp',18,{color:'#143bd7'});
 text(75,997,'ii. Escape route of fuel vehicle is clear, fuel safety zone is restricted, safety precautions for fuelling with passenger onboard',17,{color:'#143bd7'});
 text(90,1045,'OFFLOADED BAG CONTROL',21,{bold:true});
 rect(75,1050,1123,359,'#fff');
 // Eight editable columns modeled as vector geometry, no bitmap table.
 const xs=[75,126,294,365,505,653,766,940,1081,1198];
 for(const x of xs)line(x,1050,x,1409);
 line(75,1117,1198,1117);line(940,1081,1198,1081);
 ['No','Number of pcs.','Dest.','Tag number','Notified time','ULD No/','Completed time','Reload']
  .forEach((t,i)=>text(xs[i]+7,1092,t,i===1?17:18,{bold:true}));
 text(666,1110,'Position',18,{bold:true});
 text(970,1104,'Time',18,{bold:true});text(1110,1104,'Pos.',18,{bold:true});
 for(let i=0;i<6;i++){const y=1117+(i+1)*48.66;line(75,y,1198,y);
  text(91,1117+i*48.66+31,(i+1)+'.',18)}
 text(169,1452,'CO-ORDINATOR (ARR)',21,{bold:true});
 text(802,1452,'CO-ORDINATOR (DEP)',21,{bold:true});
 text(75,1598,'Full name: ...................................................',20);
 text(700,1598,'Full name: ...................................................',20);
}
function render(){
 if(!host||!isAdmin()){close();return}
 const slot=host.querySelector('[data-vector-paper]');
 if(!slot)return;
 const start=performance.now();
 svg=document.createElementNS(NS,'svg');
 svg.setAttribute('viewBox','0 0 '+PAGE_WIDTH+' '+PAGE_HEIGHT);
 svg.setAttribute('role','img');
 svg.setAttribute('aria-label','FSAGS 42.3 trang '+page+' dựng bằng SVG');
 svg.classList.add('sags423VectorPaper');
 if(page===1)pageOne();else pageTwo();
 slot.replaceChildren(svg);
 host.querySelectorAll('[data-vector-page]').forEach(btn=>{
  const active=Number(btn.dataset.vectorPage)===page;
  btn.classList.toggle('selected',active);btn.setAttribute('aria-pressed',S(active));
 });
 const elapsed=Math.round((performance.now()-start)*10)/10;
 const stats=host.querySelector('[data-vector-stats]');
 if(stats)stats.textContent=page+'/2 · '+svg.querySelectorAll('*').length+
  ' phần tử SVG · vẽ '+elapsed+' ms · không có ảnh nền biểu mẫu';
 const image=host.querySelector('[data-vector-reference]');
 if(image){image.hidden=true;image.removeAttribute('src');}
 const compare=host.querySelector('[data-vector-compare]');
 if(compare)compare.setAttribute('aria-pressed','false');
}
function update(key,value){
 values[key]=value;
 if(!svg)return;
 for(const el of svg.querySelectorAll('[data-vector-field]')){
  if(el.dataset.vectorField===key)el.textContent=S(value);
 }
 for(const el of svg.querySelectorAll('[data-vector-tick]')){
  if(el.dataset.vectorTick===key)el.style.display=value?'':'none';
 }
}
const CSS=String.raw`
#sags423VectorLab{position:fixed;inset:0;z-index:2147483001;background:#061522f2;color:#ebf6fb;font:14px/1.45 "Segoe UI",Arial,sans-serif;display:none;overflow:auto;overscroll-behavior:contain}
#sags423VectorLab.open{display:block}
#sags423VectorLab *{box-sizing:border-box}
#sags423VectorLab .vlBar{position:sticky;top:0;z-index:3;background:#0c283a;display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px max(16px,env(safe-area-inset-right));border-bottom:1px solid #4a7586}
#sags423VectorLab .vlBar h2{font-size:18px;margin:0;color:#fff}
#sags423VectorLab .vlBar small{display:block;color:#a8c8d9}
#sags423VectorLab .vlBar button{margin-left:auto}
#sags423VectorLab .vlLayout{display:grid;grid-template-columns:minmax(250px,318px) minmax(0,1fr);gap:16px;max-width:1600px;margin:auto;padding:16px}
#sags423VectorLab .vlPanel{background:#0d2b3e;border:1px solid #31596d;border-radius:12px;padding:14px;align-self:start}
#sags423VectorLab h3{font-size:15px;margin:0 0 8px;color:#f4faff}
#sags423VectorLab p{margin:0 0 12px;color:#c6dae5}
#sags423VectorLab .vlFields{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#sags423VectorLab label{display:block;color:#d3e6ed;font-size:12px}
#sags423VectorLab label input{display:block;width:100%;min-width:0;margin-top:4px;font:15px Arial,sans-serif;background:#071f2d;color:#fff;border:1px solid #638596;border-radius:8px;padding:10px}
#sags423VectorLab .vlSwitch{display:flex;gap:7px;align-items:center;padding:8px 0;font-size:13px}
#sags423VectorLab .vlSwitch input{width:18px;height:18px;accent-color:#28c5d5}
#sags423VectorLab button{background:#145e81;color:#fff;border:1px solid #62b6ca;border-radius:9px;padding:11px 13px;font:700 13px Arial;cursor:pointer;min-height:44px}
#sags423VectorLab button:focus-visible,#sags423VectorLab input:focus-visible{outline:2px solid #7fe8ef;outline-offset:2px}
#sags423VectorLab button.selected{background:#2e9cbb}
#sags423VectorLab .vlActions{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
#sags423VectorLab .vlPaperWrap{background:#e5ebef;overflow:auto;border-radius:9px;padding:12px;min-width:0;text-align:center}
#sags423VectorLab .vlPaperWrap .sags423VectorPaper{display:block;background:#fff;width:100%;max-width:960px;height:auto;margin:0 auto;box-shadow:0 6px 20px #1b2d3d35}
#sags423VectorLab .vlPaperWrap img{display:block;width:100%;max-width:960px;margin:12px auto}
#sags423VectorLab .vlStats{font:12px Arial;color:#bfe6ec;margin-bottom:10px}
#sags423VectorLab .vlWarning{background:#174257;border:1px solid #3d8399;padding:10px;border-radius:8px;color:#e1f6fd}
@media(max-width:840px){#sags423VectorLab .vlLayout{grid-template-columns:1fr;padding:8px}#sags423VectorLab .vlFields{grid-template-columns:repeat(2,minmax(0,1fr))}#sags423VectorLab .vlBar h2{font-size:16px}#sags423VectorLab .vlPaperWrap{padding:5px}#sags423VectorLab .vlPanel{position:static}}
@media(prefers-reduced-motion:reduce){#sags423VectorLab *{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
`;
const sampleFields=[
 ['date','Ngày'],['fltBefore','Chuyến đến'],['fltAfter','Chuyến đi'],
 ['acType','Loại máy bay'],['regn','Số đăng ký'],['bayBefore','Bãi đến'],
 ['route1','Tuyến đến'],['route2','Điểm giữa'],['route3','Tuyến đi'],
 ['sta','STA'],['eta','ETA'],['std','STD'],['etd','ETD'],
 ['arrPaxTTL','ARR PAX'],['depPaxTTL','DEP PAX'],
 ['priorityBag','Priority Bag'],['estimatedBag','Estimated Bag']
];
function ensure(){
 if(host)return host;
 const style=document.createElement('style');style.id=STYLE_ID;style.textContent=CSS;document.head.appendChild(style);
 host=document.createElement('div');host.id=ID;host.setAttribute('aria-hidden','true');
 const bar=document.createElement('header');bar.className='vlBar';
 bar.innerHTML='<div><h2>ADMIN · THỬ NGHIỆM SVG 42.3</h2><small>Hai trang · Vector tự vẽ · không ảnh nền · thử nghiệm độc lập</small></div><button type="button" data-vector-close>ĐÓNG</button>';
 const layout=document.createElement('div');layout.className='vlLayout';
 const panel=document.createElement('section');panel.className='vlPanel';
 panel.innerHTML='<h3>Điền thử trên mẫu vector</h3><p>Chỉ dữ liệu giả lập trong bộ nhớ. Không lưu Roster, không sửa chuyến thật và không xuất PDF.</p><div class="vlFields" data-vector-fields></div><label class="vlSwitch"><input type="checkbox" data-vector-toggle="turnaround" checked>TURNAROUND</label><label class="vlSwitch"><input type="checkbox" data-vector-toggle="fodArr" checked>FOD Arrival</label><label class="vlSwitch"><input type="checkbox" data-vector-toggle="fodDep" checked>FOD Departure</label><div class="vlActions"><button type="button" data-vector-reset>Đặt lại dữ liệu mẫu</button></div><p class="vlWarning">Bản thử nghiệm để so sánh tốc độ và hình thức. Chưa thay thế FSAGS 42.3 chính thức; các ô nghiệp vụ/PDF thật vẫn hoạt động như cũ.</p>';
 const fields=panel.querySelector('[data-vector-fields]');
 for(const [key,label] of sampleFields){
  const labelEl=document.createElement('label');labelEl.textContent=label;
  const input=document.createElement('input');input.dataset.vectorInput=key;input.value=S(values[key]);input.autocomplete='off';
  labelEl.appendChild(input);fields.appendChild(labelEl);
 }
 const right=document.createElement('section');right.className='vlPanel';
 right.innerHTML='<div class="vlActions"><button data-vector-page="1" type="button">TRANG 1 / 2</button><button data-vector-page="2" type="button">TRANG 2 / 2</button><button data-vector-compare type="button" aria-pressed="false">Đối chiếu ảnh gốc (chỉ tải khi chọn)</button></div><p class="vlStats" data-vector-stats></p><div class="vlPaperWrap"><div data-vector-paper></div><img data-vector-reference alt="Mẫu gốc FSAGS 42.3 để đối chiếu" hidden></div>';
 layout.append(panel,right);host.append(bar,layout);document.body.appendChild(host);
 if(!actionsBound){
  actionsBound=true;
  host.addEventListener('click',e=>{
   const el=e.target.closest('button');
   if(!el||!isAdmin()){close();return}
   if(el.hasAttribute('data-vector-close'))close();
   if(el.dataset.vectorPage){page=Number(el.dataset.vectorPage);render()}
   if(el.hasAttribute('data-vector-reset')){
    values=initial();host.querySelectorAll('[data-vector-input]').forEach(i=>i.value=S(values[i.dataset.vectorInput]));
    host.querySelectorAll('[data-vector-toggle]').forEach(i=>i.checked=!!values[i.dataset.vectorToggle]);render();
   }
   if(el.hasAttribute('data-vector-compare')){
    const img=host.querySelector('[data-vector-reference]');
    if(!img)return;
    const active=!img.hidden;
    if(active){img.hidden=true;img.removeAttribute('src');el.setAttribute('aria-pressed','false')}
    else{img.src='./forms/fsags42.3/page-0'+page+'.png?v=2';img.hidden=false;el.setAttribute('aria-pressed','true')}
   }
  });
  host.addEventListener('input',e=>{
   if(!isAdmin()){close();return}
   const input=e.target.closest('[data-vector-input]');if(input)update(input.dataset.vectorInput,input.value);
   const toggle=e.target.closest('[data-vector-toggle]');if(toggle)update(toggle.dataset.vectorToggle,toggle.checked);
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&host?.classList.contains('open'))close()});
  root.addEventListener('sags:logout',close);
  root.addEventListener('sags:rolechange',()=>{if(!isAdmin())close()});
 }
 return host;
}
function open(){
 if(!isAdmin())return false;
 ensure();page=1;
 host.classList.add('open');host.setAttribute('aria-hidden','false');
 render();host.querySelector('[data-vector-close]')?.focus();return true;
}
function close(){
 if(!host)return;
 host.classList.remove('open');host.setAttribute('aria-hidden','true');
 host.querySelector('[data-vector-paper]')?.replaceChildren();
 const img=host.querySelector('[data-vector-reference]');if(img){img.hidden=true;img.removeAttribute('src');}
 svg=null;
}
root.SAGS423VectorLab=Object.freeze({open,close,isAdmin,
 stats:()=>({page,svgNodes:svg?.querySelectorAll('*')?.length||0,
  usesRasterPage:!!svg?.querySelector('image[href*="forms/"]')})});
})(window);
