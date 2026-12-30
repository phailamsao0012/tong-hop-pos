'use client';

// Màn đầu trang Vận đơn theo Bản A. Số lấy từ các đường trang đang gọi sẵn: /api/reports/van-don (`t`, người lên đơn), /van-don/cho (thời gian chờ),
// trend-cards (từng ngày, dự đoán, người thay đổi nhiều) và chuyen-hom-nay. Vận đơn không gọi là bán hàng, chốt hay doanh thu.
import type { ReactNode } from 'react';
import { Check, PackageCheck, Send, Undo2, UserCheck } from 'lucide-react';
import type { ChoBaoCao } from '@/lib/reports/cho-xac-nhan-report';
import type { SentToday } from '@/lib/reports/chuyen-hom-nay';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import type { VdLine } from '@/lib/reports/van-don';
import { returnTone } from '@/lib/shared/return-tone';
import { phut, type Loc } from '../cho-xac-nhan-card';
import { useTrendCards } from '../overview-trends';
import { delta, dmy, money, pct, shortMoney, vi } from '../ui-kit';
import { useApi } from '../use-api';
import { ChiaPhan, CongDon, CongDonGio, DsThanh, Nhan, ONho, The, TheLon } from './manh';

export type CapVd = 'person' | 'team' | 'dept';
/** Đang mở danh sách đơn của số nào. */
export type MoVd = { loai: 'buoc'; ma: string; ten: string } | { loai: 'cho'; loc: Loc } | { loai: 'nguoi'; ma?: string; ten: string } | { loai: 'homNay'; hang: 'all' | CarrierKey };
const ti = (a: number, b: number) => (b ? a / b * 100 : null);
const dong = (ten: string, so: string) => <span className="r" key={ten}><span>{ten}</span><span className="num">{so}</span></span>;
const dangGiao = (r: VdLine) => Math.max(0, r.sent - r.delivered - r.returned);

