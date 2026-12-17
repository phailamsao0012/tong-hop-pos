# Việc sửa lần 6: app iPhone + máy chủ (kiểm bản lần 5 ngày 17/12/2026)

Bản kiểm: máy chủ `codex/server-ios-lan-5` (5315a26c), app `codex/ios-app-lan-5` (9d7a3c35, build 17), cùng nền 1576dcb9.
Giữ nguyên các mục đã đạt. Chỉ sửa đúng danh sách dưới. Mỗi mục app phải có ảnh TRƯỚC/SAU chụp từ bản **Release**.

## Kết quả lần 5: máy chủ
- typecheck đạt; test 1353/1354 (ca hỏng là test số ảo của bên em, hết hạn theo giờ thật, nền cũng hỏng, bên em đã sửa); lint bằng nền; build / build:pc / build:chat đạt.
- Không đụng drizzle, migrations, wrangler, .github, ios. Số điện thoại trong test và bàn giao đều là số ảo.
- Đạt: B1, B2, B3a, D1, D2, Q8 #8, #9, #13 (phần máy chủ).
- Chưa đạt: **B3b**.

## Kết quả lần 5: app
- Build Debug, Release máy ảo, Release thiết bị: 0 lỗi, 0 cảnh báo. Tự kiểm 750 + 1132 ca đạt. Build 17 đúng.
- 17 Đạt, 3 Chưa đạt, 2 Không kiểm.
- Đạt: A1 (nút Báo cáo POS lấy số thật, khớp Tổng quan), A2 (404 thì lùi về đường cũ), A3, Q8 #5–#15, D1, D2.
- Chưa đạt: **E** (ảnh bàn giao). C1 (Q1) và C2 (S15) chưa làm là đúng chỉ đạo, chờ duyệt.

## A. App: phải sửa trong lần 6

**A4. Chat Demo: gửi tin thì app tự thoát sau 2 giây.**
- `ChatModels.swift` dòng 919: lúc cập nhật "Đã xem", app đọc `rooms` trong khi đang sửa chính `rooms` (lỗi tranh chấp truy cập của Swift). Có từ lần 4.
- Mọi tin gửi trong Demo (M Test, số ảo) đều qua đoạn này. Bản Release chat thật không qua, nhưng anh thử M Test là gặp.
- Sửa: chép giá trị ra biến tạm rồi mới ghi lại `rooms`, không đọc và ghi cùng lúc. Thêm ca tự kiểm gửi tin trong Demo.

**E. Ảnh bàn giao phải chụp đúng bản Release, đủ màn.**
- Lần 5: ảnh chat ghi "Release · Build 16/17" nhưng phòng chat mẫu chỉ có ở bản Debug (`DemoChat` nằm trong `#if DEBUG`), nên ảnh là bản Debug.
- Số trong ảnh khác bản nộp (ảnh ghi thẻ khách 1,42 tr, phòng 3 thành viên; bản nộp là 710k, 5 thành viên).
- Nhiều ảnh bị cắt mất thanh trạng thái hoặc phần dưới màn hình.
- Sửa: chụp lại từ đúng commit nộp; ảnh chat ghi rõ "Debug" nếu là Demo; chụp đủ màn.

**Lỗi lần 4 còn chưa sửa (sửa luôn):**
1. Cuộc vừa ghi cho khách không hiện trong Nhật ký cuộc gọi ở hồ sơ khách (ví dụ Trà Vinh 12 ghi Sim, Nghe máy mà hồ sơ không có; thay vào đó có dòng "Hẹn gọi lại · Zalo").
2. "5 người gọi" ở CSKH tính cả tài khoản chủ NV100. Bỏ tài khoản chủ.
3. Nút cạnh ô tìm ở Ghi cuộc gọi ghi lặp "Abc ABC · Gõ chữ". Chỉ để một nhãn.

