'use client';
// Lý do hoàn: kiểu giống các trang khác (anh Vũ 21/10/2026 "trang này lỗi hả": bảng trơn, ô thả xuống, thanh dài kín màn).
import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { ReturnsReport } from '@/lib/reports/return-reasons';
import { TOI_GIAN } from './tg/co';
import { ChoTai, DsSo, DsThanh, ONho, The, TheLon, TheTab } from './tg/manh';
import { VaoKhe } from './tg/khe';
import { Package, Users, Wallet } from 'lucide-react';
import { PeriodToolbar, PosChips } from './overview-view';
import { usePeriod } from './period-store';
import { usePosIds } from './pos-store';
import { useTeam } from './team-store';
import { useApi } from './use-api';
import { Th, EmptyState, ErrorBox, PageHeader, SegmentedControl, Skeleton, TableWrap, money, posName, shortMoney, vi } from './ui-kit';

type Dim = 'reasons' | 'byPos' | 'bySeller' | 'byProduct';
const DIMS: { value: Dim; label: string }[] = [{ value: 'reasons', label: 'Lý do' }, { value: 'byPos', label: 'POS' }, { value: 'bySeller', label: 'Người lên đơn' }, { value: 'byProduct', label: 'Sản phẩm chính' }];

export function ReturnsView({ onOpen }: { onOpen: () => void }) {
  const period = usePeriod(), { start, end } = period, [posIds, setPosIds] = usePosIds(), team = useTeam();
  const [dimension, setDimension] = useState<Dim>('reasons');
  const { data, loading, error, reload } = useApi<ReturnsReport>('/api/reports/returns?' + new URLSearchParams({ start, end, posIds: posIds.join(','), team }), { keep: false });
    const totalNet = data ? data.reasons.reduce((s, r) => s + r.net, 0) : 0;
  const bang = (dim: Dim) => {
    const rows = data ? data[dim] : [], top = Math.max(1, ...rows.map((r) => r.orders)), label = (l: string) => dim === 'byPos' ? posName(l) : l;
    return <TableWrap><table className="tbl">
        <thead><tr><Th className="text-left">{DIMS.find((d) => d.value === dim)!.label}</Th><Th className="n">Số đơn</Th><Th className="text-left">Tỉ lệ</Th><Th className="n">Tiền hàng</Th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.label}>
          <td className="min-w-40 text-left">{dim === 'reasons'
            ? <button type="button" aria-label={row.label} className="text-left font-semibold text-ink hover:text-primary hover:underline tap" title="Mở Đơn nguồn ở nhóm Hoàn" onClick={onOpen}>{row.label}</button>
            : <span className="font-semibold">{label(row.label)}</span>}</td>
          <td className="n font-semibold">{vi.format(row.orders)}</td>
          <td className="w-[40%] text-left" aria-label={`${row.rate.toFixed(1).replace('.', ',')}%`}><span className="flex items-center gap-2"><span aria-hidden="true" className="block h-2 flex-1 overflow-hidden rounded-full bg-surface-3"><i className={`block h-full rounded-full ${TOI_GIAN ? 'bg-primary' : 'bg-t-orange'}`} style={{ width: `${row.orders / top * 100}%` }} /></span><span className="num w-12 text-right text-ink-2">{row.rate.toFixed(1).replace('.', ',')}%</span></span></td>
          <td className="n">{money(row.net)}</td>
        </tr>)}</tbody>
      </table></TableWrap>;
  };
  if (TOI_GIAN) return (
    <div className="tg-kpi">
      <PageHeader title="Lý do hoàn" subtitle="Đơn hoàn trong kỳ theo ngày hoàn, lý do lấy từ Pancake. Lọc ngày tạo mở rộng 60 ngày trước kỳ." />
      <PeriodToolbar preset={period.preset} start={start} end={end} onPreset={period.setPreset} onStart={period.setStart} onEnd={period.setEnd} />
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {!data ? !error && <ChoTai /> : <>
        <div className="tg-luoi tg-hs-luoi" aria-busy={loading}><div className="tg-hang1">
          <TheLon icon={Undo2} ten="Đơn hoàn" so={vi.format(data.total)} i={`Đơn hoàn trong kỳ theo ngày hoàn.${data.limited ? ' Đã giới hạn 5.000 đơn mới nhất.' : ''}`} onClick={onOpen}>
            <div className="tg-mot rong mt-auto"><DsThanh ds={data.reasons.slice(0, 4).map((r) => ({ key: r.label, ten: <span title={r.label}>{r.label}</span>, so: vi.format(r.orders), ti: r.rate, dam: true, phu: `${Math.round(r.rate)}%` }))} /></div>
          </TheLon>
          <ONho icon={Wallet} ten="Tiền hàng" so={shortMoney(totalNet)} goi="Tiền hàng của các đơn hoàn, đã trừ giảm giá." />
          <ONho icon={Undo2} ten="Mỗi đơn" so={data.total ? shortMoney(totalNet / data.total) : '—'} goi="Tiền hàng chia số đơn hoàn." />
          <ONho icon={Users} ten="Người lên đơn" so={vi.format(data.bySeller.length)} phu="có đơn hoàn" goi="Số người lên đơn có đơn hoàn trong kỳ." />
          <ONho icon={Package} ten="Sản phẩm" so={vi.format(data.byProduct.length)} phu="bị hoàn" goi="Số sản phẩm chính trong các đơn hoàn." />
          <The lop="tg-viec" ten="Theo POS">{data.total ? <DsSo ds={data.byPos.slice(0, 5).map((r) => ({ ten: posName(r.label), so: vi.format(r.orders), phu: `${Math.round(r.rate)}%`, goi: money(r.net) }))} /> : <p className="tg-trong">Không có đơn hoàn.</p>}</The>
        </div></div>
        {data.total > 0 && <TheTab id="bang-ly-do-hoan" tabs={DIMS.map((d) => ({ id: d.value, ten: d.label, so: data[d.value].length, noi: bang(d.value) }))} />}
      </>}
    </div>
  );
  return <section className="space-y-4" aria-label="Lý do hoàn">
    <PageHeader title="Lý do hoàn" subtitle="Đơn hoàn trong kỳ theo ngày hoàn, lý do lấy từ Pancake. Lọc ngày tạo mở rộng 60 ngày trước kỳ." />
    <PeriodToolbar preset={period.preset} start={start} end={end} onPreset={period.setPreset} onStart={period.setStart} onEnd={period.setEnd} />
    <PosChips posIds={posIds} onChange={setPosIds} />
    {error && <ErrorBox error={error} onRetry={reload} />}
    {loading && !data && <Skeleton className="h-64 w-full" />}
    {data && <section id="bang-ly-do-hoan" className="card flex flex-col gap-4 p-4">
      {data.limited && <output className="notice">Đã giới hạn 5.000 đơn hoàn mới nhất trong kỳ.</output>}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <span className="grid size-8 place-items-center self-center rounded-lg bg-t-orange-bg text-t-orange"><Undo2 size={16} aria-hidden="true" /></span>
          <span className="num text-2xl font-semibold tracking-[-.02em] text-ink">{vi.format(data.total)} <span className="text-sm font-medium text-ink-3">đơn hoàn</span></span>
          <span className="num text-sm text-ink-2">{shortMoney(totalNet)}</span>
        </div>
        <SegmentedControl<Dim> size="sm" ariaLabel="Nhóm theo" value={dimension} onChange={setDimension} options={DIMS} />
      </header>
      {!data.total ? <EmptyState text="Không có đơn hoàn trong kỳ" /> : bang(dimension)}
      {dimension === 'reasons' && data.total > 0 && <p className="text-[11.5px] text-ink-3">Bấm lý do để mở danh sách đơn hoàn.</p>}
    </section>}
  </section>;
}
