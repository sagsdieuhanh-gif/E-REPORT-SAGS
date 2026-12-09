/* AD-only 42.3 form workspace. Fixed artwork is traced from original page pixels,
   not reconstructed from invented labels; test values are never operational data. */
(function(root){
"use strict";
if(root.SAGSAdminVector423Lab)return;
const ID="sagsVector423Lab",SCHEMA="./data/fsags423-vector-lab.v1.json",ns="http://www.w3.org/2000/svg";
let schema=null,loading=null,page=0,current=null,data=Object.create(null),pane=null,svg=null,generation=0,vectorPages=new Map();
const $=id=>document.getElementById(id),S=v=>String(v??"");
const isAdmin=()=>{const s=root.__sagsGetSession?.()||{},p=s.profile||{};return s.role==="AD"&&p.active!==false&&p.deleted!==true&&document.body.classList.contains("v157-authenticated")};
const node=(name,attrs={},text)=>{const el=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,S(v));if(text!==undefined)el.textContent=S(text);return el};
const css=`
#sagsVector423Lab{position:fixed;inset:0;z-index:65030;background:#0a1b29;color:#f4f9fc;font:14px/1.45 system-ui,Arial,sans-serif;display:none;box-sizing:border-box;overflow:hidden}
#sagsVector423Lab.show{display:flex;flex-direction:column}
#sagsVector423Lab *{box-sizing:border-box}
#sagsVector423Lab .v423Head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;background:#102a3a;border-bottom:1px solid #466678;flex-wrap:wrap}
#sagsVector423Lab h2{font-size:16px;color:#fff;margin:0}
#sagsVector423Lab .v423Hint{font-size:12px;color:#b8d1df}
#sagsVector423Lab .v423Actions,#sagsVector423Lab .v423Tabs{display:flex;gap:5px;flex-wrap:wrap}
#sagsVector423Lab .v423Tabs{padding:5px 10px;background:#102a3a;border-bottom:1px solid #466678}
#sagsVector423Lab .v423Tabs button{flex:1}
#sagsVector423Lab button,#sagsVector423Lab input,#sagsVector423Lab select,#sagsVector423Lab textarea{font:inherit;min-height:40px;border-radius:8px;border:1px solid #66899d}
#sagsVector423Lab button{background:#144d67;color:#fff;padding:6px 9px;font-weight:700;cursor:pointer}
#sagsVector423Lab button[aria-selected="true"]{background:#8cdbd8;color:#082c3b;border-color:#9beaf5}
#sagsVector423Lab button:focus-visible,#sagsVector423Lab input:focus-visible,#sagsVector423Lab select:focus-visible{outline:2px solid #8ae5ed;outline-offset:2px}
#sagsVector423Lab .v423Body{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:8px;min-height:0;flex:1;padding:8px}
#sagsVector423Lab .v423Canvas{min-width:0;min-height:0;overflow:auto;background:#dbe6ee;display:flex;justify-content:center;align-items:flex-start;border-radius:8px;padding:8px;overscroll-behavior:contain}
#sagsVector423Lab svg{display:block;width:min(100%,880px);height:auto;flex:0 0 auto;background:#fff;touch-action:pan-y}
#sagsVector423Lab .v423Editor{min-width:0;min-height:0;overflow:auto;background:#102b3b;padding:10px;border:1px solid #345e72;border-radius:8px;display:flex;flex-direction:column;gap:6px}
#sagsVector423Lab .v423Editor label{font-weight:700;font-size:12px;color:#e3f6fb}
#sagsVector423Lab .v423Editor input,#sagsVector423Lab .v423Editor select,#sagsVector423Lab .v423Editor textarea{width:100%;min-width:0;background:#fff;color:#102838;padding:6px}
#sagsVector423Lab .v423Editor .v423Metric{background:#0a1f2d;border-radius:8px;padding:7px;font-size:11px;color:#cee3ef}
#sagsVector423Lab .v423Foot{padding:5px 10px calc(5px + env(safe-area-inset-bottom));background:#102a3a;font-size:11px;color:#e6d8ab}
#sagsVector423Lab [data-f]{cursor:pointer}
#sagsVector423Lab [data-f]:focus-visible rect{stroke:#0e7490;stroke-width:2}
#sagsVector423Lab [hidden]{display:none!important}
@media(max-width:767px){#sagsVector423Lab .v423Body{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;padding:4px;gap:4px}#sagsVector423Lab .v423Canvas{padding:2px}#sagsVector423Lab .v423Editor{max-height:30dvh;min-height:110px;padding:6px}#sagsVector423Lab .v423Head{padding:7px}#sagsVector423Lab .v423Head .v423Hint{display:none}#sagsVector423Lab button{min-height:38px;font-size:12px}#sagsVector423Lab .v423Editor .v423Metric{font-size:10px}}
`;
function ensure(){
if($(ID))return $(ID);
const style=document.createElement("style");style.id="v423LabStyle";style.textContent=css;document.head.appendChild(style);
const main=document.createElement("section");main.id=ID;main.setAttribute("role","dialog");main.setAttribute("aria-modal","true");main.setAttribute("aria-label","ADMIN biểu mẫu 42.3 vector thử nghiệm");
main.innerHTML='<header class="v423Head"><div><h2>42.3 VECTOR · ADMIN</h2><div class="v423Hint">F/SAGS-CXR/42.3 · Revision 04 · 07Jun26 · Chỉ thử nghiệm</div></div><div class="v423Actions"><button id="v423Sample" type="button">Dữ liệu mẫu</button><button id="v423Reset" type="button">Xóa thử</button><button id="v423Exit" type="button">← Quay lại</button></div></header><nav class="v423Tabs" role="tablist" aria-label="Trang biểu mẫu"><button id="v423Page1" role="tab" aria-controls="v423Paper" aria-selected="true" type="button">42.3 · Trang 1</button><button id="v423Page2" role="tab" aria-controls="v423Paper" aria-selected="false" type="button">42.3 · Trang 2</button></nav><div class="v423Body"><div role="tabpanel" class="v423Canvas" id="v423Paper"></div><aside class="v423Editor"><strong>NHẬP THỬ · chạm vào ô trên mẫu</strong><label for="v423Pick">Trường dữ liệu</label><select id="v423Pick"></select><label for="v423Input">Giá trị thử</label><textarea id="v423Input" rows="2" autocomplete="off" spellcheck="false"></textarea><button id="v423Tick" type="button" hidden>✓ / bỏ tích</button><div class="v423Metric" id="v423Metric" role="status"></div></aside></div><footer class="v423Foot">BẢN VECTOR THỬ NGHIỆM · Không ghi hồ sơ, không ký hoặc xuất chứng từ thật. Đường nét trích từ mẫu gốc, chưa nghiệm thu in ấn.</footer>';
document.body.appendChild(main);
$("v423Page1").onclick=()=>switchPage(0);$("v423Page2").onclick=()=>switchPage(1);
$("v423Sample").onclick=()=>{fillSample();void render()};$("v423Reset").onclick=()=>{data=Object.create(null);void render()};
$("v423Exit").onclick=close;$("v423Pick").onchange=()=>select($("v423Pick").value);
$("v423Input").oninput=()=>update($("v423Input").value);$("v423Tick").onclick=()=>update(data[current?.[0]]?"":"✓");
$("v423Paper").addEventListener("click",e=>{const g=e.target.closest?.("[data-f]");if(g)select(g.getAttribute("data-f"))});
$("v423Paper").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.closest?.("[data-f]")){e.preventDefault();select(e.target.closest("[data-f]").getAttribute("data-f"))}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$(ID)?.classList.contains("show"))close()});
return main;
}
const records=()=>schema?.pages[page]?.fields||[];
const val=f=>S(data[f[0]]??(f[0]==="route2"?"CXR":""));
const rect=f=>({x:f[3]*schema.w,y:f[4]*schema.h,w:f[5]*schema.w,h:f[6]*schema.h});
function svgField(f){
const [key,label,type]=f,{x,y,w,h}=rect(f),g=node("g",{"data-f":key,role:"button",tabindex:0,"aria-label":label});
g.appendChild(node("rect",{x,y,width:w,height:h,fill:"transparent",stroke:"none","stroke-width":1.5}));
g.appendChild(node("g",{"data-v":key,"pointer-events":"none"}));
return g;
}
function paintValue(f){
const target=svg?.querySelector('[data-v="'+f[0]+'"]');if(!target)return;
target.replaceChildren();const v=val(f);if(!v||f[2]==="signature")return;
const {x,y,w,h}=rect(f),s=f[7]||{},rows=Math.max(1,s.rows||1),align=f[2]==="checkbox"?"center":s.align||"left",font=Math.min(s.font||20,h/rows*.8),xx=align==="center"?x+w/2:align==="right"?x+w-1:x+1;
const make=(value,yy)=>node("text",{x:xx,y:yy,"text-anchor":align==="center"?"middle":align==="right"?"end":"start","font-family":"Times New Roman, serif","font-size":font,"font-weight":s.weight||700,"font-style":s.style||"normal",fill:s.color||"#003b8e","dominant-baseline":"middle"},value);
const lines=rows===1?[v.replace(/\n/g," ")]:v.split("\n").slice(0,rows);
for(let i=0;i<lines.length;i++){const t=make(lines[i],y+(i+.5)*h/rows);target.appendChild(t);try{if(t.getComputedTextLength()>w-2){t.setAttribute("textLength",Math.max(1,w-2));t.setAttribute("lengthAdjust","spacingAndGlyphs")}}catch(_){}}
}
function fillSample(){Object.assign(data,{date:"09/12/2026",fltBefore:"3U3939",fltAfter:"3U3940",route1:"CTU",route2:"CXR",route3:"CTU",regn:"B-1234",turnaround:"✓",eta:"18:30"})}
function select(key){
if(!isAdmin()){close();return}
current=records().find(f=>f[0]===key)||null;
const pick=$("v423Pick"),input=$("v423Input"),tick=$("v423Tick");
pick.value=current?.[0]||"";input.value=current?val(current):"";input.disabled=!current||["signature","computed","checkbox"].includes(current[2]);tick.hidden=current?.[2]!=="checkbox";
for(const r of svg?.querySelectorAll("[data-f] rect")||[]){const selected=r.parentNode.getAttribute("data-f")===current?.[0];r.setAttribute("stroke",selected?"#0284c7":"none");r.setAttribute("fill",selected?"#38bdf81a":"transparent")}
}
function update(value){
if(!isAdmin()||!current||["signature","computed"].includes(current[2]))return;
data[current[0]]=current[2]==="checkbox"?(value?"✓":""):S(value).slice(0,300);paintValue(current);$("v423Input").value=data[current[0]];
}
function readJson(path){
const build=document.querySelector('meta[name="sags-release-build"]')?.content||"current";
return fetch(path+"?v="+encodeURIComponent(build),{cache:"force-cache"}).then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()});
}
function loadVector(p){
if(!vectorPages.has(p)){
const job=readJson("./data/fsags423-vector-page-"+(p+1)+".json").then(v=>{
if(v.width!==schema.w||v.height!==schema.h||!Array.isArray(v.paths)||v.paths.length>200||v.paths.some(x=>!Array.isArray(x)||!/^#[0-9a-f]{6}$/.test(x[0])||typeof x[1]!=="string"||!/^[Mhlvz0-9 -]+$/.test(x[1])))throw Error("Dữ liệu vector không hợp lệ");return v;
}).catch(e=>{vectorPages.delete(p);throw e});vectorPages.set(p,job);
}return vectorPages.get(p);
}
async function render(){
if(!isAdmin()){close();return}
if(!schema||!pane?.classList.contains("show"))return;
const ticket=++generation,p=page,start=performance.now(),paper=$("v423Paper");
$("v423Metric").textContent="Đang dựng trang "+(p+1)+"…";
$("v423Page1").setAttribute("aria-selected",String(p===0));$("v423Page2").setAttribute("aria-selected",String(p===1));
try{
const v=await loadVector(p);if(ticket!==generation||!isAdmin()||!pane.classList.contains("show"))return;
const fields=records();svg=node("svg",{viewBox:"0 0 "+schema.w+" "+schema.h,xmlns:ns,"aria-label":"FSAGS 42.3 trang "+(p+1)});
svg.appendChild(node("rect",{x:0,y:0,width:schema.w,height:schema.h,fill:"#fff"}));
const art=node("g",{"pointer-events":"none","aria-hidden":"true"});for(const [fill,d] of v.paths)art.appendChild(node("path",{d,fill,"fill-rule":"evenodd"}));svg.appendChild(art);
const group=node("g",{id:"v423Fields"});for(const f of fields)group.appendChild(svgField(f));svg.appendChild(group);
paper.replaceChildren(svg);paper.scrollTop=0;for(const f of fields)paintValue(f);
const pick=$("v423Pick"),op=document.createElement("option");op.value="";op.textContent="Chọn ô để nhập thử";
pick.replaceChildren(op,...fields.map(f=>{const o=document.createElement("option");o.value=f[0];o.textContent=f[1];return o}));
current=null;select(null);
$("v423Metric").textContent="Trang "+(p+1)+" · "+fields.length+" vùng nhập · "+v.paths.length+" nhóm đường vector · "+(performance.now()-start).toFixed(1)+" ms gồm tải/dựng · 0 ảnh nền";
}catch(e){if(ticket===generation){paper.replaceChildren();$("v423Metric").textContent="Không mở được vector: "+S(e.message)}}
}
function switchPage(p){if(p===0||p===1){page=p;void render()}}
async function open(){
if(!isAdmin())return alert("Chỉ ADMIN đang đăng nhập được thử biểu mẫu 42.3.");
pane=ensure();pane.classList.add("show");const ticket=++generation;page=0;data=Object.create(null);$("v423Metric").textContent="Đang tải cấu hình…";
try{if(!loading)loading=readJson(SCHEMA).then(s=>{if(s.id!=="fsags423-vector-lab"||s.pages?.length!==2||s.w!==1241||s.h!==1755)throw Error("Sai schema 42.3");return schema=s}).catch(e=>{loading=null;throw e});
await loading;if(ticket===generation&&isAdmin()&&pane.classList.contains("show"))await render();
}catch(e){if(ticket===generation)$("v423Metric").textContent="Không mở được cấu hình: "+S(e.message)}
}
function close(){generation++;if(pane)pane.classList.remove("show");data=Object.create(null);svg=null;current=null;vectorPages.clear();const p=$("v423Paper");if(p)p.replaceChildren()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!isAdmin())close()});
for(const e of ["sags:logout","sags:rolechange","sags:profilechange"])root.addEventListener(e,()=>{if(!isAdmin())close()});
root.SAGSAdminVector423Lab=Object.freeze({open,close});
})(window);
