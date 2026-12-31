'use client';

// Khung đặt lương cơ bản và mốc doanh số bằng tiền (anh Vũ duyệt mẫu 30/12/2026): một khung dùng cho team, nhóm, văn phòng, từng người.
// Bấm Lưu mới gửi, một lần gọi cho mọi team đã chọn.
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { BoPhanLuong, KpiLuong } from '@/lib/luong/hoa-hong-rules';
import { KPI_KHONG_XET, sanCua, tinhMocTien } from '@/lib/luong/muc-luong';
import { docTien, docTrieu } from '@/lib/luong/doc-so';
import { chuTien, chuTrieu, doiKieu, hangTuKpi, kpiTuHang, kpiTuSan, themHang, tienHang, xepHang, type HangNhap } from '@/lib/luong/nhap-moc';
import { SuaKpi } from './luong-o-sua';
import { SegmentedControl, vi } from './ui-kit';

const pt = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}%`;
/** Phần thay đổi; phần không có là giữ nguyên, null là bỏ số đã đặt. */
export type DatMoc = { luongCoBan?: number | null; kpi?: KpiLuong | null };
export type NoiDat = {
  ten: string; phu: string;
  /** Số đang đặt ở chính nơi này; null = chưa đặt (hoặc các team đang khác nhau). */ coBan: number | null; kpi: KpiLuong | null;
  /** Lương cơ bản đang áp, để tính ra tiền khi ô trống; null = mỗi người một khác. */ dangAp: number | null;
  /** Chữ mờ trong ô lương cơ bản khi trống. */ goi: string;
  /** Đặt cho nhiều team: ô trống là giữ nguyên từng team. */ nhieu?: number;
};

export function KhungMoc({ noi, onLuu, onDong, veChung }: { noi: NoiDat; onLuu: (d: DatMoc) => void; onDong: () => void; /** Nút bỏ mức của nơi này; chưa đặt gì thì không có. */ veChung?: () => void }) {
  const sanDau = sanCua(noi.kpi), [cach, setCach] = useState<'ty-le' | 'moc'>(noi.kpi?.xet === 'tien' && !sanDau ? 'moc' : 'ty-le'), [san, setSan] = useState(sanDau ? chuTrieu(sanDau) : ''), [it, setIt] = useState(noi.kpi?.toiThieu ? chuTien(noi.kpi.toiThieu) : '');
  const cbDau = noi.coBan === null ? '' : chuTien(noi.coBan);
  const [cb, setCb] = useState(cbDau), [hang, setHang] = useState<HangNhap[]>(() => hangTuKpi(noi.kpi)), [thu, setThu] = useState<string | null>(null), [loi, setLoi] = useState('');
  const so = docTien(cb), coBan = cb.trim() ? so : noi.dangAp, doi = (id: number, p: Partial<HangNhap>) => { setLoi(''); setHang((l) => l.map((h) => (h.id === id ? { ...h, ...p } : h))); };
  const doc = () => (cach === 'ty-le' ? kpiTuSan(san, it) : kpiTuHang(hang)), { kpi } = doc(), thap = docTrieu(hang.at(-2)?.tu ?? ''), cao = kpi ? kpi.moc[kpi.moc.length - 1].tu : 0;
  // Chưa gõ gì thì thử sẵn mức hơi hụt mốc cao nhất, để thấy ngay người chưa đạt nhận bao nhiêu.
  const thuHien = thu ?? (cao ? chuTrieu(Math.round((cao * 0.85) / 1e5) * 1e5) : ''), chot = docTrieu(thuHien);
  const kq = kpi && chot !== null ? tinhMocTien(coBan ?? 0, kpi, { chot, ngay: 1, soNgay: 1 }) : null, m = kq && kpi!.moc[kq.moc ?? 0];
  // Đổi cách thì mang doanh số đã gõ sang, khỏi gõ lại.
  const doiCach = (c: 'ty-le' | 'moc') => {
    setLoi(''); setCach(c);
    if (c === 'moc' && docTrieu(san) && hang.every((h) => !h.tu.trim() && !h.nhan.trim())) setHang((l) => l.map((h, i) => (i ? h : { ...h, tu: san, nhan: '100' })));
    if (c === 'ty-le' && !san.trim()) setSan(hang[0].tu);
  };
  const luu = () => {
    const moi = doc(), d: DatMoc = {};
    if (cb.trim() && so === null) { setLoi('Lương cơ bản chưa đúng'); return; }
    if (moi.loi) { setLoi(moi.loi); return; }
    if (cb.trim() !== cbDau && (so !== null || !noi.nhieu)) d.luongCoBan = so;
    if (JSON.stringify(moi.kpi) !== JSON.stringify(noi.kpi?.xet === 'tien' ? noi.kpi : null) && (moi.kpi || !noi.nhieu)) d.kpi = moi.kpi;
    if (Object.keys(d).length) onLuu(d);
    onDong();
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onDong(); }}>
      <DialogContent className="luong-khung max-h-[92dvh] w-full max-w-[min(560px,calc(100%-1.5rem))] gap-0 overflow-y-auto rounded-[20px] p-5 sm:max-w-[min(560px,calc(100%-1.5rem))]">
        <DialogTitle className="pr-8 text-[18px] font-semibold text-ink">{noi.ten}</DialogTitle>
        <p className="text-[12px] text-ink-3">{noi.phu}</p>
        <div className="mt-4 text-[12px] text-ink-3"><span className="mb-1 block">Lương cơ bản</span>
          <span className="luong-o w-[190px]"><input aria-label="Lương cơ bản" inputMode="decimal" autoComplete="off" value={cb} placeholder={noi.goi} onChange={(e) => { setCb(e.target.value); setLoi(''); }} onBlur={() => so !== null && setCb(chuTien(so))} /><i>đ</i></span></div>
        <div className="mt-4"><SegmentedControl size="sm" ariaLabel="Cách nhận lương cơ bản" value={cach} onChange={doiCach} options={[{ value: 'ty-le', label: 'Theo tỷ lệ đạt' }, { value: 'moc', label: 'Theo từng mốc' }]} /></div>
        {cach === 'ty-le' ? <div className="mt-3 text-[12px] text-ink-3"><div className="grid grid-cols-2 gap-2.5"><div><span className="mb-1 block">Đủ lương từ</span>
          <span className="luong-o w-full"><input aria-label="Đủ lương từ" inputMode="decimal" autoComplete="off" value={san} onChange={(e) => { setSan(e.target.value); setLoi(''); }} onBlur={() => { const n = docTrieu(san); if (n) setSan(chuTrieu(n)); }} /><i>triệu</i></span></div>
          <div><span className="mb-1 block">Tối thiểu nhận</span>
          <span className="luong-o w-full"><input aria-label="Tối thiểu nhận" inputMode="decimal" autoComplete="off" value={it} placeholder="Không có" onChange={(e) => { setIt(e.target.value); setLoi(''); }} onBlur={() => { const n = docTien(it); if (n) setIt(chuTien(n)); }} /><i>đ</i></span></div></div>
          <p className="mt-2 text-[13px] text-ink-2">Dưới mức này: đạt bao nhiêu % nhận bấy nhiêu %</p></div> : <>
        <div className="luong-bac mt-3 text-[12px] text-ink-3"><span>Doanh số từ</span><span>Nhận</span></div>
        {hang.map((h, i) => {
          const cuoi = i === hang.length - 1, t = tienHang(h, coBan);
          return (
            <div key={h.id} className="luong-bac py-1.5">
              {cuoi ? <span className="text-[13px] text-ink-2">{thap ? `Dưới ${chuTrieu(thap)} triệu` : 'Dưới mốc'}</span>
                : <span className="luong-o"><input aria-label={`Mốc ${i + 1}, doanh số từ`} inputMode="decimal" autoComplete="off" value={h.tu} onChange={(e) => doi(h.id, { tu: e.target.value })} onBlur={() => setHang((l) => xepHang(l.map((x) => { const n = docTrieu(x.tu); return n ? { ...x, tu: chuTrieu(n) } : x; })))} /><i>triệu</i></span>}
              <span className="luong-o"><input aria-label={cuoi ? 'Nhận khi dưới mốc thấp nhất' : `Mốc ${i + 1}, nhận`} inputMode="decimal" autoComplete="off" value={h.nhan} onChange={(e) => doi(h.id, { nhan: e.target.value })} onBlur={() => { const n = h.kieu === 'đ' ? docTien(h.nhan) : null; if (n !== null) doi(h.id, { nhan: chuTien(n) }); }} /><i>{h.kieu}</i></span>
              <SegmentedControl size="sm" ariaLabel="Nhận theo" value={h.kieu} onChange={(k) => setHang((l) => l.map((x) => (x.id === h.id ? doiKieu(x, k, coBan) : x)))} options={[{ value: '%', label: '%' }, { value: 'đ', label: 'đ' }]} />
              {i > 0 && !cuoi ? <button type="button" className="luong-xoa" aria-label={`Xoá mốc ${i + 1}`} onClick={() => setHang((l) => l.filter((x) => x.id !== h.id))}><X size={16} /></button> : <span />}
              {t !== null && <small>{h.kieu === '%' ? `= ${chuTien(t)}đ` : coBan ? `= ${pt(Math.round((t / coBan) * 1000) / 10)} lương cơ bản` : ''}</small>}
            </div>
          );
        })}
        <button type="button" className="btn mt-1 justify-self-start" onClick={() => setHang(themHang)}><Plus size={14} />Thêm mốc</button></>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] bg-surface-2 px-3.5 py-3 text-[13px] text-ink-2">
          <span>Nếu một người đạt <span className="luong-o ml-1.5 w-[112px] align-middle"><input aria-label="Thử doanh số" inputMode="decimal" autoComplete="off" value={thuHien} onChange={(e) => setThu(e.target.value)} /><i>triệu</i></span></span>
          <output>nhận <b className="num text-[18px] font-semibold text-primary">{!kq || !m ? '–' : coBan === null ? (kq.san ? `${pt(Math.min(100, kq.san.dat))} lương cơ bản${kpi!.toiThieu && kq.san.dat < 100 ? `, ít nhất ${chuTien(kpi!.toiThieu)}đ` : ''}` : m.tien === undefined ? `${pt(m.nhan)} lương cơ bản` : `${chuTien(m.tien)}đ`) : `${chuTien(kq.tien)}đ`}</b>{kq?.san?.toiThieu && ' (tối thiểu)'}</output>
        </div>
        {loi && <p role="alert" className="mt-3 text-[13px] text-bad">{loi}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {veChung && <button type="button" className="btn mr-auto" onClick={() => { veChung(); onDong(); }}>Về mức chung</button>}
          <button type="button" className="btn" onClick={onDong}>Hủy</button>
          <button type="button" className="btn primary" onClick={luu}>{noi.nhieu ? `Lưu cho ${vi.format(noi.nhieu)} team` : 'Lưu'}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Mốc nhận lương cơ bản của một nhóm, văn phòng hoặc một người. Mốc % KPI đã lưu thì vẫn sửa như cũ. */
export function MocCoBan({ kpi, dat, boPhan, khoa, noi, onLuu }: { kpi: KpiLuong; /** Mốc đang đạt. */ dat: number | null; boPhan: BoPhanLuong; khoa: boolean; noi: NoiDat; onLuu: (d: DatMoc) => void }) {
  const [mo, setMo] = useState(false), theoKpi = kpi.xet !== 'tien' && kpi.xet !== 'khong';
  return (
    <div>
      {theoKpi ? <SuaKpi kpi={kpi} dat={dat} boPhan={boPhan} khoa={khoa} onLuu={(k) => onLuu({ kpi: k })} />
        : kpi.xet === 'khong' ? <p className="text-[13px] text-ink-2">Luôn nhận đủ</p>
        : sanCua(kpi) ? <p className="px-2 py-1.5 text-[13px] text-ink-2"><b className="block font-semibold text-ink">Đủ lương từ {chuTrieu(sanCua(kpi)!)} triệu</b>Dưới mức này: đạt bao nhiêu % nhận bấy nhiêu %{kpi.toiThieu ? `, tối thiểu ${chuTien(kpi.toiThieu)}đ` : ''}</p>
        : <ul className="text-[13px]">{kpi.moc.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => (
          <li key={x.tu} className={`flex justify-between gap-3 rounded-lg px-2 py-1.5 ${i === dat ? 'bg-primary/10 font-semibold text-ink' : 'text-ink-2'}`}><span>{x.tu ? `Từ ${chuTrieu(x.tu)} triệu` : `Dưới ${chuTrieu(kpi.moc[1]?.tu ?? 0)} triệu`}</span><span className="num">{x.tien === undefined ? pt(x.nhan) : `${chuTien(x.tien)}đ`}</span></li>
        ))}</ul>}
      {!khoa && <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => setMo(true)}>{kpi.xet === 'tien' ? 'Sửa mốc' : 'Đặt mốc doanh số'}</button>
        {!theoKpi && <button type="button" className="btn" onClick={() => onLuu({ kpi: { xet: 'doanh-so', moc: kpi.xet === 'khong' && kpi.moc.length > 1 ? kpi.moc : [{ tu: 0, nhan: 100 }, { tu: 100, nhan: 100 }] } })}>Theo % KPI</button>}
        {kpi.xet === 'tien' && <button type="button" className="btn" onClick={() => onLuu({ kpi: KPI_KHONG_XET })}>Luôn nhận đủ</button>}
      </div>}
      {mo && <KhungMoc noi={noi} onLuu={onLuu} onDong={() => setMo(false)} />}
    </div>
  );
}
