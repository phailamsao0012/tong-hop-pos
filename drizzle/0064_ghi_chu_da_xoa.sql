-- Giờ ghi chú bị xoá trên Pancake (NULL = còn). Web giữ dòng, chỉ thôi đếm. Plan 2026-12-17-ghi-chu-trong-ngay mục 11.
ALTER TABLE `customer_notes` ADD COLUMN `removed_at` text;
