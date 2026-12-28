-- Đợt B "nhanh như Pancake" (anh Vũ duyệt 09/12/2026, plan docs/plans/2026-12-09-nhanh-nhu-pancake): JSON gốc đơn tách khỏi raw_pos_orders.
-- PC tạo lúc khởi động nếu chưa có (lib/pancake/raw-json.ts RAW_JSON_TABLE_SQL).
CREATE TABLE IF NOT EXISTS `raw_pos_order_json` (`id` text PRIMARY KEY NOT NULL, `raw_json` text);
