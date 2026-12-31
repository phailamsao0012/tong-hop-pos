'use client';

// Các mảnh dùng chung của trang bộ phận theo Bản A (plan 2026-12-29-giao-dien-toi-gian, bước 5): thẻ lớn, ô số, biểu đồ ngày,
// danh sách thanh, danh sách số, thẻ có tab. Chỉ vẽ số trang đã tính sẵn. Mặt thẻ chỉ có số và nhãn ngắn (anh Vũ 29/12/2026:
// "quá dài dòng và nhiều giải thích"); số là gì, phạm vi nào nằm trong dấu "i" hoặc khung rê chuột.
import { cloneElement, isValidElement, useEffect, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import { ProfileLink } from '../staff-profile-link';
import { ChartCard, InfoTip, Skeleton, Tooltip, dmy, giaiCua, short, shortMoney } from '../ui-kit';
import { donLai, duGio, trucGio, type HaiNgay } from './gio';
import { KheTabCtx, PhangCtx } from './phang';
import { TEN_MUC, mocTruc, tuanCua, type Muc } from './so-tong-quan';

export function Nhan({ d, diem = false, xau = false }: { d: number | null | undefined; diem?: boolean; /** Tăng là xấu (hoàn, hủy). */ xau?: boolean }) {
  if (d === null || d === undefined) return null;
  const chu = d === Infinity ? 'mới' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')}${diem ? ' điểm' : '%'}`;
  return <span className={`tg-nhan ${d === Infinity ? 'moi' : (d < 0) !== xau ? 'giam' : ''}`} title="So với kỳ trước">{chu}</span>;
}

/** Bấm được thì là nút, không thì khung thường; có lời giải thích thì hiện khi rê chuột hoặc bấm phím Tab tới. */
function Vo({ className, onClick, goi, id, ben, children }: { /** Khung giải thích mở sang bên, không đè dòng dưới. */ ben?: boolean; className: string; onClick?: () => void; goi?: ReactNode; id?: string; children: ReactNode }) {
  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ô có khung giải thích, bàn phím phải dừng được ở đây
  const the = onClick ? <button type="button" id={id} className={className} onClick={onClick}>{children}</button> : <div id={id} className={className} tabIndex={goi ? 0 : undefined}>{children}</div>;
  return goi ? <Tooltip content={goi} auto={false} side={ben ? 'left' : 'bottom'}>{the}</Tooltip> : the;
}

/** Thẻ lớn: một số chính của trang, `kem` là số đi kèm (mục tiêu, giá trị), `duoi` là hình bên dưới. */
export function TheLon({ icon: Icon, ten, so, kem, d, i, id, onClick, children }: { icon: LucideIcon; ten: string; so: string; kem?: ReactNode; d?: number | null; i?: ReactNode; id?: string; onClick?: () => void; children?: ReactNode }) {
  return (
    <section id={id} className="tg-the tg-dt" aria-label={ten}>
      <div className="tg-dau"><i className="tg-ic"><Icon size={16} strokeWidth={1.7} aria-hidden="true" /></i><span>{ten}{i && <InfoTip text={i} className="ml-1 inline-grid align-middle" />}</span><Nhan d={d} /></div>
      <div className="tg-to">{onClick ? <button type="button" onClick={onClick}><b className="num">{so}</b></button> : <b className="num">{so}</b>}{kem && <span>{kem}</span>}</div>
      {children}
    </section>
  );
}

/** Ô số nhỏ: nhãn, chênh lệch, số, cột nhỏ (hoặc 40 chấm cho tỷ lệ). */
export function ONho({ icon: Icon, ten, so, d, diem, xau, nhan, day, phanTram, phu, lop = '', goi, id, onClick, muc }: {
  /** Chữ đánh giá, chỉ truyền khi có mốc thật để so. */ muc?: Muc | null;
  icon: LucideIcon; ten: string; so: ReactNode; d?: number | null; /** Tỷ lệ ghi trên góc, thay cho chênh lệch. */ nhan?: { chu: string; xau?: boolean }; diem?: boolean; xau?: boolean; day?: number[]; phanTram?: number | null; phu?: ReactNode; lop?: string; goi?: ReactNode; id?: string; onClick?: () => void;
}) {
  const max = Math.max(1, ...(day ?? []));
  return (
    <Vo className="tg-the tg-nho" onClick={onClick} goi={goi} id={id}>
      <span className="tg-dau"><i className="tg-ic"><Icon size={16} strokeWidth={1.7} aria-hidden="true" /></i><span>{ten}</span>{nhan ? <span className={`tg-nhan ${nhan.xau ? 'giam' : ''}`}>{nhan.chu}</span> : <Nhan d={d} diem={diem} xau={xau} />}</span>
      {muc && <span className={`tg-muc-dg ${muc}`}>{TEN_MUC[muc]}</span>}
      <span className="tg-duoi-o"><b className={`num ${lop}`}>{so}</b>
        {phu ? <small>{phu}</small>
          : phanTram !== undefined ? <span className="tg-cham" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => <i key={i} className={i < Math.round((phanTram ?? 0) / 2.5) ? 'on' : ''} />)}</span>
          : day && day.length > 1 && <span className="tg-cot-nho" aria-hidden="true">{day.map((v, i) => <i key={i} style={{ height: `${Math.max(4, v / max * 100)}%`, opacity: 0.45 + 0.55 * (i / (day.length - 1)) }} />)}</span>}
      </span>
    </Vo>
  );
}
/** Hàng cột trong thẻ lớn: mỗi cột một ngày hoặc một giờ, rê chuột thấy số. `nen` là số to hơn vẽ nhạt phía sau (số nhận sau số chốt). */
export function CotNgay({ ds, dau, cuoi, nhan }: { ds: { key: string; v: number; nen?: number; goi: string }[]; dau: string; cuoi: string; /** Đọc cho người dùng trình đọc màn hình. */ nhan: string }) {
  const max = Math.max(1, ...ds.map((r) => Math.max(r.v, r.nen ?? 0)));
  return <>
    <figure className="tg-cot-ngay" aria-label={nhan}>{ds.map((r) => <span key={r.key} title={r.goi}>{!!r.nen && <s style={{ height: `${r.nen / max * 100}%` }} />}<i style={{ height: r.v ? `${Math.max(3, r.v / max * 100)}%` : '2px' }} /></span>)}</figure>
    <span className="tg-xu-truc" aria-hidden="true"><span>{dau}</span><b>{cuoi}</b></span>
  </>;
}

