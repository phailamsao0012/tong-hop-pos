'use client';

// Tab "Mức chung" của mục Lương (28/12/2026, thay Cài đặt → Cơ chế hoa hồng): mức của 8 nhóm và POS thuộc dự án nào.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BO_PHAN_CO_CHE, DU_AN, MA_CO_CHE, TEN_CO_CHE, TEN_DU_AN, TEN_VAN_PHONG, VAN_PHONG, duAnCuaPos, type BoPhanLuong, type DuAn, type KpiLuong, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { KPI_KHONG_XET, TEN_KPI, chuMocTien, mocTuBac, sanCua, type SuaLuong } from '@/lib/luong/muc-luong';
import { chuTrieu } from '@/lib/luong/nhap-moc';
import { POS } from '@/lib/shared/report-model';
import type { BaoCaoHoaHong } from '@/lib/luong/hoa-hong-report';
import { OSo, SuaMoc } from './luong-o-sua';
import { MocCoBan } from './luong-khung-moc';
import { TOI_GIAN } from './tg/co';
import { ChartCard, vi } from './ui-kit';

type DatNoi = Extract<SuaLuong, { loai: 'van-phong' }>['dat'];
/** Lương cơ bản và bảng theo KPI của một văn phòng, hoặc của mức chung. coBanRieng, kpiRieng: văn phòng đã đặt số riêng chưa (mức chung thì bỏ trống). */
function MucNoi({ ten, nhom, phu, coBan, coBanRieng, kpi, kpiRieng, boPhan, khoa, onSua }: { ten: string; nhom: string; phu: string; coBan: number; coBanRieng?: boolean; kpi: KpiLuong; kpiRieng?: boolean; boPhan: BoPhanLuong; khoa: boolean; onSua: (d: DatNoi) => void }) {
  const nguon = (rieng: boolean | undefined, bo: DatNoi) => rieng === undefined ? <span className="flex min-h-9 items-center text-[12.5px] text-ink-3">{TOI_GIAN ? 'Dùng khi văn phòng để trống' : 'Văn phòng chưa đặt riêng thì lấy số này'}</span> : rieng && !khoa
    ? <button type="button" className="flex min-h-9 items-center text-[12.5px] font-medium text-primary underline underline-offset-2" onClick={() => onSua(bo)}>Về mức chung</button>
    : <span className="flex min-h-9 items-center text-[12.5px] text-ink-3">{rieng ? 'Đang đặt riêng' : 'Đang theo mức chung'}</span>;
  return (
    <section aria-label={`${ten}, nhóm ${nhom}`} className="min-w-0 space-y-3 rounded-xl border border-line bg-surface p-3">
      <h4 className="text-[14px] font-semibold text-ink">{ten} <span className="block text-[12.5px] font-normal text-ink-3">{phu}</span></h4>
      <div className="text-[12.5px] font-semibold text-ink-2">Lương cơ bản<OSo nhan={`Lương cơ bản, ${ten}, nhóm ${nhom}`} value={coBan} khoa={khoa} onLuu={(luongCoBan) => onSua({ luongCoBan })} /><span className="font-normal">{nguon(coBanRieng, { luongCoBan: null })}</span></div>
      <div><b className="mb-1.5 block text-[13px] text-ink">Mốc nhận lương cơ bản</b><MocCoBan kpi={kpi} dat={null} boPhan={boPhan} khoa={khoa} noi={{ ten: nhom, phu: ten, coBan, kpi, dangAp: coBan, goi: 'Theo mức chung' }} onLuu={({ luongCoBan, kpi: k }) => onSua({ ...(luongCoBan === undefined ? {} : { luongCoBan }), ...(k === undefined ? {} : { kpi: k }) })} />{nguon(kpiRieng, { kpi: null })}</div>
    </section>
  );
}

