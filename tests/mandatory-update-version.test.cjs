const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const release=JSON.parse(read('version.json')),index=read('index.html'),worker=read('service-worker.js'),detector=read('app/boot/25-v1154-update-detector-r2.js'),generated=read('app/generated/boot-group-4.js');
assert.match(release.displayVersion,/^V\d+\.\d+$/);
assert.strictEqual(release.version,release.displayVersion);
assert.strictEqual(release.updatePolicy,'required');
assert(release.build.startsWith(release.displayVersion+'-'));
assert(index.includes('name="sags-release-build" content="'+release.build+'"'));
assert(index.includes('name="sags-release-version" content="'+release.displayVersion+'"'));
assert(index.includes('id="appUpdateLaterBtn"'),'allow temporary dismissal while working');assert(index.includes('onclick="dismissAppUpdate()"'));assert(!detector.includes('appUpdateTarget=serverVersion;try{sessionStorage.removeItem(APP_UPDATE_DISMISS_KEY)'),'polling must not clear a valid dismissal');
assert(worker.includes("const BUILD='"+release.build+"'"));
assert(worker.includes("const DISPLAY_VERSION='"+release.displayVersion+"'"));
assert(detector.includes("appUpdatePolicy='required'"));

assert(generated.includes('CẬP NHẬT BẮT BUỘC'));
console.log('Mandatory version gate OK: '+release.displayVersion+' / '+release.build);

const vm=require('node:vm');const start=detector.indexOf('window.checkForNewestBuild='),end=detector.indexOf('async function sagsUpdateIncompleteWorkGuard',start);let shown=0,staged=0;const badge={hidden:true};const ctx={window:{},navigator:{onLine:true,serviceWorker:{}},appUpdateCheckBusy:false,appUpdateApplyRequested:false,fetchServerVersion:async()=>'NEW',APP_BUILD_VERSION:'OLD',appUpdateRegistration:null,appUpdateTarget:'',activeFlightSessionId:'F1',readOfflineQueue:()=>[{}],document:{getElementById:()=>badge},sessionStorage:{removeItem(){}},localStorage:{setItem(){}},APP_UPDATE_DISMISS_KEY:'dismiss',openAppUpdatePrompt:()=>shown++,console};vm.createContext(ctx);vm.runInContext(detector.slice(start,end),ctx);(async()=>{await ctx.window.checkForNewestBuild({update:async()=>staged++});assert.equal(shown,1,'active flight and pending queue must not hide update notice');assert.equal(staged,0,'avoid background staging during active work');assert.equal(ctx.appUpdateTarget,'NEW');assert.equal(badge.textContent,'CẬP NHẬT BẮT BUỘC');console.log('Immediate notice independent of apply guard PASS')})().catch(e=>{console.error(e);process.exitCode=1});

const legacy=read('app/boot/05-legacy.js'),a=legacy.indexOf('function dismissAppUpdate(){'),b=legacy.indexOf('function showDeferredAppUpdate()',a),d=legacy.indexOf('function getDismissedUpdate(){'),e=legacy.indexOf('try{const applying=',d);
const modal={style:{display:'flex'}},laterBadge={hidden:true},nowBtn={disabled:false},store=new Map();
const c={appUpdateTarget:'NEW',appUpdateApplyRequested:false,APP_UPDATE_DISMISS_KEY:'dismiss',APP_UPDATE_REMIND_MS:86400000,sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},localStorage:{setItem(){}},document:{getElementById:k=>k==='appUpdateModal'?modal:k==='appUpdateNowBtn'?nowBtn:laterBadge},Date};
vm.createContext(c);vm.runInContext(legacy.slice(d,e)+legacy.slice(a,b),c);c.dismissAppUpdate();assert.equal(modal.style.display,'none');assert.equal(laterBadge.hidden,false);assert(c.isUpdateTemporarilyDismissed('NEW'));assert(!c.isUpdateTemporarilyDismissed('NEWER'));modal.style.display='flex';c.appUpdateApplyRequested=true;c.dismissAppUpdate();assert.equal(modal.style.display,'flex');console.log('Update defer: same-build snooze, new-build reminder, no dismissal after apply begins PASS');
