/* Admin-only SVG trial for FSAGS 42.3. SVG layout prototype, not a certified paper/PDF replacement. */
(function(root){
"use strict";
if(root.SAGSAdminVector423Lab)return;
const ID="sagsVector423Lab",SCHEMA="./data/fsags423-vector-lab.v1.json";
let schema=null,loading=null,page=0,current=null,data=Object.create(null),pane=null,svg=null;
const $=id=>document.getElementById(id),S=v=>String(v??""),N=n=>Number(n)||0;
const isAdmin=()=>{const s=root.__sagsGetSession?.()||{},p=s.profile||{};return s.role==="AD"&&p.active!==false&&p.deleted!==true&&document.body.classList.contains("v157-authenticated")};
const ns="http://www.w3.org/2000/svg",node=(name,attrs={},text)=>{const el=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,S(v));if(text!==undefined)el.textContent=S(text);return el};
const css=`
#sagsVector423Lab{position:fixed;inset:0;z-index:65030;background:#061321f2;color:#f4f9fc;font:14px/1.45 "Segoe UI",Roboto,Arial,sans-serif;display:none;box-sizing:border-box;overflow:hidden}
#sagsVector423Lab.show{display:flex;flex-direction:column}
#sagsVector423Lab *{box-sizing:border-box}
#sagsVector423Lab .v423Head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px max(12px,env(safe-area-inset-right));background:#102a3a;border-bottom:1px solid #466678;flex-wrap:wrap}
#sagsVector423Lab h2{font-size:17px;color:#fff;margin:0}
#sagsVector423Lab .v423Hint{font-size:12px;color:#b8d1df}
#sagsVector423Lab .v423Actions{display:flex;gap:8px;flex-wrap:wrap}
#sagsVector423Lab button,#sagsVector423Lab input,#sagsVector423Lab select{font:inherit;min-height:43px;border-radius:9px;border:1px solid #66899d}
#sagsVector423Lab button{background:#144d67;color:#fff;padding:8px 12px;font-weight:700;cursor:pointer}
#sagsVector423Lab button[aria-pressed="true"]{background:#146f84;border-color:#9beaf5}
#sagsVector423Lab button:focus-visible,#sagsVector423Lab input:focus-visible,#sagsVector423Lab select:focus-visible{outline:2px solid #8ae5ed;outline-offset:2px}
#sagsVector423Lab .v423Body{display:grid;grid-template-columns:minmax(0,1fr) 295px;gap:12px;min-height:0;flex:1;padding:12px}
#sagsVector423Lab .v423Canvas{min-width:0;min-height:0;overflow:auto;background:#dbe6ee;display:flex;justify-content:center;align-items:flex-start;border-radius:12px;padding:12px;overscroll-behavior:contain}
#sagsVector423Lab svg{display:block;width:min(100%,710px);height:auto;flex:0 0 auto;box-shadow:0 10px 30px #11283c45;background:#fff;touch-action:pan-y}
#sagsVector423Lab .v423Editor{min-width:0;overflow:auto;background:#102b3b;padding:15px;border:1px solid #345e72;border-radius:12px;display:flex;flex-direction:column;gap:10px}
#sagsVector423Lab .v423Editor label{font-weight:700;font-size:13px;color:#e3f6fb}
#sagsVector423Lab .v423Editor input,#sagsVector423Lab .v423Editor select{width:100%;min-width:0;background:#fff;color:#102838;padding:8px}
#sagsVector423Lab .v423Editor .v423Metric{background:#0a1f2d;border-radius:9px;padding:10px;font-size:12px;color:#cee3ef}
#sagsVector423Lab .v423Foot{padding:8px 14px calc(8px + env(safe-area-inset-bottom));background:#102a3a;border-top:1px solid #466678;font-size:12px;color:#e6d8ab}
#sagsVector423Lab [data-f]{cursor:pointer}
#sagsVector423Lab [data-f]:focus-visible rect{stroke:#0e7490;stroke-width:3}
@media(max-width:767px){#sagsVector423Lab .v423Body{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;padding:7px;gap:7px}#sagsVector423Lab .v423Canvas{padding:5px}#sagsVector423Lab .v423Editor{max-height:33dvh;min-height:135px;padding:10px}#sagsVector423Lab .v423Head{padding:9px}#sagsVector423Lab .v423Hint{font-size:11px}}
@media(prefers-reduced-motion:reduce){#sagsVector423Lab *{scroll-behavior:auto!important}}
`;
function ensure(){
if($(ID))return $(ID);
const style=document.createElement("style");style.id="v423LabStyle";style.textContent=css;document.head.appendChild(style);
const main=document.createElement("section");main.id=ID;main.setAttribute("role","dialog");main.setAttribute("aria-modal","true");main.setAttribute("aria-label","ADMIN thử nghiệm FSAGS 42.3 tự vẽ không ảnh");
main.innerHTML='<header class="v423Head"><div><h2>ADMIN · FSAGS 42.3 VECTOR TEST</h2><div class="v423Hint">Thử nghiệm 2 trang • không dùng PNG/JPG • không lưu dữ liệu chuyến</div></div><div class="v423Actions"><button id="v423Page1" type="button">Trang 1</button><button id="v423Page2" type="button">Trang 2</button><button id="v423Reset" type="button">Xóa dữ liệu thử</button><button id="v423Exit" type="button">Đóng</button></div></header><div class="v423Body"><div class="v423Canvas" id="v423Paper"></div><aside class="v423Editor"><strong>NHẬP THỬ TRƯỜNG DỮ LIỆU</strong><label for="v423Pick">Chọn trường trên trang (hoặc chạm vào ô)</label><select id="v423Pick"></select><label for="v423Input">Nội dung thử nghiệm</label><input id="v423Input" type="text" autocomplete="off" spellcheck="false"><button id="v423Tick" type="button" hidden>Đổi dấu tích ✓ / bỏ tích</button><div class="v423Metric" id="v423Metric" role="status"></div><p class="v423Hint">Bản thử dựng khung và vùng dữ liệu theo tọa độ registry. Đường kẻ/chữ cố định còn là bản dựng thử, chưa được duyệt giống 100% mẫu giấy.</p></aside></div><footer class="v423Foot">CHỈ THỬ GIAO DIỆN · Không có nút lưu, ký, xuất PDF hoặc ghi Firebase. Thoát sẽ xóa dữ liệu thử trên RAM.</footer>';
document.body.appendChild(main);
$("v423Page1").onclick=()=>switchPage(0);
$("v423Page2").onclick=()=>switchPage(1);
$("v423Reset").onclick=()=>{data=Object.create(null);render()};
$("v423Exit").onclick=close;
$("v423Pick").onchange=()=>select($("v423Pick").value);
$("v423Input").oninput=()=>update($("v423Input").value);
$("v423Tick").onclick=()=>update(data[current?.[0]]?"":"✓");
$("v423Paper").addEventListener("click",e=>{const g=e.target.closest?.("[data-f]");if(g)select(g.getAttribute("data-f"))});
$("v423Paper").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.closest?.("[data-f]")){e.preventDefault();select(e.target.closest("[data-f]").getAttribute("data-f"))}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$(ID)?.classList.contains("show"))close()});
return main;
}
const records=()=>schema?.pages[page]?.fields||[];
function val(f){if(f[0]==="route2")return data.route2||"CXR";return S(data[f[0]])}
function sectionBands(g){
const y=page===0?[145,350,560,760,1120,1470]:[145,320,660,1030,1420];
const labels=page===0?["FLIGHT DETAILS","ARRIVAL / DEPARTURE","SPECIAL LOAD / REMARKS","GROUND HANDLING OPERATIONS","OPERATION TIMELINE","FINAL INFORMATION"]:["GENERAL REMARKS","AIRLINE REPRESENTATIVE","SIGNATURE / ACKNOWLEDGEMENT","BAGGAGE OFFLOAD / RELOAD","ADDITIONAL RECORDS"];
for(let i=0;i<y.length;i++){g.appendChild(node("line",{x1:68,y1:y[i],x2:1173,y2:y[i],stroke:"#b8c9d2","stroke-width":1}));g.appendChild(node("rect",{x:70,y:y[i]+3,width:labels[i].length*10+35,height:21,rx:3,fill:"#e1eef3"}));g.appendChild(node("text",{x:79,y:y[i]+18,"font-family":"Arial","font-size":12,fill:"#214459","font-weight":700},labels[i]))}
}
function svgField(f){
const [key,label,type,x,y,w,h]=f,X=Math.max(54,x*schema.w),Y=Math.max(156,y*schema.h),W=Math.max(16,w*schema.w),H=Math.max(15,h*schema.h);
const g=node("g",{"data-f":key,role:"button",tabindex:0,"aria-label":label});
const checked=type==="checkbox",line=type==="signature"?"#6b97a8":"#c2d2da";
g.appendChild(node("rect",{x:X,y:Y,width:W,height:H,rx:checked?1:2,fill:checked?"#f4fbfb":"#ffffff",stroke:line,"stroke-width":current?.[0]===key?2.7:.85}));
if(!checked&&W>=67){const t=node("text",{x:X+3,y:Y-3,"font-family":"Arial","font-size":Math.max(8,Math.min(10,W/11)),fill:"#456779"},label.length>24?label.slice(0,23)+"…":label);g.appendChild(t)}
const value=node("text",{x:X+(checked?W/2:4),y:Y+Math.min(H-2,Math.max(13,H*.67)),"text-anchor":checked?"middle":"start","font-family":"Arial","font-weight":700,"font-size":Math.min(17,Math.max(10,H*.62)),fill:"#005a83","pointer-events":"none","data-v":key},val(f).slice(0,60));g.appendChild(value);return g;
}
function fillSample(){data.date="05/12/2026";data.fltBefore="3U3939";data.fltAfter="3U3940";data.route1="CTU";data.route2="CXR";data.route3="CTU";data.regn="B-1234";data.turnaround="✓";data.eta="18:30"}
function select(key){
if(!isAdmin()){close();return}
current=records().find(f=>f[0]===key)||records()[0]||null;
if(!current)return;
const pick=$("v423Pick");pick.value=current[0];$("v423Input").value=val(current);
$("v423Input").disabled=current[2]==="signature";$("v423Input").placeholder=current[2]==="signature"?"Không thử chữ ký trong phiên này":"Nhập giá trị thử...";
$("v423Tick").hidden=current[2]!=="checkbox";
const els=svg?.querySelectorAll("[data-f] rect")||[];
for(const rect of els)rect.setAttribute("stroke-width",rect.parentNode.getAttribute("data-f")===current[0]?"2.7":".85");
}
function update(value){
if(!isAdmin()||!current||current[2]==="signature")return;
const key=current[0];data[key]=current[2]==="checkbox"?(value?"✓":""):S(value).slice(0,300);
const el=svg?.querySelector('[data-v="'+key+'"]');if(el)el.textContent=S(data[key]).slice(0,60);
$("v423Input").value=data[key];
}
function render(){
if(!isAdmin()){close();return}
const start=performance.now(),paper=$("v423Paper");if(!paper||!schema)return;
const fields=records();svg=node("svg",{viewBox:"0 0 "+schema.w+" "+schema.h,xmlns:ns,"aria-label":"Trang "+(page+1)+" FSAGS 42.3 dựng SVG từ registry"});
svg.appendChild(node("rect",{x:0,y:0,width:schema.w,height:schema.h,fill:"#fff"}));
svg.appendChild(node("rect",{x:54,y:44,width:1130,height:1667,fill:"none",stroke:"#637a8b","stroke-width":1.5}));
svg.appendChild(node("text",{x:71,y:77,"font-family":"Arial","font-size":18,"font-weight":700,fill:"#184863"},"SAGS · CAM RANH INTERNATIONAL AIRPORT"));
svg.appendChild(node("text",{x:71,y:103,"font-family":"Arial","font-size":30,"font-weight":700,fill:"#163f60"},"RAMP HANDLING REPORT"));
svg.appendChild(node("text",{x:1165,y:83,"text-anchor":"end","font-family":"Arial","font-size":16,fill:"#345f70"},"F/SAGS-CXR/42.3  ·  "+(page+1)+"/2"));
sectionBands(svg);
const group=node("g",{id:"v423Fields"});
for(const f of fields)group.appendChild(svgField(f));svg.appendChild(group);
paper.replaceChildren(svg);
const pick=$("v423Pick");pick.replaceChildren(...fields.map(f=>{const op=document.createElement("option");op.value=f[0];op.textContent=f[1]+" · "+f[0];return op}));
current=null;select(fields[0]?.[0]);
$("v423Page1").setAttribute("aria-pressed",String(page===0));$("v423Page2").setAttribute("aria-pressed",String(page===1));
$("v423Metric").textContent="SVG tự vẽ • "+fields.length+" trường trên trang "+(page+1)+" • "+svg.querySelectorAll("*").length+" phần tử SVG • "+(performance.now()-start).toFixed(1)+" ms dựng khung trên thiết bị • 0 ảnh nền";
}
function switchPage(p){if(p<0||p>1)return;page=p;render()}
async function open(){
if(!isAdmin())return alert("Chỉ tài khoản ADMIN đang đăng nhập được mở bản thử 42.3.");
pane=ensure();pane.classList.add("show");
try{
$("v423Metric").textContent="Đang tải tọa độ biểu mẫu từ registry rút gọn...";
if(!loading)loading=fetch(SCHEMA,{cache:"force-cache"}).then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).then(s=>{if(s.id!=="fsags423-vector-lab"||s.pages?.length!==2)throw Error("Không đúng schema 42.3");schema=s;return s}).catch(e=>{loading=null;throw e});
await loading;if(!isAdmin())return close();fillSample();page=0;render();
}catch(e){$("v423Metric").textContent="Không mở được mẫu SVG: "+S(e.message);}}
function close(){if(pane)pane.classList.remove("show");data=Object.create(null);svg=null;current=null;const p=$("v423Paper");if(p)p.replaceChildren()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!isAdmin())close()});
root.SAGSAdminVector423Lab=Object.freeze({open,close});
})(window);
