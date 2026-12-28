'use client';

// Cài đặt › Team & tài khoản › Đổi bộ phận, dự án (anh Vũ 28/12/2026). Chỉ chủ hệ thống. Chỉ áp cho bảng Chi tiết theo người ở trang Vận đơn;
// doanh số, KPI, lương, Top 1-2-3 không đổi. Cách xếp: lib/teams/doi-bo-phan.ts.
import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TEN_BP_DOI, type BoPhanDoi, type DongDoi, type SuaDoi } from '@/lib/teams/doi-bo-phan';
import { apiJson } from './api-fetch';
import { ChartCard, dt, ErrorBox, SkeletonTable, toast } from './ui-kit';

type Kho = { ban: number; ds: DongDoi[]; lichSu: SuaDoi[]; coLui: boolean; nguoi: { id: string; ten: string; boPhan: string | null }[]; pos: { id: string; ten: string }[] };
type Nhap = DongDoi & { k: string };
let dem = 0;
const vao = (ds: DongDoi[]): Nhap[] => ds.map((d) => ({ ...d, k: `d${dem++}` }));
const ra = (l: Nhap[]): DongDoi[] => l.map(({ nguoi, tu, boPhan, duAn }) => ({ nguoi, tu, boPhan, duAn }));
const O = 'field h-11 w-full rounded-lg lg:h-9';

