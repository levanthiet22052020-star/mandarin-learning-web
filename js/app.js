/* ============================================
   HSK Web · APP LOGIC (hỗ trợ nhiều bài học)
   Mỗi bài = 1 tiêu đề (lessons[i]) + nội dung con.
   Học viên vào link ?lesson=ID → mở bài đó luôn.
   ============================================ */

// ────────────────────────────────────────────
// STATE: bài học hiện tại
// ────────────────────────────────────────────
let currentLesson = null;   // object lesson đang hiển thị
let currentLessonIdx = 0;   // vị trí trong lessonsData

// Lọc nội dung theo bài hiện tại (dựa vào field lessonId)
function byLesson(arr){
  if(!Array.isArray(arr)) return [];
  if(!currentLesson) return arr;
  return arr.filter(x => String(x.lessonId) === String(currentLesson.id));
}

// ────────────────────────────────────────────
// DATA LOADER (Async — load từ API, fallback về data.js)
// ────────────────────────────────────────────
// Fetch 1 lần với timeout (Render cold-start thường treo 30s+)
function fetchWithTimeout(url, ms) {
  return new Promise((resolve, reject) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    fetch(url, { cache: 'no-store', signal: ctrl.signal })
      .then(res => { clearTimeout(t); resolve(res); })
      .catch(err => { clearTimeout(t); reject(err); });
  });
}

async function loadDataFromApi() {
  // Retry nhiều lần + timeout ngắn để chống Render cold-start (server ngủ)
  // Tổng tối đa ~3 lần thử, mỗi lần timeout 8s
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetchWithTimeout(API_BASE + '/api/_export/all', 8000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const all = await res.json();
      if (all && all.lessons && Array.isArray(all.lessons) && all.lessons.length) {
        // Ghi đè biến toàn cục từ data.js
        lessonsData = all.lessons;
        vocabData = all.vocab || [];
        wuData = all.warmup || [];
        dialogData = all.dialogs || [];
        fillData = all.fill || [];
        sortData = all.sort || [];
        matchData = all.match || [];
        mcData = all.mc || [];
        convoData = all.convo || [];
        grammarData = all.grammar || [];
        console.info('[APP] Đã load data từ API (lần ' + attempt + '):', API_BASE);
        return true;
      }
      throw new Error('Data không hợp lệ');
    } catch (e) {
      lastErr = e;
      console.warn('[APP] Lần ' + attempt + '/3 thất bại:', e.message);
      // Nghỉ 1s rồi thử lại (đợi Render wake up)
      if (attempt < 3) await new Promise(r => setTimeout(r, 1000));
    }
  }
  console.warn('[APP] API không khả dụng sau 3 lần, dùng data.js local:', (lastErr||{}).message);
  return false;
}

// ────────────────────────────────────────────
// LESSON SELECTOR (chọn bài theo URL, hỗ trợ share link)
// ────────────────────────────────────────────
function pickLesson() {
  // Ưu tiên ?lesson=ID trên URL (giáo viên gửi link cụ thể)
  const u = new URL(location.href);
  const qid = u.searchParams.get('lesson');
  let idx = -1;
  if (qid) idx = lessonsData.findIndex(l => String(l.id) === String(qid));
  // Không có / không hợp lệ → bài đầu tiên
  if (idx === -1) idx = 0;
  currentLessonIdx = idx;
  currentLesson = lessonsData[idx] || null;
}

// Cập nhật URL để shareable (không reload)
function syncLessonUrl() {
  if (!currentLesson) return;
  const u = new URL(location.href);
  u.searchParams.set('lesson', currentLesson.id);
  history.replaceState(null, '', u);
}

// Chuyển sang bài khác (bấm nút trước/sau) → re-render toàn bộ
function gotoLesson(idx) {
  if (idx < 0 || idx >= lessonsData.length) return;
  stopAllAudio();
  resetSectionDone();
  currentLessonIdx = idx;
  currentLesson = lessonsData[idx];
  syncLessonUrl();
  renderLessonNav();
  buildAll();
  // Cuộn lên đầu
  window.scrollTo({ top: 0, behavior: 'smooth' });
  // Về tab đầu (Khởi động)
  const firstTab = document.querySelector('.tab-btn');
  if (firstTab) showTab('warmup', firstTab);
}
function prevLesson(){ gotoLesson(currentLessonIdx - 1); }
function nextLesson(){ gotoLesson(currentLessonIdx + 1); }

// Render thanh điều hướng bài học (nút trước/sau + đếm)
function renderLessonNav() {
  const nav = document.getElementById('lesson-nav');
  if (!nav) return;
  if (!lessonsData || lessonsData.length <= 1) { nav.style.display = 'none'; return; }
  nav.style.display = '';
  const total = lessonsData.length;
  document.getElementById('lesson-pos').textContent = (currentLessonIdx + 1) + ' / ' + total;
  const prevBtn = document.getElementById('lesson-prev');
  const nextBtn = document.getElementById('lesson-next');
  if (prevBtn) prevBtn.style.visibility = currentLessonIdx > 0 ? '' : 'hidden';
  if (nextBtn) nextBtn.style.visibility = currentLessonIdx < total - 1 ? '' : 'hidden';
}

// ────────────────────────────────────────────
// SNOWFLAKES — đã bỏ (hiệu ứng rơi gây nhiễu tập trung)
// ────────────────────────────────────────────
function makeSnow(){ /* giữ hàm rỗng cho tương thích */ }

