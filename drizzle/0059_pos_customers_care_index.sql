-- Đợt C "nhanh như Pancake" (09/12/2026, plan docs/plans/2026-12-09-nhanh-nhu-pancake): chỉ mục bao phủ trang Chăm sóc CSKH.
-- PC tạo lúc chạy nếu chưa có (lib/reports/care-report.ts ensureCareIndex).
CREATE INDEX IF NOT EXISTS `idx_pos_customers_care` ON `pos_customers` (`assigned_user_id`,`pos_id`,`last_note_at`,`succeed_order_count`,`purchased_amount`,`phone`,`id`) WHERE assigned_user_id IS NOT NULL;
