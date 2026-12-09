# Khung mới cho cả web (đợt G2) · anh Vũ ok 6/12 13h33 "Ok khung mới"

Nguồn: đánh giá giao diện lượt 1 (`docs/plans/2026-12-06-danh-gia-giao-dien/ket-qua-luot-1.md`), hình đề xuất anh đã xem ở Artifact kết quả lượt 1.
Nền code: commit 497e9cc (nhánh `claude/so-luot-xem-gop`). Nhánh làm: `claude/khung-moi`. Máy tính trước, điện thoại sau (anh 6/12 11h20).

## Vì sao
Màn đầu mỗi trang có 65–230 nút, thanh trên 16–19 nút, bộ lọc nằm 3 tầng, tên trang lặp 4 lần, Điều hành dài hơn 3 màn 2K.

## Mục tiêu đo được (đo lại bằng script đánh giá, số ảo, 2560×1440)
| Chỉ số | Trước | Sau |
|---|---|---|
| Nút trên thanh trên | 16–19 | ≤ 7 |
| Nút ở màn đầu (12 trang lượt 1) | 65–230 | ≤ 40, riêng trang bảng nhân viên ≤ 60 |
| Tầng bộ lọc | 3 | 1 hàng "Đang xem" |
| Tên trang hiện ở màn đầu | 4 lần | ≤ 2 (menu trái + tiêu đề) |
| Điều hành khi chưa mở phần gập | 4945 px | ≤ 2900 px (2 màn 2K) |
| Điện thoại 360 và 412 | đã hết kéo ngang | giữ nguyên |

## Không đổi
- Không đổi số, cách tính, ngưỡng, quyền xem, địa chỉ trang (`ROUTES`), phím Ctrl K, sổ lượt xem (`data-metric`, lời báo open/filter vẫn phải gửi đúng khi bộ lọc dời chỗ).
- Không đổi màu chủ đạo xanh lá, không thêm thư viện, linh kiện lấy từ `components/ui/`.
- Bộ lọc dời chỗ nhưng giá trị, mặc định và nơi lưu (`period-store.ts`, prefs) giữ nguyên. Link cũ, Quay lại, F5 vẫn đúng trang.

