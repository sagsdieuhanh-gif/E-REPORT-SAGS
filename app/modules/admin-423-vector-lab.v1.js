/* ADMIN FSAGS 42.3 image-free SVG pilot; no production state or database writes. */
(function(root){
"use strict";
if(root.SAGSAdmin423VectorLab)return;
var NS="http://www.w3.org/2000/svg", lab=null, fields=null, page=1, selected="", values=Object.create(null), widgets=new Map();
var get=id=>document.getElementById(id), str=v=>String(v==null?"":v);
function allowed(){
 var s=root.__sagsGetSession?.()||{},r=str(s.role||s.profile?.role||root.currentRole).toUpperCase();
 return (r==="AD"||r==="ADMIN")&&document.body.classList.contains("v157-authenticated");
}
function sv(tag,atts,content){
 var e=document.createElementNS(NS,tag);
 Object.entries(atts||{}).forEach(pair=>e.setAttribute(pair[0],str(pair[1])));
 if(content!==undefined)e.textContent=str(content);return e;
}
function add(el,tag,atts,content){var n=sv(tag,atts,content);el.appendChild(n);return n}
function label(el,x,y,value,size,weight){return add(el,"text",{x:x,y:y,fill:"#24435d","font-family":"Arial, sans-serif","font-size":size||14,"font-weight":weight||600},value)}
var sections={
 1:[["FLIGHT INFORMATION",150,345],["LOAD / PASSENGERS",345,555],["PARKING / EQUIPMENT",555,855],["RAMP HANDLING TIMES",855,1570],["RAMP REPORT",1570,1700]],
 2:[["GENERAL REMARKS",150,338],["AIRLINES REPRESENTATIVE COMMENTS",338,700],["ADDITIONAL DETAILS",700,1075],["BAGGAGE RECORD",1075,1425],["CO-ORDINATOR CONFIRMATION",1425,1700]]
};
function draw(){
 if(!allowed()){close();return}
 var svg=get("v423labSvg"),start=performance.now();
 svg.replaceChildren();widgets.clear();svg.setAttribute("viewBox","0 0 1241 1755");svg.setAttribute("role","img");
 svg.setAttribute("aria-label","FSAGS 42.3 dựng bằng SVG, không sử dụng hình ảnh nền");
 add(svg,"rect",{width:1241,height:1755,fill:"white"});
 add(svg,"rect",{x:40,y:34,width:1160,height:1685,fill:"none",stroke:"#37566d","stroke-width":2});
 label(svg,66,76,"SAGS · CXR",25,800);label(svg,375,76,"RAMP HANDLING REPORT",30,800);
 label(svg,430,108,"FSAGS 42.3 · VECTOR TECHNICAL PROTOTYPE",15,600);
 label(svg,1095,76,"PAGE "+page+"/2",15,700);
 add(svg,"line",{x1:65,y1:125,x2:1175,y2:125,stroke:"#37566d","stroke-width":2});
 sections[page].forEach(function(r){
   add(svg,"rect",{x:65,y:r[1],width:1112,height:r[2]-r[1],fill:"none",stroke:"#b6cbd8"});
   add(svg,"rect",{x:65,y:r[1],width:1112,height:26,fill:"#e6f1f6"});
   label(svg,77,r[1]+19,r[0],14,800);
 });
 var previous=-100,active=fields.fields.filter(f=>f.p===page);
 active.forEach(function(f){
  if(f.y-previous>31&&f.x>210){label(svg,78,f.y+Math.min(f.h*.7,17),f.l.slice(0,Math.min(28,Math.floor((f.x-80)/7))),12,500);previous=f.y}
  var g=add(svg,"g",{"data-vector-key":f.k,tabindex:0,role:"button","aria-label":f.l+" · "+f.k});
  var rect=add(g,"rect",{x:f.x,y:f.y,width:Math.max(12,f.w),height:Math.max(15,f.h),rx:2,fill:f.k===selected?"#dcf7ff":"#f2faff",stroke:f.k===selected?"#087fb3":"#8aabbf"});
  var val=str(values[f.k]||"");
  var txt=add(g,"text",{x:f.x+3,y:f.y+Math.min(21,Math.max(12,f.h*.72)),"font-family":"Arial, sans-serif","font-size":Math.min(16,f.h*.56),fill:"#08719c","font-weight":700,"pointer-events":"none"},val.length>21?val.slice(0,19)+"…":val);
  add(g,"title",{},f.l+": "+(val||"Chưa nhập"));
  widgets.set(f.k,{rect:rect,txt:txt});
  g.addEventListener("click",function(){choose(f.k)});
  g.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(f.k)}});
 });
 get("v423labPerf").textContent="SVG: "+svg.querySelectorAll("*").length+" phần tử · "+active.length+" ô trang "+page+" · vẽ "+(performance.now()-start).toFixed(1)+" ms · 0 ảnh";
 get("v423labPage").textContent="Trang "+page+"/2";
 list();editor();
}
function list(){
 var area=get("v423labList"),q=str(get("v423labSearch").value).trim().toLowerCase(),fragment=document.createDocumentFragment();
 area.replaceChildren();
 fields.fields.filter(f=>f.p===page).forEach(function(f){
 if(q&&!(f.k+" "+f.l).toLowerCase().includes(q))return;
 var b=document.createElement("button");b.type="button";b.className="v423labItem"+(f.k===selected?" active":"");
 b.textContent=f.l+" · "+f.k+(values[f.k]?" ✓":"");b.onclick=function(){choose(f.k)};fragment.appendChild(b);
 });area.appendChild(fragment);
}
function choose(key){
 if(!allowed()){close();return}selected=key;
 widgets.forEach(function(v,k){v.rect.setAttribute("fill",k===key?"#dcf7ff":"#f2faff");v.rect.setAttribute("stroke",k===key?"#087fb3":"#8aabbf")});
 list();editor();get("v423labInput").focus({preventScroll:true});
}
function editor(){
 var f=fields.fields.find(x=>x.p===page&&x.k===selected),input=get("v423labInput");
 input.disabled=!f;input.value=f?str(values[f.k]||""):"";input.inputMode=f?.t==="number"||f?.t==="time"?"numeric":"text";
 input.placeholder=f?.t==="time"?"HH:MM":f?.t==="checkbox"?"Nhập ✓ hoặc để trống":"Nhập thử";
 get("v423labField").textContent=f?f.l+" ("+f.k+")":"Chọn một ô trên biểu mẫu";
 get("v423labHelp").textContent=f?f.t+" · x:"+Math.round(f.x)+" y:"+Math.round(f.y):"Có thể chọn ô ngay trên SVG hoặc từ danh sách";
}
function record(value){
 if(!allowed()){close();return}
 var f=fields.fields.find(x=>x.k===selected&&x.p===page);if(!f)return;
 var val=f.t==="checkbox"?(str(value).trim()?"✓":""):str(value);values[f.k]=val;
 var widget=widgets.get(f.k);if(widget)widget.txt.textContent=val.length>21?val.slice(0,19)+"…":val;
 get("v423labStatus").textContent=Object.values(values).filter(Boolean).length+" ô thử · KHÔNG LƯU LÊN MÁY CHỦ";
}
function close(){
 if(lab){lab.classList.remove("open");lab.setAttribute("aria-hidden","true");get("v423labSvg")?.replaceChildren()}
 widgets.clear();selected="";values=Object.create(null);
}
function install(){
 if(lab)return;
 var style=document.createElement("style");style.id="v423labStyle";
 style.textContent="#v423lab{display:none;position:fixed;inset:0;z-index:80200;background:#071624ed;color:#eff9ff;font:14px/1.4 Arial,sans-serif;padding:8px;box-sizing:border-box}#v423lab.open{display:flex;flex-direction:column}#v423lab *{box-sizing:border-box}#v423lab button{font:inherit;background:#154967;border:1px solid #71acc9;color:white;border-radius:8px;min-height:40px;padding:7px 10px;cursor:pointer}#v423lab button:focus-visible,#v423lab input:focus-visible{outline:2px solid #8ce8f8;outline-offset:2px}#v423lab .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#0b2a3a;border-radius:10px;padding:8px}#v423lab .top strong{margin-right:auto;font-size:16px}#v423lab .main{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,310px);gap:9px;min-height:0;flex:1;margin-top:9px}#v423lab .paper{overflow:auto;background:#b9cbd7;border-radius:8px;padding:12px;text-align:center}#v423lab svg{display:block;width:min(100%,850px);height:auto;min-width:580px;margin:0 auto;background:white}#v423lab svg [data-vector-key]{cursor:pointer}#v423lab aside{display:flex;flex-direction:column;gap:8px;min-height:0;overflow:hidden;background:#092b3f;border:1px solid #376079;border-radius:8px;padding:10px}#v423lab .list{overflow:auto;flex:1;min-height:60px;display:grid;gap:4px;align-content:start}#v423lab .list button{text-align:left;min-height:32px;font-size:12px}#v423lab .list button.active{background:#067baa}#v423lab input{font:inherit;width:100%;min-height:42px;border:1px solid #9cb5c5;border-radius:6px;padding:8px;background:#fff;color:#14374d}#v423lab small{color:#c7e2ed}#v423lab .warning{background:#124059;border-radius:7px;padding:9px;margin:0}@media(max-width:750px){#v423lab .main{grid-template-columns:1fr;grid-template-rows:minmax(220px,1fr) minmax(200px,42%)}#v423lab .paper{padding:5px}#v423lab .list{grid-template-columns:1fr 1fr}}";
 document.head.appendChild(style);
 lab=document.createElement("section");lab.id="v423lab";lab.setAttribute("role","dialog");lab.setAttribute("aria-label","ADMIN thử nghiệm vector 42.3");lab.setAttribute("aria-modal","true");
 lab.innerHTML='<header class="top"><strong>ADMIN TEST · FSAGS 42.3 SVG</strong><button id="v423labP1" type="button">Trang 1</button><button id="v423labP2" type="button">Trang 2</button><span id="v423labPage"></span><button id="v423labReset" type="button">Xóa dữ liệu thử</button><button id="v423labClose" type="button">Đóng</button></header><div class="main"><div class="paper"><svg id="v423labSvg" xmlns="http://www.w3.org/2000/svg"></svg></div><aside><p class="warning">THỬ NGHIỆM: vẽ 206 ô theo tọa độ 42.3 gốc, không dùng ảnh nền. Chưa xác nhận đường kẻ và chữ in giống bản gốc 100%. Không đọc/ghi hồ sơ chuyến, Firebase hoặc PDF.</p><small id="v423labPerf"></small><small id="v423labStatus">0 ô thử · KHÔNG LƯU LÊN MÁY CHỦ</small><input id="v423labSearch" type="search" placeholder="Tìm tên / mã ô" aria-label="Tìm ô"><div class="list" id="v423labList"></div><strong id="v423labField">Chọn ô</strong><small id="v423labHelp"></small><input id="v423labInput" disabled aria-label="Giá trị thử nghiệm"></aside></div>';
 document.body.appendChild(lab);
 get("v423labP1").onclick=function(){page=1;selected="";draw()};
 get("v423labP2").onclick=function(){page=2;selected="";draw()};
 get("v423labReset").onclick=function(){values=Object.create(null);selected="";draw();get("v423labStatus").textContent="0 ô thử · KHÔNG LƯU LÊN MÁY CHỦ"};
 get("v423labClose").onclick=close;get("v423labSearch").oninput=list;
 get("v423labInput").oninput=function(e){record(e.target.value)};
 lab.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();close()}});
}
async function open(){
 if(!allowed())throw Error("Chỉ tài khoản ADMIN được mở bản thử nghiệm FSAGS 42.3.");
 if(!fields){var res=await fetch("./data/fsags423-vector-lab.v1.json",{cache:"force-cache"});
 if(!res.ok)throw Error("Không tải được cấu hình 42.3");
 fields=await res.json();
 if(fields.form!=="FSAGS42.3"||fields.fields?.length!==206||fields.w!==1241||fields.h!==1755)throw Error("Cấu hình vector 42.3 không khớp bản gốc");
 }
 if(!allowed())throw Error("Phiên ADMIN đã thay đổi.");
 install();page=1;selected="";values=Object.create(null);lab.classList.add("open");lab.setAttribute("aria-hidden","false");draw();
}
root.SAGSAdmin423VectorLab={open:open,close:close};
root.addEventListener("sags:logout",close);
})(window);