export function MucChung({ data, khoa, onSua }: { data: BaoCaoHoaHong; khoa: boolean; onSua: (s: SuaLuong) => void }) {
  const [mo, setMo] = useState<MaCoChe | null>(null);
  return (
    <div className="space-y-4">
      <ChartCard id="muc-chung-nhom" title={TOI_GIAN ? 'Mức theo nhóm' : 'Mức chung của 8 nhóm'} subtitle="Lương cơ bản đặt theo văn phòng Hà Nội, Thái Nguyên; hoa hồng và thử việc dùng chung. Người có dấu riêng giữ số riêng của họ.">
        <div className="divide-y divide-line">
          {MA_CO_CHE.map((ma) => {
            const c = data.coChe.find((x) => x.id === ma), bp = BO_PHAN_CO_CHE[ma], kpi = c?.kpiLuong ?? KPI_KHONG_XET, dangMo = mo === ma;
            const trong = data.rows.filter((r) => r.coChe === ma), nguoi = trong.length, chuaRo = trong.filter((r) => !r.vanPhong).length;
            const nhom = (dat: Extract<SuaLuong, { loai: 'nhom' }>['dat']) => onSua({ loai: 'nhom', ma, dat });
            return (
              <div key={ma}>
                <button type="button" aria-expanded={dangMo} onClick={() => setMo(dangMo ? null : ma)} className="flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 py-2 text-left">
                  <span className="text-[14px] font-semibold text-ink">{c?.ten ?? TEN_CO_CHE[ma]} <span className="font-normal text-ink-3">{vi.format(nguoi)} người</span>
                    {data.chepTu[ma] && <span className="ml-1.5 rounded bg-warn-bg px-1.5 text-[11.5px] font-medium text-warn" title="Mốc đang chép tạm từ cơ chế cũ, chưa ai sửa">chép từ {data.chepTu[ma]}</span>}</span>
                  <span className="flex items-center gap-2 text-[12.5px] text-ink-3"><span className="num">Cơ bản {VAN_PHONG.map((v) => `${v.toUpperCase()} ${vi.format(c?.vanPhong?.[v]?.luongCoBan ?? c?.luongCoBan ?? 0)}`).join(', ')} · {c?.bac.length ? `${mocTuBac(c.bac).length} mốc` : 'chưa có mốc'} · {kpi.xet === 'khong' ? 'không xét KPI' : kpi.xet === 'tien' ? <span title={chuMocTien(kpi)}>{sanCua(kpi) ? `đủ lương từ ${chuTrieu(sanCua(kpi)!)} triệu` : 'mốc doanh số'}</span> : `xét KPI ${TEN_KPI(kpi.xet, bp)}`}</span>
                    <ChevronDown size={16} className={`shrink-0 transition-transform ${dangMo ? 'rotate-180' : ''}`} /></span>
                </button>
                {dangMo && (
                  <div className="mb-3 space-y-5 rounded-xl bg-surface-2 p-3">
                    <div className="grid gap-4 lg:grid-cols-3 lg:gap-3">
                      {VAN_PHONG.map((vp) => {
                        const m = c?.vanPhong?.[vp], dat = (d: Extract<SuaLuong, { loai: 'van-phong' }>['dat']) => onSua({ loai: 'van-phong', ma, vp, dat: d });
                        return <MucNoi key={vp} ten={TEN_VAN_PHONG[vp]} nhom={TEN_CO_CHE[ma]} phu={`${vi.format(trong.filter((r) => r.vanPhong === vp).length)} người`}
                          coBan={m?.luongCoBan ?? c?.luongCoBan ?? 0} coBanRieng={m?.luongCoBan !== undefined} kpi={m?.kpiLuong ?? kpi} kpiRieng={!!m?.kpiLuong} boPhan={bp} khoa={khoa} onSua={dat} />;
                      })}
                      <MucNoi ten="Mức chung của nhóm" nhom={TEN_CO_CHE[ma]} phu={`${vi.format(chuaRo)} người chưa rõ văn phòng`} coBan={c?.luongCoBan ?? 0} kpi={kpi} boPhan={bp} khoa={khoa}
                        onSua={(d) => nhom({ ...(typeof d.luongCoBan === 'number' ? { luongCoBan: d.luongCoBan } : {}), ...(d.kpi === undefined ? {} : { kpi: d.kpi ?? KPI_KHONG_XET }) })} />
                    </div>
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                      <div><b className="mb-1.5 block text-[13px] text-ink">{TOI_GIAN ? 'Mốc hoa hồng' : 'Hoa hồng theo mốc doanh số (chung hai văn phòng)'}</b><SuaMoc moc={mocTuBac(c?.bac ?? [])} dat={null} khoa={khoa} onLuu={(moc) => nhom({ moc })} /></div>
                      <div>
                        <b className="mb-1.5 block text-[13px] text-ink">{TOI_GIAN ? 'Thử việc' : 'Thử việc (chung hai văn phòng)'}</b>
                        {c?.thuViec ? (
                          <div className="grid grid-cols-3 gap-2 text-[11.5px] font-semibold text-ink-3">
                            <div>Tháng 1 cần đạt<OSo nhan="Mốc thử việc tháng 1" value={c.thuViec[0]} khoa={khoa} onLuu={(x) => nhom({ thuViec: [x, c.thuViec![1]] })} /></div>
                            <div>Tháng 2 cần đạt<OSo nhan="Mốc thử việc tháng 2" value={c.thuViec[1]} khoa={khoa} onLuu={(x) => nhom({ thuViec: [c.thuViec![0], x] })} /></div>
                            <div>Đạt thì ăn<OSo nhan="Phần trăm thử việc" kieu="phan" value={c.phanTramThuViec} khoa={khoa} onLuu={(phanTramThuViec) => nhom({ phanTramThuViec })} /></div>
                          </div>
                        ) : <p className="text-[12.5px] text-ink-3">{TOI_GIAN ? 'Như chính thức. ' : 'Không có mức thử việc riêng, tính như chính thức. '}{!khoa && <button type="button" className="btn ml-1" onClick={() => nhom({ thuViec: [0, 0] })}>Đặt mức thử việc</button>}</p>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ChartCard>
      <ChartCard id="pos-theo-du-an" title={TOI_GIAN ? 'Cửa hàng theo dự án' : 'POS thuộc dự án nào'} subtitle="Dùng để tự xếp nhóm: người bán nhiều nhất ở dự án nào thì vào nhóm của dự án đó.">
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