/** Khung chờ của hàng đầu: một thẻ lớn, bốn ô, một thẻ phải. */
export function ChoTai() {
  return <div className="tg-luoi" aria-busy="true"><div className="tg-hang1">{['tg-dt', '', '', '', '', 'tg-viec'].map((c, i) => <div key={i} className={`tg-the ${c}`}><Skeleton className="h-full w-full" /></div>)}</div>
    <div className="tg-hang2">{[0, 1, 2].map((i) => <div key={i} className="tg-the"><Skeleton className="h-full w-full" /></div>)}</div></div>;
}

/** Đường cộng dồn trong kỳ. `muc` là vạch mục tiêu hoặc dự báo; `soNgay` là số ngày của trục (trọn tháng thì để chỗ cho ngày chưa tới). */
/** Đường liền qua các điểm [ngang %, cao %]; kỳ đang xem đậm và có chấm ở điểm cuối, kỳ đem so thì mảnh và nhạt. */
function Duong({ diem, nhat }: { diem: [number, number][]; nhat?: boolean }) {
  const cuoi = diem[diem.length - 1];
  return cuoi ? <><svg className={`tg-duong ${nhat ? 'nhat' : ''}`} viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={diem.map(([a, b]) => `${a},${100 - b}`).join(' ')} /></svg>{!nhat && <i className="tg-cuoi" style={{ left: `${cuoi[0]}%`, bottom: `${cuoi[1]}%` }} />}</> : null;
}

