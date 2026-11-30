'use client';

// Mục Lương (anh Vũ duyệt 30/11/2026): một bảng chung hoa hồng theo cơ chế cho Sale và CSKH, nút lọc từng cơ chế, chỉ chủ hệ thống xem.
// Số tính ở máy chủ (lib/luong/hoa-hong-report.ts); trang chỉ hiện, sắp xếp, xuất Excel. Bậc thật nằm trong cài đặt, không ở repo.
import { useMemo, useState } from 'react';
import { Download, ListOrdered, Settings2, Wallet } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { todayVn } from '@/lib/shared/report-time';
import { TEN_CO_CHE, TEN_GIAI_DOAN, TONG_COT, TONG_CONG_THUC, type BacHoaHong, type CoChe, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import type { BaoCaoHoaHong, DongHoaHong } from '@/lib/luong/hoa-hong-report';
import { ChartCard, Definitions, EmptyState, ErrorBox, PageHeader, SegmentedControl, SkeletonTable, SortTh, StatusChip, TableWrap, ThinkingLine, posName, short, toast, useSort, vi, type Tone } from './ui-kit';
import { useApi } from './use-api';
import { usePosIds } from './pos-store';
import { PosChips } from './overview-view';
import { apiJson } from './api-fetch';
import { saveXlsx } from './save-xlsx';

const dong = (n: number) => vi.format(Math.round(n));
const phanTram = (n: number) => `${vi.format(n)}%`;
const ngay = (d: string | null) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—';
const thangText = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
/** "HH:MM dd/mm" giờ Việt Nam. */
const luc = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`) + 7 * 3600000).toISOString();
  return `${d.slice(11, 16)} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
};
function bacText(b: BacHoaHong) {
  const tu = `${b.tuLoaiTru ? 'Trên' : 'Từ'} ${dong(b.tu)}`;
  return b.den === null ? (b.tuLoaiTru ? tu : `${tu} trở lên`) : `${tu} đến dưới ${dong(b.den)}`;
}
const bacDat = (r: DongHoaHong) => r.theoThuViec ? 'Mức thử việc' : r.bac === null ? 'Chưa vào bậc' : `Bậc ${r.bac + 1}`;
/** Tiêu đề cột dài xuống dòng (giữ bảng vừa màn 1366 không thanh kéo ngang). */
const hai = (s: string, rong = '5.5rem') => <span className="inline-block whitespace-normal leading-tight" style={{ maxWidth: rong }}>{s}</span>;
const GIAI_DOAN_NGAN: Record<DongHoaHong['giaiDoan'], string> = { 'thu-viec-1': 'Thử việc 1', 'thu-viec-2': 'Thử việc 2', 'chinh-thuc': 'Chính thức' };
const giaiDoanTone = (r: DongHoaHong): Tone => r.giaiDoan === 'chinh-thuc' ? 'gray' : 'orange';

type SortKey = 'ten' | 'coChe' | 'giaiDoan' | 'doanhSo' | 'kpi' | 'phanTramDat' | 'bac' | 'phanTram' | 'hoaHong' | 'thuong' | 'tong' | 'conThieu';
const sortValue = (r: DongHoaHong, k: SortKey): number | string | null => {
  switch (k) {
    case 'ten': return r.ten;
    case 'coChe': return TEN_CO_CHE[r.coChe];
    case 'giaiDoan': return r.giaiDoan;
    case 'bac': return r.theoThuViec ? -0.5 : r.bac;
    case 'conThieu': return r.conThieuDeLenBac;
    default: return r[k];
  }
};

