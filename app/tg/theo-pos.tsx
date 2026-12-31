'use client';

// Trang Theo POS theo Bản A: thẻ doanh thu công ty, bốn ô số, trạng thái đơn, bảng cửa hàng, sản phẩm; phần còn lại nằm trong thẻ có tab.
// Số lấy từ đúng các đường API trang cũ đang gọi, không thêm đường mới.
import { useMemo, type ReactNode } from 'react';
import { Banknote, Check, Coins, Percent, ShoppingBag } from 'lucide-react';
import { closeRateOf, rateTextClass, type RateBase } from '@/lib/reports/metrics';
import { signedShort, millions } from '@/lib/kpi/kpi-pace';
import type { KpiDayDept } from '@/lib/kpi/kpi-day-report';
import type { ProductSegment } from '@/lib/pancake/order-segments';
import type { OverviewReport } from '../overview-view';
import { moSo, refRevenue, returnColor, type RefResp, type SectionsReport } from '../overview-sections';
import { PackedRevenue, PACKED_HELP } from '../sale-analytics-view';
import { useKpiDay } from '../kpi-day-strip';
import { focusAfterNav } from '../nav-focus';
import { useApi } from '../use-api';
import { DeltaPill, STATUS_LABELS, SortTh, TableWrap, Th, delta, dmy, money, pct, posName, short, shortMoney, useSort, vi } from '../ui-kit';
import { todayVn } from '@/lib/shared/report-time';
import { duGio, trucGio } from './gio';
import { useCoNguoi, useXemTeam } from '../quyen-xem';
import { ChiaPhan, ChoTai, CongDon, DsThanh, HangSo, ONho, The, TheLon } from './manh';

type M = OverviewReport['current']['total'];
const TEN_NHOM: Record<keyof M['groups'], string> = { new: 'Mới', confirmed: 'Đã chốt', shipping: 'Đang giao', delivered: 'Đã giao', returned: 'Hoàn', cancelled: 'Hủy' };
const NHOM = Object.keys(STATUS_LABELS) as (keyof M['groups'])[];
/** Chuỗi nhỏ trong ô số: mỗi kỳ nhỏ một cột, gộp mọi POS đang chọn. */
const chuoi = (r: OverviewReport, lay: (m: { orders: number; closedOrders: number; closedNet: number }) => number) => {
  if (r.gio) { const t = trucGio(r.gio, r.current.period.start === todayVn()), l = (k: 'len' | 'don' | 'net') => duGio(r.gio!.nay, t.dau, t.den, (x) => x[k]), len = l('len'), don = l('don'), net = l('net'); return len.map((_, i) => lay({ orders: len[i], closedOrders: don[i], closedNet: net[i] })); }
  const m = new Map<string, { orders: number; closedOrders: number; closedNet: number }>();
  for (const s of r.current.series) { const c = m.get(s.bucket) ?? { orders: 0, closedOrders: 0, closedNet: 0 }; m.set(s.bucket, { orders: c.orders + s.orders, closedOrders: c.closedOrders + s.closedOrders, closedNet: c.closedNet + s.closedNet }); }
  return [...m].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([, v]) => lay(v));
};

export function useSoBoPhan(secUrl: string | null) { return useApi<SectionsReport>(secUrl, { refreshMs: 10 * 60000, keep: false }); }

