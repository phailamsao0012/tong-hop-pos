# Kế hoạch chung (anh Vũ, từ 16/12/2026)

Anh Vũ 16/12/2026 14h25: "tất cả trong 1 plan nhé, cả các note lúc nãy, và từ giờ t nhắn gì cũng 1 plan, cho đến khi nào t tách ra".
Luật: mọi việc anh nhắn từ 16/12 được thêm vào file này thành một phần mới (hoặc sửa phần cũ), không mở plan riêng, cho tới khi anh bảo tách.

## Mục lục và trạng thái

| Phần | Việc | Trạng thái |
|---|---|---|
| A | Ghi cuộc gọi CSKH trên điện thoại (app/web), ghi ngược Pancake, app Android đợt 2 | Anh ok 16/12 14h09; giao bên ngoài |
| B | Chat trong app giống Zalo (bản mẫu Z1–Z14) + Z15 thẻ khách | **BỎ** giao diện chat giống Zalo (anh 16/12 14h31 "chat zalo bỏ nhé"). Z15 thẻ khách: **GIỮ** (anh 14h31). Giao diện chat do bên ngoài làm; Z15 là yêu cầu bắt buộc cho bên đó |
| C | App iPhone: chọn bản gốc (bản tổ hay v3 fintech) + sửa 44 lỗi v3 | Chờ anh chọn |
| D | Chỗ nối giữa các phần | Đi cùng A và B |
| E | Việc anh nhắn thêm: E1 app iPhone (giữ v1 ở 3 màn, QR, Cá nhân, chi tiết đơn + phân quyền) | E1 anh ok 14h35; E2 (thẻ đơn trong chat, tắt Face ID, 4 ý) anh giao 14h53 |

## D. Chỗ nối giữa các phần

- Thẻ khách trong chat (B, Z15) mở "Chi tiết khách" có dòng thời gian cuộc gọi và nút "Ghi cuộc gọi". Hai mục này đọc/ghi bảng `call_logs` của phần A, cùng API `/api/calls/*`. Phần A lên web trước thì mục này mới hiện.
- Ghi cuộc gọi từ app (iPhone) và từ trang web `/ghi-cuoc-goi` dùng chung một API, cùng luật: giờ máy chủ, không sửa giờ, chặn trùng 60 giây, kênh Sim/Zalo.
- Ghi chú gửi ngược Pancake (A, B6) mở đầu `[Web · <mã NV>]`, dù ghi từ web hay app.
- Quyền: mọi chỗ tra khách (A: tra khách khi ghi; B: tìm khách trong chat) dùng chung một hàm, theo quyền POS của người dùng, số điện thoại che giữa.
- Thứ tự đề xuất: A (B1–B4) → B đợt 1 (gồm Z15) → A (B5–B6) → C theo lựa chọn của anh → A B7 (Android).

## C. App iPhone: bản gốc và lỗi v3

- Báo cáo dùng thử bản v3: Artifact https://claude.ai/artifact/41BNtsd1f67SNvMv1itPkH (44 lỗi: 7 nặng, 17 vừa, 20 nhẹ; chưa sửa).
- Lỗi nặng chạm bản thật: thẻ chính ghi "Toàn công ty" khi đang lọc 1 POS; "Đơn mới chưa chốt" lẫn đơn đã xác nhận/đang giao/đang hoàn; chi tiết đơn hiện đủ số điện thoại khách; nút Demo đăng xuất tài khoản thật.
- Chờ anh: lấy v3 làm gốc hay giữ bản tổ; sửa nhóm lỗi nào trước. Z15 làm được trên cả hai bản.

## E. Việc anh nhắn thêm

### E1. App iPhone theo báo cáo v3 (anh 16/12 14h33)

**Người làm: BÊN NGOÀI** (anh chọn 16/12 14h36). Làm trên mã nguồn v3 anh đã gửi. Tổ iOS chỉ cài thử lên iPhone anh và kiểm. Bên ngoài sửa luôn các lỗi nặng trong báo cáo 44 lỗi (phần C). Mỗi lần nộp phải có trang bàn giao như mục 6 phần A: ảnh TRƯỚC/SAU cạnh nhau cùng màn, danh sách file sửa, kết quả build (0 lỗi), số ảo, cách anh tự kiểm.

Nguồn: báo cáo trước/sau "Big Update V3.0 Fintech" của bên ngoài (7 màn).

- **Màn 1 Tổng quan, màn 2 Hôm nay, màn 4 Chi tiết đơn (đối soát):** giữ **giao diện bản v1** (anh: "đẹp hơn, chất lượng hơn"). Không lấy kiểu fintech ở 3 màn này. Các sửa lỗi ngầm của v3 (crash lưu ảnh, đơ vuốt quay lại, API chạy ngầm, PIN PBKDF2...) vẫn có thể lấy nếu không đổi giao diện; tổ iOS liệt kê từng cái trước khi lấy.
- **Màn 7 Thêm, quét đăng nhập máy tính:** bỏ thanh công cụ quét. Thay bằng **1 biểu tượng QR** (góc trên), bấm vào là mở máy quét ngay.
- **Trang Cá nhân, sửa thông tin của mình:**
  - Ảnh đại diện: đổi thoải mái (chụp hoặc chọn ảnh, cắt tròn), lưu ngay.
  - Số điện thoại và email: **phải xin duyệt**. Người dùng gửi yêu cầu; chủ hệ thống hoặc HR duyệt trên web; email mới phải bấm mã xác nhận gửi tới email đó. Chưa duyệt thì giữ cái cũ, hiện nhãn "Đang chờ duyệt".
  - Tên: **không sửa**, mặc định tên trong POS kèm mã nhân viên (vd "Nguyễn A · NV160").
  - Đề xuất thêm của Đầu não (anh ok cả 5 ý, 16/12 14h35):
    1. Chỉ xem (không sửa): bộ phận, team, vai trò, Mentor và Leader của mình, POS đang làm.
    2. Bảo mật: đổi mật khẩu, đổi PIN, bật/tắt Face ID.
    3. Danh sách máy đang đăng nhập, có nút "Đăng xuất máy này".
    4. Cài thông báo: bật/tắt từng loại, giờ yên lặng.
    5. Lịch sử thay đổi thông tin (ai duyệt, lúc nào).
- **Chi tiết đơn hàng:** hiện rõ mọi thứ của đơn: sản phẩm, số lượng, giá, giảm giá, phí ship, tổng; trạng thái và mốc giờ từng bước (tạo, xác nhận, giao, hoàn/huỷ); người lên đơn, marketer, người gọi xác nhận, thời gian phản hồi; nguồn, POS, mã vận đơn; ghi chú; cuộc gọi liên quan (phần A). Số điện thoại khách che giữa, bấm Gọi mới dùng số đầy đủ.
- **Phân quyền xem đơn theo cấp bậc** (theo vai trò web đang có ở `lib/auth/access.ts`):