**Lỗi nhẹ mới (sửa luôn):**
4. Thẻ Báo cáo POS ghi "+2440% so với kỳ trước": khi kỳ trước quá nhỏ thì không hiện %, hoặc sửa số ảo kỳ trước cho hợp lý.
5. Tin mẫu "Hôm nay đội CSKH đã gọi 348 cuộc" trong khi tab CSKH ghi 12. Số trong tin mẫu phải lấy cùng bộ số ảo.
6. Tin đăng lúc 14:27 mà thẻ khách ghi đơn gần nhất "Hôm nay 16:40" (đơn sau giờ đăng tin). Số ảo phải dời cả giờ tin, hoặc đơn mẫu phải trước giờ tin.
7. CSKH · Khách đang cầm: Vĩnh Long 10 ghi "11 ngày chưa chăm" dù có cuộc "Nghe máy · Chốt đơn" hôm nay. Tính "ngày chưa chăm" từ cuộc gọi gần nhất.
8. CSKH · Tháng này: ô "Nghe / K.Nghe" hiện "37 cuộc", không tách nghe và không nghe. Hiện 2 số.
9. SĐT che lúc dùng "●●●" (kết quả tìm), lúc dùng "•••". Dùng một kiểu "•••". Ở danh sách cuộc gọi NV906, SĐT bị xuống dòng thành "098•••551 0": không cho xuống dòng giữa số.
10. Bàn giao ghi Trà Vinh 12 có đơn gần nhất #MT90112, bản chạy là #MT90131. Ghi đúng theo bản nộp.
11. File chạy Release còn chuỗi khách mẫu (lấy từ bộ tự kiểm), dù không hiện ra màn hình. Đưa bộ tự kiểm vào `#if DEBUG` để file Release không còn chuỗi mẫu.

**Cài lên iPhone anh:** chưa cài build 17 (Mac không thấy iPhone). Không chặn việc sửa.

## B. Máy chủ: sửa trước khi bật công tắc chuyển khách (goi_cap_quyen_v1)
Công tắc vẫn tắt (`call-access.ts` dòng 117), nên lỗi chưa chạy. Vẫn phải sửa trong lần 6.

**B3b. Thu hồi quyền có thể lấy nhầm khách.**
- `lib/reports/call-access.ts`, hàm `resolveCustomerForStoredGrant` (khoảng dòng 240–282) có nhánh dự phòng tìm khách theo đầu và đuôi SĐT đã che (`LIKE '098%4321'`).
- Dòng 278: nếu nhánh này ra đúng 1 khách thì trả khách đó luôn, kể cả khi mã HMAC không khớp. Hai khách trùng đầu và đuôi số là thu hồi nhầm người.
- Sửa: bỏ nhánh trả khách ở dòng 278. Chỉ nhận khách khi HMAC khớp. Thêm test: 2 khách trùng đầu/đuôi số, mã HMAC không khớp thì không trả khách nào.

**B4. Nên sửa luôn (nhỏ):**
- `lib/reports/app-s2-s3.ts` dòng 426: khi tổng cuộc gọi kiểu "cuoc" bằng 0 mà có ghi chú, code đang lấy số ghi chú làm tổng, nên lệch với tab CSKH (tab này ghi 0). Bỏ nhánh này.
- `call-access.ts` khoảng dòng 820–823: `customerRef` (bản mã AES của SĐT) đang lưu cho MỌI quyền gọi. Chỉ cần lưu `customerIdRef` khi mã khách bị băm; bỏ `customerRef`.
- `listCallDelegationState` đang trả `customerIdRef` ra app. App không cần trường này, bỏ khỏi kết quả trả về.
- Bàn giao lần 5 ghi B3b dùng HMAC là chưa đúng: `customerRef`/`customerIdRef` là AES-GCM (giải ngược được, khoá con "phone-ref" từ AUTH_SECRET). Cách này hợp lý vì thu hồi cần tìm lại đúng khách; chỉ cần ghi đúng trong bàn giao.

**Ghi chú cho app (không phải lỗi máy chủ):**
- `lastOrderDaysAgo` tính theo khối 24 giờ, không theo ngày lịch giờ Việt Nam. Chữ "Hôm nay 08:10" app phải tự dựng từ `lastOrderAt`.
- Kết quả tìm có trường mới `lastOrderNet` (đơn gần nhất). Mục "Khách vừa gọi" bên app phải dùng trường này.

## Cách kiểm lần 6
- Máy chủ: typecheck, test, lint (không tăng so với nền), build, build:pc, build:chat; test mới của B3b đạt.
- App: tăng build (lần 6 dùng build 18 trở lên), ghi build và commit máy chủ cần dùng trong bàn giao.
