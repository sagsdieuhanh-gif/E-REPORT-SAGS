(function(root){
'use strict';
if(root.__SAGS_MOBILE_DRAFT_LOADER__)return;
root.__SAGS_MOBILE_DRAFT_LOADER__=true;
const script=document.currentScript;
const base=new URL('.',script?.src||location.href);
const releaseBuild=new URL(script?.src||location.href,location.href).searchParams.get('v')||'current';
const core=new URL('stability.v6-core.js?v='+encodeURIComponent(releaseBuild),base).href;
const addon=new URL('mobile-draft-recovery.v1.js?v='+encodeURIComponent(releaseBuild),base).href;
const idb=new URL('indexeddb-flight-store.v1.js?v='+encodeURIComponent(releaseBuild),base).href;
const cloud=new URL('cloud-draft-sync.v2.js?v='+encodeURIComponent(releaseBuild),base).href;
const popup=new URL('draft-sync-popup.v1.js?v='+encodeURIComponent(releaseBuild),base).href;
function load(url,done){
const el=document.createElement('script');el.src=url;el.async=false;
if(done)el.onload=done;
el.onerror=()=>console.error('E-REPORT support script failed to load:',url);
document.head.appendChild(el);
}
if(document.readyState==='loading'&&script&&!script.async&&!script.defer){
document.write('<script src="'+core+'"><\/script><script src="'+addon+'"><\/script><script src="'+idb+'"><\/script><script src="'+cloud+'"><\/script><script src="'+popup+'"><\/script>');
}else{
load(core,()=>load(addon,()=>load(idb,()=>load(cloud,()=>load(popup)))));
}
})(window);
