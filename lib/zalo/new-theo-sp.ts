// Việc 10 (plan 14 việc, anh chọn cách a 09/12/2026): TL chốt theo sản phẩm ở ảnh Zalo Marketing.
// - Số new từng sản phẩm = số new của marketer, xếp theo sản phẩm marketer đó chạy trong ngày (cột Sản phẩm trên sheet CPQC,
//   lưu ở ad_costs.campaign). Marketer chạy nhiều sản phẩm trong ngày: chia số new theo tỉ lệ chi phí (ước tính).
// - Marketer không có dòng sheet trong ngày, hoặc tên sản phẩm trên sheet không khớp bảng tên chung → "Chưa rõ sản phẩm".
// - Đơn chốt theo bảng tên chung (món đã bán trên đơn New): đơn nhiều món tính vào từng món, như bảng sản phẩm trang Marketing.
// Phần này thuần (không đụng cloudflare:workers) để test được; câu đọc ở lib/zalo/boss-data.ts.
import { SP_BY_KH, SP_HANG_BAN, spKhOf } from '@/lib/shared/san-pham-chung';

export const SP_CHUA_RO = '?';
export const SP_CHUA_RO_TEN = 'Chưa rõ sản phẩm';
/** Một dòng ảnh: leads là số ước tính (có thể lẻ khi chia theo chi phí), ảnh làm tròn lúc vẽ. */
export type SpNewRow = { kh: string; ten: string; cost: number; leads: number; closed: number };
export type SpCostRow = { marketerId: string; product: string | null; cost: number };

const HANG_BAN = new Set(SP_HANG_BAN.map((s) => s.kh));
/** Tên sản phẩm trên sheet → ký hiệu tên chung (chỉ hàng bán); không khớp thì Chưa rõ. */
export const sheetKh = (product: string | null | undefined) => {
  const kh = product?.trim() ? spKhOf(product) : null;
  return kh && HANG_BAN.has(kh) ? kh : SP_CHUA_RO;
};

/** Chia số new từng marketer theo sản phẩm chạy trong ngày. Trả số new + chi phí theo ký hiệu. */
export function leadsBySp(people: readonly { marketerId: string; leads: number }[], costs: readonly SpCostRow[]) {
  const out = new Map<string, { leads: number; cost: number }>();
  const at = (kh: string) => { let x = out.get(kh); if (!x) out.set(kh, x = { leads: 0, cost: 0 }); return x; };
  const mix = new Map<string, Map<string, number>>();
  for (const c of costs) {
    const kh = sheetKh(c.product), cost = Math.max(0, Number(c.cost) || 0);
    at(kh).cost += cost;
    const m = mix.get(c.marketerId) ?? new Map<string, number>();
    m.set(kh, (m.get(kh) ?? 0) + cost);
    mix.set(c.marketerId, m);
  }
  for (const p of people) {
    if (!(p.leads > 0)) continue;
    const m = mix.get(p.marketerId);
    if (!m?.size) { at(SP_CHUA_RO).leads += p.leads; continue; }
    const total = [...m.values()].reduce((a, v) => a + v, 0);
    // Có dòng sheet mà chi phí đều 0: chia đều các sản phẩm đã ghi.
    for (const [kh, cost] of m) at(kh).leads += p.leads * (total > 0 ? cost / total : 1 / m.size);
  }
  return out;
}

/** Đơn chốt theo ký hiệu từ các cặp (đơn, ký hiệu món): mỗi đơn tính một lần cho mỗi món hàng bán; đơn không có món hàng bán nào → Chưa rõ. */
export function closedBySp(pairs: readonly { id: string; kh: string | null }[]) {
  const byOrder = new Map<string, Set<string>>();
  for (const p of pairs) {
    const s = byOrder.get(p.id) ?? new Set<string>();
    if (p.kh && HANG_BAN.has(p.kh)) s.add(p.kh);
    byOrder.set(p.id, s);
  }
  const out = new Map<string, number>();
  for (const s of byOrder.values()) for (const kh of s.size ? s : [SP_CHUA_RO]) out.set(kh, (out.get(kh) ?? 0) + 1);
  return out;
}

/** Ghép dòng ảnh: sản phẩm có số new hoặc đơn chốt, nhiều số new trước; Chưa rõ luôn ở cuối. */
export function spNewRows(leads: Map<string, { leads: number; cost: number }>, closed: Map<string, number>): SpNewRow[] {
  const keys = new Set([...leads.keys(), ...closed.keys()]);
  const rows = [...keys].map((kh) => ({ kh, ten: kh === SP_CHUA_RO ? SP_CHUA_RO_TEN : SP_BY_KH[kh]?.ten ?? kh, cost: leads.get(kh)?.cost ?? 0, leads: leads.get(kh)?.leads ?? 0, closed: closed.get(kh) ?? 0 }))
    .filter((r) => r.leads > 0 || r.closed > 0);
  const known = rows.filter((r) => r.kh !== SP_CHUA_RO).sort((a, b) => b.leads - a.leads || b.closed - a.closed || a.kh.localeCompare(b.kh));
  return [...known, ...rows.filter((r) => r.kh === SP_CHUA_RO)];
}

/** Ảnh chỉ có chỗ cho maxRows dòng: giữ các sản phẩm nhiều số nhất, phần còn lại gộp vào dòng "Sản phẩm khác"; Chưa rõ giữ riêng ở cuối. */
export function spRowsFit(rows: readonly SpNewRow[], maxRows: number): SpNewRow[] {
  if (rows.length <= maxRows) return [...rows];
  const unknown = rows.find((r) => r.kh === SP_CHUA_RO), known = rows.filter((r) => r !== unknown);
  const keep = maxRows - (unknown ? 2 : 1), rest = known.slice(keep);
  const other: SpNewRow = { kh: '', ten: `${rest.length} sản phẩm khác`, cost: 0, leads: 0, closed: 0 };
  for (const r of rest) { other.cost += r.cost; other.leads += r.leads; other.closed += r.closed; }
  return [...known.slice(0, keep), other, ...(unknown ? [unknown] : [])];
}
