# Sổ nghiệm thu app iPhone (Đầu não giữ)

Anh 16/12 20h54: "những cái gì t bảo sửa m dồn lại 1 file riêng của m, xem app sau khi sửa đã đạt yêu cầu sửa của t chưa".

Cách dùng: mỗi lần bên làm app nộp bản, tổ iOS cài M Test lên iPhone anh, Đầu não đi từng dòng dưới đây, ghi Đạt / Chưa đạt / Chưa kiểm kèm ngày và bản, rồi báo anh bằng một trang có ảnh trước/sau. Anh nhắn thêm yêu cầu sửa nào thì thêm một dòng vào đây ngay. Chi tiết: S1–S5 ở `plan.md` (lần 1, anh đã gửi bên làm 16/12), S6–S7 ở `plan-lan-2.md` (lần 2), cùng thư mục và ở plan chung `../2026-12-16-ke-hoach-chung/plan.md`.

Trạng thái: đã kiểm lần 1 tối 16/12 (xem ngay dưới).

## Lần kiểm 1: 16/12 21h29, bản bên ngoài nộp 20h56 (49793f01, nhánh codex/ios-e1-e2-z15)
Tổ app iOS chạy trên máy ảo, số ảo. Báo cáo có ảnh: Artifact WnBFrfAxbGEzkFJ66jxL9h. Kết quả: 20 Đạt, 10 Chưa đạt, 8 Không kiểm được. Bảng từng dòng xem trong báo cáo; các bảng A, B, C bên dưới sẽ ghi lại khi kiểm lần 2.

Chưa đạt:
- S1.2, S1.3: kẻ hàng xanh chưa đều (Xếp hạng Marketer tô từng ô rời; Đơn chờ xác nhận tô tràn cả khung).
- S3.2: màn chính Vận đơn thiếu bảng theo ngày.
- S3.3: trang riêng của hai hãng hiện cùng một bộ số của hãng khác; danh sách đơn theo hãng trống.
- S6.1, S6.2: thẻ thông báo chưa đúng kiểu; cảnh báo hoàn đơn còn là chữ thường; không có nút, chỉ có link dài. (Bên làm chưa nhận plan lần 2 lúc nộp.)
- S7.3: tên còn bị cắt ở Xếp hạng và Top 3 CSKH.
- E2.4: tiền chưa gọn hết; có chỗ làm tròn sai (1,45 tr thành 1,4 tr).
- C: còn 2 lỗi nặng cũ: số giữa các màn không khớp; báo cáo tháng cộng % không đủ và biểu đồ lệch tổng.
- Điều kiện bàn giao: phần máy chủ (có cả lib/auth/access.ts) nằm chung nhánh với iOS, chưa tách để Đầu não kiểm riêng.

Đã đạt đáng chú ý: thanh dưới Tổng quan / CSKH / Tin nhắn / Vận đơn / Thêm; đơn chưa chốt không lẫn đơn đã xử lý; số điện thoại đã che; nút Demo không làm mất phiên.

Không kiểm được trên máy ảo: thông báo đẩy, hẹn gọi lại, quyền xem đơn 5 cấp, tốc độ mở app (cần iPhone thật hoặc tài khoản thật).

Kiểm bổ sung 21h41 (sổ thành 40 dòng: 20 Đạt, 12 Chưa đạt, 8 Không kiểm được): lỗi cũ lọc 1 POS CÒN (nhãn đã đúng nhưng nhiều màn chưa lọc số theo POS, xem plan lần 2 S10.4); S8 chưa đạt (mã đơn không ra, lỗi tìm im lặng, web thật chưa có đường tìm khách); S14 chưa đạt (6 bảng còn cột số thứ tự).

Lỗi ngoài sổ: 9 lỗi vừa, phần lớn do số ảo lệch; một lần bấm kính lúp ngay sau khi vào Demo thì app văng ra màn đăng nhập.

Toàn bộ mục chưa đạt, lỗi nặng cũ, 9 lỗi vừa và 18 lỗi nhẹ đã chép thành việc phải sửa ở `plan-lan-2.md` mục S9 tới S13. Cách giải quyết đề xuất: `phuong-an-giai-quyet.md`.

## A. Yêu cầu sửa giao diện (plan sửa app)

