// Trang Sản phẩm (kế hoạch quản trị, giai đoạn 4b · 26/09/2026): sản phẩm bán chạy, so kỳ trước, hoàn theo sản phẩm, xu hướng theo ngày.
// Phạm vi: dòng sản phẩm (không tính quà tặng) của đơn chốt trong kỳ (từ Chờ xác nhận trở đi, theo ngày tạo đơn, không tính hủy / xóa).
// Tiền hàng = (giá bán lẻ − giảm từng sản phẩm) × số lượng, trước giảm giá cả đơn, nên cộng lại có thể lớn hơn doanh thu đơn.
import { env } from 'cloudflare:workers';
import { groupsOf } from '@/lib/reports/product-groups';
import { compareWindow, comparePeriod, vnRangeUtc } from '@/lib/shared/report-time';
import { sanPhamNhanh, sanPhamRaw, sanPhamSeriesNhanh, sanPhamSeriesRaw } from '@/lib/reports/san-pham-ngay';

// Sổ đêm (06/12/2026): ngày đã qua đọc sổ san_pham_ngay, hôm nay / ngày chưa có sổ đọc đơn gốc; số giống hệt câu cũ (lib/reports/san-pham-ngay.ts).
// soDem=false: đọc đơn gốc hết (đối chiếu, test); now: giờ tính (test).
async function aggregate(db: D1Database, posIds: string[], start: string, end: string, cutoffUtc: string | null, soDem: boolean, now: number) {
  if (!soDem) {
    const { startUtc, endUtc } = cutoffUtc ? { startUtc: vnRangeUtc(start, end).startUtc, endUtc: cutoffUtc } : vnRangeUtc(start, end);
    return sanPhamRaw(db, posIds, startUtc, endUtc);
  }
  return sanPhamNhanh(db, { posIds, start, end, cutoffUtc, now });
}

export type ProductsReport = Awaited<ReturnType<typeof productsReport>>;

export async function productsReport(opts: { posIds: string[]; start: string; end: string }, o: { soDem?: boolean; now?: number; db?: D1Database } = {}) {
  const db = o.db ?? env.DB;
  const soDem = o.soDem ?? true;
  const now = o.now ?? Date.now();
  // Kỳ trước cắt ở cùng giờ hiện tại khi kỳ đang xem kết thúc hôm nay.
  const prev = compareWindow(opts.end, comparePeriod(opts.start, opts.end, 'previous'), now);
  const [cur, before] = await Promise.all([aggregate(db, opts.posIds, opts.start, opts.end, null, soDem, now), aggregate(db, opts.posIds, prev.start, prev.end, prev.cutoff ? prev.endUtc : null, soDem, now)]);
  const prevMap = new Map(before.map((r) => [r.name, r]));
  const rows = cur.map((r) => {
    const p = prevMap.get(r.name);
    return {
      name: r.name, group: groupsOf(null, [r.name], 'main', 'product')[0], orders: Number(r.orders), qty: Number(r.qty), revenue: Number(r.revenue),
      returnedQty: Number(r.ret_qty ?? 0), returnRate: Number(r.qty) ? Number(r.ret_qty ?? 0) / Number(r.qty) * 100 : null,
      prevRevenue: p ? Number(p.revenue) : 0, prevQty: p ? Number(p.qty) : 0,
    };
  }).sort((a, b) => b.revenue - a.revenue);
  // Xu hướng theo ngày cho 8 sản phẩm doanh thu cao nhất.
  const top = rows.slice(0, 8).map((r) => r.name);
  const series = !top.length ? [] : soDem
    ? await sanPhamSeriesNhanh(db, { posIds: opts.posIds, start: opts.start, end: opts.end, names: top, now })
    : await sanPhamSeriesRaw(db, opts.posIds, vnRangeUtc(opts.start, opts.end).startUtc, vnRangeUtc(opts.start, opts.end).endUtc, top);
  const groups = new Map<string, { revenue: number; qty: number; prevRevenue: number }>();
  for (const r of rows) { const g = groups.get(r.group) ?? { revenue: 0, qty: 0, prevRevenue: 0 }; g.revenue += r.revenue; g.qty += r.qty; g.prevRevenue += r.prevRevenue; groups.set(r.group, g); }
  const sum = (k: 'revenue' | 'qty' | 'returnedQty' | 'prevRevenue') => rows.reduce((t, r) => t + r[k], 0);
  // Kỳ trước tính trọn (kể cả sản phẩm kỳ này không bán), để % tăng giảm không bị thổi phồng.
  const prevTotal = before.reduce((t, r) => t + Number(r.revenue), 0);
  for (const r of before) { if (cur.some((c) => c.name === r.name)) continue; const g = groupsOf(null, [r.name], 'main', 'product')[0]; const x = groups.get(g) ?? { revenue: 0, qty: 0, prevRevenue: 0 }; x.prevRevenue += Number(r.revenue); groups.set(g, x); }
  return {
    period: { start: opts.start, end: opts.end }, prevPeriod: prev,
    total: { products: rows.length, qty: sum('qty'), revenue: sum('revenue'), returnedQty: sum('returnedQty'), prevRevenue: prevTotal,
      returnRate: sum('qty') ? sum('returnedQty') / sum('qty') * 100 : null },
    groups: [...groups.entries()].map(([label, g]) => ({ label, ...g })).sort((a, b) => b.revenue - a.revenue),
    rows: rows.slice(0, 300),
    series: top.map((name) => ({ name, points: series.filter((s) => s.name === name).map((s) => ({ day: s.day, revenue: Number(s.revenue), qty: Number(s.qty) })) })),
    definitions: {
      scope: 'Dòng sản phẩm của đơn chốt trong kỳ (từ Chờ xác nhận trở đi, theo ngày tạo đơn, không tính hủy / xóa), bỏ quà tặng. Gộp theo tên sản phẩm trên đơn.',
      revenue: 'Tiền hàng = (giá bán lẻ − giảm từng sản phẩm) × số lượng, trước giảm giá cả đơn, nên tổng có thể lớn hơn doanh thu đơn chốt.',
      returned: 'Hoàn = số lượng của đơn đang ở trạng thái hoàn, cộng số lượng trả lại một phần của đơn khác; tỷ lệ hoàn = SL hoàn ÷ SL bán.',
      group: 'Nhóm theo tên sản phẩm: Kháng sinh = BIO NANO SHIELD, GENTADOX, OXY + BỔ HUYẾT (kể cả thẻ BIO NANO); Combo = BIO NANO CLEAN, GODKILL, SK + GK (mua lẻ hay combo đều tính); còn lại là Khác.',
    },
  };
}
