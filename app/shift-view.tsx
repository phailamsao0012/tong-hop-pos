'use client';

// Trong ngày · chốt nóng: số nhận / số chốt nóng theo SĐT trong khung giờ, so với cùng ca hôm qua,
// diễn biến theo giờ, hoạt động xác nhận mới nhất, hiệu suất nhân viên trong ca và cảnh báo.
import { usePosIds } from './pos-store';
import { rateLevel } from '@/lib/reports/metrics';
import { ICON } from './icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PosBadge } from './pos-badge';
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Clock, Info, RefreshCw, ShoppingCart, Users, Wallet, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { PosChips } from './overview-view';
import { useTeam } from './team-store';
import { useApi } from './use-api';
import { TOI_GIAN } from './tg/co';
import { ChoTai, CotNgay, DsSo, ONho, The, TheLon, TheTab, tenGon } from './tg/manh';
import { VaoKhe } from './tg/khe';
import { ONgay } from './tg/o-ngay';
import { NutChon } from './tg/nut-loc';
import { StaleChip } from './stale-chip';
import { ShiftStatesCard, type OrderStates } from './shift-states';
import { Th, ChartCard, Definitions, ErrorBox, EmptyState, KpiCard, PageHeader, ProgressBar, SegmentedControl, SkeletonKpis, SkeletonTable, StatusChip, SyncPill, TableWrap, Toolbar, delta, dt, money, pct, posName, posVar, short, shortMoney, timeOnly, toast, useMotionOK, vi } from './ui-kit';

type Staff = { employeeId: string; name: string; department: string | null; received: number; closed: number; rate: number | null; hotOrders: number; hotValue: number; activityOrders: number; activityValue: number; pending: number; posIds: string[]; yesterday: { received: number; closed: number; rate: number | null } | null; assignedHidden?: boolean; shiftHours?: string | null };
type Shift = {
  date: string; shift: string; hours: { start: number; end: number }; shifts: Record<string, [number, number]>; isToday: boolean; generatedAt: string; syncedAt: string | null;
  total: { received: number; closed: number; hotOrders: number; hotValue: number; activityOrders: number; activityValue: number; rate: number | null };
  yesterday: Shift['total'];
  hourly: { hour: string; received: number; closed: number; value: number; closedOrders?: number; openOrders?: number }[];
  orderStates?: OrderStates;
  staff: Staff[];
  feed: { id: string; orderId: string; posId: string; posName: string; phone: string | null; customer: string | null; closer: string; at: string; net: number }[];
  alerts: { kind: string; level: 'high' | 'medium'; title: string; detail: string; at: string | null }[];
  definitions: Record<string, string>;
};
type StaffSort = 'received' | 'closed' | 'rate' | 'pending';
const SHIFT_LABELS: Record<string, string> = { night: 'Ca đêm 00:00 – 08:00', morning: 'Ca sáng 08:00 – 12:00', afternoon: 'Ca chiều 12:00 – 17:00', evening: 'Ca tối 17:00 – 22:00', day: 'Cả ngày 00:00 – 24:00', personal: 'Ca cá nhân (giờ của từng người)' };
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const STAFF_SORTS: { value: StaffSort; label: string }[] = [{ value: 'received', label: 'Số nhận' }, { value: 'closed', label: 'Số chốt' }, { value: 'rate', label: 'Tỷ lệ' }, { value: 'pending', label: 'Chưa chốt' }];
const FRESH_MS = 15 * 60000;
/** Màu tỷ lệ chốt: ≥ 50% tốt, 40–50% cần chú ý, dưới 40% thấp. */
const rateTone = (rate: number | null) => ({ good: 'text-good', warn: 'text-warn', bad: 'text-bad' })[rateLevel(rate)];

/** Bề rộng thực của khung biểu đồ (ResizeObserver) để quyết định có in nhãn số trên cột hay không. */
function useElementWidth() {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => setWidth(Math.round(entries[0]?.contentRect.width ?? 0)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, width] as const;
}

