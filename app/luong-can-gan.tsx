'use client';

// Khung "Cần gán" đầu bảng Lương (29/12/2026): gán văn phòng, nhóm ngay tại chỗ, lưu cùng đường với khung "Cách tính" của từng người.
import { BO_PHAN_CO_CHE, MA_CO_CHE, TEN_BO_PHAN, TEN_VAN_PHONG, VAN_PHONG, type MaCoChe, type MaVanPhong } from '@/lib/luong/hoa-hong-rules';
import type { SuaLuong } from '@/lib/luong/muc-luong';
import type { DongHoaHong } from '@/lib/luong/hoa-hong-report';
import { canGan } from '@/lib/luong/can-gan';
import { TOI_GIAN } from './tg/co';
import { vi } from './ui-kit';

const O_CHON = 'h-11 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink lg:h-9';

export function CanGan({ rows, khoa, tenNhom, onSua }: {
  rows: DongHoaHong[]; khoa: boolean; tenNhom: (m: MaCoChe | null) => string;
  onSua: (lan: { sua: SuaLuong; nhom: MaCoChe | null; vanPhong: MaVanPhong | null }) => void;
}) {
  const { list, chuaCoDon } = canGan(rows);
  if (!list.length) return null;
  return (
    <section id="can-gan" className="card p-3 sm:p-4" aria-label="Người cần gán">
      <b className="text-[14px] text-ink">{TOI_GIAN ? 'Cần gán' : `Cần gán: ${vi.format(list.length)} người có đơn trong tháng`}</b>
      <p hidden={TOI_GIAN} className="text-[12.5px] text-ink-2">Chưa rõ văn phòng thì đang tính lương cơ bản theo mức chung của nhóm. Xếp người vào team ở Cài đặt, mục Team &amp; tài khoản, thì web tự biết văn phòng.
        {chuaCoDon > 0 && ` Còn ${vi.format(chuaCoDon)} người chưa có đơn trong tháng cũng chưa rõ văn phòng.`}</p>
      <ul className="mt-2 divide-y divide-line">
        {list.map(({ r, thieuVanPhong, thieuNhom }) => {
          const dat = (d: Extract<SuaLuong, { loai: 'nguoi' }>['dat']) => onSua({ sua: { loai: 'nguoi', id: r.id, dat: d }, nhom: r.coChe, vanPhong: r.vanPhong });
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-[13.5px]">
              <span className="min-w-0 flex-1 basis-48"><b className="font-semibold text-ink">{r.ten}</b><span className="block text-[12px] text-ink-3">{TEN_BO_PHAN[r.boPhan]} · {tenNhom(r.coChe)}</span></span>
              {thieuVanPhong && <label className="flex items-center gap-2 text-[13px] text-ink-2">Văn phòng
                <select disabled={khoa} value="" aria-label={`Văn phòng của ${r.ten}`} onChange={(e) => e.target.value && dat({ vanPhong: e.target.value as MaVanPhong })} className={O_CHON}>
                  <option value="">Chọn</option>{VAN_PHONG.map((v) => <option key={v} value={v}>{TEN_VAN_PHONG[v]}</option>)}
                </select></label>}
              {thieuNhom && <label className="flex items-center gap-2 text-[13px] text-ink-2">Nhóm
                <select disabled={khoa} value="" aria-label={`Nhóm của ${r.ten}`} onChange={(e) => e.target.value && dat({ coChe: e.target.value as MaCoChe })} className={O_CHON}>
                  <option value="">Chọn</option>{MA_CO_CHE.filter((m) => BO_PHAN_CO_CHE[m] === r.boPhan).map((m) => <option key={m} value={m}>{tenNhom(m)}</option>)}
                </select></label>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