| Vai trò | Xem đơn của ai |
|---|---|
| Nhân viên | Đơn mình lên, mình chốt, hoặc khách mình đang cầm |
| Mentor | Đơn của người trong team mình |
| Trưởng nhóm (Leader) | Đơn của cả bộ phận mình (mọi team trong bộ phận) |
| Giám đốc | Mọi đơn trong các POS được giao |
| Chủ hệ thống | Tất cả |

  Vẫn áp luật "POS là lớp tính đầu tiên": không ai xem đơn ngoài POS mình được giao. Máy chủ kiểm quyền mỗi lần mở đơn (không chỉ ẩn trên app). Mở đơn ghi nhật ký thao tác. Anh ok bảng này 16/12 14h35.

### E2. Thêm (anh 16/12 14h53)

1. **Chat: gắn đơn hàng.** Trong chat bấm "+" có thêm ô "Đơn" cạnh ô "Khách". Một ô tìm duy nhất: số điện thoại khách (đủ hoặc vài số cuối), tên khách, mã đơn, mã vận đơn, sản phẩm... Chọn đơn rồi gửi thành **thẻ đơn**: mã đơn, POS, trạng thái, tổng tiền, sản phẩm chính, người lên đơn, giờ tạo. Người nhận bấm thẻ là mở Chi tiết đơn (E1). Quyền xem theo bảng quyền E1, kiểm ở máy chủ mỗi lần mở; không có quyền thì chỉ thấy thẻ rút gọn (mã đơn + trạng thái). Bên làm chat (bên ngoài) làm cùng Z15.
2. **Tắt yêu cầu Face ID khi mở app.** Cá nhân › Bảo mật có công tắc "Yêu cầu Face ID khi mở app", mặc định BẬT. Muốn tắt phải xác nhận Face ID/PIN 1 lần. Tắt thì mở app vào thẳng (phiên đăng nhập vẫn hết hạn như cũ). Các thao tác nhạy cảm (đổi SĐT/email, đăng xuất máy khác) vẫn hỏi Face ID.
3. **Mở app nhanh:** hết màn đen 5–7 giây; mở app tới màn đầu dưới 2 giây (đo trên iPhone anh, ghi số trong bàn giao).
4. **Tiền gọn:** bảng KPI và mọi bảng tiền dùng dạng gọn như web ("15,0 tr", "1,25 tỷ"); bấm vào số mới hiện đủ.
5. **Báo "Hẹn gọi lại":** tới giờ hẹn thì gửi thông báo lên điện thoại nhân viên đã hẹn (app iPhone qua máy chủ chat; web cài như app thì báo qua thông báo trình duyệt nếu máy cho phép). Thông báo không có số điện thoại khách.
6. **Chi tiết đơn có nút "Gửi vào chat":** gửi đơn đang xem thành thẻ đơn (mục 1) vào một cuộc chat chọn sẵn.

### E3. Chốt sau góp ý của bên làm (16/12 15h25) — ĐÈ lên mọi chỗ khác trong file

1. **Báo "Hẹn gọi lại": CÓ gửi thông báo thật** (E2.5 thắng A.4.4). Bảng `call_logs` thêm cột `reminded_at` ngay từ B1. Web cài như app dùng **Web Push chuẩn VAPID** (iPhone cần iOS 16.4+ và đã "Thêm vào Màn hình chính"); app iPhone dùng APNs qua máy chủ chat. Khoá VAPID cất theo luật khoá bí mật (C:\thp\bi-mat + Drive). Thông báo không có số điện thoại khách.
2. **Ghi ngược Pancake sau 90 giây** (thay 10 phút). Cửa sổ sửa/xoá của người viết cũng rút còn **90 giây** (trùng nút Hoàn tác), để thứ đã lên Pancake không bị lệch với web. Sau 90 giây muốn sửa thì ghi thêm 1 cuộc mới. Chủ hệ thống vẫn xoá được (chỉ xoá trên web, ghi nhật ký).
3. **Chặn trùng 60 giây chỉ khi trùng cả: người + khách + kênh + kết quả.** Gọi Sim không nghe rồi gọi lại ngay bằng Zalo vẫn lưu được.
4. **Một đường tìm khách duy nhất:** `GET /api/app/khach-tim` (logic `lib/reports/customer-find.ts`), dùng cho cả ghi cuộc gọi trên web, app và thẻ khách/thẻ đơn trong chat. Bỏ route `/api/calls/customer-lookup`.
5. **Trang Cá nhân chia 2 pha.**
   - Pha 1: ảnh đại diện; hồ sơ công việc + mã NV (chỉ xem); đổi mật khẩu/PIN; công tắc tắt Face ID khi mở app; gửi yêu cầu duyệt SĐT/email.
   - Pha 2: danh sách máy đang đăng nhập + đăng xuất từ xa; cài thông báo + giờ yên lặng; lịch sử đổi thông tin.
6. **Luồng app iPhone (C + E1 + E2 + Z15 thẻ khách/thẻ đơn) bên ngoài làm ngay** trên mã nguồn iOS hiện tại, cài thẳng lên iPhone anh, với điều kiện:
   - phần máy chủ (route web tổng, kiểm quyền theo cấp, loại tin `khach`/`don` ở máy chủ chat) phải làm trong repo này theo phân tầng AGENTS.md, nộp nhánh riêng; Đầu não kiểm, PC mới đưa lên web thật. App không tự ẩn thay cho kiểm quyền ở máy chủ;
   - mỗi lần nộp có trang bàn giao trước/sau (mục 6 phần A), số ảo, build 0 lỗi;
   - không đưa số thật, tên khách, khoá vào repo hay ảnh.

### E4. Đã tách sang plan riêng (anh 16/12 16h49): `docs/plans/2026-12-16-sua-app-iphone/plan.md`

---

# A. Ghi cuộc gọi CSKH

## Plan: Nhật ký cuộc gọi CSKH ghi ngay trên web

Ngày viết: 16/12/2026. Người viết: Đầu não (Claude).
Trạng thái: **CHỜ ANH VŨ DUYỆT.** Bên nhận chưa được code khi anh chưa duyệt.
Bên thực hiện: đội bên ngoài, nhận qua bản bàn giao này.

Bản code nền: commit `ff911508`, nhánh `claude/ten-khong-cat`. Đây là bản web thật đang chạy từ 16/12/2026 12h16.

Trước khi làm, bên nhận phải đọc `AGENTS.md` và `docs/bo-luat/README.md`. Mọi luật trong hai file đó áp cho bên nhận.

