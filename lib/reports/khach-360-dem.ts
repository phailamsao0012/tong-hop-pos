// Khách hàng 360 tính MỘT LẦN ban đêm (Đầu não 07/12/2026, theo luật anh Vũ 7/12 "tính nặng không chạy ban ngày", cùng kiểu advisor_dem).
// Trước đó mỗi lần mở trang gộp ~255 nghìn dòng customer_stats theo SĐT 4 lần, 5–10 giây và chiếm luồng đọc làm trang khác chờ.
// - Đêm (04h30–06h VN, sau khối Dự đoán): tính customer360 cho mốc hôm nay (ngày VN lúc chạy), mỗi phạm vi: tất cả POS và từng POS,
//   lưu nguyên kết quả vào bảng khach360_dem (ghi đè). Số trong bản = số cũ tính lúc đó (cùng câu, gộp 2 lượt thay 4).
// - Ngày: /api/reports/customer360 chỉ ĐỌC một dòng bảng này. Chưa có bản / phạm vi không có bản thì trả lý do, không tính sống.
// Bảng tạo lúc chạy (PC không chạy migration), không thuộc bảng sao lưu: mất thì đêm sau tính lại.
import { VN_OFFSET_HOURS } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';

export const KHACH360_DEM_FROM = '04:30';
export const KHACH360_DEM_TO = '06:00';
/** Mỗi lượt hẹn giờ tính tối đa chừng này rồi nhường, lượt sau làm tiếp. */
export const KHACH360_DEM_BUDGET_MS = 8000;

/** Phạm vi tính sẵn: tất cả POS, và từng POS đơn lẻ. */
export const khach360PosSets = (): string[][] => [POS.map((p) => p.id), ...POS.map((p) => [p.id])];

/** Khoá một bản: 'all' (đủ mọi POS) hoặc mã một POS có thật; còn lại không có bản tính sẵn. */
export function khach360DemKey(posIds: string[]): string | null {
  const ids = [...new Set(posIds)];
  const all: string[] = POS.map((p) => p.id);
  if (ids.length === all.length && all.every((id) => ids.includes(id))) return 'all';
  return ids.length === 1 && all.includes(ids[0]) ? ids[0] : null;
}

const schemas = new WeakSet<D1Database>();
export async function ensureKhach360DemSchema(db: D1Database) {
  if (schemas.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS khach360_dem (key TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, built_at TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID').run();
  schemas.add(db);
}

const vnDay = (now: Date) => new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString().slice(0, 10);

/** Tính và lưu một bản cho ngày VN của `now`. Trả số dòng ghi. */
export async function buildKhach360Dem(db: D1Database, posIds: string[], now = new Date()) {
  const key = khach360DemKey(posIds);
  if (!key) return 0;
  const { customer360 } = await import('@/lib/reports/customer360');
  const day = vnDay(now);
  const body = await customer360(db, { posIds }, day);
  await ensureKhach360DemSchema(db);
  const r = await db.prepare('INSERT INTO khach360_dem (key,day,built_at,body) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET day=excluded.day,built_at=excluded.built_at,body=excluded.body')
    .bind(key, day, new Date().toISOString(), JSON.stringify(body)).run();
  return Number(r.meta?.rows_written ?? 1);
}

/** Việc đêm trong bộ hẹn giờ: trong 04h30–06h VN, tính dần các bản chưa có cho hôm nay, mỗi lượt tối đa budgetMs. Trả số dòng ghi. */
export async function khach360DemNightly(db: D1Database, now = new Date(), budgetMs = KHACH360_DEM_BUDGET_MS) {
  const hm = new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString().slice(11, 16);
  if (hm < KHACH360_DEM_FROM || hm >= KHACH360_DEM_TO) return 0;
  await ensureKhach360DemSchema(db);
  const done = new Set((await db.prepare('SELECT key FROM khach360_dem WHERE day=?').bind(vnDay(now)).all<{ key: string }>()).results.map((r) => r.key));
  const started = Date.now();
  let writes = 0;
  for (const posIds of khach360PosSets()) {
    if (Date.now() - started > budgetMs) return writes;
    const key = khach360DemKey(posIds);
    if (!key || done.has(key)) continue;
    try { writes += await buildKhach360Dem(db, posIds, now); }
    catch (error) { console.error('khách 360 đêm lỗi', key, error); }
  }
  return writes;
}

export type Khach360DemRow = { day: string; builtAt: string; body: unknown };
/** Đọc bản lưu (ban ngày): một câu trên bảng khach360_dem. Chưa có bảng / chưa có bản thì null. */
export async function readKhach360Dem(db: D1Database, key: string): Promise<Khach360DemRow | null> {
  try {
    const r = await db.prepare('SELECT day, built_at, body FROM khach360_dem WHERE key=?').bind(key).first<{ day: string; built_at: string; body: string }>();
    return r ? { day: r.day, builtAt: r.built_at, body: JSON.parse(r.body) } : null;
  } catch { return null; }
}
