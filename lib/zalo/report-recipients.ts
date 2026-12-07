// Ai nhận báo cáo nào (anh Vũ 04/12/2026: "chọn người nào nhận được báo cáo nào nhé"). Giao việc → Cài đặt báo cáo → bảng tick.
// Lưu ở app_settings REPORT_RECIPIENTS_KEY = { "<id danh bạ Zalo>": { morning: true, bossTimes: false, ... } }.
// Thiếu người hoặc thiếu ô = mặc định như trước khi có bảng (defaultReceives).
import type { Contact } from '@/lib/zalo/zalo-work';
import type { BossPage } from '@/lib/zalo/boss-report';

export const REPORT_RECIPIENTS_KEY = 'zalo_report_recipients_v1';
export const RECIPIENT_KINDS = ['morning', 'slots', 'bossTimes', 'bossYesterday', 'overdue', 'meeting'] as const;
export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
/** Chọn thêm theo từng người (anh Vũ 07/12/2026 "gửi báo cáo x cho người a, báo cáo y cho người b"). Thiếu trường = như cũ:
 *  bossPages: ảnh nào trong lượt ảnh sếp theo giờ (thiếu = đủ bộ); bossHours: mốc nào trong lịch ảnh sếp, "HH:MM" (thiếu = mọi mốc);
 *  yesterdayPages: ảnh hôm qua nào, Sale / MKT (thiếu = cả hai). Danh sách rỗng = không nhận. */
export type RecipientPicks = { bossPages?: BossPage[]; bossHours?: string[]; yesterdayPages?: BossPage[] };
export type RecipientChoice = Partial<Record<RecipientKind, boolean>> & RecipientPicks;
export type RecipientMap = Record<string, RecipientChoice>;

export const RECIPIENT_LABELS: Record<RecipientKind, string> = {
  morning: 'Báo cáo sáng',
  slots: 'Báo cáo ca',
  bossTimes: 'Ảnh sếp theo giờ',
  bossYesterday: 'Ảnh hôm qua',
  overdue: 'Nhắc việc quá hạn',
  meeting: 'Nhắc họp',
};

/** Các trang ảnh sếp chọn được, theo thứ tự gửi (cùng lib/zalo/boss-report.ts BOSS_PAGES). Vận đơn chỉ có ở lượt 17h. */
export const PICK_PAGES: { page: BossPage; label: string }[] = [
  { page: 'tong', label: 'Tổng' }, { page: 'sale', label: 'Sale' }, { page: 'cskh', label: 'CSKH' }, { page: 'mkt', label: 'MKT' }, { page: 'vandon', label: 'Vận đơn' },
];
/** Ảnh hôm qua chọn được (cùng BOSS_YESTERDAY_PAGES). */
export const PICK_YESTERDAY_PAGES: BossPage[] = ['sale', 'mkt'];
const PAGE_IDS = PICK_PAGES.map((p) => p.page);
const HOUR_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const PICK_FIELDS = ['bossPages', 'bossHours', 'yesterdayPages'] as const;
const pickOk = (k: (typeof PICK_FIELDS)[number], v: string) => k === 'bossHours' ? HOUR_RE.test(v) : k === 'yesterdayPages' ? PICK_YESTERDAY_PAGES.includes(v as BossPage) : PAGE_IDS.includes(v as BossPage);
/** Sắp đúng thứ tự (trang theo thứ tự gửi, giờ tăng dần), bỏ trùng. */
const pickSort = (k: (typeof PICK_FIELDS)[number], list: string[]) => [...new Set(list)].sort((a, b) => k === 'bossHours' ? a.localeCompare(b) : PAGE_IDS.indexOf(a as BossPage) - PAGE_IDS.indexOf(b as BossPage));

/** Trang ảnh sếp người này nhận ở mốc time ("HH:MM"); rỗng = không nhận gì ở mốc đó. */
export function bossPagesAt(map: RecipientMap, c: Pick<Contact, 'id' | 'kind'>, time: string, director = false): BossPage[] {
  if (!receives(map, c, 'bossTimes', director)) return [];
  const row = map[c.id];
  if (row?.bossHours && !row.bossHours.includes(time)) return [];
  return row?.bossPages ?? [...PAGE_IDS];
}
/** Ảnh hôm qua người này nhận; rỗng = không nhận. */
export function yesterdayPagesOf(map: RecipientMap, c: Pick<Contact, 'id' | 'kind'>, director = false): BossPage[] {
  if (!receives(map, c, 'bossYesterday', director)) return [];
  return map[c.id]?.yesterdayPages ?? [...PICK_YESTERDAY_PAGES];
}