export function CongDon({ day, soNgay, dau, cuoi, muc, truoc, tenTruoc = 'Kỳ trước', dinhDang = short }: { day: number[]; soNgay: number; dau: string; cuoi: string; muc?: { chu: string; so: number } | null; /** Kỳ đem so, vẽ đường nhạt. */ truoc?: number[]; tenTruoc?: string; dinhDang?: (n: number) => string }) {
  const don: number[] = [];
  for (const v of day) don.push((don[don.length - 1] ?? 0) + v);
  const donTruoc = donLai(truoc ?? []), coTruoc = donTruoc[donTruoc.length - 1] > 0;
  const dinh = Math.max(muc?.so ?? 0, don[don.length - 1] ?? 0, donTruoc[donTruoc.length - 1] ?? 0, 1), giua = Math.floor(don.length / 2);
  return <>
    <span className={`tg-xu ${coTruoc ? 'tg-xu-gio' : ''}`} aria-hidden="true">
      {coTruoc && <><Duong nhat diem={donTruoc.map((v, i) => [(i + 0.5) / Math.max(soNgay, donTruoc.length) * 100, v / dinh * 100])} /><em className="tg-truoc">{tenTruoc}</em></>}
      {!!muc?.so && <span className="tg-xu-kpi" style={{ bottom: `${muc.so / dinh * 100}%` }}><em>{muc.chu} {dinhDang(muc.so)}</em></span>}
      {coTruoc || don.length <= 8 || don.length > 45 ? <Duong diem={don.map((v, i) => [(i + 0.5) / soNgay * 100, v / dinh * 100])} /> : don.map((v, i) => <span key={i} className="tg-xu-n" style={{ left: `${(i + 0.5) / soNgay * 100}%`, height: `${v / dinh * 100}%` }}>
        {i === giua && don.length > 8 && <em>{dinhDang(v)}</em>}</span>)}
    </span>
    <span className="tg-xu-truc" aria-hidden="true"><span>{dau}</span><b>{cuoi}</b></span>
  </>;
}

/** Cộng dồn theo giờ của một ngày, kèm đường nhạt là trọn ngày trước. */
export function CongDonGio({ g, homNay, cat }: { g: HaiNgay; homNay: boolean; /** Ngày trước chỉ có số tới cùng giờ. */ cat?: boolean }) {
  const t = trucGio(g, homNay), n = t.cuoi - t.dau + 1, nay = donLai(duGio(g.nay, t.dau, Math.min(t.den, t.cuoi), (r) => r.net)), truoc = donLai(duGio(g.truoc, t.dau, cat ? Math.min(t.den, t.cuoi) : t.cuoi, (r) => r.net));
  const dinh = Math.max(1, ...nay, ...truoc), x = (i: number) => (i + 0.5) / n * 100;
  return <>
    <span className="tg-xu tg-xu-gio" aria-hidden="true">
      {truoc[truoc.length - 1] > 0 && <><Duong nhat diem={truoc.map((v, i) => [x(i), v / dinh * 100])} /><em className="tg-truoc">{homNay ? 'Hôm qua' : 'Ngày trước'}</em></>}
      <Duong diem={nay.map((v, i) => [x(i), v / dinh * 100])} />
    </span>
    <span className="tg-xu-truc" aria-hidden="true"><span>{t.dau}h</span><b>24h</b></span>
  </>;
}