// ────────────────────────────────────────────
// ÂM THANH HỌC TẬP (StudyAudio — js/audio.js)
// ────────────────────────────────────────────
function SA(){ return window.StudyAudio || null; }
function stopAllAudio(){ if (SA()) SA().stopAll(); syncSpeakButtons(); }
// Nút loa phát — bật trạng thái playing
function speakBtnPlay(btn){
  if (!btn) return;
  btn.classList.add('playing');
}
function speakBtnStop(btn){
  if (!btn) return;
  btn.classList.remove('playing');
}
// Đồng bộ mọi nút loa o chạy khi kết thúc
function syncSpeakButtons(){
  document.querySelectorAll('.speak-btn.playing,.header-speak.playing,.seq-btn.playing')
    .forEach(b => b.classList.remove('playing'));
  document.querySelectorAll('.tts-speaking').forEach(el => el.classList.remove('tts-speaking'));
  document.querySelectorAll('.tts-playing').forEach(el => el.classList.remove('tts-playing'));
  const seq = document.getElementById('dlg-seq-btn');
  if (seq) { seq.classList.remove('playing'); seq.innerHTML = seq.dataset.playHtml || seq.innerHTML; }
}
// Nghe 1 đoạn gắn với nút loa
function speakWithBtn(btn, text){
  const sa = SA(); if (!sa || !text) return;
  sa.stopAll(); syncSpeakButtons();
  speakBtnPlay(btn);
  sa.speak(text, { onend: () => speakBtnStop(btn) });
}
// Nghe tiêu đề bài học (header)
function speakTitle(){
  const btn = document.getElementById('hdr-speak');
  if (!btn || !currentLesson) return;
  speakWithBtn(btn, currentLesson.zh || '');
}
// Đổi tốc độ đọc 0.75 ↔ 1
function toggleSpeechRate(){
  const sa = SA(); if (!sa) return;
  const next = sa.getRate() === 1 ? 0.75 : 1;
  sa.setRate(next);
  const b = document.getElementById('st-rate');
  if (b) { b.textContent = next === 1 ? '🐢 Chậm' : '🐢 Chậm ✓'; b.classList.toggle('active', next === 0.75); }
}
// Bật/tắt âm phản hồi
function toggleSfx(){
  const sa = SA(); if (!sa) return;
  const on = sa.toggleFx();
  const b = document.getElementById('st-fx');
  if (b) b.textContent = on ? '🔔 Âm phản hồi: bật' : '🔕 Âm phản hồi: tắt';
}
// Chế độ tập trung (phím F)
function toggleFocusMode(){
  document.body.classList.toggle('focus-mode');
  const b = document.getElementById('st-focus');
  if (b) b.classList.toggle('active', document.body.classList.contains('focus-mode'));
}

// ── Dấu hoàn thành phần (tab ✓) ──
const SECTION_DONE = { warmup:false, fill:false, sort:false, match:false, mc:false };
function markSectionDone(key){
  if (!(key in SECTION_DONE) || SECTION_DONE[key]) return;
  SECTION_DONE[key] = true;
  const el = Array.from(document.querySelectorAll('.tab-btn'))
    .find(b => (b.getAttribute('onclick') || '').includes("'" + key + "'"));
  if (el && !el.querySelector('.tab-done')) {
    const sp = document.createElement('span');
    sp.className = 'tab-done';
    sp.innerHTML = (window.Icon && Icon.check) || '✓';
    el.appendChild(sp);
  }
}
function resetSectionDone(){
  Object.keys(SECTION_DONE).forEach(k => { SECTION_DONE[k] = false; });
  document.querySelectorAll('.tab-btn .tab-done').forEach(el => el.remove());
}


// ────────────────────────────────────────────
// HEADER (Tiêu đề bài học — render từ currentLesson)
// ────────────────────────────────────────────
function buildHeader(){
  const m = currentLesson;
  if(!m) return;
  // Tiêu đề trang
  if(m.zh) document.title = 'HSK · ' + (m.badge||'') + ' · ' + m.zh;
  const set = (id,val) => { const el=document.getElementById(id); if(el && val!=null) el.textContent = val; };
  set('hdr-badge', m.badge);
  set('hdr-zh', m.zh);
  set('hdr-py', m.py);
  set('hdr-vn', m.vn);
  // Nhãn HSK từ hsk_level (Supabase) — ẩn nếu không có
  const hskEl = document.getElementById('hdr-hsk');
  if (hskEl) {
    const lvl = m.hsk_level || null;
    if (lvl) { hskEl.textContent = 'HSK ' + lvl; hskEl.style.display = ''; }
    else hskEl.style.display = 'none';
  }
  const meta = document.getElementById('hdr-meta');
  if(meta){
    if(Array.isArray(m.chips) && m.chips.length){
      meta.innerHTML = m.chips.map(c =>
        `<span class="h-chip"><i class="ic" data-icon="${c.icon||'book'}"></i> ${c.text||''}</span>`
      ).join('');
      // Render icon vừa inject
      meta.querySelectorAll('[data-icon]').forEach(el => {
        const name = el.getAttribute('data-icon');
        if (Icon[name]) el.innerHTML = Icon[name];
      });
    } else {
      meta.innerHTML = '';
    }
  }
}

