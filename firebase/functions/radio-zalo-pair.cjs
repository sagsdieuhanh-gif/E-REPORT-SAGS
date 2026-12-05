'use strict';
/* Zalo Bot Manager pairing. Never deletes/replaces an existing webhook.
 * Does not print Bot Token, URL, chat_id or other private user message data. */
const crypto=require('node:crypto');
const PROJECT='e-report-sags';
const COLLECTION='sags_radio_zalo_config_v1';
const DOCUMENT='default';
function validPairCode(code){return /^[A-Z0-9]{8,20}$/.test(String(code||''))}
function groupMatches(payload,code,nowMs=Date.now()) {
  if(!validPairCode(code))throw Error('Pairing code requires 8-20 uppercase letters/numbers');
  const updates=Array.isArray(payload?.result)?payload.result:
    payload?.result?[payload.result]:[];
  const ids=new Set();
  const textPattern='TEST E-REPORT-SAGS '+code;
  for(const update of updates) {
    const msg=update?.message||update?.result?.message;
    if(!msg||!['GROUP','GROUP_CHAT'].includes(String(msg.chat?.chat_type||'').toUpperCase()))continue;
    if(typeof msg.chat?.id!=='string'||!msg.chat.id.trim())continue;
    const content=String(msg.text||'').toUpperCase();
    if(!content.includes(textPattern))continue;
    const time=Number(msg.date);
    if(!Number.isFinite(time)||Math.abs(nowMs-time)>30*60*1000)continue;
    ids.add(msg.chat.id);
  }
  return [...ids];
}
function authenticatedBotUrl(method) {
  const token=process.env.SAGS_ZALO_BOT_TOKEN;
  if(!token||!/^[A-Za-z0-9:_-]+$/.test(token))throw Error('Zalo Bot Secret is missing/invalid');
  return 'https://bot-api.zaloplatforms.com/bot'+token+'/'+method;
}
async function call(method,body) {
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),16000);
  try {
    const res=await fetch(authenticatedBotUrl(method),{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body),
      signal:c.signal});
    const data=await res.json().catch(()=>null);
    if(!res.ok||data?.ok!==true)throw Error('Bot API '+method+' rejected (HTTP '+res.status+')');
    return data;
  } finally {clearTimeout(timer)}
}
async function pair(options={}) {
  const code=String(options.code||''),save=!!options.save;
  if(!validPairCode(code))throw Error('Invalid pairing code');
  // Read-only: respect any existing webhook, do not switch to polling.
  const webhook=await call('getWebhookInfo',{});
  if(webhook.result?.url) {
    console.log('STATUS: WEBHOOK_ACTIVE. Keep it intact. Inspect its trusted group-event handler for message.chat.id; then configure group ID privately.');
    return {status:'WEBHOOK_ACTIVE'};
  }
  const data=await call('getUpdates',{timeout:1});
  const ids=groupMatches(data,code);
  if(ids.length!==1) {
    console.log('STATUS: '+(ids.length?'AMBIGUOUS_GROUP':'PAIR_EVENT_NOT_FOUND')+
      '. Mention the bot in the target Zalo group with the exact pairing phrase; check group support and retry.');
    return {status:ids.length?'AMBIGUOUS_GROUP':'PAIR_EVENT_NOT_FOUND'};
  }
  if(!save) {
    console.log('STATUS: GROUP_EVENT_CONFIRMED. One target group matched. Rerun with --save to store the destination securely.');
    return {status:'GROUP_EVENT_CONFIRMED'};
  }
  if(process.env.FIREBASE_PROJECT_ID!==PROJECT||!process.env.GOOGLE_APPLICATION_CREDENTIALS)
    throw Error('Firebase service identity required for saving group ID');
  const admin=require('firebase-admin');
  if(!admin.apps.length)admin.initializeApp({
    credential:admin.credential.applicationDefault(),projectId:PROJECT});
  await admin.firestore().collection(COLLECTION).doc(DOCUMENT).set({
    groupChatId:ids[0],verifiedFrom:'zalo-bot-group-event',
    verifiedAt:admin.firestore.FieldValue.serverTimestamp(),
    pairingCodeHash:crypto.createHash('sha256').update(code).digest('hex')
  },{merge:true});
  console.log('STATUS: GROUP_PAIRED. Private group chat ID saved in Firebase server-side configuration.');
  return {status:'GROUP_PAIRED'};
}
if(require.main===module) {
  const args=process.argv.slice(2),flag=args.find(x=>x.startsWith('--code='));
  pair({code:flag?.slice(7),save:args.includes('--save')})
    .catch(e=>{console.error('Pairing not completed: '+String(e?.message||e).slice(0,160));process.exitCode=1});
}
module.exports={groupMatches,validPairCode,pair};
