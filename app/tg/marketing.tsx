'use client';

// Màn đầu Tổng quan Marketing theo Bản A. Số lấy từ hai đường trang đang gọi sẵn: /api/marketing/analytics (chi phí, doanh thu, ROAS, từng ngày)
// và /api/reports/marketing (`s`, phễu). Đang lọc riêng theo người chốt, sản phẩm, nguồn hay mốc khác thì mọi ô lấy từ `s`, vì chi phí
// không chia được theo các bộ lọc đó; như vậy cả màn cùng một phạm vi.
import type { ReactNode } from 'react';
import { Banknote, Check, CheckCircle2, PackageCheck, Phone, TrendingUp, Wallet } from 'lucide-react';
import { closeRateClass } from '@/lib/shared/close-rate';
import { todayVn } from '@/lib/shared/report-time';
import { analyticsUrl, newOnlyOf, roasText, type Analytics, type GioMkt } from '../mkt-headline';
import { setTeam, useTeam } from '../team-store';
import { ErrorBox, delta, dmy, money, pct, short, shortMoney, vi } from '../ui-kit';
import { useApi } from '../use-api';
import type { CellPick } from '../mkt-cell-dialog';
import { cotGio, duGio, trucGio } from './gio';
import { NewCskh, useNewCskh } from './hai-ben';
import { ChiaPhan, CongDon, CongDonGio, ChoTai, DsSo, DsThanh, ONho, The, TheLon, TheNgay } from './manh';

export type SoDon = {
  orders: number; phones: number; net: number; averageOrder: number | null; revenuePerPhone: number | null; createdOrders: number; confirmedOrders: number; confirmationRate: number | null;
  shippedOrders: number; shippingRate: number | null; deliveredOrders: number; deliveryRate: number | null; returnedOrders: number; cancelledOrders: number; receivedNet?: number;
  newOrders: number; newNet: number; cskhOrders: number; cskhNet: number;
};
const dong = (ten: string, so: ReactNode) => <span className="r" key={ten}><span>{ten}</span><span className="num">{so}</span></span>;
const phanTram = (a: number, b: number) => (b > 0 ? a / b * 100 : 0);
/** Chênh so kỳ trước; một trong hai kỳ không tính được thì không hiện. */
const chenh = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : delta(a, b));

function chia(tong: number, ds: { ten: string; net: number; don: number; truoc?: number; bam?: 'sale' | 'cskh'; goi: string }[]) {
  const co = ds.filter((x) => x.net || x.don);
  return co.length > 1 && <ChiaPhan ds={co.map((x) => ({ ten: x.ten, so: short(x.net), ti: phanTram(Math.max(0, x.net), tong), onClick: x.bam ? () => setTeam(x.bam!) : undefined,
    goi: <><b>{money(x.net)}</b>{dong('Đơn chốt', vi.format(x.don))}{x.truoc !== undefined && dong('Kỳ trước', shortMoney(x.truoc))}<span className="block">{x.goi}</span></> }))} />;
}
const KHAC = 'Người bán không thuộc Sale, CSKH, hoặc đơn chưa có người bán.';

