'use client';

// Khối hai bên (anh Vũ 30/12/2026): Marketing xem New và CSKH, CSKH xem Từ Marketing và Tự upsell. Ba dòng Số, Đơn chốt, Doanh thu; mỗi dòng
// có số từng bên, phần trăm và tổng. Số do máy chủ đếm, ở đây chỉ bày: /api/reports/marketing/cskh và /api/reports/overview.
import type { ReactNode } from 'react';
import type { MktCskhChot } from '@/lib/reports/mkt-cskh-chot';
import type { SoCskh } from '@/lib/reports/so-cskh';
import type { CellPick } from '../mkt-cell-dialog';
import { money, pct, short, shortMoney, vi } from '../ui-kit';
import { useApi } from '../use-api';
import { The } from './manh';

export type DongHai = { ten: string; a: number; b: number; /** Người bán khác, đứng riêng. */ khac?: number; tong: number; tien?: boolean; goi?: string; onA?: () => void; onB?: () => void; onKhac?: () => void };
const Bam = ({ so, chu, onClick }: { so: string; chu: string; onClick?: () => void }) => onClick ? <button type="button" title={`${chu}. Bấm để xem đơn`} onClick={onClick}>{so}</button> : <span title={chu}>{so}</span>;

export function HaiBen({ id, ten, i, a, b, dong }: { id?: string; ten: string; i: ReactNode; a: string; b: string; dong: DongHai[] }) {
  const khac = dong.some((d) => d.khac);
  return (
    <The id={id} ten={ten} i={i} lop="tg-hai-ben"><table aria-label={ten}>
      <thead><tr><th aria-label="Chỉ số" /><th className="mot">{a}</th><th aria-label="Tỷ lệ" /><th className="hai">{b}</th>{khac && <th>Khác</th>}<th>Tổng</th></tr></thead>
      <tbody>{dong.map((d) => {
        // Phần trăm trên các bên cộng lại: một số điện thoại có thể nằm ở cả hai bên nên tổng số có thể nhỏ hơn.
        const m = d.a + d.b + (d.khac ?? 0), ti = (n: number) => (m > 0 ? n / m * 100 : null), so = (n: number) => d.tien ? short(n) : vi.format(n), day = (n: number) => d.tien ? money(n) : vi.format(n);
        return <tr key={d.ten}><th scope="row" title={d.goi}>{d.ten}</th>
          <td className="mot"><b className="num"><Bam so={so(d.a)} chu={`${a}: ${day(d.a)}`} onClick={d.a ? d.onA : undefined} /></b><small className="num">{pct(ti(d.a))}</small></td>
          <td className="thanh" aria-label={`${a} ${pct(ti(d.a))}, ${b} ${pct(ti(d.b))}`}><span aria-hidden="true"><i style={{ width: `${ti(d.a) ?? 0}%` }} /><i style={{ width: `${ti(d.b) ?? 0}%` }} /></span></td>
          <td className="hai"><b className="num"><Bam so={so(d.b)} chu={`${b}: ${day(d.b)}`} onClick={d.b ? d.onB : undefined} /></b><small className="num">{pct(ti(d.b))}</small></td>
          {khac && <td>{d.khac ? <><b className="num"><Bam so={so(d.khac)} chu={`Người bán khác: ${day(d.khac)}`} onClick={d.onKhac} /></b><small className="num">{pct(ti(d.khac))}</small></> : <span className="text-ink-4">–</span>}</td>}
          <td className="tong"><b className="num" title={day(d.tong)}>{so(d.tong)}</b></td></tr>;
      })}</tbody></table></The>
  );
}

/** Cùng đường, cùng tham số với tab "CSKH chốt" nên hai chỗ dùng chung một lần tải. */
export function useNewCskh(query: string | null) {
  const p = new URLSearchParams(query ?? ''); p.delete('team'); p.delete('stage');
  const { data } = useApi<MktCskhChot>(query === null ? null : `/api/reports/marketing/cskh?${p}`, { keep: true });
  return data && !data.limited && data.total ? data : null;
}
export function NewCskh({ d, onPick }: { d: MktCskhChot; onPick: (p: CellPick) => void }) {
  const t = d.total!, mo = (cell: 'chotSale' | 'chotCskh' | 'chotKhac') => () => onPick({ row: 'all', name: t.name, cell, values: { chot: t.orders, chotCskh: t.cskhOrders, chotSale: t.saleOrders, ...(t.otherOrders ? { chotKhac: t.otherOrders } : {}) } });
  const bam = { onA: mo('chotSale'), onB: mo('chotCskh'), onKhac: mo('chotKhac') };
  return <HaiBen id="new-cskh" ten="New và CSKH" a="New" b="CSKH" i={<>
    <p>Đơn có Marketer là nhân viên MKT, theo kỳ và bộ lọc đang chọn. New là Sale chốt.</p>
    {d.so && <p>Số: số điện thoại khác nhau trên đơn giao cho Sale hoặc CSKH. {vi.format(d.so.chung)} số có ở cả hai bên, tổng chỉ đếm một lần.</p>}
    <p>CSKH có {vi.format(d.cskhHuy.orders)} đơn hủy sau khi chốt ({shortMoney(d.cskhHuy.net)}). Trang CSKH không tính các đơn này.</p></>}
    dong={[
      ...(d.so ? [{ ten: 'Số', a: d.so.moi, b: d.so.cskh, tong: d.so.moi + d.so.cskh - d.so.chung }] : []),
      { ten: 'Đơn chốt', a: t.saleOrders, b: t.cskhOrders, khac: t.otherOrders, tong: t.orders, ...bam },
      { ten: 'Doanh thu', a: t.saleNet, b: t.cskhNet, khac: t.otherNet, tong: t.net, tien: true, ...bam },
    ]} />;
}

type Ben = { n: number; net: number };
export function TuMktTuUp({ mkt, self, soUrl, onMo }: { mkt: Ben; self: Ben; /** Máy chủ trả null khi tài khoản không được xem số chia của CSKH, lúc đó không có dòng Số. */ soUrl: string; onMo: () => void }) {
  const so = useApi<{ so: SoCskh | null }>(soUrl, { keep: true }).data?.so;
  const bam = { onA: onMo, onB: onMo };
  return <HaiBen id="cskh-origin" ten="Từ Marketing và Tự upsell" a="Từ Marketing" b="Tự upsell" i={<>
    <p>Đơn của CSKH theo kỳ và bộ lọc đang chọn. Từ Marketing: ô Marketer ghi nhân viên MKT; còn lại là Tự upsell.</p>
    {so && <p>Số: số điện thoại khác nhau trên đơn giao cho CSKH. {vi.format(so.chung)} số có ở cả hai bên, tổng chỉ đếm một lần.</p>}
    <p>Không tính đơn hủy. Trang Marketing có tính đơn hủy sau khi chốt nên có thể cao hơn.</p></>}
    dong={[
      ...(so ? [{ ten: 'Số', a: so.tuMkt, b: so.tuUp, tong: so.tong }] : []),
      { ten: 'Đơn chốt', a: mkt.n, b: self.n, tong: mkt.n + self.n, ...bam },
      { ten: 'Doanh thu', a: mkt.net, b: self.net, tong: mkt.net + self.net, tien: true, ...bam },
    ]} />;
}
