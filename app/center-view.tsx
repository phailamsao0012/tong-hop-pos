'use client';

// Điều khiển trung tâm: gom chỉ số quan trọng của mọi trang con; mỗi khối có "Xem chi tiết" sang trang tương ứng.
// Hai kiểu hiển thị: cuộn dọc (mặc định) và màn hình TV (lớp phủ toàn màn hình, vừa khít một màn hình, không cuộn; Esc để thoát).
// Tải dữ liệu: 8 request song song, mỗi khối một useApi (số "lần cuối" của khối hiện ngay từ trình duyệt, máy chủ trả số mới thì thay;
// đổi kỳ / POS / nhóm huỷ request cũ nên số liệu kỳ trước không đè lên kỳ mới); khối nào lỗi thì giữ số cũ và báo riêng trong khối đó thay vì xoá cả trang.
import { ProfileLink } from './staff-profile-link';
import { focusAfterNav } from './nav-focus';
import { ForecastCard, ForecastReview } from './forecast-card';
import { usePosIds } from './pos-store';
import { compareText } from '@/lib/shared/periods';
import { usePeriod } from './period-store';
import { AiPackButton } from './ai-pack';
import { ICON } from './icons';
import { PancakeReference } from './pancake-reference';
import { Attention, GapBlock, MonthPace, TeamsCompare, useExec, type AiSummaryView, type AttentionItem } from './exec-blocks';
import { RATE_THRESHOLDS, rateTextClass } from '@/lib/reports/metrics';
import { cancelRateOf, closeRateBase, closeRateOf, closeRateTop, returnRateOf } from '@/lib/reports/metrics';
import { useMetricSettings } from './metric-settings';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PosBadge } from './pos-badge';
import { createPortal } from 'react-dom';
import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, ClipboardList, Database, Flame, PackageCheck, Repeat, RotateCw, Sparkles, Target, Truck, UserX, Users, Wifi, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip } from '@/components/ui/chart';
import { POS, isUnconnectedNewPos } from '@/lib/shared/report-model';
import { addDays, comparePeriod, todayVn } from '@/lib/shared/report-time';
import { PeriodToolbar, PosChips, type OverviewReport } from './overview-view';
import { fetchTargets, type TargetItem } from './targets-panel';
import { useMediaQuery } from './use-media';
import { useApi, useLazySeen } from './use-api';
import { StaleChip } from './stale-chip';
import { ReconcileLine } from './reconcile-line';
import { TEAM_LABELS, useTeam } from './team-store';
import { deptOf } from '@/lib/teams/team-sheet';
import { duGio, trucGio } from './tg/gio';
import type { GioSo } from '@/lib/reports/theo-gio';
import { TOI_GIAN } from './tg/co';
import { VaoKhe } from './tg/khe';
import { isTipRows } from './ui/tooltip';
import { HangSo, TheTab, XepHang, tenGon } from './tg/manh';
import { MOC_CHOT, MOC_SO, mucChot, mucDuBao, mucSo, thapXa } from './tg/so-tong-quan';
import { SaleThap } from './tg/sale-thap';
import { VanDonChiTietCard } from './van-don-chi-tiet-card';
import { useCoNguoi, useMo, useXemTeam } from './quyen-xem';
import { usePosStaffFilter } from './pos-store';
import { TongQuan, type BpTop, type NguoiTop, type ViecCanXem } from './tg/tong-quan';
import { Th,
  ChartCard, ContextLine, DeltaPill, Donut, ErrorBox, HoverReveal, InfoTip, KpiCard, PageHeader, STATUS_LABELS, STATUS_VARS, SkeletonKpis, StatusChip, TeamSwitch, TipContent,
  delta, dmy, dt, money, pct, posName, posVar, short, shortMoney, timeOnly, toast, useMotionOK, vi, type TipRows, type Tone,
} from './ui-kit';

type Metrics = OverviewReport['current']['total'];
type Employee = OverviewReport['current']['byEmployee'][number];
type Shift = { shift: string; hours: { start: number; end: number }; syncedAt: string | null; total: { received: number; closed: number; hotOrders: number; hotValue: number; rate: number | null }; yesterday: { received: number; closed: number; rate: number | null }; alerts: { level: 'high' | 'medium'; title: string; detail: string }[]; staff: { name: string; received: number; closed: number; rate: number | null }[] };
type Pipeline = { total: Record<'closed' | 'processing' | 'shipping' | 'delivered' | 'returned' | 'cancelled' | 'shipped', { orders: number; net: number; gross: number }> };
type Bucket = '30-45' | '46-60' | '61-90' | '90+';
type Customers = {
  groups: ({ never: number; active: number; total: number } & Record<Bucket, number>) | null;
  groupNets?: Record<Bucket, number> | null;
  segments?: { vip: number; loyal: number; active: number; new: number; risk: number; potential: number; dormant: number; never: number; buyers: number; ltvTotal: number };
};
type Repurchase = { funnel: { once: number; twice: number; thrice: number }; summary: { repurchase: { customers: number; orders: number; net: number }; successOrders: number } };
type Batches = { batches: { received: number; buyers: number; repeatBuyers: number; net: number; sellerId: string }[] };
type SyncRow = { posId: string; lastSyncAt: string | null; lastError: string | null; backfillCursor: { month: string; completed?: boolean } | null };
type Block = 'overview' | 'trend' | 'shift' | 'pipeline' | 'customers' | 'repurchase' | 'batches' | 'sync' | 'targets';
type TrendRow = { day: string; closedOrders: number; closedNet: number; orders: number; closedM: number };
type KpiDef = {
  key: string; icon: LucideIcon; tone: Tone; label: string; value: string; raw?: number; format?: (n: number) => string; unit?: string;
  delta?: number | null; deltaLabel?: string; note?: string; tip?: TipRows; progress?: { value: number; max: number }; view: string; tv?: boolean;
};