/** Một thanh chia phần kèm số từng phần (Sale, CSKH, Khác...). */
export function ChiaPhan({ ds }: { ds: { ten: string; so: string; ti: number; onClick?: () => void; goi?: ReactNode }[] }) {
  return <>
    <span className="tg-chia" aria-hidden="true">{ds.map((r) => <i key={r.ten} style={{ width: `${r.ti}%` }} />)}</span>
    <div className="tg-chia-so">{ds.map((r) => <Vo key={r.ten} className="" onClick={r.onClick} goi={r.goi}><small><i aria-hidden="true" />{r.ten.replace(/ (?=\S+$)/, '\u00a0')} {Math.round(r.ti)}%</small><b className="num">{r.so}</b></Vo>)}</div>
  </>;
}

export type NgayV = { day: string; v: number; /** Đơn chốt trong ngày, hiện khi rê chuột. */ don?: number; /** Cùng giờ của ngày trước, vẽ cột nhạt phía sau. */ truoc?: number; /** Giờ chưa tới. */ chua?: boolean };
const d2 = (s: string) => s.slice(8, 10);
/** Cột từng ngày hoặc từng tuần của một chuỗi số. `tk` là hàng số tóm tắt phía trên. */
export function TheNgay({ ten = 'Theo ngày', i, day, tk, mucNgay = 0, donVi = 'tien', nhan = 'Doanh thu', id, onClick, canhTen, cap = 'day', goiThem, tenTruoc = 'Hôm qua' }: {
  ten?: string; i?: ReactNode; day: NgayV[]; tk?: { ten: string; so: ReactNode; goi?: string }[]; mucNgay?: number; donVi?: 'tien' | 'don'; nhan?: string; id?: string; onClick?: (ngay: string) => void; canhTen?: ReactNode;
  /** Mỗi cột sẵn là một ngày, tuần hay tháng (`day` là ngày đầu). */ cap?: 'hour' | 'day' | 'week' | 'month'; /** Tên ngày đem so khi vẽ theo giờ. */ tenTruoc?: string; /** Dòng thêm khi rê chuột vào một cột chưa gộp. */ goiThem?: (day: string) => ReactNode;
}) {
  const [chonTuan, setTuan] = useState(false), tuan = chonTuan && cap === 'day';
  const tenCot = (k: string) => (cap === 'hour' ? `${+k}h đến ${+k + 1}h` : cap === 'month' ? `Tháng ${k.slice(5, 7)}/${k.slice(0, 4)}` : cap === 'week' ? `Tuần từ ${dmy(k)}` : `Ngày ${dmy(k)}`);
  const cot: { tu: string; den: string; ngay: number; v: number; truoc?: number; chua?: boolean }[] = tuan ? tuanCua(day) : day.map((r) => ({ tu: r.day, den: r.day, ngay: 1, v: r.v, truoc: r.truoc, chua: r.chua }));
  const cao = Math.max(0, ...cot.map((r) => r.v)), coTruoc = cap === 'hour' && day.some((r) => r.truoc);
  const moc = mocTruc(Math.max(cao, ...day.map((r) => r.truoc ?? 0), tuan ? mucNgay * 7 : mucNgay)), tran = moc[moc.length - 1] || 1;
  const chu = (n: number) => donVi === 'don' ? n.toLocaleString('vi-VN') : (Math.round(n / (tran >= 2e9 ? 1e7 : 1e4)) / 100).toLocaleString('vi-VN');
  const so = (n: number) => donVi === 'don' ? `${Math.round(n).toLocaleString('vi-VN')} đơn` : shortMoney(n);
  const buoc = Math.max(1, Math.ceil(cot.length / 16));
  return (
    <section id={id} className="tg-the tg-ngay" aria-label={ten}>
      <header><h2>{ten}{i && <InfoTip text={i} className="ml-1 inline-grid align-middle" />}</h2>{canhTen}
        {day.length > 7 && cap === 'day' && <span className="tg-cong-tac"><button type="button" aria-pressed={!tuan} onClick={() => setTuan(false)}>Ngày</button><button type="button" aria-pressed={tuan} onClick={() => setTuan(true)}>Tuần</button></span>}
        {coTruoc && <span className="tg-chu-giai"><i className="nhat" />{tenTruoc}</span>}</header>
      {tk && tk.length > 0 && <dl className="tg-tk">{tk.map((r) => <div key={r.ten} title={r.goi}><dt>{r.ten}</dt><dd className="num">{r.so}</dd></div>)}</dl>}
      {cot.length && (cao > 0 || coTruoc) ? <div className="tg-bieu">
        {moc.map((v, k) => <span key={v} className="tg-luoi-ngang" style={{ bottom: `${v / tran * 100}%` }}><em className="num">{chu(v)}{k === moc.length - 1 && k > 0 && donVi === 'tien' ? (tran >= 2e9 ? ' tỷ' : ' tr') : ''}</em></span>)}
        {mucNgay > 0 && !tuan && <span className="tg-vach" style={{ bottom: `${mucNgay / tran * 100}%` }} />}
        <div className={`tg-cot-lon ${tuan || (cot.length < 8 && cap !== 'hour') ? 'tuan' : ''} ${cap === 'hour' ? 'gio' : ''}`}>
          {cot.map((r, k) => (
            <Tooltip key={r.tu} content={r.chua ? <><b>{tenCot(r.tu)}</b><span className="r"><span>{tenTruoc}</span><span className="num">{so(r.truoc ?? 0)}</span></span></> : <><b>{r.tu === r.den ? tenCot(r.tu) : `${dmy(r.tu)} đến ${dmy(r.den)}`}</b><span className="r"><span>{nhan}</span><span className="num">{so(r.v)}</span></span>{day[0]?.don !== undefined && <span className="r"><span>Đơn chốt</span><span className="num">{day.reduce((n, x) => n + (x.day >= r.tu && x.day <= r.den ? x.don ?? 0 : 0), 0).toLocaleString('vi-VN')}</span></span>}{r.truoc !== undefined && <span className="r"><span>{tenTruoc}</span><span className="num">{so(r.truoc)}</span></span>}{mucNgay > 0 && <span className="r"><span>KPI</span><span className="num">{so(mucNgay * r.ngay)}</span></span>}{!tuan && goiThem?.(r.tu)}</>}>
              <button type="button" tabIndex={-1} className={r.v === cao && cao > 0 ? 'cao' : ''} aria-label={`${cap === 'hour' ? tenCot(r.tu) : dmy(r.tu)}: ${so(r.v)}`} onClick={() => onClick?.(r.tu)}>
                {!!r.truoc && <s style={{ height: `${r.truoc / tran * 100}%` }} />}<i style={{ height: `${Math.max(0, r.v) / tran * 100}%` }} />{tuan && mucNgay > 0 && <u style={{ bottom: `${mucNgay * r.ngay / tran * 100}%` }} />}
                <small className={tuan || k % buoc === 0 ? '' : 'an'}>{r.tu === r.den ? (cap === 'hour' ? `${+r.tu}h` : cap === 'month' ? `T${+r.tu.slice(5, 7)}` : cap === 'week' ? dmy(r.tu) : d2(r.tu)) : `${d2(r.tu)}–${d2(r.den)}`}</small>
              </button>
            </Tooltip>
          ))}
        </div>
      </div> : <p className="tg-trong">Chưa có số.</p>}
    </section>
  );
}

