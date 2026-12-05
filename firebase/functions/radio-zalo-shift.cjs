'use strict';
/*
 * Server-only E-REPORT radio shift PDF -> Zalo Bot Manager notification.
 * The Bot API supports sendFile (multipart/form-data) to a GROUP chat_id.
 * Upload the PDF binary directly to Zalo without publishing a share URL.
 * This worker MUST NOT run in the browser or embed tokens in git.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const PROJECT = 'e-report-sags';
const TZ = 'Asia/Ho_Chi_Minh';
const EVENTS = 'sags_radio_events_v1';
const DEVICES = 'sags_radio_devices_v1';
const RUNS = 'sags_radio_zalo_shift_runs_v1';
const BATCH = 200;
const MAX_EVENTS = 10000;
const ACTION_NAMES = Object.freeze({
  ISSUE:'NHẬN',RETURN:'TRẢ',SWAP_IN:'NHẬN MÁY THAY THẾ',
  SWAP_OUT:'TRẢ MÁY CŨ',REPORT:'BÁO LỖI',INIT:'KHỞI TẠO',RELEASE:'XÁC NHẬN ĐÃ XỬ LÝ'
});

function vnParts(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).formatToParts(date).map(x=>[x.type,x.value]));
  return {day:parts.year+'-'+parts.month+'-'+parts.day,
    minute:Number(parts.hour)*60+Number(parts.minute)};
}
function dateAdd(day,n) {
  if(!validDay(day))throw Error('Invalid report day');
  return new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
}
function validDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(day||'')) &&
    !Number.isNaN(Date.parse(day+'T00:00:00Z')) &&
    new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
}
function dayForShift(shift,now=new Date()) {
  const current=vnParts(now).day;
  if(shift==='AM')return current;
  if(shift==='PM')return dateAdd(current,-1);
  throw Error('Shift must be AM or PM');
}
function shiftRunTime(day,shift) {
  if(!validDay(day)||!['AM','PM'].includes(shift))throw Error('Invalid day or shift');
  return Date.parse((shift==='AM'?day:dateAdd(day,1))+
    'T'+(shift==='AM'?'19:10:00':'08:40:00')+'+07:00');
}
function bounds(day,shift,now=new Date()) {
  const from=Date.parse(day+'T00:00:00+07:00');
  const until=Date.parse(dateAdd(day,1)+
    (shift==='PM'?'T08:30:00+07:00':'T00:00:00+07:00'));
  return {from,until:Math.min(until,now.getTime())};
}
/* A signed shift wins over the physical clock, matching the web application.
 * Old events without a confirmed shift are not silently reassigned. */