---

### 1. Mục tiêu (lời anh Vũ, 16/12/2026)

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

### 2. Không được đổi

- Mọi con số hiện có: doanh thu, đơn, KPI, tỉ lệ chốt, các luật đếm ghi chú Pancake trong `lib/reports/calls-rules.ts`. Cột ghi chú Pancake giữ nguyên cách tính.
- Quyền xem: trang Cuộc gọi vẫn theo `lib/auth/access.ts` (view `calls`). Không mở trang cho ai thêm.
- Cloudflare: không deploy, không đụng `wrangler*.json*`, `.github/workflows/*`. Web chạy trên máy PC của công ty.
- Các nhánh `main` và `claude/project-thread-3ujeoc`: không đẩy, không mở PR vào.
- Ảnh Zalo báo cáo (`lib/zalo/*`): không đổi trong plan này.
- Ghi ngược lên Pancake chỉ làm ở bước B6, đúng cách ở mục 4.6. Không sửa hay xoá ghi chú cũ trên Pancake.
- Nhật ký cuộc gọi **không tính KPI** (anh 16/12). Không đưa vào lương, KPI, ảnh Zalo.

### 3. Hiện trạng (đọc ở commit `ff911508`)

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

### 4. Thiết kế

#### 4.1 Dữ liệu: bảng mới `call_logs`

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

#### 4.2 `lib/` (logic, không import React)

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

#### 4.3 `app/api/` (route mỏng)

- `POST /api/calls/log`: tạo. Người gọi phải là tài khoản đăng nhập, xem được trang `calls` hoặc thuộc bộ phận CSKH. Giới hạn 1 lần mỗi 3 giây mỗi người, chống bấm liên tục.
- `PATCH /api/calls/log/:id`, `DELETE /api/calls/log/:id`: chỉ người viết trong 10 phút, hoặc chủ hệ thống. Mỗi lần sửa hoặc xoá ghi vào nhật ký thao tác hiện có (`app/api/audit`).
- `GET /api/calls/log?customer=…&pos=…`: dòng thời gian của 1 khách.
- `GET /api/calls/customer-lookup?phone=…`: tìm khách theo 4 số cuối hoặc số đầy đủ, trong các POS người đó được xem. Trả tên, POS, người đang cầm, đơn gần nhất. Không trả khi người dùng không có quyền POS đó.
- Mọi route kiểm quyền bằng `lib/auth/access.ts`.

#### 4.4 Giao diện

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
4. **"Hẹn gọi lại hôm nay"**: một danh sách nhỏ ở đầu trang CSKH của chính người đó, gồm các khách đã hẹn tới giờ gọi. Không gửi Zalo. **Có thông báo đẩy khi tới giờ (xem E3.1).**
5. Có đủ trạng thái: đang tải, trống, lỗi mạng (có nút thử lại, giữ nội dung đã gõ).

#### 4.6 Ghi ngược lên Pancake (bước B6, anh ok 16/12)

- Pancake Open API có `POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note` (bản lưu `docs/pancake-openapi.json`), thân `{message, order_id?}`. Lệnh này **không có ô người ghi**: ghi chú đứng tên tài khoản giữ khoá API.
- Vì vậy **người ghi thật lấy ở web** (tài khoản đăng nhập + giờ máy chủ), không lấy ở Pancake.
- Nội dung gửi lên: `[Web · <mã NV>] <Kết quả> (<Sim|Zalo>): <nội dung>`. Ví dụ: `[Web · NV160] Hẹn gọi lại (Sim): khách hẹn chiều`. Không đưa số điện thoại vào nội dung.
- Gửi qua hàng chờ, không chặn lúc lưu: lưu web xong là xong; máy PC gửi dần, lỗi thì thử lại tối đa 5 lần, quá thì `loi` và hiện trong trang quản trị. Chỉ gửi khi bản ghi có `customer_id`. Gửi sau 90 giây (E3.2); bản ghi bị xoá trong 90 giây đầu thì không gửi.
- Đếm ghi chú Pancake (`lib/reports/calls-rules.ts`): **bỏ qua ghi chú bắt đầu bằng `[Web`**, để không đếm trùng và không cộng nhầm cho chủ khoá API. Đây là thay đổi duy nhất được phép ở luật đếm cũ; phải có test.
- Số "cuộc gọi" trên trang = nhật ký web + ghi chú Pancake gõ tay (không có `[Web`). Không có cuộc nào bị đếm 2 lần.
- Có công tắc bật/tắt ghi ngược theo từng POS (mặc định TẮT), chủ hệ thống bật. Chạy thử 1 POS trước.

#### 4.5 Test (`tests/*.test.ts`, node:test)

- `call-log-rules`: chuẩn hoá số, chặn trùng 60 giây, đếm, tách kết quả.
- Quyền:
  - người không có quyền POS không tra được khách POS đó;
  - người khác không sửa hay xoá được bản ghi;
  - quá 10 phút thì không sửa được;
  - không nhận `created_at` từ trình duyệt.
- `calls-report`: số ghi chú Pancake cũ **không đổi** khi có thêm nhật ký (test so trước/sau trên dữ liệu ảo).

### 5. Các bước (mỗi bước 1 nhánh, 1 lần bàn giao)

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

### 6. Yêu cầu bàn giao bắt buộc (anh Vũ, 16/12/2026)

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

### 7. Anh đã trả lời (16/12/2026, 14h09)

- **Q1. Tài khoản web:** nhân viên CSKH **sẽ có** tài khoản. Đầu não lập danh sách ai chưa có để cấp trước ngày lên.
- **Q2. Ghi ngược lên Pancake:** **có**, theo mục 4.6 (bước B6), đứng tên `[Web · <mã NV>]`.
- **Q3. KPI:** **không tính KPI.** Nhật ký chỉ để xem mọi người gọi thế nào trong ngày.
- **Q4. Bắt buộc:** **bắt buộc ghi trên app hoặc web** (trang `/ghi-cuoc-goi` cài lên điện thoại như app, hoặc trên máy tính) từ ngày lên.
- **Q5. Sửa giờ cuộc gọi:** **không.** Giờ là lúc bấm Lưu.
- **Q6. App Android tự ghi:** **ok nếu làm được** (đợt 2, bước B7).
  - Nhật ký cuộc gọi của Android **chỉ có cuộc gọi sim**. Cuộc gọi Zalo nằm trong app Zalo, Android không cho app khác đọc, nên **cuộc Zalo vẫn ghi tay** (chọn kênh Zalo).
  - iPhone không cho đọc nhật ký cuộc gọi, người dùng iPhone ghi tay cả hai kênh.
  - App chỉ gửi cuộc gọi tới số là khách trên POS; số khác bỏ, không gửi.

