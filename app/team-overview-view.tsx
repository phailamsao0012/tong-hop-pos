'use client';
import { cancelRateClass, closeRateClass, returnRateClass } from '@/lib/shared/close-rate';
import { StaffName } from './staff-name';
import { AdvisorPanel } from './advisor-panel';

// Tổng quan từng bộ phận (Sale / CSKH): tình hình kinh doanh của riêng bộ phận đó — doanh thu, đơn chốt, GTTB, tỷ lệ chốt,
// đơn chốt theo nhóm sản phẩm (thay chi phí giảm giá & ship từ 29/09/2026), hủy/hoàn, theo ngày, theo POS, theo nhân viên (yêu cầu 24/09/2026).
// Số lấy từ cùng báo cáo Tổng quan POS (lọc đội), nên khớp các trang khác; trạng thái đơn theo bộ lọc chung trên thanh trên cùng.
import { PackedRevenue, PACKED_HELP } from './sale-analytics-view';
import { overviewStaffCommon } from '@/lib/reports/staff-merge';
import { rateCellValue, sumRateInputs } from './return-cancel-tip';
import type { PackedSeller } from '@/lib/reports/sale-packed';
import { type MonthForecast } from '@/lib/kpi/forecast';
import { todayVn } from '@/lib/shared/report-time';
import { locPos, usePosIds } from './pos-store';
import { NutXuatTheoNgay } from './xuat-theo-ngay';
import type { GioSo } from '@/lib/reports/theo-gio';
import { trangCskh, type NhanVienNgay } from '@/lib/shared/xuat-theo-ngay';
import { usePeriod } from './period-store';
import { ICON } from './icons';
import { PancakeReference } from './pancake-reference';
import { SaleSegmentBlock } from './sale-segment-block';
import { SaleNguonBlock } from './sale-nguon-block';
import {
  METRIC_DEFS,
  cancelRateOf,
  closeRateBase,
  closeRateOf,
  closeRateTop,
  returnRateOf,
} from '@/lib/reports/metrics';
import { useMetricSettings } from './metric-settings';
import { useMemo, useState, type ReactNode } from 'react';
import { setNavHint, takeNavHint } from './nav-focus';
import { SEGMENT_HINT, segmentFromHint } from '@/lib/shared/drill-hint';
import { PRODUCT_SEGMENTS } from '@/lib/pancake/order-segments';
import { PosTile } from './pos-badge';
import { CskhFocusBar, useCskhFocus } from './cskh-focus';
import {
  CskhOriginBlock,
  RateCells,
  SaleGroupBlock,
  type StaffRates,
  useTagPref,
} from './product-group-blocks';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Layers,
  Megaphone,
  PhoneCall,
  Receipt,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { POS } from '@/lib/shared/report-model';
import { PeriodToolbar, PosChips, type OverviewReport } from './overview-view';
import { DataMoiTile } from './data-moi-tile';
import { GlobalStatusFilter } from './status-filter';
import { useBarOwns } from './dang-xem-bar';
import { parseStatus } from '@/lib/pancake/order-status';
import { useOrderStatus } from './status-store';
import { LazyBlock } from './lazy-block';
import { TopBoPhan } from './top-bo-phan';
import { useApi, useUrlLoc } from './use-api';
import { unitFor, useHrUnit, withUnit, useMktTeam } from './team-store';
import { PeriodBars, TrendNotes } from './overview-trends';
import { StaleChip } from './stale-chip';
import { TeamKpiProgress } from './team-kpi-progress';
import { KhiMo, useMo } from './quyen-xem';
import { TOI_GIAN } from './tg/co';
import { TuMktTuUp } from './tg/hai-ben';
import { ManBoPhan, duNgay } from './tg/bo-phan';
import { duGio, trucGio } from './tg/gio';
import { ChoTai, DsThanh, HangSo, The, TheTab } from './tg/manh';
import { VaoKhe } from './tg/khe';
import { Th,
  ChartCard,
  EmptyState,
  ErrorBox,
  KpiCard,
  PageHeader,
  SkeletonKpis,
  SkeletonTable,
  SortTh,
  TableWrap,
  DeltaPill,
  delta,
  dmy,
  money,
  pct,
  posName,
  posVar,
  short,
  shortMoney,
  useSort,
  vi,
} from './ui-kit';
import type { DuToi } from '@/lib/reports/du-toi';

type Team = 'sale' | 'cskh';
type Metrics = OverviewReport['current']['total'];
type Calls = {
  staff: {
    authorId: string;
    notes: number;
    // Số cuộc theo luật 30/11/2026 (lib/reports/calls-rules.ts); bản cũ lưu trên trình duyệt chưa có thì lấy số ghi chú.
    cuoc?: number;
    customers: number;
    activeDays: number;
  }[];
  period: { days: string[] };
  coverage?: { duToi?: DuToi | null };
};
const TITLE: Record<Team, string> = {
  sale: 'Tổng quan Sale',
  cskh: 'Tổng quan CSKH',
};
const SUB: Record<Team, string> = {
  sale: 'Tình hình kinh doanh của đội Sale: doanh thu, đơn chốt, tỷ lệ chốt trên đơn được chia, đơn chốt theo nhóm sản phẩm',
  cskh: 'Tình hình kinh doanh của đội CSKH: doanh thu, đơn chốt, tự ups và từ MKT, cuộc gọi, nhóm sản phẩm',
};

