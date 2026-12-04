# Tìm mọi thứ (4/12/2026)

Anh Vũ 4/12 17h15: "thêm 1 tính năng find everything, mỗi lần tìm tính năng lú quá".

## Làm gì
Ô tìm ở thanh trên cùng (đang chỉ tìm khách) thành **ô Tìm mọi thứ**:
- Mở bằng bấm ô tìm, phím `Ctrl+K` hoặc `/`. Trên điện thoại: nút kính lúp mở khung tìm toàn màn.
- Gõ không dấu cũng ra ("hoa hong" → Hoa hồng). Kết quả chia nhóm, mũi tên lên/xuống + Enter để mở.

Nhóm kết quả:
1. **Trang và tab**: cả ~50 trang trong `navigation` (app/dashboard.tsx) + tab con (Giao việc → Cài đặt báo cáo...). Ghi đường đi, ví dụ "Giao việc › Cài đặt báo cáo".
2. **Cài đặt và thao tác**: danh sách tay có từ khoá gần nghĩa, ví dụ "nhập KPI", "bậc hoa hồng", "link bot Zalo", "ai nhận báo cáo", "đổi mật khẩu", "xuất Excel". Bấm là mở đúng trang và cuộn tới khối đó.
3. **Nhân viên**: tên → mở hồ sơ nhân viên (danh sách đã tải sẵn trên web, không đọc thêm DB).
4. **Khách hàng**: gõ số điện thoại hoặc tên → dòng "Tìm khách …" như ô cũ (giữ đường tìm khách hiện có).
5. **Mở gần đây**: khi chưa gõ gì, hiện 5 trang mở gần nhất (lưu trên máy người dùng).

Quyền: chỉ hiện trang người đó được xem (`canNavigate`/`canView`), không lộ trang ẩn.

## Code
- `lib/shared/search-index.ts`: bỏ dấu, chấm điểm khớp (đầu từ > giữa từ > từ khoá), có test `tests/search-index.test.ts`.
- `app/find-everything.tsx`: dùng `components/ui/command.tsx` (cmdk có sẵn), không thêm thư viện.
- `app/dashboard.tsx`: thay form tìm khách bằng nút mở khung; phím tắt.
- Không bảng mới, không migration, không đọc thêm DB (trừ tìm khách như cũ). Chi phí ≈ 0.

## Kiểm
typecheck, test, lint (không quá nền), build trên cloud; ảnh thật màn 2K và điện thoại gửi anh.

## Lên web
Chờ anh gõ câu duyệt. Nhánh claude/tim-moi-thu từ 22582666 (bản tối nay), lên sau bản tối nay.

---

## Bản 2 (anh chốt 4/12 17h28)

Mẫu giao diện: `docs/giao-dien-moi/mau-cmdk-uistacks.md` (PR #150). Anh "ok chốt như m" 5 câu:
1. Có dòng "✦ Hỏi AI "từ khoá"" ở đầu bảng, chỉ người được trang Hỏi AI (hiện chủ hệ thống) thấy.
2. Tab/Enter ở dòng đó: mở trang Hỏi AI, điền sẵn câu, người dùng tự bấm gửi (không tự tốn tiền API).
3. Chưa làm phím tắt 2 chữ.
4. Bỏ hàng chip lọc; kết quả chia nhóm: Gợi ý (trang + lệnh) · Bản ghi (nhân viên, đơn, việc/họp, khách).
5. Bảng theo sáng/tối của web; khi web tối thì giống video.
Giao diện theo mục 3 của file mẫu: kính lúp thành vòng xoay khi đang tải, khung xương 4 dòng khi chờ `/api/search`, dòng chọn nền xám bo 8px, chân bảng "↑ ↓ Chọn · ↵ Mở · Tab Hỏi AI … Mở ở mọi trang Ctrl K".

### Đường dẫn cho từng trang (anh: "các trang trên web đồng bộ như tệp ở trên PC, có đường dẫn")
Em hiểu: mỗi trang và tab có một địa chỉ riêng dễ đọc như đường dẫn thư mục, và đầu trang ghi rõ mình đang ở đâu.
- Địa chỉ: `posmegatech.com/sale/tong-quan`, `/giao-viec/cai-dat-bao-cao`, `/mkt/chi-phi-roas`... theo đúng nhóm trên menu (bộ phận › trang › tab). Bảng tên ở `lib/shared/duong-dan.ts` (một nơi duy nhất, có test: mỗi trang đúng một đường, không trùng).
- Link cũ `?view=...` vẫn mở được (tự chuyển sang đường mới), bộ lọc POS/kỳ giữ nguyên trên địa chỉ.
- Đầu mỗi trang có dòng đường dẫn: "Giao việc › Cài đặt báo cáo"; bấm từng chặng để lên cấp trên.
- Nút "Sao chép đường dẫn" cạnh dòng đó để gửi người khác mở đúng chỗ.
- Bảng tìm Ctrl K dùng chính bảng tên này, nên trang nào có trên menu là tìm được, ghi đường đi đầy đủ.
- Quyền không đổi: mở đường dẫn trang không được xem thì về Tổng quan, như hiện nay.
- Code: route bắt mọi đường (`app/[[...duong]]/page.tsx`) dựng lại đúng màn hình hiện có; không đổi số, không bảng mới, không migration.

### Kiểm và lên
typecheck, test, lint ≤ nền, build trên cloud; chụp màn 2K + điện thoại. Lên sau bản tối nay, ngoài giờ báo cáo, khi anh gõ câu duyệt trong khung chat PC.
