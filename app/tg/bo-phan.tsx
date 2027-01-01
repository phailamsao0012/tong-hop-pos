'use client';

// Màn đầu của Tổng quan Sale và Tổng quan CSKH theo Bản A. Mọi số do app/team-overview-view.tsx tính sẵn, ở đây chỉ bày.
import type { ReactNode } from 'react';
import { Banknote, Check, Coins, Package, Percent, Users } from 'lucide-react';
import type { MonthForecast } from '@/lib/kpi/forecast';
import { dmy, short } from '../ui-kit';
import { cotGio, type HaiNgay } from './gio';
import { CongDon, CongDonGio, DsSo, DsThanh, ONho, The, TheLon, TheNgay, type DongXep, type NgayV } from './manh';

export type OSo = { so: ReactNode; d?: number | null; phanTram?: number | null; day?: number[]; lop?: string; goi?: ReactNode; onClick?: () => void };
type Bon = Record<'chot' | 'aov', OSo> & ({ loai: 'sale'; tiLe: OSo; chia: OSo } | { loai: 'cskh'; khach: OSo; hang: OSo });

export function ManBoPhan({ doanhThu, bon, top, ngay, soNgay, tk, forecast, cuaHang, sau, onNgay, phamVi, haiBen, gio, homNay }: {
  doanhThu: { net: number; d: number | null; i: ReactNode }; bon: Bon; top: ReactNode; ngay: NgayV[]; /** Số ngày của trục cộng dồn. */ soNgay: number;
  tk: { ten: string; so: ReactNode; goi?: string }[]; forecast: MonthForecast | null | undefined; cuaHang: DongXep[]; sau: { ten: string; ds: Parameters<typeof DsSo>[0]['ds'] }; onNgay?: (ngay: string) => void; phamVi: string; /** Khối Từ Marketing và Tự upsell của CSKH. */ haiBen?: ReactNode;
  /** Kỳ một ngày: số từng giờ của ngày đó và ngày trước. */ gio?: HaiNgay; homNay?: boolean;
}) {
  const t = bon.loai, dau = ngay[0]?.day, het = ngay[ngay.length - 1]?.day;
  return (
    <div className="tg-luoi">
      <div className={`tg-hang1 ${top ? '' : 'ba'}`}>
        <TheLon id={`${t}-revenue`} icon={Banknote} ten="Doanh thu" so={short(doanhThu.net)} d={doanhThu.d} i={doanhThu.i} kem={forecast?.target ? `trên ${short(forecast.target)}` : undefined}>
          {gio ? <CongDonGio g={gio} homNay={!!homNay} /> : ngay.length > 1 && <CongDon day={ngay.map((r) => r.v)} soNgay={Math.max(soNgay, ngay.length)} dau={dmy(dau)} cuoi={soNgay > ngay.length ? `${soNgay}/${het.slice(5, 7)}` : dmy(het)} muc={forecast?.target ? { chu: 'Mục tiêu', so: forecast.target } : null} />}
        </TheLon>
        <ONho id={`${t}-closed`} icon={Check} ten="Đơn chốt" {...bon.chot} />
        {bon.loai === 'sale' ? <>
          <ONho id="sale-rate" icon={Percent} ten="Tỷ lệ chốt" diem {...bon.tiLe} />
          <ONho icon={Users} ten="Số được chia" {...bon.chia} />
          <ONho id="sale-aov" icon={Coins} ten="Đơn trung bình" {...bon.aov} />
        </> : <>
          <ONho id="cskh-aov" icon={Coins} ten="Đơn trung bình" {...bon.aov} />
          <ONho icon={Users} ten="Khách" {...bon.khach} />
          <ONho icon={Package} ten="Sản phẩm" {...bon.hang} />
        </>}
        {top}
      </div>
      {haiBen}
      <div className="tg-hang2">
        {gio ? <TheNgay ten="Theo giờ" cap="hour" day={cotGio(gio, !!homNay)} tk={tk} i={`${phamVi} Theo giờ tạo đơn.`} tenTruoc={homNay ? 'Hôm qua' : 'Ngày trước'} /> : <TheNgay day={ngay} tk={tk} i={phamVi} onClick={onNgay} />}
        <The ten="Cửa hàng" i="Doanh thu của riêng bộ phận này.">{cuaHang.length ? <DsThanh ds={cuaHang} /> : <p className="tg-trong">Chưa có số.</p>}</The>
        <The ten={sau.ten}><DsSo ds={sau.ds} /></The>
      </div>
    </div>
  );
}

/** Đủ mọi ngày của kỳ tới hôm nay: ngày không có đơn chốt vẫn là một cột 0. */
export function duNgay(start: string, end: string, homNay: string, co: { day: string; net: number; orders: number }[]): NgayV[] {
  const m = new Map(co.map((r) => [r.day, r])), out: NgayV[] = [], den = end < homNay ? end : homNay;
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${den}T00:00:00Z`) && out.length < 400; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10), r = m.get(day);
    out.push({ day, v: r?.net ?? 0, don: r?.orders ?? 0 });
  }
  return out;
}
