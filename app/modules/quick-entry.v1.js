/* NEW UI V1 · Fast numeric entry for existing FSAGS 42.1/42.3 fields.
   No new form keys, no coordinate changes, no new Firebase reads/writes. */
(function (root) {
  'use strict';
  const EQUIPMENT = [
    ['operatorBefore','Operator · Trước'],['operatorAfter','Operator · Sau'],
    ['porterBefore','Porter · Trước'],['porterAfter','Porter · Sau'],
    ['passengerStepBefore','Passenger step · Trước'],['passengerStepAfter','Passenger step · Sau'],
    ['conveyorBefore','Conveyor belt · Trước'],['conveyorAfter','Conveyor belt · Sau'],
    ['tractorBefore','Tractor · Trước'],['tractorAfter','Tractor · Sau']
  ];
  // FSAGS 55.1 uses text keys for the equipment counts. Route its complete
  // visual block through the same wizard as FSAGS 42.3 without renaming fields.
  const EQUIPMENT_551 = [
    ['f551_driver1','Driver · 1'],['f551_driver2','Driver · 2'],
    ['f551_porter1','Porter · 1'],['f551_porter2','Porter · 2'],
    ['f551_step1','Passenger step · 1'],['f551_step2','Passenger step · 2'],
    ['f551_belt1','Conveyor belt · 1'],['f551_belt2','Conveyor belt · 2'],
    ['f551_tractor1','Tractor · 1'],['f551_tractor2','Tractor · 2'],
    ['f551_loader1','Loader · 1'],['f551_loader2','Loader · 2']
  ];
  // FSAGS 42.1 has a different form layout (no Operator/Porter row).
  // Each visual block navigates only within its own related fields.
  // Do not include signatures, computed cells, time cells or long remarks.
  const FS421_QUICK_GROUPS = [
    {heading:'Thông tin chuyến bay · FSAGS 42.1',items:[
      ['f421_fltBefore','Chuyến đến'],['f421_fltAfter','Chuyến đi'],
      ['f421_acType','Loại tàu bay'],['f421_regn','Số đăng ký tàu bay'],
      ['f421_bayBefore','Vị trí đỗ · Đến'],['f421_bayAfter','Vị trí đỗ · Đi'],
      ['f421_route1','Hành trình · Trước CXR'],['f421_route3','Hành trình · Sau CXR']
    ]},
    {heading:'Booking · FSAGS 42.1',items:[
      ['f421_bookingF','Booking · F'],['f421_bookingC','Booking · C'],['f421_bookingY','Booking · Y']
    ]},
    {heading:'Special Info · Đến · FSAGS 42.1',items:[
      ['f421_topWCHR','WCHR'],['f421_topUM','UM'],['f421_topINAD','INAD'],
      ['f421_topSTCH','STCH'],['f421_topVIP','VIP']
    ]},
    {heading:'Special Info · Đi · FSAGS 42.1',items:[
      ['f421_bottomWCHR','WCHR'],['f421_bottomUM','UM'],
      ['f421_bottomINAD','INAD'],['f421_bottomSTCH','STCH'],['f421_bottomVIP','VIP']
    ]},
    {heading:'Delay · FSAGS 42.1',items:[
      ['f421_depDelayMins','Số phút chậm'],['f421_depDelayReason','Nguyên nhân chậm']
    ]},
    {heading:'Offload · FSAGS 42.1',items:Array.from({length:6},(_,i)=>{
      const n=i+1;
      return [
        ['f421_offPcs'+n,'Lần '+n+' · Số kiện'],
        ['f421_offDest'+n,'Lần '+n+' · Điểm đến'],
        ['f421_offTag'+n,'Lần '+n+' · Số thẻ'],
        ['f421_offUld'+n,'Lần '+n+' · ULD / Vị trí'],
        ['f421_offReloadPos'+n,'Lần '+n+' · Vị trí reload']
      ];
    }).flat()}
  ];
  function configuredGroup(key){
    if(EQUIPMENT_551.some(([k])=>k===key)){
      return {heading:'Ramp Manpower & Equipment · FSAGS 55.1',
        steps:EQUIPMENT_551.map(([k,label])=>({key:k,label,kind:'text'}))};
    }
    const section=FS421_QUICK_GROUPS.find(g=>g.items.some(([k])=>k===key));
    if(!section)return null;
    return {heading:section.heading,steps:section.items.map(([k,label])=>({
      key:k,label,kind:field(k)?.type==='number'?'number':'text'
    }))};
  }
  const BAG_PAX_PARTS = ['ADL','CHD','INF'];
  let session=null, ui=null;
  const numberText = x => String(x??'').trim();
  function field(key) { return fields.find(f=>f.key===key && (f.type==='number'||f.type==='text')); }
  function groupFor(key) {
    const custom=configuredGroup(key);if(custom)return custom;
    // V6.4.41: NEXT/PREV must stay inside the visual function rectangle that
    // the operator tapped. Never walk horizontally into the neighbouring block.
    const equipment=/^(operator|porter|passengerStep|conveyor|tractor)(Before|After)$/.exec(key);
    if(equipment){
      const steps=EQUIPMENT.map(([k,label])=>({key:k,label,kind:'equipment'}));
      return {heading:'Ramp Manpower & Equipment · FSAGS 42.3',steps};
    }
    const pax=/^(f421_)?(arr|dep)Pax(TTL|C|Y|I)$/.exec(key);
    if(pax){
      const prefix=pax[1]||'',row=pax[2],label={arr:'ARR PAX',dep:'DEP PAX'}[row];
      const steps=['TTL','C','Y','I'].map(part=>({key:`${prefix}${row}Pax${part}`,label:`${label} · ${part}`,kind:'pax'}));
      return {heading:`Hành khách · ${label} · FSAGS ${prefix?'42.1':'42.3'}`,steps};
    }
    const m=/^(f421_)?b([123])(ADL|CHD|INF|TotalBags)$/.exec(key);
    if(!m)return null;
    const prefix=m[1]||'',n=m[2],part=m[3];
    const ordinal={1:'1ST',2:'2ND',3:'3RD'}[n]||(`Lần ${n}`);
    // Passenger count block is vertical: ADL -> CHD -> INF. TOTAL is computed
    // by updateBagTotals() and is intentionally never an input step.
    const steps=BAG_PAX_PARTS.map(p=>({key:`${prefix}b${n}${p}`,label:`${ordinal} · ${p}`,kind:'number'}));
    const k=`${prefix}b${n}TotalBags`;
    steps.push({key:k,label:`${ordinal} · Total Bags · Số kiện`,kind:'bag',part:'pcs'},{key:k,label:`${ordinal} · Total Bags · Số kg`,kind:'bag',part:'kg'});
    return {heading:`Số khách · ${ordinal} · FSAGS ${prefix?'42.1':'42.3'}`,steps};
  }
  function parseBag(value) {
    const old=numberText(value);
    if(old.toUpperCase()==='N/A')return {pcs:'N/A',kg:'N/A',original:'N/A',valid:true,dirty:false};
    if(!old)return {pcs:'',kg:'',original:old,valid:true,dirty:false};
    const match=/^(\d+)\s*(?:pcs|kiện)?\s*\/\s*(\d+)\s*(?:kgs?|kg)?$/i.exec(old);
    return match ? {pcs:match[1],kg:match[2],original:old,valid:true,dirty:false}
      : {pcs:'',kg:'',original:old,valid:false,dirty:false};
  }
  // Integer-only arithmetic for baggage, pax and equipment counts. Never evaluate code.
  function quickCalculate(left,op,right){
    if(!/^\d+$/.test(String(left).trim())||!/^\d+$/.test(String(right).trim()))return null;
    const a=Number(left),b=Number(right);
    if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b))return null;
    const n=op==='+'?a+b:op==='-'?a-b:op==='×'?a*b:op==='÷'&&b!==0?a/b:NaN;
    return Number.isSafeInteger(n)&&n>=0?String(n):null;
  }
  function quickSlashAllowed(st,next){return !!(st?.kind==='bag'&&st.part==='pcs'&&next?.key===st.key&&next.part==='kg')}
  function quickNAAdvance(st,next){return quickSlashAllowed(st,next)?2:1}
  function ensureUi(){
    if(ui)return ui;
    const style=document.createElement('style');
    style.id='sagsQuickEntryStyle';
    style.textContent=`
      #sagsQuickEntry{position:fixed;inset:0;z-index:2147482600;display:none;align-items:flex-end;justify-content:center;background:rgba(8,31,46,.64);padding:12px;box-sizing:border-box;font:500 15px/1.5 system-ui,Arial,sans-serif;color:#eef8ff}
      #sagsQuickEntry.open{display:flex}
      #sagsQuickEntry [hidden]{display:none!important}
      #sagsQuickEntry .sq-card{width:min(100%,520px);max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box;background:#0b1e2c;color:#f4fbff;border-radius:20px;padding:20px;box-shadow:0 15px 40px #001f3050}
      #sagsQuickEntry .sq-overline{font-size:12px;font-weight:750;color:#bfd3e2;letter-spacing:.03em}
      #sagsQuickEntry .sq-title{font-size:23px;line-height:1.25;font-weight:850;margin:7px 0;color:#f4fbff}
      #sagsQuickEntry .sq-count{font-size:13px;color:#bfd3e2;font-weight:700;margin-bottom:14px}
      #sagsQuickEntry .sq-input{box-sizing:border-box;width:100%;min-height:58px;border:2px solid #4daac7;border-radius:12px;padding:9px 14px;font:750 25px/1.2 system-ui,Arial;text-align:center;color:#f4fbff;background:#081c2b;outline-offset:3px}
      #sagsQuickEntry .sq-hint{font-size:12px;color:#bfd3e2;min-height:22px;margin:9px 0 2px}
      #sagsQuickEntry .sq-error{color:#ffb4ae;font-weight:750;font-size:13px;min-height:19px}
      #sagsQuickEntry .sq-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:12px 0}
      #sagsQuickEntry button{min-height:46px;border-radius:11px;border:1px solid #46667b;background:#173b50;color:#eef8ff;font:800 15px system-ui,Arial;cursor:pointer}
      #sagsQuickEntry button.sq-na{width:100%;margin-top:8px;background:#173b50;color:#eef8ff;border-color:#46667b}
      #sagsQuickEntry button.sq-next{background:#116b84;color:#fff;border-color:#2c96b3}
      #sagsQuickEntry button:disabled{opacity:1;cursor:default;background:#173242;color:#bdd2df}
      #sagsQuickEntry .sq-close{background:transparent;border:0;min-height:32px;width:100%;font-size:13px;color:#bfd3e2}
      @media (min-width:700px){#sagsQuickEntry{align-items:center}}
      @media (max-width:380px){#sagsQuickEntry .sq-card{padding:14px}#sagsQuickEntry .sq-title{font-size:20px}}
    `;
    document.head.appendChild(style);
    const shell=document.createElement('div');shell.id='sagsQuickEntry';shell.setAttribute('role','dialog');
    shell.setAttribute('aria-modal','true');shell.setAttribute('aria-label','Nhập nhanh FSAGS');
    shell.innerHTML='<div class="sq-card"><div class="sq-overline" id="sqHeading"></div><div class="sq-title" id="sqTitle" aria-live="polite"></div><div class="sq-count" id="sqCount"></div><input id="sqValue" class="sq-input" type="text" inputmode="numeric" enterkeyhint="next" autocomplete="off" spellcheck="false" aria-labelledby="sqTitle"><div class="sq-hint" id="sqHint"></div><button id="sqRestoreDraft" type="button" hidden style="width:100%;min-height:36px;margin:6px 0;border:1px solid #60a5fa;background:#eff6ff;color:#1d4ed8">↩ Khôi phục số nhập dở trên máy</button><button id="sqDiscardDraft" type="button" hidden style="width:100%;min-height:32px;margin:4px 0;border:1px solid #d1d5db;background:#fff;color:#475569">Bỏ số nhập dở</button><div class="sq-error" id="sqError" role="alert"></div><button id="sqNA" class="sq-na" type="button">N/A &middot; &#212; TR&#7888;NG</button><div class="sq-actions" id="sqExtras"><button id="sqSlash" type="button" hidden>/ kg</button><button id="sqCalc" type="button">Máy tính</button></div><div id="sqCalcPanel" hidden><div class="sq-actions"><input id="sqCalcLeft" class="sq-input" inputmode="numeric" aria-label="Số thứ nhất"><input id="sqCalcRight" class="sq-input" inputmode="numeric" aria-label="Số thứ hai"></div><div class="sq-actions"><button type="button" data-sq-op="+">+</button><button type="button" data-sq-op="-">−</button><button type="button" data-sq-op="×">×</button><button type="button" data-sq-op="÷">÷</button></div></div><div class="sq-actions"><button id="sqPrev" type="button">‹ Trước</button><button id="sqNext" class="sq-next" type="button">Tiếp ›</button></div><button id="sqClose" class="sq-close" type="button">Đóng nhập nhanh</button></div>';
    document.body.appendChild(shell);
    const q=id=>shell.querySelector('#'+id);
    ui={shell,heading:q('sqHeading'),title:q('sqTitle'),count:q('sqCount'),value:q('sqValue'),hint:q('sqHint'),error:q('sqError'),restore:q('sqRestoreDraft'),discard:q('sqDiscardDraft'),na:q('sqNA'),prev:q('sqPrev'),next:q('sqNext'),close:q('sqClose'),slash:q('sqSlash'),calc:q('sqCalc'),calcPanel:q('sqCalcPanel'),calcLeft:q('sqCalcLeft'),calcRight:q('sqCalcRight')};
    ui.prev.addEventListener('click',()=>move(-1));ui.next.addEventListener('click',()=>move(1));
    ui.na.addEventListener('click',()=>{
      if(!session)return;const st=session.steps[session.index];
      ui.value.value='N/A';ui.value.dispatchEvent(new Event('input',{bubbles:true}));
      move(quickNAAdvance(st,session.steps[session.index+1]));
    });
    ui.slash.addEventListener('click',()=>{if(session&&quickSlashAllowed(session.steps[session.index],session.steps[session.index+1]))move(1)});
    ui.calc.addEventListener('click',()=>{
      if(!session||session.steps[session.index].kind==='text')return;
      ui.calcPanel.hidden=!ui.calcPanel.hidden;
      if(!ui.calcPanel.hidden){ui.calcLeft.value=/^\d+$/.test(ui.value.value)?ui.value.value:'';ui.calcRight.value='';ui.calcRight.focus()}
    });
    ui.calcPanel.addEventListener('click',e=>{
      const op=e.target.closest('[data-sq-op]')?.dataset.sqOp;
      if(!op||!session||session.steps[session.index].kind==='text'||session.draftScope!==root.sagsV61Draft?.contextKey?.())return;
      const result=quickCalculate(ui.calcLeft.value,op,ui.calcRight.value);
      if(result===null){ui.error.textContent='Kết quả phải là số nguyên không âm; kiểm tra phép tính.';return}
      ui.value.value=result;ui.value.dispatchEvent(new Event('input',{bubbles:true}));ui.calcPanel.hidden=true;ui.value.focus();
    });
    ui.close.addEventListener('click',close);
    ui.value.addEventListener('input',()=>{if(!session||session.draftScope!==root.sagsV61Draft?.contextKey?.())return;ui.error.textContent='';const st=session.steps[session.index];if(st.kind==='bag'){const draft=bagDraft(st.key);draft[st.part]=ui.value.value;draft.dirty=true;}try{root.sagsV61Draft?.record(st.key,ui.value.value,st.kind==='bag'?st.part:'quick');}catch(_){}});
    ui.discard.addEventListener('click',()=>{
      if(!session)return;const st=session.steps[session.index];
      try{root.sagsV61Draft?.forget(st.key,st.kind==='bag'?st.part:'quick')}catch(_){}
      ui.restore.hidden=true;ui.discard.hidden=true;
      if(st.kind==='bag'){session.bags.delete(st.key);}display();
    });
    ui.restore.addEventListener('click',()=>{
      if(!session)return;const st=session.steps[session.index];
      const raw=root.sagsV61Draft?.read(st.key,st.kind==='bag'?st.part:'quick');
      if(!raw)return;
      ui.value.value=root.SAGSBusinessText?.upper(raw.value)??raw.value;
      ui.restore.hidden=true;ui.discard.hidden=true;
      ui.value.dispatchEvent(new Event('input',{bubbles:true}));
      try{ui.value.focus({preventScroll:true})}catch(_){}
    });
    ui.value.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='Enter'){e.preventDefault();move(1)}
      if(e.key==='/'&&session&&quickSlashAllowed(session.steps[session.index],session.steps[session.index+1])){e.preventDefault();move(1)}
      // Text fields must retain native caret movement with arrow keys.
      if(e.key==='ArrowRight'&&session?.steps[session.index]?.kind!=='text'){e.preventDefault();move(1)}
      if(e.key==='ArrowLeft'&&session?.steps[session.index]?.kind!=='text'){e.preventDefault();move(-1)}
      if(e.key==='Escape'){e.preventDefault();close()}
    });
    return ui;
  }
  function bagDraft(key){
    if(!session.bags.has(key)){
      const bag=parseBag(state[key]);
      for(const part of ['pcs','kg']){const saved=root.sagsV61Draft?.read(key,part);if(saved&&saved.value!==bag[part]){bag[part]=saved.value;bag.dirty=true;}}
      session.bags.set(key,bag);
    }
    return session.bags.get(key);
  }
  function display(){
    if(!session)return;
    ensureUi();const st=session.steps[session.index];
    ui.heading.textContent=session.heading;
    ui.value.inputMode=st.kind==='text'?'text':'numeric';
    ui.title.textContent=st.label;
    ui.count.textContent=`Trường ${session.index+1}/${session.steps.length}`;
    ui.error.textContent='';
    if(st.kind==='bag'){
      const draft=bagDraft(st.key);
      ui.value.value=draft[st.part];
      ui.hint.textContent=draft.valid?'Total Bags giữ nguyên 1 ô: số kiện/số kg.':'Giá trị cũ "'+draft.original+'" chưa đúng mẫu. Điền đủ hai số để thay thế.';
    }else{
      ui.value.value=root.SAGSBusinessText?.upper(numberText(state[st.key]))??numberText(state[st.key]);
      ui.hint.textContent=st.kind==='text'?'Bấm Tiếp để lưu và chuyển sang trường kế tiếp trong cùng nhóm.':st.kind==='equipment'?'Đi hết vùng Ramp Manpower & Equipment, theo hàng ngang.':st.kind==='pax'?'Chỉ di chuyển trong đúng dòng ARR hoặc DEP đang chọn.':'Đi hết cột '+(session.heading.match(/1ST|2ND|3RD/)?.[0]||'đang chọn')+': ADL → CHD → INF → Total Bags. TOTAL tự cộng.';
    }
    try{const part=st.kind==='bag'?st.part:'quick',raw=root.sagsV61Draft?.read(st.key,part);
      if(raw){
        ui.value.value=raw.value;
        if(st.kind==='bag'){const bag=bagDraft(st.key);bag[st.part]=raw.value;}
      }
      ui.restore.hidden=true;ui.discard.hidden=!raw;
    }catch(_){ui.restore.hidden=true;ui.discard.hidden=true;}
    ui.slash.hidden=!quickSlashAllowed(st,session.steps[session.index+1]);
    ui.calc.hidden=st.kind==='text';ui.calcPanel.hidden=true;
    ui.prev.disabled=session.index===0;
    ui.next.textContent=session.index===session.steps.length-1?'Lưu & Đóng':'Tiếp ›';
    try{activeKey=st.key}catch(e){console.warn('Quick-entry highlight',e)}
    try{if(document.activeElement!==ui.value)ui.value.focus({preventScroll:true});if(!matchMedia("(pointer:coarse)").matches)ui.value.select()}catch(_){}
  }
  function saveBag(st,leaving){
    const draft=bagDraft(st.key);
    const raw=numberText(ui.value.value);
    if(raw.toUpperCase()==='N/A'){
      const previousDraft={...draft};
      draft.pcs='N/A';draft.kg='N/A';draft.original='N/A';draft.valid=true;draft.dirty=false;
      if(numberText(state[st.key]).toUpperCase()!=='N/A'){
        const hadOld=Object.prototype.hasOwnProperty.call(state,st.key),old=state[st.key];
        root.sagsTrace?.('NA');state[st.key]='N/A';
        try{if(persist()===false)throw Error('Lỗi lưu dữ liệu');}catch(e){Object.assign(draft,previousDraft);if(hadOld)state[st.key]=old;else delete state[st.key];ui.error.textContent=String(e?.message||e);return false}
      }
      try{root.sagsV61Draft?.forget(st.key,'pcs');root.sagsV61Draft?.forget(st.key,'kg')}catch(_){ }
      return true;
    }
    if(raw && !/^\d+$/.test(raw)){ui.error.textContent='Chỉ nhập số nguyên không âm.';return false}
    draft[st.part]=raw;
    if(!leaving || st.part!=='kg')return true;
    if(!draft.dirty)return true;
    const pcs=numberText(draft.pcs),kg=numberText(draft.kg);
    if((pcs&&!kg)||(!pcs&&kg)){
      ui.error.textContent='Total Bags cần đủ số kiện và số kg (ví dụ 120/2350).';return false;
    }
    const combined=pcs&&kg?`${pcs}/${kg}`:'';
    if(combined!==numberText(state[st.key])){
      const hadOld=Object.prototype.hasOwnProperty.call(state,st.key),old=state[st.key];
      root.sagsTrace?.('QUICK');if(combined)state[st.key]=combined;else delete state[st.key];
      try{if(persist()===false)throw Error('Lỗi lưu dữ liệu');}catch(e){
        if(hadOld)state[st.key]=old;else delete state[st.key];
        ui.error.textContent='Không lưu được trên máy. Giữ nguyên ô đang nhập; không tải lại. '+String(e?.message||e);
        return false;
      }
    }
    draft.original=combined;draft.valid=true;draft.dirty=false;
    try{root.sagsV61Draft?.forget(st.key,'pcs');root.sagsV61Draft?.forget(st.key,'kg')}catch(_){}
    return true;
  }
  function saveCurrent(leaving){
    if(!session)return true;
    if(session.draftScope!==root.sagsV61Draft?.contextKey?.()){ui.error.textContent="Chuyến đang mở đã thay đổi. Mở lại ô của chuyến cần nhập.";return false;}
    const st=session.steps[session.index];
    if(st.kind==='bag')return saveBag(st,leaving);
    const value=numberText(ui.value.value);
    if(st.kind!=='text' && value && !/^\d+$/.test(value) && value.toUpperCase()!=='N/A'){
      ui.error.textContent=st.kind==='equipment'?'Nhập số hoặc N/A.':'Chỉ nhập số nguyên không âm.';return false;
    }
    const canonical=root.SAGSBusinessText?.upper(value)??value.toLocaleUpperCase('vi-VN');
    if(canonical!==numberText(state[st.key])){
      const hadOld=Object.prototype.hasOwnProperty.call(state,st.key),old=state[st.key];
      root.sagsTrace?.(canonical==='N/A'?'NA':canonical==='NIL'?'NIL':'QUICK');if(canonical)state[st.key]=canonical;else delete state[st.key];
      if(st.kind==='number'&&canonical!=='N/A')updateBagTotals();
      try{if(persist()===false)throw Error('Lỗi lưu dữ liệu');}catch(e){
        if(hadOld)state[st.key]=old;else delete state[st.key];
        if(st.kind==='number'&&canonical!=='N/A')updateBagTotals();
        ui.error.textContent='Không lưu được trên máy. Giữ nguyên ô đang nhập; không tải lại. '+String(e?.message||e);
        return false;
      }
    }
    try{root.sagsV61Draft?.forget(st.key,'quick')}catch(_){}
    return true;
  }
  function move(direction){
    if(!session)return;
    const st=session.steps[session.index];
    // Only commit the combined bag value when leaving its kg step.
    if(!saveCurrent(direction>0 && st.kind==='bag' && st.part==='kg'))return;
    const next=session.index+direction;
    if(next<0){display();return}
    if(next>=session.steps.length){finish();return}
    session.index=next;display();
  }
  function finish(){if(!session)return;session=null;if(ui)ui.shell.classList.remove('open');activeKey=null;try{draw()}catch(_){}}
  function close(){
    if(!session)return;
    const st=session.steps[session.index];
    if(!saveCurrent(st.kind==='bag'&&st.part==='kg'))return;
    const unfinished=[...session.bags.values()].some(d=>d.dirty);
    if(unfinished && !root.confirm('Total Bags còn nhập dở, dữ liệu cũ sẽ được giữ. Đóng nhập nhanh?'))return;
    finish();
  }
  root.sagsQuickTryActivate=function(f){
    if(!f||session||!field(f.key))return false;
    const group=groupFor(f.key);if(!group)return false;
    const steps=group.steps.filter(st=>!!field(st.key));
    const ix=steps.findIndex(st=>st.key===f.key);
    if(ix<0)return false;
    session={heading:group.heading,steps,index:ix,bags:new Map(),draftScope:root.sagsV61Draft?.contextKey?.()};
    ensureUi();ui.shell.classList.add('open');display();return true;
  };
  root.sagsQuickEntrySuspend=function(){
    root.sagsQuickEntrySnapshot?.();
    session=null;
    if(ui)ui.shell.classList.remove('open');
    activeKey=null;
  };
  root.sagsQuickEntryStatus=()=>session?{field:session.steps[session.index].label,step:session.index+1,total:session.steps.length}:null;
  root.sagsQuickEntrySnapshot=function(){
    if(!session||!ui||session.draftScope!==root.sagsV61Draft?.contextKey?.())return;
    const st=session.steps[session.index];
    if(st.kind==='bag'){const bag=bagDraft(st.key);if(bag[st.part]!==ui.value.value){bag[st.part]=ui.value.value;bag.dirty=true;}}
    root.sagsV61Draft?.record(st.key,ui.value.value,st.kind==='bag'?st.part:'quick');
    for(const [key,bag] of session.bags)if(bag.dirty)for(const part of ['pcs','kg'])root.sagsV61Draft?.record(key,bag[part],part);
  };
  window.addEventListener('pagehide',()=>root.sagsQuickEntrySnapshot());
})(window);
