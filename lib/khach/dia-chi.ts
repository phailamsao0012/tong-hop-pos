// Địa chỉ của khách (plan 2026-12-30, phần B): mỗi khách trong một POS một dòng, lấy từ đơn mới nhất có địa chỉ.
// Bảng phụ, dựng lại được từ đơn. Đồng bộ đơn ghi kèm; đơn cũ điền một lần bằng scripts/pc/dien-dia-chi-khach.ts.
import { doiTinh, khongDau, TINH, type Mien } from '@/lib/khach/tinh';

export const BANG_DIA_CHI = 'customer_address';
const DDL = [
  `CREATE TABLE IF NOT EXISTS ${BANG_DIA_CHI} (id TEXT PRIMARY KEY NOT NULL, pos_id TEXT NOT NULL, mien TEXT, tinh TEXT, xa TEXT, dia_chi TEXT, tim TEXT NOT NULL, don TEXT NOT NULL, don_luc TEXT NOT NULL) WITHOUT ROWID`,
];
const coBang = new WeakSet<D1Database>();
export async function taoBangDiaChi(db: D1Database) {
  for (const sql of DDL) await db.prepare(sql).run();
  coBang.add(db);
}
/** Bảng đã có chưa (web tạo lúc khởi động). Chưa có thì đồng bộ đơn không ghi kèm, trang khách không lọc. */
export async function kiemBangDiaChi(db: D1Database) {
  if (coBang.has(db)) return true;
  const co = await db.prepare("SELECT 1 AS co FROM sqlite_master WHERE type='table' AND name=?").bind(BANG_DIA_CHI).first();
  if (co) coBang.add(db);
  return !!co;
}

export type DiaChiGoc = { province_name?: unknown; commune_name?: unknown; commnue_name?: unknown; full_address?: unknown; address?: unknown };
const chu = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '') || null;
/** Địa chỉ giao hàng của đơn → dòng lưu; đơn không có địa chỉ thì null. `commnue_name` là lỗi chính tả có thật của Pancake. */
export function docDiaChi(a: DiaChiGoc | null | undefined) {
  if (!a || typeof a !== 'object') return null;
  const goc = chu(a.province_name), xa = chu(a.commune_name) ?? chu(a.commnue_name), diaChi = chu(a.full_address) ?? chu(a.address);
  if (!goc && !xa && !diaChi) return null;
  const { ten: tinh, mien } = doiTinh(goc);
  // Ô tìm nhận cả tên tỉnh cũ lẫn tên mới.
  const tim = khongDau([...new Set([diaChi, xa, goc, tinh].filter(Boolean))].join(' '));
  return { mien, tinh, xa, diaChi, tim, laTinh: !!goc && !mien };
}

const GHI = `INSERT INTO ${BANG_DIA_CHI} (id,pos_id,mien,tinh,xa,dia_chi,tim,don,don_luc) VALUES (?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET mien=excluded.mien,tinh=excluded.tinh,xa=excluded.xa,dia_chi=excluded.dia_chi,tim=excluded.tim,don=excluded.don,don_luc=excluded.don_luc
  WHERE excluded.don_luc>${BANG_DIA_CHI}.don_luc OR (excluded.don=${BANG_DIA_CHI}.don AND (excluded.tim IS NOT ${BANG_DIA_CHI}.tim OR excluded.dia_chi IS NOT ${BANG_DIA_CHI}.dia_chi OR excluded.xa IS NOT ${BANG_DIA_CHI}.xa OR excluded.tinh IS NOT ${BANG_DIA_CHI}.tinh OR excluded.mien IS NOT ${BANG_DIA_CHI}.mien))`;
export type DonDiaChi = { id: string; posId: string; phone: string | null; luc: string | null; diaChi: DiaChiGoc | null | undefined };
/** Câu ghi địa chỉ của một đơn; đơn cũ hơn dòng đang có thì câu này không đổi gì. */
export function ghiDiaChi(db: D1Database, d: DonDiaChi): D1PreparedStatement[] {
  if (!d.phone || !d.luc) return [];
  const a = docDiaChi(d.diaChi);
  return a ? [db.prepare(GHI).bind(`${d.posId}:${d.phone}`, d.posId, a.mien, a.tinh, a.xa, a.diaChi, a.tim, d.id, d.luc)] : [];
}
/** Dùng trong đồng bộ đơn: chỉ ghi khi lượt này đã thấy bảng. */
export const ghiDiaChiKem = (db: D1Database, d: DonDiaChi) => (coBang.has(db) ? ghiDiaChi(db, d) : []);

export type LocDiaChi = { mien: Mien | 'chua_ro' | 'chua_co' | ''; tinh: string; xa: string; tim: string };
export const LOC_TRONG: LocDiaChi = { mien: '', tinh: '', xa: '', tim: '' };
export function docLocDiaChi(p: URLSearchParams): LocDiaChi {
  const m = p.get('mien') ?? '', mien = (['bac', 'trung', 'nam', 'chua_ro', 'chua_co'] as const).find((x) => x === m) ?? '';
  const tinh = TINH.find((t) => t.ten === p.get('tinh') && (!mien || t.mien === mien))?.ten ?? '';
  return { mien, tinh, xa: tinh ? (p.get('xa') ?? '').trim().slice(0, 100) : '', tim: mien === 'chua_co' ? '' : khongDau((p.get('diaChi') ?? '').slice(0, 100)) };
}
export const coLocDiaChi = (l: LocDiaChi) => !!(l.mien || l.tinh || l.xa || l.tim);
/** Điều kiện lọc trên bí danh c của pos_customers. Khoá địa chỉ là POS + SĐT, như customer_stats. */
export function dieuKienDiaChi(l: LocDiaChi): { sql: string; binds: string[] } | null {
  if (!coLocDiaChi(l)) return null;
  const khoa = "c.pos_id||':'||c.phone";
  if (l.mien === 'chua_co') return { sql: `(c.phone IS NULL OR NOT EXISTS (SELECT 1 FROM ${BANG_DIA_CHI} a WHERE a.id=${khoa}))`, binds: [] };
  const dk: string[] = [], binds: string[] = [];
  if (l.tinh) { dk.push('a.tinh=?'); binds.push(l.tinh); }
  else if (l.mien === 'chua_ro') dk.push('a.mien IS NULL');
  else if (l.mien) { dk.push('a.mien=?'); binds.push(l.mien); }
  if (l.xa) { dk.push('a.xa=?'); binds.push(l.xa); }
  // instr: chữ người dùng gõ không bị hiểu là ký tự đại diện như LIKE.
  if (l.tim) { dk.push('instr(a.tim,?)>0'); binds.push(l.tim); }
  return { sql: `c.phone IS NOT NULL AND EXISTS (SELECT 1 FROM ${BANG_DIA_CHI} a WHERE a.id=${khoa} AND ${dk.join(' AND ')})`, binds };
}
