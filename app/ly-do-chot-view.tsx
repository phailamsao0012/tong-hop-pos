'use client';

// Lý do Sale không chốt được (anh Vũ duyệt 30/12/2026): web tự xếp ghi chú của Sale vào 13 nhóm. Số và cách xếp: lib/reports/ly-do-report.ts, ly-do-chot.ts.
import { useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { NHOM_LY_DO, type LyDo } from '@/lib/reports/ly-do-chot';
import type { DongLyDo, DonLyDo, LyDoReport } from '@/lib/reports/ly-do-report';
import { saveXlsx } from '@/app/save-xlsx';
import { useKhiDoi } from './dang-xem-bar';
import { PeriodToolbar, PosChips } from './overview-view';
import { usePeriod } from './period-store';
import { locPos, usePosIds } from './pos-store';
import { VaoKhe } from './tg/khe';
import { ChoTai, DsSo, Nhan, The, TheLon, TheTab, tenGon } from './tg/manh';
import { NutXuat } from './tg/nut-loc';
import { useApi } from './use-api';
import { EmptyState, ErrorBox, PageHeader, SkeletonTable, TableWrap, Th, dmy, dt, pct, posName, toast, vi } from './ui-kit';

type O = { ten: string; so: number; nhom?: LyDo; sellerId?: string; mktTeam?: string; posId?: string };
/** Tên ngắn của nhóm cho đầu cột bảng; tên đủ khi rê chuột. */
const NGAN: Record<LyDo, string> = { gia_cao: 'Giá cao', khong_lien_he: 'Không nghe', tham_khao: 'Tham khảo', mua_le: 'Mua lẻ', lech_ky_vong: 'Lệch giá', hoi_nguoi_quyet: 'Hỏi thêm', da_dung_khac: 'Đã dùng', dang_hen: 'Đang hẹn', khong_nhu_cau: 'Hết cần', trung: 'Trùng', sai_so: 'Sai số', khac: 'Khác', chua_ro: 'Chưa rõ' };
const CACH_XEP = 'Web tự xếp theo ghi chú của Sale. Đo 200 ghi chú: khoảng 7 trên 10 đơn đúng lý do chính.';
const PHAM_VI = 'Đơn giao cho Sale, tạo trong kỳ, còn Mới hoặc đã Hủy khi chưa từng chốt. Đơn chốt rồi mới hủy không tính. Mỗi đơn đếm một lần theo lý do chính.';
/** Nhiều đến ít; "Chưa rõ" luôn đứng cuối. */
const xepNhom = <T extends { id: LyDo; n: number }>(ds: T[]) => [...ds].sort((a, b) => Number(a.id === 'chua_ro') - Number(b.id === 'chua_ro') || b.n - a.n);
const doi = (n: number, prev: number) => prev ? (n - prev) / prev * 100 : null;

export function LyDoChotView() {
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const [mo, setMo] = useState<O | null>(null);
  const [dangXuat, setDangXuat] = useState(false);
  const q = useMemo(() => new URLSearchParams({ start, end, posIds: posIds.join(',') }).toString(), [start, end, posIds]);
  useKhiDoi(q, () => setMo(null));
  const { data: r, loading, error, reload } = useApi<LyDoReport>(`/api/reports/ly-do-chot?${q}`, { keep: false });
  const nhom = r ? xepNhom(r.nhom) : [];
  const lonNhat = Math.max(1, ...nhom.map((g) => g.n));
  const doiNhieu = r && r.prevTotal ? [...r.nhom].map((g) => ({ ...g, lech: g.n - g.prev })).filter((g) => g.lech).sort((a, b) => Math.abs(b.lech) - Math.abs(a.lech)).slice(0, 5) : [];

  const xuat = async () => {
    if (!r) return;
    setDangXuat(true);
    try {
      const res = await fetch(`/api/reports/ly-do-chot?${q}&list=all`, { cache: 'no-store' });
      const d = await res.json() as { orders: DonLyDo[]; error?: string };
      if (!res.ok) throw new Error(d.error ?? 'Không tải được danh sách đơn.');
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new(), trang = (ten: string, ds: unknown[][]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ds), ten);
      const bang = (cot: string, ds: DongLyDo[], ten: (x: DongLyDo) => string) => [[cot, 'Đơn không chốt', ...r.nhom.map((g) => g.ten)], ...ds.map((x) => [ten(x), x.total, ...x.n])];
      trang('Lý do', [['Lý do', 'Số đơn', 'Tỷ lệ %', 'Kỳ trước'], ...nhom.map((g) => [g.ten, g.n, r.total ? Number((g.n / r.total * 100).toFixed(1)) : 0, g.prev])]);
      trang('Theo Sale', bang('Sale', r.sale, (x) => x.name));
      trang('Theo team MKT', bang('Team MKT', r.mkt, (x) => x.name));
      trang('Theo POS', bang('POS', r.pos, (x) => posName(x.id)));
      trang('Đơn', [['Mã đơn', 'POS', 'Tạo lúc', 'Sale', 'Marketer', 'Lý do chính', 'Lý do phụ', 'Ghi chú'], ...d.orders.map((x) => [x.id, posName(x.posId), dt(x.at, true), x.seller, x.marketer, NHOM_LY_DO[x.chinh], x.phu.map((k) => NHOM_LY_DO[k]).join(', '), x.note])]);
      saveXlsx(XLSX, wb, `ly-do-khong-chot_${start}_${end}.xlsx`, { ten: 'Lý do không chốt', loc: locPos(posIds) });
    } catch (e) { toast(e instanceof Error ? e.message : 'Không xuất được file.', { kind: 'error' }); } finally { setDangXuat(false); }
  };

  const bang = (cot: string, ds: DongLyDo[], ten: (x: DongLyDo) => string, khoa: (x: DongLyDo) => Partial<O>) => {
    if (!r) return null;
    const so = (n: number, o: O, nhat = false) => n ? <button type="button" className={`tap hover:underline ${nhat ? 'font-semibold text-ink' : 'text-ink-2'}`} aria-label={`${o.ten}: ${vi.format(n)} đơn`} onClick={() => setMo(o)}>{vi.format(n)}</button> : <span className="text-ink-4">0</span>;
    return (
      <TableWrap minWidth={1100} maxHeight="40rem" stickyFirst><table className="tbl tg-hep">
        <thead><tr><Th className="text-left">{cot}</Th><Th className="n">Tổng</Th><Th className="text-left">Nhiều nhất</Th>{nhom.map((g) => <Th key={g.id} className="n" title={g.ten}>{NGAN[g.id]}</Th>)}</tr></thead>
        <tbody>{ds.map((x) => {
          const ro = r.nhom.map((g, i) => ({ id: g.id, i, n: x.n[i] })).filter((g) => g.id !== 'chua_ro').sort((a, b) => b.n - a.n)[0];
          return <tr key={x.id}>
            <td className="text-left font-medium text-ink">{ten(x)}</td>
            <td className="n">{so(x.total, { ten: ten(x), so: x.total, ...khoa(x) }, true)}</td>
            <td className="text-left text-ink-2">{ro?.n ? <>{NGAN[ro.id]} <span className="num text-ink-3">{pct(ro.n / x.total * 100, 0)}</span></> : '—'}</td>
            {nhom.map((g) => { const i = r.nhom.findIndex((y) => y.id === g.id); return <td key={g.id} className="n">{so(x.n[i], { ten: `${ten(x)}, ${g.ten.toLowerCase()}`, so: x.n[i], nhom: g.id, ...khoa(x) }, g.id === ro?.id)}</td>; })}
          </tr>;
        })}</tbody>
        <tfoot><tr><td className="text-left">Tổng</td><td className="n">{vi.format(r.total)}</td><td aria-hidden="true" />{nhom.map((g) => <td key={g.id} className="n">{vi.format(g.n)}</td>)}</tr></tfoot>
      </table></TableWrap>
    );
  };

  return (
    <div className="tg-kpi">
      <PageHeader eyebrow={`${dmy(start)} – ${dmy(end)}`} title="Lý do không chốt" subtitle={`${CACH_XEP} ${PHAM_VI}`} />
      <VaoKhe ten="hanh-dong"><NutXuat disabled={!r?.total || dangXuat} ds={[{ ten: 'Lý do không chốt (Excel)', chay: () => void xuat() }]} /></VaoKhe>
      <PeriodToolbar preset={preset} start={start} end={end} onPreset={setPreset} onStart={setStart} onEnd={setEnd} />
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !r && <ErrorBox error={error} onRetry={reload} />}
      {!r ? !error && <ChoTai /> : <>
        <div className="tg-ly-do" aria-busy={loading}>
          <The lop="tg-ld-nhom" ten="Lý do" i={CACH_XEP}>
            {!r.total ? <EmptyState text="Không có đơn chưa chốt trong kỳ." /> : <div className="tg-ld">{nhom.map((g) => (
              <button key={g.id} type="button" className={g.id === 'chua_ro' ? 'mo' : ''} disabled={!g.n} title={`${g.ten}: ${vi.format(g.n)} đơn, kỳ trước ${vi.format(g.prev)}`} onClick={() => setMo({ ten: g.ten, so: g.n, nhom: g.id })}>
                <span className="t">{g.ten}</span><span className="th"><i style={{ width: `${g.n / lonNhat * 100}%` }} /></span><b className="num">{vi.format(g.n)}</b><small className="num">{pct(g.n / r.total * 100, 0)}</small><span className="d"><Nhan d={doi(g.n, g.prev)} xau /></span>
              </button>
            ))}</div>}
          </The>
          <div className="tg-ld-ben tg-hs-luoi">
            <TheLon icon={ClipboardList} ten="Đơn không chốt" so={vi.format(r.total)} kem={`trước ${vi.format(r.prevTotal)}`} i={`${PHAM_VI} So với ${dmy(r.cmp.start)} – ${dmy(r.cmp.end)}.`} onClick={r.total ? () => setMo({ ten: 'Mọi lý do', so: r.total }) : undefined} />
            <The lop="tg-viec" ten="Đổi nhiều nhất" i={`Số đơn thêm hoặc bớt so với ${dmy(r.cmp.start)} – ${dmy(r.cmp.end)}.`}>
              {doiNhieu.length ? <DsSo ds={doiNhieu.map((g) => ({ ten: g.ten, so: `${g.lech > 0 ? '+' : '−'}${vi.format(Math.abs(g.lech))}`, lop: g.lech > 0 ? 'text-bad' : 'text-good', goi: `Kỳ này ${vi.format(g.n)}, kỳ trước ${vi.format(g.prev)}.` }))} /> : <p className="tg-trong">Chưa có kỳ trước để so.</p>}
            </The>
          </div>
        </div>
        {r.total > 0 && <TheTab tabs={[
          { id: 'sale', ten: 'Theo Sale', so: r.sale.length, noi: bang('Sale', r.sale, (x) => tenGon(x.name), (x) => ({ sellerId: x.id })) },
          { id: 'mkt', ten: 'Theo team MKT', so: r.mkt.length, noi: bang('Team MKT', r.mkt, (x) => x.name, (x) => ({ mktTeam: x.id })) },
          { id: 'pos', ten: 'Theo POS', so: r.pos.length, noi: bang('POS', r.pos, (x) => posName(x.id), (x) => ({ posId: x.id })) },
        ]} />}
      </>}
      <Dialog open={!!mo} onOpenChange={(o) => { if (!o) setMo(null); }}>
        <DialogContent className="max-h-[88vh] w-full max-w-[min(980px,calc(100%-2rem))] overflow-y-auto sm:max-w-[min(980px,calc(100%-2rem))]">
          <DialogTitle>{mo?.ten} <span className="num font-normal text-ink-3">{mo && vi.format(mo.so)} đơn</span></DialogTitle>
          {mo && <DsDon q={q} o={mo} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DsDon({ q, o }: { q: string; o: O }) {
  const url = useMemo(() => {
    const p = new URLSearchParams(q);
    p.set('list', '1');
    if (o.nhom) p.set('nhom', o.nhom);
    if (o.sellerId) p.set('sellerId', o.sellerId);
    if (o.mktTeam) p.set('mktTeam', o.mktTeam);
    if (o.posId) p.set('posIds', o.posId);
    return `/api/reports/ly-do-chot?${p}`;
  }, [q, o]);
  const { data, error, reload } = useApi<{ tong: number; orders: DonLyDo[] }>(url, { keep: false });
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <SkeletonTable rows={8} cols={5} />;
  if (!data.orders.length) return <EmptyState text="Không có đơn." />;
  return <>
    <TableWrap minWidth={820} maxHeight="64vh"><table className="tbl">
      <thead><tr><Th className="text-left">Đơn</Th><Th className="text-left">Sale</Th><Th className="text-left">Marketer</Th><Th className="text-left">Lý do</Th><Th className="text-left">Ghi chú</Th></tr></thead>
      <tbody>{data.orders.map((d) => <tr key={`${d.posId}:${d.id}`} className="align-top">
        <td className="text-left"><b className="num text-ink">{d.id}</b><span className="num block text-[12px] text-ink-3">{dt(d.at, true)}</span><span className="block text-[12px] text-ink-3">{posName(d.posId)}</span></td>
        <td className="text-left">{tenGon(d.seller)}</td>
        <td className="text-left text-ink-2">{d.marketer ? tenGon(d.marketer) : '—'}</td>
        <td className="text-left"><b className="font-medium text-ink">{NHOM_LY_DO[d.chinh]}</b>{d.phu.length > 0 && <span className="block text-[12px] text-ink-3">{d.phu.map((k) => NHOM_LY_DO[k]).join(', ')}</span>}</td>
        <td className="min-w-64 whitespace-pre-wrap text-left text-ink-2">{d.note || <span className="text-ink-4">Không ghi</span>}</td>
      </tr>)}</tbody>
    </table></TableWrap>
    {data.tong > data.orders.length && <p className="text-[12px] text-ink-3">Hiện {vi.format(data.orders.length)} đơn mới nhất trong {vi.format(data.tong)} đơn. Xuất Excel để xem hết.</p>}
  </>;
}
