'use client';
// Bấm ô ở Xếp hạng marketer (anh Vũ duyệt 11/12/2026 15h25 "ok popup đơn chốt"): khung giữa màn liệt kê từng đơn / từng số của ô đó.
// Rê chuột vẫn ra khung nhỏ như cũ. Tải khi bấm (/api/reports/marketing/don), cùng kỳ, mốc, POS, bộ lọc của trang. Dòng cộng cuối khớp số đã bấm.
import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileDown, ListOrdered, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorBox, SkeletonTable, money, shortMoney, vi } from './ui-kit';
import { SpOfName } from './sp-badge';
import { saveXlsx } from '@/app/save-xlsx';
import type { CellOrder, CellPhone, CellResult, DonCell } from '@/lib/reports/mkt-cell-orders';

export const CELL_LABEL: Record<DonCell, string> = {
  ve: 'Số về', chua: 'Chưa chốt', new: 'Đơn New', xnKho: 'Đã XN kho', dt: 'DT chốt', dtNhan: 'DT New đã nhận', cskh: 'DT CSKH', di: 'Đơn đi', huy: 'Hủy', hoan: 'Hoàn', nhan: 'Đã nhận',
  chot: 'Đơn MKT đã chốt', chotCskh: 'CSKH chốt', chotSale: 'Sale chốt', chotKhac: 'Người bán khác',
};
const MONEY: DonCell[] = ['dt', 'dtNhan', 'cskh', 'huy', 'hoan'];
const TABS: DonCell[] = ['new', 'xnKho', 've', 'chua', 'dt', 'dtNhan', 'cskh', 'di', 'huy', 'hoan', 'nhan', 'chot', 'chotCskh', 'chotSale', 'chotKhac'];
/** Số của dòng trên bảng cho từng ô (để ghi trên thẻ). */
export type CellValues = Partial<Record<DonCell, number>>;
export type CellPick = { row: string; name: string; cell: DonCell; values: CellValues;
  /** Khối "Đơn MKT do CSKH chốt": chỉ đơn có sản phẩm này. */ sp?: string;
  /** Ô có phạm vi riêng (% chi phí / DT New đã nhận): tham số, mốc và người của chính ô đó, thay cho bộ lọc của bảng. */ rieng?: { query: string; nguoi: string[]; nhan: string } };

const hm = (iso: string | null) => (iso ? new Date(Date.parse(iso.endsWith('Z') ? iso : `${iso}Z`) + 7 * 3600000).toISOString().slice(11, 16) : '—');
const dmHm = (iso: string | null) => {
  if (!iso) return '—';
  const v = new Date(Date.parse(iso.endsWith('Z') ? iso : `${iso}Z`) + 7 * 3600000).toISOString();
  return `${v.slice(8, 10)}/${v.slice(5, 7)} ${v.slice(11, 16)}`;
};
const valText = (cell: DonCell, n: number | undefined) => (n === undefined ? '' : MONEY.includes(cell) ? shortMoney(n) : vi.format(n));

type OrderKey = 'closedAt' | 'orderId' | 'pos' | 'customer' | 'seller' | 'assignedAt' | 'status' | 'net';
type PhoneKey = 'firstAt' | 'phone' | 'seller' | 'orders' | 'closed';