function eventDuty(atMs,shift,action) {
  if(!Number.isFinite(atMs)||atMs<=0||!['AM','PM'].includes(shift))
    return {day:null,shift:null,unverified:true};
  const local=vnParts(new Date(atMs));
  const returnLeg=['RETURN','SWAP_OUT','REPORT'].includes(String(action||''));
  const midnightCutoff=returnLeg?510:480; // 08:30 return, 08:00 receive
  const day=shift==='PM'&&local.minute<midnightCutoff?dateAdd(local.day,-1):local.day;
  return {day,shift,unverified:false};
}
function safe(value,max=250) {
  return String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max);
}
function toTime(ts) {
  const d=ts?.toDate?.()||null;
  return d instanceof Date&&!Number.isNaN(d.getTime())?d.getTime():0;
}
function vnTime(ms) {
  if(!ms)return 'Chưa xác nhận';
  return new Intl.DateTimeFormat('vi-VN',{timeZone:TZ,
    day:'2-digit',month:'2-digit',year:'numeric',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
}
function asEvent(doc) {
  const e=doc.data(),atMs=toTime(e.at);
  if(!atMs)throw Error('Radio event missing Firebase server timestamp');
  return {id:doc.id,atMs,action:safe(e.action,32),deviceCode:safe(e.deviceCode,40),
    actorUid:safe(e.actorUid,128),actorName:safe(e.actorName,100),
    personUid:safe(e.personUid,128),personName:safe(e.personName,100),
    shift:safe(e.shift,5),reasonCode:safe(e.reasonCode,60),
    details:safe(e.details,300),beforeStatus:safe(e.beforeStatus,30),
    afterStatus:safe(e.afterStatus,30),deviceVersion:Number(e.deviceVersion||0)};
}
function pairEvents(events) {
  const live=new Map(),pairs=[],unmatchedReturns=[];
  for(const e of [...events].sort((a,b)=>a.atMs-b.atMs||
    a.deviceVersion-b.deviceVersion||a.id.localeCompare(b.id))) {
    const personUid=e.personUid||e.actorUid;
    const name=e.personName||e.actorName||personUid||'Chưa xác định';
    const key=e.deviceCode+'|'+personUid;
    if(['ISSUE','SWAP_IN'].includes(e.action)) {
      const record={code:e.deviceCode,uid:personUid,name,receivedAt:e.atMs,returnedAt:0,
        receiveAction:e.action,returnAction:'',receivedId:e.id,returnedId:''};
      pairs.push(record);
      if(!live.has(key))live.set(key,[]);
      live.get(key).push(record);
    } else if(['RETURN','SWAP_OUT'].includes(e.action)) {
      const open=live.get(key)||[];
      const match=open.find(p=>!p.returnedAt);
      if(match) {
        match.returnedAt=e.atMs;
        match.returnAction=e.action;
        match.returnedId=e.id;
      } else {
        unmatchedReturns.push({code:e.deviceCode,name,at:e.atMs,id:e.id});
      }
    }
  }
  return {pairs:pairs.sort((a,b)=>a.name.localeCompare(b.name,'vi')||
    a.receivedAt-b.receivedAt||a.code.localeCompare(b.code,'vi',{numeric:true})),
    unmatchedReturns};
}
function buildReport(day,shift,events,inventory,now=new Date()) {
  const included=[],unverified=[];
  for(const e of events) {
    const duty=eventDuty(e.atMs,e.shift,e.action);
    if(duty.unverified){unverified.push(e);continue}
    if(duty.day===day&&duty.shift===shift)included.push(e);
  }
  included.sort((a,b)=>a.atMs-b.atMs||a.id.localeCompare(b.id));
  const paired=pairEvents(included);
  const held=inventory.filter(x=>x.status==='OUT').map(x=>({
    code:safe(x.code,40),holder:safe(x.holderName,100),shift:safe(x.shift,5)
  }));
  const problems=included.filter(e=>e.action==='REPORT'||e.action==='SWAP_OUT'&&e.reasonCode);
  const totals={received:included.filter(e=>['ISSUE','SWAP_IN'].includes(e.action)).length,
    returned:included.filter(e=>['RETURN','SWAP_OUT'].includes(e.action)).length,
    problems:problems.length,notReturnedInRange:paired.pairs.filter(p=>!p.returnedAt).length,
    unverified:unverified.length,events:included.length,currentHeld:held.length};
  return {day,shift,shiftLabel:shift==='AM'?'CA SÁNG':'CA TỐI',
    interval:shift==='AM'?'08:30–19:00':'19:01–08:29 ngày sau',
    generatedAt:vnTime(now.getTime()),generatedAtISO:now.toISOString(),
    timezone:TZ,totals,held,pairs:paired.pairs,unmatchedReturns:paired.unmatchedReturns,
    problems:problems.map(e=>({time:vnTime(e.atMs),code:e.deviceCode,
      name:e.personName||e.actorName,reason:e.reasonCode,details:e.details})),
    events:included.map(e=>({id:e.id,time:vnTime(e.atMs),code:e.deviceCode,
      action:ACTION_NAMES[e.action]||e.action,name:e.personName||e.actorName||e.actorUid,
      signer:e.actorName||e.actorUid,shift:e.shift,reason:e.reasonCode,details:e.details,
      beforeStatus:e.beforeStatus,afterStatus:e.afterStatus})),
    unverifiedIds:unverified.map(e=>e.id),photosIncluded:false,signaturesIncluded:false};
}
async function fetchEvents(db,admin,day,shift,now) {
  const b=bounds(day,shift,now),all=[];
  if(b.until<=b.from)throw Error('Shift report cannot query a future time window');
  let cursor=null;
  while(true) {
    let q=db.collection(EVENTS).where('at','>=',admin.firestore.Timestamp.fromMillis(b.from))
      .where('at','<',admin.firestore.Timestamp.fromMillis(b.until))
      .orderBy('at','asc').limit(BATCH);
    if(cursor)q=q.startAfter(cursor);
    // Do not load bulky base64 photos/signatures into the reporting runner.
    q=q.select('at','action','deviceCode','actorUid','actorName','personUid','personName',
      'shift','reasonCode','details','beforeStatus','afterStatus','deviceVersion');
    const snap=await q.get();
    for(const doc of snap.docs)all.push(asEvent(doc));
    if(all.length>MAX_EVENTS)throw Error('Report exceeds event safety limit; refusing partial PDF');
    if(snap.docs.length<BATCH)break;
    cursor=snap.docs[snap.docs.length-1];
  }
  return all;
}
async function inventoryNow(db) {
  const snap=await db.collection(DEVICES).get();
  if(snap.empty)throw Error('Radio inventory empty: refusing misleading report');
  return snap.docs.map(d=>({code:d.id,...d.data()}));
}
async function claim(db,admin,key,day,shift) {
  const ref=db.collection(RUNS).doc(key),now=Date.now();
  const allowed=await db.runTransaction(async tx=>{
    const snap=await tx.get(ref),previous=snap.data()||{};
    if(previous.status==='SENT')return false;
    if(previous.status==='DELIVERY_UNKNOWN')return false;
    // A stopped runner may already have uploaded the PDF. Require reconciliation.
    if(previous.status==='CLAIMED')return false;
    tx.set(ref,{status:'CLAIMED',claimAtMs:now,
      attempts:Number(previous.attempts||0)+1,day,shift,
      updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
    return true;
  });
  return allowed?ref:null;
}
function renderPdf(report,target) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sags-radio-zalo-'));
  try {
    const json=path.join(dir,'shift.json');
    fs.writeFileSync(json,JSON.stringify(report),{mode:0o600});
    const result=spawnSync('python3',[path.join(__dirname,'radio-zalo-shift-pdf.py'),json,target],
      {encoding:'utf8',timeout:120000,stdio:['ignore','pipe','pipe']});
    if(result.status!==0)throw Error('PDF rendering failed; check reportlab/fonts setup');
    const buf=fs.readFileSync(target);
    if(buf.length<200||buf.subarray(0,5).toString()!=='%PDF-')
      throw Error('Invalid generated PDF');
    if(buf.length>20*1024*1024)throw Error('PDF exceeds conservative 20MB report limit; will not send');
    return buf;
  } finally {fs.rmSync(dir,{recursive:true,force:true})}
}
async function sendBot(method,body,fetchImpl=fetch) {
  const token=process.env.SAGS_ZALO_BOT_TOKEN;
  if(!token)throw Error('Zalo token not configured');
  if(!/^[A-Za-z0-9:_-]+$/.test(token))throw Error('Invalid Bot Token format');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),16000);
  try {
    const res=await fetchImpl('https://bot-api.zaloplatforms.com/bot'+
      token+'/'+method,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body),
      signal:controller.signal});
    // Never log request URLs: the bot token is embedded in their path.
    const result=await res.json().catch(()=>null);
    if(!res.ok||!result||result.ok!==true)
      throw Object.assign(Error('Zalo API rejected '+method+
        ' (HTTP '+res.status+', code '+safe(result?.error_code,10)+')'),
        {confirmedRejected:true});
    return result.result||{};
  } finally {clearTimeout(timeout)}
}
async function sendBotFile(groupId,pdf,filename,caption,fetchImpl=fetch) {
  const token=process.env.SAGS_ZALO_BOT_TOKEN;
  if(!token||!/^[A-Za-z0-9:_-]+$/.test(token))throw Error('Zalo Bot Token missing/invalid');
  if(!groupId||typeof groupId!=='string')throw Error('Verified Zalo group ID required');
  if(!Buffer.isBuffer(pdf)||!pdf.subarray(0,5).equals(Buffer.from('%PDF-')))
    throw Error('Invalid PDF bytes');
  if(!filename.endsWith('.pdf'))throw Error('PDF filename extension required');
  if(pdf.length>50*1024*1024)throw Error('Zalo Bot sendFile 50MB upload limit exceeded');
  const form=new FormData();
  form.append('chat_id',groupId);
  form.append('file',new Blob([pdf],{type:'application/pdf'}),filename);
  form.append('file_name',filename);
  form.append('caption',caption.slice(0,2000));
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),90000);
  try {
    const result=await fetchImpl('https://bot-api.zaloplatforms.com/bot'+token+'/sendFile',
      {method:'POST',body:form,signal:controller.signal});
    const data=await result.json().catch(()=>null);
    if(!result.ok||!data||data.ok!==true)
      throw Object.assign(Error('Zalo API sendFile rejected (HTTP '+result.status+
        ', code '+safe(data?.error_code,10)+')'),{confirmedRejected:data?.ok===false && result.status<500 && result.status!==408});
    if(!data.result?.message_id)
      throw Error('Zalo sendFile success response lacks message_id');
    if(data.result?.message_type&&data.result.message_type!=='CHAT_FILE')
      throw Error('Zalo sendFile returned unexpected message type');
    return data.result;
  } finally {clearTimeout(timeout)}
}
async function execute(opts={}) {
  const shift=opts.shift,now=opts.now||new Date();
  const day=opts.day||dayForShift(shift,now),dry=!!opts.dry;
  if(!validDay(day)||!['AM','PM'].includes(shift))throw Error('Invalid shift or date');
  if(process.env.FIREBASE_PROJECT_ID!==PROJECT)throw Error('Wrong Firebase project');
  if(!process.env.GOOGLE_APPLICATION_CREDENTIALS)throw Error('Firebase identity missing');
  if(!dry&&now.getTime()<shiftRunTime(day,shift))
    throw Error('Cannot publish a shift report before the scheduled close');
  if(!dry&&!process.env.SAGS_ZALO_BOT_TOKEN)
    throw Error('Zalo Bot Token not configured');
  const admin=require('firebase-admin');
  if(!admin.apps.length)admin.initializeApp({
    credential:admin.credential.applicationDefault(),projectId:PROJECT});
  const db=admin.firestore();
  let groupId=process.env.SAGS_ZALO_GROUP_CHAT_ID||'';
  if(!dry&&!groupId){
    const cfg=await db.collection('sags_radio_zalo_config_v1').doc('default').get();
    if(cfg.data()?.verifiedFrom==='zalo-bot-group-event')groupId=cfg.data()?.groupChatId||'';
  }
  if(!dry&&!groupId)throw Error('Zalo group chat ID not yet paired or configured');
  const [raw,inventory]=await Promise.all([
    fetchEvents(db,admin,day,shift,now),inventoryNow(db)
  ]);
  const data=buildReport(day,shift,raw,inventory,now);
  const key=day+'_'+shift;
  if(dry) {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sags-preview-'));
    try { renderPdf(data,path.join(dir,'preview.pdf')); }
    finally { fs.rmSync(dir,{recursive:true,force:true}); }
    console.log(JSON.stringify({state:'DRY_RUN',key,
      events:data.totals.events,unverified:data.totals.unverified,
      unmatchedReturns:data.unmatchedReturns.length,notReturnedInRange:data.totals.notReturnedInRange}));
    return data;
  }
  const ref=await claim(db,admin,key,day,shift);
  if(!ref){console.log('Shift already SENT, DELIVERY_UNKNOWN, or in progress: '+key);return null}
  let deliveryAttempted=false;
  let pdfPath='';
  try {
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sags-report-pdf-'));
    try {
      pdfPath=path.join(tmp,'shift.pdf');
      const pdf=renderPdf(data,pdfPath);
      const filename='E-REPORT-SAGS-BO-DAM-'+day+'-'+shift+'.pdf';
      const bot=await sendBot('getMe',{});
      if(bot.can_join_groups===false)throw Object.assign(
        Error('Bot is not permitted to join groups'),{confirmedRejected:true});
      const caption='📻 E-REPORT SAGS | BÀN GIAO BỘ ĐÀM\n'+
        data.shiftLabel+' · '+day+' ('+data.interval+')\n'+
        'Nhận: '+data.totals.received+' | Trả: '+data.totals.returned+
        ' | Chưa có trả trong ca: '+data.totals.notReturnedInRange+
        ' | Báo lỗi: '+data.totals.problems+'\n'+
        (data.totals.unverified?'⚠ Có '+data.totals.unverified+' sự kiện chưa xác minh ca.\n':'')+
        'Ảnh và chữ ký gốc được giữ trong E-REPORT.';
      deliveryAttempted=true;
      const sent=await sendBotFile(groupId,pdf,filename,caption);
      await ref.update({status:'SENT',
        messageId:safe(sent.message_id,150),fileName:filename,fileSize:pdf.length,
        sentAt:admin.firestore.FieldValue.serverTimestamp(),
        eventCount:data.totals.events,unverifiedCount:data.totals.unverified});
      console.log('Shift PDF attachment sent via Zalo Bot: '+key+
        ' (events='+data.totals.events+', unverified='+data.totals.unverified+')');
      return {key,status:'SENT'};
    } finally {fs.rmSync(tmp,{recursive:true,force:true})}
  } catch(error) {
    const ambiguous=deliveryAttempted&&!error.confirmedRejected;
    await ref.update({status:ambiguous?'DELIVERY_UNKNOWN':'FAILED',
      failureAt:admin.firestore.FieldValue.serverTimestamp(),
      failureCode:ambiguous?'AMBIGUOUS_ZALO_DELIVERY':'PREPARATION_OR_API_REJECTED'})
      .catch(()=>{});
    throw Error(ambiguous?'Zalo delivery uncertain; check the group before manually retrying':
      'Zalo shift report failed: '+safe(error.message,160));
  }
}
if(require.main===module) {
  const argv=process.argv.slice(2);
  const shift=argv.find(x=>['AM','PM'].includes(x));
  const dateArg=argv.find(x=>x.startsWith('--date='));
  execute({shift,day:dateArg?.slice(7),dry:argv.includes('--dry-run')})
    .catch(e=>{console.error(safe(e.message,200));process.exitCode=1});
}
module.exports={vnParts,dateAdd,validDay,dayForShift,shiftRunTime,bounds,
  eventDuty,pairEvents,buildReport,vnTime,sendBotFile,execute};
