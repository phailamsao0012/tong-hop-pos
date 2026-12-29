'use client';

// Trang Tổng thể một màn theo Bản A (anh Vũ chọn 29/12/2026). Chỉ bày lại số trang Điều hành đã tải (app/center-view.tsx truyền xuống):
// không gọi thêm API, không đổi cách tính. Bấm vào số nào thì mở trang tính ra số đó; kỳ và cửa hàng là bộ lọc chung nên giữ nguyên.
import { useState, type ReactNode } from 'react';
import { BadgeDollarSign, Check, Crown, Megaphone, Package, Percent, ShoppingBag, type LucideIcon } from 'lucide-react';
import { ProfileLink } from '../staff-profile-link';
import { Skeleton, Tooltip, delta, pct, short, shortMoney, vi } from '../ui-kit';
import { congDon, mocTruc, theoNgay, theoTuan, tomTat, type ThangSo } from './so-tong-quan';

export type ViecCanXem = { muc: 'high' | 'medium' | 'info'; so: string; ten: string; phu: string; view?: string };
export type NguoiTop = { id: string; name: string; net: number };
export type BoPhanSo = { key: string; label: string; phu: string; so: string; duoi: ReactNode; ti: number; dam?: boolean; view: string };
type ONho = { value: string; delta: number | null; diem?: boolean; view: string; day: number[]; goi?: string };
export type TongQuanProps = {
  tai: boolean;
  doanhThu: { nhan: string; value: string; delta: number | null; view: string } | null;
  /** Số tháng của khối "Tiến độ tháng" và mục tiêu tháng; null = chưa tải. */ thang: (ThangSo & { prevNet: number }) | null;
  mucTieu: number; caThang: boolean; ghiChuThang?: string;
  tao: ONho | null; chot: ONho | null; tiLe: ONho | null; giao: ONho | null;
  viec: ViecCanXem[]; ngayHomNay: string;
  boPhan: BoPhanSo[] | null; hoan: string; huy: string;
  top: Record<'cskh' | 'sale', { nguoi: NguoiTop[]; cuoi: { nhan: string; value: string } | null }>;
  topKy: string;
  onNavigate: (view: string) => void;
};

const d2 = (n: number) => String(n).padStart(2, '0');
/** Bỏ hậu tố bộ phận khi danh sách đã chọn đúng bộ phận đó (tên đủ vẫn hiện khi rê chuột). */
const tenGon = (ten: string) => ten.replace(/[\s-]+(CSKH|SALE)\s*$/i, '');
const chuCai = (ten: string) => tenGon(ten).replace(/\s*[-(].*$/, '').trim().split(/\s+/).slice(-2).map((x) => x[0] ?? '').join('').toUpperCase();

export function Nhan({ d, diem = false }: { d: number | null | undefined; diem?: boolean }) {
  if (d === null || d === undefined) return null;
  const chu = d === Infinity ? 'mới' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')}${diem ? ' điểm' : '%'}`;
  return <span className={`tg-nhan ${d < 0 ? 'giam' : ''}`} title="So với kỳ so sánh">{chu}</span>;
}

function Nho({ icon: Icon, ten, o, kieu, onNavigate }: { icon: LucideIcon; ten: string; o: ONho | null; kieu: 'cot' | 'cham'; onNavigate: (v: string) => void }) {
  if (!o) return <div className="tg-the tg-nho"><Skeleton className="h-full w-full" /></div>;
  const max = Math.max(1, ...o.day);
  const pt = o.day[0] ?? 0;
  return (
    <button type="button" className="tg-the tg-nho" onClick={() => onNavigate(o.view)} title={o.goi}>
      <span className="tg-dau"><i className="tg-ic"><Icon size={16} strokeWidth={1.7} aria-hidden="true" /></i><span>{ten}</span><Nhan d={o.delta} diem={o.diem} /></span>
      <span className="tg-duoi-o"><b className="num">{o.value}</b>
        {kieu === 'cot'
          ? <span className="tg-cot-nho" aria-hidden="true">{o.day.map((v, i) => <i key={i} style={{ height: `${Math.max(4, v / max * 100)}%`, opacity: 0.45 + 0.55 * (i / Math.max(1, o.day.length - 1)) }} />)}</span>
          : <span className="tg-cham" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => <i key={i} className={i < Math.round(pt / 2.5) ? 'on' : ''} />)}</span>}
      </span>
    </button>
  );
}

