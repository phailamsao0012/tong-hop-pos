// Khối "Dự đoán & khuyến nghị" tính MỘT LẦN ban đêm (anh Vũ 07/12/2026 8h18: "hoặc là bỏ, hoặc là cho tính 1 lần vào ban đêm, chứ không được
// chạy ban ngày"; Đầu não chọn giữ khối, tính đêm). Trước đó mỗi lần mở trang advisorReport quét 28 ngày đơn gốc, làm Điều hành chậm 16–28 giây.
// - Đêm (04h30–06h VN, sau đối chiếu sổ đêm 04h20): tính advisorReport cho kỳ cố định Hôm qua, mỗi phạm vi (tất cả POS, từng POS) × kiểu khối
//   đang hiện trên web (Điều hành, Tổng quan Sale, Tổng quan CSKH, Marketing, Vận đơn), lưu nguyên kết quả vào bảng advisor_dem (ghi đè).
//   Công thức bên trong giữ nguyên (cùng hàm advisorReport); chỉ đổi lúc tính và kỳ.
// - Ngày: /api/reports/advisor chỉ ĐỌC một dòng bảng này (readAdvisorDem), không chạy câu nào trên bảng đơn. Không có bản cho phạm vi đang xem
//   thì trả lý do để khối hiện một dòng, không tính sống.
// Bảng tạo lúc chạy (PC không chạy migration), không thuộc bảng sao lưu: mất thì đêm sau tính lại.
import { VN_OFFSET_HOURS, addDays } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { TREND_DEPTS, type TrendDept } from '@/lib/reports/trend-period';
import type { Team } from '@/lib/teams/team';

/** Giờ VN chạy: sau đối chiếu sổ đêm (04h20), xong trước giờ sếp mở máy. Lỡ cửa sổ thì ngày đó hiện bản đêm trước kèm ngày tính. */
export const ADVISOR_DEM_FROM = '04:30';
export const ADVISOR_DEM_TO = '06:00';
/** Mỗi lượt hẹn giờ tính tối đa chừng này rồi nhường, lượt sau làm tiếp. */
export const ADVISOR_DEM_BUDGET_MS = 8000;

export type AdvisorShape = { team: Team; depts: TrendDept[] };
/** Kiểu khối đang hiện (app/advisor-panel.tsx): Điều hành (team tất cả, đủ 4 bộ phận), Tổng quan Sale, Tổng quan CSKH, Marketing, Vận đơn. */
export const ADVISOR_SHAPES: AdvisorShape[] = [
  { team: 'all', depts: ['sale', 'cskh', 'mkt', 'vandon'] },
  { team: 'sale', depts: ['sale'] },
  { team: 'cskh', depts: ['cskh'] },
  { team: 'all', depts: ['mkt'] },
  { team: 'all', depts: ['vandon'] },
];
/** Phạm vi POS tính sẵn: tất cả POS, và từng POS đơn lẻ. */
export const advisorPosSets = (): string[][] => [POS.map((p) => p.id), ...POS.map((p) => [p.id])];

/** Khoá một bản: POS (đủ mọi POS ghi 'all'), team, bộ phận theo thứ tự TREND_DEPTS. Không có POS nào, POS lẻ không có thật hay nhiều POS
 *  nhưng không đủ thì không có khoá (không có bản tính sẵn). */
export function advisorDemKey(posIds: string[], team: string, depts: readonly string[]): string | null {
  const ids = [...new Set(posIds)];
  const all: string[] = POS.map((p) => p.id);
  const pos = ids.length === all.length && all.every((id) => ids.includes(id)) ? 'all' : ids.length === 1 && all.includes(ids[0]) ? ids[0] : null;
  if (!pos || !depts.length) return null;
  return JSON.stringify([pos, team, TREND_DEPTS.filter((d) => depts.includes(d))]);
}

const schemas = new WeakSet<D1Database>();
export async function ensureAdvisorDemSchema(db: D1Database) {
  if (schemas.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS advisor_dem (key TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, built_at TEXT NOT NULL, body TEXT NOT NULL) WITHOUT ROWID').run();
  schemas.add(db);
}

const vnClock = (now: Date) => new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString();

/** Tính và lưu một bản (kỳ Hôm qua so với ngày VN của `now`). Trả số dòng ghi. */
export async function buildAdvisorDem(db: D1Database, posIds: string[], shape: AdvisorShape, now = new Date()) {
  const key = advisorDemKey(posIds, shape.team, shape.depts);
  if (!key) return 0;
  const { advisorReport } = await import('@/lib/bot/advisor');
  const day = addDays(vnClock(now).slice(0, 10), -1);
  const body = await advisorReport(db, { start: day, end: day, preset: 'yesterday', posIds, team: shape.team, unit: null }, shape.depts);
  await ensureAdvisorDemSchema(db);
  const r = await db.prepare('INSERT INTO advisor_dem (key,day,built_at,body) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET day=excluded.day,built_at=excluded.built_at,body=excluded.body')
    .bind(key, day, new Date().toISOString(), JSON.stringify(body)).run();
  return Number(r.meta?.rows_written ?? 1);
}

/** Việc đêm trong bộ hẹn giờ: trong 04h30–06h VN, tính dần các bản chưa có cho hôm qua, mỗi lượt tối đa budgetMs. Trả số dòng ghi. */
export async function advisorDemNightly(db: D1Database, now = new Date(), budgetMs = ADVISOR_DEM_BUDGET_MS) {
  const hm = vnClock(now).slice(11, 16);
  if (hm < ADVISOR_DEM_FROM || hm >= ADVISOR_DEM_TO) return 0;
  await ensureAdvisorDemSchema(db);
  const day = addDays(vnClock(now).slice(0, 10), -1);
  const done = new Set((await db.prepare('SELECT key FROM advisor_dem WHERE day=?').bind(day).all<{ key: string }>()).results.map((r) => r.key));
  const started = Date.now();
  let writes = 0;
  for (const posIds of advisorPosSets()) for (const shape of ADVISOR_SHAPES) {
    if (Date.now() - started > budgetMs) return writes;
    const key = advisorDemKey(posIds, shape.team, shape.depts);
    if (!key || done.has(key)) continue;
    try { writes += await buildAdvisorDem(db, posIds, shape, now); }
    catch (error) { console.error('advisor đêm lỗi', key, error); }
  }
  return writes;
}

export type AdvisorDemRow = { day: string; builtAt: string; body: unknown };
/** Đọc bản lưu (ban ngày): một câu trên bảng advisor_dem. Chưa có bảng / chưa có bản thì null. */
export async function readAdvisorDem(db: D1Database, key: string): Promise<AdvisorDemRow | null> {
  try {
    const r = await db.prepare('SELECT day, built_at, body FROM advisor_dem WHERE key=?').bind(key).first<{ day: string; built_at: string; body: string }>();
    return r ? { day: r.day, builtAt: r.built_at, body: JSON.parse(r.body) } : null;
  } catch { return null; }
}
