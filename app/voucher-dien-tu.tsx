'use client';

// Voucher điện tử CSKH gửi khách qua Zalo (docs/plans/2027-01-02-voucher-dien-tu): tạo và gắn cho khách, ảnh hai mặt để chép hoặc tải, danh sách, loại voucher.
// Ai thấy khách nào, tạo được hay không, chữ báo đỏ đều do máy chủ quyết (lib/voucher/dien-tu-viec.ts).
import { useEffect, useState, type ReactNode } from 'react';
import { CalendarClock, CalendarPlus, Copy, Download, Hourglass, Image as AnhIcon, Pencil, Plus, Share2, Ticket, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { chuMuc, docMuc, tien, type MucGiam } from '@/lib/voucher/muc-giam';
import type { KetQuaTao, LoaiXem, TinhTrangDt, TrangDienTu, VoucherDt } from '@/lib/voucher/dien-tu-viec';
import type { Loi } from '@/lib/voucher/thao-tac';
import type { KetQuaDinh } from '@/lib/voucher/thao-tac-dinh';
import { addDays } from '@/lib/shared/report-time';
import { apiJson } from './api-fetch';
import { useXemTrang } from './quyen-xem';
import { DsThanh, ONho, The, TheLon } from './tg/manh';
import { EmptyState, ErrorBox, InfoTip, SkeletonKpis, StatusChip, dmy, toast, vi, type Tone } from './ui-kit';
import { useApi } from './use-api';
import { LichSu, NutGo, TimKhachO, type KhachChon } from './voucher-dinh';
import { KetQua, O_NHAP, cauLoi, chep } from './voucher-chung';

const ngayDu = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const NHAN = 'grid min-w-0 gap-1 text-[13px] font-semibold text-ink-2';
const DUONG = '/api/voucher/dien-tu';
const THU_TU = ['dang', 'chua_toi', 'het'], xepLoai = (ds: LoaiXem[]) => [...ds].sort((a, b) => THU_TU.indexOf(a.tt) - THU_TU.indexOf(b.tt));
const taoDuoc = (t: TrangDienTu) => xepLoai(t.loai.filter((l) => l.tt !== 'het' && l.coForm));

// ----- Ảnh voucher -----

const MAT = [['truoc', 'Mặt trước'], ['sau', 'Mặt sau']] as const;
type Mat = (typeof MAT)[number][0];
/** Ảnh hai mặt kèm nút chép, tải, chia sẻ. Web không tự gửi Zalo: nhân viên dán vào khung chat. */
export function AnhVoucher({ v }: { v: VoucherDt }) {
  const [anh, setAnh] = useState<Partial<Record<Mat, Blob>>>({}), [xem, setXem] = useState<Partial<Record<Mat, string>>>({}), [loi, setLoi] = useState(''), [lan, setLan] = useState(0);
  useEffect(() => {
    let bo = false;
    const url: string[] = [];
    for (const [mat] of MAT) void fetch(`${DUONG}/anh?to=${encodeURIComponent(v.to)}&mat=${mat}`, { cache: 'no-store' }).then(async (r) => {
      if (!r.ok) throw new Error('Chưa mở được ảnh.');
      const b = await r.blob();
      if (bo) return;
      const u = URL.createObjectURL(b); url.push(u);
      setAnh((x) => ({ ...x, [mat]: b })); setXem((x) => ({ ...x, [mat]: u }));
    }).catch((e: unknown) => { if (!bo) setLoi(cauLoi(e)); });
    return () => { bo = true; for (const u of url) URL.revokeObjectURL(u); };
  }, [v.to, lan]);
  const tenTep = (mat: Mat) => `voucher-${v.ma}-${mat === 'truoc' ? '1' : '2'}.png`, tep = () => MAT.flatMap(([m]) => (anh[m] ? [new File([anh[m]], tenTep(m), { type: 'image/png' })] : [])), du = !!anh.truoc && !!anh.sau;
  // Chia sẻ thẳng sang Zalo chỉ có trên điện thoại; máy tính thì chép rồi dán.
  const chiaSe = du && window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: tep() });
  const chepAnh = async (m: Mat) => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': anh[m]! })]); toast('Đã chép, dán vào Zalo'); } catch { toast('Máy không cho chép ảnh. Bấm Tải ảnh.', { kind: 'error' }); }
  };
  const tai = () => { for (const [m] of MAT) if (xem[m]) { const a = document.createElement('a'); a.href = xem[m]; a.download = tenTep(m); a.click(); } };
  const gui = async () => { try { await navigator.share({ files: tep() }); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) toast('Chưa chia sẻ được. Bấm Tải ảnh.', { kind: 'error' }); } };
  if (loi) return <ErrorBox error={loi} onRetry={() => { setLoi(''); setLan(lan + 1); }} />;
  return (
    <div className="grid min-w-0 gap-3">
      <div className="grid grid-cols-2 gap-3">
        {MAT.map(([m, ten]) => (
          <figure key={m} className="grid min-w-0 justify-items-center gap-2">
            {/* eslint-disable-next-line next/no-img-element */}
            {xem[m] ? <img src={xem[m]} alt={`${ten} voucher ${v.ma}`} width={1080} height={1720} className="h-auto w-full max-w-[250px] rounded-xl" /> : <span className="skel aspect-[1080/1720] w-full max-w-[250px] !rounded-xl" />}
            <Button size="sm" variant="outline" disabled={!anh[m]} onClick={() => void chepAnh(m)}><Copy aria-hidden="true" />Chép {ten.toLowerCase()}</Button>
          </figure>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {chiaSe && <Button onClick={() => void gui()}><Share2 aria-hidden="true" />Chia sẻ</Button>}
        <Button variant={chiaSe ? 'outline' : 'default'} disabled={!du} onClick={tai}><Download aria-hidden="true" />Tải ảnh</Button>
        <Button variant="outline" onClick={() => void chep(v.ma, 'Đã chép mã')}><Copy aria-hidden="true" />Chép mã</Button>
      </div>
    </div>
  );
}
const KhungLon = ({ tieuDe, phu, dong, rong, children }: { tieuDe: ReactNode; phu?: ReactNode; rong?: boolean; dong: () => void; children: ReactNode }) => (
  <Dialog open onOpenChange={(o) => { if (!o) dong(); }}>
    <DialogContent className={`max-h-[calc(100dvh-1.5rem)] auto-rows-max gap-3 overflow-y-auto ${rong ? 'sm:max-w-3xl' : 'sm:max-w-xl'}`}>
      <div className="pr-8"><DialogTitle>{tieuDe}</DialogTitle><DialogDescription className={phu ? 'mt-1 text-[13px]' : 'sr-only'}>{phu ?? 'Voucher điện tử'}</DialogDescription></div>
      {children}
    </DialogContent>
  </Dialog>
);
const phuVoucher = (v: VoucherDt) => <>{v.ma} · {v.loai} · {ngayDu(v.tu)} đến {ngayDu(v.han)}</>;

// ----- Tạo -----

/** Chọn khách, chọn loại, tạo, ra ảnh. `khach` = mở từ hồ sơ khách, khỏi chọn lại. */
export function TaoVoucher({ khach, t: san, dong, xong }: { khach?: KhachChon; t?: TrangDienTu; dong: () => void; xong?: () => void }) {
  const [t, setT] = useState<TrangDienTu | null>(san ?? null), [chon, setChon] = useState<KhachChon | null>(khach ?? null), [bo, setBo] = useState<number | null>(null), [dang, setDang] = useState(false), [kq, setKq] = useState<KetQuaTao | null>(null), [loi, setLoi] = useState('');
  useEffect(() => { if (!san) void apiJson<TrangDienTu>(DUONG).then(setT, (e: unknown) => setLoi(cauLoi(e))); }, [san]);
  const loai = t ? taoDuoc(t) : [], dangChay = loai.filter((l) => l.tt === 'dang'), san1 = loai.length === 1 ? loai : dangChay, id = bo ?? (san1.length === 1 ? san1[0].id : null);
  const tao = async () => {
    if (!chon || id === null || dang) return;
    setDang(true); setLoi('');
    try { const r = await apiJson<KetQuaTao>(DUONG, 'POST', { bo: id, ...chon.gui }); setKq(r); if (r.ok) xong?.(); } catch (e) { setLoi(cauLoi(e)); }
    setDang(false);
  };
  const v = kq?.voucher;
  if (v) return (
    <KhungLon tieuDe={kq.tieuDe} phu={phuVoucher(v)} dong={dong}>
      {!kq.moi && <KetQua mau={kq.mau} tieuDe={v.tt === 'da_dung' ? 'Đã dùng' : 'Voucher đã tạo trước đó'} dong={kq.dong} />}
      {v.tt !== 'da_dung' && <AnhVoucher v={v} />}
    </KhungLon>
  );
  return (
    <KhungLon tieuDe="Tạo voucher" dong={dong}>
      {t && (!t.tao || !loai.length) ? <KetQua mau="luu_y" tieuDe={t.tao ? 'Chưa có loại voucher đang chạy' : 'Đang tạm ngừng tạo voucher mới'} dong={[]} /> : <>
        <TimKhachO chon={chon} setChon={(k) => { setChon(k); setKq(null); }} khoa={dang} coDinh={!!khach} />
        {loai.length > 1 && <fieldset aria-label="Loại voucher" className="flex flex-wrap gap-2">{loai.map((l) => <Button key={l.id} size="sm" aria-pressed={id === l.id} variant={id === l.id ? 'default' : 'outline'} onClick={() => setBo(l.id)}>{l.ten}</Button>)}</fieldset>}
        {id !== null && <LoaiTom l={loai.find((l) => l.id === id)!} />}
        {kq && <KetQua mau={kq.mau} tieuDe={kq.tieuDe} dong={kq.dong} />}
        {loi && <p role="alert" className="text-[13px] text-bad">{loi}</p>}
        <Button className="h-11" disabled={!t || !chon || id === null || dang} onClick={() => void tao()}>{dang ? 'Đang tạo…' : 'Tạo'}</Button>
      </>}
    </KhungLon>
  );
}
const LoaiTom = ({ l }: { l: LoaiXem }) => (
  <div className="grid gap-1 rounded-xl bg-surface-2 px-3 py-2.5 text-[13px] text-ink-2">
    <span className="flex justify-between gap-2"><b className="text-ink">{l.ten}</b><span className="num">{ngayDu(l.tu)} đến {ngayDu(l.han)}</span></span>
    {l.muc.map((m) => <span key={m.tu} className="flex justify-between gap-2"><span>{chuMuc(m)}</span><b className="num text-ink">{tien(m.giam)}</b></span>)}
    {l.qua && <span>{l.qua}</span>}
  </div>
);
/** Nút ở hồ sơ khách. Tài khoản chưa được mở trang Voucher thì không có nút. */
export function NutVoucherKhach({ ten, sdt, gui }: { ten: string; sdt: string; gui: KhachChon['gui'] }) {
  const [mo, setMo] = useState(false), xem = useXemTrang('voucher');
  if (!xem) return null;
  return <><button type="button" className="btn sm" onClick={() => setMo(true)}><Ticket size={13} aria-hidden="true" />Tạo voucher</button>{mo && <TaoVoucher khach={{ ten: ten || 'Khách chưa có tên', phu: sdt, don: [], gui }} dong={() => setMo(false)} />}</>;
}

// ----- Danh sách -----

const TT: Record<TinhTrangDt, { ten: string; mau: Tone }> = { chua_toi: { ten: 'Chưa tới ngày', mau: 'gray' }, chua_dung: { ten: 'Chưa dùng', mau: 'lime' }, da_dung: { ten: 'Đã dùng', mau: 'green' }, qua_han: { ten: 'Quá hạn', mau: 'orange' }, huy: { ten: 'Đã huỷ', mau: 'gray' } };
type Loc = 'tat' | 'chua' | 'sap' | 'da_dung' | 'cho' | 'sai' | 'qua_han' | 'huy';
/** Còn dùng được nhưng chỉ còn chừng này ngày: nên nhắc khách. */
const SAP = 7;
const LOC: { id: Loc; nhan: string; dung: (v: VoucherDt, homNay: string) => boolean }[] = [
  { id: 'tat', nhan: 'Tất cả', dung: () => true }, { id: 'chua', nhan: 'Chưa dùng', dung: (v) => v.tt === 'chua_dung' || v.tt === 'chua_toi' }, { id: 'sap', nhan: 'Sắp hết hạn', dung: (v, n) => v.tt === 'chua_dung' && v.han <= addDays(n, SAP - 1) },
  { id: 'da_dung', nhan: 'Đã dùng', dung: (v) => v.tt === 'da_dung' }, { id: 'cho', nhan: 'Chờ đơn', dung: (v) => v.choDon },
  { id: 'sai', nhan: 'Dùng sai khách', dung: (v) => v.saiKhach }, { id: 'qua_han', nhan: 'Quá hạn', dung: (v) => v.tt === 'qua_han' }, { id: 'huy', nhan: 'Đã huỷ', dung: (v) => v.tt === 'huy' },
];
const demLoc = (t: TrangDienTu, id: Loc) => { const { dung } = LOC.find((l) => l.id === id)!; return t.ds.filter((v) => dung(v, t.homNay)).length; };
const chuan = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const COT = 'lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_92px] lg:gap-x-3';

function NutHuy({ to, xong }: { to: string; xong: () => void }) {
  const [hoi, setHoi] = useState(false), [dang, setDang] = useState(false);
  const huy = async () => {
    setDang(true);
    try { const r = await apiJson<Loi & { ok: boolean }>(`${DUONG}/huy`, 'POST', { to }); toast([r.tieuDe, ...r.dong].join('. '), r.ok ? undefined : { kind: 'error' }); xong(); } catch (e) { toast(cauLoi(e), { kind: 'error' }); }
    setDang(false); setHoi(false);
  };
  return hoi ? <><Button size="sm" variant="destructive" disabled={dang} onClick={() => void huy()}>{dang ? 'Đang huỷ…' : 'Huỷ thật'}</Button><Button size="sm" variant="ghost" disabled={dang} onClick={() => setHoi(false)}>Thôi</Button></> : <Button size="sm" variant="outline" onClick={() => setHoi(true)}>Huỷ voucher</Button>;
}
function Dong({ v, mo, bam, xemAnh, tai }: { v: VoucherDt; mo: boolean; bam: () => void; xemAnh: () => void; tai: (r?: KetQuaDinh) => void }) {
  const t = TT[v.tt];
  return (
    <li>
      <button type="button" aria-expanded={mo} onClick={bam} className={`flex w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg px-1 py-2.5 text-left text-[13px] text-ink-2 hover:bg-surface-2 lg:px-3 ${COT}`}>
        <span className="min-w-0 flex-[1_1_60%]"><b className="text-[14px] text-ink">{v.khach}</b> <span className="whitespace-nowrap tabular-nums">{v.sdt}</span></span>
        <span className="flex min-w-0 flex-wrap gap-1"><StatusChip tone={t.mau} className="!text-[12px]">{t.ten}</StatusChip>{v.saiKhach && <StatusChip tone="red" className="!text-[12px]">Sai khách</StatusChip>}</span>
        <span className="tabular-nums">{v.ma}</span>
        <span className="min-w-0">{v.don ? `Đơn ${v.don.so}` : v.choDon ? 'Chờ đơn' : v.loai}</span>
        <span className="min-w-0">{v.ai}</span>
        <span className="tabular-nums text-ink-3">{v.gio} {dmy(v.ngay).slice(0, 5)}</span>
      </button>
      {mo && (
        <div className="mb-2.5 grid gap-2.5 rounded-xl bg-surface-2 p-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {v.coAnh && (v.tt === 'chua_dung' || v.tt === 'chua_toi') && <Button size="sm" onClick={xemAnh}><AnhIcon aria-hidden="true" />Mở ảnh gửi lại</Button>}
            {v.huyDuoc && <NutHuy to={v.to} xong={() => tai()} />}
            {v.goDuoc && <NutGo nhan="Bỏ dùng" to={v.to} xong={tai} />}
            {v.don?.link && <a className="link font-semibold" href={v.don.link} target="_blank" rel="noreferrer">Mở đơn {v.don.so}</a>}
            <span className="text-ink-3">{v.loai} · {ngayDu(v.tu)} đến {ngayDu(v.han)} · {v.tenPos}</span>
          </div>
          <LichSu key={`${v.tt}`} to={v.to} />
        </div>
      )}
    </li>
  );
}
function DanhSach({ t, loc, setLoc, tai }: { t: TrangDienTu; loc: Loc; setLoc: (l: Loc) => void; tai: (r?: KetQuaDinh) => void }) {
  const [q, setQ] = useState(''), [mo, setMo] = useState(''), [xem, setXem] = useState(15), [anh, setAnh] = useState<VoucherDt | null>(null);
  const chu = chuan(q.trim()), { dung } = LOC.find((l) => l.id === loc)!, ds = t.ds.filter((v) => dung(v, t.homNay)).filter((v) => !chu || chuan(`${v.khach} ${v.ma} ${v.sdt} ${v.ai ?? ''} ${v.don?.so ?? ''}`).includes(chu));
  return (
    <section id="voucher-dien-tu-ds" aria-label="Voucher đã tạo" className="tg-the tg-tab min-w-0 scroll-mt-20">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Lọc voucher" className="tg-cong-tac !mb-0">{LOC.filter((l) => l.id === loc || ['tat', 'chua', 'da_dung'].includes(l.id) || demLoc(t, l.id) > 0).map((l) => <button key={l.id} type="button" role="tab" aria-selected={loc === l.id} onClick={() => { setLoc(l.id); setXem(15); }}>{l.nhan}</button>)}</div>
        <input className={`${O_NHAP} !h-9 !rounded-full !text-[13.5px] sm:!w-[220px]`} type="search" aria-label="Tìm trong danh sách" placeholder="Tên, mã, số đơn" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!ds.length ? <EmptyState text={t.ds.length ? 'Không có voucher nào.' : 'Chưa tạo voucher nào.'} /> : <>
        <div aria-hidden="true" className={`hidden rounded-lg bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink-3 ${COT}`}><span>Khách</span><span>Tình trạng</span><span>Mã</span><span>Đơn, loại</span><span>Người tạo</span><span>Ngày tạo</span></div>
        <ul className="divide-y divide-line">{ds.slice(0, xem).map((v) => <Dong key={v.to} v={v} mo={mo === v.to} bam={() => setMo(mo === v.to ? '' : v.to)} xemAnh={() => setAnh(v)} tai={tai} />)}</ul>
        {ds.length > xem && <Button variant="outline" className="mt-2 w-full" onClick={() => setXem(xem + 30)}>Xem thêm {vi.format(ds.length - xem)}</Button>}
      </>}
      {anh && <KhungLon tieuDe={anh.khach} phu={phuVoucher(anh)} dong={() => setAnh(null)}><AnhVoucher v={anh} /></KhungLon>}
    </section>
  );
}

// ----- Loại voucher (chủ hệ thống) -----

type MucNhap = { tu: string; tuHon: boolean; den: string; denHet: boolean; giam: string };
const so = (s: string) => { const c = s.replace(/\D/g, ''); return c ? vi.format(Number(c)) : ''; }, soThat = (s: string) => Number(s.replace(/\D/g, ''));
const raNhap = (m: MucGiam): MucNhap => ({ tu: vi.format(m.tu), tuHon: m.tuHon, den: m.den === null ? '' : vi.format(m.den), denHet: m.denHet, giam: vi.format(m.giam) });
const docTep = (f: File) => new Promise<string>((ok, hong) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => hong(new Error('Không đọc được hình.')); r.readAsDataURL(f); });
function SuaLoai({ l, homNay, dong, xong }: { l: LoaiXem | null; homNay: string; dong: () => void; xong: () => void }) {
  const [ten, setTen] = useState(l?.ten ?? ''), [dau, setDau] = useState(l?.dau ?? ''), [tu, setTu] = useState(l?.tu ?? homNay), [han, setHan] = useState(l?.han ?? ''), [qua, setQua] = useState(l?.qua ?? '');
  const [muc, setMuc] = useState<MucNhap[]>(l ? l.muc.map(raNhap) : [{ tu: '', tuHon: false, den: '', denHet: false, giam: '' }]), [hinh, setHinh] = useState<{ truoc?: string; sau?: string }>({}), [dang, setDang] = useState(false), [loi, setLoi] = useState('');
  const sua = (i: number, x: Partial<MucNhap>) => setMuc(muc.map((m, j) => (j === i ? { ...m, ...x } : m)));
  const gon = muc.filter((m) => m.tu || m.den || m.giam).map((m): MucGiam => ({ tu: soThat(m.tu), tuHon: m.tuHon, den: m.den ? soThat(m.den) : null, denHet: m.denHet, giam: soThat(m.giam) })), sai = gon.length > 0 && !docMuc(gon);
  const luu = async () => {
    setDang(true); setLoi('');
    try { await apiJson(`${DUONG}/loai`, 'POST', { ...(l ? { id: l.id } : { dau }), ten, tu, han, qua, muc: gon, ...hinh }); toast('Đã lưu'); xong(); dong(); } catch (e) { setLoi(cauLoi(e)); setDang(false); }
  };
  const Nut2 = ({ bat, ds, bam }: { bat: boolean; ds: [string, string]; bam: (b: boolean) => void }) => <button type="button" className="h-[46px] shrink-0 whitespace-nowrap rounded-xl bg-surface-2 px-2.5 text-[13px] font-semibold text-ink-2 hover:bg-surface-3" title="Bấm để đổi" onClick={() => bam(!bat)}>{ds[bat ? 1 : 0]}</button>;
  return (
    <KhungLon tieuDe={l ? 'Sửa loại voucher' : 'Thêm loại voucher'} dong={dong} rong>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); void luu(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={NHAN}>Tên<input className={O_NHAP} value={ten} maxLength={60} required onChange={(e) => setTen(e.target.value)} /></label>
          <label className={NHAN}><span>Phần đầu mã<InfoTip text="Đứng trước 6 ký tự ngẫu nhiên. Tạo xong không đổi được." className="ml-1 inline-grid align-middle" /></span><input className={O_NHAP} value={dau} disabled={!!l} placeholder="AB12-" required onChange={(e) => setDau(e.target.value.toUpperCase())} /></label>
          <label className={NHAN}>Từ ngày<input className={O_NHAP} type="date" value={tu} required onChange={(e) => setTu(e.target.value)} /></label>
          <label className={NHAN}>Đến hết ngày<input className={O_NHAP} type="date" value={han} min={tu} required onChange={(e) => setHan(e.target.value)} /></label>
        </div>
        <fieldset className="grid gap-2"><legend className="mb-1 text-[13px] font-semibold text-ink-2">Giảm theo giá trị đơn (đồng)<InfoTip text="Khoảng không có mức nào thì không giảm. Ô Đến để trống là không có trần." className="ml-1 inline-grid align-middle" /></legend>
          {muc.map((m, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 max-sm:[&>span:not(:nth-child(3))]:col-span-2 border-b border-line pb-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_auto] sm:border-0 sm:pb-0">
              <span className="flex min-w-0 gap-1"><Nut2 bat={m.tuHon} ds={['Từ', 'Trên']} bam={(b) => sua(i, { tuHon: b })} /><input className={O_NHAP} inputMode="numeric" aria-label={`Mức ${i + 1}: từ`} value={m.tu} onChange={(e) => sua(i, { tu: so(e.target.value) })} /></span>
              <span className="flex min-w-0 gap-1"><Nut2 bat={m.denHet} ds={['Đến dưới', 'Đến hết']} bam={(b) => sua(i, { denHet: b })} /><input className={O_NHAP} inputMode="numeric" aria-label={`Mức ${i + 1}: đến`} value={m.den} onChange={(e) => sua(i, { den: so(e.target.value) })} /></span>
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink-2">Giảm<input className={O_NHAP} inputMode="numeric" aria-label={`Mức ${i + 1}: giảm`} value={m.giam} onChange={(e) => sua(i, { giam: so(e.target.value) })} /></span>
              <Button size="sm" variant="ghost" className="justify-self-end" onClick={() => setMuc(muc.filter((_, j) => j !== i))}>Bỏ</Button>
            </div>
          ))}
          <Button size="sm" variant="outline" className="justify-self-start" onClick={() => setMuc([...muc, { tu: '', tuHon: false, den: '', denHet: false, giam: '' }])}><Plus aria-hidden="true" />Thêm mức</Button>
          {sai && <p role="alert" className="text-[13px] text-bad">Các mức chưa đúng hoặc chồng nhau.</p>}
        </fieldset>
        <label className={NHAN}>Quà tặng (nếu có)<input className={O_NHAP} value={qua} maxLength={80} onChange={(e) => setQua(e.target.value)} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          {MAT.map(([m, nhan]) => <label key={m} className={NHAN}><span>Hình {nhan.toLowerCase()}<InfoTip text="PNG 1080 x 1720, để trống chỗ tên khách, mã và QR." className="ml-1 inline-grid align-middle" /></span><input type="file" accept="image/png" className="w-full min-w-0 text-[13px] font-normal" onChange={(e) => { const f = e.target.files?.[0]; if (f) void docTep(f).then((s) => setHinh((h) => ({ ...h, [m]: s })), (x: unknown) => setLoi(cauLoi(x))); }} />{l?.coForm && !hinh[m] && <span className="font-normal text-ink-3">Đang dùng hình cũ</span>}</label>)}
        </div>
        {loi && <p role="alert" className="text-[13px] text-bad">{loi}</p>}
        <Button type="submit" className="h-11" disabled={dang || sai}>{dang ? 'Đang lưu…' : 'Lưu'}</Button>
      </form>
    </KhungLon>
  );
}