export function TeamOverviewView({
  team,
  onNavigate,
  kpi = false,
}: {
  team: Team;
  onNavigate: (view: string) => void;
  /** Chủ hệ thống: hiện tiến độ KPI tháng ở đầu trang. */ kpi?: boolean;
}) {
  const ms = useMetricSettings();
  // Kỳ này và kỳ trước đều 0: không in "0,0% so kỳ trước" (G1b bước 4, 06/12/2026).
  const dlt = (a: number, b: number | null | undefined) => (!a && !b ? null : delta(a, b));
  const cancelRate = (m: Metrics) => cancelRateOf(m);
  const returnRate = (m: Metrics) => returnRateOf(m, ms.returnBase);
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const barStatus = useBarOwns('trang-thai');
  const [posIds, setPosIds] = usePosIds();
  const status = parseStatus(useOrderStatus());
  const focus = useCskhFocus();
  const focusId = team === 'cskh' ? (focus?.id ?? null) : null;
  // Đang chọn một team của bộ phận này (thanh trên cùng): mọi số trên trang chỉ tính người thuộc team đó.
  const unit = unitFor(useHrUnit(), team);
  const mktLens = useMktTeam();
  // Bấm số ở Tổng quan POS khi đang lọc nhóm đơn: giữ nhóm đó cho báo cáo chính của trang (đánh giá 21/10/2026), có nút bỏ lọc.
  const [segment, setSegment] = useState(() => segmentFromHint(takeNavHint(SEGMENT_HINT)));
  const q = useMemo(
    () =>
      new URLSearchParams(withUnit('/?'+new URLSearchParams({
        start,
        end,
        posIds: posIds.join(','),
        team,
        ...(focusId ? { employeeIds: focusId } : {}),
        ...(unit && !unit.branchOnly ? { hrTeam: unit.id } : {}),
      }).toString(), unit).split('?')[1]),
    [start, end, posIds, team, focusId, unit],
  );
  const api = useApi<OverviewReport & { forecast?: MonthForecast | null; packedStaff?: PackedSeller[] }>(
    useMemo(
      () => `/api/reports/overview?${q}&groupBy=day&compare=previous&forecast=month${segment ? `&productSegment=${segment}` : ''}${TOI_GIAN && start === end ? '&gio=1' : ''}`,
      [q, segment, start, end],
    ),
  );
  // File Excel CSKH theo ngày (anh Vũ 29/12/2026): cùng bộ lọc với bảng nhân viên trên trang, chỉ gọi máy chủ khi bấm.
  const urlNgay = useUrlLoc(team === 'cskh' ? `/api/reports/overview?${q}&theoNgay=1${segment ? `&productSegment=${segment}` : ''}` : null);
  const locNgay = [locPos(posIds), 'Bộ phận: CSKH', unit ? unit.name : '', focusId ? `Nhân viên: ${focus!.name}` : '', segment ? `Nhóm đơn: ${PRODUCT_SEGMENTS[segment]}` : '', `đơn chốt = ${status.label.toLowerCase()}`, mktLens ? `team MKT: ${mktLens.name}` : ''].filter(Boolean).join(' · ');
  // Đơn chốt theo nhóm sản phẩm (cùng lời gọi với bảng Chốt theo nhóm sản phẩm bên dưới).
  // Theo từng thẻ đơn (nhãn dòng sản phẩm trên Pancake), không gộp "Khác" (29/09/2026).
  // CSKH mặc định ẩn thẻ đơn (12/10/2026): khi ẩn thì bỏ thẻ KPI theo thẻ đơn và không tải số thẻ.
  const [tagPref] = useTagPref(team);
  const showTags = tagPref === 'show' && !mktLens;
  type GroupCell = { closed: number; closedNet: number; created: number };
  const groupsApi = useApi<{
    untagged?: { closed: number; created: number };
    groups: (GroupCell & { label: string })[];
    staff: {
      sellerId: string;
      untagged?: { closed: number; created: number };
      byGroup: Record<string, GroupCell>;
    }[];
  }>(
    !showTags || TOI_GIAN // giao diện tối giản: bảng Thẻ đơn nằm trong khối Nhân viên, không tải riêng
      ? null
      : withUnit(
          `/api/reports/product-groups?${new URLSearchParams({ start, end, posIds: posIds.join(','), team, dim: 'tag', basis: 'both', by: 'seller' })}`,
          unit,
        ),
  );
  const groupCounts = useMemo(() => {
    const d = groupsApi.data;
    if (!d || !showTags) return null;
    const me = focusId ? d.staff.find((x) => x.sellerId === focusId) : null;
    const pick = (g: GroupCell & { label: string }) =>
      focusId
        ? (me?.byGroup[g.label] ?? { closed: 0, closedNet: 0, created: 0 })
        : g;
    return d.groups
      .map((g) => ({ label: g.label, ...pick(g) }))
      .filter((g) => g.closed || g.created);
  }, [groupsApi.data, focusId, showTags]);
  const tagChips = (items: { label: string; n: number }[], total: number) => (
    <span className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
      {items
        .filter((x) => x.n)
        .map((x) => (
          <span key={x.label} className="whitespace-nowrap">
            <b className="font-semibold text-ink-2">{x.label}</b>{' '}
            {vi.format(x.n)}
            {total ? ` (${pct((x.n / total) * 100, 0)})` : ''}
          </span>
        ))}
    </span>
  );
  const callsApi = useApi<Calls>(
    team === 'cskh' && !mktLens ? `/api/reports/calls?${q}` : null,
  );
  const report = api.data,
    cur = report?.current.total,
    prev = report?.compare?.total ?? null;
  // Biểu đồ trong ô số (anh Vũ 21/10/2026): theo ngày, kỳ này đặt cạnh ngày cùng thứ tự của kỳ trước. Kỳ một ngày thì không vẽ.
  const daily = (pick: (closedNet: number, closedOrders: number) => number) => {
    const sum = (rows: { bucket: string; closedNet: number; closedOrders: number }[]) => {
      const m = new Map<string, [number, number]>();
      for (const r of rows) { const v = m.get(r.bucket) ?? [0, 0]; v[0] += r.closedNet; v[1] += r.closedOrders; m.set(r.bucket, v); }
      return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([day, [net, n]]) => ({ day, v: pick(net, n) }));
    };
    const now = sum(report?.current.series ?? []), before = sum(report?.compare?.series ?? []);
    return start === end ? null : now.map((p, i) => ({ label: p.day, actual: p.v, previous: before[i]?.v ?? 0 }));
  };
  const today = todayVn(), mo = useMo();
  const forecast = start === today.slice(0, 7) + '-01' && end === today ? report?.forecast : null;
  const days = useMemo(() => {
    const m = new Map<string, { day: string; net: number; orders: number }>();
    for (const r of report?.current.series ?? []) {
      const d = m.get(r.bucket) ?? { day: r.bucket, net: 0, orders: 0 };
      d.net += r.closedNet;
      d.orders += r.closedOrders;
      m.set(r.bucket, d);
    }
    return [...m.values()]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((d) => ({ ...d, netM: Math.round(d.net / 1e5) / 10 }));
  }, [report]);
  const staffSort = useSort<
    'name' | 'closedOrders' | 'closedNet' | 'averageOrder' | 'rate' | 'ret' | 'cancel' | 'packedNet' | 'packedShare'
  >('closedNet');
  const staff = useMemo(
    () =>
      [...(report?.current.byEmployee ?? [])]
        .filter((r) => r.sellerId)
        .map((r) => { const packed = report?.packedStaff?.find((p) => p.sellerId === r.sellerId); return { ...r, packedNet: packed?.packedNet, packedShare: packed && r.closedNet ? packed.packedNet / r.closedNet * 100 : null }; })
        .sort((a, b) => {
          const v = (r: typeof a) =>
            staffSort.key === 'name'
              ? 0
              : staffSort.key === 'rate'
                ? (closeRateOf(r, ms.rateBase) ?? -1)
                : staffSort.key === 'cancel'
                  ? (cancelRate(r) ?? -1)
                  : staffSort.key === 'ret'
                  ? (returnRateOf(r, ms.returnBase) ?? -1)
                  : ((r[staffSort.key] ?? -1) as number);
          const c =
            staffSort.key === 'name'
              ? a.name.localeCompare(b.name, 'vi')
              : v(a) - v(b);
          return staffSort.desc ? -c : c;
        }),
    [report, staffSort.key, staffSort.desc, team, ms.rateBase, ms.returnBase],
  );
  // Cột Hoàn, Hủy ở bảng Từng nhân viên Sale: cùng cách tính hai ô Hoàn, Hủy đầu trang (khóa '' = tổng).
  const staffRates = useMemo(() => {
    const map: StaffRates = new Map((report?.current.byEmployee ?? []).filter((r) => r.sellerId).map((r) => [r.sellerId, rateCellValue(r, ms.returnBase, r.name)]));
    if (report) map.set('', rateCellValue(report.current.total, ms.returnBase, 'Tổng'));
    return map;
  }, [report, ms.returnBase]);
  const origins = report?.origins ?? [];
  const packedNet = report?.packedStaff?.reduce((n, r) => n + r.packedNet, 0);
  const self = origins
    .filter((o) => !o.marketerId)
    .reduce((a, o) => ({ n: a.n + o.closedOrders, net: a.net + o.closedNet }), {
      n: 0,
      net: 0,
    });
  const mkt = origins
    .filter((o) => o.marketerId)
    .reduce((a, o) => ({ n: a.n + o.closedOrders, net: a.net + o.closedNet }), {
      n: 0,
      net: 0,
    });
  const calls = callsApi.data
    ? callsApi.data.staff
        .filter((s) => !focusId || s.authorId === focusId)
        .reduce(
          (a, s) => ({
            notes: a.notes + s.notes,
            calls: a.calls + (s.cuoc ?? s.notes),
            customers: a.customers + s.customers,
            people: a.people + (s.notes ? 1 : 0),
            personDays: a.personDays + s.activeDays,
          }),
          { notes: 0, calls: 0, customers: 0, people: 0, personDays: 0 },
        )
    : null;
  const periodLabel = `${dmy(start)} – ${dmy(end)}`;
  // Mỗi con số ghi rõ phạm vi (27/11/2026): doanh thu / đơn chốt theo ngày tạo đơn.
  const statusNote = status.isDefault
    ? 'đơn đã xác nhận trở đi, theo ngày tạo đơn'
    : `trạng thái: ${status.label.toLowerCase()}, theo ngày tạo đơn`;
  const rateOf = (m: Metrics) =>
    team === 'sale' ? closeRateOf(m, ms.rateBase) : closeRateOf(m, ms.rateBase);
  const tip = (definition: string, current: string, previous?: string) => ({
    period: periodLabel,
    current,
    ...(previous ? { previous, previousLabel: 'Kỳ trước' } : {}),
    definition,
  });

  const kXuatNgay = team === 'cskh' && <NutXuatTheoNgay start={start} end={end} disabled={!report?.current.byEmployee.length} tenFile={`cskh-theo-ngay_${start}_${end}.xlsx`}
              tai={async (lay) => trangCskh({ rows: (await lay<{ rows: NhanVienNgay[] }>(urlNgay!)).rows, giu: posIds.length > 1 ? staff.flatMap((r) => report!.current.byEmployeePos.filter((x) => x.sellerId === r.sellerId)) : staff.map((r) => ({ sellerId: r.sellerId, posId: '' })), tachPos: posIds.length > 1, start, end, tenPos: posName, loc: locNgay })} />;
  const kBang = cur && report && (
          <ChartCard
            icon={Users}
            title={`Theo nhân viên · ${staff.length} người`}
            subtitle="Bấm tiêu đề cột để sắp xếp"
            action={
              <button
                type="button"
                className="btn sm"
                onClick={() => onNavigate('compare')}
              >
                So sánh nhân viên
                <ArrowRight size={13} />
              </button>
            }
          >
            {staff.length ? (
              <TableWrap minWidth={720} maxHeight="36rem" stickyFirst>
                <table className="tbl">
                  <thead>
                    <tr>
                      <Th className="w-8">#</Th>
                      <SortTh
                        k="name"
                        label="Nhân viên"
                        sort={staffSort}
                        align="left"
                      />
                      <SortTh
                        k="closedNet"
                        label="Doanh thu"
                        sort={staffSort}
                      />
                      <SortTh
                        k="closedOrders"
                        label="Đơn chốt"
                        sort={staffSort}
                      />
                      <SortTh k="averageOrder" label="AOV" title="Doanh thu ÷ đơn chốt" sort={staffSort} />
                      {team === 'sale' && <><SortTh k="packedNet" label="DT đóng hàng trở đi" title={PACKED_HELP} sort={staffSort} /><SortTh k="packedShare" label="% DT đóng hàng" title={PACKED_HELP} sort={staffSort} /></>}
                      {team === 'sale' && <SortTh k="rate" label="Tỷ lệ chốt" sort={staffSort} />}
                      <SortTh k="ret" label="Hoàn" title="Đỏ từ 7%, vàng từ 5%, xanh dưới 5%" sort={staffSort} />
                      <SortTh k="cancel" label="Hủy" title="Đỏ từ 7%, vàng từ 5%, xanh dưới 5%" sort={staffSort} />
                      <Th>Tỷ trọng doanh thu</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.map((r, i) => (
                      <tr key={r.sellerId}>
                        <td className="num text-[11px] text-ink-4">{i + 1}</td>
                        <td className="text-left font-medium text-ink">
                          <StaffName id={r.sellerId} name={r.name} />
                          {r.department && (
                            <span className="block text-[11px] font-normal text-ink-3">
                              {r.department}
                            </span>
                          )}
                        </td>
                        <td className="n">{shortMoney(r.closedNet)}</td>
                        <td className="n">{vi.format(r.closedOrders)}</td>
                        <td className="n">{shortMoney(r.averageOrder)}</td>
                        {team === 'sale' && <><td className="n"><PackedRevenue params={new URLSearchParams({ ...Object.fromEntries(q), employeeIds: r.sellerId })} net={r.packedNet} /></td><td className="n" title={PACKED_HELP}>{pct(r.packedShare)}</td></>}
                        {team === 'sale' && (
                          <td className="n">
                            {r.assignedHidden ? '—' : pct(rateOf(r))}
                          </td>
                        )}
                        <RateCells v={staffRates.get(r.sellerId)} />
                        <td>
                          <span
                            className="block h-2 rounded-full bg-[var(--primary)]"
                            style={{
                              width: `${Math.max(2, cur.closedNet ? (r.closedNet / cur.closedNet) * 140 : 0)}px`,
                            }}
                            title={pct(
                              cur.closedNet
                                ? (r.closedNet / cur.closedNet) * 100
                                : null,
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {staff.length > 1 &&
                    (() => {
                      const net = staff.reduce((t, r) => t + r.closedNet, 0),
                        closed = staff.reduce((t, r) => t + r.closedOrders, 0);
                      const top = staff.reduce(
                          (t, r) => t + closeRateTop(r, ms.rateBase),
                          0,
                        ),
                        den = staff.reduce(
                          (t, r) => t + closeRateBase(r, ms.rateBase),
                          0,
                        );
                      // Dòng tổng Hoàn, Hủy: cộng số đơn và doanh số của những người trong bảng rồi tính như từng người.
                      const totalRates = rateCellValue(sumRateInputs(staff), ms.returnBase, `Tổng · ${vi.format(staff.length)} người`);
                      return (
                        <tfoot>
                          <tr>
                            <td />
                            <td className="text-left">
                              Tổng · {vi.format(staff.length)} người
                            </td>
                            <td className="n">{shortMoney(net)}</td>
                            <td className="n">{vi.format(closed)}</td>
                            <td className="n">
                              {shortMoney(closed ? net / closed : null)}
                            </td>
                            {team === 'sale' && <><td className="n"><PackedRevenue params={q} net={report.packedStaff ? staff.reduce((n, r) => n + (r.packedNet ?? 0), 0) : undefined} /></td><td className="n" title={PACKED_HELP}>{pct(net && report.packedStaff ? staff.reduce((n, r) => n + (r.packedNet ?? 0), 0) / net * 100 : null)}</td></>}
                            {team === 'sale' && (
                              <td className="n">
                                {staff.some((r) => r.assignedHidden)
                                  ? '—'
                                  : pct(den ? (top / den) * 100 : null)}
                              </td>
                            )}
                            <RateCells v={totalRates} />
                            <td className="text-[11px] font-normal text-ink-3">
                              {pct(
                                cur.closedNet
                                  ? (net / cur.closedNet) * 100
                                  : null,
                                0,
                              )}{' '}
                              doanh thu bộ phận
                            </td>
                          </tr>
                        </tfoot>
                      );
                    })()}
                </table>
              </TableWrap>
            ) : (
              <EmptyState text="Chưa có nhân viên nào có số trong kỳ." />
            )}
          </ChartCard>
  );
  const kNhomSale = cur && report && (<SaleGroupBlock id="chot-theo-nhom-san-pham" start={start} end={end} posIds={posIds} rates={staffRates}
              common={overviewStaffCommon(report.current.byEmployee, report.packedStaff, ms.rateBase, cur?.closedNet ?? 0)} deptNet={cur?.closedNet ?? 0}
              renderPacked={(id, net) => <PackedRevenue params={id ? new URLSearchParams({ ...Object.fromEntries(q), employeeIds: id }) : q} net={net} />}
              onCompare={() => onNavigate('compare')} />);
  const kNhomCskh = cur && report && (<SaleGroupBlock
              start={start}
              end={end}
              posIds={posIds}
              team="cskh"
              // Bảng gộp CSKH (Đầu não 27/11/2026): MỌI cột theo người bán, cùng nguồn ô Doanh thu đầu trang (trước đây cột riêng theo NV chăm sóc
              // nên một dòng có Tiền khách trả lớn hơn Doanh thu). Muốn quay về NV chăm sóc: đặt lại by="care" và bỏ common.
              by="seller"
              focusId={focusId}
              donCu={!segment && !mktLens}
              rates={staffRates}
              common={overviewStaffCommon(report.current.byEmployee, undefined, ms.rateBase, cur?.closedNet ?? 0)}
              deptNet={cur?.closedNet ?? 0}
              onCompare={() => onNavigate('compare')}
              title="Đơn theo nhóm sản phẩm · từng nhân viên CSKH"
              plainTitle="Từng nhân viên CSKH"
              plainSubtitle="Đơn chốt trong kỳ của từng nhân viên CSKH theo người bán trên đơn, cùng số ô Doanh thu đầu trang · bấm số để xem từng đơn"
              subtitle="Đơn chốt trong kỳ của từng nhân viên CSKH theo người bán trên đơn, cùng số ô Doanh thu đầu trang; cột thẻ đơn xếp theo sản phẩm của CHÍNH đơn đó · bấm số để xem từng đơn"
            />);

  if (TOI_GIAN) {
    const chuKy = `${dmy(start)} – ${dmy(end)}`, nhan = cur ? cur.receivedNet ?? cur.groups.delivered.net : 0;
    const day = duNgay(start, end, today, days), tb = day.length ? day.reduce((n, r) => n + r.v, 0) / day.length : 0, cao = day.reduce((a, r) => r.v > a.v ? r : a, { day: '', v: 0 });
    const motNgay = start === end, gio = motNgay ? report?.gio : undefined, truc = gio && trucGio(gio, start === today);
    const cot = (lay: (r: (typeof day)[number]) => number, theoGio: (r: GioSo) => number) => gio && truc ? duGio(gio.nay, truc.dau, truc.den, theoGio) : day.slice(-14).map(lay);
    const truoc = (v: string | undefined) => v ? <span className="r"><span>Kỳ trước</span><span className="num">{v}</span></span> : null;
    const cuaHang = [...(report?.current.byPos ?? [])].sort((a, b) => b.closedNet - a.closedNet), lonNhat = cuaHang[0]?.closedNet || 1;
    const topDuoc = !focusId && !mktLens && !segment && mo(`/api/top?boPhan=${team}`);
    const r = cur && team === 'sale' ? closeRateOf(cur, ms.rateBase) : null, pr = prev && team === 'sale' ? closeRateOf(prev, ms.rateBase) : null;
    const xem = (o: { mo: string; dinhNghia: string; truoc?: string; them?: ReactNode }) => <><b>{o.mo}</b>{truoc(o.truoc)}{o.them}<span className="block">{o.dinhNghia}</span></>;
    return (
      <div aria-busy={api.loading && !!report}>
        <PageHeader eyebrow={chuKy} title={unit ? `${TITLE[team]} · ${unit.name}` : TITLE[team]} subtitle={`Chỉ tính bộ phận ${team === 'sale' ? 'Sale' : 'CSKH'}, ${statusNote}`} actions={kXuatNgay || undefined} />
        <VaoKhe ten="cuoi">
          <StaleChip stale={api.stale} at={api.at} loading={api.loading} error={report ? api.error : null} onRetry={api.reload} />
          {segment && <button type="button" className="tg-vien-nho vang" title="Ô số, biểu đồ và bảng nhân viên tính theo nhóm này; các khối khác vẫn tính mọi nhóm. Bấm để bỏ lọc." onClick={() => setSegment(null)}>{PRODUCT_SEGMENTS[segment]} ×</button>}
        </VaoKhe>
        {team === 'cskh' && <CskhFocusBar />}
        {topDuoc && <TopBoPhan dept={team} id={team === 'sale' ? 'top-sale' : 'top-cskh'} start={start} end={end} posIds={posIds} />}
        {api.error && !report ? <ErrorBox error={api.error} onRetry={api.reload} /> : !cur || !report ? <ChoTai /> : <>
          <ManBoPhan gio={gio} homNay={start === today} soNgay={forecast ? new Date(+end.slice(0, 4), +end.slice(5, 7), 0).getDate() : day.length} ngay={day} forecast={forecast} phamVi={`Doanh thu, ${statusNote}. Đơn lên là mọi đơn tạo ra${team === 'sale' ? '; Số được chia chỉ đếm đơn đã chia cho người bán, có ngày hai số bằng nhau' : ''}.`}
            doanhThu={{ net: cur.closedNet, d: prev ? dlt(cur.closedNet, prev.closedNet) : null, i: <><p>{money(cur.closedNet)}{prev ? `, kỳ trước ${money(prev.closedNet)}` : ''}</p>{forecast?.targetPercent != null && <p>Đạt {pct(forecast.targetPercent)} mục tiêu tháng.</p>}<p>{report.definitions.revenue}</p></> }}
            bon={{
              chot: { so: vi.format(cur.closedOrders), d: prev ? dlt(cur.closedOrders, prev.closedOrders) : null, day: cot((x) => x.don ?? 0, (x) => x.don), goi: xem({ mo: `${vi.format(cur.closedOrders)} đơn`, truoc: prev ? vi.format(prev.closedOrders) : undefined, dinhNghia: report.definitions.closed,
                them: <><span className="r"><span>Khách</span><span className="num">{vi.format(cur.closedCustomers ?? 0)}</span></span><span className="r"><span>Sản phẩm</span><span className="num">{vi.format(cur.closedQuantity)}</span></span></> }) },
              aov: { so: cur.averageOrder ? short(cur.averageOrder) : '—', d: prev?.averageOrder && cur.averageOrder ? dlt(cur.averageOrder, prev.averageOrder) : null, day: cot((x) => x.don ? x.v / x.don : 0, (x) => x.don ? x.net / x.don : 0),
                goi: xem({ mo: money(cur.averageOrder), truoc: prev ? money(prev.averageOrder) : undefined, dinhNghia: 'Doanh thu ÷ đơn chốt.', them: <span className="r"><span>Đơn đã giao</span><span className="num">{shortMoney(cur.deliveredAverage)}</span></span> }) },
              ...(team === 'sale' ? {
                loai: 'sale' as const,
                tiLe: { so: pct(r), lop: closeRateClass(r), d: r != null && pr != null ? r - pr : null, phanTram: r, goi: xem({ mo: `${vi.format(closeRateTop(cur, ms.rateBase))} ÷ ${vi.format(closeRateBase(cur, ms.rateBase))} ${ms.rateBase === 'assigned' ? 'đơn được chia' : 'đơn lên'}`, truoc: pr != null ? pct(pr) : undefined, dinhNghia: METRIC_DEFS.rate(ms.rateBase).def }) },
                chia: { so: vi.format(cur.assignedOrders), d: prev ? dlt(cur.assignedOrders, prev.assignedOrders) : null, day: gio && cot(() => 0, (x) => x.chia), goi: xem({ mo: `${vi.format(cur.assignedOrders)} đơn được chia`, truoc: prev ? vi.format(prev.assignedOrders) : undefined, dinhNghia: METRIC_DEFS.rate('assigned').def }) },
              } : {
                loai: 'cskh' as const,
                khach: { so: vi.format(cur.closedCustomers ?? 0), d: prev?.closedCustomers ? dlt(cur.closedCustomers ?? 0, prev.closedCustomers) : null, goi: xem({ mo: `${vi.format(cur.closedCustomers ?? 0)} khách`, truoc: prev ? vi.format(prev.closedCustomers ?? 0) : undefined, dinhNghia: 'Số điện thoại khác nhau có đơn chốt.' }) },
                hang: { so: vi.format(cur.closedQuantity), d: prev ? dlt(cur.closedQuantity, prev.closedQuantity) : null, day: gio && cot(() => 0, (x) => x.sl), goi: xem({ mo: `${vi.format(cur.closedQuantity)} sản phẩm`, truoc: prev ? vi.format(prev.closedQuantity) : undefined, dinhNghia: 'Số lượng trong đơn chốt.' }) },
              }),
            }}
            haiBen={team === 'cskh' ? <TuMktTuUp mkt={mkt} self={self} soUrl={`/api/reports/overview?${q}&soNguon=1`} onMo={() => onNavigate('origin')} /> : undefined}
            top={topDuoc ? null
              : <The ten="Nhân viên" lop="tg-viec" i="Xếp theo doanh thu, theo bộ lọc đang chọn."><DsThanh ds={[...staff].sort((a, b) => b.closedNet - a.closedNet).slice(0, 6).map((x, _, l) => ({ key: x.sellerId, ten: x.name, so: short(x.closedNet), ti: x.closedNet / (l[0].closedNet || 1) * 100, goi: `${vi.format(x.closedOrders)} đơn chốt` }))} /></The>}
            tk={[
              ...(motNgay ? [] : [{ ten: 'Một ngày', so: short(tb), goi: 'Trung bình một ngày trong kỳ' }, { ten: 'Cao nhất', so: cao.v ? short(cao.v) : '—', goi: cao.v ? `Ngày ${dmy(cao.day)}` : undefined }]),
              { ten: 'Đơn lên', so: vi.format(cur.orders), goi: `${shortMoney(cur.net)}, ${vi.format(cur.groups.new.orders)} đơn còn mới${prev ? `. Kỳ trước ${vi.format(prev.orders)} đơn` : ''}. ${report.definitions.basis}` },
              ...(forecast && forecast.revenue > 0 ? [{ ten: 'Dự báo tháng', so: short(forecast.revenue), goi: 'Theo tốc độ từ đầu tháng' }] : []),
            ]}
            cuaHang={cuaHang.map((p) => { const x = report.compare?.byPos.find((y) => y.posId === p.posId); return { key: p.posId, ten: posName(p.posId), so: short(p.closedNet), ti: p.closedNet / lonNhat * 100, goi: <><b>{posName(p.posId)}</b>
              {([['Đơn chốt', vi.format(p.closedOrders)], ['Đơn lên', vi.format(p.orders)], ['Đơn trung bình', shortMoney(p.averageOrder)], ...(team === 'cskh' ? [] : [['Tỷ lệ chốt', pct(rateOf(p))]]), ['Hoàn', pct(returnRate(p))], ['Hủy', pct(cancelRate(p))], ['Tỷ trọng', pct(cur.closedNet ? p.closedNet / cur.closedNet * 100 : null)], ...(x ? [['So kỳ trước', <DeltaPill key="d" variant="plain" value={dlt(p.closedNet, x.closedNet)} />]] : [])] as [string, ReactNode][]).map(([k, v]) => <span key={k} className="r"><span>{k}</span><span className="num">{v}</span></span>)}</> }; })}
            sau={{ ten: team === 'sale' ? 'Sau chốt' : 'Chăm khách', ds: [
              ...(team === 'cskh' && !mktLens ? [{ ten: 'Cuộc gọi', so: calls ? vi.format(calls.calls) : '—', onClick: () => onNavigate('calls'), goi: `Đếm theo ghi chú Pancake${calls ? `, ${vi.format(calls.notes)} ghi chú` : ''}. Ghi chú cùng khách cách nhau dưới 30 phút tính một cuộc.${callsApi.data?.coverage?.duToi ? ` ${callsApi.data.coverage.duToi.chu}` : ''}` }] : []),
              { id: `${team}-received`, ten: 'Đã nhận', so: short(nhan), phu: pct(cur.closedNet ? nhan / cur.closedNet * 100 : null, 0), onClick: () => { setNavHint({ 'raw.group': 'delivered' }); onNavigate('raw-orders'); }, goi: xem({ mo: `${vi.format(cur.receivedOrders ?? cur.groups.delivered.orders)} đơn, ${money(nhan)}`, truoc: prev ? money(prev.receivedNet ?? prev.groups.delivered.net) : undefined, dinhNghia: 'Tiền các đơn trong doanh thu mà khách đã nhận.' }) },
              ...(team === 'sale' ? [{ id: 'sale-packed', ten: 'Đóng hàng', so: <PackedRevenue params={q} net={packedNet} />, phu: pct(packedNet != null && cur.closedNet ? packedNet / cur.closedNet * 100 : null, 0), goi: PACKED_HELP }] : []),
              { ten: 'Hoàn', so: pct(returnRate(cur)), lop: returnRateClass(returnRate(cur)), phu: `${vi.format(cur.groups.returned.orders)} đơn`, goi: METRIC_DEFS.returned(ms.returnBase).def },
              { ten: 'Hủy', so: pct(cancelRate(cur)), lop: cancelRateClass(cancelRate(cur)), phu: `${vi.format(cur.groups.cancelled.orders)} đơn`, goi: `${shortMoney(cur.groups.cancelled.net)}. ${METRIC_DEFS.cancelled.def}` },
            ] }} />
          <TheTab ids={{ 'chot-theo-nhom-san-pham': 'nhan-vien', 'du-doan-khuyen-nghi': 'du-doan' }} tabs={[
            { id: 'nhan-vien', ten: 'Nhân viên', noi: mktLens ? kBang : team === 'sale' ? kNhomSale : kNhomCskh },
            team === 'cskh' && !mktLens && { id: 'cuoc-goi', ten: 'Cuộc gọi', noi: calls ? <HangSo ds={[
              { ten: 'Cuộc gọi', so: vi.format(calls.calls), onClick: () => onNavigate('calls') }, { ten: 'Khách đã gọi', so: vi.format(calls.customers) }, { ten: 'Người gọi', so: vi.format(calls.people) },
              { ten: 'Một người một ngày', so: calls.personDays ? vi.format(Math.round(calls.calls / calls.personDays)) : '—' }, { ten: 'Ghi chú', so: vi.format(calls.notes) }]} /> : callsApi.error ? <ErrorBox error={callsApi.error} onRetry={callsApi.reload} /> : <SkeletonTable rows={2} cols={3} /> },
            team === 'cskh' && !mktLens && { id: 'lan-dau', ten: 'Mua lần đầu', noi: <CskhOriginBlock start={start} end={end} posIds={posIds} focusId={focusId} /> },
            team === 'sale' && !mktLens && { id: 'nhom', ten: 'Nhóm sản phẩm', noi: <SaleSegmentBlock q={q.toString()} periodLabel={periodLabel} /> },
            team === 'sale' && !mktLens && !focusId && { id: 'nguon', ten: 'Nguồn', noi: <SaleNguonBlock q={q.toString()} periodLabel={periodLabel} /> },
            team === 'sale' && !focusId && !mktLens && mo('/api/reports/trend-cards') && { id: 'xu-huong', ten: 'Xu hướng', noi: <TrendNotes depts={[team]} team={team} /> },
            kpi && team === 'cskh' && !mktLens && { id: 'kpi', ten: 'KPI', noi: <TeamKpiProgress team="cskh" focusId={focusId} onOpen={() => onNavigate('cskh-kpi')} /> },
            !focusId && mo('/api/reports/advisor') && { id: 'du-doan', ten: 'Dự đoán', noi: <AdvisorPanel dept={team} /> },
            team === 'sale' && mo('/api/reports/data-moi') && { id: 'data-moi', ten: 'Data mới', noi: <DataMoiTile posIds={posIds} /> },
            !focusId && !mktLens && mo('/api/reports/pancake-ref') && { id: 'pancake', ten: 'Pancake', noi: <PancakeReference posIds={posIds} start={start} end={end} title="Số tham chiếu Pancake · cả cửa hàng" note="Mọi đơn của cửa hàng đang chọn, mọi bộ phận, như màn Thống kê Pancake." /> },
          ]} />
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${dmy(start)}/${start.slice(0, 4)} – ${dmy(end)}/${end.slice(0, 4)}`}
        title={unit ? `${TITLE[team]} · ${unit.name}` : TITLE[team]}
        subtitle={SUB[team]}
        actions={
          <>
            <StaleChip
              stale={api.stale}
              at={api.at}
              loading={api.loading}
              error={report ? api.error : null}
              onRetry={api.reload}
            />
            {kXuatNgay}
          </>
        }
      />
      <PeriodToolbar
        preset={preset}
        start={start}
        end={end}
        onPreset={setPreset}
        onStart={setStart}
        onEnd={setEnd}
        loading={api.loading}
        onReload={api.reload}
        extra={barStatus ? undefined : <GlobalStatusFilter size="md" className="md:hidden" />}
      />
      <PosChips posIds={posIds} onChange={setPosIds} info={report?.pos} />
      {team === 'sale' && <KhiMo duong="/api/reports/data-moi"><DataMoiTile posIds={posIds} /></KhiMo>}
      {segment && (
        <output className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-primary/40 bg-tint px-3 py-2 text-[13px] text-ink">
          <span>Đang lọc nhóm đơn <b>{PRODUCT_SEGMENTS[segment]}</b> như ở Tổng quan POS: ô số, biểu đồ và bảng nhân viên tính theo nhóm này; các khối khác vẫn tính mọi nhóm.</span>
          <button type="button" className="link" onClick={() => setSegment(null)}>Bỏ lọc nhóm</button>
        </output>
      )}
      {team === 'cskh' && <CskhFocusBar />}
      {api.error && !report && (
        <ErrorBox error={api.error} onRetry={api.reload} />
      )}
      {!cur && !api.error && (
        <>
          <SkeletonKpis count={team === 'sale' ? 7 : 6} className={team === 'sale' ? 'lg:grid-cols-4 min-[112.5rem]:grid-cols-7' : 'lg:grid-cols-3 2xl:grid-cols-6'} />
          <ChartCard title="Theo ngày" subtitle="Đang tải…">
            <SkeletonTable rows={5} cols={5} />
          </ChartCard>
        </>
      )}
      {cur && report && (
        <>
          <div
            // Sale 7 ô (thêm DT đã nhận, 27/11/2026): từ 1800px (112.5rem, viết rem để Tailwind xếp đúng sau lg:) một hàng 7 cột; 1024–1799px lưới 4 cột, ô Doanh thu rộng 2 ô → hai hàng đủ chỗ, không ô trống.
            // CSKH 6 ô: 3 cột / 6 cột như cũ.
            className={`stagger grid grid-cols-2 gap-3 sm:gap-4 ${team === 'sale' ? 'lg:grid-cols-4 min-[112.5rem]:grid-cols-7' : 'lg:grid-cols-3 2xl:grid-cols-6'} transition-opacity`}
            aria-busy={api.loading}
          >
            <KpiCard
              className={team === 'sale' ? 'col-span-2 sm:col-span-2 lg:col-span-2 min-[112.5rem]:col-span-1' : ''}
              id={`${team}-revenue`}
              icon={ICON.revenue}
              tone="green"
              label={`Doanh thu ${team === 'sale' ? 'Sale' : 'CSKH'}`}
              value={shortMoney(cur.closedNet)}
              countUp
              rawValue={cur.closedNet}
              format={shortMoney}
              delta={prev ? dlt(cur.closedNet, prev.closedNet) : undefined}
              note={
                <>
                  <span className="block">Đơn chốt · {statusNote}</span>
                  {forecast && forecast.revenue > 0 && <span className="mt-1 block">
                    Dự báo cuối tháng: {shortMoney(forecast.revenue)}
                    {forecast.targetPercent != null && <span className="block">{pct(forecast.targetPercent)} mục tiêu · {shortMoney(forecast.target)}</span>}
                    <span className="block text-[11px]">dự báo theo tốc độ từ đầu tháng</span>
                  </span>}
                </>
              }
              tooltip={tip(
                report.definitions.revenue,
                money(cur.closedNet),
                prev ? money(prev.closedNet) : undefined,
              )}
            />
            {/* DT đã nhận (anh Vũ 27/11/2026): trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền. Bấm mở danh sách đơn Giao thành công,
                giữ kỳ, POS và bộ phận đang chọn (trang Đơn nguồn đọc cùng kho lọc). */}
            <KpiCard
              id={`${team}-received`}
              icon={ICON.revenue}
              tone="lime"
              label="DT đã nhận"
              value={shortMoney(cur.receivedNet ?? cur.groups.delivered.net)}
              delta={prev ? dlt(cur.receivedNet ?? cur.groups.delivered.net, prev.receivedNet ?? prev.groups.delivered.net) : undefined}
              note={`${pct(cur.closedNet ? (cur.receivedNet ?? cur.groups.delivered.net) / cur.closedNet * 100 : null, 0)} doanh thu · ${vi.format(cur.receivedOrders ?? cur.groups.delivered.orders)} đơn đã nhận`}
              onClick={() => { setNavHint({ 'raw.group': 'delivered' }); onNavigate('raw-orders'); }}
              tooltip={tip(
                'Trong các đơn tính doanh thu (cùng kỳ theo ngày tạo đơn, cùng bộ lọc), tổng tiền đơn đang ở Đã nhận / Đã thu tiền. Luôn không vượt doanh thu. Bấm để xem danh sách đơn.',
                money(cur.receivedNet ?? cur.groups.delivered.net),
                prev ? money(prev.receivedNet ?? prev.groups.delivered.net) : undefined,
              )}
            />
            <KpiCard
              id={`${team}-aov`}
              icon={ICON.aov}
              tone="teal"
              label="AOV"
              value={shortMoney(cur.averageOrder)}
              delta={
                prev?.averageOrder && cur.averageOrder
                  ? dlt(cur.averageOrder, prev.averageOrder)
                  : undefined
              }
              note={`Giao thành công TB ${shortMoney(cur.deliveredAverage)}`}
              chart={(() => { const s = daily((net, n) => n ? net / n : 0); return s && s.length > 1 ? <PeriodBars series={s} unit="money" kind="line" fill /> : undefined; })()}
              tooltip={tip(
                'Doanh thu ÷ đơn chốt.',
                money(cur.averageOrder),
                prev ? money(prev.averageOrder) : undefined,
              )}
            />
            <KpiCard
              id={`${team}-closed`}
              icon={ICON.closed}
              tone="blue"
              label="Đơn chốt"
              value={vi.format(cur.closedOrders)}
              countUp
              rawValue={cur.closedOrders}
              delta={
                prev ? dlt(cur.closedOrders, prev.closedOrders) : undefined
              }
              note={`${vi.format(cur.closedCustomers ?? 0)} khách · ${vi.format(cur.closedQuantity)} sản phẩm`}
              chart={(() => { const s = daily((_, n) => n); return s?.length ? <PeriodBars series={s} unit="orders" kind="cum" periodEnd={end} fill /> : undefined; })()}
              tooltip={{
                ...tip(
                  report.definitions.closed,
                  `${vi.format(cur.closedOrders)} đơn`,
                  prev ? `${vi.format(prev.closedOrders)} đơn` : undefined,
                ),
                rows: groupCounts
                  ?.filter((x) => x.closed)
                  .sort((a, b) => b.closed - a.closed)
                  .map((x): [string, string] => [
                    x.label,
                    `${vi.format(x.closed)} đơn${cur.closedOrders ? ` (${pct((x.closed / cur.closedOrders) * 100, 0)})` : ''}`,
                  ]),
              }}
            />
            {/* CSKH không xem tỷ lệ chốt (anh Vũ 31/10/2026). */}
            {team === 'sale' && (() => {
              const r = closeRateOf(cur, ms.rateBase),
                pr = prev ? closeRateOf(prev, ms.rateBase) : null,
                den = closeRateBase(cur, ms.rateBase);
              return (
                <KpiCard
                  id={`${team}-rate`}
                  icon={ICON.rate}
                  tone="purple"
                  label="Tỷ lệ chốt"
                  value={pct(r)}
                  valueClass={closeRateClass(r)}
                  note={`${vi.format(closeRateTop(cur, ms.rateBase))} đã chốt / ${vi.format(den)} ${ms.rateBase === 'assigned' ? 'đơn được chia' : 'đơn lên'}`}
                  delta={r != null && pr != null ? r - pr : undefined}
                  deltaLabel="điểm so kỳ trước"
                  progress={
                    den
                      ? { value: closeRateTop(cur, ms.rateBase), max: den }
                      : undefined
                  }
                  tooltip={tip(
                    METRIC_DEFS.rate(ms.rateBase).def,
                    pct(r),
                    pr != null ? pct(pr) : undefined,
                  )}
                />
              );
            })()}
            {team === 'cskh' ? (
              <>
                <KpiCard id="cskh-origin" icon={UserCheck} tone="green" label="Tự upsell" onClick={() => onNavigate('origin')}
                  value={vi.format(self.n)} unit="đơn" note={shortMoney(self.net)}
                  chart={<OriginShare n={self.n} net={self.net} totalN={self.n + mkt.n} totalNet={self.net + mkt.net} tone="var(--t-green)" />}
                  tooltip={tip('Đơn chốt có ô Marketer trống hoặc ghi người không thuộc MKT, trong kỳ và phạm vi đang chọn; doanh thu từ cùng các đơn đó.', vi.format(self.n) + ' đơn · ' + money(self.net))} />
                <KpiCard icon={Megaphone} tone="blue" label="Từ MKT" onClick={() => onNavigate('origin')}
                  value={vi.format(mkt.n)} unit="đơn" note={shortMoney(mkt.net)}
                  chart={<OriginShare n={mkt.n} net={mkt.net} totalN={self.n + mkt.n} totalNet={self.net + mkt.net} tone="var(--t-blue)" />}
                  tooltip={tip('Đơn chốt có ô Marketer ghi nhân viên MKT, trong kỳ và phạm vi đang chọn; doanh thu từ cùng các đơn đó.', vi.format(mkt.n) + ' đơn · ' + money(mkt.net))} />
              </>
            ) : (
              <>
                <KpiCard id="sale-packed" icon={ICON.revenue} tone="green" label="DT đóng hàng trở đi"
                  value={packedNet == null ? '—' : shortMoney(packedNet)}
                  note={<PackedRevenue params={q} net={packedNet} label="Xem danh sách đơn" />}
                  tooltip={tip(PACKED_HELP, packedNet == null ? '—' : money(packedNet))} />
                <KpiCard icon={ICON.orders} tone="gray" label="Số được chia"
                  value={vi.format(cur.assignedOrders)}
                  delta={prev ? dlt(cur.assignedOrders, prev.assignedOrders) : undefined}
                  note="Đơn được chia trong kỳ · POS và team đang chọn"
                  tooltip={tip(METRIC_DEFS.rate('assigned').def, vi.format(cur.assignedOrders) + ' đơn')} />
              </>
            )}
          </div>
          {!focusId && <KhiMo duong="/api/reports/advisor"><AdvisorPanel dept={team} /></KhiMo>}
          {/* Ô tự giãn lấp kín hàng, không để ô lẻ đứng một mình (anh Vũ 21/10/2026). */}
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
            {team === 'cskh' && !mktLens && (
              <KpiCard icon={PhoneCall} tone="gray" label="Cuộc gọi trong kỳ"
                className="!p-3 [&_.val]:!text-xl"
                value={calls ? vi.format(calls.calls) : '—'} loading={callsApi.loading && !calls}
                note={callsApi.error ? 'Không tải được ghi chú' : calls ? `Đếm theo ghi chú Pancake · ${vi.format(calls.notes)} ghi chú${callsApi.data?.coverage?.duToi ? ` · ${callsApi.data.coverage.duToi.chu}` : ''}` : 'Đếm theo ghi chú Pancake'}
                onClick={() => onNavigate('calls')}
                tooltip={tip('Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi. Ghi chú liền nhau cho cùng khách dưới 30 phút tính một cuộc; không nghe máy vẫn tính cuộc. Cùng số với trang Cuộc gọi.', calls ? `${vi.format(calls.calls)} cuộc từ ${vi.format(calls.notes)} ghi chú` : '—')} />
            )}
            <KpiCard
              icon={ICON.cancelled}
              tone="red"
              label="Hủy"
              className="!p-3 [&_.val]:!text-xl"
              value={pct(cancelRate(cur))}
              valueClass={cancelRateClass(cancelRate(cur))}
              note={`${vi.format(cur.groups.cancelled.orders)} đơn · ${shortMoney(cur.groups.cancelled.net)}`}
              invert
              tooltip={tip(
                METRIC_DEFS.cancelled.def,
                `${vi.format(cur.groups.cancelled.orders)} đơn`,
              )}
            />
            <KpiCard
              icon={ICON.returned}
              tone="orange"
              label="Hoàn"
              className="!p-3 [&_.val]:!text-xl"
              value={pct(returnRate(cur))}
              valueClass={returnRateClass(returnRate(cur))}
              note={`${vi.format(cur.groups.returned.orders)} đơn · giao TC ${vi.format(cur.groups.delivered.orders)}`}
              invert
              tooltip={tip(
                METRIC_DEFS.returned(ms.returnBase).def,
                `${vi.format(cur.groups.returned.orders)} đơn`,
              )}
            />
          </div>
          {!focusId && !mktLens && !segment && <LazyBlock id={team === 'sale' ? 'top-sale' : 'top-cskh'}><KhiMo duong={`/api/top?boPhan=${team}`}><TopBoPhan dept={team} id={team === 'sale' ? 'top-sale' : 'top-cskh'} start={start} end={end} posIds={posIds} /></KhiMo></LazyBlock>}
          {/* Bỏ số lặp (đợt S, 06/12/2026): Tổng quan CSKH bỏ khối theo kỳ (lặp doanh thu ở thẻ số phía trên). */}
          {!focusId && !mktLens && team !== 'cskh' && <KhiMo duong="/api/reports/trend-cards"><TrendNotes depts={[team]} team={team} /></KhiMo>}
          {kpi && team === 'cskh' && !mktLens && (
            <LazyBlock><TeamKpiProgress
              team="cskh"
              focusId={focusId}
              onOpen={() => onNavigate('cskh-kpi')}
            /></LazyBlock>
          )}
          {team === 'sale' && !mktLens && <SaleSegmentBlock q={q.toString()} periodLabel={periodLabel} />}
          {team === 'sale' && !mktLens && !focusId && <LazyBlock><SaleNguonBlock q={q.toString()} periodLabel={periodLabel} /></LazyBlock>}
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
            {showTags &&
              (() => {
                // Thay thẻ "Chi phí giảm giá + ship" (29/09/2026): đơn chốt theo từng thẻ đơn.
                const g = groupCounts;
                const d = groupsApi.data;
                const noTag = focusId
                  ? (d?.staff.find((x) => x.sellerId === focusId)?.untagged
                      ?.closed ?? 0)
                  : (d?.untagged?.closed ?? 0);
                return (
                  <KpiCard
                    icon={Layers}
                    tone="orange"
                    label="Đơn chốt theo thẻ đơn"
                    value={
                      g ? vi.format(Math.max(0, cur.closedOrders - noTag)) : '—'
                    }
                    unit="đơn có thẻ"
                    loading={!g && groupsApi.loading}
                    note={
                      g
                        ? tagChips(
                            g
                              .map((x) => ({ label: x.label, n: x.closed }))
                              .sort((a, b) => b.n - a.n),
                            cur.closedOrders,
                          )
                        : 'Đang tải thẻ đơn…'
                    }
                    tooltip={
                      g
                        ? {
                            period: periodLabel,
                            rows: g
                              .filter((x) => x.closed)
                              .sort((a, b) => b.closed - a.closed)
                              .map((x): [string, string] => [
                                x.label,
                                `${vi.format(x.closed)} đơn · ${shortMoney(x.closedNet)}`,
                              ]),
                            definition:
                              'Đơn chốt trong kỳ theo từng thẻ đơn trên Pancake (nhãn dòng sản phẩm, bỏ nhãn vận hành như đối soát, hẹn gọi…). Đơn gắn nhiều thẻ tính ở mỗi thẻ nên cộng lại có thể lớn hơn tổng. Đơn có thẻ = đơn chốt có ít nhất một nhãn dòng sản phẩm.',
                          }
                        : undefined
                    }
                  />
                );
              })()}
            <KpiCard
              icon={ICON.orders}
              tone="gray"
              label="Đơn lên trong kỳ"
              value={vi.format(cur.orders)}
              countUp
              rawValue={cur.orders}
              delta={prev ? dlt(cur.orders, prev.orders) : undefined}
              note={
                <>
                  {shortMoney(cur.net)} · {vi.format(cur.groups.new.orders)} còn
                  mới chưa chốt
                  {groupCounts &&
                    tagChips(
                      groupCounts
                        .map((x) => ({ label: x.label, n: x.created }))
                        .sort((a, b) => b.n - a.n),
                      cur.orders,
                    )}
                </>
              }
              tooltip={{
                ...tip(
                  report.definitions.basis,
                  `${vi.format(cur.orders)} đơn`,
                  prev ? `${vi.format(prev.orders)} đơn` : undefined,
                ),
                rows: groupCounts
                  ?.filter((x) => x.created)
                  .sort((a, b) => b.created - a.created)
                  .map((x): [string, string] => [
                    x.label,
                    `${vi.format(x.created)} đơn${cur.orders ? ` (${pct((x.created / cur.orders) * 100, 0)})` : ''}`,
                  ]),
              }}
            />
          </div>
          {/* Số cả cửa hàng: ẩn khi đang xem riêng một nhân viên để ảnh chụp không lộ số người khác. */}
          {!focusId && !mktLens && (
            <KhiMo duong="/api/reports/pancake-ref"><LazyBlock><PancakeReference
              posIds={posIds}
              start={start}
              end={end}
              title="Số tham chiếu Pancake · cả cửa hàng"
              note={`Toàn bộ đơn của POS đang chọn (mọi bộ phận), như màn Thống kê Pancake · % so kỳ trước`}
            /></LazyBlock></KhiMo>
          )}

          {team === 'cskh' && !mktLens && (
            <div className="grid gap-4">
              <ChartCard
                icon={PhoneCall}
                title="Cuộc gọi"
                subtitle={`Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi · ${periodLabel}`}
                action={
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => onNavigate('calls')}
                  >
                    Chi tiết cuộc gọi
                    <ArrowRight size={13} />
                  </button>
                }
              >
                {calls ? (
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-line p-3">
                      <div className="text-xs font-semibold text-ink-2">
                        Cuộc gọi
                      </div>
                      <div className="num mt-1 text-2xl font-bold text-ink">
                        {vi.format(calls.calls)}
                      </div>
                      <div className="text-xs text-ink-3">
                        {calls.people} người gọi
                      </div>
                    </div>
                    <div className="rounded-xl border border-line p-3">
                      <div className="text-xs font-semibold text-ink-2">
                        Khách đã gọi
                      </div>
                      <div className="num mt-1 text-2xl font-bold text-ink">
                        {vi.format(calls.customers)}
                      </div>
                      <div className="text-xs text-ink-3">khách khác nhau</div>
                    </div>
                    <div className="rounded-xl border border-line p-3">
                      <div className="text-xs font-semibold text-ink-2">
                        TB / người / ngày
                      </div>
                      <div className="num mt-1 text-2xl font-bold text-ink">
                        {calls.personDays
                          ? vi.format(
                              Math.round(calls.calls / calls.personDays),
                            )
                          : '—'}
                      </div>
                      <div className="text-xs text-ink-3">cuộc gọi</div>
                    </div>
                  </div>
                ) : callsApi.error ? (
                  <ErrorBox error={callsApi.error} onRetry={callsApi.reload} />
                ) : (
                  <SkeletonTable rows={2} cols={3} />
                )}
              </ChartCard>
            </div>
          )}

          {team === 'sale' && !mktLens && (
            // Bảng nhân viên gộp (27/11/2026, plan gọn trang đợt 2): một bảng thay cho "Từng nhân viên" + "Theo nhân viên"; số chung từ báo cáo tổng quan.
            <LazyBlock id="chot-theo-nhom-san-pham" className="h-72">{kNhomSale}</LazyBlock>
          )}
          {team === 'cskh' && !mktLens && (
            <LazyBlock className="h-72">{kNhomCskh}</LazyBlock>
          )}
          {team === 'cskh' && !mktLens && (
            <LazyBlock className="h-72"><CskhOriginBlock
              start={start}
              end={end}
              posIds={posIds}
              focusId={focusId}
            /></LazyBlock>
          )}

          <ChartCard
            icon={Wallet}
            title="Doanh thu và đơn chốt theo ngày"
            subtitle={`${periodLabel} · ${statusNote}`}
          >
            {days.length ? (
              <ChartContainer
                className="h-64 w-full aspect-auto"
                config={{
                  netM: {
                    label: 'Doanh thu (triệu ₫)',
                    color: 'var(--primary)',
                  },
                  orders: { label: 'Đơn chốt', color: 'var(--st-confirmed)' },
                }}
              >
                <ComposedChart
                  data={days}
                  margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: string) => dmy(v)}
                    minTickGap={24}
                  />
                  <YAxis
                    yAxisId="m"
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <YAxis
                    yAxisId="n"
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    width={36}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(v) => dmy(String(v))}
                      />
                    }
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar
                    yAxisId="m"
                    dataKey="netM"
                    fill="var(--color-netM)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line
                    yAxisId="n"
                    type="monotone"
                    dataKey="orders"
                    stroke="var(--color-orders)"
                    strokeWidth={2}
                    dot={days.length < 20}
                  />
                </ComposedChart>
              </ChartContainer>
            ) : (
              <EmptyState text="Chưa có đơn chốt trong kỳ." />
            )}
          </ChartCard>

          <ChartCard
            icon={Receipt}
            title="Theo POS"
            subtitle={`Số của riêng bộ phận này · ${periodLabel}`}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[160rem]:grid-cols-8">
              {[...report.current.byPos]
                .sort((a, b) => b.closedNet - a.closedNet)
                .map((p) => {
                  const prevPos = report.compare?.byPos.find(
                    (x) => x.posId === p.posId,
                  );
                  const buckets = [
                    ...new Set(report.current.series.map((x) => x.bucket)),
                  ]
                    .sort()
                    .slice(-7);
                  return (
                    <PosTile
                      key={p.posId}
                      posId={p.posId}
                      name={posName(p.posId)}
                      revenue={p.closedNet}
                      orders={p.closedOrders}
                      aov={p.averageOrder}
                      rate={team === 'cskh' ? undefined : rateOf(p)}
                      rateLabel="Tỷ lệ chốt"
                      share={
                        cur.closedNet
                          ? (p.closedNet / cur.closedNet) * 100
                          : null
                      }
                      change={
                        prevPos ? dlt(p.closedNet, prevPos.closedNet) : null
                      }
                      spark={buckets.map(
                        (bk) =>
                          report.current.series.find(
                            (x) => x.bucket === bk && x.posId === p.posId,
                          )?.closedNet ?? 0,
                      )}
                      note={`${vi.format(p.orders)} đơn lên · hủy ${pct(cancelRate(p))} · hoàn ${pct(returnRate(p))}`}
                    />
                  );
                })}
            </div>
          </ChartCard>

          {/* Bảng gộp ở trên đã gồm các cột này (27/11/2026); chỉ hiện khi đang lọc team MKT (bảng gộp không chạy với lens). */}
          {mktLens && kBang}
        </>
      )}
    </div>
  );
}

/** Phần của nguồn đơn (Tự upsell / Từ MKT) trong đơn chốt và doanh thu: hai vòng tròn tỷ lệ. */
function OriginShare({ n, net, totalN, totalNet, tone }: { n: number; net: number; totalN: number; totalNet: number; tone: string }) {
  const ring = (part: number, total: number, label: string) => {
    const p = total ? part / total : 0, r = 15.9, c = 2 * Math.PI * r;
    return (
      <span className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="size-12 shrink-0 -rotate-90" aria-hidden="true">
          <circle cx="18" cy="18" r={r} fill="none" stroke="var(--line)" strokeWidth="4" />
          <circle cx="18" cy="18" r={r} fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(p * c).toFixed(2)} ${c.toFixed(2)}`} />
        </svg>
        <span className="min-w-0 leading-tight"><span className="num block text-[15px] font-semibold text-ink">{pct(p * 100, 0)}</span><span className="block text-[11px] text-ink-3">{label}</span></span>
      </span>
    );
  };
  return (
    <span className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2" title="Phần của nguồn này trong tổng đơn chốt Tự upsell + Từ MKT">
      {ring(n, totalN, 'số đơn chốt')}
      {ring(net, totalNet, 'doanh thu')}
    </span>
  );
}