### 8. Rủi ro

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


---

# B. Chat trong app giống Zalo (bản 3) + Z15

> **ĐÃ BỎ 16/12 14h31** (anh: "chat zalo bỏ nhé, m làm xấu quá"). Không làm phần giao diện dưới đây. Riêng Z15 chờ anh quyết; nếu giữ thì gắn vào chat của bản v3, không đổi giao diện chat v3.

Nguồn: nhánh `claude/project-thread-avd7td` commit ccfc42c8, `docs/plans/2026-12-15-chat-giong-zalo/plan.md` (Tổ app iOS).

## Plan: chat trong app theo bản mẫu Z1–Z14 (bản 3, 15/12/2026)

Anh Vũ gửi bản mẫu HTML lúc 16h39, kèm lời: "nhìn người ta làm này, thế mới là làm chứ". Bản 3 lấy bản mẫu đó làm THIẾT KẾ CHUẨN, thay cho bản 1 và bản 2.
Việc của tổ là chuyển ĐÚNG bản mẫu sang SwiftUI: kích thước, màu, khoảng cách, chữ và hiệu ứng lấy thẳng từ CSS/JS của file mẫu.

- File mẫu nằm trong thư mục chung của dự án: `app-ios/mau-chat-zalo/mau-z1-z14-anh-gui-1512.html`. File này không đưa vào repo vì có tên và số điện thoại ảo trông như thật.
- Ảnh chụp từng màn của bản mẫu nằm ở Artifact so sánh (link trong tin báo).
- Màn mẫu rộng 390px, theo điểm iOS. Code dùng đúng các số này làm pt.

### Màu (lấy từ `:root` của mẫu)

| Biến | Giá trị | Dùng ở |
|---|---|---|
| brand-start → brand-end | #186932 → #7DBE34 | Thanh trên Z1, Z2, Z12; đầu thẻ đơn |
| brand-accent | #2E8B3E | Tab đang chọn, nút gửi, công tắc, nút ghi âm, @ |
| bubble-own-bg / border | #E4F4D8 / #8CC56B | Bong bóng của mình |
| room-bg | #E9EDF2 | Nền phòng, nền dải ghim |
| text-secondary | #8A8A8E | Chữ phụ |
| divider | #E5E5EA | Vạch chia |
| danger | #E34D23 | Xoá, Rời nhóm, chấm chưa đọc, khẩn |
| date-pill / status-pill | #D8D9DD / #D8DDE2 | Viên ngày, viên "Đã xem" |
| pinned-row / section-gap | #FAFAFB / #F2F2F7 | Dòng ghim, dải ngăn khối |

Tất cả gom vào `ChatTheme.swift` (một chỗ duy nhất), để đổi màu không phải sửa từng màn.

### Từng màn (giá trị CSS → SwiftUI)

**Z1. Danh sách** (`ChatList.swift`)
- Thanh trên: gradient ngang, hàng cao 44, lề 14/12.
  - Bên trái: kính lúp và ô "Tìm kiếm" 16pt, chữ gợi ý trắng 78%, không khung.
  - Bên phải: nút "+" 34×34.
- Menu "+": rộng 195, bo 12, bóng 0 10 30 (20%), mỗi dòng 50 cao, chữ 16. Gồm Tạo nhóm · Danh bạ · Cloud của tôi. Mở có hiệu ứng nảy 0,14s.
- Tab "Ưu tiên | Khác": cao 44, lề 16, cách nhau 24, chữ 15,5.
  - Tab chọn: chữ đậm 600, gạch đen 2pt.
  - Tab kia có chấm đỏ 6pt.
- Dòng cao 72, lề 16, cách 12. Vạch chia từ x=80.
  - Ảnh 52. Nhóm dùng ảnh ghép: 3 chấm 28 và ô số 26.
  - Tên 16,5; chưa đọc thì đậm 600. Nhóm có biểu tượng 2 người.
  - Giờ 12,5.
  - Xem trước 14,5; chưa đọc thì đậm 500, màu #222.
  - Chưa đọc:
    - viên đỏ cao 18, rộng tối thiểu 24, chữ 11;
    - tắt thông báo thì viên #D2D6D8;
    - được @ thì vòng 19 màu xanh.
- Vuốt trái: 3 nút, mỗi nút rộng 74, chữ 12,5.
  - Thêm #A0A3A9: Ghim / Tắt thông báo / Ẩn.
  - Xoá #E34D23.
  - Đã đọc / Chưa đọc: màu accent.
- Tab dưới: giữ 5 tab hiện có của app. Mẫu ghi Tổng quan, Đơn hàng, Kho hàng… nhưng đó là tab của web khác. Chỉ lấy kiểu của mẫu:
  - cao 66, chữ 10,5;
  - tab chọn màu accent;
  - huy hiệu đỏ 16 trên tab Tin nhắn.
- Cần máy chủ chat: KHÔNG. Ẩn trò chuyện lưu trên máy.

**Z2. Thanh trên trong phòng** (`ChatRoom.swift`)
- Hàng cao 44 dưới thanh trạng thái, gradient.
- Tên 16,5 đậm 700, đổ bóng chữ nhẹ.
- Dòng phụ 12,5, trắng 88%:
  - lúc vào phòng ghi "Bấm để xem thông tin";
  - sau 2,5 giây đổi thành "N thành viên" (nhóm) hoặc "Vừa truy cập" (1-1).
- Nút phải 34×34, cách nhau 4:
  - phòng 1-1: gọi · tìm · ≡;
  - phòng nhóm: tìm · ≡.
- Bấm vào tên hoặc ≡ thì mở Z12.
- Nút gọi mở cuộc gọi điện thoại thường.
- Cần máy chủ: KHÔNG. "Vừa truy cập" lấy từ kết nối socket sẵn có.

**Z3. Bong bóng**
- Nền phòng: đệm 10/10/14. Tin cách nhau 8; tin cùng cụm cách 3.
- Ảnh đại diện 32, chỉ ở tin đầu cụm. Cột tin rộng tối đa 76%.
- Bong bóng:
  - bo 14, đệm 8/12, chữ 16, dòng 1,38;
  - bóng 0 1 2 (5%).
