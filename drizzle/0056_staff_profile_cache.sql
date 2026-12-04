-- Bảng nhớ Hồ sơ nhân sự (04/12/2026, plan docs/plans/2026-12-04-ho-so-tinh-san): mỗi người một dòng, tính sẵn ban đêm.
-- body = JSON: hồ sơ chính (mọi POS), sổ ngày theo POS (số cộng được), sản phẩm theo ngày. PC tạo bảng lúc chạy nếu chưa có.
CREATE TABLE IF NOT EXISTS `staff_profile_cache` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`built_day` text NOT NULL,
	`up_to` text NOT NULL,
	`computed_at` text NOT NULL,
	`body` text NOT NULL
);
