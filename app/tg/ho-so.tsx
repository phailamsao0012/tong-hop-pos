'use client';

// Hồ sơ một nhân viên gọn trong một màn, cùng khung với Tổng quan (anh Vũ 30/12/2026: "vào chi tiết thì … vẫn là fomat cũ, không gọn gàng").
// Chỉ bày lại số có sẵn: hồ sơ và số theo kỳ (/api/reports/staff-profile), theo giờ và số khách (/api/reports/overview), số về của Marketing
// (/api/marketing/analytics), KPI (/api/targets). Không tính thêm công thức mới.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Banknote, CalendarDays, Check, ChevronDown, Coins, Percent, Phone, RotateCw, Search, Users, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { kpiNeedPerDay } from '@/lib/kpi/kpi-need';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { JOIN_SOURCE_LABELS } from '@/lib/reports/growth-calc';
import type { StaffProfile } from '@/lib/reports/staff-profile';
import { filterPeople, type ProfileDeptFilter, type ProfilePerson } from '@/lib/reports/staff-profile-list';
import type { PeriodCard, StaffProfilePeriod } from '@/lib/reports/staff-profile-period';
import { RECORD_UNITS, type PeriodRecord, type RecordUnit, type StaffRecords } from '@/lib/reports/staff-records';
import type { TheoGio } from '@/lib/reports/theo-gio';
import { cancelRateClass, closeRateClass } from '@/lib/shared/close-rate';
import { presetRange } from '@/lib/shared/periods';
import { POS } from '@/lib/shared/report-model';
import { STAFF_STATUSES, type StaffStatus } from '@/lib/teams/staff-status';
import { useGoalShare } from '../goal-share-store';
import { analyticsUrl, type Analytics } from '../mkt-headline';
import { BadgeMedal } from '../staff-badges';
import { openStaffProfile } from '../staff-profile-link';
import { daysInMonth, type TargetItem } from '../targets-panel';
import { ErrorBox, InfoTip, Tooltip, dmy, money, pct, short, vi } from '../ui-kit';
import { useApi } from '../use-api';
import { cotGio, gopThang, type HaiNgay } from './gio';
import { ChoTai, CongDon, CongDonGio, DsSo, DsThanh, ONho, The, TheLon, TheNgay, TheTab, tenGon, type NgayV } from './manh';

const DEPT: Record<string, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing' };
const full = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—');
const mm = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const TEN_KY: Record<RecordUnit, string> = { day: 'Ngày', week: 'Tuần', month: 'Tháng', year: 'Năm' };
/** Nhãn thời gian của một kỳ kỷ lục: ngày, tuần (thứ Hai tới Chủ nhật), tháng, năm. */
const nhanKyLuc = (r: Pick<PeriodRecord, 'unit' | 'start' | 'end'>) =>
  r.unit === 'day' ? full(r.start) : r.unit === 'week' ? `${dmy(r.start)}–${full(r.end)}` : r.unit === 'month' ? mm(r.start) : r.start.slice(0, 4);