| Mã | Anh yêu cầu | Kiểm thế nào | Kết quả |
|---|---|---|---|
| S1.1 | Hàng nhân viên chỉ mã NV + tên, bỏ dòng tên team bên dưới | Mở Xếp hạng Marketer, Sale, CSKH: không còn dòng phụ | Chưa kiểm |
| S1.2 | Có ranh giới giữa các hàng: đường kẻ + hàng lẻ nền xanh lá mờ, KHÔNG xám | Nhìn mọi bảng, nền sáng và tối | Chưa kiểm |
| S1.3 | Áp dụng cho mọi bảng, danh sách trong app, không riêng một mục | Đi hết các tab | Chưa kiểm |
| S1.4 | "Chi phí QC" không còn 0 đ cho mọi người | So với web cùng kỳ | Chưa kiểm |
| S2.1 | "Hôm nay" gộp vào "Tổng quan" | Thanh dưới không còn tab Hôm nay; nội dung hôm nay có trong Tổng quan | Chưa kiểm |
| S2.2 | Có tab "CSKH" quản lý mọi thứ của CSKH | Tab có: ghi cuộc gọi, hẹn gọi lại, cuộc gọi hôm nay, khách đang cầm, doanh thu + KPI, xếp hạng | Chưa kiểm |
| S2.3 | Tìm là biểu tượng kính lúp ở thanh trên, bấm mới ra ô tìm; không phải tab | Bấm kính lúp ở từng tab | Chưa kiểm |
| S3.1 | Tab tên "Vận đơn", không phải "Vận hành" | Đọc thanh dưới | Chưa kiểm |
| S3.2 | Nội dung như báo cáo Vận đơn 17h: 4 thẻ, bảng theo dự án (Sale/CSKH), bảng theo hãng, bảng theo ngày | So với ảnh Zalo 17h cùng ngày | Chưa kiểm |
| S3.3 | Rõ đơn của đơn vị vận chuyển nào: mỗi hãng một thẻ, trang riêng; đơn nào cũng có hãng + mã vận đơn | Mở 5 đơn bất kỳ | Chưa kiểm |
| S3.4 | Chữ viết tắt hãng tô màu của hãng (J&T đỏ…); không vẽ lại logo | Nhìn nhãn hãng | Chưa kiểm |
| S3.5 | Không dùng chữ "bán", "chốt", "doanh thu" ở Vận đơn | Đọc mọi nhãn trong tab | Chưa kiểm |
| S4 | Bấm xem chi tiết đơn không còn lỗi "dữ liệu có định dạng không đúng" | Mở 10 đơn đủ trạng thái | Chưa kiểm |
| S5.1 | Bảng KPI theo người: tên 1 dòng, số bên phải, thanh xanh + vạch KPI thực tế, không kéo ngang | KPI Sale & Team, CSKH, Marketing | Chưa kiểm |
| S5.2 | Cột KPI có số (cần chia KPI tháng trên web trước) | So với web | Chưa kiểm |
| S6.1 | Thông báo trong app kiểu thẻ tin Zalo như video mẫu, màu xanh lá | So từng loại thẻ với hình thử | Chưa kiểm |
| S6.2 | Thẻ ngắn, tối đa 5 dòng, 1 nút mở đúng màn | Bấm nút từng loại thẻ | Chưa kiểm |
| S6.3 | Thông báo đẩy không lộ số điện thoại, tên khách | Xem màn khoá | Chưa kiểm |
| S7.1 | CSKH: bấm "N cuộc gọi" ra danh sách cuộc gọi, không ra đơn (sếp báo) | 3 nhân viên, số dòng khớp N | Chưa kiểm |
| S7.2 | Danh sách đơn che giữa số điện thoại | Mở danh sách đơn | Chưa kiểm |
| S7.3 | Doanh thu viết gọn (2,7 tr), tên không bị cắt | Nhìn danh sách CSKH | Chưa kiểm |
| S8 | Ghi cuộc gọi: gõ số là hiện gợi ý tên khách hoặc đơn hàng để chọn nhanh; không được trống im lặng | Gõ 3 số đầu, 4 số cuối, tên, mã đơn | Chưa đạt 16/12 21h30 (anh thử trên iPhone: gõ không ra gì) |
| S14 | Bảng có mã nhân viên thì bỏ cột số thứ tự cho đỡ rối | Nhìn mọi bảng xếp hạng, KPI theo người | Chưa đạt 16/12 (bản 20h56 còn cột STT) |
| S15 | Demo của app lấy số ảo từ web, số mọi màn khớp nhau (anh chốt cách A) | Cộng tay tổng và phần trên 3 kỳ; so với /xem-thu | Chưa làm |

