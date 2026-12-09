'use client';

// Sale / CSKH theo team (01/10/2026): team, Leader, Trưởng phòng lấy từ web nhân sự; số liệu cộng từ cùng báo cáo Tổng quan bộ phận
// (doanh thu, đơn chốt, GTTB, tỷ lệ chốt theo từng nhân viên) nên khớp các trang khác. KPI tháng theo team chỉ chủ hệ thống xem và đặt.
// 03/10/2026: lọc và so sánh theo chi nhánh (Hà Nội / Thái Nguyên); CSKH có thêm data đang cầm, cần note, note hôm nay, doanh thu tự chốt theo team.
import { StaffName } from './staff-name';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, Crown, ExternalLink, Save, Target, Trophy, Users, UsersRound, Wallet } from 'lucide-react';
import { closeRateOf, closeRateOfMany, type RateBase, METRIC_DEFS, RATE_BASES, closeRateBase, closeRateTop } from '@/lib/reports/metrics';
import { BOSS_CLOSE_RED, COACH_MIN_BASE } from '@/lib/zalo/boss-report';
import { CanXemStrip, PageHeadMoi, WhySheet, overClose, tileGrid, type CanXemItem, type WhySpec } from './trang-moi';
import { parseRate } from '@/lib/kpi/kpi-pace';
import { POS } from '@/lib/shared/report-model';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { todayVn } from '@/lib/shared/report-time';
import type { HrTeamGroup } from '@/lib/teams/hr-teams';
import { unitIds } from '@/lib/teams/team';
import { usePeriod } from './period-store';
import { ManagerChip } from './manager-chip';
import { managedBy } from '@/lib/teams/managed-by';
import { usePosIds, usePosStaffFilter } from './pos-store';
import { useGoalShare } from './goal-share-store';
import { useMetricSettings } from './metric-settings';
import { PeriodToolbar, PosChips, posNumsOf, type OverviewReport } from './overview-view';
import { GlobalStatusFilter } from './status-filter';
import { useBarOwns } from './dang-xem-bar';
import { useApi } from './use-api';
import { unitFor, useHrUnit } from './team-store';
import { StaleChip } from './stale-chip';
import { daysInMonth, fetchTargets, groupMoney, moneyChange, parseMoney, type TargetItem } from './targets-panel';
import { KpiInlineEditor } from './kpi-inline-editor';
import { officeLabel, officeList } from '@/lib/teams/web-teams';
import { Th,
  ChartCard, EmptyState, ErrorBox, FoldBlock, KpiCard, PageHeader, ProgressBar, SegmentedControl, SkeletonKpis, SkeletonTable, SortTh, TableWrap, delta, dmy, pct, shortMoney, toast, useSort, vi,
} from './ui-kit';

type Dept = 'sale' | 'cskh';
type Emp = OverviewReport['current']['byEmployee'][number];
type Sum = { revenue: number; closed: number; orders: number; assigned: number; assignedClosed: number; createdClosed: number; assignedHidden: boolean };
/** Chăm sóc khách hiện tại (trang Khách theo nhân viên): data đang cầm, cần note (chưa note + quá 20 ngày), note hôm nay, doanh thu tự chốt. */
type Care = { assigned: number; need: number; notedToday: number; ownNet: number; ownOrders: number };
type CareStaff = { id: string; assigned: number; neverNoted: number; over20: number; notedToday: number; ownOrders: number; ownNet: number };
type Row = HrTeamGroup & { cur: Sum; prev: Sum | null; care: Care; people: { id: string; name: string; isLeader: boolean; active: boolean; level: string | null; joinedOn: string | null; cur: Sum; care: Care }[]; selling: number };
const LABEL: Record<Dept, string> = { sale: 'Sale', cskh: 'CSKH' };
const UNLINKED = 'unlinked';
const ALL = 'all';
const CRM_URL = 'https://crm.tonghopposmegatech.io.vn';
const noCare = (): Care => ({ assigned: 0, need: 0, notedToday: 0, ownNet: 0, ownOrders: 0 });
const addCare = (c: Care, s: CareStaff | undefined) => {
  if (!s) return c;
  c.assigned += s.assigned; c.need += s.neverNoted + s.over20; c.notedToday += s.notedToday; c.ownNet += s.ownNet; c.ownOrders += s.ownOrders;
  return c;
};

const empty = (): Sum => ({ revenue: 0, closed: 0, orders: 0, assigned: 0, assignedClosed: 0, createdClosed: 0, assignedHidden: false });
const add = (s: Sum, e: Emp | undefined) => {
  if (!e) return s;
  s.revenue += e.closedNet; s.closed += e.closedOrders; s.orders += e.orders; s.assigned += e.assignedOrders ?? 0;
  const x = e as Emp & { assignedClosedOrders?: number; createdClosedOrders?: number };
  s.assignedClosed += x.assignedClosedOrders ?? e.closedOrders; s.createdClosed += x.createdClosedOrders ?? e.closedOrders; s.assignedHidden ||= !!e.assignedHidden;
  return s;
};
const rate = (s: Sum, base: RateBase) => closeRateOf({ orders: s.orders, closedOrders: s.closed, assignedOrders: s.assigned, assignedClosedOrders: s.assignedClosed, createdClosedOrders: s.createdClosed, assignedHidden: s.assignedHidden }, base);
const aov = (s: Sum) => s.closed ? s.revenue / s.closed : null;
/** Thâm niên từ ngày vào làm (hồ sơ nhân sự): "8 tháng", "1 năm 3 tháng". */
const tenure = (day: string | null) => {
  if (!day) return '—';
  const [y, m] = todayVn().split('-').map(Number), [y0, m0] = day.split('-').map(Number);
  const months = Math.max(0, (y - y0) * 12 + (m - m0));
  return months < 1 ? 'mới vào' : months < 12 ? `${months} tháng` : `${Math.floor(months / 12)} năm${months % 12 ? ` ${months % 12} tháng` : ''}`;
};

