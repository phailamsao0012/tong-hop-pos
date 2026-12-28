// Xoá hẳn một người khỏi Danh bạ Zalo (anh Vũ duyệt plan 14 việc 09/12/2026, việc 6).
// Chỉ người đã Ngừng, chỉ chủ hệ thống, phải gõ đúng tên để xác nhận. Trước khi xoá chép nguyên dòng vào sổ người đã xoá
// (app_settings, giữ lâu dài, không như audit_log chỉ giữ ít ngày) để việc cũ vẫn hiện tên người đó bằng chữ.
// Xoá: dòng danh bạ, mã nối còn hạn, gói báo cáo của người đó; việc chưa xong người đó nhận thì Huỷ kèm lý do.
// Giữ: việc đã xong / đã huỷ, tin nhắn, sổ ghi nhớ (lịch sử).
import { GOI_KEY } from '@/lib/zalo/goi/goi';
import type { Contact } from '@/lib/zalo/zalo-work';

export const REMOVED_KEY = 'zalo_removed_contacts_v1';
export type RemovedContact = { name: string; at: string; by: string; row: Contact };
export type RemovedBook = Record<string, RemovedContact>;
export const REMOVED_REASON = 'Người nhận đã bị xoá khỏi danh bạ Zalo';

/** Tên gõ xác nhận khớp tên trong danh bạ: bỏ khoảng trắng thừa, không phân biệt hoa thường. */
export const sameName = (typed: string, name: string) => typed.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi') === name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

export async function readRemoved(db: D1Database): Promise<RemovedBook> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REMOVED_KEY).first<{ value: string }>();
  try { const v = row ? JSON.parse(row.value) as unknown : {}; return v && typeof v === 'object' && !Array.isArray(v) ? v as RemovedBook : {}; } catch { return {}; }
}
/** Tên người đã xoá theo mã, để việc cũ hiện tên. */
export async function removedNames(db: D1Database): Promise<Record<string, string>> {
  return Object.fromEntries(Object.entries(await readRemoved(db)).map(([id, r]) => [id, r.name]));
}

export type RemoveResult = { id: string; name: string; cancelledTasks: number; hadGoi: boolean; hadPairCode: boolean };

export async function removeContact(db: D1Database, input: { id: string; confirmName: string; by: string }, now = Date.now()): Promise<RemoveResult> {
  const c = await db.prepare('SELECT * FROM zalo_contacts WHERE id=?').bind(input.id).first<Contact>();
  if (!c) throw new Error('Không tìm thấy người này trong danh bạ.');
  if (c.kind === 'boss') throw new Error('Sếp bỏ ở danh sách Người được giao việc, không xoá ở đây.');
  if (c.active) throw new Error('Chỉ xoá hẳn được người đã Ngừng. Bấm Ngừng trước.');
  if (!sameName(input.confirmName, c.name)) throw new Error(`Gõ đúng tên "${c.name}" để xác nhận.`);
  const iso = new Date(now).toISOString();
  // 1. Chép dòng vào sổ người đã xoá trước khi xoá.
  const book = await readRemoved(db);
  book[c.id] = { name: c.name, at: iso, by: input.by, row: c };
  // 2. Mã nối còn hạn của người này.
  const pairRow = await db.prepare("SELECT value FROM app_settings WHERE key='zalo_pair_v1'").first<{ value: string }>();
  let pairValue: string | null = null, hadPairCode = false;
  if (pairRow) {
    try {
      const p = JSON.parse(pairRow.value) as { codes?: Record<string, { contactId: string }> } & Record<string, unknown>;
      for (const [code, v] of Object.entries(p.codes ?? {})) if (v?.contactId === c.id) { delete p.codes![code]; hadPairCode = true; }
      if (hadPairCode) pairValue = JSON.stringify({ ...p, revision: crypto.randomUUID() });
    } catch { /* bản lỗi: để nguyên */ }
  }
  // 3. Gói báo cáo của người này.
  const goiRow = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(GOI_KEY).first<{ value: string }>();
  let goiValue: string | null = null, hadGoi = false;
  if (goiRow) {
    try {
      const g = JSON.parse(goiRow.value) as { people?: Record<string, unknown> } & Record<string, unknown>;
      if (g.people && c.id in g.people) { delete g.people[c.id]; hadGoi = true; goiValue = JSON.stringify(g); }
    } catch { /* bản lỗi: để nguyên */ }
  }
  // 4. Việc chưa xong người này nhận: Huỷ kèm lý do (việc cũ giữ nguyên, tên lấy từ sổ người đã xoá).
  const open = (await db.prepare("SELECT id FROM zalo_tasks WHERE assignee_id=? AND status NOT IN ('xong','huy')").bind(c.id).all<{ id: string }>()).results;
  const set = (key: string, value: string) => db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at').bind(key, value, iso);
  await db.batch([
    set(REMOVED_KEY, JSON.stringify(book)),
    ...(pairValue ? [set('zalo_pair_v1', pairValue)] : []),
    ...(goiValue ? [set(GOI_KEY, goiValue)] : []),
    ...open.flatMap((t) => [
      db.prepare("UPDATE zalo_tasks SET status='huy',reason=?,updated_at=? WHERE id=?").bind(REMOVED_REASON, iso, t.id),
      db.prepare("INSERT INTO zalo_task_events (id,task_id,author_id,kind,body,created_at) VALUES (?,?,?,'status',?,?)").bind(crypto.randomUUID(), t.id, input.by, `Huỷ: ${REMOVED_REASON}`, iso),
    ]),
    // Nhân viên dưới leader này mất leader (không xoá theo).
    db.prepare('UPDATE zalo_contacts SET leader_id=NULL,updated_at=? WHERE leader_id=?').bind(iso, c.id),
    db.prepare('DELETE FROM zalo_contacts WHERE id=? AND active=0').bind(c.id),
  ]);
  return { id: c.id, name: c.name, cancelledTasks: open.length, hadGoi, hadPairCode };
}
