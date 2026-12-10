'use client';
// Rê chuột (điện thoại: chạm) vào ô thẻ nhóm đơn ở bảng từng nhân viên (Tổng quan Sale, anh Vũ 10/12/2026: sếp muốn biết "Khác" gồm gì):
// khung liệt kê sản phẩm trong đơn chốt của thẻ đó: tên, POS bán ra, số lượng, tiền chốt, số đơn; dòng cuối cộng đúng bằng số ở ô.
// Rê tiêu đề cột: toàn bộ sản phẩm của thẻ trong kỳ (mọi người). Chỉ gọi API ở lần rê đầu của mỗi thẻ × bộ lọc (một câu SQL), các lần sau dùng bộ nhớ đệm.
import { useState, type ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { SellerProductLine, SellerProducts } from '@/lib/reports/segment-seller-products';
import { posShortName } from '@/lib/shared/pos-short';
import { vi } from './ui-kit';
import { apiJson } from './api-fetch';

const cache = new Map<string, Promise<SellerProducts>>();
const load = (url: string) => {
  let hit = cache.get(url);
  if (!hit) {
    hit = apiJson<{ bySeller: SellerProducts }>(url as `/api/${string}`).then((b) => b.bySeller ?? {});
    hit.catch(() => cache.delete(url));
    cache.set(url, hit);
  }
  return hit;
};
const money = (n: number) => `${vi.format(Math.round(n))} đ`;

/** Gộp các dòng của nhiều người (rê tiêu đề cột): theo POS × tên món. */
export function mergeLines(all: SellerProducts) {
  const m = new Map<string, SellerProductLine>();
  let net = 0, orders = 0;
  for (const s of Object.values(all)) {
    net += s.net; orders += s.orders;
    for (const l of s.lines) {
      const k = `${l.posId}\u0000${l.name}`, x = m.get(k);
      if (x) { x.quantity += l.quantity; x.net += l.net; x.orders += l.orders; } else m.set(k, { ...l });
    }
  }
  return { lines: [...m.values()].sort((a, b) => b.net - a.net || b.orders - a.orders || a.name.localeCompare(b.name, 'vi')), net, orders };
}

/** url: overview của thẻ (productSegment=…) kèm sellerProducts=1. sellerId null = cả cột. Ô 0 đ thì không có khung. */
export function SegmentProductHover({ url, sellerId, title, note, empty, header, children }: { url: string; sellerId: string | null; title: string; note?: string; empty?: boolean; header?: boolean; children: ReactNode }) {
  const [state, setState] = useState<{ data?: { lines: SellerProductLine[]; net: number; orders: number }; error?: boolean }>({});
  if (empty) return <>{children}</>;
  const open = (next: boolean) => {
    if (!next || state.data) return;
    load(url).then((all) => setState({ data: sellerId === null ? mergeLines(all) : all[sellerId] ?? { lines: [], net: 0, orders: 0 } }), () => setState({ error: true }));
  };
  const d = state.data;
  const trigger = header
    // Tiêu đề cột: nút sắp xếp đã là nút bao ngoài, nên vùng rê chỉ là chữ (rê / chạm mở khung, bấm vẫn sắp xếp).
    ? <span className="cursor-help underline decoration-dotted decoration-ink-3/60 underline-offset-4" />
    : <button type="button" className="tap cursor-help underline decoration-dotted decoration-ink-3/60 underline-offset-4" aria-label={`Xem sản phẩm ${title}`} />;
  return (
    <Popover onOpenChange={open}>
      <PopoverTrigger openOnHover delay={250} render={trigger}>{children}</PopoverTrigger>
      <PopoverContent side="bottom" align="end" className="w-[30rem] max-w-[92vw] p-2.5 text-xs">
        <p className="font-semibold">{title}</p>
        {note && <p className="text-[11px] leading-snug text-ink-3">{note}</p>}
        {state.error ? <p className="text-bad">Chưa tải được, rê lại sau.</p> : !d ? <p className="text-ink-3">Đang tính…</p> : !d.lines.length ? <p className="text-ink-3">Không có sản phẩm nào.</p> : (
          <div className="max-h-[22rem] overflow-y-auto">
            <table className="w-full tabular-nums">
              <thead><tr className="text-ink-3"><th className="py-1 text-left font-normal">Sản phẩm · POS</th><th className="py-1 pl-2 text-right font-normal">SL</th><th className="py-1 pl-2 text-right font-normal">Tiền chốt</th><th className="py-1 pl-2 text-right font-normal">Đơn</th></tr></thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={`${l.posId}:${l.name}`} className="border-t border-line">
                    <td className="py-1 pr-2">{l.name}<span className="block text-[10.5px] text-ink-3">{posShortName(l.posId)}</span></td>
                    <td className="py-1 pl-2 text-right">{vi.format(l.quantity)} sp</td>
                    <td className="py-1 pl-2 text-right">{money(l.net)}</td>
                    <td className="py-1 pl-2 text-right">{vi.format(l.orders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d && d.lines.length > 0 && (
          // Dòng cộng luôn thấy (không nằm trong vùng cuộn): cộng các dòng = đúng số ở ô.
          <div className="mt-1 flex items-baseline justify-between gap-2 border-t border-ink-3/40 pt-1 font-semibold tabular-nums">
            <span>Cộng {vi.format(d.lines.length)} dòng = số ở ô</span>
            <span>{vi.format(d.lines.reduce((a, l) => a + l.quantity, 0))} sp · {money(d.net)} · {vi.format(d.orders)} đơn</span>
          </div>
        )}
        <p className="mt-1 text-[11px] leading-snug text-ink-3">Đơn chốt theo ngày tạo đơn, cùng bộ lọc kỳ / POS / team của trang. Đơn nhiều món: tiền chốt của đơn chia cho từng món theo tiền hàng, đơn tính 1 lần vào món có tiền hàng lớn nhất, nên cộng các dòng đúng bằng số ở ô. SL không tính quà.</p>
      </PopoverContent>
    </Popover>
  );
}
