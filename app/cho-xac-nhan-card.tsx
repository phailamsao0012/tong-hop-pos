'use client';

// Khối "Thời gian chờ Vận đơn xác nhận" ở trang Vận đơn (sếp muốn, anh Vũ duyệt 28/12/2026): từ lúc người lên đơn bấm Đã xác nhận tới lúc
// Vận đơn chuyển Đang đóng hàng. Bấm số nào ra danh sách đơn của số đó, giữ kỳ, POS, team và bộ lọc đang chọn. Cách tính: lib/reports/cho-xac-nhan.ts.
import { useState } from 'react';
import { Clock, Settings2, X } from 'lucide-react';
import { STATUS_NAMES } from '@/lib/pancake/order-status';
import { BO_RA, type ChoCaiDat, type ChoChieu, type ChoNhom } from '@/lib/reports/cho-xac-nhan';
import type { ChoBaoCao, ChoDonHien } from '@/lib/reports/cho-xac-nhan-report';
import { apiJson } from './api-fetch';
import { ChuThich, ChartCard, EmptyState, ErrorBox, SegmentedControl, SkeletonTable, TableWrap, Th, toast, vi } from './ui-kit';
import { useApi } from './use-api';
import { TOI_GIAN } from './tg/co';
import { HangSo } from './tg/manh';

export const phut = (v: number | null) => v === null ? '—' : v < 60 ? `${v} phút` : `${vi.format(Math.floor(v / 60))} giờ${v % 60 ? ` ${v % 60} phút` : ''}`;
const gio = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hai = (v: number) => String(v).padStart(2, '0');
/** Giờ VN dạng 14:49 28/12. */
const luc = (iso: string | null) => { if (!iso) return ''; const d = new Date(Date.parse(iso) + 7 * 3600000); return `${hai(d.getUTCHours())}:${hai(d.getUTCMinutes())} ${hai(d.getUTCDate())}/${hai(d.getUTCMonth() + 1)}`; };
const Nguoi = ({ ten, at }: { ten: string; at: string | null }) => <><span className="block">{ten || '—'}</span>{at && <span className="num block text-[12px] text-ink-3">{luc(at)}</span>}</>;
const CHIEU: { value: ChoChieu; label: string }[] = [{ value: 'vd', label: 'Người Vận đơn' }, { value: 'sale', label: 'Người lên đơn' }, { value: 'pos', label: 'POS' }];
const LY_DO: Record<string, string> = {
  quaCho17: 'đi qua Chờ xác nhận rồi Vận đơn mới bấm Đã xác nhận', nguoiKhac: 'Đã xác nhận không do Sale, CSKH bấm', mayTu: 'máy tự chuyển, không ai bấm', khongRo: 'không rõ người bấm Đã xác nhận', huy: 'hủy trước khi đóng hàng',
  nhayCoc: 'không đo được vì nhảy qua bước Đang đóng hàng', luiLai: 'bị đưa về bước trước', thieu: 'thiếu lịch sử trên Pancake',
};
export type Loc = { ten: string; nhom: ChoNhom; qua?: boolean; chieu?: ChoChieu; ma?: string };

export function DanhSach({ url, loc, nguong, onClose }: { url: string; loc: Loc; nguong: number; onClose: () => void }) {
  const [offset, setOffset] = useState(0);
  const q = new URLSearchParams({ ds: loc.nhom, offset: String(offset), ...(loc.qua ? { qua: '1' } : {}), ...(loc.chieu ? { chieu: loc.chieu, ma: loc.ma ?? '' } : {}) });
  const { data, error, reload } = useApi<{ tong: number; dons: ChoDonHien[] }>(`${url}&${q}`, { keep: false });
  return (
    <aside id="vd-cho-don" className="mt-4 rounded-xl border border-line p-3" aria-label={loc.ten}>
      <header className="mb-2 flex items-start justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-ink">{loc.ten}{data ? ` · ${vi.format(data.tong)} đơn` : ''}<span className="block text-[12px] font-normal text-ink-3">Chờ lâu nhất xếp trước</span></h3>
        <button type="button" className="tap flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2" aria-label="Đóng danh sách" onClick={onClose}><X size={16} /></button>
      </header>
      {error ? <ErrorBox error={error} onRetry={reload} /> : !data ? <SkeletonTable rows={5} /> : !data.dons.length ? <EmptyState text="Không có đơn" /> : <>
        <TableWrap><table className="tbl compact">
          <thead><tr><Th>Mã đơn</Th><Th>POS</Th><Th hint="Dòng dưới: giờ bấm Đã xác nhận.">Người lên đơn</Th><Th hint="Dòng dưới: giờ chuyển Đang đóng hàng.">Người Vận đơn</Th><Th className="n">Chờ</Th><Th>Trạng thái</Th></tr></thead>
          <tbody>{data.dons.map((d) => <tr key={d.id}><td className="num font-medium">{d.orderId}</td><td>{d.pos}</td><td><Nguoi ten={d.sale} at={d.a} /></td><td><Nguoi ten={d.vd} at={d.b} /></td>
            <td className={`n font-semibold ${(d.phut ?? 0) > nguong ? 'text-bad' : ''}`}>{phut(d.phut)}</td><td>{STATUS_NAMES[d.status] ?? 'Chưa rõ'}</td></tr>)}</tbody>
        </table></TableWrap>
        {data.tong > data.dons.length && <div className="mt-2 flex items-center gap-2 text-[12.5px] text-ink-2">
          <button type="button" className="btn" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 20))}>Trước</button>
          <span className="num">{vi.format(offset + 1)}–{vi.format(offset + data.dons.length)} trên {vi.format(data.tong)}</span>
          <button type="button" className="btn" disabled={offset + data.dons.length >= data.tong} onClick={() => setOffset(offset + 20)}>Tiếp</button></div>}
      </>}
    </aside>
  );
}

