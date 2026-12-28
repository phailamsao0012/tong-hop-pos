// Bảng xếp hạng marketer gộp (anh Vũ 25/11/2026: gộp bảng Marketer của khối số chính vào bảng xếp hạng; "số thì ưu tiên hiển thị số đã chốt,
// khi rê chuột vào sẽ có tổng số là bao nhiêu, chưa chốt bao nhiêu"). Một bảng, nút chọn nhóm cột Chốt | Chi phí | Giao hàng.
// File này chỉ dựng nội dung khung rê chuột từ số trang đã có (lib/reports/marketing-overview.ts, lib/reports/mkt-analytics.ts);
// không tính lại số nào theo cách khác. Các cột cũ bỏ khỏi bảng (Đơn tạo, Sau HH, Tiền HH, DT/SĐT, AOV, Cho ĐVVC, % giao TC, Hoàn/hủy) nằm ở khung.
import { CANCEL_RATE_RED, chuNguong, RETURN_RATE_RED } from '@/lib/shared/close-rate';
import type { DetailPart, NumDetailSpec } from './num-detail';

export type ColGroup = 'chot' | 'chiphi' | 'giao';
export const COL_GROUPS: { value: ColGroup; label: string }[] = [
  { value: 'chot', label: 'Chốt' }, { value: 'chiphi', label: 'Chi phí' }, { value: 'giao', label: 'Giao hàng' },
];

/** Số một dòng bảng xếp hạng (marketer, team, tổng) dùng cho khung. Tên trường như lib/reports/marketing-overview.ts. */
export type RankNums = {
  createdOrders: number; createdNewPhones: number; createdNewClosedPhones?: number;
  /** Đơn New kho đã nhận đóng hàng trở đi (sếp cần, 25/12/2026); số lưu cũ chưa có thì undefined. */ newWhConfirmed?: number;
  newConfirmed: number; newNet: number; newAfterRefund: number; newOrders: number;
  newPacked: number; newCancelled: number; newReturned: number; shipNet: number; shipAfterRefund: number;
  /** Tiền đơn hủy / hoàn New: số lớn của ô Hủy / Hoàn (25/11/2026). */ newCancelledNet?: number; newReturnedNet?: number;
  /** DT New đã nhận và số đơn (01/12/2026); số lưu cũ chưa có thì undefined. */ newReceivedNet?: number; newReceivedOrders?: number;
  shippedOrders: number; deliveredOrders: number; deliveryRate: number | null;
  revenuePerPhone: number | null; averageOrder: number | null;
};
type Ctx = { name: string; scope: string };

const rate = (a: number, b: number) => b > 0 ? a / b * 100 : null;

/** Số về (số chính của nhóm Chốt, anh Vũ 08/12/2026: bỏ cột Số đã chốt vì gần như trùng Đơn New) = SĐT chia Sale, đúng mẫu số TL chốt.
 *  Khung: trong đó đã chốt + chưa chốt = Số về, kèm Đơn tạo. */
export function newPhonesDetail(x: RankNums, ctx: Ctx): NumDetailSpec {
  const closed = x.createdNewClosedPhones ?? 0, total = x.createdNewPhones;
  return {
    title: 'Số về', scope: `${ctx.name} · ${ctx.scope}`, op: 'sum',
    parts: [
      { label: 'Số đã chốt (có đơn đã chốt)', value: closed, kind: 'count' },
      { label: 'Số chưa chốt (vẫn là số new)', value: Math.max(0, total - closed), kind: 'count', tone: 'warn' },
      { label: 'Số về (SĐT chia Sale)', value: total, kind: 'count', strong: true },
    ],
    extra: [{ label: 'Đơn tạo trong kỳ', value: x.createdOrders, kind: 'count' }],
    how: 'Số về = SĐT khác nhau trên đơn tạo trong kỳ đang chia cho Sale, là mẫu số của TL chốt. Đã chốt = có ít nhất 1 đơn đã chốt, kể cả hủy / hoàn sau đó.',
  };
}

/** Tỷ lệ kho xác nhận trên Số về, tối đa 100% như TL chốt; chưa có số thì null. */
export const whRate = (x: Pick<RankNums, 'newWhConfirmed' | 'createdNewPhones'>) => {
  const r = x.newWhConfirmed === undefined ? null : rate(x.newWhConfirmed, x.createdNewPhones);
  return r === null ? null : Math.min(100, r);
};

