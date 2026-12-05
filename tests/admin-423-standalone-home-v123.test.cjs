'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const boot=fs.readFileSync('app/boot/32-v6494-aviation-shell.js','utf8');
const inline=html.match(/<script id="sags-admin-svg423-lazy-loader">([\s\S]*?)<\/script>/)?.[1]||'';
assert.ok(inline,'Admin vector trial must retain a lazy loader');
assert.match(boot,/class=\\"v6494QuickGrid\\"/,'shortcut belongs in actual Aviation home quick action grid');
assert.match(inline,/grid\.prepend\(button\)/,'place separate feature button at beginning of home actions');
assert.match(inline,/button\.id="v423HomeEntry"/);
assert.match(inline,/session\.role==="AD"&&p\.active!==false&&p\.deleted!==true/,'do not show for non-Admin or deactivated profiles');
assert.match(inline,/document\.body\?\.classList\.contains\("v157-authenticated"\)/);
assert.match(inline,/button\.addEventListener\("click"/);
assert.match(inline,/root\.sagsAdminSvg423Open\(\)/,'open existing SVG lab directly on click');
assert.doesNotMatch(inline,/openDailyRosterManager|drAdminSvg423Button/,'not hidden behind Daily Roster');
const events={},nodes=new Map(),children=[];
const grid={prepend(el){children.unshift(el);el.parentNode=this;nodes.set(el.id,el)}};
nodes.set('v6494AviationHome',{querySelector:k=>k==='.v6494QuickGrid'?grid:null});
let currentRole='CBTT',active=true,authenticated=true,calls=0,prevented=0,stopped=0;
const doc={readyState:'complete',body:{classList:{contains:x=>authenticated&&x==='v157-authenticated'}},
 getElementById:k=>nodes.get(k)||null,querySelector:()=>({content:'V1.23'}),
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
 console.log('V1.23 Admin home 42.3 vector shortcut: direct one-tap, RBAC, no duplicates, logout cleanup PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