export function TongQuan(p: TongQuanProps) {
  const [tuan, setTuan] = useState(false);
  const [bp, setBp] = useState<'cskh' | 'sale'>('cskh');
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
  const chuMoc = (n: number) => tran >= 2e9 ? `${vi.format(Math.round(n / 1e8) / 10)}` : vi.format(Math.round(n / 1e6));
  const viec = p.viec, dau = het ? viec : viec.slice(0, viec.length > 4 ? 3 : 4);
  const top = p.top[bp], max = top.nguoi[0]?.net || 1;

  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <button type="button" className="tg-the tg-dt" onClick={() => onNavigate(p.doanhThu?.view ?? 'overview')}>
          {p.doanhThu ? <>
            <span className="tg-dau"><i className="tg-ic"><BadgeDollarSign size={16} strokeWidth={1.7} aria-hidden="true" /></i><span>{p.doanhThu.nhan}</span><Nhan d={p.doanhThu.delta} /></span>
            <span className="tg-to"><b className="num">{p.doanhThu.value}</b>{p.caThang && mucTieu > 0 && <span>trên {short(mucTieu)}</span>}</span>
            {t && tt && <span className="tg-phu">{!p.caThang && `Từ đầu tháng ${Number(m2)}: ${short(t.total.net)}. `}{mucTieu > 0
              ? tt.con > 0 ? `${pct(t.total.net / mucTieu * 100, 0)} KPI, còn ${short(tt.con)}${tt.conNgay ? ` trong ${tt.conNgay} ngày` : ''}` : `${pct(t.total.net / mucTieu * 100, 0)} KPI, đã đạt mục tiêu tháng`
              : 'Chưa đặt mục tiêu tháng cho các cửa hàng này'}{p.ghiChuThang}</span>}
          </> : <Skeleton className="h-24 w-full" />}
          {t && tt && <span className="tg-xu" aria-hidden="true">
            {mucTieu > 0 && <span className="tg-xu-kpi" style={{ bottom: `${mucTieu / dinh * 100}%` }}><em>KPI {short(mucTieu)}</em></span>}
            {don.map((v, i) => <span key={i} className="tg-xu-n" style={{ left: `${(i + 0.5) / t.daysInMonth * 100}%`, height: `${v / dinh * 100}%` }}>
              {(i === don.length - 1 || (i === giua && don.length > 8)) && <em className={i === don.length - 1 ? 'cuoi' : ''}>{short(v)}</em>}</span>)}
          </span>}
          {t && <span className="tg-xu-truc" aria-hidden="true"><span>01/{m2}</span><span>15/{m2}</span><b>{d2(t.daysInMonth)}/{m2}</b></span>}
        </button>
        <Nho icon={ShoppingBag} ten="Đơn tạo mới" o={p.tao} kieu="cot" onNavigate={onNavigate} />
        <Nho icon={Check} ten="Đơn chốt" o={p.chot} kieu="cot" onNavigate={onNavigate} />
        <Nho icon={Percent} ten="Tỷ lệ chốt" o={p.tiLe} kieu="cham" onNavigate={onNavigate} />
        <Nho icon={Package} ten="Đã giao" o={p.giao} kieu="cot" onNavigate={onNavigate} />
        <section className="tg-the tg-viec" aria-label="Cần xem hôm nay">
          <h2>Cần xem hôm nay<span>{p.ngayHomNay}</span><em>{viec.length ? `${viec.length} việc` : ''}</em></h2>
          <div className="tg-ds">
            {dau.map((v, i) => (
              <button key={`${v.ten}${v.so}`} type="button" className={`tg-dong ${i === 0 && v.muc === 'high' ? 'gap' : ''}`} disabled={!v.view} title={`${v.ten}. ${v.phu}`} onClick={() => v.view && onNavigate(v.view)}>
                <b className="num">{v.so}</b><span><strong>{v.ten}</strong><small>{v.phu}</small></span>{i === 0 && v.muc === 'high' && v.view && <i className="tg-xem">Xem</i>}
              </button>
            ))}
            {!het && viec.length > dau.length && <button type="button" className="tg-dong" onClick={() => setHet(true)}><b className="num">{viec.length - dau.length} việc</b><span><strong>Còn lại</strong><small>Bấm để xem hết</small></span></button>}
            {het && <button type="button" className="tg-chu" onClick={() => setHet(false)}>Thu gọn</button>}
            {!viec.length && <p>{p.tai ? 'Đang tải…' : 'Không có việc gì cần xem ngay.'}</p>}
          </div>
        </section>
      </div>

      <div className="tg-hang2">
        <section className="tg-the tg-ngay" aria-label="Doanh thu so với KPI">
          <header><h2>Doanh thu so với KPI<small>{t ? `Theo ${tuan ? 'tuần' : 'ngày'}, tháng ${Number(m2)}/${t.month.slice(0, 4)}` : 'Đang tải…'}</small></h2>
            <span className="tg-chu-giai"><i />Doanh thu{kpiNgay > 0 && <><i className="gach" />KPI</>}</span>
            <span className="tg-cong-tac"><button type="button" aria-pressed={!tuan} onClick={() => setTuan(false)}>Ngày</button><button type="button" aria-pressed={tuan} onClick={() => setTuan(true)}>Tuần</button></span></header>
          {t && tt ? <>
            <dl className="tg-tk">
              <div><dt>Từ đầu tháng</dt><dd className="num">{short(t.total.net)}<Nhan d={delta(t.total.net, t.prevNet)} /></dd></div>
              <div><dt>Trung bình một ngày</dt><dd className="num">{short(tt.trungBinh)}</dd></div>
              <div><dt>Ngày cao nhất</dt><dd className="num">{tt.cao ? `${d2(tt.cao.n)}/${m2}, ${short(tt.cao.net)}` : '—'}</dd></div>
              {tt.canMoiNgay !== null ? <div><dt>Cần mỗi ngày, còn {tt.conNgay} ngày</dt><dd className="num">{short(tt.canMoiNgay)}</dd></div>
                : tt.dat !== null && <div><dt>Ngày đạt KPI</dt><dd className="num">{tt.dat} trên {t.day}</dd></div>}
            </dl>
            <div className="tg-bieu">
              {moc.map((v) => <span key={v} className="tg-luoi-ngang" style={{ bottom: `${v / tran * 100}%` }}><em className="num">{chuMoc(v)}</em></span>)}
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
            <p className="tg-ghi">Đơn vị {tran >= 2e9 ? 'tỷ' : 'triệu'} đồng. Đơn chốt tính theo ngày tạo đơn.{tuan ? ' Tuần đầu và cuối có thể không đủ 7 ngày.' : ''}</p>
          </> : <Skeleton className="mt-4 h-56 w-full" />}
        </section>

        <section className="tg-the tg-bp" aria-label="Theo bộ phận">
          <h2>Theo bộ phận<em>So cùng kỳ tháng trước</em></h2>
          {p.boPhan ? p.boPhan.map((b) => (
            <button key={b.key} type="button" onClick={() => onNavigate(b.view)}>
              <span><strong>{b.label}</strong> <small>{b.phu}</small></span><b className="num">{b.so}</b>
              <span className={`tg-thanh ${b.dam ? 'dam' : ''}`}><i style={{ width: `${Math.min(100, b.ti)}%` }} /></span><small>{b.duoi}</small>
            </button>
          )) : <Skeleton className="h-44 w-full" />}
          <p className="tg-luu"><Megaphone size={14} strokeWidth={1.7} aria-hidden="true" />Marketing nằm sẵn trong Sale, CSKH</p>
          <div className="tg-hai"><button type="button" onClick={() => onNavigate('overview')}><b className="num">{p.hoan}</b><small>Tỷ lệ hoàn</small></button><button type="button" onClick={() => onNavigate('overview')}><b className="num">{p.huy}</b><small>Tỷ lệ hủy</small></button></div>
        </section>

        <section className="tg-the tg-top" aria-label="Top nhân viên">
          <h2>Top nhân viên<span className="tg-cong-tac"><button type="button" aria-pressed={bp === 'cskh'} onClick={() => setBp('cskh')}>CSKH</button><button type="button" aria-pressed={bp === 'sale'} onClick={() => setBp('sale')}>Sale</button></span></h2>
          {top.nguoi[0] ? <>
            <div className="tg-nhat"><span className="tg-av">{chuCai(top.nguoi[0].name)}<i><Crown size={11} aria-hidden="true" /></i></span>
              <span><small>Hạng 1 {p.topKy}</small><ProfileLink id={top.nguoi[0].id} name={top.nguoi[0].name} className="tg-ten"><span title={top.nguoi[0].name}>{tenGon(top.nguoi[0].name)}</span></ProfileLink><b className="num">{short(top.nguoi[0].net)}</b></span></div>
            <ol>{top.nguoi.slice(1, 6).map((n, i) => (
              <li key={n.id}><em className="num">{i + 2}</em><span className="tg-av nho">{chuCai(n.name)}</span>
                <span className="t"><ProfileLink id={n.id} name={n.name} className="tg-ten"><span title={n.name}>{tenGon(n.name)}</span></ProfileLink><span className="tg-thanh dam mong"><i style={{ width: `${n.net / max * 100}%` }} /></span></span><b className="num">{short(n.net)}</b></li>
            ))}</ol>
          </> : <p>{p.tai ? 'Đang tải…' : 'Chưa có doanh thu trong kỳ này.'}</p>}
          {top.cuoi && <button type="button" className="tg-cuoi-top" onClick={() => onNavigate('compare')}><span>{top.cuoi.nhan}</span><b className="num">{top.cuoi.value}</b></button>}
        </section>
      </div>
    </div>
  );
}
