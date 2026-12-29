'use client';

// Ô sửa của mục Lương (anh Vũ chọn "Bảng sửa ngay" 28/12/2026): gõ số rồi Enter hoặc bấm ra ngoài là tự lưu; Esc bỏ. Gõ được "6tr", "1,5".
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { KPI_XET, type BoPhanLuong, type KpiLuong, type KpiXet, type MocKpi } from '@/lib/luong/hoa-hong-rules';
import { TEN_KPI, type Moc } from '@/lib/luong/muc-luong';
import { docPhan, docTien } from '@/lib/luong/doc-so';
import { TOI_GIAN } from './tg/co';
import { toast } from './ui-kit';

const so = (n: number, le = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: le });

export function OSo({ value, onLuu, nhan, kieu = 'tien', max, rieng, khoa, title, id }: {
  value: number; onLuu: (n: number) => void; /** Tên ô cho trình đọc màn hình. */ nhan: string; kieu?: 'tien' | 'phan'; max?: number;
  /** Số đặt riêng của một người: tô màu. */ rieng?: boolean; khoa?: boolean; title?: string; id?: string;
}) {
  const [chu, setChu] = useState<string | null>(null);
  const hien = kieu === 'tien' ? so(value) : so(value, 3);
  const xong = () => {
    if (chu === null) return;
    const n = kieu === 'tien' ? docTien(chu) : docPhan(chu, max);
    setChu(null);
    if (chu.trim() === hien) return;
    if (n === null) { toast('Số chưa đúng, giữ số cũ.', { kind: 'error' }); return; }
    if (n !== value) onLuu(n);
  };
  return (
    <span className="relative block">
      <input id={id} type="text" inputMode="decimal" autoComplete="off" aria-label={nhan} title={title} disabled={khoa} value={chu ?? hien}
        // Chọn hết ngay lúc bấm vào: không để con trỏ rơi vào giữa số cũ rồi gõ chen thành số khác.
        onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.preventDefault(); e.currentTarget.focus(); } }}
        onFocus={(e) => { setChu(hien); e.currentTarget.select(); }}
        onChange={(e) => setChu(e.target.value)} onBlur={xong}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') setChu(null); }}
        className={`num h-11 w-full rounded-lg border px-1.5 text-right text-[13.5px] sm:px-2 font-semibold text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-3 lg:h-9 lg:text-[13px] ${kieu === 'phan' ? 'pr-5 sm:pr-6' : ''} ${rieng ? 'border-warn/50 bg-warn-bg' : 'border-line bg-surface hover:border-primary'}`} />
      {kieu === 'phan' && <span aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[12px] text-ink-3">%</span>}
    </span>
  );
}

const NutXoa = ({ nhan, onClick }: { nhan: string; onClick: () => void }) => (
  <button type="button" aria-label={nhan} title={nhan} onClick={onClick} className="flex h-11 w-8 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-bad lg:h-9"><X size={16} /></button>
);

