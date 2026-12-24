// Ghi chú bị xoá trên Pancake thì web thôi đếm (plan 2026-12-17-ghi-chu-trong-ngay mục 11). Pancake vẫn trả ghi chú đó, kèm giờ xoá (removed_at);
// web giữ nguyên dòng đã lưu, chỉ ghi giờ xoá vào cột removed_at. Câu nào đếm hoặc liệt kê ghi chú cũng phải thêm điều kiện dưới đây.

/** Điều kiện "còn trên Pancake"; `t` là tên tắt của bảng customer_notes trong câu ('n.' hoặc bỏ trống). */
export const NOTE_LIVE = (t = '') => `${t}removed_at IS NULL`;

const ready = new WeakSet<object>();
/** Cột removed_at (drizzle/0064): máy PC không tự chạy migration nên thêm lúc web khởi động (pc/server.ts) và trước khi đồng bộ. Thêm cột không đọc lại bảng. */
export async function ensureNoteRemovedAt(db: D1Database) {
  if (ready.has(db)) return;
  const cols = await db.prepare('PRAGMA table_info(customer_notes)').all<{ name: string }>();
  if (!cols.results.some((c) => c.name === 'removed_at')) {
    try { await db.prepare('ALTER TABLE customer_notes ADD COLUMN removed_at TEXT').run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
  ready.add(db);
}
