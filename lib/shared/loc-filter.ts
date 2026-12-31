// Bộ lọc "Bao gồm / Loại trừ" giống Pancake (việc 3 trong plan 14 việc, anh Vũ duyệt 09/12/2026 16h19).
// Mỗi luật: một trường (sản phẩm, thẻ Pancake, marketer, nhân viên, trạng thái, hãng vận chuyển) + Bao gồm hoặc Loại trừ + danh sách giá trị.
// Nhiều luật thì đơn phải thoả TẤT CẢ (AND); trong một luật Bao gồm thì chỉ cần khớp một giá trị (OR), Loại trừ thì không khớp giá trị nào.
// Trên URL: ?loc=<JSON [{f,m,v}]>. Điều kiện SQL ghi thẳng giá trị (đã thoát dấu nháy, mã trạng thái chỉ nhận số) vì lớp lọc
// viết lại "FROM raw_pos_orders" thành bảng con (lensSql) không mang được bind.
// Sản phẩm theo tên chung (việc 13, lib/shared/san-pham-chung.ts): đơn có món bán (không phải quà) thuộc tên chung đã chọn.
import { SP_BY_KH, orderHasSpSql } from '@/lib/shared/san-pham-chung';
import { STATUS_NAMES, STATUS_ORDER } from '@/lib/pancake/order-status';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import { jsonDuoc, rawJsonOf } from '@/lib/pancake/raw-json';

export const LOC_FIELDS = ['product', 'tag', 'marketer', 'staff', 'status', 'carrier'] as const;
export type LocField = (typeof LOC_FIELDS)[number];
export type LocMode = 'in' | 'out';
export type LocRule = { f: LocField; m: LocMode; v: string[] };

export const LOC_FIELD_NAMES: Record<LocField, string> = {
  product: 'Sản phẩm', tag: 'Thẻ Pancake', marketer: 'Nguồn / marketer', staff: 'Nhân viên (người lên đơn hoặc người chăm)', status: 'Trạng thái', carrier: 'Hãng vận chuyển',
};
/** Tên ngắn cho nút tóm tắt (tên đủ ở ô chỉnh và chú thích khi rê chuột). */
export const locFieldShort = (f: LocField) => LOC_FIELD_NAMES[f].split(' (')[0];
export const LOC_MODE_NAMES: Record<LocMode, string> = { in: 'Bao gồm', out: 'Loại trừ' };
/** Giá trị "đơn không có marketer" (tự up, khách cũ...). */
export const NO_MARKETER = '__none';
export const CARRIERS: readonly CarrierKey[] = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];
export const LOC_MAX_VALUES = 60;
/** Kỳ dài nhất khi có bộ lọc: mọi số tính lại từ đơn gốc (giống lọc team MKT, lib/shared/scope-filter.ts). */
export const LOC_MAX_DAYS = 120;

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const list = (values: readonly string[]) => values.map(literal).join(',');

/** Đọc ?loc=. Sai cú pháp thì báo lỗi (để trang không lặng lẽ hiện số chưa lọc); trống → []. */
export function parseLoc(raw: string | null | undefined): LocRule[] | { error: string } {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { error: 'Bộ lọc bao gồm / loại trừ không đọc được.' }; }
  if (!Array.isArray(data) || data.length > LOC_FIELDS.length * 2) return { error: 'Bộ lọc bao gồm / loại trừ không hợp lệ.' };
  const rules: LocRule[] = [];
  for (const item of data) {
    const r = item as { f?: unknown; m?: unknown; v?: unknown };
    if (!LOC_FIELDS.includes(r.f as LocField) || (r.m !== 'in' && r.m !== 'out') || !Array.isArray(r.v)) return { error: 'Bộ lọc bao gồm / loại trừ không hợp lệ.' };
    const f = r.f as LocField;
    const v = [...new Set(r.v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x && x.length <= 120))];
    if (v.length > LOC_MAX_VALUES) return { error: `Mỗi bộ lọc chọn tối đa ${LOC_MAX_VALUES} giá trị.` };
    if (f === 'status' && v.some((x) => !/^\d{1,2}$/.test(x) || !(STATUS_ORDER as readonly number[]).includes(Number(x)))) return { error: 'Trạng thái đơn không hợp lệ.' };
    if (f === 'product' && v.some((x) => !SP_BY_KH[x])) return { error: 'Sản phẩm không hợp lệ.' };
    if (f === 'carrier' && v.some((x) => !(CARRIERS as readonly string[]).includes(x))) return { error: 'Hãng vận chuyển không hợp lệ.' };
    if (v.length) rules.push({ f, m: r.m, v });
  }
  return rules;
}

