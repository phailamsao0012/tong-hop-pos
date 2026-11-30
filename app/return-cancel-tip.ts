// Ô Hoàn, Hủy ở bảng Từng nhân viên (anh Vũ duyệt 30/11/2026): rê chuột (điện thoại: chạm) thấy số đơn, doanh số hoàn / hủy
// và phép chia của tỷ lệ. Hàm thuần: chỉ dùng số đã có trong dòng báo cáo (groups.*.orders / net), không tính thêm từ DB.
import { RETURN_BASES, cancelRateOf, returnRateOf, type ReturnBase } from '@/lib/reports/metrics';
import { money, pct, shortMoney, vi, type TipRows } from './ui-kit';

type Group = { orders: number; net?: number };
/** Phần của Metrics cần cho hai ô Hoàn, Hủy (dòng tổng tự cộng các người trong bảng rồi đưa vào cùng hàm). */
export type RateTipInput = {
  orders: number; closedOrders: number; closedNet?: number; net?: number; deletedOrders?: number;
  groups: { returned: Group; cancelled: Group; shipping?: Group; delivered?: Group };
};
export type RateCellValue = { ret: number | null; returned: number; cancel: number | null; cancelled: number; tip?: { ret: TipRows; cancel: TipRows } };

/** Tên mẫu số của tỷ lệ hoàn theo "Cách tính" (ghi sau "N / D"). */
const RETURN_UNIT: Record<ReturnBase, string> = { shipped: 'đơn đã gửi ĐVVC', closed: 'đơn chốt', created: 'đơn lên' };

/** Mẫu số tỷ lệ hoàn: số đơn (đúng như returnRateOf) và doanh số tương ứng nếu dòng có sẵn (không có thì null, không ước). */
function returnDen(m: RateTipInput, base: ReturnBase): { orders: number; net: number | null } {
  const g = m.groups;
  if (base === 'shipped') {
    const parts = [g.shipping, g.delivered, g.returned];
    return {
      orders: parts.reduce((t, p) => t + (p?.orders ?? 0), 0),
      net: parts.every((p) => p?.net !== undefined) ? parts.reduce((t, p) => t + (p?.net ?? 0), 0) : null,
    };
  }
  if (base === 'closed') return { orders: m.closedOrders, net: m.closedNet ?? null };
  return { orders: m.orders, net: m.net ?? null };
}

const orderRate = (n: number, den: number, unit: string) => (den ? `${pct((n / den) * 100)} = ${vi.format(n)} / ${vi.format(den)} ${unit}` : `— (chưa có ${unit})`);
const netRate = (x: number, den: number) => `${pct((x / den) * 100)} = ${shortMoney(x)} / ${shortMoney(den)}`;

/** Số hai ô Hoàn, Hủy kèm nội dung khung rê chuột. name: tên người, hoặc "Tổng · N người" ở dòng tổng. */
export function rateCellValue(m: RateTipInput, base: ReturnBase, name: string): RateCellValue {
  const returned = m.groups.returned.orders;
  const deleted = m.deletedOrders ?? 0;
  // Đơn hủy không tính đơn đã xoá (như cancelRateOf); doanh số hủy của dòng vẫn gồm đơn đã xoá vì bảng số liệu ngày chưa tách tiền đơn xoá.
  const cancelled = Math.max(0, m.groups.cancelled.orders - deleted);
  const retNet = m.groups.returned.net ?? 0, cancelNet = m.groups.cancelled.net ?? 0;
  const den = returnDen(m, base);
  const ret: TipRows = {
    title: `Hoàn · ${name}`,
    rows: [
      ['Đơn hoàn', `${vi.format(returned)} đơn`],
      ['Doanh số hoàn', money(retNet)],
      ['Tỷ lệ theo đơn', orderRate(returned, den.orders, RETURN_UNIT[base])],
      ...(den.net ? [['Tỷ lệ theo doanh số', netRate(retNet, den.net)] as [string, string]] : []),
    ],
    definition: RETURN_BASES[base].hint,
  };
  const cancel: TipRows = {
    title: `Hủy · ${name}`,
    rows: [
      ['Đơn hủy', `${vi.format(cancelled)} đơn`],
      ['Doanh số hủy', deleted > 0 ? `${money(cancelNet)} (gồm ${vi.format(deleted)} đơn đã xoá)` : money(cancelNet)],
      ['Tỷ lệ theo đơn', orderRate(cancelled, m.orders, 'đơn lên')],
      // Doanh số đơn lên (net) không gồm đơn đã xoá: chỉ chia theo doanh số khi dòng không có đơn xoá để hai vế cùng phạm vi.
      ...(deleted === 0 && m.net ? [['Tỷ lệ theo doanh số', netRate(cancelNet, m.net)] as [string, string]] : []),
    ],
    definition: 'Đơn hủy ÷ Đơn lên (không tính đơn đã xóa), theo trạng thái hiện tại của đơn tạo trong kỳ.',
  };
  return { ret: returnRateOf(m, base), returned, cancel: cancelRateOf(m), cancelled, tip: { ret, cancel } };
}

/** Cộng các dòng của bảng thành một dòng (dòng Tổng · N người). */
export function sumRateInputs(rows: RateTipInput[]): RateTipInput {
  const s = (f: (r: RateTipInput) => number | undefined) => rows.reduce((t, r) => t + (f(r) ?? 0), 0);
  const g = (k: keyof RateTipInput['groups']) => ({ orders: s((r) => r.groups[k]?.orders), net: s((r) => r.groups[k]?.net) });
  return {
    orders: s((r) => r.orders), closedOrders: s((r) => r.closedOrders), closedNet: s((r) => r.closedNet), net: s((r) => r.net),
    deletedOrders: s((r) => r.deletedOrders),
    groups: { returned: g('returned'), cancelled: g('cancelled'), shipping: g('shipping'), delivered: g('delivered') },
  };
}
