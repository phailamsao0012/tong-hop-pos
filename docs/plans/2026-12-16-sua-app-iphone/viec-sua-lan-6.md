# Việc sửa lần 6: app iPhone + máy chủ (kiểm bản lần 5 ngày 17/12/2026)

Bản kiểm: máy chủ `codex/server-ios-lan-5` (5315a26c), app `codex/ios-app-lan-5` (9d7a3c35, build 17), cùng nền 1576dcb9.
Giữ nguyên các mục đã đạt. Chỉ sửa đúng danh sách dưới. Mỗi mục app phải có ảnh TRƯỚC/SAU chụp từ bản **Release**.

## Kết quả lần 5: máy chủ
- typecheck đạt; test 1353/1354 (ca hỏng là test số ảo của bên em, hết hạn theo giờ thật, nền cũng hỏng, bên em đã sửa); lint bằng nền; build / build:pc / build:chat đạt.
- Không đụng drizzle, migrations, wrangler, .github, ios. Số điện thoại trong test và bàn giao đều là số ảo.
- Đạt: B1, B2, B3a, D1, D2, Q8 #8, #9, #13 (phần máy chủ).
- Chưa đạt: **B3b**.

## Kết quả lần 5: app
_(đang kiểm trên iPhone, sẽ bổ sung)_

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