// ────────────────────────────────────────────
// GRAMMAR (Ngữ pháp — render từ grammarData)
// ────────────────────────────────────────────
function escTxt(s){ return String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
// Lấy danh sách ví dụ của 1 vocab. Ưu tiên examples[], fallback gom ex_* cũ.
function getExamples(v){
  if(!v) return [];
  if(Array.isArray(v.examples) && v.examples.length) return v.examples;
  if(v.ex_zh || v.ex_py || v.ex_vn) return [{ zh: v.ex_zh || '', py: v.ex_py || '', vn: v.ex_vn || '' }];
  return [];
}
function cellHtml(cell){
  // cell = { zh?, py?, vn?, type? } — chỉ hiển thị trường có giá trị
  if(!cell || typeof cell!=='object') return escTxt(cell);
  let out='';
  if(cell.zh) out += `<div style="font-family:'Noto Serif SC',serif;font-size:1.05rem;color:var(--jade-d);display:inline-flex;align-items:center;gap:6px;justify-content:center;"><span>${escTxt(cell.zh)}</span><button class="speak-btn sm gt-speak" title="Nghe câu mẫu" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(cell.zh)}">${Icon.volume}</button></div>`;
  if(cell.py) out += `<div style="color:var(--soft);font-size:0.86rem;margin-top:2px;">${escTxt(cell.py)}</div>`;
  if(cell.vn) out += `<div style="color:var(--mid);font-size:0.9rem;margin-top:2px;">${escTxt(cell.vn)}</div>`;
  if(cell.type) out += `<div style="font-size:0.82rem;color:var(--teal);font-weight:600;">${escTxt(cell.type)}</div>`;
  return out;
}
function buildGrammar(){
  const wrap = document.getElementById('grammar-wrap');
  if(!wrap) return;
  const data = byLesson((typeof grammarData !== 'undefined') ? grammarData : []);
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
  stopAllAudio();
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
  const items = byLesson(wuData);
  if(!items.length){ return; }
  // Shuffle cards
  const shuffled=[...items].sort(()=>Math.random()-0.5);

  shuffled.forEach((w)=>{
    const d=document.createElement('div');
    d.className='wu-card';d.id='wuc_'+w.letter;
    d.innerHTML=`<div class="wu-emoji">${warmupIcon(w)}</div><div class="wu-label"><span class="wu-q">?</span></div>`;
    d.onclick=()=>selectWuCard(w.letter,d);
    grid.appendChild(d);
  });
  // Options = letters shuffled
  const optLetters=shuffled.map(w=>w.letter).sort(()=>Math.random()-0.5);
  optLetters.forEach(l=>{
    const w=items.find(x=>x.letter===l);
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
  if (SA()) SA().fx.tap();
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
    if (SA()) { SA().fx.correct(); SA().speak(w.label); }
    document.getElementById('wu-fb').innerHTML='<span style="color:var(--green)">'+Icon.check+' Đúng rồi!</span>';
    const wuTotal=byLesson(wuData).length;
    if(wuDone.size===wuTotal*2){
      const sb=document.getElementById('wu-score');
      sb.style.display='flex';
      document.getElementById('wu-score-n').textContent=wuTotal+'/'+wuTotal;
      document.getElementById('wu-score-m').innerHTML='<i class="ic ic-sm">'+Icon.party+'</i> Hoàn hảo! Bạn đã ghép đúng tất cả!';
      if (SA()) SA().fx.done();
      markSectionDone('warmup');
    }
  } else {
    optEl.classList.add('sel-err');
    if (SA()) SA().fx.wrong();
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
  const items = byLesson(vocabData);
  const badge = document.getElementById('vocab-count-badge');
  if(badge) badge.textContent = items.length + ' từ';
  items.forEach(v=>{
    const d=document.createElement('div');
    d.className='vocab-card';d.dataset.lesson=v.lesson;
    // Bên trái: số thứ tự + emoji + chữ Hán + nút loa + pinyin + nghĩa
    // Bên phải: câu ví dụ (mỗi câu có nút loa) + nút riêng bật phiên âm
    d.innerHTML=`
    <div class="vc-left">
      <span class="vc-num">${escTxt(v.n)}</span>
      <div class="vc-em">${vocabIcon(v)}</div>
      <div class="vc-zh-row">
        <div class="vc-zh">${escTxt(v.zh)}</div>
        <button class="speak-btn" title="Nghe từ này" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(v.zh)}">${Icon.volume}</button>
      </div>
      <div class="vc-py">${escTxt(v.py)}</div>
      <div class="vc-vn">${escTxt(v.vn)}</div>
      <div class="vc-tags">
        <span class="vc-pos-badge" style="${posStyle[v.pos]||''}">${escTxt(v.pos)}</span>
        <span class="vc-lesson-badge">Bài ${escTxt(v.lesson)}</span>
      </div>
    </div>
    <div class="vc-right">
      <div class="vc-ex-head">
        <div class="vc-ex-lbl"><i class="ic ic-sm">${Icon.example}</i> Ví dụ</div>
        <div class="vc-ex-actions">
          <button class="py-btn" title="Ẩn/hiện phiên âm ví dụ" onclick="toggleItemPy(this,'vocab-card')">Py</button>
        </div>
      </div>
      <div class="vc-ex-list">${(() => {
        const exs = getExamples(v);
        if(!exs.length) return '<div class="vc-ex-empty">Chưa có ví dụ</div>';
        return exs.map((e,i)=>`
        <div class="vc-ex-item">
          <div class="vc-ex-zh-row">
            <div class="vc-ex-zh">${exs.length>1?`<span class="vc-ex-n">${i+1}.</span>`:''}${escTxt(e.zh)}</div>
            <button class="speak-btn sm" title="Nghe câu ví dụ" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(e.zh)}">${Icon.volume}</button>
          </div>
          <div class="vc-ex-py">${escTxt(e.py||'')}</div>
          <div class="vc-ex-vn">${escTxt(e.vn||'')}</div>
        </div>`).join('');
      })()}</div>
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
let fIdx=0,fOrder=[],fFlip=false,fAutoSpeak=false;
// Khởi tạo fOrder theo vocab bài hiện tại
function initFlash(){
  const items = byLesson(vocabData);
  fOrder=[...Array(items.length).keys()];
  fIdx=0;
}
function currentFlashVocab(){
  if(!fOrder.length) return null;
  return byLesson(vocabData)[fOrder[fIdx]] || null;
}
function updateFlash(shouldSpeak){
  if(!fOrder.length){ return; }
  const v=currentFlashVocab();
  if(!v) return;
  document.getElementById('ff-em').innerHTML=vocabIcon(v);
  document.getElementById('ff-zh').textContent=v.zh;
  document.getElementById('ff-py').textContent=v.py;
  document.getElementById('fb-vn').textContent=v.vn;
  document.getElementById('fb-py').textContent=v.py;
  const exs=getExamples(v);
  document.getElementById('fb-ex').innerHTML=exs.length?exs.map(e=>escTxt(e.zh)+(e.vn?' — '+escTxt(e.vn):'')).join('<br>'):'<span style="color:var(--soft);font-style:italic">Chưa có ví dụ</span>';
  document.getElementById('flash-ctr').textContent=(fIdx+1)+' / '+fOrder.length;
  const prog=document.getElementById('flash-prog');
  if(prog) prog.style.width = Math.round(((fIdx+1)/fOrder.length)*100) + '%';
  document.getElementById('flash-card').classList.remove('flipped');
  fFlip=false;
  if(shouldSpeak && fAutoSpeak && SA()) speakFlash();
}
function speakFlash(){
  const v=currentFlashVocab();
  if(!v) return;
  const btn=document.getElementById('flash-speak');
  speakWithBtn(btn, v.zh);
}
function onFlashAutoChange(el){
  fAutoSpeak = !!(el && el.checked);
  try { localStorage.setItem('mlw_flash_auto', fAutoSpeak ? '1' : '0'); } catch (_) {}
}
function flipFlash(){
  fFlip=!fFlip;
  document.getElementById('flash-card').classList.toggle('flipped',fFlip);
  if(SA()) SA().fx.flip();
}
function flashNext(){if(fOrder.length)fIdx=(fIdx+1)%fOrder.length;updateFlash(true);}
function flashPrev(){if(fOrder.length)fIdx=(fIdx-1+fOrder.length)%fOrder.length;updateFlash(true);}
function shuffleFlash(){fOrder.sort(()=>Math.random()-0.5);fIdx=0;if(SA()) SA().fx.tap();updateFlash(true);}

// ────────────────────────────────────────────
// DIALOGS (Hội thoại)
// ────────────────────────────────────────────
const spColors=[['sp1','bub1'],['sp2','bub2'],['sp3','bub3']];
let currentDlgIdx = 0;
function renderDialogPlayBtn(){
  const row = document.getElementById('dlg-play-row');
  if(!row) return;
  const items = byLesson(dialogData);
  if(!items.length){ row.innerHTML=''; return; }
  const playHtml = `<i class="ic ic-sm">${Icon.play || Icon.volume}</i> Nghe cả đoạn hội thoại`;
  row.innerHTML = `<button class="seq-btn" id="dlg-seq-btn" onclick="playCurrentDialog()">${playHtml}</button>`;
  const btn = document.getElementById('dlg-seq-btn');
  if(btn) btn.dataset.playHtml = playHtml;
}
function playCurrentDialog(){
  const sa = SA(); if(!sa) return;
  const btn = document.getElementById('dlg-seq-btn');
  if(btn && btn.classList.contains('playing')){
    stopAllAudio();
    return;
  }
  const items = byLesson(dialogData);
  const d = items[currentDlgIdx];
  if(!d || !d.lines || !d.lines.length) return;
  stopAllAudio();
  if(btn){
    btn.classList.add('playing');
    btn.innerHTML = `<i class="ic ic-sm">${Icon.stop || Icon.x}</i> Dừng nghe`;
  }
  const seq = d.lines.map((l, li) => ({
    text: l.zh,
    onStart: () => {
      document.querySelectorAll('#dlg' + currentDlgIdx + ' .dlg-line').forEach(el => el.classList.remove('tts-speaking'));
      const lineEl = document.getElementById('dlgl_' + currentDlgIdx + '_' + li);
      if(lineEl){
        lineEl.classList.add('tts-speaking');
        if(lineEl.scrollIntoView) lineEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    },
    onEnd: () => {
      const lineEl = document.getElementById('dlgl_' + currentDlgIdx + '_' + li);
      if(lineEl) lineEl.classList.remove('tts-speaking');
      if(li === d.lines.length - 1) syncSpeakButtons();
    },
  }));
  sa.speakSequence(seq);
}
function buildDialogs(){
  const w=document.getElementById('dlg-wrap');
  w.innerHTML='';
  currentDlgIdx = 0;
  const items = byLesson(dialogData);
  // Rebuild tabs hội thoại động
  const tabsEl = document.getElementById('dlg-tabs');
  if(tabsEl){
    tabsEl.innerHTML = items.map((d,i) =>
      `<button class="dlg-tb${i===0?' active':''}" onclick="showDlg(${i},this)">${i+1} · ${escTxt(d.scene||('Đoạn '+(i+1)))}</button>`
    ).join('');
  }
  renderDialogPlayBtn();
  items.forEach((d,di)=>{
    const div=document.createElement('div');
    div.className='dlg-card'+(di===0?' active':'');
    div.id='dlg'+di;
    let h=`<div class="dlg-scene"><i class="ic ic-sm">${Icon.chat}</i> ${escTxt(d.scene)}</div>`;
    d.lines.forEach((l,li)=>{
      const isR=l.sp===1&&di<2||(l.sp===1&&di===2);
      const sc=spColors[l.sp]||spColors[0];
      const sp=escTxt(d.chars[l.sp]).replace('王一雪','王\n一雪').replace('王一飞','王\n一飞').replace('杨同乐','杨\n同乐').replace('胡医生','胡\n医生');
      h+=`<div class="dlg-line${isR?' r':''}" id="dlgl_${di}_${li}">
        <div class="dlg-sp ${sc[0]}">${sp}</div>
        <div class="dlg-bub ${sc[1]}">
          <div class="dlg-zh"><span style="flex:1">${escTxt(l.zh)}</span><button class="speak-btn sm" title="Nghe câu này" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(l.zh)}">${Icon.volume}</button></div>
          <div class="dlg-py">${escTxt(l.py)}</div>
          <div class="dlg-vn">${escTxt(l.vn)}</div>
        </div></div>`;
    });
    div.innerHTML=h;
    w.appendChild(div);
  });
}
function showDlg(i,btn){
  stopAllAudio();
  currentDlgIdx = i;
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
  l.innerHTML='';
  const items = byLesson(fillData);
  items.forEach((q,i)=>{
    l.innerHTML+=`<div class="quiz-card" id="fq${i}">
      <div class="q-text"><span class="q-num">${i+1}</span>
        <span>${escTxt(q.pre)}</span>
        <input class="q-inp" id="fi${i}" type="text" placeholder="___"
               oninput="resetFillItemClass(${i})"
               onkeydown="if(event.key==='Enter'){event.preventDefault();checkFillItem(${i});}"
               onblur="checkFillItem(${i})">
        <span>${escTxt(q.post)}</span>
      </div>
      <div class="q-hint">${escTxt(q.hint)}</div>
      <div class="q-fb" id="ff${i}"></div>
    </div>`;
  });
}
// Xóa trạng thái đúng/sai cũ khi user gõ lại
function resetFillItemClass(i){
  const inp=document.getElementById('fi'+i); if(!inp) return;
  inp.className='q-inp';
  const card=document.getElementById('fq'+i); if(card) card.className='quiz-card';
  const fb=document.getElementById('ff'+i); if(fb){fb.className='q-fb';fb.innerHTML='';}
  updateFillScore();
}
// Check ngay 1 câu khi hoàn thành (Enter hoặc rời ô input)
function checkFillItem(i, silent){
  const items=byLesson(fillData);
  const q=items[i]; if(!q) return;
  const inp=document.getElementById('fi'+i); if(!inp) return;
  if(!inp.value.trim()) return; // ô trống thì không check
  const v=inp.value.trim().replace(/\s+/g,''),a=q.ans.replace(/\s+/g,'');
  const c=v===a;
  const card=document.getElementById('fq'+i),fb=document.getElementById('ff'+i);
  const fullSent = (q.pre||'') + (q.ans||'') + (q.post||'');
  const speakHtml = `<button class="speak-btn sm q-fb-speak" title="Nghe câu hoàn chỉnh" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(fullSent)}">${Icon.volume}</button>`;
  card.className='quiz-card '+(c?'ok':'err');
  inp.className='q-inp '+(c?'ok':'err');
  fb.className='q-fb '+(c?'ok':'err');
  fb.innerHTML=(c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng rồi!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+escTxt(q.ans)+'」— '+escTxt(q.exp)) + speakHtml;
  if(!silent && SA()){ if(c) SA().fx.correct(); else SA().fx.wrong(); }
  updateFillScore();
}
// Cập nhật thanh điểm tổng hợp (tự tăng theo số câu đã check)
function updateFillScore(){
  const items=byLesson(fillData);
  let ok=0,done=0;
  items.forEach((q,i)=>{
    const card=document.getElementById('fq'+i);
    if(!card) return;
    if(card.classList.contains('ok')){ok++;done++;}
    else if(card.classList.contains('err'))done++;
  });
  const total=items.length;
  const sb=document.getElementById('fill-score');sb.style.display='flex';
  document.getElementById('fill-sn').textContent=ok+'/'+total;
  document.getElementById('fill-prog').style.width=(total?Math.round(done/total*100):0)+'%';
  document.getElementById('fill-sm').innerHTML=(done===total)
    ?(ok===total?'<i class="ic ic-sm">'+Icon.party+'</i> Hoàn hảo!':ok>=Math.ceil(total*0.7)?'<i class="ic ic-sm">'+Icon.thumb+'</i> Làm tốt!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Thử lại nhé!')
    :'Đã trả lời '+done+'/'+total+' câu';
  if(total && done===total && ok===total){ if(SA()) SA().fx.done(); markSectionDone('fill'); }
}
function checkFill(){
  const items = byLesson(fillData);
  items.forEach((_,i)=>checkFillItem(i, true));
  if(SA()) SA().fx.tap();
}
function resetFill(){
  const items = byLesson(fillData);
  items.forEach((_,i)=>{
    const inp=document.getElementById('fi'+i);
    if(!inp) return;
    inp.value='';
    inp.className='q-inp';
    document.getElementById('fq'+i).className='quiz-card';
    const fb=document.getElementById('ff'+i);fb.className='q-fb';fb.innerHTML='';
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
  l.innerHTML='';
  sortState=[];
  const items = byLesson(sortData);
  items.forEach((s,i)=>{
    const sh=[...s.words].sort(()=>Math.random()-0.5);
    sortState[i]={placed:[],words:sh};
    const chips=sh.map((w,j)=>`<span class="w-chip" id="wc${i}_${j}" onclick="placeW(${i},${j})">${escTxt(w)}</span>`).join('');
    l.innerHTML+=`<div class="sort-q">
      <div class="sort-lbl">Nghĩa: <strong>${escTxt(s.vn)}</strong></div>
      <div class="word-bank" id="wb${i}">${chips}</div>
      <div class="ans-zone" id="az${i}"></div>
      <div class="q-fb" id="sf${i}"></div>
    </div>`;
  });
}
function placeW(si,wi){
  // Lấy từ gốc từ sortState (không nhận string từ onclick → chống vỡ JS khi từ chứa dấu nháy)
  const word=sortState[si]&&sortState[si].words[wi];
  if(word==null) return;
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
    const fb=document.getElementById('sf'+si);fb.className='q-fb';fb.innerHTML='';
    updateSortScore();
  };
  az.appendChild(pc);
  if(SA()) SA().fx.tap();
  // Đã xếp đủ hết các từ → check ngay câu này
  const totalWords=sortState[si].words.length;
  if(sortState[si].placed.length>=totalWords) checkSortItem(si);
}
// Check ngay 1 câu khi xếp đủ từ
function checkSortItem(i, silent){
  const items=byLesson(sortData);
  const s=items[i]; if(!s) return;
  const placed=(sortState[i]&&sortState[i].placed||[]).map(p=>p.word).join('');
  const c=placed===s.ans;
  const az=document.getElementById('az'+i),fb=document.getElementById('sf'+i);
  if(!az) return;
  const speakHtml = `<button class="speak-btn sm q-fb-speak" title="Nghe câu đúng" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(s.ans)}">${Icon.volume}</button>`;
  az.classList.remove('ok-z','err-z');az.classList.add(c?'ok-z':'err-z');
  fb.className='q-fb '+(c?'ok':'err');
  fb.innerHTML=(c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+escTxt(s.ans)+'」') + speakHtml;
  if(!silent && SA()){ if(c){ SA().fx.correct(); SA().speak(s.ans); } else SA().fx.wrong(); }
  updateSortScore();
}
// Cập nhật thanh điểm tổng hợp
function updateSortScore(){
  const items=byLesson(sortData);
  let ok=0,done=0;
  items.forEach((_,i)=>{
    const az=document.getElementById('az'+i);
    if(!az) return;
    if(az.classList.contains('ok-z')){ok++;done++;}
    else if(az.classList.contains('err-z'))done++;
  });
  const total=items.length;
  const sb=document.getElementById('sort-score');sb.style.display='flex';
  document.getElementById('sort-sn').textContent=ok+'/'+total;
  document.getElementById('sort-sm').innerHTML=(done===total)
    ?(ok===total?'<i class="ic ic-sm">'+Icon.party+'</i> Xuất sắc!':ok>=Math.ceil(total*0.6)?'<i class="ic ic-sm">'+Icon.thumb+'</i> Làm tốt!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Xem lại và thử lại!')
    :'Đã trả lời '+done+'/'+total+' câu';
  if(total && done===total && ok===total){ if(SA()) SA().fx.done(); markSectionDone('sort'); }
}
function checkSort(){
  const items = byLesson(sortData);
  items.forEach((_,i)=>checkSortItem(i, true));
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
  const items = byLesson(matchData);
  const rOrder=[...Array(items.length).keys()].sort(()=>Math.random()-0.5);
  items.forEach((p,i)=>{
    const d=document.createElement('div');
    d.className='m-item';d.id='ml'+i;
    d.textContent=p.left;d.onclick=()=>mClickL(i);
    lEl.appendChild(d);
  });
  rOrder.forEach(ri=>{
    const d=document.createElement('div');
    d.className='m-item';d.id='mr'+ri;
    d.textContent=items[ri].right;d.onclick=()=>mClickR(ri);
    rEl.appendChild(d);
  });
}
function mClickL(i){
  if(mDone.has('L'+i))return;
  document.querySelectorAll('#m-left .m-item').forEach(e=>e.classList.remove('sel'));
  mSel=i;document.getElementById('ml'+i).classList.add('sel');
  if(SA()) SA().fx.tap();
  document.getElementById('m-fb').textContent='';
}
function mClickR(i){
  const items = byLesson(matchData);
  if(mSel===null){document.getElementById('m-fb').innerHTML='<span style="color:var(--warm)">← Chọn vế trái trước</span>';return;}
  if(mDone.has('R'+i))return;
  const c=items[mSel] && items[mSel].ri===i;
  if(c){
    const full = (items[mSel].left || '') + (items[i] ? items[i].right : '');
    document.getElementById('ml'+mSel).classList.remove('sel');
    document.getElementById('ml'+mSel).classList.add('m-ok');
    document.getElementById('mr'+i).classList.add('m-ok');
    mDone.add('L'+mSel);mDone.add('R'+i);
    if(SA()){ SA().fx.link(); SA().speak(full); }
    document.getElementById('m-fb').innerHTML='<span style="color:var(--green)">'+Icon.check+' Đúng rồi!</span>';
    if(mDone.size===items.length*2)setTimeout(()=>{
      document.getElementById('m-fb').innerHTML='<span style="color:var(--jade-d);font-weight:700">🎉 Hoàn thành! Xuất sắc!</span>';
      if(SA()) SA().fx.done();
      markSectionDone('match');
    },300);
  } else {
    document.getElementById('ml'+mSel).classList.remove('sel');
    const re=document.getElementById('mr'+i);
    re.classList.add('m-shake');
    if(SA()) SA().fx.wrong();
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
let mcAns=[];
function buildMC(){
  const l=document.getElementById('mc-list');
  l.innerHTML='';
  const items = byLesson(mcData);
  mcAns = Array(items.length).fill(false);
  items.forEach((q,i)=>{
    const opts=q.opts.map((o,j)=>`<button class="q-opt" id="mo${i}_${j}" onclick="checkMC(${i},${j})">${escTxt(o)}</button>`).join('');
    l.innerHTML+=`<div class="quiz-card" id="mcq${i}">
      <div class="q-text"><span class="q-num">${i+1}</span>${escTxt(q.q)}</div>
      <div class="q-opts">${opts}</div>
      <div class="q-fb" id="mf${i}"></div>
    </div>`;
  });
}
function checkMC(qi,chosen){
  const items = byLesson(mcData);
  if(mcAns[qi])return;mcAns[qi]=true;
  const q=items[qi];
  if(!q) return;
  const c=chosen===q.ans;
  const fb=document.getElementById('mf'+qi);
  q.opts.forEach((_,j)=>{
    const b=document.getElementById('mo'+qi+'_'+j);
    if(!b) return;
    b.style.pointerEvents='none';
    if(j===q.ans)b.classList.add('show-ok');
    else if(j===chosen&&!c)b.classList.add('sel-err');
  });
  fb.className='q-fb '+(c?'ok':'err');
  fb.innerHTML=c?'<i class="ic ic-sm">'+Icon.check+'</i> Đúng rồi!':'<i class="ic ic-sm">'+Icon.x+'</i> Đáp án：「'+escTxt(q.opts[q.ans])+'」';
  if(SA()){ if(c) SA().fx.correct(); else SA().fx.wrong(); }
  const total = items.length;
  const done=mcAns.filter(Boolean).length;
  let okC=0;mcAns.forEach((v,i)=>{if(v&&document.getElementById('mf'+i)&&document.getElementById('mf'+i).classList.contains('ok'))okC++;});
  const sb=document.getElementById('mc-score');sb.style.display='flex';
  document.getElementById('mc-sn').textContent=okC+'/'+done;
  document.getElementById('mc-sm').innerHTML=done===total?(okC>=10?'<i class="ic ic-sm">'+Icon.party+'</i> Xuất sắc!':okC>=Math.ceil(total*0.7)?'<i class="ic ic-sm">'+Icon.thumb+'</i> Giỏi lắm!':'<i class="ic ic-sm">'+Icon.muscle+'</i> Xem lại và thử lại!'):'Đã trả lời '+done+'/'+total+' câu';
  document.getElementById('mc-prog').style.width=(done/total*100)+'%';
  if(total && done===total){ if(SA()) SA().fx.done(); markSectionDone('mc'); }
}

// ────────────────────────────────────────────
// CONVERSATION PRACTICE (Luyện nói)
// ────────────────────────────────────────────
function buildConvo(){
  const w=document.getElementById('convo-wrap');
  w.innerHTML='';
  const items = byLesson(convoData);
  items.forEach((c,ci)=>{
    let h=`<div class="convo-box">
      <div style="font-family:'Noto Serif SC',serif;font-size:1.15rem;font-weight:700;color:var(--jade-d);margin-bottom:18px;"><i class="ic ic-sm">${Icon.mic}</i> ${escTxt(c.title)}</div>`;
    c.pairs.forEach((p,pi)=>{
      h+=`<div class="convo-line">
        <div class="convo-prompt" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span><i class="ic ic-sm" style="vertical-align:middle;color:var(--jade)">${Icon.help}</i> ${escTxt(p.q)} <span style="color:var(--soft);font-size:0.85rem">(${escTxt(p.q_py)})</span></span>
          <button class="speak-btn sm" title="Nghe câu hỏi" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(p.q)}">${Icon.volume}</button>
        </div>
        <div class="convo-hint">${escTxt(p.q_vn)}</div>
        <textarea class="convo-inp" id="ci${ci}_${pi}" placeholder="Viết câu trả lời của bạn bằng tiếng Trung..."></textarea>
        <div class="convo-actions">
          <button class="show-ans-btn" onclick="toggleAns('ca${ci}_${pi}')">Xem câu mẫu <i class="ic ic-sm">${Icon.chevron}</i></button>
          <button class="speak-btn sm" title="Nghe câu mẫu" onclick="speakWithBtn(this,this.dataset.t)" data-t="${escTxt(p.a)}">${Icon.volume}</button>
          <button class="py-btn" title="Ẩn/hiện phiên âm câu mẫu" onclick="toggleItemPy(this,'convo-line')">Py</button>
        </div>
        <div class="convo-ans" id="ca${ci}_${pi}">
          <div style="font-family:'Noto Serif SC',serif;font-size:1.1rem;">${escTxt(p.a)}</div>
          <div class="convo-ans-py">${escTxt(p.a_py)}</div>
          <div class="convo-ans-vn">${escTxt(p.a_vn)}</div>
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
  initFlash();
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
  // Gắn nút nghe tiêu đề + đồng bộ trạng thái thanh âm thanh
  const hdrSpeak = document.getElementById('hdr-speak');
  if (hdrSpeak) {
    if (window.Icon && Icon.volume) hdrSpeak.innerHTML = `<i class="ic">${Icon.volume}</i>`;
    hdrSpeak.onclick = speakTitle;
  }
  const sa = SA();
  if (sa) {
    const rb = document.getElementById('st-rate');
    if (rb) { const slow = sa.getRate() === 0.75; rb.textContent = slow ? '🐢 Chậm ✓' : '🐢 Chậm'; rb.classList.toggle('active', slow); }
    const fb = document.getElementById('st-fx');
    if (fb) fb.textContent = sa.isFxOn() ? '🔔 Âm phản hồi: bật' : '🔕 Âm phản hồi: tắt';
  }
  try {
    fAutoSpeak = localStorage.getItem('mlw_flash_auto') === '1';
    const fa = document.getElementById('flash-auto');
    if (fa) fa.checked = fAutoSpeak;
  } catch (_) {}
  // Phím tắt học tập (khi không gõ trong ô nhập liệu)
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFocusMode(); return; }
    const flashSec = document.getElementById('flash');
    if (flashSec && flashSec.classList.contains('active')) {
      if (e.code === 'Space') { e.preventDefault(); flipFlash(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); flashNext(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); flashPrev(); }
      else if (e.key === 's' || e.key === 'S') { e.preventDefault(); speakFlash(); }
    }
  });
  // Thứ tự nguồn dữ liệu: Supabase (nền tảng mới) → API Express → data.js
  let online = false;
  if (typeof loadDataFromSupabase === 'function' && supabaseConfigured()) {
    online = await loadDataFromSupabase();
  }
  if (!online) online = await loadDataFromApi();
  // Chọn bài học theo URL (?lesson=ID) hoặc bài đầu
  pickLesson();
  syncLessonUrl();
  renderLessonNav();
  await buildAll();
  // Bật auto-reload theo nguồn đã dùng
  if (online) {
    if (typeof dataSource === 'function' && dataSource() === 'supabase') startSupabaseAutoReload();
    else startAutoReload();
  }
});

// ────────────────────────────────────────────
// AUTO-RELOAD (poll nhẹ 30s, reload khi admin sửa nội dung)
// ────────────────────────────────────────────
const VERSION_KEY = 'mlw_lastVersion';
const POLL_INTERVAL = 30000; // 30 giây
let _reloadArmed = false;

async function startAutoReload() {
  // Lần đầu: lấy version hiện tại làm chuẩn (không reload)
  try {
    const r = await fetch(API_BASE + '/api/_version', { cache: 'no-store' });
    if (r.ok) {
      const v = (await r.json()).version || 0;
      localStorage.setItem(VERSION_KEY, String(v));
    }
  } catch (_) {}
  // Poll định kỳ
  setInterval(checkVersion, POLL_INTERVAL);
  // Cũng check khi quay lại tab (visibilitychange) để update nhanh
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !_reloadArmed) checkVersion();
  });
}

async function checkVersion() {
  if (_reloadArmed) return;
  try {
    const r = await fetch(API_BASE + '/api/_version', { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.json()).version || 0;
    const last = Number(localStorage.getItem(VERSION_KEY) || 0);
    if (v && v !== last) {
      // Có thay đổi → chuẩn bị reload
      localStorage.setItem(VERSION_KEY, String(v));
      _reloadArmed = true;
      showReloadToast();
      setTimeout(() => location.reload(), 2000);
    }
  } catch (_) {
    // API lỗi (cold start...) → im lặng, thử lại lần sau
  }
}

// Hiện thông báo nhỏ "đang tải lại" ở góc màn hình
function showReloadToast() {
  const t = document.createElement('div');
  t.id = 'auto-reload-toast';
  t.innerHTML = '🔄 Nội dung vừa được cập nhật, đang tải lại trang...';
  document.body.appendChild(t);
  // Hiệu ứng hiện
  requestAnimationFrame(() => t.classList.add('show'));
}

/* Fill icon vào các element có data-icon */
function renderIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.getAttribute('data-icon');
    if (Icon[name]) el.innerHTML = Icon[name];
  });
}
