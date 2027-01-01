'use client';

// Mục Lương kiểu "Bảng sửa ngay" (anh Vũ chọn 28/12/2026; trước đó 30/11 và 06/12/2026): mọi người một bảng, gõ thẳng lương cơ bản và %
// hoa hồng, tự lưu, tính lại ngay, hoàn tác được. Chỉ chủ hệ thống xem. Số tính ở máy chủ (lib/luong/hoa-hong-report.ts), luôn trên mọi POS.
// Mức thật nằm trong cài đặt, không ở repo.
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Award, Banknote, ChevronDown, ChevronLeft, ChevronRight, Coins, Download, Layers, ListOrdered, Percent, Search, Undo2, Users, X } from 'lucide-react';
import { todayVn } from '@/lib/shared/report-time';
import { BO_PHAN_CO_CHE, DU_AN, DU_AN_CO_CHE, MA_CO_CHE, TEN_BO_PHAN, TEN_CO_CHE, TEN_DU_AN, TEN_GIAI_DOAN, TEN_VAN_PHONG, TONG_LUONG_CONG_THUC, VAN_PHONG, type BoPhanLuong, type MaCoChe, type MaVanPhong } from '@/lib/luong/hoa-hong-rules';
import { TEN_KPI, tienMoc, type SuaLuong } from '@/lib/luong/muc-luong';
import type { BaoCaoHoaHong, DongHoaHong, TongNhom } from '@/lib/luong/hoa-hong-report';
import type { DongLichSu } from '@/lib/luong/lich-su';
import { ChartCard, Definitions, InfoTip, EmptyState, ErrorBox, PageHeader, SegmentedControl, SkeletonTable, TableWrap, ThinkingLine, posName, short, toast, vi } from './ui-kit';
import { useApi } from './use-api';
import { apiJson } from './api-fetch';
import { takeNavHint } from './nav-focus';
import { saveXlsx } from './save-xlsx';
import { OSo, SuaMoc } from './luong-o-sua';
import { MocCoBan } from './luong-khung-moc';
import { MucTheoTeam } from './luong-theo-team';
import { MucChung } from './luong-muc-chung';
import { CanGan } from './luong-can-gan';
import { canGan } from '@/lib/luong/can-gan';
import { TOI_GIAN } from './tg/co';
import { HangSo, ONho } from './tg/manh';
import { NutChon, NutXuat } from './tg/nut-loc';
import { VaoKhe } from './tg/khe';

