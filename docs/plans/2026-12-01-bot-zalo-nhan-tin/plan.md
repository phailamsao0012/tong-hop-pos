# Sửa bot Zalo nhận tin (bị Zalo chặn 429)

## 1. Mục tiêu
Anh Vũ 01/12/2026: "ok sửa bot nhận tin". Bot Zalo đang hỏi tin đến quá dày nên bị Zalo trả 429, tin anh và leader nhắn bot có lúc mất hoặc chậm. Sửa để vòng hỏi tin không dồn dập, và có log để biết bot có nhận được tin hay không.

## 2. Không được đổi
- Phần GỬI: báo cáo sếp, báo cáo leader, hàng chờ ảnh, lịch mốc.
- Luôn phải có một lượt getUpdates đang chờ (Zalo không giữ tin): không giảm quỹ giờ hỏi của mỗi lượt cron.
- Không in mã bot ra log. Không migration. Không gửi tin Zalo thật khi thử.

## 3. Hiện trạng (nhánh claude/len-trua-3011)
- `lib/zalo/zalo.ts:90-138` `pollZaloUpdates`: long polling tới hết quỹ giờ; gặp lỗi kiểu timeout / không có tin (408) thì hỏi lại ngay không nghỉ, dồn hàng trăm lượt mỗi phút rồi bị 429.
- `lib/zalo/zalo-poll.ts`: cron mỗi phút gọi vòng hỏi, ghi tóm tắt vào `zalo_poll_v1`.

## 4. Thiết kế
- Sau 408 / không có tin: nghỉ 1,5 giây rồi mới hỏi tiếp. Lượt long polling trả về bình thường (hết thời gian chờ của chính nó) thì hỏi tiếp ngay như cũ.
- Sau 429: chờ tăng dần 5, 10, 20, 40 giây (trần 60 giây), theo `Retry-After` nếu Zalo trả; nhận được trả lời tốt thì về lại 0. Mức chờ lưu trong `zalo_poll_v1` để lượt cron sau nối tiếp, không bắt đầu lại từ đầu.
- Log một dòng cho mỗi tin nhận được (giờ, loại tin, mã người gửi đã rút gọn; không nội dung, không mã bot). Tóm tắt lượt ghi thêm số lần 408, 429.
- Tách phần quyết định "nghỉ bao lâu" thành hàm thuần trong `lib/zalo/` để test.

## 5. Các bước
1. Nhánh `claude/zalo-poll-gian` từ đầu `claude/len-trua-3011`: sửa `lib/zalo/zalo.ts`, `lib/zalo/zalo-poll.ts`, thêm test.
2. Cloud kiểm: typecheck, lint không tăng, test đầy đủ, build.
3. Lên web thật cùng đợt với các việc đã duyệt trong ngày (anh đã cho phép build và lên).
4. Sau khi lên 30 phút: PC đọc log đếm số 429 (mong về gần 0) và xem có dòng tin nhận.

## 6. Kiểm thử
- Test hàm nghỉ: 408 liên tiếp không quá khoảng 40 lượt mỗi phút; 429 tăng dần và có trần; trả lời tốt thì về 0; mức chờ nối qua lượt cron.
- Trên web thật: so số dòng "getUpdates HTTP 429" trước và sau.

## 7. Rủi ro
- Nghỉ sau 408 tạo khe hở ngắn không có lượt đang chờ: giữ ở 1,5 giây; nếu sau khi lên vẫn mất tin thì xem lại.
- Nguyên nhân gốc bot chưa nhận tin từ giữa tháng 11 có thể không chỉ do 429: log mới ở bước 4 để biết. Lùi lại: trỏ `chay-node.ps1` về thư mục bản trước.
