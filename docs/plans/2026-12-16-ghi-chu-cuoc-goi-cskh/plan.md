# Plan: Nhật ký cuộc gọi CSKH ghi ngay trên web

> Đã gộp vào kế hoạch chung: `docs/plans/2026-12-16-ke-hoach-chung/plan.md` (phần A). Sửa ở file chung.

Ngày viết: 16/12/2026. Người viết: Đầu não (Claude).
Trạng thái: **CHỜ ANH VŨ DUYỆT.** Bên nhận chưa được code khi anh chưa duyệt.
Bên thực hiện: đội bên ngoài, nhận qua bản bàn giao này.

Bản code nền: commit `ff911508`, nhánh `claude/ten-khong-cat`. Đây là bản web thật đang chạy từ 16/12/2026 12h16.

Trước khi làm, bên nhận phải đọc `AGENTS.md` và `docs/bo-luat/README.md`. Mọi luật trong hai file đó áp cho bên nhận.

---

## 1. Mục tiêu (lời anh Vũ, 16/12/2026)

> "hiện tại phần cuộc gọi cskh đang không chuẩn số, sếp t muốn tích hợp thêm tính năng note vào mục cskh để cho nhân sự note cuộc gọi"

Hiện nay web không có nhật ký cuộc gọi thật.
- Nhân viên CSKH gọi bằng sim riêng và Zalo.
- "Cuộc gọi" trên web là **ghi chú nhân viên tự gõ trên hồ sơ khách Pancake**, rồi web kéo về.
- Vì vậy số cuộc gọi không chuẩn:
  - ghi chú về web chậm (trung bình 2–4 giờ, có lúc hơn 10 giờ);
  - mỗi người ghi một kiểu ("knm", "knmx2", dòng ngắn lặp lại);
  - không có ô "kết quả cuộc gọi";
  - không phân biệt được một ghi chú là một cuộc gọi hay chỉ là ghi thêm.

Cần một chỗ **trên web** để nhân viên CSKH ghi từng cuộc gọi theo mẫu cố định:
- giờ do máy chủ tự đóng dấu, không sửa được;
- có kết quả chọn sẵn;
- số cuộc gọi tính từ chính những bản ghi này.

Anh và sếp sẽ thấy:
1. Ở trang CSKH có nút **"Ghi cuộc gọi"**. Bấm vào thì mở một khung nhỏ: tìm khách, chọn kết quả, gõ nội dung, lưu. Mất khoảng 10 giây mỗi cuộc.
2. Ở trang **Cuộc gọi CSKH**, số đếm lấy từ nhật ký này. Bên cạnh vẫn giữ số ghi chú Pancake để so trong thời gian chuyển đổi.
3. Ở hồ sơ một khách có dòng thời gian các cuộc gọi: ai gọi, lúc nào, kết quả gì.

## 2. Không được đổi

- Mọi con số hiện có: doanh thu, đơn, KPI, tỉ lệ chốt, các luật đếm ghi chú Pancake trong `lib/reports/calls-rules.ts`. Cột ghi chú Pancake giữ nguyên cách tính.
- Quyền xem: trang Cuộc gọi vẫn theo `lib/auth/access.ts` (view `calls`). Không mở trang cho ai thêm.
- Cloudflare: không deploy, không đụng `wrangler*.json*`, `.github/workflows/*`. Web chạy trên máy PC của công ty.
- Các nhánh `main` và `claude/project-thread-3ujeoc`: không đẩy, không mở PR vào.
- Ảnh Zalo báo cáo (`lib/zalo/*`): không đổi trong plan này.
- Ghi ngược lên Pancake chỉ làm ở bước B6, đúng cách ở mục 4.6. Không sửa hay xoá ghi chú cũ trên Pancake.
- Nhật ký cuộc gọi **không tính KPI** (anh 16/12). Không đưa vào lương, KPI, ảnh Zalo.

## 3. Hiện trạng (đọc ở commit `ff911508`)

