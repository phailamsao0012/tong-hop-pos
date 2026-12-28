// Kho của trang Cảnh báo (28/12/2026): cấu hình, lịch sử, bản để hoàn tác nằm chung một dòng app_settings, mỗi lần lưu tăng `ban` để hai tab không ghi đè nhau.
import { CANH_BAO_KEY, kiemCauHinh, macDinhCb, type CauHinhCb, type DongSu, type NguoiNhan } from '@/lib/canh-bao/luat';
import { parseRole } from '@/lib/auth/access';
import { docPhamVi } from '@/lib/auth/pham-vi';
import { NGUONG_MAC_DINH, datNguong, nguongNay } from '@/lib/shared/close-rate';

export type KhoCb = { ban: number; cauHinh: CauHinhCb; lichSu: DongSu[]; lui: CauHinhCb[] };
const GIU_LICH_SU = 50, GIU_LUI = 20;
const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Chưa đặt: mặc định. Dòng hỏng: mặc định (mọi cảnh báo tắt), không gửi gì theo cấu hình đọc sai. */
export function docKho(value: string | null | undefined): KhoCb {
  let v: unknown = null;
  try { v = JSON.parse(value ?? 'null'); } catch { console.error('canh bao: cấu hình hỏng, dùng mặc định'); }
  const cauHinh = laObj(v) ? kiemCauHinh(v.cauHinh) : null;
  const ban = laObj(v) && Number.isInteger(v.ban) ? Number(v.ban) : 0;
  if (!laObj(v) || !cauHinh) return { ban, cauHinh: macDinhCb(), lichSu: [], lui: [] };
  const lichSu = (Array.isArray(v.lichSu) ? v.lichSu : []).filter((x): x is DongSu => laObj(x) && [x.luc, x.boi, x.chu].every((c) => typeof c === 'string'));
  return { ban, cauHinh, lichSu, lui: (Array.isArray(v.lui) ? v.lui : []).map(kiemCauHinh).filter((x): x is CauHinhCb => !!x) };
}
const docDong = (db: D1Database, key: string) => db.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
export const docCanhBao = async (db: D1Database): Promise<KhoCb> => docKho((await docDong(db, CANH_BAO_KEY))?.value);

/** Ghi khi `ban` trong kho vẫn là bản đã đọc; người khác vừa lưu thì trả null. */
async function ghi(db: D1Database, cu: KhoCb, moi: KhoCb): Promise<KhoCb | null> {
  const luc = new Date().toISOString(), chu = JSON.stringify(moi);
  const r = await db.prepare(`INSERT INTO app_settings(key,value,updated_at) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
    WHERE CASE WHEN json_valid(app_settings.value) THEN COALESCE(json_extract(app_settings.value,'$.ban'),0) ELSE 0 END=?4`).bind(CANH_BAO_KEY, chu, luc, cu.ban).run();
  if (!r.meta.changes) return null;
  apNguong(moi.cauHinh);
  return moi;
}
export const luuCanhBao = (db: D1Database, cu: KhoCb, cauHinh: CauHinhCb, chu: string, boi: string, luc: string) =>
  ghi(db, cu, { ban: cu.ban + 1, cauHinh, lichSu: [{ luc, boi, chu }, ...cu.lichSu].slice(0, GIU_LICH_SU), lui: [cu.cauHinh, ...cu.lui].slice(0, GIU_LUI) });
/** Về cấu hình ngay trước lần sửa cuối. null khi không còn gì để lùi hoặc người khác vừa lưu. */
export const luiCanhBao = (db: D1Database, cu: KhoCb, boi: string, luc: string) =>
  cu.lui.length ? ghi(db, cu, { ban: cu.ban + 1, cauHinh: cu.lui[0], lichSu: [{ luc, boi, chu: 'Hoàn tác lần sửa trước' }, ...cu.lichSu].slice(0, GIU_LICH_SU), lui: cu.lui.slice(1) }) : Promise.resolve(null);

// Ngưỡng đỏ chung của cả web nằm trong bộ nhớ tiến trình (lib/shared/close-rate.ts). Đọc lại mỗi phút; lưu ở trang này thì có hiệu lực ngay.
let docLuc = 0, dangDoc: Promise<void> | null = null;
function apNguong(c: CauHinhCb) { datNguong(c.nguong); docLuc = Date.now(); }
export async function napNguong(db: D1Database): Promise<void> {
  if (Date.now() - docLuc < 60_000) return;
  // Đọc lỗi thì giữ ngưỡng đang dùng, phút sau đọc lại.
  dangDoc ??= docCanhBao(db).then((k) => apNguong(k.cauHinh), (e) => { docLuc = Date.now() - 50_000; console.error('canh bao: đọc ngưỡng lỗi', e instanceof Error ? e.message : e); }).finally(() => { dangDoc = null; });
  await dangDoc;
}
/** Phần thêm vào khoá bản lưu báo cáo: rỗng khi ngưỡng là mặc định, để đổi ngưỡng không trả báo cáo tô màu theo ngưỡng cũ. */
export function khoaNguong(): string {
  const n = nguongNay();
  return n.chot === NGUONG_MAC_DINH.chot && n.hoan === NGUONG_MAC_DINH.hoan && n.huy === NGUONG_MAC_DINH.huy ? '' : `|ng${n.chot},${n.hoan},${n.huy}`;
}

/** Tài khoản đang hoạt động có thể nhận tin, kèm phạm vi lấy đúng từ quyền xem: ai không xem được số của một người thì không bao giờ nhận tin về người đó. */
export async function docNguoiNhan(db: D1Database): Promise<NguoiNhan[]> {
  const rows = (await db.prepare("SELECT id,email,name,role,team FROM users WHERE disabled=0 AND COALESCE(status,'')<>'cho_duyet' AND COALESCE(is_demo,0)=0").all<{ id: string; email: string; name: string | null; role: string; team: string | null }>()).results;
  return (await Promise.all(rows.map(async (r): Promise<NguoiNhan | null> => {
    const role = parseRole(r.role), pv = await docPhamVi(db, role, { userId: r.id, email: r.email }, r.team), ten = r.name || r.email;
    if (!pv) return { uid: r.id, ten, vai: 'sep', minh: [], xem: [] };
    if (pv.phamVi.trangThai !== 'ok') return null;
    return { uid: r.id, ten, vai: pv.phamVi.xem === 'team' ? 'leader' : 'nhan_vien', minh: pv.phamVi.nguoi.map((x) => x.id), xem: pv.nguoiXem };
  }))).filter((x): x is NguoiNhan => !!x);
}