const dong = (n: number) => vi.format(Math.round(n));
const pt = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}%`;
const thangText = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
/** "HH:MM dd/mm" giờ Việt Nam. */
const luc = (iso: string | null) => {
  if (!iso) return '—';
  const d = new Date(Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`) + 7 * 3600000).toISOString();
  return `${d.slice(11, 16)} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
};
const doiThang = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const CHUA_NHOM = 'Chưa có nhóm';

/** Chọn tháng kiểu của web (chữ tiếng Việt), không dùng ô tháng của trình duyệt. */
function ChonThang({ thang, onChange }: { thang: string; onChange: (m: string) => void }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-1 py-0.5">
      <button type="button" className="btn icon" aria-label="Tháng trước" title="Tháng trước" onClick={() => onChange(doiThang(thang, -1))}><ChevronLeft size={15} /></button>
      <output className="num min-w-[6.5rem] text-center text-[13px] font-semibold text-ink" aria-live="polite">Tháng {thangText(thang)}</output>
      <button type="button" className="btn icon" aria-label="Tháng sau" title="Tháng sau" disabled={thang >= todayVn().slice(0, 7)} onClick={() => onChange(doiThang(thang, 1))}><ChevronRight size={15} /></button>
    </div>
  );
}

type Tab = 'bang' | 'nhom' | 'team' | 'chung' | 'lich-su';
type SapKey = 'ten' | 'coBan' | 'doanhSo' | 'phanTram' | 'hoaHong' | 'thuong' | 'tongLuong';
const giaTri = (r: DongHoaHong, k: SapKey) => (k === 'coBan' ? r.coBan.tien : r[k]);
type TraLoi = { chu: string; coLui: boolean; lichSu: DongLichSu[]; baoCao: BaoCaoHoaHong };
type LanSua = { sua: SuaLuong; nhom: MaCoChe | null; vanPhong?: MaVanPhong | null; team?: string | null };
/** Sửa % ngay ở bảng: đổi % của mốc đang đạt; đang thử việc hoặc đã đặt một mức chung cho mọi doanh số thì đổi mức đó. */
function suaPhanTram(r: DongHoaHong, n: number): SuaLuong {
  if (r.phanTramRieng !== null || r.mocDat === null || r.bac === null) return { loai: 'nguoi', id: r.id, dat: { phanTram: n } };
  return { loai: 'nguoi', id: r.id, dat: { moc: r.moc.map((m, i) => (i === r.mocDat ? { ...m, phanTram: n } : m)) } };
}
const COT = 'lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1.15fr)_minmax(0,1.05fr)_5.25rem_minmax(0,1fr)_minmax(0,.85fr)_minmax(0,1.15fr)_6rem]';

export function LuongView({ duocSua }: { /** Chủ hệ thống đang xem bằng chính mình (không phải xem hộ). */ duocSua: boolean }) {
  const [thang, setThang] = useState(() => todayVn().slice(0, 7));
  const api = useApi<BaoCaoHoaHong>(`/api/luong/hoa-hong?month=${thang}`, { keep: false });
  const [tab, setTab] = useState<Tab>(() => (takeNavHint('luong.tab') as Tab | undefined) ?? 'bang');
  // Bảng máy chủ trả sau mỗi lần lưu, dùng thay bản tải lúc mở.
  const [moi, setMoi] = useState<BaoCaoHoaHong | null>(null);
  const data = moi?.thang === thang ? moi : api.data;
  const [ls, setLs] = useState<{ lichSu: DongLichSu[]; coLui: boolean } | null>(null);
  const [boPhan, setBoPhan] = useState<'all' | BoPhanLuong>('all');
  const [nhom, setNhom] = useState<'all' | 'chua' | MaCoChe>('all');
  const [tim, setTim] = useState('');
  const [mo, setMo] = useState<string | null>(null);
  const [hienHet, setHienHet] = useState(false), [moGan, setMoGan] = useState(false);
  const [sap, setSap] = useState<{ k: SapKey; giam: boolean }>({ k: 'tongLuong', giam: true });
  /** Bản dùng để xếp thứ tự dòng: lấy lại số mới mỗi lần đổi tab. */ const [xep, setXep] = useState<typeof moi>(null);
  const [bao, setBao] = useState<{ chu: string; lan: LanSua | null; caTruoc: boolean } | null>(null);
  const [dangLuu, setDangLuu] = useState(0);
  // Các lần lưu đi lần lượt: gõ nhanh hai ô thì lần sau tính trên bản của lần trước.
  const hang = useRef<Promise<unknown>>(Promise.resolve());

  const gui = (method: 'PUT' | 'POST', body: Record<string, unknown>, xong: (r: TraLoi) => void) => {
    const m = thang;
    setDangLuu((n) => n + 1);
    hang.current = hang.current.then(async () => {
      try {
        const r = await apiJson<TraLoi>('/api/luong/cai-dat', method, { ...body, thang: m });
        setMoi(r.baoCao); setLs({ lichSu: r.lichSu, coLui: r.coLui }); xong(r);
      } catch (e) { toast(`${e instanceof Error ? e.message : 'Lỗi mạng.'} Chưa lưu.`, { kind: 'error' }); }
      finally { setDangLuu((n) => n - 1); }
    });
  };
  // Đặt cho nhiều team thì câu đầy đủ nằm ở Lịch sử, thông báo chỉ ghi mấy team.
  const luu = (lan: LanSua, caThangTruoc = false) => gui('PUT', { ...lan, caThangTruoc }, (r) => setBao(r.chu ? { chu: lan.sua.loai === 'team' && lan.sua.ids.length > 1 ? `${lan.sua.ids.length} team` : r.chu, lan, caTruoc: caThangTruoc } : null));
  const hoanTac = () => gui('POST', { action: 'hoan-tac' }, (r) => setBao({ chu: `Đã hoàn tác: ${r.chu}`, lan: null, caTruoc: false }));
  const doiTab = (t: Tab) => { setTab(t); setXep(moi); if (t === 'lich-su' && !ls) apiJson<{ lichSu: DongLichSu[]; coLui: boolean }>('/api/luong/cai-dat').then(setLs, () => toast('Không tải được lịch sử.', { kind: 'error' })); };
  const chonThang = (m: string) => { setThang(m); setMoi(null); setXep(null); setBao(null); };

  // Thứ tự dòng chốt lúc mở bảng, đổi tab hoặc bấm sắp xếp, không nhảy chỗ khi đang sửa.
  const goc = xep ?? api.data;
  const thuTu = useMemo(() => {
    const l = [...(goc?.rows ?? [])].sort((a, b) => { const x = giaTri(a, sap.k), y = giaTri(b, sap.k); const c = typeof x === 'string' ? x.localeCompare(String(y), 'vi') : x - Number(y); return sap.giam ? -c : c; });
    return new Map(l.map((r, i) => [r.id, i]));
  }, [goc, sap]);
  const loc = useMemo(() => {
    const t = khongDau(tim.trim());
    return (data?.rows ?? []).filter((r) => (boPhan === 'all' || r.boPhan === boPhan) && (nhom === 'all' || (nhom === 'chua' ? !r.coChe : r.coChe === nhom)) && (!t || khongDau(r.ten).includes(t)))
      .sort((a, b) => (thuTu.get(a.id) ?? 9999) - (thuTu.get(b.id) ?? 9999));
  }, [data, boPhan, nhom, tim, thuTu]);
  const an = (r: DongHoaHong) => r.chuaCoDon && !r.rieng && !tim.trim() && !hienHet;
  const rows = loc.filter((r) => !an(r)), soAn = loc.length - rows.length;
  const tong = rows.reduce((t, r) => ({ doanhSo: t.doanhSo + r.doanhSo, coBan: t.coBan + r.coBan.tien, hoaHong: t.hoaHong + r.hoaHong, thuong: t.thuong + r.thuong, tongLuong: t.tongLuong + r.tongLuong }), { doanhSo: 0, coBan: 0, hoaHong: 0, thuong: 0, tongLuong: 0 });
  const tenNhom = (id: MaCoChe | null) => (id ? data?.coChe.find((c) => c.id === id)?.ten ?? TEN_CO_CHE[id] : CHUA_NHOM);
  const chuaNhom = (data?.rows ?? []).filter((r) => !r.coChe && !r.chuaCoDon).length, soChep = Object.keys(data?.chepTu ?? {}).length;
  const thangCu = thang < todayVn().slice(0, 7);

  const xuatExcel = async () => {
    if (!data) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [`Bảng lương tháng ${thangText(data.thang)}${data.tamTinh ? ' (tạm tính)' : data.conDangGiao ? ' (còn đơn đang giao)' : ''} · mọi POS · số tới ${luc(data.tinhDenLuc)}`], [`${TONG_LUONG_CONG_THUC}. ${data.definitions.pham_vi}`], [],
      ['Nhân viên', 'Bộ phận', 'Nhóm', 'Văn phòng', 'Team', 'Giai đoạn', 'Ngày vào làm', 'Có số riêng', 'Lương cơ bản đủ', '% đạt KPI', 'Mốc doanh số đạt', 'Còn thiếu lên mốc kế', '% lương cơ bản được nhận', 'Lương cơ bản được nhận', 'Doanh số giao thành công', 'Đơn đã nhận', '% hoa hồng', 'Hoa hồng', 'Thưởng doanh số', 'Tổng lương'],
      ...rows.map((r) => [r.daNghi ? `${r.ten} (đã nghỉ)` : r.ten, TEN_BO_PHAN[r.boPhan], tenNhom(r.coChe), r.vanPhong ? TEN_VAN_PHONG[r.vanPhong] : 'Chưa rõ', r.team?.ten ?? '', TEN_GIAI_DOAN[r.giaiDoan], r.ngayVaoLam ?? 'Chưa rõ', r.coRieng ? 'có' : '',
        r.coBan.du, r.coBan.dat ?? (r.coBan.thieuKpi ? 'chưa có KPI' : ''), r.coBan.xet === 'tien' ? `${chuMoc(r)}${r.coBan.san ? ` của ${trieu(r.coBan.san.muc)}${!r.coBan.du ? ', chưa có lương cơ bản' : r.coBan.san.toiThieu ? ', nhận tối thiểu' : ''}` : ''}` : '', r.coBan.thieu ?? '', r.coBan.nhan, r.coBan.tien, r.doanhSo, r.donDaNhan, r.phanTram, r.hoaHong, r.thuong, r.tongLuong]),
      [`Tổng ${rows.length} người`, '', '', '', '', '', '', '', '', '', '', '', '', tong.coBan, tong.doanhSo, '', '', tong.hoaHong, tong.thuong, tong.tongLuong],
    ]), 'Bảng lương');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Cách tính'], ...Object.values(data.definitions).map((d) => [d])]), 'Cách tính');
    saveXlsx(XLSX, wb, `bang-luong_${data.thang}.xlsx`, { ten: 'Bảng lương Sale và CSKH', loc: 'mọi POS' });
  };
  const kLichSu = tab === 'lich-su' && (
        <ChartCard id="lich-su-luong" title="Lịch sử sửa" subtitle="Ai sửa, lúc nào, từ số nào sang số nào"
          action={duocSua ? <button type="button" className="btn" disabled={!ls?.coLui || dangLuu > 0} onClick={hoanTac}><Undo2 size={14} />Hoàn tác lần sửa cuối</button> : undefined}>
          {!ls ? <SkeletonTable rows={4} cols={2} /> : !ls.lichSu.length ? <EmptyState text="Chưa có lần sửa nào." /> : (
            <ul className="divide-y divide-line">{ls.lichSu.map((l, i) => (
              <li key={`${l.luc}:${i}`} className="py-2.5 text-[13.5px]"><span className={l.daLui ? 'text-ink-3 line-through' : 'text-ink'}>{l.chu}</span>
                <span className="num block text-[12px] text-ink-3">{luc(l.luc)} · {l.boi}{l.daLui ? ' · đã hoàn tác' : l.caThangTruoc ? ' · áp cả tháng trước' : l.thang ? (l.chiThangNay ? ` · chỉ tháng ${thangText(l.thang)}` : ` · áp từ tháng ${thangText(l.thang)}`) : ''}</span></li>
            ))}</ul>)}
        </ChartCard>
      );
  const kBao = bao && (
        <output className="fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto flex w-fit max-w-[min(46rem,calc(100vw-1.5rem))] flex-wrap items-center gap-2 rounded-2xl bg-ink px-4 py-2 text-[13px] text-surface shadow-lg">
          <span className="min-w-0 flex-1 basis-52">{bao.lan ? 'Đã lưu. ' : ''}{bao.chu}{bao.caTruoc ? ' (cả tháng trước)' : ''}</span>
          {bao.lan && <button type="button" className="btn" disabled={dangLuu > 0} onClick={hoanTac}><Undo2 size={14} />Hoàn tác</button>}
          {bao.lan && !bao.caTruoc && <button type="button" className="btn" disabled={dangLuu > 0} onClick={() => luu(bao.lan!, true)}>Áp cho cả tháng trước</button>}
          <button type="button" aria-label="Đóng thông báo" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface/15" onClick={() => setBao(null)}><X size={16} /></button>
        </output>
      );
  if (TOI_GIAN) {
    const gan = data ? canGan(data.rows).list : [], thieuVp = gan.filter((x) => x.thieuVanPhong).length, coBang = !!data && !data.chuaCaiDat && !data.chuaSanSang;
    return (
      <div className="tg-luong">
        <VaoKhe ten="cau">Tháng {thang.slice(5, 7)}{data?.tamTinh ? ', tạm tính' : data?.conDangGiao ? ', còn đơn đang giao' : ''}<InfoTip text={<><p>Sale và CSKH, mọi POS. {TONG_LUONG_CONG_THUC}.</p>{data?.tinhDenLuc && <p>Số tới {luc(data.tinhDenLuc)}.</p>}{data?.conDangGiao && <p>Mốc đủ lương xét theo doanh số đã nhận. Đơn cần 7 đến 10 ngày mới giao xong, nên chốt lương từ ngày 10/{doiThang(thang, 1).slice(5, 7)}.</p>}{duocSua && <p>Gõ số rồi bấm Enter là tự lưu, gõ được cả “6tr”. {thangCu ? `Đang xem tháng cũ: sửa chỉ đổi lương tháng ${thangText(thang)}.` : 'Sửa áp từ tháng này, tháng trước giữ nguyên.'}</p>}</>} className="ml-1 inline-grid align-middle" /></VaoKhe>
        <div className="tg-luong-thanh">
          <SegmentedControl ariaLabel="Phần của mục Lương" value={tab} onChange={doiTab} options={[{ value: 'bang', label: 'Bảng lương' }, { value: 'nhom', label: 'Theo nhóm' }, { value: 'team', label: 'Mức theo team' }, { value: 'chung', label: 'Mức chung' }, { value: 'lich-su', label: 'Lịch sử' }]} />
          <span className="tg-hang-nut">
            {data && thangCu && tab !== 'lich-su' && duocSua && <span className="tg-vien-nho vang" title={`Sửa ở đây chỉ đổi lương tháng ${thangText(thang)}, các tháng sau giữ nguyên.`}>Tháng cũ</span>}
            <span className="tg-luong-thang"><button type="button" aria-label="Tháng trước" onClick={() => chonThang(doiThang(thang, -1))}><ChevronLeft size={15} /></button><output className="num" aria-live="polite">{thangText(thang)}</output><button type="button" aria-label="Tháng sau" disabled={thang >= todayVn().slice(0, 7)} onClick={() => chonThang(doiThang(thang, 1))}><ChevronRight size={15} /></button></span>
            {tab === 'bang' && <>
              <NutChon icon={Users} ten="Bộ phận" value={boPhan} macDinh="all" onChange={(v) => { setBoPhan(v); setNhom('all'); }} options={[{ value: 'all' as const, label: 'Tất cả' }, { value: 'sale' as const, label: 'Sale' }, { value: 'cskh' as const, label: 'CSKH' }]} />
              <NutChon<typeof nhom> icon={Layers} ten="Nhóm" value={nhom} macDinh="all" onChange={setNhom} options={[{ value: 'all', label: 'Mọi nhóm' }, ...MA_CO_CHE.filter((m) => boPhan === 'all' || BO_PHAN_CO_CHE[m] === boPhan).map((m) => ({ value: m, label: tenNhom(m) })), { value: 'chua', label: CHUA_NHOM }]} />
              <span className="tg-luong-tim"><Search size={14} /><input type="text" value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm tên" aria-label="Tìm tên nhân viên" /></span>
            </>}
            <NutXuat disabled={!rows.length} ds={[{ ten: 'Excel', chay: () => void xuatExcel() }]} />
          </span>
        </div>
        {api.error && !data && <ErrorBox error={api.error} onRetry={api.reload} />}
        {!data && !api.error && <section className="tg-the tg-luong-bang"><SkeletonTable rows={8} cols={8} /></section>}
        {data?.chuaSanSang && <output className="notice warn">Đang dựng lại số, mở lại sau ít phút.</output>}
        {data?.chuaCaiDat && tab === 'bang' && <section className="tg-the tg-luong-bang flex items-center gap-3"><b>Chưa có mức lương</b><button type="button" className="btn primary" onClick={() => doiTab('chung')}>Mở Mức chung</button></section>}
        {data && tab === 'team' && <MucTheoTeam data={data} khoa={!duocSua} onSua={(sua) => luu({ sua, nhom: null })} />}
        {data && tab === 'chung' && <MucChung data={data} khoa={!duocSua} onSua={(sua) => luu({ sua, nhom: null })} />}
        {kLichSu}
        {data && coBang && tab === 'bang' && <>
          <div className="tg-luong-dau" style={gan.length ? undefined : { gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
            <ONho icon={Banknote} ten="Tổng lương" so={short(tong.tongLuong)} goi={`${dong(tong.tongLuong)} ₫, ${vi.format(rows.length)} người đang hiện.`} />
            <ONho icon={Coins} ten="Lương cơ bản" so={short(tong.coBan)} goi={`${dong(tong.coBan)} ₫, phần được nhận sau khi xét KPI.`} />
            <ONho icon={Percent} ten="Hoa hồng" so={short(tong.hoaHong)} goi={`${dong(tong.hoaHong)} ₫`} />
            <ONho icon={Award} ten="Thưởng" so={short(tong.thuong)} goi={`${dong(tong.thuong)} ₫`} />
            {gan.length > 0 && <button type="button" className="tg-luong-gan" aria-expanded={moGan} title="Chưa rõ văn phòng thì đang tính lương cơ bản theo mức chung của nhóm. Chưa có nhóm thì chưa tính hoa hồng." onClick={() => setMoGan(!moGan)}><b className="num">{vi.format(gan.length)} người</b><small>{thieuVp === gan.length ? 'thiếu văn phòng' : thieuVp ? 'cần gán' : 'chưa có nhóm'}</small><i className="tg-xem">{moGan ? 'Đóng' : 'Gán'}</i></button>}
          </div>
          {moGan && <CanGan rows={data.rows} khoa={!duocSua} tenNhom={tenNhom} onSua={luu} />}
          <section className="tg-the tg-luong-bang" aria-busy={dangLuu > 0} aria-label="Bảng lương">
            <header><h2 className="num">{vi.format(rows.length)} người</h2>
              {chuaNhom > 0 && nhom !== 'chua' && <button type="button" className="tg-vien-nho vang" onClick={() => setNhom('chua')}>Chưa có nhóm <b>{vi.format(chuaNhom)}</b></button>}
              {soChep > 0 && <button type="button" className="tg-vien-nho vang" title="Mốc đang chép tạm từ cơ chế cũ, chưa ai sửa" onClick={() => doiTab('chung')}>Mốc chép tạm <b>{soChep}</b></button>}</header>
            <div className={`hidden gap-3 border-b border-line pb-2 text-[12px] text-ink-3 lg:grid ${COT_GON}`}>{DAU_GON.map(([k, ten, nghia]) => k ? <DauCot key={ten} k={k} ten={ten} nghia={nghia} sap={sap} onSap={setSap} /> : <span key={ten} className="text-right" title={nghia}>{ten}</span>)}<span /></div>
            {!rows.length && <EmptyState text="Không có ai khớp" />}
            {rows.map((r) => {
              const dangMo = mo === r.id, sua = (s: SuaLuong) => luu({ sua: s, nhom: r.coChe, vanPhong: r.vanPhong, team: r.team?.id }), c = r.coBan;
              return (
                <Fragment key={r.id}>
                  <div className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-line py-3 md:grid-cols-4 lg:py-1.5 ${COT_GON}`}>
                    <div className="min-w-0 text-[13px]"><b className="block lg:truncate text-ink">{r.ten}</b>
                      <span className="block text-[12px] text-ink-3"><span className={r.coChe ? '' : 'text-warn'}>{r.coChe ? TEN_DU_AN[DU_AN_CO_CHE[r.coChe]] : CHUA_NHOM}</span>{r.vanPhong ? `, ${TEN_VAN_PHONG[r.vanPhong]}` : <span className="text-warn">, chưa có văn phòng</span>}{r.team && `, ${r.team.ten}`}{r.nhieuTeam && <span className="text-warn">, ở nhiều team</span>}{r.giaiDoan !== 'chinh-thuc' && `, ${TEN_GIAI_DOAN[r.giaiDoan].toLowerCase()}`}{r.daNghi && ', đã nghỉ'}</span></div>
                    <So nhan="Tổng" className="text-right text-[17px] text-ink lg:hidden"><b>{dong(r.tongLuong)}</b></So>
                    <O nhan="Lương cơ bản"><OSo id={`cb-${r.id}`} nhan={`Lương cơ bản của ${r.ten}`} title={r.rieng?.luongCoBan !== undefined ? 'Số riêng của người này' : undefined} value={c.du} rieng={r.rieng?.luongCoBan !== undefined} khoa={!duocSua} onLuu={(luongCoBan) => sua({ loai: 'nguoi', id: r.id, dat: { luongCoBan } })} /></O>
                    <So nhan="Mốc đạt" className="text-[13px] text-ink-2" title={c.xet === 'tien' ? `${chuXet(data)}. ${chuMoc(r)}, nhận ${dong(c.tien)}${c.thieu ? `, thiếu ${trieu(c.thieu)} lên mốc kế` : ''}` : c.thieuKpi ? 'Chưa đặt KPI, vẫn nhận đủ' : c.xet === 'khong' ? 'Chưa đặt mốc, nhận đủ' : `Nhận ${pt(c.nhan)} lương cơ bản: ${dong(c.tien)}`}>{c.moc !== null && c.xet === 'tien' ? <>{c.mocDu ? <span className="whitespace-nowrap">{soTrieu(c.mocDu.so)} / {trieu(c.mocDu.can)}</span> : chuMoc(r)}{c.mocDu && <span className="block text-[11.5px] leading-4 text-ink-3">{chuMoc(r)}</span>}</> : c.mien ? 'Không tính' : c.xet === 'khong' ? 'Chưa đặt mốc' : c.dat === null ? '—' : pt(c.dat)}{c.san && !c.du ? <span className="block text-[11.5px] leading-4 text-warn">chưa có lương cơ bản</span> : (c.nhan !== 100 || c.san?.toiThieu) && <span className="block text-[11.5px] leading-4 text-warn">nhận {c.san?.toiThieu && 'tối thiểu '}{dong(c.tien)}</span>}</So>
                    <So nhan="Đã giao" className="text-[13px] text-ink-2" title={`${vi.format(r.donDaNhan)} đơn đã nhận`}>{dong(r.doanhSo)}</So>
                    <O nhan="% hoa hồng"><OSo id={`pt-${r.id}`} nhan={`Phần trăm hoa hồng của ${r.ten}`} kieu="phan" value={r.phanTram} rieng={r.phanTramRieng !== null || !!r.rieng?.moc} khoa={!duocSua || !r.coChe} title={r.coChe ? undefined : 'Chọn nhóm trước'} onLuu={(n) => sua(suaPhanTram(r, n))} /></O>
                    <So nhan="Hoa hồng" className="text-[13px] text-ink-2">{dong(r.hoaHong)}</So>
                    <So nhan="Thưởng" className="text-[13px] text-ink-2">{dong(r.thuong)}</So>
                    <So nhan="Tổng" className="hidden text-[13.5px] text-ink lg:block"><b>{dong(r.tongLuong)}</b></So>
                    <button type="button" className="tg-luong-mo col-span-2 md:col-span-4 lg:col-span-1" aria-label={`Cách tính lương của ${r.ten}`} title="Cách tính" aria-expanded={dangMo} onClick={() => setMo(dangMo ? null : r.id)}><ChevronDown size={16} /></button>
                  </div>
                  {dangMo && <ChiTiet r={r} data={data} khoa={!duocSua} tenNhom={tenNhom} onSua={sua} />}
                </Fragment>
              );
            })}
            {soAn > 0 && <button type="button" className="btn sm mt-3" onClick={() => setHienHet(true)}>Thêm {vi.format(soAn)} người chưa có đơn</button>}
          </section>
        </>}
        {data && coBang && tab === 'nhom' && <><TheoNhom data={data} /><Definitions id="cach-tinh-luong" items={data.definitions} /></>}
        {kBao}
      </div>
    );
  }
  return (
    <div className="space-y-4 pb-20">
      <PageHeader eyebrow={`Tháng ${thangText(thang)}${data?.tamTinh ? ' · tạm tính' : data?.conDangGiao ? ' · còn đơn đang giao' : ''} · mọi POS`} title="Lương Sale và CSKH" subtitle={TONG_LUONG_CONG_THUC}
        actions={<><ChonThang thang={thang} onChange={chonThang} /><button type="button" className="btn" onClick={() => void xuatExcel()} disabled={!rows.length}><Download size={14} />Xuất Excel</button></>} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SegmentedControl ariaLabel="Phần của mục Lương" value={tab} onChange={doiTab} options={[{ value: 'bang', label: 'Bảng lương' }, { value: 'team', label: 'Mức theo team' }, { value: 'chung', label: 'Mức chung' }, { value: 'lich-su', label: 'Lịch sử' }]} />
        {tab === 'bang' && <>
          <SegmentedControl size="sm" ariaLabel="Bộ phận" value={boPhan} onChange={(v) => { setBoPhan(v); setNhom('all'); }} options={[{ value: 'all' as const, label: 'Tất cả' }, { value: 'sale' as const, label: 'Sale' }, { value: 'cskh' as const, label: 'CSKH' }]} />
          <select aria-label="Lọc theo nhóm" value={nhom} onChange={(e) => setNhom(e.target.value as typeof nhom)} className="h-11 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink lg:h-9">
            <option value="all">Mọi nhóm</option>
            {MA_CO_CHE.filter((m) => boPhan === 'all' || BO_PHAN_CO_CHE[m] === boPhan).map((m) => <option key={m} value={m}>{tenNhom(m)}</option>)}
            <option value="chua">{CHUA_NHOM}</option>
          </select>
          <span className="relative min-w-40 flex-1 sm:max-w-60"><Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input type="text" value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm tên" aria-label="Tìm tên nhân viên" className="h-11 w-full rounded-lg border border-line bg-surface pl-8 pr-2 text-[13px] text-ink lg:h-9" /></span>
        </>}
        {data && !data.chuaCaiDat && tab === 'bang' && <div className="ml-auto text-right"><span className="block text-[12px] text-ink-3">Tổng lương · {vi.format(rows.length)} người</span><b className="num block text-[20px] leading-tight text-ink">{dong(tong.tongLuong)} ₫</b></div>}
      </div>
      {api.error && !data && <ErrorBox error={api.error} onRetry={api.reload} />}
      {!data && !api.error && <ChartCard title="Đang tính lương"><ThinkingLine /><SkeletonTable rows={6} cols={8} /></ChartCard>}
      {data?.chuaSanSang && <output className="notice warn">Bảng số theo ngày đang dựng lại theo ngày tạo đơn. Lương tính lại khi dựng xong, mở lại sau ít phút.</output>}
      {data?.chuaCaiDat && tab === 'bang' && <div className="card flex flex-col items-start gap-3 p-5"><b className="text-[15px] text-ink">Chưa có mức lương nào</b><p className="text-[13px] text-ink-2">Đặt lương cơ bản và mốc hoa hồng cho từng nhóm trước, bảng sẽ tính ngay.</p><button type="button" className="btn primary" onClick={() => doiTab('chung')}>Mở Mức chung</button></div>}
      {data && thangCu && tab !== 'lich-su' && duocSua && <output className="notice warn">Đang xem tháng cũ. Sửa ở đây chỉ đổi lương tháng {thangText(thang)}, các tháng sau giữ nguyên.</output>}
      {data && tab === 'team' && <MucTheoTeam data={data} khoa={!duocSua} onSua={(sua) => luu({ sua, nhom: null })} />}
      {data && tab === 'chung' && <MucChung data={data} khoa={!duocSua} onSua={(sua) => luu({ sua, nhom: null })} />}
      {kLichSu}
      {data && tab === 'bang' && !data.chuaCaiDat && !data.chuaSanSang && (
        <div className="space-y-4" aria-busy={dangLuu > 0}>
          <CanGan rows={data.rows} khoa={!duocSua} tenNhom={tenNhom} onSua={luu} />
          <p className="text-[12.5px] text-ink-2">{duocSua && !thangCu ? 'Gõ số rồi bấm Enter là tự lưu, gõ được cả “6tr”. Sửa áp từ tháng này, tháng trước giữ nguyên. ' : ''}{data.tinhDenLuc ? `Số tới ${luc(data.tinhDenLuc)}.` : ''}{data.tamTinh ? ' Tháng chưa hết nên là tạm tính.' : ''}
            {chuaNhom > 0 && nhom !== 'chua' && <> <button type="button" className="font-semibold text-warn underline" onClick={() => setNhom('chua')}>Còn {vi.format(chuaNhom)} người có đơn mà chưa có nhóm</button>.</>}
            {soChep > 0 && <> <button type="button" className="font-semibold text-warn underline" onClick={() => doiTab('chung')}>{soChep} nhóm đang chép tạm mốc cũ, cần xem lại</button>.</>}</p>
          <div className="card p-3 sm:p-4">
            <div className={`hidden gap-3 border-b border-line pb-2 text-[12px] font-semibold text-ink-3 lg:grid ${COT}`}>
              {DAU_COT.map(([k, ten]) => <DauCot key={k} k={k} ten={ten} sap={sap} onSap={setSap} />)}<span />
            </div>
            {!rows.length && <EmptyState text="Không có ai khớp." />}
            {rows.map((r) => {
              const dangMo = mo === r.id, sua = (s: SuaLuong) => luu({ sua: s, nhom: r.coChe, vanPhong: r.vanPhong, team: r.team?.id });
              return (
                <Fragment key={r.id}>
                  <div className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-line py-3 lg:py-2 ${COT}`}>
                    <div className="min-w-0 text-[13.5px]"><b className="font-semibold text-ink">{r.ten}</b>{r.coRieng && <Nhan>riêng</Nhan>}{r.daNghi && <span className="ml-1.5 text-[11.5px] text-ink-3" title="Đã nghỉ theo web nhân sự; vẫn tính các đơn đã nhận trong tháng">đã nghỉ</span>}
                      <span className={`block text-[12px] ${r.coChe ? 'text-ink-3' : 'text-warn'}`}>{tenNhom(r.coChe)}{r.vanPhong ? ` · ${TEN_VAN_PHONG[r.vanPhong]}` : <span className="text-warn"> · chưa rõ văn phòng</span>}{r.team && ` · ${r.team.ten}`}{r.nhieuTeam && <span className="text-warn"> · ở nhiều team</span>}{r.giaiDoan !== 'chinh-thuc' && <span className="text-t-orange"> · {TEN_GIAI_DOAN[r.giaiDoan].toLowerCase()}</span>}</span></div>
                    <So nhan="Tổng lương" className="text-right text-[17px] font-bold text-ink lg:hidden">{dong(r.tongLuong)}</So>
                    <O nhan="Lương cơ bản"><OSo id={`cb-${r.id}`} nhan={`Lương cơ bản của ${r.ten}`} value={r.coBan.du} rieng={r.rieng?.luongCoBan !== undefined} khoa={!duocSua} onLuu={(luongCoBan) => sua({ loai: 'nguoi', id: r.id, dat: { luongCoBan } })} />
                      <span className="block text-right text-[11.5px] leading-4 text-ink-3">{r.coBan.thieuKpi ? <span className="text-warn">chưa đặt KPI, vẫn nhận đủ</span> : r.coBan.nhan === 100 ? (r.coBan.dat !== null ? `nhận đủ, đạt ${pt(r.coBan.dat)} KPI` : '') : <>nhận <b className="num text-[12.5px] text-ink">{dong(r.coBan.tien)}</b><span className="block">{pt(r.coBan.nhan)}{r.coBan.dat !== null && ` vì đạt ${pt(r.coBan.dat)} KPI`}</span></>}</span></O>
                    <So nhan="Doanh số giao thành công" title={`${vi.format(r.donDaNhan)} đơn đã nhận`}>{dong(r.doanhSo)}</So>
                    <O nhan="% đang ăn"><OSo id={`pt-${r.id}`} nhan={`Phần trăm hoa hồng của ${r.ten}`} kieu="phan" value={r.phanTram} rieng={r.phanTramRieng !== null || !!r.rieng?.moc} khoa={!duocSua || !r.coChe} title={r.coChe ? undefined : 'Chọn nhóm trước'} onLuu={(n) => sua(suaPhanTram(r, n))} /></O>
                    <So nhan="Hoa hồng">{dong(r.hoaHong)}</So>
                    <So nhan="Thưởng">{dong(r.thuong)}</So>
                    <So nhan="Tổng lương" className="hidden text-[15px] font-bold text-ink lg:block">{dong(r.tongLuong)}</So>
                    <button type="button" className="btn col-span-2 min-h-11 justify-center lg:col-span-1 lg:min-h-9" aria-expanded={dangMo} onClick={() => setMo(dangMo ? null : r.id)}>{dangMo ? 'Đóng' : r.coChe ? 'Cách tính' : 'Chọn'}</button>
                  </div>
                  {dangMo && <ChiTiet r={r} data={data} khoa={!duocSua} tenNhom={tenNhom} onSua={sua} />}
                </Fragment>
              );
            })}
            {soAn > 0 && <button type="button" className="btn mt-3" onClick={() => setHienHet(true)}>Thêm {vi.format(soAn)} người chưa có đơn tháng này</button>}
            {rows.length > 0 && <p className="mt-3 text-[12.5px] text-ink-2">Lương cơ bản <b className="num">{dong(tong.coBan)}</b> + hoa hồng <b className="num">{dong(tong.hoaHong)}</b> + thưởng <b className="num">{dong(tong.thuong)}</b> = <b className="num text-ink">{dong(tong.tongLuong)} ₫</b></p>}
          </div>
          <TheoNhom data={data} />
          <Definitions id="cach-tinh-luong" items={data.definitions} />
        </div>
      )}
      {kBao}
    </div>
  );
}

const COT_GON = 'lg:grid-cols-[minmax(0,2fr)_minmax(0,.85fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_minmax(0,1fr)_minmax(0,.9fr)_minmax(0,1.05fr)_2.5rem]';
const DAU_GON: [SapKey | null, string, string?][] = [['ten', 'Tên'], ['coBan', 'Lương cơ bản', 'Mức đủ. Sắp xếp theo số được nhận'], [null, 'Mốc đạt', 'Doanh số đã nhận trên mốc đủ lương, hoặc phần trăm KPI đạt được. Tháng đang chạy so với phần mốc tới hôm nay'], ['doanhSo', 'Đã giao', 'Doanh số giao thành công'], ['phanTram', '% hoa hồng'], ['hoaHong', 'Hoa hồng'], ['thuong', 'Thưởng'], ['tongLuong', 'Tổng']];
const DAU_COT: [SapKey, string][] = [['ten', 'Nhân viên'], ['coBan', 'Lương cơ bản'], ['doanhSo', 'Doanh số giao thành công'], ['phanTram', '% đang ăn'], ['hoaHong', 'Hoa hồng'], ['thuong', 'Thưởng'], ['tongLuong', 'Tổng lương']];
function DauCot({ k, ten, nghia, sap, onSap }: { k: SapKey; ten: string; nghia?: string; sap: { k: SapKey; giam: boolean }; onSap: (s: { k: SapKey; giam: boolean }) => void }) {
  const dang = sap.k === k;
  return (
    <button type="button" onClick={() => onSap({ k, giam: dang ? !sap.giam : k !== 'ten' })} title={nghia ?? `Sắp theo ${ten.toLowerCase()}`}
      className={`flex items-center gap-1 leading-tight hover:text-ink ${k === 'ten' ? 'text-left' : 'justify-end text-right'} ${dang ? 'text-ink' : ''}`}>{ten}{dang && (sap.giam ? <ArrowDown size={12} className="shrink-0" /> : <ArrowUp size={12} className="shrink-0" />)}</button>
  );
}
const Nhan = ({ children }: { children: ReactNode }) => <span className="ml-1.5 rounded bg-warn-bg px-1.5 text-[11.5px] font-semibold text-warn">{children}</span>;
/** Ô trên điện thoại có nhãn riêng (bảng máy tính đã có tiêu đề cột). */
const O = ({ nhan, children }: { nhan: string; children: ReactNode }) => <div className="min-w-0"><span className="block text-[11.5px] text-ink-3 lg:hidden">{nhan}</span>{children}</div>;
const So = ({ nhan, title, className = 'text-[13.5px] text-ink-2', children }: { nhan: string; title?: string; className?: string; children: ReactNode }) => (
  <div className={`num min-w-0 lg:text-right ${className}`} title={title}><span className="block text-[11.5px] font-normal text-ink-3 lg:hidden">{nhan}</span>{children}</div>
);

const soTrieu = (n: number) => (Math.floor(n / 1e5) / 10).toLocaleString('vi-VN');
const chuXet = (d: BaoCaoHoaHong) => (d.xetDaNhan ? 'Doanh số đã nhận' : 'Doanh số chốt');
const trieu = (n: number) => `${(Math.ceil(n / 1e5) / 10).toLocaleString('vi-VN')} triệu`;
/** Mốc doanh số người này đang đạt, thành chữ ngắn. */
const chuMoc = (r: DongHoaHong) => { const { moc: i, mien, san } = r.coBan, m = r.mucKpi.moc; return san ? `Đạt ${pt(san.dat)}` : mien || i === null ? 'Không tính' : i ? `Từ ${trieu(m[i].tu)}` : m[1] ? `Dưới ${trieu(m[1].tu)}` : '—'; };
const soKpi = (k: DongHoaHong['coBan']['xet'], n: number) => (k === 'ti-le' ? pt(Math.round(n * 10) / 10) : k === 'so-don' ? `${vi.format(Math.round(n))} đơn` : dong(n));
/** Một câu nói rõ vì sao ra số tiền này. */
function GiaiThich({ r, data }: { r: DongHoaHong; data: BaoCaoHoaHong }) {
  const c = r.coBan, m = r.mocDat === null ? null : r.moc[r.mocDat], ke = c.ke && c.ke.nhan > c.nhan ? c.ke : null;
  return (
    <div className="space-y-1 text-[14px] leading-relaxed text-ink-2 [&_b]:font-semibold [&_b]:text-ink">
      <p>Lương cơ bản <b>{dong(c.du)}</b>. {!c.du ? <>Chưa nhập nên chưa có gì để tính. {c.xet === 'khong' ? 'Cũng đang không xét KPI.' : `Đang xét KPI ${TEN_KPI(c.xet, r.boPhan)}.`}</>
        : c.xet === 'khong' ? <>Đang không xét KPI nên nhận đủ 100%: <b>{dong(c.tien)}</b>.</>
        : c.xet === 'tien' ? (c.mien || c.moc === null ? <>Người này không tính KPI nên nhận đủ 100%: <b>{dong(c.tien)}</b>.</>
          : c.san ? <>{chuXet(data)} <b>{dong(c.san.chot)}</b> trên <b>{dong(c.san.can)}</b>{data.tamTinh ? ` phải có đến hôm nay (cả tháng ${dong(c.san.muc)})` : ''}, đạt <b>{pt(c.san.dat)}</b> nên nhận <b>{dong(c.tien)}</b>{c.san.toiThieu && ' (mức tối thiểu)'}.{!!c.thieu && ` Thiếu ${dong(c.thieu)} nữa thì nhận đủ.`}</>
          : <>{chuXet(data)} của người này{c.mocDu && <> là <b>{dong(c.mocDu.so)}</b>,</>} {c.moc ? <>đạt mốc từ <b>{trieu(r.mucKpi.moc[c.moc].tu)}</b></> : 'chưa tới mốc thấp nhất'}{data.tamTinh ? ', so với phần phải có đến hôm nay' : ''} nên nhận <b>{dong(c.tien)}</b>.{c.ke && !!c.thieu && ` Thiếu ${dong(c.thieu)} doanh số nữa thì nhận ${dong(tienMoc(c.du, c.ke))}.`}</>)
        : c.thieuKpi || !c.so ? <>Đang xét KPI {TEN_KPI(c.xet, r.boPhan)} nhưng tháng này chưa đặt KPI cho người này nên vẫn nhận đủ 100%: <b>{dong(c.tien)}</b>.</>
        : <>Đang xét KPI {TEN_KPI(c.xet, r.boPhan)}, đạt <b>{pt(c.dat ?? 0)}</b> ({soKpi(c.xet, c.so.thucTe)} trên {soKpi(c.xet, c.so.denNay)}{data.tamTinh && c.xet !== 'ti-le' ? ' phải có đến hôm nay' : ''}) nên nhận {pt(c.nhan)}: <b>{dong(c.du)} × {pt(c.nhan)} = {dong(c.tien)}</b>.{ke && ` Đạt ${pt(ke.tu)} thì nhận ${pt(ke.nhan)}.`}</>}</p>
      <p>{!r.coChe ? 'Chưa có nhóm nên chưa tính hoa hồng. Chọn nhóm bên dưới là tính ngay.'
        : !r.coCaiDat ? 'Nhóm này chưa có mốc hoa hồng nên hoa hồng bằng 0.'
        : <>Doanh số giao thành công <b>{dong(r.doanhSo)}</b>, {r.phanTramRieng !== null ? 'theo một mức riêng cho mọi doanh số' : r.theoThuViec ? 'theo mức thử việc' : r.bac === null ? 'chưa đạt mốc thử việc' : <>đạt mốc từ {short(m?.tu ?? 0)}</>}: <b>{dong(r.doanhSo)} × {pt(r.phanTram)} = {dong(r.hoaHong)}</b> hoa hồng, cộng <b>{dong(r.thuong)}</b> thưởng.{r.phanTramRieng === null && r.conThieuDeLenBac !== null && ` Thiếu ${dong(r.conThieuDeLenBac)} ₫ để lên mốc trên.`}</>}</p>
      <p>Tổng lương: {dong(c.tien)} + {dong(r.hoaHong)} + {dong(r.thuong)} = <b className="!text-primary">{dong(r.tongLuong)} ₫</b>{data.tamTinh ? ' (tạm tính)' : ''}.</p>
    </div>
  );
}

/** Cùng phép tính với GiaiThich, bày thành số; câu giải thích đầy đủ nằm trong dấu "i". */
function PhepTinh({ r, data }: { r: DongHoaHong; data: BaoCaoHoaHong }) {
  const c = r.coBan;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <HangSo ds={[
        { ten: 'Lương cơ bản', so: dong(c.tien), phu: c.san && !c.du ? 'chưa có lương cơ bản' : c.san?.toiThieu ? `tối thiểu, đủ ${dong(c.du)}` : c.san && c.tien < c.du ? `trên ${dong(c.du)}` : c.nhan === 100 || (c.xet === 'tien' && c.moc !== null && r.mucKpi.moc[c.moc].tien !== undefined) ? `đủ ${dong(c.du)}` : `${dong(c.du)} × ${pt(c.nhan)}` },
        c.xet === 'tien' ? { ten: 'Mốc đạt', so: chuMoc(r), phu: c.san ? `${trieu(c.san.chot)} / ${trieu(c.san.can)}` : c.thieu ? `thiếu ${trieu(c.thieu)}` : undefined } : { ten: 'Đạt KPI', so: c.dat === null ? '—' : pt(c.dat), phu: c.xet === 'khong' ? 'không xét' : c.thieuKpi || !c.so ? 'chưa đặt KPI' : `${soKpi(c.xet, c.so.thucTe)} / ${soKpi(c.xet, c.so.denNay)}` },
        { ten: 'Hoa hồng', so: dong(r.hoaHong), phu: !r.coChe ? 'chưa có nhóm' : !r.coCaiDat ? 'chưa có mốc' : `${dong(r.doanhSo)} × ${pt(r.phanTram)}` },
        { ten: 'Thưởng', so: dong(r.thuong) }, { ten: 'Tổng', so: dong(r.tongLuong) },
        ...(r.phanTramRieng === null && r.conThieuDeLenBac !== null ? [{ ten: 'Thiếu để lên mốc', so: dong(r.conThieuDeLenBac) }] : []),
      ]} /><InfoTip text={<GiaiThich r={r} data={data} />} />
    </div>
  );
}

const NGUON_VP: Record<string, string> = { 'team-web': 'Theo team chia trên web', 'nhan-su': 'Theo web nhân sự', ten: 'Theo chữ HN, TN sau tên trên POS' };
function ChiTiet({ r, data, khoa, tenNhom, onSua }: { r: DongHoaHong; data: BaoCaoHoaHong; khoa: boolean; tenNhom: (m: MaCoChe | null) => string; onSua: (s: SuaLuong) => void }) {
  const dat = (d: Extract<SuaLuong, { loai: 'nguoi' }>['dat']) => onSua({ loai: 'nguoi', id: r.id, dat: d });
  const riengGi = [r.rieng?.luongCoBan !== undefined && 'lương cơ bản', r.rieng?.kpi && 'mốc lương cơ bản', r.phanTramRieng !== null && 'phần trăm', r.rieng?.moc && 'mốc hoa hồng'].filter(Boolean).join(', ');
  return (
    <div className="my-2 space-y-4 rounded-2xl bg-surface-2 p-3 sm:p-4">
      {TOI_GIAN ? <PhepTinh r={r} data={data} /> : <GiaiThich r={r} data={data} />}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <label className="flex flex-wrap items-center gap-2 text-ink-2">Nhóm
          <select disabled={khoa} value={r.ganTay ? r.coChe ?? '' : ''} onChange={(e) => dat({ coChe: (e.target.value || null) as MaCoChe | null })} className="h-11 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink lg:h-9">
            <option value="">Theo gợi ý ({r.goiY ? tenNhom(r.goiY) : 'chưa xếp được'})</option>
            {MA_CO_CHE.filter((m) => BO_PHAN_CO_CHE[m] === r.boPhan).map((m) => <option key={m} value={m}>{tenNhom(m)}</option>)}
          </select></label>
        {r.vanPhong && r.vanPhongNguon !== 'tay' ? <span className="text-ink-2" title={NGUON_VP[r.vanPhongNguon ?? '']}>Văn phòng <b className="font-semibold text-ink">{TEN_VAN_PHONG[r.vanPhong]}</b></span>
          : <label className="flex flex-wrap items-center gap-2 text-ink-2">Văn phòng
            <select disabled={khoa} value={r.vanPhong ?? ''} onChange={(e) => dat({ vanPhong: (e.target.value || null) as MaVanPhong | null })} className="h-11 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink lg:h-9">
              <option value="">Chưa rõ, tính mức chung của nhóm</option>
              {VAN_PHONG.map((v) => <option key={v} value={v}>{TEN_VAN_PHONG[v]}</option>)}
            </select></label>}
        {r.coRieng && !khoa && <button type="button" className="btn" onClick={() => onSua({ loai: 've-chung', id: r.id })}>Về mức chung của nhóm</button>}
        <span hidden={TOI_GIAN && !r.coRieng} className="text-[12.5px] text-ink-3">{r.coRieng ? `Đang riêng: ${riengGi}.` : 'Đang theo Mức chung của nhóm và văn phòng. Sửa số nào ở đây thì chỉ người này đổi.'}</span>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
        <div><b className="mb-1.5 block text-[13px] text-ink">Mốc nhận lương cơ bản{r.rieng?.kpi && <Nhan>riêng</Nhan>}</b><MocCoBan key={r.id} kpi={r.mucKpi} dat={r.coBan.moc} boPhan={r.boPhan} khoa={khoa} noi={{ ten: r.ten, phu: 'Chỉ người này', coBan: r.coBan.du, kpi: r.mucKpi, dangAp: r.coBan.du, goi: 'Theo mức chung' }} onLuu={dat} /></div>
        <div><b className="mb-1.5 block text-[13px] text-ink">Hoa hồng theo mốc doanh số{r.rieng?.moc && <Nhan>riêng</Nhan>}</b>
          {!r.coChe ? <p className="text-[13px] text-warn">Chọn nhóm ở trên trước.</p>
            : r.phanTramRieng !== null ? <p className="text-[13px] text-ink-2">Người này ăn <b className="text-ink">{pt(r.phanTramRieng)}</b> cho mọi doanh số, không theo mốc. {!khoa && <button type="button" className="btn ml-1" onClick={() => dat({ phanTram: null })}>Về theo mốc</button>}</p>
            : <SuaMoc moc={r.moc} dat={r.bac === null ? null : r.mocDat} khoa={khoa} onLuu={(moc) => dat({ moc })} />}</div>
      </div>
      <DonDaNhan r={r} start={data.start} end={data.end} />
    </div>
  );
}

type Don = { id: string; orderId: string; posName: string; createdAt: string | null; statusName: string; net: number | null };
/** Danh sách đơn tạo ra doanh số của người này (API Đơn nguồn với bộ lọc sẵn). */
function DonDaNhan({ r, start, end }: { r: DongHoaHong; start: string; end: string }) {
  const [don, setDon] = useState<{ list: Don[]; page: number; more: boolean } | null>(null);
  const [dangTai, setDangTai] = useState(false);
  const tai = async (page: number) => {
    setDangTai(true);
    try {
      const q = new URLSearchParams({ posIds: r.theoPos.map((p) => p.posId).join(','), start, end, group: 'delivered', sellerId: r.id, page: String(page), size: '100' });
      const b = await apiJson<{ orders: Don[]; hasMore: boolean }>(`/api/raw/orders?${q}`);
      setDon((cur) => ({ list: page > 1 && cur ? [...cur.list, ...b.orders] : b.orders, page, more: b.hasMore }));
    } catch (e) { toast(e instanceof Error ? e.message : 'Không tải được danh sách đơn.', { kind: 'error' }); }
    finally { setDangTai(false); }
  };
  if (!r.donDaNhan) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3"><button type="button" className="btn" disabled={dangTai} onClick={() => void tai(1)}><ListOrdered size={14} />Xem {vi.format(r.donDaNhan)} đơn đã nhận</button>
        {r.theoPos.length > 1 && <span className="text-[12px] text-ink-3">{r.theoPos.filter((p) => p.don).map((p) => `${posName(p.posId)} ${short(p.doanhSo)}`).join(' · ')}</span>}</div>
      {don && <TableWrap maxHeight="20rem" sticky><table className="tbl text-[12.5px]">
        <thead><tr><th className="text-left">Mã đơn</th><th className="text-left">POS</th><th className="text-left">Ngày tạo</th><th className="text-left">Trạng thái</th><th className="r text-right">Doanh thu</th></tr></thead>
        <tbody>{don.list.map((o) => <tr key={o.id}><td className="num text-left">{o.orderId}</td><td className="text-left">{o.posName}</td><td className="num text-left">{luc(o.createdAt)}</td><td className="text-left">{o.statusName}</td><td className="num r text-right">{dong(o.net ?? 0)}</td></tr>)}</tbody>
      </table></TableWrap>}
      {don?.more && <button type="button" className="btn" disabled={dangTai} onClick={() => void tai(don.page + 1)}>Xem thêm đơn</button>}
    </div>
  );
}

function TheoNhom({ data }: { data: BaoCaoHoaHong }) {
  const list: TongNhom<MaCoChe | null>[] = [...data.theoCoChe, ...(data.chuaXep.nguoi ? [data.chuaXep] : [])];
  return (
    <ChartCard id="tong-theo-co-che" title={TOI_GIAN ? 'Theo nhóm' : 'Tổng theo nhóm'} subtitle={`Cả công ty, ${DU_AN.length} dự án × Sale và CSKH`}>
      <TableWrap><table className="tbl compact text-[12.5px]">
        <thead><tr><th className="text-left">Nhóm</th><th className="r text-right">Người</th><th className="r text-right">{TOI_GIAN ? 'Đã giao' : 'Doanh số giao thành công'}</th><th className="r text-right">{TOI_GIAN ? 'Lương cơ bản' : 'Lương cơ bản được nhận'}</th><th className="r text-right">Hoa hồng</th><th className="r text-right">Thưởng</th><th className="r text-right">Tổng lương</th></tr></thead>
        <tbody>{list.map((c) => <tr key={c.id ?? 'chua'} className={c.nguoi ? '' : 'text-ink-3'}><td className={`text-left font-medium ${c.id ? '' : 'text-warn'}`} title={c.id ? `Dự án ${TEN_DU_AN[DU_AN_CO_CHE[c.id]]}` : undefined}>{c.ten}</td><td className="num r text-right">{vi.format(c.nguoi)}</td><td className="num r text-right">{dong(c.doanhSo)}</td><td className="num r text-right">{dong(c.coBan)}</td><td className="num r text-right">{dong(c.hoaHong)}</td><td className="num r text-right">{dong(c.thuong)}</td><td className="num r text-right font-semibold">{dong(c.tongLuong)}</td></tr>)}</tbody>
      </table></TableWrap>
    </ChartCard>
  );
}
