# Kết quả đánh giá ô Tìm mọi thứ (đo 6/12 trên 7bfd7832, số ảo)

| Phần | Kết quả | Đạt |
|---|---|---|
| A. Kiểm kê (máy quét tiêu đề khối, tab, cột trong `app/*.tsx`, hỏi `findPages`) | khối 27/280 (10%), tab và mục con 9/299 (3%), cột 1/18 | Không |
| B. 70 câu thật | dòng đầu 49%, 3 dòng đầu 50% | Không (cần 90%) |
| C. Tốc độ (cloud) | mở 50–90 ms, kết quả khoảng 20 ms | Đạt; PC đo lại trên web thật |
| D. Dùng thật | Esc, ↑↓ chạy; 4 vai trò không lộ trang ngoài quyền; điện thoại bị cắt mép trái | Một phần |
| E. Sau khi mở | Quay lại về đúng trang; Enter mặc định mở Hỏi AI thay vì kết quả đầu | Không |

## Lỗi
1. Dòng "Hỏi AI" là mục đầu nên cmdk chọn sẵn; Enter gửi câu cho AI. Chân ô ghi "↵ Mở · Tab Hỏi AI".
2. Điện thoại: ở trang có nội dung rộng hơn màn (hàng nút POS của `/sale/tong-quan`), khung ô tìm lệch trái (x âm), chữ bị cắt.
3. `findPages` chấm theo tên ngắn trong `ROUTES` ("Sale › Nhân viên"), không biết tên đầy đủ ở `PAGE_LIST` ("So sánh nhân viên"). "giao viec" xếp các trang con trước trang Giao việc chính.
4. "Tìm khách theo tên" và "Hỏi AI" hiện với mọi chữ gõ.
5. `V1`, `hop 1` không ra dòng việc / họp trên bản demo (cần kiểm: do demo không có việc số 1 hay do điều kiện hiện).

## Giao Tổ web tổng · đợt 1 (sửa lỗi + từ khoá)
| Bước | File | Việc | Xong khi |
|---|---|---|---|
| 1 | `app/find-everything.tsx` | Enter mở kết quả đầu tiên của nhóm Trang / Bản ghi; dòng Hỏi AI xuống cuối hoặc không được chọn sẵn, Tab vẫn hỏi AI | test Playwright: gõ "ai nhan" + Enter tới `/giao-viec/cai-dat-bao-cao` |
| 2 | `app/find-everything.tsx` | Khung ô tìm bám theo màn hình (fixed theo viewport, rộng tối đa `100vw − 24px`), không theo bề rộng trang | điện thoại 360–412: khung nằm trọn màn ở `/sale/tong-quan` |
| 3 | `lib/shared/tim-kiem.ts` | Chấm thêm theo tên đầy đủ `PAGE_LIST`; trang chính của nhóm xếp trước trang con khi cùng điểm; `PAGE_WORDS` đủ mọi trang, thêm viết tắt (dt, tl, bc, cp…) và tên chỉ số → trang tính ra số đó | bộ 70 câu trong `tests/tim-kiem-cau-that.test.ts` đạt ≥ 90% trong 3 dòng đầu, ≥ 75% dòng đầu |
| 4 | `app/find-everything.tsx` | "Tìm khách" chỉ hiện khi chữ gõ giống tên người (không khớp trang nào) hoặc là số | test |
| 5 | kiểm mục 5 phần Lỗi | sửa nếu là lỗi | `V<số>` và `H<số>` ra đúng việc / họp có thật |

Bộ 70 câu: lấy từ các lần anh và sếp hỏi (ai nhận báo cáo, qr zalo, hoa hồng, chốt nóng, số được chia, tỉ lệ chốt, doanh thu, sao lưu, chia team, thêm pos, phân quyền, đơn kẹt, top sản phẩm, so sánh nhân viên…), mỗi câu kèm trang đúng. Câu lệnh (đăng xuất, sáng tối, đổi kỳ) để đợt 3.

## Đợt 2 và 3 (chờ anh ok)
- Đợt 2: mục Cài đặt, tab, khối lớn có địa chỉ riêng (`#khoi`), bấm kết quả tới đúng chỗ và cuộn tới khối; danh mục khối khai báo cạnh từng trang, có test chống sót.
- Đợt 3: khách, đơn, việc, họp, team, POS, sản phẩm hiện ngay trong ô; lệnh đổi kỳ, đổi POS, sáng / tối, đồng bộ, đăng xuất.
