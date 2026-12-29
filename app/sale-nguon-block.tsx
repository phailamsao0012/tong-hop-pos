'use client';

// Bảng "Sale × nguồn MKT" ở Tổng quan Sale (plan 2026-12-07-chot-theo-nguon, anh Vũ 08/12/2026 "ok plan chốt theo nguồn"):
// tỷ lệ chốt từng Sale tách theo team MKT, đỏ dưới 40%. Bấm ô mở danh sách đơn của ô đó, giữ POS, kỳ, phạm vi Sale.
// Cách tính: lib/reports/sale-nguon.ts (đơn tạo trong kỳ, có Marketer; đã chốt ÷ đơn lên, như tỷ lệ chốt mặc định của web).
import { chuNguong, CLOSE_RATE_RED as LOW } from '@/lib/shared/close-rate';
import { useMemo, useState } from 'react';
import { Split } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { STATUS_NAMES } from '@/lib/pancake/order-status';
import { POS } from '@/lib/shared/report-model';
import type { SourceAnalysis } from '@/lib/reports/sale-nguon';
import { ChartCard, EmptyState, SkeletonTable, TableWrap, pct, vi } from './ui-kit';
import { useApi } from './use-api';
import { TOI_GIAN } from './tg/co';

const MIN = 5, GAP = 10;
type Cell = { sellerId: string; seller: string; team: string; teamName: string };
type Orders = { orders: { id: string; pos_id: string; created_at: string; status_code: number; marketer_id: string; closed: number }[] };

function RateCell({ base, closed, onOpen, low, title }: { base: number; closed: number; onOpen: () => void; low?: boolean; title: string }) {
  if (!base) return <td className="n text-ink-4">—</td>;
  const r = closed / base * 100;
  return (
    <td className="n">
      <button type="button" onClick={onOpen} title={title} className={`tap rounded px-1 font-semibold tabular-nums hover:underline ${r < LOW ? 'text-bad' : 'text-ink'} ${low ? 'bg-bad-bg' : ''}`}>
        {pct(r, 0)}
      </button>
      <div className="text-[11px] text-ink-3 tabular-nums">{vi.format(closed)}/{vi.format(base)}</div>
    </td>
  );
}

export function SaleNguonBlock({ q, periodLabel }: { q: string; periodLabel: string }) {
  const api = useApi<SourceAnalysis>(`/api/reports/sale-nguon?${q}`);
  const [cell, setCell] = useState<Cell | null>(null);
  const data = api.data;
  const teams = data?.teams ?? [];
  return (
    <ChartCard icon={Split} title={TOI_GIAN ? 'Tỷ lệ chốt theo nguồn' : 'Sale × nguồn MKT'} subtitle={`${periodLabel} · tỷ lệ chốt từng Sale theo team MKT đưa số · bấm ô xem đơn`}
      info={`Đơn tạo trong kỳ của người bán Sale, chỉ đơn có Marketer; team MKT theo Chia team MKT. Tỷ lệ = đơn đã chốt ÷ đơn lên (như tỷ lệ chốt mặc định của web). Đỏ: dưới ${chuNguong(LOW)}%. Ô nền đỏ: đủ 5 số, dưới ${chuNguong(LOW)}% và thấp hơn mức chung của nguồn từ 10 điểm (điều kiện cảnh báo Zalo).`}>
      {api.loading && !data ? <SkeletonTable rows={4} /> : !data?.sellers.length ? <EmptyState text="Chưa có đơn Sale có Marketer trong kỳ" /> : (
        <TableWrap stickyFirst>
          <table className="tbl">
            <thead>
              <tr>
                <th>Nhân viên</th>
                {teams.map((t) => <th key={t.team} className="n">{t.name}<div className="text-[11px] font-normal text-ink-3">chung {pct(t.rate, 0)}</div></th>)}
                <th className="n">Tổng</th>
              </tr>
            </thead>
            <tbody>
              {data.sellers.map((s) => (
                <tr key={s.sellerId}>
                  <td className="font-semibold">{s.name}</td>
                  {teams.map((t) => {
                    const x = s.sources.find((y) => y.team === t.team);
                    return x
                      ? <RateCell key={t.team} base={x.base} closed={x.closed} low={x.low} title={`${s.name} × ${t.name}: ${x.closed}/${x.base} đơn đã chốt; mức chung nguồn ${pct(x.teamRate, 0)}${x.weak ? ' (nguồn yếu chung)' : ''}`}
                        onOpen={() => setCell({ sellerId: s.sellerId, seller: s.name, team: t.team, teamName: t.name })} />
                      : <td key={t.team} className="n text-ink-4">—</td>;
                  })}
                  <td className="n"><span className={`font-semibold tabular-nums ${s.rate < LOW ? 'text-bad' : ''}`}>{pct(s.rate, 0)}</span><div className="text-[11px] text-ink-3 tabular-nums">{vi.format(s.closed)}/{vi.format(s.base)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {!!data?.weak.length && <p className="mt-2 text-xs text-warn" title={`Mọi Sale có từ ${MIN} số đều dưới ${LOW}%`}>{TOI_GIAN ? <>Nguồn yếu: </> : <>Nguồn yếu chung (mọi Sale có từ {MIN} số đều dưới {LOW}%): </>}{data.weak.map((w) => `${w.name} ${pct(w.rate, 0)}`).join(' · ')}{TOI_GIAN ? '' : '.'}</p>}
      {!TOI_GIAN && <p className="mt-1 text-[11px] text-ink-3">Ô nền đỏ: từ {MIN} số, dưới {LOW}% và thấp hơn mức chung nguồn từ {GAP} điểm.</p>}
      <CellOrders q={q} cell={cell} onClose={() => setCell(null)} />
    </ChartCard>
  );
}

function CellOrders({ q, cell, onClose }: { q: string; cell: Cell | null; onClose: () => void }) {
  const url = useMemo(() => cell ? `/api/reports/sale-nguon?${q}&list=1&sellerId=${encodeURIComponent(cell.sellerId)}&mktTeam=${encodeURIComponent(cell.team)}` : null, [q, cell]);
  const api = useApi<Orders>(url);
  const orders = cell ? api.data?.orders ?? [] : [];
  const pos = new Map<string, string>(POS.map((p) => [p.id, p.name]));
  return (
    <Sheet open={!!cell} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{cell?.seller} × {cell?.teamName}</SheetTitle>
          <SheetDescription>Đơn tạo trong kỳ, có Marketer thuộc nguồn này · {vi.format(orders.filter((o) => o.closed).length)}/{vi.format(orders.length)} đã chốt</SheetDescription>
        </SheetHeader>
        {api.loading && !api.data ? <SkeletonTable rows={6} /> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Mã đơn</th><th>POS</th><th>Tạo lúc</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={`${o.pos_id}:${o.id}`}>
                    <td className="font-mono text-xs">{o.id}</td>
                    <td>{pos.get(o.pos_id) ?? o.pos_id}</td>
                    <td className="tabular-nums">{new Date(o.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</td>
                    <td className={o.closed ? 'text-good' : 'text-ink-3'}>{STATUS_NAMES[o.status_code] ?? o.status_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </SheetContent>
    </Sheet>
  );
}
