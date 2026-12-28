'use client';

// Tab "Mức chung" của mục Lương (28/12/2026, thay Cài đặt → Cơ chế hoa hồng): mức của 8 nhóm và POS thuộc dự án nào.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BO_PHAN_CO_CHE, DU_AN, MA_CO_CHE, TEN_CO_CHE, TEN_DU_AN, duAnCuaPos, type DuAn, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { KPI_KHONG_XET, TEN_KPI, mocTuBac, type SuaLuong } from '@/lib/luong/muc-luong';
import { POS } from '@/lib/shared/report-model';
import type { BaoCaoHoaHong } from '@/lib/luong/hoa-hong-report';
import { OSo, SuaKpi, SuaMoc } from './luong-o-sua';
import { ChartCard, vi } from './ui-kit';

export function MucChung({ data, khoa, onSua }: { data: BaoCaoHoaHong; khoa: boolean; onSua: (s: SuaLuong) => void }) {
  const [mo, setMo] = useState<MaCoChe | null>(null);
  return (
    <div className="space-y-4">
      <ChartCard id="muc-chung-nhom" title="Mức chung của 8 nhóm" subtitle="Đặt một lần cho cả nhóm. Người có dấu riêng giữ số riêng của họ.">
        <div className="divide-y divide-line">
          {MA_CO_CHE.map((ma) => {
            const c = data.coChe.find((x) => x.id === ma), bp = BO_PHAN_CO_CHE[ma], kpi = c?.kpiLuong ?? KPI_KHONG_XET, dangMo = mo === ma;
            const nguoi = data.rows.filter((r) => r.coChe === ma).length, nhom = (dat: Extract<SuaLuong, { loai: 'nhom' }>['dat']) => onSua({ loai: 'nhom', ma, dat });
            return (
              <div key={ma}>
                <button type="button" aria-expanded={dangMo} onClick={() => setMo(dangMo ? null : ma)} className="flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 py-2 text-left">
                  <span className="text-[14px] font-semibold text-ink">{c?.ten ?? TEN_CO_CHE[ma]} <span className="font-normal text-ink-3">{vi.format(nguoi)} người</span>
                    {data.chepTu[ma] && <span className="ml-1.5 rounded bg-warn-bg px-1.5 text-[11.5px] font-medium text-warn" title="Mốc đang chép tạm từ cơ chế cũ, chưa ai sửa">chép từ {data.chepTu[ma]}</span>}</span>
                  <span className="flex items-center gap-2 text-[12.5px] text-ink-3"><span className="num">Cơ bản {vi.format(c?.luongCoBan ?? 0)} · {c?.bac.length ? `${mocTuBac(c.bac).length} mốc` : 'chưa có mốc'} · {kpi.xet === 'khong' ? 'không xét KPI' : `xét KPI ${TEN_KPI(kpi.xet, bp)}`}</span>
                    <ChevronDown size={16} className={`shrink-0 transition-transform ${dangMo ? 'rotate-180' : ''}`} /></span>
                </button>
                {dangMo && (
                  <div className="mb-3 grid gap-5 rounded-xl bg-surface-2 p-3 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
                    <div className="space-y-4">
                      <div className="block max-w-56 text-[12.5px] font-semibold text-ink-2">Lương cơ bản của nhóm<OSo nhan={`Lương cơ bản của nhóm ${TEN_CO_CHE[ma]}`} value={c?.luongCoBan ?? 0} khoa={khoa} onLuu={(luongCoBan) => nhom({ luongCoBan })} /></div>
                      <div><b className="mb-1.5 block text-[13px] text-ink">Lương cơ bản theo KPI</b><SuaKpi kpi={kpi} dat={null} boPhan={bp} khoa={khoa} onLuu={(k) => nhom({ kpi: k })} /></div>
                    </div>
                    <div className="space-y-4">
                      <div><b className="mb-1.5 block text-[13px] text-ink">Hoa hồng theo mốc doanh số</b><SuaMoc moc={mocTuBac(c?.bac ?? [])} dat={null} khoa={khoa} onLuu={(moc) => nhom({ moc })} /></div>
                      <div>
                        <b className="mb-1.5 block text-[13px] text-ink">Thử việc</b>
                        {c?.thuViec ? (
                          <div className="grid grid-cols-3 gap-2 text-[11.5px] font-semibold text-ink-3">
                            <div>Tháng 1 cần đạt<OSo nhan="Mốc thử việc tháng 1" value={c.thuViec[0]} khoa={khoa} onLuu={(x) => nhom({ thuViec: [x, c.thuViec![1]] })} /></div>
                            <div>Tháng 2 cần đạt<OSo nhan="Mốc thử việc tháng 2" value={c.thuViec[1]} khoa={khoa} onLuu={(x) => nhom({ thuViec: [c.thuViec![0], x] })} /></div>
                            <div>Đạt thì ăn<OSo nhan="Phần trăm thử việc" kieu="phan" value={c.phanTramThuViec} khoa={khoa} onLuu={(phanTramThuViec) => nhom({ phanTramThuViec })} /></div>
                          </div>
                        ) : <p className="text-[12.5px] text-ink-3">Không có mức thử việc riêng, tính như chính thức. {!khoa && <button type="button" className="btn ml-1" onClick={() => nhom({ thuViec: [0, 0] })}>Đặt mức thử việc</button>}</p>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ChartCard>
      <ChartCard id="pos-theo-du-an" title="POS thuộc dự án nào" subtitle="Dùng để tự xếp nhóm: người bán nhiều nhất ở dự án nào thì vào nhóm của dự án đó.">
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
          {POS.map((p) => (
            <label key={p.id} className="flex items-center justify-between gap-3 text-[13px] text-ink">{p.name}
              <select disabled={khoa} value={duAnCuaPos(data.posDuAn, p.id) ?? ''} onChange={(e) => onSua({ loai: 'pos', pos: p.id, duAn: (e.target.value || null) as DuAn | null })} className="h-11 w-40 rounded-lg border border-line bg-surface px-2 text-[13px] lg:h-9">
                <option value="">Không dự án nào</option>
                {DU_AN.map((d) => <option key={d} value={d}>{TEN_DU_AN[d]}</option>)}
              </select>
            </label>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
