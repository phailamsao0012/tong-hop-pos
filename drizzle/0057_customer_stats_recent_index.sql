-- Chỉ mục sắp "gần nhất" cho danh sách khách (anh Vũ duyệt 08/12/2026, plan docs/plans/2026-12-08-khach-hang-cham), ~10 MB.
-- PC tạo lúc chạy nếu chưa có (lib/reports/customers-list.ts ensureRecentIndex). Biểu thức phải trùng ORDER BY của danh sách.
CREATE INDEX IF NOT EXISTS `idx_customer_stats_recent` ON `customer_stats` (COALESCE(last_success_at,last_order_at));
