# Bàn giao cho Codex: ruột web đào tạo Thú y Megatech (3D sản phẩm và slide bài học)

Ngày 20/12/2026. Trước đây phần này do Antigravity làm trên Mac. Antigravity hay lỗi nên từ 20/12 anh Vũ chuyển sang Codex. File này nói cho Codex biết mọi thứ cần biết. Đọc hết rồi mới làm.

## 1. Ai là ai

- **Anh Vũ** (chủ dự án): duyệt plan và xem kết quả. Không hỏi anh giữa chừng.
- **Đầu não** (Claude): viết plan, giao việc, kiểm bài. Mọi việc Codex nhận đều có một file đề bài trên GitHub.
- **Codex**: làm đúng đề bài, không làm thêm. Đề bài và thực tế khác nhau thì dừng, ghi câu hỏi vào `BAN-GIAO.md` của thư mục đang làm, không tự đoán.

## 2. Dự án là gì

Công ty bán thuốc và sản phẩm thú y cho lợn, gà. Có một web đào tạo nhân viên mới (Sale và CSKH) học 5 ngày: sản phẩm, kịch bản, chương trình bán hàng, cách dùng Pancake, bài test.

- Web đào tạo đã chạy, mã nằm trong thư mục `dao-tao/` (Cloudflare Workers + Hono + D1), nhánh `codex/dao-tao`. Đây là "cái vỏ". **Không sửa phần này** khi đề bài không ghi.
- Việc đang làm là "cái ruột": bài học chi tiết cho từng bệnh và từng sản phẩm, có slide tương tác, câu hỏi sau mỗi bài, và model 3D của 20 sản phẩm.

## 3. Kho mã và nhánh

Kho: `phailamsao0012/tong-hop-pos` (CÔNG KHAI). Trên Mac đã có bản Antigravity dùng: `/Users/namdepchai/Downloads/tong-hop-pos-dao-tao`.

| Nhánh | Của ai | Chứa gì |
|---|---|---|
| `claude/project-thread-lu0258` | Đầu não | plan, đề bài, nội dung bài học. Codex chỉ đọc, không đẩy lên. |
| `codex/3d-san-pham` | người làm 3D | thư mục `dao-tao/3d/` (đang ở commit `b82a0999`) |
| `codex/slide-dao-tao` | người làm slide | chưa tạo, tách từ `codex/3d-san-pham` khi được giao |
| `codex/dao-tao` | web đào tạo | không đụng |
| `main`, `claude/project-thread-3ujeoc` | web thật, demo | CẤM đẩy |

## 4. Tài liệu phải đọc (theo thứ tự)

1. Plan ruột (đã chốt 19/12): `docs/plans/2026-12-19-ruot-dao-tao/plan.md`
2. Plan 3D (đã chốt 19/12): `docs/plans/2026-12-19-ruot-dao-tao/plan-3d-san-pham.md`, có 12 tiêu chí K1 đến K12
3. Trên nhánh `codex/3d-san-pham`: `dao-tao/3d/TIEN-DO.md` và `dao-tao/3d/BAN-GIAO.md` (Antigravity ghi cách làm từng bước, script nào làm gì)
4. Nội dung bài: `docs/plans/2026-12-19-ruot-dao-tao/bai/` (5 file: bệnh lợn, bệnh gà, bài nền và bài K, 20 sản phẩm)
5. Trang xem nhanh ảnh 12 sản phẩm: `docs/plans/2026-12-19-ruot-dao-tao/xem-nhanh-3d-dot-1.md`

Mục 1, 2, 4, 5 nằm trên nhánh `claude/project-thread-lu0258`.

## 5. Đã xong tới đâu

**3D sản phẩm: 12 trên 20.** Thư mục `dao-tao/3d/` gồm `anh-goc/` (ảnh chụp thật), `nhan-phang/` (nhãn đã bóc phẳng từ ảnh thật), `mo-hinh/` (14 file .glb, 0,25 đến 1,56 MB), `anh-studio/` (42 ảnh 2.000 px nền trắng), `scripts/` (Python và Blender), `xem-thu/index.html` (trang xem thử bằng model-viewer).

Đã có: GENTADOX, OXYTETRA 50 (hộp và gói), BỔ ĐẬM ĐẶC, FLO-DOXY, DETOX POWDER, NUTRIMAX, GLUCO K C, CANXI KHOÁNG, ALL ZYM NEW, BOGARU NANO, BENCID 100, GOOD KILL.

