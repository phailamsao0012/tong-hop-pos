import { REMOVED_STAFF_SQL } from '@/lib/teams/team';

/**
 * Người đã nghỉ, không đưa vào báo cáo Zalo (anh Vũ duyệt 11/12/2026 "tắt thông báo những người trên").
 * Web nhân sự có lúc vẫn ghi người đã nghỉ là đang làm, và web tổng chép đè team từ web nhân sự mỗi 5 phút, nên danh sách này lưu riêng
 * ở app_settings (bản chép nhân sự không ghi đè). Chỉ chủ hệ thống sửa. Lưu theo mã nhân viên của web nhân sự.
 * Chỉ bỏ người khỏi danh sách theo người (đếm người, "Người có đơn", "Cần kèm (0 đơn)", xếp hạng); tổng tiền của team giữ nguyên.
 */
export const KHONG_BAO_CAO_KEY = 'zalo_khong_bao_cao_v1';
export const KHONG_BAO_CAO_MAX = 500;
const CODE_RE = /^[A-Za-z0-9_-]{1,30}$/;

/** Mã nhân viên viết hoa, bỏ khoảng trắng; mã sai dạng trả null. */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

/** Đọc giá trị đã lưu: mảng mã (hoặc { codes: [...] }). Bỏ mã sai dạng, bỏ trùng, giữ thứ tự. */
export function parseKhongBaoCao(raw: string | null | undefined): string[] {
  let value: unknown = null;
  try { value = raw ? JSON.parse(raw) : null; } catch { value = null; }
  const list = Array.isArray(value) ? value : value && typeof value === 'object' && Array.isArray((value as { codes?: unknown }).codes) ? (value as { codes: unknown[] }).codes : [];
  const out: string[] = [];
  for (const x of list) { const c = cleanCode(x); if (c && !out.includes(c)) out.push(c); }
  return out.slice(0, KHONG_BAO_CAO_MAX);
}

export async function loadKhongBaoCao(db: D1Database): Promise<string[]> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KHONG_BAO_CAO_KEY).first<{ value: string }>().catch(() => null);
  return parseKhongBaoCao(row?.value);
}

async function saveCodes(db: D1Database, codes: string[]) {
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(KHONG_BAO_CAO_KEY, JSON.stringify(codes), new Date().toISOString()).run();
}

/** Thêm một mã. Trả danh sách mới. Mã đã có thì giữ nguyên. */
export async function addKhongBaoCao(db: D1Database, raw: unknown): Promise<{ codes: string[]; added: string | null }> {
  const code = cleanCode(raw);
  if (!code) throw new Error('Mã nhân viên không hợp lệ.');
  const codes = await loadKhongBaoCao(db);
  if (codes.includes(code)) return { codes, added: null };
  if (codes.length >= KHONG_BAO_CAO_MAX) throw new Error(`Danh sách đã đủ ${KHONG_BAO_CAO_MAX} người.`);
  const next = [...codes, code];
  await saveCodes(db, next);
  return { codes: next, added: code };
}

/** Bỏ một mã khỏi danh sách (người đó lại vào báo cáo như thường). */
export async function removeKhongBaoCao(db: D1Database, raw: unknown): Promise<{ codes: string[]; removed: string | null }> {
  const code = cleanCode(raw);
  if (!code) throw new Error('Mã nhân viên không hợp lệ.');
  const codes = await loadKhongBaoCao(db);
  if (!codes.includes(code)) return { codes, removed: null };
  const next = codes.filter((c) => c !== code);
  await saveCodes(db, next);
  return { codes: next, removed: code };
}

/**
 * Mã tài khoản POS không đưa vào danh sách người của báo cáo team:
 * (1) tài khoản mà mọi dòng Pancake đều đã khoá / không còn trên POS (cùng luật REMOVED_STAFF_SQL ở bảng theo người);
 * (2) tài khoản của người có mã trong danh sách "Không báo cáo" (qua hr_pos_team và tài khoản chính bên web nhân sự).
 */
export async function hiddenReportIds(db: D1Database): Promise<Set<string>> {
  const codes = await loadKhongBaoCao(db);
  const removed = (await db.prepare(REMOVED_STAFF_SQL).all<{ user_id: string }>().catch(() => ({ results: [] as { user_id: string }[] }))).results;
  const ids = new Set(removed.map((r) => String(r.user_id)));
  if (codes.length) {
    const listed = (await db.prepare(`SELECT t.pos_user_id AS user_id FROM hr_pos_team t JOIN hr_employees e ON e.id=t.employee_id WHERE UPPER(e.code) IN (SELECT value FROM json_each(?))
      UNION SELECT e.main_user_id AS user_id FROM hr_employees e WHERE NULLIF(e.main_user_id,'') IS NOT NULL AND UPPER(e.code) IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(codes), JSON.stringify(codes)).all<{ user_id: string }>().catch(() => ({ results: [] as { user_id: string }[] }))).results;
    for (const r of listed) if (r.user_id) ids.add(String(r.user_id));
  }
  return ids;
}

/** Bỏ người ẩn khỏi danh sách theo người (mảng hoặc bảng theo mã tài khoản). Tổng của team không đọc từ đây nên không đổi. */
export function dropHidden<T>(people: Record<string, T>, hidden: Set<string>): Record<string, T> {
  return Object.fromEntries(Object.entries(people).filter(([id]) => !hidden.has(id)));
}

export type KhongBaoCaoRow = { code: string; name: string; note: string };
export type GoiYRow = { code: string; name: string; accounts: number };

/** Danh sách đang lưu kèm tên (theo bản sao web nhân sự) và gợi ý: người còn "đang làm" bên web nhân sự nhưng mọi tài khoản Pancake đã khoá. */
export async function khongBaoCaoView(db: D1Database): Promise<{ list: KhongBaoCaoRow[]; suggest: GoiYRow[] }> {
  const codes = await loadKhongBaoCao(db);
  const emp = codes.length
    ? (await db.prepare(`SELECT UPPER(code) AS code, full_name AS name, status FROM hr_employees WHERE UPPER(code) IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(codes)).all<{ code: string; name: string; status: string }>().catch(() => ({ results: [] as { code: string; name: string; status: string }[] }))).results
    : [];
  const byCode = new Map(emp.map((e) => [e.code, e]));
  const list = codes.map((code) => {
    const e = byCode.get(code);
    return { code, name: e?.name ?? '', note: !e ? 'Không thấy mã này bên web nhân sự' : e.status === 'da_nghi' ? 'Web nhân sự đã ghi nghỉ' : 'Web nhân sự vẫn ghi đang làm' };
  });
  const suggest = (await db.prepare(`SELECT UPPER(e.code) AS code, e.full_name AS name, COUNT(DISTINCT t.pos_user_id) AS accounts
      FROM hr_employees e JOIN hr_pos_team t ON t.employee_id=e.id
      WHERE e.status<>'da_nghi' AND t.pos_user_id IN (SELECT user_id FROM (${REMOVED_STAFF_SQL}))
        AND e.id NOT IN (SELECT t2.employee_id FROM hr_pos_team t2 WHERE t2.pos_user_id NOT IN (SELECT user_id FROM (${REMOVED_STAFF_SQL})) AND t2.pos_user_id IN (SELECT user_id FROM pos_users))
      GROUP BY e.id ORDER BY e.full_name LIMIT 200`).all<GoiYRow>().catch(() => ({ results: [] as GoiYRow[] }))).results
    .filter((r) => !codes.includes(r.code)).map((r) => ({ code: r.code, name: r.name, accounts: Number(r.accounts) }));
  return { list, suggest };
}