- Tên người gửi 12,5, đậm 600, nằm trong bong bóng, mỗi người một màu cố định.
- Giờ 11, chỉ ở tin cuối cụm.
- Bong bóng của mình: nền #E4F4D8, viền 1pt #8CC56B.
- Viên trạng thái dưới tin cuối của mình: chữ 11 đậm 600, đệm 2/8, bo 10, nền #D8DDE2.
- Viên ngày: chữ 12, đệm 4/12, bo 12, nằm giữa.
- Nút tim 22 viền #D4D4D8, đặt góc dưới phải (−4, −10) của tin cuối nhận được. Đã thả thì hiện chip cảm xúc.
- Nút chuyển tiếp 30 ở cạnh tin ảnh và thẻ đơn.
- Tin đã thu hồi: chữ nghiêng 14,5, màu xám.
- Thẻ hệ thống (nhắc hẹn): bo 12, đệm 14/16, tiêu đề 16 đậm, nút viên 34 rộng 78%.
- Cần máy chủ:
  - Cảm xúc, thu hồi: ĐÃ CÓ.
  - "Đã gửi" và "Đã xem": ĐÃ CÓ (da-xem).
  - "Đã nhận": CẦN THÊM, máy nhận báo đã tới.

**Z4. Thanh nhập**
- Cao 50, lề 12, cách 10, vạch trên.
- Ô chữ 16,5, gợi ý #A0A0A5, không khung.
- Ba nút phải cách 18: ••• · micro · ảnh.
- Có chữ thì 3 nút ẩn, hiện nút gửi màu accent.
- Nút đang mở bảng tô màu accent.
- Cần máy chủ: KHÔNG.

**Z5. Bảng •••**
- Ngăn kéo cao 278, mở trong 0,2s, thay chỗ bàn phím.
- Lưới 4 cột, đệm 20/14, hàng cách 22, cột cách 8.
- Vòng tròn 50 có gradient dọc, bóng 0 3 8 (12%). Chữ 12.
- Thứ tự và màu theo mẫu:
  - Thẻ đơn #F4A9A3→#EB968F
  - Tài liệu #647CE2→#4C64CF
  - Nhắc hẹn #DC7688→#CE5E71
  - Tin nhắn nhanh #4D83DC→#366CC7
  - Danh thiếp #6EAEE5→#5498D6
  - Báo khẩn @Sếp #F06449→#E34D23
- Cần máy chủ:
  - Tài liệu: ĐÃ CÓ (tep).
  - Thẻ đơn, Nhắc hẹn, Báo khẩn: CẦN THÊM (xem Z14 và phần máy chủ).
  - Tin nhắn nhanh, Danh thiếp: KHÔNG, lưu trên máy và lấy từ danh bạ.

**Z6. Bảng cảm xúc**
- Hàng tab cao 40, nền #FBFBFB. Mỗi tab cao 30, bo 8, chữ 12,5. Tab chọn nền #ECEDEF.
- Các tab: Gần đây · Mặt cười · Cử chỉ · Đồ vật · Ký hiệu.
- Tiêu đề nhóm 13. Lưới 8 cột, ô cao 38, emoji 24.
- Cần máy chủ: KHÔNG.

**Z7. Ghi âm**
- Thân bảng đệm 34/16/26, xếp dọc giãn đều.
- Chữ 14,5 đậm 500.
- Nút 78 màu accent, bóng xanh.
- Khi đang ghi:
  - nút đổi đỏ, phóng 1,08 lần;
  - có quầng 10pt đỏ 20%.
- Công tắc rộng 290, cao 34, bo 17, nền #F2F2F2. Ô "Gửi dạng văn bản" mờ, làm sau.
- Bong bóng thoại:
  - rộng tối thiểu 175;
  - nút phát 30 màu accent;
  - 14 thanh sóng rộng 3, cách nhau 2,5, thanh đã phát đậm hẳn;
  - số giây 12.
- Cần máy chủ: CẦN THÊM, chỉ cho máy chủ nhận file `audio/mp4`. File đi đường gửi tep sẵn có.

**Z8. Nhấn giữ**
- Nền tối 58%, mờ 2pt.
- Tin nổi lên: rộng tối đa 82%, bo 14, đệm 10/14, chữ 15,5, bóng 0 8 24.
- Hàng cảm xúc:
  - thẻ trắng cao 44, bo 12, bóng;
  - gồm ❤️👍😆😮😭😡, mỗi emoji 24, phóng 1,22 lần khi chạm;
  - nút "+" tròn 28.
- Lưới 4 cột: bo 14, đệm 10/6, ô cao 68, biểu tượng màu, chữ 12. Thứ tự theo mẫu:
  - Trả lời · Chuyển tiếp · Lưu Cloud · Sao chép
  - Ghim · Nhắc hẹn · Chọn nhiều · Tin nhanh
  - Chi tiết · Xoá (đỏ). Thu hồi chỉ hiện với tin của mình.
- Cần máy chủ:
  - Ghim, Thu hồi, Cảm xúc: ĐÃ CÓ.
  - Lưu Cloud: CẦN phòng "Cloud của tôi" (phòng riêng 1 người).
  - Xoá phía mình: CẦN THÊM cột ẩn theo người.
  - Chuyển tiếp: KHÔNG, app gửi lại tin.

**Z9. Trả lời**
- Thanh trích dẫn cao 44, nền #F8F8F8, lề 12, cách 10.
- Vạch accent 3×28, bo 2.
- Tên 13,5 đậm 700, nội dung 12,5 xám một dòng.
- Nút ✕.
- Ở nhóm, ô nhập tự gắn "@Tên" màu accent.
- Trong bong bóng có trích dẫn:
  - viền trái 3pt;
  - nền đen 4%, đệm 4/8, bo 4, chữ 13.
- Cần máy chủ: ĐÃ CÓ (reply_to).

**Z10. Dải ghim**
- Khung đệm 6/6/2 trên nền phòng.
- Thẻ:
  - cao 58, bo 10, bóng 0 2 8 (8%);
  - đệm 0/10/0/12;
  - biểu tượng bong bóng accent;
  - dòng 1 cỡ 15 đậm 500, dòng 2 cỡ 12,5 xám.
- Vạch 1×28, rồi viên "+N ∨" cao 26, viền #D1D5DB, chữ 12.
- Bấm vào thì mở lớp phủ tối 55%, gồm:
  - thẻ "Nhắc hẹn sắp tới";
  - thẻ "Danh sách ghim" (đầu thẻ chữ 14,5 đậm, mỗi dòng đệm 10/14);
  - nút "Thu gọn ∧" chữ trắng.
- Cần máy chủ: Ghim ĐÃ CÓ. Nhắc hẹn CẦN THÊM.

**Z11. Gõ @**
- Bảng gợi ý ngay trên thanh nhập: cao tối đa 180, bóng hướng lên.
- Mỗi dòng cao 48, gồm ảnh và tên.
- Chọn tên thì chèn "@Tên " màu accent.
- Cần máy chủ: KHÔNG, lấy danh sách thành viên sẵn có. Báo người được @ thì CẦN THÊM, vì đẩy thông báo riêng cho người đó.

