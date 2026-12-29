'use client';

// Màn đầu trang Vận đơn theo Bản A. Số lấy từ các đường trang đang gọi sẵn: /api/reports/van-don (`t`, người lên đơn), /van-don/cho (thời gian chờ),
// trend-cards (từng ngày, dự đoán, người thay đổi nhiều) và chuyen-hom-nay. Vận đơn không gọi là bán hàng, chốt hay doanh thu.
import { useState } from 'react';
import { Check, PackageCheck, Send, Undo2, UserCheck } from 'lucide-react';
import type { ChoBaoCao } from '@/lib/reports/cho-xac-nhan-report';
import type { SentToday } from '@/lib/reports/chuyen-hom-nay';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import type { VdLine } from '@/lib/reports/van-don';
import { returnTone } from '@/lib/shared/return-tone';
import { phut, type Loc } from '../cho-xac-nhan-card';
import { useTrendCards } from '../overview-trends';
import { EmptyState, SegmentedControl, SortTh, Th, delta, dmy, money, pct, short, shortMoney, useSort, useTableCardLabels, vi } from '../ui-kit';
import { useApi } from '../use-api';
import { ChiaPhan, CongDon, DsThanh, Nhan, ONho, The, TheLon } from './manh';

export type CapVd = 'person' | 'team' | 'dept';
/** Đang mở danh sách đơn của số nào. */
export type MoVd = { loai: 'buoc'; ma: string; ten: string } | { loai: 'cho'; loc: Loc } | { loai: 'nguoi'; ma?: string; ten: string } | { loai: 'homNay'; hang: 'all' | CarrierKey };
const ti = (a: number, b: number) => (b ? a / b * 100 : null);
const mauHoan = (v: number | null) => ({ red: 'text-bad', amber: 'text-warn', green: '', none: '' })[returnTone(v)];
const dong = (ten: string, so: string) => <span className="r" key={ten}><span>{ten}</span><span className="num">{so}</span></span>;
const dangGiao = (r: VdLine) => Math.max(0, r.sent - r.delivered - r.returned), tienGiao = (r: VdLine) => Math.max(0, r.sentNet - r.deliveredNet - r.returnedNet);

type Cot = 'di' | 'kia' | 'nhan' | 'giao' | 'hoan' | 'ti';
/** Bảng người lên đơn: đủ số của hai bảng "chuyển đi và hoàn theo người" (Sale, CSKH) ở giao diện cũ. */
function NguoiLenDon({ ds, cap, setCap }: { ds: Record<CapVd, VdLine[]>; cap: CapVd; setCap: (c: CapVd) => void }) {
  const [tien, setTien] = useState(false), [bp, setBp] = useState<'all' | 'Sale' | 'CSKH'>('all');
  const sort = useSort<Cot>('di'), nhanO = useTableCardLabels();
  const loc = cap === 'person' ? bp : 'all', rows = ds[cap].filter((r) => loc === 'all' || r.dept === loc);
  const lay = (r: VdLine, k: Cot): number | null => tien
    ? { di: r.sentNet, kia: r.sent, nhan: r.deliveredNet, giao: tienGiao(r), hoan: r.returnedNet, ti: ti(r.returnedNet, r.sentNet) }[k]
    : { di: r.sent, kia: r.sentNet, nhan: r.delivered, giao: dangGiao(r), hoan: r.returned, ti: ti(r.returned, r.sent) }[k];
  const chu = (v: number | null, laTien: boolean) => <span title={laTien ? money(v) : undefined}>{laTien ? short(v ?? 0) : vi.format(v ?? 0)}</span>;
  const hang = (r: VdLine) => <>{(['di', 'kia', 'nhan', 'giao', 'hoan'] as Cot[]).map((k) => <td key={k} className={`n ${k === 'di' ? 'font-semibold' : ''}`}>{chu(lay(r, k), k === 'kia' ? !tien : tien)}</td>)}
    <td className={`n ${mauHoan(lay(r, 'ti'))}`}>{pct(lay(r, 'ti'))}</td></>;
  const cong = (k: 'sent' | 'sentNet' | 'delivered' | 'deliveredNet' | 'returned' | 'returnedNet') => rows.reduce((n, r) => n + r[k], 0);
  const tong = loc !== 'all' && rows.length ? { ...rows[0], sent: cong('sent'), sentNet: cong('sentNet'), delivered: cong('delivered'), deliveredNet: cong('deliveredNet'), returned: cong('returned'), returnedNet: cong('returnedNet') } : null;
  return (
    <section id="vd-sellers" className="tg-the tg-bang-cuon" aria-label="Người lên đơn">
      <header><h2>Người lên đơn</h2><span className="tg-hang-nut">
        {cap === 'person' && <SegmentedControl size="sm" ariaLabel="Bộ phận" value={bp} onChange={setBp} options={[{ value: 'all', label: 'Tất cả' }, { value: 'Sale', label: 'Sale' }, { value: 'CSKH', label: 'CSKH' }]} />}
        <SegmentedControl size="sm" ariaLabel="Đơn hay giá trị" value={tien ? 'tien' : 'don'} onChange={(v) => setTien(v === 'tien')} options={[{ value: 'don', label: 'Đơn' }, { value: 'tien', label: 'Giá trị' }]} />
        <SegmentedControl<CapVd> size="sm" ariaLabel="Xem theo" value={cap} onChange={setCap} options={[{ value: 'person', label: 'Người' }, { value: 'team', label: 'Team' }, { value: 'dept', label: 'Bộ phận' }]} /></span></header>
      <div className="tg-cuon"><div ref={nhanO}>{!rows.length ? <EmptyState text="Chưa có đơn trong kỳ" /> : <table className="tbl">
        <thead><tr><Th>{cap === 'person' ? 'Tên' : cap === 'team' ? 'Team' : 'Bộ phận'}</Th>
          <SortTh k="di" label="Chuyển đi" sort={sort} /><SortTh k="kia" label={tien ? 'Số đơn' : 'Giá trị'} sort={sort} /><SortTh k="nhan" label="Đã nhận" sort={sort} /><SortTh k="giao" label="Đang giao" sort={sort} /><SortTh k="hoan" label="Hoàn" sort={sort} />
          <SortTh k="ti" label="% hoàn" title={tien ? 'Giá trị hoàn chia giá trị chuyển đi' : 'Đơn hoàn chia đơn chuyển đi'} sort={sort} /></tr></thead>
        <tbody>{sort.apply(rows, lay).map((r) => <tr key={r.key}><td className="font-medium" title={r.team}>{r.label}</td>{hang(r)}</tr>)}
          {tong && <tr className="tg-tong"><td>{vi.format(rows.length)} người</td>{hang(tong)}</tr>}</tbody>
      </table>}</div></div>
    </section>
  );
}