## B. Yêu cầu trong plan chung (phần app)

| Mã | Anh yêu cầu | Kiểm thế nào | Kết quả |
|---|---|---|---|
| E1.1 | Tổng quan, Hôm nay, Chi tiết đơn giữ giao diện bản v1 | So ảnh v1 | Chưa kiểm |
| E1.2 | Quét đăng nhập máy tính là 1 biểu tượng QR, không phải cả thanh | Bấm QR, quét thử | Chưa kiểm |
| E1.3 | Trang Cá nhân: ảnh đại diện đổi tự do; SĐT, email phải xin quyền; tên cố định = tên POS + mã NV | Thử đổi từng thứ | Chưa kiểm |
| E1.4 | Chi tiết đơn rõ ràng đầy đủ | Đối chiếu một đơn với web | Chưa kiểm |
| E1.5 | Phân quyền xem đơn: nhân viên đơn mình, mentor team, leader bộ phận, giám đốc theo POS, chủ hệ thống tất cả | Đăng nhập 5 loại tài khoản thử | Chưa kiểm |
| E2.1 | Chat gắn được thẻ đơn hàng; đính kèm tìm theo SĐT, tên… (Z15 thẻ khách) | Gửi thử thẻ đơn, thẻ khách | Chưa kiểm |
| E2.2 | Có nút tắt yêu cầu Face ID khi vào app | Tắt rồi mở lại app | Chưa kiểm |
| E2.3 | Mở app dưới 2 giây | Bấm giờ 3 lần | Chưa kiểm |
| E2.4 | Tiền viết gọn mọi nơi | Đi hết các màn | Chưa kiểm |
| E2.5 | Thông báo đẩy khi tới giờ hẹn gọi lại | Đặt hẹn 5 phút | Chưa kiểm |
| E2.6 | Nút "Gửi vào chat" ở chi tiết đơn | Bấm thử | Chưa kiểm |
| A | Ghi cuộc gọi CSKH trên điện thoại, lưu lên web, ghi ngược Pancake "[Web · mã NV]", bắt buộc ghi, không sửa giờ | Theo mục "Cách kiểm" phần A plan chung | Chưa kiểm |
| C | 44 lỗi bản v3 (7 nặng) trong báo cáo dùng thử | Đi lại từng lỗi theo báo cáo 41BNtsd1f67SNvMv1itPkH | Chưa kiểm |

## C. Điều kiện bàn giao (lần nộp nào cũng kiểm)

| Điều kiện | Kết quả |
|---|---|
| Có trang ảnh TRƯỚC/SAU cạnh nhau, cùng màn, số ảo | Chưa kiểm |
| Build 0 lỗi, cài được M Test | Chưa kiểm |
| Không số thật, tên khách, khoá bí mật trong mã nguồn và ảnh | Chưa kiểm |
| Phần máy chủ nằm nhánh riêng trong repo, Đầu não kiểm trước khi PC lên | Chưa kiểm |

## D. Đã bỏ (không kiểm)
- Viền màu thẻ bộ phận, nút soạn tin, thanh soạn tin kiểu Zalo: anh bảo xoá 16/12 (mở nhầm app).
- Chat giống Zalo do tổ làm: anh bỏ; chat do bên ngoài làm.

## E. Còn chờ anh trả lời
- ĐÃ CHỐT 17/12 7h54: 4 thẻ bộ phận ở Tổng quan theo kiểu "2A các ô có màu" (anh chốt trực tiếp với bên làm app). Kiểm theo ảnh 2A bên đó nộp.

## Lần kiểm 2 (17/12/2026)

Bản nộp: máy chủ `codex/server-ios-lan-2` (`fb5f7a35`), app `codex/ios-app-lan-2` (`a300e17a`), cùng nền `1576dcb9`.

