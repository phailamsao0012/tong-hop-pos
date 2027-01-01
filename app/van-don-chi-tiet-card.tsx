'use client';

// Bảng "Chi tiết theo người" ở trang Vận đơn, theo mẫu bảng của sếp (anh Vũ duyệt 28/12/2026). Tên cột theo luật Vận đơn, dòng nhỏ dưới tên
// là chữ trong bảng của sếp để dễ đối chiếu. Cách tính: lib/reports/van-don-chi-tiet.ts.
import { chuNguong, RETURN_RATE_RED } from '@/lib/shared/close-rate';
import { useState, useSyncExternalStore } from 'react';
import { ChevronDown, Table2, X } from 'lucide-react';
import { POS } from '@/lib/shared/report-model';
import { STATUS_NAMES } from '@/lib/pancake/order-status';
import { returnTone } from '@/lib/shared/return-tone';
import type { CtBoPhan, CtCot, CtDong, CtSo, CtTiLe } from '@/lib/reports/van-don-chi-tiet';
import type { CtBaoCao, CtDon } from '@/lib/reports/van-don-chi-tiet-report';
import { saveXlsx } from '@/app/save-xlsx';
import { ChartCard, EmptyState, ErrorBox, SegmentedControl, SkeletonTable, TableWrap, Th, money, pct, short, toast, vi } from './ui-kit';
import { useApi } from './use-api';
import { TOI_GIAN } from './tg/co';
import { BangSep } from './tg/bang-van-don';

type Kieu = 'don' | 'tien';
type Nhom = 'don' | 'tien' | 'len';
type Cot = { nhom: Nhom; cot: CtCot; kieu: Kieu; tiLe?: keyof CtSo['tiLe']; ten: string; /** Chữ trong bảng của sếp. */ sep: string };
const NHOM: { ma: Nhom; ten: string }[] = [{ ma: 'don', ten: 'Theo đơn' }, { ma: 'tien', ten: 'Theo giá trị' }, { ma: 'len', ten: 'Từ lên đơn tới chuyển đi' }];
const COT: Cot[] = [
  { nhom: 'don', cot: 'chuyenDi', kieu: 'don', ten: 'Đơn chuyển đi', sep: 'Tổng đơn xuất đi' },
  { nhom: 'don', cot: 'daNhan', kieu: 'don', tiLe: 'daNhan', ten: 'Đã nhận', sep: 'Đơn thành công' },
  { nhom: 'don', cot: 'dangGiao', kieu: 'don', tiLe: 'dangGiao', ten: 'Đang giao', sep: 'Đang xử lý + vận chuyển' },
  { nhom: 'don', cot: 'hoan', kieu: 'don', tiLe: 'hoan', ten: 'Hoàn', sep: 'Tỉ lệ hoàn' },
  { nhom: 'tien', cot: 'chuyenDi', kieu: 'tien', ten: 'Doanh số chuyển đi', sep: 'Tổng doanh số' },
  { nhom: 'tien', cot: 'daNhan', kieu: 'tien', tiLe: 'daNhan', ten: 'Giá trị đã nhận', sep: 'DT thành công' },
  { nhom: 'tien', cot: 'dangGiao', kieu: 'tien', tiLe: 'dangGiao', ten: 'Giá trị đang giao', sep: 'Đang giao hàng' },
  { nhom: 'tien', cot: 'hoan', kieu: 'tien', tiLe: 'hoan', ten: 'Giá trị hoàn', sep: 'DS hoàn' },
  { nhom: 'len', cot: 'daLen', kieu: 'don', ten: 'Đơn đã lên', sep: 'Tổng đơn chốt' },
  { nhom: 'len', cot: 'daLenDaChuyen', kieu: 'don', tiLe: 'daChuyen', ten: 'Đã chuyển đi', sep: 'Gồm cả đơn hoàn' },
  { nhom: 'len', cot: 'daLenTruHoan', kieu: 'don', tiLe: 'truHoan', ten: 'Đã chuyển đi, trừ hoàn', sep: 'Tổng đơn chuyển' },
  { nhom: 'len', cot: 'daLen', kieu: 'tien', ten: 'Giá trị đã lên', sep: 'Doanh số chốt' },
  { nhom: 'len', cot: 'daLenDaChuyen', kieu: 'tien', tiLe: 'daChuyen', ten: 'Giá trị đã chuyển', sep: 'Gồm cả đơn hoàn' },
  { nhom: 'len', cot: 'daLenTruHoan', kieu: 'tien', tiLe: 'truHoan', ten: 'Giá trị đã chuyển, trừ hoàn', sep: 'Tỉ lệ chuyển/chốt' },
];
const tongNguoi = (n: number) => n ? `Tổng ${vi.format(n)} người` : 'Tổng';
type Xem = 'gop' | 'don' | 'tien' | 'du';
/** Bảng gọn: mỗi ô là số đơn kèm phần trăm, dưới là giá trị kèm phần trăm. Đủ cột chỉ mở ở màn rộng để không phải kéo ngang. */
const XEM: { value: Xem; label: string }[] = [{ value: 'gop', label: 'Đơn và giá trị' }, { value: 'don', label: 'Chỉ số đơn' }, { value: 'tien', label: 'Chỉ giá trị' }, { value: 'du', label: 'Đủ cột' }];
const GON = COT.filter((c) => c.kieu === 'don');
const mauHoan = (t: CtTiLe, k: Kieu) => ({ red: 'text-bad', amber: 'text-warn', green: 'text-good', none: '' })[returnTone(t[k])];
type Bp = CtBoPhan | 'ngoai';
type Mo = { ten: string; cot: CtCot; bp: Bp; pos: string | null; /** Dự án chính, khi xem theo dự án. */ duan: string | null; nguoi: string | null };
type Che = 'pos' | 'duAn';
const CHE: { value: Che; label: string }[] = [{ value: 'pos', label: 'Theo POS' }, { value: 'duAn', label: 'Theo dự án chính' }];
const TenNguoi = ({ d }: { d: { ten: string; quang?: string } }) => <>{d.ten}{d.quang && <span className="block text-[12px] font-normal text-ink-3">Đơn lên {d.quang}</span>}</>;

