'use client';

// Trang Tổng thể một màn theo Bản A (anh Vũ chọn 29/12/2026). Chỉ bày lại số trang Điều hành đã tải (app/center-view.tsx truyền xuống):
// không gọi thêm API, không đổi cách tính. Bấm vào số nào thì mở trang tính ra số đó; kỳ và cửa hàng là bộ lọc chung nên giữ nguyên.
import { useState, type ReactNode } from 'react';
import { BadgeDollarSign, Check, ChevronRight, Package, Percent, ShoppingBag, type LucideIcon } from 'lucide-react';
import { Skeleton, Tooltip, delta, dmy, pct, short, shortMoney, vi } from '../ui-kit';
import { CongDon, CongDonGio, Nhan, ONho as OSo, TheNgay, XepHang } from './manh';
import { cotGio, type HaiNgay } from './gio';
import { congDon, mocTruc, theoNgay, theoTuan, tomTat, TEN_MUC, type Muc, type ThangSo } from './so-tong-quan';

export type ViecCanXem = { muc: 'high' | 'medium' | 'info'; so: string; ten: string; phu: string; view?: string; /** Sale chốt thấp: bấm mở khung chi tiết của người này. */ nguoi?: string };
export type NguoiTop = { id: string; name: string; net: number };
export type BoPhanSo = { key: string; label: string; phu: string; so: string; duoi: ReactNode; goi?: string; ti: number; dam?: boolean; view: string };
type ONho = { value: string; delta: number | null; diem?: boolean; view: string; day: number[]; goi?: ReactNode; muc?: Muc | null };
export type BpTop = 'cskh' | 'sale' | 'mkt';
export type TongQuanProps = {
  /** Tháng của khối Bộ phận, ghi ra khi kỳ đang xem không phải trọn tháng. */ thangBp?: string;
  /** Kỳ một ngày: số từng giờ của ngày đó và ngày trước. */ gio?: HaiNgay; homNay?: boolean;
  /** Bấm một Sale chốt thấp. */ onNguoi: (id: string) => void; bpTop: BpTop; setBpTop: (b: BpTop) => void;
  tai: boolean;
  doanhThu: { nhan: string; value: string; delta: number | null; view: string; muc?: Muc | null; goi?: string } | null;
  /** Số tháng của khối "Tiến độ tháng" và mục tiêu tháng; null = chưa tải. */ thang: (ThangSo & { prevNet: number }) | null;
  mucTieu: number; caThang: boolean; ghiChuThang?: string;
  tao: ONho | null; chot: ONho | null; tiLe: ONho | null; giao: ONho | null;
  viec: ViecCanXem[];
  boPhan: BoPhanSo[] | null; hoan: string; huy: string;
  /** Leader, Mentor: doanh thu theo ngày vẫn là số cả công ty, phải ghi rõ và không vẽ chung ô doanh thu của team. */ chung?: boolean;
  /** Leader, Mentor: doanh thu từng ngày của team trong kỳ, vẽ cộng dồn ở ô doanh thu. */ ngayTeam?: { day: string; closedNet: number }[];
  /** Bộ phận người này không được xem thì không có. */ top: Partial<Record<BpTop, { tai?: boolean; nguoi: NguoiTop[]; cuoi: { nhan: string; value: string; view: string } | null }>>;
  onNavigate: (view: string) => void;
};

const d2 = (n: number) => String(n).padStart(2, '0');
function Nho({ icon, ten, o, kieu, onNavigate }: { icon: LucideIcon; ten: string; o: ONho | null; kieu: 'cot' | 'cham'; onNavigate: (v: string) => void }) {
  if (!o) return <div className="tg-the tg-nho"><Skeleton className="h-full w-full" /></div>;
  return <OSo icon={icon} ten={ten} so={o.value} d={o.delta} muc={o.muc} diem={o.diem} goi={o.goi} onClick={() => onNavigate(o.view)} {...(kieu === 'cot' ? { day: o.day } : { phanTram: o.day[0] ?? 0 })} />;
}