export type DongXep = { key: string; ten: ReactNode; so: ReactNode; ti: number; phu?: ReactNode; goi?: ReactNode; onClick?: () => void; dam?: boolean };
/** Danh sách có thanh: cửa hàng, nhóm sản phẩm, phễu. */
export function DsThanh({ ds, dam = true }: { ds: DongXep[]; /** Dòng đầu tô đậm. */ dam?: boolean }) {
  return <div className="tg-dst">{ds.map((r, i) => (
    <Vo key={r.key} ben className="tg-dst-d" onClick={r.onClick} goi={r.goi}>
      <span className="t">{r.ten}</span><b className="num">{r.so}</b>
      <span className={`tg-thanh ${r.dam ?? (dam && i === 0) ? 'dam' : ''}`}><i style={{ width: `${Math.max(0, Math.min(100, r.ti))}%` }} /></span>{r.phu !== undefined && <small className="num">{r.phu}</small>}
    </Vo>
  ))}</div>;
}
export function The({ ten, i, phai, children, lop = '', id }: { ten: string; i?: ReactNode; phai?: ReactNode; children: ReactNode; lop?: string; id?: string }) {
  return <section id={id} className={`tg-the tg-ds-the ${lop}`} aria-label={ten}><h2>{ten}{i && <InfoTip text={i} className="-ml-1" />}{phai && <span className="tg-phai">{phai}</span>}</h2>{children}</section>;
}
/** Danh sách số: nhãn trái, số phải, một dòng phụ ngắn. */
export function DsSo({ ds }: { ds: { ten: string; so: ReactNode; phu?: ReactNode; lop?: string; goi?: ReactNode; id?: string; onClick?: () => void }[] }) {
  return <div className="tg-dss">{ds.map((r, i) => (
    <Vo key={`${r.ten}-${i}`} ben id={r.id} className="" onClick={r.onClick} goi={r.goi}><span>{r.ten}</span><span className="p"><b className={`num ${r.lop ?? ''}`}>{r.so}</b>{r.phu && <small className="num">{r.phu}</small>}</span></Vo>
  ))}</div>;
}
/** Hàng số tóm tắt trong một tab. */
export function HangSo({ ds }: { ds: { ten: string; so: ReactNode; d?: number | null; phu?: ReactNode; goi?: ReactNode; onClick?: () => void; id?: string }[] }) {
  return <div className="tg-hs">{ds.map((r) => <Vo key={r.ten} id={r.id} className="" onClick={r.onClick} goi={r.goi}><small>{r.ten}</small><span><b className="num">{r.so}</b><Nhan d={r.d} /></span>{r.phu && <small className="num">{r.phu}</small>}</Vo>)}</div>;
}

