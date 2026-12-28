-- Đăng nhập nhiều cách cho app iOS (12/12/2026, plan docs/plans/2026-12-12-app-ios-duyet-apple-dang-nhap, S1–S7).
-- PC tạo lúc chạy nếu chưa có (lib/auth/auth-schema.ts ensureAuthSchema); file này ghi lại cùng nội dung.
-- Ghi dữ liệu: chỉ khi có người tự tạo tài khoản / đăng nhập Apple, Google trên app (vài dòng mỗi lần). Không điền lịch sử.
-- users.status: 'hoat_dong' (mọi tài khoản cũ) | 'cho_duyet' (tự tạo, chưa được chủ hệ thống duyệt: không thấy số liệu nào).
ALTER TABLE `users` ADD COLUMN `status` text NOT NULL DEFAULT 'hoat_dong';
-- users.is_demo = 1: tài khoản dùng thử cho người duyệt Apple, mọi API số liệu chuyển sang tiến trình số ảo (không chạm dữ liệu thật).
ALTER TABLE `users` ADD COLUMN `is_demo` integer NOT NULL DEFAULT 0;
-- users.signup_via: cách tự tạo tài khoản ('email' | 'apple' | 'google'); NULL = chủ hệ thống tạo.
ALTER TABLE `users` ADD COLUMN `signup_via` text;
-- Liên kết tài khoản Apple / Google (sub) với tài khoản web tổng. refresh_token: mã làm mới Apple đã mã hoá (để thu hồi khi xoá tài khoản).
CREATE TABLE IF NOT EXISTS `auth_identities` (
  `provider` text NOT NULL, `subject` text NOT NULL, `user_id` text NOT NULL, `email` text, `refresh_token` text,
  `created_at` text NOT NULL, `last_used_at` text, PRIMARY KEY (`provider`, `subject`));
CREATE INDEX IF NOT EXISTS `idx_auth_identities_user` ON `auth_identities` (`user_id`);
-- Mã dùng một lần: mã email khi tự tạo tài khoản (id 'signup:<email>'), mã đổi phiên cho app (id = băm mã), token Apple đã dùng (chống dùng lại).
CREATE TABLE IF NOT EXISTS `auth_codes` (
  `id` text PRIMARY KEY NOT NULL, `kind` text NOT NULL, `user_id` text, `payload` text, `attempts` integer NOT NULL DEFAULT 0,
  `created_at` text NOT NULL, `expires_at` text NOT NULL, `used_at` text);
CREATE INDEX IF NOT EXISTS `idx_auth_codes_expires` ON `auth_codes` (`expires_at`);
