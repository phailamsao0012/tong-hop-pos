CREATE TABLE IF NOT EXISTS bai_hoc (
  ma_nv TEXT NOT NULL,
  ma_bai TEXT NOT NULL,
  slide INTEGER NOT NULL DEFAULT 0,
  da_xem TEXT NOT NULL DEFAULT '[]',
  qua_bai INTEGER NOT NULL DEFAULT 0,
  diem_cao INTEGER NOT NULL DEFAULT 0,
  so_lan INTEGER NOT NULL DEFAULT 0,
  qua_luc TEXT,
  cap_nhat TEXT NOT NULL,
  PRIMARY KEY (ma_nv, ma_bai)
);
CREATE TABLE IF NOT EXISTS bai_hoc_lan (
  id TEXT PRIMARY KEY NOT NULL,
  ma_nv TEXT NOT NULL,
  ma_bai TEXT NOT NULL,
  bat_dau TEXT NOT NULL,
  nop_luc TEXT,
  de_json TEXT NOT NULL,
  dung INTEGER,
  tong INTEGER NOT NULL,
  dat INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bai_hoc_lan_nv ON bai_hoc_lan (ma_nv, ma_bai, bat_dau DESC);
