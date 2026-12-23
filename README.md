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

dist-1091880e.tgz (23/12): nhánh claude/chot-ngay-ghi-chu-2312 = b198284b + đọc ghi chú CSKH theo người bản mới. Nhân viên CSKH đi trước người giữ khách; mỗi trang đúng một lượt gọi, không tự thử lại; không quá 100 lượt gọi mỗi POS trong 60 phút bất kỳ, tối đa 8 lượt mỗi lần chạy; Pancake trả 429 thì POS đó nghỉ ít nhất 60 phút (theo Retry-After, tối đa 6 giờ); thêm vòng đọc lại 18h00–21h30 để báo cáo 22h đủ ghi chú (tắt bằng app_settings notes_day_close_off = 1). Dòng log: "notes by staff <pos>: quét xong X/Y người tới hạn, ..., N lượt gọi (60 phút qua M), ...", "vòng chốt ngày <pos> xong HH:MM, N người, M lượt". Chỉ đổi web. Không đổi bảng; khoá notes_by_staff_v1 thêm trường calls, hold, from, closed, closeCalls (bản b198284b đọc vẫn được). Máy chủ chat không đổi, vẫn dùng dist-chat-b198284b. Chạy thử trên PC phải đặt THP_CRON=0. Thay cho dist-d4a91807 (đã gỡ khỏi nhánh, chưa từng lên web).

dist-ab16d01b.tgz (23/12): nhánh claude/chot-ngay-ghi-chu-2312 tại ab16d01b = 1091880e + ghi mốc giờ của từng lượt gọi và mốc nghỉ 429 theo giờ gọi thật, kể cả khi câu đọc bảng ngay trước đó phải chờ; lượt cron vắt qua 18h00 hoặc 21h30 trong lúc chờ thì POS đó để lượt sau. Chỉ đổi web. Không đổi bảng, không đổi dạng khoá notes_by_staff_v1, đổi qua lại với dist-1091880e lúc nào cũng được. Dòng log như dist-1091880e. Máy chủ chat không đổi, vẫn dùng dist-chat-b198284b. Chạy thử trên PC phải đặt THP_CRON=0. Lưu ý: lấy đúng mã ab16d01b, các commit sau đó trên nhánh chưa đóng gói.

dist-1f77875e.tgz (24/12): nhánh claude/chot-ngay-ghi-chu-2312 tại 1f77875e = ab16d01b + hai đợt sửa của bước đọc ghi chú CSKH theo người. Một POS gặp 429 thì mọi POS cùng nghỉ (chung một khoá API), mốc nghỉ xét trước từng trang. Ghi bảng lỗi thì POS đó nghỉ và chạy lại ở lượt phút 15; Pancake lỗi liền nhiều lượt, kể cả lỗi chậm, thì POS đó bỏ các lượt chạy trong 4 phút kế. Người đọc lỗi ban ngày được thử lại sau 10 phút; nhân viên lỗi liên tiếp không làm người lành tới hạn hay người giữ khách mất lượt. Chỉ bắt đầu lượt gọi khi bước còn ít nhất 10 giây. Web tắt giữa chừng thì các lượt đã gọi vẫn được tính vào trần. Ghi chú có mốc giờ hỏng hoặc phần tử lạ trong trang bị bỏ qua riêng, không làm hỏng cả POS. Trần 100 lượt mỗi POS trong 60 phút bất kỳ, 8 lượt mỗi lần chạy, khung 7h30–21h30 giữ như cũ. Dòng log mới: "notes by staff <pos>: đang nghỉ sau lỗi tới HH:MM"; sau 21h30 POS nào chưa đọc lại đủ thì in một lần mỗi ngày "vòng chốt ngày <pos>: hết 21h30 vẫn CHƯA xong, còn N người: ...". Chỉ đổi web. Không đổi bảng; khoá notes_by_staff_v1 thêm trường rest, unclosed (bản ab16d01b đọc vẫn được, bỏ hai trường này). Quay lại thì về dist-ab16d01b. Máy chủ chat không đổi, vẫn dùng dist-chat-b198284b. Chạy thử trên PC phải đặt THP_CRON=0. Tệp nhận diện: dist/server/_next/static/sync-D-B35HdA.js (gói ab16d01b là sync-BDfNrLds.js).