export function TheoPos({ report, sec, start, end, posIds, onPos, mktLens, productSegment, rateBase, targets, targetMonth, onNavigate, cmpLabel }: {
  report: OverviewReport | null; sec: SectionsReport | null; start: string; end: string; posIds: string[]; onPos: (v: string[]) => void; mktLens: boolean; productSegment: ProductSegment;
  rateBase: RateBase; targets: Record<string, { revenue?: number | null }>; targetMonth: string | null; onNavigate?: (view: string) => void; cmpLabel: string;
}) {
  const refUrl = useMemo(() => mktLens ? null : `/api/reports/pancake-ref?${new URLSearchParams({ start, end, posIds: posIds.join(',') })}`, [start, end, posIds, mktLens]);
  const ref = useApi<RefResp>(refUrl, { refreshMs: 5 * 60000 });
  type Cot = 'pos' | 'net' | 'so' | 'kpi' | 'orders' | 'closed' | 'rate' | 'aov' | 'khach' | 'giao' | 'hoan' | 'huy';
  const sort = useSort<Cot>('net');
  if (!report) return <ChoTai />;
  const cur = report.current.total, prev = report.compare?.total;
  const di = moSo(productSegment, onNavigate);
  // Doanh thu công ty = ô Tổng cộng trên Thống kê Pancake của các POS cộng lại (anh Vũ 10/10/2026). Xem theo team Marketing thì là đơn chốt của team.
  const cty = refRevenue(ref.data?.current), ctyTruoc = refRevenue(ref.data?.previous);
  const khac = sec?.other ?? { orders: 0, net: 0 };
  const web = sec ? sec.sale.net + sec.cskh.net + khac.net : 0, ti = (v: number) => web ? v / web * 100 : 0;
  const tuPancake = ref.data?.current.filter((p) => p.source === 'pancake').length ?? 0, soPos = ref.data?.current.length ?? 0;
  const nhan = (m: { receivedNet?: number; receivedShare?: number | null }) => m.receivedNet === undefined ? '' : ` Đã nhận ${shortMoney(m.receivedNet)}, ${pct(m.receivedShare ?? null, 0)} doanh thu.`;
  const tl = closeRateOf(cur, rateBase), tlTruoc = prev ? closeRateOf(prev, rateBase) : null;
  const nhomTo = Math.max(1, ...NHOM.map((k) => cur.groups[k].orders));
  const moDon = (k: string) => onNavigate ? () => { focusAfterNav('raw-list', { 'raw.group': k }); onNavigate('raw-orders'); } : undefined;

  const hang = sort.apply(report.current.byPos.filter((r) => posIds.includes(r.posId)).map((r) => {
    const p = report.compare?.byPos.find((x) => x.posId === r.posId), goal = targets[`pos:${r.posId}`]?.revenue ?? 0;
    return { ...r, d: p ? delta(r.closedNet, p.closedNet) : null, goal, kpi: goal ? r.closedNet / goal * 100 : null };
  }), (r, k) => ({ pos: posName(r.posId), net: r.closedNet, so: r.d, kpi: r.kpi, orders: r.orders, closed: r.closedOrders, rate: closeRateOf(r, rateBase), aov: r.averageOrder, khach: r.closedCustomers, giao: r.groups.delivered.orders, hoan: r.groups.returned.orders, huy: r.groups.cancelled.orders })[k]);
  const thieu = posIds.filter((id) => !hang.some((r) => r.posId === id));
  const coKpi = !!targetMonth && hang.some((r) => r.goal);

  // Sản phẩm: gộp cùng tên ở mọi POS, như nút "Gộp POS" của bảng Sản phẩm.
  const sp = new Map<string, { ten: string; tien: number; sl: number; don: number }>();
  for (const r of report.current.byProduct) { const k = r.name.trim().toLowerCase(), c = sp.get(k); sp.set(k, { ten: r.name, tien: (c?.tien ?? 0) + r.closedTotal, sl: (c?.sl ?? 0) + r.closedQuantity, don: (c?.don ?? 0) + r.orders }); }
  const spTop = [...sp.values()].sort((a, b) => b.tien - a.tien).slice(0, 7);

  const theoKy = [...report.current.series.reduce((m, r) => m.set(r.bucket, (m.get(r.bucket) ?? 0) + r.closedNet), new Map<string, number>())].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <TheLon icon={Banknote} ten={mktLens ? 'Doanh thu' : 'Doanh thu công ty'} so={mktLens ? short(cur.closedNet) : cty === null ? '—' : short(cty)} d={mktLens ? delta(cur.closedNet, prev?.closedNet) : cty !== null && ctyTruoc ? delta(cty, ctyTruoc) : null}
          onClick={mktLens ? undefined : () => focusAfterNav('pancake-ref')}
          i={mktLens ? `Đơn chốt của team, ${cmpLabel}.` : <>
            <p>{!ref.data ? 'Đang lấy từ Pancake.' : tuPancake === soPos ? `Ô Tổng cộng trên Pancake, cộng ${soPos} POS.` : tuPancake ? `${tuPancake} POS lấy từ Pancake, ${soPos - tuPancake} POS web tự tính.` : `Web tự tính như Pancake, ${soPos} POS.`}</p>
            {sec && <p>Web cộng đơn chốt: {shortMoney(web)}{cty !== null && productSegment === 'all' ? `, lệch Pancake ${cty - web >= 0 ? '+' : '−'}${shortMoney(Math.abs(cty - web))}. Cả hai theo ngày tạo đơn; web tính từ Chờ xác nhận, Pancake từ Đã xác nhận` : ''}.</p>}
            <p>Đơn Marketing đưa về nằm sẵn trong Sale và CSKH nên không cộng thêm.{productSegment !== 'all' ? ' Đang lọc nhóm đơn: số lớn vẫn là mọi đơn.' : ''}</p></>}>
          {mktLens && !report.gio && theoKy.length > 1 && <CongDon day={theoKy.map(([, v]) => v)} soNgay={theoKy.length} dau={theoKy[0][0].length === 10 ? dmy(theoKy[0][0]) : theoKy[0][0]} cuoi={theoKy[theoKy.length - 1][0].length === 10 ? dmy(theoKy[theoKy.length - 1][0]) : theoKy[theoKy.length - 1][0]} />}
          {!mktLens && sec && <ChiaPhan ds={[
            { ten: 'Sale', so: short(sec.sale.net), ti: ti(sec.sale.net), onClick: di && (() => di('sale.revenue')), goi: `${vi.format(sec.sale.orders)} đơn chốt.${nhan(sec.sale)}` },
            { ten: 'CSKH', so: short(sec.cskh.net), ti: ti(sec.cskh.net), onClick: di && (() => di('cskh.revenue')), goi: `${vi.format(sec.cskh.orders)} đơn chốt.${nhan(sec.cskh)}` },
            { ten: 'Khác', so: short(khac.net), ti: ti(khac.net), goi: `Người bán ngoài Sale và CSKH: ${vi.format(khac.orders)} đơn chốt.` },
          ]} />}
        </TheLon>
        <ONho icon={ShoppingBag} ten="Đơn tạo" so={vi.format(cur.orders)} d={delta(cur.orders, prev?.orders)} day={chuoi(report, (m) => m.orders)} goi={`Đơn tạo mới trong kỳ, ${cmpLabel}.${cur.customers === null ? '' : ` ${vi.format(cur.customers)} khách.`}`} />
        <ONho icon={Check} ten="Đơn chốt" so={vi.format(cur.closedOrders)} d={delta(cur.closedOrders, prev?.closedOrders)} day={chuoi(report, (m) => m.closedOrders)} goi={`Đơn chốt, xếp theo ngày tạo đơn, ${cmpLabel}.${cur.closedCustomers === null ? '' : ` ${vi.format(cur.closedCustomers)} khách.`} Web cộng ${money(cur.closedNet)}.`} />
        <ONho icon={Percent} ten="Tỷ lệ chốt" so={pct(tl)} lop={rateTextClass(tl)} d={tl !== null && tlTruoc !== null ? tl - tlTruoc : null} diem phanTram={tl} goi={(rateBase === 'created' ? report.definitions.overviewRate : report.definitions.rate) ?? 'Theo Cách tính đang chọn.'} />
        <ONho icon={Coins} ten="Đơn trung bình" so={cur.averageOrder ? short(cur.averageOrder) : '—'} d={delta(cur.averageOrder ?? 0, prev?.averageOrder ?? undefined)} day={chuoi(report, (m) => m.closedOrders ? m.closedNet / m.closedOrders : 0)} goi={`Doanh thu ÷ đơn chốt${cur.averageOrder ? `: ${money(cur.averageOrder)}` : ''}.`} />
        <The ten="Trạng thái đơn" lop="tg-viec tg-gon" i="Đơn tạo trong kỳ, trạng thái lúc đồng bộ. Rê chuột xem tiền hàng.">
          <DsThanh dam={false} ds={NHOM.map((k) => { const g = cur.groups[k], t = ['delivered', 'returned', 'cancelled'].includes(k) ? delta(g.orders, prev?.groups[k].orders) : null;
            return { key: k, ten: TEN_NHOM[k], so: vi.format(g.orders), ti: g.orders / nhomTo * 100, onClick: moDon(k), goi: <><b>{STATUS_LABELS[k]}</b><span className="r"><span>Tiền hàng</span><span className="num">{money(g.net)}</span></span>{t !== null && <span className="r"><span>So kỳ trước</span><DeltaPill value={t} invert={k !== 'delivered'} /></span>}</> }; })} />
        </The>
      </div>
      <div className="tg-hang2 hai">
        <The ten="Cửa hàng" i={`Đơn chốt trong kỳ, ${cmpLabel}. Bấm một dòng để chỉ xem cửa hàng đó.${targetMonth ? ' KPI là phần đã đạt của mục tiêu tháng.' : ''}`}>
          <TableWrap minWidth={0} className="tg-bang"><table className="tbl">
            <thead><tr><SortTh k="pos" label="" full="Cửa hàng" align="left" sort={sort} /><SortTh k="net" label="Doanh thu" sort={sort} /><SortTh k="so" label="So trước" sort={sort} />{coKpi && <SortTh k="kpi" label="KPI" sort={sort} />}<SortTh k="orders" label="Đơn tạo" sort={sort} /><SortTh k="closed" label="Đơn chốt" sort={sort} /><SortTh k="rate" label="Tỷ lệ chốt" sort={sort} /><SortTh k="aov" label="Đơn TB" full="Đơn trung bình" sort={sort} /><SortTh k="khach" label="Khách" sort={sort} /><SortTh k="giao" label="Đã giao" sort={sort} /><SortTh k="hoan" label="Hoàn" sort={sort} /><SortTh k="huy" label="Hủy" sort={sort} /></tr></thead>
            <tbody>{hang.map((r) => { const t = closeRateOf(r, rateBase); return (
              <tr key={r.posId} className={posIds.length > 1 ? 'cursor-pointer' : ''} onClick={posIds.length > 1 ? () => onPos([r.posId]) : undefined}>
                <td className="font-medium">{posIds.length > 1 ? <button type="button" title="Chỉ xem cửa hàng này" className="truncate">{posName(r.posId)}</button> : posName(r.posId)}</td>
                <td className="n"><b title={`${money(r.closedNet)}${cur.closedNet ? `, ${pct(r.closedNet / cur.closedNet * 100)} tổng` : ''}`}>{short(r.closedNet)}</b></td>
                <td className="n"><DeltaPill variant="plain" value={r.d} /></td>
                {coKpi && <td className="n" title={r.goal ? `Mục tiêu ${shortMoney(r.goal)}` : undefined}>{pct(r.kpi, 0)}</td>}
                <td className="n">{vi.format(r.orders)}</td><td className="n">{vi.format(r.closedOrders)}</td><td className={`n ${rateTextClass(t)}`}>{pct(t)}</td>
                <td className="n" title={r.averageOrder ? money(r.averageOrder) : undefined}>{r.averageOrder ? short(r.averageOrder) : '—'}</td><td className="n">{r.closedCustomers === null ? '—' : vi.format(r.closedCustomers)}</td>
                <td className="n" title={money(r.groups.delivered.net)}>{vi.format(r.groups.delivered.orders)}</td><td className="n">{vi.format(r.groups.returned.orders)}</td><td className="n">{vi.format(r.groups.cancelled.orders)}</td>
              </tr>); })}
              {thieu.map((id) => <tr key={id}><td className="font-medium">{posName(id)}</td><td className="n" colSpan={coKpi ? 11 : 10}>Chưa có đơn</td></tr>)}</tbody>
          </table></TableWrap>
        </The>
        <The ten="Sản phẩm bán chạy" i="Thành tiền trên đơn chốt, gộp cùng tên ở mọi cửa hàng.">
          {spTop.length ? <DsThanh ds={spTop.map((r) => ({ key: r.ten, ten: r.ten, so: short(r.tien), ti: r.tien / (spTop[0].tien || 1) * 100, goi: <><b>{r.ten}</b><span className="r"><span>Số lượng</span><span className="num">{vi.format(r.sl)}</span></span><span className="r"><span>Đơn</span><span className="num">{vi.format(r.don)}</span></span></>, onClick: () => focusAfterNav('san-pham-ban-chay') }))} /> : <p className="tg-trong">Chưa có số.</p>}
        </The>
      </div>
    </div>
  );
}