export function ManVanDon({ t, ds, cap, setCap, period, end, bySent, uocTinh, choUrl, posIds, coXuHuong, mo, onMo }: {
  t: VdLine; ds: Record<CapVd, VdLine[]>; cap: CapVd; setCap: (c: CapVd) => void; period: string; end: string; /** Đơn chuyển đi tính theo ngày gửi hàng. */ bySent: boolean; uocTinh: number;
  choUrl: string; posIds: string[]; /** Được xem và không đang nhìn theo một team Marketing. */ coXuHuong: boolean; mo: MoVd | null; onMo: (m: MoVd) => void;
}) {
  const xuHuong = useTrendCards(['vandon'], undefined, undefined, !coXuHuong), card = coXuHuong ? xuHuong.data?.cards.vandon : undefined;
  // Xu hướng còn theo nút Sale, CSKH của trang khác: chỉ dùng khi cùng phạm vi, tức tổng đúng bằng số của trang.
  const xu = card && card.actual === t.sent ? card : null;
  const cho = useApi<ChoBaoCao>(choUrl, { keep: true }).data, hom = useApi<SentToday>(`/api/reports/chuyen-hom-nay?${new URLSearchParams({ posIds: posIds.join(',') })}`, { keep: true }).data;
  const buoc = (ma: string, ten: string) => () => onMo({ loai: 'buoc', ma, ten });
  const goi = (ten: string, so: number, net: number, truoc: [string, number], tai: number, nghia: string, them?: React.ReactNode) => <><b>{ten}: {vi.format(so)}</b>{dong('Giá trị', money(net))}{dong(`So với ${truoc[0]}`, pct(ti(so, truoc[1])))}{dong('Đang ở bước này', vi.format(tai))}{them}<span className="block">{nghia}</span></>;
  const ngay = xu ? xu.series.map((p) => p.actual) : [], theoNgay = xu && xu.series.length > 1 && !xu.series[0].label.endsWith('h');
  const cuoi = xu?.period.periodEnd ?? end, soNgay = theoNgay ? Math.max(ngay.length, Math.round((Date.parse(cuoi) - Date.parse(xu.series[0].label)) / 86400000) + 1) : 0;
  const c = cho?.caiDat, dang = dangGiao(t), dinh = Math.max(1, ...(xu?.rows ?? []).map((r) => Math.abs(r.value - r.previous)));
  const bp = ds.dept.filter((r) => r.sent), dinhBp = Math.max(1, ...bp.map((r) => r.sent));
  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <TheLon icon={Send} ten="Đơn chuyển đi" so={vi.format(t.sent)} kem={shortMoney(t.sentNet)} d={xu?.compare} onClick={buoc('sent', 'Đơn chuyển đi')}
          i={<><p>Doanh số chuyển đi {money(t.sentNet)}. Bằng {pct(ti(t.sent, t.packed))} so với đơn đã xác nhận; {vi.format(t.atSent)} đơn đang ở bước này.</p><p>{bySent ? 'Đơn giao cho hãng vận chuyển lần đầu trong kỳ, theo ngày gửi. Khác nhóm đơn với hai ô chốt và xác nhận nên tỷ lệ có thể vượt 100%.' : 'Đơn đã giao cho hãng vận chuyển trong các đơn vào Chờ xác nhận của kỳ.'}</p><p>{period}, trạng thái hiện tại.{uocTinh > 0 ? ` ${vi.format(uocTinh)} đơn thiếu giờ gửi trên Pancake, ngày gửi là ước tính.` : ''}</p></>}>
          {theoNgay ? <CongDon day={ngay} soNgay={soNgay} dau={dmy(xu.series[0].label)} cuoi={dmy(cuoi)} dinhDang={(n) => vi.format(Math.round(n))} muc={xu.period.open && xu.forecast ? { chu: 'Dự đoán', so: xu.forecast } : null} />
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
            <button type="button" className={`tg-dong ${cho.tong.qua ? 'gap' : ''}`} title={`Trên ${vi.format(cho.tong.don)} đơn đo được trong kỳ, bấm trong giờ làm.`} onClick={() => onMo({ loai: 'cho', loc: { ten: `Đơn chờ quá ${c.nguong} phút`, nhom: 'xong', qua: true } })}><b className="num">{vi.format(cho.tong.qua)}</b><span><strong>Quá {c.nguong} phút</strong></span><i className="tg-xem">Xem</i></button>
            <button type="button" className="tg-dong" title="Một nửa số đơn chờ ít hơn số này." onClick={() => onMo({ loai: 'cho', loc: { ten: 'Đơn đã đóng hàng', nhom: 'xong' } })}><span className="tg-trai">Thường chờ</span><b className="num tg-phai-so">{phut(cho.tong.giua)}</b></button>
            <button type="button" className="tg-dong" title={`${vi.format(cho.dangCho.qua)} đơn đã quá ${c.nguong} phút.`} onClick={() => onMo({ loai: 'cho', loc: { ten: 'Đơn đang chờ đóng hàng', nhom: 'dangCho' } })}><span className="tg-trai">Đang chờ</span><b className={`num tg-phai-so ${cho.dangCho.qua ? 'text-bad' : ''}`}>{vi.format(cho.dangCho.don)} đơn</b></button>
          </>}</div>
        </The>
      </div>
      <div className="tg-hang2 hai">
        <NguoiLenDon ds={ds} cap={cap} setCap={setCap} />
        <The ten={xu?.rows.length ? 'Tăng, giảm nhiều' : 'Bộ phận'} lop="tg-gon-phai" i={xu?.rows.length ? 'Đơn chuyển đi của từng người, chênh so với kỳ trước cùng mốc.' : 'Đơn chuyển đi theo bộ phận của người lên đơn.'}>
          {xu?.rows.length ? <DsThanh dam={false} ds={xu.rows.slice(0, 5).map((r) => { const d = r.value - r.previous; return { key: r.id, ten: r.name.replace(/\s+(sale|cskh|mkt)$/i, ''), so: <span className={d < 0 ? 'text-bad' : ''}>{r.previous === 0 ? 'mới' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${vi.format(Math.abs(d))}`}</span>, ti: Math.abs(d) / dinh * 100, dam: d >= 0,
            goi: <><b>{r.name}</b>{dong('Kỳ này', `${vi.format(r.value)} đơn`)}{dong('Kỳ trước', `${vi.format(r.previous)} đơn`)}</>, onClick: () => onMo({ loai: 'nguoi', ma: r.id, ten: r.name }) }; })} />
            : bp.length ? <DsThanh ds={bp.map((r) => ({ key: r.key, ten: r.label, so: vi.format(r.sent), ti: r.sent / dinhBp * 100, goi: money(r.sentNet) }))} /> : <p className="tg-trong">Chưa có số.</p>}
          {hom && <><h2 className="tg-hom">Gửi hôm nay<button type="button" className="num" onClick={() => onMo({ loai: 'homNay', hang: 'all' })} title={`Tới ${hom.until}. Hôm qua cùng giờ ${vi.format(hom.yesterday)} đơn. Đếm theo giờ gửi lần đầu, không theo kỳ đang chọn.`}>{vi.format(hom.today)}</button>{hom.yesterday > 0 && <Nhan d={delta(hom.today, hom.yesterday)} />}</h2>
            <div className="tg-hang-gui">{hom.carriers.map((x) => <button key={x.carrier} type="button" aria-pressed={mo?.loai === 'homNay' && mo.hang === x.carrier} title={`Hôm qua cùng giờ ${vi.format(x.yesterday)} đơn`} onClick={() => onMo({ loai: 'homNay', hang: x.carrier })}><small>{x.carrier}</small><b className="num">{vi.format(x.today)}</b></button>)}</div></>}
        </The>
      </div>
    </div>
  );
}