export type Tab = { id: string; ten: string; noi: ReactNode; so?: number };
/**
 * Mọi bảng còn lại của trang nằm trong một thẻ, mỗi bảng một tab. Tab chưa mở thì chưa dựng nên không gọi API; đã mở thì giữ nguyên.
 * Ctrl K hoặc link trỏ vào khối nằm trong tab chưa mở: `ids` cho biết khối ở tab nào, cái neo rỗng nhận sự kiện 'thp-gap-open' rồi tự mở (nav-focus.ts).
 */
/** Tab chỉ có đúng một khối: tên khối là tên tab, dấu "i" và nút của khối lên thẳng hàng tab (Đầu não 30/12/2026: không lặp tên dưới tab). */
const khoiCua = (n: ReactNode) => isValidElement(n) && n.type === ChartCard ? n as ReactElement<ComponentProps<typeof ChartCard>> : null;
export function TheTab({ tabs, ids = {}, cuoi, id, mo }: { /** Trang mở tab giúp người dùng: đổi `lan` thì chuyển sang tab `id`. */ mo?: { id: string; lan: number }; tabs: (Tab | false | null | undefined)[]; ids?: Record<string, string>; cuoi?: ReactNode; id?: string }) {
  const co = tabs.filter((t): t is Tab => !!t);
  const [chon, setChon] = useState(co[0]?.id);
  const [daMo, setDaMo] = useState<Record<string, boolean>>({});
  const [khe, setKhe] = useState<HTMLElement | null>(null);
  const dang = co.some((t) => t.id === chon) ? chon : co[0]?.id;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const mo = (e: Event) => { const t = (e.target as HTMLElement).dataset.tab; if (t) { setDaMo((m) => ({ ...m, [t]: true })); setChon(t); } };
    el.addEventListener('thp-gap-open', mo, true);
    return () => el.removeEventListener('thp-gap-open', mo, true);
  }, []);
  const [lan, setLan] = useState(mo?.lan ?? 0);
  if (mo && mo.lan !== lan) { setLan(mo.lan); setChon(mo.id); }
  if (!co.length) return null;
  const coTab = (t: string) => co.some((x) => x.id === t);
  const dau = co.length > 1 || !!cuoi, tab = co.find((t) => t.id === dang)!, khoi = dau ? khoiCua(tab.noi)?.props : undefined, giai = khoi && giaiCua(khoi);
  return (
    <section ref={ref} id={id} className="tg-the tg-tab">
      {dau && <header><span className="tg-cong-tac" role="tablist" hidden={co.length < 2}>{co.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === dang} onClick={() => { setChon(t.id); setDaMo((m) => ({ ...m, [t.id]: true })); }}>{t.ten}{t.so ? <em className="num">{t.so.toLocaleString('vi-VN')}</em> : null}</button>)}</span>
        {co.length < 2 && khoi && <h2 className="tg-tab-ten">{tab.ten}{tab.so ? <em className="num">{tab.so.toLocaleString('vi-VN')}</em> : null}</h2>}
        {khoi && giai && <InfoTip text={<><b>{khoi.title}.</b> {giai}</>} />}{khoi?.action && <span className="tg-tab-nut">{khoi.action}</span>}<span ref={setKhe} className="tg-khe-tab" />{cuoi}</header>}
      {co.map((t) => t.id === dang || daMo[t.id] ? <PhangCtx key={t.id} value={t.ten}><KheTabCtx value={t.id === dang ? khe : null}><div role="tabpanel" aria-label={t.ten} hidden={t.id !== dang} data-tab={t.id} data-gap-closed={t.id === dang ? undefined : ''} className="tg-tab-noi">{dau && khoiCua(t.noi) ? cloneElement(khoiCua(t.noi)!, { boDau: true }) : t.noi}</div></KheTabCtx></PhangCtx> : null)}
      {/* Neo cho khối ở tab chưa dựng: mở xong thì khối thật thay chỗ neo. */}
      {Object.entries(ids).map(([khoi, t]) => coTab(t) && t !== dang && !daMo[t] ? <span key={khoi} id={khoi} data-tab={t} data-gap-closed="" hidden /> : null)}
    </section>
  );
}