export function ManMarketing({ start, end, posIds, marketerId, teamId, saleTeam, onOpen, rieng, s, tiLeChot: chot, nhanDon, moc, top, hai }: {
  start: string; end: string; posIds: string[]; marketerId: string | null; teamId: string | null; saleTeam: string | null; /** Không có thì tài khoản không xem được chi phí. */ onOpen?: () => void;
  /** Đang lọc theo thứ chi phí không chia được. */ rieng: boolean; s: SoDon; /** Đúng số ở dòng tổng của bảng Xếp hạng. */ tiLeChot: number | null; nhanDon: string; moc: string; top: ReactNode;
  /** Tham số của trang cho khối New và CSKH; null khi tài khoản không mở được. */ hai: { query: string; onPick: (p: CellPick) => void } | null;
}) {
  const seg = useTeam(), coPhi = !!onOpen && !rieng;
  const api = useApi<Analytics>(coPhi ? analyticsUrl({ start, end, posIds, seg, marketerId, teamId, product: null, saleTeam }) + (start === end ? '&gio=1' : '') : null, { keep: true });
  const data = coPhi ? api.data : null;
  const nc = useNewCskh(hai?.query ?? null), khoi = nc && hai && <NewCskh d={nc} onPick={hai.onPick} />;
  if (coPhi && !data) return api.error ? <ErrorBox error={api.error} onRetry={api.reload} /> : <ChoTai />;

  const cacBuoc = <DsThanh ds={([
    ['Đơn tạo', s.createdOrders, null], ['Đã xác nhận', s.confirmedOrders, null], ['Đã gửi', s.shippedOrders, dong('Trên đơn xác nhận', pct(s.shippingRate))],
    ['Đã nhận', s.deliveredOrders, dong('Trên đơn đã gửi', pct(s.deliveryRate))], ['Hoàn, hủy', s.returnedOrders + s.cancelledOrders, <>{dong('Hoàn', vi.format(s.returnedOrders))}{dong('Hủy', vi.format(s.cancelledOrders))}</>],
  ] as [string, number, ReactNode][]).map(([ten, n, goi], i) => ({ key: ten, ten, so: vi.format(n), ti: phanTram(n, s.createdOrders), phu: i ? pct(s.createdOrders ? n / s.createdOrders * 100 : null) : '', goi: goi ? <><b>{ten}: {vi.format(n)}</b>{goi}</> : undefined }))} />;
  const pheu = <The id="pheu-mkt" ten="Phễu đơn" i="Đơn có Marketer tạo trong kỳ, theo trạng thái hiện tại. Phần trăm tính trên đơn tạo.">{cacBuoc}</The>;
  const binhQuan = <The ten="Trung bình" lop="tg-viec"><DsSo ds={[{ ten: 'Một đơn', so: shortMoney(s.averageOrder), goi: `${money(s.averageOrder)}. Doanh thu chia số đơn.` }, { ten: 'Một số', so: shortMoney(s.revenuePerPhone), goi: `${money(s.revenuePerPhone)}. Doanh thu chia số điện thoại có đơn.` }]} /></The>;
  const daNhan = <ONho icon={PackageCheck} ten="Đã nhận" so={s.receivedNet === undefined ? '—' : short(s.receivedNet)} phanTram={s.receivedNet === undefined ? null : phanTram(s.receivedNet, s.net)} goi={<><b>{money(s.receivedNet)}</b>{dong('Trên doanh thu', pct(s.net && s.receivedNet !== undefined ? s.receivedNet / s.net * 100 : null))}<span className="block">Trong đơn đã chốt, phần đang ở Đã nhận hoặc Đã thu tiền.</span></>} />;

  // Không có bảng xếp hạng (Leader, Mentor bộ phận khác): phễu nằm luôn dưới doanh thu, trang gọn trong một hàng.
  if (!data) return (
    <div className="tg-luoi">
      <div className={`tg-hang1 ${top ? '' : 'cao'}`}>
        <TheLon id="mkt-revenue" icon={Banknote} ten="Doanh thu" so={short(s.net)} i={<><p>{money(s.net)}</p><p>Đơn có Marketer: {nhanDon.toLowerCase()}, {moc.toLowerCase()}.</p></>}>
          {chia(s.net, [{ ten: 'Sale chốt', net: s.newNet, don: s.newOrders, bam: 'sale', goi: 'Bấm để xem riêng Sale.' }, { ten: 'CSKH chốt', net: s.cskhNet, don: s.cskhOrders, bam: 'cskh', goi: 'Bấm để xem riêng CSKH.' }, { ten: 'Khác', net: s.net - s.newNet - s.cskhNet, don: s.orders - s.newOrders - s.cskhOrders, goi: KHAC }])}
          {!top && <div id="pheu-mkt">{cacBuoc}</div>}
        </TheLon>
        <ONho id="mkt-orders" icon={Check} ten="Đơn" so={vi.format(s.orders)} goi={`${nhanDon}, ${moc.toLowerCase()}.`} />
        <ONho icon={Phone} ten="Số điện thoại" so={vi.format(s.phones)} goi="Số khác nhau trên đơn của marketer, không phải tổng lead." />
        {daNhan}
        <ONho id="mkt-rate" icon={CheckCircle2} ten="Tỷ lệ xác nhận" so={pct(s.confirmationRate)} phanTram={s.confirmationRate} goi="Đơn đã xác nhận chia đơn tạo." />
        {binhQuan}
      </div>
      {khoi}
      {top && <div className="tg-hang2 hai">{pheu}{top}</div>}
    </div>
  );

  const shown = data.team ?? 'all', noCost = !!saleTeam, c = newOnlyOf(data.current, shown), p = newOnlyOf(data.prev, shown), tl = data.timeline.map((r) => newOnlyOf(r, shown)), day14 = tl.slice(-14);
  const homQua = data.previous, kyTruoc = `Kỳ trước ${dmy(homQua.start)} – ${dmy(homQua.end)}${homQua.cutoff ? ` tới ${homQua.cutoff}` : ''}${homQua.costUntil < homQua.end ? `, chi phí tới hết ${dmy(homQua.costUntil)}` : ''}.`;
  const goi = (so: string, truoc: string, nghia: string) => <><b>{so}</b>{dong('Kỳ trước', truoc)}<span className="block">{nghia}</span><span className="block">{kyTruoc}</span></>;
  const gio = start === end ? data.gio : undefined, homNay = start === todayVn(), truc = gio && trucGio(gio, homNay), tenTruoc = homNay ? 'Hôm qua' : 'Ngày trước';
  const cot = (lay: (r: (typeof tl)[number]) => number | null, theoGio?: (r: GioMkt) => number) => gio && truc ? theoGio && duGio(gio.nay, truc.dau, truc.den, theoGio) : day14.map((r) => lay(r) ?? 0);
  const phan = (n: number | null | undefined) => (n == null ? '—' : pct(n * 100)), tien = (n: number | null) => (n === null ? '—' : vi.format(Math.round(n)));
  const motLan = data.bucket === 'day' ? 'một ngày' : data.bucket === 'week' ? 'một tuần' : 'một tháng';
  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <TheLon id="mkt-revenue" icon={Banknote} ten="Doanh thu" so={short(c.net)} d={chenh(c.net, p.net)} onClick={onOpen}
          i={<><p>{money(c.net)}, kỳ trước {money(p.net)}.</p><p>Đơn có Marketer đã chốt, {shown === 'all' ? 'mọi người bán' : shown === 'sale' ? 'Sale chốt' : 'CSKH chốt'}, theo ngày tạo đơn, tính cả đơn hủy hoặc hoàn sau đó.</p><p>{kyTruoc}</p></>}>
          {gio ? <CongDonGio g={gio} homNay={homNay} /> : khoi && tl.length > 1 && <CongDon day={tl.map((r) => r.net)} soNgay={tl.length} dau={dmy(tl[0].key)} cuoi={dmy(tl[tl.length - 1].key)} />}
          {!khoi && !gio && shown === 'all' && data.split && chia(c.net, [{ ten: 'Sale chốt', net: data.split.current.sale.net, don: data.split.current.sale.closed, truoc: data.split.prev.sale.net, bam: 'sale', goi: 'Bấm để xem riêng Sale.' },
            { ten: 'CSKH chốt', net: data.split.current.cskh.net, don: data.split.current.cskh.closed, truoc: data.split.prev.cskh.net, bam: 'cskh', goi: 'Bấm để xem riêng CSKH.' }, { ten: 'Khác', net: data.split.current.other.net, don: data.split.current.other.closed, truoc: data.split.prev.other.net, goi: KHAC }])}
        </TheLon>
        {noCost ? <>{daNhan}<ONho id="mkt-rate" icon={CheckCircle2} ten="Tỷ lệ xác nhận" so={pct(s.confirmationRate)} phanTram={s.confirmationRate} goi="Đơn đã xác nhận chia đơn tạo." /></> : <>
          <ONho icon={Wallet} ten="Chi phí" so={short(c.cost)} d={chenh(c.cost, p.cost)} xau day={cot((r) => r.cost)} onClick={onOpen} goi={goi(money(c.cost), shortMoney(p.cost), `Tiền quảng cáo theo sheet CPQC và nhập tay, ${vi.format(c.marketers)} marketer có chi phí.`)} />
          <ONho icon={TrendingUp} ten="ROAS" so={roasText(c.roas)} d={chenh(c.roas, p.roas)} day={cot((r) => r.roas)} onClick={onOpen} goi={goi(roasText(c.roas), roasText(p.roas), shown === 'cskh' ? 'Chi phí quảng cáo tính cho đơn Sale chốt, xem ở nút Sale.' : `Doanh thu Sale chốt chia chi phí, chỉ marketer có chi phí (${shortMoney(c.coveredNet)}).`)} />
        </>}
        <ONho id="mkt-orders" icon={Check} ten={shown === 'all' ? 'Đơn New' : 'Đơn chốt'} so={vi.format(c.closed)} d={chenh(c.closed, p.closed)} day={cot((r) => r.closed, (r) => r.don)} onClick={onOpen} goi={goi(`${vi.format(c.closed)} đơn`, vi.format(p.closed), shown === 'cskh' ? 'Đơn có Marketer do CSKH chốt.' : 'Đơn có Marketer do Sale chốt.')} />
        <ONho icon={Phone} ten="Số về" so={vi.format(c.phones)} d={chenh(c.phones, p.phones)} day={cot((r) => r.phones, (r) => r.so)} onClick={onOpen} goi={goi(`${vi.format(c.phones)} số`, vi.format(p.phones), 'Số điện thoại khác nhau trên đơn có Marketer là nhân viên MKT.')} />
        {noCost ? binhQuan : <The ten="Chi phí mỗi" lop="tg-viec" i="Chỉ tính marketer có chi phí."><DsSo ds={[
          { ten: 'Đơn New', so: tien(c.costPerClosed), onClick: onOpen, goi: goi(c.costPerClosed === null ? '—' : money(c.costPerClosed), tien(p.costPerClosed), 'Chi phí chia đơn New.') },
          { ten: 'Số về', so: tien(c.costPerLead), onClick: onOpen, goi: goi(c.costPerLead === null ? '—' : money(c.costPerLead), tien(p.costPerLead), 'Chi phí chia số về.') },
          { ten: 'Trên doanh thu', so: phan(c.costShare), onClick: onOpen, goi: goi(phan(c.costShare), phan(p.costShare), 'Chi phí chia doanh thu Sale chốt.') },
        ]} /></The>}
      </div>
      {khoi}
      <div className={`tg-hang2 ${top ? '' : 'hai'}`}>
        <TheNgay id={noCost ? undefined : 'mkt-rate'} ten={gio ? 'Theo giờ' : data.bucket === 'day' ? 'Theo ngày' : data.bucket === 'week' ? 'Theo tuần' : 'Theo tháng'} cap={gio ? 'hour' : data.bucket} tenTruoc={tenTruoc} day={gio ? cotGio(gio, homNay) : tl.map((r) => ({ day: r.key, v: r.net, don: r.closed }))} i={`Doanh thu đơn có Marketer đã chốt, theo ${gio ? 'giờ' : 'ngày'} tạo đơn.`}
          goiThem={(k) => { const r = tl.find((x) => x.key === k); return r && !noCost && <>{dong('Chi phí', shortMoney(r.cost))}{dong('ROAS', roasText(r.roas))}</>; }}
          tk={[...(gio ? [] : [{ ten: `Doanh thu ${motLan}`, so: tl.length ? short(c.net / tl.length) : '—' }]), ...(noCost || gio ? [] : [{ ten: `Chi phí ${motLan}`, so: tl.length ? short(c.cost / tl.length) : '—' }]),
            ...(shown === 'cskh' ? [] : [{ ten: 'Tỷ lệ chốt', so: <span className={closeRateClass(chot)}>{pct(chot)}</span>, goi: 'Đơn New chia số về đã chia cho Sale.' }])]} />
        {pheu}{top}
      </div>
    </div>
  );
}

/** Các số theo bộ lọc của trang không nằm ở màn đầu. */
export const soTheoDon = (s: SoDon) => [
  { ten: 'Đơn', so: vi.format(s.orders) }, { ten: 'Số điện thoại', so: vi.format(s.phones), goi: 'Số khác nhau trên đơn, không phải tổng lead.' }, { ten: 'Doanh thu', so: shortMoney(s.net), goi: money(s.net) },
  ...(s.receivedNet === undefined ? [] : [{ ten: 'Đã nhận', so: shortMoney(s.receivedNet), phu: pct(s.net ? s.receivedNet / s.net * 100 : null, 0), goi: 'Đơn đang ở Đã nhận hoặc Đã thu tiền.' }]),
  { ten: 'Một đơn', so: shortMoney(s.averageOrder), goi: money(s.averageOrder) }, { ten: 'Một số', so: shortMoney(s.revenuePerPhone), goi: `${money(s.revenuePerPhone)}. Doanh thu chia số điện thoại.` },
];
