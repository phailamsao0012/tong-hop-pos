Bản dựng sẵn của nhánh claude/nhieu-bot-2212 (06090b17): dist/client, dist/server, dist/pc, dist/chat.
PC tải về để khỏi dựng trên máy. Không có khoá, không có dist/server/wrangler.json (PC dùng tệp của bản đang chạy).
Xoá nhánh này sau khi bản lên xong.

dist-chat-a133630f.tgz: chỉ dist/chat, thay cho dist/chat của gói trên (thêm file cờ tự tắt C:\thp\chat\dung.co).

dist-7be01b6b.tgz (23/12): nhánh claude/don-chua-ro-2312 = 06090b17 + a133630f + ghi mã đơn Pancake trả lời chưa rõ + thẻ báo cáo team và báo cáo tự chọn.
Chỉ đổi web. Máy chủ chat giữ dist-chat-a133630f (dist/chat trong gói này cùng cách chạy, chưa cần đổi).

dist-a058750b.tgz (23/12): nhánh claude/dang-nhap-kieu-b-2312 = 7be01b6b + màn đăng nhập sáng kiểu B. Chỉ đổi giao diện đăng nhập.

dist-75f081a6.tgz (23/12): nhánh claude/van-don-va-dang-nhap-2312 = a058750b + đọc sẵn tên hãng vận chuyển sau khi web khởi động lại (màn Vận đơn của app). Chỉ đọc, không đổi database.

dist-95af59d0.tgz (23/12): nhánh claude/bot-cai-dat-2312 = 75f081a6 + trang cài đặt từng bot báo cáo + đọc sẵn tên hãng mỗi câu 100 đơn (đỡ giữ luồng cron). Không đổi bảng của web.
dist-chat-95af59d0.tgz: chỉ dist/chat, thay dist-chat-a133630f (thêm tên, hình bot theo cài đặt; tự thêm bảng bot_ve vào chat.sqlite khi mở).

dist-41899b56.tgz (23/12): nhánh claude/bot-so-im-2312 = 95af59d0 + nút "Số lúc này", "Tạm im tất cả" cho bot báo cáo + danh sách đơn đọc sẵn tên hãng chỉ dùng chỉ mục (hết câu gần 10 giây lúc mới khởi động). Không đổi bảng của web. Máy chủ chat không đổi, vẫn dùng dist-chat-95af59d0.

dist-65bf0263.tgz (23/12): nhánh claude/van-don-san-2312 = 41899b56 + giữ sẵn số màn Vận đơn của app và huy hiệu CSKH, trả ngay rồi tính lại ở nền. Chỉ đọc, không đổi bảng của web. Máy chủ chat không đổi.

dist-b198284b.tgz (23/12): nhánh claude/the-b-2312 = 65bf0263 + thẻ báo cáo kiểu B (mức tốt / theo dõi / xấu, thanh KPI, bảng theo cột, tên ngắn POS) + sửa quét ghi chú CSKH theo người (68dfa700: bước quét có 40 giây riêng, ai trễ nhất đi trước, rải đều trần 100 lượt mỗi giờ mỗi POS, dòng log mới "notes by staff ... trễ nhất N phút"). Thay cho dist-65bf0263 (chưa lên web). Không đổi bảng của web.
dist-chat-b198284b.tgz: chỉ dist/chat, thay dist-chat-95af59d0. PHẢI đổi máy chủ chat TRƯỚC rồi mới đổi web: bản chat cũ bỏ các trường mới của thẻ và từ chối thẻ trên 24 KB, bản mới nhận thẻ tới 40 KB. Không đổi bảng của chat.sqlite.

dist-d4a91807.tgz (23/12): nhánh claude/quet-ghi-chu-dot-2-2312 = b198284b + sửa xếp lượt quét ghi chú CSKH đợt 2 (5362f34b, d4a91807): nhân viên CSKH luôn đi trước người giữ khách, mỗi nhân viên tối đa 4 trang một lượt, người giữ khách được giữ chỗ 1 trang mỗi lượt và đọc dở dùng tiếp trong 4 giờ, bước quét 70 giây (trước 40). Trần vẫn 100 lượt mỗi giờ mỗi POS. Dòng log mới: "notes by staff ...: quét xong X/Y người tới hạn, còn Z người, CSKH trễ nhất A phút, người giữ khách trễ nhất B phút (đang dở p/n trang) ...". Chỉ đổi web. Không đổi bảng, không đổi cài đặt; khoá notes_by_staff_v1 thêm trường from, y (bản cũ đọc vẫn được). Máy chủ chat không đổi, vẫn dùng dist-chat-b198284b.
