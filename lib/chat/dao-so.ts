// Số cho Dynamic Island / màn khoá trên app iPhone (giao diện 2.0 đợt 5, anh duyệt 12/12/2026; anh 15/12 "làm ngay").
// Hàm thuần: nhận số báo cáo tổng quan sếp (lib/zalo/boss-data.ts, mọi POS) → chữ đã định dạng cho đảo. Không số thật trong test.
// Cùng cách app tự tính khi mở: doanh thu công ty, so cùng giờ hôm qua (Sale + CSKH), vòng = tỷ lệ chốt Sale (đỏ dưới 40%), CSKH, ROAS MKT.
import { CLOSE_RATE_RED as SALE_RED_BELOW } from '@/lib/shared/close-rate';
import { money, pct } from '@/lib/zalo/boss-report';

export type DaoInput = {
  company: { net: number };
  sale: { base: number; closed: number; kpi: { todayNet: number }; prevNet?: number };
  cskh: { base: number; closed: number; kpi: { todayNet: number }; prevNet?: number };
  mkt: { kpi: { todayNet: number }; cost: number };
};
export type DaoState = {
  mode: 'revenue'; headlineValue: string; compactValue: string; deltaText: string; primaryProgress: number; primaryLabel: string;
  secondaryProgress: number; isWarning: boolean; saleText: string; cskhText: string; mktText: string;
};
export { SALE_RED_BELOW };
const NB = ' ';
const pct0 = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);

export function daoState(d: DaoInput): DaoState {
  const sale = pct(d.sale.closed, d.sale.base), cskh = pct(d.cskh.closed, d.cskh.base);
  const now = d.sale.kpi.todayNet + d.cskh.kpi.todayNet, prev = (d.sale.prevNet ?? 0) + (d.cskh.prevNet ?? 0);
  let deltaText = '';
  if (prev > 0) {
    const ch = ((now - prev) / prev) * 100, r = Math.round(Math.abs(ch));
    deltaText = ch < 0 ? `↘ -${r}%` : `↗ +${r}%`;
  }
  const roas = d.mkt.cost > 0 ? d.mkt.kpi.todayNet / d.mkt.cost : null;
  const m = money(d.company.net);
  return {
    mode: 'revenue', headlineValue: `${m.replace(' ', NB)}${NB}₫`, compactValue: m.replace(' ', ''), deltaText,
    primaryProgress: Math.min(1, Math.max(0, (sale ?? 0) / 100)), primaryLabel: 'chốt Sale', secondaryProgress: Math.min(1, Math.max(0, (sale ?? 0) / 100)),
    isWarning: sale != null && sale < SALE_RED_BELOW, saleText: pct0(sale), cskhText: pct0(cskh),
    mktText: roas == null ? '—' : `${roas.toFixed(1).replace('.', ',')}×`,
  };
}

/** Giờ VN gửi số lên đảo: 7h–23h, mỗi 15 phút (đảo chỉ sống tối đa 12 giờ, số cũ quá 30 phút tự mờ trên máy). */
export function daoDue(ms: number) {
  const d = new Date(ms + 7 * 3600_000);
  return d.getUTCMinutes() % 15 === 0 && d.getUTCHours() >= 7 && d.getUTCHours() <= 23;
}