const hourText = (t: string) => `${Number(t.slice(0, 2))}h${t.endsWith(':00') ? '' : t.slice(3, 5)}`;
/** Dòng tóm tắt dưới mỗi người: "Nhận: Sale, CSKH lúc 10h, 17h · Hôm qua (9h30): Sale". times: các mốc trong lịch ảnh sếp. */
export function picksSummary(map: RecipientMap, c: Pick<Contact, 'id' | 'kind'>, times: readonly string[], yesterdayTime: string | null, director = false): string {
  const label = (p: BossPage) => PICK_PAGES.find((x) => x.page === p)?.label ?? p;
  const hours = times.filter((t) => bossPagesAt(map, c, t, director).length);
  const pages = hours.length ? bossPagesAt(map, c, hours[0], director) : [];
  const parts: string[] = [];
  if (hours.length && pages.length) {
    const ship = pages.includes('vandon') ? (hours.includes('17:00') ? ' (Vận đơn chỉ lúc 17h)' : ' (Vận đơn chỉ gửi lúc 17h, chưa chọn 17h)') : '';
    parts.push(`${pages.map(label).join(', ')} lúc ${hours.map(hourText).join(', ')}${ship}`);
  }
  const y = yesterdayTime ? yesterdayPagesOf(map, c, director) : [];
  if (y.length) parts.push(`hôm qua (${hourText(yesterdayTime!)}): ${y.map(label).join(', ')}`);
  return parts.length ? `Nhận ảnh: ${parts.join(' · ')}` : 'Không nhận ảnh sếp';
}

/** Mặc định như trước 04/12/2026. director: sếp có tài khoản vai trò Giám đốc (trước đây chỉ họ nhận báo cáo sáng / ca từng team). */
export function defaultReceives(c: Pick<Contact, 'kind'>, kind: RecipientKind, director = false) {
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
    for (const k of PICK_FIELDS) {
      const list = (choice as Record<string, unknown>)[k];
      if (Array.isArray(list)) row[k] = pickSort(k, list.filter((x): x is string => typeof x === 'string' && pickOk(k, x))) as never;
    }
    if (Object.keys(row).length) out[id] = row;
  }
  return out;
}

/** Kiểm dữ liệu gửi lên khi lưu: id phải có trong danh bạ Zalo, ô phải là true/false, không nhận loại lạ.
 *  bossTimes: các mốc đang có trong lịch ảnh sếp; giờ chọn phải nằm trong đó (không thêm mốc mới). */
export function validateRecipients(raw: unknown, contactIds: Set<string>, bossTimes?: readonly string[]): RecipientMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Dữ liệu người nhận không hợp lệ.');
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 500) throw new Error('Quá nhiều người nhận.');
  const out: RecipientMap = {};
  for (const [id, choice] of entries) {
    if (!contactIds.has(id)) throw new Error('Có người nhận không còn trong danh bạ Zalo, tải lại trang rồi lưu lại.');
    if (!choice || typeof choice !== 'object' || Array.isArray(choice)) throw new Error('Dữ liệu người nhận không hợp lệ.');
    const row: RecipientChoice = {};
    for (const [k, b] of Object.entries(choice as Record<string, unknown>)) {
      if ((PICK_FIELDS as readonly string[]).includes(k)) {
        const f = k as (typeof PICK_FIELDS)[number];
        if (!Array.isArray(b) || b.length > 12 || !b.every((x) => typeof x === 'string' && pickOk(f, x))) throw new Error('Dữ liệu người nhận không hợp lệ.');
        if (f === 'bossHours' && bossTimes && !(b as string[]).every((x) => bossTimes.includes(x))) throw new Error('Có giờ không còn trong lịch ảnh sếp, tải lại trang rồi lưu lại.');
        row[f] = pickSort(f, b as string[]) as never;
        continue;
      }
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