const So = ({ s, c, onMo }: { s: CtSo; c: Cot; onMo: () => void }) => {
  const v = s[c.cot][c.kieu], t = c.tiLe ? s.tiLe[c.tiLe] : null;
  return (
    <button type="button" className="tap num text-right leading-tight hover:underline" title={c.kieu === 'tien' ? money(v) : undefined} disabled={!s[c.cot].don} onClick={onMo}>
      <span className="block font-semibold">{vi.format(Math.round(v))}</span>
      {t && <span className={`block text-[12px] ${c.cot === 'hoan' ? `font-semibold ${mauHoan(t, c.kieu)}` : 'text-ink-3'}`}>{pct(t[c.kieu])}</span>}
    </button>
  );
};

const OGon = ({ s, c, xem, onMo }: { s: CtSo; c: Cot; xem: Xem; onMo: () => void }) => {
  const o = s[c.cot], t = c.tiLe ? s.tiLe[c.tiLe] : null;
  const phan = (k: Kieu) => t && <span className={`ml-1.5 text-[12.5px] ${c.cot === 'hoan' ? `font-semibold ${mauHoan(t, k)}` : 'font-normal text-ink-3'}`}>{pct(t[k])}</span>;
  return (
    <button type="button" className="tap num whitespace-nowrap text-right leading-snug hover:underline" title={money(o.tien)} disabled={!o.don} onClick={onMo}>
      {xem !== 'tien' && <span className="block font-semibold">{vi.format(o.don)}{phan('don')}</span>}
      {xem !== 'don' && <span className={`block ${xem === 'tien' ? 'font-semibold' : 'text-[12.5px] font-normal text-ink-2'}`}>{o.tien ? short(o.tien) : 0}{phan('tien')}</span>}
    </button>
  );
};