function CaiDat({ hienTai, onXong, onBo }: { hienTai: ChoCaiDat; onXong: () => void; onBo: () => void }) {
  const [nguong, setNguong] = useState(String(hienTai.nguong)), [tu, setTu] = useState(gio(hienTai.tu)), [den, setDen] = useState(gio(hienTai.den));
  const [dang, setDang] = useState(false);
  const doi = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const luu = async () => {
    setDang(true);
    try { await apiJson('/api/reports/van-don/cho', 'PUT', { nguong: Number(nguong), tu: doi(tu), den: doi(den) }); toast('Đã lưu ngưỡng và giờ làm.'); onXong(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Không lưu được.', { kind: 'error' }); }
    finally { setDang(false); }
  };
  const o = 'num h-11 rounded-lg border border-line bg-surface px-2 text-[14px] text-ink lg:h-9';
  return (
    <form className="mb-3 flex flex-wrap items-end gap-3 rounded-xl bg-surface-2 p-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
      <label className="grid gap-1 text-[12px] font-semibold text-ink-2">Chờ lâu là quá (phút)<input id="cho-nguong" className={`${o} w-28`} type="number" min={1} max={1440} required value={nguong} onChange={(e) => setNguong(e.target.value)} /></label>
      <label className="grid gap-1 text-[12px] font-semibold text-ink-2">Vận đơn làm từ<input id="cho-tu" className={o} type="time" required value={tu} onChange={(e) => setTu(e.target.value)} /></label>
      <label className="grid gap-1 text-[12px] font-semibold text-ink-2">Tới<input id="cho-den" className={o} type="time" required value={den} onChange={(e) => setDen(e.target.value)} /></label>
      <button type="submit" className="btn pri" disabled={dang}>Lưu</button><button type="button" className="btn" onClick={onBo}>Bỏ</button>
    </form>
  );
}

/** Chữ ngắn của các nhóm không đo được, cho giao diện gọn. */
const LY_DO_GON: Record<string, string> = { quaCho17: 'Qua Chờ xác nhận', nguoiKhac: 'Người khác bấm', mayTu: 'Máy tự chuyển', khongRo: 'Không rõ người', huy: 'Đã hủy', nhayCoc: 'Nhảy bước', luiLai: 'Lùi bước', thieu: 'Thiếu lịch sử' };

export function ChoXacNhanCard({ url, period, owner }: { /** Đường báo cáo kèm kỳ, POS, team. */ url: string; period: string; owner: boolean }) {
  const { data, loading, error, reload } = useApi<ChoBaoCao>(url, { keep: true });
  const [chieu, setChieu] = useState<ChoChieu>('vd');
  const [mo, setMo] = useState<{ url: string; loc: Loc } | null>(null);
  const [sua, setSua] = useState(false);
  const loc = mo?.url === url ? mo.loc : null; // đổi kỳ hay POS thì đóng danh sách cũ
  const xem = (l: Loc) => { setMo({ url, loc: l }); window.setTimeout(() => document.getElementById('vd-cho-don')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); };
  const c = data?.caiDat, boRa = data ? BO_RA.filter((k) => data.dem[k]) : [];
  const the = data && c ? [
    { ten: 'Thường chờ (trung vị)', so: phut(data.tong.giua), ghi: `Một nửa số đơn chờ ít hơn. Tính trên ${vi.format(data.tong.don)} đơn`, loc: { ten: 'Đơn đã có đủ hai mốc, bấm trong giờ làm', nhom: 'xong' as const } },
    { ten: 'Trung bình', so: phut(data.tong.trungBinh), ghi: `Lâu nhất ${phut(data.tong.lauNhat)}`, loc: { ten: 'Đơn đã có đủ hai mốc, bấm trong giờ làm', nhom: 'xong' as const } },
    { ten: `Đơn chờ quá ${c.nguong} phút`, so: vi.format(data.tong.qua), ghi: `Trên ${vi.format(data.tong.don)} đơn`, xau: data.tong.qua > 0, loc: { ten: `Đơn chờ quá ${c.nguong} phút`, nhom: 'xong' as const, qua: true } },
    { ten: 'Đơn đang chờ', so: vi.format(data.dangCho.don), ghi: `Lúc ${luc(data.luc)}, ${vi.format(data.dangCho.qua)} đơn đã quá ${c.nguong} phút`, xau: data.dangCho.qua > 0, loc: { ten: 'Đơn đang chờ Vận đơn xác nhận', nhom: 'dangCho' as const } },
  ] : [];
  return (
    <ChartCard id="vd-cho-xac-nhan" icon={Clock} title={TOI_GIAN ? 'Thời gian chờ' : 'Thời gian chờ Vận đơn xác nhận'} loading={loading && !data}
      info="Web chỉ biết lúc đổi trạng thái trên Pancake, không biết lúc nhấc máy gọi. Bốn số lớn và bảng chỉ tính đơn bấm trong giờ làm của Vận đơn; đơn bấm ngoài giờ để riêng."
      subtitle={TOI_GIAN ? `Từ lúc Sale, CSKH bấm “Đã xác nhận” tới lúc Vận đơn chuyển “Đang đóng hàng”. Đơn vào Chờ xác nhận hoặc Đã xác nhận ${period}, POS đang chọn` : undefined}
      action={owner && c ? <button type="button" className="btn" aria-expanded={sua} onClick={() => setSua(!sua)}><Settings2 size={14} />Ngưỡng, giờ làm</button> : undefined}>
      {error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data || !c ? null : <>
        {sua && <CaiDat hienTai={c} onBo={() => setSua(false)} onXong={() => { setSua(false); reload(); }} />}
        {TOI_GIAN ? <>
          <HangSo ds={[
            { ten: 'Thường chờ', so: phut(data.tong.giua), goi: `Một nửa số đơn chờ ít hơn số này. ${vi.format(data.tong.don)} đơn bấm trong giờ làm ${gio(c.tu)}–${gio(c.den)}.`, onClick: () => xem(the[0].loc) },
            { ten: 'Trung bình', so: phut(data.tong.trungBinh), onClick: () => xem(the[1].loc) }, { ten: 'Lâu nhất', so: phut(data.tong.lauNhat), onClick: () => xem(the[1].loc) },
            { ten: `Quá ${c.nguong} phút`, so: <span className={data.tong.qua ? 'text-bad' : ''}>{vi.format(data.tong.qua)}</span>, goi: `Trên ${vi.format(data.tong.don)} đơn.`, onClick: () => xem(the[2].loc) },
            { ten: 'Đang chờ', so: vi.format(data.dangCho.don), goi: `Lúc ${luc(data.luc)}, ${vi.format(data.dangCho.qua)} đơn đã quá ${c.nguong} phút.`, onClick: () => xem(the[3].loc) },
            { ten: 'Ngoài giờ', so: vi.format(data.ngoaiGio.don), goi: `Bấm Đã xác nhận ngoài giờ làm, để riêng. Thường chờ ${phut(data.ngoaiGio.giua)}.`, onClick: data.ngoaiGio.don ? () => xem({ ten: 'Đơn bấm Đã xác nhận ngoài giờ làm', nhom: 'ngoaiGio' }) : undefined },
          ]} />
          {(boRa.length > 0 || data.khongGio > 0) && <div className="tg-hang-nut mt-3"><span className="text-[12px] text-ink-3">Không tính</span>
            {boRa.map((k) => <button key={k} type="button" className="tg-vien-nho" title={`Đơn ${LY_DO[k]}`} onClick={() => xem({ ten: `Đơn ${LY_DO[k]}`, nhom: k })}>{LY_DO_GON[k]} <b className="num">{vi.format(data.dem[k])}</b></button>)}
            {data.khongGio > 0 && <span className="tg-vien-nho" title="Đơn tạo trong kỳ không có giờ xác nhận nào">Thiếu giờ <b className="num">{vi.format(data.khongGio)}</b></span>}</div>}
        </> : <>
        <ChuThich className="mb-3 text-[12.5px] text-ink-2">Từ lúc Sale, CSKH bấm “Đã xác nhận” tới lúc Vận đơn chuyển “Đang đóng hàng”. Đơn vào Chờ xác nhận hoặc Đã xác nhận {period}, POS đang chọn.</ChuThich>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {the.map((t) => <button key={t.ten} type="button" onClick={() => xem(t.loc)} className="flex flex-col rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-primary">
            <span className="block text-[12.5px] font-semibold text-ink-2">{t.ten}</span><b className={`num block text-[22px] leading-tight ${t.xau ? 'text-bad' : 'text-ink'}`}>{t.so}</b><span className="block text-[12px] text-ink-3">{t.ghi}</span></button>)}
        </div>
        <p className="mt-3 text-[12.5px] text-ink-2">
          Giờ làm {gio(c.tu)}–{gio(c.den)}. {data.ngoaiGio.don ? <><button type="button" className="tap underline" onClick={() => xem({ ten: 'Đơn bấm Đã xác nhận ngoài giờ làm', nhom: 'ngoaiGio' })}>{vi.format(data.ngoaiGio.don)} đơn bấm ngoài giờ</button> để riêng, thường chờ {phut(data.ngoaiGio.giua)}.</> : 'Không có đơn bấm ngoài giờ.'}
        </p>
        {(boRa.length > 0 || data.khongGio > 0) && <p className="mt-1 text-[12.5px] text-ink-2">Không tính vào số trên: {boRa.map((k, i) => <span key={k}>{i ? '; ' : ''}<button type="button" className="tap underline" onClick={() => xem({ ten: `Đơn ${LY_DO[k]}`, nhom: k })}>{vi.format(data.dem[k])} đơn {LY_DO[k]}</button></span>)}{data.khongGio > 0 ? `${boRa.length ? '; ' : ''}${vi.format(data.khongGio)} đơn tạo trong kỳ không có giờ xác nhận nào` : ''}.</p>}
        </>}
        <div className="mb-2 mt-4 flex flex-wrap items-center gap-2"><span hidden={TOI_GIAN} className="text-xs font-semibold text-ink-2">Xem theo</span><SegmentedControl<ChoChieu> ariaLabel="Thời gian chờ xem theo" size="sm" value={chieu} onChange={setChieu} options={CHIEU} /></div>
        {!data[chieu].length ? <EmptyState text="Chưa có đơn đủ hai mốc trong kỳ" /> : <TableWrap stickyFirst><table className="tbl compact">
          <thead><tr><Th>{CHIEU.find((x) => x.value === chieu)!.label}</Th><Th className="n">Số đơn</Th><Th className="n" hint="Trung vị: một nửa số đơn chờ ít hơn số này.">Thường chờ</Th><Th className="n">Trung bình</Th><Th className="n">Lâu nhất</Th><Th className="n">Quá {c.nguong} phút</Th></tr></thead>
          <tbody>{data[chieu].map((r) => {
            const l: Loc = { ten: `Đơn của ${r.ten}`, nhom: 'xong', chieu, ma: r.ma };
            return <tr key={r.ma}><td><button type="button" className="tap text-left font-semibold hover:underline" onClick={() => xem(l)}>{r.ten}</button></td><td className="n">{vi.format(r.don)}</td>
              <td className={`n font-semibold ${r.giua! > c.nguong ? 'text-bad' : ''}`}>{phut(r.giua)}</td><td className="n">{phut(r.trungBinh)}</td><td className="n">{phut(r.lauNhat)}</td>
              <td className="n">{r.qua ? <button type="button" className="tap font-semibold text-bad hover:underline" onClick={() => xem({ ...l, ten: `Đơn của ${r.ten} chờ quá ${c.nguong} phút`, qua: true })}>{vi.format(r.qua)}</button> : 0}</td></tr>;
          })}</tbody>
        </table></TableWrap>}
        {loc && <DanhSach key={JSON.stringify(loc)} url={url} loc={loc} nguong={c.nguong} onClose={() => setMo(null)} />}
      </>}
    </ChartCard>
  );
}