/** Bỏ hậu tố bộ phận khi danh sách đã chọn đúng bộ phận đó (tên đủ vẫn hiện khi rê chuột). */
export const tenGon = (ten: string) => ten.replace(/[\s-]+(CSKH|SALE|MKT|MARKETING)\s*$/i, '');
export const chuCai = (ten: string) => tenGon(ten).replace(/\s*[-(].*$/, '').trim().split(/\s+/).slice(-2).map((x) => x[0] ?? '').join('').toUpperCase();
export type NguoiHang = { /** null: người xem không được mở hồ sơ người này. */ id: string | null; name: string; so: ReactNode; phu?: ReactNode; /** Hạng máy chủ xếp, khi có đồng hạng. */ hang?: number; goi?: string };
/** Bảng xếp hạng: ba người đầu cùng khung, khác viền và cỡ số theo bậc; từ hạng 4 chữ thường (anh Vũ 30/12/2026). */
export function XepHang({ ds }: { ds: NguoiHang[] }) {
  return <ol className="tg-hang">{ds.map((n, i) => {
    const h = n.hang ?? i + 1, ten = <span title={n.name}>{tenGon(n.name)}</span>;
    return <li key={n.id ?? n.name} title={n.goi} className={h <= 3 ? `h${h}` : ''}><em className="num">{h}</em><span className="tg-av">{chuCai(n.name)}</span>
      <span className="t">{n.id ? <ProfileLink id={n.id} name={n.name} className="tg-ten">{ten}</ProfileLink> : <span className="tg-ten">{ten}</span>}{n.phu && <small className="num">{n.phu}</small>}</span><b className="num">{n.so}</b></li>;
  })}</ol>;
}
