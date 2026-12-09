'use strict';
const fs=require('node:fs'),zlib=require('node:zlib');
function decode(b,unzip){const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),w=dv.getUint32(16),h=dv.getUint32(20);if(b[24]!==8||b[25]!==2||b[28]!==0)throw Error("RGB8 PNG required");let id=[];for(let i=8;i<b.length;){let n=dv.getUint32(i),k=String.fromCharCode(...b.subarray(i+4,i+8));if(k==="IDAT")id.push(b.subarray(i+8,i+8+n));i+=n+12}const z=new Uint8Array(id.reduce((n,x)=>n+x.length,0));let at=0;for(const x of id){z.set(x,at);at+=x.length}const raw=unzip(z,(w*3+1)*h),rgb=new Uint8Array(w*h*3),stride=w*3;for(let y=0;y<h;y++){const f=raw[y*(stride+1)];for(let x=0;x<stride;x++){let i=y*stride+x,a=x>=3?rgb[i-3]:0,c=y?rgb[i-stride]:0,d=y&&x>=3?rgb[i-stride-3]:0,p=a+c-d,pa=Math.abs(p-a),pc=Math.abs(p-c),pd=Math.abs(p-d);rgb[i]=(raw[y*(stride+1)+x+1]+(f===0?0:f===1?a:f===2?c:f===3?(a+c)>>1:f===4?(pa<=pc&&pa<=pd?a:pc<=pd?c:d):(()=>{throw Error("filter")})()))&255}}return {w,h,rgb}}

function vectorize({w,h,rgb}){
 const stride=w+1,labels=new Uint16Array(w*h),palette=[],groups=new Map();
 let sumError=0,nonwhite=0,logoError=0,logoN=0;
 for(let i=0;i<labels.length;i++){
  const r=rgb[3*i],g=rgb[3*i+1],b=rgb[3*i+2],x=i%w,y=i/w|0,logo=x>=80&&x<=270&&y>=25&&y<=167;
  let key,color;
  if(logo){if(Math.min(r,g,b)>=247)continue;key='L'+[r,g,b].map(v=>Math.floor(v/32)).join(',')}
  else if(b>r+35&&b>g+35&&Math.min(r,g)<190){key='blue';color=[0,0,255]}
  else if((r+g+b)/3<175){key='black';color=[0,0,0]}
  else continue;
  let c=groups.get(key);if(!c){c={id:palette.length+1,n:0,r:0,g:0,b:0,color,logo};groups.set(key,c);palette.push(c)}
  c.n++;c.r+=r;c.g+=g;c.b+=b;labels[i]=c.id;nonwhite++;
 }
 for(const c of palette){c.color=c.color||[c.r,c.g,c.b].map(v=>Math.round(v/c.n));c.edges=new Map()}
 for(let i=0;i<labels.length;i++){
  const c=labels[i],p=c?palette[c-1]:null,x=i%w,y=i/w|0,v=y*stride+x;
  const col=p?.color||[255,255,255];let e=0;for(let k=0;k<3;k++)e+=Math.abs(rgb[3*i+k]-col[k]);sumError+=e;
  if(x>=80&&x<=270&&y>=25&&y<=167){logoError+=e;logoN++}
  if(!p)continue;
  const add=(a,d)=>p.edges.set(a,(p.edges.get(a)||0)|(1<<d));
  if(y===0||labels[i-w]!==c)add(v,0);if(x===w-1||labels[i+1]!==c)add(v+1,1);if(y===h-1||labels[i+w]!==c)add(v+stride+1,2);if(x===0||labels[i-1]!==c)add(v+stride,3);
 }
 const xy=v=>[v%stride,v/stride|0],delta=[1,stride,-1,-stride],path=[];
 function simplify(points,tol){
  if(points.length<5)return points;
  let far=1,dist=0;const [x,y]=xy(points[0]);for(let i=1;i<points.length-1;i++){const [a,b]=xy(points[i]),d=(a-x)**2+(b-y)**2;if(d>dist){dist=d;far=i}}
  let keep=new Uint8Array(points.length);keep[0]=keep[far]=keep[points.length-1]=1;const stack=[[0,far],[far,points.length-1]];
  while(stack.length){const [a,b]=stack.pop(),[x,y]=xy(points[a]),[u,v]=xy(points[b]),dx=u-x,dy=v-y,len=dx*dx+dy*dy;let max=tol*tol,which=-1;
   for(let i=a+1;i<b;i++){const [px,py]=xy(points[i]),t=len?Math.min(1,Math.max(0,((px-x)*dx+(py-y)*dy)/len)):0,d=(px-x-t*dx)**2+(py-y-t*dy)**2;if(d>max){max=d;which=i}}
   if(which>=0){keep[which]=1;stack.push([a,which],[which,b])}
  }
  const out=points.filter((_,i)=>keep[i]);return out.length>=4?out:points;
 }
 let contours=0,segments=0,rawSegments=0;
 for(const c of palette){const ed=c.edges;let s="";
  while(ed.size){const start=ed.keys().next().value;let v=start,mask=ed.get(v),d=0;while(!(mask&(1<<d)))d++;
   const pts=[start];let prev=d;
   do{let m=ed.get(v);if(!(m&(1<<d)))throw Error("open contour");m&=~(1<<d);if(m)ed.set(v,m);else ed.delete(v);if(prev!==d)pts.push(v);prev=d;v+=delta[d];if(v===start){pts.push(v);break}let next=ed.get(v)||0,found=false;for(let nd of [(d+1)%4,d,(d+3)%4,(d+2)%4])if(next&(1<<nd)){d=nd;found=true;break}if(!found)throw Error("broken contour")}while(true);
   rawSegments+=pts.length-1;const a=simplify(pts,c.logo?.35:.65);segments+=a.length-1;contours++;
   let [x,y]=xy(a[0]);s+="M"+x+" "+y;
   for(let j=1;j<a.length-1;j++){const [u,v]=xy(a[j]),dx=u-x,dy=v-y;s+=dy===0?"h"+dx:dx===0?"v"+dy:"l"+dx+" "+dy;x=u;y=v}s+="z";
  }
  path.push(["#"+c.color.map(v=>v.toString(16).padStart(2,"0")).join(""),s]);
 }
 return {paths:path,metrics:{nonwhite,contours,segments,rawSegments,palette:palette.length,meanChannelErrorBeforeSimplification:+(sumError/(w*h*3)).toFixed(4),logoMeanChannelErrorBeforeSimplification:+(logoError/(logoN*3)).toFixed(4)}};
}
for(let p=1;p<=2;p++){const source='forms/fsags42.3/page-0'+p+'.png';const img=decode(fs.readFileSync(source),z=>zlib.inflateSync(z));const content=JSON.stringify({width:img.w,height:img.h,source,...vectorize(img)})+'\n',target='data/fsags423-vector-page-'+p+'.json';if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==content)throw Error('Vector source mismatch '+target)}else fs.writeFileSync(target,content);}