/** Các mốc hoa hồng: từ doanh số nào, ăn bao nhiêu %, thưởng thêm. */
export function SuaMoc({ moc, dat, khoa, onLuu }: { moc: Moc[]; /** Mốc đang đạt (tô khung). */ dat: number | null; khoa?: boolean; onLuu: (m: Moc[]) => void }) {
  const doi = (i: number, p: Partial<Moc>) => {
    const m = moc.map((x, j) => (j === i ? { ...x, ...p } : x));
    if (new Set(m.map((x) => x.tu)).size < m.length) { toast('Đã có mốc này rồi, chọn số khác.', { kind: 'error' }); return; }
    onLuu(m.sort((a, b) => a.tu - b.tu));
  };
  const luoi = 'grid grid-cols-[minmax(0,1.9fr)_minmax(0,.95fr)_minmax(0,1.4fr)_1.75rem] items-center gap-1.5 rounded-xl border-2 px-1.5 py-1';
  const them = () => { const c = moc.at(-1); onLuu([...moc, { tu: c ? (c.tu ? c.tu + 50_000_000 : 50_000_000) : 0, phanTram: c?.phanTram ?? 0, thuong: c?.thuong ?? 0 }]); };
  return (
    <div>
      <div className={`${luoi} border-transparent py-0 text-[11.5px] font-semibold text-ink-3`}><span>Từ doanh số</span><span>Ăn</span><span>Thưởng thêm</span><span /></div>
      {moc.map((m, i) => (
        <div key={m.tu} className={`${luoi} ${i === dat ? 'border-primary bg-surface' : 'border-transparent'}`}>
          <OSo nhan={`Mốc ${i + 1}: từ doanh số`} value={m.tu} khoa={khoa || (i === 0 && m.tu === 0)} onLuu={(tu) => doi(i, { tu })} />
          <OSo nhan={`Mốc ${i + 1}: phần trăm hoa hồng`} kieu="phan" value={m.phanTram} khoa={khoa} onLuu={(phanTram) => doi(i, { phanTram })} />
          <OSo nhan={`Mốc ${i + 1}: thưởng thêm`} value={m.thuong} khoa={khoa} onLuu={(thuong) => doi(i, { thuong })} />
          {!khoa && i > 0 ? <NutXoa nhan={`Xoá mốc từ ${so(m.tu)}`} onClick={() => onLuu(moc.filter((_, j) => j !== i))} /> : <span />}
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {!khoa && <button type="button" className="btn" onClick={them}><Plus size={14} />Thêm mốc</button>}
        {!TOI_GIAN && dat !== null && <span className="text-[12px] text-ink-3">Khung xanh là mốc đang đạt.</span>}
      </div>
    </div>
  );
}

const VI_DU_KPI: MocKpi[] = [{ tu: 0, nhan: 60 }, { tu: 80, nhan: 80 }, { tu: 100, nhan: 100 }];
/** Lương cơ bản theo KPI: xét KPI nào, đạt từ bao nhiêu % thì nhận bao nhiêu % lương cơ bản. */
export function SuaKpi({ kpi, dat, boPhan, khoa, onLuu }: { kpi: KpiLuong; dat: number | null; boPhan: BoPhanLuong; khoa?: boolean; onLuu: (k: KpiLuong) => void }) {
  const doi = (i: number, p: Partial<MocKpi>) => {
    const moc = kpi.moc.map((x, j) => (j === i ? { ...x, ...p } : x));
    if (new Set(moc.map((x) => x.tu)).size < moc.length) { toast('Đã có mức này rồi, chọn số khác.', { kind: 'error' }); return; }
    onLuu({ ...kpi, moc: moc.sort((a, b) => a.tu - b.tu) });
  };
  // Bảng mức luôn hiện (anh Vũ 29/12/2026: sếp không tìm ra chỗ này). Chưa xét KPI thì hiện mờ: mức đã lưu, chưa có thì ví dụ.
  const tat = kpi.xet === 'khong', viDu = tat && kpi.moc.length < 2, moc = viDu ? VI_DU_KPI : kpi.moc;
  const chon = (xet: KpiXet) => onLuu(kpi.moc.length > 1 || xet === 'khong' ? { ...kpi, xet } : { xet, moc: [{ tu: 0, nhan: 100 }, { tu: 100, nhan: 100 }] });
  const them = () => { const t = [80, 90, 70, 50, 60, 95, 85].find((x) => !kpi.moc.some((m) => m.tu === x)) ?? kpi.moc.at(-1)!.tu + 5; const truoc = [...kpi.moc].reverse().find((m) => m.tu < t); onLuu({ ...kpi, moc: [...kpi.moc, { tu: t, nhan: truoc?.nhan ?? 100 }].sort((a, b) => a.tu - b.tu) }); };
  const luoi = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-1.5 rounded-xl border-2 px-1.5 py-1';
  return (
    <div>
      {tat ? <div className="mb-2 rounded-xl border border-line bg-surface p-3">
        <p className="text-[13px] text-ink-2">{TOI_GIAN ? 'Không xét KPI, luôn nhận đủ.' : <><b className="text-ink">Đang không xét KPI:</b> đạt hay không đạt vẫn nhận đủ 100% lương cơ bản.</>}</p>
        {!khoa && <fieldset className="mt-2 flex flex-wrap items-center gap-2"><legend className={TOI_GIAN ? 'sr-only' : 'mb-1.5 text-[13px] text-ink-2'}>Muốn trừ khi không đạt thì bấm bật một loại KPI:</legend>
          {KPI_XET.filter((x) => x !== 'khong').map((x) => <button key={x} type="button" className="btn" onClick={() => chon(x)}>Xét KPI {TEN_KPI(x, boPhan)}</button>)}</fieldset>}
      </div> : <select aria-label="KPI dùng để xét lương cơ bản" disabled={khoa} value={kpi.xet} onChange={(e) => chon(e.target.value as KpiXet)}
        className="mb-1.5 h-11 w-full rounded-lg border border-line bg-surface px-2 text-[13.5px] text-ink lg:h-9 lg:text-[13px]">
        {KPI_XET.map((x) => <option key={x} value={x}>{x === 'khong' ? 'Không xét KPI, luôn nhận đủ' : `Xét KPI ${TEN_KPI(x, boPhan)}`}</option>)}
      </select>}
      <div className={tat ? 'opacity-90' : undefined}>
        {viDu && <p className="px-1.5 text-[12px] text-ink-2">Ví dụ, chưa áp dụng:</p>}
        <div className={`${luoi} border-transparent py-0 text-[11.5px] font-semibold text-ink-3`}><span>Đạt KPI từ</span><span>Nhận lương cơ bản</span><span /></div>
        {moc.map((m, i) => (
          <div key={m.tu} className={`${luoi} ${!tat && i === dat ? 'border-primary bg-surface' : 'border-transparent'}`}>
            <OSo nhan={`Mức ${i + 1}: đạt từ bao nhiêu phần trăm KPI`} kieu="phan" max={1000} value={m.tu} khoa={khoa || tat || i === 0} onLuu={(tu) => doi(i, { tu })} />
            <OSo nhan={`Mức ${i + 1}: nhận bao nhiêu phần trăm lương cơ bản`} kieu="phan" value={m.nhan} khoa={khoa || tat} onLuu={(nhan) => doi(i, { nhan })} />
            {!khoa && !tat && i > 0 ? <NutXoa nhan={`Xoá mức từ ${so(m.tu, 1)}%`} onClick={() => onLuu({ ...kpi, moc: kpi.moc.filter((_, j) => j !== i) })} /> : <span />}
          </div>
        ))}
      </div>
      {!tat && !khoa && <button type="button" className="btn mt-2" onClick={them}><Plus size={14} />Thêm mức</button>}
      {!tat && moc.every((m) => m.nhan === 100) && <p className="mt-2 text-[12.5px] text-warn">{TOI_GIAN ? 'Mọi mức 100%, ai cũng nhận đủ.' : 'Mọi mức đang là 100% nên ai cũng nhận đủ. Gõ số nhỏ hơn ở cột “Nhận lương cơ bản” để trừ khi không đạt.'}</p>}
    </div>
  );
}
