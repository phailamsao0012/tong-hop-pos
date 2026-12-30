'use client';

// Cuộc gọi CSKH: mỗi ghi chú trên hồ sơ khách Pancake = một cuộc gọi. Theo nhân viên và theo ngày,
// lọc nhân viên dưới N cuộc/ngày, xem lịch sử từng cuộc (ai, giờ, khách, nội dung, đơn chốt cùng ngày) và xuất Excel.
// Giao diện v2: bảng .tbl sắp xếp ở tiêu đề (SortTh), dòng bấm được bằng bàn phím, sparkline lộ ra khi rê chuột,
// tooltip cách tính trên thẻ KPI, xương khi tải, huỷ request cũ khi đổi bộ lọc / đổi nhân viên.
import { StaffName } from './staff-name';
import { locPos, usePosIds } from './pos-store';
import { usePeriod } from './period-store';
import { ICON } from './icons';
import { CskhFocusBar, useCskhFocus } from './cskh-focus';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { PosBadge } from './pos-badge';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Clock, Database, FileDown, Gauge, Layers, History, PhoneCall, Users } from 'lucide-react';
import { hasMixedDept } from '@/lib/shared/mixed-dept';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { PeriodToolbar, PosChips } from './overview-view';
import { useTeam } from './team-store';
import { useApi } from './use-api';
import { StaleChip } from './stale-chip';
import { DuToiChip } from './du-toi-chip';
import type { DuToi } from '@/lib/reports/du-toi';
import { Th,
  BackfillNotice, ChartCard, Definitions, ErrorBox, EmptyState, HoverReveal, KpiCard, PageHeader, ProgressBar, SegmentedControl, SkeletonKpis, SkeletonTable, SortTh, Sparkline, StatusChip, TableWrap,
  dmy, dt, posVar, short, timeOnly, toast, useMotionOK, vi, type SortState,
} from './ui-kit';
import { saveXlsx } from '@/app/save-xlsx';
import { CallsTeamTable } from './calls-team-table';
import { TOI_GIAN } from './tg/co';
import { ChoTai, CotNgay, DsSo, ONho, The, TheLon, TheTab, tenGon } from './tg/manh';
import { VaoKhe } from './tg/khe';
import { NutChon, NutXuat } from './tg/nut-loc';
import { GoiKhach } from './quyen-xem';
import { DAI_GIO_SO_O, DAI_GIO_TU, NHAN_SOI_TEN, mucTrong, tiLeNgheMay, type NhanSoi } from '@/lib/reports/calls-rules';

// cuoc… (luật đếm cuộc 30/11/2026) tuỳ chọn: số "lần cuối" lưu trên trình duyệt từ bản cũ chưa có; thiếu thì lấy số ghi chú.
type DayStat = { notes: number; customers: number; orders: number; net: number; cuoc?: number; khongNgheMay?: number; goiDuoc?: number };
type StaffRaw = { authorId: string; name: string; department: string | null; assigned: number; notes: number; customers: number; orders: number; net: number; activeDays: number; byDay: Record<string, DayStat>;
  cuoc?: number; khongNgheMay?: number; goiDuoc?: number; canSoi?: number; theoGio?: number[]; gioCoGhiTB?: number | null; quangTrongPhut?: number | null; quangTrongNgay?: string | null; ngayDo?: number; duToiNhan?: string | null };
type Staff = StaffRaw & { calls: number; knm: number; reached: number; flags: number; hours: number[] };
const callsOfDay = (d: DayStat | undefined) => d ? d.cuoc ?? d.notes : 0;
const withCalls = (s: StaffRaw): Staff => {
  const calls = s.cuoc ?? s.notes, knm = s.khongNgheMay ?? 0;
  return { ...s, calls, knm, reached: s.goiDuoc ?? calls - knm, flags: s.canSoi ?? 0, hours: s.theoGio ?? Array.from({ length: DAI_GIO_SO_O }, () => 0) };
};
const pctText = (r: number | null) => r === null ? '—' : `${Math.round(r * 100)}%`;
const oneDecimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
type Backfill = { posId: string; completed: boolean; page: number; done: number; total: number | null; percent: number | null }[];
type Report = { period: { start: string; end: string; days: string[] }; staff: StaffRaw[]; coverage: { /** Tài khoản có phạm vi riêng: máy chủ không gửi số ghi chú của cả công ty. */ rieng?: boolean; customers: number; notes: number; firstNote: string | null; lastFetch: string | null; backfill?: Backfill; pendingCustomers?: number; unknownAuthorNotes?: number; unknownAuthors?: number; duToi?: DuToi | null }; definitions: Record<string, string> };
// Trường luật đếm cuộc (30/11/2026) đều tuỳ chọn: số "lần cuối" lưu trên trình duyệt từ bản cũ không có, không được làm vỡ trang.
type HistoryItem = { id: string; posId: string; posName: string; day: string; createdAt: string; author: string; customer: string; phone: string | null; message: string; source: string; assignedTo: string | null; customerSuccessOrders: number | null; customerPurchased: number | null; orders: { id: string; orderId: string; statusName: string; net: number; confirmedAt: string | null; items: string; seller: string | null }[];
  nhan?: NhanSoi[]; khongNgheMayLan?: number | null; gopVao?: string | null; gopVaoLuc?: string | null; gio?: number | null };
type HistoryDay = { day: string; calls: number; customers: number; orders: number; net: number; aov: number | null;
  cuoc?: number; khongNgheMay?: number; goiDuoc?: number; theoGio?: number[]; gioCoGhi?: number; quangTrongPhut?: number | null; canSoi?: number };
