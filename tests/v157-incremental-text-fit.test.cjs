'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('app/boot/30-sags-v6120-all-form-render-standard.js','utf8');
let measures=0,writes=0,queries=0,draws=0;const fontEvents={};
function node(k,text='12345678901234567890'){const a=new Map([['data-field-key',k],['font-size','16'],['y','10']]);return {textContent:text,dataset:{},getAttribute:k=>a.get(k)??null,setAttribute(k,v){writes++;a.set(k,String(v))},removeAttribute(k){writes++;a.delete(k)}}}
const fields=Array.from({length:100},(_,i)=>({key:'k'+i,page:i<50?1:2,type:'text',font:16,writeOnLine:true,width:25,y:20}));
const state=Object.fromEntries(fields.map(f=>[f.key,'VALUE']));
let nodes=fields.map(f=>node(f.key));const fonts={status:'loaded',size:1,addEventListener:(k,fn)=>fontEvents[k]=fn};
const c={window:null,fields,state,abs:f=>({vw:f.width,vh:20}),sagsV6120WritingWidth:f=>f.width,sagsV6120WritingBaseline:f=>f.y,document:{fonts,documentElement:{lang:'vi',dir:'ltr'},createElement:()=>({getContext:()=>({measureText(t){measures++;return {width:t.length*8}}})}),getElementById:id=>({querySelectorAll(sel){queries++;assert.equal(sel,'text.value[data-field-key]');return nodes.filter((_,i)=>id==='svg'+fields[i].page)}})},draw(){draws++},setTimeout(){},addEventListener(){},console};c.window=c;vm.createContext(c);vm.runInContext(source,c);
assert.equal(queries,2);assert.equal(measures,200);assert.equal(nodes[0].getAttribute('font-size'),'15');assert.equal(nodes[0].getAttribute('textLength'),'25');assert.equal(nodes[0].getAttribute('y'),'20');
const reset=()=>{queries=measures=writes=0};reset();
for(let i=0;i<30;i++)c.draw();assert.equal(draws,30);assert.equal(queries,60,'one scan per page');assert.equal(measures,0);assert.equal(writes,0);assert.equal(nodes[0].getAttribute('font-size'),'15','no repeated font shrink');
reset();nodes[0]=node('k0','NIL');state.k0='NIL';c.draw();assert.equal(queries,2);assert.equal(measures,1);assert.equal(nodes[0].getAttribute('font-size'),'16');assert.equal(nodes[0].getAttribute('y'),'20');
reset();fields[0].width=10;fields[0].y=23;c.draw();assert(measures>0&&measures<=2);assert.equal(nodes[0].getAttribute('textLength'),'10');assert.equal(nodes[0].getAttribute('y'),'23');
reset();nodes[0].setAttribute('textLength','999');c.draw();assert(measures>0);assert.equal(nodes[0].getAttribute('textLength'),'10');
reset();fontEvents.loadingdone();c.draw();assert(measures>=100);fonts.status='loading';reset();c.draw();assert(measures>=100);fonts.status='loaded';fontEvents.loadingdone();reset();c.draw();assert(measures>=100);
reset();nodes[1]=node('k1','N/A');state.k1='N/A';c.draw();assert(measures>0&&measures<=2);assert.equal(queries,2);
console.log('V1.57: 100 populated fields, 30 unchanged draws: 60 page scans, zero font measurements or DOM attribute writes; NIL/N/A, geometry, replaced nodes, external changes and fonts invalidated');
