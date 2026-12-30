'use client';

// So sánh nhân viên: hiệu suất đội ngũ (tỷ lệ chốt, đơn chia), scatter đơn chia × tỷ lệ chốt,
// góc nhìn nhanh (nổi bật / cần hỗ trợ / cân bằng data) và bảng chi tiết có sparkline.
import { StaffName } from './staff-name';
import { hasMixedDept } from '@/lib/shared/mixed-dept';
import { usePosIds, locPos } from './pos-store';
import { compareText } from '@/lib/shared/periods';
import { usePeriod } from './period-store';
import { RATE_THRESHOLDS, cancelRateOf, closeRateBase, closeRateOf, closeRateOfMany, closeRateTop, rateTextClass, returnRateOf } from '@/lib/reports/metrics';
import { useMetricSettings } from './metric-settings';
import { TOI_GIAN } from './tg/co';
import { ChoTai, CongDon, DsSo, DsThanh, ONho, The, TheLon, TheTab, tenGon } from './tg/manh';
import { NutChon, NutXuat } from './tg/nut-loc';
import { VaoKhe } from './tg/khe';
import { ICON } from './icons';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PosBadge } from './pos-badge';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from 'recharts';
import { Award, BarChart3, CheckCircle2, ChevronRight, ClipboardList, Layers, Phone, Plus, Scale, Search, Trophy, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { PeriodToolbar, PosChips, type OverviewReport } from './overview-view';
import { posName } from './ui-kit-pos';
import { Th, Avatar, ChartCard, ContextLine, Definitions, DeltaPill, ErrorBox, EmptyState, HoverReveal, KpiCard, PageHeader, ProgressBar, SkeletonKpis, SortTh, Sparkline, StatusChip, TableWrap, Toolbar, Tooltip, delta, dmy, money, pct, posVar, short, toast, useMotionOK, useSort, vi } from './ui-kit';
import { daysInMonth, fetchTargets, type TargetItem } from './targets-panel';
import { OrderOriginFilter, useOrderOrigin } from './order-origin-filter';
import { useTeam } from './team-store';
import { useApi, useUrlLoc } from './use-api';
import { DonCuTd, DonCuTh, HangDonCu, congChotCu, useDonCu } from './don-cu-cot';
import { useOrderStatus } from './status-store';
import { parseStatus } from '@/lib/pancake/order-status';
import { NutXuatTheoNgay, useXuatTheoNgay } from './xuat-theo-ngay';
import { dongDau, trangCskh, trangSale, type NhanVienNgay } from '@/lib/shared/xuat-theo-ngay';
import { StaleChip } from './stale-chip';
import { downloadDeck, pctText, vnMoney, vnNum, SLIDE_COLORS, type Deck } from './slide-export';
import { luuTrang } from '@/app/save-xlsx';

// cuoc = số cuộc theo luật 30/11/2026 (lib/reports/calls-rules.ts); số lưu trên trình duyệt từ bản cũ chưa có thì lấy số ghi chú.
type CallsStaff = { authorId: string; notes: number; cuoc?: number; customers: number; activeDays: number; orders: number; net: number };
const callsOf = (c: CallsStaff | undefined) => c ? c.cuoc ?? c.notes : 0;

type Report = OverviewReport & { current: OverviewReport['current'] & { byEmployeeDay: { sellerId: string; day: string; closedOrders: number; assignedOrders: number; closedNet: number }[] } };
type Emp = Report['current']['byEmployeePos'][number] & { spark: number[]; prevRate: number | null; prevClosed: number | null; tag: { tone: 'green' | 'red' | 'orange' | 'blue' | 'gray'; label: string } };
type SortKey = 'name' | 'department' | 'assigned' | 'closed' | 'rate' | 'prev' | 'aov' | 'net' | 'delivered' | 'returned' | 'customers' | 'notes' | 'perDay' | 'goal';
/** Bỏ dấu để tìm tên không phân biệt dấu / hoa thường. */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
/** Chênh lệch "+963 · +3,8%" cho tooltip KPI. */
const diffText = (cur: number, prev: number | null, fmt: (n: number) => string = vi.format) => {
  if (prev === null) return '—';
  const d = cur - prev, sign = d >= 0 ? '+' : '−';
  return `${sign}${fmt(Math.abs(d))} · ${prev ? `${sign}${Math.abs(d / prev * 100).toFixed(1).replace('.', ',')}%` : 'mới'}`;
};
/** Màu thanh hoàn thành mục tiêu theo mức %. */
const doneColor = (p: number) => p >= 100 ? 'var(--good)' : p >= 75 ? 'var(--t-lime)' : p >= 50 ? 'var(--warn)' : 'var(--bad)';
const dayTone = (p: number) => p >= 100 ? 'text-good' : p >= 50 ? 'text-warn' : 'text-bad';

/** Hộp tooltip biểu đồ (Recharts) theo token, cùng kiểu với ChartTooltipContent. */
function TipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-w-[150px] gap-1 rounded-[7px] border border-line-2 bg-surface px-2.5 py-2 text-[11.5px] text-ink shadow-float">
      <div className="text-[11px] font-medium text-ink-3">{title}</div>
      {children}
    </div>
  );
}
const TipRow = ({ label, value }: { label: string; value: ReactNode }) => <div className="flex items-center justify-between gap-3"><span className="text-ink-3">{label}</span><span className="num text-[12.5px]">{value}</span></div>;

