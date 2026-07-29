/* ============================================
   HSK Bài 12 · APP LOGIC
   ============================================ */

// ────────────────────────────────────────────
// DATA LOADER (Async — load từ API, fallback về data.js)
// ────────────────────────────────────────────
async function loadDataFromApi() {
  try {
    const res = await fetch(API_BASE + '/api/_export/all', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const all = await res.json();
    if (all && Array.isArray(all.vocab) && all.vocab.length) {
      // Ghi đè biến toàn cục từ data.js
      vocabData = all.vocab;
      wuData = all.warmup;
      dialogData = all.dialogs;
      fillData = all.fill;
      sortData = all.sort;
      matchData = all.match;
      mcData = all.mc;
      convoData = all.convo;
      if (Array.isArray(all.grammar)) grammarData = all.grammar;
      // meta: API trả object đơn (exportJs) hoặc mảng — chuẩn hóa về object
      if (Array.isArray(all.meta)) metaData = all.meta[0] || metaData;
      else if (all.meta && typeof all.meta === 'object') metaData = all.meta;
      console.info('[APP] Đã load data từ API:', API_BASE);
      return true;
    }
  } catch (e) {
    console.warn('[APP] API không khả dụng, dùng data.js local:', e.message);
  }
  return false;
}

// ────────────────────────────────────────────
// SNOWFLAKES
// ────────────────────────────────────────────
function makeSnow(){
  const c=document.getElementById('snow');
  if(!c) return;
  for(let i=0;i<24;i++){
    const s=document.createElement('span');
    s.className='sf';s.innerHTML=Icon.flake;
    s.style.left=Math.random()*100+'%';
    s.style.top=Math.random()*100+'%';
    s.style.animationDuration=(4+Math.random()*5)+'s';
    s.style.animationDelay=(-Math.random()*5)+'s';
    s.style.setProperty('--sf-size',(1.6+Math.random()*2.4)+'rem');
    s.style.setProperty('--sf-drift',(Math.random()*40-20)+'px');
    c.appendChild(s);
  }
}

// ────────────────────────────────────────────
// HEADER (Tiêu đề bài học — render từ metaData)
// ────────────────────────────────────────────
function buildHeader(){
  const m = (typeof metaData !== 'undefined' && metaData) ? metaData : null;
  if(!m) return;
  // Tiêu đề trang
  if(m.zh) document.title = 'HSK · ' + (m.badge||'') + ' · ' + m.zh;
  const set = (id,val) => { const el=document.getElementById(id); if(el && val!=null) el.textContent = val; };
  set('hdr-badge', m.badge);
  set('hdr-zh', m.zh);
  set('hdr-py', m.py);
  set('hdr-vn', m.vn);
  const meta = document.getElementById('hdr-meta');
  if(meta && Array.isArray(m.chips) && m.chips.length){
    meta.innerHTML = m.chips.map(c =>
      `<span class="h-chip"><i class="ic" data-icon="${c.icon||'book'}"></i> ${c.text||''}</span>`
    ).join('');
    // Render icon vừa inject
    meta.querySelectorAll('[data-icon]').forEach(el => {
      const name = el.getAttribute('data-icon');
      if (Icon[name]) el.innerHTML = Icon[name];
    });
  }
}

// ────────────────────────────────────────────
// GRAMMAR (Ngữ pháp — render từ grammarData)
// ────────────────────────────────────────────
function escTxt(s){ return String(s==null?'':s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
function cellHtml(cell){
  // cell = { zh?, py?, vn?, type? } — chỉ hiển thị trường có giá trị
  if(!cell || typeof cell!=='object') return escTxt(cell);
  let out='';
  if(cell.zh) out += `<div style="font-family:'Noto Serif SC',serif;font-size:1rem;color:var(--sky-d)">${escTxt(cell.zh)}</div>`;
  if(cell.py) out += `<div style="color:var(--soft);font-size:0.82rem">${escTxt(cell.py)}</div>`;
  if(cell.vn) out += `<div style="color:var(--mid);font-size:0.85rem">${escTxt(cell.vn)}</div>`;
  if(cell.type) out += `<div style="font-size:0.8rem;color:var(--teal)">${escTxt(cell.type)}</div>`;
  return out;
}
function buildGrammar(){
  const wrap = document.getElementById('grammar-wrap');
  if(!wrap) return;
  const data = (typeof grammarData !== 'undefined') ? grammarData : [];
  if(!data.length){ wrap.innerHTML=''; return; }
  wrap.innerHTML = data.map((g, idx) => {
    const num = g.num || (idx+1);
    // rules: mảng chuỗi hoặc {label,text}
    const ruleHtml = (g.rules||[]).map(r => {
      if(typeof r === 'string') return escTxt(r);
      return `<strong>${escTxt(r.label||'')}：</strong> ${escTxt(r.text||'')}`;
    }).join('<br>');
    // formula: mảng {cls,text} | {gloss} — chèn mũi tên → giữa các thành phần
    const formulaHtml = (g.formula&&g.formula.length) ? (() => {
      const joined = g.formula.map((p,i) => {
        if(p.gloss!=null) return `<span style="color:var(--mid);font-size:0.88rem">${escTxt(p.gloss)}</span>`;
        const next = g.formula[i+1];
        const arr = (next && next.gloss==null) ? '<div class="fb-arrow">→</div>' : '';
        return `<div class="fb ${p.cls||''}">${escTxt(p.text||'')}</div>${arr}`;
      }).join('');
      return `<div class="formula-row">${joined}</div>`;
    })() : '';
    // table
    const t = g.table || {};
    const cols = t.columns || [];
    const rows = t.rows || [];
    const thead = cols.length ? `<thead><tr>${cols.map(c=>`<th>${escTxt(c)}</th>`).join('')}</tr></thead>` : '';
    const tbody = rows.length ? `<tbody>${rows.map(row =>
      `<tr>${(row||[]).map((_,ci) => `<td>${cellHtml(row[ci])}</td>`).join('')}</tr>`
    ).join('')}</tbody>` : '';
    const tableHtml = (cols.length||rows.length) ? `<table class="g-table">${thead}${tbody}</table>` : '';
    // note
    const noteHtml = g.note ? `<div class="note">${escTxt(g.note).replace(/\n/g,'<br>')}</div>` : '';

    return `<div class="grammar-card">
      <div class="g-title"><span class="g-num">${num}</span>${escTxt(g.title||'')} ${g.titleZh?`<span style="font-family:'Noto Serif SC',serif">（${escTxt(g.titleZh)}）</span>`:''}</div>
      <div class="g-sub">${escTxt(g.sub||'')}</div>
      ${ruleHtml?`<div class="g-rule">${ruleHtml}</div>`:''}
      ${formulaHtml}
      ${tableHtml}
      ${noteHtml}
    </div>`;
  }).join('');
}

// ────────────────────────────────────────────
// NAVIGATION
// ────────────────────────────────────────────
function showTab(id,btn){
  document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  btn.classList.add('active');
}

// ────────────────────────────────────────────
// TOGGLE PINYIN (ẩn/hiện phiên âm theo từng item)
// ────────────────────────────────────────────
/* Bật/tắt pinyin cho 1 item (vocab-card hoặc convo-line) — định nghĩa ở buildConvo */

// ────────────────────────────────────────────
// WARMUP (Khởi động)
// ────────────────────────────────────────────
let wuCardSel=null,wuDone=new Set();
function buildWarmup(){
  const grid=document.getElementById('wu-grid');
  const opts=document.getElementById('wu-opts');
  grid.innerHTML='';opts.innerHTML='';
  // Shuffle cards
  const shuffled=[...wuData].sort(()=>Math.random()-0.5);
  const letters=['A','B','C','D','E','F'];

  shuffled.forEach((w)=>{
    const d=document.createElement('div');
    d.className='wu-card';d.id='wuc_'+w.letter;
    d.innerHTML=`<div class="wu-emoji">${warmupIcon(w)}</div><div class="wu-label"><span class="wu-q">?</span></div>`;
    d.onclick=()=>selectWuCard(w.letter,d);
    grid.appendChild(d);
  });
  // Options = letters A-F shuffled
  const optLetters=[...letters].sort(()=>Math.random()-0.5);
  optLetters.forEach(l=>{
    const w=wuData.find(x=>x.letter===l);
    const btn=document.createElement('button');
    btn.className='wu-opt';btn.id='wuopt_'+l;
    btn.textContent=l+'. '+w.label;
    btn.onclick=()=>selectWuOpt(l);
    opts.appendChild(btn);
  });
}
function selectWuCard(letter,el){
  if(wuDone.has(letter))return;
  document.querySelectorAll('.wu-card').forEach(c=>{if(!c.classList.contains('matched'))c.style.borderColor='';});
  wuCardSel=letter;el.style.borderColor='var(--sky)';
  document.getElementById('wu-fb').innerHTML='<span style="color:var(--sky)">← Bây giờ chọn đáp án chữ!</span>';
}
function selectWuOpt(letter){
  if(!wuCardSel){document.getElementById('wu-fb').innerHTML='<span style="color:var(--warm)">Hãy chọn hình ảnh trước!</span>';return;}
  if(wuDone.has('O'+letter))return;
  const correct=wuCardSel===letter;
  const cardEl=document.querySelector('#wuc_'+wuCardSel);
  const optEl=document.getElementById('wuopt_'+letter);
  const w=wuData.find(x=>x.letter===wuCardSel);
  if(correct){
    cardEl.classList.add('matched');
    cardEl.querySelector('.wu-label').innerHTML=`<strong>${w.label}</strong><br><span class="wu-py">${w.py}</span>`;
    cardEl.style.borderColor='';
    optEl.classList.add('sel-ok');
    wuDone.add(wuCardSel);wuDone.add('O'+letter);
    document.getElementById('wu-fb').innerHTML='<span style="color:var(--green)">'+Icon.check+' Đúng rồi!</span>';
    if(wuDone.size===12){
      const sb=document.getElementById('wu-score');
      sb.style.display='flex';
      document.getElementById('wu-score-n').textContent='6/6';
      document.getElementById('wu-score-m').innerHTML='<i class="ic ic-sm">'+Icon.party+'</i> Hoàn hảo! Bạn đã ghép đúng tất cả!';
    }
  } else {
    optEl.classList.add('sel-err');
    document.getElementById('wu-fb').innerHTML='<span style="color:var(--red)">'+Icon.x+' Chưa đúng, thử lại!</span>';
    setTimeout(()=>optEl.classList.remove('sel-err'),600);
  }
  wuCardSel=null;
  document.querySelectorAll('.wu-card').forEach(c=>{if(!c.classList.contains('matched'))c.style.borderColor='';});
}

// ────────────────────────────────────────────
// VOCAB (Từ mới)
// ────────────────────────────────────────────
const posStyle={
  'Danh từ':'background:#dbeafe;color:#1d4ed8',
  'Động từ':'background:#dcfce7;color:#16a34a',
  'Tính từ':'background:#fef9c3;color:#b45309',
  'Phó từ':'background:#ede9fe;color:#7c3aed',
  'Đại từ':'background:#fce7f3;color:#be185d',
  'Trợ từ':'background:#e0f2fe;color:#0369a1',
  'Số lượng từ':'background:#fff7ed;color:#c2410c',
  'Lượng từ':'background:#f0fdf4;color:#15803d'
};
function buildVocab(){
  const g=document.getElementById('vocab-grid');
  g.innerHTML='';
  vocabData.forEach(v=>{
    const d=document.createElement('div');
    d.className='vocab-card';d.dataset.lesson=v.lesson;
    // Bên trái: số thứ tự + emoji + chữ Hán + pinyin + nghĩa
    // Bên phải: câu ví dụ + nút bật pinyin riêng
    d.innerHTML=`
    <div class="vc-left">
      <span class="vc-num">${v.n}</span>
      <div class="vc-em">${vocabIcon(v)}</div>
      <div class="vc-zh">${v.zh}</div>
      <div class="vc-py">${v.py}</div>
      <div class="vc-vn">${v.vn}</div>
      <div class="vc-tags">
        <span class="vc-pos-badge" style="${posStyle[v.pos]||''}">${v.pos}</span>
        <span class="vc-lesson-badge">Bài ${v.lesson}</span>
      </div>
    </div>
    <div class="vc-right">
      <div class="vc-ex-head">
        <div class="vc-ex-lbl"><i class="ic ic-sm">${Icon.example}</i> Ví dụ</div>
        <button class="py-btn" title="Bật/tắt phiên âm" onclick="toggleItemPy(this,'vocab-card')">${Icon.volume}</button>
      </div>
      <div class="vc-ex-zh">${v.ex_zh}</div>
      <div class="vc-ex-py">${v.ex_py}</div>
      <div class="vc-ex-vn">${v.ex_vn}</div>
    </div>`;
    g.appendChild(d);
  });
}
function filterVocab(lesson,btn){
  document.querySelectorAll('.lesson-tab').forEach(t=>t.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.vocab-card').forEach(c=>{
    c.style.display=(lesson===0||parseInt(c.dataset.lesson)===lesson)?'':'none';
  });
}

// ────────────────────────────────────────────
// FLASHCARD (Thẻ nhớ)
// ────────────────────────────────────────────
let fIdx=0,fOrder=[...Array(24).keys()],fFlip=false;
function updateFlash(){
  const v=vocabData[fOrder[fIdx]];
  document.getElementById('ff-em').innerHTML=vocabIcon(v);
  document.getElementById('ff-zh').textContent=v.zh;
  document.getElementById('ff-py').textContent=v.py;
  document.getElementById('fb-vn').textContent=v.vn;
  document.getElementById('fb-py').textContent=v.py;
  document.getElementById('fb-ex').textContent=v.ex_zh+' — '+v.ex_vn;
  document.getElementById('flash-ctr').textContent=(fIdx+1)+' / '+fOrder.length;
  document.getElementById('flash-card').classList.remove('flipped');
  fFlip=false;
}
function flipFlash(){fFlip=!fFlip;document.getElementById('flash-card').classList.toggle('flipped',fFlip);}
function flashNext(){fIdx=(fIdx+1)%fOrder.length;updateFlash();}
function flashPrev(){fIdx=(fIdx-1+fOrder.length)%fOrder.length;updateFlash();}
function shuffleFlash(){fOrder.sort(()=>Math.random()-0.5);fIdx=0;updateFlash();}

// ────────────────────────────────────────────
// DIALOGS (Hội thoại)
// ────────────────────────────────────────────
const spColors=[['sp1','bub1'],['sp2','bub2'],['sp3','bub3']];
function buildDialogs(){
  const w=document.getElementById('dlg-wrap');
  dialogData.forEach((d,di)=>{
    const div=document.createElement('div');
    div.className='dlg-card'+(di===0?' active':'');
    div.id='dlg'+di;
    let h=`<div class="dlg-scene"><i class="ic ic-sm">${Icon.chat}</i> ${d.scene}</div>`;
    d.lines.forEach(l=>{
      const isR=l.sp===1&&di<2||(l.sp===1&&di===2);
      const sc=spColors[l.sp]||spColors[0];
      h+=`<div class="dlg-line${isR?' r':''}">
        <div class="dlg-sp ${sc[0]}">${d.chars[l.sp].replace('王一雪','王\n一雪').replace('王一飞','王\n一飞').replace('杨同乐','杨\n同乐').replace('胡医生','胡\n医生')}</div>
        <div class="dlg-bub ${sc[1]}">
          <div class="dlg-zh">${l.zh}</div>
          <div class="dlg-py">${l.py}</div>
          <div class="dlg-vn">${l.vn}</div>
        </div></div>`;
    });
    div.innerHTML=h;
    w.appendChild(div);
  });
}
function showDlg(i,btn){
  document.querySelectorAll('.dlg-card').forEach(c=>c.classList.remove('active'));
  document.querySelectorAll('.dlg-tb').forEach(b=>b.classList.remove('active'));
  document.getElementById('dlg'+i).classList.add('active');
  btn.classList.add('active');
}

// ────────────────────────────────────────────
// FILL IN THE BLANK (Điền từ)
// ────────────────────────────────────────────
function buildFill(){
  const l=document.getElementById('fill-list');
  fillData.forEach((q,i)=>{
    l.innerHTML+=`<div class="quiz-card" id="fq${i}">
      <div class="q-text"><span class="q-num">${i+1}</span>
        <span>${q.pre}</span>
        <input class="q-inp" id="fi${i}" type="text" placeholder="___">
        <span>${q.post}</span>
      </div>
      <div class="q-hint">${q.hint}</div>
      <div class="q-fb" id="ff${i}"></div>
    </div>`;
  });
}
function checkFill(){
  let ok=0;
  fillData.forEach((q,i)=>{
    const inp=document.getElementById('fi'+i),card=document.getElementById('fq'+i),fb=document.getElementById('ff'+i);
    const v=inp.value.trim().replace(/\s+/g,''),a=q.ans.replace(/\s+/g,'');
    const c=v===a;
    card.className='quiz-card '+(c?'ok':'err');
    inp.className='q-inp '+(c?'ok':'err');
    fb.className='q-fb '+(c?'ok':'err');
    fb.innerHTML=c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng rồi!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+q.ans+'」— '+q.exp;
    if(c)ok++;
  });
  const pct=Math.round(ok/fillData.length*100);
  const sb=document.getElementById('fill-score');sb.style.display='flex';
  document.getElementById('fill-sn').textContent=ok+'/'+fillData.length;
  document.getElementById('fill-sm').innerHTML=pct===100?'<i class="ic ic-sm">'+Icon.party+'</i> Hoàn hảo!':pct>=70?'<i class="ic ic-sm">'+Icon.thumb+'</i> Làm tốt!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Thử lại nhé!';
  document.getElementById('fill-prog').style.width=pct+'%';
}
function resetFill(){
  fillData.forEach((_,i)=>{
    document.getElementById('fi'+i).value='';
    document.getElementById('fi'+i).className='q-inp';
    document.getElementById('fq'+i).className='quiz-card';
    document.getElementById('ff'+i).className='q-fb';
  });
  document.getElementById('fill-score').style.display='none';
  document.getElementById('fill-prog').style.width='0%';
}

// ────────────────────────────────────────────
// SORT (Sắp xếp câu)
// ────────────────────────────────────────────
let sortState=[];
function buildSort(){
  const l=document.getElementById('sort-list');
  sortData.forEach((s,i)=>{
    const sh=[...s.words].sort(()=>Math.random()-0.5);
    sortState[i]={placed:[],words:sh};
    const chips=sh.map((w,j)=>`<span class="w-chip" id="wc${i}_${j}" onclick="placeW(${i},${j},'${w}')">${w}</span>`).join('');
    l.innerHTML+=`<div class="sort-q">
      <div class="sort-lbl">Nghĩa: <strong>${s.vn}</strong></div>
      <div class="word-bank" id="wb${i}">${chips}</div>
      <div class="ans-zone" id="az${i}"></div>
      <div class="q-fb" id="sf${i}"></div>
    </div>`;
  });
}
function placeW(si,wi,word){
  const chip=document.getElementById('wc'+si+'_'+wi);
  if(chip.classList.contains('used'))return;
  chip.classList.add('used');
  sortState[si].placed.push({wi,word});
  const az=document.getElementById('az'+si);
  const pc=document.createElement('span');
  pc.className='p-chip';pc.textContent=word;
  pc.onclick=()=>{
    sortState[si].placed=sortState[si].placed.filter(p=>p.wi!==wi);
    pc.remove();chip.classList.remove('used');
    document.getElementById('az'+si).classList.remove('ok-z','err-z');
    document.getElementById('sf'+si).className='q-fb';
  };
  az.appendChild(pc);
}
function checkSort(){
  let ok=0;
  sortData.forEach((s,i)=>{
    const placed=sortState[i].placed.map(p=>p.word).join('');
    const c=placed===s.ans;
    const az=document.getElementById('az'+i),fb=document.getElementById('sf'+i);
    az.classList.remove('ok-z','err-z');az.classList.add(c?'ok-z':'err-z');
    fb.className='q-fb '+(c?'ok':'err');
    fb.innerHTML=c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+s.ans+'」';
    if(c)ok++;
  });
  const pct=Math.round(ok/sortData.length*100);
  const sb=document.getElementById('sort-score');sb.style.display='flex';
  document.getElementById('sort-sn').textContent=ok+'/'+sortData.length;
  document.getElementById('sort-sm').innerHTML=pct===100?'<i class="ic ic-sm">'+Icon.party+'</i> Xuất sắc!':pct>=60?'<i class="ic ic-sm">'+Icon.thumb+'</i> Làm tốt!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Xem lại và thử lại!';
}
function resetSort(){
  document.getElementById('sort-list').innerHTML='';
  document.getElementById('sort-score').style.display='none';
  sortState=[];buildSort();
}

// ────────────────────────────────────────────
// MATCH (Nối câu)
// ────────────────────────────────────────────
let mSel=null,mDone=new Set();
function buildMatch(){
  const lEl=document.getElementById('m-left'),rEl=document.getElementById('m-right');
  const rOrder=[...Array(matchData.length).keys()].sort(()=>Math.random()-0.5);
  matchData.forEach((p,i)=>{
    const d=document.createElement('div');
    d.className='m-item';d.id='ml'+i;
    d.textContent=p.left;d.onclick=()=>mClickL(i);
    lEl.appendChild(d);
  });
  rOrder.forEach(ri=>{
    const d=document.createElement('div');
    d.className='m-item';d.id='mr'+ri;
    d.textContent=matchData[ri].right;d.onclick=()=>mClickR(ri);
    rEl.appendChild(d);
  });
}
function mClickL(i){
  if(mDone.has('L'+i))return;
  document.querySelectorAll('#m-left .m-item').forEach(e=>e.classList.remove('sel'));
  mSel=i;document.getElementById('ml'+i).classList.add('sel');
  document.getElementById('m-fb').textContent='';
}
function mClickR(i){
  if(mSel===null){document.getElementById('m-fb').innerHTML='<span style="color:var(--warm)">← Chọn vế trái trước</span>';return;}
  if(mDone.has('R'+i))return;
  const c=matchData[mSel].ri===i;
  if(c){
    document.getElementById('ml'+mSel).classList.remove('sel');
    document.getElementById('ml'+mSel).classList.add('m-ok');
    document.getElementById('mr'+i).classList.add('m-ok');
    mDone.add('L'+mSel);mDone.add('R'+i);
    document.getElementById('m-fb').innerHTML='<span style="color:var(--green)">'+Icon.check+' Đúng rồi!</span>';
    if(mDone.size===matchData.length*2)setTimeout(()=>document.getElementById('m-fb').innerHTML='<span style="color:var(--sky-d);font-weight:700">🎉 Hoàn thành! Xuất sắc!</span>',300);
  } else {
    document.getElementById('ml'+mSel).classList.remove('sel');
    const re=document.getElementById('mr'+i);
    re.classList.add('m-shake');
    document.getElementById('m-fb').innerHTML='<span style="color:var(--red)">'+Icon.x+' Chưa đúng, thử lại!</span>';
    setTimeout(()=>re.classList.remove('m-shake'),350);
  }
  mSel=null;
}
function resetMatch(){
  document.getElementById('m-left').innerHTML='';
  document.getElementById('m-right').innerHTML='';
  document.getElementById('m-fb').textContent='';
  mSel=null;mDone=new Set();buildMatch();
}

// ────────────────────────────────────────────
// MULTIPLE CHOICE (Trắc nghiệm)
// ────────────────────────────────────────────
let mcAns=Array(mcData.length).fill(false);
function buildMC(){
  const l=document.getElementById('mc-list');
  mcData.forEach((q,i)=>{
    const opts=q.opts.map((o,j)=>`<button class="q-opt" id="mo${i}_${j}" onclick="checkMC(${i},${j})">${o}</button>`).join('');
    l.innerHTML+=`<div class="quiz-card" id="mcq${i}">
      <div class="q-text"><span class="q-num">${i+1}</span>${q.q}</div>
      <div class="q-opts">${opts}</div>
      <div class="q-fb" id="mf${i}"></div>
    </div>`;
  });
}
function checkMC(qi,chosen){
  if(mcAns[qi])return;mcAns[qi]=true;
  const q=mcData[qi],c=chosen===q.ans;
  const fb=document.getElementById('mf'+qi);
  q.opts.forEach((_,j)=>{
    const b=document.getElementById('mo'+qi+'_'+j);
    b.style.pointerEvents='none';
    if(j===q.ans)b.classList.add('show-ok');
    else if(j===chosen&&!c)b.classList.add('sel-err');
  });
  fb.className='q-fb '+(c?'ok':'err');
  fb.innerHTML=c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng rồi!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+q.opts[q.ans]+'」';
  const done=mcAns.filter(Boolean).length;
  let okC=0;mcData.forEach((_,i)=>{if(mcAns[i]&&document.getElementById('mf'+i).classList.contains('ok'))okC++;});
  const sb=document.getElementById('mc-score');sb.style.display='flex';
  document.getElementById('mc-sn').textContent=okC+'/'+done;
  document.getElementById('mc-sm').innerHTML=done===mcData.length?(okC>=10?'<i class="ic ic-sm">'+Icon.party+'</i> Xuất sắc!':okC>=8?'<i class="ic ic-sm">'+Icon.thumb+'</i> Giỏi lắm!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Xem lại và thử lại!'):'Đã trả lời '+done+'/'+mcData.length+' câu';
  document.getElementById('mc-prog').style.width=(done/mcData.length*100)+'%';
}

// ────────────────────────────────────────────
// CONVERSATION PRACTICE (Luyện nói)
// ────────────────────────────────────────────
function buildConvo(){
  const w=document.getElementById('convo-wrap');
  convoData.forEach((c,ci)=>{
    let h=`<div class="convo-box">
      <div style="font-family:'Noto Serif SC',serif;font-size:1.05rem;font-weight:700;color:var(--sky-d);margin-bottom:18px;"><i class="ic ic-sm">${Icon.mic}</i> ${c.title}</div>`;
    c.pairs.forEach((p,pi)=>{
      h+=`<div class="convo-line">
        <div class="convo-prompt" style="color:var(--sky-d)"><i class="ic ic-sm" style="vertical-align:middle;color:var(--sky)">'+Icon.help+'</i> ${p.q} <span style="color:var(--soft);font-size:0.8rem">(${p.q_py})</span></div>
        <div class="convo-hint">${p.q_vn}</div>
        <textarea class="convo-inp" id="ci${ci}_${pi}" placeholder="Viết câu trả lời của bạn bằng tiếng Trung..."></textarea>
        <div class="convo-actions">
          <button class="show-ans-btn" onclick="toggleAns('ca${ci}_${pi}')">Xem câu mẫu <i class="ic ic-sm">'+Icon.chevron+'</i></button>
          <button class="py-btn" title="Bật/tắt phiên âm" onclick="toggleItemPy(this,'convo-line')">🔊</button>
        </div>
        <div class="convo-ans" id="ca${ci}_${pi}">
          <div style="font-family:'Noto Serif SC',serif;font-size:1.05rem;">${p.a}</div>
          <div class="convo-ans-py">${p.a_py}</div>
          <div class="convo-ans-vn">${p.a_vn}</div>
        </div>
      </div>`;
    });
    h+='</div>';
    w.innerHTML+=h;
  });
}
function toggleAns(id){document.getElementById(id).classList.toggle('show');}

/* Bật/tắt pinyin cho 1 item (vocab-card hoặc convo-line) */
function toggleItemPy(btn, parentClass){
  const parent = btn.closest('.' + parentClass);
  if (!parent) return;
  const on = parent.classList.toggle('show-py');
  btn.classList.toggle('active', on);
}

// ────────────────────────────────────────────
// INIT
// ────────────────────────────────────────────
async function buildAll() {
  makeSnow();
  buildHeader();
  buildWarmup();
  buildVocab();
  updateFlash();
  buildGrammar();
  buildDialogs();
  buildFill();
  buildSort();
  buildMatch();
  buildMC();
  buildConvo();
}

document.addEventListener('DOMContentLoaded', async () => {
  // Fill tất cả icon placeholder [data-icon="name"] bằng SVG
  renderIcons();
  // Load data từ API trước khi render (fallback về data.js nếu API lỗi)
  await loadDataFromApi();
  await buildAll();
});

/* Fill icon vào các element có data-icon */
function renderIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.getAttribute('data-icon');
    if (Icon[name]) el.innerHTML = Icon[name];
  });
}
