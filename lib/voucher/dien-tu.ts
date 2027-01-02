// Voucher điện tử CSKH gửi khách qua Zalo (docs/plans/2027-01-02-voucher-dien-tu). Mã nằm chung `voucher_bo` và `voucher_ma` với voucher giấy, nên đọc ghi chú đơn,
// dùng, gỡ và lịch sử chạy đúng một luật. Ba bảng ở đây giữ phần riêng: mã cấp cho khách nào, ngày bắt đầu và mức giảm của loại, hình nền hai mặt.
// Web tự tạo bảng ở lần ghi đầu tiên. Chưa có bảng = chưa có voucher điện tử, mọi thứ của voucher giấy y nguyên.
import { lechMot } from '@/lib/voucher/nhan-ma';
import { docMuc, type MucGiam } from '@/lib/voucher/muc-giam';
import type { PhatDt } from '@/lib/voucher/trang-thai';

/** Công tắc riêng: {"on":false} = không tạo mới, mã đã gửi vẫn kiểm và dùng được. Không có dòng này = bật. */
export const KHOA_DIEN_TU = 'voucher_dien_tu_v1';
export const BANG_DIEN_TU = [
  // `lan` tăng khi mã trước của khách đã huỷ: hai người cùng tạo cho một khách thì chỉ một mã được ghi.
  "CREATE TABLE IF NOT EXISTS voucher_dien_tu (ma TEXT PRIMARY KEY, bo INTEGER NOT NULL, pos TEXT NOT NULL, sdt TEXT NOT NULL, ten TEXT NOT NULL DEFAULT '', lan INTEGER NOT NULL DEFAULT 1, boi TEXT, boi_id TEXT, luc TEXT NOT NULL) WITHOUT ROWID",
  'CREATE UNIQUE INDEX IF NOT EXISTS voucher_dien_tu_khach ON voucher_dien_tu (bo, sdt, lan)',
  "CREATE TABLE IF NOT EXISTS voucher_dt_bo (bo INTEGER PRIMARY KEY, tu TEXT NOT NULL, muc TEXT NOT NULL DEFAULT '[]', qua TEXT NOT NULL DEFAULT '')",
  'CREATE TABLE IF NOT EXISTS voucher_dt_form (bo INTEGER NOT NULL, mat TEXT NOT NULL, loai TEXT NOT NULL, anh TEXT NOT NULL, luc TEXT NOT NULL, PRIMARY KEY (bo, mat)) WITHOUT ROWID',
];
export const taoBangDt = (db: D1Database) => db.batch(BANG_DIEN_TU.map((s) => db.prepare(s)));

/** Phần riêng của một loại voucher điện tử. `tu` = ngày bắt đầu (YYYY-MM-DD); `qua` = quà tặng, khi không giảm tiền. */
export type LoaiDt = { bo: number; tu: string; muc: MucGiam[]; qua: string };
export type KhoDt = { loai: Map<number, LoaiDt>; phat: Map<string, PhatDt> };
const coBang = async (db: D1Database) => Number((await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('voucher_dien_tu','voucher_dt_bo','voucher_dt_form')").first<{ n: number }>())?.n) === 3;
const muc = (s: string) => { try { return docMuc(JSON.parse(s)) ?? []; } catch { return []; } };
export async function docDt(db: D1Database): Promise<KhoDt> {
  if (!(await coBang(db))) return { loai: new Map(), phat: new Map() };
  const [l, p] = await Promise.all([db.prepare('SELECT bo,tu,muc,qua FROM voucher_dt_bo').all<{ bo: number; tu: string; muc: string; qua: string }>(),
    db.prepare('SELECT ma,bo,pos,sdt,ten,lan,boi,boi_id,luc FROM voucher_dien_tu').all<{ ma: string; bo: number; pos: string; sdt: string; ten: string; lan: number; boi: string | null; boi_id: string | null; luc: string }>()]);
  return { loai: new Map(l.results.map((x) => [x.bo, { bo: x.bo, tu: x.tu, muc: muc(x.muc), qua: x.qua }])),
    phat: new Map(p.results.map((x) => [x.ma, { ma: x.ma, bo: x.bo, pos: x.pos, sdt: x.sdt, ten: x.ten, lan: x.lan, boi: x.boi, boiId: x.boi_id, luc: x.luc }])) };
}
export async function dienTuBat(db: D1Database): Promise<boolean> {
  const v = (await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KHOA_DIEN_TU).first<{ value: string }>())?.value;
  try { return (JSON.parse(v ?? '{}') as { on?: unknown } | null)?.on !== false; } catch { return true; }
}
/** Loại nào đã có đủ hình hai mặt. */
export async function coForm(db: D1Database): Promise<Set<number>> {
  if (!(await coBang(db))) return new Set();
  return new Set((await db.prepare("SELECT bo FROM voucher_dt_form WHERE mat IN ('truoc','sau') GROUP BY bo HAVING COUNT(*)=2").all<{ bo: number }>()).results.map((x) => x.bo));
}

/** Không có 0 O 1 I L và những chữ hay nghe nhầm khi đọc qua điện thoại. */
const CHU = 'ACDEFHJKMNPRTUVWXY3479', DAI = 6;
/** Một mã ngẫu nhiên an toàn, có cả chữ lẫn số, khác mọi mã đã có từ 2 ký tự trở lên để đọc nhầm một ký tự không ra mã của người khác. */
export function maMoi(daCo: ReadonlySet<string>): string {
  for (let lan = 0; lan < 500; lan++) {
    let s = '';
    // Bỏ các byte dư để ký tự nào cũng ra đều như nhau.
    while (s.length < DAI) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (s.length < DAI && b < 256 - (256 % CHU.length)) s += CHU[b % CHU.length];
    if (/\d/.test(s) && /[A-Z]/.test(s) && !daCo.has(s) && ![...daCo].some((m) => lechMot(s, m))) return s;
  }
  throw new Error('Không sinh được mã voucher mới');
}