/** Biểu thức SQL chuẩn hoá tên hãng (cùng luật carrierKey ở lib/reports/van-don-carriers.ts). */
export function carrierKeySql(partner: string) {
  const p = `(' ' || LOWER(${partner}) || ' ')`;
  return `CASE WHEN ${p} LIKE '%viettel%' OR ${p} LIKE '% vtp %' THEN 'VTP'`
    + ` WHEN ${p} LIKE '%spx%' OR ${p} LIKE '%shopee%' THEN 'SPX'`
    + ` WHEN ${p} LIKE '%j&t%' OR ${p} LIKE '%j & t%' OR ${p} LIKE '% jt %' THEN 'J&T'`
    + ` WHEN ${p} LIKE '%ghn%' OR ${p} LIKE '%giao hàng nhanh%' OR ${p} LIKE '%giao hang nhanh%' THEN 'GHN'`
    + ` WHEN ${p} LIKE '%ghtk%' OR ${p} LIKE '%tiết kiệm%' OR ${p} LIKE '%tiet kiem%' THEN 'GHTK' ELSE 'Khác' END`;
}

/** Như carrierKeySql nhưng chạy trong máy chủ, cho tên hãng đã đọc sẵn: LOWER và LIKE của SQLite chỉ hạ chữ không dấu. */
export function carrierKeyLike(partner: string): CarrierKey {
  const p = ` ${partner.replace(/[A-Z]/g, (c) => c.toLowerCase())} `, co = (...x: string[]) => x.some((y) => p.includes(y));
  return co('viettel', ' vtp ') ? 'VTP' : co('spx', 'shopee') ? 'SPX' : co('j&t', 'j & t', ' jt ') ? 'J&T'
    : co('ghn', 'giao hàng nhanh', 'giao hang nhanh') ? 'GHN' : co('ghtk', 'tiết kiệm', 'tiet kiem') ? 'GHTK' : 'Khác';
}

/** Điều kiện "đơn khớp một trong các giá trị" của một trường (bí danh bảng đơn `a`). */
function matchSql(rule: LocRule, a: string): string {
  const v = rule.v;
  switch (rule.f) {
    case 'product': return orderHasSpSql(a, v);
    case 'tag': return `EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(${a}.tags_json) THEN ${a}.tags_json ELSE '[]' END) lg WHERE TRIM(COALESCE(json_extract(lg.value,'$.name'), lg.value)) IN (${list(v)}))`;
    case 'marketer': {
      const ids = v.filter((x) => x !== NO_MARKETER), none = v.includes(NO_MARKETER);
      const m = `NULLIF(TRIM(${a}.marketer_id),'')`;
      return `(${[ids.length ? `${m} IN (${list(ids)})` : '', none ? `${m} IS NULL` : ''].filter(Boolean).join(' OR ')})`;
    }
    // Nhân viên: người lên đơn (Sale) hoặc người chăm (CSKH) của đơn.
    case 'staff': return `(${a}.seller_id IN (${list(v)}) OR ${a}.care_id IN (${list(v)}))`;
    case 'status': return `${a}.status_code IN (${v.map(Number).join(',')})`;
    case 'carrier': {
      // JSON gốc ~10 KB một đơn: mỗi đơn chỉ mở một lần (hai bảng tạm), rồi mới so tên hãng.
      const j = jsonDuoc('j.x');
      return `(WITH j(x) AS MATERIALIZED (SELECT ${rawJsonOf(a)}), p(t) AS MATERIALIZED (SELECT COALESCE(json_extract(${j},'$.partner.partner_name'), json_extract(${j},'$.partner_name'), json_extract(${j},'$.partner.name'), '') FROM j) SELECT ${carrierKeySql('p.t')} FROM p) IN (${list(v)})`;
    }
  }
}

/** " AND …" cho mọi luật (trống nếu không có luật). Loại trừ: đơn không khớp giá trị nào (kể cả đơn thiếu dữ liệu trường đó). */
export function locSql(rules: readonly LocRule[], alias = 'o'): string {
  return rules.map((r) => r.m === 'in' ? ` AND COALESCE((${matchSql(r, alias)}),0)` : ` AND NOT COALESCE((${matchSql(r, alias)}),0)`).join('');
}

export const locKey = (rules: readonly LocRule[]) => rules.length ? JSON.stringify(rules) : '';

/** Giá trị hiện của một luật (tên nhóm, tên trạng thái...), names: mã → tên (nhân viên, marketer). */
export function locValueName(f: LocField, value: string, names: Record<string, string> = {}): string {
  if (f === 'product') return SP_BY_KH[value]?.ten ?? value;
  if (f === 'status') return STATUS_NAMES[Number(value)] ?? value;
  if (f === 'marketer' && value === NO_MARKETER) return 'Không có marketer';
  return names[value] ?? value;
}

export function locTooLong(start: string, end: string): boolean {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000 + 1 > LOC_MAX_DAYS;
}