function BangGon({ dong, tong, xem, onMo }: { dong: CtDong[]; tong: CtSo; xem: Xem; onMo: (c: CtCot, d: CtDong | null) => void }) {
  const hang = (ten: string, s: CtSo, d: CtDong | null) => <tr key={d?.ma ?? 'tong'} className={d ? '' : 'bg-surface-2'}><td className="font-semibold">{d ? <TenNguoi d={d} /> : ten}</td>
    {GON.map((c) => <td key={c.cot} className={`n ${c.cot === 'daLen' ? 'border-l border-line' : ''}`}><OGon s={s} c={c} xem={xem} onMo={() => onMo(c.cot, d)} /></td>)}</tr>;
  return (
    <TableWrap className="hidden lg:block"><table className="tbl compact">
      <thead>
        <tr><Th rowSpan={2}>Người lên đơn</Th><th colSpan={4} className="border-l border-line text-center text-ink">Đơn chuyển đi</th><th colSpan={3} className="border-l border-line text-center text-ink">Từ lên đơn tới chuyển đi</th></tr>
        <tr>{GON.map((c) => <Th key={c.cot} className={`n ${c.cot === 'chuyenDi' || c.cot === 'daLen' ? 'border-l border-line' : ''}`}><span className="block" title={TOI_GIAN ? `Bảng của sếp: ${c.sep}` : undefined}>{c.ten}</span>{!TOI_GIAN && <span className="block text-[11px] font-normal text-ink-3">{c.sep}</span>}</Th>)}</tr>
      </thead>
      <tbody>{dong.map((d) => hang(d.ten, d, d))}{hang(tongNguoi(dong.length), tong, null)}</tbody>
    </table></TableWrap>
  );
}

