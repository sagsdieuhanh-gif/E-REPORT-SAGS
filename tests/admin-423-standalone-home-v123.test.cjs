'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),inline=html.match(/<script id="sags-admin-svg423-lazy-loader">([\s\S]*?)<\/script>/)[1];
const nodes=new Map,events={},targets=['v6494Nav','v6494MobileMenu'].map(id=>({id,children:[],appendChild(el){el.parentElement=this;this.children.push(el);nodes.set(el.id,el)}}));
targets.forEach(x=>nodes.set(x.id,x));let role='DH',active=true,auth=true,calls=0,route=0;
const doc={readyState:'complete',body:{classList:{contains:()=>auth}},getElementById:k=>nodes.get(k)||null,createElement:()=>{const button={disabled:false,addEventListener(e,fn){this.click=fn}};return {querySelector:()=>button,remove(){nodes.delete(this.id);const a=this.parentElement.children;a.splice(a.indexOf(this),1)}}}};
const root={__sagsGetSession:()=>({role,profile:{active}}),addEventListener:(k,f)=>events[k]=f,SAGSAviationBeforeRoute:k=>{assert.equal(k,'vector423');route++}};
vm.runInNewContext(inline,{window:root,document:doc,console,alert(){}});
(async()=>{
assert.equal(nodes.has('v423DesktopTab'),false);role='AD';events['sags:home-shown']();assert.equal(targets[0].children.length,1);assert.equal(targets[1].children.length,1);
root.sagsAdminSvg423Open=async()=>calls++;const b=nodes.get('v423MobileTab').querySelector('button');await b.click({preventDefault(){},stopPropagation(){},currentTarget:b});assert.equal(calls,1);assert.equal(route,1);
events['sags:ui-ready']();assert.equal(targets[0].children.length,1);
role='DH';events['sags:rolechange']();assert.equal(targets[0].children.length,0);assert.equal(targets[1].children.length,0);
role='AD';active=false;events['sags:profilechange']();assert.equal(targets[0].children.length,0);active=true;auth=false;events['sags:logout']();assert.equal(targets[1].children.length,0);
console.log('V1.67 dedicated Admin form tab: both native menu surfaces, direct action, no duplicate and role cleanup PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
