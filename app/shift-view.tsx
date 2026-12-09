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
import { StaleChip } from './stale-chip';
import { ShiftStatesCard, type OrderStates } from './shift-states';
import { CanXemStrip, DuoSpark, KPI_TIGHT, PageHeadMoi, WhySheet, tileGrid, type CanXemItem, type WhySpec } from './trang-moi';
import { Th, ChartCard, Definitions, ErrorBox, EmptyState, FoldBlock, KpiCard, PageHeader, ProgressBar, SegmentedControl, SkeletonKpis, SkeletonTable, StatusChip, SyncPill, TableWrap, Toolbar, delta, dt, money, pct, posName, posVar, short, shortMoney, timeOnly, toast, useMotionOK, vi, barRadius } from './ui-kit';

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

export function ShiftView({ uiMoi = false }: { /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới, tắt thì y như cũ. */ uiMoi?: boolean } = {}) {
  // Giao diện mới: khung "Vì sao ra số này" đang mở (null = đóng).
  const [why, setWhy] = useState<WhySpec | null>(null);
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

  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const badgeEl = () => (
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
  );
  const actionsEl = () => (
          <div className="flex flex-wrap items-center gap-2">
            <SyncPill lastSyncAt={data?.syncedAt} state={data ? (fresh ? 'ok' : 'bad') : 'warn'}
              detail={<span className="block whitespace-normal">{fresh ? 'Đồng bộ Pancake còn mới (dưới 15 phút).' : 'Đồng bộ Pancake đã cũ hơn 15 phút — số liệu có thể thiếu.'} Trang tự làm mới mỗi 2 phút; báo cáo dựng lúc {timeOnly(data?.generatedAt)}.</span>} />
            <Button onClick={update} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />{loading ? 'Đang cập nhật…' : 'Cập nhật ngay'}</Button>
          </div>
  );
  const dayBar = () => (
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
  );
  const hourCard = (data: Shift) => (
              <ChartCard id="theo-gio" icon={Clock} title="Theo giờ" subtitle="Số nhận và số chốt theo giờ tạo đơn" info={`${data.definitions.received} ${data.definitions.closed}`}>
                <div ref={chartRef} className="w-full">
                  <ChartContainer className="h-64 w-full aspect-auto" config={{ received: { label: 'Số đã nhận', color: 'var(--chart-bar)' }, closed: { label: 'Đơn đã chốt', color: 'var(--primary)' } }}>
                    <BarChart data={hourly} barGap={3} barCategoryGap="22%" margin={{ top: showLabels ? 16 : 6, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="hour" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} tick={{ fontSize: 10.5, fill: 'var(--ink-3)' }} />
                      <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} tick={{ fontSize: 10.5, fill: 'var(--ink-3)' }} />
                      <ChartTooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltipContent formatter={(value, name, item) => <span className="flex w-full justify-between gap-4"><span>{name === 'received' ? 'Số đã nhận' : 'Đơn đã chốt'}</span><strong className="num">{vi.format(Number(value))}{name === 'closed' ? ` · ${shortMoney(item.payload?.value ?? 0)}` : ''}</strong></span>} />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey="received" fill="var(--color-received)" radius={barRadius([4, 4, 0, 0])} isAnimationActive={motionOn}>
                        {showLabels && <LabelList dataKey="received" position="top" fontSize={10.5} fill="var(--ink-3)" className="num" formatter={(v) => Number(v) ? vi.format(Number(v)) : ''} />}
                      </Bar>
                      <Bar dataKey="closed" fill="var(--color-closed)" radius={barRadius([4, 4, 0, 0])} isAnimationActive={motionOn}>
                        {showLabels && <LabelList dataKey="closed" position="top" fontSize={10.5} fill="var(--ink)" className="num" formatter={(v) => Number(v) ? vi.format(Number(v)) : ''} />}
                      </Bar>
                    </BarChart>
                  </ChartContainer>
                </div>
                {!showLabels && hourly.length > 0 && <p className="mt-1 text-[11px] text-ink-4">Rê chuột / chạm vào cột để xem số từng giờ.</p>}
              </ChartCard>
  );
  const staffCard = (data: Shift) => (
              <ChartCard id="nhan-vien-trong-ca" icon={Users} title="Nhân viên trong ca" subtitle="So với cùng ca hôm qua"
                action={<SegmentedControl ariaLabel="Sắp xếp nhân viên theo" size="sm" value={staffSort} onChange={setStaffSort} options={STAFF_SORTS} />}>
                {staff.length ? (
                  <TableWrap maxHeight="30rem" sticky minWidth={720}>
                    <table className="tbl">
                      <thead><tr><Th className="n">#</Th><Th>Nhân viên</Th><Th>POS phụ trách</Th><Th className="n">Số đã nhận</Th><Th>Khối lượng</Th><Th className="n">Số đã chốt</Th><Th className="n">Tỷ lệ chốt</Th><Th className="n">Hôm qua</Th><Th className="n">Giá trị chốt</Th><Th className="n">Chưa chốt</Th></tr></thead>
                      <tbody>
                        {staff.map((s, i) => (
                          <tr key={s.employeeId}>
                            <td className="n mut text-xs">{i + 1}</td>
                            <td className="font-medium">{s.name}<div className="text-[11px] font-normal text-ink-3">{s.department ?? ''}{data.shift === 'personal' && <span className="num ml-1.5 rounded bg-tint-2 px-1 py-px text-[11px] font-semibold text-primary">{s.shiftHours ?? 'cả ngày'}</span>}</div></td>
                            <td className="text-xs">{s.posIds.map((id) => <span key={id} className="mr-1.5"><PosBadge posId={id} size={16} className="mr-1" />{posName(id)}</span>)}</td>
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
  const feedCard = (data: Shift, fold?: { storageKey: string; summary?: string }) => (
              <ChartCard id="xac-nhan-moi-nhat" collapse={fold} icon={Zap} title="Xác nhận mới nhất" subtitle="Trong ca">
                {data.feed.length ? (
                  <ul className="max-h-[22rem] space-y-1.5 overflow-auto overscroll-contain">
                    {data.feed.map((f) => (
                      <li key={f.id} data-ui="round" className="reveal-row flex items-start gap-2.5 rounded-lg border border-line bg-surface p-2.5 transition-[background-color,border-color] duration-[var(--dur)] ease-[var(--ease)] hover:border-line-3 hover:bg-surface-2">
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
  const alertsCard = (data: Shift, fold?: { storageKey: string; summary?: string }) => (
              <ChartCard id="canh-bao-ca" collapse={fold} icon={AlertTriangle} title="Cảnh báo" subtitle="Chốt thấp · quá tải · đồng bộ">
                {data.alerts.length ? (
                  <ul className="space-y-2">
                    {data.alerts.map((a, i) => (
                      <li key={i} tabIndex={0} data-ui="round" className={`rounded-xl border p-3 transition-[transform,box-shadow,border-color] duration-[var(--dur)] ease-[var(--ease)] hover:-translate-y-0.5 hover:shadow-raise focus-visible:-translate-y-0.5 focus-visible:shadow-raise ${a.level === 'high' ? 'border-bad/25 bg-bad-bg hover:border-bad/50' : 'border-warn/25 bg-warn-bg hover:border-warn/50'}`}>
                        <div className="flex items-center justify-between gap-2"><span className={`flex items-center gap-1.5 text-[13px] font-semibold ${a.level === 'high' ? 'text-bad' : 'text-warn'}`}><AlertTriangle size={14} />{a.title}</span>{a.at && <span className="num text-xs text-ink-3">{timeOnly(a.at)}</span>}</div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-2">{a.detail}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="notice ok"><CheckCircle2 size={15} className="mt-0.5 shrink-0" />Không có cảnh báo. Mọi thứ đang ổn.</p>}
              </ChartCard>
  );
  // [hết khối chung]

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trên xuống: đầu trang (PageHeadMoi: ngày, ca; ca · trực tiếp · đồng bộ · cập nhật; POS) → "Cần xem" = chính các cảnh báo của trang
  // (chốt thấp, quá tải, đồng bộ) → một hàng 5 ô số so cùng ca hôm qua (bấm mở "Vì sao ra số này") → Theo giờ → bảng chính Nhân viên trong ca
  // → khối phụ thu gọn: Xác nhận mới nhất, Cảnh báo, trạng thái đơn trong ca, Cách tính.
  if (uiMoi) {
    const scope = `${weekday}, ${dt(`${date}T00:00:00+07:00`)}${shiftLabel ? ` · ${shiftLabel}` : ''} · ${posIds.length <= 3 ? posIds.map(posName).join(', ') : `${vi.format(posIds.length)} POS`} · số nhận, chốt nóng theo SĐT · so với cùng ca hôm qua`;
    const head = <PageHeadMoi title="Trong ngày · chốt nóng" scope={scope} hint="Số nhận, chốt nóng theo SĐT · so với cùng ca hôm qua" tools={dayBar()}
      right={<>{(data || error) && badgeEl()}{actionsEl()}</>} pos={<PosChips posIds={posIds} onChange={setPosIds} />} />;
    if (!data || !t || !y) return <div className="min-w-0 space-y-4">{head}{error ? <ErrorBox error={error} onRetry={reload} /> : <SkeletonKpis count={5} className="lg:grid-cols-5" />}</div>;
    const need: CanXemItem[] = data.alerts.map((a, i) => ({ key: `${a.kind}-${i}`, text: a.title, team: false, gap: a.level === 'high' ? 1 : 0,
      onClick: () => setWhy({ title: a.title, value: a.level === 'high' ? 'Mức cao' : 'Mức vừa', tone: a.level === 'high' ? 'bad' : undefined, scope, definition: a.detail }) }));
    const cmp = (label: string, cur: string, prev: string, definition: string, extra: { label: string; value: string }[] = []): WhySpec => ({ title: label, value: cur, previous: prev, scope, rows: extra, definition });
    const k = (s: string) => `ui-moi:shift:${s}`;
    return (
      <div className="min-w-0 space-y-4">
        {head}
        <CanXemStrip items={need} note="Cảnh báo của trang: chốt thấp · quá tải · đồng bộ" />
        <div className={tileGrid(5)} aria-busy={busy || undefined}>
          <KpiCard icon={ShoppingCart} tone="green" label="Số đã nhận trong ca" className={KPI_TIGHT} value={vi.format(t.received)} delta={delta(t.received, y.received)} deltaLabel="so cùng ca hôm qua"
            note={`TB ${vi.format(Math.round(t.received / hoursInShift))} số/giờ · hôm qua ${vi.format(y.received)}`} chart={<DuoSpark cur={hourly.map((h) => h.received)} />}
            onClick={() => setWhy(cmp('Số đã nhận', `${vi.format(t.received)} số`, `${vi.format(y.received)} số`, data.definitions.received, [{ label: 'Trung bình mỗi giờ', value: vi.format(Math.round(t.received / hoursInShift)) }]))} />
          <KpiCard icon={Zap} tone="teal" label="Số đã chốt trong ca" className={KPI_TIGHT} value={vi.format(t.closed)} delta={delta(t.closed, y.closed)} deltaLabel="so cùng ca hôm qua"
            note={`TB ${vi.format(Math.round(t.closed / hoursInShift))} số/giờ · hôm qua ${vi.format(y.closed)}`} chart={<DuoSpark cur={hourly.map((h) => h.closed)} />}
            onClick={() => setWhy(cmp('Số đã chốt', `${vi.format(t.closed)} số`, `${vi.format(y.closed)} số`, data.definitions.closed, [{ label: 'Trung bình mỗi giờ', value: vi.format(Math.round(t.closed / hoursInShift)) }]))} />
          <KpiCard icon={ICON.rate} tone="blue" label="Tỷ lệ chốt nóng" className={KPI_TIGHT} value={pct(t.rate)} delta={t.rate !== null && y.rate !== null ? t.rate - y.rate : null} deltaLabel="điểm so cùng ca hôm qua" note={`${vi.format(t.closed)} / ${vi.format(t.received)} số`}
            onClick={() => setWhy(cmp('Tỷ lệ chốt nóng', pct(t.rate), pct(y.rate), 'Tỷ lệ chốt nóng = số chốt ÷ số nhận của đơn tạo trong khung giờ (theo ngày tạo đơn); chênh lệch tính bằng điểm %.', [{ label: 'Số chốt', value: vi.format(t.closed) }, { label: 'Số nhận', value: vi.format(t.received) }]))} />
          <KpiCard icon={ICON.closed} tone="orange" label="Đơn chốt nóng" className={KPI_TIGHT} value={vi.format(t.hotOrders)} delta={delta(t.hotOrders, y.hotOrders)} deltaLabel="so cùng ca hôm qua" note={`${vi.format(t.activityOrders)} đơn xác nhận trong ca (mọi nguồn)`}
            onClick={() => setWhy(cmp('Đơn chốt nóng', `${vi.format(t.hotOrders)} đơn`, `${vi.format(y.hotOrders)} đơn`, data.definitions.activity, [{ label: 'Đơn xác nhận trong ca (mọi nguồn)', value: vi.format(t.activityOrders) }]))} />
          <KpiCard icon={Wallet} tone="purple" label="Giá trị hiện tại đơn chốt" className={KPI_TIGHT} value={shortMoney(t.hotValue)} delta={delta(t.hotValue, y.hotValue)} deltaLabel="so cùng ca hôm qua" note="Không phải doanh thu Pancake"
            onClick={() => setWhy(cmp('Giá trị hiện tại đơn chốt', money(t.hotValue), money(y.hotValue), data.definitions.value))} />
        </div>
        {hourCard(data)}
        {staffCard(data)}
        <div className="grid min-w-0 gap-3">
          {feedCard(data, { storageKey: k('feed'), summary: `${vi.format(data.feed.length)} đơn` })}
          {alertsCard(data, { storageKey: k('alerts'), summary: data.alerts.length ? `${vi.format(data.alerts.length)} cảnh báo` : 'không có' })}
          <FoldBlock icon={Clock} title="Trạng thái đơn trong ca" storageKey={k('states')}><ShiftStatesCard data={data.orderStates} hourly={hourly} info={data.definitions.states} /></FoldBlock>
          <FoldBlock icon={Info} title="Cách tính" storageKey={k('defs')}><Definitions items={data.definitions} /></FoldBlock>
        </div>
        <WhySheet spec={why} onClose={() => setWhy(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${weekday}, ${dt(`${date}T00:00:00+07:00`)}`} title="Trong ngày · chốt nóng" subtitle="Số nhận, chốt nóng theo SĐT · so với cùng ca hôm qua"
        badge={data || error ? (
          badgeEl()
        ) : null}
        actions={
          actionsEl()
        } />
      {dayBar()}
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
              {hourCard(data)}
              {staffCard(data)}
            </div>
            <div className="space-y-4">
              {feedCard(data)}
              {alertsCard(data)}
            </div>
          </div>
          <ShiftStatesCard data={data.orderStates} hourly={hourly} info={data.definitions.states} />
          <Definitions items={data.definitions} />
        </>
      )}
    </div>
  );
}