- Phần máy chủ (Đầu não đọc code + chạy test của nhánh, 6/6 đạt): CHƯA ĐẠT, 7 điểm phải sửa (M1–M7), bản chi tiết giữ ngoài repo.
- Mục A (ghi cuộc gọi lưu lên web): bên ngoài ghi Đạt, thực tế nhánh máy chủ chưa có phần lưu, app chỉ giữ trong máy. Chưa đạt.
- S4 (`subStatus`): app đã đọc được số. Đạt theo code, chờ kiểm trên máy.
- Phần app (tổ iOS, máy ảo, số ảo, `a300e17a`): 41 dòng, 30 Đạt, 5 Chưa đạt, 6 không kiểm được. Build 0 lỗi 0 cảnh báo. Đạt lại: S8, S14, lọc 1 POS (trừ nhãn chi phí quảng cáo). Chưa đạt: A ghi cuộc gọi (mất khi mở lại app), S15 (số Demo chưa lấy từ web, 4 chỗ lệch số), S7.3 (tên còn cắt), C (lệch số), C3 (còn email mẫu). Ngoài sổ 7 lỗi: thiếu nút quay lại ở danh sách cuộc gọi, mất mạng hiện số 0, chỉ tìm trong POS đang lọc, chạm lần đầu không lên bàn phím, nút thẻ đổi bộ lọc cả app, chip % còn cắt.

- S16 (anh 17/12 7h56, plan-lan-3.md): nút Gọi chỉ người cầm khách bấm được; người khác phải được cấp quyền gọi hoặc được chuyển số mới gọi / thấy số đầy đủ. Bản lần 2 đang cho ai xem được đơn cũng gọi: Chưa đạt.
- S17 (anh 17/12 8h02, plan-lan-3.md): mọi hoạt động chạm tới số khách, đơn hàng đều ghi nhật ký (mở đơn, mở khách, gọi, tìm, xem cuộc gọi, gửi thẻ, xuất danh sách). Bản lần 2 mới ghi một phần: Chưa đạt.

## Lần kiểm 3 (17/12/2026)

Bản nộp: máy chủ `codex/server-ios-lan-3` (`90573173`), app `codex/ios-app-lan-3` (`27932c4a`), cùng nền `1576dcb9`.

- Phần máy chủ, Đầu não đọc diff + chạy 5 file test (30/30 đạt): M2, M3, M4, M6, M8/S16.1, M9/S17 đã sửa đúng hướng. S16.2, S16.3 nằm sau công tắc `goi_cap_quyen_v1`, mặc định tắt. M1 bên ngoài tự ghi "Chưa làm".
- Còn mở: M1 (lưu cuộc gọi lên web); M5 phải đo trên dữ liệu thật ở PC; phần chuyển khách khi bật công tắc có ghi vào bảng khách, phải bàn lại trước khi anh cho bật.
- Tổ web tổng: typecheck, build đạt; lint bằng nền; test 1344/1345 (bài hỏng chập chờn có sẵn). Soát code: 3 việc phải sửa trước khi lên, 3 chỗ đổi hành vi web phải trả về như cũ, 4 việc ở phần sau công tắc. Chi tiết giữ ngoài repo (file việc sửa lần 4).
- Tổ iOS (`27932c4a`, máy ảo): 13 Đạt, 4 Chưa đạt (P1 chưa lên web, P6 bàn phím chữ, P9 không đổi kỳ, S15 chờ web lên `/api/demo-app`). S16.1 đạt; công tắc tắt thì không màn nào có nút cấp quyền / chuyển khách. Lỗi mới: tổng cuộc gọi lệch 3 và 4, nhãn Lần đầu / Mua lại sai thứ tự, bản phát hành hiện phòng chat mẫu khi chat trả 404.
- Kết luận lần 3: CHƯA lên web. Việc sửa gom thành lần 4.