export function LuongView({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const [thang, setThang] = useState(() => todayVn().slice(0, 7));
  const [posIds, setPosIds] = usePosIds();
  const { data, loading, error, reload } = useApi<BaoCaoHoaHong>(`/api/luong/hoa-hong?month=${thang}&posIds=${encodeURIComponent(posIds.join(','))}`, { keep: false });
  const [loc, setLoc] = useState<'all' | MaCoChe>('all');
  const [chon, setChon] = useState<DongHoaHong | null>(null);
  const sort = useSort<SortKey>('tong');
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => loc === 'all' || r.coChe === loc), [data, loc]);
  const sorted = sort.apply(rows, sortValue);
  const tong = useMemo(() => rows.reduce((t, r) => ({ doanhSo: t.doanhSo + r.doanhSo, hoaHong: t.hoaHong + r.hoaHong, thuong: t.thuong + r.thuong, tong: t.tong + r.tong }), { doanhSo: 0, hoaHong: 0, thuong: 0, tong: 0 }), [rows]);
  const coCheCua = (id: MaCoChe) => data?.coChe.find((c) => c.id === id) ?? null;
  const phamVi = `Tạm tính từ đơn khách đã nhận trên POS, tính đến ${luc(data?.tinhDenLuc ?? null)}. Đơn tạo trong tháng chưa giao xong thì chưa tính. Số cuối cùng do kế toán chốt.`;

  const xuatExcel = async () => {
    if (!data) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const head = ['Nhân viên', 'Bộ phận', 'Cơ chế', 'Giai đoạn', 'Ngày vào làm', 'Doanh số giao thành công', 'Đơn đã nhận', 'KPI', '% đạt KPI', 'Bậc đạt', '% hoa hồng', 'Hoa hồng', 'Thưởng doanh số', TONG_COT, 'Còn thiếu để lên bậc'];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [`Hoa hồng tháng ${thangText(data.thang)} · ${loc === 'all' ? 'Tất cả cơ chế' : TEN_CO_CHE[loc]} · POS: ${data.posIds.map(posName).join(', ')}`],
      [TONG_CONG_THUC + '. ' + phamVi], [],
      head,
      ...sorted.map((r) => [r.ten, r.boPhan === 'sale' ? 'Sale' : 'CSKH', coCheCua(r.coChe)?.ten ?? TEN_CO_CHE[r.coChe], TEN_GIAI_DOAN[r.giaiDoan], r.ngayVaoLam ?? 'Chưa rõ',
        r.doanhSo, r.donDaNhan, r.kpi || '', r.phanTramDat ?? '', bacDat(r), r.phanTram, r.hoaHong, r.thuong, r.tong, r.conThieuDeLenBac ?? '']),
      [`Tổng ${rows.length} người`, '', '', '', '', tong.doanhSo, '', '', '', '', '', tong.hoaHong, tong.thuong, tong.tong, ''],
    ]), 'Hoa hồng');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Cách tính'], ...Object.values(data.definitions).map((d) => [d])]), 'Cách tính');
    saveXlsx(XLSX, wb, `hoa-hong_${data.thang}${loc === 'all' ? '' : `_${loc}`}.xlsx`);
  };

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`Tháng ${thangText(thang)} · ${posIds.length} POS`} title="Lương · Hoa hồng Sale và CSKH"
        subtitle="Hoa hồng theo cơ chế của từng người, tính trên doanh số giao thành công trong tháng"
        actions={<div className="flex flex-wrap items-center gap-2">
          <Input type="month" className="h-8 w-auto" aria-label="Tháng tính hoa hồng" value={thang} max={todayVn().slice(0, 7)} onChange={(e) => { if (e.target.value) setThang(e.target.value); }} />
          <button type="button" className="btn" onClick={() => void xuatExcel()} disabled={!data?.rows.length}><Download size={14} />Xuất Excel</button>
          {onOpenSettings && <button type="button" className="btn" onClick={onOpenSettings}><Settings2 size={14} />Cơ chế hoa hồng</button>}
        </div>} />
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !data && <ErrorBox error={error} onRetry={reload} />}
      {!data && !error && <ChartCard title="Đang tính hoa hồng"><ThinkingLine /><SkeletonTable rows={6} cols={8} /></ChartCard>}
      {data?.chuaCaiDat && (
        <div className="card flex flex-col items-start gap-3 p-5">
          <b className="text-[15px] text-ink">Chưa nhập bậc hoa hồng</b>
          <p className="text-[13px] text-ink-2">Trang chưa tính gì vì chưa có cơ chế nào trong cài đặt. Nhập bậc từng cơ chế ở Cài đặt → Cơ chế hoa hồng.</p>
          {onOpenSettings && <button type="button" className="btn primary" onClick={onOpenSettings}><Settings2 size={14} />Mở Cài đặt</button>}
        </div>
      )}
      {data?.chuaSanSang && <output className="notice warn">Bảng số theo ngày đang dựng lại theo ngày tạo đơn. Hoa hồng tính lại khi dựng xong, mở lại sau ít phút.</output>}
      {data && !data.chuaCaiDat && !data.chuaSanSang && (
        <div className="space-y-4" aria-busy={loading}>
          <p className="text-[12.5px] text-ink-2">{phamVi}</p>
          <div className="max-w-full overflow-x-auto">
            <SegmentedControl ariaLabel="Lọc theo cơ chế" value={loc} onChange={setLoc}
              options={[{ value: 'all' as const, label: `Tất cả · ${vi.format(data.tong.nguoi)}` }, ...data.theoCoChe.map((c) => ({ value: c.id, label: `${c.ten} · ${vi.format(c.nguoi)}` }))]} />
          </div>
          <ChartCard icon={Wallet} title={`${loc === 'all' ? 'Tất cả cơ chế' : coCheCua(loc)?.ten ?? TEN_CO_CHE[loc]} · ${vi.format(rows.length)} người`}
            subtitle={`${TONG_CONG_THUC}. Bấm một dòng để xem từng bước tính.`}>
            {!rows.length ? <EmptyState text="Không có người nào thuộc cơ chế này trong tháng, trên các POS đang chọn." /> : (
              <TableWrap maxHeight="40rem" sticky stickyFirst>
                <table className="tbl compact text-[12px]">
                  <thead><tr>
                    <SortTh k="ten" label="Nhân viên" sort={sort} align="left" />
                    <SortTh k="coChe" label="Cơ chế" sort={sort} align="left" />
                    <SortTh k="giaiDoan" label="Giai đoạn" sort={sort} align="left" />
                    <SortTh k="doanhSo" label={hai('Doanh số giao thành công')} sort={sort} />
                    <SortTh k="kpi" label="KPI" sort={sort} />
                    <SortTh k="phanTramDat" label="% đạt" sort={sort} />
                    <SortTh k="bac" label="Bậc đạt" sort={sort} align="left" />
                    <SortTh k="phanTram" label={hai('% hoa hồng', '3.5rem')} sort={sort} />
                    <SortTh k="hoaHong" label="Hoa hồng" sort={sort} />
                    <SortTh k="thuong" label={hai('Thưởng doanh số', '4.5rem')} sort={sort} />
                    <SortTh k="tong" full={TONG_COT} sort={sort}
                      label={<span className="inline-block max-w-[5.5rem] whitespace-normal leading-tight">Tổng<span className="block text-[10.5px] font-normal text-ink-3">= Hoa hồng + Thưởng doanh số</span></span>} />
                    <SortTh k="conThieu" label={hai('Còn thiếu để lên bậc', '4.5rem')} sort={sort} />
                  </tr></thead>
                  <tbody>{sorted.map((r) => (
                    <tr key={r.id} className="cursor-pointer" onClick={() => setChon(r)}>
                      <td className="min-w-[7rem] text-left font-medium">
                        {r.ten}
                        {r.ganTay && <span className="ml-1.5 text-[10.5px] text-ink-3" title={`Gán tay; gợi ý: ${TEN_CO_CHE[r.goiY]}`}>gán tay</span>}
                      </td>
                      <td className="max-w-[6rem] text-left">{coCheCua(r.coChe)?.ten ?? TEN_CO_CHE[r.coChe]}{!r.coCaiDat && <span className="block text-[10.5px] text-warn">chưa nhập bậc</span>}</td>
                      <td className="text-left"><span title={TEN_GIAI_DOAN[r.giaiDoan]}><StatusChip tone={giaiDoanTone(r)} className="whitespace-nowrap">{GIAI_DOAN_NGAN[r.giaiDoan]}</StatusChip></span>{r.chuaRoNgayVao && <span className="block text-[10.5px] text-warn">chưa rõ ngày vào</span>}</td>
                      <td className="num r text-right" title={`${dong(r.doanhSo)} ₫ · ${vi.format(r.donDaNhan)} đơn`}>{short(r.doanhSo)}</td>
                      <td className="num r text-right" title={r.kpi ? `${dong(r.kpi)} ₫` : undefined}>{r.kpi ? short(r.kpi) : '—'}</td>
                      <td className="num r text-right">{r.phanTramDat === null ? '—' : phanTram(r.phanTramDat)}</td>
                      <td className="text-left">{bacDat(r)}</td>
                      <td className="num r text-right">{phanTram(r.phanTram)}</td>
                      <td className="num r text-right">{dong(r.hoaHong)}</td>
                      <td className="num r text-right">{dong(r.thuong)}</td>
                      <td className="num r text-right font-semibold">{dong(r.tong)}</td>
                      <td className="num r text-right" title={r.conThieuDeLenBac === null ? undefined : `${dong(r.conThieuDeLenBac)} ₫`}>{r.conThieuDeLenBac === null ? '—' : short(r.conThieuDeLenBac)}</td>
                    </tr>
                  ))}</tbody>
                  <tfoot><tr className="font-semibold">
                    <td className="text-left">Tổng {vi.format(rows.length)} người</td>
                    <td /><td />
                    <td className="num r text-right" title={`${dong(tong.doanhSo)} ₫`}>{short(tong.doanhSo)}</td>
                    <td /><td /><td /><td />
                    <td className="num r text-right">{dong(tong.hoaHong)}</td>
                    <td className="num r text-right">{dong(tong.thuong)}</td>
                    <td className="num r text-right">{dong(tong.tong)}</td>
                    <td />
                  </tr></tfoot>
                </table>
              </TableWrap>
            )}
            {rows.length > 0 && <p className="mt-3 text-[12.5px] text-ink-2">{TONG_CONG_THUC}: <b className="num">{dong(tong.hoaHong)}</b> + <b className="num">{dong(tong.thuong)}</b> = <b className="num text-ink">{dong(tong.tong)} ₫</b></p>}
          </ChartCard>
          <Definitions items={data.definitions} />
        </div>
      )}
      <Dialog open={!!chon} onOpenChange={(open) => { if (!open) setChon(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {chon && data && <ChiTiet key={`${chon.id}:${data.thang}`} r={chon} coChe={coCheCua(chon.coChe)} thang={data.thang} start={data.start} end={data.end} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type DonDaNhan = { id: string; orderId: string; posName: string; createdAt: string | null; statusName: string; net: number | null };

/** Khung từng bước tính của một người, và danh sách đơn đã nhận tạo ra doanh số đó (dùng lại API Đơn nguồn với bộ lọc sẵn). */
function ChiTiet({ r, coChe, thang, start, end }: { r: DongHoaHong; coChe: CoChe | null; thang: string; start: string; end: string }) {
  const [don, setDon] = useState<{ list: DonDaNhan[]; page: number; more: boolean } | null>(null);
  const [dangTai, setDangTai] = useState(false);
  const posIds = r.theoPos.map((p) => p.posId);
  const taiDon = async (page: number) => {
    setDangTai(true);
    try {
      const q = new URLSearchParams({ posIds: posIds.join(','), start, end, group: 'delivered', sellerId: r.id, page: String(page), size: '100' });
      const b = await apiJson<{ orders: DonDaNhan[]; hasMore: boolean }>(`/api/raw/orders?${q}`);
      setDon((cur) => ({ list: page > 1 && cur ? [...cur.list, ...b.orders] : b.orders, page, more: b.hasMore }));
    } catch (e) { toast(e instanceof Error ? e.message : 'Không tải được danh sách đơn.', { kind: 'error' }); }
    finally { setDangTai(false); }
  };
  const bac = r.bac === null || !coChe ? null : coChe.bac[r.bac] ?? null;
  const moc = coChe?.thuViec && r.giaiDoan !== 'chinh-thuc' ? coChe.thuViec[r.giaiDoan === 'thu-viec-1' ? 0 : 1] : null;
  const buoc: [string, string][] = [
    ['Doanh số giao thành công', `${dong(r.doanhSo)} ₫ · ${vi.format(r.donDaNhan)} đơn đã nhận${r.theoPos.length > 1 ? ` (${r.theoPos.map((p) => `${posName(p.posId)} ${short(p.doanhSo)}`).join(', ')})` : ''}`],
    ['Cơ chế', `${coChe?.ten ?? TEN_CO_CHE[r.coChe]}${r.ganTay ? ' (gán tay)' : ' (gợi ý theo bộ phận, văn phòng, POS)'}`],
    ['Giai đoạn', `${TEN_GIAI_DOAN[r.giaiDoan]} · ngày vào làm ${ngay(r.ngayVaoLam)}${r.chuaRoNgayVao ? ' (chưa rõ, tính như chính thức)' : ''}`],
    ['Bậc đạt', !coChe ? 'Cơ chế này chưa nhập bậc nên chưa tính.'
      : r.theoThuViec ? `Đạt mốc thử việc ${moc === null ? '' : `${dong(moc)} ₫`}: hưởng ${phanTram(r.phanTram)}, không có thưởng.`
      : bac ? `Bậc ${(r.bac ?? 0) + 1}: ${bacText(bac)} ₫.`
      : moc !== null && r.doanhSo < moc ? `Chưa đạt mốc thử việc ${dong(moc)} ₫ nên chưa có hoa hồng.`
      : 'Khoảng doanh số này cơ chế không ghi mức nên hoa hồng bằng 0.'],
    ['Hoa hồng', `${phanTram(r.phanTram)} × ${dong(r.doanhSo)} = ${dong(r.hoaHong)} ₫`],
    ['Thưởng doanh số', `${dong(r.thuong)} ₫`],
    ['Tổng', `${TONG_CONG_THUC} = ${dong(r.hoaHong)} + ${dong(r.thuong)} = ${dong(r.tong)} ₫`],
    ['Còn thiếu để lên bậc', r.conThieuDeLenBac === null ? 'Đã ở mức cao nhất.' : `${dong(r.conThieuDeLenBac)} ₫`],
  ];
  return (
    <>
      <DialogHeader>
        <DialogTitle>{r.ten}</DialogTitle>
        <DialogDescription>Hoa hồng tháng {thangText(thang)} · {r.boPhan === 'sale' ? 'Sale' : 'CSKH'}{r.vanPhong ? ` · ${r.vanPhong}` : ''}</DialogDescription>
      </DialogHeader>
      <ol className="space-y-2 text-[13px]">
        {buoc.map(([k, v], i) => (
          <li key={k} className={`flex gap-3 rounded-xl px-3 py-2 ${k === 'Tổng' ? 'bg-tint-2 font-semibold text-ink' : 'bg-surface-2 text-ink-2'}`}>
            <span className="num w-5 shrink-0 text-ink-3">{i + 1}.</span>
            <span className="min-w-0"><b className="block text-ink">{k}</b>{v}</span>
          </li>
        ))}
      </ol>
      <div className="space-y-2">
        <button type="button" className="btn" disabled={dangTai || !r.donDaNhan} onClick={() => void taiDon(1)}><ListOrdered size={14} />Mở danh sách đơn đã nhận ({vi.format(r.donDaNhan)})</button>
        {don && (
          <TableWrap maxHeight="20rem" sticky>
            <table className="tbl text-[12.5px]">
              <thead><tr><th className="text-left">Mã đơn</th><th className="text-left">POS</th><th className="text-left">Ngày tạo</th><th className="text-left">Trạng thái</th><th className="r text-right">Doanh thu</th></tr></thead>
              <tbody>{don.list.map((o) => (
                <tr key={o.id}><td className="text-left num">{o.orderId}</td><td className="text-left">{o.posName}</td><td className="text-left num">{luc(o.createdAt)}</td><td className="text-left">{o.statusName}</td><td className="num r text-right">{dong(o.net ?? 0)}</td></tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
        {don?.more && <button type="button" className="btn" disabled={dangTai} onClick={() => void taiDon(don.page + 1)}>Xem thêm đơn</button>}
        {don && <p className="text-[11.5px] text-ink-3">Đơn tạo trong tháng, đang ở Đã nhận hoặc Đã thu tiền, người bán là {r.ten}, trên các POS người này có doanh số. Doanh thu là giá trị hiện tại của đơn.</p>}
      </div>
    </>
  );
}
