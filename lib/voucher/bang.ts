// Bốn bảng nhỏ của voucher giấy (plan docs/plans/2026-12-24-voucher-giay), tạo lúc chạy, không thuộc drizzle/.
// Chỉ lệnh nạp mã trên PC (scripts/pc/nap-ma-voucher.mjs) và bản số ảo tạo bảng. Chưa nạp mã thì trang và lượt kéo đơn không ghi gì.
import { cheMa, chuanDau, type KhoMa } from '@/lib/voucher/nhan-ma';
import type { Bo, Dinh, To } from '@/lib/voucher/trang-thai';

/** Công tắc trong app_settings: {"on":false} là ẩn trang và ngừng đọc mã, dữ liệu giữ nguyên. Không có dòng này = bật. */
export const KHOA_BAT = 'voucher_v1';

/** Câu tạo bảng. scripts/pc/nap-ma-voucher.mjs chép đúng danh sách này (tests/voucher-nap.test.ts so hai bên). */
export const BANG_VOUCHER = [
  "CREATE TABLE IF NOT EXISTS voucher_bo (id INTEGER PRIMARY KEY, ten TEXT NOT NULL, dau TEXT NOT NULL, tu_khoa TEXT NOT NULL DEFAULT '[]', han TEXT NOT NULL, tao_luc TEXT NOT NULL)",
  'CREATE TABLE IF NOT EXISTS voucher_ma (ma TEXT PRIMARY KEY, bo INTEGER NOT NULL, stt INTEGER NOT NULL, don_phat TEXT, phat_luc TEXT, phat_boi TEXT, sdt TEXT, bo_luc TEXT, bo_ly_do TEXT, bo_boi TEXT) WITHOUT ROWID',
  'CREATE UNIQUE INDEX IF NOT EXISTS voucher_ma_to ON voucher_ma (bo, stt)',
  // Mỗi gói hàng một tờ. Tờ đã bỏ (rách, in hỏng) không tính, để phát được tờ thay cho cùng đơn.
  'CREATE UNIQUE INDEX IF NOT EXISTS voucher_ma_don_phat ON voucher_ma (don_phat) WHERE don_phat IS NOT NULL AND bo_luc IS NULL',
  'CREATE TABLE IF NOT EXISTS voucher_don (ma TEXT NOT NULL, don TEXT NOT NULL, ghi_chu TEXT NOT NULL, thay_luc TEXT NOT NULL, PRIMARY KEY (ma, don)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS voucher_don_theo_don ON voucher_don (don)',
  // `giu` = đơn được giữ lúc bấm "Giữ đơn trước/sau".
  'CREATE TABLE IF NOT EXISTS voucher_quyet (ma TEXT NOT NULL, don TEXT NOT NULL, loai TEXT NOT NULL, chon TEXT NOT NULL, giu TEXT, boi TEXT, luc TEXT NOT NULL, PRIMARY KEY (ma, don, loai)) WITHOUT ROWID',
];
export async function taoBangVoucher(db: D1Database) { await db.batch(BANG_VOUCHER.map((s) => db.prepare(s))); }

/**
 * Đính tờ cho khách và lịch sử từng tờ (28/12/2026, docs/plans/2026-12-28-voucher-dinh-don). Web tự tạo ở lần ghi đầu tiên (damBao ở lich-su.ts), không cần
 * chạy lệnh nào trên PC. Đường chỉ đọc gặp database chưa có bảng thì coi như trống.
 * `voucher_su` chỉ thêm, không sửa, không xoá: hai trigger chặn cả lệnh gõ tay. `ma` rỗng = việc của cả bộ (đổi hạn).
 * `voucher_nho` = lần cuối web tính tờ này ra sao, để biết lúc nào mã được dùng, mở lại, hay có việc Cần xem mới.
 */
