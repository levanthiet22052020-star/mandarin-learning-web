/* ============================================
   HSK Web · Supabase Loader
   Nguồn dữ liệu mới: Supabase (Postgres + RLS),
   thay cho API Express + data.js khi đã điền config.

   Một truy vấn duy nhất lấy bài học + từ vựng + bài tập
   (PostgREST embed); RLS tự lọc theo người xem:
   - Khách (anon): bài public + published (thư viện)
   - Học viên: thêm các bài trong trung tâm có mình
   - Giáo viên: thêm các bài của mình

   Mapping về đúng shape biến toàn cục của app.js
   (lessonsData, vocabData, wuData…) nên UI không đổi.
   ============================================ */

(function () {
  'use strict';

  let sb = null;          // client Supabase
  let _source = 'local';  // 'supabase' | 'api' | 'local'

  /** Config đã điền đủ + thư viện supabase-js đã load? */
  function supabaseConfigured() {
    return (
      typeof window.supabase !== 'undefined' &&
      window.supabase &&
      typeof window.supabase.createClient === 'function' &&
      typeof SUPABASE_URL === 'string' && SUPABASE_URL.length > 0 &&
      typeof SUPABASE_ANON_KEY === 'string' && SUPABASE_ANON_KEY.length > 0
    );
  }

  function getClient() {
    if (!sb && supabaseConfigured()) {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return sb;
  }

  /** Nguồn dữ liệu đã dùng thành công lần load cuối. */
  function dataSource() {
    return _source;
  }

  // kind trong lesson_exercises → tên mảng toàn cục của app.js
  const KIND_TO_ARRAY = [
    ['warmup', 'wuData'],
    ['dialog', 'dialogData'],
    ['fill', 'fillData'],
    ['sort', 'sortData'],
    ['match', 'matchData'],
    ['mc', 'mcData'],
    ['convo', 'convoData'],
    ['grammar', 'grammarData'],
  ];

  /**
   * Đổi rows PostgREST (lessons kèm lesson_vocab, lesson_exercises)
   * thành shape data.js cũ. Hàm thuần — test được độc lập.
   */
  function mapSupabaseRows(rows) {
    const lessons = [];
    const vocab = [];
    const exercises = { wuData: [], dialogData: [], fillData: [], sortData: [], matchData: [], mcData: [], convoData: [], grammarData: [] };

    (rows || []).forEach((r) => {
      lessons.push({
        id: r.id,
        num: r.num,
        hsk_level: r.hsk_level ? Number(r.hsk_level) : null,
        badge: 'Bài ' + r.num,
        zh: r.title_zh || '',
        py: r.title_py || '',
        vn: r.title_vn || '',
        chips: Array.isArray(r.chips) ? r.chips : [],
      });

      (r.lesson_vocab || []).forEach((v) => {
        // Gộp ví dụ: cột example_* (ví dụ đầu) + extra_examples (các ví dụ sau)
        const examples = [];
        if (v.example_hanzi || v.example_pinyin || v.example_vn) {
          examples.push({ zh: v.example_hanzi || '', py: v.example_pinyin || '', vn: v.example_vn || '' });
        }
        (v.extra_examples || []).forEach((e) => {
          if (e && (e.zh || e.py || e.vn)) examples.push(e);
        });
        vocab.push({
          n: v.n,
          zh: v.hanzi,
          py: v.pinyin,
          pos: v.pos,
          vn: v.meaning_vn,
          em: v.emoji,
          lesson: v.group_no,
          ex_zh: v.example_hanzi,
          ex_py: v.example_pinyin,
          ex_vn: v.example_vn,
          examples,
          lessonId: r.id,
        });
      });

      (r.lesson_exercises || []).forEach((ex) => {
        const hit = KIND_TO_ARRAY.find(([k]) => k === ex.kind);
        if (!hit || !ex.payload || typeof ex.payload !== 'object') return;
        // payload giữ nguyên JSON của seed cũ; bọc thêm lessonId cho byLesson()
        exercises[hit[1]].push(Object.assign({ lessonId: r.id }, ex.payload));
      });
    });

    return Object.assign({ lessons: lessons, vocab: vocab }, exercises);
  }

  /** Load toàn bộ bài học có thể xem từ Supabase. True nếu thành công. */
  async function loadDataFromSupabase() {
    const client = getClient();
    if (!client) return false;
    try {
      const { data, error } = await client
        .from('lessons')
        .select('*, lesson_vocab(*), lesson_exercises(*)')
        .eq('status', 'published')
        .order('num', { ascending: true })
        .order('n', { referencedTable: 'lesson_vocab', ascending: true })
        .order('position', { referencedTable: 'lesson_exercises', ascending: true });
      if (error) throw error;
      if (!data || !data.length) throw new Error('Chưa có bài học nào ở trạng thái published');

      const mapped = mapSupabaseRows(data);
      // Ghi đè biến toàn cục của data.js (var — gán được)
      lessonsData = mapped.lessons;
      vocabData = mapped.vocab;
      wuData = mapped.wuData;
      dialogData = mapped.dialogData;
      fillData = mapped.fillData;
      sortData = mapped.sortData;
      matchData = mapped.matchData;
      mcData = mapped.mcData;
      convoData = mapped.convoData;
      grammarData = mapped.grammarData;

      _source = 'supabase';
      console.info('[SUPABASE] Đã load ' + mapped.lessons.length + ' bài học từ Supabase');
      return true;
    } catch (e) {
      console.warn('[SUPABASE] Load thất bại, sẽ thử nguồn kế tiếp:', e.message);
      return false;
    }
  }

  // ─── Auto-reload (thay cho poll /api/_version của Express) ───
  const VERSION_KEY = 'mlw_sbLastVersion';
  const POLL_INTERVAL = 30000; // 30 giây
  let _armed = false;

  async function latestUpdatedAt(client) {
    const { data, error } = await client
      .from('lessons')
      .select('updated_at')
      .order('updated_at', { ascending: false })
      .limit(1);
    if (error) return null;
    return data && data[0] ? data[0].updated_at : null;
  }

  function startSupabaseAutoReload() {
    const client = getClient();
    if (!client) return;
    // Lần đầu lấy mốc chuẩn (không reload ngay)
    latestUpdatedAt(client).then((v) => {
      if (v) localStorage.setItem(VERSION_KEY, String(v));
    });
    setInterval(async () => {
      if (_armed) return;
      try {
        const v = await latestUpdatedAt(client);
        if (!v) return;
        const last = localStorage.getItem(VERSION_KEY);
        if (v !== last) {
          localStorage.setItem(VERSION_KEY, String(v));
          _armed = true;
          if (typeof showReloadToast === 'function') showReloadToast();
          setTimeout(() => location.reload(), 2000);
        }
      } catch (_) {
        /* lỗi mạng → thử lại lần sau */
      }
    }, POLL_INTERVAL);
    document.addEventListener('visibilitychange', () => {
      // poll kế tiếp sẽ chạy theo lịch; làm gì thêm ở đây nếu cần gấp
    });
  }

  // Export cho app.js dùng
  window.supabaseConfigured = supabaseConfigured;
  window.loadDataFromSupabase = loadDataFromSupabase;
  window.mapSupabaseRows = mapSupabaseRows;
  window.dataSource = dataSource;
  window.startSupabaseAutoReload = startSupabaseAutoReload;
})();