export function DoiBoPhanPanel() {
  const [kho, setKho] = useState<Kho | null>(null), [nhap, setNhap] = useState<Nhap[]>([]);
  const [loi, setLoi] = useState<string | null>(null), [ban, setBan] = useState(false), [tim, setTim] = useState('');
  const nhan = useCallback((k: Kho) => { setKho(k); setNhap(vao(k.ds)); setLoi(null); }, []);
  const tai = useCallback(() => apiJson<Kho>('/api/doi-bo-phan').then(nhan, (e: Error) => setLoi(e.message)), [nhan]);
  useEffect(() => { void tai(); }, [tai]);
  const gui = async (body: object, xong: string) => {
    setBan(true);
    try { nhan(await apiJson<Kho>('/api/doi-bo-phan', 'PUT', { ban: kho?.ban, ...body })); toast(xong); } catch (e) { setLoi((e as Error).message); } finally { setBan(false); }
  };
  const doi = !!kho && JSON.stringify(ra(nhap)) !== JSON.stringify(kho.ds);
  const sua = (k: string, v: Partial<DongDoi>) => setNhap(nhap.map((d) => (d.k === k ? { ...d, ...v } : d)));
  const khop = kho && tim.trim() ? kho.nguoi.filter((n) => n.ten.toLowerCase().includes(tim.trim().toLowerCase())).slice(0, 8) : [];
  const them = (id: string) => { setNhap([...nhap, { k: `d${dem++}`, nguoi: id, tu: '', boPhan: (kho?.nguoi.find((n) => n.id === id)?.boPhan ?? 'sale') as BoPhanDoi, duAn: null }]); setTim(''); };
  const ten = (id: string) => kho?.nguoi.find((n) => n.id === id)?.ten ?? 'Người không còn trên Pancake';
  return (
    <ChartCard id="doi-bo-phan" icon={ArrowRightLeft} title="Đổi bộ phận, dự án" info="Đơn xếp theo ngày lên đơn: từ ngày ghi ở đây trở đi thì vào bộ phận và dự án mới, đơn lên trước ngày đó giữ như cũ. Người không có dòng nào thì theo đuôi tên trên Pancake."
      action={kho && <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={ban || doi || !kho.coLui} title={doi ? 'Lưu hoặc bỏ phần đang sửa trước' : undefined} onClick={() => void gui({ viec: 'lui' }, 'Đã hoàn tác lần sửa trước.')}><Undo2 size={14} />Hoàn tác</Button>
        {doi && <Button size="sm" variant="outline" disabled={ban} onClick={() => { setNhap(vao(kho.ds)); setLoi(null); }}>Bỏ sửa</Button>}
        <Button size="sm" disabled={ban || !doi} onClick={() => void gui({ ds: ra(nhap) }, 'Đã lưu bảng Đổi bộ phận, dự án.')}><Save size={14} />{ban ? 'Đang lưu…' : 'Lưu'}</Button>
      </div>}>
      {loi && <ErrorBox error={loi} onRetry={() => void tai()} className="mb-3" />}
      <p className="mb-3 text-[13px] text-ink-2">Chỉ dùng cho bảng Chi tiết theo người ở trang Vận đơn, xếp theo ngày lên đơn. Doanh số, KPI, lương và Top 1-2-3 không đổi.</p>
      {!kho ? !loi && <SkeletonTable rows={3} cols={4} /> : <>
        {!nhap.length && <p className="mb-3 text-sm text-ink-3">Chưa ghi ai. Mọi người đang xếp theo đuôi tên trên Pancake.</p>}
        <ul className="divide-y divide-line px-0.5">{nhap.map((d) => (
          <li key={d.k} className="grid grid-cols-2 items-end gap-2 py-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,1.3fr)_auto]">
            <b className="self-center text-sm text-ink">{ten(d.nguoi)}</b>
            <label htmlFor={`doi-tu-${d.k}`} className="grid gap-1 text-xs font-semibold text-ink-2">Từ ngày<Input id={`doi-tu-${d.k}`} type="date" className="num h-11 lg:h-9" value={d.tu} onChange={(e) => sua(d.k, { tu: e.target.value })} /></label>
            <label className="grid gap-1 text-xs font-semibold text-ink-2">Bộ phận<select id={`doi-bp-${d.k}`} className={O} value={d.boPhan} onChange={(e) => sua(d.k, { boPhan: e.target.value as BoPhanDoi })}>{(Object.keys(TEN_BP_DOI) as BoPhanDoi[]).map((b) => <option key={b} value={b}>{TEN_BP_DOI[b]}</option>)}</select></label>
            <label className="col-span-2 grid gap-1 text-xs font-semibold text-ink-2 lg:col-span-1">Dự án chính<select id={`doi-da-${d.k}`} className={O} value={d.duAn ?? ''} onChange={(e) => sua(d.k, { duAn: e.target.value || null })}><option value="">Theo POS nhiều đơn nhất</option>{kho.pos.map((p) => <option key={p.id} value={p.id}>{p.ten}</option>)}</select></label>
            <Button variant="outline" className="-order-1 col-start-2 row-start-1 h-11 w-11 justify-self-end lg:order-none lg:col-start-auto lg:row-start-auto lg:h-9" aria-label={`Bỏ dòng của ${ten(d.nguoi)}`} onClick={() => setNhap(nhap.filter((x) => x.k !== d.k))}><Trash2 size={14} /></Button>
          </li>))}</ul>
        <div className="mt-3 max-w-md">
          <label htmlFor="doi-tim" className="grid gap-1 text-xs font-semibold text-ink-2">Thêm người<Input id="doi-tim" value={tim} placeholder="Gõ tên trên Pancake" autoComplete="off" className="h-11 lg:h-9" onChange={(e) => setTim(e.target.value)} /></label>
          {!!tim.trim() && <ul className="mt-1 divide-y divide-line rounded-xl border border-line bg-surface">{khop.length ? khop.map((n) => <li key={n.id}><button type="button" className="tap flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-surface-2" onClick={() => them(n.id)}><span className="min-w-0 break-words">{n.ten}</span><Plus size={14} className="shrink-0 text-ink-3" aria-hidden="true" /></button></li>) : <li className="px-3 py-2 text-sm text-ink-3">Không có tên này trên Pancake</li>}</ul>}
        </div>
        {!!kho.lichSu.length && <details className="mt-4 border-t border-line pt-3 text-sm text-ink-2"><summary className="cursor-pointer font-semibold text-ink">Lịch sử sửa</summary>
          <ul className="mt-2 space-y-1.5">{kho.lichSu.map((l, i) => <li key={`${l.luc}-${i}`}><span className="text-xs text-ink-3">{dt(l.luc, true)} · {l.boi}</span><br />{l.chu}</li>)}</ul></details>}
      </>}
    </ChartCard>
  );
}
