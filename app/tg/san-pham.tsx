'use client';

// Trang Sản phẩm theo Bản A: tiền hàng theo nhóm, bốn ô số, xu hướng, bảng mọi sản phẩm, bán chạy. Cùng dữ liệu với trang cũ.
import type { ReactNode } from 'react';
import { Banknote, Package, RotateCcw, ShoppingBag, Tag } from 'lucide-react';
import { returnRateClass } from '@/lib/shared/close-rate';
import type { ProductsReport } from '@/lib/reports/products-report';
import { DeltaPill, SortTh, TableWrap, Th, delta, pct, short, shortMoney, vi, type useSort } from '../ui-kit';
import { SpOfName } from '../sp-badge';
import { ChiaPhan, DsThanh, ONho, The, TheLon } from './manh';

export type CotSp = 'revenue' | 'qty' | 'orders' | 'returnRate' | 'growth';
type Hang = ProductsReport['rows'][number] & { growth: number | null };

export function TrangSanPham({ r, rows, sort, group, onGroup, spark, cmp }: {
  r: ProductsReport; rows: Hang[]; sort: ReturnType<typeof useSort<CotSp>>; group: string | null; onGroup: (g: string | null) => void; spark: (ten: string) => ReactNode; cmp: string;
}) {
  // Kỳ một ngày thì không có chuỗi ngày: chỗ đó để Bán chạy, bảng rộng hết hàng dưới.
  const motNgay = r.series.every((s) => s.points.length < 2);
  const banChay = <The ten="Bán chạy" lop={motNgay ? 'tg-viec tg-gon ten-dai' : ''} i={`Tiền hàng, ${cmp.toLowerCase()} trong khung rê chuột.`}>
          {r.rows.length ? <DsThanh ds={r.rows.slice(0, motNgay ? 5 : 7).map((x) => ({ key: x.name, ten: x.name, so: short(x.revenue), ti: x.revenue / (r.rows[0]?.revenue || 1) * 100,
            goi: <><b>{x.name}</b><span className="r"><span>{cmp}</span><span className="num">{shortMoney(x.prevRevenue)}</span></span><DeltaPill variant="plain" value={x.prevRevenue ? delta(x.revenue, x.prevRevenue) : null} /></> }))} /> : <p className="tg-trong">Chưa có số.</p>}
        </The>;
  const tong = r.total.revenue;
  return (
    <div className="tg-luoi">
      <div className="tg-hang1">
        <TheLon icon={Banknote} ten="Tiền hàng" so={short(tong)} d={delta(tong, r.total.prevRevenue)} i={<><p>{r.definitions.revenue}</p><p>{r.definitions.group} Bấm một nhóm để lọc bảng.</p></>}>
          <ChiaPhan ds={r.groups.map((g) => ({ ten: g.label, so: short(g.revenue), ti: tong ? g.revenue / tong * 100 : 0, onClick: () => onGroup(group === g.label ? null : g.label),
            goi: <><b>{g.label}</b><span className="r"><span>{cmp}</span><span className="num">{shortMoney(g.prevRevenue)}</span></span><DeltaPill variant="plain" value={g.prevRevenue ? delta(g.revenue, g.prevRevenue) : null} /></> }))} />
        </TheLon>
        <ONho icon={ShoppingBag} ten="Số lượng" so={vi.format(r.total.qty)} goi={`Số lượng bán. ${r.definitions.scope}`} />
        <ONho icon={Package} ten="Sản phẩm" so={vi.format(r.total.products)} goi="Số sản phẩm có bán trong kỳ" />
        <ONho icon={RotateCcw} ten="Tỷ lệ hoàn" so={pct(r.total.returnRate)} lop={returnRateClass(r.total.returnRate)} phanTram={r.total.returnRate} goi={r.definitions.returned} />
        <ONho icon={Tag} ten="Hàng hoàn" so={vi.format(r.total.returnedQty)} goi="Số lượng sản phẩm hoàn" />
        {motNgay ? banChay : <The ten="Theo ngày" lop="tg-viec tg-gon" i="Tiền hàng từng ngày của 8 sản phẩm cao nhất.">
          <ul className="tg-xu-sp">{r.series.map((s) => <li key={s.name}><span title={s.name}>{s.name}</span>{spark(s.name)}</li>)}</ul>
        </The>}
      </div>
      <div className={`tg-hang2 ${motNgay ? 'mot' : 'hai'}`}>
        <The ten={group ?? 'Mọi sản phẩm'} i={r.definitions.scope} phai={group ? <button type="button" className="tg-vien-nho" onClick={() => onGroup(null)}>Bỏ lọc</button> : undefined}>
          {rows.length ? <TableWrap minWidth={0} maxHeight="430px" className="tg-bang rong"><table className="tbl">
            <thead><tr><Th className="text-left">{''}</Th><SortTh k="revenue" label="Tiền hàng" sort={sort} /><SortTh k="growth" label="So trước" sort={sort} /><SortTh k="qty" label="Số lượng" sort={sort} /><SortTh k="orders" label="Đơn" sort={sort} /><SortTh k="returnRate" label="Hoàn" full="Tỷ lệ hoàn (SL)" sort={sort} /></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.name}>
                <td title={`${x.name} · ${x.group}`}><span className="flex min-w-0 items-center gap-1.5"><SpOfName name={x.name} /><span className="truncate font-medium">{x.name}</span></span></td>
                <td className="n" title={`${pct(tong ? x.revenue / tong * 100 : null, 1)} tiền hàng`}><b>{short(x.revenue)}</b></td>
                <td className="n" title={`${cmp}: ${shortMoney(x.prevRevenue)}`}>{x.prevRevenue ? <DeltaPill variant="plain" value={x.growth} /> : 'mới'}</td>
                <td className="n">{vi.format(x.qty)}</td><td className="n">{vi.format(x.orders)}</td>
                <td className={`n ${returnRateClass(x.returnRate)}`} title={`${vi.format(x.returnedQty)} sản phẩm hoàn`}>{pct(x.returnRate)}</td>
              </tr>))}</tbody>
          </table></TableWrap> : <p className="tg-trong">Không có sản phẩm.</p>}
        </The>
        {!motNgay && banChay}
      </div>
    </div>
  );
}
