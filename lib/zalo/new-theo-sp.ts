// Việc 10 (plan 14 việc, anh chọn cách a 09/12/2026): TL chốt theo sản phẩm ở ảnh Zalo Marketing.
// - Số new từng sản phẩm = số new của marketer, xếp theo sản phẩm marketer đó chạy trong ngày (cột Sản phẩm trên sheet CPQC,
//   lưu ở ad_costs.campaign). Marketer chạy nhiều sản phẩm trong ngày: chia số new theo tỉ lệ chi phí (ước tính).
// - Sheet trong ngày chưa về (sheet thường đủ 9h–9h45 sáng hôm sau): dùng sản phẩm marketer đó chạy ở ngày gần nhất có chi phí,
//   tối đa 7 ngày trước (Đầu não 09/12/2026, vẫn là cách a); dòng đó ghi dấu * trên ảnh.
// - Không có dòng sheet cả 7 ngày, hoặc tên sản phẩm trên sheet không khớp bảng tên chung → "Chưa rõ sản phẩm".
// - So tên sheet không phân biệt hoa thường, dấu, khoảng trắng; thêm tên gọi riêng của sheet ở SHEET_ALIAS.
// - Đơn chốt theo bảng tên chung (món đã bán trên đơn New): đơn nhiều món tính vào từng món, như bảng sản phẩm trang Marketing.
// Phần này thuần (không đụng cloudflare:workers) để test được; câu đọc ở lib/zalo/boss-data.ts.
import { SP_BY_KH, SP_HANG_BAN, spKhOfLoose } from '@/lib/shared/san-pham-chung';

export const SP_CHUA_RO = '?';
export const SP_CHUA_RO_TEN = 'Chưa rõ sản phẩm';
/** Một dòng ảnh: leads là số ước tính (có thể lẻ khi chia theo chi phí), ảnh làm tròn lúc vẽ.
 *  prior: phần số new xếp theo sản phẩm của ngày gần nhất có chi phí (sheet hôm nay chưa về). */
export type SpNewRow = { kh: string; ten: string; cost: number; leads: number; closed: number; prior?: number };
export type SpCostRow = { marketerId: string; product: string | null; cost: number };
export type SpPriorRow = SpCostRow & { day: string };
export const SP_PRIOR_DAYS = 7;
/** Tên gọi riêng trên sheet CPQC (Đầu não 09/12/2026); chỉ xét khi luật tên chung không khớp. */
export const SHEET_ALIAS: readonly (readonly [string, readonly string[]])[] = [['GKL', ['%godkill%']]];

const HANG_BAN = new Set(SP_HANG_BAN.map((s) => s.kh));
/** Tên sản phẩm trên sheet → ký hiệu tên chung (chỉ hàng bán); không khớp thì Chưa rõ. */
export const sheetKh = (product: string | null | undefined) => {
  const kh = product?.trim() ? spKhOfLoose(product, SHEET_ALIAS) : null;
  return kh && HANG_BAN.has(kh) ? kh : SP_CHUA_RO;
};

/** Chia số new từng marketer theo sản phẩm chạy trong ngày. Trả số new + chi phí theo ký hiệu. */
/** prior: dòng sheet các ngày trước (tối đa SP_PRIOR_DAYS), chỉ dùng xếp số new của marketer chưa có dòng hôm nay; không cộng vào chi phí. */
export function leadsBySp(people: readonly { marketerId: string; leads: number }[], costs: readonly SpCostRow[], prior: readonly SpPriorRow[] = []) {
  const out = new Map<string, { leads: number; cost: number; prior: number }>();
  const at = (kh: string) => { let x = out.get(kh); if (!x) out.set(kh, x = { leads: 0, cost: 0, prior: 0 }); return x; };
  const addMix = (mix: Map<string, Map<string, number>>, c: SpCostRow) => {
    const kh = sheetKh(c.product), cost = Math.max(0, Number(c.cost) || 0);
    const m = mix.get(c.marketerId) ?? new Map<string, number>();
    m.set(kh, (m.get(kh) ?? 0) + cost);
    mix.set(c.marketerId, m);
    return { kh, cost };
  };
  const mix = new Map<string, Map<string, number>>();
  for (const c of costs) { const x = addMix(mix, c); at(x.kh).cost += x.cost; }
  // Ngày gần nhất có chi phí của từng marketer.
  const lastDay = new Map<string, string>();
  for (const r of prior) if (r.day > (lastDay.get(r.marketerId) ?? '')) lastDay.set(r.marketerId, r.day);
  const priorMix = new Map<string, Map<string, number>>();
  for (const r of prior) if (r.day === lastDay.get(r.marketerId)) addMix(priorMix, r);
  for (const p of people) {
    if (!(p.leads > 0)) continue;
    const today = mix.get(p.marketerId), m = today?.size ? today : priorMix.get(p.marketerId);
    if (!m?.size) { at(SP_CHUA_RO).leads += p.leads; continue; }
    const total = [...m.values()].reduce((a, v) => a + v, 0);
    // Có dòng sheet mà chi phí đều 0: chia đều các sản phẩm đã ghi.
    for (const [kh, cost] of m) {
      const n = p.leads * (total > 0 ? cost / total : 1 / m.size), x = at(kh);
      x.leads += n;
      if (m !== today) x.prior += n;
    }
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
export function spNewRows(leads: Map<string, { leads: number; cost: number; prior?: number }>, closed: Map<string, number>): SpNewRow[] {
  const keys = new Set([...leads.keys(), ...closed.keys()]);
  const rows = [...keys].map((kh) => ({ kh, ten: kh === SP_CHUA_RO ? SP_CHUA_RO_TEN : SP_BY_KH[kh]?.ten ?? kh, cost: leads.get(kh)?.cost ?? 0, leads: leads.get(kh)?.leads ?? 0, closed: closed.get(kh) ?? 0,
    ...(leads.get(kh)?.prior ? { prior: leads.get(kh)!.prior } : {}) }))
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
  for (const r of rest) { other.cost += r.cost; other.leads += r.leads; other.closed += r.closed; if (r.prior) other.prior = (other.prior ?? 0) + r.prior; }
  return [...known.slice(0, keep), other, ...(unknown ? [unknown] : [])];
}
