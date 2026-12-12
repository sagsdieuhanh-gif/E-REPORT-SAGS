'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {
  vnParts,dateAdd,validDay,dayForShift,shiftRunTime,bounds,
  eventDuty,pairEvents,buildReport,sendBotFile
}=require('../firebase/functions/radio-zalo-shift.cjs');

const {groupMatches,validPairCode}=require('../firebase/functions/radio-zalo-pair.cjs');

test('Pairing requires a recent group mention; private messages and wrong codes ignored',()=>{
  const now=Date.parse('2026-11-30T12:30:00+07:00');
  const code='SAGS583214';
  assert.equal(validPairCode(code),true);
  assert.equal(validPairCode('abc; rm -rf'),false);
  const result={ok:true,result:[
    {message:{date:now,chat:{id:'private-1',chat_type:'PRIVATE'},
      text:'TEST E-REPORT-SAGS '+code}},
    {message:{date:now,chat:{id:'group-a',chat_type:'GROUP'},
      text:'@E-REPORT TEST E-REPORT-SAGS '+code}},
    {message:{date:now-31*60000,chat:{id:'old-group',chat_type:'GROUP'},
      text:'TEST E-REPORT-SAGS '+code}},
    {message:{date:now,chat:{id:'group-b',chat_type:'GROUP'},
      text:'TEST E-REPORT-SAGS WRONGCODE'}}
  ]};
  assert.deepEqual(groupMatches(result,code,now),['group-a']);
  assert.deepEqual(groupMatches(result,'DIFFERENT01',now),[]);
  assert.deepEqual(groupMatches({ok:true,result:result.result[1]},code,now),['group-a']);
});

const ms=s=>Date.parse(s);
const event=(id,action,at,shift='AM',uid='staff-a',extra={})=>({
  id,action,atMs:ms(at),shift,personUid:uid,personName:uid==='staff-a'?'Nhân viên A':'Nhân viên B',
  actorUid:uid,actorName:uid==='staff-a'?'Nhân viên A':'Nhân viên B',
  deviceCode:'DH01',deviceVersion:Number(id.replace(/\D/g,''))||1,
  reasonCode:'',details:'',beforeStatus:'READY',afterStatus:'OUT',...extra
});

