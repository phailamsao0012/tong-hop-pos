'use client';

// Thẻ nhóm đơn (27/11/2026: Gentadox, Combo Oxytetra, Sát trùng…, Doxytylo, Khác; trước đây Kháng sinh, SK GK, Khác) ở Tổng quan Sale, kèm từng người bán được bao nhiêu (anh Vũ 29/10/2026
// "ở sale tôi cũng muốn có các thẻ gentadox và thẻ sk gk, kháng sinh ấy, để xem mọi người bán được như thế nào";
// "gentadox + detox là kháng sinh, còn lại là sk gk"; "nếu có loại khác thì báo khác, ghi rõ loại nào";
// 31/10: Siêu Vô Gạo tính thêm Oxy + Bổ huyết, Bio Nano Shield là kháng sinh).
// Cùng cách tính với "Chốt Sale theo nhóm đơn" ở Tổng quan POS: lọc nhóm đơn productSegment, tỷ lệ chốt chia cho mọi đơn cùng phạm vi.
// Mỗi đơn chỉ thuộc một nhóm (lib/order-segments.ts), nên cột Tổng là doanh số thật.
import { ProfileLink } from './staff-profile-link';
import { Pill } from 'lucide-react';
import { PRODUCT_SEGMENTS, SEGMENT_KEYS, segmentsFor } from '@/lib/pancake/order-segments';
import type { SegmentCard, SegmentCards } from '@/lib/reports/segment-cards';
import { ChuThich, ChartCard, DeltaPill, EmptyState, SkeletonTable, SortTh, TableWrap, delta, pct, short, shortMoney, useSort, vi } from './ui-kit';
import { useApi } from './use-api';
import { TOI_GIAN } from './tg/co';
import { tenGon } from './tg/manh';
import { DsThanh } from './tg/manh';
import { useState } from 'react';
import { SegmentDetail } from './segment-detail';
import { SEGMENT_KY_HIEU } from '@/lib/shared/san-pham-chung';
import { SegBadge } from './sp-badge';
import { SegmentProductHover } from './segment-product-hover';

type Seg = typeof SEGMENT_KEYS[number];
// Bộ thẻ mới 27/11/2026 (lib/pancake/order-segments.ts): thẻ theo thuốc chính từng POS, bỏ SK GK.
const LABEL = PRODUCT_SEGMENTS as Record<Seg, string>;
const COLOR: Record<Seg, string> = { gentadox: 'var(--primary)', oxy: 'var(--t-purple, #6d4bc3)', 'ho-hap': 'var(--t-pink, #c2477a)', 'sat-trung': 'var(--t-blue)', 'flo-doxy': 'var(--t-amber, #b7791f)', doxytylo: 'var(--t-teal, #0f8b8d)', khac: 'var(--t-orange)' };
type SortKey = 'name' | Seg | `${Seg}N` | 'total';
/** Một lượt gọi cho mọi thẻ (26/12/2026): trước đây mỗi thẻ một lượt overview đủ bộ, 7 lượt cùng lúc làm ô số hiện trễ ~8 giây. */
const cardsUrl = (q: string) => `/api/reports/overview?${q}&compare=previous&segmentCards=1`;
/** Sản phẩm theo người bán × POS của một thẻ (rê chuột ô, 10/12/2026): tải khi rê lần đầu. */
const productsUrl = (q: string, seg: Seg) => `/api/reports/overview?${q}&productSegment=${seg}&sellerProducts=1`;
const KHAC_WHY = 'Vào Khác: sản phẩm không thuộc thẻ riêng của POS bán ra (vd Gentadox bán ở POS ngoài MGT - GENTADOX).';