/** Gắn số liệu từng nhân viên vào team; ai có đơn mà chưa gắn hồ sơ nhân sự gom vào "Chưa gắn hồ sơ nhân sự". */
function buildRows(allTeams: HrTeamGroup[], cur: Emp[], prev: Emp[] | null, care: CareStaff[] | null, inPos: ((id: string) => boolean) | null = null): Row[] {
  // Chọn POS nào chỉ còn người của POS đó trong từng team (anh Vũ 02/11/2026).
  const teams = inPos ? allTeams.map((t) => ({ ...t, members: t.members.filter((m) => inPos(m.posUserId)) })) : allTeams;
  const careById = new Map((care ?? []).map((s) => [s.id, s]));
  const byId = new Map(cur.filter((e) => e.sellerId).map((e) => [e.sellerId, e]));
  const prevById = prev ? new Map(prev.filter((e) => e.sellerId).map((e) => [e.sellerId, e])) : null;
  const known = new Set(teams.flatMap((t) => t.members.map((m) => m.posUserId)));
  const unlinked = cur.filter((e) => e.sellerId && !known.has(e.sellerId) && (e.closedOrders || e.orders));
  const groups: HrTeamGroup[] = [...teams, ...(unlinked.length ? [{
    id: UNLINKED, name: 'Chưa gắn hồ sơ nhân sự', parent: null, office: null, leader: null, head: null,
    members: unlinked.map((e) => ({ posUserId: e.sellerId, name: e.name, level: null, title: null, isLeader: false, active: true, joinedOn: null })),
  }] : [])];
  return groups.map((t) => {
    const people = t.members.map((m) => ({ id: m.posUserId, name: m.name, isLeader: m.isLeader, active: m.active, level: m.level, joinedOn: m.joinedOn, cur: add(empty(), byId.get(m.posUserId)), care: addCare(noCare(), careById.get(m.posUserId)) }));
    return {
      ...t, people, care: people.reduce((c, p) => addCare(c, careById.get(p.id)), noCare()),
      cur: t.members.reduce((s, m) => add(s, byId.get(m.posUserId)), empty()),
      prev: prevById ? t.members.reduce((s, m) => add(s, prevById.get(m.posUserId)), empty()) : null,
      selling: people.filter((p) => p.cur.closed || p.cur.orders).length,
    };
  }).filter((r) => r.people.some((p) => p.active) || r.cur.closed || r.cur.orders);
}

