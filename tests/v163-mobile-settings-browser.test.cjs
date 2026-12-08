'use strict';
// Real Chromium layout check of the actual Settings markup and all six
// production stylesheet links; no Firebase, login, or operational data.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),vm=require('node:vm'),{pathToFileURL}=require('node:url');
const chrome=[process.env.CHROME_BIN,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>p&&fs.existsSync(p));
if(!chrome){console.log('Browser fixture skipped: no Chromium binary; static V1.63 regression still runs');process.exit(0);}
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const js=read('app/modules/settings.v1.js'),i=js.indexOf('e.innerHTML=['),j=js.indexOf("].join('');",i);
assert(i>=0&&j>i);
const markup=vm.runInNewContext(js.slice(i+'e.innerHTML='.length,j+"].join('')".length),{});
const styles=[...read('index.html').matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"?]+)[^"]*"/g)].map(m=>'<link rel="stylesheet" href="'+pathToFileURL(path.resolve(root,m[1])).href+'">').join('');
assert.equal((styles.match(/<link/g)||[]).length,6);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sags-settings-'));
try{
 const cases=[{w:320,h:720,theme:'dark',ad:true},{w:360,h:780,theme:'dark',ad:true},{w:390,h:844,theme:'light',ad:true},{w:430,h:850,theme:'dark',ad:false},{w:800,h:420,theme:'dark',ad:true},{w:1200,h:800,theme:'dark',ad:true}];
 const frames=cases.map((x,i)=>{
 const fixture=path.join(tmp,'case'+i+'.html');
 fs.writeFileSync(fixture,'<!doctype html><html class="new-ui-v1" data-ui-theme="'+x.theme+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body class="sags-settings-open"><div id="sagsSettingsCenter" class="sagsSettingsCenter show" aria-hidden="false" style="display:flex!important">'+markup+'</div><script>document.querySelector(\'[data-page="account"]\').classList.add("active");document.querySelector(\'[data-tab="account"]\').classList.add("active");document.getElementById("sagsDiagTab").hidden='+(!x.ad)+';</script></body></html>');
 return '<iframe src="'+pathToFileURL(fixture).href+'" style="border:0;width:'+x.w+'px;height:'+x.h+'px"></iframe>';
 }).join('');
 const script=`
 window.addEventListener('load',()=>{
  const cases=${JSON.stringify(cases)},errors=[],results=[];
  for(const [i,frame] of [...document.querySelectorAll('iframe')].entries()){
   const cfg=cases[i],d=frame.contentDocument,w=frame.contentWindow,nav=d.querySelector('.sagsSettingsNav'),content=d.querySelector('.sagsSettingsContent'),panel=d.querySelector('.sagsSettingsPanel'),rect=e=>e.getBoundingClientRect(),style=e=>w.getComputedStyle(e),tag=cfg.w+'x'+cfg.h+' '+cfg.theme;
   const check=(x,msg)=>{if(!x)errors.push(tag+' '+msg)};
   const tabs=[...nav.querySelectorAll('button[data-tab]')].filter(e=>style(e).display!=='none'),n=rect(nav),p=rect(panel),c=rect(content);
   check(tabs.length===(cfg.ad?9:8),'visible tabs '+tabs.length);
   check(style(d.getElementById('sagsDiagTab')).display!=='none'===cfg.ad,'ADMIN visibility');
   if(cfg.w<=900){
    check(p.width<=cfg.w+1,'panel overflow '+p.width);
    check(c.height>80,'no room for content '+c.height);
    check(content.scrollWidth<=content.clientWidth+2,'content horizontal overflow');
    for(const tab of tabs){
     const b=rect(tab),label=tab.querySelector('span'),icon=tab.querySelector('i'),l=rect(label),ic=rect(icon);
     check(b.height>=43,'short tap area '+tab.dataset.tab);
     check(l.width>0&&l.right<=b.right+1&&l.left>=b.left-1,'label outside '+tab.dataset.tab);
     check(label.scrollWidth<=label.clientWidth+2,'label clipped '+tab.dataset.tab);
     check(ic.right<=l.left+1||ic.bottom<=l.top+1,'icon overlaps label '+tab.dataset.tab);
     if(cfg.h>560)check(b.left>=n.left-1&&b.right<=n.right+1,'tab outside grid '+tab.dataset.tab);
    }
    for(let a=0;a<tabs.length;a++)for(let b=a+1;b<tabs.length;b++){const r=rect(tabs[a]),s=rect(tabs[b]);check(Math.min(r.right,s.right)-Math.max(r.left,s.left)<=1||Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)<=1,'tabs overlap')}
    if(cfg.h>560){check(style(nav).display==='grid','expected grid');check(nav.scrollWidth<=nav.clientWidth+2,'grid horizontal overflow')}
    else{check(style(nav).display==='flex','short viewport flex');check(style(nav).overflowX==='auto','short viewport no scroll')}
   }else check(style(d.querySelector('.sagsSettingsLayout')).display==='grid','desktop sidebar changed');
   results.push(tag+' tabs='+tabs.length+' content='+Math.round(c.height)+'px');
  }
  document.getElementById('result').textContent=errors.length?'FAIL '+errors.join('; '):'PASS '+results.join('; ');
 });
 `;
 const file=path.join(tmp,'index.html');fs.writeFileSync(file,'<!doctype html><html><head><meta charset="utf-8"></head><body><pre id="result">NOT_RUN</pre>'+frames+'<script>'+script+'</script></body></html>');
 const out=cp.spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--disable-background-networking','--user-data-dir='+path.join(tmp,'profile'),'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:35000,maxBuffer:8*1024*1024});
 assert.equal(out.status,0,out.error?.message||out.stderr?.slice(-1000));const result=out.stdout.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];assert(result?.startsWith('PASS '),result||'Browser did not report results');console.log('V1.63 real browser: '+result);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