**Z12. Tuỳ chọn** (mở trang mới, trượt 0,26s)
- Đầu trang:
  - đệm 20/16/18;
  - ảnh 70 (nhóm dùng ảnh ghép 36);
  - tên 19 đậm 700.
- Hàng nút nhanh: mỗi nút rộng 78, vòng 40 nền #F2F2F7, chữ 12.
  - Nhóm: Tìm tin nhắn · Thêm thành viên · Quản lý nhóm · Tắt thông báo.
  - 1-1: Tìm tin nhắn · Trang cá nhân · Tắt thông báo.
  - Đang tắt thông báo thì vòng đổi nền #E4F4D8.
- Khối cách nhau 8. Tiêu đề khối 13 đậm, màu accent.
- Dải ảnh/file/link: mỗi ô 66, bo 6.
- Dòng cao 54, đệm 10/16, chữ 16, vạch chia từ x=52. Rời nhóm và Xoá lịch sử màu đỏ.
- Công tắc kiểu iOS 48×28, bật màu accent.
- Thành viên:
  - tab Tất cả / Trưởng và phó;
  - dòng cao 68;
  - chìa khoá vàng #FACC15 cỡ 18 ở góc ảnh của trưởng nhóm.
- Quản lý nhóm:
  - công tắc Đổi tên & ảnh · Ghim tin · Thêm thành viên mới · Chế độ phê duyệt;
  - "Giải tán nhóm" màu đỏ.
- Cần máy chủ:
  - Thành viên, trưởng nhóm: ĐÃ CÓ.
  - Phó nhóm, các quyền, chế độ phê duyệt, giải tán: CẦN THÊM.
  - Ảnh/file/link: CẦN một đường lấy file của phòng.

**Z13. Tìm trong phòng**
- Thanh trên trắng cao 44.
- Ô tìm viên thuốc cao 34, bo 17, nền #F2F2F7, chữ 15,5. Có số "1/3" chữ 12.
- Thanh đáy cao 50, đệm 18.
  - Trái: lọc theo người, lọc theo ngày, cách 22.
  - Phải: ∨ ∧.
- Chữ khớp tô #FDE047. Kết quả đang chọn tô #FB923C, chữ trắng.
- Cần máy chủ: tìm ĐÃ CÓ. Lọc theo người và theo ngày CẦN THÊM tham số.

**Z14. Thẻ đơn**
- Thẻ rộng 248, bo 12, viền #E5E7EB.
- Đầu thẻ: gradient, chữ 12,5 đậm, viên trạng thái nền trắng 22%.
- Thân thẻ:
  - giá trị 17 đậm;
  - dòng phụ 12,5: Người lên đơn · giờ.
- Chân thẻ: "Xem chi tiết đơn →" chữ 13, màu accent.
- Cần máy chủ: CẦN THÊM.
  - Tin kiểu `don` chỉ lưu mã đơn.
  - App gọi web tổng lấy số khi hiện thẻ, theo quyền người xem.
  - Đặt tên đúng luật: "Người lên đơn", không gọi là doanh thu.

**Báo khẩn @Sếp**
- Bong bóng khẩn: viền 1,5 màu #E34D23, nền #FEF2F2.
- Nhãn "BÁO KHẨN · @SẾP": chữ 10,5, nền đỏ.
- Đảo động hiện chế độ tin khẩn; đã làm ở đợt Dynamic Island.
- Cần máy chủ: CẦN THÊM.
  - Cột `urgent` trên tin nhắn.
  - Đẩy thông báo time-sensitive cho sếp, gửi kèm liveactivity.
  - Mỗi người tối đa 3 lần mỗi giờ.

### Z15. Thẻ khách trong chat (anh Vũ 16/12/2026, tính năng chính)

Lời anh: "ví dụ như a nghĩa lôi khách có số abc, trong phần chat zalo sẽ có đính kèm như tìm khách, theo số đt, theo tên, theo đơn hàng, theo mọi chi tiết, để cho nhân sự hoặc ai đó nhận tin nhắn, ấn vào là ra thông tin chi tiết … phần chat như zalo sinh ra để làm việc đó đó".

Chat làm ra chính là để làm việc này. Vì vậy Z15 làm ở **đợt 1**, cùng Z3–Z5.

#### Người dùng thấy gì
1. **Gửi.** Trong khung chat, bấm "+" (khay Z4) và chọn ô **"Khách"** (ô đầu tiên). Một sheet tìm khách hiện ra:
   - Chỉ một ô tìm. Gõ gì cũng được: số điện thoại (đủ số hoặc vài số cuối), tên, mã đơn, mã vận đơn.
   - Kết quả hiện ngay khi gõ, mỗi dòng có tên, số đã che giữa (098•••4321), POS, người đang cầm và đơn gần nhất.
   - Bấm một dòng thì xem trước thẻ. Có thể gõ thêm một câu dặn, ví dụ "gọi lại khách này giúp anh". Bấm Gửi.
2. **Thẻ trong tin nhắn.** Thẻ rộng như thẻ đơn hàng (Z7, 248pt) và gồm:
   - tên khách, số đã che giữa, viên POS;
   - dòng tóm tắt: số đơn, tổng đã mua, đơn gần nhất cách mấy ngày, người đang cầm;
   - nếu có: kết quả cuộc gọi gần nhất (từ plan ghi cuộc gọi CSKH);
   - nút "Xem chi tiết".
3. **Người nhận bấm thẻ.** Mở màn **Chi tiết khách** ngay trong app:
   - thông tin khách;
   - nút Gọi;
   - các đơn: trạng thái, tiền, ngày, bấm vào ra chi tiết đơn;
   - ghi chú Pancake;
   - dòng thời gian cuộc gọi (bảng `call_logs` của plan `docs/plans/2026-12-16-ghi-chu-cuoc-goi-cskh/plan.md`, khi bảng đó đã lên web; trước đó mục này ẩn);
   - nút "Ghi cuộc gọi" cho người thuộc CSKH (khi plan ghi cuộc gọi đã lên).
4. **Không có quyền.** Người nhận không được xem POS của khách thì chỉ thấy thẻ rút gọn: tên, số đã che, POS và dòng "Bạn không có quyền xem khách POS này". Không có tóm tắt đơn, không mở được chi tiết.
5. **Tìm trong chat.** Tìm (Z13) có thêm bộ lọc "Thẻ khách". Gõ số hoặc tên thì ra các tin đã gửi thẻ khách đó.