export function TongQuan(p: TongQuanProps) {
  const [tuan, setTuan] = useState(false), [xemNgay, setXemNgay] = useState(false), theoGio = !!p.gio && !xemNgay;
  const [het, setHet] = useState(false);
  const { thang: t, mucTieu, onNavigate } = p;
  const tt = t ? tomTat(t, mucTieu) : null;
  const don = t ? congDon(t) : [];
  const dinh = Math.max(mucTieu, don[don.length - 1] ?? 0, 1);
  const giua = Math.floor(don.length / 2);
  const m2 = t ? t.month.slice(5) : '';
  // Cột doanh thu theo ngày hoặc tuần.
  const ngay = t ? theoNgay(t) : [];
  const cot = !t ? [] : tuan ? theoTuan(t).map((r) => ({ k: `${d2(r.tu)}–${d2(r.den)}`, net: r.net, ngay: r.ngay })) : ngay.map((r) => ({ k: d2(r.n), net: r.net, ngay: 1 }));
  const cao = Math.max(0, ...cot.map((r) => r.net));
  const kpiNgay = t && mucTieu ? mucTieu / t.daysInMonth : 0;
  const moc = mocTruc(Math.max(cao, tuan ? kpiNgay * 7 : kpiNgay));
  const tran = moc[moc.length - 1] || 1;
  const chuMoc = (n: number) => tran >= 2e9 ? vi.format(Math.round(n / 1e7) / 100) : vi.format(Math.round(n / 1e4) / 100);
  const viec = p.viec, dau = het ? viec : viec.slice(0, viec.length > 4 ? 3 : 4);
  const cacBp = (['cskh', 'sale', 'mkt'] as BpTop[]).filter((b) => p.top[b]), bp = p.top[p.bpTop] ? p.bpTop : cacBp[0], top = p.top[bp];

  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <button type="button" className="tg-the tg-dt" onClick={() => onNavigate(p.doanhThu?.view ?? 'overview')}>
          {p.doanhThu ? <>
            <span className="tg-dau"><i className="tg-ic"><BadgeDollarSign size={16} strokeWidth={1.7} aria-hidden="true" /></i><span>{p.doanhThu.nhan}</span><Nhan d={p.doanhThu.delta} /></span>
            <span className="tg-to"><b className="num">{p.doanhThu.value}</b>{p.caThang && mucTieu > 0 && <span>trên {short(mucTieu)}</span>}</span>
            {!p.gio && t && tt && !p.chung && mucTieu > 0 && <span className="tg-phu">{pct(t.total.net / mucTieu * 100, 0)} KPI tháng{p.ghiChuThang}{p.doanhThu.muc && <span className={`tg-muc-dg ${p.doanhThu.muc}`} title={p.doanhThu.goi}>{TEN_MUC[p.doanhThu.muc]}</span>}</span>}
          </> : <Skeleton className="h-24 w-full" />}
          {p.gio ? <CongDonGio g={p.gio} homNay={!!p.homNay} /> : t && tt && !p.chung && <span className="tg-xu" aria-hidden="true">
            {mucTieu > 0 && <span className="tg-xu-kpi" style={{ bottom: `${mucTieu / dinh * 100}%` }}><em>KPI {short(mucTieu)}</em></span>}
            {don.map((v, i) => <span key={i} className="tg-xu-n" style={{ left: `${(i + 0.5) / t.daysInMonth * 100}%`, height: `${v / dinh * 100}%` }}>
              {(i === don.length - 1 || (i === giua && don.length > 8)) && <em className={i === don.length - 1 ? 'cuoi' : ''}>{short(v)}</em>}</span>)}
          </span>}
          {!p.gio && !!p.ngayTeam && p.ngayTeam.length > 1 && <CongDon day={p.ngayTeam.map((r) => r.closedNet)} soNgay={p.ngayTeam.length} dau={dmy(p.ngayTeam[0].day)} cuoi={dmy(p.ngayTeam[p.ngayTeam.length - 1].day)} />}
          {!p.gio && t && !p.chung && <span className="tg-xu-truc" aria-hidden="true"><span>01/{m2}</span><span>15/{m2}</span><b>{d2(t.daysInMonth)}/{m2}</b></span>}
        </button>
        <Nho icon={ShoppingBag} ten="Đơn tạo mới" o={p.tao} kieu="cot" onNavigate={onNavigate} />
        <Nho icon={Check} ten="Đơn chốt" o={p.chot} kieu="cot" onNavigate={onNavigate} />
        <Nho icon={Percent} ten="Tỷ lệ chốt" o={p.tiLe} kieu="cham" onNavigate={onNavigate} />
        <Nho icon={Package} ten="Đã giao" o={p.giao} kieu="cot" onNavigate={onNavigate} />
        <section id="can-xu-ly" className="tg-the tg-viec" aria-label="Cần xem">
          <h2>Cần xem<em className="num">{viec.length || ''}</em></h2>
          <div className="tg-ds">
            {dau.map((v) => (
              <button key={`${v.ten}${v.so}`} type="button" className="tg-dong" disabled={!v.view && !v.nguoi} title={`${v.ten}. ${v.phu}`} onClick={() => v.nguoi ? p.onNguoi(v.nguoi) : v.view && onNavigate(v.view)}>
                <b className="num"><i className={`tg-nhan ${v.muc === 'info' ? 'moi' : 'giam'}`}>{v.so}</i></b><span><strong>{v.ten}</strong><small>{v.phu}</small></span>{v.nguoi && <ChevronRight size={15} aria-hidden="true" />}
              </button>
            ))}
            {!het && viec.length > dau.length && <button type="button" className="tg-dong" onClick={() => setHet(true)}><b className="num">{viec.length - dau.length} việc</b><span><strong>Còn lại</strong></span></button>}
            {het && <button type="button" className="tg-chu" onClick={() => setHet(false)}>Thu gọn</button>}
            {!viec.length && <p>{p.tai ? 'Đang tải…' : 'Không có việc.'}</p>}
          </div>
        </section>
      </div>

      <div className="tg-hang2">
        {theoGio && p.gio ? <TheNgay ten="Theo giờ" cap="hour" day={cotGio(p.gio, !!p.homNay)} i="Doanh thu đơn chốt theo giờ tạo đơn." tenTruoc={p.homNay ? 'Hôm qua' : 'Ngày trước'}
          canhTen={<span className="tg-cong-tac"><button type="button" aria-pressed={true}>Giờ</button><button type="button" aria-pressed={false} onClick={() => { setXemNgay(true); setTuan(false); }}>Ngày</button><button type="button" aria-pressed={false} onClick={() => { setXemNgay(true); setTuan(true); }}>Tuần</button></span>}
          tk={t && tt ? [{ ten: `Tháng ${Number(m2)}`, so: <>{short(t.total.net)}<Nhan d={delta(t.total.net, t.prevNet)} /></> }, ...(mucTieu > 0 ? [{ ten: 'KPI tháng', so: pct(t.total.net / mucTieu * 100, 0) }] : []), ...(tt.canMoiNgay !== null ? [{ ten: 'Cần mỗi ngày', so: short(tt.canMoiNgay) }] : [])] : undefined} />
        : <section className="tg-the tg-ngay" aria-label="Doanh thu so với KPI">
          <header><h2>Theo {tuan ? 'tuần' : 'ngày'} <span className="tg-nhat-chu">tháng {Number(m2) || ''}{p.chung && ', cả công ty'}</span></h2>
            <span className="tg-chu-giai"><i />Doanh thu{kpiNgay > 0 && <><i className="gach" />KPI</>}</span>
            <span className="tg-cong-tac">{p.gio && <button type="button" aria-pressed={false} onClick={() => setXemNgay(false)}>Giờ</button>}<button type="button" aria-pressed={!tuan} onClick={() => setTuan(false)}>Ngày</button><button type="button" aria-pressed={tuan} onClick={() => setTuan(true)}>Tuần</button></span></header>
          {t && tt ? <>
            <dl className="tg-tk">
              <div><dt>Tháng này</dt><dd className="num">{short(t.total.net)}<Nhan d={delta(t.total.net, t.prevNet)} /></dd></div>
              <div><dt>Một ngày</dt><dd className="num">{short(tt.trungBinh)}</dd></div>
              <div><dt>Cao nhất</dt><dd className="num" title={tt.cao ? `Ngày ${d2(tt.cao.n)}/${m2}` : undefined}>{tt.cao ? short(tt.cao.net) : '—'}</dd></div>
              {tt.canMoiNgay !== null ? <div><dt>Cần mỗi ngày</dt><dd className="num">{short(tt.canMoiNgay)}</dd></div>
                : tt.dat !== null && <div><dt>Ngày đạt KPI</dt><dd className="num">{tt.dat}/{t.day}</dd></div>}
            </dl>
            <div className="tg-bieu">
              {moc.map((v) => <span key={v} className="tg-luoi-ngang" style={{ bottom: `${v / tran * 100}%` }}><em className="num">{chuMoc(v)}{v === tran && v > 0 ? (tran >= 2e9 ? ' tỷ' : ' tr') : ''}</em></span>)}
              {kpiNgay > 0 && !tuan && <span className="tg-vach" style={{ bottom: `${kpiNgay / tran * 100}%` }} />}
              <div className={`tg-cot-lon ${tuan ? 'tuan' : ''}`}>
                {cot.map((r, i) => (
                  <Tooltip key={r.k} content={<><b>{tuan ? `Tuần ${r.k}/${m2}` : `Ngày ${r.k}/${m2}`}</b><span className="r"><span>Doanh thu</span><span className="num">{shortMoney(r.net)}</span></span>{kpiNgay > 0 && <span className="r"><span>KPI</span><span className="num">{shortMoney(kpiNgay * r.ngay)}</span></span>}</>}>
                    <button type="button" tabIndex={-1} className={r.net === cao && cao > 0 ? 'cao' : ''} aria-label={`${r.k}/${m2}: ${shortMoney(r.net)}`} onClick={() => onNavigate('monthly')}>
                      <i style={{ height: `${r.net / tran * 100}%` }} />{tuan && kpiNgay > 0 && <u style={{ bottom: `${kpiNgay * r.ngay / tran * 100}%` }} />}
                      <small className={tuan || i % 2 === 0 ? '' : 'an'}>{r.k}</small>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>
          </> : <Skeleton className="mt-4 h-56 w-full" />}
        </section>}

        <section id="ba-bo-phan" className="tg-the tg-bp" aria-label="Theo bộ phận">
          <h2>Bộ phận{p.thangBp && <span>{p.thangBp}</span>}</h2>
          {p.boPhan ? p.boPhan.map((b) => (
            <button key={b.key} type="button" title={b.goi} onClick={() => onNavigate(b.view)}>
              <span><strong>{b.label}</strong> <small>{b.phu}</small></span><b className="num">{b.so}</b>
              <span className={`tg-thanh ${b.dam ? 'dam' : ''}`}><i style={{ width: `${Math.min(100, b.ti)}%` }} /></span><small>{b.duoi}</small>
            </button>
          )) : <Skeleton className="h-44 w-full" />}
          <div className="tg-hai"><button type="button" onClick={() => onNavigate('overview')}><b className="num">{p.hoan}</b><small>Hoàn</small></button><button type="button" onClick={() => onNavigate('overview')}><b className="num">{p.huy}</b><small>Hủy</small></button></div>
        </section>

        <section className="tg-the tg-top" aria-label="Top nhân viên">
          <h2>Top nhân viên<span className="tg-cong-tac">{cacBp.map((b) => <button key={b} type="button" aria-pressed={bp === b} onClick={() => p.setBpTop(b)}>{b === 'cskh' ? 'CSKH' : b === 'sale' ? 'Sale' : 'MKT'}</button>)}</span></h2>
          {top?.nguoi[0] ? <XepHang ds={top.nguoi.slice(0, 6).map((n) => ({ id: n.id, name: n.name, so: short(n.net) }))} /> : <p>{p.tai || top?.tai ? 'Đang tải…' : 'Chưa có số.'}</p>}
          {top?.cuoi && <button type="button" className="tg-cuoi-top" onClick={() => onNavigate(top.cuoi!.view)}><span>{top.cuoi.nhan}</span><b className="num">{top.cuoi.value}</b></button>}
        </section>
      </div>
    </div>
  );
}
