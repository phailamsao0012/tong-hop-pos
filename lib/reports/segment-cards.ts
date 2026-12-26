// Thẻ nhóm đơn ở Tổng quan Sale trong MỘT lượt gọi (26/12/2026, plan docs/plans/2026-12-26-the-nhom-don-mot-luot).
// Trước đây mỗi thẻ gọi riêng một lượt /api/reports/overview?productSegment=<thẻ> đủ bộ. Chọn mọi POS là 7 lượt cùng một giây, mỗi lượt
// tính lại cả phần "mọi sản phẩm" giống hệt nhau, xếp hàng trên 2 luồng đọc nặng của PC nên ô số hiện trễ khoảng 8 giây.
// File này chỉ giữ dạng dữ liệu gọn mà khối thẻ dùng; phần tính nằm ở overview-report.ts (segmentCardsReport) và overview-api.ts (bản có bộ lọc).
// Không import React để test chạy được trên Node.
import type { SegmentKey } from '@/lib/pancake/order-segments';

type TotalLike = { closedNet: number; closedOrders: number; averageOrder: number | null };
type PeriodLike = {
  total: TotalLike;
  byEmployee: { sellerId: string; name: string; closedNet: number; closedOrders: number }[];
  byProduct: { name: string; closedQuantity: number; closedTotal: number }[];
};

const slimTotal = (m: TotalLike) => ({ closedNet: m.closedNet, closedOrders: m.closedOrders, averageOrder: m.averageOrder });

/** Một thẻ: tổng + theo nhân viên của kỳ đang xem (thẻ Khác thêm món bán ra), tổng của kỳ so sánh. Chỉ các trường khối thẻ đang hiện. */
export function slimSegmentCard(key: SegmentKey, current: PeriodLike, compare: { total: TotalLike } | null) {
  return {
    key,
    current: {
      total: slimTotal(current.total),
      byEmployee: current.byEmployee.map((r) => ({ sellerId: r.sellerId, name: r.name, closedNet: r.closedNet, closedOrders: r.closedOrders })),
      byProduct: key === 'khac' ? current.byProduct.map((p) => ({ name: p.name, closedQuantity: p.closedQuantity, closedTotal: p.closedTotal })) : [],
    },
    compare: compare ? { total: slimTotal(compare.total) } : null,
  };
}
export type SegmentCard = ReturnType<typeof slimSegmentCard>;
export type SegmentCards = { cards: SegmentCard[]; generatedAt: string };
