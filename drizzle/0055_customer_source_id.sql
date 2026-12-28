-- Mã Pancake dùng cho load_customer_notes và bộ lọc customer_ids (trường customer_id, khác trường id lưu ở cột customer_id). 03/12/2026.
ALTER TABLE `pos_customers` ADD COLUMN `source_customer_id` text;