// ----- Phần "Điện tử" của trang Voucher -----

/** Nút tạo ở hàng đầu trang. */
export function NutTao({ t, xong }: { t: TrangDienTu; xong: () => void }) {
  const [tao, setTao] = useState(false);
  return <><Button className="h-12 shrink-0" disabled={!t.tao || !taoDuoc(t).length} onClick={() => setTao(true)}><Plus aria-hidden="true" />Tạo voucher</Button>{tao && <TaoVoucher t={t} dong={() => setTao(false)} xong={xong} />}</>;
}
export function DienTu({ t, error, reload }: { t: TrangDienTu | null; error: string | null; reload: () => void }) {
  const [loc, setLoc] = useState<Loc>('tat'), [sua, setSua] = useState<LoaiXem | 'moi' | null>(null);
  if (!t) return error ? <ErrorBox error={error} onRetry={reload} /> : <SkeletonKpis count={4} />;
  const mo = (l: Loc) => { setLoc(l); document.getElementById('voucher-dien-tu-ds')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, { tong } = t, nay = t.ds.filter((v) => v.ngay === t.homNay).length, sap = demLoc(t, 'sap');
  const tai = (r?: KetQuaDinh) => { if (r) toast([r.tieuDe, ...r.dong].join('. '), r.ok ? undefined : { kind: 'error' }); reload(); };
  const thanh = ([['chua', 'Chưa dùng', tong.chuaDung], ['da_dung', 'Đã dùng', tong.daDung], ['qua_han', 'Quá hạn', tong.quaHan], ['huy', 'Đã huỷ', tong.huy]] as const).filter(([k, , n]) => n > 0 || k === 'chua' || k === 'da_dung');
  return (
    <>
      <div className="tg-luoi tg-hs-luoi"><div className="tg-hang1">
        <TheLon icon={Ticket} ten="Đã tạo" so={vi.format(tong.tao)} kem="voucher" i={t.sua ? undefined : 'Voucher của khách bạn được xem và voucher bạn tạo.'}>
          <div className="tg-mot rong mt-auto"><DsThanh ds={thanh.map(([k, ten, n]) => ({ key: k, ten, so: vi.format(n), ti: tong.tao ? n / tong.tao * 100 : 0, dam: true, onClick: () => mo(k) }))} /></div>
        </TheLon>
        <ONho icon={CalendarPlus} ten="Tạo hôm nay" so={vi.format(nay)} onClick={() => mo('tat')} />
        <ONho icon={UserX} ten="Dùng sai khách" so={vi.format(tong.saiKhach)} lop={tong.saiKhach ? 'text-bad' : ''} goi="Mã cấp cho khách này mà dùng cho khách khác." onClick={() => mo('sai')} />
        <ONho icon={Hourglass} ten="Chờ đơn" so={vi.format(demLoc(t, 'cho'))} goi="Đã bấm dùng, đơn của khách chưa về web." onClick={() => mo('cho')} />
        <ONho icon={CalendarClock} ten="Sắp hết hạn" so={vi.format(sap)} goi={`Chưa dùng, còn ${SAP} ngày trở xuống. Nên nhắc khách.`} onClick={() => mo('sap')} />
        <The lop="tg-viec" ten="Loại voucher" phai={t.sua ? <Button size="sm" variant="ghost" onClick={() => setSua('moi')}><Plus aria-hidden="true" />Thêm</Button> : undefined}>
          {!t.loai.length ? <p className="text-[13px] text-ink-3">Chưa có loại nào.</p> : <div className="tg-dss">{xepLoai(t.loai).map((l) => (
            <div key={l.id}><span className="min-w-0 flex-1" title={`${ngayDu(l.tu)} đến hết ${ngayDu(l.han)}`}>{l.ten}</span><span className="p"><small className={l.coForm ? '' : 'text-bad'}>{l.coForm ? l.tt === 'dang' ? `đến ${ngayDu(l.han).slice(0, 5)}` : l.tt === 'chua_toi' ? `từ ${ngayDu(l.tu).slice(0, 5)}` : 'Đã hết hạn' : 'Thiếu hình'}</small></span>
              {t.sua && <Button size="icon-sm" variant="ghost" aria-label={`Sửa ${l.ten}`} onClick={() => setSua(l)}><Pencil aria-hidden="true" /></Button>}</div>))}</div>}
        </The>
      </div></div>
      <DanhSach t={t} loc={loc} setLoc={setLoc} tai={tai} />
      {sua && <SuaLoai l={sua === 'moi' ? null : sua} homNay={t.homNay} dong={() => setSua(null)} xong={reload} />}
    </>
  );
}
/** Trang Voucher chỉ có phần Điện tử khi đã có loại voucher, hoặc người xem là người đặt loại. */
export const coDienTu = (t: TrangDienTu | null) => !!t?.bat && (t.sua || t.loai.length > 0);
export const useDienTu = () => useApi<TrangDienTu>(DUONG, { refreshMs: 60000 });
