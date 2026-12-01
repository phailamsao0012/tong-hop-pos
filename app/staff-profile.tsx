'use client';

// Hồ sơ làm việc siêu chi tiết của một nhân sự (anh Vũ 03/11/2026, nhắc 07/11). Từ 09/11 là trang riêng "Hồ sơ nhân sự"; bấm tên
// ở bất kỳ bảng nào chuyển sang trang này (openStaffProfile). Số tính ở lib/reports/staff-profile.ts.
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { currentStaffProfile, openStaffProfile, subscribeStaffProfile } from './staff-profile-link';
import { filterPeople, type ProfileDeptFilter, type ProfilePerson } from '@/lib/reports/staff-profile-list';
import { todayVn } from '@/lib/shared/report-time';
import { ArrowLeft, Award, CalendarDays, Crown, Flag, Package, Receipt, Search, Sigma, TrendingUp, UserRound, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { JOIN_SOURCE_LABELS } from '@/lib/reports/growth-calc';
import { RATE_THRESHOLDS } from '@/lib/reports/metrics';
import type { MonthRow, StaffProfile } from '@/lib/reports/staff-profile';
import { RECORD_UNITS, closeRateWatched, lastMonthKind, type PeriodRecord, type RecordUnit, type StaffRecords } from '@/lib/reports/staff-records';
import { STAFF_STATUSES } from '@/lib/teams/staff-status';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { useStaffStatus, STATUS_CLASS } from './staff-name';
import { FoldBlock, KpiCard, SegmentedControl, money, pct, shortMoney, vi, barRadius } from './ui-kit';
import { BOSS_CLOSE_RED } from '@/lib/zalo/boss-report';
import { CanXemStrip, DuoSpark, KPI_RED, KPI_TIGHT, PageHeadMoi, WhySheet, overClose, tileGrid, type CanXemItem, type WhySpec } from './trang-moi';
import { BadgeShelf } from './staff-badges';
import { apiJson } from './api-fetch';
import { usePosIds } from './pos-store';
import { POS } from '@/lib/shared/report-model';
import { ProfilePeriod, type PeriodFocus } from './staff-profile-period';

const DEPT: Record<string, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing' };
const mLabel = (m: string) => `${m.slice(5)}/${m.slice(2, 4)}`;
const dmyFull = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—');
const daysSince = (d: string | null, today: string) => (d ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : null);

function Fact({ icon: Icon, label, value, note }: { icon: typeof CalendarDays; label: string; value: string; note?: string }) {
  return (
    <div data-ui="tile" className="min-w-0 rounded-xl border border-line bg-surface p-3">
      <p className="flex items-center gap-1.5 text-[11px] text-ink-3"><Icon size={13} aria-hidden="true" />{label}</p>
      <p className="num mt-1 text-[15px] font-semibold">{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-ink-3">{note}</p>}
    </div>
  );
}

function Achievement({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <li className="flex items-start gap-2.5 rounded-xl bg-surface-2 p-3">
      <Award size={18} className="mt-0.5 shrink-0 text-[var(--warn)]" aria-hidden="true" />
      <div className="min-w-0"><p className="text-[12px] text-ink-3">{title}</p><p className="num font-semibold">{value}</p><p className="text-[11px] text-ink-3">{note}</p></div>
    </li>
  );
}

/** Nhận xét ngắn từ số: tháng này so tháng trước, so trung bình, xu hướng 3 tháng. */
export function insights(p: StaffProfile, today: string): string[] {
  const out: string[] = [], ms = p.months, cur = ms.find((m) => m.month === today.slice(0, 7)), done = ms.filter((m) => m.month < today.slice(0, 7));
  const prev = done.at(-1);
  if (cur && prev && prev.net > 0) {
    const day = Number(today.slice(8, 10)), len = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
    const pace = cur.net / day * len;
    out.push(`Tháng này nếu giữ nhịp hiện tại sẽ đạt khoảng ${shortMoney(pace)}, ${pace >= prev.net ? 'cao hơn' : 'thấp hơn'} tháng trước (${shortMoney(prev.net)}).`);
  }
  if (done.length >= 3) {
    const last3 = done.slice(-3), avg = done.reduce((a, m) => a + m.net, 0) / done.length;
    const up = last3[2].net > last3[1].net && last3[1].net > last3[0].net, down = last3[2].net < last3[1].net && last3[1].net < last3[0].net;
    if (up) out.push('Doanh số tăng liền 3 tháng gần nhất.');
    if (down) out.push('Doanh số giảm liền 3 tháng gần nhất, nên xem lại.');
    out.push(`Trung bình mỗi tháng ${shortMoney(avg)} trên ${done.length} tháng đã qua.`);
  }
  const rated = done.filter((m) => m.rate !== null && m.orders >= 30);
  if (rated.length) {
    const avg = rated.reduce((a, m) => a + (m.rate ?? 0), 0) / rated.length;
    out.push(`Tỷ lệ chốt trung bình ${pct(avg, 1)}${avg >= RATE_THRESHOLDS.good ? ', đạt mức xanh 42%' : ', dưới mức 42%'}.`);
  }
  if (p.topMonths.length) out.push(`Lọt top ${p.topMonths.length} tháng: ${p.topMonths.map((m) => `${mLabel(m.month)} (hạng ${m.rank})`).join(', ')}.`);
  return out;
}

function MonthCharts({ months, mkt }: { months: MonthRow[]; mkt: boolean }) {
  const data = months.map((m) => ({ key: mLabel(m.month), net: m.net, normal: m.rank !== null && m.rank <= 3 ? 0 : m.net, topNet: m.rank !== null && m.rank <= 3 ? m.net : 0, orders: m.closedOrders, rate: m.rate === null ? null : Math.round(m.rate * 10) / 10, top: m.rank !== null && m.rank <= 3 }));
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section data-ui="tile" className="min-w-0 rounded-xl border border-line p-3">
        <h4 className="text-[13px] font-semibold">Doanh số từng tháng</h4>
        <p className="text-[11px] text-ink-3">Cột cam = tháng lọt top 3 bộ phận</p>
        <ChartContainer config={{ net: { label: 'Doanh số', color: 'var(--primary)' } }} className="mt-2 aspect-auto h-52 w-full">
          <BarChart data={data} margin={{ left: 0, right: 4 }}>
            <CartesianGrid vertical={false} /><XAxis dataKey="key" tick={{ fontSize: 11 }} minTickGap={8} />
            <YAxis width={44} tick={{ fontSize: 11 }} tickFormatter={(n: number) => (n >= 1e9 ? `${+(n / 1e9).toFixed(1)}tỷ` : `${Math.round(n / 1e6)}tr`)} />
            <ChartTooltip content={<ChartTooltipContent formatter={(v) => money(typeof v === 'number' ? v : null)} />} />
            <Bar dataKey="normal" name="Doanh số" stackId="n" fill="var(--chart-ky-nay, var(--primary))" radius={barRadius([4, 4, 0, 0])} isAnimationActive={false} />
            <Bar dataKey="topNet" name="Doanh số (lọt top)" stackId="n" fill="var(--warn)" radius={barRadius([4, 4, 0, 0])} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
      </section>
      <section data-ui="tile" className="min-w-0 rounded-xl border border-line p-3">
        <h4 className="text-[13px] font-semibold">{mkt ? 'Đơn xác nhận từng tháng' : 'Tỷ lệ chốt từng tháng'}</h4>
        <p className="text-[11px] text-ink-3">{mkt ? 'Đơn do marketer mang về đã xác nhận' : 'Vạch ngang = mức xanh 42%'}</p>
        <ChartContainer config={{ rate: { label: 'Tỷ lệ chốt', color: 'var(--primary)' }, orders: { label: 'Đơn', color: 'var(--primary)' } }} className="mt-2 aspect-auto h-52 w-full">
          {mkt ? (
            <BarChart data={data} margin={{ left: 0, right: 4 }}><CartesianGrid vertical={false} /><XAxis dataKey="key" tick={{ fontSize: 11 }} minTickGap={8} /><YAxis width={40} tick={{ fontSize: 11 }} />
              <ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="orders" name="Đơn" fill="var(--chart-ky-nay, var(--primary))" radius={barRadius([4, 4, 0, 0])} isAnimationActive={false} /></BarChart>
          ) : (
            <LineChart data={data} margin={{ left: 0, right: 8 }}><CartesianGrid vertical={false} /><XAxis dataKey="key" tick={{ fontSize: 11 }} minTickGap={8} />
              <YAxis width={36} domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(n: number) => `${n}%`} />
              <ReferenceLine y={RATE_THRESHOLDS.good} stroke="var(--good)" strokeDasharray="4 3" />
              <ChartTooltip content={<ChartTooltipContent formatter={(v) => (typeof v === 'number' ? `${String(v).replace('.', ',')}%` : '—')} />} />
              <Line dataKey="rate" name="Tỷ lệ chốt" stroke="var(--chart-ky-nay, var(--primary))" strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} /></LineChart>
          )}
        </ChartContainer>
      </section>
    </div>
  );
}