function Bang({ ten, dong, tong, cot, xem, onMo }: { ten: string; dong: CtDong[]; tong: CtSo; cot: Cot[]; xem: Xem; onMo: (c: CtCot, d: CtDong | null) => void }) {
  const [mo, setMo] = useState<string | null>(null);
  const tatCa: (CtDong | (CtSo & { ma: null; ten: string }))[] = [...dong, { ma: null, ten: tongNguoi(dong.length), ...tong }];
  return <>
    {TOI_GIAN && <BangSep ten={ten} dong={dong} tong={tong} onMo={onMo} />}
    {xem !== 'du' ? <div className={TOI_GIAN ? 'xl:hidden' : ''}><BangGon dong={dong} tong={tong} xem={xem} onMo={onMo} /></div> : <TableWrap className="hidden lg:block"><table className="tbl compact">
      <thead>
        <tr><Th rowSpan={2}>Người lên đơn</Th>{NHOM.map((n) => { const k = cot.filter((c) => c.nhom === n.ma).length; return k ? <th key={n.ma} colSpan={k} className="border-l border-line text-center text-ink">{n.ten}</th> : null; })}</tr>
        <tr>{cot.map((c) => <Th key={c.nhom + c.cot + c.kieu} className={`n ${dauNhom(cot, c) ? 'border-l border-line' : ''}`}><span className="block" title={TOI_GIAN ? `Bảng của sếp: ${c.sep}` : undefined}>{c.ten}</span>{!TOI_GIAN && <span className="block text-[11px] font-normal text-ink-3">{c.sep}</span>}</Th>)}</tr>
      </thead>
      <tbody>{tatCa.map((d) => <tr key={d.ma ?? 'tong'} className={d.ma === null ? 'bg-surface-2 font-semibold' : ''}><td className="font-semibold"><TenNguoi d={d} /></td>
        {cot.map((c) => <td key={c.nhom + c.cot + c.kieu} className={`n ${dauNhom(cot, c) ? 'border-l border-line' : ''}`}><So s={d} c={c} onMo={() => onMo(c.cot, d.ma === null ? null : d)} /></td>)}</tr>)}</tbody>
    </table></TableWrap>}
    <ul className="divide-y divide-line lg:hidden">{[tatCa[tatCa.length - 1], ...dong].map((d) => {
      const k = d.ma ?? 'tong', dang = mo === k;
      return <li key={k}>
        <button type="button" className="tap grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 py-2.5 text-left" aria-expanded={dang} onClick={() => setMo(dang ? null : k)}>
          <span className="min-w-0"><span className="block whitespace-normal text-[14px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]"><TenNguoi d={d} /></span><span className="num block text-[12.5px] text-ink-3">{vi.format(d.chuyenDi.don)} đơn chuyển đi</span></span>
          <span className="num text-right"><span className={`block text-[14px] font-semibold ${mauHoan(d.tiLe.hoan, 'don')}`}>Hoàn {pct(d.tiLe.hoan.don)}</span><span className="block text-[12.5px] text-ink-3">{short(d.chuyenDi.tien)}</span></span>
          <ChevronDown size={16} className={`text-ink-3 transition-transform ${dang ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {dang && <div className="grid grid-cols-2 gap-2 pb-3">{COT.filter((c) => c.kieu === 'don').map((c) => { const o = d[c.cot], t = c.tiLe ? d.tiLe[c.tiLe] : null; return (
          <button key={c.cot} type="button" disabled={!o.don} onClick={() => onMo(c.cot, d.ma === null ? null : d)} className="rounded-lg bg-surface-2 p-2.5 text-left">
            <span className="block text-[12.5px] text-ink-3">{c.cot === 'daLenDaChuyen' ? 'Trong đó đã chuyển đi' : c.cot === 'daLenTruHoan' ? 'Đã chuyển đi, trừ hoàn' : c.ten}</span>
            <b className={`num block text-[15px] ${c.cot === 'hoan' && t ? mauHoan(t, 'don') : 'text-ink'}`}>{vi.format(o.don)} đơn{t ? ` · ${pct(t.don)}` : ''}</b>
            <span className="num block text-[12.5px] text-ink-2">{money(o.tien)}{t ? ` · ${pct(t.tien)}` : ''}</span></button>); })}</div>}
      </li>;
    })}</ul>
  </>;
}
const dauNhom = (cot: Cot[], c: Cot) => cot.find((x) => x.nhom === c.nhom) === c;

function DanhSach({ url, mo, onClose }: { url: string; mo: Mo; onClose: () => void }) {
  const [offset, setOffset] = useState(0);
  const u = new URL(url, 'http://x');
  if (mo.pos) u.searchParams.set('posIds', mo.pos);
  for (const [k, v] of Object.entries({ cot: mo.cot, bp: mo.bp, duan: mo.duan, nguoi: mo.nguoi, offset: String(offset) })) if (v) u.searchParams.set(k, v);
  const { data, error, reload } = useApi<{ tong: number; don: CtDon[] }>(`${u.pathname}${u.search}`, { keep: false });
  const gio = (iso: string) => { const d = new Date(Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`) + 7 * 3600000).toISOString(); return `${d.slice(11, 16)} ${d.slice(8, 10)}/${d.slice(5, 7)}`; };
  return (
    <aside id="vd-ct-don" className="mt-4 rounded-xl border border-line p-3" aria-label={mo.ten}>
      <header className="mb-2 flex items-start justify-between gap-2"><h3 className="text-[14px] font-semibold text-ink">{mo.ten}{data ? ` · ${vi.format(data.tong)} đơn` : ''}</h3>
        <button type="button" className="tap flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Đóng danh sách" onClick={onClose}><X size={16} /></button></header>
      {error ? <ErrorBox error={error} onRetry={reload} /> : !data ? <SkeletonTable rows={5} /> : !data.don.length ? <EmptyState text="Không có đơn" /> : <>
        <TableWrap maxHeight="28rem" sticky><table className="tbl compact"><thead><tr><Th>Mã đơn</Th><Th>POS</Th><Th>Người lên đơn</Th><Th>{mo.cot.startsWith('daLen') ? 'Vào Chờ xác nhận' : 'Gửi hàng'}</Th><Th>Trạng thái</Th><Th className="n">Giá trị đơn</Th></tr></thead>
          <tbody>{data.don.map((d) => <tr key={d.id}><td className="num font-medium">{d.orderId}</td><td>{d.pos}</td><td>{d.nguoi}</td><td className="num">{gio(d.luc)}</td><td>{STATUS_NAMES[d.status] ?? 'Chưa rõ'}</td><td className="n">{money(d.tien)}</td></tr>)}</tbody></table></TableWrap>
        {data.tong > data.don.length && <div className="mt-2 flex items-center gap-2 text-[12.5px] text-ink-2">
          <button type="button" className="btn" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 50))}>Trước</button><span className="num">{vi.format(offset + 1)}–{vi.format(offset + data.don.length)} trên {vi.format(data.tong)}</span>
          <button type="button" className="btn" disabled={offset + data.don.length >= data.tong} onClick={() => setOffset(offset + 50)}>Tiếp</button></div>}
      </>}
    </aside>
  );
}