Chưa có vì chưa có ảnh chụp thật (anh Vũ chụp bù sau): GENTADOX MAX, DOXY TYLO, MONOCOX, GANMAX PRO, GLUCAN IMMUNO, AN THAI BỔ NÁI, SUPER BIO-100, Bio-Nano Growth.

Lỗi còn lại đã biết:
- Mặt trước hộp OXYTETRA 50 ám tím (việc đầu tiên giao Codex, mục 8).
- GOOD KILL nhãn cụt chữ "KILL" vì ảnh gốc có tay che: chờ ảnh chụp lại, chưa sửa được.
- Nhiều mặt sau, đáy, hông để trơn vì chưa có ảnh. Kích thước là ước lượng vì chưa có ảnh cạnh thước.
- Thư mục `scripts/__pycache__` bị đưa nhầm vào git.

**Nội dung bài học:** đã có nháp đủ 56 bài (4 bài nền, 16 bệnh lợn, 12 bệnh gà, 4 bài K, 20 sản phẩm). Chưa có slide nào.

## 6. Luật cứng (vi phạm là bài không đạt)

1. **Không dùng AI vẽ hay viết lại chữ trên nhãn.** Nhãn chỉ được bóc từ ảnh chụp thật. Chỉ được chỉnh màu, độ sáng toàn ảnh và nắn phẳng. Mặt nào không có ảnh thật thì để trơn màu nền thật và ghi vào `ghi-chu.md`.
2. Trong thư mục ảnh của anh có nhiều ảnh mockup do AI sinh (chữ nhỏ sai, địa chỉ bịa). **Không dùng** các ảnh đó để bóc nhãn. Danh sách ở `dao-tao/3d/BAN-GIAO.md`.
3. Nội dung chuyên môn (bệnh, liều, số ngày dùng, ngày ngưng thuốc): **không tự viết, không tự sửa**. Chép đúng từ file bài. Chỗ file bài ghi "chờ sếp chốt" thì phải hiện nhãn "Chờ duyệt chuyên môn".
4. Chỉ dùng công cụ miễn phí. Không cài phần mềm hệ thống khi chưa được bảo. Không gọi dịch vụ trả phí.
5. Chỉ sửa trong thư mục đề bài cho phép (`dao-tao/3d/` hoặc `dao-tao/slide/`). Không sửa `dao-tao/src`, `migrations`, `wrangler*`, `.github/workflows`, không sửa web tổng.
6. Repo công khai: không ghi giá bán, số liệu thật, tên khách, số điện thoại, email, khoá bí mật. Không in giá trị khoá ra bất cứ đâu.
7. Không đẩy đè (force push). Không đẩy lên nhánh ngoài nhánh đề bài ghi. Không deploy.
8. Không xoá file ngoài thư mục được giao.

## 7. Cách làm và cách nộp

- Mỗi việc nhỏ xong thì commit và đẩy ngay, tin commit viết rõ làm gì.
- Xong mỗi bước ghi vào `TIEN-DO.md` của thư mục đang làm: đã làm gì, số đo, bước tiếp theo. Phiên sau đọc file này là làm tiếp được.
- Kiểm bằng script và in số (kích thước file, số tam giác, số đo màu), đừng chỉ nhìn bằng mắt.
- Blender chạy bằng file `.py` có sẵn trong `scripts/`, chạy nền, log ra file.
- Xong cả đề bài thì cập nhật `BAN-GIAO.md` (tự chấm theo tiêu chí của đề bài, liệt kê chỗ thiếu, câu hỏi) và dừng. Đầu não kiểm một lần, chưa đạt sẽ gửi danh sách sửa.
- Câu trả lời trong khung chat viết ngắn, tiếng Việt.

## 8. Việc đang chờ Codex

| Thứ tự | Việc | Đề bài | Trạng thái |
|---|---|---|---|
| 1 | Sửa mặt trước hộp OXYTETRA ám tím, gỡ `__pycache__` | `docs/plans/2026-12-19-ruot-dao-tao/viec-sua-3d-cho-codex.md` | **làm ngay** |
| 2 | Slide bài học đợt 1: bộ khung và 3 bài mẫu | `docs/plans/2026-12-19-ruot-dao-tao/viec-slide-dot-1.md` | chờ anh Vũ nói "ok giao slide", CHƯA làm |
| 3 | 3D cho 8 sản phẩm còn lại và các mặt còn thiếu | theo `plan-3d-san-pham.md` | chờ anh chụp ảnh, CHƯA làm |

Làm xong việc 1 thì dừng và báo mã commit.
