// Cơ chế hoa hồng ẢO cho bản demo và test (mục Lương, 30/11/2026; theo dự án từ 06/12/2026). Số tròn tự đặt, KHÔNG phải cơ chế thật
// của công ty; cơ chế thật chỉ nhập vào cài đặt trên web thật (app_settings luong_co_che_v1), không bao giờ ghi vào repo.
// POS theo dự án ở đây cũng là cách chia ẢO (cố ý không giống cách chia thật), để bản demo có đủ 4 dự án và nhóm "Chưa xếp dự án".
import type { CaiDatLuu } from '@/lib/luong/cai-dat';
import type { BacHoaHong, CoChe, MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { BO_PHAN_CO_CHE, TEN_CO_CHE } from '@/lib/luong/hoa-hong-rules';

const TR = 1_000_000;
/** Một team CSKH ảo chia trên web tổng (web_teams_v1), để Cài đặt → Chia team của bản demo có sẵn một team.
 *  unit: đơn vị ảo trong lib/demo/world.ts lấy làm thành viên (bản demo ghép mã người khi ghi cài đặt). */
export const TEAM_CSKH_AO = { id: 'wt_0000a0a0-0000-4000-a000-00000000c5a1', name: 'CSKH Gà (ảo)', dept: 'cskh', office: null, unit: 'cskh-hn-1' } as const;

const coChe = (id: MaCoChe, kpi: number, thuViec: [number, number], bac: BacHoaHong[]): CoChe =>
  ({ id, ten: TEN_CO_CHE[id], boPhan: BO_PHAN_CO_CHE[id], kpi, thuViec, phanTramThuViec: 1, bac });

export const LUONG_AO: CaiDatLuu = {
  coChe: [
    coChe('sale-mycos', 200 * TR, [40 * TR, 80 * TR], [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 200 * TR, den: null, phanTram: 2.5, thuong: 2 * TR }]),
    coChe('cskh-mycos', 100 * TR, [20 * TR, 40 * TR], [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }]),
    coChe('sale-ga', 200 * TR, [40 * TR, 80 * TR], [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 150 * TR, den: null, phanTram: 2, thuong: 1 * TR }]),
    coChe('cskh-ga', 100 * TR, [20 * TR, 40 * TR], [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }]),
    coChe('sale-lon', 150 * TR, [30 * TR, 60 * TR], [{ tu: 60 * TR, den: 100 * TR, phanTram: 1.5, thuong: 0 }, { tu: 100 * TR, den: 150 * TR, phanTram: 2, thuong: 500_000 }, { tu: 150 * TR, den: null, phanTram: 2.5, thuong: 1 * TR }]),
    coChe('cskh-lon', 80 * TR, [20 * TR, 30 * TR], [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: 500_000 }]),
    coChe('sale-thuy-san', 150 * TR, [30 * TR, 60 * TR], [{ tu: 60 * TR, den: 120 * TR, phanTram: 1.5, thuong: 0 }, { tu: 120 * TR, den: null, phanTram: 2, thuong: 1 * TR }]),
    coChe('cskh-thuy-san', 80 * TR, [20 * TR, 30 * TR], [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 2.5, thuong: 500_000 }]),
  ],
  // Chia ẢO: hai POS để trống (megaroot, ho-hap-combo-2) nên người bán chủ yếu ở đó vào nhóm "Chưa xếp dự án".
  posDuAn: { mycos: ['oxytetra', 'mgt-apex'], ga: ['bio-nano'], lon: ['sieu-vo-gao'], 'thuy-san': ['thuy-san'] },
};

/** Bản lưu kiểu CŨ (4 cơ chế theo vùng, trước 06/12/2026) bằng số ảo: để test chuyển cài đặt lúc đọc. */
export const LUONG_AO_BAN_CU = {
  coChe: [
    { id: 'cskh-ga-mycos', ten: 'CSKH Gà và Mycos', boPhan: 'cskh', kpi: 100 * TR, thuViec: [20 * TR, 40 * TR], phanTramThuViec: 1,
      bac: [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }] },
    { id: 'cskh-tn', ten: 'CSKH Thái Nguyên', boPhan: 'cskh', kpi: 80 * TR, thuViec: [20 * TR, 30 * TR], phanTramThuViec: 1,
      bac: [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: 500_000 }] },
    { id: 'sale-tn', ten: 'Sale Thái Nguyên', boPhan: 'sale', kpi: 150 * TR, thuViec: [30 * TR, 60 * TR], phanTramThuViec: 1,
      bac: [{ tu: 60 * TR, den: 100 * TR, phanTram: 1.5, thuong: 0 }] },
    { id: 'sale', ten: 'Sale', boPhan: 'sale', kpi: 200 * TR, thuViec: [40 * TR, 80 * TR], phanTramThuViec: 1,
      bac: [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 200 * TR, den: null, phanTram: 2.5, thuong: 2 * TR }] },
  ],
  posNhomGaMycos: ['thuy-san', 'oxytetra'],
  teamNhomGaMycos: [TEAM_CSKH_AO.id],
};