| Việc | Ở đâu |
|---|---|
| Bảng ghi chú kéo từ Pancake | bảng `customer_notes` (`drizzle/0015_perpetual_galactus.sql`), có chỉ mục theo người viết + giờ và theo khách |
| Bảng khách | `pos_customers` (cùng file), có `assigned_user_id` (người đang cầm khách) và `phone` |
| Đếm cuộc gọi | `lib/reports/calls-report.ts` (đầu file ghi rõ: "đếm theo ghi chú trên hồ sơ khách Pancake") |
| Luật gộp, không nghe máy, quãng trống | `lib/reports/calls-rules.ts`. Giờ làm 8h–12h và 13h30–17h30; gộp hai ghi chú cùng khách cách nhau dưới 30 phút; "knm"/"knmxN" là không nghe máy, vẫn tính cuộc |
| Lịch sử từng người | `lib/reports/calls-history.ts` |
| Giao diện trang Cuộc gọi | `app/calls-view.tsx` (bảng "Theo nhân viên", dải giờ, khung Lịch sử) |
| Kéo ghi chú từ Pancake | `lib/pancake/pancake.ts` (`load_customer_notes`), `lib/pancake/customers-sync.ts`, `lib/pancake/notes-pending.ts` |
| Quyền | `lib/auth/access.ts`: `DEPT_VIEWS.cskh` gồm `calls` |
| Nối người bán Pancake với nhân sự | bảng bản sao nhân sự `pos_user_id` (`drizzle/0033_hr_copy.sql`), `lib/teams/people.ts` |
| Dữ liệu ảo cho demo | `lib/demo/` (`world.ts`, `fake-pancake.ts`) |

## 4. Thiết kế

### 4.1 Dữ liệu: bảng mới `call_logs`

Thêm migration mới, đánh số tiếp theo trong `drizzle/`. Plan này cho phép thêm đúng 1 bảng và chỉ mục của nó.

```
call_logs
  id            TEXT PK           -- ulid
  pos_id        TEXT NOT NULL     -- POS của khách
  customer_id   TEXT              -- id khách Pancake (có thể rỗng nếu khách chưa có trên POS)
  phone         TEXT NOT NULL     -- số gọi, chuẩn hoá 0xxxxxxxxx
  user_id       TEXT NOT NULL     -- tài khoản web người gọi (users.id)
  pos_user_id   TEXT              -- mã người bán Pancake của người gọi (để ghép với số cũ)
  outcome       TEXT NOT NULL     -- 'nghe' | 'khong_nghe' | 'thue_bao' | 'sai_so' | 'hen_goi_lai' | 'tu_choi'
  content       TEXT              -- nội dung, tối đa 500 ký tự
  next_call_at  TEXT              -- hẹn gọi lại (ISO), chỉ khi outcome = 'hen_goi_lai' hoặc người dùng chọn
  order_id      TEXT              -- nếu cuộc gọi ra đơn: mã đơn Pancake (tuỳ chọn)
  created_at    TEXT NOT NULL     -- GIỜ MÁY CHỦ, không nhận từ trình duyệt
  edited_at     TEXT              -- lần sửa cuối (chỉ sửa trong 10 phút, xem 4.3)
  deleted_at    TEXT              -- xoá mềm, chỉ người viết trong 10 phút hoặc chủ hệ thống
INDEX (user_id, created_at)
INDEX (pos_id, customer_id, created_at)
INDEX (pos_id, phone)
```

Ước tải: 40 người, khoảng 60 cuộc mỗi người mỗi ngày, ra khoảng 2.400 dòng/ngày, 72.000 dòng/tháng. Nhỏ hơn bảng `customer_notes` hiện có, không đáng kể.

Thêm vào `call_logs` (anh 16/12):
- `kenh` TEXT NOT NULL CHECK IN ('sim','zalo'): gọi bằng sim hay Zalo.
- `nguon` TEXT NOT NULL DEFAULT 'tay' CHECK IN ('tay','android'): ghi tay hay app Android tự lấy (đợt 2).
- `thoi_luong_giay` INTEGER NULL: chỉ có khi `nguon='android'`.
- `pancake_note_status` TEXT NULL ('cho','da_ghi','loi'), `pancake_note_tries` INTEGER DEFAULT 0, `pancake_note_at` INTEGER NULL: trạng thái ghi ngược (B6).

### 4.2 `lib/` (logic, không import React)

- `lib/calls/call-log.ts`:
  - `createCallLog(db, input, actor)`: kiểm quyền, chuẩn hoá số điện thoại, tìm khách theo `(pos_id, phone)` trong `pos_customers`, đóng dấu `created_at` bằng giờ máy chủ.
  - `updateCallLog`, `deleteCallLog`: chỉ trong 10 phút, hoặc chủ hệ thống.
  - `listCallLogs(db, {userId|customerId|posIds, start, end})`.
- `lib/calls/call-log-rules.ts` (hàm thuần, có test):
  - `chuanHoaSo(phone)`;
  - `laTrungLap(prev, next)`: cùng người, cùng số, cách nhau dưới 60 giây thì coi là bấm 2 lần, chặn lưu và báo "Vừa ghi cuộc này rồi";
  - `demCuoc(logs)`: mỗi bản ghi là 1 cuộc. KHÔNG gộp 30 phút như ghi chú Pancake, vì đây là ghi có chủ đích;
  - `tachKetQua(logs)`: số Gọi được, Không nghe máy, % nghe máy.
