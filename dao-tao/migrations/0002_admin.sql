-- Bổ sung chế độ Admin (V2): cờ phiên admin, vai xem thử Sale/CSKH và chỉ mục chống dò mật khẩu theo IP.
ALTER TABLE phien ADD COLUMN la_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE phien ADD COLUMN vai_bo_phan TEXT NOT NULL DEFAULT 'sale';
CREATE INDEX IF NOT EXISTS idx_nhat_ky_viec_ip_luc ON nhat_ky (viec, ip, luc DESC);