async function xuat(data: CtBaoCao, period: string, che: Che) {
  try {
    const XLSX = await import('xlsx'), wb = XLSX.utils.book_new(), t = (v: number | null) => v === null ? '' : Math.round(v * 100) / 100;
    const dau = [che === 'duAn' ? 'Dự án chính' : 'POS', 'Người lên đơn', ...COT.flatMap((c) => [c.ten, ...(c.tiLe ? [`% ${c.ten.toLowerCase()}`] : [])])], sep = ['', 'Tên trong bảng của sếp', ...COT.flatMap((c) => [c.sep, ...(c.tiLe ? [''] : [])])];
    const hang = (pos: string, ten: string, s: CtSo) => [pos, ten, ...COT.flatMap((c) => [s[c.cot][c.kieu], ...(c.tiLe ? [t(s.tiLe[c.tiLe][c.kieu])] : [])])];
    for (const k of data.khoi) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([dau, sep, ...(che === 'duAn' ? k.duAn : k.pos).flatMap((p) => [...p.nguoi.map((d) => hang(p.ten, d.quang ? `${d.ten} (đơn lên ${d.quang})` : d.ten, d)), hang(p.ten, 'Tổng', p.tong)]), hang('Mọi POS đang chọn', `Tổng ${k.ten}`, k.tong)]), k.ten);
    if (data.ngoai.nguoi.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([dau, sep, ...data.ngoai.nguoi.map((d) => hang('Mọi POS đang chọn', d.ten, d)), hang('Mọi POS đang chọn', 'Tổng', data.ngoai.tong)]), 'Không thuộc Sale, CSKH');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Kỳ', period], ['POS đang cộng', data.posTinh.join(', ')], ['Xếp theo', CHE.find((c) => c.value === che)!.label], ...GHI_CHU.map((g) => ['Cách tính', g])]), 'Cách tính');
    saveXlsx(XLSX, wb, `van-don-chi-tiet-${data.ky.start}-${data.ky.end}.xlsx`, { ten: 'Vận đơn chi tiết', loc: `POS: ${data.posTinh.length >= POS.length ? 'tất cả' : data.posTinh.join(', ')}` });
  } catch { toast('Không xuất được file Excel.', { kind: 'error' }); }
}
const GHI_CHU = [
  'Chuyển đi, đã nhận, đang giao, hoàn: đơn giao cho đơn vị vận chuyển lần đầu trong kỳ, xét trạng thái hiện tại. Phần trăm chia cho đơn chuyển đi.',
  'Đã lên: đơn vào Chờ xác nhận trong kỳ, kể cả đơn hủy sau đó. Đã chuyển đi là phần đã gửi trong chính các đơn này, nên khác cột Đơn chuyển đi và không vượt 100%.',
  'Đã chuyển đi, trừ hoàn: các đơn đã lên trong kỳ và đã gửi, bỏ đơn hoàn. Đây là cách đếm “đơn chuyển” trong bảng của sếp.',
  'Theo dự án chính: mỗi người hiện một lần dưới dự án ghi ở Cài đặt, Team & tài khoản, bảng Đổi bộ phận, dự án. Chưa ghi thì lấy POS đang chọn mà người đó có nhiều đơn nhất.',
  'Giá trị là tiền hàng sau giảm giá, chưa gồm phí vận chuyển.',
];

const RONG = '(min-width: 1900px)';
const nghe = (f: () => void) => { const m = window.matchMedia(RONG); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };

