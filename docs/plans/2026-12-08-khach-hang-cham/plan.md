# Trang Khách hàng chậm làm nghẽn web (08/12/2026)

## Sự cố
- 08/12, 10h07–10h22: `/api/reports/customers` mất 400–600 s mỗi lượt. 6–8 lượt chạy cùng lúc chiếm hết 6 luồng đọc trên PC, nên mọi trang và lượt đồng bộ phải xếp hàng.
- PC đo, chỉ đọc:
  - WAL 27,9 MB, không phải nguyên nhân.
  - Mỗi câu khi chạy một mình:
    - đếm nhóm 3,75 s (quét `customer_stats`, khoảng 256 nghìn dòng);
    - danh sách 2,2 s (quét bảng + `TEMP B-TREE` vì `ORDER BY COALESCE(last_success_at,last_order_at)`);
    - đếm `COUNT` 0,14 s.
  - Thời gian 400–600 s là do xếp hàng.
- Vì sao lượt chồng nhau: khoá cache báo cáo gồm phiên bản dữ liệu, mà phiên bản đổi sau mỗi lượt đồng bộ. Lượt cũ chưa xong thì lượt mới đã chạy. Thêm vào đó, Điều hành tự làm mới mỗi 5 phút và có các lượt tải 5.000 / 20.000 dòng.
- Bảng `pos_customers` không có dòng trùng (`COUNT` = `COUNT DISTINCT`). Con số "vượt tổng" trong log là số đã tải so với tổng cũ Pancake báo lúc bắt đầu vòng duyệt.

## Đã làm
- `claude/khach-hang-cham` cd289d80:
  - gộp các lượt cùng URL;
  - quá 60 s thì trả 503 (cache trả bản gần nhất);
  - câu nặng chỉ chạy trên 2/6 luồng đọc;
  - khi tắt web, luồng đọc đóng tối đa 10 s.
- `claude/khach-hang-nhanh` 459cd96d:
  - đếm nhóm tính chung một lần mỗi 10 phút cho mọi người (gom theo POS × người bán, lọc trong bộ nhớ, số không đổi);
  - chỉ các lượt tải từ 1.000 dòng mới chạy trên luồng nặng.
- Không đổi: duyệt khách cũ vẫn chạy liên tục cả ngày (quyết định 03/12 của anh).

## Đề xuất chờ anh duyệt: chỉ mục sắp xếp danh sách (cần migration)
- Câu tạo chỉ mục:
  ```sql
  CREATE INDEX IF NOT EXISTS idx_customer_stats_recent
    ON customer_stats (COALESCE(last_success_at, last_order_at));
  ```
- Chỉ đụng `customer_stats`, không đụng `raw_pos_orders`.
- Dung lượng ước tính 256 nghìn × khoảng 35 byte, tức 9–12 MB.
- Mỗi lần ghi `customer_stats` sẽ cập nhật thêm chỉ mục này.
- Tác dụng: với `sort=recent` (mặc định), câu đọc theo thứ tự chỉ mục và dừng ở dòng thứ 51. Thời gian ước từ 2,2 s xuống dưới 0,1 s; PC đo lại sau khi tạo.
- Các kiểu sắp xếp khác (tiền, số đơn, SL, …) vẫn còn bước `TEMP B-TREE`. Hai cách nếu cần làm nhanh cả các kiểu này:
  - mỗi kiểu một chỉ mục;
  - đọc bản tính sẵn ban đêm.
- Cách kiểm:
  - PC chạy `EXPLAIN QUERY PLAN` trên bản sao, không còn `USE TEMP B-TREE FOR ORDER BY`;
  - đo thời gian trước và sau;
  - kiểm `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.
- Chưa làm. Đầu não sẽ gom lại để hỏi anh.