export function CompareView() {
  const ms = useMetricSettings();
  const today = todayVn();
  const team = useTeam();
  const { orderOrigin, marketerId } = useOrderOrigin(team);
  const motionOn = useMotionOK();
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const [department, setDepartment] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const sort = useSort<SortKey>('rate');
  const { setKey: setSortKey, setDesc: setSortDesc } = sort;
  const [targets, setTargets] = useState<Record<string, TargetItem>>({});
  // Số lần trước hiện ngay (useApi đọc bản lưu trong trình duyệt); đổi kỳ / POS / nhóm thì tải lại, request cũ bị hủy nên số kỳ trước không đè lên kỳ mới.
  const url = useMemo(() => `/api/reports/overview?${new URLSearchParams({ start, end, posIds: posIds.join(','), groupBy: 'day', compare: 'previous', team, orderOrigin, marketerId })}`, [start, end, posIds, team, orderOrigin, marketerId]);
  const { data: report, at, stale, loading, error, reload } = useApi<Report>(url, { keep: false });
  const trangThai = parseStatus(useOrderStatus()).label;
  const urlNgay = useUrlLoc(`${url}&theoNgay=1`);
  // "Tải lại": báo toast khi lượt tải thủ công thành công.
  const manualRef = useRef(false);
  const update = () => { manualRef.current = true; reload(); };
  useEffect(() => {
    if (loading || !manualRef.current) return;
    manualRef.current = false;
    if (!error) toast(`Đã cập nhật số liệu từ ${posIds.length} POS`);
  }, [loading, error, report, posIds.length]);
  // Giao diện mới (Đầu não 30/12/2026): mỗi người một dòng cộng các POS, bấm mũi tên mở ra từng POS. Bản cũ vẫn tách dòng theo POS.
  const nhieuPos = posIds.length > 1, splitPos = nhieuPos && !TOI_GIAN, moPos = nhieuPos && TOI_GIAN;
  const [dangMo, setDangMo] = useState<ReadonlySet<string>>(new Set());
  const cotCu = useDonCu({ bat: team === 'cskh' && orderOrigin === 'all' && (!marketerId || marketerId === 'all'), start, end, posIds });
  const cuCua = (r: Emp) => splitPos ? cotCu?.d?.pos[r.posId]?.[r.sellerId] : cotCu?.d?.nguoi[r.sellerId];
  const cmpPeriod = report?.comparePeriod ? compareText(report.comparePeriod) : null;
  const cmpLabel = cmpPeriod ? `so với ${cmpPeriod}` : 'so kỳ trước';
  const prevLabel = cmpPeriod ? `Kỳ so sánh ${cmpPeriod}` : 'Kỳ trước';
  const periodText = `${dmy(start)}–${dmy(end)}/${end.slice(0, 4)}`;
  const hasCmp = !!report?.compare;
  useEffect(() => { void fetchTargets(start.slice(0, 7)).then(setTargets); }, [start]);
  // CSKH: ưu tiên AOV và số đã gọi; ẩn đơn chia / chốt / tỷ lệ (bấm để hiện lại).
  const [showClose, setShowClose] = useState(false);
  const compact = team === 'cskh' && !showClose;
  useEffect(() => { setSortKey(team === 'cskh' ? 'aov' : 'rate'); setSortDesc(true); }, [team, setSortKey, setSortDesc]);
  // Số đã gọi (chỉ CSKH): cũng có bản lưu trong trình duyệt; nhóm khác không tải (url null) và không dùng.
  const callsUrl = useMemo(() => team === 'cskh' ? `/api/reports/calls?${new URLSearchParams({ start, end, posIds: posIds.join(','), team })}` : null, [team, start, end, posIds]);
  const callsApi = useApi<{ staff: CallsStaff[] }>(callsUrl);
  const calls = useMemo<Record<string, CallsStaff>>(() => team === 'cskh' ? Object.fromEntries((callsApi.data?.staff ?? []).map((s) => [s.authorId, s])) : {}, [team, callsApi.data]);

  const goalOf = useCallback((r: Emp) => {
    const t = targets[`employee:${r.sellerId}`];
    const hasGoal = !!(t?.revenue || t?.closedOrders);
    const done = hasGoal ? Math.min(150, t.revenue ? r.closedNet / t.revenue * 100 : r.closedOrders / t.closedOrders * 100) : Math.min(150, (closeRateOf(r, ms.rateBase) ?? 0) / RATE_THRESHOLDS.good * 100);
    return { t, hasGoal, done };
  }, [targets]);

  const employees: Emp[] = useMemo(() => {
    if (!report) return [];
    const days = [...new Set(report.current.byEmployeeDay.map((d) => d.day))].sort().slice(-7);
    // Nhiều POS: tách dòng theo POS (mỗi POS chỉ có số của nhân viên POS đó).
    const source = splitPos ? report.current.byEmployeePos : report.current.byEmployee.map((r) => ({ ...r, posId: moPos ? '' : posIds[0] ?? '' }));
    const rows = source
      .filter((r) => r.sellerId && (department === 'all' || (department === '__none' ? !r.department : r.department === department)))
      .filter((r) => r.assignedOrders || r.closedOrders);
    const rates = rows.map((r) => closeRateOf(r, ms.rateBase)).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const median = rates.length ? rates[Math.floor(rates.length / 2)] : 0;
    const assignedSorted = rows.map((r) => r.assignedOrders).sort((a, b) => a - b);
    const medAssigned = assignedSorted.length ? assignedSorted[Math.floor(assignedSorted.length / 2)] : 0;
    const emps: Emp[] = rows.map((r) => {
      const prev = splitPos ? report.compare?.byEmployeePos.find((x) => x.sellerId === r.sellerId && x.posId === r.posId) : report.compare?.byEmployee.find((x) => x.sellerId === r.sellerId);
      const rate = closeRateOf(r, ms.rateBase) ?? 0;
      const tag: Emp['tag'] = r.assignedOrders >= 10 && rate < Math.min(RATE_THRESHOLDS.good, median) * 0.8 ? { tone: 'red', label: 'Cần hỗ trợ' }
        : rate >= Math.max(RATE_THRESHOLDS.good, median) && r.assignedOrders >= medAssigned ? { tone: 'green', label: 'Hiệu suất cao' }
        : rate >= Math.max(RATE_THRESHOLDS.good, median) && r.assignedOrders < medAssigned ? { tone: TOI_GIAN ? 'gray' : 'blue', label: 'Chốt tốt, cần thêm data' }
        : r.assignedOrders > medAssigned * 1.5 && rate < median ? { tone: 'orange', label: 'Cân bằng data' }
        : { tone: 'gray', label: 'Duy trì' };
      return { ...r, spark: days.map((d) => report.current.byEmployeeDay.find((x) => x.sellerId === r.sellerId && x.day === d)?.closedOrders ?? 0), prevRate: (prev ? closeRateOf(prev, ms.rateBase) : null) ?? null, prevClosed: prev?.closedOrders ?? null, tag };
    });
    return sort.apply(emps, (r, k) => {
      const c = calls[r.sellerId];
      switch (k) {
        case 'name': return r.name;
        case 'department': return r.department ?? '';
        case 'assigned': return r.assignedOrders;
        case 'closed': return r.closedOrders;
        case 'rate': return closeRateOf(r, ms.rateBase);
        case 'prev': return r.prevRate;
        case 'aov': return r.averageOrder ?? 0;
        case 'net': return r.closedNet;
        case 'delivered': return r.groups.delivered.orders;
        case 'returned': return r.groups.returned.orders + r.groups.cancelled.orders;
        case 'customers': return c?.customers ?? 0;
        case 'notes': return callsOf(c);
        case 'perDay': return c && c.activeDays ? c.customers / c.activeDays : 0;
        case 'goal': return goalOf(r).done;
        default: return null;
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, department, sort.key, sort.desc, calls, splitPos, posIds, goalOf]);
  /** Từng POS của mỗi người, nhiều doanh thu trước: dòng con trong bảng và trang "Theo POS" của file xuất. */
  const cacPos = useMemo(() => {
    const m = new Map<string, Emp[]>();
    if (!report || !moPos) return m;
    const truoc = new Map((report.compare?.byEmployeePos ?? []).map((r) => [`${r.posId}:${r.sellerId}`, r]));
    for (const r of report.current.byEmployeePos) {
      if (!r.sellerId || !(r.assignedOrders || r.closedOrders)) continue;
      const p = truoc.get(`${r.posId}:${r.sellerId}`);
      m.set(r.sellerId, [...(m.get(r.sellerId) ?? []), { ...r, spark: [], prevRate: (p ? closeRateOf(p, ms.rateBase) : null) ?? null, prevClosed: p?.closedOrders ?? null, tag: { tone: 'gray', label: '' } }]);
    }
    for (const ds of m.values()) ds.sort((a, b) => b.closedNet - a.closedNet || b.assignedOrders - a.assignedOrders);
    return m;
  }, [report, moPos, ms.rateBase]);

  const active = useMemo(() => selected.length ? employees.filter((e) => selected.includes(e.sellerId)) : employees, [employees, selected]);
  const totals = useMemo(() => {
    const assigned = active.reduce((a, r) => a + r.assignedOrders, 0), closed = active.reduce((a, r) => a + r.closedOrders, 0);
    // Tỷ lệ chung = số chia đã chốt ÷ số chia (không vượt 100%), không phải đơn chốt ÷ đơn chia.
    const top = active.reduce((a, r) => a + closeRateTop(r, ms.rateBase), 0), den = active.reduce((a, r) => a + closeRateBase(r, ms.rateBase), 0);
    const rates = active.map((r) => closeRateOf(r, ms.rateBase)).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const median = rates.length ? rates[Math.floor(rates.length / 2)] : null;
    const prevAssigned = active.reduce((a, r) => a + ((splitPos ? report?.compare?.byEmployeePos.find((x) => x.sellerId === r.sellerId && x.posId === r.posId) : report?.compare?.byEmployee.find((x) => x.sellerId === r.sellerId))?.assignedOrders ?? 0), 0);
    const prevClosed = active.reduce((a, r) => a + (r.prevClosed ?? 0), 0);
    const prevRates = active.map((r) => r.prevRate).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const prevMedian = prevRates.length ? prevRates[Math.floor(prevRates.length / 2)] : null;
    const best = [...active].filter((r) => r.assignedOrders >= 10).sort((a, b) => (closeRateOf(b, ms.rateBase) ?? -1) - (closeRateOf(a, ms.rateBase) ?? -1))[0] ?? [...active].sort((a, b) => (closeRateOf(b, ms.rateBase) ?? -1) - (closeRateOf(a, ms.rateBase) ?? -1))[0];
    return { assigned, closed, rate: den ? top / den * 100 : null, median, prevAssigned, prevClosed, prevMedian, best, avgAssigned: active.length ? assigned / active.length : 0 };
  }, [active, report, splitPos, ms.rateBase]);
  // Sparkline thẻ "Tổng đơn chốt": đơn chốt mỗi ngày của những người đang xem (14 ngày gần nhất).
  const closedByDay = useMemo(() => {
    if (!report) return [];
    const ids = new Set(active.map((e) => e.sellerId));
    const m = new Map<string, number>();
    for (const d of report.current.byEmployeeDay) if (ids.has(d.sellerId)) m.set(d.day, (m.get(d.day) ?? 0) + d.closedOrders);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([, v]) => v);
  }, [report, active]);
  const chartRows = [...active].sort((a, b) => (closeRateOf(b, ms.rateBase) ?? -1) - (closeRateOf(a, ms.rateBase) ?? -1)).slice(0, 15).map((e) => ({ name: e.name.length > 22 ? `${e.name.slice(0, 21)}…` : e.name, rate: Number((closeRateOf(e, ms.rateBase) ?? 0).toFixed(1)), assigned: e.assignedOrders, id: e.sellerId, key: `${e.posId}:${e.sellerId}` }));
  const scatterRows = employees.map((e) => ({ x: e.assignedOrders, y: Number((closeRateOf(e, ms.rateBase) ?? 0).toFixed(1)), z: e.closedNet, name: e.name, id: e.sellerId, key: `${e.posId}:${e.sellerId}`, picked: selected.includes(e.sellerId) }));
  // Bảng xếp hạng nhanh chỉ xét Sale/CSKH (bỏ quản trị, MKT, trực page — họ được chia đơn nhưng không phải người chốt).
  const frontline = (d: string | null) => !d || /sale|bán hàng|cskh|chăm sóc/i.test(d);
  const quick = {
    top: [...active].filter((r) => r.assignedOrders >= 10 && frontline(r.department)).sort((a, b) => (closeRateOf(b, ms.rateBase) ?? -1) - (closeRateOf(a, ms.rateBase) ?? -1)).slice(0, 3),
    support: [...active].filter((r) => r.assignedOrders >= 10 && frontline(r.department)).sort((a, b) => (closeRateOf(a, ms.rateBase) ?? 999) - (closeRateOf(b, ms.rateBase) ?? 999)).slice(0, 3),
    balance: [...active].filter((r) => r.tag.label === 'Cân bằng data' || r.tag.label === 'Chốt tốt, cần thêm data').slice(0, 3),
  };
  const toggle = (id: string) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : s.length >= 8 ? s : [...s, id]);
  // Ô tìm tên chỉ lọc bảng chi tiết và file xuất (anh Vũ 29/12/2026: file theo đúng bảng đang xem); KPI, biểu đồ vẫn theo lựa chọn so sánh.
  const q = norm(query);
  const rows = q ? active.filter((r) => norm(r.name).includes(q)) : active;
  // Giao diện tối giản: cột Bộ phận chỉ hiện khi bảng trộn nhiều bộ phận, tiền viết gọn.
  const coBoPhan = !TOI_GIAN || hasMixedDept(rows), tien = TOI_GIAN ? short : money;
  const colCount = (cotCu ? 1 : 0) + (coBoPhan ? 2 : 1) + (splitPos ? 1 : 0) + (compact ? 3 : 4) + 4 + 1 + (compact ? 0 : (splitPos ? 1 : 2));

  const exportSlides = async () => {
    if (!report) return;
    const deck: Deck = {
      title: 'So sánh nhân viên', subtitle: `Kỳ ${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)} · so với kỳ liền trước · ${department === 'all' ? 'tất cả bộ phận' : department}`,
      meta: [{ label: 'Nhân sự', value: `${active.length} người` }, { label: 'Tổng đơn chia', value: vnNum(totals.assigned) }, { label: 'Tổng đơn chốt', value: vnNum(totals.closed) }, { label: 'Trung vị tỷ lệ chốt', value: pctText(totals.median) }],
      slides: [
        { title: 'Chỉ số đội ngũ', blocks: [{ type: 'kpis', columns: 5, items: [
          { label: 'Tổng nhân sự', value: vnNum(active.length), note: 'Có đơn chia hoặc đơn chốt trong kỳ', tone: 'green' },
          { label: 'Tổng đơn chia', value: vnNum(totals.assigned), delta: delta(totals.assigned, totals.prevAssigned), deltaLabel: cmpLabel, tone: 'blue' },
          { label: 'Tổng đơn chốt', value: vnNum(totals.closed), delta: delta(totals.closed, totals.prevClosed), deltaLabel: cmpLabel, note: `Tỷ lệ chốt chung ${pctText(totals.rate)}`, tone: 'teal' },
          { label: 'Trung vị tỷ lệ chốt', value: pctText(totals.median), note: `Mục tiêu tham chiếu ${RATE_THRESHOLDS.good}%`, tone: 'orange' },
          { label: 'Nhân viên nổi bật', value: totals.best?.name ?? '—', note: totals.best ? `${pctText(closeRateOf(totals.best, ms.rateBase))} (${closeRateTop(totals.best, ms.rateBase)} / ${closeRateBase(totals.best, ms.rateBase)})` : '', tone: 'lime' },
        ] }] },
        { title: 'Hiệu suất đội ngũ', subtitle: `Tỷ lệ chốt (%) · xanh đậm ≥ ${RATE_THRESHOLDS.good}%, xanh nhạt ≥ trung vị, cam dưới trung vị`, blocks: [
          { type: 'chart', height: Math.min(560, 60 + chartRows.length * 28), config: { type: 'bar', data: { labels: chartRows.map((r) => r.name), datasets: [{ label: 'Tỷ lệ chốt %', data: chartRows.map((r) => r.rate), backgroundColor: chartRows.map((r) => r.rate >= RATE_THRESHOLDS.good ? SLIDE_COLORS.green : r.rate >= (totals.median ?? 0) ? '#5bbf91' : SLIDE_COLORS.orange), borderRadius: 4, unit: '%' }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100 } } } } },
        ] },
        { title: 'Số đã nhận vs. tỷ lệ chốt', subtitle: 'Mỗi chấm một nhân viên; kích thước theo doanh thu đơn chốt', blocks: [
          { type: 'chart', height: 440, config: { type: 'bubble', data: { datasets: [{ label: 'Nhân viên', data: scatterRows.map((r) => ({ x: r.x, y: r.y, r: Math.max(5, Math.min(24, Math.sqrt(r.z / 1e6) * 2)), name: r.name })), backgroundColor: 'rgba(23,104,75,.55)', borderColor: SLIDE_COLORS.green }] }, options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c: unknown) => { const ctx = c as { raw: { x: number; y: number; name: string } }; return `${ctx.raw.name}: ${ctx.raw.x} đơn chia · ${ctx.raw.y}%`; } } } }, scales: { x: { title: { display: true, text: 'Đơn chia' }, beginAtZero: true }, y: { title: { display: true, text: 'Tỷ lệ chốt (%)' }, min: 0, max: 100 } } } } },
        ] },
        { title: 'Góc nhìn nhanh', layout: 'two', blocks: [
          { type: 'list', items: [{ label: 'NỔI BẬT', value: '', tone: 'green' }, ...quick.top.map((r) => ({ label: r.name, value: `${pctText(closeRateOf(r, ms.rateBase))} · ${closeRateTop(r, ms.rateBase)}/${closeRateBase(r, ms.rateBase)}`, tone: 'green' }))] },
          { type: 'list', items: [{ label: 'CẦN HỖ TRỢ', value: '', tone: 'red' }, ...quick.support.map((r) => ({ label: r.name, value: `${pctText(closeRateOf(r, ms.rateBase))} · ${closeRateTop(r, ms.rateBase)}/${closeRateBase(r, ms.rateBase)}`, tone: 'red' })), { label: 'CÂN BẰNG DATA', value: '', tone: 'orange' }, ...quick.balance.map((r) => ({ label: r.name, value: `${pctText(closeRateOf(r, ms.rateBase))} · ${closeRateTop(r, ms.rateBase)}/${closeRateBase(r, ms.rateBase)}`, tone: 'orange' }))] },
        ] },
        { title: 'So sánh chi tiết nhân viên', subtitle: 'Sắp xếp theo lựa chọn hiện tại trên web', blocks: [
          { type: 'table', columns: [{ label: '#' }, { label: 'Nhân viên' }, { label: 'Bộ phận' }, { label: 'Đơn chia', align: 'right' }, { label: 'Đơn chốt', align: 'right' }, { label: 'Tỷ lệ chốt', align: 'right' }, { label: 'Kỳ trước', align: 'right' }, { label: 'Doanh thu đơn chốt', align: 'right' }, { label: 'Giao TC', align: 'right' }, { label: 'Hoàn / Hủy', align: 'right' }, { label: 'Nhận xét' }],
            rows: active.map((r, i) => [i + 1, splitPos ? `${r.name} · ${posName(r.posId)}` : r.name, r.department ?? '—', r.assignedHidden ? '—' : vnNum(r.assignedOrders), vnNum(r.closedOrders), pctText(closeRateOf(r, ms.rateBase)), pctText(r.prevRate), vnMoney(r.closedNet), vnNum(r.groups.delivered.orders), `${vnNum(r.groups.returned.orders)} / ${vnNum(r.groups.cancelled.orders)}`, r.tag.label]) },
        ] },
      ],
    };
    await downloadDeck(deck, `slide-so-sanh-nhan-vien_${start}_${end}`);
  };

  const locFile = [locPos(posIds), `Bộ phận: ${department === 'all' ? team === 'cskh' ? 'CSKH' : team === 'sale' ? 'Sale' : 'tất cả' : department === '__none' ? 'chưa có bộ phận' : department}`, `đơn chốt = ${trangThai.toLowerCase()}`, selected.length ? `đang chọn ${rows.map((r) => r.name).filter((x, i, l) => l.indexOf(x) === i).join(', ')}` : moPos ? `${rows.length} người đang hiện trên bảng` : `${rows.length} dòng đang hiện trên bảng`, ...(q ? [`tìm "${query.trim()}"`] : [])].join(' · ');
  const exportExcel = async () => {
    const XLSX = await import('xlsx');
    const tong = rows.reduce((a, r) => ({ closedOrders: a.closedOrders + r.closedOrders, assignedOrders: a.assignedOrders + r.assignedOrders,
      net: a.net + r.closedNet, nhan: a.nhan + r.groups.delivered.orders, hoan: a.hoan + r.groups.returned.orders, huy: a.huy + r.groups.cancelled.orders, truoc: a.truoc + (r.prevClosed ?? 0) }),
      { closedOrders: 0, assignedOrders: 0, net: 0, nhan: 0, hoan: 0, huy: 0, truoc: 0 });
    const tenCot = ['Nhân viên', 'POS', 'Bộ phận', 'Đơn chia', 'Đơn chốt', 'Giao TC', 'Hoàn', 'Hủy', 'Kỳ trước: đơn chốt', 'Doanh thu đơn chốt', 'GTTB (AOV)', 'Tỷ lệ chốt %', 'Kỳ trước: tỷ lệ %', 'Nhận xét'];
    const dong = (r: Emp) => [r.name, r.posId ? posName(r.posId) : (cacPos.get(r.sellerId) ?? []).map((x) => posName(x.posId)).join(', '), r.department ?? '', r.assignedHidden ? '' : r.assignedOrders, r.closedOrders, r.groups.delivered.orders, r.groups.returned.orders, r.groups.cancelled.orders, r.prevClosed ?? '', r.closedNet, Math.round(r.averageOrder ?? 0), closeRateOf(r, ms.rateBase), r.prevRate, r.tag.label];
    const dongTong = rows.length > 1 ? [['Tổng', '', '', rows.some((r) => r.assignedHidden) ? '' : tong.assignedOrders, tong.closedOrders, tong.nhan, tong.hoan, tong.huy, tong.truoc, tong.net, tong.closedOrders ? Math.round(tong.net / tong.closedOrders) : '', closeRateOfMany(rows, ms.rateBase), '', '']] : [];
    luuTrang(XLSX, [
      { ten: 'So sánh nhân viên', cotYen: 1, dau: dongDau('So sánh nhân viên', start, end, locFile), rows: [tenCot, ...rows.map(dong), ...dongTong] },
      ...(moPos ? [{ ten: 'Từng POS', cotYen: 1, dau: dongDau('So sánh nhân viên, từng POS', start, end, locFile), rows: [tenCot.slice(0, -1), ...rows.flatMap((r) => (cacPos.get(r.sellerId) ?? []).map((x) => dong(x).slice(0, -1))), ...dongTong.map((x) => x.slice(0, -1))] }] : []),
    ], `so-sanh-nhan-vien_${start}_${end}.xlsx`);
  };

  const quickBlocks = [
    { icon: Award, title: 'Nhân viên nổi bật', subtitle: 'Tỷ lệ cao nhất, ≥ 10 đơn chia', rows: quick.top },
    { icon: Users, title: 'Cần hỗ trợ', subtitle: 'Tỷ lệ thấp nhất, ≥ 10 đơn chia', rows: quick.support },
    { icon: Scale, title: 'Cân bằng data', subtitle: 'Chốt tốt nhưng ít data, hoặc nhiều data chốt thấp', rows: quick.balance },
  ];

  const canNgay = { start, end, tenFile: `${team === 'cskh' ? 'cskh' : 'nhan-vien'}-theo-ngay_${start}_${end}.xlsx`, tai: async (lay) => {
            const o = { rows: (await lay<{ rows: NhanVienNgay[] }>(urlNgay!)).rows, giu: moPos ? rows.flatMap((r) => cacPos.get(r.sellerId) ?? []) : rows, tachPos: nhieuPos, start, end, tenPos: posName, loc: locFile };
            return team === 'cskh' ? trangCskh(o) : trangSale({ ...o, rateBase: ms.rateBase });
          } } satisfies Parameters<typeof useXuatTheoNgay>[0];
  const xuatNgay = useXuatTheoNgay(canNgay), nutNgay = <NutXuatTheoNgay {...canNgay} disabled={!report || !rows.length} />;
  const bieuDo = report && (
            <ChartCard id="hieu-suat-doi-ngu" icon={BarChart3} title="Hiệu suất đội ngũ" subtitle={`Tỷ lệ chốt (%) của ${chartRows.length} nhân viên cao nhất · vạch xám: trung vị ${pct(totals.median)} · vạch xanh: mục tiêu ${RATE_THRESHOLDS.good}%`}>
              {chartRows.length ? (
                <ChartContainer className="w-full aspect-auto" style={{ height: Math.max(220, chartRows.length * 30) }} config={{ rate: { label: 'Tỷ lệ chốt %', color: 'var(--primary)' } }}>
                  <BarChart data={chartRows} layout="vertical" margin={{ left: 8, right: 36 }}>
                    <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
                    <YAxis type="category" dataKey="name" width={140} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                    <ChartTooltip cursor={{ fill: 'var(--surface-2)' }} content={({ active: a, payload }) => a && payload?.length ? (
                      <TipBox title={payload[0].payload.name}><TipRow label="Tỷ lệ chốt" value={`${payload[0].payload.rate}%`} /><TipRow label="Đơn chia" value={vi.format(payload[0].payload.assigned)} /></TipBox>
                    ) : null} />
                    {totals.median !== null && <ReferenceLine x={Number(totals.median.toFixed(1))} stroke="var(--ink-4)" strokeDasharray="4 4" />}
                    <ReferenceLine x={RATE_THRESHOLDS.good} stroke="var(--good)" strokeDasharray="4 4" />
                    <Bar dataKey="rate" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={motionOn}>
                      {chartRows.map((r) => <Cell key={r.key} fill={r.rate >= RATE_THRESHOLDS.good ? 'var(--primary)' : r.rate >= (totals.median ?? 0) ? 'var(--ring)' : 'var(--t-orange)'} />)}
                      <LabelList dataKey="rate" position="right" formatter={(v) => pct(Number(v))} fontSize={11} fill="var(--ink-2)" className="num" />
                    </Bar>
                  </BarChart>
                </ChartContainer>
              ) : <EmptyState text="Không có nhân viên có đơn trong kỳ." />}
            </ChartCard>
  );
  const chamDo = report && (
            <ChartCard id="don-chia-ty-le-chot" icon={Scale} title="Đơn chia vs. tỷ lệ chốt" subtitle="Mỗi chấm một người · cỡ chấm theo doanh thu · bấm chấm để so sánh">
              {scatterRows.length ? (
                <ChartContainer className="h-72 w-full aspect-auto" config={{ y: { label: 'Tỷ lệ chốt', color: 'var(--primary)' } }}>
                  <ScatterChart margin={{ top: 10, right: 16, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                    <XAxis type="number" dataKey="x" name="Đơn chia" tickLine={false} axisLine={false} label={{ value: 'Đơn chia', position: 'insideBottomRight', offset: -4, fontSize: 11, fill: 'var(--ink-3)' }} />
                    <YAxis type="number" dataKey="y" name="Tỷ lệ chốt" domain={[0, 100]} tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => `${v}%`} />
                    <ZAxis type="number" dataKey="z" range={[40, 400]} />
                    <ChartTooltip cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1, strokeDasharray: '3 3' }} content={({ active: a, payload }) => a && payload?.length ? (
                      <TipBox title={payload[0].payload.name}><TipRow label="Đơn chia" value={vi.format(payload[0].payload.x)} /><TipRow label="Tỷ lệ chốt" value={`${payload[0].payload.y}%`} /><TipRow label="Doanh thu" value={money(payload[0].payload.z)} /></TipBox>
                    ) : null} />
                    <ReferenceLine y={RATE_THRESHOLDS.good} stroke="var(--good)" strokeDasharray="4 4" />
                    <ReferenceLine x={Math.round(totals.avgAssigned)} stroke="var(--ink-4)" strokeDasharray="4 4" />
                    <Scatter data={scatterRows} isAnimationActive={motionOn} className="cursor-pointer" onClick={(d) => { const id = (d as { payload?: { id?: string } })?.payload?.id; if (id) toggle(id); }}>
                      {scatterRows.map((r) => <Cell key={r.key} fill={r.picked || !selected.length ? 'var(--primary)' : 'var(--line-3)'} stroke={r.picked ? 'var(--primary-2)' : 'none'} strokeWidth={r.picked ? 2 : 0} />)}
                    </Scatter>
                  </ScatterChart>
                </ChartContainer>
              ) : <EmptyState text="Không có dữ liệu." />}
              <div className="mt-2 grid grid-cols-2 gap-1 text-[11px] text-ink-3"><span>↖ Chốt tốt, cần thêm data</span><span className="text-right">Hiệu suất cao ↗</span><span>↙ Cần hỗ trợ, ưu tiên coaching</span><span className="text-right">Cân bằng data ↘</span></div>
            </ChartCard>
  );
  /** Các ô số của một dòng, dùng chung cho dòng người và dòng từng POS. Cuộc gọi chỉ đếm theo người nên dòng POS để trống. */
  const oSo = (r: Emp, c: CallsStaff | undefined, con = false) => { const khongGoi = con ? '' : '—'; return <>
    {compact ? <>
      <td className="n">{c ? vi.format(c.customers) : khongGoi}</td>
      <td className="n">{c ? vi.format(callsOf(c)) : khongGoi}</td>
      <td className="n">{c && c.activeDays ? vi.format(Math.round(c.customers / c.activeDays)) : khongGoi}</td>
    </> : <>
      <td className="n">{r.assignedHidden ? '—' : vi.format(r.assignedOrders)}</td>
      <td className="n">{vi.format(r.closedOrders)}</td>
      <td className={`n ${r.assignedHidden ? '' : rateTextClass(closeRateOf(r, ms.rateBase))}`} title="Trong số chia, bao nhiêu đơn đã chốt (cột Đơn chốt đếm theo ngày tạo đơn nên có thể khác số đơn chia)">{r.assignedHidden ? '—' : pct(closeRateOf(r, ms.rateBase))}{!r.assignedHidden && closeRateBase(r, ms.rateBase) > 0 && <span className="block text-[11px] font-normal text-ink-3">{vi.format(closeRateTop(r, ms.rateBase))}/{vi.format(closeRateBase(r, ms.rateBase))}{!TOI_GIAN && ' đã chốt'}</span>}</td>
      <td className="n mut text-xs"><span className="inline-flex items-center gap-1.5">{pct(r.prevRate)}{closeRateOf(r, ms.rateBase) !== null && r.prevRate !== null && <DeltaPill value={(closeRateOf(r, ms.rateBase) ?? 0) - r.prevRate} suffix={TOI_GIAN ? '' : ' điểm'} />}</span></td>
    </>}
    <td className="n">{r.averageOrder ? tien(r.averageOrder) : '—'}</td>
    <td className="n">{tien(r.closedNet)}</td>
    {cotCu && <DonCuTd c={cotCu} v={r.posId && moPos ? cotCu.d?.pos[r.posId]?.[r.sellerId] : cuCua(r)} net={r.closedNet} />}
    <td className="n">{vi.format(r.groups.delivered.orders)}</td>
    <td className="n">{vi.format(r.groups.returned.orders)} / {vi.format(r.groups.cancelled.orders)}</td>
  </>; };
  const bangTo = report && (
          <ChartCard id="so-sanh-chi-tiet" icon={Users} title={`So sánh chi tiết nhân viên (${rows.length} nhân viên)`} subtitle="Bấm tên để so sánh · bấm tiêu đề cột để sắp xếp · rê chuột vào dòng xem 7 ngày đơn chốt gần nhất"
            action={team === 'cskh' ? <Button size="sm" variant="outline" onClick={() => setShowClose(!showClose)} aria-pressed={showClose}>{showClose ? 'Ẩn cột chốt' : 'Hiện cột chốt'}</Button> : undefined}>
            <TableWrap maxHeight="36rem" sticky minWidth={720}>
              <table className={`tbl sticky-first ${TOI_GIAN ? 'tg-hep' : ''}`}>
                <thead><tr>
                  <SortTh k="name" label="Nhân viên" sort={sort} align="left" />
                  {splitPos && <Th>POS</Th>}
                  {coBoPhan && <SortTh k="department" label="Bộ phận" sort={sort} align="left" />}
                  {compact ? <>
                    <SortTh k="customers" label="Khách đã gọi" sort={sort} />
                    <SortTh k="notes" label="Cuộc gọi" sort={sort} />
                    <SortTh k="perDay" label="Khách/ngày" sort={sort} />
                  </> : <>
                    <SortTh k="assigned" label="Đơn chia" sort={sort} />
                    <SortTh k="closed" label="Đơn chốt" sort={sort} />
                    <SortTh k="rate" label="Tỷ lệ chốt" sort={sort} />
                    <SortTh k="prev" label="Kỳ trước" sort={sort} />
                  </>}
                  <SortTh k="aov" label="GTTB (AOV)" sort={sort} />
                  <SortTh k="net" label="Doanh thu đơn chốt" sort={sort} />
                  {cotCu && <DonCuTh />}
                  <SortTh k="delivered" label="Giao TC" sort={sort} />
                  <SortTh k="returned" label="Hoàn / Hủy" sort={sort} />
                  <Th>7 ngày</Th>
                  {!compact && <>{!splitPos && <SortTh k="goal" label="Hoàn thành mục tiêu" sort={sort} align="left" />}<Th>Nhận xét</Th></>}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => {
                    const rate = closeRateOf(r, ms.rateBase) ?? 0;
                    const picked = selected.includes(r.sellerId);
                    const { t, hasGoal, done } = goalOf(r);
                    const goalText = hasGoal ? (t.revenue ? `${short(r.closedNet)} / ${short(t.revenue)} ₫` : `${vi.format(r.closedOrders)} / ${vi.format(t.closedOrders)} đơn`) : `tỷ lệ ${pct(rate, 0)} / ${RATE_THRESHOLDS.good}%`;
                    const c = calls[r.sellerId];
                    const con = cacPos.get(r.sellerId) ?? [], mo = con.length > 1 && dangMo.has(r.sellerId);
                    return (<Fragment key={`${r.posId}:${r.sellerId}`}>
                      <tr className={picked ? 'bg-tint-2 [&>td:first-child]:bg-tint-2' : ''}>
                        <td>
                          <span className="flex items-center gap-2">
                            {moPos && (con.length > 1 ? <button type="button" className="tg-mo-pos" aria-expanded={mo} aria-label={`${mo ? 'Thu' : 'Mở'} từng POS của ${r.name}`} title="Từng POS" onClick={() => setDangMo((s) => { const m = new Set(s); if (!m.delete(r.sellerId)) m.add(r.sellerId); return m; })}><ChevronRight size={14} /></button> : <span className="w-5 shrink-0" />)}
                            {!TOI_GIAN && <span className="num w-5 shrink-0 text-right text-[11px] text-ink-4">{i + 1}</span>}
                            <button type="button" aria-pressed={picked} onClick={() => toggle(r.sellerId)}
                              className={`flex min-w-0 items-center gap-2 rounded-md text-[13px] tap font-medium transition-colors duration-[var(--dur)] ease-[var(--ease)] hover:text-primary ${picked ? 'text-primary' : 'text-ink'}`}>
                              {!TOI_GIAN && <Avatar name={r.name} size="sm" />}<span className="text-left leading-snug [overflow-wrap:anywhere]"><StaffName id={r.sellerId} name={TOI_GIAN && !coBoPhan ? tenGon(r.name) : r.name} tenure={false} link={false} /></span>
                            </button>
                            <HoverReveal>
                              <Tooltip content={picked ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh (tối đa 8 người)'}>
                                <button type="button" aria-label={picked ? `Bỏ ${r.name} khỏi so sánh` : `Thêm ${r.name} vào so sánh`} onClick={() => toggle(r.sellerId)}
                                  className="grid size-6 place-items-center rounded-[5px] text-ink-3 tap transition-colors duration-[var(--dur)] ease-[var(--ease)] hover:bg-tint hover:text-primary">
                                  {picked ? <X size={13} /> : <Plus size={13} />}
                                </button>
                              </Tooltip>
                            </HoverReveal>
                          </span>
                        </td>
                        {splitPos && <td className="text-xs"><PosBadge posId={r.posId} size={16} className="mr-1.5 align-middle" />{posName(r.posId)}</td>}
                        {coBoPhan && <td className="mut text-xs">{r.department ?? '—'}</td>}
                        {oSo(r, c)}
                        <td><Sparkline data={r.spark} width={TOI_GIAN ? 52 : 72} height={22} reveal={!TOI_GIAN} color={rate >= RATE_THRESHOLDS.good ? 'var(--primary)' : 'var(--t-orange)'} /></td>
                        {!compact && <>
                          {!splitPos && <td>
                            <span className="flex items-center gap-2"><ProgressBar value={Math.min(100, done)} max={100} width={64} color={doneColor(done)} /><span className="num text-xs">{Math.round(done)}%</span></span>
                            <span className="num block text-[11px] font-semibold text-ink-3">{goalText}</span>
                            {(() => {
                              if (!t?.revenue || today < start || today > end) return null;
                              const days = daysInMonth(start.slice(0, 7));
                              const daily = t.revenue / days;
                              const todayNet = report.current.byEmployeeDay.filter((d) => d.sellerId === r.sellerId && d.day === today).reduce((a, d) => a + d.closedNet, 0);
                              const dp = todayNet / daily * 100;
                              return (
                                <Tooltip content={<><b>KPI ngày</b><span className="r"><span>Mục tiêu tháng</span><span className="num">{money(t.revenue)}</span></span><span className="r"><span>Ngày làm việc</span><span className="num">{days}</span></span><span className="r"><span>KPI mỗi ngày</span><span className="num">{money(daily)}</span></span><span className="how block">Hôm nay {money(todayNet)} ÷ {money(daily)} = {pct(dp, 0)}</span></>}>
                                  <span className="mt-0.5 block text-[11px] text-ink-2">Hôm nay <span className={`num ${dayTone(dp)}`}>{pct(dp, 0)}</span> · <span className="num">{short(todayNet)} / {short(daily)} ₫</span></span>
                                </Tooltip>
                              );
                            })()}
                          </td>}
                          <td><StatusChip tone={r.tag.tone}>{r.tag.label}</StatusChip></td>
                        </>}
                      </tr>
                      {mo && con.map((x) => <tr key={x.posId} className="tg-dong-pos">
                        <td className="text-xs"><span className="flex items-center gap-1.5 pl-7"><PosBadge posId={x.posId} size={16} />{posName(x.posId)}</span></td>
                        {coBoPhan && <td aria-label="Bộ phận như dòng trên" />}{oSo(x, undefined, true)}<td colSpan={compact ? 1 : 3} aria-label="Xem ở dòng gộp" />
                      </tr>)}
                      {/* POS kỳ này chỉ có đơn cũ: thêm dòng để cộng các dòng con đúng bằng dòng người. */}
                      {mo && cotCu?.d && POS.filter((p) => cotCu.d!.pos[p.id]?.[r.sellerId]?.cu.orders && !con.some((x) => x.posId === p.id)).map((p) => <tr key={p.id} className="tg-dong-pos">
                        <td className="text-xs"><span className="flex items-center gap-1.5 pl-7"><PosBadge posId={p.id} size={16} />{posName(p.id)}</span></td>
                        <td colSpan={(coBoPhan ? 3 : 2) + (compact ? 3 : 4)} aria-label="Kỳ này chưa có đơn nào khác" /><DonCuTd c={cotCu} v={cotCu.d!.pos[p.id][r.sellerId]} net={0} /><td colSpan={compact ? 3 : 5} aria-hidden="true" />
                      </tr>)}
                    </Fragment>
                    );
                  })}
                  {cotCu && !q && department === 'all' && <HangDonCu c={cotCu} da={new Set(rows.map((r) => splitPos ? `${r.posId}:${r.sellerId}` : r.sellerId))} tenPos={splitPos ? (id) => POS.find((x) => x.id === id)?.name ?? id : undefined} truoc={(coBoPhan ? 3 : 2) + (compact ? 3 : 4)} sau={colCount - (coBoPhan ? 6 : 5) - (splitPos ? 1 : 0) - (compact ? 3 : 4) + 1} />}
                  {!rows.length && <tr><td colSpan={colCount} className="py-6 text-center text-xs text-ink-3">{q ? `Không có nhân viên tên "${query.trim()}".` : 'Không có nhân viên có đơn trong kỳ.'}</td></tr>}
                </tbody>
                {rows.length > 0 && (() => {
                  const T = rows.reduce((a, r) => ({ assigned: a.assigned + r.assignedOrders, closed: a.closed + r.closedOrders, net: a.net + r.closedNet, delivered: a.delivered + r.groups.delivered.orders, returned: a.returned + r.groups.returned.orders, cancelled: a.cancelled + r.groups.cancelled.orders, calls: a.calls + callsOf(calls[r.sellerId]), customers: a.customers + (calls[r.sellerId]?.customers ?? 0), top: a.top + closeRateTop(r, ms.rateBase), den: a.den + closeRateBase(r, ms.rateBase) }), { top: 0, den: 0, assigned: 0, closed: 0, net: 0, delivered: 0, returned: 0, cancelled: 0, calls: 0, customers: 0 });
                  const hidden = rows.some((r) => r.assignedHidden);
                  return (
                    <tfoot><tr>
                      <td className="bg-surface-2">Tổng · <span className="num">{vi.format(rows.length)}</span> người</td>{splitPos && <td />}{coBoPhan && <td />}
                      {compact ? <><td className="n">{vi.format(T.customers)}</td><td className="n">{vi.format(T.calls)}</td><td /></>
                        : <><td className="n">{hidden ? '—' : vi.format(T.assigned)}</td><td className="n">{vi.format(T.closed)}</td><td className="n">{hidden || !T.den ? '—' : pct(T.top / T.den * 100)}</td><td /></>}
                      <td className="n">{T.closed ? tien(T.net / T.closed) : '—'}</td>
                      <td className="n">{tien(T.net)}</td>
                      {cotCu && <DonCuTd c={cotCu} v={!q && department === 'all' ? cotCu.d?.tong : congChotCu(rows.map(cuCua))} net={T.net} />}
                      <td className="n">{vi.format(T.delivered)}</td>
                      <td className="n">{vi.format(T.returned)} / {vi.format(T.cancelled)}</td>
                      <td />{!compact && <>{!splitPos && <td />}<td /></>}
                    </tr></tfoot>
                  );
                })()}
              </table>
            </TableWrap>
          </ChartCard>
  );
  if (TOI_GIAN) {
    const cs = team === 'cskh', net = active.reduce((a, x) => a + x.closedNet, 0), goiSo = active.reduce((a, x) => a + (calls[x.sellerId]?.customers ?? 0), 0);
    const nguoi = report?.current.byEmployee.filter((x) => active.some((a) => a.sellerId === x.sellerId)) ?? [];
    const dau = [...nguoi].sort((a, b) => b.closedNet - a.closedNet).slice(0, 5), thap = nguoi.filter((x) => x.assignedOrders >= 10 && frontline(x.department)).sort((a, b) => (closeRateOf(a, ms.rateBase) ?? 999) - (closeRateOf(b, ms.rateBase) ?? 999)).slice(0, 5);
    const ids = new Set(active.map((x) => x.sellerId)), theoNgay = new Map<string, number>();
    for (const d of report?.current.byEmployeeDay ?? []) if (ids.has(d.sellerId)) theoNgay.set(d.day, (theoNgay.get(d.day) ?? 0) + d.closedNet);
    const ngay = [...theoNgay.entries()].sort(([a], [b]) => a.localeCompare(b));
    const gop = active.reduce((a, x) => ({ nhan: a.nhan + x.groups.delivered.orders, hoan: a.hoan + x.groups.returned.orders, huy: a.huy + x.groups.cancelled.orders }), { nhan: 0, hoan: 0, huy: 0 });
    const chon = department !== 'all' || !!q || selected.length > 0;
    return (
      <div className="tg-kpi">
        <PageHeader eyebrow={periodText} title="So sánh nhân viên" subtitle="Người có đơn chia hoặc đơn chốt trong kỳ" badge={<StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} />} />
        <VaoKhe ten="hanh-dong">
          <NutXuat disabled={!report || xuatNgay.dang} ds={[{ ten: 'Bảng nhân viên (Excel)', chay: () => void exportExcel() }, { ten: 'Theo từng ngày (Excel)', chay: () => void xuatNgay.xuat() }, { ten: 'Bản trình chiếu', chay: () => void exportSlides() }]} />
        </VaoKhe>
        <PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} />
        <OrderOriginFilter team={team} marketers={report?.origins} />
        {error && !report && <ErrorBox error={error} onRetry={reload} />}
        {!report ? !error && <ChoTai /> : <>
          <div className="tg-luoi tg-hs-luoi" aria-busy={loading}><div className="tg-hang1">
            <TheLon icon={ICON.revenue} ten="Doanh thu đơn chốt" so={short(net)} kem={cs ? undefined : `${vi.format(new Set(active.map((x) => x.sellerId)).size)} người`} i="Doanh thu sau giảm giá và quà của những người đang xem, theo ngày tạo đơn.">
              {ngay.length > 1 ? <CongDon day={ngay.map(([, n]) => n)} soNgay={ngay.length} dau={dmy(ngay[0][0])} cuoi={dmy(ngay[ngay.length - 1][0])} />
                : <div className="tg-mot mt-auto"><DsThanh ds={([['nhan', 'Đã nhận', gop.nhan], ['hoan', 'Hoàn', gop.hoan], ['huy', 'Hủy', gop.huy]] as const).map(([key, ten, n]) => ({ key, ten, so: vi.format(n), ti: totals.closed ? n / totals.closed * 100 : 0, dam: true }))} /></div>}
            </TheLon>
            <ONho icon={CheckCircle2} ten="Đơn chốt" so={vi.format(totals.closed)} d={hasCmp ? delta(totals.closed, totals.prevClosed) : undefined} goi={hasCmp ? `${prevLabel}: ${vi.format(totals.prevClosed)}` : undefined} />
            {cs ? <ONho icon={Phone} ten="Số đã gọi" so={callsApi.data ? vi.format(goiSo) : '—'} phu="khách" goi="Khách có ghi chú cuộc gọi trong kỳ." />
              : <ONho icon={BarChart3} ten="Tỷ lệ chốt" so={pct(totals.rate)} lop={rateTextClass(totals.rate)} phu={`Giữa đội ${pct(totals.median)}`} goi={`Số chia đã chốt chia tổng số chia. "Giữa đội" là mức của người đứng giữa. Mục tiêu ${RATE_THRESHOLDS.good}%.`} />}
            {cs ? <ONho icon={Users} ten="Số người" so={vi.format(new Set(active.map((x) => x.sellerId)).size)} phu="có đơn trong kỳ" />
              : <ONho icon={ClipboardList} ten="Đơn chia" so={vi.format(totals.assigned)} d={hasCmp ? delta(totals.assigned, totals.prevAssigned) : undefined} phu={`${vi.format(Math.round(totals.avgAssigned))} một người`} />}
            <ONho icon={ICON.aov} ten="Một đơn" so={totals.closed ? short(net / totals.closed) : '—'} goi="Doanh thu chia số đơn chốt." />
            <The lop="tg-viec" ten={cs ? 'Doanh thu cao nhất' : 'Chốt thấp nhất'} i={cs ? 'Theo doanh thu đơn chốt trong kỳ. Bấm tên để chọn so sánh.' : 'Tỷ lệ chốt thấp nhất trong người có từ 10 đơn chia. Bấm tên để chọn so sánh.'}>
              {cs ? <DsSo ds={dau.map((x) => ({ ten: tenGon(x.name), so: short(x.closedNet), goi: `${vi.format(x.closedOrders)} đơn chốt`, onClick: () => toggle(x.sellerId) }))} />
                : thap.length ? <DsSo ds={thap.map((x) => ({ ten: tenGon(x.name), so: pct(closeRateOf(x, ms.rateBase)), lop: rateTextClass(closeRateOf(x, ms.rateBase)), goi: `${closeRateTop(x, ms.rateBase)}/${closeRateBase(x, ms.rateBase)} số chia đã chốt`, onClick: () => toggle(x.sellerId) }))} /> : <p className="tg-trong">Chưa ai đủ 10 đơn chia.</p>}
            </The>
          </div></div>
          <TheTab cuoi={<div className="tg-loc-hang">
            <label className="relative flex min-w-0 flex-1 basis-52 items-center"><Search size={14} className="pointer-events-none absolute left-3 text-ink-4" aria-hidden="true" />
              <input type="search" className="field pl-8" placeholder="Tìm tên" aria-label="Tìm tên nhân viên trong bảng" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
            {report.departments.length > 1 && <NutChon icon={Layers} ten="Bộ phận" value={department} macDinh="all" options={[{ value: 'all', label: 'Mọi bộ phận' }, ...report.departments.map((d) => ({ value: d, label: d })), { value: '__none', label: 'Chưa có bộ phận' }]} onChange={(v) => { setDepartment(v); setSelected([]); }} />}
            {selected.map((id) => { const e = employees.find((x) => x.sellerId === id); return e ? <button key={id} type="button" className="btn sm" onClick={() => toggle(id)} aria-label={`Bỏ ${e.name} khỏi so sánh`}>{tenGon(e.name)}<X size={12} /></button> : null; })}
            {chon && <button type="button" className="btn sm ghost" onClick={() => { setSelected([]); setQuery(''); setDepartment('all'); }}>Bỏ lọc</button>}
          </div>} tabs={[
            { id: 'bang', ten: 'Bảng nhân viên', so: rows.length, noi: bangTo },
            !cs && { id: 'ty-le', ten: 'Xếp theo tỷ lệ chốt', noi: bieuDo },
            !cs && { id: 'cham', ten: 'Đơn chia và tỷ lệ', noi: chamDo },
            !cs && { id: 'nhanh', ten: 'Nổi bật, cần hỗ trợ', noi: <div className="grid gap-6 lg:grid-cols-3">{quickBlocks.map((b) => <The key={b.title} ten={b.title} i={b.subtitle}>{b.rows.length ? <DsSo ds={b.rows.map((x) => ({ ten: splitPos ? `${tenGon(x.name)}, ${posName(x.posId)}` : tenGon(x.name), so: pct(closeRateOf(x, ms.rateBase)), phu: `${closeRateTop(x, ms.rateBase)}/${closeRateBase(x, ms.rateBase)}`, onClick: () => toggle(x.sellerId) }))} /> : <p className="tg-trong">Chưa có.</p>}</The>)}</div> },
          ]} />
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)} · so với kỳ liền trước`} title="So sánh nhân viên" subtitle="Tỷ lệ chốt = trong số đơn chia trong kỳ, bao nhiêu đơn đã chốt (không vượt 100%)"
        badge={<StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} />}
        actions={<><Button variant="outline" onClick={exportSlides} disabled={!report}>Xuất slide</Button>{nutNgay}<Button onClick={exportExcel} disabled={!report}>Xuất Excel</Button></>} />
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset}
        onStart={setStart} onEnd={setEnd} loading={loading} onReload={update} />
      <PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} />
      <OrderOriginFilter team={team} marketers={report?.origins} />
      {report && (
        <Toolbar>
          <span className="px-1 text-[12.5px] font-semibold text-ink-2">Bộ phận</span>
          {/* Bộ phận là viên bấm thẳng, không menu thả (bộ nút C, anh Vũ 11/12/2026: POS, bộ phận, kỳ luôn là viên bấm). */}
          <fieldset className="vien-c sm"><legend className="sr-only">Bộ phận</legend>
            {[['all', 'Tất cả'] as const, ...report.departments.map((d) => [d, d] as const), ['__none', 'Chưa có bộ phận'] as const].map(([v, label]) =>
              <button key={v} type="button" aria-pressed={department === v} onClick={() => { setDepartment(v); setSelected([]); }}>{label}</button>)}
          </fieldset>
          <label className="relative flex min-w-0 flex-1 basis-52 items-center sm:max-w-72">
            <Search size={14} className="pointer-events-none absolute left-3 text-ink-4" aria-hidden="true" />
            <input type="search" className="field pl-8" placeholder="Tìm tên nhân viên" aria-label="Tìm tên nhân viên trong bảng" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <span className="hidden h-6 w-px bg-line-2 sm:block" aria-hidden="true" />
          <span className="text-[12.5px] font-semibold text-ink-2">So sánh{selected.length ? <span className="num ml-1 text-ink-3">{selected.length}/8</span> : <span className="ml-1 font-normal text-ink-3">· bấm tên trong bảng hoặc chọn ở đây</span>}</span>
          {selected.map((id) => { const e = employees.find((x) => x.sellerId === id); return e ? (
            <button key={id} type="button" onClick={() => toggle(id)} aria-label={`Bỏ ${e.name} khỏi so sánh`}
              className="flex items-center gap-1 rounded-full border border-primary/40 bg-tint px-2.5 py-1 text-xs font-medium text-primary transition-[background-color,border-color,color] duration-[var(--dur)] ease-[var(--ease)] hover:border-primary hover:text-primary-2">
              {e.name}<X size={12} />
            </button>
          ) : null; })}
          <Select value="__pick" items={{ __pick: '+ Thêm nhân viên', ...Object.fromEntries(employees.map((e) => [e.sellerId, e.name])) }} onValueChange={(v) => { if (v && v !== '__pick') toggle(String(v)); }}>
            <SelectTrigger className="min-w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{employees.filter((e) => !selected.includes(e.sellerId)).map((e) => <SelectItem key={e.sellerId} value={e.sellerId}>{e.name}</SelectItem>)}</SelectContent>
          </Select>
          {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Bỏ chọn</Button>}
        </Toolbar>
      )}
      {error && !report && <ErrorBox error={error} onRetry={reload} />}
      {!report && !error && (
        <>
          <SkeletonKpis count={5} className="xl:grid-cols-5" />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]">
            <ChartCard id="hieu-suat-doi-ngu" icon={BarChart3} title="Hiệu suất đội ngũ" loading><div className="h-56" /></ChartCard>
            <ChartCard id="don-chia-ty-le-chot" icon={Scale} title="Đơn chia vs. tỷ lệ chốt" loading><div className="h-56" /></ChartCard>
            <ChartCard icon={Award} title="Góc nhìn nhanh" loading><div className="h-56" /></ChartCard>
          </div>
          <ChartCard id="so-sanh-chi-tiet" icon={Users} title="So sánh chi tiết nhân viên" loading><div className="h-64" /></ChartCard>
        </>
      )}
      {report && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
            <KpiCard icon={Users} tone="green" label="Tổng nhân sự" value={vi.format(active.length)} countUp rawValue={active.length} format={(n) => vi.format(Math.round(n))} note={`Có đơn chia hoặc đơn chốt trong kỳ${selected.length ? ' · đang so sánh' : ''}`}
              tooltip={{ period: periodText, current: `${vi.format(active.length)} người`, definition: 'Nhân viên có đơn chia hoặc đơn chốt trong kỳ, theo bộ phận và POS đã chọn (đang so sánh thì chỉ tính người đã chọn).' }} />
            <KpiCard icon={ClipboardList} tone="blue" label="Tổng đơn chia" value={vi.format(totals.assigned)} countUp rawValue={totals.assigned} format={(n) => vi.format(Math.round(n))} delta={delta(totals.assigned, totals.prevAssigned)} deltaLabel={cmpLabel} note={`Trung bình ${vi.format(Math.round(totals.avgAssigned))} đơn/người`}
              tooltip={{ period: periodText, current: vi.format(totals.assigned), previous: hasCmp ? vi.format(totals.prevAssigned) : undefined, previousLabel: prevLabel, diff: hasCmp ? diffText(totals.assigned, totals.prevAssigned) : undefined, definition: 'Số đơn được chia cho nhân viên trong kỳ (Pancake "Phân công cho NV").' }} />
            <KpiCard icon={CheckCircle2} tone="teal" label="Tổng đơn chốt" value={vi.format(totals.closed)} countUp rawValue={totals.closed} format={(n) => vi.format(Math.round(n))} delta={delta(totals.closed, totals.prevClosed)} deltaLabel={cmpLabel} note={`Tỷ lệ chốt chung ${pct(totals.rate)}`} sparkline={closedByDay}
              tooltip={{ period: periodText, current: vi.format(totals.closed), previous: hasCmp ? vi.format(totals.prevClosed) : undefined, previousLabel: prevLabel, diff: hasCmp ? diffText(totals.closed, totals.prevClosed) : undefined, definition: 'Đơn đã xác nhận trong kỳ (như Pancake, không tính hủy/xóa). Tỷ lệ chốt chung = số chia đã chốt ÷ số chia. Cột Đơn chốt đếm theo ngày tạo đơn (đơn tạo trong kỳ đã chốt).' }} />
            <KpiCard icon={BarChart3} tone="orange" label="Trung vị tỷ lệ chốt" value={pct(totals.median)} countUp rawValue={totals.median ?? undefined} format={(n) => pct(n)} delta={totals.median !== null && totals.prevMedian !== null ? totals.median - totals.prevMedian : null} deltaLabel={`điểm % ${cmpLabel}`} note={`Mục tiêu tham chiếu ${RATE_THRESHOLDS.good}%`}
              tooltip={{ period: periodText, current: pct(totals.median), previous: hasCmp ? pct(totals.prevMedian) : undefined, previousLabel: prevLabel, diff: totals.median !== null && totals.prevMedian !== null ? `${totals.median - totals.prevMedian >= 0 ? '+' : '−'}${Math.abs(totals.median - totals.prevMedian).toFixed(1).replace('.', ',')} điểm` : undefined, definition: `Trung vị tỷ lệ chốt của từng nhân viên (số chia đã chốt ÷ số chia); mục tiêu tham chiếu ${RATE_THRESHOLDS.good}%.` }} />
            <KpiCard icon={Trophy} tone="lime" label="Nhân viên nổi bật" className="max-xl:col-span-2" value={totals.best ? pct(closeRateOf(totals.best, ms.rateBase)) : '—'} countUp rawValue={(totals.best ? closeRateOf(totals.best, ms.rateBase) : null) ?? undefined} format={(n) => pct(n)}
              note={totals.best ? `${totals.best.name} · ${closeRateTop(totals.best, ms.rateBase)} / ${closeRateBase(totals.best, ms.rateBase)} đơn` : 'Chưa đủ dữ liệu'}
              tooltip={{ period: periodText, current: totals.best?.name ?? '—', definition: 'Người có tỷ lệ chốt cao nhất trong số nhân viên có ≥ 10 đơn chia (không đủ thì lấy cao nhất chung).' }} />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]">
            {bieuDo}
            {chamDo}
            <div className="space-y-3">
              {quickBlocks.map((b) => (
                <ChartCard key={b.title} icon={b.icon} title={b.title} subtitle={b.subtitle}>
                  {b.rows.length ? (
                    <ol className="-mx-1 space-y-0.5">
                      {b.rows.map((r, i) => {
                        const picked = selected.includes(r.sellerId);
                        return (
                          <li key={`${r.posId}:${r.sellerId}`} className="ctx-row rounded-lg transition-colors duration-[var(--dur)] ease-[var(--ease)] hover:bg-surface-2 focus-within:bg-surface-2">
                            <button type="button" aria-pressed={picked} onClick={() => toggle(r.sellerId)} title={picked ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
                              className="grid w-full grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-x-2.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]">
                              <span className="num inline-block w-4 shrink-0 text-right text-[11px] text-ink-4">{i + 1}</span>
                              <span className={`truncate transition-colors duration-[var(--dur)] ${picked ? 'font-medium text-primary' : 'text-ink'}`}>{r.name}</span>
                              <span className={`num text-[13px] ${rateTextClass(closeRateOf(r, ms.rateBase))}`}>{pct(closeRateOf(r, ms.rateBase))}</span>
                              <span className="num text-[11px] text-ink-3">{vi.format(closeRateTop(r, ms.rateBase))} / {vi.format(closeRateBase(r, ms.rateBase))}</span>
                              <ContextLine className="col-span-full" indent={28}>Kỳ trước {pct(r.prevRate)} · {money(r.closedNet)}{splitPos ? ` · ${posName(r.posId)}` : ''}{picked ? ' · đang so sánh' : ''}</ContextLine>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  ) : <p className="text-xs text-ink-3">Không có.</p>}
                </ChartCard>
              ))}
            </div>
          </div>
          {bangTo}
          <Definitions items={[
            `Hoàn thành mục tiêu = doanh thu đơn chốt so với mục tiêu tháng đã đặt trong Cấu hình (chưa đặt thì dùng tỷ lệ chốt so với ${RATE_THRESHOLDS.good}%).`,
            `Nhận xét dựa trên trung vị đội ngũ và mục tiêu tham chiếu ${RATE_THRESHOLDS.good}%: Hiệu suất cao = tỷ lệ ≥ mục tiêu với lượng đơn chia từ trung vị trở lên; Cần hỗ trợ = ≥ 10 đơn chia nhưng tỷ lệ dưới 80% trung vị; Cân bằng data = nhận nhiều hơn 150% trung vị mà tỷ lệ dưới trung vị.`,
            'Tỷ lệ chốt = trong số đơn chia trong kỳ, bao nhiêu đơn đã chốt (không vượt 100%). Cột Đơn chốt đếm theo ngày tạo đơn (từ 27/11/2026) nên có thể khác số đơn chia. Đơn chốt = đơn đã xác nhận trở đi, không tính hủy/xóa; doanh thu sau giảm giá và quà.',
            'Ô tìm tên chỉ lọc bảng chi tiết; thẻ số, biểu đồ và file xuất theo lựa chọn so sánh (tối đa 8 người).',
          ]} />
        </>
      )}
    </div>
  );
}
