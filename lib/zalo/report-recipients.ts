// Ai nhận báo cáo nào (anh Vũ 04/12/2026: "chọn người nào nhận được báo cáo nào nhé"). Giao việc → Cài đặt báo cáo → bảng tick.
// Lưu ở app_settings REPORT_RECIPIENTS_KEY = { "<id danh bạ Zalo>": { morning: true, bossTimes: false, ... } }.
// Thiếu người hoặc thiếu ô = mặc định như trước khi có bảng (defaultReceives).
import type { Contact } from '@/lib/zalo/zalo-work';

export const REPORT_RECIPIENTS_KEY = 'zalo_report_recipients_v1';
export const RECIPIENT_KINDS = ['morning', 'slots', 'bossTimes', 'bossYesterday', 'overdue', 'meeting'] as const;
export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
export type RecipientChoice = Partial<Record<RecipientKind, boolean>>;
export type RecipientMap = Record<string, RecipientChoice>;

export const RECIPIENT_LABELS: Record<RecipientKind, string> = {
  morning: 'Báo cáo sáng',
  slots: 'Báo cáo ca',
  bossTimes: 'Ảnh sếp theo giờ',
  bossYesterday: 'Ảnh hôm qua',
  overdue: 'Nhắc việc quá hạn',
  meeting: 'Nhắc họp',
};

/** Mặc định như trước 04/12/2026. director: sếp có tài khoản vai trò Giám đốc (trước đây chỉ họ nhận báo cáo sáng / ca từng team). */
export function defaultReceives(c: Pick<Contact, 'kind'>, kind: RecipientKind, director = false) {
  // Người nhận ngoài (10/12/2026): mặc định không nhận gì, chỉ nhận đúng gói chủ hệ thống tick.
  if (c.kind === 'ngoai') return false;
  if (kind === 'bossTimes' || kind === 'bossYesterday') return c.kind === 'boss';
  if (kind === 'morning' || kind === 'slots') return c.kind === 'leader' || (c.kind === 'boss' && director);
  return true;
}

export function receives(map: RecipientMap, c: Pick<Contact, 'id' | 'kind'>, kind: RecipientKind, director = false) {
  const v = map[c.id]?.[kind];
  return typeof v === 'boolean' ? v : defaultReceives(c, kind, director);
}

/** Đọc khoá đã lưu; hỏng hay lạ thì bỏ phần lạ (không làm hỏng lượt gửi). */
export function parseRecipients(raw: unknown): RecipientMap {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return {}; } }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: RecipientMap = {};
  for (const [id, choice] of Object.entries(v as Record<string, unknown>)) {
    if (!choice || typeof choice !== 'object' || Array.isArray(choice)) continue;
    const row: RecipientChoice = {};
    for (const k of RECIPIENT_KINDS) { const b = (choice as Record<string, unknown>)[k]; if (typeof b === 'boolean') row[k] = b; }
    if (Object.keys(row).length) out[id] = row;
  }
  return out;
}

/** Kiểm dữ liệu gửi lên khi lưu: id phải có trong danh bạ Zalo, ô phải là true/false, không nhận loại lạ. */
export function validateRecipients(raw: unknown, contactIds: Set<string>): RecipientMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Dữ liệu người nhận không hợp lệ.');
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 500) throw new Error('Quá nhiều người nhận.');
  const out: RecipientMap = {};
  for (const [id, choice] of entries) {
    if (!contactIds.has(id)) throw new Error('Có người nhận không còn trong danh bạ Zalo, tải lại trang rồi lưu lại.');
    if (!choice || typeof choice !== 'object' || Array.isArray(choice)) throw new Error('Dữ liệu người nhận không hợp lệ.');
    const row: RecipientChoice = {};
    for (const [k, b] of Object.entries(choice as Record<string, unknown>)) {
      if (!(RECIPIENT_KINDS as readonly string[]).includes(k) || typeof b !== 'boolean') throw new Error('Dữ liệu người nhận không hợp lệ.');
      row[k as RecipientKind] = b;
    }
    if (Object.keys(row).length) out[id] = row;
  }
  return out;
}

export async function loadRecipients(db: D1Database): Promise<RecipientMap> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REPORT_RECIPIENTS_KEY).first<{ value: string }>().catch(() => null);
  return parseRecipients(row?.value ?? null);
}

/** Id tài khoản vai trò Giám đốc (đang hoạt động) trong danh sách user_id cho trước. */
export async function directorUserIds(db: D1Database, userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const rows = (await db.prepare(`SELECT id FROM users WHERE disabled=0 AND role='director' AND id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds).all<{ id: string }>()).results;
  return new Set(rows.map((r) => r.id));
}