#### Quyền và bảo mật (bắt buộc)
- **Tìm theo quyền người gửi.** Tìm chỉ trong các POS người gửi được xem (`lib/auth/access.ts`, `allowedPos`). Ai không có POS nào thì không thấy ô "Khách".
- **Máy chủ chat không giữ số điện thoại thật.** Tin thẻ khách lưu `kind='khach'` và một `payload` JSON gồm `ref`, `posId`, tên, số đã che giữa và tóm tắt lúc gửi. `ref` là mã `phoneRef` mà web đã có (`lib/auth/phone-privacy.ts`, AES-GCM, khoá từ AUTH_SECRET). Mã này không giải được nếu không có web tổng, nên SQLite chat có bị lộ cũng không lộ số khách.
- **Kiểm quyền mỗi lần mở.** Bấm thẻ thì app gọi web tổng `GET /api/reports/customer-detail?ref=…`. Máy chủ giải mã `ref` và kiểm POS của **người nhận** (route này đã làm như vậy). Không đủ quyền thì trả 403, app hiện thẻ rút gọn. Tóm tắt trên thẻ là ảnh chụp lúc gửi; số mới nhất lấy khi mở.
- **Số đầy đủ.** Màn Chi tiết khách hiện số theo `seesFullPhone` của web: hiện tại mọi vai trò thấy đủ số (anh 06/11). Trên **thẻ** trong chat thì luôn che giữa, vì tin chat có thể bị chụp hoặc chuyển tiếp.
- **Chuyển tiếp** thẻ sang phòng khác: được, và người nhận mới vẫn bị kiểm quyền như trên.
- **Nhật ký.** Mỗi lần mở chi tiết khách từ thẻ chat, ghi vào nhật ký thao tác hiện có (`app/api/audit`) với nguồn "chat", để biết ai đã xem khách nào.

#### Phần web tổng cần thêm (repo tong-hop-pos, máy PC, không đụng Cloudflare)
1. `GET /api/app/khach-tim?q=…` (route mỏng, logic trong `lib/reports/customer-find.ts`):
   - Tìm trong `allowedPos` của người gọi, theo số (dùng `phoneVariants` sẵn có), tên (`LIKE`), mã đơn và mã vận đơn (tra `raw_pos_orders` theo khoá chính và cột mã vận đơn **đã có chỉ mục**; không tạo chỉ mục rộng mới).
   - Trả tối đa 20 dòng: `ref`, `posId`, tên, số đã che, người cầm, đơn gần nhất.
   - Giới hạn 1 lần mỗi 0,3 giây mỗi người. q tối thiểu 3 ký tự (số) hoặc 2 ký tự (chữ).
2. `GET /api/app/khach-the?ref=…`: tóm tắt cho thẻ (số đơn, tổng mua, ngày đơn gần nhất, cuộc gọi gần nhất). Có kiểm quyền.
3. Màn Chi tiết khách dùng lại `customer-detail` và `customer-timeline` sẵn có. Không viết lại cách tính.
4. Bản số ảo `lib/demo/` cho cả 2 route mới.
5. Test: không có quyền POS thì 403; tìm không trả khách của POS ngoài quyền; `ref` giả thì bị từ chối; tìm theo số, tên và mã đơn đều ra.

Đọc D1/SQLite: mỗi lần tìm đọc tối đa vài trăm dòng nhờ chỉ mục sẵn có (`pos_customers` theo phone, `raw_pos_orders` theo id). Không đáng kể.

#### Phần máy chủ chat cần thêm
- Thêm loại tin `khach` cạnh `text/anh/tep/don`. Kiểm `payload`: chỉ nhận đúng các khoá trên và từ chối nếu có chuỗi số giống số điện thoại đầy đủ (10–11 chữ số).
- Tìm (`/api/tim`) thêm lọc `kind=khach`, tìm trong tên và số đã che của payload.
- Thông báo đẩy của tin thẻ khách ghi "[Khách] Tên khách". Không đưa số vào thông báo.

#### App iOS
- `ChatComposer`: thêm ô "Khách" vào khay (Z4), cùng kiểu với ô Vị trí/Tài liệu của bản mẫu, biểu tượng `person.text.rectangle`.
- `CustomerPickerSheet`: ô tìm có chờ 250ms sau khi gõ, hiện danh sách kết quả, khung trống ghi "Gõ số, tên hoặc mã đơn".
- `CustomerCardBubble` (248pt, bo 14) có 2 trạng thái: đủ quyền và rút gọn.
- `CustomerDetailView`: dùng chung với màn Tra cứu khách hiện có trong app, nên chỉ có một màn.
- `ChatStore.demo` thêm 2 thẻ khách ảo (tên ảo, số ảo) để chụp ảnh.

#### Xong khi
- Gửi thẻ khách trong phòng thử với tài khoản ảo. Người có quyền bấm vào ra đủ chi tiết; người không có quyền chỉ thấy thẻ rút gọn.
- SQLite chat không có số điện thoại đầy đủ nào (có test quét).
- Ảnh số ảo: khay có ô Khách, sheet tìm, thẻ trong tin, màn chi tiết, thẻ rút gọn.

### Phần máy chủ chat cần thêm (PC, SQLite, không đụng Cloudflare)
1. Tin kiểu `don` (mã đơn) và cột `urgent`.
2. Bảng `reminders` (nhắc hẹn), đến giờ thì gửi tin hệ thống.
3. Cột ẩn theo người (xoá phía mình).
4. Phòng "Cloud của tôi".
5. Trạng thái "Đã nhận".
6. Nhận file `audio/mp4`.
7. Vai phó nhóm, quyền nhóm, chế độ phê duyệt, giải tán.
8. Đường `/api/phong/:id/tep` (ảnh, file, link của phòng).
9. Tìm kèm `from` và `date`.
10. Tin kiểu `khach` (Z15) và lọc tìm `kind=khach`.

Mỗi mục đều có test. Chỉ thêm cột, không sửa dữ liệu cũ. Khi lên bản, PC đổi máy chủ chat.

### Thứ tự làm

| Đợt | Phần app | Phần máy chủ | Anh xem |
|---|---|---|---|
| 1 | ChatTheme, Z2, Z3, Z4, Z5 (Tài liệu), Z6, **Z15 thẻ khách** | Mục 10 + 2 route web tổng ở Z15 | Cài M Test lên iPhone, gửi Artifact so ảnh app với ảnh bản mẫu |
| 2 | Z1, Z12 (phần đã có), Z13 | Mục 8, 9 | Như trên |
| 3 | Z8, Z9, Z10, Z11 | Mục 3, 4, 5 | Như trên |
| 4 | Z7, Z14, Báo khẩn, Nhắc hẹn, Quản lý nhóm | Mục 1, 2, 6, 7 | PC đổi bản máy chủ chat |