export function TeamGroupsView({ team, owner, uiMoi = false }: { team: Dept; owner: boolean; /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới, tắt thì y như cũ. */ uiMoi?: boolean }) {
  // Quy tắc POS (anh Vũ 12/11/2026): số đã đạt / thực đạt tính trên POS đang chọn.
  const [kpiPos] = usePosIds();
  const kpiMonth = todayVn().slice(0, 7);
  const [personalTargets, setPersonalTargets] = useState<Record<string, TargetItem>>({});
  const [editableStaff, setEditableStaff] = useState<string[]>([]);
  useEffect(() => {
    void fetch(`/api/targets?month=${kpiMonth}`, { cache: 'no-store' }).then(async (response) => {
      if (response.ok) setEditableStaff(((await response.json()) as { editable?: string[] }).editable ?? []);
    }).catch(() => undefined);
  }, [kpiMonth]);
  useEffect(() => { void fetchTargets(kpiMonth).then(setPersonalTargets).catch(() => toast('Không tải được KPI cá nhân.')); }, [kpiMonth]);
  const kpiReport = useApi<OverviewReport>(`/api/reports/overview?${new URLSearchParams({ start: `${kpiMonth}-01`, end: todayVn(), team, posIds: kpiPos.join(',') })}`);
  const kpiShare = useGoalShare(kpiMonth);
  const personalProgress = (id: string) => {
    // Mục tiêu đã chia theo POS khi chọn ít hơn mọi POS (anh Vũ 12/11/2026, câu 2 chọn A).
    const raw = personalTargets[`employee:${id}`]?.revenue;
    const goal = raw ? kpiShare.scale(raw, [id]) : raw;
    const actual = kpiReport.data?.current.byEmployee.find((row) => row.sellerId === id)?.closedNet ?? 0;
    return goal && kpiReport.data ? pct(actual / goal * 100, 0) : '—';
  };
  // Đặt KPI cá nhân bằng ô nhập ngay trong bảng (trước đây là window.prompt; đánh giá giao diện điện thoại 21/10/2026).
  const [kpiEditing, setKpiEditing] = useState<string | null>(null);
  const editPersonal = async (id: string, revenue: number, rate: number | null) => {
    const existing = personalTargets[`employee:${id}`];
    // Sale: thêm tỉ lệ chốt mục tiêu; CSKH chỉ KPI doanh số (anh Vũ 02/11/2026).
    const closeRate = team === 'sale' ? rate : existing?.closeRate ?? null;
    const response = await fetch('/api/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: kpiMonth, only: [`employee:${id}`], items: [{ ...existing, scope: 'employee', refId: id, revenue, closedOrders: existing?.closedOrders ?? 0, closeRate }] }) });
    if (!response.ok) { toast('Không có quyền đặt KPI người này hoặc không lưu được.'); return; }
    setPersonalTargets(await fetchTargets(kpiMonth));
    setKpiEditing(null);
  };

  const ms = useMetricSettings();
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const barStatus = useBarOwns('trang-thai');
  const [posIds, setPosIds] = usePosIds();
  const q = useMemo(() => new URLSearchParams({ start, end, posIds: posIds.join(','), team }), [start, end, posIds, team]);
  // Cùng lời gọi với trang Tổng quan bộ phận (dùng chung bộ nhớ đệm, số khớp nhau).
  const api = useApi<OverviewReport>(useMemo(() => `/api/reports/overview?${q}&groupBy=day&compare=previous`, [q]));
  const teamsApi = useApi<{ teams: HrTeamGroup[]; linked: boolean }>(`/api/teams?team=${team}`);
  // CSKH: tình trạng chăm sóc hiện tại theo người cầm khách (cùng nguồn trang Khách theo nhân viên), chỉ lấy phần tổng theo nhân viên.
  const careApi = useApi<{ staff: CareStaff[] }>(team === 'cskh' ? `/api/reports/care?${new URLSearchParams({ posIds: posIds.join(','), size: '1' })}` : null);
  const isCare = team === 'cskh';
  const report = api.data;
  const inPos = usePosStaffFilter();
  const allRows = useMemo(() => teamsApi.data && report ? buildRows(teamsApi.data.teams, report.current.byEmployee, report.compare?.byEmployee ?? null, careApi.data?.staff ?? null, inPos) : null, [teamsApi.data, report, careApi.data, inPos]);
  // Chi nhánh = văn phòng của team bên web nhân sự (Hà Nội, Thái Nguyên…). Lọc một chi nhánh thì ẩn "Chưa vào team" / "Chưa gắn hồ sơ".
  const offices = useMemo(() => [...new Set((allRows ?? []).flatMap((r) => officeList(r.office)))].sort((a, b) => a.localeCompare(b, 'vi')), [allRows]);
  const [branch, setBranch] = useState<string>(ALL);
  const curBranch = branch === ALL || offices.includes(branch) ? branch : ALL;
  // Đang chọn một team (thanh trên cùng): chỉ hiện team đó, mở sẵn từng người.
  const unit = unitFor(useHrUnit(), team);
  const rows = useMemo(() => allRows && (unit ? allRows.filter((r) => unitIds(unit.id).includes(r.id)) : curBranch === ALL ? allRows : allRows.filter((r) => officeList(r.office).includes(curBranch))), [allRows, curBranch, unit]);
  const branches = useMemo(() => offices.map((o) => {
    const list = (allRows ?? []).filter((r) => officeList(r.office).includes(o));
    const s = list.reduce((x, r) => { x.revenue += r.cur.revenue; x.closed += r.cur.closed; x.prev += r.prev?.revenue ?? 0; x.people += r.people.filter((p) => p.active).length; x.selling += r.selling; addCare(x.care, { id: '', assigned: r.care.assigned, neverNoted: r.care.need, over20: 0, notedToday: r.care.notedToday, ownNet: r.care.ownNet, ownOrders: r.care.ownOrders }); return x; },
      { revenue: 0, closed: 0, prev: 0, people: 0, selling: 0, care: noCare() });
    return { office: o, teams: list.length, ...s };
  }), [offices, allRows]);
  const total = rows?.reduce((s, r) => s + r.cur.revenue, 0) ?? 0;
  const sort = useSort<'name' | 'revenue' | 'share' | 'closed' | 'aov' | 'rate' | 'perHead' | 'people' | 'data' | 'need' | 'today' | 'own'>('revenue');
  // Số người Leader / Mentor quản lý: cộng mọi team họ cầm trong bộ phận (theo POS đang chọn), không theo chi nhánh đang lọc.
  const managed = useMemo(() => {
    const list = (allRows ?? []).filter((r) => r.id !== 'none' && r.id !== UNLINKED);
    const names = (r: Row) => r.people.filter((p) => p.active).map((p) => p.name);
    return { mentor: managedBy(list, (r) => r.mentor, names), leader: managedBy(list, (r) => r.leader, names) };
  }, [allRows]);
  const shown = useMemo(() => rows ? sort.apply(rows, (r, k) => k === 'name' ? r.name : k === 'revenue' || k === 'share' ? r.cur.revenue : k === 'closed' ? r.cur.closed
    : k === 'aov' ? aov(r.cur) : k === 'rate' ? rate(r.cur, ms.rateBase) : k === 'people' ? r.selling
    : k === 'data' ? r.care.assigned : k === 'need' ? r.care.need : k === 'today' ? r.care.notedToday : k === 'own' ? r.care.ownNet
    : r.selling ? r.cur.revenue / r.selling : null) : [], [rows, sort, ms.rateBase]);
  const [open, setOpen] = useState<string | null>(null);
  // Giao diện mới: khung "Vì sao ra số này" đang mở (null = đóng).
  const [why, setWhy] = useState<WhySpec | null>(null);
  useEffect(() => { if (unit) setOpen(unitIds(unit.id)[0]); }, [unit]);
  const teamsOnly = rows?.filter((r) => r.id !== 'none' && r.id !== UNLINKED) ?? [];
  const best = [...teamsOnly].sort((a, b) => b.cur.revenue - a.cur.revenue)[0];
  const loose = rows?.filter((r) => r.id === 'none' || r.id === UNLINKED).reduce((n, r) => n + r.people.filter((p) => p.active).length, 0) ?? 0;
  const error = api.error ?? teamsApi.error;
  const careCells = (c: Care, of: Care | null) => isCare ? <>
    <td className="r num">{vi.format(c.assigned)}</td>
    <td className={`r num ${c.need ? 'text-bad' : ''}`}>{vi.format(c.need)}{c.assigned ? <span className="block text-[11px] text-ink-3">{pct(c.need / c.assigned * 100, 0)} data</span> : null}</td>
    <td className="r num">{vi.format(c.notedToday)}</td>
    <td className="r num">{shortMoney(c.ownNet)}{of?.ownNet ? <span className="block text-[11px] text-ink-3">{pct(c.ownNet / of.ownNet * 100, 0)} team</span> : null}</td>
  </> : null;

  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const unlinkedNote = (/*{}*/) => (
      (() => {
        // Tài khoản có đơn trong kỳ mà chưa gắn hồ sơ nhân sự: số của họ không vào team nào, nhắc ngay đầu trang để gắn (10/10/2026).
        const unlinked = allRows?.find((r) => r.id === UNLINKED);
        return unlinked && curBranch === ALL ? (
          <p data-ui="round" className="rounded-lg border border-warn/25 bg-warn-bg px-3 py-2 text-[13px] text-ink-2">
            <b className="font-semibold">{vi.format(unlinked.people.length)} tài khoản POS</b> có đơn trong kỳ nhưng chưa gắn hồ sơ bên web nhân sự
            ({shortMoney(unlinked.cur.revenue)} doanh thu chưa vào team nào). Gắn ở web nhân sự: Nhập dữ liệu → Từ POS.{' '}
            <a href={CRM_URL} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">Mở web nhân sự</a>
          </p>
        ) : null;
      })()
  );
  const branchCard = (fold?: { storageKey: string; summary?: string }) => (
            <ChartCard collapse={fold} icon={Building2} title="So sánh chi nhánh" subtitle="Cộng các team thuộc từng chi nhánh (văn phòng của team bên web nhân sự) · bấm để lọc">
              <TableWrap minWidth={isCare ? 860 : 620}>
                <table className="tbl w-full">
                  <thead><tr><Th className="text-left">Chi nhánh</Th><Th className="r">Team</Th><Th className="r">Người có đơn</Th><Th className="r">Doanh thu</Th><Th className="r">% bộ phận</Th><Th className="r">Đơn chốt</Th><Th className="r">DT / người</Th>
                    {isCare && <><Th className="r">Data cầm</Th><Th className="r">Cần note</Th><Th className="r">Note hôm nay</Th><Th className="r">DT tự chốt</Th></>}</tr></thead>
                  <tbody>
                    {branches.map((b) => {
                      const d = b.prev ? delta(b.revenue, b.prev) : null;
                      return (
                        <tr key={b.office} className="cursor-pointer" onClick={() => setBranch(b.office)}>
                          <td><b className="font-semibold">{b.office}</b></td>
                          <td className="r num">{vi.format(b.teams)}</td>
                          <td className="r num">{vi.format(b.selling)}<span className="text-ink-3">/{vi.format(b.people)}</span></td>
                          <td className="r num"><b>{shortMoney(b.revenue)}</b>{d !== null && Number.isFinite(d) && <span className={`block text-[11px] ${d >= 0 ? 'text-good' : 'text-bad'}`}>{d >= 0 ? '+' : ''}{pct(d, 0)} so kỳ trước</span>}</td>
                          <td className="r num">{total ? pct(b.revenue / total * 100, 0) : '—'}</td>
                          <td className="r num">{vi.format(b.closed)}</td>
                          <td className="r num">{b.selling ? shortMoney(b.revenue / b.selling) : '—'}</td>
                          {careCells(b.care, null)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            </ChartCard>
  );
  const teamsCard = () => (
          <ChartCard icon={UsersRound} title="So sánh các team" subtitle={`Bấm vào team để xem từng người · ${dmy(start)} – ${dmy(end)}`}>
            {shown.length ? (
              <TableWrap minWidth={isCare ? 1180 : 860} stickyFirst>
                <table className="tbl w-full">
                  <thead><tr>
                    <SortTh k="name" label="Team" sort={sort} align="left" />
                    <SortTh k="people" label={<span title="Người có đơn / người trong team · dòng từng người: thâm niên">Người có đơn</span>} sort={sort} />
                    <SortTh k="revenue" label="Doanh thu" sort={sort} />
                    <SortTh k="share" label="% bộ phận" sort={sort} />
                    <SortTh k="closed" label="Đơn chốt" sort={sort} />
                    <SortTh k="aov" label="GTTB" sort={sort} />
                    <SortTh k="rate" label="Tỷ lệ chốt" sort={sort} />
                    <SortTh k="perHead" label="DT / người" sort={sort} /><Th className="r" full={`KPI cá nhân tháng ${kpiMonth}`} hint="KPI của cá nhân trong tháng hiển thị.">KPI NV {kpiMonth}</Th>
                    {isCare && <>
                      <SortTh k="data" label={<span title="Số khách đang được phân công cho người trong team (hiện tại, không theo kỳ)">Data cầm</span>} sort={sort} />
                      <SortTh k="need" label={<span title="Khách chưa note lần nào + khách quá 20 ngày chưa note (hiện tại)">Cần note</span>} sort={sort} />
                      <SortTh k="today" label={<span title="Khách được note trong 24 giờ qua">Note hôm nay</span>} sort={sort} />
                      <SortTh k="own" label={<span title="Doanh thu đơn chốt do chính người đang cầm khách bán, cộng dồn mọi thời gian">DT tự chốt</span>} sort={sort} />
                    </>}
                  </tr></thead>
                  <tbody>
                    {shown.map((r) => {
                      const d = r.prev ? delta(r.cur.revenue, r.prev.revenue) : null;
                      const isOpen = open === r.id;
                      return (
                        <Fragment key={r.id}>
                          <tr className="cursor-pointer" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
                            <td>
                              <span className="flex items-start gap-1.5">
                                {isOpen ? <ChevronDown size={15} className="mt-0.5 shrink-0" /> : <ChevronRight size={15} className="mt-0.5 shrink-0" />}
                                <span className="min-w-0">
                                  <b className={`block font-semibold ${r.id === 'none' || r.id === UNLINKED ? 'text-bad' : ''}`}>{r.name}</b>
                                  <span className="flex flex-wrap items-center gap-x-1 text-[11px] text-ink-3">{[officeLabel(r.office) || null,
                                    r.mentor ? <ManagerChip key="m" label="Mentor" name={r.mentor} people={managed.mentor.get(r.mentor) ?? []} /> : null,
                                    r.leader ? <ManagerChip key="l" label="Leader" name={r.leader} people={managed.leader.get(r.leader) ?? []} /> : null,
                                    r.head ? `TP ${r.head}` : null].filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x])}
                                  {!officeLabel(r.office) && !r.mentor && !r.leader && !r.head && (r.id === 'none' ? 'Đang nằm thẳng ở phòng, chưa xếp team' : r.id === UNLINKED ? 'Tài khoản POS chưa gắn với hồ sơ bên web nhân sự' : '—')}</span>
                                </span>
                              </span>
                            </td>
                            <td className="r num">{vi.format(r.selling)}<span className="text-ink-3">/{vi.format(r.people.filter((p) => p.active).length)}</span></td>
                            <td className="r num"><b>{shortMoney(r.cur.revenue)}</b>{d !== null && Number.isFinite(d) && <span className={`block text-[11px] ${d >= 0 ? 'text-good' : 'text-bad'}`}>{d >= 0 ? '+' : ''}{pct(d, 0)} so kỳ trước</span>}</td>
                            <td className="r num"><span className="flex items-center justify-end gap-2">{total ? pct(r.cur.revenue / total * 100, 0) : '—'}<ProgressBar value={r.cur.revenue} max={total || 1} width={56} size="sm" /></span></td>
                            <td className="r num">{vi.format(r.cur.closed)}</td>
                            <td className="r num">{shortMoney(aov(r.cur))}</td>
                            <td className="r num">{pct(rate(r.cur, ms.rateBase))}</td>
                            <td className="r num">{r.selling ? shortMoney(r.cur.revenue / r.selling) : '—'}</td>
                            <td className="r">—</td>{careCells(r.care, null)}
                          </tr>
                          {isOpen && r.people.filter((p) => p.active || p.cur.closed || p.cur.orders).sort((a, b) => b.cur.revenue - a.cur.revenue).map((p) => (
                            <tr key={p.id} className="bg-surface-2/60 text-[13px]">
                              <td className="pl-8"><span className="flex items-center gap-1.5">{p.isLeader && <Crown size={13} className="text-warn" aria-label="Leader" />}<StaffName id={p.id} name={p.name} tenure={false} />{!p.active && <span className="text-[11px] text-ink-3">(đã nghỉ)</span>}{p.level && <span className="text-[11px] text-ink-3">· {p.level}</span>}</span></td>
                              <td className="r num text-ink-3" title={p.joinedOn ? `Vào làm ${p.joinedOn.split('-').reverse().join('/')}` : 'Chưa có ngày vào trên web nhân sự'}>{tenure(p.joinedOn)}</td>
                              <td className="r num">{shortMoney(p.cur.revenue)}</td>
                              <td className="r num">{r.cur.revenue ? `${pct(p.cur.revenue / r.cur.revenue * 100, 0)} team` : '—'}</td>
                              <td className="r num">{vi.format(p.cur.closed)}</td>
                              <td className="r num">{shortMoney(aov(p.cur))}</td>
                              <td className="r num">{pct(rate(p.cur, ms.rateBase))}</td>
                              <td>—</td><td className="r" title={`Cách tính: doanh thu đơn chốt tháng hiện tại ở POS đang chọn ÷ KPI doanh thu tháng${kpiShare.note ? ` (${kpiShare.note})` : ''}`}><span>{personalProgress(p.id)}</span> {(owner || editableStaff.includes(p.id)) && (kpiEditing === p.id
                                ? <KpiInlineEditor withRate={team === 'sale'} initialRevenue={personalTargets[`employee:${p.id}`]?.revenue} initialRate={personalTargets[`employee:${p.id}`]?.closeRate}
                                  onSave={(revenue, rate) => editPersonal(p.id, revenue, rate)} onCancel={() => setKpiEditing(null)} />
                                : <button type="button" className="link" onClick={() => setKpiEditing(p.id)}>Đặt KPI</button>)}</td>
                              {careCells(p.care, r.care)}
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
            ) : <EmptyState text="Chưa có team nào có số liệu trong kỳ này." />}
          </ChartCard>
  );
  // [hết khối chung]

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trên xuống: đầu trang một hàng → chi nhánh → nhắc chưa gắn hồ sơ → "Cần xem" (team Sale chốt dưới 40%) → một hàng 4 ô số
  // (bấm mở "Vì sao ra số này") → bảng chính So sánh các team → khối phụ thu gọn (So sánh chi nhánh, KPI tháng theo team).
  if (uiMoi) {
    const scope = [`${dmy(start)} – ${dmy(end)}`, posIds.length <= 3 ? posIds.map((id) => POS.find((p) => p.id === id)?.name ?? id).join(', ') : `${vi.format(posIds.length)} POS`,
      curBranch === ALL ? 'mọi chi nhánh' : curBranch, 'team theo web nhân sự', ...(team === 'sale' ? [`tỷ lệ chốt = ${RATE_BASES[ms.rateBase].short}`] : [])].join(' · ');
    const inp = (s: Sum) => ({ orders: s.orders, closedOrders: s.closed, assignedOrders: s.assigned, assignedClosedOrders: s.assignedClosed, createdClosedOrders: s.createdClosed, assignedHidden: s.assignedHidden });
    const base = (s: Sum) => closeRateBase(inp(s), ms.rateBase);
    const prevTotal = rows && rows.every((r) => r.prev) ? rows.reduce((s, r) => s + (r.prev?.revenue ?? 0), 0) : null;
    const whyTeamRate = (r: Row): WhySpec => {
      const v = rate(r.cur, ms.rateBase);
      return {
        title: `Tỷ lệ chốt · ${r.name}`, value: pct(v), tone: overClose(v) ? 'bad' : undefined, scope,
        previous: r.prev ? pct(rate(r.prev, ms.rateBase)) : undefined, mark: `Đỏ khi dưới ${BOSS_CLOSE_RED}%`,
        rows: [
          { label: 'Đã chốt (tử số)', value: vi.format(closeRateTop(inp(r.cur), ms.rateBase)) },
          { label: `${ms.rateBase === 'assigned' ? 'Đơn được chia' : 'Đơn lên'} (mẫu số)`, value: vi.format(base(r.cur)) },
          { label: '= Tỷ lệ chốt', value: pct(v), strong: true, tone: overClose(v) ? 'bad' : undefined },
          { label: 'Người có đơn / người trong team', value: `${vi.format(r.selling)} / ${vi.format(r.people.filter((p) => p.active).length)}` },
        ],
        definition: METRIC_DEFS.rate(ms.rateBase).def + ' Cộng tử số, mẫu số của người trong team.',
      };
    };
    const need: CanXemItem[] = team === 'sale' ? teamsOnly
      .filter((r) => overClose(rate(r.cur, ms.rateBase)) && base(r.cur) >= COACH_MIN_BASE)
      .sort((a, b) => (rate(a.cur, ms.rateBase) ?? 0) - (rate(b.cur, ms.rateBase) ?? 0))
      .map((r) => ({ key: r.id, text: `${r.name}: chốt ${pct(rate(r.cur, ms.rateBase))}`, onClick: () => setWhy(whyTeamRate(r)) })) : [];
    const k = (s: string) => `ui-moi:${team}-teams:${s}`;
    return (
      <div className="min-w-0 space-y-4">
        <PageHeadMoi title={`${LABEL[team]} theo team`} scope={scope}
          hint={`So sánh các team ${LABEL[team]} theo chi nhánh. Tạo team và xếp người bên web nhân sự.`}
          tools={<PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset} onStart={setStart} onEnd={setEnd} loading={api.loading} onReload={api.reload} extra={barStatus ? undefined : <GlobalStatusFilter size="md" />} />}
          pos={<PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} nums={report ? posNumsOf(report) : undefined} />}
          right={<>
            <a href={`${CRM_URL}/?view=org`} target="_blank" rel="noreferrer" title="Web nhân sự: Danh mục → thêm Team (chọn phòng và văn phòng), rồi ở Sơ đồ tổ chức kéo thả người vào team"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[13px] font-medium hover:bg-surface-2"><UsersRound size={14} />Tạo team / xếp người<ExternalLink size={12} className="text-ink-3" /></a>
            <StaleChip stale={api.stale} at={api.at} loading={api.loading} error={report ? api.error : null} onRetry={api.reload} />
          </>} />
        {offices.length > 1 && <SegmentedControl ariaLabel="Chi nhánh" value={curBranch} onChange={setBranch} options={[{ value: ALL, label: 'Mọi chi nhánh' }, ...offices.map((o) => ({ value: o, label: o, icon: Building2 }))]} />}
        {error && !rows && <ErrorBox error={error} onRetry={() => { api.reload(); teamsApi.reload(); }} />}
        {unlinkedNote()}
        {teamsApi.data && !teamsApi.data.linked && <ErrorBox error="Chưa có dữ liệu team từ web nhân sự. Kiểm tra Cấu hình → Liên kết web nhân sự." />}
        {!rows && !error && <SkeletonKpis count={4} />}
        {rows && (
          <>
            <CanXemStrip items={need} note={`Team từ ${COACH_MIN_BASE} đơn ở mẫu số, chốt dưới ${BOSS_CLOSE_RED}% · bấm để xem vì sao`} />
            <div className={tileGrid(4)}>
              <KpiCard icon={UsersRound} tone="blue" label="Số team" value={vi.format(teamsOnly.length)} note={`${vi.format(teamsOnly.reduce((n, r) => n + r.people.filter((p) => p.active).length, 0))} người đang làm trong team`}
                onClick={() => setWhy({ title: 'Số team', value: vi.format(teamsOnly.length), scope,
                  rows: teamsOnly.map((r) => ({ label: r.name, value: `${vi.format(r.people.filter((p) => p.active).length)} người` })),
                  definition: 'Team, Leader, Trưởng phòng lấy từ web nhân sự; chỉ đếm team còn người đang làm hoặc có đơn trong kỳ, ở chi nhánh và POS đang chọn.' })} />
              <KpiCard icon={Wallet} tone="green" label={`Doanh thu ${LABEL[team]} · các team`} value={shortMoney(total)} note="Cộng các team trong kỳ"
                delta={prevTotal !== null ? delta(total, prevTotal) ?? undefined : undefined}
                onClick={() => setWhy({ title: `Doanh thu ${LABEL[team]} các team`, value: shortMoney(total), scope, previous: prevTotal !== null ? shortMoney(prevTotal) : undefined,
                  rows: [...(rows ?? [])].sort((a, b) => b.cur.revenue - a.cur.revenue).map((r) => ({ label: r.name, value: `${shortMoney(r.cur.revenue)}${total ? ` · ${pct(r.cur.revenue / total * 100, 0)}` : ''}` })),
                  definition: 'Doanh thu đơn chốt của từng người trong team (cùng báo cáo Tổng quan bộ phận), cộng theo team; người có đơn mà chưa gắn hồ sơ nhân sự nằm ở dòng riêng.' })} />
              <KpiCard icon={Trophy} tone="orange" label="Team dẫn đầu doanh thu" value={best ? best.name : '—'} note={best ? `${shortMoney(best.cur.revenue)}${total ? ` · ${pct(best.cur.revenue / total * 100, 0)} bộ phận` : ''}` : 'Chưa có số liệu'}
                onClick={best ? () => setWhy({ title: 'Team dẫn đầu', value: best.name, scope,
                  rows: [{ label: 'Doanh thu', value: shortMoney(best.cur.revenue) }, { label: 'Đơn chốt', value: vi.format(best.cur.closed) }, { label: 'GTTB', value: shortMoney(aov(best.cur)) },
                    ...(team === 'sale' ? [{ label: 'Tỷ lệ chốt', value: pct(rate(best.cur, ms.rateBase)), tone: overClose(rate(best.cur, ms.rateBase)) ? 'bad' as const : undefined }] : []),
                    { label: 'Phần của bộ phận', value: total ? pct(best.cur.revenue / total * 100, 0) : '—' }],
                  definition: 'Team có doanh thu đơn chốt cao nhất trong kỳ (không tính dòng chưa vào team / chưa gắn hồ sơ).' }) : undefined} />
              <KpiCard icon={Users} tone={loose ? 'red' : 'gray'} label="Chưa vào team" value={vi.format(loose)} note={loose ? 'Xếp team bên web nhân sự để tính đúng' : 'Mọi người đã có team'}
                onClick={() => setWhy({ title: 'Chưa vào team', value: vi.format(loose), scope,
                  rows: (rows ?? []).filter((r) => r.id === 'none' || r.id === UNLINKED).flatMap((r) => r.people.filter((p) => p.active).map((p) => ({ label: p.name, value: r.name }))),
                  definition: 'Người đang làm nằm thẳng ở phòng (chưa xếp team) hoặc tài khoản POS có đơn mà chưa gắn hồ sơ bên web nhân sự.' })} />
            </div>
            {teamsCard()}
            <div className="grid min-w-0 gap-3">
              {curBranch === ALL && branches.length > 1 && branchCard({ storageKey: k('branch'), summary: `${vi.format(branches.length)} chi nhánh` })}
              {owner && <FoldBlock icon={Target} title={`KPI tháng theo team ${LABEL[team]}`} storageKey={k('kpi')}><TeamKpi team={team} teams={teamsOnly} readOnly={false} /></FoldBlock>}
            </div>
          </>
        )}
        <WhySheet spec={why} onClose={() => setWhy(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)}`} title={`${LABEL[team]} theo team`}
        subtitle={`So sánh các team ${LABEL[team]} theo chi nhánh: doanh thu, đơn chốt, tỷ lệ chốt, doanh thu mỗi người${isCare ? ', data đang cầm, cần note, doanh thu tự chốt' : ''}. Tạo team và xếp người bên web nhân sự.`}
        actions={<span className="flex flex-wrap items-center gap-2">
          <a href={`${CRM_URL}/?view=org`} target="_blank" rel="noreferrer" title="Web nhân sự: Danh mục → thêm Team (chọn phòng và văn phòng), rồi ở Sơ đồ tổ chức kéo thả người vào team"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[13px] font-medium hover:bg-surface-2"><UsersRound size={14} />Tạo team / xếp người<ExternalLink size={12} className="text-ink-3" /></a>
          <StaleChip stale={api.stale} at={api.at} loading={api.loading} error={report ? api.error : null} onRetry={api.reload} />
        </span>} />
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset} onStart={setStart} onEnd={setEnd} loading={api.loading} onReload={api.reload} extra={barStatus ? undefined : <GlobalStatusFilter size="md" className="md:hidden" />} />
      <PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} />
      {offices.length > 1 && <SegmentedControl ariaLabel="Chi nhánh" value={curBranch} onChange={setBranch} options={[{ value: ALL, label: 'Mọi chi nhánh' }, ...offices.map((o) => ({ value: o, label: o, icon: Building2 }))]} />}
      {error && !rows && <ErrorBox error={error} onRetry={() => { api.reload(); teamsApi.reload(); }} />}
      {unlinkedNote()}
      {teamsApi.data && !teamsApi.data.linked && <ErrorBox error="Chưa có dữ liệu team từ web nhân sự. Kiểm tra Cấu hình → Liên kết web nhân sự." />}
      {!rows && !error && <><SkeletonKpis count={4} /><ChartCard title="Các team" subtitle="Đang tải…"><SkeletonTable rows={5} cols={7} /></ChartCard></>}
      {rows && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard icon={UsersRound} tone="blue" label="Số team" value={vi.format(teamsOnly.length)} note={`${vi.format(teamsOnly.reduce((n, r) => n + r.people.filter((p) => p.active).length, 0))} người đang làm trong team`} />
            <KpiCard icon={Wallet} tone="green" label={`Doanh thu ${LABEL[team]}`} value={shortMoney(total)} note="Cộng các team trong kỳ"
              delta={rows.every((r) => r.prev) ? delta(total, rows.reduce((s, r) => s + (r.prev?.revenue ?? 0), 0)) ?? undefined : undefined} />
            <KpiCard icon={Trophy} tone="orange" label="Team dẫn đầu" value={best ? best.name : '—'} note={best ? `${shortMoney(best.cur.revenue)}${total ? ` · ${pct(best.cur.revenue / total * 100, 0)} bộ phận` : ''}` : 'Chưa có số liệu'} />
            <KpiCard icon={Users} tone={loose ? 'red' : 'gray'} label="Chưa vào team" value={vi.format(loose)} note={loose ? 'Xếp team bên web nhân sự để tính đúng' : 'Mọi người đã có team'} />
          </div>

          {curBranch === ALL && branches.length > 1 && (
            branchCard()
          )}

          {teamsCard()}
          {owner && <TeamKpi team={team} teams={teamsOnly} readOnly={false} />}
        </>
      )}
    </div>
  );
}

/** KPI tháng theo team (chủ hệ thống): đặt doanh thu / đơn chốt mục tiêu, xem tiến độ từ đầu tháng và dự báo cuối tháng. */
type KpiTeam = { id: string; name: string; mentor?: string | null; leader: string | null; people: { id: string; name: string; active: boolean }[] };

/** KPI team đặt ngay ở trang KPI (anh Vũ 21/10/2026: "set kpi cho team đâu chưa thấy nhỉ"); cùng khối với trang Theo team. */
/** readOnly: Mentor / Leader đã gán team chỉ xem KPI team mình (anh Vũ 07/12/2026); /api/teams chỉ trả team họ cầm. */
export function TeamKpiPanel({ team, readOnly = false }: { team: Dept; readOnly?: boolean }) {
  const api = useApi<{ teams: HrTeamGroup[] }>(`/api/teams?team=${team}`);
  const inPos = usePosStaffFilter();
  const teams = useMemo<KpiTeam[]>(() => (api.data?.teams ?? []).filter((t) => t.id !== 'none' && t.id !== UNLINKED)
    .map((t) => ({ id: t.id, name: t.name, mentor: t.mentor ?? null, leader: t.leader, people: t.members.filter((m) => !inPos || inPos(m.posUserId)).map((m) => ({ id: m.posUserId, name: m.name, active: m.active })) })).filter((t) => !inPos || t.people.length), [api.data, inPos]);
  if (!teams.length) return null;
  return <TeamKpi team={team} teams={teams} readOnly={readOnly} />;
}

function TeamKpi({ team, teams, readOnly }: { team: Dept; teams: KpiTeam[]; readOnly: boolean }) {
  // Quy tắc POS (anh Vũ 12/11/2026): số đã đạt / thực đạt tính trên POS đang chọn.
  const [kpiPos] = usePosIds();
  const today = todayVn();
  const [month, setMonth] = useState(today.slice(0, 7));
  const managed = useMemo(() => {
    const names = (t: KpiTeam) => t.people.filter((p) => p.active).map((p) => p.name);
    return { mentor: managedBy(teams, (t) => t.mentor, names), leader: managedBy(teams, (t) => t.leader, names) };
  }, [teams]);

  const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const end = last < today ? last : today;
  const elapsed = month < today.slice(0, 7) ? daysInMonth(month) : Math.max(1, Number(today.slice(8, 10)));
  const monthApi = useApi<OverviewReport>(month <= today.slice(0, 7)
    ? `/api/reports/overview?${new URLSearchParams({ start: `${month}-01`, end, posIds: kpiPos.join(','), team })}`
    : null);
  const [items, setItems] = useState<TargetItem[] | null>(null);
  const [draft, setDraft] = useState<Record<string, { revenue: string; rate: string }>>({});
  const isSale = team === 'sale';
  const ms = useMetricSettings();
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setItems(null); setDraft({}); setErr(null);
    fetch(`/api/targets?month=${month}`, { cache: 'no-store' }).then(async (r) => {
      const b = await r.json() as { items?: TargetItem[]; error?: string };
      if (!r.ok) throw new Error(b.error ?? 'Không tải được KPI.');
      if (live) setItems(b.items ?? []);
    }).catch((e: Error) => { if (live) setErr(e.message); });
    return () => { live = false; };
  }, [month]);
  const target = (id: string) => items?.find((i) => i.scope === 'team' && i.refId === id);
  const personal = (t: KpiTeam) => (items ?? []).filter((i) => i.scope === 'employee' && t.people.some((p) => p.id === i.refId))
    .reduce((s, i) => ({ revenue: s.revenue + i.revenue }), { revenue: 0 });
  const teamRate = (t: KpiTeam) => { const byId = new Map((monthApi.data?.current.byEmployee ?? []).map((e) => [e.sellerId, e])); return closeRateOfMany(t.people.map((p) => byId.get(p.id)).filter((r): r is NonNullable<typeof r> => !!r), ms.rateBase); };
  const done = useMemo(() => {
    const byId = new Map((monthApi.data?.current.byEmployee ?? []).map((e) => [e.sellerId, e]));
    return new Map(teams.map((t) => [t.id, t.people.reduce((s, p) => add(s, byId.get(p.id)), empty())]));
  }, [monthApi.data, teams]);
  const val = (t: KpiTeam, k: 'revenue' | 'rate') => draft[t.id]?.[k] ?? (k === 'revenue' ? groupMoney(String(target(t.id)?.revenue || '')) : String(target(t.id)?.closeRate ?? '').replace('.', ','));
  const set = (id: string, k: 'revenue' | 'rate', v: string) => setDraft((d) => ({ ...d, [id]: { revenue: d[id]?.revenue ?? val(teams.find((t) => t.id === id)!, 'revenue'), rate: d[id]?.rate ?? val(teams.find((t) => t.id === id)!, 'rate'), [k]: v } }));
  const save = async () => {
    setSaving(true); setErr(null);
    try {
      const list = teams.map((t) => ({ scope: 'team' as const, refId: t.id, revenue: parseMoney(val(t, 'revenue')), closedOrders: target(t.id)?.closedOrders ?? 0, closeRate: isSale ? parseRate(val(t, 'rate')) : target(t.id)?.closeRate ?? null }));
      const r = await fetch('/api/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, only: teams.map((t) => `team:${t.id}`), items: list }) });
      const b = await r.json() as { items?: TargetItem[]; error?: string };
      if (!r.ok) throw new Error(b.error ?? 'Không lưu được.');
      setItems(b.items ?? []); setDraft({}); toast(`Đã lưu KPI team ${LABEL[team]} tháng ${month.slice(5)}/${month.slice(0, 4)}`);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Không lưu được.'); } finally { setSaving(false); }
  };
  const dirty = Object.keys(draft).length > 0;

  return (
    <ChartCard icon={Target} title={`KPI tháng theo team ${LABEL[team]}`} subtitle={readOnly ? 'Team bạn cầm · chỉ xem, KPI do chủ hệ thống đặt · tiến độ từ đầu tháng, cộng mọi POS của từng người' : 'Chỉ chủ hệ thống xem và đặt · tiến độ từ đầu tháng, cộng mọi POS của từng người · chọn POS thì chỉ còn người của POS đó'}
      action={<span className="flex items-center gap-2">
        <Input type="month" className="h-8 w-40 text-[13px]" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Tháng" />
        {!readOnly && <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}><Save size={14} />{saving ? 'Đang lưu…' : 'Lưu'}</Button>}
      </span>}>
      {err && <ErrorBox error={err} />}
      {!items ? <SkeletonTable rows={4} cols={6} /> : teams.length ? (
        <TableWrap minWidth={820}>
          <table className="tbl w-full">
            <thead><tr><Th className="text-left">Team</Th><Th className="r">DT mục tiêu</Th>{isSale && <Th className="r">Tỉ lệ chốt mục tiêu</Th>}<Th className="r">Đã đạt</Th><Th className="r">Tiến độ</Th><Th className="r">Dự báo cuối tháng</Th><Th className="r">Tổng KPI cá nhân</Th></tr></thead>
            <tbody>
              {teams.map((t) => {
                const goal = parseMoney(val(t, 'revenue')), goalRate = isSale ? parseRate(val(t, 'rate')) : null, rate = isSale && monthApi.data ? teamRate(t) : null;
                const d = done.get(t.id) ?? empty();
                const p = goal ? d.revenue / goal * 100 : null;
                const forecast = d.revenue / elapsed * daysInMonth(month);
                const pers = personal(t);
                return (
                  <tr key={t.id}>
                    <td><b className="font-semibold">{t.name}</b><span className="flex flex-wrap items-center gap-x-1 text-[11px] text-ink-3">{[t.mentor ? <ManagerChip key="m" label="Mentor" name={t.mentor} people={managed.mentor.get(t.mentor) ?? []} /> : null,
                      t.leader ? <ManagerChip key="l" label="Leader" name={t.leader} people={managed.leader.get(t.leader) ?? []} /> : null].filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x])}</span></td>
                    <td className="r">{readOnly ? <span className="num">{goal ? shortMoney(goal) : '—'}</span> : <Input className="num ml-auto h-8 w-32 text-right" inputMode="numeric" value={val(t, 'revenue')} placeholder="vd 500tr" onChange={(e) => set(t.id, 'revenue', moneyChange(e))} aria-label={`Doanh thu mục tiêu ${t.name}`} />}{!readOnly && goal > 0 && <span className="num mt-0.5 block text-[11px] text-ink-3">= {shortMoney(goal)}</span>}</td>
                    {isSale && <td className="r">{readOnly ? <span className="num">{goalRate ? pct(goalRate, 1) : '—'}</span> : <span className="inline-flex items-center gap-1"><Input className="num ml-auto h-8 w-16 text-right" inputMode="decimal" value={val(t, 'rate')} placeholder="vd 35" onChange={(e) => set(t.id, 'rate', e.target.value)} aria-label={`Tỉ lệ chốt mục tiêu ${t.name}`} /><span className="text-xs text-ink-3">%</span></span>}</td>}
                    <td className="r num">{monthApi.data ? <>{shortMoney(d.revenue)}<span className="block text-[11px] text-ink-3">{vi.format(d.closed)} đơn{isSale && rate !== null ? <> · <span className={goalRate ? (rate >= goalRate ? 'text-good' : 'text-bad') : ''}>chốt {pct(rate, 1)}</span>{goalRate ? ` / ${pct(goalRate, 1)}` : ''}</> : null}</span></> : '…'}</td>
                    <td className="r num"><span className="flex items-center justify-end gap-2">{pct(p, 0)}<ProgressBar value={d.revenue} max={goal || 1} width={64} size="sm" color={p === null ? undefined : p >= 100 ? 'var(--good)' : p >= elapsed / daysInMonth(month) * 100 ? 'var(--t-lime)' : 'var(--warn)'} /></span></td>
                    <td className="r num">{monthApi.data ? <>{shortMoney(forecast)}{goal ? <span className={`block text-[11px] ${forecast >= goal ? 'text-good' : 'text-bad'}`}>{pct(forecast / goal * 100, 0)} mục tiêu</span> : null}</> : '…'}</td>
                    <td className="r num">{pers.revenue && readOnly ? shortMoney(pers.revenue) : pers.revenue ? <button type="button" className="text-primary underline-offset-2 hover:underline tap" title="Dùng tổng KPI cá nhân làm KPI team" onClick={() => setDraft((x) => ({ ...x, [t.id]: { revenue: String(pers.revenue), rate: x[t.id]?.rate ?? val(t, 'rate') } }))}>{shortMoney(pers.revenue)}</button> : <span className="text-ink-3">—</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : <EmptyState text="Chưa có team nào. Xếp team bên web nhân sự trước." />}
      <p className="mt-2 text-[12px] text-ink-3">Doanh thu đã đạt = doanh thu đơn chốt của người trong team từ đầu tháng tới hôm nay. Dự báo = đã đạt ÷ số ngày đã qua × số ngày trong tháng. Bấm số ở cột “Tổng KPI cá nhân” để lấy làm KPI team.</p>
    </ChartCard>
  );
}
