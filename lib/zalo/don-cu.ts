// "Chốt đơn cũ" (anh Vũ chọn 15/12/2026: "Giữ ngày tạo + dòng đơn cũ"). Ảnh CSKH tính doanh số theo NGÀY TẠO đơn; màn
// "Thống kê nhân viên" của POS tính theo ngày chốt nên đơn tạo hôm trước, chốt hôm nay làm hai bên lệch nhau. Số chính giữ nguyên,
// chỉ thêm một dòng nhỏ: đơn tạo trước ngày báo cáo, chốt (lần đầu) trong khung giờ báo cáo, tiền sau chiết khấu (net_total).
// N = 0 thì không hiện gì. Không cộng vào số nào khác.

export type OldClosed = { orders: number; net: number };

/** Tiền sau chiết khấu, cùng nghĩa "Doanh thu" của POS (như lib/zalo/boss-data.ts). */
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';

/** Câu SQL đơn cũ chốt trong khung theo người. Dấu ? theo thứ tự: các POS, đầu khung (UTC), cuối khung (UTC), đầu khung (UTC, ngày tạo phải trước mốc này).
 *  createdCol: cột ngày tạo (REVENUE_AT). extra: điều kiện thêm trên người bán (vd teamFilter('o.seller_id', ...)). Dùng chỉ mục (pos_id, first_closed_at, …). */
export function oldClosedSql(posCount: number, createdCol: string, extra = '') {
  return `SELECT o.seller_id AS id, COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders o
    WHERE o.pos_id IN (${Array.from({ length: posCount }, () => '?').join(',')}) AND o.first_closed_at>=? AND o.first_closed_at<? AND o.${createdCol}<?
      AND o.status_code<>7 AND NULLIF(o.seller_id,'') IS NOT NULL${extra} GROUP BY o.seller_id`;
}

/** Gộp các dòng theo người (người nhiều POS cộng dồn), chỉ giữ người trong `keep` (thiếu = mọi người). */
export function sumOld(rows: readonly { id: string | number | null; orders: number | string | null; net: number | string | null }[], keep?: (id: string) => boolean) {
  const byId: Record<string, OldClosed> = {};
  const total: OldClosed = { orders: 0, net: 0 };
  for (const r of rows) {
    const id = String(r.id ?? ''), orders = Number(r.orders) || 0, net = Number(r.net) || 0;
    if (!id || !orders || (keep && !keep(id))) continue;
    const x = (byId[id] ??= { orders: 0, net: 0 });
    x.orders += orders; x.net += net; total.orders += orders; total.net += net;
  }
  return { byId, total };
}

/** Dòng team: "Chốt đơn cũ: 6 đơn · 6,6 tr (đơn tạo trước hôm nay, chốt trong khung giờ báo cáo; POS tính vào hôm nay)". N = 0 → null.
 *  dayWord: "hôm nay" (báo cáo trong ngày) hoặc "hôm qua" (báo cáo sáng, số trọn ngày hôm qua). */
export function oldLine(o: OldClosed | null | undefined, fmt: (n: number) => string, dayWord = 'hôm nay'): string | null {
  return o && o.orders > 0 ? `Chốt đơn cũ: ${o.orders} đơn · ${fmt(o.net)} (${oldNote(dayWord)})` : null;
}
export const oldNote = (dayWord = 'hôm nay') => `đơn tạo trước ${dayWord}, chốt trong khung giờ báo cáo; POS tính vào ${dayWord}`;

/** Đuôi từng người: " (+ đơn cũ 6,6 tr)"; không có đơn cũ thì chuỗi rỗng. */
export const oldSuffix = (o: OldClosed | null | undefined, fmt: (n: number) => string) => (o && o.orders > 0 ? ` (+ đơn cũ ${fmt(o.net)})` : '');