## Lần kiểm 4 (17/12/2026 12h28–12h57)
- Máy chủ codex/server-ios-lan-4 646a5935: N1–N10 ĐẠT (N9 đạt một phần), test 1349/1349, lint bằng nền, build đạt, không đụng drizzle/wrangler/workflows. M1 chỉ có thiết kế. Còn 2 lỗi nhỏ, chỉ chạy khi bật công tắc goi_cap_quyen_v1 (lý do chuyển khách chưa chặn SĐT; băm mã khách không có khoá).
- App codex/ios-app-lan-4 d57c9d46: 13 Đạt, 3 Chưa đạt, Q8 chưa làm. Q2–Q7 đạt. Chưa đạt: Q1/P1 (cuộc gọi chỉ lưu trên máy), S15 (/api/demo-app chưa lên web).
- Chặn trước TestFlight: app cần /api/app/khach-chi-tiet (chỉ có ở nhánh máy chủ lần 4); nút "Báo cáo POS" trong chat gửi thẻ số viết sẵn vào phòng thật.
- Danh sách sửa lần 5: viec-sua-lan-5.md.

## Lần kiểm 5 (17/12/2026, app codex/ios-app-lan-5 @ 9d7a3c35 build 17, máy chủ codex/server-ios-lan-5 @ 5315a26c)
- App: Debug, Release máy ảo, Release thiết bị 0 lỗi 0 cảnh báo; DECODE_TEST 750 ca, FORMAT_TEST 1132 ca đạt; CFBundleVersion 17.
- App đạt: A1, A2 (đọc code), A3, Q8 #5–#15, D1, D2. Chưa đạt: E (ảnh ghi Release nhưng là Debug, số khác bản nộp, ảnh bị cắt). C1 (Q1), C2 (S15) chờ duyệt, đúng chỉ đạo.
- App lỗi mới mức vừa: chat Demo gửi tin thì app tự thoát sau ~2 giây (ChatModels.swift:919), có từ lần 4. 11 lỗi nhẹ.
- Máy chủ: typecheck, lint (bằng nền), build/build:pc/build:chat đạt; test 1353/1354 (ca hỏng là test số ảo của web tổng, đã sửa ở claude/demo-cho-app 2c65ad21). Đạt B1, B2, B3a, D1, D2, Q8 #8/#9/#13. Chưa đạt B3b (thu hồi quyền có thể lấy nhầm khách khi HMAC không khớp).
- Chưa cài build 17 lên iPhone anh (Mac không thấy iPhone).
- Việc sửa: viec-sua-lan-6.md.

## Lần kiểm 6 (18/12/2026, app codex/ios-app-lan-6 @ 0e6ca0a8 build 18, máy chủ codex/server-ios-lan-6 @ 324038c8)
- App: Debug, Release máy ảo, Release thiết bị 0 lỗi 0 cảnh báo; DECODE_TEST 772 ca, FORMAT_TEST 1132 ca đạt; CFBundleVersion 18; file chạy Release không còn chuỗi mẫu.
- App đạt: A4 (chat Demo không tự thoát), #1, #2, #3, #4–#11; giữ đạt lần 5 (A1, A2, A3, Q8 #5–#15, D1, D2). Chưa đạt: E (9 ảnh ghi Release là bản Debug, ảnh ghép bị cắt). C1 (Q1), C2 (S15) chờ duyệt.
- App lỗi mới mức vừa: không theo chế độ Tối của iPhone (MegatechApp.swift dòng 77). 7 lỗi nhẹ.
- Máy chủ ĐẠT: test 1356/1356, lint bằng nền, 3 build đạt; B3b, B4 đạt; công tắc goi_cap_quyen_v1 vẫn tắt.
- Chưa xác minh được build 18 trên iPhone anh (Mac không thấy iPhone).
- Việc sửa: viec-sua-lan-7.md.

### Lần kiểm 7 (18/12/2026, app `codex/ios-app-lan-7` 1233a22d, Build 19; máy chủ giữ bản lần 6)