export const BANG_DINH = [
  "CREATE TABLE IF NOT EXISTS voucher_dinh (ma TEXT PRIMARY KEY, pos TEXT NOT NULL, sdt TEXT NOT NULL, ten TEXT NOT NULL DEFAULT '', don TEXT, tu TEXT, boi TEXT, boi_id TEXT, luc TEXT NOT NULL, gan_luc TEXT, bo_qua TEXT NOT NULL DEFAULT '[]') WITHOUT ROWID",
  'CREATE TABLE IF NOT EXISTS voucher_nho (ma TEXT PRIMARY KEY, anh TEXT NOT NULL) WITHOUT ROWID',
  "CREATE TABLE IF NOT EXISTS voucher_su (id INTEGER PRIMARY KEY, ma TEXT NOT NULL, bo INTEGER, luc TEXT NOT NULL, viec TEXT NOT NULL, boi TEXT, boi_id TEXT, don TEXT, pos TEXT, sdt TEXT, ten TEXT, chu TEXT NOT NULL DEFAULT '')",
  'CREATE INDEX IF NOT EXISTS voucher_su_ma ON voucher_su (ma, id)',
  "CREATE TRIGGER IF NOT EXISTS voucher_su_khong_sua BEFORE UPDATE ON voucher_su BEGIN SELECT RAISE(ABORT, 'Lịch sử voucher không sửa được'); END",
  "CREATE TRIGGER IF NOT EXISTS voucher_su_khong_xoa BEFORE DELETE ON voucher_su BEGIN SELECT RAISE(ABORT, 'Lịch sử voucher không xoá được'); END",
];
/** Đủ ba bảng ở trên. */
export const coBangDinh = async (db: D1Database): Promise<boolean> =>
  Number((await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('voucher_dinh','voucher_nho','voucher_su')").first<{ n: number }>())?.n) === 3;

/** Bộ phát ngẫu nhiên: kho bỏ tờ vào gói bất kỳ, không ghi phát cho ai. {"bo":[1,2]} = chỉ các bộ này; không có dòng này = mọi bộ; {"bo":[]} = tắt. */
export const KHOA_NGAU_NHIEN = 'voucher_ngau_nhien_v1';
export async function docNgauNhien(db: D1Database): Promise<(bo: number) => boolean> {
  const v = (await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KHOA_NGAU_NHIEN).first<{ value: string }>())?.value;
  if (!v) return () => true;
  try { const bo = (JSON.parse(v) as { bo?: unknown } | null)?.bo; return Array.isArray(bo) ? (id) => bo.map(Number).includes(id) : () => true; } catch { return () => true; }
}
type DongDinh = { ma: string; pos: string; sdt: string; ten: string; don: string | null; tu: string | null; boi: string | null; boi_id: string | null; luc: string; gan_luc: string | null; bo_qua: string };
const mang = (s: string) => { try { const a = JSON.parse(s) as unknown; return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
export async function docDinh(db: D1Database): Promise<Map<string, Dinh>> {
  if (!(await coBangDinh(db))) return new Map();
  return new Map((await db.prepare('SELECT ma,pos,sdt,ten,don,tu,boi,boi_id,luc,gan_luc,bo_qua FROM voucher_dinh').all<DongDinh>()).results
    .map((d) => [d.ma, { ma: d.ma, pos: d.pos, sdt: d.sdt, ten: d.ten, don: d.don, tu: d.tu === 'chon' || d.tu === 'tu_dong' ? d.tu : null, boi: d.boi, boiId: d.boi_id, luc: d.luc, ganLuc: d.gan_luc, boQua: mang(d.bo_qua) }]));
}

export type DongDon = { ma: string; don: string; ghi_chu: string };
export type DongQuyet = { ma: string; don: string; loai: string; chon: string; giu: string | null; boi: string | null; luc: string };
type DongMa = { ma: string; bo: number; stt: number; don_phat: string | null; phat_luc: string | null; phat_boi: string | null; sdt: string | null; bo_luc: string | null; bo_ly_do: string | null };
type DongBo = { id: number; ten: string; dau: string; tu_khoa: string; han: string };

/** `bat` = đủ bảng và công tắc không tắt; `coMa` = có hai bảng giữ danh sách mã, kể cả khi đang tắt. */
async function xemBang(db: D1Database): Promise<{ bat: boolean; coMa: boolean }> {
  const r = await db.prepare("SELECT (SELECT value FROM app_settings WHERE key=?) AS v, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('voucher_bo','voucher_ma')) AS m, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('voucher_don','voucher_quyet')) AS n")
    .bind(KHOA_BAT).first<{ v: string | null; m: number; n: number }>();
  const coMa = Number(r?.m) === 2;
  if (!coMa || Number(r?.n) !== 2) return { bat: false, coMa };
  try { return { bat: (JSON.parse(r?.v ?? '{}') as { on?: unknown } | null)?.on !== false, coMa }; } catch { return { bat: true, coMa }; }
}
/** Đang bật và đã có bảng. Một câu đọc theo khoá, nên trang gọi thẳng mỗi lần. */
export const voucherBat = async (db: D1Database): Promise<boolean> => (await xemBang(db)).bat;

const tuKhoa = (s: string) => { try { const a = JSON.parse(s) as unknown; return Array.isArray(a) ? a.map(String).filter(Boolean) : []; } catch { return []; } };
export async function docBo(db: D1Database): Promise<Bo[]> {
  return (await db.prepare('SELECT id,ten,dau,tu_khoa,han FROM voucher_bo ORDER BY id').all<DongBo>()).results.map((b) => ({ id: b.id, ten: b.ten, dau: b.dau, tuKhoa: tuKhoa(b.tu_khoa), han: b.han }));
}
export async function docTo(db: D1Database): Promise<To[]> {
  return (await db.prepare('SELECT ma,bo,stt,don_phat,phat_luc,phat_boi,sdt,bo_luc,bo_ly_do FROM voucher_ma ORDER BY bo,stt').all<DongMa>()).results
    .map((t) => ({ ma: t.ma, bo: t.bo, stt: t.stt, donPhat: t.don_phat, phatLuc: t.phat_luc, phatBoi: t.phat_boi, sdt: t.sdt, boLuc: t.bo_luc, boLyDo: t.bo_ly_do }));
}
export const khoTu = (bo: readonly Pick<Bo, 'dau'>[], ma: Iterable<string>): KhoMa => ({ ma: new Set(ma), dau: [...new Set(bo.map((b) => chuanDau(b.dau)))].filter(Boolean) });

const GIU_MS = 60000;
const nho = new WeakMap<D1Database, { luc: number; bat: boolean; kho: KhoMa | null }>();
async function docKho(db: D1Database, now: number) {
  const co = nho.get(db);
  if (co && now - co.luc < GIU_MS) return co;
  const { bat, coMa } = await xemBang(db);
  let kho: KhoMa | null = null;
  if (coMa) {
    const [bo, ma] = await Promise.all([docBo(db), db.prepare('SELECT ma FROM voucher_ma').all<{ ma: string }>()]);
    if (ma.results.length) kho = khoTu(bo, ma.results.map((r) => r.ma));
  }
  const moi = { luc: now, bat, kho };
  nho.set(db, moi);
  return moi;
}
/** Vừa tạo mã điện tử: lượt kéo đơn sau phải đọc lại danh sách, không đợi hết 60 giây. */
export const quenKho = (db: D1Database) => { nho.delete(db); };
/** Danh sách mã cho lượt kéo đơn, đọc một lần mỗi lượt (giữ 60 giây). null = chưa nạp mã hoặc đang tắt: lượt kéo đơn chạy y như không có voucher. */
export async function khoMa(db: D1Database, now = Date.now()): Promise<KhoMa | null> { const k = await docKho(db, now); return k.bat ? k.kho : null; }
/** Danh sách mã để che trong báo cáo, không theo công tắc: tắt trang thì tờ khách đang giữ vẫn đổi được quà. null = chưa nạp mã. */
export const khoChe = async (db: D1Database, now = Date.now()): Promise<KhoMa | null> => (await docKho(db, now)).kho;
/** Hàm che mã trong ghi chú đơn cho các báo cáo: mã đủ là đổi được quà. Không đọc được danh sách mã thì trả null, nơi gọi bỏ trống ghi chú. */
export const hamChe = (db: D1Database): Promise<((s: string) => string) | null> =>
  khoChe(db).then((kho) => (s: string) => cheMa(s, kho), (e: unknown) => { console.error('voucher: không đọc được danh sách mã để che', e); return null; });
