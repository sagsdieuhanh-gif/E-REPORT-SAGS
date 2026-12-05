'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const boot=fs.readFileSync('app/boot/32-v6494-aviation-shell.js','utf8');
const inline=html.match(/<script id="sags-admin-svg423-lazy-loader">([\s\S]*?)<\/script>/)?.[1]||'';
assert.ok(inline,'Admin vector trial must retain a lazy loader');
const css=fs.readFileSync('app/styles/aviation-reference.v1.css','utf8');
const final=css.slice(css.indexOf('/* V1.24 — AD SVG 42.3 lab'));
assert.match(final,/#v6494AviationHome \.v6494Scroll > #v423HomeEntry/,'button must use visible home parent, not hidden QuickGrid');
assert.match(final,/display:flex!important/,'desktop shortcut must have visible display');
assert.match(final,/@media\(max-width:767px\)/,'mobile layout must be explicitly visible');
assert.match(final,/order:2/,'mobile shortcut must appear before dashboard cards');
assert.doesNotMatch(final,/\.sheet|\.paper|@media print/,'do not change official paper or PDF');

assert.match(boot,/class="v6494Scroll"/,'visible Aviation scroll surface must exist');
assert.match(inline,/hero\.insertAdjacentElement\("afterend",button\)/,'shortcut must mount outside hidden QuickGrid');
assert.match(inline,/button\.id="v423HomeEntry"/);
assert.match(inline,/session\.role==="AD"&&p\.active!==false&&p\.deleted!==true/,'do not show for non-Admin or deactivated profiles');
assert.match(inline,/document\.body\?\.classList\.contains\("v157-authenticated"\)/);
assert.match(inline,/button\.addEventListener\("click"/);
assert.match(inline,/root\.sagsAdminSvg423Open\(\)/,'open existing SVG lab directly on click');
assert.doesNotMatch(inline,/openDailyRosterManager|drAdminSvg423Button/,'not hidden behind Daily Roster');
const events={},nodes=new Map(),children=[];
const scroll={querySelector:k=>k==='.v6494Hero'?hero:null};
const hero={insertAdjacentElement(where,el){assert.equal(where,'afterend');children.unshift(el);el.parentElement=scroll;nodes.set(el.id,el)}};
nodes.set('v6494AviationHome',{querySelector:k=>k==='.v6494Scroll'?scroll:null});
let currentRole='CBTT',active=true,authenticated=true,calls=0,prevented=0,stopped=0;
const doc={readyState:'complete',body:{classList:{contains:x=>authenticated&&x==='v157-authenticated'}},
 getElementById:k=>nodes.get(k)||null,querySelector:()=>({content:'V1.24'}),
 createElement:tag=>({tagName:tag.toUpperCase(),disabled:false,setAttribute(){},style:{},listeners:{},
  addEventListener(name,callback){this.listeners[name]=callback},
  remove(){nodes.delete(this.id);const i=children.indexOf(this);if(i>=0)children.splice(i,1)}}),
 addEventListener(name,fn){events[name]=fn},head:{appendChild(){}}};
const root={__sagsGetSession:()=>({role:currentRole,profile:{active}}),addEventListener(name,fn){events[name]=fn}};
vm.runInNewContext(inline,{window:root,document:doc,console,alert:()=>{}});
assert.equal(nodes.has('v423HomeEntry'),false,'normal employee cannot see Admin shortcut');
currentRole='AD';events['sags:home-shown']();
assert.equal(children.length,1,'Admin sees exactly one standalone shortcut');
const btn=nodes.get('v423HomeEntry');assert.match(btn.innerHTML,/42\.3 VECTOR TEST/);
root.sagsAdminSvg423Open=()=>{calls++;return Promise.resolve()};
(async()=>{
 await btn.listeners.click({preventDefault(){prevented++},stopPropagation(){stopped++}});
 assert.equal(calls,1);assert.equal(prevented,1);assert.equal(stopped,1);
 events['sags:home-shown']();assert.equal(children.length,1,'must not duplicate on repeated home open');
 currentRole='DH';events['sags:rolechange']();assert.equal(children.length,0,'role revoke removes shortcut');
 currentRole='AD';active=false;events['sags:profilechange']();assert.equal(children.length,0,'inactive Admin does not see shortcut');
 active=true;authenticated=false;events['sags:logout']();assert.equal(children.length,0,'logout removes shortcut');
 console.log('V1.24 Admin visible home 42.3 vector shortcut: direct one-tap, RBAC, no duplicates, logout cleanup PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