- Kết quả app: 29 Đạt, 2 Chưa đạt (C1, C2 đang chờ anh duyệt, không phải lỗi bên làm), 1 Không kiểm (phần máy chủ đi kèm).
- A5 (theo chế độ Tối của máy): Đạt. E (ảnh nguyên màn, nhãn Debug/Release đúng): Đạt. B1–B8: Đạt.
- Các mục đạt ở lần 6 vẫn giữ (A1–A4, Q8, D1, D2, #1–#11).
- Build Debug và Release 0 lỗi, 0 cảnh báo.
- 4 lỗi nhẹ chỉ ở số ảo: 2 giờ hẹn đã qua giờ máy; một khách có hẹn mới nhưng không nằm trong danh sách Hẹn gọi lại; tin CSKH đếm cả cuộc của tài khoản chủ; tổng MKT ảo lệch giữa 2 màn.
- Chưa cài được Build 19 lên iPhone của anh (Mac không thấy máy).

### Lần kiểm 8 (22/12/2026, app `codex/ios-app-lan-8` d4b3eac3, Build 20)

- Kết quả app: 18 Đạt, 2 mục chờ theo thiết kế, 1 mục phải thử trên iPhone thật (thông báo tin nhắn).
- 8h30 anh Vũ chọn "TestFlight nội bộ hôm nay". 8h40 đã đẩy 1.0.0 (20) lên TestFlight nội bộ. App Store: chưa cho.
- Thông báo tin nhắn kiểu Zalo cần máy chủ chat bản mới. Bản mới đã thử đạt trên bản sao dữ liệu, chờ đổi trên PC. Đổi xong gửi 1 tin thử chỉ tới anh Vũ rồi ghi tiếp vào đây.
- Ý cho Build 21: ảnh người gửi trong thông báo, trả lời nhanh từ thông báo.
- Tiếp 22/12: máy chủ chat sang bản mới lúc 15h38. Đã gửi đúng 1 tin thử tới riêng anh Vũ, 15h47 anh xác nhận thấy trên iPhone. Mục thông báo tin nhắn: Đạt.

### Yêu cầu mới 22/12 (Build 21)

- 15h44 anh Vũ: đổi thanh dưới thành một dải liền, bấm mục nào mục đó nổi lên, tách Sale khỏi CSKH, thêm được Vận đơn và MKT, kiểm lại số app so với web.
- 16h01 anh chọn: thanh 7 mục (Tổng quan, Sale, CSKH, MKT, Vận đơn, Tin nhắn, Khác) và sửa cả 7 chỗ lệch số (app 3, máy chủ 4).
- Việc và tiêu chí: [build-21-thanh-duoi.md](build-21-thanh-duoi.md), mã T1–T11, S1–S3. Tổ iOS làm trên `codex/ios-app-lan-9`.
- 17h36 anh Vũ: khung trắng chưa khớp tin nhắn, chữ bị dính trên, không xem hết được; tin từng bộ phận gửi riêng, không gửi chung; chia nhiều bot. 17h38: "Mỗi con báo cáo 1 loại". 17h44: báo cáo không là ảnh nữa, là số bấm được ra chi tiết, chuyển tiếp được cho nhân sự khác.
- Việc và tiêu chí thêm vào [build-21-thanh-duoi.md](build-21-thanh-duoi.md): E (C1–C11) bot và thẻ báo cáo, F (K1–K3) khung ảnh. Phần máy chủ ở nhánh `claude/nhieu-bot-2212`.
- 22h03 anh Vũ (kèm phim và ảnh mẫu Zalo): "Lỗi zoom to k zoom nhỏ được, và tin nhắn không dống zalo. Zalo tin nhắn ảnh nó nnay mà". Việc: phần F viết lại, K1–K5.

### Lần kiểm 9, phần 1 (22/12/2026, app `codex/ios-app-lan-9` 372420c5, Build 21 phần thanh dưới)

- Đầu não đọc hết phần mã thay đổi và xem ảnh nộp (iPhone Air, SE, 17 Pro Max, nền sáng, nền tối, 5 loại tài khoản). Chưa bấm thử trên máy ảo và iPhone thật.
- T1–T11: Đạt theo mã và ảnh. S1–S3: Đạt theo mã (hai ô Sale, CSKH riêng, không cộng; so hôm qua chỉ khi máy chủ báo cắt cùng giờ; chủ hệ thống nhận theo quyền).
- V2 ảnh dài và K2, K3: **Chưa đạt** (sửa lại 22h20; lúc đầu ghi Đạt vì chỉ đọc mã). Phim 22h02 cho thấy mở ảnh lần đầu bị to gấp 2,45 lần và không thu nhỏ được; đoạn mã gây lỗi vẫn còn trong 372420c5. Khung ảnh phải theo Zalo, chữ HD về lại góc trên trái. Việc mới: K1–K5.
- V1 màn vào: anh Vũ chọn **kiểu B** (logo sống) 8h22 ngày 23/12, vào bản 22. Web đăng nhập làm theo cùng kiểu.
- Còn lại: E (C1–C11), K1–K5.

### Lần kiểm 9, phần 2 (23/12/2026, app `codex/ios-app-lan-9` 9cfbdefc, Build 21 phần ảnh)

- Đầu não đọc hết mã thay đổi, xem 4 ảnh chụp và từng khung của phim 32 giây (ảnh mở lần đầu, số ảo, máy ảo iPhone Air). Chưa thử trên iPhone thật.
- K1 cỡ ảnh, K2 khung ảnh kèm chữ, K3 nút quanh ảnh, K5 nút không che đầu ảnh: **Đạt** theo mã và ảnh.
- K4 phóng to thu nhỏ: **Đạt** theo phim (mở lần đầu, phóng to, chụm lại thì ảnh về đúng vừa bề ngang) và 3 kiểm thử tự động đổi ảnh khi đang phóng to. V2 ảnh dài: **Đạt**.
- Chưa thử tay: chạm đúp, và phóng to trước khi ảnh đủ về. Hai việc này thử trên iPhone thật.
- Hai chỗ nhỏ làm cùng phần E: nhiều ảnh liền nhau của một người chỉ hiện ảnh đại diện ở ảnh đầu; tin trả lời có kèm ảnh và chữ cũng phải khít khung.
- 8h06 anh Vũ chọn "Chờ bản 22": không tải bản 21. Phần ảnh (K1–K5) đi chung với phần E (thẻ báo cáo) trong Build 22, kiểm đạt mới tải lên TestFlight nội bộ.

### Lần kiểm 9, phần 3 (23/12/2026, app `codex/ios-app-lan-9` c566445a, bản 22)

- Đầu não đọc hết mã thay đổi từ 9cfbdefc, xem ảnh nộp của các thẻ, 4 lần bấm thử và phim màn vào trên iPhone 17 Pro Max. Số ảo, máy ảo. Chưa thử trên iPhone thật.
- C1–C7, C9–C11 (8 bot, thẻ đủ mục, bấm ra đúng trang và đúng ngày, che số tiền, chữ lớn): **Đạt**. Cỡ chữ lớn nhất mới xem được 4 trong 11 thẻ.
- C8 chuyển tiếp: **Chưa đạt**. Gửi hỏng vẫn báo "Đã chuyển tiếp". Đã trả tổ sửa.
- V1 màn vào kiểu B: **Đạt**. Việc nhỏ kèm theo: ô Mật khẩu cao hơn ô Email.
- Hai việc nhỏ về ảnh (ảnh đại diện chỉ ở ảnh đầu cụm, tin trả lời có ảnh kèm chữ khít ảnh): **Đạt**.
- Web đăng nhập kiểu B: lên web thật 8h54 ngày 23/12 (bản a058750b), kiểm trang và nhật ký sau khi lên không có lỗi. **Đạt**.
- Đọc lại d4c93264: gửi hỏng đã báo đúng, hai ô đăng nhập đã cao bằng nhau. Thấy thêm một lỗi mà lần đầu Đầu não bỏ sót: chọn người bằng hai lần tìm khác nhau thì chỉ người khớp lần tìm cuối nhận được. Đã trả tổ sửa tiếp.

### Lần kiểm 9, phần 4 (23/12/2026, app `codex/ios-app-lan-9` 9e5f84c7, bản 22)

- C8 chuyển tiếp: **Đạt**. Gửi hỏng báo đúng và giữ người đã chọn; chọn người qua nhiều lần tìm vẫn đủ; đang tìm thì danh sách chỉ còn người và nhóm khớp. Tổ đã thử tay trên máy ảo với 2 người nhận, Đầu não đọc hết mã sửa.
- Bản 22 (1.0.0 (22), đúng 9e5f84c7): anh Vũ bấm "Tải lên" 9h19, đã lên TestFlight nội bộ 9h26. App Store: chưa cho.
- Chờ thử trên iPhone thật: chạm đúp ảnh, phóng to trước khi ảnh đủ về, và thẻ báo cáo cùng chuyển tiếp sau khi đổi máy chủ chat.
