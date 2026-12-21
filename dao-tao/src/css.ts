// CSS viết tay 1 file cho web đào tạo Thú y 5 ngày.
// Màu thương hiệu Megatech: xanh đậm #186932, xanh sáng #7dbe34, nền sáng, chữ đen, chỉ xanh lá cho Đạt/xong và đỏ cho Chưa đạt/lỗi.
// Cỡ chữ >= 16px trên điện thoại, tuyệt đối không thanh cuộn ngang toàn trang ở màn 360px.
export const CSS_DAO_TAO = `
:root {
  --xanh: #186932;
  --xanh-dam: #114d24;
  --xanh-sang: #7dbe34;
  --xanh-nen: #ebf5ee;
  --xanh-vien: #b8dcc2;
  --do: #b91c1c;
  --do-nen: #fef2f2;
  --do-vien: #fecaca;
  --nen: #f5f8f6;
  --the: #ffffff;
  --chu: #111827;
  --chu-phu: #4b5563;
  --chu-mo: #6b7280;
  --vien: #d8e2dc;
  --xam-nen: #f3f4f6;
  --bong: 0 2px 10px rgba(17, 24, 39, 0.05);
  --bo: 12px;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  background: var(--nen);
  color: var(--chu);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 16px;
  line-height: 1.55;
  -webkit-text-size-adjust: 100%;
}

a {
  color: var(--xanh);
  text-decoration: none;
}
a:hover {
  text-decoration: underline;
}

button, input, select, textarea {
  font-family: inherit;
  font-size: 16px;
  line-height: 1.4;
}

img {
  max-width: 100%;
  height: auto;
  display: block;
}

/* Thanh đầu trang */
.dau-trang {
  background: var(--the);
  border-bottom: 1px solid var(--vien);
  position: sticky;
  top: 0;
  z-index: 30;
}
.dau-trang-trong {
  max-width: 1120px;
  margin: 0 auto;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.thuong-hieu {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--chu);
  font-weight: 700;
  min-width: 0;
}
.thuong-hieu:hover {
  text-decoration: none;
}
.logo-o {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: linear-gradient(135deg, var(--xanh) 0%, #238643 70%, var(--xanh-sang) 100%);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 18px;
  flex-shrink: 0;
}
.ten-web {
  font-size: 16px;
  line-height: 1.25;
  min-width: 0;
}
.ten-web small {
  display: block;
  font-weight: 500;
  font-size: 13px;
  color: var(--chu-phu);
}
.cum-tai-khoan {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.nhan-nguoi-dung {
  font-size: 14px;
  color: var(--chu-phu);
  background: var(--xam-nen);
  padding: 5px 10px;
  border-radius: 999px;
  max-width: 100%;
  overflow-wrap: anywhere;
}

/* Thanh chế độ xem thử Admin (V2.2) */
.thanh-vai-admin {
  background: var(--xanh-nen);
  border-bottom: 1px solid var(--xanh-vien);
  width: 100%;
}
.thanh-vai-trong {
  max-width: 1120px;
  margin: 0 auto;
  padding: 8px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.cum-vai {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.nhan-vai {
  font-size: 14px;
  font-weight: 600;
  color: var(--xanh-dam);
}
.nhom-nut-vai {
  display: inline-flex;
  align-items: center;
  background: #fff;
  border: 1px solid var(--xanh-vien);
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}
.nut-chon-vai {
  border: none;
  background: transparent;
  color: var(--chu);
  font-weight: 700;
  font-size: 14px;
  padding: 5px 12px;
  border-radius: 6px;
  cursor: pointer;
  min-height: 32px;
}
.nut-chon-vai:hover:not(:disabled) {
  background: var(--xam-nen);
}
.nut-chon-vai.vai-kich-hoat {
  background: var(--xanh);
  color: #fff;
}

/* Khung nội dung */
.khung-chinh {
  max-width: 1120px;
  margin: 0 auto;
  padding: 20px 16px 48px;
  width: 100%;
}
.khung-hep {
  max-width: 460px;
  margin: 28px auto;
  padding: 0 14px;
  width: 100%;
}

.duong-dan-muc {
  font-size: 14px;
  color: var(--chu-phu);
  margin-bottom: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.the {
  background: var(--the);
  border: 1px solid var(--vien);
  border-radius: var(--bo);
  padding: 18px;
  box-shadow: var(--bong);
  min-width: 0;
}
.the + .the {
  margin-top: 16px;
}
.luoi-ngay > .the,
.luoi-san-pham > .the,
.bo-cuc-buoc > .the {
  margin-top: 0;
}

/* Nút bấm */
.nut {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 16px;
  border-radius: 9px;
  border: 1px solid transparent;
  font-weight: 600;
  font-size: 16px;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s, border-color 0.15s, opacity 0.15s;
  min-height: 44px;
  text-align: center;
}
.nut:hover {
  text-decoration: none;
}
.nut:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.nut-chinh {
  background: var(--xanh);
  color: #fff;
}
.nut-chinh:hover:not(:disabled) {
  background: var(--xanh-dam);
}
.nut-phu {
  background: #fff;
  color: var(--chu);
  border-color: var(--vien);
}
.nut-phu:hover:not(:disabled) {
  background: var(--xam-nen);
}
.nut-nho {
  padding: 6px 12px;
  min-height: 36px;
  font-size: 14px;
}
.nut-day {
  width: 100%;
}

/* Nhãn trạng thái (chỉ xanh lá cho Đạt/xong, đỏ cho Chưa đạt/lỗi, xám cho trung tính/khoá) */
.huy-hieu {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.hh-xong {
  background: var(--xanh-nen);
  color: var(--xanh);
  border: 1px solid var(--xanh-vien);
}
.hh-loi {
  background: var(--do-nen);
  color: var(--do);
  border: 1px solid var(--do-vien);
}
.hh-xam {
  background: var(--xam-nen);
  color: var(--chu-phu);
  border: 1px solid var(--vien);
}

/* Hộp thông báo */
.thong-bao {
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 15px;
  margin-bottom: 14px;
  overflow-wrap: anywhere;
}
.tb-loi {
  background: var(--do-nen);
  color: var(--do);
  border: 1px solid var(--do-vien);
}
.tb-xong {
  background: var(--xanh-nen);
  color: var(--xanh);
  border: 1px solid var(--xanh-vien);
}
.tb-xam {
  background: var(--xam-nen);
  color: var(--chu-phu);
  border: 1px solid var(--vien);
}

/* Ô nhập liệu */
.nhom-o {
  margin-bottom: 14px;
}
.nhom-o label {
  display: block;
  font-weight: 600;
  margin-bottom: 6px;
  font-size: 15px;
}
.o-nhap {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--vien);
  border-radius: 9px;
  background: #fff;
  color: var(--chu);
  min-height: 44px;
}
.o-nhap:focus {
  outline: 2px solid var(--xanh);
  outline-offset: 1px;
  border-color: var(--xanh);
}

/* Thanh tiến độ */
.thanh-tien-do {
  width: 100%;
  height: 9px;
  background: #e5ece7;
  border-radius: 999px;
  overflow: hidden;
}
.thanh-tien-do > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--xanh) 0%, var(--xanh-sang) 100%);
  border-radius: 999px;
  transition: width 0.25s ease;
}

/* Lưới 5 ngày ở trang chủ */
.luoi-ngay {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 14px;
  margin-top: 16px;
}
.the-ngay {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
}
.the-ngay-khoa {
  background: #fafbfa;
  opacity: 0.86;
}
.tieu-de-the-ngay {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.so-ngay {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--xanh);
}
.the-ngay-khoa .so-ngay {
  color: var(--chu-mo);
}

/* Lưới thẻ sản phẩm Ngày 1 */
.luoi-san-pham {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 14px;
  margin-top: 14px;
}
.the-sp {
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.15s, transform 0.15s;
  text-align: left;
  width: 100%;
}
.the-sp:hover {
  border-color: var(--xanh);
  transform: translateY(-1px);
}
.khung-anh-sp {
  width: 100%;
  height: 148px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--xanh-nen);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--xanh-vien);
}
.khung-anh-sp img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.chu-cai-dau {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: var(--xanh);
  color: #fff;
  font-size: 28px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Bố cục 2 cột cho Ngày 2 (Kịch bản) & Ngày 4 (Pancake) */
.bo-cuc-buoc {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  margin-top: 14px;
}
.danh-sach-buoc {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.nut-chon-buoc {
  width: 100%;
  text-align: left;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid var(--vien);
  background: #fff;
  color: var(--chu);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 500;
  min-width: 0;
}
.nut-chon-buoc span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.nut-chon-buoc.dang-chon {
  border-color: var(--xanh);
  background: var(--xanh-nen);
  color: var(--xanh);
  font-weight: 700;
}

/* Khung bảng cuộn ngang riêng (không bao giờ đẩy rộng toàn trang) */
.khung-bang {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border: 1px solid var(--vien);
  border-radius: 10px;
  background: #fff;
}
.bang {
  width: 100%;
  border-collapse: collapse;
  min-width: 480px;
  font-size: 15px;
}
.bang th, .bang td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--vien);
  text-align: left;
  vertical-align: top;
}
.bang th {
  background: #f1f6f3;
  font-weight: 700;
  color: var(--chu);
}
.bang tr:last-child td {
  border-bottom: none;
}

/* Bước hướng dẫn Pancake */
.buoc-pk {
  border: 1px solid var(--vien);
  border-radius: 10px;
  padding: 14px;
  background: #fcfdfc;
}
.buoc-pk + .buoc-pk {
  margin-top: 12px;
}
.dau-buoc-pk {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.so-buoc-pk {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: var(--xanh);
  color: #fff;
  font-weight: 700;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.anh-buoc-pk {
  margin-top: 10px;
  border: 1px solid var(--vien);
  border-radius: 8px;
  overflow: hidden;
  cursor: zoom-in;
  background: var(--xam-nen);
  max-width: 560px;
}
.luu-y-pk {
  margin-top: 8px;
  padding: 9px 12px;
  border-radius: 8px;
  background: #f8faf9;
  border-left: 3px solid var(--xanh);
  font-size: 14px;
  color: var(--chu-phu);
}

/* Ôn nhanh & Thi */
.ds-dap-an {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}
.lua-chon {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1.5px solid var(--vien);
  background: #fff;
  color: var(--chu);
  cursor: pointer;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  transition: border-color 0.12s, background 0.12s;
}
.lua-chon:hover {
  border-color: var(--xanh);
}
.lua-chon.da-chon {
  border-color: var(--xanh);
  background: var(--xanh-nen);
  font-weight: 600;
}
.ky-hieu-da {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid var(--vien);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  flex-shrink: 0;
  background: #fff;
}
.lua-chon.da-chon .ky-hieu-da {
  background: var(--xanh);
  color: #fff;
  border-color: var(--xanh);
}

.thanh-thi {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.dong-ho-thi {
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  font-size: 18px;
  padding: 6px 12px;
  border-radius: 9px;
  background: var(--xanh-nen);
  color: var(--xanh);
  border: 1px solid var(--xanh-vien);
}
.dong-ho-thi.sap-het {
  background: var(--do-nen);
  color: var(--do);
  border-color: var(--do-vien);
}
.luoi-so-cau {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
  gap: 6px;
  margin-top: 14px;
}
.o-so-cau {
  height: 38px;
  border-radius: 8px;
  border: 1px solid var(--vien);
  background: #fff;
  color: var(--chu);
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
}
.o-so-cau.da-lam {
  background: var(--xanh);
  color: #fff;
  border-color: var(--xanh);
}
.o-so-cau.hien-tai {
  outline: 2px solid var(--xanh-dam);
  outline-offset: 1px;
}

/* Hộp thoại trong trang (chi tiết sản phẩm, phóng to ảnh, xác nhận nộp bài) */
.lop-phu {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 60;
}
.lop-phu[hidden] {
  display: none !important;
}
.hop-thoai {
  background: #fff;
  border-radius: 14px;
  max-width: 640px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 20px;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.22);
}

/* Thanh tab Quản lý */
.thanh-tab {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.nut-tab {
  padding: 8px 14px;
  border-radius: 9px;
  border: 1px solid var(--vien);
  background: #fff;
  color: var(--chu);
  font-weight: 600;
  font-size: 15px;
  text-decoration: none;
}
.nut-tab.kich-hoat {
  background: var(--xanh);
  color: #fff;
  border-color: var(--xanh);
}

.hang-loc {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 14px;
}

@media (max-width: 820px) {
  .bo-cuc-buoc {
    grid-template-columns: minmax(0, 1fr);
  }
  .luoi-ngay {
    grid-template-columns: minmax(0, 1fr);
  }
  .luoi-san-pham {
    grid-template-columns: minmax(0, 1fr);
  }
  .khung-chinh {
    padding: 14px 12px 40px;
  }
  .the {
    padding: 14px;
  }
  .dau-trang-trong {
    padding: 10px 12px;
  }
}

.khung-bai-hoc { margin: 16px 0; }
.dau-khung-bai { display:flex; justify-content:space-between; gap:18px; align-items:end; margin-bottom:15px; }
.dau-khung-bai h2 { margin:0; }
.dau-khung-bai label { font-size:13px; font-weight:600; width:min(280px, 55%); }
.dau-khung-bai input { margin-top:4px; }
.luoi-bai-hoc { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%, 205px),1fr)); gap:12px; }
.the-bai-hoc { border:1px solid var(--vien, #dce5e0); border-radius:12px; overflow:hidden; background:#fff; }
.the-bai-hoc[hidden] { display:none; }
.the-bai-hoc img { display:block; width:100%; height:116px; object-fit:contain; background:#edf4ef; }
.than-the-bai { padding:10px 12px; display:flex; align-items:start; flex-wrap:wrap; gap:7px; }
.than-the-bai h3 { width:100%; font-size:15px; margin:0; min-height:2.75em; }
.than-the-bai .nut { margin-left:auto; min-height:32px; padding:3px 9px; }
.dem-bai-ngay { width:100%; font-size:13px; color:var(--chu-phu); margin:0; }

.bao-cao-bai { margin-top:16px; }
.bao-cao-bai h2 { margin:0 0 10px; font-size:19px; }
.bao-cao-bai ol { margin-bottom:0; }
.bao-cao-bai li + li { margin-top:4px; }
`;
