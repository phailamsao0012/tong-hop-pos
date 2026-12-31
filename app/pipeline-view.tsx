'use client';

// Vận hành đơn theo nhân viên: từ đơn chốt → xuất kho → gửi hàng → đã nhận / hoàn / hủy, giống bảng kho làm tay.
import { hasMixedDept } from '@/lib/shared/mixed-dept';
import { locPos, usePosIds } from './pos-store';
import { usePeriod } from './period-store';
import { TOI_GIAN } from './tg/co';
import { ChoTai, DsSo, DsThanh, ONho, The, TheLon, TheTab } from './tg/manh';
import { NutChon, NutXuat } from './tg/nut-loc';
import { VaoKhe } from './tg/khe';
import { ICON } from './icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PosBadge } from './pos-badge';
import { CheckCircle2, Clock, Layers, PackageCheck, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { POS } from '@/lib/shared/report-model';
import { PeriodToolbar, PosChips } from './overview-view';
import { OrderOriginFilter, useOrderOrigin } from './order-origin-filter';
import { useTeam } from './team-store';
import { useApi } from './use-api';
import { StaleChip } from './stale-chip';
import { ShippingLines } from './shipping-lines';
import { Th, ChartCard, ErrorBox, EmptyState, Funnel, PageHeader, SegmentedControl, SkeletonTable, SortTh, StatusChip, TableWrap, dmy, money, pct, posName, posVar, shortMoney, toast, vi, type SortState } from './ui-kit';
import { useCoNguoi } from './quyen-xem';
import { saveXlsx } from '@/app/save-xlsx';

type Bucket = { orders: number; net: number; gross: number };
type BucketKey = 'closed' | 'processing' | 'shipping' | 'delivered' | 'returned' | 'cancelled' | 'shipped' | 'confirmed' | 'packing' | 'waiting' | 'other' | 'unconfirmed' | 'pending';
type Buckets = Record<BucketKey, Bucket>;
type Report = {
  period: { start: string; end: string }; basis: 'confirmed' | 'created'; total: Buckets;
  byEmployee: { sellerId: string; name: string; department: string | null; posIds: string[]; buckets: Buckets }[];
  byPos: { posId: string; posName: string; buckets: Buckets }[];
  departments: string[]; definitions: Record<string, string>;
};
type ColGroup = 'orders' | 'money' | 'rate';
const rate = (a: number, b: number) => b ? a / b * 100 : null;
const COLS: { key: string; label: string; group: ColGroup; get: (b: Buckets) => number | null; money?: boolean; tone?: string }[] = [
  { key: 'closed', label: 'Đơn chốt', group: 'orders', get: (b) => b.closed.orders },
  { key: 'processing', label: 'Chưa xuất kho', group: 'orders', get: (b) => b.processing.orders },
  { key: 'shipped', label: 'Đã xuất đi', group: 'orders', get: (b) => b.shipped.orders },
  { key: 'shipping', label: 'Đang giao', group: 'orders', get: (b) => b.shipping.orders },
  { key: 'delivered', label: 'Đã nhận', group: 'orders', get: (b) => b.delivered.orders },
  { key: 'returned', label: 'Hoàn', group: 'orders', get: (b) => b.returned.orders },
  { key: 'cancelled', label: 'Hủy', group: 'orders', get: (b) => b.cancelled.orders },
  { key: 'successRate', label: '% thành công', group: 'rate', get: (b) => rate(b.delivered.orders, b.shipped.orders) },
  { key: 'shippingRate', label: '% đang giao', group: 'rate', get: (b) => rate(b.shipping.orders, b.shipped.orders) },
  { key: 'returnRate', label: 'Tỷ lệ hoàn', group: 'rate', get: (b) => rate(b.returned.orders, b.shipped.orders) },
  { key: 'shipRate', label: 'Chuyển hàng/chốt', group: 'rate', get: (b) => rate(b.shipped.orders, b.closed.orders) },
  { key: 'closedNet', label: 'Doanh thu chốt', group: 'money', get: (b) => b.closed.net, money: true },
  { key: 'shippedNet', label: 'Doanh thu xuất đi', group: 'money', get: (b) => b.shipped.net, money: true },
  { key: 'deliveredNet', label: 'Doanh thu thành công', group: 'money', get: (b) => b.delivered.net, money: true },
  { key: 'aov', label: 'GTTB đơn chốt (AOV)', group: 'money', get: (b) => b.closed.orders ? b.closed.net / b.closed.orders : null, money: true },
  { key: 'shippingNet', label: 'Đang giao (tiền)', group: 'money', get: (b) => b.shipping.net, money: true },
  { key: 'returnedNet', label: 'Doanh thu hoàn', group: 'money', get: (b) => b.returned.net, money: true },
  { key: 'successMoneyRate', label: '% thành công (tiền)', group: 'rate', get: (b) => rate(b.delivered.net, b.shipped.net) },
  { key: 'returnMoneyRate', label: 'Tỷ lệ hoàn (tiền)', group: 'rate', get: (b) => rate(b.returned.net, b.shipped.net) },
  { key: 'shipMoneyRate', label: 'Chuyển hàng/chốt (tiền)', group: 'rate', get: (b) => rate(b.shipped.net, b.closed.net) },
];
// Nhóm cột hiện trong bảng nhân viên (chỉ là bộ lọc hiển thị; xuất Excel luôn đủ cột).
const GROUP_META: Record<ColGroup, { label: string; cls: string }> = { orders: { label: 'Số đơn', cls: 'text-primary' }, rate: { label: 'Tỷ lệ', cls: 'text-t-blue' }, money: { label: 'Tiền', cls: 'text-t-orange' } };
const GROUP_OPTIONS: { value: 'all' | ColGroup; label: string }[] = [{ value: 'all', label: 'Tất cả' }, { value: 'orders', label: 'Số đơn' }, { value: 'rate', label: 'Tỷ lệ' }, { value: 'money', label: 'Tiền' }];
const BASIS_OPTIONS: { value: 'confirmed' | 'created'; label: string; title: string }[] = [{ value: 'confirmed', label: 'Giờ chốt đơn', title: 'Theo giờ chốt đơn (như Pancake)' }, { value: 'created', label: 'Ngày tạo đơn', title: 'Theo ngày tạo đơn' }];

export function PipelineView() {
  const coNguoi = useCoNguoi();
  const team = useTeam();
  const { orderOrigin, marketerId } = useOrderOrigin(team);
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const [basis, setBasis] = useState<'confirmed' | 'created'>('confirmed');
  const [department, setDepartment] = useState('all');
  const [sortKey, setSortKey] = useState('closed');
  const [colGroup, setColGroup] = useState<'all' | ColGroup>(TOI_GIAN ? 'orders' : 'all');
  // Số lần trước hiện ngay (useApi đọc bản lưu trong trình duyệt); đổi kỳ / POS / cách tính thì tải lại, request cũ bị hủy.
  const url = useMemo(() => `/api/reports/pipeline?${new URLSearchParams({ start, end, posIds: posIds.join(','), basis, team, orderOrigin, marketerId })}`, [start, end, posIds, basis, team, orderOrigin, marketerId]);
  const { data: report, at, stale, loading, error, reload } = useApi<Report>(url, { keep: false });
  // "Tải lại": báo toast khi lượt tải thủ công xong (thành công hay lỗi).
  const manualRef = useRef(false);
  const update = () => { manualRef.current = true; reload(); };
  useEffect(() => {
    if (loading || !manualRef.current) return;
    manualRef.current = false;
    if (error) toast('Không tải lại được báo cáo.', { kind: 'error' });
    else toast('Đã cập nhật báo cáo vận hành đơn');
  }, [loading, error, report]);
  const busy = loading && !stale;

  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sortKey) ?? COLS[0];
    return (report?.byEmployee ?? []).filter((e) => department === 'all' || (department === '__none' ? !e.department : e.department === department))
      .sort((a, b) => (col.get(b.buckets) ?? -1) - (col.get(a.buckets) ?? -1));
  }, [report, department, sortKey]);
  const totals = useMemo(() => {
    const t: Buckets = Object.fromEntries((Object.keys(report?.total ?? {}) as BucketKey[]).map((k) => [k, { orders: 0, net: 0, gross: 0 }])) as Buckets;
    if (!rows.length && department === 'all' && report) return report.total; // Tài khoản không có người bán nào trong phạm vi: chỉ có số tổng.
    for (const e of rows) for (const k of Object.keys(t) as BucketKey[]) { t[k].orders += e.buckets[k].orders; t[k].net += e.buckets[k].net; t[k].gross += e.buckets[k].gross; }
    return t;
  }, [rows, report, department]);
  const T = report ? totals : null;
  const cell = (c: typeof COLS[number], b: Buckets) => { const v = c.get(b); return c.group === 'rate' ? pct(v) : c.money ? money(v) : vi.format(v ?? 0); };
  const shownCols = colGroup === 'all' ? COLS : COLS.filter((c) => c.group === colGroup);
  // Nhóm tiêu đề (Số đơn / Tỷ lệ / Tiền) theo thứ tự cột đang hiện, để hàng tiêu đề trên gộp đúng số cột.
  const headGroups = shownCols.reduce<{ group: ColGroup; span: number }[]>((acc, c) => { const last = acc[acc.length - 1]; if (last && last.group === c.group) last.span++; else acc.push({ group: c.group, span: 1 }); return acc; }, []);
  // Tiêu đề cột bấm được (SortTh): luôn giảm dần theo cột đã chọn, khớp với ô "Sắp xếp".
  const sort: SortState = { key: sortKey, desc: true, toggle: (k) => setSortKey(String(k)), mark: () => '' };

  const exportExcel = async () => {
    if (!report) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const header = ['Nhân viên', 'Bộ phận', 'POS', ...COLS.map((c) => c.label)];
    const line = (name: string, dept: string, pos: string, b: Buckets) => [name, dept, pos, ...COLS.map((c) => { const v = c.get(b); return c.group === 'rate' ? (v === null ? '' : Number(v.toFixed(2))) : Math.round(v ?? 0); })];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [`Vận hành đơn theo nhân viên · ${report.period.start} → ${report.period.end} · ${basis === 'confirmed' ? 'theo giờ chốt' : 'theo ngày tạo'}`], [],
      header, ...rows.map((e) => line(e.name, e.department ?? '', e.posIds.map((id) => POS.find((p) => p.id === id)?.name ?? id).join(', '), e.buckets)), line('Tổng', '', '', totals),
    ]), 'Theo nhân viên');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['POS', ...COLS.map((c) => c.label)], ...report.byPos.map((p) => line(p.posName, '', '', p.buckets).filter((_, i) => i !== 1 && i !== 2)), line('Tổng', '', '', report.total).filter((_, i) => i !== 1 && i !== 2)]), 'Theo POS');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(Object.entries(report.definitions).map(([k, v]) => [k, v])), 'Cách tính');
    saveXlsx(XLSX, wb, `van-hanh-don_${report.period.start}_${report.period.end}.xlsx`, { ten: 'Vận hành đơn', loc: locPos(posIds) });
    toast('Đã xuất Excel vận hành đơn');
  };

  const period = `${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)}`;

  // Cột Bộ phận chỉ hiện khi bảng trộn nhiều bộ phận (anh Vũ 16/12/2026).
  const mixedDept = hasMixedDept(rows);
  const bangPos = report && T && (
            <ChartCard id="van-hanh-theo-pos" icon={PackageCheck} title="Theo POS" subtitle="Cùng bộ lọc kỳ và bộ phận (bộ phận áp cho bảng nhân viên)">
              <TableWrap minWidth={640}>
                <table className="tbl">
                  <thead><tr><Th>POS</Th><Th className="n">Chốt</Th><Th className="n">Xuất đi</Th><Th className="n">Đã nhận</Th><Th className="n">% TC</Th><Th className="n">Hoàn</Th><Th className="n">% hoàn</Th><Th className="n">Hủy</Th><Th className="n">DT thành công</Th></tr></thead>
                  <tbody>
                    {report.byPos.map((p) => (
                      <tr key={p.posId}>
                        <td className="font-medium"><PosBadge posId={p.posId} size={16} className="mr-2 align-middle" />{p.posName}</td>
                        <td className="n">{vi.format(p.buckets.closed.orders)}</td><td className="n">{vi.format(p.buckets.shipped.orders)}</td><td className="n text-primary">{vi.format(p.buckets.delivered.orders)}</td>
                        <td className="n">{pct(rate(p.buckets.delivered.orders, p.buckets.shipped.orders))}</td><td className="n">{vi.format(p.buckets.returned.orders)}</td><td className="n">{pct(rate(p.buckets.returned.orders, p.buckets.shipped.orders))}</td>
                        <td className="n">{vi.format(p.buckets.cancelled.orders)}</td><td className="n">{money(p.buckets.delivered.net)}</td>
                      </tr>
                    ))}
                    {!report.byPos.length && <tr><td colSpan={9} className="py-4 text-center text-xs text-ink-3">Không có đơn trong kỳ.</td></tr>}
                  </tbody>
                  {report.byPos.length > 1 && (
                    <tfoot>
                      <tr><td>Tổng</td><td className="n">{vi.format(report.total.closed.orders)}</td><td className="n">{vi.format(report.total.shipped.orders)}</td><td className="n">{vi.format(report.total.delivered.orders)}</td>
                        <td className="n">{pct(rate(report.total.delivered.orders, report.total.shipped.orders))}</td><td className="n">{vi.format(report.total.returned.orders)}</td><td className="n">{pct(rate(report.total.returned.orders, report.total.shipped.orders))}</td>
                        <td className="n">{vi.format(report.total.cancelled.orders)}</td><td className="n">{money(report.total.delivered.net)}</td></tr>
                    </tfoot>
                  )}
                </table>
              </TableWrap>
            </ChartCard>
  );
  const bangNguoi = report && T && (
          <ChartCard id="van-hanh-theo-nhan-vien" icon={CheckCircle2} title={`Theo nhân viên · ${rows.length} người`} subtitle={`${report.definitions.shipped} ${report.definitions.rates}${TOI_GIAN ? ` ${report.definitions.basis} Tỷ lệ hoàn trên 10% màu đỏ, thành công từ 85% màu xanh.` : ''}`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl ariaLabel="Nhóm cột hiển thị" size="sm" value={colGroup} onChange={setColGroup} options={GROUP_OPTIONS} />
                <Select value={sortKey} items={Object.fromEntries(COLS.map((c) => [c.key, c.label]))} onValueChange={(v) => setSortKey(String(v))}>
                  <SelectTrigger className="min-w-48 text-xs" aria-label="Sắp xếp theo"><span className="text-ink-3">Sắp xếp:</span>&nbsp;<SelectValue /></SelectTrigger>
                  <SelectContent>{COLS.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            }>
            {rows.length ? (
              <TableWrap maxHeight="40rem" sticky stickyFirst minWidth={colGroup === 'all' ? 1280 : 720}>
                <table className="tbl sticky-first">
                  <thead>
                    {/* Hàng nhóm cột không dính (tránh đè lên hàng tên cột khi cuộn); hàng tên cột dính đầu bảng. */}
                    <tr className="[&>th]:static [&>th]:py-1"><th aria-hidden="true" />{mixedDept && <th aria-hidden="true" />}{headGroups.map((g, i) => <Th key={i} colSpan={g.span} className={`text-center ${GROUP_META[g.group].cls}`}>{GROUP_META[g.group].label}</Th>)}</tr>
                    <tr><Th>Họ và tên</Th>{mixedDept && <Th>Bộ phận</Th>}{shownCols.map((c) => <SortTh key={c.key} k={c.key} label={c.label} sort={sort} />)}</tr>
                  </thead>
                  <tbody>
                    {rows.map((e, i) => (
                      <tr key={e.sellerId || 'none'}>
                        <td className="font-medium"><span className="num mr-1.5 inline-block w-5 text-right text-xs text-ink-4">{i + 1}</span>{e.name}<div className="pl-[26px] text-[11px] font-normal text-ink-3">{TOI_GIAN && e.posIds.length > 1 ? <span title={e.posIds.map(posName).join(', ')}>{e.posIds.length} cửa hàng</span> : e.posIds.map((id) => <span key={id} className="mr-1.5"><PosBadge posId={id} size={14} className="mr-0.5" />{posName(id)}</span>)}</div></td>
                        {mixedDept && <td className="mut text-xs">{e.department ?? '—'}</td>}
                        {shownCols.map((c) => {
                          const v = c.get(e.buckets);
                          const bad = (c.key === 'returnRate' || c.key === 'returnMoneyRate') && (v ?? 0) > 10;
                          const good = (c.key === 'successRate' || c.key === 'successMoneyRate') && (v ?? 0) >= 85;
                          const key = c.key === sortKey;
                          return <td key={c.key} className={`n ${key ? 'bg-tint-2/60' : ''} ${bad ? 'text-bad' : good ? 'text-good' : c.key === 'closed' || c.key === 'delivered' || c.key === 'deliveredNet' ? 'text-ink' : 'text-ink-2'}`}>{cell(c, e.buckets)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td>Tổng</td>{mixedDept && <td />}{shownCols.map((c) => <td key={c.key} className="n">{cell(c, totals)}</td>)}</tr>
                  </tfoot>
                </table>
              </TableWrap>
            ) : <EmptyState text="Không có nhân viên có đơn trong kỳ với bộ lọc này." />}
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-3" hidden={TOI_GIAN}>{report.definitions.basis} <StatusChip tone="red">Đỏ: tỷ lệ hoàn trên 10%</StatusChip> <StatusChip tone="green">Xanh: thành công từ 85%</StatusChip></p>
          </ChartCard>
  );
  if (TOI_GIAN) {
    const chua = [['pending', 'Chờ xác nhận'], ['confirmed', 'Đã xác nhận'], ['packing', 'Đang đóng hàng'], ['waiting', 'Chờ chuyển hàng'], ['other', 'Chờ hàng, in']] as const;
    return (
      <div className="tg-kpi">
        <PageHeader eyebrow={period} title="Vận hành đơn" subtitle="Chốt, xuất kho, gửi hàng, đã nhận, hoàn, hủy" badge={<StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} />} />
        <VaoKhe ten="hanh-dong">
          <NutChon icon={Clock} ten="Tính theo" value={basis} macDinh="confirmed" options={BASIS_OPTIONS} onChange={setBasis} />
          {report && <NutChon icon={Layers} ten="Bộ phận" value={department} macDinh="all" options={[{ value: 'all', label: 'Mọi bộ phận' }, ...report.departments.map((d) => ({ value: d, label: d })), { value: '__none', label: 'Chưa có bộ phận' }]} onChange={setDepartment} />}
          <NutXuat disabled={!report} ds={[{ ten: 'Vận hành đơn (Excel)', chay: () => void exportExcel() }]} />
        </VaoKhe>
        <PosChips posIds={posIds} onChange={setPosIds} />
        <OrderOriginFilter team={team} />
        {error && !report && <ErrorBox error={error} onRetry={reload} />}
        {!report || !T ? !error && <ChoTai /> : <>
          <div className="tg-luoi tg-hs-luoi" aria-busy={busy}><div className="tg-hang1">
            <TheLon icon={CheckCircle2} ten={basis === 'confirmed' ? 'Đơn chốt' : 'Đơn đã chốt'} so={vi.format(T.closed.orders)} kem={shortMoney(T.closed.net)} i={`${report.definitions.flow ?? ''} Doanh số trước giảm giá ${shortMoney(T.closed.gross)}.${basis === 'created' && T.unconfirmed.orders ? ` Còn ${vi.format(T.unconfirmed.orders)} đơn chưa chốt.` : ''}`}>
              <div className="tg-mot mt-auto"><DsThanh ds={([['xuat', 'Đã xuất đi', T.shipped.orders], ['nhan', 'Đã nhận', T.delivered.orders]] as const).map(([key, ten, n]) => ({ key, ten, so: vi.format(n), ti: rate(n, T.closed.orders) ?? 0, dam: true, phu: pct(rate(n, T.closed.orders), 0), goi: `${pct(rate(n, T.closed.orders))} đơn chốt` }))} /></div>
            </TheLon>
            <ONho icon={PackageCheck} ten="Thành công" so={pct(rate(T.delivered.orders, T.shipped.orders))} phu={`${vi.format(T.delivered.orders)} đơn nhận`} goi="Đơn đã nhận chia đơn đã xuất đi." />
            <ONho icon={Truck} ten="Đang giao" so={vi.format(T.shipping.orders)} phu={shortMoney(T.shipping.net)} goi={`${pct(rate(T.shipping.orders, T.shipped.orders))} đơn đã xuất. Shipper đã lấy, chưa giao xong.`} />
            <ONho icon={ICON.returned} ten="Hoàn" so={vi.format(T.returned.orders)} phu={`${pct(rate(T.returned.orders, T.shipped.orders))} đơn xuất`} goi={`Giá trị ${shortMoney(T.returned.gross)}, theo tổng giá sản phẩm.`} />
            <ONho icon={ICON.cancelled} ten="Hủy sau chốt" so={vi.format(T.cancelled.orders)} phu={`${pct(rate(T.cancelled.orders, T.closed.orders))} đơn chốt`} goi="Đơn bị hủy sau khi đã chốt." />
            <The lop="tg-viec" ten="Chưa xuất kho" i="Đơn đã chốt, shipper chưa lấy.">
              <DsSo ds={chua.map(([k, ten]) => ({ ten, so: vi.format(T[k].orders), phu: shortMoney(T[k].net) }))} />
            </The>
          </div></div>
          <TheTab tabs={[
            (coNguoi('sale') || coNguoi('cskh')) && { id: 'nguoi', ten: 'Nhân viên', so: rows.length, noi: bangNguoi },
            { id: 'pos', ten: 'Cửa hàng', noi: bangPos },
            { id: 'van-chuyen', ten: 'Dòng sản phẩm', noi: <ShippingLines start={start} end={end} posIds={posIds} basis={basis} team={team} /> },
          ]} />
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={period} title="Vận hành đơn theo nhân viên" subtitle="Chốt → xuất kho → gửi hàng → đã nhận / hoàn / hủy"
        badge={<StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} />}
        actions={<Button onClick={exportExcel} disabled={!report}>Xuất Excel</Button>} />
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset}
        onStart={setStart} onEnd={setEnd} loading={loading} onReload={update}
        extra={
          <>
            <span className="px-1 text-xs font-semibold text-ink-2">Tính theo</span>
            <SegmentedControl ariaLabel="Tính theo" size="sm" value={basis} onChange={setBasis} options={BASIS_OPTIONS} />
            {report && (
              <>
                <span className="px-1 text-xs font-semibold text-ink-2">Bộ phận</span>
                <Select value={department} items={{ all: 'Tất cả bộ phận', ...Object.fromEntries(report.departments.map((d) => [d, d])), __none: 'Chưa có bộ phận' }} onValueChange={(v) => setDepartment(String(v))}>
                  <SelectTrigger className="min-w-40" aria-label="Bộ phận"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Tất cả bộ phận</SelectItem>{report.departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}<SelectItem value="__none">Chưa có bộ phận</SelectItem></SelectContent>
                </Select>
              </>
            )}
          </>
        } />
      <PosChips posIds={posIds} onChange={setPosIds} />
      <OrderOriginFilter team={team} />
      {error && !report && <ErrorBox error={error} onRetry={reload} />}
      {!report && !error && (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <ChartCard id="hanh-trinh-don" icon={Truck} title="Hành trình đơn trong kỳ" loading><div className="h-48" /></ChartCard>
            <ChartCard id="van-hanh-theo-pos" icon={PackageCheck} title="Theo POS"><SkeletonTable rows={6} cols={6} /></ChartCard>
          </div>
          <ChartCard id="van-hanh-theo-nhan-vien" icon={CheckCircle2} title="Theo nhân viên"><SkeletonTable rows={8} cols={8} /></ChartCard>
        </>
      )}
      {report && T && (
        <>
          {/* Bỏ số lặp (đợt S, anh ok 06/12/2026): bỏ hàng thẻ đầu, mọi số ở hành trình đơn bên dưới (đơn chốt, đã xuất, đã nhận, từng trạng thái chưa xuất, đang giao, hoàn, hủy sau chốt). */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <ChartCard id="hanh-trinh-don" icon={Truck} title="Hành trình đơn trong kỳ" subtitle={report.definitions.flow}>
              <Funnel steps={[
                { label: basis === 'confirmed' ? 'Đơn chốt' : 'Đơn tạo trong kỳ đã chốt', value: T.closed.orders, note: `${shortMoney(T.closed.net)} · doanh số ${shortMoney(T.closed.gross)}${basis === 'created' && T.unconfirmed.orders ? ` · ${vi.format(T.unconfirmed.orders)} chưa chốt` : ''}` },
                { label: 'Đã xuất đi (shipper đã lấy)', value: T.shipped.orders, note: '% = đã xuất ÷ đơn chốt' },
                { label: 'Đã nhận', value: T.delivered.orders, note: '% thành công = đã nhận ÷ đã xuất' },
              ]} />
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                {([['pending', 'Chờ xác nhận'], ['confirmed', 'Đã xác nhận'], ['packing', 'Đang đóng hàng'], ['waiting', 'Chờ chuyển hàng'], ['other', 'Chờ hàng / in']] as const).map(([k, l]) => (
                  <div key={k} className="rounded-lg bg-surface-2 p-2.5 transition-colors duration-[var(--dur)] ease-[var(--ease)] hover:bg-surface-3">
                    <div className="truncate text-[11px] text-ink-3" title={l}>{l}</div>
                    <div className="num text-lg leading-tight text-ink">{vi.format(T[k].orders)}</div>
                    <div className="num text-[11px] text-ink-3">{shortMoney(T[k].net)}</div>
                  </div>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs transition-opacity duration-[var(--dur)]" aria-busy={busy || undefined}>
                {([
                  ['Đang giao', T.shipping.orders, `${pct(rate(T.shipping.orders, T.shipped.orders))} đơn đã xuất · ${shortMoney(T.shipping.net)}`, 'Đang giao = shipper đã lấy, chưa giao xong; % tính trên đơn đã xuất đi.'],
                  ['Hoàn', T.returned.orders, `Tỷ lệ hoàn ${pct(rate(T.returned.orders, T.shipped.orders))} · ${shortMoney(T.returned.gross)}`, 'Tỷ lệ hoàn = hoàn ÷ đã xuất đi; tiền hoàn tính theo doanh số (tổng giá sản phẩm).'],
                  ['Hủy sau chốt', T.cancelled.orders, `${pct(rate(T.cancelled.orders, T.closed.orders))} đơn chốt`, 'Hủy = đơn bị hủy sau khi đã chốt; % tính trên đơn chốt.'],
                ] as const).map(([l, n, note, tip]) => (
                  <div key={l} title={tip} className="rounded-lg bg-surface-2 p-2.5">
                    <div className="truncate text-[11px] text-ink-3">{l}</div>
                    <div className="num text-lg leading-tight text-ink">{vi.format(n)}</div>
                    <div className="num text-[11px] text-ink-3">{note}</div>
                  </div>
                ))}
              </div>
            </ChartCard>
            {bangPos}
          </div>
          <ShippingLines start={start} end={end} posIds={posIds} basis={basis} team={team} />
          {bangNguoi}
        </>
      )}
    </div>
  );
}