## Các bước (mỗi bước một commit, chạy được riêng)
| Bước | File chính | Việc | Xong khi |
|---|---|---|---|
| 1 | `app/dashboard.tsx` (thanh trên) | Thanh trên chỉ còn: nút gập menu, tên trang đang mở, ô tìm, trạng thái đồng bộ, tài khoản. Các nút Team, Trạng thái đơn, Cách tính, Trình chiếu, Sáng/Tối, Màn hình TV vào một nút "Thêm" (menu thả). Bộ lọc bộ phận (Tất cả/Sale/CSKH) và văn phòng (Tổng/Hà Nội/Thái Nguyên) rời thanh trên xuống hàng "Đang xem" (bước 2) | ≤ 7 nút trên thanh; mọi nút cũ vẫn tới được trong ≤ 2 lần bấm; bàn phím Tab đi được hết |
| 2 | file mới `app/dang-xem-bar.tsx`, `app/dashboard.tsx`, các `*-view.tsx` đang tự vẽ `PeriodToolbar` / `PosChips` | Một hàng "Đang xem" ngay dưới tiêu đề trang, dùng chung mọi trang báo cáo: Kỳ · POS · Bộ phận · Văn phòng · Team · Trạng thái đơn. Mỗi bộ lọc là một nút gọn hiện giá trị đang chọn ("Tháng này", "7 POS", "Sale"), bấm mở bảng chọn. Bộ lọc trang không dùng thì mờ và có chú thích "Trang này không lọc theo …", không ẩn hẳn để vị trí không nhảy. Nút "Tải lại" và giờ cập nhật ở cuối hàng. Khai báo trang nào dùng bộ lọc nào ở MỘT bảng (`lib/shared/bo-loc-trang.ts`), có test: mọi trang trong `ROUTES` đều có khai báo | không còn trang nào vẽ hàng kỳ / hàng POS riêng; test khai báo đạt; đổi bộ lọc ở hàng mới cho ra đúng số như trước (so 25 lời gọi báo cáo cũ / mới giống nhau) |
| 3 | `app/dashboard.tsx` (dòng đường dẫn) | Dòng đường dẫn: bỏ mã đường dẫn kiểu `/sale/tong-quan` khỏi mặt chữ, giữ nút "Sao chép" (vẫn chép đúng địa chỉ). Tiêu đề trang không lặp lại tên đã có ở dòng đường dẫn: gộp thành một dòng "Sale › Tổng quan" cỡ tiêu đề + kỳ đang xem cỡ nhỏ | tên trang ≤ 2 lần ở màn đầu |
| 4 | `lib/shared/nav-structure.ts`, `SidebarNav` trong `app/dashboard.tsx` | Menu trái: nhóm chỉ có một mục thì hiện thẳng mục đó, không có dòng tiêu đề nhóm (Lương, Khách hàng, Giao việc, Cài đặt). Mỗi bộ phận bấm vào mở trang Tổng quan của nó; các trang con vẫn ở hàng tab trong trang như hiện tại. "Tổng quan POS" giữ địa chỉ, chuyển thành tab thứ hai của Điều hành (Điều hành · Theo POS) | menu trái ≤ 12 dòng với Chủ hệ thống; test `nav-structure` và test quyền (vai nào thấy mục nào) không đổi kết quả |
| 5 | `app/center-view.tsx`, `app/exec-blocks.tsx` | Điều hành: sau "Cần xử lý" và hàng thẻ số chính, các khối phụ (Dự báo doanh thu, Đối chiếu Pancake, Ba bộ phận, bảng xếp hạng, khuyến nghị) gập sẵn thành hàng tiêu đề một dòng, có số tóm tắt ở tiêu đề, bấm mở; trạng thái mở/gập nhớ theo người (prefs sẵn có, không thêm bảng) | ≤ 2900 px khi chưa mở; mở hết thì nội dung y như cũ |
| 6 | `app/pos-vien.tsx`, `app/dang-xem-bar.tsx`, `app/overview-view.tsx` (`PosChips`), `app/globals.css` | Hàng chọn POS: viên nền trung tính, giữ chấm màu nhận diện nhỏ của từng POS và dấu tick khi chọn (không tô cả viên 7 màu). Sửa 07/12/2026 (anh Vũ: "các pos cho về như cũ đi cho dễ bấm"): trên máy tính POS là hàng viên bấm thẳng ngay dưới hàng "Đang xem" (mỗi POS một viên, bấm 1 lần bật/tắt, có "Tất cả", cách chọn như bản 85b002c3), nhiều POS thì xuống dòng, không thanh kéo ngang, trang cao thêm tối đa 1 hàng; không còn menu thả "7 POS". Điện thoại (< 768px) giữ nút "POS" mở danh sách cho gọn, không tràn ngang. Hàng viên dùng chung `app/pos-vien.tsx` | ảnh trước / sau máy tính 2K và điện thoại 412; không đổi màu chủ đạo; không đổi số, không đổi bộ lọc khác |
| 7 | toàn bộ | Điện thoại: hàng "Đang xem" cuộn ngang trong khung của nó, nút "Thêm" thành ngăn kéo dưới; kiểm 12 trang ở 360 và 412 | `scrollWidth == innerWidth` |

## Kiểm (tổ tự chạy, Đầu não kiểm lại một lần)
- 4 lệnh: `pnpm typecheck`, `pnpm test`, `pnpm lint` (không vượt 1165), `pnpm build` + `build:pc`. Không chạy `pnpm format`.
- So số: chạy song song bản nền và bản mới trên cùng bộ số ảo, các lời gọi `/api/reports/*` phát ra ở 8 trang × 3 kỳ phải giống hệt (bộ lọc dời chỗ không được làm đổi tham số gửi đi).
- Bảng đo "Mục tiêu đo được" điền số thật sau sửa cho 12 trang lượt 1.
- Ảnh 2K trước / sau: Điều hành, Tổng quan Sale, Tổng quan CSKH, Tổng quan MKT, Vận đơn, Lương, Cài đặt; ảnh điện thoại 360 của 3 trang.
- Vai khác: Giám đốc, Leader Sale, Nhân viên Sale mở được trang đầu, không thấy mục ngoài quyền.

## Rủi ro và cách chặn
- Người dùng quen chỗ nút cũ: nút "Thêm" có chấm gợi ý trong 7 ngày đầu; Ctrl K gõ tên nút cũ (Trình chiếu, Cách tính…) ra đúng lệnh (đợt 3 Ctrl K).
- Bộ lọc dời chỗ làm đổi số: chặn bằng phép so lời gọi báo cáo ở trên.
- Quay lại bản cũ: PC giữ tệp `chay-node-truoc-khung-moi-0612.ps1`.

## Chi phí
Không thêm bảng, không thêm đọc ghi dữ liệu. Chỉ giao diện.