export function MktCellDialog({ pick, query, stage, stageLabel, scopeLabel, onClose, onPick }: {
  pick: CellPick | null; query: string; stage: string; stageLabel: string; scopeLabel: string; onClose: () => void; onPick: (cell: DonCell) => void;
}) {
  const [q, setQ] = useState('');
  const url = pick ? `/api/reports/marketing/don?${(() => { const p = new URLSearchParams(pick.rieng?.query ?? query); p.set('cell', pick.cell); p.set('row', pick.row); p.set('cellStage', pick.rieng ? 'confirmed' : stage); if (pick.rieng?.nguoi.length) p.set('nguoi', pick.rieng.nguoi.join(',')); if (pick.sp) p.set('sp', pick.sp); return p; })()}` : null;
  // Kết quả và cách sắp gắn với đường dẫn: đổi ô / đổi dòng thì tự về trạng thái đang tải, không cần đặt lại trong effect.
  const [res, setRes] = useState<{ url: string; data?: CellResult; error?: string }>({ url: '' });
  const [sortState, setSortState] = useState<{ url: string | null; k: string; asc: boolean }>({ url: null, k: '', asc: true });
  const data = res.url === url ? res.data ?? null : null, error = res.url === url ? res.error ?? '' : '';
  const sort = useMemo(() => (sortState.url === url ? sortState : { k: '', asc: true }), [sortState, url]);
  const setSort = (v: { k: string; asc: boolean }) => setSortState({ ...v, url });
  useEffect(() => {
    if (!url) return;
    const ac = new AbortController();
    void fetch(url, { cache: 'no-store', signal: ac.signal }).then(async (r) => {
      const body = await r.json() as CellResult & { error?: string };
      if (!r.ok) throw new Error(body.error || 'Không tải được danh sách.');
      setRes({ url, data: body });
    }).catch((e: Error) => { if (!ac.signal.aborted) setRes({ url, error: e.message }); });
    return () => ac.abort();
  }, [url]);

  const needle = q.trim().toLowerCase();
  const orders = useMemo(() => {
    const list = (data?.orders ?? []).filter((o) => !needle || [o.orderId, o.customer, o.phone, o.province ?? '', o.seller ?? '', o.pos, o.status, ...o.items.map((i) => i.name)].join(' ').toLowerCase().includes(needle));
    if (!sort.k) return list;
    const k = sort.k as OrderKey, d = sort.asc ? 1 : -1;
    return [...list].sort((a, b) => (k === 'net' ? a.net - b.net : String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'vi')) * d);
  }, [data, needle, sort]);
  const phones = useMemo(() => {
    const list = (data?.phones ?? []).filter((p) => !needle || [p.phone, p.customer, p.seller ?? ''].join(' ').toLowerCase().includes(needle));
    if (!sort.k) return list;
    const k = sort.k as PhoneKey, d = sort.asc ? 1 : -1;
    return [...list].sort((a, b) => (k === 'orders' ? a.orders - b.orders : k === 'closed' ? Number(a.closed) - Number(b.closed) : String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'vi')) * d);
  }, [data, needle, sort]);

  if (!pick) return null;
  const cell = pick.cell, isMoney = MONEY.includes(cell);
  const H = ({ k, label, right }: { k: string; label: string; right?: boolean }) => (
    <th className={right ? 'n' : ''}><button type="button" className="tap font-semibold hover:text-primary" onClick={() => setSort({ k, asc: sort.k === k ? !sort.asc : true })}>{label}{sort.k === k ? (sort.asc ? ' ↑' : ' ↓') : ''}</button></th>
  );
  const exportXlsx = async () => {
    if (!data) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const rows = data.kind === 'phones'
      ? [['Số về lúc', 'SĐT', 'Khách', 'Chia cho', 'Số đơn', 'Đã chốt'], ...phones.map((p) => [dmHm(p.firstAt), p.phone, p.customer, p.seller ?? '', p.orders, p.closed ? 'Đã chốt' : 'Chưa chốt'])]
      : [['Giờ chốt', 'Mã đơn', 'POS', 'Khách', 'SĐT', 'Tỉnh', 'Sản phẩm', cell.startsWith('chot') ? 'Người chốt' : 'Sale chốt', 'Số về lúc', 'Trạng thái', 'Tiền'],
        ...orders.map((o) => [dmHm(o.closedAt), o.orderId, o.pos, o.customer, o.phone, o.province ?? '', o.items.map((i) => `${i.name} ×${i.qty}`).join('; '), o.seller ?? '', dmHm(o.assignedAt), o.status, o.net])];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), CELL_LABEL[cell].slice(0, 30));
    saveXlsx(XLSX, wb, `mkt-${cell}-${pick.name.replace(/[^\p{L}\d]+/gu, '-').slice(0, 40)}.xlsx`, { ten: `${CELL_LABEL[cell]} · ${pick.name}`, loc: scopeLabel });
  };
  const tiles = data?.kind === 'orders'
    ? [['Đơn', vi.format(data.count)], ['Tiền', shortMoney(data.money)], ['TB đơn', data.count ? shortMoney(data.money / data.count) : '—'], ['Đã gửi đi', vi.format(data.sent)], ['Hủy / hoàn', vi.format(data.bad)]]
    : data ? [['Số', vi.format(data.count)], ['Đã chốt', vi.format(data.phones.filter((p) => p.closed).length)], ['Chưa chốt', vi.format(data.phones.filter((p) => !p.closed).length)]] : [];
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[85vh] w-full max-w-[min(1100px,calc(100%-2rem))] flex-col gap-3 p-0 sm:max-w-[min(1100px,calc(100%-2rem))] max-sm:h-[96dvh] max-sm:max-h-[96dvh] max-sm:max-w-[calc(100%-1rem)]">
        <div className="border-b border-line px-4 pt-4 pb-3 pr-12">
          <DialogTitle className="flex items-center gap-2 text-base"><ListOrdered size={16} className="shrink-0 text-primary" />{CELL_LABEL[cell]} · {pick.name}</DialogTitle>
          <DialogDescription className="mt-0.5 text-xs">{scopeLabel} · mốc {pick.rieng ? pick.rieng.nhan : cell.startsWith('chot') ? 'Đã chốt' : stageLabel} · bấm từ ô {valText(cell, pick.values[cell])}{pick.sp ? ' · tiền là của cả đơn' : ''}</DialogDescription>
          <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Chuyển ô">
            {TABS.filter((t) => pick.values[t] !== undefined).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={t === cell} onClick={() => onPick(t)}
                className={`tap rounded-full border px-3 py-1 text-xs font-semibold ${t === cell ? 'border-primary bg-primary text-white' : 'border-line text-ink-2 hover:bg-surface-2'}`}>
                {CELL_LABEL[t]} {valText(t, pick.values[t])}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          {error ? <ErrorBox error={error} /> : !data ? <SkeletonTable rows={6} cols={8} /> : <>
            <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {tiles.map(([l, v]) => <div key={l} className="rounded-lg bg-surface-2 px-3 py-2"><div className="text-[11px] text-ink-3">{l}</div><div className={`num text-lg font-semibold ${l === 'Hủy / hoàn' && v !== '0' ? 'text-bad' : 'text-ink'}`}>{v}</div></div>)}
            </div>
            {data.truncated && <p className="mb-2 rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">Ô này có {vi.format(data.count)} {data.kind === 'phones' ? 'số' : 'đơn'}, chỉ hiện {vi.format(data.limit)} dòng đầu. Dòng cộng vẫn tính đủ. Thu hẹp kỳ hoặc POS để xem hết.</p>}
            <div className="overflow-x-auto">
              {data.kind === 'phones' ? <PhoneTable rows={phones} H={H} total={data.count} cell={cell} /> : <OrderTable rows={orders} H={H} count={data.count} sum={data.money} isMoney={isMoney} cell={cell} />}
            </div>
          </>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
          <span className="text-xs text-ink-3">Bấm mã đơn: mở đơn trên Pancake. Bấm tiêu đề cột để xếp. SĐT che giữa.</span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search size={13} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-ink-3" /><Input aria-label="Tìm trong danh sách" className="h-8 w-52 pl-7 text-xs" placeholder="Tìm trong danh sách" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Button size="sm" variant="outline" onClick={() => void exportXlsx()} disabled={!data}><FileDown size={14} />Tải Excel</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type HProps = { k: string; label: string; right?: boolean };
function OrderTable({ rows, H, count, sum, isMoney, cell }: { rows: CellOrder[]; H: (p: HProps) => React.ReactNode; count: number; sum: number; isMoney: boolean; cell: DonCell }) {
  return (
    <table className="tbl compact w-full">
      <thead><tr><H k="closedAt" label="Giờ chốt" /><H k="orderId" label="Mã đơn · POS" /><H k="customer" label="Khách" /><th>Sản phẩm</th><H k="seller" label={cell.startsWith('chot') ? 'Người chốt' : 'Sale chốt'} /><H k="assignedAt" label="Số về lúc" /><H k="status" label="Trạng thái" /><H k="net" label="Tiền" right /></tr></thead>
      <tbody>{rows.map((o) => (
        <tr key={o.id} className={o.bad ? 'bg-bad/5' : ''}>
          <td className="num whitespace-nowrap" title={dmHm(o.closedAt)}>{hm(o.closedAt)}</td>
          <td className="whitespace-nowrap">{o.link ? <a className="link inline-flex items-center gap-0.5" href={o.link} target="_blank" rel="noreferrer">#{o.orderId}<ExternalLink size={10} aria-hidden="true" /></a> : `#${o.orderId}`}<span className="block text-[11px] text-ink-3">{o.pos.replace(/^MGT - /, '')}</span></td>
          <td className="min-w-36"><span className="block">{o.customer || '—'}</span><span className="block text-[11px] text-ink-3">{o.phone}{o.province ? ` · ${o.province}` : ''}</span></td>
          <td className="min-w-44">{o.items.length ? o.items.map((i, n) => <span key={n} className="flex items-center gap-1 text-[12px]"><SpOfName name={i.name} />{i.name} ×{i.qty}</span>) : '—'}</td>
          <td className="whitespace-nowrap text-[12px]">{o.seller ?? '—'}</td>
          <td className="num whitespace-nowrap" title={dmHm(o.assignedAt)}>{hm(o.assignedAt)}</td>
          <td><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${o.bad ? 'bg-bad/10 text-bad' : [2, 3, 16].includes(o.statusCode) ? 'bg-tint-2 text-primary' : 'bg-surface-2 text-ink-2'}`}>{o.status}</span></td>
          <td className={`n whitespace-nowrap ${o.bad ? 'text-bad' : ''}`}>{money(o.net)}</td>
        </tr>
      ))}</tbody>
      <tfoot><tr><td colSpan={7}>Cộng {vi.format(count)} đơn (khớp ô {CELL_LABEL[cell]})</td><td className="n">{isMoney ? money(sum) : vi.format(count)}</td></tr></tfoot>
    </table>
  );
}

function PhoneTable({ rows, H, total, cell }: { rows: CellPhone[]; H: (p: HProps) => React.ReactNode; total: number; cell: DonCell }) {
  return (
    <table className="tbl compact w-full">
      <thead><tr><H k="firstAt" label="Số về lúc" /><H k="phone" label="SĐT" /><th>Khách</th><H k="seller" label="Chia cho" /><H k="orders" label="Số đơn" right /><H k="closed" label="Đã chốt" /></tr></thead>
      <tbody>{rows.map((p, i) => (
        <tr key={`${p.phone}-${i}`}>
          <td className="num whitespace-nowrap">{dmHm(p.assignedAt ?? p.firstAt)}</td>
          <td className="num whitespace-nowrap">{p.phone}</td>
          <td>{p.customer || '—'}</td>
          <td className="whitespace-nowrap text-[12px]">{p.seller ?? '—'}</td>
          <td className="n">{vi.format(p.orders)}</td>
          <td><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.closed ? 'bg-tint-2 text-primary' : 'bg-surface-2 text-ink-2'}`}>{p.closed ? 'Đã chốt' : 'Chưa chốt'}</span></td>
        </tr>
      ))}</tbody>
      <tfoot><tr><td colSpan={4}>Cộng {vi.format(total)} số (khớp ô {CELL_LABEL[cell]})</td><td className="n" colSpan={2}>{vi.format(total)}</td></tr></tfoot>
    </table>
  );
}
