/* Radio device history — on-demand audit, separate from the signing workflow.
 * One deviceCode equality query (single-field Firestore index), batched reads.
 * Server-verified events; only manager/AD can use the search. */
(function(root){
 'use strict';
 if(root.SAGSRadioDeviceLookupV1)return;
 const EVENTS='sags_radio_events_v1',BATCH=80,MAX_EVENTS=5000,VISIBLE=12;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const txt=v=>String(v??'').trim(),VN='Asia/Ho_Chi_Minh';
 const fmt=ms=>ms?new Intl.DateTimeFormat('vi-VN',{timeZone:VN,dateStyle:'short',timeStyle:'short'}).format(new Date(ms)):'Chưa xác minh';
 const ACTS={ISSUE:'NHẬN MÁY',RETURN:'TRẢ MÁY',SWAP_IN:'NHẬN MÁY THAY',SWAP_OUT:'TRẢ MÁY CŨ',REPORT:'BÁO LỖI',STORE:'CẤT KHO',DEPLOY:'XUẤT KHO',RELEASE:'ĐÃ XỬ LÝ',INIT:'KHỞI TẠO'};
 let host=null,options=null,token=0,records=[],selected='',shown=0,complete=false,loading=false;
 let thumbnailCache=new Map();
 function allowed(){return !!options?.canMonitor?.()&&!!options?.currentUser?.()?.uid}
 function codes(){return (options?.devices?.()||[]).map(d=>txt(d.code)).filter(Boolean)
  .sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}))}
 function label(code){return code.startsWith('TBDH')?'TBĐH '+code.slice(4):'ĐH '+code.replace(/^DH/,'')}
 function byNumber(input,values=codes()){
  const term=txt(input).replace(/[\s._-]/g,'').toUpperCase();
  if(!term)return '';
  return values.find(x=>x.toUpperCase()===term)||
   values.find(x=>x.toUpperCase()==='DH'+term)||
   values.find(x=>x.toUpperCase()==='TBDH'+term)||'';
 }
 function status(message,bad=false){
  const el=host?.querySelector('#radioLookupState');
  if(el){el.textContent=message;el.dataset.error=bad?'1':'0'}
 }
 function setup(){
  if(!host||host.querySelector('#radioLookupInput'))return;
  host.innerHTML='<div class="radioLookupShell"><h3>🔎 Truy tìm lịch sử theo số bộ đàm</h3>'+
   '<p class="radioLookupHelp">Chọn số máy để tra cứu toàn bộ lịch sử được Firebase lưu. Ảnh chỉ tải khi hiển thị, bấm ảnh để xem bản rõ hơn.</p>'+
   '<div class="radioLookupSearch"><label>Nhập số bộ đàm<input type="search" id="radioLookupInput" inputmode="search" autocomplete="off" placeholder="01 hoặc DH01"></label>'+
   '<button type="button" id="radioLookupSearchBtn" class="radioPrimary">Tra cứu</button></div>'+
   '<div id="radioLookupCodes" class="radioLookupCodes" aria-label="Chọn mã máy"></div>'+
   '<p id="radioLookupState" class="radioLookupState" role="status" aria-live="polite">Chọn một số máy để bắt đầu.</p>'+
   '<div id="radioLookupResults" class="radioLookupResults"></div>'+
   '<button type="button" id="radioLookupMore" hidden>Hiện thêm 12 lượt ký nhận / trả</button></div>';
  host.querySelector('#radioLookupInput').oninput=renderCodes;
  host.querySelector('#radioLookupInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void search()}};
  host.querySelector('#radioLookupSearchBtn').onclick=()=>void search();
  host.querySelector('#radioLookupCodes').onclick=e=>{
   const item=e.target.closest('[data-radio-lookup-code]');
   if(!item)return;
   host.querySelector('#radioLookupInput').value=item.dataset.radioLookupCode;
   void search(item.dataset.radioLookupCode);
  };
  host.querySelector('#radioLookupMore').onclick=()=>{
   if(!complete||!allowed())return;
   shown=Math.min(records.length,shown+VISIBLE);renderRecords();
  };
 }
 function renderCodes(){
  if(!host||!allowed())return;
  const input=txt(host.querySelector('#radioLookupInput')?.value).toUpperCase();
  const filtered=codes().filter(x=>!input||x.includes(input)||x.replace(/^DH/,'').includes(input));
  host.querySelector('#radioLookupCodes').innerHTML=filtered.map(x=>
   '<button type="button" data-radio-lookup-code="'+esc(x)+'" class="'+(selected===x?'selected':'')+'">'+esc(label(x))+'</button>').join('')||
   '<span class="radioLookupEmpty">Không tìm thấy số máy trong danh mục.</span>';
 }
 function mount(cfg){
  options=cfg;host=cfg?.host;
  if(!host)return;
  if(!allowed()){host.hidden=true;stop();return}
  setup();renderCodes();
 }
 function stop(){
  ++token;records=[];selected='';complete=false;shown=0;loading=false;
  thumbnailCache.clear();
  if(host){
   const list=host.querySelector('#radioLookupResults'),more=host.querySelector('#radioLookupMore');
   if(list)list.replaceChildren();
   if(more)more.hidden=true;
   status('Chọn số máy để truy tìm lịch sử.');
  }
 }
 function meta(doc){
  const d=doc.data()||{},at=d.at?.toMillis?.()||0;
  if(!at)return {id:doc.id,deviceCode:txt(d.deviceCode),at:0,action:txt(d.action),
   actorName:txt(d.actorName),actorUid:txt(d.actorUid),personName:txt(d.personName),
   personUid:txt(d.personUid),shift:txt(d.shift),details:txt(d.details),
   reasonCode:txt(d.reasonCode),hasSignature:!!d.signature,deviceVersion:d.deviceVersion||0};
  return {id:doc.id,deviceCode:txt(d.deviceCode),at,action:txt(d.action),
   actorName:txt(d.actorName),actorUid:txt(d.actorUid),personName:txt(d.personName),
   personUid:txt(d.personUid),shift:txt(d.shift),details:txt(d.details),
   reasonCode:txt(d.reasonCode),hasSignature:!!d.signature,deviceVersion:d.deviceVersion||0};
 }
 async function search(forced){
  if(!allowed())return status('Không có quyền truy tìm lịch sử bộ đàm.',true);
  if(!root.navigator?.onLine)return status('Cần kết nối internet để xác minh lịch sử trên Firebase.',true);
  const code=byNumber(forced||host.querySelector('#radioLookupInput').value);
  if(!code)return status('Hãy chọn đúng số bộ đàm trong danh mục.',true);
  const current=++token;
  selected=code;records=[];shown=0;complete=false;loading=true;thumbnailCache.clear();
  host.querySelector('#radioLookupResults').replaceChildren();
  host.querySelector('#radioLookupMore').hidden=true;renderCodes();
  status('Đang truy tìm '+label(code)+' trên Firebase…');
  try{
   const db=options.db(),out=[];
   let last=null;
   // Equality-only query uses the automatic deviceCode single-field index;
   // no missing composite index can block the lookup in production.
   while(true){
    if(current!==token||!allowed())return;
    let query=db.collection(EVENTS).where('deviceCode','==',code).limit(BATCH);
    if(last)query=query.startAfter(last);
    const snap=await query.get({source:'server'});
    if(current!==token||!allowed())return;
    if(snap.metadata?.fromCache)throw Error('Firebase trả dữ liệu cache; không thể xác nhận toàn bộ lịch sử.');
    for(const doc of snap.docs){
     const event=meta(doc);
     if(event.deviceCode!==code)throw Error('Sự kiện trả về không khớp mã máy đang tra cứu.');
     out.push(event);
    }
    if(out.length>MAX_EVENTS)throw Error('Lịch sử vượt '+MAX_EVENTS+' sự kiện cho một máy; không hiển thị danh sách chưa đầy đủ. Cần chức năng truy vấn theo kỳ.');
    status('Đang xác minh '+label(code)+': '+out.length+' sự kiện đã tải…');
    if(snap.docs.length<BATCH)break;
    last=snap.docs[snap.docs.length-1];
    await new Promise(resolve=>root.requestAnimationFrame(resolve));
   }
   if(current!==token||!allowed())return;
   // Firestore's equality query may follow document ID, not event time.
   // Only claim chronological ordering AFTER all pages have been read.
   out.sort((a,b)=>b.at-a.at||Number(b.deviceVersion)-Number(a.deviceVersion)||b.id.localeCompare(a.id));
   records=out;complete=true;shown=Math.min(records.length,VISIBLE);loading=false;
   const photoCount=out.filter(x=>x.hasSignature).length;
   status('✓ '+label(code)+' · Đã xác minh '+out.length+' sự kiện, '+photoCount+
    ' có ảnh/chữ ký trên Firebase. Mới nhất ở trên; các ảnh còn lưu được mở lần lượt.');
   renderRecords();
  }catch(e){
   if(current!==token)return;
   records=[];shown=0;complete=false;loading=false;thumbnailCache.clear();
   status('Không thể tra cứu đầy đủ '+label(code)+': '+txt(e?.message||e)+'. Không dùng dữ liệu thiếu để đối soát.',true);
  }
 }
 function renderRecords(){
  const holder=host?.querySelector('#radioLookupResults');
  if(!holder||!complete||!allowed())return;
  if(!records.length){holder.innerHTML='<p class="radioLookupEmpty">Chưa có lịch sử ký nhận/trả được lưu cho máy này.</p>';return}
  const list=records.slice(0,shown);
  holder.innerHTML='<div class="radioLookupGallery">'+list.map((e,i)=>{
   const action=ACTS[e.action]||e.action||'SỰ KIỆN';
   const held=e.personName||e.personUid||e.actorName||e.actorUid||'Chưa xác định';
   const actor=e.actorName||e.actorUid||'Chưa xác định';
   const isReturn=['RETURN','SWAP_OUT'].includes(e.action);
   const different=txt(e.personUid)&&txt(e.actorUid)&&e.personUid!==e.actorUid;
   return '<article class="radioLookupCard"><div class="radioLookupCardHeader"><strong>'+
    '<span class="radioLookupSeq">'+(i+1)+'</span> '+esc(action)+'</strong><time>'+esc(fmt(e.at))+'</time></div>'+
    '<div class="radioLookupEvidence">'+(e.hasSignature?
     '<img data-radio-lookup-image="'+esc(e.id)+'" loading="lazy" alt="Ảnh ký nhận/trả '+esc(label(e.deviceCode))+'" hidden>'+
     '<span data-radio-lookup-placeholder="'+esc(e.id)+'">Đang tải ảnh ký nhận…</span>':
     '<span class="radioLookupNoImage">Không có ảnh/chữ ký trong sự kiện này</span>')+'</div>'+
    '<div class="radioLookupCardBody"><b>Người '+(isReturn?'đã giữ':'nhận/giữ')+': '+esc(held)+'</b>'+
    '<span>Người ký: '+esc(actor)+(different?' (ký hộ)':'')+'</span>'+
    '<span>'+(e.shift==='AM'?'Ca sáng':e.shift==='PM'?'Ca tối':'Ca chưa xác minh')+
    (e.details?' · '+esc(e.details):'')+'</span></div>'+
    (e.hasSignature?'<button type="button" data-radio-proof="'+esc(e.id)+'" class="radioLookupView">🔎 Phóng to ảnh & chữ ký</button>':'')+
    '</article>';
  }).join('')+'</div>';
  const more=host.querySelector('#radioLookupMore');
  more.hidden=shown>=records.length;more.textContent='Xem thêm '+Math.min(VISIBLE,records.length-shown)+' / '+(records.length-shown)+' sự kiện';
  void loadThumbs(list,token);
 }
 async function loadThumbs(list,requestToken){
  const jobs=list.filter(e=>e.hasSignature&&!thumbnailCache.has(e.id));
  for(let i=0;i<jobs.length;i+=3){
   if(requestToken!==token||!allowed()||host?.hidden)return;
   await Promise.all(jobs.slice(i,i+3).map(async e=>{
    const img=host.querySelector('[data-radio-lookup-image="'+e.id+'"]');
    if(!img)return;
    try{
     const snap=await options.db().collection(EVENTS).doc(e.id).get({source:'server'});
     const data=snap.data()||{};
     if(!snap.exists||snap.metadata?.fromCache||data.deviceCode!==selected||
      (data.at?.toMillis?.()||0)!==e.at||data.actorUid!==e.actorUid)
      throw Error('Bằng chứng không còn khớp sự kiện Firebase');
     if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(txt(data.signature)))
      throw Error('Ảnh không còn hợp lệ');
     if(requestToken!==token||host?.hidden)return;
     thumbnailCache.set(e.id,data.signature);
     if(thumbnailCache.size>36)thumbnailCache.delete(thumbnailCache.keys().next().value);
     img.src=data.signature;img.hidden=false;
     const placeholder=host.querySelector('[data-radio-lookup-placeholder="'+e.id+'"]');
     if(placeholder)placeholder.hidden=true;
    }catch(error){
     if(requestToken!==token)return;
     const placeholder=host.querySelector('[data-radio-lookup-placeholder="'+e.id+'"]');
     if(placeholder)placeholder.textContent='Không tải được ảnh gốc ký nhận; bấm xem lại hoặc kiểm tra quyền.';
    }
   }));
  }
  for(const e of list){
   if(!thumbnailCache.has(e.id))continue;
   const img=host?.querySelector('[data-radio-lookup-image="'+e.id+'"]');
   if(img&&img.hidden){img.src=thumbnailCache.get(e.id);img.hidden=false;
    const p=host.querySelector('[data-radio-lookup-placeholder="'+e.id+'"]');if(p)p.hidden=true}
  }
 }
 const hasResult=id=>complete&&allowed()&&records.some(x=>x.id===id);
 const currentCode=()=>selected;
 root.SAGSRadioDeviceLookupV1=Object.freeze({mount,stop,hasResult,currentCode,byNumber});
})(window);