const SHIFT_LABELS: Record<string, string> = { night: 'Ca đêm', morning: 'Ca sáng', afternoon: 'Ca chiều', evening: 'Ca tối', day: 'Cả ngày' };
const BLOCK_LABELS: Record<Block, string> = { overview: 'Tổng quan kỳ', trend: 'Xu hướng 30 ngày', shift: 'Ca hiện tại', pipeline: 'Vận hành đơn', customers: 'Khách hàng', repurchase: 'Mua lại', batches: 'Data được cấp', sync: 'Đồng bộ POS', targets: 'Mục tiêu tháng' };
const STATUS_KEYS = Object.keys(STATUS_LABELS) as (keyof Metrics['groups'])[];
const DORMANT_BUCKETS: { k: Bucket; label: string; fill: string }[] = [
  { k: '30-45', label: '30–45 ngày', fill: 'var(--primary)' }, { k: '46-60', label: '46–60 ngày', fill: 'var(--primary)' },
  { k: '61-90', label: '61–90 ngày', fill: 'var(--warn)' }, { k: '90+', label: 'Trên 90 ngày', fill: 'var(--bad)' },
];
/** Tiền rút gọn kèm một ký hiệu duy nhất "₫" (khoảng trắng không ngắt) — thống nhất với money(). */
const fmtInt = (n: number) => vi.format(Math.round(n));
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace('.', ',')}`;
/** Dòng "Chênh lệch" trong tooltip KPI: "+963 · +3,8%". */
const diffText = (a: number, b: number | null | undefined, fmt: (n: number) => string) => {
  if (b === null || b === undefined) return undefined;
  const d = delta(a, b);
  const abs = `${a - b >= 0 ? '+' : '−'}${fmt(Math.abs(a - b))}`;
  return d === null ? abs : d === Infinity ? `${abs} · mới` : `${abs} · ${signed(d)}%`;
};
/** Dòng bấm được (nút chiếm cả dòng trong <li>): sáng lên khi rê chuột / focus, mở dòng phụ .ctx. */
const ROW_CLS = 'ctx-row grid w-full items-center gap-x-2.5 rounded-lg px-2 text-left text-[12.5px] text-ink outline-none transition-[background] duration-[var(--dur)] ease-[var(--ease)] hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]';

/** Liên kết "Xem chi tiết" sang trang con — component cấp module để không bị gỡ / gắn lại mỗi lần trang cập nhật (mất focus). */
function Link({ view, label = 'Xem chi tiết', onNavigate }: { view: string; label?: string; onNavigate: (view: string) => void }) {
  return (
    <button type="button" onClick={() => onNavigate(view)} className="link group/lnk inline-flex items-center gap-1 whitespace-nowrap tap rounded-[5px] px-1 py-0.5 text-xs font-medium hover:bg-tint-2">
      {label}<ArrowRight size={12} className="transition-transform duration-[var(--dur)] ease-[var(--ease)] group-hover/lnk:-translate-y-px group-hover/lnk:translate-x-px" />
    </button>
  );
}

/** Ghi chú lỗi của một khối: còn số cũ → cảnh báo vàng "số liệu cũ"; chưa có số → hộp đỏ, đều kèm "Thử lại". */
function BlockNote({ error, hasData, onRetry }: { error?: string; hasData: boolean; onRetry: () => void }) {
  if (!error) return null;
  return (
    <p className={`notice ${hasData ? 'warn' : 'error'} mb-2 items-center py-1.5 text-[11.5px]`} role={hasData ? undefined : 'alert'}>
      <span className="min-w-0 flex-1">{hasData ? 'Số liệu cũ · lần làm mới gần nhất không tải được' : 'Không tải được khối này'} ({error}).</span>
      <button type="button" className="btn sm ml-auto shrink-0" onClick={onRetry}><RotateCw size={12} />Thử lại</button>
    </p>
  );
}

/** Tooltip biểu đồ xu hướng: ngày, hai giá trị và dòng "so hôm trước". Recharts truyền active / payload / label vào phần tử này. */
function TrendTip({ active, payload, label, rows }: { active?: boolean; payload?: ReadonlyArray<unknown>; label?: string | number; rows: TrendRow[] }) {
  if (!active || !payload?.length || label === undefined) return null;
  const i = rows.findIndex((r) => r.day === String(label));
  const row = rows[i], before = i > 0 ? rows[i - 1] : undefined;
  if (!row) return null;
  return (
    <div className="grid min-w-[180px] gap-1 rounded-[7px] border border-line-2 bg-surface px-2.5 py-2 text-[11.5px] text-ink shadow-float">
      <div className="num text-[11px] font-medium text-ink-3">{dmy(row.day)}/{row.day.slice(0, 4)}</div>
      <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-ink-2"><span className="inline-block size-2 rounded-[2px]" style={{ background: 'var(--primary)' }} />Doanh thu</span><span className="num text-[12.5px]">{shortMoney(row.closedNet)}</span></div>
      <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-1.5 text-ink-2"><span className="inline-block size-2 rounded-[2px]" style={{ background: 'var(--st-confirmed)' }} />Đơn chốt</span><span className="num text-[12.5px]">{vi.format(row.closedOrders)}</span></div>
      {before && (
        <div className="mt-0.5 flex items-center justify-between gap-3 border-t border-dashed border-line-2 pt-1 text-ink-3">
          <span>so hôm trước ({dmy(before.day)})</span>
          <span className="flex items-center gap-2"><DeltaPill value={delta(row.closedNet, before.closedNet)} variant="plain" /><DeltaPill value={delta(row.closedOrders, before.closedOrders)} variant="plain" /></span>
        </div>
      )}
    </div>
  );
}

/** Bảng nhân viên (Top / Cần hỗ trợ): dòng sáng lên khi rê chuột / focus, lộ thanh tiến độ chốt / chia; tên là nút mở So sánh nhân viên. */
function EmpTable({ rows, tone, compact = false, metric = 'rate', onNavigate: _onNavigate }: { rows: Employee[]; tone: 'green' | 'red'; compact?: boolean; metric?: 'rate' | 'aov'; onNavigate: (view: string) => void }) {
  const ms = useMetricSettings();
  if (!rows.length) return <p className="empty px-2 py-4 text-[11.5px]">{metric === 'aov' ? 'Chưa đủ dữ liệu (cần ≥ 10 đơn chốt).' : 'Chưa đủ dữ liệu (cần ≥ 10 đơn chia).'}</p>;
  if (metric === 'aov') return (
    <table className="tbl w-full table-fixed [&_td]:px-1.5 [&_th]:px-1.5">
      <thead><tr><Th className="w-6">#</Th><Th>Nhân viên</Th><Th className="n w-24">AOV</Th>{!compact && <Th className="n w-14">Đơn</Th>}</tr></thead>
      <tbody>
        {rows.map((e, i) => (
          <tr key={e.sellerId}>
            <td className="num text-ink-3">{i + 1}</td>
            <td className="whitespace-normal"><ProfileLink id={e.sellerId} name={e.name} className="block w-full whitespace-normal rounded-[4px] font-medium leading-snug tap text-ink [overflow-wrap:anywhere]" /></td>
            <td className={`n ${tone === 'green' ? 'text-good' : 'text-bad'}`}>{shortMoney(e.averageOrder ?? 0)}</td>
            {!compact && <td className="n text-ink-2">{vi.format(e.closedOrders)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <table className={`tbl w-full table-fixed ${compact ? '[&_td]:px-1.5 [&_td]:py-1 [&_th]:px-1.5 [&_th]:py-1' : '[&_td]:px-1.5 [&_th]:px-1.5'}`}>
      <thead><tr><Th className="w-6">#</Th><Th>Nhân viên</Th><Th className="n w-16">Tỷ lệ</Th>{!compact && <Th className="n w-20">Chốt/chia</Th>}</tr></thead>
      <tbody>
        {rows.map((e, i) => (
          <tr key={e.sellerId}>
            <td className="num text-ink-3">{i + 1}</td>
            <td className="whitespace-normal">
              <ProfileLink id={e.sellerId} name={e.name} className="block w-full whitespace-normal rounded-[4px] font-medium leading-snug tap text-ink [overflow-wrap:anywhere]" />
            </td>
            <td className={`n ${rateTextClass(closeRateOf(e, ms.rateBase))}`} title={compact ? `${vi.format(closeRateTop(e, ms.rateBase))} / ${vi.format(closeRateBase(e, ms.rateBase))} đơn đã chốt` : undefined}>{pct(closeRateOf(e, ms.rateBase))}</td>
            {!compact && (
              <td className="n">
                <span className="text-ink-2">{vi.format(closeRateTop(e, ms.rateBase))}<span className="font-normal text-ink-3">/{vi.format(closeRateBase(e, ms.rateBase))}</span></span>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Ô trong lưới TV: thẻ trắng, tiêu đề một dòng, thân cắt gọn (không bao giờ tràn sang ô kế). */
function TvCell({ title, className = '', children }: { title: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`card flex min-h-0 flex-col overflow-hidden p-3 ${className}`}>
      <h3 className="mb-1.5 flex shrink-0 items-center gap-1 truncate text-[13px] font-semibold leading-tight text-ink">{title}</h3>
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}

/** Báo một lần khi khối bắt đầu dựng (tab vừa mở), để số chỉ tải lúc cần. */
function KhiHien({ onHien, children }: { onHien: () => void; children: ReactNode }) {
  const bao = useRef(onHien);
  useEffect(() => { bao.current(); }, []);
  return children;
}

export function CenterView({ onNavigate, canRegenerateAi = false, canForecast = false }: { onNavigate: (view: string) => void; canForecast?: boolean; canRegenerateAi?: boolean }) {
  const ms = useMetricSettings();
  const today = todayVn();
  const team = useTeam();
  const motionOn = useMotionOK();
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const [tvWanted, setTv] = useState(false);
  const desktop = useMediaQuery('(min-width: 1280px)');
  const tv = tvWanted && desktop;
  // Nút "Màn hình TV" nằm trong menu "Thêm" ở thanh trên (khung mới G2 bước 1): menu gửi sự kiện, trang Điều hành bật TV.
  useEffect(() => {
    const on = () => setTv(true);
    window.addEventListener('thp-tv', on);
    return () => window.removeEventListener('thp-tv', on);
  }, []);
  const [targets, setTargets] = useState<Record<string, TargetItem>>({});
  const [openSync, setOpenSync] = useState<string | null>(null); // POS đang mở dòng chi tiết đồng bộ (bàn phím / chạm)
  const [targetsTick, setTargetsTick] = useState(0); // "Tải lại" cũng lấy lại mục tiêu tháng

  // URL từng khối theo bộ lọc hiện tại; useApi hiện số lưu của URL đó ngay rồi tải lại; tự làm mới 5 phút khi tab đang mở.
  const q = useMemo(() => { const base = { posIds: posIds.join(','), team }; return (extra: Record<string, string>) => new URLSearchParams({ ...base, ...extra }).toString(); }, [posIds, team]);
  const REFRESH = 5 * 60000;
  const overviewApi = useApi<OverviewReport>(useMemo(() => `/api/reports/overview?${q({ start, end, groupBy: 'day', compare: 'previous', ...(TOI_GIAN && start === end ? { gio: '1' } : {}) })}`, [q, start, end]), { refreshMs: REFRESH });
  const trendApi = useApi<OverviewReport>(useMemo(() => `/api/reports/overview?${q({ start: addDays(today, -29), end: today, groupBy: 'day', compare: 'none', customers: '0' })}`, [q, today]), { refreshMs: REFRESH });
  const shiftApi = useApi<Shift>(useMemo(() => `/api/reports/shift?${q({ date: today, shift: 'auto' })}`, [q, today]), { refreshMs: REFRESH });
  const pipelineApi = useApi<Pipeline>(useMemo(() => `/api/reports/pipeline?${q({ start, end, basis: 'confirmed' })}`, [q, start, end]), { refreshMs: REFRESH });
  // Mua lại & data, Khách hàng nằm dưới màn hình đầu: chỉ gọi khi hàng đó sắp lộ ra (màn TV thì gọi ngay).
  const [lowRef, lowSeen] = useLazySeen();
  const lowDefer = !lowSeen && !tv;
  // Khách hàng chỉ cần đếm nhóm / phân khúc (07/12/2026): không lấy danh sách khách (câu xếp cả bảng khách chậm khi DB lạnh).
  const customersApi = useApi<Customers>(useMemo(() => `/api/reports/customers?${q({ group: 'all', only: 'groups' })}`, [q]), { refreshMs: REFRESH, defer: lowDefer });
  const repurchaseApi = useApi<Repurchase>(useMemo(() => `/api/reports/repurchase?${q({ start, end })}`, [q, start, end]), { refreshMs: REFRESH, defer: lowDefer });
  const batchesApi = useApi<Batches>(useMemo(() => `/api/reports/batches?${q({ start, end })}`, [q, start, end]), { refreshMs: REFRESH, defer: lowDefer });
  // Chỉ cần giờ đồng bộ / lỗi mỗi POS: bản nhẹ, không đếm lại mọi đơn (07/12/2026).
  const syncApi = useApi<SyncRow[]>('/api/sync/pos?lite=1', { refreshMs: REFRESH });
  const targetMonth = end.slice(0, 7);
  useEffect(() => { void fetchTargets(targetMonth).then(setTargets); }, [targetMonth, targetsTick]);
  const report = overviewApi.data, trend = trendApi.data, shift = shiftApi.data, pipeline = pipelineApi.data, customers = customersApi.data, repurchase = repurchaseApi.data, batches = batchesApi.data;
  const sync = syncApi.data ?? [];
  const apis = [overviewApi, trendApi, shiftApi, pipelineApi, customersApi, repurchaseApi, batchesApi, syncApi];
  const loading = apis.some((x) => x.loading);
  const errors: Partial<Record<Block, string>> = {};
  // Khối người này không có quyền (403) thì bỏ qua, không báo đỏ "không tải được".
  const errOf = (k: Block, x: { error: string | null; denied?: boolean }) => { if (x.error && !x.denied) errors[k] = x.error; };
  errOf('overview', overviewApi); errOf('trend', trendApi); errOf('shift', shiftApi); errOf('pipeline', pipelineApi); errOf('customers', customersApi); errOf('repurchase', repurchaseApi); errOf('batches', batchesApi); errOf('sync', syncApi);
  const updatedAt = overviewApi.at; // thời điểm lấy số tổng quan đang hiện
  const stale = overviewApi.stale || (!!overviewApi.error && !!report); // đang hiện số lưu / số cũ vì lần làm mới gần nhất lỗi
  const loadedAt = syncApi.at ? Date.parse(syncApi.at) : 0; // mốc lấy trạng thái đồng bộ, dùng làm "bây giờ" khi tính đồng bộ cũ
  // Màn hình TV: Esc để thoát, khoá cuộn trang phía sau lớp phủ.
  useEffect(() => {
    if (!tv) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTv(false); };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; };
  }, [tv]);
  // "Tải lại": tải lại mọi khối, xong thì báo toast (đủ / thiếu khối) như trước.
  const manualRef = useRef(false);
  const reload = () => { manualRef.current = true; setTargetsTick((t) => t + 1); for (const x of apis) x.reload(); };
  const failedCount = Object.keys(errors).length;
  useEffect(() => {
    if (loading || !manualRef.current) return;
    manualRef.current = false;
    if (failedCount) toast(`Cập nhật chưa đầy đủ: ${failedCount} khối không tải được`, { kind: 'error' });
    else toast(`Đã cập nhật số liệu từ ${posIds.length} POS`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const cur = report?.current.total, prev = report?.compare?.total;
  const cmp = report?.comparePeriod ?? comparePeriod(start, end, 'previous');
  const cmpLabel = compareText(cmp);
  const defs = report?.definitions ?? {};
  const series = trend?.current.series;
  const trendRows = useMemo<TrendRow[]>(() => {
    if (!series) return [];
    const map = new Map<string, { day: string; closedOrders: number; closedNet: number; orders: number }>();
    for (const s of series) { const row = map.get(s.bucket) ?? { day: s.bucket, closedOrders: 0, closedNet: 0, orders: 0 }; row.closedOrders += s.closedOrders; row.closedNet += s.closedNet; row.orders += s.orders; map.set(s.bucket, row); }
    return [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).map((r) => ({ ...r, closedM: Math.round(r.closedNet / 1e4) / 100 }));
  }, [series]);
  const byPos = report?.current.byPos, cmpByPos = report?.compare?.byPos, byEmployee = report?.current.byEmployee;
  const posRows = useMemo(() => (byPos ? posIds.map((id) => ({ id, row: byPos.find((r) => r.posId === id), prev: cmpByPos?.find((r) => r.posId === id) })).filter((x) => x.row).sort((a, b) => b.row!.closedNet - a.row!.closedNet) : []), [byPos, cmpByPos, posIds]);
  const posTotal = posRows.reduce((a, x) => a + x.row!.closedNet, 0);
  // Tỷ lệ chốt chỉ đo Sale (từ 10 đơn chia); CSKH không đo tỷ lệ chốt mà đo AOV (từ 10 đơn chốt) — anh Vũ 07/11/2026.
  const saleEmp = useMemo(() => (byEmployee ?? []).filter((e) => e.sellerId && e.assignedOrders >= 10 && deptOf(e.name, e.department ?? '') === 'sale'), [byEmployee]);
  const cskhEmp = useMemo(() => (byEmployee ?? []).filter((e) => e.sellerId && e.closedOrders >= 10 && e.averageOrder && deptOf(e.name, e.department ?? '') === 'cskh'), [byEmployee]);
  const topEmp = [...saleEmp].sort((a, b) => (closeRateOf(b, ms.rateBase) ?? -1) - (closeRateOf(a, ms.rateBase) ?? -1)).slice(0, 5);
  const lowEmp = [...saleEmp].sort((a, b) => (closeRateOf(a, ms.rateBase) ?? 999) - (closeRateOf(b, ms.rateBase) ?? 999)).slice(0, 5);
  const topAov = [...cskhEmp].sort((a, b) => (b.averageOrder ?? 0) - (a.averageOrder ?? 0)).slice(0, 5);
  const lowAov = [...cskhEmp].sort((a, b) => (a.averageOrder ?? 0) - (b.averageOrder ?? 0)).slice(0, 5);
  const goal = posIds.reduce((a, id) => a + (targets[`pos:${id}`]?.revenue ?? 0), 0);
  const goalPct = cur && goal ? cur.closedNet / goal * 100 : null;
  const bt = (batches?.batches ?? []).reduce((a, x) => ({ received: a.received + x.received, buyers: a.buyers + x.buyers, net: a.net + x.net }), { received: 0, buyers: 0, net: 0 });
  const seg = customers?.segments, g = customers?.groups;
  const buyers = g ? g.total - g.never : 0;
  // POS thêm sau chưa ghép Shop ID (01/12/2026) là "chưa kết nối", không tính vào đồng bộ lỗi / chậm.
  const syncBad = sync.filter((s) => posIds.includes(s.posId) && !isUnconnectedNewPos(s.posId, s.lastSyncAt, s.lastError) && (s.lastError || !s.lastSyncAt || loadedAt - Date.parse(s.lastSyncAt) > 15 * 60000));
  const alerts = shift?.alerts ?? [];
  // Màn Điều hành (giai đoạn 2b): tiến độ tháng hiện tại + ba bộ phận + việc cần xử lý gom từ các khối đã tải.
  const exec = useExec(posIds, targetMonth);
  // Tóm tắt AI là số toàn công ty: chỉ hiện khi chọn đủ mọi POS (quy tắc POS mục E, anh Vũ 12/11/2026).
  const allPos = posIds.length === POS.length;
  const aiApi = useApi<{ summary: AiSummaryView }>(allPos ? '/api/ai/summary' : null, { refreshMs: 10 * 60000 });
  // Lịch tính nặng (việc 4, 09/12/2026): giờ cao điểm thì máy trả 409, hỏi hẹn 12h hay 18h.
  const [aiAsk, setAiAsk] = useState<{ text: string; slots: string[] } | null>(null);
  const regenerateAi = async (slot?: string) => {
    const res = await fetch('/api/ai/summary', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(slot ? { slot } : {}) });
    if (res.status === 409) { const b = await res.json() as { busy: string; slots: string[] }; setAiAsk({ text: b.busy, slots: b.slots }); return; }
    setAiAsk(null);
    if (!res.ok) toast(slot ? 'Không hẹn được giờ' : 'Không tạo được tóm tắt', { kind: 'error' });
    else toast(slot ? `Đã hẹn AI viết tóm tắt lúc ${slot.replace(':00', 'h')}` : 'AI đã viết xong tóm tắt');
    aiApi.reload();
  };
  const ex = exec.data;
  // Giao diện tối giản: xếp hạng Marketing lấy đúng đường và mốc mặc định của trang Marketing, chỉ tải khi mở tới (anh Vũ 30/12/2026).
  const mo = useMo(), onPos = usePosStaffFilter(), [bpTop, setBpTop] = useState<BpTop>('cskh'), [saleXem, setSaleXem] = useState<string | null>(null), [moNv, setMoNv] = useState(false);
  const coNguoi = useCoNguoi(), xemTeam = useXemTeam(), coMkt = TOI_GIAN && coNguoi('mkt') && mo('/api/reports/marketing');
  const mktApi = useApi<{ byMarketer: { marketerId: string; marketerName: string; newNet: number; newOrders: number; createdNewPhones: number; newConfirmed: number }[] }>(
    coMkt && (moNv || bpTop === 'mkt' || !coNguoi('sale') && !coNguoi('cskh')) ? `/api/reports/marketing?${new URLSearchParams({ start, end, posIds: posIds.join(','), basis: 'created', stage: 'confirmed', marketingTeamId: '__all' })}` : null, { refreshMs: REFRESH });
  const mktXep = useMemo(() => (mktApi.data?.byMarketer ?? []).filter((m) => m.marketerId && (!onPos || onPos(m.marketerId))).sort((a, b) => b.newNet - a.newNet || b.newOrders - a.newOrders), [mktApi.data, onPos]);
  const monthGoal = ex && targetMonth === ex.month ? goal : 0;
  const attention = useMemo<AttentionItem[]>(() => {
    const out: AttentionItem[] = [];
    for (const s of syncBad) out.push({ level: 'high', text: `${posName(s.posId)}: ${s.lastError ? `lỗi đồng bộ (${s.lastError})` : 'đồng bộ chậm hơn 15 phút'}`, view: 'config' });
    // Cảnh báo đồng bộ của ca đã có ở dòng POS phía trên nên bỏ để không lặp.
    for (const a of alerts.filter((x) => !/đồng bộ/i.test(x.title))) out.push({ level: a.level === 'high' ? 'high' : 'medium', text: `${a.title}: ${a.detail}`, view: 'shift' });
    if (ex && monthGoal && ex.day) {
      const fc = ex.total.net / ex.day * ex.daysInMonth;
      if (fc < monthGoal) out.push({ level: fc < monthGoal * 0.9 ? 'high' : 'medium', text: `Dự báo cuối tháng ${shortMoney(fc)}, đạt ${pct(fc / monthGoal * 100, 0)} mục tiêu; cần ${shortMoney(Math.max(0, monthGoal - ex.total.net) / Math.max(1, ex.daysInMonth - ex.day))}/ngày những ngày còn lại`, view: 'monthly' });
    }
    for (const e of lowEmp.filter((x) => /sale|bán hàng|cskh|chăm sóc/i.test(`${x.department ?? ''} ${x.name}`) && !/mkt|marketing/i.test(`${x.department ?? ''} ${x.name}`))) {
      const r = closeRateOf(e, ms.rateBase);
      if (r !== null && r < RATE_THRESHOLDS.warn) out.push({ level: 'medium', text: `${e.name}: tỷ lệ chốt ${pct(r)} (${vi.format(e.closedOrders)} chốt), dưới ngưỡng ${RATE_THRESHOLDS.warn}%`, view: 'compare' });
    }
    if (g && g['61-90'] + g['90+'] > 0) out.push({ level: 'info', text: `${vi.format(g['61-90'] + g['90+'])} khách đã mua nhưng quá 60 ngày chưa mua lại`, view: 'dormant' });
    return out;
  }, [syncBad, alerts, ex, monthGoal, lowEmp, ms.rateBase, g]);
  // Giao diện tối giản: cùng các việc ở `attention`, tách thành số, tên, câu phụ; các cửa hàng đồng bộ chậm gom một dòng.
  const moTach = mo('/api/reports/sale-nguon');
  const viecTg = useMemo<ViecCanXem[]>(() => {
    if (!TOI_GIAN) return [];
    const out: ViecCanXem[] = [];
    if (syncBad.length) out.push({ muc: 'high', so: report?.syncedAt ? timeOnly(report.syncedAt) : 'Chậm', ten: syncBad.length === 1 ? posName(syncBad[0].posId) : `${syncBad.length} cửa hàng chậm`, phu: 'Số có thể thiếu', view: 'config' });
    for (const a of (shift?.alerts ?? []).filter((x) => !/đồng bộ/i.test(x.title))) out.push({ muc: a.level === 'high' ? 'high' : 'medium', so: 'Ca này', ten: a.title, phu: a.detail, view: 'shift' });
    if (ex && monthGoal && ex.day) {
      const fc = ex.total.net / ex.day * ex.daysInMonth;
      if (fc < monthGoal) out.push({ muc: fc < monthGoal * 0.9 ? 'high' : 'medium', so: pct(fc / monthGoal * 100, 0), ten: `Dự báo cuối tháng ${short(fc)}`, phu: `Cần ${short(Math.max(0, monthGoal - ex.total.net) / Math.max(1, ex.daysInMonth - ex.day))} mỗi ngày còn lại`, view: 'monthly' });
    }
    for (const e of lowEmp) {
      const r = closeRateOf(e, ms.rateBase);
      if (r !== null && r < RATE_THRESHOLDS.warn) out.push({ muc: thapXa(r, RATE_THRESHOLDS.warn) ? 'high' : 'medium', so: pct(r), ten: TOI_GIAN ? tenGon(e.name) : e.name, phu: 'Tỷ lệ chốt thấp, Sale', view: 'compare', ...(moTach ? { nguoi: e.sellerId } : {}) });
    }
    if (g && g['61-90'] + g['90+'] > 0) out.push({ muc: 'info', so: vi.format(g['61-90'] + g['90+']), ten: 'Khách quá 60 ngày', phu: 'Đã mua, chưa mua lại', view: 'dormant' });
    const thuTu = { high: 0, medium: 1, info: 2 };
    return out.sort((x, y) => thuTu[x.muc] - thuTu[y.muc]);
  }, [syncBad, shift?.alerts, ex, monthGoal, lowEmp, ms.rateBase, g, report?.syncedAt, moTach]);
  const summary = useMemo(() => {
    const out: string[] = [];
    if (ex) {
      // Bỏ số lặp (đợt S, 06/12/2026): doanh thu, % mục tiêu và dự báo cuối tháng đã có ở "Tiến độ tháng" / "Cần xử lý", tóm tắt chỉ giữ phần so sánh.
      out.push(`Doanh thu từ đầu tháng ${ex.prevTotal.net ? `${ex.total.net >= ex.prevTotal.net ? 'hơn' : 'kém'} cùng kỳ tháng trước ${pct(Math.abs(delta(ex.total.net, ex.prevTotal.net) ?? 0), 0)}` : 'chưa có số tháng trước để so'}.`);
      const moves = ex.teams.filter((t) => t.previous.net).map((t) => ({ t, d: delta(t.current.net, t.previous.net) ?? 0 })).sort((a, b) => b.d - a.d);
      if (moves.length) out.push(moves.map(({ t, d }) => `${t.label} ${d >= 0 ? 'tăng' : 'giảm'} ${pct(Math.abs(d), 0)}`).join(', ') + ' so cùng kỳ tháng trước.');
    }
    if (posRows[0] && posTotal) out.push(`${posName(posRows[0].id)} đang dẫn đầu với ${pct(posRows[0].row!.closedNet / posTotal * 100, 0)} doanh thu kỳ đang xem.`);
    if (cur) {
      const rr = returnRateOf(cur, ms.returnBase), cr = cancelRateOf(cur);
      out.push(`Tỷ lệ chốt ${pct(closeRateOf(cur, ms.rateBase))}, hoàn ${pct(rr)}, hủy ${pct(cr)} trong kỳ đang xem.`);
    }
    return out;
  }, [ex, posRows, posTotal, cur, ms.rateBase, ms.returnBase]);
  const periodLabel = `${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)}`;
  const failed = (Object.keys(errors) as Block[]).filter((k) => errors[k]);
  const firstLoad = (has: boolean, block: Block) => !has && !errors[block];
  const tipOf = (a: number | null | undefined, b: number | null | undefined, fmt: (n: number) => string, definition?: string): TipRows => ({
    period: periodLabel, current: a === null || a === undefined ? '—' : fmt(a), previous: b === null || b === undefined ? '—' : fmt(b),
    previousLabel: `Kỳ so sánh ${cmpLabel}`, diff: a === null || a === undefined ? undefined : diffText(a, b, fmt), definition,
  });

  // Dải KPI (4 + 3); màn hình TV lấy 6 thẻ có tv: true.
  const kpis: KpiDef[] = cur ? [
    { key: 'orders', icon: ICON.orders, tone: 'blue', label: 'Đơn tạo mới', value: vi.format(cur.orders), raw: cur.orders, format: fmtInt, delta: delta(cur.orders, prev?.orders), note: `${cur.customers === null ? '—' : vi.format(cur.customers)} khách`, tip: tipOf(cur.orders, prev?.orders, fmtInt, defs.basis), view: 'overview', tv: true },
    { key: 'closed', icon: ICON.closed, tone: 'green', label: 'Đơn chốt', value: vi.format(cur.closedOrders), raw: cur.closedOrders, format: fmtInt, delta: delta(cur.closedOrders, prev?.closedOrders), note: `Tỷ lệ chốt/tạo ${pct(closeRateOf(cur, ms.rateBase))}`, tip: tipOf(cur.closedOrders, prev?.closedOrders, fmtInt, defs.closed), view: 'overview', tv: true },
    { key: 'net', icon: ICON.revenue, tone: 'teal', label: 'Doanh thu đơn chốt', value: short(cur.closedNet), raw: cur.closedNet, format: short, unit: '₫', delta: delta(cur.closedNet, prev?.closedNet), note: `GTTB ${cur.averageOrder ? shortMoney(cur.averageOrder) : '—'}`, tip: tipOf(cur.closedNet, prev?.closedNet, money, defs.revenue), view: 'overview', tv: true },
    { key: 'aov', icon: ICON.aov, tone: 'gray', label: 'Giá trị TB đơn (AOV)', value: cur.averageOrder ? short(cur.averageOrder) : '—', raw: cur.averageOrder ?? undefined, format: short, unit: cur.averageOrder ? '₫' : undefined, delta: cur.averageOrder && prev?.averageOrder ? delta(cur.averageOrder, prev.averageOrder) : null, note: `Doanh thu ÷ đơn chốt · giao TC ${cur.deliveredAverage ? shortMoney(cur.deliveredAverage) : '—'}`, tip: tipOf(cur.averageOrder, prev?.averageOrder, money, defs.revenue), view: 'overview' },
    { key: 'delivered', icon: PackageCheck, tone: 'lime', label: 'Giao thành công', value: vi.format(cur.groups.delivered.orders), raw: cur.groups.delivered.orders, format: fmtInt, delta: delta(cur.groups.delivered.orders, prev?.groups.delivered.orders), note: `${shortMoney(cur.groups.delivered.net)} tiền hàng`, tip: tipOf(cur.groups.delivered.orders, prev?.groups.delivered.orders, fmtInt, defs.basis ? `${defs.basis} Giao thành công = mã 3, 16.` : undefined), view: 'pipeline', tv: true },
    { key: 'hot', icon: Flame, tone: 'orange', label: `Chốt nóng ${shift ? SHIFT_LABELS[shift.shift].toLowerCase() : ''} hôm nay`, value: shift ? pct(shift.total.rate) : '—', raw: shift?.total.rate ?? undefined, format: (n) => pct(n),
      delta: shift && shift.total.rate !== null && shift.yesterday.rate !== null ? shift.total.rate - shift.yesterday.rate : null, deltaLabel: 'điểm % so cùng ca hôm qua',
      note: shift ? `${vi.format(shift.total.closed)} chốt / ${vi.format(shift.total.received)} số nhận` : errors.shift ? 'Không tải được ca hiện tại' : '',
      tip: shift ? { period: `${SHIFT_LABELS[shift.shift]} ${dmy(today)}`, current: `${pct(shift.total.rate)} · ${vi.format(shift.total.closed)}/${vi.format(shift.total.received)}`, previous: `${pct(shift.yesterday.rate)} · ${vi.format(shift.yesterday.closed)}/${vi.format(shift.yesterday.received)}`, previousLabel: 'Cùng ca hôm qua', diff: shift.total.rate !== null && shift.yesterday.rate !== null ? `${signed(shift.total.rate - shift.yesterday.rate)} điểm %` : '—', definition: 'Tỷ lệ chốt nóng = đơn chốt ÷ số điện thoại nhận trong ca hôm nay (giờ ca theo cấu hình).' } : undefined, view: 'shift', tv: true },
    { key: 'goal', icon: Target, tone: 'purple', label: 'Mục tiêu tháng', value: goalPct === null ? '—' : pct(goalPct, 0), raw: goalPct ?? undefined, format: (n) => pct(n, 0),
      note: goal ? `${shortMoney(cur.closedNet)} / ${shortMoney(goal)} · còn ${shortMoney(Math.max(0, goal - cur.closedNet))}` : 'Chưa đặt mục tiêu (Cấu hình → Mục tiêu tháng)', progress: goal ? { value: cur.closedNet, max: goal } : undefined,
      tip: goal ? { period: `Tháng ${end.slice(5, 7)}/${end.slice(0, 4)}`, current: money(cur.closedNet), previous: money(goal), previousLabel: 'Mục tiêu tháng', diff: `còn ${money(Math.max(0, goal - cur.closedNet))}`, definition: 'Doanh thu đơn chốt trong kỳ ÷ tổng mục tiêu tháng của các POS đang chọn.' } : { definition: 'Đặt mục tiêu doanh thu từng POS tại Cấu hình → Mục tiêu tháng.' }, view: goal ? 'monthly' : 'config', tv: true },
  ] : [];
  const kpiCard = (k: KpiDef, className: string) => (
    <KpiCard key={k.key} className={className} icon={k.icon} tone={k.tone} label={k.label} value={k.value} unit={k.unit} countUp={k.raw !== undefined} rawValue={k.raw} format={k.format}
      delta={k.delta} deltaLabel={k.deltaLabel} note={k.note || undefined} tooltip={k.tip} progress={k.progress} onClick={() => onNavigate(k.view)} />
  );

  const trendChart = (h: string) => (
    <ChartContainer className={`${h} w-full aspect-auto cursor-crosshair touch-pan-y`} config={{ closedM: { label: 'Doanh thu đơn chốt (triệu ₫)', color: 'var(--primary)' }, closedOrders: { label: 'Đơn chốt', color: 'var(--st-confirmed)' } }}>
      <ComposedChart data={trendRows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickFormatter={(v: string) => dmy(v)} minTickGap={24} />
        <YAxis yAxisId="m" tickLine={false} axisLine={false} width={44} />
        <YAxis yAxisId="n" orientation="right" tickLine={false} axisLine={false} width={40} />
        <ChartTooltip cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} content={<TrendTip rows={trendRows} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Area yAxisId="m" type="monotone" dataKey="closedM" stroke="var(--color-closedM)" fill="var(--chart-fill)" strokeWidth={2} isAnimationActive={motionOn} activeDot={{ r: 4.5, stroke: 'var(--surface)', strokeWidth: 2 }} />
        <Line yAxisId="n" type="monotone" dataKey="closedOrders" stroke="var(--color-closedOrders)" strokeWidth={2} dot={false} isAnimationActive={motionOn} activeDot={{ r: 4.5, stroke: 'var(--surface)', strokeWidth: 2 }} />
      </ComposedChart>
    </ChartContainer>
  );
  const donut = (size: number, compact = false) => cur ? (
    <Donut size={size} centerValue={vi.format(cur.orders)} centerRaw={cur.orders} centerLabel="đơn tạo" onSelect={() => onNavigate('overview')}
      className={compact ? 'flex-nowrap! gap-3! [&>ul]:min-w-0 [&>ul]:text-[11px] [&>ul>li]:px-1 [&>ul>li]:py-0.5' : ''}
      slices={STATUS_KEYS.map((k) => ({ key: k, label: STATUS_LABELS[k], value: cur.groups[k].orders, color: STATUS_VARS[k] }))} />
  ) : null;
  const funnel = pipeline ? [
    { l: 'Đơn chốt', v: pipeline.total.closed.orders, p: 100 },
    { l: 'Đã xuất đi', v: pipeline.total.shipped.orders, p: pipeline.total.closed.orders ? pipeline.total.shipped.orders / pipeline.total.closed.orders * 100 : 0 },
    { l: 'Đã nhận', v: pipeline.total.delivered.orders, p: pipeline.total.closed.orders ? pipeline.total.delivered.orders / pipeline.total.closed.orders * 100 : 0 },
  ] : [];
  const funnelBlock = (compact: boolean) => (
    <>
      {funnel.map((f) => (
        <div key={f.l} className={compact ? 'mb-2' : 'mb-3'}>
          <div className="flex items-center justify-between gap-2 text-[12.5px]"><span className="text-ink-2">{f.l}</span><span className="num text-ink">{vi.format(f.v)} <span className="text-[11px] text-ink-3">· {pct(f.p, 0)}</span></span></div>
          <span className="pbar mt-1 block h-1.5 w-full"><i style={{ width: `${f.p}%` }} /></span>
        </div>
      ))}
      {pipeline && (compact
        ? <p className="text-[11px] text-ink-3">Hoàn <b className="num text-ink">{vi.format(pipeline.total.returned.orders)}</b> · hủy <b className="num text-ink">{vi.format(pipeline.total.cancelled.orders)}</b> · đang giao <b className="num text-ink">{vi.format(pipeline.total.shipping.orders)}</b></p>
        : <div className="flex flex-wrap gap-1.5"><StatusChip tone="orange">Đang giao <span className="num">{vi.format(pipeline.total.shipping.orders)}</span></StatusChip><StatusChip tone="purple">Hoàn <span className="num">{vi.format(pipeline.total.returned.orders)}</span></StatusChip><StatusChip tone="red">Hủy <span className="num">{vi.format(pipeline.total.cancelled.orders)}</span></StatusChip><StatusChip tone="gray">Chưa xuất <span className="num">{vi.format(pipeline.total.processing.orders)}</span></StatusChip></div>)}
    </>
  );
  // Kỳ ngắn hơn tháng: phần trăm KPI cả tháng chỉ nằm trong dòng rê chuột (giao diện tối giản).
  const kyThang = !TOI_GIAN || (start.endsWith('-01') && start.slice(0, 7) === end.slice(0, 7) && (end === today || addDays(end, 1).endsWith('-01')));
  // Xếp hạng POS: rê chuột / focus mở dòng phụ "chốt · tỷ trọng · AOV · kỳ trước".
  const posBars = (compact: boolean) => (
    <ol className="m-0 list-none p-0">
      {posRows.map(({ id, row, prev: p }, i) => {
        const max = posRows[0]?.row?.closedNet || 1;
        const goalPos = targets[`pos:${id}`]?.revenue ?? 0;
        const goalDone = goalPos ? row!.closedNet / goalPos * 100 : null;
        const go = () => onNavigate('overview');
        return (
          <li key={id}>
            <button type="button" aria-label={`${i + 1}. ${posName(id)} · ${shortMoney(row!.closedNet)} · mở Tổng quan POS`} onClick={go}
              className={`${ROW_CLS} group grid-cols-[18px_minmax(0,1fr)_auto] ${compact ? 'py-[3px]' : 'py-2'}`}>
            <span className="num inline-block w-4 shrink-0 text-right text-[11px] text-ink-3">{i + 1}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2"><PosBadge posId={id} size={16} className="shrink-0" /><span className="truncate font-medium text-ink">{posName(id)}</span>{goalDone !== null && !compact && kyThang && <StatusChip tone={goalDone >= 100 ? 'green' : goalDone >= 60 ? 'lime' : 'orange'} className="shrink-0">mục tiêu <span className="num">{pct(goalDone, 0)}</span></StatusChip>}</span>
              <span className={`pbar block w-full ${compact ? 'mt-1 h-1' : 'mt-1.5 h-[5px]'}`}><i className="[transition:filter_var(--dur)_var(--ease),width_.9s_var(--ease)] group-hover:brightness-[1.12]" style={{ width: `${row!.closedNet / max * 100}%`, background: TOI_GIAN ? (i ? 'var(--tg-mo)' : 'var(--primary)') : posVar(id) }} /></span>
            </span>
            <span className="text-right"><span className="num block text-ink">{shortMoney(row!.closedNet)}</span><span className="block text-[11.5px] leading-tight text-ink-2"><DeltaPill value={delta(row!.closedNet, p?.closedNet)} variant="plain" /></span></span>
            <ContextLine className="col-span-full" indent={28}>{vi.format(row!.closedOrders)} chốt · tỷ trọng {pct(posTotal ? row!.closedNet / posTotal * 100 : null, 0)} · AOV {row!.averageOrder ? shortMoney(row!.averageOrder) : '—'} · kỳ trước {p ? shortMoney(p.closedNet) : '—'}{goalDone !== null && (compact || !kyThang) ? ` · ${kyThang ? 'mục tiêu' : 'KPI cả tháng'} ${pct(goalDone, 0)}` : ''}</ContextLine>
            </button>
          </li>
        );
      })}
    </ol>
  );
  // Đồng bộ từng POS: chấm màu POS, giờ đồng bộ; dòng phụ nêu lý do lỗi / tiến độ lấy lịch sử.
  const syncRow = (p: { id: string; name: string }) => {
    const s = sync.find((x) => x.posId === p.id);
    const bad = syncBad.some((x) => x.posId === p.id);
    const open = openSync === p.id;
    const off = !!s && isUnconnectedNewPos(s.posId, s.lastSyncAt, s.lastError);
    const why = !s ? 'chưa có thông tin đồng bộ' : off ? 'chưa kết nối' : s.lastError ? `lỗi: ${s.lastError}` : !s.lastSyncAt ? 'chưa đồng bộ lần nào' : bad ? `đồng bộ cũ ${Math.round((loadedAt - Date.parse(s.lastSyncAt)) / 60000)} phút` : `đồng bộ ${dt(s.lastSyncAt, true)}`;
    const backfill = s?.backfillCursor && !s.backfillCursor.completed ? s.backfillCursor.month : null;
    return (
      <li key={p.id}>
        <button type="button" aria-expanded={open} aria-label={`${p.name}: ${why}`} onClick={() => setOpenSync(open ? null : p.id)} className={`${ROW_CLS} grid-cols-[minmax(0,1fr)_auto] py-1 text-xs`}>
          <span className="flex min-w-0 items-center gap-1.5"><PosBadge posId={p.id} size={16} className="shrink-0" /><span className="truncate">{p.name}</span></span>
          <span className={`num flex items-center gap-1 ${bad ? 'text-bad' : off ? 'text-ink-3' : 'text-good'}`}>{bad || off ? <WifiOff size={12} /> : <Wifi size={12} />}{timeOnly(s?.lastSyncAt)}{backfill && <span className="font-normal tracking-normal text-ink-3"> · lịch sử…</span>}</span>
          <ContextLine className="col-span-full" open={open} indent={14}>{why}{backfill ? ` · đang lấy lịch sử tháng ${backfill}` : ''}</ContextLine>
        </button>
      </li>
    );
  };
  const syncList = <ul className="m-0 list-none p-0">{POS.filter((p) => posIds.includes(p.id)).map(syncRow)}</ul>;
  const alertItem = (a: Shift['alerts'][number], i: number, compact: boolean) => {
    const go = () => onNavigate('shift');
    return (
      <li key={i}>
        <button type="button" onClick={go} title="Mở Trong ngày · chốt nóng"
          className={`reveal-row flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs outline-none transition-[background,border-color] duration-[var(--dur)] ease-[var(--ease)] focus-visible:shadow-[inset_0_0_0_2px_var(--ring)] ${a.level === 'high' ? 'border-bad/25 bg-bad-bg text-bad hover:border-bad/60' : 'border-warn/25 bg-warn-bg text-warn hover:border-warn/60'}`}>
          <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className={`min-w-0 flex-1 ${compact ? 'truncate' : ''}`} title={compact ? `${a.title}: ${a.detail}` : undefined}><strong>{a.title}:</strong> {a.detail}</span>
          {!compact && <HoverReveal className="shrink-0"><ArrowRight size={12} /></HoverReveal>}
        </button>
      </li>
    );
  };
  const topError = failed.length > 0 ? <ErrorBox error={`${failed.map((k) => BLOCK_LABELS[k]).join(', ')}${stale ? ' · đang hiện số liệu cũ' : ''}`} onRetry={reload} /> : null;

  if (tv && typeof document !== 'undefined') {
    return createPortal(
      <section className="fixed inset-0 z-30 flex flex-col gap-3 overflow-hidden bg-canvas p-3 text-ink" aria-label="Màn hình TV · Điều hành">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="display flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold leading-none tracking-[-.025em] text-ink">Điều hành <span className="num text-base text-ink-2">{periodLabel}</span></h1>
            <p className="mt-1 text-xs text-ink-3">Cập nhật <span className="num text-ink">{updatedAt ? timeOnly(updatedAt) : '…'}</span>{stale ? ' · số liệu cũ' : ''} · nhóm {TEAM_LABELS[team]} · {posIds.length === POS.length ? 'tất cả POS' : posIds.map(posName).join(', ')}</p>
          </div>
          <div className="flex items-center gap-2">
            <StaleChip stale={overviewApi.stale} at={overviewApi.at} loading={overviewApi.loading} error={report ? overviewApi.error : null} onRetry={reload} />
            <TeamSwitch size="sm" />
            <button type="button" className={`btn ${loading ? 'is-busy' : ''}`} onClick={reload} disabled={loading} aria-label="Tải lại số liệu"><RotateCw size={13} />{loading ? 'Đang tải…' : 'Tải lại'}</button>
            <button type="button" className="btn" onClick={() => setTv(false)}><X size={14} />Thoát TV <kbd className="num rounded border border-line-2 px-1 text-[11px] text-ink-3">Esc</kbd></button>
          </div>
        </div>
        {topError}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-3" style={{ gridAutoRows: 'minmax(0, 1fr)' }}>
          {cur ? kpis.filter((k) => k.tv).map((k) => kpiCard(k, 'col-span-2 row-span-3 min-h-0 gap-1 overflow-hidden p-3'))
            : <div className="is-loading col-span-12 row-span-3 grid min-h-0 grid-cols-6 gap-3" aria-busy="true" aria-label="Đang tải số liệu">{Array.from({ length: 6 }, (_, i) => <div key={i} className="kpi min-h-0" />)}</div>}
          <TvCell className="col-span-6 row-span-4" title="Xu hướng 30 ngày · đơn chốt và doanh thu"><BlockNote error={errors.trend} hasData={!!trend} onRetry={reload} />{trendChart('h-full')}</TvCell>
          <TvCell className="col-span-3 row-span-4" title="Trạng thái đơn"><BlockNote error={errors.overview} hasData={!!cur} onRetry={reload} />{donut(150, true)}</TvCell>
          <TvCell className="col-span-3 row-span-4" title="Vận hành đơn"><BlockNote error={errors.pipeline} hasData={!!pipeline} onRetry={reload} />{funnelBlock(true)}</TvCell>
          <TvCell className="col-span-4 row-span-4" title="Xếp hạng POS · doanh thu đơn chốt">{posBars(true)}</TvCell>
          <TvCell className="col-span-4 row-span-4" title="Sale · tỷ lệ chốt">
            <div className="grid h-full grid-cols-2 gap-3">
              <div className="min-w-0 overflow-hidden"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-good">Top tỷ lệ chốt</div><EmpTable rows={topEmp} tone="green" compact onNavigate={onNavigate} /></div>
              <div className="min-w-0 overflow-hidden"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-bad">Cần hỗ trợ</div><EmpTable rows={lowEmp} tone="red" compact onNavigate={onNavigate} /></div>
            </div>
          </TvCell>
          <TvCell className="col-span-2 row-span-4" title="Khách hàng & data">
            <dl className="m-0 space-y-1.5 text-xs">
              {[['Tổng khách', g ? vi.format(g.total) : '—', ''], ['Hoạt động 30 ngày', seg ? vi.format(seg.active) : '—', ''], ['Nguy cơ rời bỏ', seg ? vi.format(seg.risk) : '—', 'text-bad'], ['Lâu chưa mua (>90 ngày)', g ? vi.format(g['90+']) : '—', 'text-warn'], ['Tỷ lệ mua lại', repurchase ? pct(repurchase.funnel.once ? repurchase.funnel.twice / repurchase.funnel.once * 100 : null) : '—', ''], ['Data cấp trong kỳ', vi.format(bt.received), ''], ['Đã mua từ data', pct(bt.received ? bt.buyers / bt.received * 100 : null), '']].map(([l, v, c]) => (
                <div key={l} className="flex items-center justify-between gap-2"><dt className="min-w-0 truncate text-ink-2">{l}</dt><dd className={`num m-0 shrink-0 ${c || 'text-ink'}`}>{v}</dd></div>
              ))}
            </dl>
          </TvCell>
          <TvCell className="col-span-2 row-span-4" title={<><AlertTriangle size={13} className={alerts.length ? 'text-bad' : 'text-ink-3'} aria-hidden="true" />Cảnh báo ({alerts.length})</>}>
            {shift ? (alerts.length ? <ul className="m-0 list-none space-y-1 p-0">{alerts.slice(0, 3).map((a, i) => alertItem(a, i, true))}</ul> : <p className="text-xs text-good">Không có cảnh báo.</p>) : <p className="text-xs text-ink-3">{errors.shift ? 'Không tải được ca hiện tại.' : 'Đang tải…'}</p>}
            <div className="mt-2 border-t border-line pt-2 text-xs">
              {syncBad.length
                ? <><div className="mb-0.5 text-[10.5px] font-semibold uppercase tracking-[.07em] text-bad">POS lỗi đồng bộ</div><ul className="m-0 list-none p-0">{POS.filter((p) => syncBad.some((x) => x.posId === p.id)).map(syncRow)}</ul></>
                : <p className="flex items-center gap-1 text-good"><Wifi size={12} aria-hidden="true" />Cả <b className="num">{posIds.length}</b> POS đã đồng bộ · <span className="num text-ink">{timeOnly(report?.syncedAt)}</span></p>}
            </div>
          </TvCell>
        </div>
      </section>,
      document.body,
    );
  }

  const goiAi = (
          <AiPackButton disabled={!cur} pack={() => cur ? ({
            page: 'Điều hành', period: `${periodLabel} (so với ${cmpLabel})`, staffNames: (byEmployee ?? []).map((e) => e.name),
            facts: [['Đơn lên', cur.orders], ['Đơn chốt', cur.closedOrders], ['Tỷ lệ chốt', pct(closeRateOf(cur, ms.rateBase))], ['Doanh thu đơn chốt', Math.round(cur.closedNet)], ['Doanh thu kỳ trước', prev ? Math.round(prev.closedNet) : null], ['GTTB', cur.averageOrder === null ? null : Math.round(cur.averageOrder)],
              ['Tỷ lệ hoàn', pct(returnRateOf(cur, ms.returnBase))], ['Tỷ lệ hủy', pct(cancelRateOf(cur))], ['Mục tiêu tháng (các POS)', goal ? Math.round(goal) : 'chưa đặt'],
              ...(ex ? [['Từ đầu tháng', Math.round(ex.total.net)], ['Cùng kỳ tháng trước', Math.round(ex.prevTotal.net)], ['Dự báo cuối tháng', Math.round(ex.day ? ex.total.net / ex.day * ex.daysInMonth : 0)]] as [string, number][] : [])],
            tables: [
              { title: 'Theo POS', columns: ['POS', 'Doanh thu', 'Kỳ trước', 'Đơn chốt', 'GTTB'], rows: posRows.map(({ id, row, prev: p }) => [posName(id), Math.round(row!.closedNet), Math.round(p?.closedNet ?? 0), row!.closedOrders, Math.round(row!.averageOrder ?? 0)]) },
              ...(ex ? [{ title: 'Ba bộ phận từ đầu tháng', columns: ['Bộ phận', 'Doanh thu', 'Cùng kỳ tháng trước', 'Đơn chốt'], rows: ex.teams.map((t) => [t.label, Math.round(t.current.net), Math.round(t.previous.net), t.current.orders]) }] : []),
              { title: 'Việc cần xử lý', columns: ['Mức', 'Việc'], rows: attention.map((a) => [a.level === 'high' ? 'Cao' : a.level === 'medium' ? 'Vừa' : 'Thông tin', a.text]) },
            ],
            definitions: defs as Record<string, string>,
            questions: ['Tóm tắt tình hình kinh doanh trong 5 dòng.', 'Tháng này có đạt mục tiêu không? Cần bao nhiêu mỗi ngày, bộ phận / POS nào cần đẩy?', 'Điểm bất thường cần chú ý (hoàn, hủy, POS giảm, bộ phận giảm)?'],
          }) : null} />
  );
  // Các khối dưới màn hình đầu: giao diện tối giản xếp vào thẻ có tab.
  const kXuHuong = (
        <ChartCard className="min-w-0 lg:col-span-7" icon={BarChart3} id="xu-huong-30-ngay" title="Xu hướng 30 ngày" subtitle="Doanh thu (triệu ₫) và đơn chốt theo ngày · rê chuột hoặc dùng phím ← → để xem từng ngày" more={{ label: 'Xem chi tiết', onClick: () => onNavigate('overview') }} loading={firstLoad(!!trend, 'trend')}>
          <BlockNote error={errors.trend} hasData={!!trend} onRetry={reload} />
          {trend && trendChart('h-72')}
        </ChartCard>
  );
  const kTrangThai = (
        <ChartCard className="min-w-0 lg:col-span-5" icon={ClipboardList} id="trang-thai-don" title="Trạng thái đơn" subtitle="Đơn tạo trong kỳ · trạng thái lúc đồng bộ" info={defs.groups} more={{ label: 'Xem chi tiết', onClick: () => onNavigate('overview') }} loading={firstLoad(!!cur, 'overview')}>
          <BlockNote error={errors.overview} hasData={!!cur} onRetry={reload} />
          {donut(160)}
        </ChartCard>
  );
  const kPos = (
        <ChartCard className="min-w-0 lg:col-span-7" icon={BarChart3} id="xep-hang-pos" title="Xếp hạng POS" subtitle="Doanh thu đơn chốt · rê chuột xem chốt, tỷ trọng, AOV, kỳ trước" more={{ label: 'Xem chi tiết', onClick: () => onNavigate('overview') }} loading={firstLoad(!!cur, 'overview')}>
          <BlockNote error={errors.overview} hasData={!!cur} onRetry={reload} />
          {cur && posBars(false)}
        </ChartCard>
  );
  const kVanHanh = (
        <ChartCard className="min-w-0 lg:col-span-5" icon={Truck} id="van-hanh-don-tom-tat" title="Vận hành đơn" subtitle="Chốt → xuất đi → đã nhận" more={{ label: 'Xem chi tiết', onClick: () => onNavigate('pipeline') }} loading={firstLoad(!!pipeline, 'pipeline')}>
          <BlockNote error={errors.pipeline} hasData={!!pipeline} onRetry={reload} />
          {funnelBlock(false)}
        </ChartCard>
  );
  const kCanhBao = (
        <ChartCard className="min-w-0 lg:col-span-12" icon={AlertTriangle} id="canh-bao-dong-bo" title={`Cảnh báo & đồng bộ${alerts.length ? ` (${alerts.length})` : ''}`} subtitle={`Ca hiện tại · kết nối ${POS.length} POS`} more={{ label: 'Xem ca', onClick: () => onNavigate('shift') }} loading={firstLoad(!!shift || sync.length > 0, 'shift')}>
          <BlockNote error={errors.shift} hasData={!!shift} onRetry={reload} />
          {shift && (alerts.length
            ? <ul className="m-0 mb-3 list-none space-y-1.5 p-0">{alerts.slice(0, 5).map((a, i) => alertItem(a, i, false))}</ul>
            : <p className="notice ok mb-3 items-center py-1.5 text-xs"><CheckCircle2 size={13} aria-hidden="true" />Không có cảnh báo trong ca.</p>)}
          <div className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-ink-3"><Database size={12} aria-hidden="true" />Đồng bộ Pancake</div>
          <BlockNote error={errors.sync} hasData={sync.length > 0} onRetry={reload} />
          {syncList}
          <p className="mt-2 text-[11px] text-ink-3">Đồng bộ gần nhất <span className="num text-ink">{dt(report?.syncedAt, true)}</span></p>
        </ChartCard>
  );
  const kNhanVien = (
        <ChartCard icon={Users} id="nhan-vien-dieu-hanh" title="Nhân viên" subtitle="Sale đo tỷ lệ chốt (từ 10 đơn chia) · CSKH đo AOV (từ 10 đơn chốt)" info={defs.rate} more={{ label: 'So sánh nhân viên', onClick: () => onNavigate('compare') }} className="min-w-0 lg:col-span-7" loading={firstLoad(!!cur, 'overview')}>
          <BlockNote error={errors.overview} hasData={!!cur} onRetry={reload} />
          {cur && (
            <div className="space-y-4">
              {team !== 'cskh' && <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="min-w-0"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-good">Sale · tỷ lệ chốt cao nhất</div><EmpTable rows={topEmp} tone="green" onNavigate={onNavigate} /></div>
                <div className="min-w-0"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-bad">Sale · cần hỗ trợ</div><EmpTable rows={lowEmp} tone="red" onNavigate={onNavigate} /></div>
              </div>}
              {team !== 'sale' && <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="min-w-0"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-good">CSKH · AOV cao nhất</div><EmpTable rows={topAov} tone="green" metric="aov" onNavigate={onNavigate} /></div>
                <div className="min-w-0"><div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[.07em] text-bad">CSKH · AOV thấp nhất</div><EmpTable rows={lowAov} tone="red" metric="aov" onNavigate={onNavigate} /></div>
              </div>}
            </div>
          )}
        </ChartCard>
  );
  const kMuaLai = (
        <ChartCard className="min-w-0 lg:col-span-5" icon={Repeat} title="Mua lại & data" subtitle="Trong kỳ" action={<><Link view="repurchase" label="Mua lại" onNavigate={onNavigate} /><Link view="batches" label="Data" onNavigate={onNavigate} /></>} loading={firstLoad(!!repurchase || !!batches, 'repurchase')}>
          <BlockNote error={errors.repurchase ?? errors.batches} hasData={!!repurchase || !!batches} onRetry={reload} />
          <div className="grid grid-cols-2 gap-2">
            {[['Tỷ lệ mua lại (trọn đời)', repurchase ? pct(repurchase.funnel.once ? repurchase.funnel.twice / repurchase.funnel.once * 100 : null) : '—'], ['Doanh thu mua lại', repurchase ? shortMoney(repurchase.summary.repurchase.net) : '—'], ['Đơn mua lại', repurchase ? vi.format(repurchase.summary.repurchase.orders) : '—'], ['Khách mua lại', repurchase ? vi.format(repurchase.summary.repurchase.customers) : '—'], ['Data được cấp', batches ? vi.format(bt.received) : '—'], ['Đã mua từ data', batches ? `${vi.format(bt.buyers)} · ${pct(bt.received ? bt.buyers / bt.received * 100 : null)}` : '—']].map(([l, v]) => (
              <div key={l} className="min-w-0 rounded-xl bg-surface-2 p-2.5"><div className={`text-[11px] text-ink-3 ${TOI_GIAN ? '' : 'truncate'}`} title={l}>{l}</div><div className="num truncate text-[18px] leading-tight text-ink" title={v}>{v}</div></div>
            ))}
          </div>
        </ChartCard>
  );
  const kKhach = (
        <ChartCard className="min-w-0 lg:col-span-7" icon={Users} title="Khách hàng" subtitle="Toàn bộ lịch sử · bấm một ô để mở trang tương ứng" more={{ label: 'Xem chi tiết', onClick: () => onNavigate('customers') }} loading={firstLoad(!!customers, 'customers')}>
          <BlockNote error={errors.customers} hasData={!!customers} onRetry={reload} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[['Tổng khách', g ? vi.format(g.total) : '—', 'customers'], ['Hoạt động 30 ngày', seg ? vi.format(seg.active) : '—', 'customers'], ['Thân thiết', seg ? vi.format(seg.loyal) : '—', 'customers'], ['Nguy cơ rời bỏ', seg ? vi.format(seg.risk) : '—', 'dormant'], ['Lâu chưa mua (>90 ngày)', seg ? vi.format(seg.dormant) : '—', 'dormant'], ['Giá trị vòng đời TB', seg && seg.buyers ? shortMoney(seg.ltvTotal / seg.buyers) : '—', 'customers']].map(([l, v, view]) => (
              <button key={l} type="button" onClick={() => onNavigate(view)} className="ministat min-w-0 flex-col items-start gap-0.5 rounded-xl p-2.5"><span className={`block w-full text-[11px] text-ink-3 ${TOI_GIAN ? '' : 'truncate'}`} title={l}>{l}</span><span className="num block w-full truncate text-[18px] leading-tight text-ink" title={v}>{v}</span></button>
            ))}
          </div>
        </ChartCard>
  );
  const kLauMua = (
        <ChartCard className="min-w-0 lg:col-span-5" icon={UserX} title="Khách lâu chưa mua" subtitle="Theo số ngày từ lần mua thành công gần nhất tới hôm nay · rê chuột xem tiền đã mua" more={{ label: 'Xem chi tiết', onClick: () => onNavigate('dormant') }} loading={firstLoad(!!customers, 'customers')}>
          <BlockNote error={errors.customers} hasData={!!customers} onRetry={reload} />
          {g && (() => {
            const rows = DORMANT_BUCKETS.map((b) => ({ ...b, n: g[b.k], net: customers?.groupNets?.[b.k] ?? null }));
            const max = Math.max(...rows.map((x) => x.n), 1);
            const go = () => onNavigate('dormant');
            return (
              <>
                <ol className="m-0 list-none p-0">
                  {rows.map((b) => (
                    <li key={b.k}>
                      <button type="button" aria-label={`${b.label}: ${vi.format(b.n)} khách · mở Khách lâu chưa mua`} onClick={go} className={`${ROW_CLS} group grid-cols-[minmax(0,1fr)_auto] py-2`}>
                      <span className="min-w-0"><span className="block truncate font-medium text-ink">{b.label}</span><span className="pbar mt-1.5 block h-[5px] w-full"><i className="[transition:filter_var(--dur)_var(--ease),width_.9s_var(--ease)] group-hover:brightness-[1.12]" style={{ width: `${b.n / max * 100}%`, background: b.fill }} /></span></span>
                      <span className="text-right"><span className="num block text-ink">{vi.format(b.n)}</span><span className="num block text-[11.5px] leading-tight text-ink-2">{pct(buyers ? b.n / buyers * 100 : null, 0)} khách đã mua</span></span>
                      <ContextLine className="col-span-full" indent={18}>Đã mua {b.net !== null ? shortMoney(b.net) : '—'}{b.net !== null && b.n ? ` · TB ${shortMoney(b.net / b.n)}/khách` : ''}</ContextLine>
                      </button>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-3">
                  <span>Hoạt động (≤ 30 ngày) <b className="num text-ink">{vi.format(g.active)}</b></span><span>Chưa từng mua <b className="num text-ink">{vi.format(g.never)}</b></span><span>Đã mua <b className="num text-ink">{vi.format(buyers)}</b></span>
                </p>
              </>
            );
          })()}
        </ChartCard>
  );
  const kDuBao = <>
        {canForecast && <ForecastCard onOpen={canRegenerateAi ? () => { onNavigate('ai-ask'); focusAfterNav('ai-yesterday', { 'ai-tab': 'day' }); } : undefined} />}
        {canRegenerateAi && <ForecastReview onNavigate={onNavigate} />}
  </>;
  const kPancake = <PancakeReference id="doi-chieu-pancake" posIds={posIds} start={start} end={end} title="Đơn chốt theo Pancake" />;
  const khoiDuoi = (
    <>
      <MonthPace exec={exec} goal={monthGoal} onOpen={() => onNavigate('monthly')} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {kXuHuong}
        {kTrangThai}
      </div>

      {/* Khung mới G2 bước 5 (anh Vũ ok 06/12/2026): các khối phụ gập sẵn thành một hàng tiêu đề có số tóm tắt, bấm mở; mở hết thì y như cũ. */}
      <GapBlock id="ba-bo-phan" title="Ba bộ phận · từ đầu tháng" summary={exec.data ? exec.data.teams.map((t) => `${t.label} ${shortMoney(t.current.net)}`).join(' · ') : undefined}>
        <TeamsCompare exec={exec} onOpen={(k) => onNavigate(k === 'sale' ? 'sale-overview' : k === 'cskh' ? 'cskh-overview' : 'marketing')} />
      </GapBlock>
      {(canForecast || canRegenerateAi) && <GapBlock id="du-bao" title="Dự báo doanh thu" summary={canRegenerateAi ? 'Dự báo cuối ngày, cả tuần và độ lệch hôm qua' : 'Dự báo cuối ngày và cả tuần'}>
        {kDuBao}
      </GapBlock>}
      <GapBlock id="doi-chieu" title="Đối chiếu Pancake" summary="Đơn chốt web so với cách Pancake tính">
        {kPancake}
      </GapBlock>
      <GapBlock id="xep-hang" title="Xếp hạng POS, vận hành đơn, cảnh báo" summary={[posRows[0] ? `Dẫn đầu ${posName(posRows[0].id)} ${shortMoney(posRows[0].row!.closedNet)}` : '', `${alerts.length} cảnh báo trong ca`].filter(Boolean).join(' · ')}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {kPos}
        {kVanHanh}
        {kCanhBao}
      </div>

      </GapBlock>

      <GapBlock id="nhan-vien-khach" title="Nhân viên, mua lại, khách hàng" summary={[topEmp[0] ? `Sale chốt tốt nhất ${topEmp[0].name}` : '', g ? `${vi.format(g.total)} khách` : ''].filter(Boolean).join(' · ') || undefined}>
      <div ref={lowRef} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {kNhanVien}
        {kMuaLai}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {kKhach}
        {kLauMua}
      </div>
      </GapBlock>
    </>
  );
  if (TOI_GIAN) {
    const caThang = start === `${end.slice(0, 7)}-01` && (end === today || addDays(end, 1).slice(0, 7) !== end.slice(0, 7));
    const tl = cur ? closeRateOf(cur, ms.rateBase) : null, tlTruoc = prev ? closeRateOf(prev, ms.rateBase) : null;
    const mocChot = RATE_THRESHOLDS.warn, saleMoi = (byEmployee ?? []).filter((e) => e.sellerId && deptOf(e.name, e.department ?? '') === 'sale');
    const saleMau = saleMoi.reduce((n, e) => n + closeRateBase(e, ms.rateBase), 0), tlSale = saleMau ? saleMoi.reduce((n, e) => n + closeRateTop(e, ms.rateBase), 0) / saleMau * 100 : null;
    // Hôm nay chưa hết ngày thì không chấm Tốt, Ổn, Cần xem, chỉ để phần trăm so cùng giờ hôm qua (30/12/2026).
    const chuaHetNgay = start === end && end === today;
    const the = (key: string, day: number[], cham = false) => {
      const k = kpis.find((x) => x.key === key), muc = cham && !chuaHetNgay ? mucSo(k?.delta ?? null) : null;
      return k ? { value: k.value, delta: k.delta ?? null, view: k.view, day, muc,
        goi: `${k.label}: ${k.value}. ${k.note ?? ''}. ${start !== end ? 'Cột nhỏ là số từng ngày gần đây. ' : key === 'delivered' ? '' : 'Cột nhỏ là số từng giờ trong ngày. '}${key === 'delivered' ? 'Đơn mới còn trên đường giao nên không chấm Tốt hay Cần xem.' : chuaHetNgay ? 'So tới cùng giờ hôm qua; hết ngày mới chấm Tốt hay Cần xem.' : `Tốt: tăng từ ${MOC_SO.tot}% so với ${cmpLabel}. Cần xem: giảm từ ${-MOC_SO.xem}%.`}` } : null;
    };
    // Kỳ một ngày: cột nhỏ là từng giờ của ngày đó.
    const gio = start === end ? report?.gio : undefined, truc = gio && trucGio(gio, start === today), cotNho = (theoGio: (r: GioSo) => number, ngay: number[]) => gio && truc ? duGio(gio.nay, truc.dau, truc.den, theoGio) : ngay;
    const theoNgay30 = (lay: (r: NonNullable<typeof series>[number]) => number) => {
      const m = new Map<string, number>();
      for (const r of series ?? []) m.set(r.bucket, (m.get(r.bucket) ?? 0) + lay(r));
      return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
    };
    const topCua = (bp: 'cskh' | 'sale'): NguoiTop[] => (byEmployee ?? []).filter((e) => e.sellerId && e.closedNet > 0 && deptOf(e.name, e.department ?? '') === bp)
      .sort((a, b) => b.closedNet - a.closedNet).slice(0, 6).map((e) => ({ id: e.sellerId, name: e.name, net: e.closedNet }));
    const lonNhat = Math.max(1, ...(ex?.teams ?? []).map((t) => t.current.net));
    const so = (a: number, b: number) => { const d = delta(a, b); return d === null ? '—' : d === Infinity ? 'mới' : `${signed(d)}%`; };
    const v = pipeline?.total;
    const boPhan = ex ? [
      ...ex.teams.filter((t) => t.key === 'mkt' || !coNguoi('sale') && !coNguoi('cskh') || coNguoi(t.key as 'sale' | 'cskh')).map((t) => ({
        key: t.key, label: t.key === 'mkt' ? 'Marketing' : t.key === 'cskh' ? 'CSKH' : t.key === 'sale' ? 'Sale' : t.label, phu: `${vi.format(t.current.orders)} đơn chốt${xemTeam && (t.key === 'mkt' || !coNguoi(t.key as 'sale' | 'cskh')) ? ', cả công ty' : ''}`, so: short(t.current.net), goi: `Từ đầu tháng. Cùng kỳ tháng trước ${shortMoney(t.previous.net)}, ${vi.format(t.previous.orders)} đơn chốt.`,
        duoi: so(t.current.net, t.previous.net), ti: t.current.net / lonNhat * 100, dam: t.current.net === lonNhat, view: t.key === 'sale' ? 'sale-overview' : t.key === 'cskh' ? 'cskh-overview' : 'marketing',
      })),
      ...(v ? [{ key: 'van-don', label: 'Vận đơn', phu: caThang ? 'đơn chuyển đi' : 'đơn chuyển đi trong kỳ', goi: 'Đơn chốt trong kỳ đã chuyển đi. Số bên phải là phần đã nhận trên đơn chốt.', so: vi.format(v.shipped.orders), duoi: `${pct(v.closed.orders ? v.delivered.orders / v.closed.orders * 100 : 0, 0)} đã nhận`, ti: v.closed.orders ? v.shipped.orders / v.closed.orders * 100 : 0, view: 'pipeline' }] : []),
    ] : null;
    const cot = (ten: string, nhom: { ten: string; ds: { id: string; name: string; so: string; phu: string; xau?: 'do' }[]; thap?: boolean }[], view: string) => <section key={ten} className="tg-nv-cot"><h3><button type="button" onClick={() => onNavigate(view)}>{ten}</button></h3>
      {nhom.every((n) => !n.ds.length) ? <div><small>Chưa đủ số.</small></div> : nhom.map((n) => <div key={n.ten}><p>{n.ten}</p>{!n.ds.length ? <small>Chưa đủ số.</small> : n.thap ? <ul>{n.ds.map((e) => <li key={e.id} className={e.xau ?? ''}><ProfileLink id={e.id} name={e.name} className="tg-ten"><span title={e.name}>{tenGon(e.name)}</span></ProfileLink><small className="num">{e.phu}</small><b className="num">{e.so}</b></li>)}</ul> : <XepHang ds={n.ds} />}</div>)}</section>;
    const nvSale = (e: Employee) => { const v = closeRateOf(e, ms.rateBase); return { id: e.sellerId, name: e.name, so: pct(v), phu: `${vi.format(closeRateTop(e, ms.rateBase))}/${vi.format(closeRateBase(e, ms.rateBase))}`, xau: v === null || v >= mocChot ? undefined : 'do' as const }; };
    const tr2 = (n: number) => n >= 1e6 && n < 1e9 ? `${(n / 1e6).toFixed(2).replace('.', ',')} tr` : short(n); // đơn trung bình sát nhau, một số lẻ thì trùng
    const nvCskh = (e: Employee) => ({ id: e.sellerId, name: e.name, so: tr2(e.averageOrder ?? 0), phu: `${vi.format(e.closedOrders)} đơn` });
    const nvMkt = (m: (typeof mktXep)[number]) => ({ id: m.marketerId, name: m.marketerName, so: short(m.newNet), phu: `${vi.format(m.createdNewPhones)} số, ${vi.format(m.newConfirmed)} chốt` });
    const mktChot = mktXep.filter((m) => m.createdNewPhones >= 10).map((m) => ({ m, v: Math.min(100, m.newConfirmed / m.createdNewPhones * 100) })).sort((a, b) => a.v - b.v).slice(0, 5);
    const kNvTg = <div className="tg-3" id="nhan-vien-dieu-hanh">
      {team !== 'cskh' && coNguoi('sale') && cot('Sale', [{ ten: 'Tỷ lệ chốt cao nhất', ds: topEmp.map(nvSale) }, { ten: 'Cần hỗ trợ', ds: lowEmp.map(nvSale), thap: true }], 'sale-overview')}
      {team !== 'sale' && coNguoi('cskh') && cot('CSKH', [{ ten: 'Đơn trung bình cao nhất', ds: topAov.map(nvCskh) }, { ten: 'Thấp nhất', ds: lowAov.map(nvCskh), thap: true }], 'cskh-overview')}
      {coMkt && cot('Marketing', [{ ten: 'Doanh thu Sale chốt cao nhất', ds: mktXep.filter((m) => m.newNet > 0).slice(0, 5).map(nvMkt) }, { ten: 'Tỷ lệ chốt số thấp nhất', thap: true, ds: mktChot.map(({ m, v }) => ({ id: m.marketerId, name: m.marketerName, so: pct(v), phu: `${vi.format(m.newConfirmed)}/${vi.format(m.createdNewPhones)}` })) }], 'marketing')}
    </div>;
    const saleMo = lowEmp.find((e) => e.sellerId === saleXem);
    return (
      <div aria-busy={loading && !!report}>
        <h1 className="sr-only">Điều hành</h1>
        <SaleThap nguoi={saleMo ? { id: saleMo.sellerId, name: saleMo.name } : null} q={new URLSearchParams({ posIds: posIds.join(','), start, end }).toString()} moc={mocChot} ky={periodLabel} onClose={() => setSaleXem(null)} onNavigate={onNavigate} />
        <VaoKhe ten="cau">{start === end ? dmy(start) : periodLabel.replaceAll(`/${start.slice(0, 4)}`, '')}<InfoTip className="ml-1 inline-grid align-middle" text={<>Mọi số tính theo kỳ, cửa hàng và bộ lọc đang chọn, so với {cmpLabel}. Doanh thu là đơn chốt, xếp theo ngày tạo đơn. Riêng biểu đồ ngày, Bộ phận và KPI tính từ đầu tháng, so cùng kỳ tháng trước. Đơn Marketing nằm sẵn trong Sale và CSKH nên không cộng thêm.</>} /></VaoKhe>
        <VaoKhe ten="hanh-dong">{goiAi}{canRegenerateAi && <Button onClick={() => onNavigate('ai-ask')}><Sparkles size={15} />Hỏi AI</Button>}</VaoKhe>
        {topError}
        <TongQuan chung={xemTeam} ngayTeam={xemTeam ? trendRows.filter((r) => r.day >= start && r.day <= end) : undefined} thangBp={caThang ? undefined : `tháng ${Number(end.slice(5, 7))}`} gio={start === end ? report?.gio : undefined} homNay={start === today} tai={[overviewApi, shiftApi, pipelineApi, syncApi].some((x) => x.loading)} onNavigate={onNavigate} thang={ex ? { ...ex, prevNet: ex.prevTotal.net } : null} mucTieu={monthGoal} caThang={caThang && team === 'all'}
          ghiChuThang={team === 'all' ? undefined : ', mọi bộ phận'}
          doanhThu={cur ? { nhan: 'Doanh thu', value: short(cur.closedNet), delta: delta(cur.closedNet, prev?.closedNet), view: 'overview',
            ...(caThang && team === 'all' && ex ? { muc: mucDuBao(ex.total.net, ex.day, ex.daysInMonth, monthGoal), goi: 'Tốt: dự báo cuối tháng đạt từ 100% KPI. Dưới 100% là Cần xem.' } : {}) } : null}
          tao={the('orders', cotNho((r) => r.len, trendRows.map((r) => r.orders)), true)} chot={the('closed', cotNho((r) => r.don, trendRows.map((r) => r.closedOrders).slice(-14)), true)} giao={the('delivered', gio ? [] : theoNgay30((r) => r.groups.delivered.orders).slice(-14))}
          tiLe={cur ? { value: pct(tl), delta: tl !== null && tlTruoc !== null ? tl - tlTruoc : null, diem: true, view: 'overview', day: [tl ?? 0], muc: chuaHetNgay ? null : mucChot(tlSale, mocChot), goi: `${defs.rate} ${tlSale === null ? '' : `Chấm theo riêng Sale: ${pct(tlSale)}. Mốc ${mocChot}% ở trang Cảnh báo; Tốt từ ${mocChot + MOC_CHOT}%, dưới ${mocChot}% là Cần xem.`}` } : null}
          viec={viecTg} onNguoi={setSaleXem} bpTop={bpTop} setBpTop={setBpTop}
          boPhan={boPhan} hoan={cur ? pct(returnRateOf(cur, ms.returnBase)) : '—'} huy={cur ? pct(cancelRateOf(cur)) : '—'}
          top={{
            ...(coNguoi('cskh') ? { cskh: { nguoi: topCua('cskh'), cuoi: topAov[0] ? { nhan: `Đơn TB: ${tenGon(topAov[0].name)}`, value: tr2(topAov[0].averageOrder ?? 0), view: 'compare' } : null } } : {}),
            ...(coNguoi('sale') ? { sale: { nguoi: topCua('sale'), cuoi: topEmp[0] ? { nhan: `Chốt cao: ${tenGon(topEmp[0].name)}`, value: pct(closeRateOf(topEmp[0], ms.rateBase)), view: 'compare' } : null } } : {}),
            ...(coMkt ? { mkt: { tai: !mktApi.data && !mktApi.error, nguoi: mktXep.filter((m) => m.newNet > 0).slice(0, 6).map((m) => ({ id: m.marketerId, name: m.marketerName, net: m.newNet })), cuoi: { nhan: 'Doanh thu Sale chốt', value: 'Xếp hạng', view: 'marketing' } } } : {}),
          }} />
        <ReconcileLine check={report?.nightCheck} />
        <TheTab ids={{ 'tien-do-thang': 'du-bao', 'du-bao-doanh-thu': 'du-bao', 'doi-chieu-pancake': 'pancake', 'xu-huong-30-ngay': 'xu-huong', 'trang-thai-don': 'xu-huong', 'xep-hang-pos': 'cua-hang', 'van-hanh-don-tom-tat': 'van-hanh', 'canh-bao-dong-bo': 'van-hanh', 'nhan-vien-dieu-hanh': 'nhan-vien' }}
          tabs={[
            { id: 'xu-huong', ten: 'Xu hướng', noi: <div className="tg-2"><div>{kXuHuong}</div><div>{kTrangThai}</div></div> },
            { id: 'cua-hang', ten: 'Cửa hàng', noi: kPos },
            { id: 'nhan-vien', ten: 'Nhân viên', noi: <KhiHien onHien={() => setMoNv(true)}>{kNvTg}</KhiHien> },
            { id: 'khach', ten: 'Khách', noi: <div ref={lowRef} className="tg-3"><div>{kKhach}</div><div>{kMuaLai}</div><div>{kLauMua}</div></div> },
            { id: 'van-hanh', ten: 'Vận hành', noi: <>{mo('/api/reports/van-don') && <div className="mb-5"><VanDonChiTietCard url={`/api/reports/van-don/chi-tiet?${q({ start, end })}`} period={periodLabel} /></div>}<HangSo ds={kpis.filter((k) => ['aov', 'hot'].includes(k.key)).map((k) => ({ ten: k.key === 'aov' ? 'Đơn trung bình' : 'Chốt nóng hôm nay', so: k.value, d: k.key === 'aov' ? k.delta : undefined, goi: k.tip && isTipRows(k.tip) ? <><TipContent {...k.tip} /><span className="tg-ghi-chu">{k.note}</span></> : k.note, onClick: () => onNavigate(k.view) }))} /><div className="tg-2"><div>{kVanHanh}</div><div>{kCanhBao}</div></div></> },
            (canForecast || canRegenerateAi || !!monthGoal) && { id: 'du-bao', ten: 'Dự báo', noi: <><MonthPace exec={exec} goal={monthGoal} chiHinh onOpen={() => onNavigate('monthly')} />{kDuBao}</> },
            { id: 'pancake', ten: 'Pancake', noi: kPancake },
            allPos && (!!aiApi.data?.summary || canRegenerateAi) && { id: 'tom-tat', ten: 'AI', noi: <Attention items={[]} summary={[]} onNavigate={onNavigate} ai={aiApi.data?.summary ?? null} onRegenerate={canRegenerateAi ? () => void regenerateAi() : undefined}
              aiAsk={aiAsk ? { ...aiAsk, onPick: (x) => void regenerateAi(x), onCancel: () => setAiAsk(null) } : null} /> },
          ]} />
      </div>
    );
  }

  return (
    <div className="space-y-5" aria-busy={loading && !!report}>
      <PageHeader eyebrow={`${periodLabel} · so với ${cmpLabel}`} title="Điều hành" subtitle={`Toàn cảnh ${POS.length} POS · cập nhật ${updatedAt ? timeOnly(updatedAt) : '…'}${stale ? ' · số liệu cũ' : ''}`}
        actions={<>{canRegenerateAi && <Button variant="outline" onClick={() => onNavigate('ai-ask')}>Hỏi AI</Button>}<StaleChip stale={overviewApi.stale} at={overviewApi.at} loading={overviewApi.loading} error={report ? overviewApi.error : null} onRetry={reload} />
          {goiAi}
          </>} />
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset} onStart={setStart} onEnd={setEnd} loading={loading} onReload={reload} />
      <PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} />
      {topError}
      {/* Cần xử lý ngay dưới hàng bộ lọc, trên thẻ số (đánh giá giao diện 06/12/2026, G1 bước 3). */}
      <Attention items={attention} summary={summary} onNavigate={onNavigate} ai={allPos ? aiApi.data?.summary ?? null : null} onRegenerate={canRegenerateAi && allPos ? () => void regenerateAi() : undefined}
        aiAsk={aiAsk ? { ...aiAsk, onPick: (s) => void regenerateAi(s), onCancel: () => setAiAsk(null) } : null}
        aiNote={allPos ? undefined : `Tóm tắt AI là số toàn công ty, chỉ có khi chọn đủ ${POS.length} POS. Đang chọn ${posIds.length} POS nên không hiện.`} />

      {cur ? (
        <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
          {/* Thẻ "Mục tiêu tháng" gộp vào khối "Tiến độ tháng" bên dưới (đợt S, 06/12/2026); màn hình TV vẫn giữ thẻ này. */}
          {kpis.filter((k) => k.key !== 'goal').map((k, i) => kpiCard(k, i < 4 ? 'lg:col-span-3' : 'lg:col-span-6'))}
          <ReconcileLine className="col-span-full" check={report?.nightCheck} />
        </div>
      ) : firstLoad(false, 'overview') ? <SkeletonKpis count={6} /> : null}
      {khoiDuoi}
    </div>
  );
}