type History = { authorId: string; author: string; period: { start: string; end: string }; duToi?: DuToi | null; days: HistoryDay[]; items: HistoryItem[] };
const SCOPE_LINE = 'Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi';
const knmLabel = (n: number) => n > 1 ? `không nghe máy ${n} lần` : 'không nghe máy';
const gapText = (m: number | null | undefined) => m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60 ? `${m % 60} phút` : ''}`.trim() : `${m} phút`;
/** Quãng trống: từ 60 đến 119 phút màu vàng (--warn), từ 120 phút màu đỏ (--bad), dưới 60 phút không tô. Dùng chung cho bảng và khung Lịch sử. */
function GapBadge({ minutes }: { minutes: number | null | undefined }) {
  if (minutes == null) return <span className="text-ink-4">—</span>;
  const m = mucTrong(minutes), txt = gapText(minutes);
  if (m === 'do') return <span className="num inline-flex whitespace-nowrap rounded-full bg-bad-bg px-2 py-0.5 text-[11px] font-semibold text-bad">{txt}</span>;
  if (m === 'vang') return <span className="num inline-flex whitespace-nowrap rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn">{txt}</span>;
  return <span className="num">{txt}</span>;
}
/** Dải 11 ô 7h–17h: đậm theo số cuộc, ô trắng là trống, ô 12h (nghỉ trưa) gạch chéo; bấm một ô để lọc giờ đó, bấm lại để bỏ. */
function HourStrip({ counts, active, onPick, size = 'md' }: { counts: number[]; active?: number | null; onPick?: (hour: number | null) => void; size?: 'sm' | 'md' }) {
  const max = Math.max(1, ...counts);
  // Ô nhỏ trong bảng: dưới 137.5rem khoảng 10px, khe 1px (11 ô ≤ 120px); từ 137.5rem (2200px) rộng hơn. Dưới 1024px bảng thành thẻ: dải chiếm
  // cả bề ngang thẻ, 11 ô chia đều và có số như khung Lịch sử (trước đó ô nở 32px theo vùng chạm nên bị cắt mất nửa sau).
  const cell = size === 'sm' ? 'h-3.5 w-2.5 text-[9px] max-lg:h-8 max-lg:!min-w-0 max-lg:flex-1 max-lg:text-[11px] min-[137.5rem]:h-4 min-[137.5rem]:w-3.5' : 'h-7 min-w-7 px-1 text-[11px]';
  // Số ba chữ (dòng Tổng) thu nhỏ cho vừa ô, màn quá hẹp hoặc từ 1.000 thì chỉ còn màu.
  const so = (n: number) => (size === 'md' ? n || '' : <span className={`whitespace-nowrap lg:hidden ${n >= 100 ? 'text-[9.5px] tracking-tighter max-[22.5rem]:hidden' : ''}`}>{n && n < 1000 ? n : ''}</span>);
  return (
    <span className={`inline-flex ${size === 'sm' ? 'gap-px max-lg:w-full max-lg:max-w-[26rem] max-lg:gap-0.5 min-[137.5rem]:gap-0.5' : 'gap-0.5'}`} role={onPick ? 'group' : undefined} aria-label="Số cuộc theo giờ 7h–17h">
      {counts.map((n, i) => {
        const hour = DAI_GIO_TU + i, lunch = hour === 12, on = active === hour;
        const style = n ? { background: `color-mix(in oklab, var(--primary) ${Math.round(18 + (n / max) * 72)}%, transparent)` } : undefined;
        const cls = `num inline-flex items-center justify-center rounded-[4px] border ${on ? 'border-ink' : 'border-line'} ${cell} ${n / max > 0.55 ? 'text-white' : 'text-ink-2'} ${!n && lunch ? 'bg-[repeating-linear-gradient(45deg,var(--line)_0_2px,transparent_2px_6px)]' : ''}`;
        const title = `${hour}h${lunch ? ' (nghỉ trưa)' : ''}: ${n} cuộc`;
        return onPick
          ? <button key={hour} type="button" className={`${cls} cursor-pointer`} style={style} title={title} aria-pressed={on} onClick={(e) => { e.stopPropagation(); onPick(on ? null : hour); }}>{so(n)}</button>
          : <span key={hour} className={cls} style={style} title={title}>{so(n)}</span>;
      })}
    </span>
  );
}
type CallSort = 'perDay' | 'calls' | 'reached' | 'reachRate' | 'knm' | 'customers' | 'hoursCovered' | 'gap' | 'assigned' | 'name';
const CALL_SORT_LABELS: Record<CallSort, string> = { perDay: 'Theo ngày (cuộc/khách)', calls: 'Cuộc gọi', reached: 'Gọi được', reachRate: '% nghe máy', knm: 'Không nghe máy', customers: 'Khách đã gọi', hoursCovered: 'Giờ có ghi', gap: 'Quãng trống dài nhất', assigned: 'Data đang cầm', name: 'Tên' };
const sortValue = (s: Staff, k: CallSort, perDay: number): number => {
  switch (k) {
    case 'perDay': return perDay;
    case 'calls': return s.calls;
    case 'reached': return s.reached;
    case 'reachRate': return tiLeNgheMay(s.reached, s.calls) ?? -1;
    case 'knm': return s.knm;
    case 'customers': return s.customers;
    case 'hoursCovered': return s.gioCoGhiTB ?? -1;
    case 'gap': return s.quangTrongPhut ?? -1;
    case 'assigned': return s.assigned;
    default: return 0;
  }
};
/** Dòng bảng bấm được: Tab tới được, Enter / Space mở; phím bấm trên nút con bên trong không kích hoạt dòng. */
const rowKeys = (fn: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.target !== e.currentTarget) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
};

export function CallsView({ canExport = false }: { canExport?: boolean }) {
  const team = useTeam();
  const motionOn = useMotionOK();
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const [threshold, setThreshold] = useState(0);
  const [metric, setMetric] = useState<'calls' | 'customers'>('customers');
  // Nút ẩn cột Data đang cầm (30/09/2026) để chụp gửi nhân viên; nhớ trên trình duyệt này.
  const [hideData, setHideData] = useState(false);
  useEffect(() => { try { setHideData(localStorage.getItem('thp.calls.hideData') === '1'); } catch { /* bỏ qua */ } }, []);
  const toggleHideData = () => setHideData((v) => { try { localStorage.setItem('thp.calls.hideData', v ? '0' : '1'); } catch { /* bỏ qua */ } return !v; });
  const [department, setDepartment] = useState('all');
  // Cá nhân | Theo team (09/12/2026, việc 2): team con ở Chia team.
  const [groupView, setGroupView] = useState<'person' | 'team'>('person');
  const [callSort, setCallSort] = useState<CallSort>('perDay');
  const [callDesc, setCallDesc] = useState(true);
  const [selected, setSelected] = useState<Staff | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [historyState, setHistoryState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const histCtrl = useRef<AbortController | null>(null);
  // Ô giờ đang lọc trong khung Lịch sử (7…17), null = mọi giờ.
  const [hourFilter, setHourFilter] = useState<number | null>(null);

  // Số "lần cuối" hiện ngay từ trình duyệt (useApi), máy chủ trả số mới thì thay; đổi kỳ / POS thì tải lại theo URL mới (request cũ bị huỷ).
  const url = useMemo(() => `/api/reports/calls?${new URLSearchParams({ start, end, posIds: posIds.join(','), team })}`, [start, end, posIds, team]);
  // Kỳ có hôm nay thì tự tải lại 10 phút một lần khi trang đang hiện, để mốc "Đã đếm tới" không đứng yên trên trang mở cả ngày.
  const homNay = todayVn();
  const { data: report, at, stale, loading, error, reload: refetch } = useApi<Report>(url, { refreshMs: start <= homNay && end >= homNay ? 10 * 60000 : 0 });
  // "Tải lại" báo toast khi tải xong không lỗi (như trước).
  const manualRef = useRef(false);
  const reload = () => { manualRef.current = true; refetch(); };
  useEffect(() => { if (!loading && manualRef.current) { manualRef.current = false; if (!error) toast('Đã cập nhật số liệu cuộc gọi'); } }, [loading, error]);

  // Lịch sử mở trong khung nổi giữa màn (anh Vũ 25/11/2026: "phải hiện ra popup ở giữa màn, đẩy xuống dưới khó kiểm soát và xem"), không cuộn trang nữa.
  const openHistory = async (s: Staff, hour: number | null = null) => {
    histCtrl.current?.abort();
    const ac = new AbortController(); histCtrl.current = ac;
    setSelected(s); setHistory(null); setHistoryError(null); setHistoryState('loading'); setHourFilter(hour);
    try {
      const r = await fetch(`/api/reports/calls/history?${new URLSearchParams({ authorId: s.authorId, start, end, posIds: posIds.join(',') })}`, { cache: 'no-store', signal: ac.signal });
      const body = await r.json().catch(() => ({})) as History & { error?: string };
      if (ac.signal.aborted) return;
      if (!r.ok) throw new Error(body.error ?? `Máy chủ trả lỗi ${r.status}.`);
      setHistory(body); setHistoryState('idle');
    } catch (e) {
      if (ac.signal.aborted) return;
      setHistoryError(e instanceof Error ? e.message : 'Không tải được lịch sử cuộc gọi.'); setHistoryState('error');
    }
  };
  const closeHistory = () => { histCtrl.current?.abort(); setSelected(null); setHistory(null); setHistoryState('idle'); setHistoryError(null); };
  useEffect(() => () => histCtrl.current?.abort(), []);

  const focus = useCskhFocus();
  const days = report?.period.days ?? [];
  // Cuộc/ngày và lọc "dưới N/ngày" dùng tổng cuộc sau gộp (gồm không nghe máy), luật 30/11/2026.
  const perDay = (s: Staff) => s.activeDays ? (metric === 'calls' ? s.calls : s.customers) / s.activeDays : 0;
  const metricOfDay = (d: DayStat | undefined) => d ? (metric === 'calls' ? callsOfDay(d) : d.customers) : 0;
  const rows = useMemo(() => (report?.staff ?? []).map(withCalls)
    .filter((s) => !focus || s.authorId === focus.id)
    .filter((s) => department === 'all' || (department === '__none' ? !s.department : s.department === department))
    .filter((s) => !threshold || perDay(s) < threshold)
    .sort((a, b) => {
      const c = callSort === 'name' ? a.name.localeCompare(b.name, 'vi') : sortValue(a, callSort, perDay(a)) - sortValue(b, callSort, perDay(b));
      return callDesc ? -c : c;
    }), [report, department, threshold, metric, callSort, callDesc, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tiêu đề cột và ô "Xếp" trên thanh công cụ dùng chung một trạng thái sắp xếp.
  const staffSort: SortState = {
    key: callSort, desc: callDesc,
    toggle: (k: string) => { if (k === callSort) setCallDesc((d) => !d); else { setCallSort(k as CallSort); setCallDesc(k !== 'name'); } },
    mark: () => '',
  };
  // Cột Bộ phận chỉ hiện khi bảng trộn nhiều bộ phận (16/12/2026).
  const mixedDept = hasMixedDept(rows);
  const departments = ([...new Set((report?.staff ?? []).map((s) => s.department).filter(Boolean))] as string[]).sort((a, b) => a.localeCompare(b, 'vi'));
  const totals = rows.reduce((a, s) => ({ notes: a.notes + s.notes, calls: a.calls + s.calls, reached: a.reached + s.reached, knm: a.knm + s.knm, flags: a.flags + s.flags, customers: a.customers + s.customers, orders: a.orders + s.orders, net: a.net + s.net, assigned: a.assigned + s.assigned, hours: a.hours.map((n, i) => n + (s.hours[i] ?? 0)) }),
    { notes: 0, calls: 0, reached: 0, knm: 0, flags: 0, customers: 0, orders: 0, net: 0, assigned: 0, hours: Array.from({ length: DAI_GIO_SO_O }, () => 0) });
  const dailyTotals = days.map((d) => ({ day: d, calls: rows.reduce((a, s) => a + callsOfDay(s.byDay[d]), 0), customers: rows.reduce((a, s) => a + (s.byDay[d]?.customers ?? 0), 0) }));
  const maxPerDay = Math.max(1, ...rows.map(perDay));
  const avgCalls = Math.round(totals.calls / Math.max(1, rows.length) / Math.max(1, days.length));
  const avgCustomers = Math.round(totals.customers / Math.max(1, rows.length) / Math.max(1, days.length));
  const periodLabel = `${dmy(start)} – ${dmy(end)}`;
  const metricLabel = metric === 'calls' ? 'Cuộc' : 'Khách';
  const multiDay = days.length > 1;
  const hoursText = (s: Staff) => s.gioCoGhiTB == null ? '—' : multiDay ? `TB ${oneDecimal.format(s.gioCoGhiTB)}/9` : `${Math.round(s.gioCoGhiTB)}/9`;
  // Cột từng ngày chỉ từ 137.5rem (2200px) và kỳ ≤ 7 ngày (không kéo ngang ở 1600 / 1920 khi xem cả tháng).
  const showDayCols = days.length <= 7;
  const withHours = rows.filter((s) => s.gioCoGhiTB != null);
  const teamHoursText = withHours.length ? `TB ${oneDecimal.format(withHours.reduce((a, s) => a + (s.gioCoGhiTB ?? 0), 0) / withHours.length)}/9` : '—';
  const redPeople = rows.filter((s) => mucTrong(s.quangTrongPhut) === 'do').length;

  const exportStaff = async () => {
    if (!report) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Nhân viên', 'Bộ phận', 'Ngày có gọi', 'Cuộc gọi (sau gộp)', 'Gọi được', 'Không nghe máy', '% nghe máy', 'Ghi chú', 'Ghi chú cần soi', 'Số khách đã gọi', 'Cuộc/ngày', 'Khách/ngày',
        multiDay ? 'Giờ có ghi (TB/9)' : 'Giờ có ghi (/9)', 'Quãng trống dài nhất (phút)', 'Ngày quãng trống dài nhất', 'Số ngày trống đỏ (từ 120 phút)',
        ...Array.from({ length: DAI_GIO_SO_O }, (_, i) => `${DAI_GIO_TU + i}h`), ...days, ...(hideData ? [] : ['Data đang cầm'])],
      ...rows.map((s) => { const r = tiLeNgheMay(s.reached, s.calls); return [s.name, s.department ?? '', s.activeDays, s.calls, s.reached, s.knm, r === null ? '' : Number((r * 100).toFixed(1)), s.notes, s.flags, s.customers,
        s.activeDays ? Number((s.calls / s.activeDays).toFixed(1)) : 0, s.activeDays ? Number((s.customers / s.activeDays).toFixed(1)) : 0,
        s.gioCoGhiTB == null ? '' : Number(s.gioCoGhiTB.toFixed(1)), s.quangTrongPhut ?? '', s.quangTrongNgay ?? '', s.ngayDo ?? '',
        ...s.hours, ...days.map((d) => metricOfDay(s.byDay[d])), ...(hideData ? [] : [s.assigned])]; }),
    ]), 'Theo nhân viên');
    saveXlsx(XLSX, wb, `cuoc-goi-cskh_${start}_${end}.xlsx`, { ten: 'Cuộc gọi CSKH', loc: locPos(posIds) });
  };
  const exportHistory = async () => {
    if (!history) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [`Lịch sử cuộc gọi · ${history.author} · ${history.period.start} → ${history.period.end}`], [],
      ['Ngày', 'Giờ gọi', 'Nhân viên', 'POS', 'Khách hàng', 'SĐT', 'Nội dung ghi chú', 'Khách được phân công cho', 'Khách đã mua (lần)', 'Khách đã mua (tiền)', 'Nguồn ghi chú', 'Không nghe máy (lần)', 'Cùng cuộc với ghi chú lúc', 'Cần soi'],
      ...history.items.map((it) => [it.day, timeOnly(it.createdAt), it.author, it.posName, it.customer, it.phone ?? '', it.message, it.assignedTo ?? '', it.customerSuccessOrders ?? '', it.customerPurchased ?? '', it.source === 'order' ? 'Từ đơn hàng' : 'Từ hồ sơ khách',
        it.khongNgheMayLan ?? '', it.gopVaoLuc ? timeOnly(it.gopVaoLuc) : '', (it.nhan ?? []).map((n) => NHAN_SOI_TEN[n]).join(', ')]),
    ]), 'Lịch sử');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Ngày', 'Ghi chú', 'Cuộc gọi (sau gộp)', 'Gọi được', 'Không nghe máy', '% nghe máy', 'Số khách', 'Giờ có ghi (/9)', 'Quãng trống dài nhất (phút)', 'Ghi chú cần soi'],
      ...history.days.map((d) => { const r = tiLeNgheMay(d.goiDuoc ?? 0, d.cuoc ?? 0); return [d.day, d.calls, d.cuoc ?? '', d.goiDuoc ?? '', d.khongNgheMay ?? '', r === null ? '' : Number((r * 100).toFixed(1)), d.customers, d.gioCoGhi ?? '', d.quangTrongPhut ?? '', d.canSoi ?? '']; }),
    ]), 'Theo ngày');
    saveXlsx(XLSX, wb, `lich-su-goi_${history.author.replace(/\s+/g, '-')}_${history.period.start}_${history.period.end}.xlsx`, { ten: `Lịch sử cuộc gọi · ${history.author}`, loc: locPos(posIds) });
  };

  const bangNguoi = report && (
          <ChartCard icon={Users} title={`Theo nhân viên · ${rows.length} người${threshold ? ` dưới ${threshold} ${metric === 'calls' ? 'cuộc' : 'khách'}/ngày` : ''}`}
            subtitle={`${SCOPE_LINE} · bấm vào một dòng để xem lịch sử từng ghi chú và xuất Excel · bấm một ô giờ để xem ghi chú giờ đó · bấm tiêu đề cột để sắp xếp`}
            info={`${metricLabel}/ngày = số ${metric === 'calls' ? 'cuộc gọi (sau gộp, gồm không nghe máy)' : 'khách đã gọi'} ÷ số ngày người đó có ít nhất một ghi chú. Mức = so với người cao nhất trong bảng; đỏ = dưới ngưỡng đang lọc. ${report.definitions.hours ?? ''} ${report.definitions.flags ?? ''}`}
            action={TOI_GIAN ? undefined : <div className="flex flex-wrap items-center gap-2"><SegmentedControl<'person' | 'team'> size="sm" ariaLabel="Xem theo" value={groupView} onChange={setGroupView} options={[{ value: 'person', label: 'Cá nhân' }, { value: 'team', label: 'Theo team' }]} />{groupView === 'person' && <Button size="sm" className="hidden min-[100rem]:inline-flex" variant={hideData ? 'default' : 'outline'} onClick={toggleHideData} aria-pressed={hideData}><Database size={13} />{hideData ? 'Hiện data đang cầm' : 'Ẩn data đang cầm'}</Button>}</div>}>
            {groupView === 'team' ? <CallsTeamTable rows={rows} onPerson={(s) => void openHistory(s)} /> : rows.length ? (
              <TableWrap maxHeight="36rem" minWidth={720} stickyFirst>
                {/* Không kéo ngang ở 1366 / 1600 / 1920 (30/11/2026): dưới 137.5rem (2200px) ẩn Bộ phận, Ngày có gọi, cột /ngày + Mức, Xu hướng;
                    cột từng ngày chỉ hiện từ 137.5rem (2200px) và kỳ ≤ 7 ngày. Điện thoại vẫn cuộn trong khung bảng. */}
                <table className="tbl compact">
                  <thead>
                    <tr>
                      <Th className="w-6">#</Th>
                      <SortTh k="name" label="Nhân viên" sort={staffSort} align="left" />
                      {mixedDept && <Th className="hidden min-[137.5rem]:table-cell">Bộ phận</Th>}
                      <Th className="n hidden min-[137.5rem]:table-cell">Ngày có gọi</Th>
                      <SortTh k="calls" label="Cuộc gọi" sort={staffSort} />
                      <SortTh k="reached" label="Gọi được" full="Gọi được · % nghe máy" sort={staffSort} />
                      <SortTh k="knm" label={<span className="inline-block text-right leading-tight">Không nghe máy<br />· Cần soi</span>} full="Không nghe máy · Cần soi" sort={staffSort} />
                      <SortTh k="customers" label="KH đã gọi" full="Khách đã gọi" sort={staffSort} />
                      <SortTh k="perDay" label={`${metricLabel}/ngày`} sort={staffSort} className="hidden min-[137.5rem]:table-cell" />
                      <Th className="hidden min-[137.5rem]:table-cell">Mức</Th>
                      {days.length > 1 && <Th className="hidden min-[137.5rem]:table-cell">Xu hướng</Th>}
                      <Th full="Theo giờ 7h–17h">Theo giờ</Th>
                      <SortTh k="hoursCovered" label="Giờ có ghi" sort={staffSort} />
                      <SortTh k="gap" label="Quãng trống" full="Quãng trống dài nhất" sort={staffSort} />
                      {showDayCols && days.map((d) => <Th key={d} className="n hidden min-[137.5rem]:table-cell">{dmy(d)}</Th>)}
                      {/* Data đang cầm để cuối bảng (30/09/2026): chụp gửi nhân viên thì cắt bỏ phần bên phải, không lộ. Chỉ hiện từ 100rem (1600px) để 1366 không kéo ngang. */}
                      {!hideData && <SortTh k="assigned" label="Data đang cầm" sort={staffSort} className="hidden min-[100rem]:table-cell" />}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s, i) => {
                      const v = perDay(s); const low = threshold ? v < threshold : false; const on = selected?.authorId === s.authorId;
                      return (
                        <tr key={s.authorId || 'none'} tabIndex={0} aria-selected={on} onClick={() => void openHistory(s)} onKeyDown={rowKeys(() => void openHistory(s))}
                          className={`cursor-pointer focus-visible:-outline-offset-2 ${on ? '[&>td]:bg-tint-2' : ''}`}>
                          <td className="num text-[11px] text-ink-4">{i + 1}</td>
                          <td className="min-w-[12rem] font-medium text-ink">
                            {/* Tên hiện đủ (anh Vũ 16/12/2026 "sao tên bị cắt"): không cắt, màn hẹp thì xuống dòng; nút Lịch sử thành icon nhỏ sau tên, không che tên. */}
                            <span className="flex items-start gap-1.5"><span className="min-w-0 leading-snug [overflow-wrap:anywhere]" title={s.name}><StaffName id={s.authorId} name={s.name}/></span><HoverReveal className="mt-px shrink-0"><span className="grid size-5 place-items-center rounded-[5px] text-ink-3" title="Lịch sử cuộc gọi"><History size={13} aria-hidden="true" /></span></HoverReveal></span>
                            {s.duToiNhan && <span className="block text-[11px] font-normal text-warn">{s.duToiNhan}</span>}
                          </td>
                          {mixedDept && <td className="mut hidden text-xs min-[137.5rem]:table-cell">{s.department ?? '—'}</td>}
                          <td className="n hidden min-[137.5rem]:table-cell">{s.activeDays}</td>
                          <td className="n" title={`${vi.format(s.notes)} ghi chú`}>{vi.format(s.calls)}</td>
                          <td className="n leading-tight"><div>{vi.format(s.reached)}</div><div className="text-[11px] font-normal text-ink-3" title="% nghe máy = gọi được ÷ tổng cuộc">{pctText(tiLeNgheMay(s.reached, s.calls))}</div></td>
                          <td className="n leading-tight"><div>{vi.format(s.knm)}</div><div className={`text-[11px] font-normal ${s.flags ? 'text-bad' : 'text-ink-4'}`} title="Ghi chú cần soi (chỉ để xem, không trừ)">{s.flags ? `${vi.format(s.flags)} cần soi` : '0 cần soi'}</div></td>
                          <td className="n">{vi.format(s.customers)}</td>
                          <td className={`n hidden min-[137.5rem]:table-cell ${low ? 'text-bad' : ''}`}>{vi.format(Math.round(v))}</td>
                          <td className="hidden min-[137.5rem]:table-cell"><ProgressBar value={v} max={maxPerDay} size="sm" width={56} low={low} /></td>
                          {days.length > 1 && <td className="hidden min-[137.5rem]:table-cell"><Sparkline data={days.map((d) => metricOfDay(s.byDay[d]))} width={72} height={22} reveal /></td>}
                          <td className="max-lg:col-span-full"><HourStrip counts={s.hours} size="sm" onPick={(h) => void openHistory(s, h)} /></td>
                          <td className="n text-xs">{hoursText(s)}</td>
                          <td className="n text-xs" title={s.quangTrongNgay ? `Ngày tệ nhất ${dmy(s.quangTrongNgay)}${multiDay ? ` · ${s.ngayDo ?? 0} ngày có quãng đỏ (từ 120 phút)` : ''}` : undefined}>
                            <GapBadge minutes={s.quangTrongPhut} />
                            {multiDay && (s.ngayDo ?? 0) > 0 && <div className="text-[11px] text-bad">{s.ngayDo} ngày đỏ</div>}
                          </td>
                          {showDayCols && days.map((d) => <td key={d} className="n hidden text-xs min-[137.5rem]:table-cell">{s.byDay[d] ? metricOfDay(s.byDay[d]) : <span className="text-ink-4">·</span>}</td>)}
                          {!hideData && <td className="n hidden min-[100rem]:table-cell">{s.assigned ? vi.format(s.assigned) : <span className="text-ink-4">—</span>}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      {/* Ô tổng không để trống (luật a11y): gộp cột bằng colSpan, mỗi ô có chữ. Nhóm ẩn dưới 137.5rem gộp riêng để cột vẫn thẳng. */}
                      <td colSpan={2}>Tổng · {vi.format(rows.length)} người</td>
                      <td colSpan={mixedDept ? 2 : 1} className="mut hidden text-xs min-[137.5rem]:table-cell">{vi.format(days.length)} ngày</td>
                      <td className="n">{vi.format(totals.calls)}</td>
                      <td className="n leading-tight"><div>{vi.format(totals.reached)}</div><div className="text-[11px] font-normal text-ink-3">{pctText(tiLeNgheMay(totals.reached, totals.calls))}</div></td>
                      <td className="n leading-tight"><div>{vi.format(totals.knm)}</div><div className={`text-[11px] font-normal ${totals.flags ? 'text-bad' : 'text-ink-4'}`}>{vi.format(totals.flags)} cần soi</div></td>
                      <td className="n">{vi.format(totals.customers)}</td>
                      <td colSpan={days.length > 1 ? 3 : 2} className="mut hidden text-xs min-[137.5rem]:table-cell">TB {vi.format(avgCalls)} cuộc/người/ngày</td>
                      <td className="max-lg:col-span-full"><HourStrip counts={totals.hours} size="sm" /></td>
                      <td className="n text-xs">{teamHoursText}</td>
                      <td className="n text-xs">{vi.format(redPeople)} người đỏ</td>
                      {showDayCols && days.map((d) => <td key={d} className="n hidden text-xs min-[137.5rem]:table-cell">{metric === 'calls' ? dailyTotals.find((x) => x.day === d)?.calls : dailyTotals.find((x) => x.day === d)?.customers}</td>)}
                      {!hideData && <td className="n hidden min-[100rem]:table-cell">{vi.format(totals.assigned)}</td>}
                    </tr>
                  </tfoot>
                </table>
              </TableWrap>
            ) : <EmptyState text={report.coverage.notes || report.coverage.rieng ? 'Không có nhân viên nào khớp bộ lọc trong kỳ.' : 'Chưa có dữ liệu ghi chú.'} />}
          </ChartCard>
  );
  const hopLichSu = report && (
          <Dialog open={!!selected} onOpenChange={(o) => { if (!o) closeHistory(); }}>
            {selected && (
              <DialogContent className="flex max-h-[85vh] w-full max-w-[min(960px,calc(100%-2rem))] flex-col gap-3 p-0 sm:max-w-[min(960px,calc(100%-2rem))] max-sm:h-[96dvh] max-sm:max-h-[96dvh] max-sm:max-w-[calc(100%-1rem)]">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 pt-4 pb-3 pr-12">
                  <div className="min-w-0">
                    <DialogTitle className="flex items-center gap-2 text-base"><PhoneCall size={16} className="shrink-0 text-primary" />Lịch sử cuộc gọi · {selected.name}</DialogTitle>
                    <DialogDescription className="mt-0.5 text-xs">{`${periodLabel} · ${SCOPE_LINE.toLowerCase()} · mỗi dòng một ghi chú; ghi chú cùng khách liền nhau dưới 30 phút gộp một cuộc; đơn chốt cùng ngày của khách đó gắn vào ghi chú đầu tiên trong ngày · tổng đơn chốt/doanh thu theo ngày tính theo người bán trên đơn`}</DialogDescription>
                    <DuToiChip duToi={history?.duToi} className="mt-1.5" />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">{canExport && <Button size="sm" onClick={exportHistory} disabled={!history}><FileDown size={14} />Xuất Excel lịch sử</Button>}<Button size="sm" variant="ghost" onClick={closeHistory}>Đóng</Button></div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {historyState === 'loading' && <SkeletonTable rows={5} cols={6} />}
                {historyState === 'error' && <ErrorBox error={historyError ?? 'Không tải được lịch sử cuộc gọi.'} onRetry={() => void openHistory(selected)} />}
                {history && (() => {
                  // Dải giờ của cả kỳ = tổng cuộc theo giờ của từng ngày; bấm một ô để chỉ xem ghi chú trong giờ đó.
                  const hours = Array.from({ length: DAI_GIO_SO_O }, (_, i) => history.days.reduce((a, d) => a + (d.theoGio?.[i] ?? 0), 0));
                  const shown = hourFilter === null ? history.items : history.items.filter((it) => it.gio === hourFilter);
                  const hasRules = history.days.some((d) => d.cuoc !== undefined);
                  return (
                  <>
                    {hasRules && (
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                        <span>Theo giờ 7h–17h</span>
                        <HourStrip counts={hours} active={hourFilter} onPick={setHourFilter} />
                        {hourFilter !== null && <Button size="sm" variant="ghost" onClick={() => setHourFilter(null)}>Bỏ lọc {hourFilter}h</Button>}
                      </div>
                    )}
                    <div className="mb-3 flex flex-wrap gap-2">
                      {history.days.map((d) => {
                        return (
                          <div key={d.day} className="rounded-[10px] bg-surface-2 px-3 py-2 text-xs transition-colors duration-[var(--dur)] hover:bg-surface-3">
                            <div className="num text-[13px] text-ink">{dmy(d.day)}</div>
                            {d.cuoc !== undefined ? (
                              <>
                                <div className="text-ink-2"><span className="num">{d.cuoc}</span> cuộc · <span className="num">{d.customers}</span> khách · <span className="num">{d.khongNgheMay ?? 0}</span> không nghe máy</div>
                                <div className="text-ink-3"><span className="num">{d.calls}</span> ghi chú · giờ có ghi <span className="num">{d.gioCoGhi ?? 0}/9</span>
                                  {d.quangTrongPhut != null && <> · trống dài nhất <GapBadge minutes={d.quangTrongPhut} /></>}
                                  {(d.canSoi ?? 0) > 0 && <> · <span className="num text-bad">{d.canSoi}</span> cần soi</>}</div>
                              </>
                            ) : <div className="text-ink-2"><span className="num">{d.calls}</span> ghi chú · <span className="num">{d.customers}</span> khách</div>}
                          </div>
                        );
                      })}
                    </div>
                    {shown.length ? (
                      <TableWrap minWidth={760}>
                        <table className="tbl">
                          <thead><tr><Th>Giờ</Th><Th>Khách hàng</Th><Th>POS</Th><Th>Nội dung ghi chú</Th></tr></thead>
                          <tbody>
                            {shown.map((it) => (
                              <tr key={it.id} className="[&>td]:align-top">
                                <td className="num text-xs">{dmy(it.day)} {timeOnly(it.createdAt)}
                                  {it.gopVao && <div className="text-[11px] text-ink-4" title="Ghi chú cùng khách, liền sau ghi chú trước dưới 30 phút: tính chung một cuộc">cùng cuộc{it.gopVaoLuc ? ` với ${timeOnly(it.gopVaoLuc)}` : ''}</div>}
                                </td>
                                <td className="text-xs"><div className="max-w-[12rem] truncate font-medium text-ink" title={it.customer}>{it.customer || '—'}</div><div className="text-ink-3">{it.phone ?? ''}{it.assignedTo ? ` · PC: ${it.assignedTo}` : ''} <GoiKhach khach={it} /></div></td>
                                <td className="text-xs"><PosBadge posId={it.posId} size={16} className="mr-1" />{it.posName}</td>
                                <td className="max-w-md whitespace-pre-wrap text-xs">{it.message}
                                  {it.source === 'order' && <StatusChip tone="gray" className="ml-1">từ đơn</StatusChip>}
                                  {it.khongNgheMayLan != null && <StatusChip tone="gray" className="ml-1">{knmLabel(it.khongNgheMayLan)}</StatusChip>}
                                  {(it.nhan ?? []).map((n) => <StatusChip key={n} tone="red" className="ml-1">{NHAN_SOI_TEN[n]}</StatusChip>)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </TableWrap>
                    ) : <EmptyState text={hourFilter !== null ? `Không có ghi chú trong khung ${hourFilter}h.` : 'Không có ghi chú trong kỳ.'} />}
                  </>
                  );
                })()}
                </div>
              </DialogContent>
            )}
          </Dialog>
  );
  if (TOI_GIAN) {
    const it = [...rows].sort((a, b) => perDay(a) - perDay(b)).filter((s) => s.activeDays).slice(0, 5);
    const moi = (d: string) => dailyTotals.find((x) => x.day === d)!;
    return (
      <div className="tg-kpi">
        <PageHeader eyebrow={periodLabel} title="Cuộc gọi CSKH" subtitle={SCOPE_LINE} badge={<>{report?.coverage.duToi && <DuToiChip duToi={report.coverage.duToi} />}<StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} /></>} />
        <VaoKhe ten="hanh-dong">
          {departments.length > 1 && <NutChon icon={Users} ten="Bộ phận" value={department} macDinh="all" options={[{ value: 'all', label: 'Mọi bộ phận' }, ...departments.map((d) => ({ value: d, label: d })), { value: '__none', label: 'Chưa có bộ phận' }]} onChange={setDepartment} />}
          {canExport && <NutXuat disabled={!report} ds={[{ ten: 'Cuộc gọi từng người (Excel)', chay: () => void exportStaff() }]} />}
        </VaoKhe>
        <CskhFocusBar />
        <PosChips posIds={posIds} onChange={setPosIds} />
        {error && !report && <ErrorBox error={error} onRetry={reload} />}
        {!report ? !error && <ChoTai /> : <>
          <div className="tg-luoi tg-hs-luoi" aria-busy={loading}><div className="tg-hang1">
            <TheLon icon={ICON.calls} ten={metric === 'calls' ? 'Cuộc gọi' : 'Khách đã gọi'} so={vi.format(metric === 'calls' ? totals.calls : totals.customers)} kem={metric === 'calls' ? `${vi.format(totals.customers)} khách` : `${vi.format(totals.calls)} cuộc`} i={`${[report.definitions.call, report.definitions.knm].filter(Boolean).join(' ')} ${vi.format(totals.notes)} ghi chú trong kỳ.${report.coverage.rieng ? '' : ` Đã gom ${vi.format(report.coverage.notes)} ghi chú của ${vi.format(report.coverage.customers)} khách, mới nhất lúc ${dt(report.coverage.lastFetch, true)}.`}`}>
              <CotNgay nhan="Theo ngày" ds={days.map((d) => ({ key: d, v: metric === 'calls' ? moi(d).calls : moi(d).customers, goi: `${dmy(d)}: ${vi.format(moi(d).customers)} khách, ${vi.format(moi(d).calls)} cuộc` }))} dau={dmy(start)} cuoi={dmy(end)} />
            </TheLon>
            <ONho icon={ICON.calls} ten="Nghe máy" so={pctText(tiLeNgheMay(totals.reached, totals.calls))} phu={`${vi.format(totals.reached)} cuộc`} goi={report.definitions.knm} />
            <ONho icon={History} ten="Không nghe" so={vi.format(totals.knm)} phu={totals.flags ? `${vi.format(totals.flags)} cần soi` : undefined} goi={[report.definitions.knm, report.definitions.flags].filter(Boolean).join(' ')} />
            <ONho icon={Gauge} ten="Mỗi người một ngày" so={vi.format(avgCalls)} phu={`${vi.format(avgCustomers)} khách`} goi="Tổng cuộc, gồm không nghe máy, chia số nhân viên đang hiện rồi chia số ngày trong kỳ." />
            <ONho icon={Clock} ten="Trống từ 2 giờ" so={vi.format(redPeople)} phu={`${rows.length} người`} goi={report.definitions.hours} />
            <The lop="tg-viec" ten="Gọi ít nhất" i={`${metricLabel} mỗi ngày có gọi.`}><DsSo ds={it.map((s) => ({ ten: tenGon(s.name), so: vi.format(Math.round(perDay(s))), goi: `${s.activeDays} ngày có gọi, bấm để xem từng ghi chú`, onClick: () => void openHistory(s) }))} /></The>
          </div></div>
          <TheTab tabs={[{ id: 'nguoi', ten: groupView === 'team' ? 'Team' : 'Nhân viên', so: rows.length, noi: bangNguoi }]} cuoi={<div className="tg-loc-hang">
            <NutChon icon={Layers} ten="Đếm theo" value={metric} macDinh="customers" options={[{ value: 'customers', label: 'Khách đã gọi' }, { value: 'calls', label: 'Cuộc gọi' }]} onChange={setMetric} />
            <SegmentedControl<'person' | 'team'> size="sm" ariaLabel="Xem theo" value={groupView} onChange={setGroupView} options={[{ value: 'person', label: 'Cá nhân' }, { value: 'team', label: 'Theo team' }]} />
            <Input type="number" min={0} className="w-28" placeholder="Dưới mức…" title={`Chỉ hiện người dưới bao nhiêu ${metric === 'calls' ? 'cuộc' : 'khách'} mỗi ngày`} aria-label="Chỉ hiện người dưới mức này mỗi ngày" value={threshold || ''} onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))} />
            {groupView === 'person' && <Button size="sm" className="hidden min-[100rem]:inline-flex" variant={hideData ? 'default' : 'outline'} onClick={toggleHideData} aria-pressed={hideData}><Database size={13} />{hideData ? 'Hiện data' : 'Ẩn data'}</Button>}
          </div>} />
          {hopLichSu}
          <BackfillNotice backfill={report.coverage.backfill} />
          {!report.coverage.rieng && !report.coverage.notes && <p className="notice warn"><span>Chưa có ghi chú nào được đồng bộ.</span></p>}
          {team !== 'all' && (report.coverage.unknownAuthorNotes ?? 0) > 0 && <p className="text-xs text-ink-3" title="Người viết không khớp nhân viên nào trong danh sách Pancake nên không hiện khi lọc riêng Sale hoặc CSKH.">{vi.format(report.coverage.unknownAuthorNotes ?? 0)} ghi chú chưa rõ người viết</p>}
          {(report.coverage.pendingCustomers ?? 0) > 0 && <p className="text-xs text-ink-3" title="Hệ thống tự lấy bù ở nền.">{vi.format(report.coverage.pendingCustomers ?? 0)} khách đang chờ lấy đủ ghi chú</p>}
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)}`} title="Cuộc gọi CSKH" subtitle={SCOPE_LINE} badge={report?.coverage.duToi ? <DuToiChip duToi={report.coverage.duToi} /> : undefined}
        actions={<><StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} />{canExport && <Button variant="outline" onClick={exportStaff} disabled={!report}><FileDown size={14} />Xuất Excel bảng nhân viên</Button>}</>} />
      <CskhFocusBar />
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset}
        onStart={setStart} onEnd={setEnd} loading={loading} onReload={reload}
        extra={
          <>
            <Select value={metric} items={{ customers: 'Đếm: khách đã gọi', calls: 'Đếm: cuộc gọi' }} onValueChange={(v) => setMetric(v as typeof metric)}>
              <SelectTrigger className="min-w-36" aria-label="Cách đếm"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="customers">Đếm: khách đã gọi</SelectItem><SelectItem value="calls">Đếm: cuộc gọi</SelectItem></SelectContent>
            </Select>
            <Select value={String(threshold)} items={{ '0': 'Dưới: tất cả', '50': 'Dưới 50/ngày', '60': 'Dưới 60/ngày', '70': 'Dưới 70/ngày', '80': 'Dưới 80/ngày', '90': 'Dưới 90/ngày', '100': 'Dưới 100/ngày', '120': 'Dưới 120/ngày', '150': 'Dưới 150/ngày' }} onValueChange={(v) => setThreshold(Number(v))}>
              <SelectTrigger className="min-w-32" aria-label="Ngưỡng lọc"><SelectValue /></SelectTrigger>
              <SelectContent>{['0', '50', '60', '70', '80', '90', '100', '120', '150'].map((v) => <SelectItem key={v} value={v}>{v === '0' ? 'Dưới: tất cả' : `Dưới ${v}/ngày`}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={callSort} items={Object.fromEntries(Object.entries(CALL_SORT_LABELS).map(([k, l]) => [k, `Xếp: ${l.toLowerCase()}`]))} onValueChange={(v) => { setCallSort(v as CallSort); setCallDesc(v !== 'name'); }}>
              <SelectTrigger className="min-w-36" aria-label="Sắp xếp"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(CALL_SORT_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <Input type="number" min={0} className="w-24" placeholder="Ngưỡng" title="Ngưỡng khác" aria-label="Ngưỡng khác" value={threshold || ''} onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))} />
            {departments.length > 0 && (
              <Select value={department} items={{ all: 'Mọi bộ phận', ...Object.fromEntries(departments.map((d) => [d, d])), __none: 'Chưa có bộ phận' }} onValueChange={(v) => setDepartment(String(v))}>
                <SelectTrigger className="min-w-32" aria-label="Bộ phận"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Mọi bộ phận</SelectItem>{departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}<SelectItem value="__none">Chưa có bộ phận</SelectItem></SelectContent>
              </Select>
            )}
          </>
        } />
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !report && <ErrorBox error={error} onRetry={reload} />}
      {!report && !error && (
        <>
          <SkeletonKpis count={5} className="xl:grid-cols-5" />
          <ChartCard icon={Users} title="Theo nhân viên" subtitle="Đang tải…"><SkeletonTable rows={6} cols={8} /></ChartCard>
        </>
      )}
      {report && (
        <>
          <div className="grid grid-cols-2 gap-3 transition-opacity duration-[var(--dur)] sm:gap-4 xl:grid-cols-4" aria-busy={loading}>
            <KpiCard icon={ICON.calls} tone="green" label="Cuộc gọi" value={vi.format(totals.calls)} countUp rawValue={totals.calls}
              note={`${vi.format(totals.reached)} gọi được · ${vi.format(totals.knm)} không nghe máy · ${pctText(tiLeNgheMay(totals.reached, totals.calls))} nghe máy`}
              tooltip={{ period: periodLabel, current: `${vi.format(totals.calls)} cuộc từ ${vi.format(totals.notes)} ghi chú · ${rows.length} nhân viên · ${days.length} ngày`, definition: [report.definitions.call, report.definitions.knm].filter(Boolean).join(' ') }} />
            <KpiCard icon={Users} tone="teal" label="Số khách đã gọi" value={vi.format(totals.customers)} countUp rawValue={totals.customers} note={`TB ${vi.format(avgCustomers)} khách/người/ngày`}
              tooltip={{ period: periodLabel, current: `${vi.format(totals.customers)} khách`, definition: 'Số khách khác nhau có ít nhất một ghi chú trong ngày; một khách được gọi nhiều lần trong ngày chỉ tính một.' }} />
            <KpiCard icon={ICON.calls} tone="blue" label="Cuộc gọi/người/ngày" value={vi.format(avgCalls)} countUp rawValue={avgCalls} note={threshold ? `Đang lọc dưới ${threshold}/ngày` : 'Trung bình toàn nhóm'}
              tooltip={{ period: periodLabel, current: `${vi.format(avgCalls)} cuộc/người/ngày`, definition: 'Tổng cuộc (sau gộp, gồm không nghe máy) ÷ số nhân viên đang hiện trong bảng ÷ số ngày trong kỳ.' }} />
            {!report.coverage.rieng && <KpiCard icon={Database} tone="gray" label="Dữ liệu ghi chú đã gom" value={vi.format(report.coverage.notes)} countUp rawValue={report.coverage.notes} note={`${vi.format(report.coverage.customers)} khách · ghi chú mới nhất về lúc ${dt(report.coverage.lastFetch, true)}`}
              tooltip={{ current: `${vi.format(report.coverage.notes)} ghi chú · ${vi.format(report.coverage.customers)} khách`, definition: report.definitions.coverage }} />}
          </div>
          <BackfillNotice backfill={report.coverage.backfill} />
          {!report.coverage.rieng && !report.coverage.notes && <p className="notice warn"><span>Chưa có ghi chú nào được đồng bộ. Hệ thống đang lấy danh sách khách hàng từ Pancake ở nền (vài giờ cho toàn bộ); số liệu sẽ tự xuất hiện.</span></p>}
          {team !== 'all' && (report.coverage.unknownAuthorNotes ?? 0) > 0 && <p className="notice warn"><span>Trong kỳ có <strong className="num">{vi.format(report.coverage.unknownAuthorNotes ?? 0)}</strong> ghi chú của <span className="num">{report.coverage.unknownAuthors}</span> người viết không khớp nhân viên nào trong danh sách Pancake, nên không hiện khi lọc riêng Sale/CSKH. Chuyển bộ lọc sang "Tất cả" để thấy đủ; nếu người đó là nhân viên thật, hãy đặt bộ phận cho tài khoản trong Pancake.</span></p>}
          <ChartCard icon={PhoneCall} title="Theo ngày" subtitle={`${metric === 'calls' ? 'Số cuộc gọi' : 'Số khách đã gọi'} của nhóm đang lọc, theo ngày`}>
            {dailyTotals.length ? (
              <ChartContainer className="h-56 w-full aspect-auto" config={{ v: { label: metric === 'calls' ? 'Cuộc gọi' : 'Khách', color: 'var(--primary)' } }}>
                <BarChart data={dailyTotals.map((d) => ({ day: d.day, v: metric === 'calls' ? d.calls : d.customers }))}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tickFormatter={(v: string) => dmy(v)} minTickGap={20} />
                  <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                  <ChartTooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltipContent labelFormatter={(v) => dmy(String(v))} />} />
                  <Bar dataKey="v" fill="var(--color-v)" radius={[4, 4, 0, 0]} isAnimationActive={motionOn} />
                </BarChart>
              </ChartContainer>
            ) : <EmptyState text="Không có ngày nào trong kỳ." />}
          </ChartCard>
          {bangNguoi}
          {/* Khung nổi giữa màn: rộng tối đa ~960px, cao tối đa 85vh, phần dưới tiêu đề cuộn bên trong; điện thoại gần kín màn. Đóng: nút X, Đóng, Esc, bấm ra ngoài. */}
          {hopLichSu}
          <Definitions items={[report.definitions.call, report.definitions.knm, report.definitions.hours, report.definitions.flags, 'Đơn chốt, doanh thu của CSKH xem ở Tổng quan CSKH và Tự ups & từ MKT.', report.definitions.assigned, report.definitions.coverage, `Ghi chú sớm nhất đã gom: ${dt(report.coverage.firstNote, true)}.`].filter((s): s is string => !!s)} />
          {(report.coverage.pendingCustomers ?? 0) > 0 && <p className="text-xs text-muted-foreground">Số liệu ghi chú còn thiếu: {vi.format(report.coverage.pendingCustomers ?? 0)} khách đang chờ lấy đủ ghi chú trong các POS đã chọn (mọi ngày, mọi nhân viên). Hệ thống tự lấy bù ở nền.</p>}
        </>
      )}
    </div>
  );
}