- `lib/reports/calls-report.ts`: thêm trường `logs` (số từ nhật ký) bên cạnh số ghi chú Pancake hiện có. **Không đổi số cũ.**
- `lib/demo/`: thêm bộ nhật ký cuộc gọi ảo cho 5–10 nhân viên ảo, để `pnpm dev` với `DEMO_MODE=1` có số.

### 4.3 `app/api/` (route mỏng)

- `POST /api/calls/log`: tạo. Người gọi phải là tài khoản đăng nhập, xem được trang `calls` hoặc thuộc bộ phận CSKH. Giới hạn 1 lần mỗi 3 giây mỗi người, chống bấm liên tục.
- `PATCH /api/calls/log/:id`, `DELETE /api/calls/log/:id`: chỉ người viết trong 10 phút, hoặc chủ hệ thống. Mỗi lần sửa hoặc xoá ghi vào nhật ký thao tác hiện có (`app/api/audit`).
- `GET /api/calls/log?customer=…&pos=…`: dòng thời gian của 1 khách.
- `GET /api/calls/customer-lookup?phone=…`: tìm khách theo 4 số cuối hoặc số đầy đủ, trong các POS người đó được xem. Trả tên, POS, người đang cầm, đơn gần nhất. Không trả khi người dùng không có quyền POS đó.
- Mọi route kiểm quyền bằng `lib/auth/access.ts`.

### 4.4 Giao diện

Ưu tiên **điện thoại trước** (anh Vũ 16/12: "mọi người gọi sẽ phải note bằng điện thoại, rồi app sẽ lưu lên web ấy nha, để đo cuộc gọi"). Nhân viên gọi xong ghi luôn trên điện thoại, dữ liệu lưu thẳng lên web.

Bản đầu là **trang web dạng app (PWA)**:
- trang `/ghi-cuoc-goi`;
- cài được bằng "Thêm vào màn hình chính" trên cả Android lẫn iPhone, có biểu tượng MEGATECH, mở toàn màn hình như app;
- giữ đăng nhập 30 ngày;
- mất mạng thì giữ bản ghi trên máy, có mạng thì tự gửi. Giờ ghi vẫn là giờ bấm Lưu, máy chủ chỉ nhận nếu lệch không quá 2 giờ, kèm cờ "gửi muộn".

App iPhone của sếp không dùng cho việc này. App Android tự đọc nhật ký cuộc gọi là đợt 2 (xem Q6).

Theo skill UI/UX của dự án: xanh lá chủ đạo, gọn, không thanh kéo ngang.

1. **Nút "Ghi cuộc gọi"**: nút nổi góc dưới phải ở mọi trang CSKH. Trên máy tính thì nằm ở đầu trang Cuộc gọi. Bấm vào mở khung (sheet trên điện thoại, hộp thoại trên máy tính) gồm:
   - ô tìm khách: gõ số hoặc 4 số cuối, hiện gợi ý (tên, POS, người cầm);
   - chọn kênh gọi: **Sim** · **Zalo** (mặc định lần chọn trước; anh 16/12: nhân viên gọi cả Zalo);
   - 6 nút kết quả to, bấm 1 lần: Nghe máy · Không nghe máy · Thuê bao · Sai số · Hẹn gọi lại · Từ chối;
   - ô nội dung, 1–3 dòng, có 6 câu mẫu bấm chèn nhanh (anh duyệt câu mẫu);
   - khi chọn "Hẹn gọi lại" thì hiện chọn giờ: 30 phút · 2 giờ · Mai sáng · Chọn giờ;
   - nút Lưu. Lưu xong hiện thông báo nhỏ "Đã ghi 10:42" kèm nút Hoàn tác (10 giây). Khung giữ mở để ghi cuộc tiếp.
2. **Trang Cuộc gọi CSKH** (`app/calls-view.tsx`):
   - thêm công tắc nguồn số "Nhật ký web | Ghi chú Pancake", mặc định Nhật ký web (dùng để xem nhân viên gọi thế nào trong ngày, không tính KPI);
   - bảng "Theo nhân viên" thêm cột "Ghi trên web" cạnh số cũ trong thời gian chuyển đổi;
   - khung Lịch sử hiện cả hai loại, có nhãn nguồn.