/** Sản phẩm trong đơn nhóm Khác, gộp các POS theo tên, xếp theo tiền chốt. */
function otherProducts(r: SegmentCard | null) {
  const m = new Map<string, number>();
  for (const p of r?.current.byProduct ?? []) if (p.closedQuantity > 0) m.set(p.name, (m.get(p.name) ?? 0) + p.closedTotal);
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** q: cùng bộ lọc kỳ / POS / team với các ô khác của trang (không kèm groupBy, compare). */
export function SaleSegmentBlock({ q, periodLabel }: { q: string; periodLabel: string }) {
  // POS Oxytetra chỉ bán Combo Oxytetra + Bổ đậm đặc (anh Vũ 04/11/2026): chỉ hiện nhóm có trong các POS đang chọn.
  const posList = (new URLSearchParams(q).get('posIds') ?? '').split(',').filter(Boolean);
  const segs = segmentsFor(posList);
  // Một lượt gọi trả số của mọi thẻ đang hiện (máy chủ tự chọn thẻ theo POS đang chọn, cùng luật segmentsFor).
  const cards = useApi<SegmentCards>(segs.length ? cardsUrl(q) : null).data;
  // Máy chủ bản cũ (lúc đang đổi bản hoặc vừa quay lại) không biết ?segmentCards=1 và trả bản overview thường, không có `cards`:
  // coi như chưa có số (ô giữ dáng đang tải) thay vì lỗi trang.
  const list = Array.isArray(cards?.cards) ? cards.cards : [];
  const reports = Object.fromEntries(SEGMENT_KEYS.map((k) => [k, list.find((c) => c.key === k) ?? null])) as Record<Seg, SegmentCard | null>;
  const sort = useSort<SortKey>('total');
  // Bấm một thẻ: mở khung chi tiết thẻ đó (27/11/2026).
  const [open, setOpen] = useState<Seg | null>(null);
  const allNet = segs.reduce((n, k) => n + (reports[k]?.current.total.closedNet ?? 0), 0);
  // Phần đơn chốt của kỳ (Đầu não 27/11/2026): thay "tỷ lệ chốt" theo thẻ (đơn của thẻ ÷ toàn bộ số chia, tô đỏ dễ hiểu nhầm là chốt kém).
  const allOrders = segs.reduce((n, k) => n + (reports[k]?.current.total.closedOrders ?? 0), 0);
  const people = new Map<string, { id: string; name: string } & Record<Seg | `${Seg}N`, number>>();
  for (const seg of segs) for (const r of reports[seg]?.current.byEmployee ?? []) {
    if (!r.sellerId) continue;
    const p = people.get(r.sellerId) ?? { id: r.sellerId, name: r.name, ...Object.fromEntries(SEGMENT_KEYS.flatMap((k) => [[k, 0], [`${k}N`, 0]])) } as { id: string; name: string } & Record<Seg | `${Seg}N`, number>;
    p[seg] = r.closedNet; p[`${seg}N`] = r.closedOrders;
    people.set(r.sellerId, p);
  }
  const total = (r: Record<Seg, number>) => segs.reduce((n, k) => n + r[k], 0);
  const rows = sort.apply([...people.values()].filter((p) => segs.some((k) => p[`${k}N`])), (r, k) => k === 'total' ? total(r) : r[k]);
  const max = Math.max(1, ...rows.map((r) => Math.max(...segs.map((k) => r[k]))));
  const loading = segs.some((s) => !reports[s]);
  const others = otherProducts(reports.khac);
  return (
    <ChartCard icon={Pill} title={TOI_GIAN ? 'Nhóm sản phẩm' : segs.map((k) => LABEL[k]).join(segs.length > 2 ? ', ' : ' và ')} subtitle={`${periodLabel} · đơn chốt theo ngày tạo đơn · bấm tiêu đề cột để xếp`}>
      {TOI_GIAN ? <div className="tg-hai-cot"><DsThanh ds={segs.map((seg) => { const cur = reports[seg]?.current.total, prev = reports[seg]?.compare?.total; return {
        key: seg, ten: LABEL[seg], so: cur ? short(cur.closedNet) : '…', ti: cur && allNet ? cur.closedNet / allNet * 100 : 0, phu: cur ? `${vi.format(cur.closedOrders)} đơn` : '', onClick: () => setOpen(seg),
        goi: cur && <><b>{LABEL[seg]}</b>{([['Phần đơn chốt', allOrders ? pct(cur.closedOrders / allOrders * 100, 0) : '—'], ['Đơn trung bình', shortMoney(cur.averageOrder)], ...(prev ? [['Kỳ trước', `${shortMoney(prev.closedNet)}, ${vi.format(prev.closedOrders)} đơn`]] : []),
          ...(seg === 'khac' ? others.slice(0, 10).map(([n, v]) => [n, shortMoney(v)]) : [])] as [string, string][]).map(([k, v]) => <span key={k} className="r"><span>{k}</span><span className="num">{v}</span></span>)}</> }; })} /></div> : <>
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        {segs.map((seg) => {
          const r = reports[seg], cur = r?.current.total, prev = r?.compare?.total;
          return (
            <div key={seg} className="rounded-xl border border-line p-4" style={{ borderTop: `3px solid ${COLOR[seg]}` }}>
              <div className="flex items-baseline justify-between gap-2"><button type="button" onClick={() => setOpen(seg)} className="text-left font-bold text-ink hover:underline">{LABEL[seg]}</button>
                {cur && prev && (cur.closedNet || prev.closedNet) ? <DeltaPill value={delta(cur.closedNet, prev.closedNet)} label="so kỳ trước" /> : null}</div>
              {!cur ? <div className="mt-3 h-14 animate-pulse rounded-lg bg-surface-2" /> : (
                <>
                  <div className="mt-2 flex items-baseline gap-2"><strong className="num text-3xl text-ink">{shortMoney(cur.closedNet)}</strong></div>
                  <p className="m-0 mt-1 text-[12.5px] text-ink-2">
                    <b className="num text-ink">{vi.format(cur.closedOrders)}</b> đơn chốt · <b className="num text-ink">{allOrders ? pct(cur.closedOrders / allOrders * 100, 0) : '—'}</b> đơn chốt của kỳ · AOV {shortMoney(cur.averageOrder)}
                  </p>
                  {prev && <p className="m-0 mt-0.5 text-[12px] text-ink-3">Kỳ trước {shortMoney(prev.closedNet)} · {vi.format(prev.closedOrders)} đơn</p>}
                </>
              )}
              <button type="button" onClick={() => setOpen(seg)} className="mt-2 text-[12px] font-semibold text-primary hover:underline" aria-label={`Xem chi tiết thẻ ${LABEL[seg]}`}>Xem chi tiết →</button>
            </div>
          );
        })}
      </div>
      {others.length > 0 && (
        <p className="m-0 mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px]">
          <span className="font-medium" style={{ color: COLOR.khac }}>Khác gồm:</span>
          {others.slice(0, 10).map(([name, v]) => <span key={name} className="text-ink-2">{name} <b className="num text-ink">{shortMoney(v)}</b></span>)}
          {others.length > 10 && <span className="text-ink-3">và {others.length - 10} sản phẩm nữa</span>}
          {posList.length !== 1 && (TOI_GIAN ? <ChuThich>· tính theo POS: sản phẩm không thuộc thẻ riêng của POS bán ra (vd Gentadox bán ở POS ngoài MGT - GENTADOX) xếp vào Khác</ChuThich> : <span className="text-[11.5px] text-ink-3">· tính theo POS: sản phẩm không thuộc thẻ riêng của POS bán ra (vd Gentadox bán ở POS ngoài MGT - GENTADOX) xếp vào Khác</span>)}
        </p>
      )}
      </>}
      <div className="mt-4">
        {loading ? <SkeletonTable rows={5} cols={4} /> : !rows.length ? <EmptyState text="Chưa có đơn chốt trong kỳ này." /> : (
          <TableWrap maxHeight="30rem" sticky stickyFirst className={TOI_GIAN ? 'tg-bang tg-khit' : undefined}>
            <table className="tbl">
              <thead><tr>
                <SortTh k="name" label="Nhân viên" sort={sort} align="left" />
                {segs.map((seg) => [
                  <SortTh key={seg} k={seg} label={<SegmentProductHover header url={productsUrl(q, seg)} sellerId={null} title={`${PRODUCT_SEGMENTS[seg]} · mọi sản phẩm trong kỳ`} note={seg === 'khac' ? KHAC_WHY : undefined}
                    empty={!rows.some((r) => r[`${seg}N`])}><span className="inline-flex items-center gap-1"><SegBadge seg={seg} />{TOI_GIAN && SEGMENT_KY_HIEU[seg] ? null : PRODUCT_SEGMENTS[seg]}</span></SegmentProductHover>} full={PRODUCT_SEGMENTS[seg]} sort={sort} />,
                  <SortTh key={`${seg}N`} k={`${seg}N`} label="Đơn" sort={sort} />,
                ])}
                <SortTh k="total" label="Tổng" sort={sort} />
              </tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-left font-medium"><ProfileLink id={r.id} name={r.name}>{TOI_GIAN ? <span title={r.name}>{tenGon(r.name)}</span> : undefined}</ProfileLink></td>
                  {segs.map((seg) => [
                    <td key={seg} className="num r text-right">
                      <SegmentProductHover url={productsUrl(q, seg)} sellerId={r.id} title={`${PRODUCT_SEGMENTS[seg]} · ${r.name}`} note={seg === 'khac' ? KHAC_WHY : undefined} empty={!r[seg] && !r[`${seg}N`]}>{(TOI_GIAN ? short : shortMoney)(r[seg])}</SegmentProductHover>
                      <span className="mt-1 ml-auto block h-1 rounded-full" style={{ width: `${Math.max(2, r[seg] / max * 100)}%`, background: COLOR[seg], opacity: r[seg] ? 1 : 0.15 }} />
                    </td>,
                    <td key={`${seg}N`} className="num r text-right text-ink-2"><SegmentProductHover url={productsUrl(q, seg)} sellerId={r.id} title={`${PRODUCT_SEGMENTS[seg]} · ${r.name}`} note={seg === 'khac' ? KHAC_WHY : undefined} empty={!r[seg] && !r[`${seg}N`]}>{vi.format(r[`${seg}N`])}</SegmentProductHover></td>,
                  ])}
                  <td className="num r text-right font-semibold">{(TOI_GIAN ? short : shortMoney)(total(r))}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      </div>
      <SegmentDetail seg={open} label={open ? LABEL[open] : ''} color={open ? COLOR[open] : 'var(--primary)'} card={open ? reports[open] : null} allNet={allNet} allOrders={allOrders} q={q} onClose={() => setOpen(null)} />
    </ChartCard>
  );
}
