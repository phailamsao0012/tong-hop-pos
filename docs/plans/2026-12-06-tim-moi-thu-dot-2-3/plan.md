# Tìm mọi thứ (Ctrl K) đợt 2 và 3 · anh Vũ ok 6/12 13h33 "Ok ctrl k đợt 2,3"

Nguồn: `docs/plans/2026-12-06-danh-gia-tim-kiem/ket-qua.md` (đo 6/12: khối 10%, tab 3%; 4 câu lệnh trong bộ 70 câu còn trượt). Đợt 1 đã xong ở 26fb8e3.
Nền code: 497e9cc. Nhánh: `claude/tim-moi-thu-dot-2-3`. Đợt 2 xong báo trước, không chờ đợt 3.

## Không đổi
Quyền xem (kết quả chỉ gồm thứ người đó mở được, kiểm bằng `canView` / `scopeApi` sẵn có), địa chỉ trang, cách tính. Sổ lượt xem KHÔNG ghi chữ người dùng gõ.

## Đợt 2 · tới đúng mục Cài đặt, tab, khối
| Bước | File | Việc | Xong khi |
|---|---|---|---|
| 1 | file mới `lib/shared/khoi-trang.ts` | Danh mục khối: mỗi dòng { trang, mã khối, tên hiện, từ hay gọi, tab hoặc mục Cài đặt cần mở }. Mã khối chỉ chữ thường, số, gạch ngang. Gồm: mọi mục trong Cài đặt (Cơ chế hoa hồng, Sao lưu, Lịch đồng bộ, Tài khoản, Phân quyền, Chia team, Mục tiêu, Ngày nghỉ, Cảnh báo, Danh mục sản phẩm, Nối web nhân sự…), mọi tab trong trang có tab con, và các khối lớn có tiêu đề của 12 trang hay xem (Cần xử lý, Tiến độ tháng, Ba bộ phận, Dự báo, phễu MKT, bảng nhân viên, Lý do hoàn…) | test chống sót: mọi `ChartCard` / khối có `id` ở các trang đó đều có trong danh mục, và mọi dòng danh mục trỏ tới `id` có thật |
| 2 | các `*-view.tsx`, `app/nav-focus.ts` | Mỗi khối trong danh mục có `id` DOM ổn định. Địa chỉ dạng `/duong-dan-trang#ma-khoi`: mở trang, mở đúng tab / mục Cài đặt, cuộn tới khối và viền sáng 2 giây. F5 và dán link vẫn tới đúng khối | Playwright: 10 khối mẫu, sau khi mở thì khối nằm trong màn hình |
| 3 | `lib/shared/tim-kiem.ts`, `app/find-everything.tsx` | Nhóm kết quả mới "Mục trong trang" dưới nhóm Trang, hiện "Trang › Khối". Điểm của khối thấp hơn trang cùng tên. Enter mở tới khối | bộ câu mới `tests/tim-kiem-khoi.json` (≥ 40 câu tìm khối và mục Cài đặt, Đầu não soạn và gửi) đạt ≥ 85% ở 3 dòng đầu; bộ 70 câu cũ không tụt dưới 66/70 |
| 4 | dòng đường dẫn | Nút "Sao chép" khi đang đứng ở một khối thì chép kèm `#ma-khoi` | test |

## Đợt 3 · bản ghi hiện ngay trong ô và câu lệnh
| Bước | File | Việc | Xong khi |
|---|---|---|---|
| 5 | `app/api/search/route.ts` (mới, mỏng), `lib/shared/tim-ban-ghi.ts` (mới) | Một API tìm bản ghi: nhân viên, team, POS, sản phẩm, việc (V số), họp (H số), khách (tên hoặc số điện thoại, tối thiểu 3 ký tự), đơn (mã đơn đủ). Mỗi loại tối đa 5 dòng, mỗi câu SQL dùng chỉ mục sẵn có (KHÔNG quét `raw_pos_orders` theo chữ, KHÔNG tạo chỉ mục mới trên bảng đó): khách tìm qua `customer_stats`, đơn chỉ tra đúng mã. Lọc theo quyền và POS người đó được xem. Số điện thoại hiện che giữa như các trang khác đang che | test quyền: 4 vai, không vai nào thấy bản ghi ngoài phạm vi; thời gian trả lời ≤ 150 ms trên số ảo |
| 6 | `app/find-everything.tsx` | Gõ ≥ 2 ký tự thì gọi API sau 150 ms ngừng gõ, huỷ lời gọi cũ; kết quả hiện theo nhóm (Nhân viên, Khách, Đơn, Việc, Họp, Sản phẩm, Team, POS) dưới nhóm Trang. Enter mở đúng trang chi tiết có sẵn của bản ghi đó, giữ bộ lọc đang xem. Dòng "Tìm khách" cũ bỏ khi đã có kết quả khách | Playwright: tên nhân viên ảo ra hồ sơ; V1, H1 vẫn đúng |
| 7 | `lib/shared/lenh.ts` (mới), `app/find-everything.tsx` | Nhóm "Lệnh": đổi kỳ (hôm nay, hôm qua, tuần này, tháng này, tháng trước, 7 ngày, 90 ngày), chọn POS theo tên, chọn bộ phận, sáng / tối, trình chiếu, cách tính, tải lại, đồng bộ ngay (chỉ vai được phép), đăng xuất. Lệnh chạy ngay tại trang đang mở, không chuyển trang. Đăng xuất và đồng bộ cần Enter lần hai để xác nhận ngay trong ô (không dùng hộp thoại trình duyệt) | 4 câu lệnh đang trượt trong bộ 70 câu đạt; bộ 70 câu ≥ 69/70 |
| 8 | toàn bộ | Điện thoại 360 / 412: khung vẫn nằm trọn màn, nhóm dài cuộn trong khung | ảnh |

## Kiểm
4 lệnh như mọi việc; lint không vượt 1165; đo lại bảng tốc độ (mở ô ≤ 100 ms, kết quả trang ≤ 30 ms, bản ghi ≤ 300 ms tính cả mạng nội bộ); rò quyền 4 vai; ảnh 2K và điện thoại.

## Chi phí
Không thêm bảng. API tìm chỉ đọc theo chỉ mục có sẵn, mỗi lần gõ tối đa 8 câu nhỏ. Web chạy trên PC nên không phát sinh tiền Cloudflare.
