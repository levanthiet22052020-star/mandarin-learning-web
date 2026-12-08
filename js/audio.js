/* ============================================
   HSK Web · STUDY AUDIO
   Đọc tiếng Trung (zh-CN) + âm thanh phản hồi.
   - TTS: Web Speech API, tự chọn giọng tốt nhất
     (Edge/Chrome Xiaoxiao-Yunxi, Google 普通话, Tingting…)
   - Hiệu ứng: Web Audio API (không cần file ngoài)
     chuông nhẹ đúng / trầm êm sai / lật thẻ / hoàn thành.
   Toàn bộ an toàn: thiếu API → im lặng, không lỗi.
   ============================================ */
(function () {
  'use strict';

  // ── Trạng thái (lưu localStorage) ──
  const LS_RATE = 'mlw_tts_rate';
  const LS_FX = 'mlw_fx_on';
  let rate = Number(localStorage.getItem(LS_RATE)) || 1;
  if (rate !== 0.75 && rate !== 1) rate = 1;
  let fxOn = localStorage.getItem(LS_FX) !== '0'; // mặc định bật

  // ── Chọn giọng zh-CN tốt nhất ──
  let zhVoice = null;
  function pickVoice() {
    const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    if (!voices.length) return;
    // Ưu tiên: Xiaoxiao/Yunxi/Yunyang (Edge) → Google 普通话 → bất kỳ zh-CN → zh bất kỳ
    const pref = [
      (v) => /zh[-_]CN/i.test(v.lang) && /xiaoxiao|yunxi|yunyang|yunne/i.test(v.name),
      (v) => /zh[-_]CN/i.test(v.lang) && /google/i.test(v.name),
      (v) => /zh[-_]CN/i.test(v.lang) && /tingting|meijia|sinji/i.test(v.name),
      (v) => /zh[-_]CN/i.test(v.lang),
      (v) => /^zh/i.test(v.lang),
    ];
    for (const p of pref) {
      const hit = voices.find(p);
      if (hit) { zhVoice = hit; return; }
    }
    zhVoice = null;
  }
  if (window.speechSynthesis) {
    pickVoice();
    window.speechSynthesis.addEventListener('voiceschanged', pickVoice);
    // Một số trình duyệt trả voices trễ — thử lại sau 0.5s
    setTimeout(pickVoice, 500);
  }

  // ── Đọc 1 đoạn ──
  // options: { rate, onstart, onend }
  function speak(text, options) {
    options = options || {};
    if (!window.speechSynthesis || !text) { if (options.onend) options.onend(); return; }
    try {
      window.speechSynthesis.cancel(); // dừng câu cũ trước khi đọc câu mới
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = (zhVoice && zhVoice.lang) || 'zh-CN';
      if (zhVoice) u.voice = zhVoice;
      u.rate = options.rate || rate;
      u.pitch = 1;
      u.onstart = options.onstart || null;
      u.onend = options.onend || null;
      u.onerror = options.onend || null;
      window.speechSynthesis.speak(u);
    } catch (e) {
      if (options.onend) options.onend();
    }
  }

  function stopSpeaking() {
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* bỏ qua */ }
    }
  }

  // ── Đọc tuần tự 1 loạt câu (hội thoại) ──
  // items = [{ text, onStart, onEnd }]; stopAll() sẽ cắt chuỗi.
  let queueToken = 0;
  function speakSequence(items) {
    const myToken = ++queueToken;
    const step = (i) => {
      if (myToken !== queueToken || i >= items.length) return;
      const it = items[i];
      speak(it.text, {
        onstart: it.onStart,
        onend: () => {
          if (myToken !== queueToken) return;
          if (it.onEnd) it.onEnd();
          setTimeout(() => step(i + 1), 350); // nghỉ nhẹ giữa các câu
        },
      });
    };
    step(0);
  }

  function stopAll() {
    queueToken++; // cắt chuỗi đang đọc
    stopSpeaking();
    document.querySelectorAll('.tts-speaking').forEach((el) => el.classList.remove('tts-speaking'));
    document.querySelectorAll('.tts-playing').forEach((el) => el.classList.remove('tts-playing'));
  }
  function isSpeaking() {
    return !!(window.speechSynthesis && window.speechSynthesis.speaking);
  }

  // ── Âm hiệu ứng (Web Audio API) ──
  let actx = null;
  function ctx() {
    if (!fxOn) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!actx) actx = new AC();
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      return actx;
    } catch (e) { return null; }
  }
  function tone(freq, start, dur, gain, type) {
    const ac = ctx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const t0 = ac.currentTime + start;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  const fx = {
    // Trả lời đúng: 2 nốt chuông thanh (sol → đô)
    correct() { tone(784, 0, 0.18, 0.12); tone(1047, 0.09, 0.28, 0.10); },
    // Chưa đúng: 1 nốt trầm êm, không dọa người học
    wrong() { tone(220, 0, 0.22, 0.09, 'triangle'); tone(196, 0.12, 0.24, 0.07, 'triangle'); },
    // Lật thẻ nhớ: tách rất khẽ
    flip() { tone(620, 0, 0.06, 0.05, 'triangle'); tone(830, 0.045, 0.07, 0.04, 'triangle'); },
    // Chọn/xếp từ: click nhẹ
    tap() { tone(520, 0, 0.05, 0.04, 'triangle'); },
    // Nối đúng / ghép cặp
    link() { tone(660, 0, 0.12, 0.08); tone(880, 0.08, 0.18, 0.07); },
    // Hoàn thành phần: hợp âm trưởng lan nhẹ
    done() { tone(523, 0, 0.4, 0.08); tone(659, 0.05, 0.4, 0.07); tone(784, 0.1, 0.5, 0.06); },
  };

  // ── API công khai ──
  window.StudyAudio = {
    speak,
    speakSequence,
    stopAll,
    isSpeaking,
    fx,
    // Tốc độ đọc: 0.75 (chậm) hoặc 1 (chuẩn)
    getRate() { return rate; },
    setRate(r) {
      rate = r === 0.75 ? 0.75 : 1;
      try { localStorage.setItem(LS_RATE, String(rate)); } catch (e) { /* bỏ qua */ }
    },
    // Âm hiệu ứng on/off
    isFxOn() { return fxOn; },
    toggleFx() {
      fxOn = !fxOn;
      try { localStorage.setItem(LS_FX, fxOn ? '1' : '0'); } catch (e) { /* bỏ qua */ }
      return fxOn;
    },
    hasTts() { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); },
    voiceName() { return zhVoice ? zhVoice.name : ''; },
  };
})();
