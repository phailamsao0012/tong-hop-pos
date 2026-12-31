// Bộ lọc Bao gồm / Loại trừ của Tổng quan (31/12/2026): một lượt mở trang có hàng chục câu đọc đơn gốc, câu nào cũng xét lại bộ lọc
// (hãng vận chuyển phải mở JSON gốc, sản phẩm phải dò tên món) nên tháng nhiều đơn chờ tới cả phút. Ở đây xét bộ lọc đúng một lần cho kỳ
// đang xem và kỳ so sánh, rồi các câu sau chỉ đọc các đơn đã khớp. Mọi câu của lensOrders và packedBySeller đều lấy đơn theo ngày tạo
// trong hai kỳ này, cùng POS, bộ phận, team và người, nên số không đổi (tests/loc-ids.test.ts so hai đường).
import { partnersOf } from '@/lib/reports/van-don-sent';
import { carrierKeyLike, locSql } from '@/lib/shared/loc-filter';
import { comparePeriod, vnRangeUtc } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import type { MktLens } from '@/lib/shared/scope-filter';
import { countedFilter, khoaPhamVi, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';

type Options = { posIds: string[]; start: string; end: string; employeeIds?: string[]; team?: Team; unit?: HrUnit | null;
  compare?: 'none' | 'previous' | 'year' | { start: string; end: string } };

const GIU_MS = 60_000, TOI_DA_KY_TU = 400_000;
const nho = new WeakMap<D1Database, Map<string, { at: number; ids: Promise<string> }>>();

/** Lớp lọc tương đương nhưng nhanh: thay điều kiện bộ lọc bằng danh sách đơn đã khớp. Danh sách quá dài thì giữ lớp lọc cũ. */
export async function thuHepLens(db: D1Database, lens: MktLens, o: Options): Promise<MktLens> {
  if (!lens.loc?.length) return lens;
  const posIds = o.posIds.length ? o.posIds : POS.map((p) => p.id), employeeIds = o.employeeIds ?? [], compare = o.compare ?? 'none';
  const truoc = compare === 'none' ? null : typeof compare === 'string' ? comparePeriod(o.start, o.end, compare) : compare;
  const ky = [{ start: o.start, end: o.end }, ...(truoc ? [truoc] : [])];
  const loc = teamFilter('o.seller_id', o.team ?? 'all', true, o.unit ?? null) + countedFilter('o.seller_id');
  const key = JSON.stringify([posIds, employeeIds, ky, loc, lens.sql, lens.rawSql, khoaPhamVi()]);
  let so = nho.get(db);
  if (!so) { so = new Map(); nho.set(db, so); }
  const now = Date.now();
  for (const [k, v] of so) if (now - v.at > GIU_MS) so.delete(k);
  let hit = so.get(key);
  if (!hit) {
    hit = { at: now, ids: timDon(db, lens, posIds, employeeIds, ky, loc) };
    so.set(key, hit);
    hit.ids.catch(() => so.delete(key));
  }
  const ids = await hit.ids;
  return ids.length > TOI_DA_KY_TU ? lens : { ...lens, rawSql: ` AND raw_pos_orders.rowid IN (SELECT value FROM json_each('[${ids}]'))` };
}

async function timDon(db: D1Database, lens: MktLens, posIds: string[], employeeIds: string[], ky: { start: string; end: string }[], loc: string): Promise<string> {
  const rules = lens.loc!, hang = rules.filter((r) => r.f === 'carrier');
  // Điều kiện có sẵn trước bộ lọc (nếu có) + mọi luật trừ hãng; hãng xét sau bằng sổ nhớ tên hãng, khỏi mở lại JSON.
  const nen = (lens.rawNen ?? '') + locSql(rules.filter((r) => r.f !== 'carrier'), 'raw_pos_orders');
  const cau = (r: { start: string; end: string }) => {
    const { startUtc, endUtc } = vnRangeUtc(r.start, r.end);
    return db.prepare(`SELECT o.r, o.id, o.fetched_at FROM (SELECT rowid AS r, * FROM raw_pos_orders WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND created_at>=? AND created_at<?${lens.sql}${nen}) o
      WHERE 1=1${loc}${employeeIds.length ? ` AND o.seller_id IN (${employeeIds.map(() => '?').join(',')})` : ''}`).bind(...posIds, startUtc, endUtc, ...employeeIds);
  };
  let rows = (await db.batch(ky.map(cau))).flatMap((x) => x.results as { r: number; id: string; fetched_at: string | null }[]);
  if (hang.length) {
    const ten = await partnersOf(db, rows);
    rows = rows.filter((x) => { const k = carrierKeyLike(ten.get(x.id) ?? ''); return hang.every((r) => r.v.includes(k) === (r.m === 'in')); });
  }
  return [...new Set(rows.map((x) => Number(x.r)))].join(',');
}
