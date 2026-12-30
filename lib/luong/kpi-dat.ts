// Số đạt KPI của từng người để xét lương cơ bản (anh Vũ 28/12/2026): lấy ĐÚNG số trang KPI đang hiện, không tính cách khác.
//   doanh số, số đơn chốt, tỉ lệ chốt: bảng Tổng quan theo người (overviewReport) trên MỌI POS, như trang KPI khi chọn đủ POS;
//   tỉ lệ tự upsell: lib/reports/cskh-upsell.ts. KPI: bảng targets và target_kpi2 của đúng tháng.
import { KPI2_KEY, parseKpi2 } from '@/lib/kpi/kpi2';
import { kpiActual, paceDays } from '@/lib/kpi/kpi-pace';
import { listTargets, readTargetSetting } from '@/lib/kpi/targets';
import { cskhUpsell, upsellOf } from '@/lib/reports/cskh-upsell';
import { DEFAULT_METRICS, closeRateOf } from '@/lib/reports/metrics';
import { overviewReport } from '@/lib/reports/overview-report';
import { POS } from '@/lib/shared/report-model';
import { vnRangeUtc } from '@/lib/shared/report-time';
import type { BoPhanLuong, KpiXet } from '@/lib/luong/hoa-hong-rules';
import type { SoChot, SoKpi } from '@/lib/luong/muc-luong';

export type LayKpi = (id: string, boPhan: BoPhanLuong, xet: KpiXet) => SoKpi | null;
/** Doanh số chốt để xét mốc tiền, cùng số trang KPI. null = người tick "không tính KPI". `ngoai`: số của người trang KPI không còn hiện (đã nghỉ). */
export type LayChot = (id: string, boPhan: BoPhanLuong, ngoai: number) => SoChot | null;

/** Đọc một lần cho cả tháng; trả hàm lấy số của từng người. null = chưa đặt KPI đó, hoặc trang KPI không có số của người này. */
export async function kpiTheoThang(db: D1Database, thang: string, today: string): Promise<{ laySo: LayKpi; layChot: LayChot }> {
  const start = `${thang}-01`, cuoi = new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const end = thang === today.slice(0, 7) ? today : cuoi, soNgay = Number(cuoi.slice(8)), posIds = POS.map((p) => p.id) as string[];
  if (start > today) return { laySo: () => null, layChot: () => null };
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const bang = (team: BoPhanLuong) => overviewReport({ posIds, start, end, team, groupBy: 'day', noCustomers: true });
  const [sale, cskh, targets, kpi2Raw, upsell] = await Promise.all([bang('sale'), bang('cskh'), listTargets(thang), readTargetSetting(KPI2_KEY(thang)), cskhUpsell(db, posIds, startUtc, endUtc)]);
  const kpi2 = parseKpi2(kpi2Raw?.value);
  const dat = new Map(targets.filter((t) => t.scope === 'employee').map((t) => [t.refId, t]));
  const nguoi = { sale: new Map(sale.current.byEmployee.map((r) => [r.sellerId, r])), cskh: new Map(cskh.current.byEmployee.map((r) => [r.sellerId, r])) };
  // Đếm cộng dồn (doanh số, số đơn): tháng đang chạy so với phần KPI phải có đến hôm nay. Tỉ lệ thì so thẳng.
  const dem = (thucTe: number, mucTieu: number | null | undefined): SoKpi | null => (mucTieu ? { thucTe, mucTieu, denNay: kpiActual(mucTieu, thang, today, soNgay) ?? 0 } : null);
  const tiLe = (thucTe: number | null, mucTieu: number | null | undefined): SoKpi | null => (mucTieu && thucTe !== null ? { thucTe, mucTieu, denNay: mucTieu } : null);
  const ngay = paceDays(thang, today, soNgay);
  const layChot: LayChot = (id, boPhan, ngoai) => (dat.get(id)?.khongTinh ? null : { chot: Math.round(nguoi[boPhan].get(id)?.closedNet ?? ngoai), ngay, soNgay });
  const laySo: LayKpi = (id, boPhan, xet) => {
    if (xet === 'khong' || xet === 'tien' || dat.get(id)?.khongTinh) return null;
    const r = nguoi[boPhan].get(id), t = dat.get(id), k = kpi2[`employee:${id}`];
    if (xet === 'ti-le') return boPhan === 'cskh' ? tiLe(upsellOf(upsell, [id]).rate, k?.upsellRate) : r ? tiLe(closeRateOf(r, DEFAULT_METRICS.rateBase), t?.closeRate) : null;
    return xet === 'so-don' ? dem(r?.closedOrders ?? 0, k?.orders) : dem(r?.closedNet ?? 0, t?.revenue);
  };
  return { laySo, layChot };
}
