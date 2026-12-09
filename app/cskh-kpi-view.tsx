'use client';

// KPI CSKH / KPI Sale: mục tiêu tháng theo ĐẦU NGƯỜI cho một bộ phận (không theo POS), kèm tiến độ tháng và KPI ngày.
// Chủ hệ thống xem và đặt. Mentor / Leader đã gán team chỉ XEM KPI team mình và từng người trong team (anh Vũ 07/12/2026 "Chỉ xem,
// không sửa"): ô nhập, Áp cho tất cả, Sao chép, Lưu đều ẩn; API ghi KPI vẫn chặn ở máy chủ (scopeApi, canWriteTarget).
import { ICON } from './icons';
import { CskhFocusBar, useCskhFocus } from './cskh-focus';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, RotateCcw, RotateCw, Save, Target, TrendingUp, Users, Wallet, Wand2, X } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OrderOriginFilter, useOrderOrigin } from './order-origin-filter';
import type { Team } from '@/lib/teams/team';
import { todayVn } from '@/lib/shared/report-time';
import { kpiPace, paceDays, parseRate, signedShort } from '@/lib/kpi/kpi-pace';
import { kpiNeedPerDay, kpiNeedTotal } from '@/lib/kpi/kpi-need';
import { closeRateOf, closeRateOfMany, METRIC_DEFS } from '@/lib/reports/metrics';
import { BOSS_CLOSE_RED } from '@/lib/zalo/boss-report';
import { CanXemStrip, KPI_RED, KPI_TIGHT, PageHeadMoi, WhySheet, overClose, tileGrid, type CanXemItem, type WhySpec } from './trang-moi';
import { useMetricSettings } from './metric-settings';
import { Th, ChartCard, ErrorBox, FoldBlock, InfoTip, KpiCard, posName, PageHeader, ProgressBar, SkeletonTable, TableWrap, Tooltip, money, pct, short, toast, vi } from './ui-kit';
import { daysInMonth, moneyChange, parseMoney, type TargetItem } from './targets-panel';
import { useApi } from './use-api';
import { StaleChip } from './stale-chip';
import { usePosIds, usePosStaffFilter } from './pos-store';
import { seesKpi, type KpiSeen } from '@/lib/kpi/kpi-seen';
import { useGoalShare } from './goal-share-store';
import { PosChips } from './overview-view';
import { TeamKpiPanel } from './team-groups-view';
import type { OverviewReport } from './overview-view';
type Report = OverviewReport & { current: OverviewReport['current'] & { byEmployeeDay: { sellerId: string; day: string; closedNet: number }[] } };