test('Vietnam business dates are strict, evening report is previous day',()=>{
  assert.equal(validDay('2026-11-30'),true);
  assert.equal(validDay('2026-02-30'),false);
  assert.equal(dateAdd('2026-11-30',-1),'2026-11-29');
  assert.equal(dayForShift('PM',new Date('2026-11-30T01:40:00Z')),'2026-11-29');
  assert.equal(dayForShift('AM',new Date('2026-11-30T12:10:00Z')),'2026-11-30');
  assert.equal(shiftRunTime('2026-11-29','PM'),ms('2026-11-30T08:40:00+07:00'));
  assert.equal(shiftRunTime('2026-11-30','AM'),ms('2026-11-30T19:10:00+07:00'));
});
test('Time queries are bounded but never cut early PM receipts out',()=>{
  const b=bounds('2026-11-29','PM',new Date('2026-11-30T08:40:00+07:00'));
  assert.equal(b.from,ms('2026-11-29T00:00:00+07:00'));
  assert.equal(b.until,ms('2026-11-30T08:30:00+07:00'));
  assert.ok(b.from<ms('2026-11-29T17:30:00+07:00'));
});
test('Selected shift wins, and PM return before 08:30 belongs to previous night',()=>{
  assert.deepEqual(eventDuty(ms('2026-11-29T17:30:00+07:00'),'PM','ISSUE'),{
    day:'2026-11-29',shift:'PM',unverified:false});
  assert.equal(eventDuty(ms('2026-11-30T07:59:00+07:00'),'PM','ISSUE').day,'2026-11-29');
  assert.equal(eventDuty(ms('2026-11-30T08:15:00+07:00'),'PM','RETURN').day,'2026-11-29');
  assert.equal(eventDuty(ms('2026-11-30T08:30:00+07:00'),'PM','RETURN').day,'2026-11-30');
  assert.equal(eventDuty(ms('2026-11-29T18:15:00+07:00'),'AM','ISSUE').shift,'AM');
  assert.equal(eventDuty(ms('2026-11-29T18:15:00+07:00'),'PM','ISSUE').shift,'PM');
  assert.equal(eventDuty(ms('2026-11-29T18:15:00+07:00'),'','ISSUE').unverified,true);
});
test('Return signed by admin is matched to the holder (not admin)',()=>{
  const rows=[
    event('e1','ISSUE','2026-11-29T18:15:00+07:00','PM'),
    event('e2','RETURN','2026-11-30T08:20:00+07:00','PM','staff-a',
      {actorUid:'admin',actorName:'Quản trị'}),
    event('e3','ISSUE','2026-11-29T20:00:00+07:00','PM','staff-b',
      {deviceCode:'DH02'}),
  ];
  const out=pairEvents(rows);
  assert.equal(out.pairs.length,2);
  assert.equal(out.pairs.find(p=>p.code==='DH01').returnedId,'e2');
  assert.equal(out.pairs.find(p=>p.code==='DH02').returnedAt,0);
  assert.equal(out.unmatchedReturns.length,0);
});
test('Shift report keeps unverified old events outside the signed count',()=>{
  const rows=[
    event('e1','ISSUE','2026-11-29T18:15:00+07:00','PM'),
    event('e2','RETURN','2026-11-30T08:20:00+07:00','PM','staff-a',
      {actorUid:'admin',actorName:'Quản trị'}),
    event('e3','ISSUE','2026-11-29T18:45:00+07:00','AM','staff-b',
      {deviceCode:'DH02'}),
    event('e4','ISSUE','2026-11-29T17:30:00+07:00','','staff-b',
      {deviceCode:'DH03'}),
  ];
  const report=buildReport('2026-11-29','PM',rows,
    [{code:'DH02',status:'OUT',holderName:'B',shift:'AM'}],
    new Date('2026-11-30T08:40:00+07:00'));
  assert.equal(report.totals.events,2);
  assert.equal(report.totals.unverified,1);
  assert.equal(report.totals.received,1);
  assert.equal(report.totals.returned,1);
  assert.equal(report.totals.currentHeld,1);
  assert.equal(report.totals.notReturnedInRange,0);
  assert.deepEqual(report.unverifiedIds,['e4']);
  assert.equal(report.photosIncluded,false);
  assert.equal(report.signaturesIncluded,false);
});
test('Delivery gate is main-only and feature branch cannot message group',()=>{
  const yaml=readFileSync('.github/workflows/radio-zalo-shift.yml','utf8');
  assert.ok(yaml.includes("github.ref == 'refs/heads/main'"));
  assert.ok(yaml.includes("vars.SAGS_ZALO_REPORTS_ACTIVE == 'true'"));
  assert.ok(yaml.includes("inputs.dry_run == true"));
  assert.ok(yaml.includes("schedule:"));
  assert.ok(yaml.includes("cron: '10 12 * * *'"));
  assert.ok(yaml.includes("cron: '40 1 * * *'"));
});


test('Zalo native PDF attachment uses multipart sendFile without public PDF URL',async()=>{
  const prev=process.env.SAGS_ZALO_BOT_TOKEN;
  process.env.SAGS_ZALO_BOT_TOKEN='123456789:SAFE_TEST_TOKEN';
  const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
  try {
    let calls=0;
    const fakeFetch=async(url,request)=>{
      calls++;
      assert.ok(url.endsWith('/sendFile'));
      assert.equal(request.method,'POST');
      assert.ok(request.body instanceof FormData);
      assert.equal(request.body.get('chat_id'),'zgr-test-group-id');
      assert.equal(request.body.get('file_name'),'test.pdf');
      assert.equal(request.body.get('file').name,'test.pdf');
      assert.equal(await request.body.get('file').text(),pdf.toString());
      assert.equal(request.body.get('file_url'),null);
      return {ok:true,status:200,json:async()=>({
        ok:true,result:{message_id:'file-message-1',message_type:'CHAT_FILE'}
      })};
    };
    const sent=await sendBotFile('zgr-test-group-id',pdf,'test.pdf','Bàn giao ca',fakeFetch);
    assert.equal(sent.message_id,'file-message-1');
    assert.equal(calls,1);
    await assert.rejects(sendBotFile('zgr-test-group-id',Buffer.from('not a PDF'),
      'test.pdf','',fakeFetch),/Invalid PDF bytes/);
  } finally {
    if(prev===undefined)delete process.env.SAGS_ZALO_BOT_TOKEN;
    else process.env.SAGS_ZALO_BOT_TOKEN=prev;
  }
});