// ---------- Kỳ ----------
type Ky = 'today' | 'yesterday' | 'week' | 'thisWeek' | 'month' | 'lastMonth' | 'all' | 'custom';
const KY: { value: Ky; label: string }[] = [
  { value: 'today', label: 'Hôm nay' }, { value: 'yesterday', label: 'Hôm qua' }, { value: 'week', label: '7 ngày' }, { value: 'thisWeek', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' }, { value: 'lastMonth', label: 'Tháng trước' }, { value: 'all', label: 'Từ đầu' }, { value: 'custom', label: 'Chọn ngày' },
];

/** Tên lớn, bấm vào thì mở ô tìm để đổi người. */
function DoiNguoi({ id, name, people, loi, status }: { id: string | null; name?: string; people: ProfilePerson[] | null; loi: string | null; status: Map<string, StaffStatus> | Record<string, StaffStatus | undefined> }) {
  const [mo, setMo] = useState(!id), [q, setQ] = useState(''), [bp, setBp] = useState<ProfileDeptFilter>('all');
  const st = status as Record<string, StaffStatus | undefined>;
  const ds = useMemo(() => (people ? filterPeople(people, q, bp, (x) => st[x] === 'left') : []), [people, q, bp, st]);
  return (
    <Popover open={mo} onOpenChange={(o) => { setMo(o); if (!o) setQ(''); }}>
      <PopoverTrigger render={<button type="button" className="tg-hs-ten" aria-label={name ? `${name}, đổi người` : 'Chọn người'} title={name ? `${name}. Bấm để đổi người` : 'Chọn người'} />}><h1>{name ? tenGon(name) : 'Chọn người'}</h1><ChevronDown size={18} aria-hidden="true" /></PopoverTrigger>
      <PopoverContent align="start" className="tg-hs-doi w-[340px] max-w-[calc(100vw-24px)] gap-2 p-2">
        <label className="tg-luong-tim"><Search size={15} aria-hidden="true" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên" aria-label="Tìm tên nhân viên" /></label>
        <span className="tg-cong-tac">{([['all', 'Tất cả'], ['sale', 'Sale'], ['cskh', 'CSKH'], ['mkt', 'MKT']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={bp === k} onClick={() => setBp(k)}>{l}</button>)}</span>
        {loi ? <p className="p-2 text-bad" role="alert">{loi}</p> : !people ? <p className="p-2 text-ink-3">Đang tải…</p> : <ul>{ds.map((p) => (
          <li key={p.id}><button type="button" className="tg-muc tron" aria-current={p.id === id ? 'true' : undefined} onClick={() => { openStaffProfile(p.id, p.name); setMo(false); setQ(''); }}>
            <span>{tenGon(p.name)}</span><small>{st[p.id] ? STAFF_STATUSES[st[p.id]!] : DEPT[p.dept]}</small></button></li>))}
          {!ds.length && <li className="p-2 text-ink-3">Không có ai khớp.</li>}</ul>}
      </PopoverContent>
    </Popover>
  );
}

const doi = (c?: PeriodCard) => !c || c.value === null || c.prev === null ? null : c.kind === 'pct' ? c.value - c.prev : c.prev ? (c.value - c.prev) / c.prev * 100 : null;
const phanTram = (a: number, b: number) => (b ? (a - b) / b * 100 : null);
type Tq = { current: { total: { closedCustomers: number | null; closedNet: number } }; previous?: { total: { closedCustomers: number | null } } | null; gio?: TheoGio };

export function TrangHoSo({ id, name, data, loi, dangTai, dangTinh, tinhLai, today, people, loiDs, status, onBack, gioTinh }: {
  id: string | null; name?: string; data: StaffProfile | null; loi?: string; /** Đang đổi cửa hàng. */ dangTai: boolean; dangTinh: boolean; tinhLai: () => void; today: string;
  people: ProfilePerson[] | null; loiDs: string | null; status: Record<string, StaffStatus | undefined>; onBack?: () => void; gioTinh: (at: string) => string;
}) {
  const [ky, setKy] = useState<Ky>('month');
  const [tay, setTay] = useState(() => presetRange('month', today)!);
  const k = ky === 'custom' ? tay : presetRange(ky, today)!;
  const ngayLam = data?.tenure?.joined ? Math.max(0, Math.round((Date.parse(today) - Date.parse(data.tenure.joined)) / 86400000)) : null;
  const tt = id ? status[id] : undefined;
  return (
    <div className="tg-ho-so">
      <header className="tg-hs-dau">
        {onBack && <button type="button" className="tg-hs-lui" onClick={onBack} aria-label="Quay lại" title="Quay lại"><ArrowLeft size={17} /></button>}
        <DoiNguoi id={id} name={name} people={people} loi={loiDs} status={status} />
        {data && <p>{[data.dept && DEPT[data.dept], ngayLam !== null && `${vi.format(ngayLam)} ngày`, tt && tt !== 'working' && STAFF_STATUSES[tt]].filter(Boolean).join(' · ')}
          <button type="button" onClick={tinhLai} disabled={dangTinh} aria-label="Tính lại số" title={`${data.cache ? `Tính sẵn lúc ${gioTinh(data.cache.at)}` : 'Số vừa tính'}. Bấm để tính lại`}><RotateCw size={13} className={dangTinh ? 'animate-spin motion-reduce:animate-none' : ''} /></button></p>}
        <div className="tg-hs-ky">
          {ky === 'custom' && <><input type="date" className="field w-auto" aria-label="Từ ngày" value={tay.start} max={tay.end} onChange={(e) => e.target.value && setTay((c) => ({ ...c, start: e.target.value }))} /><input type="date" className="field w-auto" aria-label="Đến ngày" value={tay.end} min={tay.start} max={today} onChange={(e) => e.target.value && setTay((c) => ({ ...c, end: e.target.value }))} /></>}
          <span className="tg-cong-tac">{KY.map((x) => <button key={x.value} type="button" aria-pressed={ky === x.value} onClick={() => setKy(x.value)}>{x.label}</button>)}</span>
        </div>
      </header>
      {loi ? <ErrorBox error={loi} /> : !id ? <p className="tg-trong">Bấm tên ở trên để chọn người.</p> : !data ? <ChoTai />
        : <div className={dangTai ? 'opacity-50 transition-opacity' : undefined}><ThanHoSo key={id} p={data} today={today} tu={k.start} den={k.end} tuDau={ky === 'all'} /></div>}
    </div>
  );
}

function ThanHoSo({ p, today, tu, den, tuDau }: { p: StaffProfile; today: string; tu: string; den: string; tuDau: boolean }) {
  const q = (s: string, e: string) => `/api/reports/staff-profile?${new URLSearchParams({ period: '1', id: p.id, start: s, end: e, ...(p.posSel.length ? { pos: p.posSel.join(',') } : {}) })}`;
  const { data, error, loading, reload } = useApi<StaffProfilePeriod>(q(tu, den), { keep: true });
  const mkt = p.dept === 'mkt', chot = p.dept !== 'mkt' && p.dept !== 'cskh', motNgay = tu === den, homNay = den === today;
  const posIds = p.posSel.length ? p.posSel : POS.map((x) => x.id), soNgayKy = Math.round((Date.parse(den) - Date.parse(tu)) / 86400000) + 1;
  // Số khách của CSKH và số từng giờ: đúng số trang Tổng quan khi xem riêng người này. Kỳ quá dài thì không hỏi thêm.
  const tqUrl = !mkt && p.dept && data && (motNgay || p.dept === 'cskh') && soNgayKy <= 62
    ? `/api/reports/overview?${new URLSearchParams({ start: tu, end: den, posIds: posIds.join(','), team: p.dept, employeeIds: p.id, groupBy: 'day', compare: 'custom', cstart: data.previous.start, cend: data.previous.end, ...(motNgay ? { gio: '1' } : {}) })}` : null;
  // Không hỏi (kỳ quá dài) thì không được giữ số của kỳ trước.
  const tqTai = useApi<Tq>(tqUrl, { keep: false }).data, tq = tqUrl ? tqTai : null;
  const mkUrl = mkt && soNgayKy <= 62 ? analyticsUrl({ start: tu, end: den, posIds, seg: 'all', marketerId: p.id, teamId: null, product: null, saleTeam: null }) + (motNgay ? '&gio=1' : '') : null;
  const mkTai = useApi<Analytics>(mkUrl, { keep: false }).data, mk = mkUrl ? mkTai : null;
  // KPI tính theo tháng của ngày cuối kỳ, không theo kỳ đang xem.
  const thang = den.slice(0, 7), cuoiThang = `${thang}-${String(daysInMonth(thang)).padStart(2, '0')}`;
  const cuaThang = useApi<StaffProfilePeriod>(q(`${thang}-01`, cuoiThang < today ? cuoiThang : today), { keep: true }).data;
  // Kỳ vừa chọn không tính được thì báo, không để số của kỳ trước nằm dưới nhãn kỳ mới.
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <ChoTai />;

  const o = Object.fromEntries(data.cards.map((c) => [c.key, c])) as Partial<Record<PeriodCard['key'], PeriodCard>>;
  const net = o.net!, don = o.closed!, tenTien = mkt ? 'Doanh số MKT' : 'Doanh thu';
  const aov = o.aov ?? { value: don.value ? (net.value ?? 0) / don.value : null, prev: don.prev ? (net.prev ?? 0) / don.prev : null, kind: 'money', key: 'aov', label: '' } satisfies PeriodCard;
  // Sale, CSKH: cùng cách đếm với hồ sơ (như trang Tổng quan). Marketing đếm ở trang riêng nên chỉ vẽ khi cộng lại đúng số lớn.
  const gioTho: HaiNgay | undefined = motNgay ? tq?.gio ?? mk?.gio : undefined;
  const gio = gioTho && (!mkt || gioTho.nay.reduce((n, r) => n + r.net, 0) === net.value) ? gioTho : undefined;
  const ngay: NgayV[] = data.days.map((d) => ({ day: d.day, v: d.net, don: d.orders }));
  // "Từ đầu" tính từ ngày mở công ty: đường bắt đầu ở ngày đầu tiên người này có số.
  const duong = tuDau ? ngay.slice(Math.max(0, ngay.findIndex((r) => r.v > 0))) : ngay;
  const theoThang: NgayV[] | null = tuDau ? p.months.map((m) => ({ day: `${m.month}-01`, v: m.net, don: m.closedOrders })) : soNgayKy > 62 ? gopThang(ngay) : null;
  const gan = ngay.slice(-14), cotNho = (f: (r: NgayV) => number) => (gan.length > 1 ? gan.map(f) : undefined);
  const goi = (c: PeriodCard, chu: (n: number) => string, them?: string) => <><b>{chu(c.value ?? 0)}</b>{c.prev !== null && <span className="r"><span>Kỳ trước</span><span className="num">{chu(c.prev)}</span></span>}{them && <span className="how block">{them}</span>}</>;
  const phamVi = `${data.definitions.scope}${data.cache ? ` Tính sẵn ban đêm, từ ${dmy(data.cache.liveFrom)} tới nay tính lại lúc mở.` : ''}`;
  const khach = tq?.current.total.closedCustomers, khachTruoc = tq?.previous?.total.closedCustomers;
  const sp = mkt ? (mk?.products ?? []).filter((x) => x.net > 0).sort((a, b) => b.net - a.net).slice(0, 5).map((x) => ({ ten: x.product, sl: x.closed, tien: x.net }))
    : data.products.slice(0, 5).map((x) => ({ ten: x.name, sl: x.quantity, tien: x.total }));
  const spMax = Math.max(1, ...sp.map((x) => (mkt ? x.tien : x.sl)));
  const kl = p.records;
  return <>
    <div className={`tg-luoi tg-hs-luoi ${loading ? 'tg-cho' : ''}`} aria-busy={loading}>
      <div className="tg-hang1">
        <TheLon icon={Banknote} ten={tenTien} so={short(net.value ?? 0)} d={doi(net)} i={phamVi}>
          {gio ? <CongDonGio g={gio} homNay={homNay} /> : duong.length > 1 && <CongDon day={duong.map((r) => r.v)} truoc={data.prevDays?.map((r) => r.net)} soNgay={duong.length} dau={duong.length > 300 ? full(duong[0].day) : dmy(duong[0].day)} cuoi={dmy(den)} />}
        </TheLon>
        <ONho icon={Check} ten={mkt ? 'Đơn xác nhận' : 'Đơn chốt'} so={vi.format(don.value ?? 0)} d={doi(don)} day={cotNho((r) => r.don ?? 0)} goi={goi(don, (n) => `${vi.format(n)} đơn`)} />
        <ONho icon={Coins} ten="Một đơn" so={aov.value === null ? '—' : short(aov.value)} d={doi(aov)} day={cotNho((r) => (r.don ? r.v / r.don : 0))} goi={goi(aov, money, `${tenTien} chia số đơn.`)} />
        {mkt ? <>
          <ONho icon={Phone} ten="Số về" so={mk ? vi.format(mk.current.phones) : mkUrl ? '…' : '—'} phu={mkUrl ? undefined : 'xem kỳ tới 62 ngày'} d={mk ? phanTram(mk.current.phones, mk.prev.phones) : null} day={mk && mk.timeline.length > 1 ? mk.timeline.slice(-14).map((r) => r.phones) : undefined} goi="Số điện thoại khác nhau trên đơn tạo trong kỳ đã chia cho Sale." />
          <ONho icon={CalendarDays} ten="Ngày có đơn" so={vi.format(o.days?.value ?? 0)} phu={`trên ${vi.format(soNgayKy)} ngày`} />
        </> : <>
          <ONho icon={X} ten="Tỷ lệ hủy" diem xau so={pct(o.cancel?.value)} lop={cancelRateClass(o.cancel?.value ?? null)} d={doi(o.cancel)} phanTram={o.cancel?.value ?? null} goi={goi(o.cancel!, pct, data.definitions.cancel)} />
          {chot ? <ONho icon={Percent} ten="Tỷ lệ chốt" diem so={pct(o.rate?.value)} lop={closeRateClass(o.rate?.value ?? null)} d={doi(o.rate)} phanTram={o.rate?.value ?? null} goi={goi(o.rate!, pct, data.definitions.rate)} />
            : <ONho icon={Users} ten="Khách" so={khach === null || khach === undefined ? (tqUrl && !tq ? '…' : '—') : vi.format(khach)} d={khach && khachTruoc ? phanTram(khach, khachTruoc) : null} phu={!tqUrl ? 'xem kỳ tới 62 ngày' : don.value && khach ? `${(don.value / khach).toFixed(1).replace('.', ',')} đơn một khách` : undefined} goi="Số điện thoại khác nhau có đơn chốt trong kỳ." />}
        </>}
        <TheKpi p={p} thang={thang} today={today} net={cuaThang?.cards.find((c) => c.key === 'net')?.value ?? null} />
      </div>
      <div className="tg-hang2">
        {gio ? <TheNgay ten="Theo giờ" cap="hour" day={cotGio(gio, homNay)} nhan={tenTien} i="Theo giờ tạo đơn." tenTruoc={homNay ? 'Hôm qua' : 'Ngày trước'} />
          : motNgay ? <TheNgay ten="Theo giờ" day={[]} /> : <TheNgay ten={theoThang ? 'Theo tháng' : 'Theo ngày'} cap={theoThang ? 'month' : 'day'} day={theoThang ?? ngay} nhan={tenTien} />}
        <The ten="Sản phẩm" lop="tg-hs-sp" i={mkt ? 'Sản phẩm theo sheet chi phí. Đơn có nhiều sản phẩm tính ở mỗi sản phẩm.' : data.definitions.products}>{sp.length ? <DsThanh ds={sp.map((x) => ({ key: x.ten, ten: <span title={x.ten}>{x.ten}</span>, so: mkt ? short(x.tien) : vi.format(x.sl), phu: mkt ? `${vi.format(x.sl)} đơn` : short(x.tien), ti: (mkt ? x.tien : x.sl) / spMax * 100 }))} /> : <p className="tg-trong">{mkt && !mkUrl ? 'Xem được với kỳ tới 62 ngày.' : 'Chưa có số.'}</p>}</The>
        <The ten="Kỷ lục" i={kl ? `Tính trên mọi ngày từ đơn đầu tiên, theo cửa hàng đang chọn. ${mkt ? 'Doanh số MKT theo ngày tạo đơn.' : 'Doanh thu chốt theo ngày chốt.'}` : undefined}>
          {kl ? <DsSo ds={(['day', 'week', 'month'] as const).map((u) => { const r = kl.net[u]; return { ten: TEN_KY[u], so: r ? short(r.net) : '—', phu: r ? nhanKyLuc(r) : undefined, goi: r ? `${vi.format(r.closed)} đơn` : undefined }; })} />
            : <DsSo ds={[{ ten: 'Ngày', so: p.best.day ? short(p.best.day.net) : '—', phu: full(p.best.day?.day) }, { ten: 'Tháng', so: p.best.month ? short(p.best.month.net) : '—', phu: p.best.month ? mm(p.best.month.month) : undefined }]} />}</The>
      </div>
    </div>
    <TheTab tabs={[
      p.months.length > 0 && { id: 'thang', ten: 'Từng tháng', noi: <TungThang p={p} chot={chot} today={today} /> },
      !!kl && { id: 'ky-luc', ten: 'Kỷ lục', noi: <KyLuc kl={kl} mkt={mkt} chot={chot} /> },
      { id: 'huy-hieu', ten: 'Huy hiệu', so: p.badges.length, noi: p.badges.length ? <ul className="tg-hs-hh">{p.badges.map((b) => <li key={b.key}>{/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- huy hiệu có lời giải thích, bàn phím phải dừng được ở đây */}
      <Tooltip content={b.note}><span tabIndex={0}><BadgeMedal tier={b.tier} size={24} />{b.label}</span></Tooltip></li>)}</ul> : <p className="tg-trong">Chưa có huy hiệu.</p> },
      { id: 'thong-tin', ten: 'Thông tin', noi: <ThongTin p={p} /> },
    ]} />
  </>;
}

/** KPI tháng và hạng trong phòng. KPI đọc đường /api/targets: ai không được xem KPI thì máy chủ không trả, thẻ chỉ còn hạng. */
function TheKpi({ p, thang, today, net }: { p: StaffProfile; thang: string; today: string; net: number | null }) {
  const { data } = useApi<{ items: TargetItem[] }>(p.dept === 'mkt' ? null : `/api/targets?month=${thang}`, { keep: true });
  const share = useGoalShare(thang), t = data?.items.find((i) => i.scope === 'employee' && i.refId === p.id);
  const goal = t?.revenue ? share.scale(t.revenue, [p.id]) : 0, da = net ?? 0, can = kpiNeedPerDay(goal, da, thang, today);
  const mkt = p.dept === 'mkt', m = p.months.find((x) => x.month === thang), truoc = p.months.filter((x) => x.month < thang).at(-1);
  return (
    <section className="tg-the tg-viec tg-hs-kpi" aria-label="KPI tháng và hạng">
      <h2>{mkt ? 'Tháng' : 'KPI tháng'} {Number(thang.slice(5))}{goal > 0 && <InfoTip text={`${t?.nguon === 'cong-ty' ? 'KPI công ty' : 'KPI sếp đặt'}. Doanh thu chốt cả tháng chia KPI, không theo kỳ đang xem.${share.note ? ` Dùng ${share.note}.` : ''}`} />}</h2>
      {goal > 0 ? <><div className="tg-hs-dat"><b className="num">{net === null ? '…' : pct(da / goal * 100, 0)}</b><span className="num">{short(da)} / {short(goal)}</span></div>
        <span className="tg-thanh dam"><i style={{ width: `${Math.min(100, da / goal * 100)}%` }} /></span></> : mkt ? <div className="tg-hs-dat"><b className="num">{net === null ? '…' : short(net)}</b></div> : <p className="tg-hs-chua">{t?.khongTinh ? 'Không tính KPI' : 'Chưa đặt KPI'}</p>}
      <dl>
        {goal > 0 && can.state !== 'past' && <div><dt>Cần mỗi ngày</dt><dd className="num">{can.state === 'need' ? short(can.perDay) : can.state === 'reached' ? 'Đạt' : '—'}</dd></div>}
        {goal <= 0 && truoc && <div><dt>Tháng trước</dt><dd className="num">{short(truoc.net)}</dd></div>}
        <div><dt>Hạng trong phòng</dt><dd className="num">{m?.rank ? <>{m.rank}<small>/{m.of}</small></> : '—'}</dd></div>
      </dl>
    </section>
  );
}

function TungThang({ p, chot, today }: { p: StaffProfile; chot: boolean; today: string }) {
  const ds = [...p.months].reverse(), qua = p.months.filter((m) => m.month < today.slice(0, 7)), nay = p.months.find((m) => m.month === today.slice(0, 7));
  const max = Math.max(1, ...ds.map((m) => m.net)), uoc = nay && qua.length ? nay.net / Number(today.slice(8, 10)) * daysInMonth(nay.month) : null;
  const co30 = qua.filter((m) => m.rate !== null && m.orders >= 30);
  const them: [string, string][] = [
    ...(uoc !== null ? [['Ước cả tháng này', short(uoc)] as [string, string]] : []),
    ...(qua.length >= 3 ? [['Trung bình, tháng đã xong', short(qua.reduce((a, m) => a + m.net, 0) / qua.length)] as [string, string]] : []),
    ...(chot && co30.length ? [['Chốt trung bình, tháng đã xong', pct(co30.reduce((a, m) => a + (m.rate ?? 0), 0) / co30.length)] as [string, string]] : []),
  ];
  return <div className="tg-hs-thang">
    <table className="tbl"><thead><tr><th>Tháng</th><th><span className="sr-only">Mức</span></th><th className="n">Doanh thu</th><th className="n">Đơn</th>{chot && <th className="n">Tỷ lệ chốt</th>}<th className="n">Hạng</th></tr></thead>
      <tbody>{ds.map((m) => <tr key={m.month}><td className="num">{mm(m.month)}</td><td className="tg-hs-muc" aria-label={`${Math.round(m.net / max * 100)}% tháng cao nhất`}><span className={`tg-thanh ${m.rank !== null && m.rank <= 3 ? 'dam' : ''}`}><i style={{ width: `${m.net / max * 100}%` }} /></span></td><td className="n">{short(m.net)}</td><td className="n">{vi.format(m.closedOrders)}</td>{chot && <td className={`n ${closeRateClass(m.rate)}`}>{pct(m.rate)}</td>}<td className="n">{m.rank ? `${m.rank}/${m.of}` : '—'}</td></tr>)}</tbody></table>
    {them.length > 0 && <dl>{them.map(([a, b]) => <div key={a}><dt>{a}</dt><dd className="num">{b}</dd></div>)}</dl>}
  </div>;
}

function KyLuc({ kl, mkt, chot }: { kl: StaffRecords; mkt: boolean; chot: boolean }) {
  const nam = kl.net.year, b = kl.biggest, d = kl.topClosedDay, rate = chot ? kl.rate : null;
  const o: { ten: string; so: string; phu?: ReactNode }[] = [
    ...(mkt ? [] : [{ ten: 'Đơn lớn nhất', so: b ? short(b.net) : '—', phu: b ? `${full(b.day)} · ${b.posName} · đơn ${b.orderId}` : undefined }]),
    { ten: 'Ngày nhiều đơn nhất', so: d ? `${vi.format(d.closed)} đơn` : '—', phu: d ? `${full(d.start)} · ${short(d.net)}` : undefined },
    { ten: 'Năm cao nhất', so: nam ? short(nam.net) : '—', phu: nam ? `${nhanKyLuc(nam)} · ${vi.format(nam.closed)} đơn` : undefined },
    ...(kl.total ? [{ ten: 'Tổng tới nay', so: short(kl.total.net), phu: `${vi.format(kl.total.closed)} đơn${chot && kl.total.rate !== null ? ` · chốt ${pct(kl.total.rate)}` : ''}` }] : []),
    ...(rate ? RECORD_UNITS.map((u) => { const r = rate[u]; return { ten: `Chốt cao nhất, ${TEN_KY[u].toLowerCase()}`, so: r ? pct(r.rate) : '—', phu: r ? `${nhanKyLuc(r)} · ${vi.format(r.createdClosed)}/${vi.format(r.orders)} đơn` : `Chưa đủ ${vi.format(kl.min[u])} đơn` }; }) : []),
  ];
  return <OChu ds={o} />;
}
function ThongTin({ p }: { p: StaffProfile }) {
  const f = p.firstOrder;
  return <OChu ds={[
    { ten: 'Ngày vào làm', so: full(p.tenure?.joined), phu: p.tenure ? `theo ${JOIN_SOURCE_LABELS[p.tenure.source]}` : undefined },
    { ten: 'Tài khoản POS', so: `${p.pos.length} cửa hàng`, phu: p.posCreated ? `từ ${full(p.posCreated)}` : undefined },
    { ten: 'Đơn đầu tiên', so: full(p.firstOrderDay), phu: f ? `đơn ${f.orderId} · ${short(f.net)} · ${ORDER_STATUS[f.status] ?? ''}` : undefined },
    { ten: 'Đơn gần nhất', so: full(p.lastOrderDay) },
  ]} />;
}
/** Hàng số không khung: nhãn, số, một dòng phụ. */
const OChu = ({ ds }: { ds: { ten: string; so: string; phu?: ReactNode }[] }) => <dl className="tg-hs-o">{ds.map((r) => <div key={r.ten}><dt>{r.ten}</dt><dd className="num">{r.so}</dd>{r.phu && <small className="num">{r.phu}</small>}</div>)}</dl>;