/** Kho XN / Số về (anh Vũ 25/12/2026, sếp cần: "tỉ lệ mà số về - số đã xác nhận của kho"). */
export function whConfirmedDetail(x: RankNums, ctx: Ctx): NumDetailSpec | null {
  if (x.newWhConfirmed === undefined) return null;
  return {
    title: 'Kho xác nhận trên Số về', scope: `${ctx.name} · ${ctx.scope}`, op: 'div',
    parts: [
      { label: 'Đơn New kho đã nhận đóng', value: x.newWhConfirmed, kind: 'count' },
      { label: 'Số về (SĐT chia Sale)', value: x.createdNewPhones, kind: 'count' },
      { label: 'Kho XN / Số về', value: whRate(x), kind: 'pct', strong: true },
    ],
    extra: [
      { label: 'Đơn New', value: x.newConfirmed, kind: 'count' },
      { label: 'Đơn New kho chưa nhận đóng', value: Math.max(0, x.newConfirmed - x.newWhConfirmed), kind: 'count', tone: x.newConfirmed > x.newWhConfirmed ? 'warn' : undefined },
    ],
    how: 'Kho đã xác nhận = đơn New đã sang Đang đóng hàng trở đi, kể cả hủy / hoàn sau đó. Tối đa 100%.',
  };
}

/** DT chốt: tiền đơn New đã chốt. Khung: sau hoàn hủy + tiền hoàn hủy = DT chốt; kèm DT/SĐT, AOV (cột cũ). */
export function newNetDetail(x: RankNums, ctx: Ctx): NumDetailSpec {
  return {
    title: 'Doanh thu chốt (New)', scope: `${ctx.name} · ${ctx.scope}`, op: 'sum',
    parts: [
      { label: 'Sau hoàn hủy', value: x.newAfterRefund, kind: 'money' },
      { label: 'Tiền hoàn / hủy', value: x.newNet - x.newAfterRefund, kind: 'money', tone: x.newNet > x.newAfterRefund ? 'bad' : undefined },
      { label: 'DT chốt', value: x.newNet, kind: 'money', strong: true },
    ],
    extra: [
      { label: 'Số đơn New', value: x.newOrders, kind: 'count' },
      { label: 'DT / SĐT (mọi đơn theo mốc)', value: x.revenuePerPhone, kind: 'money' },
      { label: 'AOV (mọi đơn theo mốc)', value: x.averageOrder, kind: 'money' },
    ],
    how: 'Mọi đơn New đã chốt trong kỳ, kể cả hủy / hoàn sau đó (đã chốt là chốt). Hoàn hủy trừ ở dòng sau hoàn hủy.',
  };
}

/** % DT New đã nhận trên DT chốt; chưa có số (số lưu cũ) hoặc DT chốt 0 thì null. */
export const newReceivedRate = (x: Pick<RankNums, 'newReceivedNet' | 'newNet'>) => x.newReceivedNet === undefined ? null : rate(x.newReceivedNet, x.newNet);

/** DT New đã nhận (anh Vũ 01/12/2026: "doanh thu new của mkt, mà khách hàng đã trả tiền"): tiền đơn New đã chốt đang ở Đã nhận / Đã thu tiền. Khung: phép chia ra % DT chốt. */
export function newReceivedDetail(x: RankNums, ctx: Ctx): NumDetailSpec | null {
  if (x.newReceivedNet === undefined) return null;
  return {
    title: 'DT New đã nhận', scope: `${ctx.name} · ${ctx.scope}`, op: 'div',
    parts: [
      { label: 'DT New đã nhận', value: x.newReceivedNet, kind: 'money' },
      { label: 'DT chốt', value: x.newNet, kind: 'money' },
      { label: '% của DT chốt', value: newReceivedRate(x), kind: 'pct', strong: true },
    ],
    extra: [
      ...(x.newReceivedOrders === undefined ? [] : [{ label: 'Đơn New đã nhận', value: x.newReceivedOrders, kind: 'count' as const }]),
      { label: 'Số đơn New', value: x.newOrders, kind: 'count' },
    ],
    how: 'Trong các đơn New đã chốt (cùng mốc với DT chốt), đơn đang ở Đã nhận / Đã thu tiền. Luôn ≤ DT chốt.',
  };
}