export function ShiftView() {
  const today = todayVn();
  const team = useTeam();
  const motionOn = useMotionOK();
  const [date, setDate] = useState(today);
  const [shift, setShift] = useState('auto');
  const [posIds, setPosIds] = usePosIds();
  const [staffSort, setStaffSort] = useState<StaffSort>('received');

  // Số lần trước hiện ngay (useApi đọc bản lưu trong trình duyệt), đổi ngày / ca / POS thì tải lại; tự làm mới mỗi 2 phút khi tab đang mở.
  const url = useMemo(() => `/api/reports/shift?${new URLSearchParams({ date, shift, posIds: posIds.join(','), team })}`, [date, shift, posIds, team]);
  const { data, at, stale, loading, error, reload } = useApi<Shift>(url, { refreshMs: 2 * 60000 });
  // "Cập nhật ngay": báo toast khi lượt tải thủ công xong (thành công hay lỗi).
  const manualRef = useRef(false);
  const update = () => { manualRef.current = true; reload(); };
  useEffect(() => {
    if (loading || !manualRef.current) return;
    manualRef.current = false;
    if (error) toast('Không cập nhật được số liệu ca.', { kind: 'error' });
    else toast(`Đã cập nhật số liệu ca · đồng bộ Pancake ${timeOnly(data?.syncedAt)}`);
  }, [loading, error, data]);
  const busy = loading && !stale;

  const t = data?.total, y = data?.yesterday;
  const staff = useMemo(() => [...(data?.staff ?? [])].sort((a, b) => staffSort === 'rate' ? (b.rate ?? -1) - (a.rate ?? -1) : b[staffSort] - a[staffSort]), [data, staffSort]);
  const maxReceived = Math.max(1, ...staff.map((s) => s.received));
  // Dòng tổng của bảng nhân viên: cộng số nhận / chốt / chưa chốt / giá trị chốt; tỷ lệ = tổng chốt ÷ tổng nhận; hôm qua gộp tương tự.
  const staffTotal = useMemo(() => {
    const hidden = staff.some((s) => s.assignedHidden);
    const received = staff.reduce((a, s) => a + s.received, 0), closed = staff.reduce((a, s) => a + s.closed, 0);
    const yRec = staff.reduce((a, s) => a + (s.yesterday?.received ?? 0), 0), yClosed = staff.reduce((a, s) => a + (s.yesterday?.closed ?? 0), 0);
    return {
      hidden, received, closed, rate: received ? closed / received * 100 : null,
      yesterday: hidden || !staff.some((s) => s.yesterday) ? null : { received: yRec, closed: yClosed, rate: yRec ? yClosed / yRec * 100 : null },
      hotValue: staff.reduce((a, s) => a + s.hotValue, 0), pending: staff.reduce((a, s) => a + s.pending, 0),
    };
  }, [staff]);
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00+07:00`).getDay()];
  const shiftLabel = data ? SHIFT_LABELS[data.shift] : '';
  const hoursInShift = data ? Math.max(1, data.hours.end - data.hours.start) : 1;
  const fresh = !!data?.syncedAt && Date.now() - Date.parse(data.syncedAt) < FRESH_MS;
  const live = !!data?.isToday && fresh;
  const period = `${shiftLabel} · ${dt(`${date}T00:00:00+07:00`)}`;
  const tip = (current: string, previous: string, definition?: string) => ({ period, current, previous, previousLabel: 'Cùng ca hôm qua', definition });

  // Nhãn số trên cột: chỉ in khi mỗi cột đủ chỗ cho chữ số lớn nhất (nếu không, nhãn hai cột cùng giờ đè lên nhau) — tooltip vẫn đủ số.
  const [chartRef, chartW] = useElementWidth();
  const hourly = data?.hourly ?? [];
  const maxDigits = Math.max(1, ...hourly.map((h) => Math.max(vi.format(h.received).length, vi.format(h.closed).length)));
  const slot = hourly.length ? (chartW - 48) / hourly.length : 0;
  const showLabels = chartW > 0 && slot / 2 >= maxDigits * 6.4 + 8;

  const bangNguoi = data && (
              <ChartCard id="nhan-vien-trong-ca" icon={Users} title="Nhân viên trong ca" subtitle="So với cùng ca hôm qua"
                action={<SegmentedControl ariaLabel="Sắp xếp nhân viên theo" size="sm" value={staffSort} onChange={setStaffSort} options={STAFF_SORTS} />}>
                {staff.length ? (
                  <TableWrap maxHeight="30rem" sticky minWidth={720}>
                    <table className={`tbl ${TOI_GIAN ? 'tg-hep' : ''}`}>
                      <thead><tr><Th className="n">#</Th><Th>Nhân viên</Th><Th>POS phụ trách</Th><Th className="n">Số đã nhận</Th><Th>Khối lượng</Th><Th className="n">Số đã chốt</Th><Th className="n">Tỷ lệ chốt</Th><Th className="n">Hôm qua</Th><Th className="n">Giá trị chốt</Th><Th className="n">Chưa chốt</Th></tr></thead>
                      <tbody>
                        {staff.map((s, i) => (
                          <tr key={s.employeeId}>
                            <td className="n mut text-xs">{i + 1}</td>
                            <td className="font-medium">{TOI_GIAN ? tenGon(s.name) : s.name}<div className="text-[11px] font-normal text-ink-3">{TOI_GIAN ? '' : s.department ?? ''}{data.shift === 'personal' && <span className="num ml-1.5 rounded bg-tint-2 px-1 py-px text-[11px] font-semibold text-primary">{s.shiftHours ?? 'cả ngày'}</span>}</div></td>
                            <td className={`text-xs ${TOI_GIAN ? 'max-w-[330px] whitespace-normal' : ''}`}>{s.posIds.map((id) => <span key={id} className="mr-1.5 inline-block whitespace-nowrap"><PosBadge posId={id} size={16} className="mr-1" />{posName(id)}</span>)}</td>
                            <td className="n">{s.assignedHidden ? '—' : vi.format(s.received)}</td>
                            <td>{s.assignedHidden ? <span className="text-xs text-ink-4">Chỉ GĐ xem</span> : <ProgressBar value={s.received} max={maxReceived} size="sm" width={72} />}</td>
                            <td className="n">{vi.format(s.closed)}</td>
                            <td className={`n ${s.assignedHidden ? 'mut' : rateTone(s.rate)}`}>{s.assignedHidden ? '—' : pct(s.rate)}</td>
                            <td className="n mut text-xs">{s.yesterday ? `${pct(s.yesterday.rate)} (${s.yesterday.closed}/${s.yesterday.received})` : '—'}</td>
                            <td className="n">{money(s.hotValue)}</td>
                            <td className="n">{s.pending ? <StatusChip tone={s.pending >= 20 ? 'red' : s.pending >= 10 ? 'orange' : 'gray'}>{vi.format(s.pending)}</StatusChip> : <span className="mut">0</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot><tr className="font-semibold [&>td]:bg-surface-2">
                        <td className="n mut text-xs">Σ</td>
                        <td>Tổng · <span className="num">{staff.length}</span> người</td>
                        <td />
                        <td className="n">{staffTotal.hidden ? '—' : vi.format(staffTotal.received)}</td>
                        <td />
                        <td className="n">{vi.format(staffTotal.closed)}</td>
                        <td className={`n ${staffTotal.hidden ? 'mut' : rateTone(staffTotal.rate)}`}>{staffTotal.hidden ? '—' : pct(staffTotal.rate)}</td>
                        <td className="n mut text-xs">{staffTotal.yesterday ? `${pct(staffTotal.yesterday.rate)} (${staffTotal.yesterday.closed}/${staffTotal.yesterday.received})` : '—'}</td>
                        <td className="n">{money(staffTotal.hotValue)}</td>
                        <td className="n">{vi.format(staffTotal.pending)}</td>
                      </tr></tfoot>
                    </table>
                  </TableWrap>
                ) : <EmptyState text="Chưa có đơn tạo trong khung giờ này." />}
              </ChartCard>
  );
  const xacNhan = data && (
              <ChartCard id="xac-nhan-moi-nhat" icon={Zap} title="Xác nhận mới nhất" subtitle="Trong ca">
                {data.feed.length ? (
                  <ul className="max-h-[22rem] space-y-1.5 overflow-auto overscroll-contain">
                    {data.feed.map((f) => (
                      <li key={f.id} className="reveal-row flex items-start gap-2.5 rounded-lg border border-line bg-surface p-2.5 transition-[background-color,border-color] duration-[var(--dur)] ease-[var(--ease)] hover:border-line-3 hover:bg-surface-2">
                        <span className="mt-1.5 inline-block size-2 shrink-0 rounded-full bg-good" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px]">Đơn <strong className="num">#{f.orderId}</strong> đã được xác nhận <span className="num text-xs text-ink-3">· {money(f.net)}</span></div>
                          <div className="truncate text-xs text-ink-3">{f.closer} · <PosBadge posId={f.posId} size={14} className="align-middle" /> {f.posName}{f.customer ? ` · ${f.customer}` : ''}</div>
                        </div>
                        <span className="num shrink-0 text-xs text-ink-3">{timeOnly(f.at)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState text="Chưa có đơn nào được xác nhận trong ca." />}
              </ChartCard>
  );
  if (TOI_GIAN) {
    const truoc = (n: string) => `Cùng ca hôm qua ${n}.`;
    return (
      <div className="tg-kpi">
        <PageHeader eyebrow={`${weekday}, ${dt(`${date}T00:00:00+07:00`)}`} title="Trong ngày · chốt nóng" subtitle="So với cùng ca hôm qua. Trang tự làm mới 2 phút một lần." badge={<StaleChip stale={stale} at={at} loading={loading} error={data ? error : null} onRetry={update} />} />
        <VaoKhe ten="hanh-dong">
          <NutChon icon={Clock} ten="Ca" value={shift} macDinh="auto" options={[{ value: 'auto', label: data ? shiftLabel.replace(/\s*[(\d].*$/, '') : 'Ca hiện tại', goi: shiftLabel }, ...Object.entries(SHIFT_LABELS).map(([value, label]) => ({ value, label }))]} onChange={setShift} />
          <ONgay ten="Ngày" value={date} max={today} onChange={setDate} />
        </VaoKhe>
        <PosChips posIds={posIds} onChange={setPosIds} />
        {error && !data && <ErrorBox error={error} onRetry={reload} />}
        {!data || !t || !y ? !error && <ChoTai /> : <>
          <div className="tg-luoi tg-hs-luoi" aria-busy={busy || undefined}><div className="tg-hang1">
            <TheLon icon={ShoppingCart} ten="Số nhận" so={vi.format(t.received)} d={delta(t.received, y.received)} kem={`${vi.format(Math.round(t.received / hoursInShift))} mỗi giờ`} i={`${data.definitions.received} ${truoc(vi.format(y.received))} Cột nhạt là số nhận, cột đậm là số chốt.`}>
              <CotNgay nhan="Số nhận và số chốt theo giờ" ds={hourly.map((h) => ({ key: h.hour, v: h.closed, nen: h.received, goi: `${h.hour}: nhận ${vi.format(h.received)}, chốt ${vi.format(h.closed)}, ${shortMoney(h.value)}` }))} dau={`${data.hours.start}h`} cuoi={`${data.hours.end}h`} />
            </TheLon>
            <ONho icon={Zap} ten="Số chốt" so={vi.format(t.closed)} d={delta(t.closed, y.closed)} phu={`${vi.format(Math.round(t.closed / hoursInShift))} mỗi giờ`} goi={`${data.definitions.closed} ${truoc(vi.format(y.closed))}`} />
            <ONho icon={ICON.rate} ten="Tỷ lệ chốt" so={pct(t.rate)} diem d={t.rate !== null && y.rate !== null ? t.rate - y.rate : null} phanTram={t.rate} goi={`Số chốt chia số nhận của đơn tạo trong ca. ${truoc(pct(y.rate))}`} />
            <ONho icon={ICON.closed} ten="Đơn chốt" so={vi.format(t.hotOrders)} d={delta(t.hotOrders, y.hotOrders)} goi={`${data.definitions.activity} ${vi.format(t.activityOrders)} đơn xác nhận trong ca, mọi nguồn. ${truoc(vi.format(y.hotOrders))}`} />
            <ONho icon={Wallet} ten="Giá trị đơn" so={shortMoney(t.hotValue)} d={delta(t.hotValue, y.hotValue)} goi={`${data.definitions.value} Không phải doanh thu Pancake. ${truoc(money(y.hotValue))}`} />
            <The lop="tg-viec" ten="Cảnh báo">{data.alerts.length ? <DsSo ds={data.alerts.slice(0, 5).map((a) => ({ ten: a.title, so: a.at ? timeOnly(a.at) : '', lop: a.level === 'high' ? 'text-bad' : '', goi: a.detail }))} /> : <p className="tg-trong">Không có.</p>}</The>
          </div></div>
          <TheTab ids={{ 'xac-nhan-moi-nhat': 'xac-nhan' }} tabs={[
            { id: 'nguoi', ten: 'Nhân viên', so: staff.length, noi: bangNguoi },
            { id: 'xac-nhan', ten: 'Vừa xác nhận', so: data.feed.length, noi: xacNhan },
            { id: 'don', ten: 'Đã chốt, chưa chốt', noi: data.orderStates ? <ShiftStatesCard data={data.orderStates} hourly={hourly} info={data.definitions.states} /> : <EmptyState text="Chưa có đơn tạo trong ca." /> },
            data.alerts.length > 5 && { id: 'canh-bao', ten: 'Cảnh báo', so: data.alerts.length, noi: <ul className="m-0 list-none divide-y divide-line p-0">{data.alerts.map((a, i) => <li key={i} className="flex gap-3 py-2 text-[13px]"><b className={`w-48 shrink-0 font-semibold ${a.level === 'high' ? 'text-bad' : ''}`}>{a.title}</b><span className="flex-1 text-ink-2">{a.detail}</span>{a.at && <span className="num text-ink-3">{timeOnly(a.at)}</span>}</li>)}</ul> },
          ]} />
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${weekday}, ${dt(`${date}T00:00:00+07:00`)}`} title="Trong ngày · chốt nóng" subtitle="Số nhận, chốt nóng theo SĐT · so với cùng ca hôm qua"
        badge={data || error ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {data && <StatusChip tone="green"><Clock size={11} />{shiftLabel}</StatusChip>}
            {live && (
              <StatusChip tone="lime" className="pl-1.5">
                <span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-good" style={{ animation: 'pulse 1.6s var(--ease) infinite' }} />
                Trực tiếp
              </StatusChip>
            )}
            <StaleChip stale={stale} at={at} loading={loading} error={data ? error : null} onRetry={reload} />
          </span>
        ) : null}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SyncPill lastSyncAt={data?.syncedAt} state={data ? (fresh ? 'ok' : 'bad') : 'warn'}
              detail={<span className="block whitespace-normal">{fresh ? 'Đồng bộ Pancake còn mới (dưới 15 phút).' : 'Đồng bộ Pancake đã cũ hơn 15 phút — số liệu có thể thiếu.'} Trang tự làm mới mỗi 2 phút; báo cáo dựng lúc {timeOnly(data?.generatedAt)}.</span>} />
            <Button onClick={update} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />{loading ? 'Đang cập nhật…' : 'Cập nhật ngay'}</Button>
          </div>
        } />
      <Toolbar>
        <span className="px-1 text-xs font-semibold text-ink-2">Ngày</span>
        <Input aria-label="Ngày" type="date" className="w-auto" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span className="px-1 text-xs font-semibold text-ink-2">Ca</span>
        <Select value={shift} items={{ auto: 'Ca hiện tại (tự chọn)', ...SHIFT_LABELS }} onValueChange={(v) => setShift(String(v))}>
          <SelectTrigger className="min-w-52" aria-label="Ca làm việc"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Ca hiện tại (tự chọn)</SelectItem>
            {Object.entries(SHIFT_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
      </Toolbar>
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {!data && !error && (
        <>
          <SkeletonKpis count={5} className="xl:grid-cols-5" />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <ChartCard id="theo-gio" icon={Clock} title="Theo giờ" subtitle="Số nhận và số chốt theo giờ tạo đơn" loading><div className="h-64" /></ChartCard>
            <ChartCard id="xac-nhan-moi-nhat" icon={Zap} title="Xác nhận mới nhất" subtitle="Trong ca" loading><div className="h-40" /></ChartCard>
          </div>
          <ChartCard id="nhan-vien-trong-ca" icon={Users} title="Nhân viên trong ca" subtitle="So với cùng ca hôm qua"><SkeletonTable rows={6} cols={8} /></ChartCard>
        </>
      )}
      {data && t && y && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5 transition-opacity duration-[var(--dur)]" aria-busy={busy || undefined}>

            <KpiCard icon={ShoppingCart} tone="green" label="Số đã nhận" value={vi.format(t.received)} countUp rawValue={t.received} format={(n) => vi.format(Math.round(n))}
              delta={delta(t.received, y.received)} deltaLabel="So với cùng ca hôm qua" note={`TB ${vi.format(Math.round(t.received / hoursInShift))} số/giờ · hôm qua ${vi.format(y.received)}`}
              tooltip={tip(`${vi.format(t.received)} số`, `${vi.format(y.received)} số`, data.definitions.received)} />
            <KpiCard icon={Zap} tone="teal" label="Số đã chốt" value={vi.format(t.closed)} countUp rawValue={t.closed} format={(n) => vi.format(Math.round(n))}
              delta={delta(t.closed, y.closed)} deltaLabel="So với cùng ca hôm qua" note={`TB ${vi.format(Math.round(t.closed / hoursInShift))} số/giờ · hôm qua ${vi.format(y.closed)}`}
              tooltip={tip(`${vi.format(t.closed)} số`, `${vi.format(y.closed)} số`, data.definitions.closed)} />
            <KpiCard icon={ICON.rate} tone="blue" label="Tỷ lệ chốt nóng" value={pct(t.rate)} delta={t.rate !== null && y.rate !== null ? t.rate - y.rate : null} deltaLabel="điểm % so với cùng ca hôm qua" note={`${vi.format(t.closed)} / ${vi.format(t.received)} số`}
              tooltip={tip(`${pct(t.rate)} (${vi.format(t.closed)}/${vi.format(t.received)})`, `${pct(y.rate)} (${vi.format(y.closed)}/${vi.format(y.received)})`, 'Tỷ lệ chốt nóng = số chốt ÷ số nhận của đơn tạo trong khung giờ (theo ngày tạo đơn); chênh lệch tính bằng điểm %.')} />
            <KpiCard icon={ICON.closed} tone="orange" label="Số đơn chốt nóng" value={vi.format(t.hotOrders)} countUp rawValue={t.hotOrders} format={(n) => vi.format(Math.round(n))}
              delta={delta(t.hotOrders, y.hotOrders)} deltaLabel="So với cùng ca hôm qua" note={`${vi.format(t.activityOrders)} đơn xác nhận trong ca (mọi nguồn)`}
              tooltip={tip(`${vi.format(t.hotOrders)} đơn`, `${vi.format(y.hotOrders)} đơn`, data.definitions.activity)} />
            <KpiCard icon={Wallet} tone="purple" label="Giá trị hiện tại đơn chốt" value={shortMoney(t.hotValue)} countUp rawValue={t.hotValue} format={shortMoney}
              delta={delta(t.hotValue, y.hotValue)} deltaLabel="So với cùng ca hôm qua" note={<span className="inline-flex items-center gap-1"><Info size={11} />Không phải doanh thu Pancake</span>}
              tooltip={tip(money(t.hotValue), money(y.hotValue), data.definitions.value)} />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <ChartCard id="theo-gio" icon={Clock} title="Theo giờ" subtitle="Số nhận và số chốt theo giờ tạo đơn" info={`${data.definitions.received} ${data.definitions.closed}`}>
                <div ref={chartRef} className="w-full">
                  <ChartContainer className="h-64 w-full aspect-auto" config={{ received: { label: 'Số đã nhận', color: 'var(--chart-bar)' }, closed: { label: 'Đơn đã chốt', color: 'var(--primary)' } }}>
                    <BarChart data={hourly} barGap={3} barCategoryGap="22%" margin={{ top: showLabels ? 16 : 6, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="hour" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} tick={{ fontSize: 10.5, fill: 'var(--ink-3)' }} />
                      <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} tick={{ fontSize: 10.5, fill: 'var(--ink-3)' }} />
                      <ChartTooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltipContent formatter={(value, name, item) => <span className="flex w-full justify-between gap-4"><span>{name === 'received' ? 'Số đã nhận' : 'Đơn đã chốt'}</span><strong className="num">{vi.format(Number(value))}{name === 'closed' ? ` · ${shortMoney(item.payload?.value ?? 0)}` : ''}</strong></span>} />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey="received" fill="var(--color-received)" radius={[4, 4, 0, 0]} isAnimationActive={motionOn}>
                        {showLabels && <LabelList dataKey="received" position="top" fontSize={10.5} fill="var(--ink-3)" className="num" formatter={(v) => Number(v) ? vi.format(Number(v)) : ''} />}
                      </Bar>
                      <Bar dataKey="closed" fill="var(--color-closed)" radius={[4, 4, 0, 0]} isAnimationActive={motionOn}>
                        {showLabels && <LabelList dataKey="closed" position="top" fontSize={10.5} fill="var(--ink)" className="num" formatter={(v) => Number(v) ? vi.format(Number(v)) : ''} />}
                      </Bar>
                    </BarChart>
                  </ChartContainer>
                </div>
                {!showLabels && hourly.length > 0 && <p className="mt-1 text-[11px] text-ink-4">Rê chuột / chạm vào cột để xem số từng giờ.</p>}
              </ChartCard>
              {bangNguoi}
            </div>
            <div className="space-y-4">
              {xacNhan}
              <ChartCard id="canh-bao-ca" icon={AlertTriangle} title="Cảnh báo" subtitle="Chốt thấp · quá tải · đồng bộ">
                {data.alerts.length ? (
                  <ul className="space-y-2">
                    {data.alerts.map((a, i) => (
                      <li key={i} tabIndex={0} className={`rounded-xl border p-3 transition-[transform,box-shadow,border-color] duration-[var(--dur)] ease-[var(--ease)] hover:-translate-y-0.5 hover:shadow-raise focus-visible:-translate-y-0.5 focus-visible:shadow-raise ${a.level === 'high' ? 'border-bad/25 bg-bad-bg hover:border-bad/50' : 'border-warn/25 bg-warn-bg hover:border-warn/50'}`}>
                        <div className="flex items-center justify-between gap-2"><span className={`flex items-center gap-1.5 text-[13px] font-semibold ${a.level === 'high' ? 'text-bad' : 'text-warn'}`}><AlertTriangle size={14} />{a.title}</span>{a.at && <span className="num text-xs text-ink-3">{timeOnly(a.at)}</span>}</div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-2">{a.detail}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="notice ok"><CheckCircle2 size={15} className="mt-0.5 shrink-0" />Không có cảnh báo. Mọi thứ đang ổn.</p>}
              </ChartCard>
            </div>
          </div>
          <ShiftStatesCard data={data.orderStates} hourly={hourly} info={data.definitions.states} />
          <Definitions items={data.definitions} />
        </>
      )}
    </div>
  );
}