export function ManVanDon({ t, ds, bang, period, end, bySent, uocTinh, choUrl, posIds, coXuHuong, mo, onMo }: {
  t: VdLine; ds: Record<CapVd, VdLine[]>; /** Bảng đủ 19 cột theo người lên đơn. */ bang: ReactNode; period: string; end: string; /** Đơn chuyển đi tính theo ngày gửi hàng. */ bySent: boolean; uocTinh: number;
  choUrl: string; posIds: string[]; /** Được xem và không đang nhìn theo một team Marketing. */ coXuHuong: boolean; mo: MoVd | null; onMo: (m: MoVd) => void;
}) {
  const xuHuong = useTrendCards(['vandon'], undefined, undefined, !coXuHuong), card = coXuHuong ? xuHuong.data?.cards.vandon : undefined;
  // Xu hướng còn theo nút Sale, CSKH của trang khác: chỉ dùng khi cùng phạm vi, tức tổng đúng bằng số của trang.
  const xu = card && card.actual === t.sent ? card : null;
  const cho = useApi<ChoBaoCao>(choUrl, { keep: true }).data, hom = useApi<SentToday>(`/api/reports/chuyen-hom-nay?${new URLSearchParams({ posIds: posIds.join(',') })}`, { keep: true }).data;
  const buoc = (ma: string, ten: string) => () => onMo({ loai: 'buoc', ma, ten });
  const goi = (ten: string, so: number, net: number, truoc: [string, number], tai: number, nghia: string, them?: ReactNode) => <><b>{ten}: {vi.format(so)}</b>{dong('Giá trị', money(net))}{dong(`So với ${truoc[0]}`, pct(ti(so, truoc[1])))}{dong('Đang ở bước này', vi.format(tai))}{them}<span className="block">{nghia}</span></>;
  const ngay = xu ? xu.series.map((p) => p.actual) : [], theoNgay = xu && xu.series.length > 1 && !xu.series[0].label.endsWith('h');
  const tungGio = xu?.series[0]?.label.endsWith('h') ? (lay: 'actual' | 'previous') => xu.series.map((p, i, l) => { const n = p[lay] - (i ? l[i - 1][lay] : 0); return { gio: Number.parseInt(p.label, 10), net: n, don: n }; }).filter((r) => r.net) : null;
  const cuoi = xu?.period.periodEnd ?? end, soNgay = theoNgay ? Math.max(ngay.length, Math.round((Date.parse(cuoi) - Date.parse(xu.series[0].label)) / 86400000) + 1) : 0;
  const c = cho?.caiDat, dang = dangGiao(t), dinh = Math.max(1, ...(xu?.rows ?? []).map((r) => Math.abs(r.value - r.previous)));
  const bp = ds.dept.filter((r) => r.sent), dinhBp = Math.max(1, ...bp.map((r) => r.sent));
  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <TheLon icon={Send} ten="Đơn chuyển đi" so={vi.format(t.sent)} kem={shortMoney(t.sentNet)} d={xu?.compare} onClick={buoc('sent', 'Đơn chuyển đi')}
          i={<><p>Doanh số chuyển đi {money(t.sentNet)}. Bằng {pct(ti(t.sent, t.packed))} so với đơn đã xác nhận; {vi.format(t.atSent)} đơn đang ở bước này.</p><p>{bySent ? 'Đơn giao cho hãng vận chuyển lần đầu trong kỳ, theo ngày gửi. Khác nhóm đơn với hai ô chốt và xác nhận nên tỷ lệ có thể vượt 100%.' : 'Đơn đã giao cho hãng vận chuyển trong các đơn vào Chờ xác nhận của kỳ.'}</p><p>{period}, trạng thái hiện tại.{uocTinh > 0 ? ` ${vi.format(uocTinh)} đơn thiếu giờ gửi trên Pancake, ngày gửi là ước tính.` : ''}</p></>}>
          {theoNgay ? <CongDon day={ngay} soNgay={soNgay} dau={dmy(xu.series[0].label)} cuoi={dmy(cuoi)} dinhDang={(n) => vi.format(Math.round(n))} muc={xu.period.open && xu.forecast ? { chu: 'Dự đoán', so: xu.forecast } : null} />
            : tungGio ? <CongDonGio g={{ nay: tungGio('actual'), truoc: tungGio('previous') }} homNay={!!xu?.period.open} cat={xu?.period.open} />
            : t.sent > 0 && <ChiaPhan ds={[{ ten: 'Đã nhận', so: vi.format(t.delivered), ti: ti(t.delivered, t.sent) ?? 0 }, { ten: 'Đang giao', so: vi.format(dang), ti: ti(dang, t.sent) ?? 0 }, { ten: 'Hoàn', so: vi.format(t.returned), ti: ti(t.returned, t.sent) ?? 0 }]} />}
        </TheLon>
        <ONho icon={Check} ten="Đơn chốt" so={vi.format(t.confirmed)} nhan={{ chu: pct(ti(t.confirmed, t.closed)) }} phanTram={ti(t.confirmed, t.closed)} onClick={buoc('confirmed', 'Đơn chốt')}
          goi={goi('Đơn chốt', t.confirmed, t.confirmedNet, [`${vi.format(t.closed)} đơn vào Chờ xác nhận`, t.closed], t.atConfirmed, 'Đơn vào Chờ xác nhận trong kỳ đã qua Đã xác nhận, kể cả hủy sau đó.')} />
        <ONho icon={UserCheck} ten="Đã xác nhận" so={vi.format(t.packed)} nhan={{ chu: pct(ti(t.packed, t.confirmed)) }} phanTram={ti(t.packed, t.confirmed)} onClick={buoc('packed', 'Đơn đã xác nhận')}
          goi={goi('Đã xác nhận', t.packed, t.packedNet, ['đơn chốt', t.confirmed], t.atPacked, 'Đơn vào Chờ xác nhận trong kỳ đã qua Đang đóng hàng, kể cả hủy sau đó.')} />
        <ONho icon={PackageCheck} ten="Đã nhận" so={vi.format(t.delivered)} nhan={{ chu: pct(ti(t.delivered, t.sent)) }} phanTram={ti(t.delivered, t.sent)} onClick={buoc('delivered', 'Đơn đã nhận')}
          goi={goi('Đã nhận', t.delivered, t.deliveredNet, ['đơn chuyển đi', t.sent], t.atDelivered, 'Đã nhận hoặc đã thu tiền, cùng nhóm đơn với Đơn chuyển đi.')} />
        <ONho icon={Undo2} ten="Hoàn" so={vi.format(t.returned)} nhan={{ chu: pct(t.returnRate), xau: returnTone(t.returnRate) === 'red' }} phanTram={t.returnRate} onClick={buoc('returned', 'Đơn hoàn')}
          goi={goi('Hoàn', t.returned, t.returnedNet, ['đơn nhận', t.delivered], t.atReturned, 'Đang hoàn, hoàn một phần hoặc đã hoàn, cùng nhóm đơn với Đơn chuyển đi.', <>{dong('Trên đơn chuyển đi', pct(t.returnRate))}{dong('Trên giá trị chuyển đi', pct(t.returnRateNet))}</>)} />
        <The ten="Chờ đóng hàng" lop="tg-viec" i="Từ lúc Sale, CSKH bấm Đã xác nhận tới lúc Vận đơn chuyển Đang đóng hàng.">
          <div className="tg-ds deu">{!cho || !c ? <p>Đang tải…</p> : <>
            <button type="button" className="tg-dong" title={`Trên ${vi.format(cho.tong.don)} đơn đo được trong kỳ, bấm trong giờ làm.`} onClick={() => onMo({ loai: 'cho', loc: { ten: `Đơn chờ quá ${c.nguong} phút`, nhom: 'xong', qua: true } })}><b className="num"><i className={`tg-nhan ${cho.tong.qua ? 'giam' : 'moi'}`}>{vi.format(cho.tong.qua)}</i></b><span><strong>Quá {c.nguong} phút</strong></span><i className="tg-xem">Xem</i></button>
            <button type="button" className="tg-dong" title="Một nửa số đơn chờ ít hơn số này." onClick={() => onMo({ loai: 'cho', loc: { ten: 'Đơn đã đóng hàng', nhom: 'xong' } })}><span className="tg-trai">Thường chờ</span><b className="num tg-phai-so">{phut(cho.tong.giua)}</b></button>
            <button type="button" className="tg-dong" title={`${vi.format(cho.dangCho.qua)} đơn đã quá ${c.nguong} phút.`} onClick={() => onMo({ loai: 'cho', loc: { ten: 'Đơn đang chờ đóng hàng', nhom: 'dangCho' } })}><span className="tg-trai">Đang chờ</span><b className={`num tg-phai-so ${cho.dangCho.qua ? 'text-bad' : ''}`}>{vi.format(cho.dangCho.don)} đơn</b></button>
          </>}</div>
        </The>
      </div>
      <div className="tg-bang-sep">{bang}</div>
      <div className="tg-hang-doi">
        <The ten={xu?.rows.length ? 'Tăng, giảm nhiều' : 'Bộ phận'} lop="tg-gon-phai" i={xu?.rows.length ? 'Đơn chuyển đi của từng người, chênh so với kỳ trước cùng mốc.' : 'Đơn chuyển đi theo bộ phận của người lên đơn.'}>
          {xu?.rows.length ? <DsThanh dam={false} ds={xu.rows.slice(0, 5).map((r) => { const d = r.value - r.previous; return { key: r.id, ten: r.name.replace(/\s+(sale|cskh|mkt)$/i, ''), so: <span className={d < 0 ? 'text-bad' : ''}>{r.previous === 0 ? 'mới' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${vi.format(Math.abs(d))}`}</span>, ti: Math.abs(d) / dinh * 100, dam: d >= 0,
            goi: <><b>{r.name}</b>{dong('Kỳ này', `${vi.format(r.value)} đơn`)}{dong('Kỳ trước', `${vi.format(r.previous)} đơn`)}</>, onClick: () => onMo({ loai: 'nguoi', ma: r.id, ten: r.name }) }; })} />
            : bp.length ? <DsThanh ds={bp.map((r) => ({ key: r.key, ten: r.label, so: vi.format(r.sent), ti: r.sent / dinhBp * 100, goi: money(r.sentNet) }))} /> : <p className="tg-trong">Chưa có số.</p>}
        </The>
        {hom && <section className="tg-the tg-ds-the" aria-label="Gửi hôm nay"><h2>Gửi hôm nay<button type="button" className="num" onClick={() => onMo({ loai: 'homNay', hang: 'all' })} title={`Tới ${hom.until}. Hôm qua cùng giờ ${vi.format(hom.yesterday)} đơn. Đếm theo giờ gửi lần đầu, không theo kỳ đang chọn.`}>{vi.format(hom.today)}</button>{hom.yesterday > 0 && <Nhan d={delta(hom.today, hom.yesterday)} />}</h2>
            {!hom.carriers.length && <p className="tg-trong">Chưa có đơn gửi.</p>}
            <div className="tg-hang-gui">{hom.carriers.map((x) => <button key={x.carrier} type="button" aria-pressed={mo?.loai === 'homNay' && mo.hang === x.carrier} title={`Hôm qua cùng giờ ${vi.format(x.yesterday)} đơn`} onClick={() => onMo({ loai: 'homNay', hang: x.carrier })}><small>{x.carrier}</small><b className="num">{vi.format(x.today)}</b></button>)}</div></section>}
      </div>
    </div>
  );
}