Mỗi đợt xong khi:
- CI iOS xanh;
- ảnh máy ảo (ChatStore.demo, tên ảo) đặt cạnh ảnh bản mẫu cùng màn, lệch không quá 2pt ở các số trên.

### Không làm
- Không chép tên hoặc số điện thoại ảo của bản mẫu vào repo. Dữ liệu demo dùng bộ tên ảo riêng của app.
- Không đổi 5 tab dưới của app.
- Không gọi video.
- Không dịch tin.

## E5. Tắt giao việc ở bot Zalo (anh 16/12 20h43, "Ok làm luôn" 20h44)
- TẠM DỪNG: anh nhắn "Dừng" và "K được gỡ" 16/12 20h46 trong thread Tổ web tổng. Chờ anh nói rõ mới làm tiếp. Tuyệt đối KHÔNG gỡ code, menu hay dữ liệu giao việc; chỉ thêm công tắc.
- Tổ web tổng làm. Mức tắt đang theo phương án em đề xuất (anh có thể đổi trên thẻ): tắt lệnh giao việc + nhắc quá hạn + nhắc họp; GIỮ báo cáo theo giờ, cảnh báo, đặt KPI qua bot, sổ nhắc việc của sếp.
- Thêm công tắc `zalo_giao_viec_v1` trong `app_settings` (`{ "bat": false }`), có nút gạt ở Giao việc → Zalo, chỉ chủ hệ thống đổi. Chưa có khoá thì coi là TẮT.
- Khi tắt:
  - `lib/zalo/zalo-work.ts`: các lệnh việc (việc của tôi, việc tuần này, nhận/đang làm/xong/chưa xong việc, ghi chú việc, đi họp, giao việc, nhân viên, thêm nhân viên) trả 1 câu "Tính năng giao việc qua Zalo đã tắt." và không ghi gì; tin hướng dẫn bỏ các dòng lệnh việc.
  - `lib/zalo/zalo-tick.ts`: không gửi nhắc việc quá hạn, tới hạn, nhắc họp cho bất kỳ ai, kể cả người đang tick mục đó.
  - Web tạo việc mới không gửi tin Zalo cho người nhận.
- Không xoá việc, họp, tin đã lưu. Không đổi bảng dữ liệu, không migration. Bật lại bằng công tắc.
- Test: công tắc tắt thì từng lệnh trả câu báo tắt và không tạo việc; tick không gửi nhắc; báo cáo, KPI, sổ nhắc việc vẫn chạy như cũ. Bật lại thì như trước.
- Bàn giao: ảnh trước/sau nút gạt và tin bot trả lời (số ảo). Đầu não kiểm, PC lên ngoài giờ báo cáo.


## E6. Thêm người vào Danh bạ Zalo: chia 2 phần, gõ chữ ra gợi ý (anh 17/12 11h22)

**Trạng thái 17/12:** ĐÃ LÀM, kiểm đạt (nhánh claude/them-nguoi-zalo 7a5a353c). Kết quả + ảnh trước/sau: e6-ket-qua.md cùng thư mục.

Lời anh: "phần thêm người ấy, sẽ có 2 phần, 1 phần là người trong pos còn làm việc, 1 phần là người ngoài web cho dễ, phần người trong pos thì ấn từng chữ cái sẽ hiện đề xuất".

Chỗ sửa: Giao việc › Zalo › nút **+ Thêm người** (khung "Danh bạ Zalo"). Tổ web tổng làm. Không gỡ gì của bot giao việc (E5 vẫn tạm dừng).

![Hình thử: Thêm người chia 2 phần](https://raw.githubusercontent.com/phailamsao0012/tong-hop-pos/claude/project-thread-lu0258/docs/plans/2026-12-16-ke-hoach-chung/anh/e6-them-nguoi-2-phan.png)

### Hiện tại

Ba nút vai trò Leader / Nhân viên / Chỉ nhận báo cáo, rồi gõ tay tên. Nhân viên phải tự chọn leader và tự tick mã người bán POS.

### Sau khi sửa

Trên cùng có 2 nút: **Người trong POS** (mặc định) và **Người ngoài web**.

**E6.1 Người trong POS**
- Một ô tìm. Gõ từ 1 chữ là hiện gợi ý ngay bên dưới, tối đa 8 người, chữ khớp được tô vàng. Tìm theo tên (có dấu hoặc không dấu) và mã nhân viên.
- Chỉ gợi ý người **đang làm việc** (bỏ người đã nghỉ). Mỗi dòng: tên, mã NV, POS, team, nhãn bộ phận. Người đã có trong danh bạ thì hiện mờ, nhãn "Đã có", bấm vào là mở sửa người đó thay vì thêm trùng.
- Chọn người xong thì tự điền: tên (theo POS, không sửa), team, mã người bán POS (tick sẵn mọi POS của người đó), leader của team nếu có. Vẫn chọn vai trò Leader / Nhân viên, vẫn sửa được leader và bỏ tick mã POS.
- Người có tài khoản web thì tự gắn với tài khoản đó.
- Lưu xong hiện luôn mã nối Zalo như hiện nay.

**E6.2 Người ngoài web**
- Giống mục "Chỉ nhận báo cáo" hiện có: gõ tay tên + ghi chú ngắn. Chỉ nhận báo cáo, không nhận việc, không họp.
- Chỉ chủ hệ thống thấy nút này (như hiện nay).

### Máy chủ

- Thêm đường gợi ý chỉ đọc (vd `GET /api/giao-viec/zalo/goi-y?q=`), chỉ cho người đang được vào trang Giao việc Zalo. Lấy từ hồ sơ nhân sự đang làm + danh sách người bán POS, trả tối đa 8 dòng. Gõ nhanh thì chỉ gửi lần gõ cuối (chờ ~200 ms).
- Không thêm bảng, không migration. Chỉ đọc bảng nhỏ (nhân sự, người bán POS), không đụng bảng đơn. Chi phí đọc không đáng kể.
- Lưu vẫn qua đường `/api/giao-viec/zalo` sẵn có, chỉ thêm mã nhân viên nếu cột sẵn có cho phép; không đổi cách bot gửi tin.

### Cách kiểm

1. Gõ "n": hiện gợi ý ngay, không có người đã nghỉ.
2. Gõ mã NV: ra đúng người.
3. Chọn người đã có trong danh bạ: mở sửa, không thêm dòng mới.
4. Chọn người mới, vai trò Nhân viên: team, leader, mã POS tự điền; lưu xong có mã nối Zalo.
5. Người ngoài web: chỉ chủ hệ thống thấy; lưu xong chỉ nhận báo cáo.
6. Tài khoản không được vào trang Giao việc Zalo gọi thẳng đường gợi ý: bị chặn.
7. Ảnh trước và sau ở cùng màn, dữ liệu ảo.
