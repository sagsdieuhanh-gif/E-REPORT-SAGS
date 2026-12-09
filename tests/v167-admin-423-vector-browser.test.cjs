'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const chrome=[process.env.CHROME_BIN,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>p&&fs.existsSync(p));
if(!chrome){console.log('V1.67 Chromium visual check skipped: binary unavailable');process.exit(0)}
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sags-vector423-'));
try{
 const pairs=[];
 for(let p=1;p<=2;p++){
  const v=JSON.parse(fs.readFileSync(path.join(root,'data/fsags423-vector-page-'+p+'.json'))),file=path.join(tmp,'p'+p+'.svg');
  fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg" width="'+v.width+'" height="'+v.height+'" viewBox="0 0 '+v.width+' '+v.height+'"><rect width="100%" height="100%" fill="white"/>'+v.paths.map(([c,d])=>'<path fill="'+c+'" fill-rule="evenodd" d="'+d+'"/>').join('')+'</svg>');
  pairs.push([pathToFileURL(path.join(root,v.source)).href,pathToFileURL(file).href]);
 }
 const html=path.join(tmp,'test.html');fs.writeFileSync(html,`<!doctype html><meta charset="utf-8"><pre id="out">NOT_RUN</pre><script>
 const load=src=>new Promise((resolve,reject)=>{const i=new Image;i.onload=()=>resolve(i);i.onerror=reject;i.src=src});
 async function run(){
 const results=[];
 for(const pair of ${JSON.stringify(pairs)}){
  const [a,b]=await Promise.all(pair.map(load)),c=document.createElement('canvas');c.width=1241;c.height=1755;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(a,0,0);const ref=x.getImageData(0,0,c.width,c.height).data;x.clearRect(0,0,c.width,c.height);x.drawImage(b,0,0);const got=x.getImageData(0,0,c.width,c.height).data;
  let err=0,logo=0,logoN=0,intersection=0,union=0;for(let i=0;i<ref.length;i+=4){
   const e=Math.abs(ref[i]-got[i])+Math.abs(ref[i+1]-got[i+1])+Math.abs(ref[i+2]-got[i+2]);err+=e;
   const px=i/4%c.width,py=Math.floor(i/4/c.width);if(px>=80&&px<=270&&py>=25&&py<=167){logo+=e;logoN++}
   const r=(ref[i]+ref[i+1]+ref[i+2])/3<175,g=(got[i]+got[i+1]+got[i+2])/3<175;if(r||g)union++;if(r&&g)intersection++;
  }
  const mae=err/(c.width*c.height*3),logoMae=logo/(logoN*3),iou=intersection/union;
  results.push({mae,logoMae,iou});if(mae>9||logoMae>9||iou<.77)throw Error(JSON.stringify(results));
 }
 document.getElementById('out').textContent='PASS '+JSON.stringify(results)
 }
 run().catch(e=>document.getElementById('out').textContent='FAIL '+String(e));
 </script>`);
 const r=cp.spawnSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--allow-file-access-from-files','--disable-background-networking','--virtual-time-budget=10000','--user-data-dir='+path.join(tmp,'profile'),'--dump-dom',pathToFileURL(html).href],{encoding:'utf8',timeout:40000,maxBuffer:2*1024*1024});
 assert.equal(r.status,0,r.error?.message||r.stderr?.slice(-1000));const out=r.stdout.match(/<pre id="out">([^<]*)<\/pre>/)?.[1];assert(out?.startsWith('PASS '),out||'No result');console.log('V1.67 Chromium raster comparison: '+out);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