3. **Hồ sơ khách** (khung chi tiết khách đang có): thêm mục "Cuộc gọi" theo dòng thời gian.
4. **"Hẹn gọi lại hôm nay"**: một danh sách nhỏ ở đầu trang CSKH của chính người đó, gồm các khách đã hẹn tới giờ gọi. Chỉ hiện, không gửi Zalo.
5. Có đủ trạng thái: đang tải, trống, lỗi mạng (có nút thử lại, giữ nội dung đã gõ).

### 4.6 Ghi ngược lên Pancake (bước B6, anh ok 16/12)

- Pancake Open API có `POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note` (bản lưu `docs/pancake-openapi.json`), thân `{message, order_id?}`. Lệnh này **không có ô người ghi**: ghi chú đứng tên tài khoản giữ khoá API.
- Vì vậy **người ghi thật lấy ở web** (tài khoản đăng nhập + giờ máy chủ), không lấy ở Pancake.
- Nội dung gửi lên: `[Web · <mã NV>] <Kết quả> (<Sim|Zalo>): <nội dung>`. Ví dụ: `[Web · NV160] Hẹn gọi lại (Sim): khách hẹn chiều`. Không đưa số điện thoại vào nội dung.
- Gửi qua hàng chờ, không chặn lúc lưu: lưu web xong là xong; máy PC gửi dần, lỗi thì thử lại tối đa 5 lần, quá thì `loi` và hiện trong trang quản trị. Chỉ gửi khi bản ghi có `customer_id`. Bản ghi bị xoá trong 10 phút đầu thì không gửi (đợi hết 10 phút mới gửi).
- Đếm ghi chú Pancake (`lib/reports/calls-rules.ts`): **bỏ qua ghi chú bắt đầu bằng `[Web`**, để không đếm trùng và không cộng nhầm cho chủ khoá API. Đây là thay đổi duy nhất được phép ở luật đếm cũ; phải có test.
- Số "cuộc gọi" trên trang = nhật ký web + ghi chú Pancake gõ tay (không có `[Web`). Không có cuộc nào bị đếm 2 lần.
- Có công tắc bật/tắt ghi ngược theo từng POS (mặc định TẮT), chủ hệ thống bật. Chạy thử 1 POS trước.

### 4.5 Test (`tests/*.test.ts`, node:test)

- `call-log-rules`: chuẩn hoá số, chặn trùng 60 giây, đếm, tách kết quả.
- Quyền:
  - người không có quyền POS không tra được khách POS đó;
  - người khác không sửa hay xoá được bản ghi;
  - quá 10 phút thì không sửa được;
  - không nhận `created_at` từ trình duyệt.
- `calls-report`: số ghi chú Pancake cũ **không đổi** khi có thêm nhật ký (test so trước/sau trên dữ liệu ảo).

## 5. Các bước (mỗi bước 1 nhánh, 1 lần bàn giao)

| Bước | Nhánh | Việc | Xong khi |
|---|---|---|---|
| B1 | `codex/call-log-db` | Migration bảng `call_logs`, `lib/calls/call-log-rules.ts`, `lib/calls/call-log.ts`, dữ liệu ảo | Test thuần đạt; migration chạy được trên bản sao DB ảo |
| B2 | `codex/call-log-api` | 4 route ở 4.3, kiểm quyền, nhật ký thao tác | Test quyền đạt |
| B3 | `codex/call-log-ui` | Nút và khung "Ghi cuộc gọi" (điện thoại + máy tính), hẹn gọi lại | Ảnh trước/sau ở 390px và 1440px |
| B4 | `codex/call-log-bao-cao` | Trang Cuộc gọi: công tắc nguồn, cột "Ghi trên web", Lịch sử 2 nguồn; hồ sơ khách | Số Pancake cũ không đổi (test) |
| B5 | `codex/call-log-goi-y` | Câu mẫu, danh sách hẹn gọi lại hôm nay | Ảnh trước/sau |
| B6 | `codex/call-log-pancake` | Ghi ngược lên Pancake theo 4.6: hàng chờ, thử lại, công tắc theo POS, bỏ `[Web` khi đếm | Test: không đếm trùng, nội dung đúng mẫu, lỗi thì thử lại; chạy thử bằng Pancake giả trong demo |
| B7 (đợt 2) | `codex/call-log-android` | App Android tự đọc nhật ký cuộc gọi sim, chỉ số là khách POS, gửi lên web với `nguon='android'` | Kế hoạch riêng, làm sau khi đợt 1 chạy ổn |

Mỗi bước đều chạy đủ 4 lệnh: `pnpm typecheck`, `pnpm test`, `pnpm lint` (không thêm lỗi lint mới), `pnpm build`. Bước sau làm trên nền bước trước.