/** Đơn đi: đơn New đã đóng hàng trở đi; kèm Đã cho ĐVVC (cột cũ, mọi đơn theo mốc). */
export function packedDetail(x: RankNums, ctx: Ctx): NumDetailSpec {
  return {
    title: 'Đơn đi (New)', scope: `${ctx.name} · ${ctx.scope}`, op: 'div',
    parts: [
      { label: 'Đơn đi', value: x.newPacked, kind: 'count' },
      { label: 'Đơn New', value: x.newConfirmed, kind: 'count' },
      { label: 'Tỉ lệ đi', value: rate(x.newPacked, x.newConfirmed), kind: 'pct', strong: true },
    ],
    extra: [{ label: 'Đã cho ĐVVC (mọi đơn theo mốc)', value: x.shippedOrders, kind: 'count' }],
    how: 'Đơn New đã vào Đang đóng hàng trở đi (đóng hàng, chờ lấy, đã gửi, đã nhận, hoàn, hủy sau đóng hàng).',
  };
}

/** Ô Hủy / Hoàn: số lớn là tiền, dòng nhỏ là tỉ lệ = số đơn ÷ Đơn New. Khung: phép chia tỉ lệ, kèm tiền và số đơn hủy, hoàn. */
export function cancelReturnDetail(kind: 'cancel' | 'return', x: RankNums, ctx: Ctx): NumDetailSpec {
  const cancel = kind === 'cancel', n = cancel ? x.newCancelled : x.newReturned, r = rate(n, x.newConfirmed);
  const bad = r !== null && r >= (cancel ? 5 : 7);
  return {
    title: cancel ? 'Tỉ lệ hủy' : 'Tỉ lệ hoàn', scope: `${ctx.name} · ${ctx.scope}`, op: 'div',
    parts: [
      { label: cancel ? 'Đơn hủy chưa giao ĐVVC' : 'Đơn hoàn (kể cả hủy sau khi đã gửi)', value: n, kind: 'count' },
      { label: 'Đơn New', value: x.newConfirmed, kind: 'count' },
      { label: cancel ? 'Tỉ lệ hủy' : 'Tỉ lệ hoàn', value: r, kind: 'pct', strong: true, tone: bad ? 'bad' : undefined },
    ],
    extra: [
      { label: 'Tiền đơn hủy', value: x.newCancelledNet ?? 0, kind: 'money', strong: cancel },
      { label: 'Tiền đơn hoàn', value: x.newReturnedNet ?? 0, kind: 'money', strong: !cancel },
      { label: 'Đơn hủy', value: x.newCancelled, kind: 'count' },
      { label: 'Đơn hoàn', value: x.newReturned, kind: 'count' },
    ],
    how: cancel ? `Chia trên mọi đơn New đã chốt (kể cả đơn hủy). Từ ${chuNguong(CANCEL_RATE_RED)}% tô đỏ.` : `Chia trên mọi đơn New đã chốt (kể cả đơn hủy). Từ ${chuNguong(RETURN_RATE_RED)}% tô đỏ.`,
  };
}

/** Đã nhận: kèm % giao thành công (cột cũ) = đã nhận ÷ đã cho ĐVVC. */
export function deliveredDetail(x: RankNums, ctx: Ctx): NumDetailSpec {
  return {
    title: 'Đã nhận / thu tiền', scope: `${ctx.name} · ${ctx.scope}`, op: 'div',
    parts: [
      { label: 'Đã nhận', value: x.deliveredOrders, kind: 'count' },
      { label: 'Đã cho ĐVVC', value: x.shippedOrders, kind: 'count' },
      { label: '% giao thành công', value: x.deliveryRate, kind: 'pct', strong: true },
    ],
    how: 'Mọi đơn theo mốc đang chọn (gồm cả đơn CSKH), như cột Đã nhận cũ.',
  };
}

/** Ghép số chi phí (lib/reports/mkt-analytics.ts) vào dòng bảng theo id marketer / team. Không có dòng chi phí thì null (hiện "—"). */
export function costIndex<T extends { id: string }>(rows: T[] | undefined): Map<string, T> {
  return new Map((rows ?? []).map((r) => [r.id, r]));
}

/** Các dòng không thuộc phép tính (để test kiểm cột cũ còn trong khung). */
export const extraLabels = (s: NumDetailSpec): string[] => (s.extra ?? []).map((p: DetailPart) => p.label);
