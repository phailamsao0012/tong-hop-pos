// Đối chiếu đêm của sổ (plan sổ đêm bản 2, anh Vũ ok 06/12/2026): mỗi đêm đếm lại đơn chốt và doanh thu THẲNG từ đơn gốc theo
// (POS, ngày tạo đơn) rồi so với bảng tổng hợp stats_daily. Trang Tổng quan / Điều hành chỉ đọc kết quả này (một dòng app_settings),
// thay cho câu đếm lại đơn gốc mỗi lần mở trang. Không sửa số, không gửi tin ra ngoài.
import { CLOSED, NET, dayExpr, revenueDate, revenueStatsReady } from '@/lib/reports/stats';
import { VN_OFFSET_HOURS, addDays, vnDayStartUtc } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { buildKhachKy, checkKhachKy, turnOffKhachKy, type KhachKyCheck } from '@/lib/reports/khach-ky';

export const DOI_CHIEU_KEY = 'so_dem_doi_chieu';
/** Số ngày đã qua được đối chiếu mỗi đêm (đủ tháng này và cuối tháng trước). */
export const DOI_CHIEU_DAYS = 35;
/** Giờ VN sớm nhất chạy: cửa sổ sổ đêm 04h15–06h (plan bản 2), sau sao lưu 02h30–04h15 và hồ sơ 03h15. */
const FROM_HOUR = '04:20';
/** Hết cửa sổ: lỡ đêm nay thì trang vẫn hiện kết quả đêm trước kèm giờ chạy, không chạy ban ngày. */
const TO_HOUR = '06:00';

type Sum = { orders: number; net: number };
export type DoiChieuLech = { posId: string; day: string; raw: Sum; stats: Sum };
export type DoiChieuDem = { at: string; from: string; to: string; ok: boolean; raw: Sum; stats: Sum; days: number; lech: DoiChieuLech[]; khach?: KhachKyCheck | null };

/** Lệch khi số đơn khác, hoặc doanh thu khác từ 1.000đ (cùng ngưỡng dòng đối chiếu cũ). */
const differs = (a: Sum, b: Sum) => a.orders !== b.orders || Math.abs(a.net - b.net) >= 1000;

/** Đếm lại đơn gốc và cộng bảng tổng hợp cho các ngày VN from..to, so từng (POS, ngày). */
export async function doiChieuSoDem(db: D1Database, from: string, to: string, at = new Date().toISOString()): Promise<DoiChieuDem> {
  const [raw, stats] = await db.batch([
    db.prepare(`SELECT pos_id, ${dayExpr(revenueDate())} AS day, COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders
      WHERE ${revenueDate()}>=? AND ${revenueDate()}<? AND ${CLOSED} GROUP BY 1,2`).bind(vnDayStartUtc(from), vnDayStartUtc(addDays(to, 1))),
    db.prepare('SELECT pos_id, day, SUM(closed_orders) AS orders, SUM(closed_net) AS net FROM stats_daily WHERE day>=? AND day<=? GROUP BY 1,2').bind(from, to),
  ]);
  const map = new Map<string, { posId: string; day: string; raw: Sum; stats: Sum }>();
  const cell = (r: Record<string, unknown>) => {
    const k = `${String(r.pos_id)}|${String(r.day)}`;
    if (!map.has(k)) map.set(k, { posId: String(r.pos_id), day: String(r.day), raw: { orders: 0, net: 0 }, stats: { orders: 0, net: 0 } });
    return map.get(k)!;
  };
  for (const r of raw.results as Record<string, unknown>[]) Object.assign(cell(r).raw, { orders: Number(r.orders ?? 0), net: Number(r.net ?? 0) });
  for (const r of stats.results as Record<string, unknown>[]) Object.assign(cell(r).stats, { orders: Number(r.orders ?? 0), net: Number(r.net ?? 0) });
  const all = [...map.values()];
  const total = (k: 'raw' | 'stats') => all.reduce((s, c) => ({ orders: s.orders + c[k].orders, net: s.net + c[k].net }), { orders: 0, net: 0 });
  const lech = all.filter((c) => differs(c.raw, c.stats)).sort((a, b) => a.day.localeCompare(b.day) || a.posId.localeCompare(b.posId));
  return { at, from, to, ok: lech.length === 0, raw: total('raw'), stats: total('stats'), days: new Set(all.map((c) => c.day)).size, lech: lech.slice(0, 20) };
}

/** Kết quả đêm gần nhất; chưa chạy lần nào thì null. */
export async function readDoiChieuDem(db: D1Database): Promise<DoiChieuDem | null> {
  try {
    const r = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DOI_CHIEU_KEY).first<{ value: string }>();
    return r?.value ? (JSON.parse(r.value) as DoiChieuDem) : null;
  } catch { return null; }
}

/** Một lần mỗi đêm sau 04:20 VN, khi bảng tổng hợp đã dựng theo ngày tạo đơn: đối chiếu DOI_CHIEU_DAYS ngày đã qua, ghi một dòng. */
export async function doiChieuSoDemNightly(db: D1Database, now = new Date()) {
  const vn = new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString();
  const today = vn.slice(0, 10);
  const hm = vn.slice(11, 16);
  if (hm < FROM_HOUR || hm >= TO_HOUR || !(await revenueStatsReady(db))) return 0;
  const last = await readDoiChieuDem(db);
  if (last && last.to === addDays(today, -1)) return 0;
  const result = await doiChieuSoDem(db, addDays(today, -DOI_CHIEU_DAYS), addDays(today, -1), now.toISOString());
  if (!result.ok) console.warn(`đối chiếu sổ đêm: lệch ${result.lech.length} ngày POS`);
  // Số khách kỳ đang chạy (cách C'): số từ tập so với đếm thẳng đơn gốc. Lệch trong 7 đêm đầu thì tắt hẳn đường này (Đầu não 06/12/2026).
  let writes = 0;
  const khach = await checkKhachKy(db, POS.map((p) => p.id), today);
  if (khach && !khach.ok) {
    console.warn(`đối chiếu số khách kỳ đang chạy: lệch ${khach.lech.length} ô`);
    if (!khach.off && khach.nights <= 7) {
      const reason = `Đối chiếu đêm ${today} lệch ${khach.lech.length} ô POS × phạm vi trong ${khach.nights} đêm đầu: tắt, đếm đơn gốc.`;
      writes += await turnOffKhachKy(db, reason);
      khach.off = reason;
    }
  }
  result.khach = khach;
  const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(DOI_CHIEU_KEY, JSON.stringify(result), now.toISOString()).run();
  writes += Number(r.meta?.rows_written ?? 1);
  // Dựng lại tập tuần này + tháng này cho ngày mới (đường đã tắt thì thôi).
  if (!khach?.off) writes += await buildKhachKy(db, now);
  return writes;
}