export function VanDonChiTietCard({ url, period }: { url: string; period: string }) {
  const { data, loading, error, reload } = useApi<CtBaoCao>(url, { keep: true });
  const rong = useSyncExternalStore(nghe, () => window.matchMedia(RONG).matches, () => false), [chon, setChon] = useState<Xem | null>(null);
  const kieuXem: Xem = TOI_GIAN ? (chon === 'du' ? 'gop' : chon ?? 'gop') : chon === 'du' && !rong ? 'gop' : chon ?? (rong ? 'du' : 'gop');
  const [an, setAn] = useState<Nhom[]>([]), [gop, setGop] = useState(TOI_GIAN), [che, setChe] = useState<Che>('pos'), [moNgoai, setMoNgoai] = useState(false), [mo, setMo] = useState<{ url: string; v: Mo } | null>(null);
  const cot = COT.filter((c) => !an.includes(c.nhom)), dangMo = mo?.url === url ? mo.v : null;
  const xem = (v: Mo) => { setMo({ url, v }); window.setTimeout(() => document.getElementById('vd-ct-don')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 80); };
  const tenCot = (c: CtCot) => c === 'daLenDaChuyen' ? 'Đơn đã lên và đã chuyển đi' : c === 'daLenTruHoan' ? 'Đơn đã lên và đã chuyển đi, trừ hoàn' : COT.find((x) => x.cot === c && x.kieu === 'don')!.ten;
  const bang = (k: { ma: Bp; ten: string }, dong: CtDong[], tong: CtSo, pos: { ma: string; ten: string } | null, theoDuAn = false) => {
    const loc = { pos: theoDuAn ? null : pos?.ma ?? null, duan: theoDuAn ? pos?.ma ?? null : null };
    const o = dangMo && dangMo.bp === k.ma && dangMo.pos === loc.pos && dangMo.duan === loc.duan ? dangMo : null;
    return <div key={pos?.ma ?? 'gop'} className="mt-3">
      {pos && <h4 className={`mb-1.5 text-[13px] font-semibold text-ink-2 ${TOI_GIAN ? 'xl:hidden' : ''}`}>{pos.ten}</h4>}
      <Bang ten={pos ? `${k.ten}, ${pos.ten}` : k.ten} dong={dong} tong={tong} cot={cot} xem={kieuXem} onMo={(c, d) => xem({ ten: `${tenCot(c)} · ${d ? d.ten : `mọi người ${k.ma === 'ngoai' ? 'không thuộc Sale, CSKH' : k.ten}`}${pos ? ` · ${pos.ten}` : ''}`, cot: c, bp: k.ma, ...loc, nguoi: d?.ma ?? null })} />
      {o && <DanhSach key={JSON.stringify(o)} url={url} mo={o} onClose={() => setMo(null)} />}
    </div>;
  };
  return (
    <ChartCard id="vd-chi-tiet" icon={Table2} title={TOI_GIAN ? 'Người lên đơn' : 'Chi tiết theo người'} loading={loading && !data} info={GHI_CHU.join(' ')}
      action={data?.khoi.length ? <span className="flex flex-wrap items-center justify-end gap-2">{TOI_GIAN && <SegmentedControl<'gop' | Che> size="sm" ariaLabel="Xếp người theo" options={[{ value: 'gop', label: 'Gộp' }, { value: 'pos', label: 'Từng cửa hàng' }, { value: 'duAn', label: 'Dự án chính' }]} value={che === 'pos' && gop ? 'gop' : che} onChange={(v) => { setGop(v === 'gop'); setChe(v === 'gop' ? 'pos' : v); setMo(null); }} />}<button type="button" className="btn" onClick={() => void xuat(data, period, che)}>{TOI_GIAN ? 'Excel' : 'Xuất Excel'}</button></span> : undefined}>
      {error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data ? null : !data.khoi.length && !data.ngoai.nguoi.length ? <EmptyState text="Chưa có đơn trong kỳ" /> : <>
        <p hidden={TOI_GIAN} className="text-[12.5px] text-ink-2">{period}, POS đang chọn. Chuyển đi, đã nhận, hoàn tính theo {data.theoNgayGui ? 'ngày gửi hàng' : 'ngày vào Chờ xác nhận'}; đã lên tính theo ngày vào Chờ xác nhận, kể cả đơn hủy sau đó. Hoàn từ {chuNguong(RETURN_RATE_RED)}% tô đỏ. Bấm một số để xem danh sách đơn.</p>
        <div className={`mt-3 flex flex-wrap items-center gap-2 ${TOI_GIAN ? 'xl:hidden' : ''}`}>
          <SegmentedControl className="max-lg:hidden" ariaLabel="Số hiện trong bảng" options={rong && !TOI_GIAN ? XEM : XEM.slice(0, 3)} value={kieuXem} onChange={setChon} />
          <span className={kieuXem === 'du' ? 'flex gap-2' : 'hidden'}>{NHOM.map((n) => { const hien = !an.includes(n.ma); return <button key={n.ma} type="button" className={`btn ${hien ? 'border-primary text-primary' : ''}`} aria-pressed={hien} disabled={hien && an.length === NHOM.length - 1} onClick={() => setAn(hien ? [...an, n.ma] : an.filter((x) => x !== n.ma))}>{hien ? 'Ẩn' : 'Hiện'}: {n.ten}</button>; })}</span>
          {!TOI_GIAN && <SegmentedControl ariaLabel="Xếp người theo" options={CHE} value={che} onChange={(v) => { setChe(v); setMo(null); }} />}
          {!TOI_GIAN && che === 'pos' && <button type="button" className="btn" aria-pressed={gop} onClick={() => { setGop(!gop); setMo(null); }}>{gop ? 'Tách từng POS' : 'Gộp các POS'}</button>}
        </div>
        <p hidden={TOI_GIAN} className="mt-2 text-[12.5px] text-ink-2">{che === 'duAn'
          ? <><b className="font-semibold text-ink">Đang cộng {data.posTinh.join(', ')}.</b> Mỗi người hiện một lần dưới dự án chính, cộng đơn ở các POS này, nên số một người có thể khác khi xem Theo POS.</>
          : 'Theo POS: đơn ở POS nào nằm ở POS đó, một người có thể hiện ở nhiều POS.'}</p>
        {data.khoi.map((k) => <section key={k.ma} className={TOI_GIAN ? 'mt-4' : 'mt-5'} aria-label={`Bộ phận ${k.ten}`}>
          <h3 className={`text-[15px] font-semibold text-ink ${TOI_GIAN ? 'xl:hidden' : ''}`}>{!TOI_GIAN && 'Bộ phận '}{k.ten} <span hidden={TOI_GIAN}  className="num text-[12.5px] font-normal text-ink-3">{vi.format(k.tong.chuyenDi.don)} đơn chuyển đi, hoàn {pct(k.tong.tiLe.hoan.don)}, đã nhận {pct(k.tong.tiLe.daNhan.don)}</span></h3>
          {che === 'duAn' ? k.duAn.map((p) => bang(k, p.nguoi, p.tong, p, true)) : gop ? bang(k, k.nguoi, k.tong, null) : k.pos.map((p) => bang(k, p.nguoi, p.tong, p))}
        </section>)}
        {data.ngoai.nguoi.length > 0 && <section className="mt-5" aria-label="Không thuộc Sale, CSKH">
          <button type="button" className="tap flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-left" aria-expanded={moNgoai} onClick={() => { setMoNgoai(!moNgoai); setMo(null); }}>
            <b className="text-[14px] text-ink">Không thuộc Sale, CSKH</b>
            <span className="num text-[12.5px] text-ink-2">{vi.format(data.ngoai.chuyenDi)} đơn chuyển đi, {vi.format(data.ngoai.daLen)} đơn đã lên{TOI_GIAN ? '' : '. Không cộng vào bộ phận nào.'}</span>
            <ChevronDown size={16} className={`ml-auto text-ink-3 transition-transform ${moNgoai ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {moNgoai && bang({ ma: 'ngoai', ten: 'Không thuộc Sale, CSKH' }, data.ngoai.nguoi, data.ngoai.tong, null)}
        </section>}
        {data.guiUocTinh > 0 && <p className="mt-1 text-[12.5px] text-warn">{vi.format(data.guiUocTinh)} {TOI_GIAN ? 'đơn có ngày gửi ước tính' : 'đơn trong các tháng của kỳ thiếu giờ gửi trên Pancake, ngày gửi là ước tính.'}</p>}
      </>}
    </ChartCard>
  );
}
