'use client';

// Bảng Vận đơn đủ 19 cột số như bảng sếp đang theo dõi (anh Vũ 30/12/2026: "nội dung phải đầy đủ như ảnh"). Hiện sẵn cả đơn lẫn tiền, không giấu
// sau nút. Chỉ bày số của /api/reports/van-don/chi-tiet, không tính lại; tên cột trong bảng của sếp nằm ở chữ nổi của tiêu đề.
import type { CtCot, CtDong, CtSo, CtTiLe } from '@/lib/reports/van-don-chi-tiet';
import { returnTone } from '@/lib/shared/return-tone';
import { Th, money, pct, useSort, vi } from '../ui-kit';
import { tenGon } from './manh';

type Kieu = 'don' | 'tien';
type CotSep = { cot: CtCot; kieu: Kieu; /** Có thì là cột phần trăm. */ tiLe?: keyof CtSo['tiLe']; ten: string; sep: string; dau?: boolean };
const nhom = (kieu: Kieu, dau: string, sep: [string, string, string, string]): CotSep[] => [
  { cot: 'chuyenDi', kieu, ten: dau, sep: sep[0], dau: true },
  { cot: 'daNhan', kieu, ten: 'Đã nhận', sep: sep[1] }, { cot: 'daNhan', kieu, tiLe: 'daNhan', ten: '% nhận', sep: '% thành công' },
  { cot: 'dangGiao', kieu, ten: 'Đang giao', sep: sep[2] }, { cot: 'dangGiao', kieu, tiLe: 'dangGiao', ten: '% giao', sep: '% đang xử lý và vận chuyển' },
  { cot: 'hoan', kieu, ten: 'Hoàn', sep: sep[3] }, { cot: 'hoan', kieu, tiLe: 'hoan', ten: '% hoàn', sep: 'Tỉ lệ hoàn' },
];
export const COT_SEP: CotSep[] = [
  ...nhom('don', 'Chuyển đi', ['Tổng đơn xuất đi', 'Đơn thành công', 'Đơn đang giao', 'Hoàn']),
  ...nhom('tien', 'Chuyển đi', ['Tổng doanh số', 'Doanh thu thành công', 'Đang giao hàng', 'Doanh số hoàn']),
  { cot: 'daLen', kieu: 'don', ten: 'Đơn', sep: 'Tổng đơn chốt', dau: true },
  { cot: 'daLen', kieu: 'tien', ten: 'Giá trị', sep: 'Doanh số chốt' },
  { cot: 'daLenTruHoan', kieu: 'don', ten: 'Đã chuyển', sep: 'Tổng đơn chuyển (trừ hoàn)' },
  { cot: 'daLenTruHoan', kieu: 'don', tiLe: 'truHoan', ten: '% đơn', sep: 'Tỉ lệ chuyển hàng/chốt theo đơn' },
  { cot: 'daLenTruHoan', kieu: 'tien', tiLe: 'truHoan', ten: '% tiền', sep: 'Tỉ lệ chuyển hàng/chốt theo doanh số' },
];
const khoa = (c: CotSep) => `${c.cot}-${c.kieu}${c.tiLe ? '-ti' : ''}`;
const mauHoan = (t: CtTiLe, k: Kieu) => ({ red: 'text-bad', amber: 'text-warn', green: '', none: '' })[returnTone(t[k])];
const trieu = (n: number) => vi.format(Math.round(n / 1e5) / 10);
const giaTri = (s: CtSo, c: CotSep) => c.tiLe ? s.tiLe[c.tiLe][c.kieu] : s[c.cot][c.kieu];

export function BangSep({ ten, dong, tong, onMo }: { ten: string; dong: CtDong[]; tong: CtSo; onMo: (c: CtCot, d: CtDong | null) => void }) {
  const sort = useSort<string>('chuyenDi-don');
  const lay = (d: CtDong, k: string) => giaTri(d, COT_SEP.find((c) => khoa(c) === k)!);
  const o = (s: CtSo, c: CotSep, d: CtDong | null) => {
    const v = giaTri(s, c), lop = `n ${c.dau ? 'dau' : ''} ${c.tiLe ? 'ti' : ''}`;
    if (c.tiLe) return <td key={khoa(c)} className={`${lop} ${c.cot === 'hoan' ? mauHoan(s.tiLe.hoan, c.kieu) : ''}`}>{pct(v)}</td>;
    // Đơn đã lên và đã gửi, kể cả đơn hoàn: bảng của sếp không có cột này nên để ở chữ nổi.
    const goi = c.cot === 'daLenTruHoan' ? `Trừ hoàn: ${money(s.daLenTruHoan.tien)}. Kể cả đơn hoàn: ${vi.format(s.daLenDaChuyen.don)} đơn (${pct(s.tiLe.daChuyen.don)}), ${money(s.daLenDaChuyen.tien)} (${pct(s.tiLe.daChuyen.tien)})` : money(s[c.cot].tien);
    return <td key={khoa(c)} className={lop}><button type="button" title={goi} disabled={!s[c.cot].don} onClick={() => onMo(c.cot, d)}>{c.kieu === 'tien' ? trieu(v ?? 0) : vi.format(v ?? 0)}</button></td>;
  };
  return (
    <div className="tg-sep"><table className="tbl" aria-label={`Vận đơn ${ten}`}>
      <colgroup><col className="ten" />{COT_SEP.map((c) => <col key={khoa(c)} className={c.tiLe ? 'ti' : ''} />)}</colgroup>
      <thead>
        <tr className="nhom"><Th rowSpan={2}>{ten}</Th><th colSpan={7} className="dau">Theo đơn</th><th colSpan={7} className="dau">Theo tiền (triệu)</th><th colSpan={5} className="dau">Đã lên đơn</th></tr>
        <tr>{COT_SEP.map((c) => { const k = khoa(c), on = sort.key === k; return <th key={k} className={`n ${c.dau ? 'dau' : ''} ${c.tiLe ? 'ti' : ''}`} aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : undefined}><button type="button" title={`Bảng của sếp: ${c.sep}. Bấm để sắp xếp`} onClick={() => sort.toggle(k)}>{c.ten}</button></th>; })}</tr>
      </thead>
      <tbody>{sort.apply(dong, lay).map((d) => <tr key={d.ma}><td title={d.quang ? `${d.ten}, đơn lên ${d.quang}` : d.ten}>{tenGon(d.ten)}{d.quang && <small> {d.quang}</small>}</td>{COT_SEP.map((c) => o(d, c, d))}</tr>)}</tbody>
      <tfoot><tr><td>{dong.length ? `Tổng ${vi.format(dong.length)} người` : 'Tổng'}</td>{COT_SEP.map((c) => o(tong, c, null))}</tr></tfoot>
    </table></div>
  );
}
