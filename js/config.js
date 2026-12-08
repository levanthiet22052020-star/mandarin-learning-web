/* ============================================
   HSK Web · Config — nguồn dữ liệu
   ────────────────────────────────────────────
   1) SUPABASE (nền tảng mới — ưu tiên cao nhất):
      Điền URL + anon/publishable key từ
      Supabase Dashboard → Project Settings → API.
      Để trống ⇒ bỏ qua Supabase.
   2) API Express cũ: DEFAULT_API_BASE
      - Local:  http://localhost:4000
      - Render: https://mandarin-learning-api.onrender.com
   3) Fallback cuối: data.js local (chạy offline).

   ⚠️ Anon key là key công khai (bảo mật do RLS lo),
   nhưng vẫn KHÔNG dùng service_role key ở đây.
   ============================================ */

const SUPABASE_URL = 'https://jfgaftmbacspcppfngsj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_tb2k3Z65Nr2GDb6gB3R7kw_9UeaixF6';

const DEFAULT_API_BASE = 'https://mandarin-learning-api.onrender.com';

const API_BASE = (function () {
  const u = new URL(location.href);
  const q = u.searchParams.get('api');
  if (q) return q.replace(/\/$/, '');
  return (window.API_BASE || DEFAULT_API_BASE).replace(/\/$/, '');
})();

window.API_BASE = API_BASE;