/** Đã có ở màn đầu; chỉ xem một bộ phận thì hai nơi là cùng một số nên không lặp lại. */
const O_TREN = new Set(['Doanh thu', 'Đơn chốt', 'Tỷ lệ chốt', 'Đơn trung bình']);
type Dong = { ten: string; so: ReactNode; phu?: string; goi?: string; lop?: string; onClick?: () => void };
function CotBoPhan({ ten, onClick, ds }: { ten: string; onClick?: () => void; ds: Dong[] }) {
  return <div className="tg-cot-bp"><h3>{onClick ? <button type="button" onClick={onClick}>{ten}</button> : ten}</h3>
    {ds.map((r) => { const than = <><span>{r.ten}</span><b className={`num ${r.lop ?? ''}`}>{r.so}</b></>;
      return r.onClick ? <button key={r.ten} type="button" title={r.goi} onClick={r.onClick}>{than}</button> : <div key={r.ten} title={r.goi}>{than}</div>; })}</div>;
}
const dongKpi = (d: KpiDayDept | undefined): Dong[] => {
  const k = d?.kpi; if (!k) return [];
  return [
    { ten: 'KPI tháng', so: `${k.pctMonth.toFixed(1).replace('.', ',')}%`, goi: `Đạt ${millions(k.achieved)} trên ${millions(k.goal)}. KPI một ngày ${millions(k.daily)}.` },
    { ten: k.diff < 0 ? 'Thiếu tới nay' : 'Dư tới nay', so: signedShort(k.diff), lop: k.diff < 0 ? 'text-bad' : 'text-good', goi: `Phải đạt tới hôm nay ${millions(k.mustByToday)}, đã đạt ${millions(k.achieved)}. Đơn hoàn, hủy về sau không trừ.` },
    { ten: 'Hôm nay', so: `${millions(k.achievedToday)} / ${millions(k.needToday)}`, goi: 'Đã đạt hôm nay / cần đạt hôm nay để đủ KPI tới nay.' },
  ];
};
/** Tab Bộ phận: ba cột Sale, CSKH, Marketing. Doanh thu Sale và CSKH đã ở thẻ lớn nên không lặp lại; xem theo team Marketing thì thẻ lớn không chia nên hiện ở đây. */
export function TabBoPhan({ sec, posIds, mktLens, team, packedParams, productSegment, onNavigate }: { sec: SectionsReport | null; posIds: string[]; mktLens: boolean; team: 'all' | 'sale' | 'cskh'; packedParams: URLSearchParams; productSegment: ProductSegment; onNavigate?: (view: string) => void }) {
  const kpi = useKpiDay(posIds).data, coNguoi = useCoNguoi(), xemTeam = useXemTeam();
  if (!sec) return <ChoTai />;
  const di = moSo(productSegment, onNavigate), bam = (k: Parameters<NonNullable<typeof di>>[0]) => di && (() => di(k));
  const { sale, cskh, mkt, definitions: d } = sec;
  const tuUp = cskh.orders ? cskh.self.orders / cskh.orders * 100 : null;
  const kp = (b: 'sale' | 'cskh' | 'mkt') => mktLens ? [] : dongKpi(kpi?.depts[b]);
  const nhan = (m: typeof sale | typeof cskh): Dong[] => m.receivedNet === undefined ? [] : [{ ten: 'Đã nhận', so: `${short(m.receivedNet)}`, goi: `${pct(m.receivedShare ?? null, 0)} doanh thu` }];
  // Leader, Mentor: chỉ bộ phận của team; một bộ phận thì bày thành hàng số cho kín bề ngang.
  const cot = (['sale', 'cskh', 'mkt'] as const).filter((b) => coNguoi(b) && (b !== 'mkt' || !xemTeam || !coNguoi('sale') && !coNguoi('cskh')));
  const ve = (k: 'sale' | 'cskh' | 'mkt', ten: string, bamTen: (() => void) | undefined, ds: Dong[]) => !cot.includes(k) ? null : cot.length === 1 ? <HangSo key={k} ds={k === 'mkt' ? ds : ds.filter((r) => !O_TREN.has(r.ten))} /> : <CotBoPhan key={k} ten={ten} onClick={bamTen} ds={ds} />;
  return <div className={cot.length === 1 ? '' : cot.length === 2 ? 'tg-2' : 'tg-3'}>
    {ve('sale', 'Sale', bam('sale.revenue'), [
      ...(mktLens ? [{ ten: 'Doanh thu', so: short(sale.net), onClick: bam('sale.revenue') }] : []),
      { ten: 'Đơn chốt', so: vi.format(sale.orders), goi: d['Sale'], onClick: bam('sale.closed') },
      { ten: 'Tỷ lệ chốt', so: pct(sale.rate), goi: `${vi.format(sale.closedNow)} ÷ ${vi.format(sale.created)} đơn lên`, onClick: bam('sale.rate') },
      { ten: 'Đơn trung bình', so: sale.orders ? short(sale.net / sale.orders) : '—', goi: sale.orders ? money(sale.net / sale.orders) : undefined, onClick: bam('sale.aov') },
      ...nhan(sale),
      { ten: 'Đóng hàng trở đi', so: <PackedRevenue params={packedParams} net={sale.packedNet} />, goi: `${PACKED_HELP} ${pct(sale.net && sale.packedNet !== undefined ? sale.packedNet / sale.net * 100 : null, 0)} doanh thu.` },
      ...kp('sale')])}
    {ve('cskh', 'CSKH', bam('cskh.revenue'), [
      ...(mktLens ? [{ ten: 'Doanh thu', so: short(cskh.net), onClick: bam('cskh.revenue') }] : []),
      { ten: 'Đơn chốt', so: vi.format(cskh.orders), goi: d['CSKH'], onClick: bam('cskh.revenue') },
      { ten: 'Đơn trung bình', so: cskh.aov === null ? '—' : short(cskh.aov), goi: cskh.aov === null ? undefined : money(cskh.aov), onClick: bam('cskh.aov') },
      { ten: `Tự upsell ${pct(tuUp, 0)}`, so: vi.format(cskh.self.orders), goi: money(cskh.self.net), onClick: bam('cskh.origin') },
      { ten: `Từ Marketing ${pct(tuUp === null ? null : 100 - tuUp, 0)}`, so: vi.format(cskh.fromMkt.orders), goi: money(cskh.fromMkt.net), onClick: bam('cskh.origin') },
      ...nhan(cskh), ...kp('cskh')])}
    {ve('mkt', 'Marketing', bam('mkt.revenue'), [
      { ten: 'Doanh thu', so: short(mkt.net), goi: `${d['MKT'] ?? ''}${team === 'all' ? ` New ${shortMoney(mkt.newNet ?? 0)}, CSKH ${shortMoney(mkt.cskhNet ?? 0)}, khác ${shortMoney(mkt.otherNet ?? 0)}.` : ''}`, onClick: bam('mkt.revenue') },
      { ten: 'Số về', so: mkt.phones == null ? '—' : vi.format(mkt.phones), goi: 'Số điện thoại khác nhau trên đơn tạo', onClick: bam('mkt.leads') },
      { ten: 'Đơn chốt', so: vi.format(mkt.orders), goi: 'Đã xác nhận, theo ngày xác nhận đầu', onClick: bam('mkt.orders') },
      { ten: 'Tỷ lệ chốt', so: pct(mkt.rate), goi: `${vi.format(mkt.closedNow)} ÷ ${vi.format(mkt.created)} đơn lên`, onClick: bam('mkt.rate') },
      { ten: 'Chi phí', so: mkt.cost === null ? '—' : short(mkt.cost), goi: team === 'cskh' ? 'Chi phí quảng cáo tính cho đơn New, xem bộ phận Sale' : mkt.cost === null ? 'Chưa có số' : `ROAS theo đơn New ${mkt.roas == null ? '—' : mkt.roas.toFixed(2).replace('.', ',')}`, onClick: bam('mkt.cost') },
      { ten: 'ROAS', so: mkt.roas == null ? '—' : mkt.roas.toFixed(2).replace('.', ','), goi: 'Theo đơn New', onClick: bam('mkt.cost') },
      { ten: 'Chi phí mỗi số', so: mkt.costPerLead == null ? '—' : money(mkt.costPerLead), goi: 'Chi phí ÷ số về', onClick: bam('mkt.cost') },
      { ten: 'Chi phí mỗi đơn New', so: mkt.costPerClosed == null ? '—' : money(mkt.costPerClosed), goi: 'Theo đơn New, Sale chốt', onClick: bam('mkt.cost') },
      ...kp('mkt')])}
  </div>;
}
/** Tab Vận đơn: đơn chuyển đi và đơn hoàn theo bộ phận. Vận đơn không bán, không chốt (anh Vũ 09/10/2026). */
export function TabVanDon({ sec, productSegment, onNavigate }: { sec: SectionsReport | null; productSegment: ProductSegment; onNavigate?: (view: string) => void }) {
  const coNguoi = useCoNguoi(), xemTeam = useXemTeam();
  if (!sec) return null;
  const di = moSo(productSegment, onNavigate), s = sec.shipping;
  const o = (k: 'vd.sent' | 'vd.return', v: ReactNode, mau?: string) => <td className="n" style={mau ? { color: mau } : undefined}>{di ? <button type="button" className="num" onClick={() => di(k)}>{v}</button> : v}</td>;
  return <TableWrap minWidth={0}><table className="tbl">
    <thead><tr><Th>{''}</Th><Th className="n">Đơn chuyển đi</Th><Th className="n" full="Doanh số chuyển đi">Doanh số chuyển đi</Th><Th className="n">Đơn hoàn</Th><Th className="n">Tiền hoàn</Th><Th className="n" title="Đơn hoàn ÷ đơn chuyển đi">% đơn hoàn</Th><Th className="n" title="Tiền hoàn ÷ doanh số chuyển đi">% tiền hoàn</Th></tr></thead>
    <tbody>{([['Sale', s.sale], ['CSKH', s.cskh], ...(s.other?.orders ? [['Khác', s.other]] : []), ['Tổng', s.total]] as [string, typeof s.total][]).filter(([ten]) => !xemTeam || ten === 'Khác' || ten === 'Tổng' && coNguoi('sale') === coNguoi('cskh') || ten === 'Sale' && (coNguoi('sale') || !coNguoi('cskh')) || ten === 'CSKH' && (coNguoi('cskh') || !coNguoi('sale'))).map(([ten, r]) => (
      <tr key={ten}><td className="font-medium" title={ten === 'Khác' ? 'Người lên đơn ngoài Sale và CSKH' : undefined}>{ten}</td>{o('vd.sent', vi.format(r.orders))}{o('vd.sent', short(r.net))}{o('vd.sent', vi.format(r.returned))}{o('vd.sent', short(r.returnedNet))}{o('vd.return', pct(r.rateOrders), returnColor(r.rateOrders))}{o('vd.return', pct(r.rateNet), returnColor(r.rateNet))}</tr>))}</tbody>
  </table></TableWrap>;
}
