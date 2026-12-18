// Khởi tạo bảng D1 an toàn và ghi nhật ký bắt buộc (mục 5.3, 5.7, 7.1).
import type { MaViecNhatKy } from './types';

const CAU_TAO_BANG = [
  `CREATE TABLE IF NOT EXISTS hoc_vien (
    ma_nv TEXT PRIMARY KEY NOT NULL,
    ho_ten TEXT NOT NULL,
    chuc_vu TEXT NOT NULL,
    bo_phan TEXT NOT NULL,
    trang_thai TEXT NOT NULL,
    lan_dau TEXT NOT NULL,
    lan_cuoi TEXT NOT NULL,
    xac_minh_luc TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS phien (
    id TEXT PRIMARY KEY NOT NULL,
    ma_nv TEXT NOT NULL,
    tao_luc TEXT NOT NULL,
    het_luc TEXT NOT NULL,
    con_han INTEGER NOT NULL DEFAULT 1,
    ip TEXT,
    trinh_duyet TEXT,
    la_admin INTEGER NOT NULL DEFAULT 0,
    vai_bo_phan TEXT NOT NULL DEFAULT 'sale'
  )`,
  'CREATE INDEX IF NOT EXISTS idx_phien_ma_nv ON phien (ma_nv, con_han)',
  `CREATE TABLE IF NOT EXISTS tien_do (
    ma_nv TEXT NOT NULL,
    ngay INTEGER NOT NULL,
    muc TEXT NOT NULL,
    xem_luc TEXT NOT NULL,
    PRIMARY KEY (ma_nv, ngay, muc)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_tien_do_ma_nv ON tien_do (ma_nv, ngay)',
  `CREATE TABLE IF NOT EXISTS on_nhanh (
    id TEXT PRIMARY KEY NOT NULL,
    ma_nv TEXT NOT NULL,
    ngay INTEGER NOT NULL,
    lan INTEGER NOT NULL,
    dung INTEGER NOT NULL DEFAULT 0,
    tong INTEGER NOT NULL DEFAULT 0,
    luc TEXT NOT NULL,
    da_nop INTEGER NOT NULL DEFAULT 0,
    de_json TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_on_nhanh_ma_nv ON on_nhanh (ma_nv, ngay, da_nop)',
  `CREATE TABLE IF NOT EXISTS bai_thi (
    id TEXT PRIMARY KEY NOT NULL,
    ma_nv TEXT NOT NULL,
    bo_phan TEXT NOT NULL,
    bat_dau TEXT NOT NULL,
    het_han TEXT NOT NULL,
    nop_luc TEXT,
    so_dung INTEGER,
    tong INTEGER NOT NULL,
    dat INTEGER NOT NULL DEFAULT 0,
    ban_noi_dung INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_bai_thi_ma_nv ON bai_thi (ma_nv, bat_dau DESC)',
  `CREATE TABLE IF NOT EXISTS cau_bai_thi (
    bai_thi_id TEXT NOT NULL,
    thu_tu INTEGER NOT NULL,
    ma_cau TEXT NOT NULL,
    cau_hoi TEXT NOT NULL,
    thu_tu_dap_an TEXT NOT NULL,
    dap_an_json TEXT NOT NULL,
    chi_so_dung INTEGER NOT NULL,
    giai_thich TEXT NOT NULL,
    chon INTEGER,
    dung INTEGER,
    PRIMARY KEY (bai_thi_id, thu_tu)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_cau_bai_thi_id ON cau_bai_thi (bai_thi_id)',
  `CREATE TABLE IF NOT EXISTS noi_dung (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nhan_luc TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    ten_file TEXT,
    gui_luc TEXT,
    json TEXT NOT NULL,
    dang_dung INTEGER NOT NULL DEFAULT 0
  )`,
  'CREATE INDEX IF NOT EXISTS idx_noi_dung_dang_dung ON noi_dung (dang_dung, id DESC)',
  `CREATE TABLE IF NOT EXISTS anh (
    id TEXT PRIMARY KEY NOT NULL,
    mime TEXT NOT NULL,
    du_lieu TEXT NOT NULL,
    tao_luc TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS nhat_ky (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    luc TEXT NOT NULL,
    ma_nv TEXT,
    viec TEXT NOT NULL,
    chi_tiet TEXT NOT NULL DEFAULT '{}',
    ip TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_nhat_ky_luc ON nhat_ky (luc DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_nhat_ky_ma_nv ON nhat_ky (ma_nv, luc DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_nhat_ky_viec_ip_luc ON nhat_ky (viec, ip, luc DESC)',
];

const dbDaSanSang = new WeakSet<D1Database>();

export async function damBaoBang(db: D1Database, batBuoc = false): Promise<void> {
  if (!batBuoc && dbDaSanSang.has(db)) return;
  await db.batch(CAU_TAO_BANG.map((sql) => db.prepare(sql)));
  const cotPhien = await db.prepare('PRAGMA table_info(phien)').all<{ name: string }>();
  const tenCot = new Set(cotPhien.results.map((c) => c.name));
  const boSung: D1PreparedStatement[] = [];
  if (!tenCot.has('la_admin')) {
    boSung.push(db.prepare('ALTER TABLE phien ADD COLUMN la_admin INTEGER NOT NULL DEFAULT 0'));
  }
  if (!tenCot.has('vai_bo_phan')) {
    boSung.push(db.prepare("ALTER TABLE phien ADD COLUMN vai_bo_phan TEXT NOT NULL DEFAULT 'sale'"));
  }
  if (boSung.length > 0) {
    await db.batch(boSung);
  }
  dbDaSanSang.add(db);
}

export function layIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

export async function ghiNhatKy(
  db: D1Database,
  muc: {
    luc: string;
    maNv?: string | null;
    viec: MaViecNhatKy;
    chiTiet?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO nhat_ky (luc, ma_nv, viec, chi_tiet, ip) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      muc.luc,
      muc.maNv ?? null,
      muc.viec,
      JSON.stringify(muc.chiTiet ?? {}),
      muc.ip ?? null,
    )
    .run();
}
