// Ghi chú bị xoá trên Pancake thì web thôi đếm (plan 2026-12-17-ghi-chu-trong-ngay mục 11). Pancake vẫn trả ghi chú đó, kèm giờ xoá (removed_at);
// web giữ nguyên dòng đã lưu, chỉ ghi giờ xoá vào cột removed_at. Câu nào đếm hoặc liệt kê ghi chú cũng phải thêm điều kiện dưới đây.

/** Điều kiện "còn trên Pancake"; `t` là tên tắt của bảng customer_notes trong câu ('n.' hoặc bỏ trống). */
export const NOTE_LIVE = (t = '') => `${t}removed_at IS NULL`;

const ready = new WeakSet<object>();
/** Cột removed_at (drizzle/0064): máy PC không tự chạy migration nên thêm lúc web khởi động (pc/server.ts) và trước khi đồng bộ. Thêm cột không đọc lại bảng.
 *  Database đang bận (bản chạy thử, bản sao lưu giữ khoá ghi) thì thử lại khoảng một phút, mỗi lần chờ khoá đã mất 10 giây: thiếu cột này web không khởi động được. */
export async function ensureNoteRemovedAt(db: D1Database, choMs = 3000, soLan = 5) {
  if (ready.has(db)) return;
  const coCot = async () => (await db.prepare('PRAGMA table_info(customer_notes)').all<{ name: string }>()).results.some((c) => c.name === 'removed_at');
  for (let lan = 1; !(await coCot()); lan++) {
    try { await db.prepare('ALTER TABLE customer_notes ADD COLUMN removed_at TEXT').run(); break; } catch (e) {
      if (/duplicate column/i.test(String(e))) break;
      if (lan >= soLan || !/locked|busy/i.test(String(e))) throw e;
      console.warn(`chưa thêm được cột removed_at vì database đang bận, thử lại (${lan}/${soLan - 1})`);
      await new Promise((r) => setTimeout(r, choMs));
    }
  }
  ready.add(db);
}
