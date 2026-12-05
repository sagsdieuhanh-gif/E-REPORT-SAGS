/* V1.22 — Isolated ADMIN-only SVG 42.3 proof of concept. No production state writes. */
(function(root){
"use strict";
if(root.SAGSAdminVector423V1)return;
const NS="http://www.w3.org/2000/svg",W=1241,H=1755;
let box=null,page=1,model=Object.create(null),drawings=new Map(),chosen=null;
const $=id=>document.getElementById(id),el=(tag,cls,txt)=>{
 const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;
};
function authorized(){
 const s=root.__sagsGetSession?.()||{};
 return String(s.role||"").toUpperCase()==="AD" &&
   document.body.classList.contains("v157-authenticated") &&
   !!(s.profile?.username||root.currentUserProfile?.username) &&
   !!root.firebase?.auth?.().currentUser;
}
function svgNode(p,tag,attr,contents){
 const n=document.createElementNS(NS,tag);
 for(const [k,v] of Object.entries(attr||{}))n.setAttribute(k,String(v));
 if(contents!==undefined)n.textContent=String(contents);
 if(p)p.appendChild(n);
 return n;
}
const make=(p,tag,attr,contents)=>svgNode(p,tag,attr,contents);
function ink(p,x,y,value,opt={}){
 return make(p,"text",{x,y,fill:opt.color||"#171717",
  "font-family":opt.font||"Times New Roman,serif","font-size":opt.size||20,
  "font-weight":opt.bold?"700":"400","font-style":opt.italic?"italic":"normal",
  "text-anchor":opt.anchor||"start"},value);
}
function line(p,x1,y1,x2,y2,width=1,color="#222"){
 return make(p,"path",{d:"M"+x1+" "+y1+"L"+x2+" "+y2,fill:"none",stroke:color,"stroke-width":width});
}
function rect(p,x,y,w,h,stroke="#222",fill="white",thick=1){
 return make(p,"rect",{x,y,width:w,height:h,fill,stroke,"stroke-width":thick});
}
function lines(p,a,vertical=false){
 for(const pair of a)vertical?line(p,pair[0],pair[1],pair[0],pair[2]):line(p,pair[0],pair[1],pair[2],pair[1]);
}
function dots(p,x,y,w){return line(p,x,y,x+w,y,1.4,"#777")}
function header(p,num){
 rect(p,75,31,105,136,"#d1d5db","#f1f5f9");
 ink(p,86,78,"LOGO",{"bold":true,size:19,color:"#42536b"});
 ink(p,84,104,"chính thức",{"size":12,color:"#42536b"});
 ink(p,84,126,"không vẽ lại",{"size":12,color:"#42536b"});
 ink(p,357,111,"RAMP CO-ORDINATOR REPORT",{bold:true,size:32});
 ["Page: "+num+"/2","Revision No.: 04","Issuing date: 04Jun26",
  "Effective date: 07Jun26","Code: F/SAGS-CXR/42.3"].forEach((s,i)=>ink(p,943,53+i*26,s,{size:20}));
 line(p,75,167,1198,167,1.4);
}
function pageOne(p){
 header(p,1);
 const xs=[75,119,311,428,473,562,606,650,814,842,902,1003,1034,1108,1198];
 rect(p,75,197,1123,135);
 [245,289,332].forEach(y=>line(p,75,y,1198,y));
 [311,607,814,1034].forEach(x=>line(p,x,197,x,245));
 [428,902].forEach(x=>line(p,x,245,x,332));
 ink(p,85,225,"DATE:");dots(p,146,229,150);
 ink(p,322,225,"FLT No:");dots(p,398,229,94);dots(p,509,229,94);
 ink(p,620,225,"A/C TYPE:");dots(p,730,229,72);
 ink(p,826,225,"REGN:");dots(p,894,229,132);
 ink(p,1048,225,"BAY:");dots(p,1093,229,94);
 ink(p,86,275,"ROUTE:");dots(p,163,280,218);
 ink(p,440,275,"ARR PAX: TTL:");dots(p,605,280,47);
 ink(p,664,275,"C:");dots(p,688,280,46);ink(p,742,275,"Y:");
 ink(p,841,275,"I:");ink(p,914,275,"STA:");ink(p,1044,275,"ETA:");
 ink(p,86,317,"BOOKING: F:");ink(p,248,317,"C:");ink(p,355,317,"Y:");
 ink(p,441,317,"DEP PAX: TTL:");ink(p,663,317,"C:");
 ink(p,741,317,"Y:");ink(p,839,317,"I:");
 ink(p,916,317,"STD:");ink(p,1044,317,"ETD:");
 rect(p,75,332,1123,28);
 for(const [x,label] of [[185,"□ TURNAROUND"],[550,"□ DEPARTURE"],[917,"□ NIGHT STOP"]])ink(p,x,353,label,{size:19});
 rect(p,75,360,1123,28,"#222","#f8fafc");
 ink(p,638,380,"PREPARATION",{bold:true,size:23,anchor:"middle"});
 rect(p,75,389,1123,160);
 [442,495,549].forEach(y=>line(p,75,y,1198,y));
 [430,841].forEach(x=>line(p,x,389,x,495));
 ink(p,88,421,"ARR Information",{size:20});
 ink(p,443,411,"Priority Bag: ................     Y Bag: ................",{size:20});
 ink(p,443,437,"Cargo: .....................     Mail: .....................",{size:20});
 ink(p,854,411,"Special Load/D.G.: .........................",{size:18});
 ink(p,854,437,"Transit: .....................................",{size:18});
 ink(p,88,466,"DEP Information",{size:20});
 ink(p,88,490,"LIR/NOTOC receive at: ................",{size:18});
 ink(p,442,466,"Cargo: .............. Mail: ............. Special Load/D.G.: ............",{size:18});
 ink(p,443,491,"Estimated Bag: ........................................",{size:18});
 ink(p,86,519,"Special information: (WCHR .........../ UM .........../ INAD .........../ STCH .........../ VIP ...........)",
   {size:18,italic:true});
 ink(p,86,543,"Others: .................................................................................................................",
   {size:18,italic:true});
 rect(p,75,549,1123,55);
 [119,473,562,650].forEach(x=>line(p,x,549,x,604));
 line(p,75,604,1198,604);
 ink(p,94,584,"#",{"bold":true,size:21});
 ink(p,292,583,"AT PARKING BAY",{bold:true,size:23,anchor:"middle"});
 ink(p,517,576,"ARR",{bold:true,size:20,anchor:"middle"});
 ink(p,607,576,"DEP",{bold:true,size:20,anchor:"middle"});
 ink(p,919,581,"NOTES",{bold:true,size:22,anchor:"middle"});
 const steps=[
  ["FOD Inspection",""],
  ["Man power (PPE) & Equipment","Personnel stay outside ERA when anti-collision lights are on"],
  ["Pre flight briefing","RED Name: ................................"],
  ["VDGS/Marshaller",""]];
 steps.forEach((r,i)=>{const y=604+i*36;line(p,75,y+36,1198,y+36);
  [119,473,562,650].forEach(x=>line(p,x,y,x,y+36));
  ink(p,89,y+24,(i+1)+".",{size:19});
  ink(p,128,y+24,r[0],{size:19});ink(p,684,y+24,r[1],{size:r[1].length>47?16:18});
  ink(p,511,y+24,"□",{size:23});ink(p,601,y+24,i===3?"":"□",{size:23});
 });
 rect(p,75,748,1123,103);
 ink(p,87,771,"Ramp Manpower & Equipment:",{bold:true,size:21});
 ink(p,87,800,"Operator: ___ / ___    Porter: ___ / ___    Passenger step: ___ / ___",{size:18});
 ink(p,640,800,"Conveyor belt: ___ / ___    Tractor: ___ / ___",{size:18});
 ink(p,87,835,"GPU □        ACU □        ASU □        Highlift □        Lavatory □        Potable water □",{size:19});
 rect(p,75,851,1123,54);
 [119,473,562,650,1003,1108].forEach(x=>line(p,x,851,x,905));
 line(p,473,879,1198,879);
 ink(p,297,884,"HANDLING",{bold:true,size:22,anchor:"middle"});
 ink(p,560,873,"Time check",{bold:true,size:18,anchor:"middle"});
 ink(p,915,875,"HANDLING",{bold:true,size:21,anchor:"middle"});
 ink(p,1095,875,"Time Check",{bold:true,size:18,anchor:"middle"});
 ink(p,512,901,"Start",{bold:true,size:17,anchor:"middle"});
 ink(p,608,901,"Finish",{bold:true,size:17,anchor:"middle"});
 ink(p,1049,901,"Start",{bold:true,size:17,anchor:"middle"});
 ink(p,1154,901,"Finish",{bold:true,size:17,anchor:"middle"});
 const left=[
  "A/C chocked & coned","Perform walk around check (see B)",
  "Door Open and Receive Documents","Pax Disembarkation",
  "Refuelling","Catering (if any)","Cabin Cleaning (if any)",
  "Crew on Board (if any)","Flight plan Check (if any)",
  "Boarding call","Check latest LIR before loading",
  "Confirm Baggage matched","Pax Embarkation",
  "Confirm final load with W&B","Final info provided to Crew",
  "Cargo holds door closed","Cabin door closed",
  "Equipment, chocks/cones removed","Perform walk around check (see B)",
  "Pushback","Post-departure activities conducted"];
 const yRows=[905,934,963,992,1093,1122,1151,1180,1209,1238,1267,1296,1325,1354,1383,1412,1441,1470,1499,1528,1557,1586];
 left.forEach((label,i)=>{const y=yRows[i],endy=yRows[i+1]||1613;
  line(p,75,endy,650,endy);
  [119,473,562].forEach(x=>line(p,x,y,x,endy));
  ink(p,87,y+21,(i+5)+".",{size:18});
  ink(p,130,y+21,label,{size:label.length>34?16:18});
 });
 rect(p,650,905,548,111);
 [1003,1108].forEach(x=>line(p,x,905,x,1016));
 ink(p,664,935,"Offload From 1st to last Bag",{size:18});
 ink(p,664,965,"Offload last cargo",{size:18});
 line(p,650,961,1198,961);
 rect(p,650,1016,548,77);
 ink(p,664,1041,"Cargo hold inspection (See A): ARR □ DEP □",{size:18});
 ink(p,664,1071,"Loaded/unloaded in correct sequence: ARR □ DEP □",{size:18});
 rect(p,75,1016,575,77);
 ink(p,86,1040,"ARR Delay:  No □  Yes □,  Delay: ....... mins",{size:19,italic:true});
 ink(p,86,1070,"Remarks: ................................................",{size:18,italic:true});
 rect(p,650,1093,548,327);
 [1123,1153,1183,1213,1243,1273,1372].forEach(y=>line(p,650,y,1198,y));
 [1003,1108].forEach(x=>line(p,x,1093,x,1273));
 ink(p,918,1116,"ONLOAD",{bold:true,size:22,anchor:"middle"});
 const rightRows=["Cargo/mail check","From 1st to last cargo","From 1st to last bag","Check-in closed"];
 rightRows.forEach((str,i)=>ink(p,664,1146+i*30,str,{size:18}));
 ink(p,668,1263,"1st: ADL / CHD / INF",{size:16});
 ink(p,855,1263,"2nd: ADL / CHD / INF",{size:16});
 ink(p,1043,1263,"3rd: ADL / CHD / INF",{size:16});
 ink(p,665,1400,"LMC Details (if any)",{size:19,italic:true});
 [1418,1446,1473,1500].forEach(y=>dots(p,668,y,520));
 ink(p,87,1612,"Special information: (WCHR .......... / UM .......... / INAD .......... / STCH .......... / VIP ..........)",{size:18,italic:true});
 ink(p,87,1640,"DEP Delay: No □   Yes □   Delay ......... mins due to .......................................",{size:18,italic:true});
 rect(p,75,1586,1123,72);line(p,75,1666,1198,1666);
 ink(p,86,1652,"Remarks: .......................................................................................................",{size:18,italic:true});
}
function pageTwo(p){
 header(p,2);
 rect(p,75,197,1123,476);
 for(let i=0;i<5;i++)dots(p,87,217+i*27,1095);
 ink(p,87,351,"AIRLINES REPRESENTATIVE COMMENTS",{bold:true,size:22});
 for(let i=0;i<6;i++)dots(p,87,377+i*27,1095);
 ink(p,87,534,"Representative or Ground Engineer (if any)",{bold:true,size:20});
 ink(p,87,663,"Full name: ............................................................",{size:18});
 rect(p,75,700,1123,140);
 line(p,650,700,650,840);
 line(p,75,735,1198,735);
 ink(p,88,725,"A. Cargo hold inspection",{bold:true,italic:true,size:21,color:"#343cff"});
 ink(p,663,725,"B. Ground Servicing Panels & Aircraft access doors",{bold:true,italic:true,size:19});
 ink(p,87,759,"▪ Cargo door; Door seal; Ceiling; Sidewalls; Floor;",{italic:true,size:18});
 ink(p,126,787,"Compartment Nets / Divider Nets.",{italic:true,size:18});
 ink(p,87,810,"▪ Check cargo hold prior to unloading/after loading",{italic:true,size:18,color:"#343cff"});
 ink(p,664,758,"▪ Electrical; Air conditioning; Pneumatic;",{italic:true,size:18});
 ink(p,704,784,"Potable water; Lavatory (forward & after)",{italic:true,size:18});
 ink(p,664,810,"▪ FWD, AFT & BULK cargo door; Cabin doors",{italic:true,size:18});
 ink(p,75,885,"Notes:",{size:21,bold:true,color:"#143fff"});
 ink(p,75,914,"- All personnel follow Ramp safety procedure",{size:20,color:"#143fff"});
 ink(p,75,962,"i. Passenger walkways are clear of obstacles; passenger movement is supervised when walking on ramp",{size:17,color:"#143fff"});
 ink(p,75,991,"ii. Escape route of fuel vehicle is clear; fuel safety zone is restricted, safety precautions for fuelling",{size:17,color:"#143fff"});
 ink(p,90,1047,"OFFLOADED BAG CONTROL",{bold:true,size:21});
 rect(p,75,1050,1123,357);
 const xx=[75,118,294,367,508,655,766,941,1082,1198];
 xx.forEach(x=>line(p,x,1050,x,1407));
 line(p,75,1118,1198,1118);
 [1166,1214,1262,1310,1358].forEach(y=>line(p,75,y,1198,y));
 const cols=[["No",96],["Number of pcs.",209],["Dest.",331],["Tag number",438],["Notified time",580],["ULD No/",711],["Completed time",849],["Reload",1012],["Pos.",1140]];
 cols.forEach(([x,pos])=>ink(p,pos,1084,x,{size:pos===849?16:18,bold:true,anchor:"middle"}));
 ink(p,711,1106,"Position",{size:16,anchor:"middle"});
 for(let i=0;i<6;i++)ink(p,93,1148+i*48,(i+1)+".",{size:19});
 ink(p,169,1457,"CO-ORDINATOR (ARR)",{size:23,bold:true});
 ink(p,805,1457,"CO-ORDINATOR (DEP)",{size:23,bold:true});
 ink(p,75,1598,"Full name: ......................................................",{size:19});
 ink(p,704,1598,"Full name: ......................................................",{size:19});
 line(p,75,1666,1198,1666);
}
function fieldList(){
 try{
  if(typeof fields!=="undefined"&&Array.isArray(fields))return fields.filter(f=>(f.page===1||f.page===2)&&f.type!=="display"&&f.type!=="displayCheck");
 }catch(_){}
 return [];
}
function svgPage(which){
 const started=performance.now();
 const svg=make(null,"svg",{viewBox:"0 0 "+W+" "+H,width:W,height:H,role:"group","aria-label":"Vector 42.3 trang "+which});
 svg.classList.add("er423Paper");rect(svg,0,0,W,H,"none","#fff");
 which===1?pageOne(svg):pageTwo(svg);
 const hits=make(svg,"g",{"data-er423-layer":"hits"}),values=make(svg,"g",{"data-er423-layer":"values"});
 let count=0;
 for(const f of fieldList().filter(f=>f.page===which)){
  const x=Math.max(0,Math.round(f.x*W)),y=Math.max(0,Math.round(f.y*H));
  const w=Math.max(15,Math.round(f.w*W)),h=Math.max(15,Math.round(f.h*H));
  if(!f.key||x>=W||y>=H)continue;
  make(hits,"rect",{x,y,width:w,height:h,fill:"#00bada","fill-opacity":".025",
   stroke:"#2c9eb9","stroke-opacity":".28","stroke-width":1,"data-er423-field":f.key,
   tabindex:"0",role:"button","aria-label":String(f.label||f.key)});count++;
  if(model[f.key]!==undefined)paintValue(values,f,model[f.key]);
 }
 svg.addEventListener("click",event=>{const t=event.target.closest?.("[data-er423-field]");if(t)pick(t.getAttribute("data-er423-field"))});
 svg.addEventListener("keydown",event=>{
  if(event.key==="Enter"||event.key===" "){const t=event.target.closest?.("[data-er423-field]");if(t){event.preventDefault();pick(t.getAttribute("data-er423-field"))}}
 });
 drawings.set(which,{svg,values});
 const latency=(performance.now()-started).toFixed(1);
 $("er423Metrics").textContent="SVG: "+latency+" ms · "+count+" vùng nhập · "+svg.querySelectorAll("*").length+" node · 0 ảnh nền";
 return svg;
}
function paintValue(layer,f,value){
 const previous=[...layer.querySelectorAll("[data-er423-value]")].find(n=>n.getAttribute("data-er423-value")===f.key);
 if(previous)previous.remove();
 if(value==null||value==="")return;
 const x=Math.max(0,Math.round((f.vx??f.x)*W));
 const y=Math.max(0,Math.round((f.vy??f.y)*H));
 const h=Math.max(20,Math.round((f.vh??f.h)*H));
 let str=String(value).replace(/\s+/g," ").slice(0,f.multiline?120:80);
 if(f.type==="check")str=value?"✓":"";
 if(!str)return;
 const n=make(layer,"text",{x:x+3,y:y+Math.min(h-2,Math.max(17,Math.round(h*.72))),"data-er423-value":f.key,
  fill:"#095c83","font-size":Math.min(19,Math.max(12,h*.55)),
  "font-weight":"700","font-family":"Arial,sans-serif","pointer-events":"none"},str);
 return n;
}
function pick(key){
 if(!authorized()){close();return}
 const f=fieldList().find(x=>x.key===key&&x.page===page);
 if(!f)return;
 chosen=f;
 $("er423EditorTitle").textContent=String(f.label||f.key)+" · "+key;
 const input=$("er423Value"),area=$("er423Long");
 const multi=!!f.multiline;
 input.hidden=multi;area.hidden=!multi;
 const active=multi?area:input;
 active.value=model[key]??"";
 active.inputMode=f.inputMode==="numeric"||f.filter==="number"?"numeric":"text";
 $("er423Editor").hidden=false;
 if(f.type==="check"){model[key]=!model[key];updateValue();return}
 active.focus({preventScroll:true});active.select?.();
}
function updateValue(){
 if(!chosen)return;
 const f=chosen,field=f.multiline?$("er423Long"):$("er423Value");
 if(f.type!=="check")model[f.key]=field.value;
 const drawing=drawings.get(page);
 if(drawing)paintValue(drawing.values,f,model[f.key]);
 $("er423Edited").textContent=Object.keys(model).filter(k=>model[k]!==""&&model[k]!==false).length+" trường dữ liệu thử · KHÔNG LƯU";
}
function render(){
 if(!box||!authorized()){close();return}
 page=Number(page)===2?2:1;
 const stage=$("er423Stage");stage.replaceChildren(drawings.get(page)?.svg||svgPage(page));
 $("er423Page").textContent="Trang "+page+"/2";
 $("er423Editor").hidden=true;chosen=null;
 $("er423Next").textContent=page===1?"Trang 2 →":"← Trang 1";
 $("er423Edited").textContent=Object.keys(model).filter(k=>model[k]!==""&&model[k]!==false).length+" trường dữ liệu thử · KHÔNG LƯU";
}
function close(){if(box){box.remove();box=null}drawings.clear();chosen=null;model=Object.create(null)}
function open(){
 if(!authorized()){root.alert("Chỉ tài khoản ADMIN đã đăng nhập mới được dùng bản thử nghiệm.");return false}
 if(box){box.hidden=false;return true}
 const style=$("er423VectorStyle")||el("style");
 if(!style.id){style.id="er423VectorStyle";style.textContent=[
 "#er423VectorDemo{position:fixed;inset:0;z-index:85000;background:#071522;color:#eef7fc;font:14px/1.4 system-ui,Arial,sans-serif;display:flex;flex-direction:column}",
 "#er423VectorDemo[hidden],#er423VectorDemo [hidden]{display:none!important}",
 "#er423VectorDemo *{box-sizing:border-box}",
 "#er423VectorDemo .er423Bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px max(10px,env(safe-area-inset-right));background:#0c2539;border-bottom:1px solid #416678}",
 "#er423VectorDemo .er423Bar strong{font-size:15px;margin-right:auto}",
 "#er423VectorDemo button{min-height:42px;border:1px solid #517b92;border-radius:9px;background:#173b55;color:#fff;padding:7px 11px;cursor:pointer;font-weight:700}",
 "#er423VectorDemo button:focus-visible,#er423VectorDemo [tabindex]:focus-visible{outline:3px solid #14bfd8;outline-offset:2px}",
 "#er423VectorDemo .er423Info{padding:5px 11px;background:#123148;color:#c5e1ed;font-size:12px}",
 "#er423VectorDemo .er423View{flex:1;overflow:auto;overscroll-behavior:contain;padding:12px 10px max(16px,env(safe-area-inset-bottom));background:#142b3b}",
 "#er423VectorDemo .er423Stage{margin:auto;max-width:930px;min-width:0}",
 "#er423VectorDemo svg.er423Paper{display:block;width:100%;height:auto;background:#fff;box-shadow:0 8px 32px #0008}",
 "#er423VectorDemo svg [data-er423-field]{cursor:pointer}",
 "#er423VectorDemo svg [data-er423-field]:hover{stroke:#00a4d5;stroke-opacity:1;fill-opacity:.12}",
 "#er423VectorDemo .er423Editor{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;background:#102c41;border-top:1px solid #416678}",
 "#er423VectorDemo .er423Editor input,#er423VectorDemo .er423Editor textarea{flex:1 1 160px;max-width:500px;min-width:0;padding:9px 12px;border:1px solid #8db7ce;border-radius:8px;background:#fff;color:#112e43;font-size:16px}",
 "#er423VectorDemo .er423Editor label{font-weight:700;flex:1 1 180px}",
 "@media(max-width:650px){#er423VectorDemo .er423Bar{padding:7px 8px}#er423VectorDemo .er423Bar strong{flex-basis:100%}#er423VectorDemo .er423View{padding:5px 0}#er423VectorDemo .er423Stage{width:100%}}"
 ].join("\n");document.head.appendChild(style)}
 box=el("section");box.id="er423VectorDemo";box.setAttribute("role","dialog");box.setAttribute("aria-modal","true");box.setAttribute("aria-label","ADMIN thử nghiệm biểu mẫu 42.3 vector");
 const bar=el("header","er423Bar"),title=el("strong","","🧪 ADMIN · THỬ NGHIỆM 42.3 KHÔNG ẢNH");
 const next=el("button","","Trang 2 →");next.id="er423Next";next.type="button";
 const reset=el("button","","Xóa dữ liệu thử");reset.type="button";
 const dismiss=el("button","","Đóng thử nghiệm");dismiss.type="button";
 bar.append(title,next,reset,dismiss);
 const note=el("div","er423Info","Bản SVG thử nghiệm, chưa phải bản gốc pixel-perfect. Không tải PNG/JPG, không ghi dữ liệu chuyến bay hoặc Firebase.");
 const info=el("div","er423Info"),stageWrap=el("div","er423View"),stage=el("div","er423Stage");
 stage.id="er423Stage";stageWrap.append(stage);
 const metrics=el("span"),edited=el("span"),pageText=el("span");
 metrics.id="er423Metrics";edited.id="er423Edited";pageText.id="er423Page";
 info.append(pageText," · ",metrics," · ",edited);
 const editor=el("footer","er423Editor");editor.id="er423Editor";editor.hidden=true;
 const editorTitle=el("label");editorTitle.id="er423EditorTitle";
 const field=el("input");field.id="er423Value";field.type="text";field.autocomplete="off";
 const area=el("textarea");area.id="er423Long";area.rows=2;area.hidden=true;
 editor.append(editorTitle,field,area);
 box.append(bar,note,info,stageWrap,editor);document.body.appendChild(box);
 next.addEventListener("click",()=>{page=page===1?2:1;render()});
 reset.addEventListener("click",()=>{model=Object.create(null);drawings.clear();render()});
 dismiss.addEventListener("click",close);
 box.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();close()}});
 field.addEventListener("input",updateValue);area.addEventListener("input",updateValue);
 page=1;render();
 return true;
}
root.SAGSAdminVector423V1={open,close};
})(window);
