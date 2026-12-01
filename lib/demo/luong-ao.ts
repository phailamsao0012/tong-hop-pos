// Cơ chế hoa hồng ẢO cho bản demo và test (mục Lương, 30/11/2026). Số tròn tự đặt, KHÔNG phải cơ chế thật của công ty;
// cơ chế thật chỉ nhập vào cài đặt trên web thật (app_settings luong_co_che_v1), không bao giờ ghi vào repo.
import type { CaiDatLuong } from '@/lib/luong/cai-dat';

const TR = 1_000_000;
/** Team CSKH ảo chia trên web tổng (web_teams_v1) thuộc nhóm Gà và Mycos, để bản demo có cả CSKH trong team lẫn ngoài team.
 *  unit: đơn vị ảo trong lib/demo/world.ts lấy làm thành viên (bản demo ghép mã người khi ghi cài đặt). */
export const TEAM_NHOM_AO = { id: 'wt_0000a0a0-0000-4000-a000-00000000c5a1', name: 'CSKH Gà (ảo)', dept: 'cskh', office: null, unit: 'cskh-hn-1' } as const;
export const LUONG_AO: Omit<CaiDatLuong, 'capNhat'> = {
  coChe: [
    { id: 'cskh-ga-mycos', ten: 'CSKH Gà và Mycos', boPhan: 'cskh', kpi: 100 * TR, thuViec: [20 * TR, 40 * TR], phanTramThuViec: 1,
      bac: [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }] },
    { id: 'cskh-tn', ten: 'CSKH Thái Nguyên', boPhan: 'cskh', kpi: 80 * TR, thuViec: [20 * TR, 30 * TR], phanTramThuViec: 1,
      bac: [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: 500_000 }] },
    { id: 'sale-tn', ten: 'Sale Thái Nguyên', boPhan: 'sale', kpi: 150 * TR, thuViec: [30 * TR, 60 * TR], phanTramThuViec: 1,
      bac: [{ tu: 60 * TR, den: 100 * TR, phanTram: 1.5, thuong: 0 }, { tu: 100 * TR, den: 150 * TR, phanTram: 2, thuong: 500_000 }, { tu: 150 * TR, den: null, phanTram: 2.5, thuong: 1 * TR }] },
    { id: 'sale', ten: 'Sale', boPhan: 'sale', kpi: 200 * TR, thuViec: [40 * TR, 80 * TR], phanTramThuViec: 1,
      bac: [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 200 * TR, den: null, phanTram: 2.5, thuong: 2 * TR }] },
  ],
  // POS nhóm Gà và Mycos trong bản demo: chọn tạm hai POS ảo (chỉ dùng khi chưa chọn team nào).
  posNhomGaMycos: ['thuy-san', 'oxytetra'],
  // Team nhóm Gà và Mycos trong bản demo: một team CSKH ảo (TEAM_NHOM_AO), CSKH ngoài team tính CSKH Thái Nguyên.
  teamNhomGaMycos: [TEAM_NHOM_AO.id],
};