// ===== Khối "Tốt nhất từ trước tới nay" (chỉ bố cục mới, cờ THP_UI_MOI; plan hồ sơ kỷ lục 01/12/2026). Số ở lib/reports/staff-records.ts. =====
const UNIT_LABEL: Record<RecordUnit, string> = { day: 'Ngày', week: 'Tuần', month: 'Tháng', year: 'Năm' };
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Nhãn thời gian của một kỳ kỷ lục: ngày, tuần (thứ Hai tới Chủ nhật), tháng, năm. */
const periodLabel = (r: Pick<PeriodRecord, 'unit' | 'start' | 'end'>) =>
  r.unit === 'day' ? dmyFull(r.start) : r.unit === 'week' ? `${dm(r.start)}–${dmyFull(r.end)}` : r.unit === 'month' ? `${r.start.slice(5, 7)}/${r.start.slice(0, 4)}` : r.start.slice(0, 4);

/** Danh sách 4 dòng ngày / tuần / tháng / năm; mỗi dòng là nút đặt khối "Theo kỳ" về đúng kỳ đó. */
function RecordList({ title, rows, value, detail, empty, tone, onPeriod }: {
  title: string; rows: Record<RecordUnit, PeriodRecord | null>; value: (r: PeriodRecord) => string; detail: (r: PeriodRecord) => string;
  empty: (u: RecordUnit) => string; tone?: (r: PeriodRecord) => string; onPeriod: (r: PeriodRecord) => void;
}) {
  return (
    <section data-ui="tile" className="min-w-0 rounded-xl border border-line p-3">
      <h5 className="mb-1.5 text-[13px] font-semibold">{title}</h5>
      <ul className="divide-y divide-line">
        {RECORD_UNITS.map((u) => {
          const r = rows[u];
          return (
            <li key={u}>
              {r ? (
                <button type="button" onClick={() => onPeriod(r)} title="Xem đúng kỳ này ở khối Theo kỳ"
                  className="tap grid w-full grid-cols-[3.2rem_minmax(0,auto)_minmax(0,1fr)] items-baseline gap-2 rounded-md px-1 py-2 text-left text-[13px] hover:bg-tint-2">
                  <span className="text-ink-3">{UNIT_LABEL[u]}</span>
                  <span className={`num font-semibold ${tone?.(r) ?? ''}`}>{value(r)}</span>
                  <span className="num min-w-0 truncate text-right text-[12px] text-ink-3">{periodLabel(r)} · {detail(r)}</span>
                </button>
              ) : (
                <p className="grid grid-cols-[3.2rem_minmax(0,1fr)] gap-2 px-1 py-2 text-[13px]"><span className="text-ink-3">{UNIT_LABEL[u]}</span><span className="text-[12px] text-ink-3">{empty(u)}</span></p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Mục "Tốt nhất từ trước tới nay": đơn lớn nhất (bấm mở chi tiết đơn), ngày nhiều đơn chốt nhất, ô tháng gần nhất (lastCard, để so),
 *  doanh thu chốt cao nhất và (chỉ Sale) tỷ lệ chốt cao nhất theo ngày / tuần / tháng / năm. Bấm một kỳ: khối "Theo kỳ" chuyển về kỳ đó. */
function RecordsBlock({ rec, mkt, scope, onPeriod, onOrder, lastCard }: {
  rec: StaffRecords; mkt: boolean; scope: string; onPeriod: (r: PeriodRecord) => void; onOrder: () => void; lastCard: ReactNode;
}) {
  const b = rec.biggest, t = rec.topClosedDay, rate = rec.rate;
  const min = rec.min;
  return (
    <section aria-label="Tốt nhất từ trước tới nay" className="min-w-0 space-y-3">
      <h4 className="flex items-center gap-1.5 text-[13px] font-semibold"><Crown size={15} aria-hidden="true" />Tốt nhất từ trước tới nay</h4>
      <div className={tileGrid(mkt ? 2 : 3)}>
        {!mkt && <KpiCard icon={Receipt} tone="orange" label="Đơn lớn nhất" className={KPI_TIGHT} value={b ? shortMoney(b.net) : '—'}
          note={b ? `${dmyFull(b.day)} · ${b.posName} · đơn ${b.orderId}` : 'Chưa có đơn chốt'} onClick={b ? onOrder : undefined} />}
        <KpiCard icon={TrendingUp} tone="green" label={mkt ? 'Ngày nhiều đơn xác nhận nhất' : 'Ngày nhiều đơn chốt nhất'} className={KPI_TIGHT}
          value={t ? `${vi.format(t.closed)} đơn` : '—'} note={t ? `${dmyFull(t.start)} · ${shortMoney(t.net)}` : 'Chưa có số'} onClick={t ? () => onPeriod(t) : undefined} />
        {lastCard}
      </div>
      <div className={`grid min-w-0 gap-3 ${rate ? 'lg:grid-cols-2' : ''}`}>
        <RecordList title={mkt ? 'Doanh số MKT cao nhất' : 'Doanh thu chốt cao nhất'} rows={rec.net} value={(r) => shortMoney(r.net)}
          detail={(r) => `${vi.format(r.closed)} đơn${mkt ? '' : ' chốt'}`} empty={() => 'Chưa có số'} onPeriod={onPeriod} />
        {rate && <RecordList title="Tỷ lệ chốt cao nhất" rows={rate} value={(r) => pct(r.rate, 1)} tone={(r) => (overClose(r.rate) ? 'text-bad' : '')}
          detail={(r) => `${vi.format(r.createdClosed)} ÷ ${vi.format(r.orders)} đơn lên`} empty={(u) => `Chưa có ${UNIT_LABEL[u].toLowerCase()} nào đủ ${vi.format(min[u])} đơn lên`} onPeriod={onPeriod} />}
      </div>
      <p className="text-[11px] text-ink-3">
        {scope}. Tính trên mọi ngày từ ngày có đơn đầu tiên. {mkt ? 'Doanh số MKT theo ngày xác nhận.' : 'Doanh thu chốt theo ngày chốt.'}
        {rate && ` Tỷ lệ chốt = đơn lên trong kỳ đã chốt ÷ đơn lên trong kỳ; chỉ xét ngày từ ${min.day}, tuần từ ${min.week}, tháng từ ${min.month}, năm từ ${vi.format(min.year)} đơn lên.`}
        {!mkt && ' Đơn lớn nhất: đơn đã chốt trở đi, không tính Mới, Hủy, Xóa.'} Bấm một dòng để xem đúng kỳ đó ở khối Theo kỳ.
      </p>
    </section>
  );
}

/** Chi tiết đơn (cùng API /api/raw/orders/detail của trang Đơn nguồn), chỉ các trường cần cho khung "Đơn lớn nhất". */
type OrderPeek = {
  orderId: string; posName: string; statusName: string; net: number | null; createdAt: string | null; customer: string | null;
  sellerName: string | null; pancakeUrl: string | null;
  items: { name: string; quantity: number; total: number | null; bonus: boolean }[];
};
/** Giờ VN dd/mm/yyyy hh:mm từ thời điểm UTC. */
const vnTime = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(Date.parse(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`) + 7 * 3600000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${d.slice(11, 16)}`;
};

const chip = (on: boolean) => `tap rounded-full border px-2.5 py-1 ${on ? 'border-primary bg-primary text-primary-foreground font-semibold' : 'border-line hover:bg-surface-2'}`;

/** Hàng POS người này có tài khoản: bấm để chọn một hay nhiều POS, "Tất cả" để bỏ chọn (anh Vũ 07/11). */
function PosPick({ data, onPick }: { data: StaffProfile; onPick?: (pos: string[]) => void }) {
  if (!data.pos.length) return null;
  const sel = data.posSel, toggle = (id: string) => onPick?.(sel.includes(id) ? sel.filter((p) => p !== id) : [...sel, id]);
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 border-0 p-0 text-[12px]">
      <legend className="sr-only">Chọn POS</legend>
      <span className="text-ink-3">POS:</span>
      <button type="button" aria-pressed={!sel.length} className={chip(!sel.length)} onClick={() => onPick?.([])}>Tất cả</button>
      {data.pos.map((p) => <button key={p.id} type="button" aria-pressed={sel.includes(p.id)} className={chip(sel.includes(p.id))} onClick={() => toggle(p.id)}>{p.name}</button>)}
    </fieldset>
  );
}

export function StaffProfileBody({ data, today, onPick, uiMoi = false }: { data: StaffProfile; today: string; onPick?: (pos: string[]) => void; /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới. */ uiMoi?: boolean }) {
  // Giao diện mới: khung "Vì sao ra số này" đang mở (null = đóng).
  const [why, setWhy] = useState<WhySpec | null>(null);
  // Giao diện mới: kỳ đặt cho khối "Theo kỳ" khi bấm một kỷ lục (gắn mã người để đổi người thì bỏ).
  const [focus, setFocus] = useState<(PeriodFocus & { id: string }) | null>(null);
  const status = useStaffStatus()[data.id] ?? 'working';
  const mkt = data.dept === 'mkt', notes = insights(data, today), worked = daysSince(data.tenure?.joined ?? null, today);
  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const statusRow = () => (
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className={`rounded-full bg-surface-2 px-2.5 py-1 font-semibold ${STATUS_CLASS[status]}`}>{STAFF_STATUSES[status]}</span>
        {data.dept && <span className="rounded-full bg-surface-2 px-2.5 py-1">{DEPT[data.dept]}</span>}
        {data.tenure && <span className="rounded-full bg-surface-2 px-2.5 py-1 num">T{data.tenure.t} · {worked !== null ? `${vi.format(worked)} ngày` : ''}</span>}
      </div>
  );
  // moi: bố cục mới thêm ô "Tổng từ trước tới nay" (5 ô); bố cục cũ gọi không tham số nên y như trước.
  const total = data.records.total;
  const factsSec = (moi?: boolean) => (
      <section aria-label="Các mốc" className={moi ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5' : 'grid grid-cols-2 gap-2 lg:grid-cols-4'}>
        <Fact icon={CalendarDays} label="Ngày vào làm" value={dmyFull(data.tenure?.joined)} note={data.tenure ? `theo ${JOIN_SOURCE_LABELS[data.tenure.source]}` : 'chưa có ngày vào'} />
        <Fact icon={UserRound} label="Có tài khoản POS" value={dmyFull(data.posCreated)} note={data.pos.length ? `${data.pos.length} POS` : undefined} />
        <Fact icon={Flag} label="Ngày có đơn đầu tiên" value={dmyFull(data.firstOrderDay)}
          note={data.firstOrder ? `đơn ${data.firstOrder.orderId} · ${shortMoney(data.firstOrder.net)} · ${ORDER_STATUS[data.firstOrder.status] ?? ''}` : undefined} />
        <Fact icon={TrendingUp} label="Có đơn gần nhất" value={dmyFull(data.lastOrderDay)} />
        {moi && <Fact icon={Sigma} label="Tổng từ trước tới nay" value={total ? shortMoney(total.net) : '—'}
          note={total ? `${vi.format(total.closed)} đơn ${mkt ? 'xác nhận' : 'chốt'}${total.rate !== null ? ` · chốt ${pct(total.rate, 1)}` : ''}` : 'chưa có đơn'} />}
      </section>
  );
  const badgesSec = () => (
      <section>
        <h4 className="mb-2 text-[13px] font-semibold">Huy hiệu ({data.badges.length})</h4>
        <BadgeShelf badges={data.badges} />
      </section>
  );
  const notesSec = () => (
        <section data-ui="tile" className="rounded-xl border border-line bg-surface p-3">
          <h4 className="mb-1.5 text-[13px] font-semibold">Phân tích nhanh</h4>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </section>
  );
  const bestSec = () => (
      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><Crown size={15} aria-hidden="true" />Thành tích tốt nhất</h4>
        <ul className="grid gap-2 sm:grid-cols-3">
          <Achievement title="Tháng doanh số cao nhất" value={data.best.month ? shortMoney(data.best.month.net) : '—'} note={data.best.month ? `tháng ${mLabel(data.best.month.month)}${data.best.month.rank ? ` · hạng ${data.best.month.rank}/${data.best.month.of}` : ''}` : 'chưa có'} />
          <Achievement title="Ngày doanh số cao nhất" value={data.best.day ? shortMoney(data.best.day.net) : '—'} note={data.best.day ? `${dmyFull(data.best.day.day)} · ${vi.format(data.best.day.orders)} đơn` : 'chưa có'} />
          {!mkt && <Achievement title="Tháng tỷ lệ chốt cao nhất" value={data.best.rateMonth ? pct(data.best.rateMonth.rate, 1) : '—'} note={data.best.rateMonth ? `tháng ${mLabel(data.best.rateMonth.month)} · ${vi.format(data.best.rateMonth.orders)} đơn lên` : 'cần tháng có từ 30 đơn lên'} />}
        </ul>
      </section>
  );
  const monthsSec = () => (
        <section className="min-w-0">
          <h4 className="mb-2 text-[13px] font-semibold">Từng tháng</h4>
          <ul data-ui="list" className="divide-y divide-line rounded-xl border border-line">
            {[...data.months].reverse().map((m) => (
              <li key={m.month} className="grid grid-cols-[3.2rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 text-[13px]">
                <span className="num font-semibold">{mLabel(m.month)}</span>
                <span className="num min-w-0 truncate text-ink-2">{shortMoney(m.net)} · {vi.format(m.closedOrders)} đơn{m.rate !== null && <> · <span className={m.rate >= RATE_THRESHOLDS.good ? 'text-good' : 'text-bad'}>{pct(m.rate, 1)}</span></>}</span>
                <span className={`num text-[12px] ${m.rank !== null && m.rank <= 3 ? 'font-semibold text-[var(--warn)]' : 'text-ink-3'}`}>{m.rank ? `hạng ${m.rank}/${m.of}` : '—'}</span>
              </li>
            ))}
          </ul>
        </section>
  );
  const productsSec = () => (
        <section>
          <h4 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><Package size={15} aria-hidden="true" />Sản phẩm bán nhiều nhất tháng {mLabel(data.productsMonth)}</h4>
          <ul className="space-y-1.5">
            {data.products.map((p) => (
              <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-center gap-2 text-[13px]">
                <span className="truncate">{p.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-surface-2"><i className="block h-full rounded-full bg-primary" style={{ width: `${p.quantity / data.products[0].quantity * 100}%` }} /></span>
                <span className="num text-right">{vi.format(p.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
  );
  const defsList = () => (
      <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-ink-3">{Object.values(data.definitions).map((d) => <li key={d}>{d}</li>)}</ul>
  );
  // [hết khối chung]

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trên xuống: trạng thái, chọn POS, kỳ → "Cần xem" (tháng gần nhất chốt dưới 40%, trừ MKT) → một hàng ô số thành tích + tháng gần nhất
  // (bấm mở "Vì sao ra số này") → biểu đồ theo tháng → bảng chính Từng tháng → khối phụ thu gọn: Các mốc, Huy hiệu, Phân tích nhanh, Sản phẩm, Cách tính.
  if (uiMoi) {
    const last = data.months.at(-1) ?? null;
    const scope = `${data.name}${data.dept ? ` · ${DEPT[data.dept]}` : ''} · ${data.posSel.length ? data.pos.filter((p) => data.posSel.includes(p.id)).map((p) => p.name).join(', ') : 'mọi POS có tài khoản'}`;
    // Tỷ lệ chốt và mốc đỏ 40% chỉ cho Sale (CSKH, MKT không có tỷ lệ chốt, luật 31/10); tháng chưa có đơn lên không xét mốc.
    const rateMode = data.dept !== 'cskh' && !mkt;
    const lastKind = lastMonthKind(data.dept, last);
    const lastBad = !!last && closeRateWatched(data.dept, last) && overClose(last.rate);
    const monthWhy = (title: string, m: MonthRow): WhySpec => ({ title, value: shortMoney(m.net), scope: `${scope} · tháng ${mLabel(m.month)}`,
      rows: [{ label: 'Đơn chốt', value: vi.format(m.closedOrders) }, { label: 'Đơn lên', value: vi.format(m.orders) },
        ...(rateMode ? [{ label: 'Tỷ lệ chốt', value: m.orders ? pct(m.rate, 1) : 'chưa có đơn trong tháng', tone: closeRateWatched(data.dept, m) && overClose(m.rate) ? 'bad' as const : undefined }] : []),
        { label: 'Hạng trong bộ phận', value: m.rank ? `${m.rank}/${m.of}` : '—' }],
      definition: Object.values(data.definitions).join(' ') });
    const need: CanXemItem[] = last && lastBad ? [{ key: 'last-rate', team: true, text: `Tháng ${mLabel(last.month)}: chốt ${pct(last.rate, 1)}`, onClick: () => setWhy(monthWhy(`Tháng ${mLabel(last.month)}`, last)) }] : [];
    const k = (s: string) => `ui-moi:ho-so:${s}`;
    // Bấm một kỷ lục: khối "Theo kỳ" chuyển về đúng kỳ đó (đúng người, POS đang chọn) và cuộn lên khối ấy.
    const onPeriod = (r: PeriodRecord) => {
      setFocus({ id: data.id, start: r.start, end: r.end });
      document.getElementById('ho-so-theo-ky')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    // Bấm "Đơn lớn nhất": mở khung chi tiết đơn ngay với số đã có, rồi điền thêm từ API chi tiết đơn của trang Đơn nguồn.
    const big = data.records.biggest;
    const onOrder = () => {
      if (!big) return;
      const base: WhySpec = { title: 'Đơn lớn nhất', value: money(big.net), scope: `${scope} · từ trước tới nay`,
        rows: [{ label: 'Mã đơn', value: big.orderId }, { label: 'POS', value: big.posName }, { label: 'Trạng thái', value: ORDER_STATUS[big.status] ?? String(big.status) }, { label: 'Giờ chốt', value: vnTime(big.closedAt) }],
        definition: 'Đơn có doanh thu lớn nhất của người này trên các POS đang tính, đơn đã chốt trở đi, không tính Mới, Hủy, Xóa.' };
      const same = (cur: WhySpec | null) => cur?.title === base.title && cur.value === base.value;
      setWhy({ ...base, more: <p className="text-[12.5px] text-ink-3">Đang tải chi tiết đơn…</p> });
      void apiJson<OrderPeek>(`/api/raw/orders/detail?id=${encodeURIComponent(big.id)}`).then((d) => {
        const url = d.pancakeUrl;
        setWhy((cur) => (same(cur) ? {
          ...base,
          rows: [...(base.rows ?? []), { label: 'Giờ tạo', value: vnTime(d.createdAt) }, { label: 'Người bán', value: d.sellerName ?? '—' }, { label: 'Khách', value: d.customer || '—' }, { label: 'Doanh thu', value: money(d.net), strong: true }],
          more: d.items.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line text-[12.5px]">
              {d.items.map((i, n) => <li key={n} className="flex justify-between gap-2 px-3 py-1.5"><span className="min-w-0 break-words">{i.name}{i.bonus ? ' (tặng)' : ''} <span className="num text-ink-3">× {vi.format(i.quantity)}</span></span><span className="num whitespace-nowrap">{money(i.total)}</span></li>)}
            </ul>
          ) : undefined,
          action: url ? { label: 'Mở trên Pancake', onClick: () => { window.open(url, '_blank', 'noopener,noreferrer'); } } : undefined,
        } : cur));
      }, (e: Error) => { setWhy((cur) => (same(cur) ? { ...base, more: <p role="alert" className="text-[12.5px] text-bad">{e.message}</p> } : cur)); });
    };
    const lastCard = (
      <KpiCard icon={CalendarDays} tone="gray" label={last ? `Tháng gần nhất · ${mLabel(last.month)}` : 'Tháng gần nhất'} className={`${KPI_TIGHT} ${lastBad ? KPI_RED : ''}`}
        value={last && lastKind === 'rate' ? pct(last.rate, 1) : last && lastKind === 'net' ? shortMoney(last.net) : '—'}
        note={!last ? 'Chưa có số' : lastKind === 'empty' ? 'Chưa có đơn trong tháng'
          : lastKind === 'net' ? `${vi.format(last.closedOrders)} đơn ${mkt ? 'xác nhận · doanh số MKT' : 'chốt · DT chốt'}` : `${shortMoney(last.net)} · ${vi.format(last.closedOrders)} đơn · tỷ lệ chốt`}
        chart={data.months.length > 1 ? <DuoSpark cur={data.months.map((m) => rateMode ? m.rate : m.net)} bad={rateMode ? overClose : undefined} /> : undefined}
        onClick={last ? () => setWhy(monthWhy(`Tháng ${mLabel(last.month)}`, last)) : undefined} />
    );
    // Trên xuống (plan hồ sơ kỷ lục 01/12/2026): trạng thái → dải thông tin cơ bản (mốc + tổng từ trước tới nay) → chọn POS, kỳ → "Cần xem"
    // → "Tốt nhất từ trước tới nay" → biểu đồ, bảng Từng tháng → khối phụ thu gọn.
    return (
      <div className="min-w-0 space-y-4">
        {statusRow()}
        {factsSec(true)}
        <PosPick data={data} onPick={onPick} />
        <div id="ho-so-theo-ky" className="scroll-mt-20"><ProfilePeriod id={data.id} posSel={data.posSel} focus={focus?.id === data.id ? focus : null} /></div>
        <CanXemStrip items={need} note={`Tỷ lệ chốt tháng dưới ${BOSS_CLOSE_RED}%`} />
        <RecordsBlock rec={data.records} mkt={mkt} scope={scope} onPeriod={onPeriod} onOrder={onOrder} lastCard={lastCard} />
        {data.months.length > 0 && <MonthCharts months={data.months} mkt={mkt} />}
        {data.months.length > 0 && monthsSec()}
        <div className="grid min-w-0 gap-3">
          <FoldBlock icon={Award} title={`Huy hiệu · ${data.badges.length}`} storageKey={k('badges')}>{badgesSec()}</FoldBlock>
          {notes.length > 0 && <FoldBlock icon={TrendingUp} title="Phân tích nhanh" storageKey={k('notes')}>{notesSec()}</FoldBlock>}
          {data.products.length > 0 && <FoldBlock icon={Package} title={`Sản phẩm bán nhiều nhất tháng ${mLabel(data.productsMonth)}`} storageKey={k('products')}>{productsSec()}</FoldBlock>}
          <FoldBlock icon={Flag} title="Cách tính" storageKey={k('defs')}>{defsList()}</FoldBlock>
        </div>
        <WhySheet spec={why} onClose={() => setWhy(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {statusRow()}
      <PosPick data={data} onPick={onPick} />
      <ProfilePeriod id={data.id} posSel={data.posSel} />

      {factsSec()}

      {badgesSec()}

      {notes.length > 0 && (
        notesSec()
      )}

      {bestSec()}

      {data.months.length > 0 && <MonthCharts months={data.months} mkt={mkt} />}

      {data.months.length > 0 && (
        monthsSec()
      )}

      {data.products.length > 0 && (
        productsSec()
      )}

      {defsList()}
    </div>
  );
}

/** Trang Hồ sơ nhân sự (anh Vũ 09/11/2026: trang riêng, tách bạch, chỉ anh và anh Nghĩa xem). Trái: tìm tên + lọc bộ phận + danh sách;
 *  phải: hồ sơ người đang chọn. Điện thoại: một cột, chọn người thì hiện hồ sơ, nút "Danh sách" để quay lại. Mã người ghi lên địa chỉ (?id=) để F5 giữ nguyên. */
export function StaffProfilePage({ onBack, uiMoi = false }: { onBack?: () => void; /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới, tắt thì y như cũ. */ uiMoi?: boolean }) {
  const [today] = useState(() => todayVn());
  const target = useSyncExternalStore(subscribeStaffProfile, currentStaffProfile, () => null);
  const status = useStaffStatus();
  const [people, setPeople] = useState<ProfilePerson[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState<ProfileDeptFilter>('all');
  const [showList, setShowList] = useState(false);
  useEffect(() => {
    let live = true;
    void apiJson<{ people: ProfilePerson[] }>('/api/reports/staff-profile?list=1').then((r) => { if (live) setPeople(r.people); }, (e: Error) => { if (live) setListError(e.message); });
    return () => { live = false; };
  }, []);
  // F5: lấy lại người đang xem từ địa chỉ.
  useEffect(() => {
    if (currentStaffProfile()) return;
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) openStaffProfile(id, '');
  }, []);
  const id = target?.id ?? null;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('id', id); else url.searchParams.delete('id');
    window.history.replaceState(window.history.state, '', url);
    setShowList(false);
  }, [id]);
  useEffect(() => () => { const url = new URL(window.location.href); url.searchParams.delete('id'); window.history.replaceState(window.history.state, '', url); }, []);

  const [state, setState] = useState<{ id: string; key: string; data?: StaffProfile; error?: string } | null>(null);
  const [pick, setPick] = useState<{ id: string; pos: string[] }>({ id: '', pos: [] });
  // Quy tắc POS (anh Vũ 12/11/2026): mặc định theo POS đang chọn ở đầu trang; ô POS riêng của hồ sơ vẫn đổi được.
  const [globalPos] = usePosIds();
  const pos = id && pick.id === id ? pick.pos : globalPos.length === POS.length ? [] : globalPos;
  const key = pos.join(',');
  useEffect(() => {
    if (!id) return;
    let live = true;
    void apiJson<StaffProfile>(`/api/reports/staff-profile?id=${encodeURIComponent(id)}${key ? `&pos=${encodeURIComponent(key)}` : ''}`)
      .then((data) => { if (live) setState({ id, key, data }); }, (e: Error) => { if (live) setState({ id, key, error: e.message }); });
    return () => { live = false; };
  }, [id, key]);
  const loading = state?.id === id && state?.key !== key;
  const shown = useMemo(() => (people ? filterPeople(people, q, dept, (pid) => status[pid] === 'left') : []), [people, q, dept, status]);
  // Giao diện mới (cờ THP_UI_MOI): chưa chọn ai thì tự mở hồ sơ người đầu danh sách, khỏi khung trống bên phải.
  // Chỉ màn từ 64rem (danh sách và hồ sơ đứng cạnh nhau); điện thoại vẫn thấy danh sách trước.
  const firstShown = shown[0];
  useEffect(() => {
    if (!uiMoi || id || !firstShown) return;
    if (!window.matchMedia('(min-width: 64rem)').matches) return;
    openStaffProfile(firstShown.id, firstShown.name);
  }, [uiMoi, id, firstShown]);
  const name = (state?.id === id ? state?.data?.name : undefined) || target?.name || people?.find((p) => p.id === id)?.name;

  const list = (
    <aside aria-label="Danh sách nhân sự" className={`min-w-0 flex-col gap-2 lg:sticky lg:top-[calc(env(safe-area-inset-top,0px)+4.5rem)] lg:flex lg:max-h-[calc(100dvh-6rem)] ${id && !showList ? 'hidden' : 'flex'}`}>
      <label className="relative block">
        <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên…" aria-label="Tìm tên nhân sự"
          data-ui="search" className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-2 text-[13.5px] outline-none focus-visible:border-primary" />
      </label>
      <SegmentedControl<ProfileDeptFilter> ariaLabel="Lọc bộ phận" size="sm" value={dept} onChange={setDept}
        options={[{ value: 'all', label: 'Tất cả' }, { value: 'sale', label: 'Sale' }, { value: 'cskh', label: 'CSKH' }, { value: 'mkt', label: 'MKT' }]} />
      {listError ? <p role="alert" className="text-[13px] text-bad">{listError}</p> : !people ? <p className="text-[13px] text-ink-3">Đang tải danh sách…</p> : (
        <ul data-ui="list" className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-line">
          {shown.length ? shown.map((p) => {
            const s = status[p.id];
            return (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => openStaffProfile(p.id, p.name)} aria-current={p.id === id ? 'true' : undefined}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13.5px] tap hover:bg-tint-2 ${p.id === id ? 'bg-tint-2 font-semibold text-primary' : ''}`}>
                  <span className={`min-w-0 truncate ${p.id === id || !s ? '' : STATUS_CLASS[s]}`}>{p.name}</span>
                  <span className="shrink-0 text-[11px] text-ink-3">{s ? STAFF_STATUSES[s] : DEPT[p.dept]}</span>
                </button>
              </li>
            );
          }) : <li className="px-3 py-3 text-[13px] text-ink-3">Không có ai khớp.</li>}
        </ul>
      )}
      {people && <p className="text-[11px] text-ink-3">{vi.format(shown.length)} / {vi.format(people.length)} người · người có tài khoản POS thuộc Sale, CSKH (theo team) hoặc tên có hậu tố MKT</p>}
    </aside>
  );

  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  // fold: chỉ bố cục mới truyền (thu gọn thẻ); bố cục cũ không truyền nên thẻ y như trước.
  const backBtn = (/*{}*/) => (
        onBack && <button type="button" onClick={onBack} className="tap inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-ink-2 hover:bg-tint-2 hover:text-primary"><ArrowLeft size={15} />Quay lại</button>
  );
  const listBtn = (/*{}*/) => (
        id && !showList && <button type="button" onClick={() => setShowList(true)} className="tap ml-auto inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-[13px] lg:hidden"><Users size={14} />Danh sách</button>
  );
  const profileSec = (moi?: boolean) => (
        <section aria-label="Hồ sơ" aria-live="polite" className={`min-w-0 ${id && !showList ? '' : 'max-lg:hidden'}`}>
          {!id ? <p data-ui="box" className="rounded-xl border border-dashed border-line p-6 text-center text-[13.5px] text-ink-3">Chọn một người ở danh sách để xem hồ sơ.</p>
            : <>
              <h3 className="mb-2 text-xl font-semibold text-ink">{name ?? 'Nhân sự'}</h3>
              {state?.id === id && state?.error ? <p role="alert" className="text-bad">{state.error}</p>
                : state?.id !== id || !state?.data ? <p className="text-ink-3">Đang tải hồ sơ…</p>
                : <div className={loading ? 'opacity-50 transition-opacity' : undefined}><StaffProfileBody data={state.data} today={today} onPick={(p) => setPick({ id, pos: p })} uiMoi={moi} /></div>}
            </>}
        </section>
  );
  // [hết khối chung]

  // Bố cục kiểu mới (cờ THP_UI_MOI): đầu trang PageHeadMoi (tên trang, người đang xem; nút quay lại / danh sách), danh sách + hồ sơ kiểu mới.
  if (uiMoi) return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeadMoi title="Hồ sơ nhân sự" hint="Trang riêng, chỉ người có quyền xem"
        scope={id ? `${name ?? 'Nhân sự'} · số theo POS và kỳ chọn trong hồ sơ · chỉ người có quyền xem` : 'Chọn một người ở danh sách để xem hồ sơ · chỉ người có quyền xem'}
        right={<>{backBtn()}{listBtn()}</>} />
      <div className="grid min-w-0 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        {list}
        {profileSec(true)}
      </div>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {backBtn()}
        <h2 data-ui="page-title" className="text-lg font-semibold text-ink">Hồ sơ nhân sự</h2>
        {listBtn()}
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        {list}
        {profileSec()}
      </div>
    </div>
  );
}