## 6. Yêu cầu bàn giao bắt buộc (anh Vũ, 16/12/2026)

Mỗi bước nộp **1 trang bàn giao** (HTML hoặc PDF, mở được trên điện thoại). Trang gồm:

1. **Đầu mục việc đã làm.** Mỗi việc 1 khối:
   - tên việc;
   - chỗ trên web (Menu › trang › khung);
   - TRƯỚC → SAU bằng một câu ngắn;
   - **ảnh TRƯỚC và ảnh SAU đặt cạnh nhau, cùng một chỗ, cùng cỡ màn hình.** Chụp ở 390px (điện thoại) và 1440px (máy tính);
   - với thao tác (ghi cuộc gọi, hoàn tác, hẹn gọi lại): ảnh từng bước, hoặc ảnh động ngắn;
   - cách anh tự kiểm: bấm gì, thấy gì.
2. **Danh sách file đã sửa** và commit, nhánh.
3. **Kết quả 4 lệnh kiểm** (dán đoạn cuối của từng lệnh), kèm số test trước và sau.
4. **Số liệu không đổi.** Bảng so số trang Cuộc gọi (cột ghi chú Pancake) trước và sau trên dữ liệu ảo. Phải khớp từng ô.
5. **Rủi ro và cách lùi lại** của bước đó.
6. **Câu hỏi còn mở.** Plan và code thật khác nhau thì dừng lại hỏi, không tự đoán.

Luật ảnh và dữ liệu:
- Chỉ dùng **dữ liệu ảo** (`DEMO_MODE=1`, mật khẩu demo `demo@2026`).
- Không chụp, không ghi số thật, tên khách, số điện thoại thật, khoá bí mật. Repo công khai.

Đầu não (Claude) kiểm mỗi bàn giao một lần. Đạt thì gửi anh xem. Anh ok thì máy PC mới đưa lên web thật, ngoài giờ gửi báo cáo (8h, 10h, 12h, 15h, 17h, 22h).

## 7. Anh đã trả lời (16/12/2026, 14h09)

- **Q1. Tài khoản web:** nhân viên CSKH **sẽ có** tài khoản. Đầu não lập danh sách ai chưa có để cấp trước ngày lên.
- **Q2. Ghi ngược lên Pancake:** **có**, theo mục 4.6 (bước B6), đứng tên `[Web · <mã NV>]`.
- **Q3. KPI:** **không tính KPI.** Nhật ký chỉ để xem mọi người gọi thế nào trong ngày.
- **Q4. Bắt buộc:** **bắt buộc ghi trên app hoặc web** (trang `/ghi-cuoc-goi` cài lên điện thoại như app, hoặc trên máy tính) từ ngày lên.
- **Q5. Sửa giờ cuộc gọi:** **không.** Giờ là lúc bấm Lưu.
- **Q6. App Android tự ghi:** **ok nếu làm được** (đợt 2, bước B7).
  - Nhật ký cuộc gọi của Android **chỉ có cuộc gọi sim**. Cuộc gọi Zalo nằm trong app Zalo, Android không cho app khác đọc, nên **cuộc Zalo vẫn ghi tay** (chọn kênh Zalo).
  - iPhone không cho đọc nhật ký cuộc gọi, người dùng iPhone ghi tay cả hai kênh.
  - App chỉ gửi cuộc gọi tới số là khách trên POS; số khác bỏ, không gửi.

## 8. Rủi ro

- **Nhân viên quên ghi hoặc ghi dồn cuối ngày.** Dải giờ và "Quãng trống" sẽ lộ ra. Giờ do máy chủ đóng nên không gian lận giờ được.
- **Ghi khống** (bấm nhiều cuộc không gọi). Web không chứng minh được có gọi thật nếu không có tổng đài. Bù lại:
  - chặn trùng 60 giây;
  - đối chiếu "khách có đơn sau cuộc gọi";
  - sếp xem dòng thời gian từng khách.
  - Muốn chắc tuyệt đối thì cần tổng đài, là việc riêng và tốn phí.
- **Tra khách theo số điện thoại lộ dữ liệu.** Chỉ trả khách trong POS người đó được xem. Không trả số đầy đủ trong gợi ý (che giữa), chỉ trả khi chọn.
- **Lùi lại:** mỗi bước 1 thư mục dựng riêng trên PC, có script quay về bản trước. Bảng `call_logs` mới, không đụng bảng cũ, nên lùi code là xong. Dữ liệu nhật ký giữ lại.

---
Liên hệ trong dự án: mọi câu hỏi gửi qua anh Vũ. Bên nhận không hỏi thẳng các tổ khác.