type Employee = { id: string; name: string; department: string | null; active: boolean };
type Shift = { shiftStart: number | null; shiftEnd: number | null };
type Resp = { month: string; items: TargetItem[]; previous: { month: string; items: TargetItem[] } };
const isSystem = (e: Employee) => /api[_ ]?connection|^api\b|webhook|system/i.test(e.name);
const lastDay = (m: string) => `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
const mmyyyy = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
const progressColor = (p: number) => p >= 100 ? 'var(--good)' : p >= 60 ? 'var(--t-lime)' : p >= 30 ? 'var(--warn)' : 'var(--bad)';
const dayTone = (p: number) => p >= 100 ? 'text-good' : p >= 50 ? 'text-warn' : 'text-bad';
const NUM_INPUT = 'num h-8 text-right';

type KpiTeam = Exclude<Team, 'all'>;
const TEAM_LABEL: Record<KpiTeam, string> = { cskh: 'CSKH', sale: 'Sale' };
// Anh Vũ 02/11/2026: Sale đặt KPI doanh số + tỉ lệ chốt; CSKH chỉ KPI doanh số (bỏ ô KPI đơn ở cả hai).
const rateTone = (actual: number | null, goal: number | null | undefined) => actual === null || !goal ? '' : actual >= goal ? 'text-good' : actual >= goal * 0.9 ? 'text-warn' : 'text-bad';

/** uiMoi: cờ THP_UI_MOI (dashboard truyền xuống); bật thì bố cục kiểu mới, tắt thì y như cũ. */
export function CskhKpiView({ owner = true, uiMoi = false }: { owner?: boolean; uiMoi?: boolean } = {}) { return <TeamKpiView team="cskh" readOnly={!owner} uiMoi={uiMoi} />; }
export function SaleKpiView({ owner = true, uiMoi = false }: { owner?: boolean; uiMoi?: boolean } = {}) { return <TeamKpiView team="sale" readOnly={!owner} uiMoi={uiMoi} />; }

function TeamKpiView({ team, readOnly, uiMoi = false }: { team: KpiTeam; readOnly: boolean; uiMoi?: boolean }) {
  // Giao diện mới: khung "Vì sao ra số này" đang mở (null = đóng).
  const [why, setWhy] = useState<WhySpec | null>(null);
  const label = TEAM_LABEL[team];
  const today = todayVn();
  const { orderOrigin, marketerId } = useOrderOrigin(team);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [pendingMonth, setPendingMonth] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [items, setItems] = useState<Record<string, TargetItem>>({});
  const [seen, setSeen] = useState<KpiSeen>(undefined);
  const [previous, setPrevious] = useState<Resp['previous'] | null>(null);
  const [shifts, setShifts] = useState<Record<string, Shift>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState({ revenue: '', rate: '', days: '' });
  const isSale = team === 'sale';
  const ms = useMetricSettings();
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { void fetch(`/api/employees?team=${team}`, { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<Employee[]> : []).then(setEmployees).catch(() => undefined); }, [team]);
  const loadShifts = useCallback(async () => {
    try {
      const r = await fetch('/api/staff-settings', { cache: 'no-store' });
      const b = r.ok ? await r.json() as { items: (Shift & { userId: string })[] } : { items: [] };
      setShifts(Object.fromEntries(b.items.map((i) => [i.userId, { shiftStart: i.shiftStart, shiftEnd: i.shiftEnd }])));
    } catch { /* giữ ca hiện có */ }
  }, []);
  useEffect(() => { if (!readOnly) void loadShifts(); }, [loadShifts, readOnly]);
  const load = useCallback(async () => {
    setError(null); setMessage(null);
    try {
      const r = await fetch(`/api/targets?month=${month}`, { cache: 'no-store' });
      const body = await r.json() as Resp & { error?: string };
      if (!r.ok) throw new Error(body.error ?? 'Không tải được KPI.');
      setItems(Object.fromEntries(body.items.filter((i) => i.scope === 'employee').map((i) => [i.refId, i])));
      setSeen((body as { seeKpiOf?: string[] | null }).seeKpiOf ?? null);
      setPrevious(body.previous); setDirty(false); setDraft({});
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được KPI.'); }
    finally { setLoaded(true); }
  }, [month]);
  useEffect(() => { void load(); }, [load]);
  // Rời trang / tải lại khi còn thay đổi chưa lưu: trình duyệt hỏi trước.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);
  // Tiến độ: doanh thu / đơn chốt của từng nhân viên CSKH trong tháng (tới hôm nay hoặc hết tháng); số lần trước hiện ngay (bản lưu trong trình duyệt).
  // Tháng tương lai: không tải (url null) và không hiện tiến độ. KPI đang sửa (items) vẫn tải riêng ở trên, không lấy từ bản lưu.
  const futureMonth = `${month}-01` > today;
  // Quy tắc POS (anh Vũ 12/11/2026): chọn POS nào thì số đã đạt chỉ tính POS đó.
  const [posIds, setPosIds] = usePosIds();
  const share = useGoalShare(month);
  const progressUrl = useMemo(() => {
    if (futureMonth) return null;
    const end = month === today.slice(0, 7) ? today : lastDay(month);
    return `/api/reports/overview?${new URLSearchParams({ start: `${month}-01`, end, posIds: posIds.join(','), groupBy: 'day', compare: 'none', team, orderOrigin, marketerId })}`;
  }, [month, today, futureMonth, team, orderOrigin, marketerId, posIds]);
  const progress = useApi<Report>(progressUrl, { keep: false });
  const report = futureMonth ? null : progress.data;
  // Tháng đang chạy: tự tải lại mỗi giờ khi trang còn mở (anh Vũ 31/10/2026: "cập nhật từng tiếng một").
  const reloadProgress = progress.reload;
  const [refreshedAt, setRefreshedAt] = useState(() => new Date());
  useEffect(() => {
    if (month !== today.slice(0, 7)) return;
    const timer = window.setInterval(() => { if (document.visibilityState !== 'visible') return; reloadProgress(); setRefreshedAt(new Date()); }, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [month, today, reloadProgress]);

  const cskhFocus = useCskhFocus();
  const focus = team === 'cskh' ? cskhFocus : null;
  // Chọn POS nào chỉ còn người của POS đó (anh Vũ 02/11/2026); số đã đạt tính trên POS đang chọn (12/11/2026), KPI là mục tiêu toàn công ty.
  const inPos = usePosStaffFilter();
  const staff = useMemo(() => employees.filter((e) => !isSystem(e) && (e.active || items[e.id]) && (!focus || e.id === focus.id) && (!inPos || inPos(e.id)) && (!readOnly || !!seen?.includes(e.id))).sort((a, b) => a.name.localeCompare(b.name, 'vi')), [employees, items, focus, inPos, readOnly, seen]);
  const set = (id: string, field: 'revenue' | 'closeRate' | 'workingDays', value: number | null) => {
    setItems((s) => ({ ...s, [id]: { scope: 'employee', refId: id, revenue: s[id]?.revenue ?? 0, closedOrders: s[id]?.closedOrders ?? 0, workingDays: s[id]?.workingDays ?? null, closeRate: s[id]?.closeRate ?? null, [field]: value } }));
    setDirty(true);
  };
  const setShift = (id: string, field: keyof Shift, raw: string) => {
    const v = raw === '' ? null : Math.max(0, Math.min(field === 'shiftEnd' ? 24 : 23, Math.round(Number(raw) || 0)));
    setShifts((s) => ({ ...s, [id]: { shiftStart: s[id]?.shiftStart ?? null, shiftEnd: s[id]?.shiftEnd ?? null, [field]: v } }));
    setDirty(true);
  };
  const applyBulk = () => {
    const rev = bulk.revenue ? parseMoney(bulk.revenue) : null, rate = isSale && bulk.rate ? parseRate(bulk.rate) : null, days = bulk.days ? Math.max(1, Math.min(31, Math.round(Number(bulk.days) || 0))) : null;
    if (rev === null && rate === null && days === null) return;
    setItems((s) => { const n = { ...s }; for (const e of staff) n[e.id] = { scope: 'employee', refId: e.id, revenue: rev ?? s[e.id]?.revenue ?? 0, closedOrders: s[e.id]?.closedOrders ?? 0, workingDays: days ?? s[e.id]?.workingDays ?? null, closeRate: rate ?? s[e.id]?.closeRate ?? null }; return n; });
    setDraft({}); setDirty(true); setMessage(`Đã áp cho ${staff.length} người, bấm Lưu để có hiệu lực.`);
  };
  const copyPrevious = () => {
    if (!previous?.items.length) return;
    const ids = new Set(staff.map((e) => e.id));
    setItems(Object.fromEntries(previous.items.filter((i) => i.scope === 'employee' && ids.has(i.refId)).map((i) => [i.refId, { ...i }])));
    setDraft({}); setDirty(true); setMessage(`Đã sao chép từ tháng ${mmyyyy(previous.month)}, bấm Lưu để áp dụng.`);
  };
  const save = async () => {
    setSaving(true); setError(null);
    try {
      const only = staff.map((e) => `employee:${e.id}`);
      const r = await fetch('/api/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, only, items: staff.map((e) => items[e.id]).filter(Boolean) }) });
      const body = await r.json() as { error?: string };
      if (!r.ok) throw new Error(body.error ?? 'Không lưu được.');
      const rs = await fetch('/api/staff-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: staff.map((e) => ({ userId: e.id, ...(shifts[e.id] ?? { shiftStart: null, shiftEnd: null }) })) }) });
      if (!rs.ok) throw new Error(((await rs.json().catch(() => ({}))) as { error?: string }).error ?? 'Không lưu được ca làm việc.');
      setDirty(false); setMessage(null); toast(`Đã lưu KPI ${label} tháng ${mmyyyy(month)}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.'); }
    finally { setSaving(false); }
  };
  const discard = () => { void load(); void loadShifts(); setBulk({ revenue: '', rate: '', days: '' }); };
  // Đổi tháng khi còn thay đổi chưa lưu → hỏi trước (hộp thoại), không âm thầm xoá.
  const requestMonth = (v: string) => { if (!v || v === month) return; if (dirty) setPendingMonth(v); else setMonth(v); };

  const dim = daysInMonth(month);
  const done = (id: string) => report?.current.byEmployee.find((r) => r.sellerId === id);
  const todayNet = (id: string) => (report?.current.byEmployeeDay ?? []).filter((d) => d.sellerId === id && d.day === today).reduce((a, d) => a + d.closedNet, 0);
  // Mục tiêu đã chia theo POS khi chọn ít hơn mọi POS (anh Vũ 12/11/2026, câu 2 chọn A); ô nhập vẫn là mục tiêu gốc.
  const goalOf = (id: string) => share.scale(items[id]?.revenue ?? 0, [id]);
  // Thiếu quyền xem KPI một số người (plan sửa web 1.3): tổng KPI hiện "–", không cộng thiếu.
  const hiddenKpi = staff.filter((e) => !seesKpi(seen, e.id)).length;
  const totalGoal = hiddenKpi ? 0 : staff.reduce((a, e) => a + goalOf(e.id), 0);
  const totalDone = staff.reduce((a, e) => a + (done(e.id)?.closedNet ?? 0), 0);
  const withGoal = staff.filter((e) => items[e.id]?.revenue);
  const isCurrent = month === today.slice(0, 7);
  // So tiến độ: KPI ngày × số ngày tính cả hôm nay (anh Vũ 07/12/2026 thay quyết định 12/11 "tới hết hôm qua"), đã đạt tính tới lúc này.
  const daysElapsed = paceDays(month, today, dim);
  // Cột Cần/ngày (anh Vũ 27/11/2026): phép tính ở lib/kpi/kpi-need.ts; bấm / rê vào số ra chi tiết.
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const needCell = (name: string, goal: number | null, net: number) => {
    if (!report) return <span className="text-xs text-ink-4">—</span>;
    const n = kpiNeedPerDay(goal, net, month, today);
    if (n.state === 'reached') return <span className="text-xs font-semibold text-good">Đạt</span>;
    if (n.state !== 'need') return <span className="text-xs text-ink-4">—</span>;
    return (
      <Tooltip content={<><b>Cần/ngày · {name}</b><span className="r"><span>KPI doanh thu</span><span className="num">{money(n.goal)}</span></span><span className="r"><span>Đã đạt</span><span className="num">{money(n.done)}</span></span><span className="r"><span>Còn thiếu</span><span className="num">{money(n.remaining)}</span></span><span className="r"><span>Ngày còn lại ({dm(n.from)}–{dm(n.to)})</span><span className="num">{n.daysLeft}</span></span><span className="r"><span>{short(n.remaining)} ÷ {n.daysLeft}</span><span className="num">{money(n.perDay)}/ngày</span></span></>}>
        <button type="button" className="num cursor-help text-xs font-semibold">{short(n.perDay)} ₫</button>
      </Tooltip>
    );
  };
  const needTotalCell = () => {
    if (!report || hiddenKpi) return <span className="text-xs text-ink-4">—</span>;
    const t = kpiNeedTotal(staff.map((e) => ({ goal: seesKpi(seen, e.id) ? goalOf(e.id) : null, done: done(e.id)?.closedNet ?? 0 })), month, today);
    if (t.perDay === null) return <span className="text-xs text-ink-4">—</span>;
    if (!t.people) return <span className="text-xs font-semibold text-good">Đạt</span>;
    return (
      <Tooltip content={<><b>Cần/ngày · cả bộ phận</b><span className="r"><span>Còn thiếu ({t.people} người chưa đạt)</span><span className="num">{money(t.remaining)}</span></span><span className="r"><span>Ngày còn lại ({dm(t.from)}–{dm(t.to)})</span><span className="num">{t.daysLeft}</span></span><span className="r"><span>{short(t.remaining)} ÷ {t.daysLeft}</span><span className="num">{money(t.perDay)}/ngày</span></span></>}>
        <button type="button" className="num cursor-help text-xs font-semibold">{short(t.perDay)} ₫</button>
      </Tooltip>
    );
  };
  const onTrack = withGoal.filter((e) => { const g = goalOf(e.id); const d = done(e.id)?.closedNet ?? 0; return d / g >= daysElapsed / dim; }).length;
  const totalDaily = staff.reduce((a, e) => a + (goalOf(e.id) / dim), 0);
  const totalTodayNet = staff.reduce((a, e) => a + todayNet(e.id), 0);
  const paceOf = (id: string) => { const t = items[id]; return t ? kpiPace({ goal: goalOf(id), workingDays: t.workingDays ?? null, daysInMonth: dim, daysElapsed, monthNet: done(id)?.closedNet ?? 0, todayNet: todayNet(id) }) : null; };
  const totalPaceDiff = staff.reduce((a, e) => a + (paceOf(e.id)?.paceDiff ?? 0), 0);
  const diffTone = (v: number) => v >= 0 ? 'text-good' : 'text-bad';
  const monthLabel = mmyyyy(month);

  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});
  const rateInput = (id: string, name: string) => {
    const shown = rateDraft[id] ?? (items[id]?.closeRate ? String(items[id].closeRate).replace('.', ',') : '');
    return <span className="inline-flex items-center gap-1"><Input inputMode="decimal" className={`${NUM_INPUT} w-16`} placeholder="0" value={shown} aria-label={`KPI tỉ lệ chốt ${name}`}
      onChange={(e) => setRateDraft((d) => ({ ...d, [id]: e.target.value }))}
      onBlur={(e) => { set(id, 'closeRate', parseRate(e.target.value)); setRateDraft((d) => { const n = { ...d }; delete n[id]; return n; }); }} /><span className="text-xs text-ink-3">%</span></span>;
  };
  // Tỉ lệ chốt cả đội (Sale): cộng tử số / mẫu số của mọi người đang hiện, cùng cách tính với Tổng quan Sale.
  const teamRate = useMemo(() => {
    if (!isSale || !report) return null;
    const rows = staff.map((e) => report.current.byEmployee.find((r) => r.sellerId === e.id)).filter((r): r is NonNullable<typeof r> => !!r);
    return closeRateOfMany(rows, ms.rateBase);
  }, [isSale, report, staff, ms.rateBase]);
  const goalRates = staff.map((e) => items[e.id]?.closeRate).filter((v): v is number => !!v);
  const avgGoalRate = goalRates.length ? goalRates.reduce((a, v) => a + v, 0) / goalRates.length : null;

  const moneyInput = (id: string, name: string) => {
    const shown = draft[id] ?? (items[id]?.revenue ? vi.format(items[id].revenue) : '');
    return <Input inputMode="numeric" className={`${NUM_INPUT} w-28`} placeholder="0" value={shown} aria-label={`KPI doanh thu ${name}`}
      onChange={(e) => setDraft((d) => ({ ...d, [id]: moneyChange(e) }))}
      onBlur={(e) => { set(id, 'revenue', parseMoney(e.target.value)); setDraft((d) => { const n = { ...d }; delete n[id]; return n; }); }} />;
  };

  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const monthBar = () => (
<div className="flex flex-wrap items-center gap-2">
          <Input id={`${team}-kpi-month`} type="month" className="w-auto" aria-label="Tháng KPI" value={month} onChange={(e) => requestMonth(e.target.value)} />
          {!readOnly && <>
          <Tooltip content={previous?.items.length ? `Chép KPI của tháng ${mmyyyy(previous.month)} sang tháng này` : 'Tháng trước chưa có KPI'}>
            <span className="inline-flex" tabIndex={previous?.items.length ? -1 : 0}><Button variant="outline" size="sm" onClick={copyPrevious} disabled={!previous?.items.length}><Copy size={14} />Sao chép tháng trước</Button></span>
          </Tooltip>
          {dirty && <Button variant="ghost" size="sm" onClick={discard} disabled={saving}><RotateCcw size={14} />Hủy thay đổi</Button>}
          <Button size="sm" onClick={save} disabled={!dirty || saving}>{saving ? <RotateCw size={14} className="animate-spin" /> : <Save size={14} />}{saving ? 'Đang lưu…' : 'Lưu KPI'}</Button>
          </>}
        </div>
  );
  const msgNote = (/*{}*/) => (
      message && <p className="notice info" role="status">{message}<button type="button" className="x" aria-label="Đóng" onClick={() => setMessage(null)}><X size={14} /></button></p>
  );
  const kpiCard = () => (
      <ChartCard icon={Target} title={`KPI theo đầu người · ${monthLabel}`} subtitle={readOnly ? `Doanh thu đơn chốt (đơn đã xác nhận, như Pancake) của từng người trong team bạn · KPI do chủ hệ thống đặt` : `Doanh thu đơn chốt (đơn đã xác nhận, như Pancake) của từng nhân viên ${label} · nhập số thường (3000000) hoặc 3tr, 1.5 tỷ`} loading={!loaded}
        action={readOnly ? undefined : <div data-ui="pill-bar" className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-2 py-1.5">
          <Wand2 size={14} className="text-primary" aria-hidden="true" /><span className="text-xs font-medium text-ink-2">Áp cho tất cả:</span>
          <Input id={`${team}-bulk-revenue`} inputMode="numeric" className={`${NUM_INPUT} tap h-7 w-24 text-xs`} placeholder="Doanh thu" aria-label="KPI doanh thu áp cho tất cả" value={bulk.revenue} onChange={(e) => setBulk((b) => ({ ...b, revenue: moneyChange(e) }))} />
          {isSale && <Input id={`${team}-bulk-rate`} inputMode="decimal" className={`${NUM_INPUT} tap h-7 w-24 text-xs`} placeholder="Tỉ lệ chốt %" aria-label="KPI tỉ lệ chốt áp cho tất cả" value={bulk.rate} onChange={(e) => setBulk((b) => ({ ...b, rate: e.target.value }))} />}
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={applyBulk} disabled={!bulk.revenue && !bulk.rate && !bulk.days}>Áp dụng</Button>
        </div>}>
        {!loaded ? <SkeletonTable rows={6} cols={isSale ? 9 : 8} /> : (
          <TableWrap maxHeight="36rem" sticky minWidth={840}>
            <table className="tbl sticky-first">
              <thead><tr>
                <Th>Nhân viên</Th><Th className="n">KPI doanh thu</Th>{isSale && <Th className="n"><span className="inline-flex items-center gap-0.5">KPI tỉ lệ chốt<InfoTip text="Mục tiêu tỉ lệ chốt của tháng (%). Tỉ lệ thật tính theo Cách tính đang chọn (đơn lên hoặc data được chia)." /></span></Th>}
                
                {isSale && !readOnly && <Th><span className="inline-flex items-center gap-0.5">Ca (giờ)<InfoTip text="Ca làm việc: giờ bắt đầu – giờ kết thúc (0–24). Dùng ở Trong ngày · chốt nóng, chế độ Ca cá nhân." /></span></Th>}
                <Th className="n">Đã đạt</Th><Th>% tháng</Th><Th className="n">KPI ngày</Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">Hôm nay<InfoTip text="Doanh thu chốt hôm nay trừ KPI ngày: +3tr là vượt 3 triệu, −2tr là còn thiếu 2 triệu. Trang tự tải lại mỗi giờ." /></span></Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">So tiến độ<InfoTip text="Đã đạt trong tháng trừ phần KPI phải có đến hôm nay (KPI ngày × số ngày tính cả hôm nay)." /></span></Th>
                {!isSale && <Th className="n"><span className="inline-flex items-center gap-0.5">Cần/ngày<InfoTip text="KPI doanh thu còn thiếu chia cho số ngày còn lại của tháng, tính cả hôm nay. Đạt = đã đủ KPI. Bấm vào số để xem phép tính." /></span></Th>}
              </tr></thead>
              <tbody>
                {staff.map((e) => {
                  const t = items[e.id]; const d = done(e.id); const net = d?.closedNet ?? 0;
                  const days = dim; const g = goalOf(e.id); const daily = g ? g / days : 0;
                  const p = g ? net / g * 100 : null; const tn = todayNet(e.id); const dp = daily ? tn / daily * 100 : null;
                  return (
                    <tr key={e.id}>
                      <td className="font-medium">{e.name}{!e.active && <span className="ml-1.5 rounded-[4px] bg-t-gray-bg px-1 py-px text-[11px] font-semibold text-t-gray">nghỉ</span>}</td>
                      <td className="n">{seesKpi(seen, e.id) ? (readOnly ? <span className="num">{t?.revenue ? money(t.revenue) : '—'}</span> : moneyInput(e.id, e.name)) : <span className="text-xs text-ink-4" title="Không có quyền xem KPI người này">–</span>}</td>
                      {isSale && <td className="n">{seesKpi(seen, e.id) ? (readOnly ? <span className="num">{t?.closeRate ? pct(t.closeRate, 1) : '—'}</span> : rateInput(e.id, e.name)) : <span className="text-xs text-ink-4">–</span>}</td>}
                      
                      {isSale && !readOnly && <td><span className="inline-flex items-center gap-1"><Input type="number" min={0} max={23} className={`${NUM_INPUT} w-14`} placeholder="8" aria-label={`Giờ bắt đầu ca ${e.name}`} value={shifts[e.id]?.shiftStart ?? ''} onChange={(ev) => setShift(e.id, 'shiftStart', ev.target.value)} /><span className="text-xs text-ink-3">–</span><Input type="number" min={1} max={24} className={`${NUM_INPUT} w-14`} placeholder="17" aria-label={`Giờ kết thúc ca ${e.name}`} value={shifts[e.id]?.shiftEnd ?? ''} onChange={(ev) => setShift(e.id, 'shiftEnd', ev.target.value)} /></span></td>}
                      <td className="n">{report ? money(net) : '—'}{d ? <span className="ml-1 text-[11px] font-normal text-ink-3">{vi.format(d.closedOrders)} đơn</span> : null}{isSale && d ? (() => { const r = closeRateOf(d, ms.rateBase); return <span className={`block text-[11px] font-semibold ${rateTone(r, t?.closeRate)}`}>chốt {r === null ? '—' : pct(r, 1)}{t?.closeRate ? <span className="font-normal text-ink-3"> / {pct(t.closeRate, 1)}</span> : null}</span>; })() : null}</td>
                      <td>{p === null ? <span className="text-xs text-ink-4">—</span> : <span className="inline-flex items-center gap-2"><ProgressBar value={Math.min(100, p)} max={100} width={80} color={progressColor(p)} /><span className="num text-xs">{pct(p, 0)}</span></span>}</td>
                      <td className="n mut text-xs">{daily ? `${short(daily)} ₫` : '—'}</td>
                      <td className="n">{dp === null || !isCurrent ? <span className="text-xs text-ink-4">—</span> : (
                        <Tooltip content={<><b>Hôm nay · {e.name}</b><span className="r"><span>Doanh thu chốt</span><span className="num">{money(tn)}</span></span><span className="r"><span>KPI ngày</span><span className="num">{money(daily)}</span></span><span className="how block">KPI ngày = {money(t.revenue)} ÷ {days} ngày</span></>}>
                          <span className={`num cursor-help text-xs font-semibold ${diffTone(tn - daily)}`}>{signedShort(tn - daily)}<span className={`ml-1 font-normal ${dayTone(dp)}`}>{pct(dp, 0)}</span></span>
                        </Tooltip>
                      )}</td>
                      <td className="n">{(() => { const pc = report ? paceOf(e.id) : null; return pc ? (
                        <Tooltip content={<><b>So tiến độ · {e.name}</b><span className="r"><span>Đã đạt</span><span className="num">{money(net)}</span></span><span className="r"><span>Phải có đến hôm nay</span><span className="num">{money(pc.paceTarget)}</span></span><span className="how block">= KPI ngày {money(pc.daily)} × {Math.min(daysElapsed, days)} ngày (tính cả hôm nay)</span></>}>
                          <span className={`num cursor-help text-xs font-semibold ${diffTone(pc.paceDiff)}`}>{signedShort(pc.paceDiff)}</span>
                        </Tooltip>
                      ) : <span className="text-xs text-ink-4">—</span>; })()}</td>
                      {!isSale && <td className="n">{needCell(e.name, seesKpi(seen, e.id) ? g : null, net)}</td>}
                    </tr>
                  );
                })}
                {!staff.length && <tr><td colSpan={10} className="py-6 text-center text-xs text-ink-3">Chưa có nhân viên {label} (danh sách lấy từ bộ phận trên Pancake sau khi đồng bộ).</td></tr>}
              </tbody>
              {staff.length > 0 && <tfoot><tr>
                <td className="bg-surface-2">Tổng · <span className="num">{vi.format(staff.length)}</span> người</td><td className="n">{hiddenKpi ? '–' : money(totalGoal)}</td>{isSale && <td className="n text-xs">{teamRate === null ? '—' : <span className={`font-semibold ${rateTone(teamRate, avgGoalRate)}`}>{pct(teamRate, 1)}</span>}{avgGoalRate ? <span className="block font-normal text-ink-3">KPI TB {pct(avgGoalRate, 1)}</span> : null}</td>}{isSale && !readOnly && <td />}
                <td className="n">{report ? money(totalDone) : '—'}</td><td className="num text-xs">{totalGoal ? pct(totalDone / totalGoal * 100, 0) : '—'}</td><td className="n text-xs">{totalGoal ? `${short(totalDaily)} ₫` : '—'}</td><td className={`n text-xs font-semibold ${diffTone(totalTodayNet - totalDaily)}`}>{isCurrent && totalGoal ? <>{signedShort(totalTodayNet - totalDaily)} <span className="font-normal text-ink-3">{pct(totalTodayNet / totalDaily * 100, 0)}</span></> : '—'}</td>
                <td className={`n text-xs font-semibold ${diffTone(totalPaceDiff)}`}>{report && totalGoal ? signedShort(totalPaceDiff) : '—'}</td>
                {!isSale && <td className="n">{needTotalCell()}</td>}
              </tr></tfoot>}
            </table>
          </TableWrap>
        )}
        <p className="mt-3 text-[11.5px] leading-relaxed text-ink-3">{isCurrent && <span suppressHydrationWarning>Số tải lúc {refreshedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, tự tải lại mỗi giờ. </span>}KPI đặt riêng cho từng người. Chọn POS thì bảng chỉ còn người có tài khoản trên POS đó; Đã đạt vẫn cộng mọi POS của người đó. Đã đạt = doanh thu đơn chốt của nhân viên trong tháng (đơn đã xác nhận, không tính hủy).{isSale ? ' Tỉ lệ chốt tính theo Cách tính đang chọn; dòng Tổng là tỉ lệ cả đội so với KPI trung bình.' : ''} Hôm nay = doanh thu chốt hôm nay ÷ KPI ngày; ngày 300% hay 0% đều bình thường, chấm theo % tháng.{isSale && !readOnly ? ' Ca làm việc dùng ở Trong ngày · chốt nóng (chọn "Ca cá nhân").' : ''}{readOnly ? ' Trang chỉ xem: chỉ có người trong team bạn cầm; KPI do chủ hệ thống đặt.' : ''}{isSale ? '' : ' Cần/ngày = KPI còn thiếu ÷ số ngày còn lại của tháng (tính cả hôm nay); dòng Tổng cộng phần thiếu của những người chưa đạt.'}</p>
      </ChartCard>
  );
  const leaveDialog = () => (
      <AlertDialog open={pendingMonth !== null} onOpenChange={(o) => { if (!o) setPendingMonth(null); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Bỏ thay đổi chưa lưu?</AlertDialogTitle>
            <AlertDialogDescription>Bạn đang sửa KPI tháng {monthLabel} nhưng chưa bấm Lưu. Đổi sang tháng {pendingMonth ? mmyyyy(pendingMonth) : ''} sẽ mất các thay đổi này.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Ở lại</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { if (pendingMonth) setMonth(pendingMonth); setPendingMonth(null); }}>Bỏ và đổi tháng</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  );
  // [hết khối chung]

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trên xuống: đầu trang (PageHeadMoi: tháng KPI, sao chép, lưu; StaleChip; POS) → chọn riêng NV CSKH / lọc nguồn đơn → thông báo
  // → "Cần xem" (Sale: tỷ lệ chốt cả đội dưới 40%) → một hàng ô số (CSKH 4, Sale thêm ô tỷ lệ chốt = 5; bấm mở "Vì sao ra số này")
  // → bảng chính KPI theo đầu người → KPI tháng theo team thu gọn.
  if (uiMoi) {
    const scope = `${monthLabel} · bộ phận ${label} · ${posIds.length <= 3 ? posIds.map(posName).join(', ') : `${vi.format(posIds.length)} POS`} · KPI ngày = mục tiêu ÷ số ngày của tháng${share.note ? ` · tiến độ dùng ${share.note}` : ''} · ${readOnly ? 'team của bạn · chỉ xem' : 'chỉ chủ hệ thống'}`;
    const need: CanXemItem[] = isSale && overClose(teamRate) ? [{ key: 'team-rate', team: true, text: `Đội Sale: chốt ${pct(teamRate)}`,
      onClick: () => setWhy({ title: 'Tỷ lệ chốt cả đội Sale', value: pct(teamRate), tone: 'bad', scope, mark: `Đỏ khi dưới ${BOSS_CLOSE_RED}%`, rows: [{ label: 'KPI tỉ lệ chốt trung bình', value: pct(avgGoalRate) }], definition: `${METRIC_DEFS.rate(ms.rateBase).def} Cộng tử số / mẫu số của mọi người đang hiện, như Tổng quan Sale.` }) }] : [];
    const topDone = [...staff].sort((a, b) => (done(b.id)?.closedNet ?? 0) - (done(a.id)?.closedNet ?? 0)).slice(0, 10).map((e) => ({ label: e.name, value: `${short(done(e.id)?.closedNet ?? 0)} ₫${goalOf(e.id) ? ` · ${pct((done(e.id)?.closedNet ?? 0) / goalOf(e.id) * 100, 0)} KPI` : ''}` }));
    return (
      <div className="min-w-0 space-y-4">
        <PageHeadMoi title={`KPI ${label}`} scope={scope} hint={`Mục tiêu tháng theo đầu người cho bộ phận ${label}`} tools={monthBar()}
          right={!futureMonth ? <StaleChip stale={progress.stale} at={progress.at} loading={progress.loading} error={report ? progress.error : null} onRetry={progress.reload} /> : undefined}
          pos={<PosChips posIds={posIds} onChange={setPosIds} />} />
        {team === 'cskh' && <CskhFocusBar />}
        <OrderOriginFilter team={team} marketers={report?.origins} />
        {error && <ErrorBox error={error} onRetry={() => void load()} />}
        {msgNote()}
        <CanXemStrip items={need} note={`Tỷ lệ chốt cả đội dưới ${BOSS_CLOSE_RED}%`} />
        <div className={tileGrid(isSale ? 5 : 4)}>
          <KpiCard icon={Users} tone="green" label={readOnly ? 'Người trong team' : `Nhân viên ${label}`} className={KPI_TIGHT} value={vi.format(staff.length)} note={`${withGoal.length} người đã có KPI`}
            onClick={() => setWhy({ title: readOnly ? 'Người trong team' : `Nhân viên ${label}`, value: `${vi.format(staff.length)} người`, scope, rows: [{ label: 'Đã có KPI', value: vi.format(withGoal.length) }, { label: 'Chưa có KPI', value: vi.format(staff.length - withGoal.length) }],
              definition: readOnly ? `Người trong team bạn cầm (bộ phận ${label}), đang làm việc hoặc đã nghỉ nhưng còn KPI tháng này.` : `Nhân viên bộ phận ${label} trên Pancake (đang làm việc, hoặc đã nghỉ nhưng còn KPI tháng này).` })} />
          <KpiCard icon={ICON.kpi} tone="purple" label="Tổng KPI tháng" className={KPI_TIGHT} value={hiddenKpi ? '–' : short(totalGoal)} unit={hiddenKpi ? undefined : '₫'}
            note={hiddenKpi ? `Không xem được KPI ${hiddenKpi} người nên không cộng tổng` : `${vi.format(withGoal.length)} người có KPI`}
            onClick={() => setWhy({ title: 'Tổng KPI tháng', value: hiddenKpi ? '–' : money(totalGoal), scope, definition: `Tổng KPI doanh thu của ${readOnly ? 'mọi người trong team bạn' : `mọi nhân viên ${label}`} trong tháng; trung bình tính trên người đã có KPI.` })} />
          <KpiCard icon={Wallet} tone="teal" label="Đã đạt (doanh thu chốt)" className={KPI_TIGHT} value={short(totalDone)} unit="₫" note={totalGoal ? `${pct(totalDone / totalGoal * 100, 0)} KPI · ngày ${daysElapsed}/${dim}` : 'Chưa đặt KPI'}
            progress={totalGoal ? { value: totalDone, max: totalGoal } : undefined}
            onClick={() => setWhy({ title: 'Đã đạt (doanh thu chốt)', value: money(totalDone), scope, previous: undefined, rows: [{ label: 'KPI tháng', value: totalGoal ? money(totalGoal) : '—' }, { label: 'Ngày đã qua', value: `${daysElapsed}/${dim}` }, ...topDone],
              definition: `Doanh thu đơn chốt (đơn đã xác nhận, sau giảm giá) của nhân viên ${label} từ đầu tháng tới hôm nay.` })} />
          <KpiCard icon={TrendingUp} tone={withGoal.length && onTrack / withGoal.length >= 0.5 ? 'green' : 'orange'} label="Đang đúng tiến độ" className={KPI_TIGHT} value={withGoal.length ? `${onTrack} / ${withGoal.length}` : '—'} note="Đạt ≥ phần KPI tương ứng số ngày đã qua"
            onClick={() => setWhy({ title: 'Đang đúng tiến độ', value: withGoal.length ? `${onTrack} / ${withGoal.length} người` : '—', scope,
              definition: `Người đã đạt ít nhất ${daysElapsed}/${dim} KPI tháng (số ngày tính cả hôm nay). Thẻ xanh khi từ nửa đội trở lên đúng tiến độ.` })} />
          {isSale && <KpiCard icon={ICON.rate} tone="blue" label="Tỷ lệ chốt cả đội Sale" className={`${KPI_TIGHT} ${overClose(teamRate) ? KPI_RED : ''}`} value={pct(teamRate)} note={`KPI trung bình ${pct(avgGoalRate)} · đỏ dưới ${BOSS_CLOSE_RED}%`}
            onClick={() => setWhy({ title: 'Tỷ lệ chốt cả đội Sale', value: pct(teamRate), tone: overClose(teamRate) ? 'bad' : undefined, scope, mark: `Đỏ khi dưới ${BOSS_CLOSE_RED}%`, rows: [{ label: 'KPI tỉ lệ chốt trung bình', value: pct(avgGoalRate) }],
              definition: `${METRIC_DEFS.rate(ms.rateBase).def} Cộng tử số / mẫu số của mọi người đang hiện, như Tổng quan Sale.` })} />}
        </div>
        {kpiCard()}
        <FoldBlock icon={Target} title={`KPI tháng theo team ${label}`} storageKey={`ui-moi:${team}-kpi:team`}><TeamKpiPanel team={team} readOnly={readOnly} /></FoldBlock>
        {leaveDialog()}
        <WhySheet spec={why} onClose={() => setWhy(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {team === 'cskh' && <CskhFocusBar />}
      <PosChips posIds={posIds} onChange={setPosIds} />
      <OrderOriginFilter team={team} marketers={report?.origins} />
      <PageHeader eyebrow={readOnly ? `${label} · team của bạn · chỉ xem` : `${label} · chỉ chủ hệ thống`} title={`KPI ${label}`} subtitle={`Mục tiêu tháng theo đầu người cho bộ phận ${label} · KPI ngày = mục tiêu ÷ số ngày của tháng${share.note ? ` · tiến độ dùng ${share.note}` : ''}`}
        badge={!futureMonth ? <StaleChip stale={progress.stale} at={progress.at} loading={progress.loading} error={report ? progress.error : null} onRetry={progress.reload} /> : null}
        actions={
monthBar()} />
      {error && <ErrorBox error={error} onRetry={() => void load()} />}
      {msgNote()}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard icon={Users} tone="green" label={readOnly ? 'Người trong team' : `Nhân viên ${label}`} value={vi.format(staff.length)} countUp rawValue={staff.length} format={(n) => vi.format(Math.round(n))} note={`${withGoal.length} người đã có KPI`}
          tooltip={{ period: monthLabel, current: `${vi.format(staff.length)} người`, definition: readOnly ? `Người trong team bạn cầm (bộ phận ${label}), đang làm việc hoặc đã nghỉ nhưng còn KPI tháng này.` : `Nhân viên bộ phận ${label} trên Pancake (đang làm việc, hoặc đã nghỉ nhưng còn KPI tháng này).` }} />
        <KpiCard icon={ICON.kpi} tone="purple" label="Tổng KPI tháng" value={hiddenKpi ? '–' : short(totalGoal)} unit={hiddenKpi ? undefined : '₫'} countUp={!hiddenKpi} rawValue={totalGoal} format={short} note={hiddenKpi ? `Không xem được KPI ${hiddenKpi} người nên không cộng tổng` : `Trung bình ${withGoal.length ? `${short(totalGoal / withGoal.length)} ₫` : '—'} / người`}
          tooltip={{ period: monthLabel, current: money(totalGoal), definition: `Tổng KPI doanh thu của ${readOnly ? 'mọi người trong team bạn' : `mọi nhân viên ${label}`} trong tháng; trung bình tính trên người đã có KPI.` }} />
        <KpiCard icon={Wallet} tone="teal" label="Đã đạt (doanh thu chốt)" value={short(totalDone)} unit="₫" countUp rawValue={totalDone} format={short} note={totalGoal ? `${pct(totalDone / totalGoal * 100, 0)} KPI · ngày ${daysElapsed}/${dim}` : 'Chưa đặt KPI'} progress={totalGoal ? { value: totalDone, max: totalGoal } : undefined}
          tooltip={{ period: monthLabel, current: money(totalDone), previous: totalGoal ? money(totalGoal) : undefined, previousLabel: 'KPI tháng', definition: `Doanh thu đơn chốt (đơn đã xác nhận, sau giảm giá) của nhân viên ${label} từ đầu tháng tới hôm nay${totalGoal ? `, đạt ${pct(totalDone / totalGoal * 100, 1)} KPI` : ''}.` }} />
        <KpiCard icon={TrendingUp} tone={withGoal.length && onTrack / withGoal.length >= 0.5 ? 'green' : 'orange'} label="Đang đúng tiến độ" value={withGoal.length ? `${onTrack} / ${withGoal.length}` : '—'} note="Đạt ≥ phần KPI tương ứng số ngày đã qua"
          tooltip={{ period: monthLabel, current: withGoal.length ? `${onTrack} / ${withGoal.length} người` : '—', definition: `Người đã đạt ít nhất ${daysElapsed}/${dim} KPI tháng (số ngày tính cả hôm nay). Thẻ xanh khi từ nửa đội trở lên đúng tiến độ.` }} />
      </div>

      <TeamKpiPanel team={team} readOnly={readOnly} />

      {kpiCard()}

      {leaveDialog()}
    </div>
  );
}
