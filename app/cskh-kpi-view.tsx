'use client';

// KPI CSKH / KPI Sale: mục tiêu tháng theo ĐẦU NGƯỜI cho một bộ phận (không theo POS), kèm tiến độ tháng và KPI ngày.
// Chủ hệ thống xem và đặt. Mentor / Leader đã gán team chỉ XEM KPI team mình và từng người trong team (anh Vũ 07/12/2026 "Chỉ xem,
// không sửa"): ô nhập, Áp cho tất cả, Sao chép, Lưu đều ẩn; API ghi KPI vẫn chặn ở máy chủ (scopeApi, canWriteTarget).
import { ChonThang } from './tg/chon-thang';
import { ICON } from './icons';
import { TOI_GIAN } from './tg/co';
import { CongDon, ONho, TheLon, TheTab, tenGon } from './tg/manh';
import { NutChon } from './tg/nut-loc';
import { VaoKhe } from './tg/khe';
import { PhangCtx } from './tg/phang';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ORDER_ORIGINS } from '@/lib/pancake/order-segments';
import { CskhFocusBar, useCskhFocus } from './cskh-focus';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Copy, Gauge, Percent, RotateCcw, RotateCw, Save, SlidersHorizontal, Split, Target, Undo2, Users, Wallet, Wand2, X } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OrderOriginFilter, setOrderOrigin, useOrderOrigin } from './order-origin-filter';
import type { Team } from '@/lib/teams/team';
import { todayVn } from '@/lib/shared/report-time';
import { kpiActual, kpiPace, paceDays, parseRate, signedShort } from '@/lib/kpi/kpi-pace';
import { kpiNeedPerDay, kpiNeedTotal } from '@/lib/kpi/kpi-need';
import { closeRateOf, closeRateOfMany } from '@/lib/reports/metrics';
import { useMetricSettings } from './metric-settings';
import { ChuThich, Th, ChartCard, ErrorBox, InfoTip, KpiCard, PageHeader, ProgressBar, SkeletonTable, TableWrap, Tooltip, money, pct, short, toast, vi } from './ui-kit';
import { daysInMonth, moneyChange, parseMoney, type TargetItem } from './targets-panel';
import { useApi } from './use-api';
import { StaleChip } from './stale-chip';
import { usePosIds, usePosStaffFilter } from './pos-store';
import { seesKpi, type KpiSeen } from '@/lib/kpi/kpi-seen';
import { phanSepDat, suaSepDat } from '@/lib/kpi/kpi-ap-dung';
import { demDat, duCongTy, MUC_DAT, TEN_MUC_DAT, type MucDat } from '@/lib/kpi/dem-dat';
import { TEN_DU_AN, DU_AN, DU_AN_CO_CHE, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { KpiCongTyPanel, useKpiCongTy } from './kpi-cong-ty-panel';
import { useGoalShare } from './goal-share-store';
import { PosChips } from './overview-view';
import { TeamKpiPanel } from './team-groups-view';
import type { OverviewReport } from './overview-view';
type Report = OverviewReport & { current: OverviewReport['current'] & { byEmployeeDay: { sellerId: string; day: string; closedNet: number }[] } };

type Employee = { id: string; name: string; department: string | null; active: boolean };
type Shift = { shiftStart: number | null; shiftEnd: number | null };
type Resp = { month: string; items: TargetItem[]; previous: { month: string; items: TargetItem[] } };
const trongDong = (refId: string): TargetItem => ({ scope: 'employee', refId, revenue: 0, closedOrders: 0, workingDays: null, closeRate: null });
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

export function CskhKpiView({ owner = true }: { owner?: boolean }) { return <TeamKpiView team="cskh" readOnly={!owner} />; }
export function SaleKpiView({ owner = true }: { owner?: boolean }) { return <TeamKpiView team="sale" readOnly={!owner} />; }

function TeamKpiView({ team, readOnly }: { team: KpiTeam; readOnly: boolean }) {
  const label = TEAM_LABEL[team];
  const today = todayVn();
  const { orderOrigin, marketerId } = useOrderOrigin(team);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [pendingMonth, setPendingMonth] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  // items: mỗi dòng gồm KPI sếp đặt, KPI công ty và số đang áp dụng (revenue, closeRate). goc: bản vừa tải, để chỉ lưu ô vừa sửa.
  const [items, setItems] = useState<Record<string, TargetItem>>({});
  const [goc, setGoc] = useState<Record<string, TargetItem>>({});
  const [coLuiSep, setCoLuiSep] = useState<{ at: string; by: string } | null>(null);
  const [seen, setSeen] = useState<KpiSeen>(undefined);
  const [nhomDuAn, setNhomDuAn] = useState<Record<string, MaCoChe>>({});
  const [previous, setPrevious] = useState<Resp['previous'] | null>(null);
  const [shifts, setShifts] = useState<Record<string, Shift>>({});
  const [gocCa, setGocCa] = useState<Record<string, Shift>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState({ revenue: '', rate: '', days: '' });
  const isSale = team === 'sale';
  const ms = useMetricSettings();
  const [dirty, setDirty] = useState(false);
  // Bấm một dòng ở ô "Số người đạt" thì bảng chỉ còn những người đó (sếp, 30/12/2026).
  const [loc, setLoc] = useState<MucDat | null>(null);
  // Giao diện tối giản: phần đặt KPI nằm trong khung mở bằng nút "Đặt KPI" (anh Vũ 30/12/2026).
  const [moDat, setMoDat] = useState(false), [mucDat, setMucDat] = useState<'nguoi' | 'cong-ty' | 'team'>('nguoi');
  const dauDat = useRef<HTMLHeadingElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { void fetch(`/api/employees?team=${team}`, { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<Employee[]> : []).then(setEmployees).catch(() => undefined); }, [team]);
  const loadShifts = useCallback(async () => {
    try {
      const r = await fetch('/api/staff-settings', { cache: 'no-store' });
      const b = r.ok ? await r.json() as { items: (Shift & { userId: string })[] } : { items: [] };
      const ca = Object.fromEntries(b.items.map((i) => [i.userId, { shiftStart: i.shiftStart, shiftEnd: i.shiftEnd }]));
      setShifts(ca); setGocCa(ca);
    } catch { /* giữ ca hiện có */ }
  }, []);
  useEffect(() => { if (!readOnly) void loadShifts(); }, [loadShifts, readOnly]);
  const load = useCallback(async () => {
    setError(null); setMessage(null);
    try {
      const r = await fetch(`/api/targets?month=${month}&nhom=1`, { cache: 'no-store' });
      const body = await r.json() as Resp & { error?: string };
      if (!r.ok) throw new Error(body.error ?? 'Không tải được KPI.');
      const tai = Object.fromEntries(body.items.filter((i) => i.scope === 'employee').map((i) => [i.refId, i]));
      setItems(tai); setGoc(tai); setCoLuiSep((body as { undo?: { at: string; by: string } | null }).undo ?? null);
      setSeen((body as { seeKpiOf?: string[] | null }).seeKpiOf ?? null);
      setNhomDuAn((body as { nhom?: Record<string, MaCoChe> }).nhom ?? {});
      setPrevious(body.previous); setDirty(false); setDraft({});
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được KPI.'); }
    finally { setLoaded(true); }
  }, [month]);
  useEffect(() => { void load(); }, [load]);
  const congTy = useKpiCongTy(month, !readOnly, () => void load());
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
    setItems((s) => { const r = s[id] ?? trongDong(id); return { ...s, [id]: field === 'workingDays' ? { ...r, workingDays: value } : suaSepDat(r, field === 'revenue' ? { revenue: value ?? 0 } : { closeRate: value }) }; });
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
    setItems((s) => { const n = { ...s }; for (const e of staff) if (!s[e.id]?.khongTinh) { const r = s[e.id] ?? trongDong(e.id); n[e.id] = { ...suaSepDat(r, { ...(rev === null ? {} : { revenue: rev }), ...(rate === null ? {} : { closeRate: rate }) }), workingDays: days ?? r.workingDays ?? null }; } return n; });
    setDraft({}); setDirty(true); setMessage(`Đã điền KPI sếp đặt cho ${staff.filter((e) => !items[e.id]?.khongTinh).length} người, bấm Lưu để có hiệu lực.`);
  };
  const copyPrevious = () => {
    if (!previous?.items.length) return;
    // Chỉ chép KPI sếp đặt; KPI công ty tự theo sang tháng sau.
    const cu = new Map(previous.items.filter((i) => i.scope === 'employee').map((i) => [i.refId, phanSepDat(i)]));
    setItems((s) => ({ ...s, ...Object.fromEntries(staff.map((e) => { const c = cu.get(e.id), r = s[e.id] ?? trongDong(e.id); return [e.id, { ...suaSepDat(r, { revenue: c?.revenue ?? 0, closeRate: c?.closeRate ?? null }), closedOrders: c?.closedOrders ?? 0, workingDays: c?.workingDays ?? null }]; })) }));
    setDraft({}); setDirty(true); setMessage(`Đã sao chép từ tháng ${mmyyyy(previous.month)}, bấm Lưu để áp dụng.`);
  };
  const save = async () => {
    setSaving(true); setError(null);
    try {
      // Chỉ gửi dòng vừa sửa, kèm số đang giữ (cu) để máy chủ không ghi đè lên số người khác vừa đổi.
      const sep = (m: Record<string, TargetItem>, id: string) => phanSepDat(m[id] ?? trongDong(id));
      const so = (t: TargetItem) => JSON.stringify([t.revenue || 0, t.closeRate || 0, t.workingDays || 0, t.closedOrders || 0]);
      const doi = Object.keys(items).filter((id) => so(sep(items, id)) !== so(sep(goc, id)));
      if (doi.length) {
        const r = await fetch('/api/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, only: doi.map((id) => `employee:${id}`), items: doi.map((id) => sep(items, id)), cu: Object.fromEntries(doi.map((id) => { const c = sep(goc, id); return [`employee:${id}`, { revenue: c.revenue, closeRate: c.closeRate ?? null }]; })) }) });
        const body = await r.json() as { error?: string };
        if (!r.ok) throw new Error(body.error ?? 'Không lưu được.');
        setGoc(items);
      }
      const ca = Object.keys(shifts).filter((id) => JSON.stringify(shifts[id]) !== JSON.stringify(gocCa[id]));
      if (ca.length) {
        const rs = await fetch('/api/staff-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: ca.map((id) => ({ userId: id, ...shifts[id] })) }) });
        if (!rs.ok) throw new Error(((await rs.json().catch(() => ({}))) as { error?: string }).error ?? 'Không lưu được ca làm việc.');
        setGocCa(shifts);
      }
      setDirty(false); setMessage(null); toast(`Đã lưu KPI ${label} tháng ${mmyyyy(month)}`);
      await load(); void congTy.tai();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.'); }
    finally { setSaving(false); }
  };
  const hoanTacSep = async () => {
    setSaving(true); setError(null);
    try {
      const r = await fetch('/api/targets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, action: 'undo' }) });
      const b = await r.json() as { error?: string; count?: number; skipped?: string[] };
      if (!r.ok) throw new Error(b.error ?? 'Không hoàn tác được.');
      toast(`Đã hoàn tác ${b.count ?? 0} dòng KPI${b.skipped?.length ? `, giữ nguyên ${b.skipped.length} dòng đã có người đổi sau đó` : ''}`);
      await load(); void congTy.tai();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không hoàn tác được.'); } finally { setSaving(false); }
  };
  const discard = () => { void load(); void loadShifts(); setBulk({ revenue: '', rate: '', days: '' }); };
  // Đổi tháng khi còn thay đổi chưa lưu → hỏi trước (hộp thoại), không âm thầm xoá.
  const requestMonth = (v: string) => { if (!v || v === month) return; if (dirty) setPendingMonth(v); else setMonth(v); };

  const dim = daysInMonth(month);
  const sepCua = (id: string) => items[id] && phanSepDat(items[id]);
  const done = (id: string) => report?.current.byEmployee.find((r) => r.sellerId === id);
  const todayNet = (id: string) => (report?.current.byEmployeeDay ?? []).filter((d) => d.sellerId === id && d.day === today).reduce((a, d) => a + d.closedNet, 0);
  // Mục tiêu đã chia theo POS khi chọn ít hơn mọi POS (anh Vũ 12/11/2026, câu 2 chọn A); ô nhập vẫn là mục tiêu gốc.
  const goalOf = (id: string) => share.scale(items[id]?.revenue ?? 0, [id]);
  const withGoal = staff.filter((e) => items[e.id]?.revenue);
  const isCurrent = month === today.slice(0, 7);
  // So tiến độ: KPI ngày × số ngày tính cả hôm nay (anh Vũ 07/12/2026 thay quyết định 12/11 "tới hết hôm qua"), đã đạt tính tới lúc này.
  const daysElapsed = paceDays(month, today, dim);
  // Đếm theo KPI đã lưu (goc): đang gõ dở thì số đếm và bảng đang lọc không nhảy.
  const dem = report ? demDat({ ids: staff.map((e) => e.id), dong: (id) => goc[id], daDat: (id) => done(id)?.closedNet ?? 0, xem: (id) => seesKpi(seen, id), soNgay: Math.min(daysElapsed, dim), ngayThang: dim, chia: (g, id) => share.scale(g, [id]) }) : null;
  const hien = loc && dem ? staff.filter((e) => dem[loc].dat.includes(e.id)) : staff;
  // Cột Cần/ngày (anh Vũ 27/11/2026): phép tính ở lib/kpi/kpi-need.ts; bấm / rê vào số ra chi tiết.
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const needCell = (name: string, goal: number | null, net: number) => {
    if (!report) return <span className="text-xs text-ink-4">—</span>;
    const n = kpiNeedPerDay(goal, net, month, today);
    if (n.state === 'reached') return <span className="text-xs font-semibold text-good">Đạt</span>;
    if (n.state !== 'need') return <span className="text-xs text-ink-4">—</span>;
    return (
      <Tooltip content={<><b>Cần/ngày · {name}</b><span className="r"><span>KPI doanh thu</span><span className="num">{money(n.goal)}</span></span><span className="r"><span>Đã đạt</span><span className="num">{money(n.done)}</span></span><span className="r"><span>Còn thiếu</span><span className="num">{money(n.remaining)}</span></span><span className="r"><span>Ngày còn lại ({dm(n.from)}–{dm(n.to)})</span><span className="num">{n.daysLeft}</span></span><span className="r"><span>{short(n.remaining)} ÷ {n.daysLeft}</span><span className="num">{money(n.perDay)}/ngày</span></span></>}>
        <button type="button" className="num cursor-help text-xs font-semibold">{short(n.perDay)}{TOI_GIAN ? '' : ' ₫'}</button>
      </Tooltip>
    );
  };
  const needTotalCell = () => {
    if (!report || duoi.hiddenKpi) return <span className="text-xs text-ink-4">—</span>;
    const t = kpiNeedTotal(hien.map((e) => ({ goal: seesKpi(seen, e.id) ? goalOf(e.id) : null, done: done(e.id)?.closedNet ?? 0 })), month, today);
    if (t.perDay === null) return <span className="text-xs text-ink-4">—</span>;
    if (!t.people) return <span className="text-xs font-semibold text-good">Đạt</span>;
    return (
      <Tooltip content={<><b>Cần/ngày · cả bộ phận</b><span className="r"><span>Còn thiếu ({t.people} người chưa đạt)</span><span className="num">{money(t.remaining)}</span></span><span className="r"><span>Ngày còn lại ({dm(t.from)}–{dm(t.to)})</span><span className="num">{t.daysLeft}</span></span><span className="r"><span>{short(t.remaining)} ÷ {t.daysLeft}</span><span className="num">{money(t.perDay)}/ngày</span></span></>}>
        <button type="button" className="num cursor-help text-xs font-semibold">{short(t.perDay)} ₫</button>
      </Tooltip>
    );
  };
  const paceOf = (id: string) => { const t = items[id]; return t ? kpiPace({ goal: goalOf(id), workingDays: t.workingDays ?? null, daysInMonth: dim, daysElapsed, monthNet: done(id)?.closedNet ?? 0, todayNet: todayNet(id) }) : null; };
  // Cộng một nhóm người: ô số ở trên cộng cả bộ phận, dòng Tổng cộng đúng những người đang hiện trong bảng.
  const cong = (ds: Employee[]) => {
    const tong = (f: (id: string) => number) => ds.reduce((a, e) => a + f(e.id), 0);
    // Thiếu quyền xem KPI một số người (plan sửa web 1.3): tổng KPI hiện "–", không cộng thiếu.
    const hiddenKpi = ds.filter((e) => !seesKpi(seen, e.id)).length;
    return { hiddenKpi, totalGoal: hiddenKpi ? 0 : tong(goalOf), totalDone: tong((id) => done(id)?.closedNet ?? 0),
      // KPI thực tế cả bảng (16/12/2026): cộng KPI thực tế từng người.
      totalActual: tong((id) => kpiActual(goalOf(id), month, today, dim) ?? 0),
      totalDaily: tong((id) => goalOf(id) / dim), totalTodayNet: tong(todayNet), totalPaceDiff: tong((id) => paceOf(id)?.paceDiff ?? 0) };
  };
  const { hiddenKpi, totalGoal, totalDone } = cong(staff);
  const duoi = cong(hien);
  const diffTone = (v: number) => v >= 0 ? 'text-good' : 'text-bad';
  const monthLabel = mmyyyy(month);

  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});
  const rateInput = (id: string, name: string) => {
    const shown = rateDraft[id] ?? (sepCua(id)?.closeRate ? String(sepCua(id)!.closeRate).replace('.', ',') : '');
    return <span className="inline-flex items-center gap-1"><Input inputMode="decimal" className={`${NUM_INPUT} w-16`} placeholder={items[id]?.congTyChot ? String(items[id].congTyChot).replace('.', ',') : '0'} value={shown} aria-label={`KPI tỉ lệ chốt ${name}`}
      onChange={(e) => setRateDraft((d) => ({ ...d, [id]: e.target.value }))}
      onBlur={(e) => { set(id, 'closeRate', parseRate(e.target.value)); setRateDraft((d) => { const n = { ...d }; delete n[id]; return n; }); }} /><span className="text-xs text-ink-3">%</span></span>;
  };
  // Tỉ lệ chốt cả đội (Sale): cộng tử số / mẫu số của mọi người đang hiện, cùng cách tính với Tổng quan Sale.
  const teamRate = !isSale || !report ? null : closeRateOfMany(hien.map((e) => done(e.id)).filter((r): r is NonNullable<typeof r> => !!r), ms.rateBase);
  const goalRates = hien.map((e) => items[e.id]?.closeRate).filter((v): v is number => !!v);
  const avgGoalRate = goalRates.length ? goalRates.reduce((a, v) => a + v, 0) / goalRates.length : null;

  // "Đang tính theo": KPI nào đang dùng cho người này ở mọi trang (Tổng quan, lương cơ bản theo KPI, cảnh báo, ảnh báo cáo, app).
  const dangTheo = (id: string) => { const t = items[id]; return t?.khongTinh ? 'Không tính KPI' : !t?.revenue ? 'Chưa có KPI' : t.nguon === 'cong-ty' ? 'KPI công ty' : 'KPI sếp đặt'; };
  const tatKpi = (id: string, name: string) => { const co = !items[id]?.khongTinh; void congTy.gui({ sua: { khong: { [id]: co } } }, co ? `${name}: không tính KPI tháng ${mmyyyy(month)}` : `${name}: tính KPI trở lại`); };

  const moneyInput = (id: string, name: string) => {
    const shown = draft[id] ?? (sepCua(id)?.revenue ? vi.format(sepCua(id)!.revenue) : '');
    return <Input inputMode="numeric" className={`${NUM_INPUT} w-[7.5rem] px-2`} placeholder={items[id]?.congTy ? 'Theo công ty' : '0'} value={shown} aria-label={`KPI sếp đặt ${name}`}
      onChange={(e) => setDraft((d) => ({ ...d, [id]: moneyChange(e) }))}
      onBlur={(e) => { set(id, 'revenue', parseMoney(e.target.value)); setDraft((d) => { const n = { ...d }; delete n[id]; return n; }); }} />;
  };

  const nutDat = <>
          <Tooltip content={previous?.items.length ? `Chép KPI của tháng ${mmyyyy(previous.month)} sang tháng này` : 'Tháng trước chưa có KPI'}>
            <span className="inline-flex" tabIndex={previous?.items.length ? -1 : 0}><Button variant="outline" size="sm" onClick={copyPrevious} disabled={!previous?.items.length}><Copy size={14} />Sao chép tháng trước</Button></span>
          </Tooltip>
          {coLuiSep && !dirty && <Tooltip content={`Trả KPI sếp đặt của lần lưu lúc ${new Date(coLuiSep.at).toLocaleString('vi-VN')} (${coLuiSep.by}) về như trước`}><Button variant="outline" size="sm" onClick={() => void hoanTacSep()} disabled={saving}><Undo2 size={14} />Hoàn tác lần lưu trước</Button></Tooltip>}
          {dirty && <Button variant="ghost" size="sm" onClick={discard} disabled={saving}><RotateCcw size={14} />Hủy thay đổi</Button>}
          <Button size="sm" onClick={save} disabled={!dirty || saving}>{saving ? <RotateCw size={14} className="animate-spin" /> : <Save size={14} />}{saving ? 'Đang lưu…' : 'Lưu KPI'}</Button>
  </>;
  const bangDat = (
      <ChartCard icon={Target} title={`KPI theo đầu người · ${monthLabel}`} subtitle={readOnly ? `Doanh thu đơn chốt (đơn đã xác nhận, như Pancake) của từng người trong team bạn · KPI do chủ hệ thống đặt` : `Doanh thu đơn chốt (đơn đã xác nhận, như Pancake) của từng nhân viên ${label} · nhập số thường (3000000) hoặc 3tr, 1.5 tỷ`} loading={!loaded}
        action={loc && !TOI_GIAN ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setLoc(null)}>{TEN_MUC_DAT[loc]} · {vi.format(hien.length)} người<X size={13} aria-label="Bỏ lọc" /></Button> : readOnly ? undefined : <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-2 py-1.5">
          <Wand2 size={14} className="text-primary" aria-hidden="true" /><span className="text-xs font-medium text-ink-2">KPI sếp đặt cho tất cả:</span>
          <Input id={`${team}-bulk-revenue`} inputMode="numeric" className={`${NUM_INPUT} tap h-7 w-24 text-xs`} placeholder="Doanh thu" aria-label="KPI doanh thu áp cho tất cả" value={bulk.revenue} onChange={(e) => setBulk((b) => ({ ...b, revenue: moneyChange(e) }))} />
          {isSale && <Input id={`${team}-bulk-rate`} inputMode="decimal" className={`${NUM_INPUT} tap h-7 w-24 text-xs`} placeholder="Tỉ lệ chốt %" aria-label="KPI tỉ lệ chốt áp cho tất cả" value={bulk.rate} onChange={(e) => setBulk((b) => ({ ...b, rate: e.target.value }))} />}
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={applyBulk} disabled={!bulk.revenue && !bulk.rate && !bulk.days}>Áp dụng</Button>
        </div>}>
        {!loaded ? <SkeletonTable rows={6} cols={isSale ? 10 : 9} /> : (
          <TableWrap maxHeight={TOI_GIAN ? '56vh' : '36rem'} sticky minWidth={TOI_GIAN ? 720 : isSale ? 1240 : 1120}>
            <table className="tbl sticky-first">
              <thead><tr>
                <Th>Nhân viên</Th><Th className="n"><span className="inline-flex items-center gap-0.5">KPI công ty<InfoTip text="Số đặt chung cho nhóm của người này (bộ phận và dự án chính), chưa đặt thì hiện —." /></span></Th><Th className="n">KPI sếp đặt</Th>{isSale && <Th className="n"><span className="inline-flex items-center gap-0.5">KPI tỉ lệ chốt<InfoTip text="Mục tiêu tỉ lệ chốt của tháng (%). Tỉ lệ thật tính theo Cách tính đang chọn (đơn lên hoặc data được chia)." /></span></Th>}
                
                <Th><span className="inline-flex items-center gap-0.5">Đang tính theo<InfoTip text="Có KPI sếp đặt thì tính theo số đó. Để trống thì theo KPI công ty. KPI thực tế, % tháng, KPI ngày, So tiến độ, Cần/ngày đều tính theo số này." /></span></Th>
                {isSale && !readOnly && <Th><span className="inline-flex items-center gap-0.5">Ca (giờ)<InfoTip text="Ca làm việc: giờ bắt đầu – giờ kết thúc (0–24). Dùng ở Trong ngày · chốt nóng, chế độ Ca cá nhân." /></span></Th>}
                {!TOI_GIAN && <><Th className="n"><span className="inline-flex items-center gap-0.5">KPI thực tế<InfoTip text="Phần KPI tháng phải có đến hôm nay: KPI tháng × số ngày đã qua (tính cả hôm nay) ÷ số ngày của tháng." /></span></Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">Đã đạt<InfoTip text="Doanh thu đơn chốt trong tháng. Chữ xanh: đã đủ KPI công ty." /></span></Th><Th>% tháng</Th><Th className="n">KPI ngày</Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">Hôm nay<InfoTip text="Doanh thu chốt hôm nay trừ KPI ngày: +3tr là vượt 3 triệu, −2tr là còn thiếu 2 triệu. Trang tự tải lại mỗi giờ." /></span></Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">So tiến độ<InfoTip text="Đã đạt trong tháng trừ phần KPI phải có đến hôm nay (KPI ngày × số ngày tính cả hôm nay)." /></span></Th>
                {!isSale && <Th className="n"><span className="inline-flex items-center gap-0.5">Cần/ngày<InfoTip text="KPI doanh thu còn thiếu chia cho số ngày còn lại của tháng, tính cả hôm nay. Đạt = đã đủ KPI. Bấm vào số để xem phép tính." /></span></Th>}</>}
              </tr></thead>
              <tbody>
                {(TOI_GIAN ? staff : hien).map((e) => {
                  const t = items[e.id]; const d = done(e.id); const net = d?.closedNet ?? 0;
                  const days = dim; const g = goalOf(e.id); const daily = g ? g / days : 0;
                  const p = g ? net / g * 100 : null; const tn = todayNet(e.id); const dp = daily ? tn / daily * 100 : null;
                  return (
                    <tr key={e.id}>
                      <td className="font-medium">{e.name}{!e.active && <span className="ml-1.5 rounded-[4px] bg-t-gray-bg px-1 py-px text-[11px] font-semibold text-t-gray">nghỉ</span>}</td>
                      <td className="n">{!seesKpi(seen, e.id) ? <span className="text-xs text-ink-4">–</span> : t?.congTy ? <><span className="num">{money(t.congTy)}</span>{t.nhomKpi && <span className="block text-[11px] text-ink-3">{TEN_DU_AN[DU_AN_CO_CHE[t.nhomKpi]]}{isSale && t.congTyChot ? ` · chốt ${pct(t.congTyChot, 1)}` : ''}</span>}</> : <span className="text-xs text-ink-4">—</span>}</td>
                      <td className="n">{seesKpi(seen, e.id) ? (readOnly ? <span className="num">{sepCua(e.id)?.revenue ? money(sepCua(e.id)!.revenue) : '—'}</span> : moneyInput(e.id, e.name)) : <span className="text-xs text-ink-4" title="Không có quyền xem KPI người này">–</span>}</td>
                      {isSale && <td className="n">{seesKpi(seen, e.id) ? (readOnly ? <span className="num">{t?.closeRate ? pct(t.closeRate, 1) : '—'}</span> : rateInput(e.id, e.name)) : <span className="text-xs text-ink-4">–</span>}</td>}
                      
                      <td className="text-xs">{seesKpi(seen, e.id) ? <span className={t?.nguon === 'cong-ty' ? 'font-semibold text-primary' : t?.khongTinh || !t?.revenue ? 'text-ink-3' : 'font-semibold text-ink'}>{dangTheo(e.id)}</span> : '–'}
                        {!readOnly && <button type="button" className="link mt-0.5 block text-[11px]" disabled={dirty || congTy.dangLuu || !congTy.data} title={dirty ? 'Lưu hoặc hủy phần đang sửa trước' : undefined} onClick={() => tatKpi(e.id, e.name)}>{t?.khongTinh ? 'Tính KPI lại' : 'Không tính KPI'}</button>}</td>
                      {isSale && !readOnly && <td><span className="inline-flex items-center gap-1"><Input type="number" min={0} max={23} className={`${NUM_INPUT} w-14`} placeholder="8" aria-label={`Giờ bắt đầu ca ${e.name}`} value={shifts[e.id]?.shiftStart ?? ''} onChange={(ev) => setShift(e.id, 'shiftStart', ev.target.value)} /><span className="text-xs text-ink-3">–</span><Input type="number" min={1} max={24} className={`${NUM_INPUT} w-14`} placeholder="17" aria-label={`Giờ kết thúc ca ${e.name}`} value={shifts[e.id]?.shiftEnd ?? ''} onChange={(ev) => setShift(e.id, 'shiftEnd', ev.target.value)} /></span></td>}
                      {!TOI_GIAN && <><td className="n">{(() => { const a = seesKpi(seen, e.id) ? kpiActual(g, month, today, dim) : null; return a === null ? <span className="text-xs text-ink-4">—</span> : (
                        <Tooltip content={<><b>KPI thực tế · {e.name}</b><span className="r"><span>KPI tháng</span><span className="num">{money(g)}</span></span><span className="how block">= {short(g)} × {Math.min(daysElapsed, days)} ÷ {days} ngày (tính cả hôm nay)</span></>}>
                          <span className="num cursor-help">{money(a)}</span>
                        </Tooltip>
                      ); })()}</td>
                      <td className="n">{report ? <span className={duCongTy(goc[e.id], net, (v) => share.scale(v, [e.id])) && seesKpi(seen, e.id) ? 'font-semibold text-good' : undefined}>{money(net)}</span> : '—'}{d ? <span className="ml-1 text-[11px] font-normal text-ink-3">{vi.format(d.closedOrders)} đơn</span> : null}{isSale && d ? (() => { const r = closeRateOf(d, ms.rateBase); return <span className={`block text-[11px] font-semibold ${rateTone(r, t?.closeRate)}`}>chốt {r === null ? '—' : pct(r, 1)}{t?.closeRate ? <span className="font-normal text-ink-3"> / {pct(t.closeRate, 1)}</span> : null}</span>; })() : null}</td>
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
                      {!isSale && <td className="n">{needCell(e.name, seesKpi(seen, e.id) ? g : null, net)}</td>}</>}
                    </tr>
                  );
                })}
                {!TOI_GIAN && !!staff.length && !hien.length && <tr><td colSpan={13} className="py-6 text-center text-xs text-ink-3">Chưa có ai.</td></tr>}
                {!staff.length && <tr><td colSpan={13} className="py-6 text-center text-xs text-ink-3">Chưa có nhân viên {label} (danh sách lấy từ bộ phận trên Pancake sau khi đồng bộ).</td></tr>}
              </tbody>
              {hien.length > 0 && !TOI_GIAN && <tfoot><tr>
                <td className="bg-surface-2">Tổng · <span className="num">{vi.format(hien.length)}</span> người</td><td className="n text-xs font-normal text-ink-3" colSpan={2}>KPI đang áp dụng<b className="num block text-[13px] text-ink">{duoi.hiddenKpi ? '–' : money(duoi.totalGoal)}</b></td>{isSale && <td className="n text-xs">{teamRate === null ? '—' : <span className={`font-semibold ${rateTone(teamRate, avgGoalRate)}`}>{pct(teamRate, 1)}</span>}{avgGoalRate ? <span className="block font-normal text-ink-3">KPI TB {pct(avgGoalRate, 1)}</span> : null}</td>}<td className="n">—</td>{isSale && !readOnly && <td />}
                <td className="n">{duoi.hiddenKpi || !duoi.totalGoal ? '–' : money(duoi.totalActual)}</td>
                <td className="n">{report ? money(duoi.totalDone) : '—'}</td><td className="num text-xs">{duoi.totalGoal ? pct(duoi.totalDone / duoi.totalGoal * 100, 0) : '—'}</td><td className="n text-xs">{duoi.totalGoal ? `${short(duoi.totalDaily)} ₫` : '—'}</td><td className={`n text-xs font-semibold ${diffTone(duoi.totalTodayNet - duoi.totalDaily)}`}>{isCurrent && duoi.totalGoal ? <>{signedShort(duoi.totalTodayNet - duoi.totalDaily)} <span className="font-normal text-ink-3">{pct(duoi.totalTodayNet / duoi.totalDaily * 100, 0)}</span></> : '—'}</td>
                <td className={`n text-xs font-semibold ${diffTone(duoi.totalPaceDiff)}`}>{report && duoi.totalGoal ? signedShort(duoi.totalPaceDiff) : '—'}</td>
                {!isSale && <td className="n">{needTotalCell()}</td>}
              </tr></tfoot>}
            </table>
          </TableWrap>
        )}
        {!TOI_GIAN && <ChuThich rieng className="mt-3 text-[11.5px] leading-relaxed text-ink-3">{isCurrent && <span suppressHydrationWarning>Số tải lúc {refreshedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, tự tải lại mỗi giờ. </span>}Mỗi người tính theo KPI sếp đặt; để trống thì theo KPI công ty của nhóm. Chọn POS thì bảng chỉ còn người có tài khoản trên POS đó; Đã đạt vẫn cộng mọi POS của người đó. Đã đạt = doanh thu đơn chốt của nhân viên trong tháng (đơn đã xác nhận, không tính hủy). KPI thực tế = KPI tháng × số ngày đã qua (tính cả hôm nay) ÷ số ngày của tháng, là phần KPI phải có đến hôm nay; So tiến độ = Đã đạt − KPI thực tế.{isSale ? ' Tỉ lệ chốt tính theo Cách tính đang chọn; dòng Tổng là tỉ lệ cả đội so với KPI trung bình.' : ''} Hôm nay = doanh thu chốt hôm nay ÷ KPI ngày; ngày 300% hay 0% đều bình thường, chấm theo % tháng.{isSale && !readOnly ? ' Ca làm việc dùng ở Trong ngày · chốt nóng (chọn "Ca cá nhân").' : ''}{readOnly ? ' Trang chỉ xem: chỉ có người trong team bạn cầm; KPI do chủ hệ thống đặt.' : ''}{isSale ? '' : ' Cần/ngày = KPI còn thiếu ÷ số ngày còn lại của tháng (tính cả hôm nay); dòng Tổng cộng phần thiếu của những người chưa đạt.'}</ChuThich>}
      </ChartCard>
  );
  const hoiThang = (
      <AlertDialog open={pendingMonth !== null} onOpenChange={(o) => { if (!o) setPendingMonth(null); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Bỏ thay đổi chưa lưu?</AlertDialogTitle>
            <AlertDialogDescription>Bạn đang sửa KPI tháng {monthLabel} nhưng chưa bấm Lưu. Đổi sang tháng {pendingMonth ? mmyyyy(pendingMonth) : ''} sẽ mất các thay đổi này.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Ở lại</AlertDialogCancel>
            <AlertDialogAction variant="danger" onClick={() => { if (pendingMonth) setMonth(pendingMonth); setPendingMonth(null); }}>Bỏ và đổi tháng</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  );

  if (TOI_GIAN) {
    const ngayDay = Array.from({ length: futureMonth ? 0 : Math.min(daysElapsed, dim) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
    const trong = new Set(staff.map((e) => e.id)), theoNgay = new Map<string, number>();
    for (const d of report?.current.byEmployeeDay ?? []) if (trong.has(d.sellerId)) theoNgay.set(d.day, (theoNgay.get(d.day) ?? 0) + d.closedNet);
    const ca = cong(staff), coKpi = !hiddenKpi && totalGoal > 0, tenCsk = (n: string) => <span title={n}>{tenGon(n)}</span>;
    const canCa = kpiNeedTotal(staff.map((e) => ({ goal: seesKpi(seen, e.id) ? goalOf(e.id) : null, done: done(e.id)?.closedNet ?? 0 })), month, today);
    // Chia khối theo dự án chính, trong khối Đã đạt cao xuống thấp (sếp, 01/01/2027).
    const net = (id: string) => done(id)?.closedNet ?? 0, khoi = [...DU_AN.map((d) => ({ ma: d as string, ten: TEN_DU_AN[d] })), { ma: '', ten: 'Chưa xếp' }]
      .map((k) => ({ ...k, ds: hien.filter((e) => (nhomDuAn[e.id] ? DU_AN_CO_CHE[nhomDuAn[e.id]] : '') === k.ma).sort((a, b) => net(b.id) - net(a.id) || a.name.localeCompare(b.name, 'vi')) })).filter((k) => k.ds.length);
    const ctCua = (id: string) => { const t = items[id]; return t?.congTy && !t.khongTinh && seesKpi(seen, id) ? share.scale(t.congTy, [id]) : 0; };
    const sdCua = (id: string) => { const v = sepCua(id)?.revenue; return v && !items[id]?.khongTinh && seesKpi(seen, id) ? share.scale(v, [id]) : 0; };
    const phanTram = (dat: number, kpi: number) => !kpi || !report ? <span className="text-ink-4">—</span> : <span className="tg-kpi-t"><span className="tg-thanh dam"><i style={{ width: `${Math.min(100, dat / kpi * 100)}%` }} /></span><b className={`num ${dat >= kpi ? 'text-good' : ''}`}>{pct(dat / kpi * 100, 0)}</b></span>;
    // Dòng cộng: phần trăm chỉ lấy doanh thu của người có KPI đó, để người chưa đặt KPI không làm phần trăm cao lên.
    const dongCong = (ten: string, ds: Employee[], cuoi = false) => {
      const c = (f: (id: string) => number, loc: (id: string) => boolean = () => true) => ds.reduce((a, e) => a + (loc(e.id) ? f(e.id) : 0), 0), ct = c(ctCua), sd = c(sdCua);
      const an = ds.some((e) => !seesKpi(seen, e.id)), can = kpiNeedTotal(ds.map((e) => ({ goal: seesKpi(seen, e.id) ? goalOf(e.id) : null, done: net(e.id) })), month, today);
      return <tr key={`cong-${ten}`} className={cuoi ? 'tg-kpi-tong' : 'tg-kpi-khoi'}><td><b>{ten}</b><small className="tg-nho-xam num">{vi.format(ds.length)} người</small></td>
        <td className="n">{an ? '–' : ct ? short(ct) : '—'}</td><td className="n">{an ? '–' : sd ? short(sd) : '—'}</td><td className="n">{report ? short(c(net)) : '—'}</td>
        <td>{an ? '–' : phanTram(c(net, (id) => ctCua(id) > 0), ct)}</td><td>{an ? '–' : phanTram(c(net, (id) => sdCua(id) > 0), sd)}</td>
        <td className="n">{isCurrent && report ? short(c(todayNet)) : '—'}</td><td className="n">{!report || an || can.perDay === null || !(ct || sd) ? '—' : can.people ? short(can.perDay) : 'Đạt'}</td></tr>;
    };
    const mkt = [...new Map((report?.origins ?? []).filter((m) => m.marketerId).map((m) => [m.marketerId, m])).values()];
    const nguon: { value: string; label: string }[] = [...Object.entries(ORDER_ORIGINS).map(([value, label]) => ({ value, label })), ...mkt.map((m) => ({ value: `mkt:${m.marketerId}`, label: m.marketerName }))];
    return (
      <div className="tg-kpi">
        {team === 'cskh' && <CskhFocusBar />}
        <PosChips posIds={posIds} onChange={setPosIds} />
        {readOnly && <VaoKhe ten="cau">Team của bạn</VaoKhe>}
        <VaoKhe ten="hanh-dong">
          <ChonThang id={`${team}-kpi-month`} nhan="Tháng KPI" value={month} onChange={requestMonth} />
        </VaoKhe>
        <VaoKhe ten="cuoi">
          {team === 'cskh' && <NutChon icon={Split} ten="Nguồn đơn CSKH" value={marketerId ? `mkt:${marketerId}` : orderOrigin} macDinh="all" i="Theo cột Marketer trên đơn Pancake: trống là tự ups, có người phụ trách là từ Marketing." options={nguon}
            onChange={(v) => v.startsWith('mkt:') ? setOrderOrigin('mkt', v.slice(4)) : setOrderOrigin(v as typeof orderOrigin)} />}
          {!futureMonth && <StaleChip stale={progress.stale} at={progress.at} loading={progress.loading} error={report ? progress.error : null} onRetry={progress.reload} />}</VaoKhe>
        {error && !moDat && <ErrorBox error={error} onRetry={() => void load()} />}
        <div className="tg-luoi tg-hs-luoi"><div className="tg-hang1">
          <TheLon icon={Wallet} ten="Đã đạt" so={report ? short(totalDone) : '…'} kem={report && coKpi ? `${pct(totalDone / totalGoal * 100, 0)} KPI` : undefined}
            i={`Doanh thu đơn chốt (đơn đã xác nhận, sau giảm giá) của ${readOnly ? 'team bạn' : `nhân viên ${label}`} từ đầu tháng ${monthLabel}. Đường nét đứt là KPI cả tháng.${share.note ? ` Dùng ${share.note}.` : ''}`}>
            {ngayDay.length > 0 && report && <CongDon day={ngayDay.map((d) => theoNgay.get(d) ?? 0)} soNgay={dim} dau={dm(ngayDay[0])} cuoi={dm(lastDay(month))} muc={coKpi ? { chu: 'KPI', so: totalGoal } : null} />}
          </TheLon>
          <ONho icon={ICON.kpi} ten="KPI tháng" so={hiddenKpi ? '–' : short(totalGoal)} phu={hiddenKpi ? `Ẩn KPI ${hiddenKpi} người` : withGoal.length ? `${short(totalGoal / withGoal.length)} một người` : 'Chưa đặt'} />
          <ONho icon={Target} ten="Hôm nay" so={isCurrent && report ? short(ca.totalTodayNet) : '—'} phu={isCurrent && coKpi ? `${pct(ca.totalTodayNet / ca.totalDaily * 100, 0)} KPI ngày` : undefined} goi={isCurrent && coKpi ? <><b>KPI ngày {money(ca.totalDaily)}</b><span className="how block">KPI tháng chia {dim} ngày.</span></> : undefined} />
          <ONho icon={Gauge} ten="So tiến độ" so={report && coKpi ? signedShort(ca.totalPaceDiff) : '—'} lop={report && coKpi ? diffTone(ca.totalPaceDiff) : ''} phu={coKpi ? `ngày ${Math.min(daysElapsed, dim)}/${dim}` : undefined} goi={coKpi ? <><b>Phải có đến hôm nay {money(ca.totalActual)}</b><span className="how block">Đã đạt trừ phần này.</span></> : undefined} />
          {isSale ? <ONho icon={Percent} ten="Tỷ lệ chốt" so={teamRate === null ? '—' : pct(teamRate, 1)} lop={rateTone(teamRate, avgGoalRate)} phu={avgGoalRate ? `KPI ${pct(avgGoalRate, 1)}` : undefined} goi="Cả đội, theo Cách tính đang chọn." />
            : <ONho icon={CalendarClock} ten="Cần mỗi ngày" so={!report || hiddenKpi || canCa.perDay === null ? '—' : canCa.people ? short(canCa.perDay) : 'Đạt'} phu={report && canCa.people ? `${canCa.people} người chưa đạt` : undefined} goi={report && canCa.perDay !== null ? <><b>Còn thiếu {money(canCa.remaining)}</b><span className="how block">Chia {canCa.daysLeft} ngày còn lại, tính cả hôm nay.</span></> : undefined} />}
          <section className="tg-the tg-viec tg-dat" aria-label="Người đạt" data-metric="kpi-so-nguoi-dat">
            <h2>Người đạt<InfoTip text={`Đủ KPI công ty: đã đạt từ KPI công ty cả tháng. Đúng tiến độ: đã đạt từ ${Math.min(daysElapsed, dim)}/${dim} KPI tháng, tính cả hôm nay. Số sau dấu / là số người có KPI đó. Bấm một dòng để bảng chỉ còn những người đó.`} /></h2>
            {MUC_DAT.map((m) => { const n = dem?.[m]; return <button key={m} type="button" aria-pressed={loc === m} disabled={!n?.co.length} onClick={() => setLoc(loc === m ? null : m)}>
              <span>{TEN_MUC_DAT[m]}</span><b className="num">{n?.co.length ? <>{vi.format(n.dat.length)}<i>/{vi.format(n.co.length)}</i></> : '—'}</b><span className="tg-thanh dam"><i style={{ width: `${n?.co.length ? n.dat.length / n.co.length * 100 : 0}%` }} /></span></button>; })}
          </section>
        </div></div>
        <TheTab cuoi={loc || !readOnly ? <span className="ml-auto flex items-center gap-2">
          {loc && <button type="button" className="btn sm" onClick={() => setLoc(null)}>{TEN_MUC_DAT[loc]}<X size={13} aria-label="Bỏ lọc" /></button>}
          {!readOnly && <Button size="sm" onClick={() => setMoDat(true)}><SlidersHorizontal size={14} />{dirty ? 'Đặt KPI (chưa lưu)' : 'Đặt KPI'}</Button>}</span> : undefined} tabs={[
          { id: 'nguoi', ten: 'Từng người', so: hien.length, noi: !loaded ? <SkeletonTable rows={6} cols={7} /> : (
            <TableWrap minWidth={860}><table className="tbl">
              <thead><tr><Th>Nhân viên</Th><Th className="n"><span className="inline-flex items-center gap-0.5">KPI công ty<InfoTip text="Mốc nhận đủ 100% lương cơ bản của người đó ở trang Lương. Chưa có mốc thì lấy số ở Đặt KPI, Công ty." /></span></Th><Th className="n">Sếp đặt</Th><Th className="n">Đã đạt</Th><Th>% công ty</Th><Th>% sếp đặt</Th><Th className="n">Hôm nay</Th>
                <Th className="n"><span className="inline-flex items-center gap-0.5">Cần mỗi ngày<InfoTip text="Phần còn thiếu chia số ngày còn lại, tính cả hôm nay. Theo KPI sếp đặt, chưa có thì theo KPI công ty." /></span></Th></tr></thead>
              <tbody>{khoi.map((k) => [dongCong(k.ten, k.ds), ...k.ds.map((e) => {
                const t = items[e.id], thay = seesKpi(seen, e.id), d = done(e.id), n = net(e.id), ct = ctCua(e.id), sd = sdCua(e.id), tn = todayNet(e.id), rate = isSale && d ? closeRateOf(d, ms.rateBase) : null;
                return <tr key={e.id}>
                  <td className="font-medium">{tenCsk(e.name)}{!e.active && <span className="tg-nho-xam">nghỉ</span>}{t?.khongTinh && <span className="tg-nho-xam">không tính KPI</span>}</td>
                  <td className="n">{!thay ? '–' : ct ? <span className="num" title={`${money(ct)}${t?.tuLuong ? ', mốc đủ lương cơ bản' : ''}`}>{short(ct)}</span> : <span className="text-ink-4">—</span>}</td>
                  <td className="n">{!thay ? '–' : sd ? <span className="num" title={money(sd)}>{short(sd)}</span> : <span className="text-ink-4">—</span>}</td>
                  <td className="n">{report ? <><b className="num" title={money(n)}>{short(n)}</b><small className="tg-nho-xam num">{vi.format(d?.closedOrders ?? 0)} đơn{rate !== null && <> · chốt <span className={rateTone(rate, thay ? t?.closeRate : null)}>{pct(rate, 0)}</span></>}</small></> : '—'}</td>
                  <td>{phanTram(n, ct)}</td><td>{phanTram(n, sd)}</td>
                  <td className="n">{isCurrent && report ? <span className="num" title={money(tn)}>{tn ? short(tn) : '0'}</span> : '—'}</td>
                  <td className="n">{needCell(e.name, thay ? goalOf(e.id) : null, n)}</td>
                </tr>; })])}
                {khoi.length > 1 && dongCong('Tổng', hien, true)}
                {!hien.length && <tr><td colSpan={8} className="py-6 text-center text-ink-3">Chưa có ai.</td></tr>}</tbody>
            </table></TableWrap>) },
          { id: 'team', ten: 'Theo team', noi: <div className="tg-bo-ten"><TeamKpiPanel team={team} readOnly thang={month} /></div> },
        ]} />
        {!readOnly && <Sheet open={moDat} onOpenChange={setMoDat}>
          <SheetContent initialFocus={dauDat} className="tg-dat-kpi sm:max-w-[1180px]">
            <SheetHeader><SheetTitle ref={dauDat} tabIndex={-1} className="flex items-center gap-1 outline-none">Đặt KPI {label}<InfoTip text="Mỗi người tính theo KPI sếp đặt; để trống thì theo KPI công ty của nhóm. Chọn POS thì bảng chỉ còn người có tài khoản trên POS đó." /></SheetTitle><SheetDescription>Tháng {monthLabel}</SheetDescription></SheetHeader>
            <div className="tg-dat-dau"><span className="tg-cong-tac">{([['nguoi', 'Từng người'], ['cong-ty', 'Công ty'], ['team', 'Team']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={mucDat === k} onClick={() => setMucDat(k)}>{l}</button>)}</span>{mucDat === 'nguoi' && <span className="ml-auto flex flex-wrap gap-2">{nutDat}</span>}</div>
            {error && <ErrorBox error={error} onRetry={() => void load()} />}
            {message && <output className="notice info">{message}<button type="button" className="x" aria-label="Đóng" onClick={() => setMessage(null)}><X size={14} /></button></output>}
            <PhangCtx value={true}>
              <div className="tg-bo-ten" hidden={mucDat !== 'nguoi'}>{bangDat}</div>
              <div className="tg-bo-ten" hidden={mucDat !== 'cong-ty'}><KpiCongTyPanel team={team} month={month} kho={congTy} khoa={dirty} /></div>
              <div className="tg-bo-ten" hidden={mucDat !== 'team'}><TeamKpiPanel team={team} thang={month} /></div>
            </PhangCtx>
          </SheetContent>
        </Sheet>}
        {hoiThang}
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
<div className="flex flex-wrap items-center gap-2">
          <ChonThang id={`${team}-kpi-month`} nhan="Tháng KPI" value={month} onChange={requestMonth} />
          {!readOnly && nutDat}
        </div>} />
      {error && <ErrorBox error={error} onRetry={() => void load()} />}
      {message && <p className="notice info" role="status">{message}<button type="button" className="x" aria-label="Đóng" onClick={() => setMessage(null)}><X size={14} /></button></p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard icon={Users} tone="green" label={readOnly ? 'Người trong team' : `Nhân viên ${label}`} value={vi.format(staff.length)} countUp rawValue={staff.length} format={(n) => vi.format(Math.round(n))} note={`${withGoal.length} người đã có KPI`}
          tooltip={{ period: monthLabel, current: `${vi.format(staff.length)} người`, definition: readOnly ? `Người trong team bạn cầm (bộ phận ${label}), đang làm việc hoặc đã nghỉ nhưng còn KPI tháng này.` : `Nhân viên bộ phận ${label} trên Pancake (đang làm việc, hoặc đã nghỉ nhưng còn KPI tháng này).` }} />
        <KpiCard icon={ICON.kpi} tone="purple" label="Tổng KPI tháng" value={hiddenKpi ? '–' : short(totalGoal)} unit={hiddenKpi ? undefined : '₫'} countUp={!hiddenKpi} rawValue={totalGoal} format={short} note={hiddenKpi ? `Không xem được KPI ${hiddenKpi} người nên không cộng tổng` : `Trung bình ${withGoal.length ? `${short(totalGoal / withGoal.length)} ₫` : '—'} / người`}
          tooltip={{ period: monthLabel, current: money(totalGoal), definition: `Tổng KPI doanh thu của ${readOnly ? 'mọi người trong team bạn' : `mọi nhân viên ${label}`} trong tháng; trung bình tính trên người đã có KPI.` }} />
        <KpiCard icon={Wallet} tone="teal" label="Đã đạt (doanh thu chốt)" value={short(totalDone)} unit="₫" countUp rawValue={totalDone} format={short} note={totalGoal ? `${pct(totalDone / totalGoal * 100, 0)} KPI · ngày ${daysElapsed}/${dim}` : 'Chưa đặt KPI'} progress={totalGoal ? { value: totalDone, max: totalGoal } : undefined}
          tooltip={{ period: monthLabel, current: money(totalDone), previous: totalGoal ? money(totalGoal) : undefined, previousLabel: 'KPI tháng', definition: `Doanh thu đơn chốt (đơn đã xác nhận, sau giảm giá) của nhân viên ${label} từ đầu tháng tới hôm nay${totalGoal ? `, đạt ${pct(totalDone / totalGoal * 100, 1)} KPI` : ''}.` }} />
        <div className="kpi dem-dat" data-metric="kpi-so-nguoi-dat">
          <span className="lbl">Số người đạt</span><InfoTip text={`Đủ KPI công ty: đã đạt từ KPI công ty cả tháng. Đúng tiến độ: đã đạt từ ${Math.min(daysElapsed, dim)}/${dim} KPI tháng (tính cả hôm nay). Số sau dấu / là số người có KPI đó. Bấm một dòng để bảng chỉ còn những người đó.`} />
          <span className="ds">{MUC_DAT.map((m) => { const n = dem?.[m]; return (
            <button key={m} type="button" className="dong" aria-pressed={loc === m} disabled={!n?.co.length} onClick={() => setLoc(loc === m ? null : m)}>
              <span>{TEN_MUC_DAT[m]}</span><b className="num">{n?.co.length ? <>{vi.format(n.dat.length)}<i>/{vi.format(n.co.length)}</i></> : '—'}</b>
            </button>); })}</span>
        </div>
      </div>

      {!readOnly && <KpiCongTyPanel team={team} month={month} kho={congTy} khoa={dirty} />}

      <TeamKpiPanel team={team} readOnly={readOnly} />

      {bangDat}

      {hoiThang}
    </div>
  );
}
