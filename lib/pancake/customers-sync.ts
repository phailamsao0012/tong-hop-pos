// Đồng bộ KHÁCH HÀNG Pancake (mục Khách hàng): người được phân công và các ghi chú (mỗi ghi chú = một lần chăm sóc / cuộc gọi).
// - Gần đây: khách có updated_at trong cửa sổ từ lần đồng bộ trước (trừ 30 phút chồng lấn).
// - Lịch sử: duyệt toàn bộ danh sách theo trang, con trỏ lưu ở pos_shops.customer_cursor.
// - Chỉ tạo câu lệnh cho khách có thay đổi (so với bản đã lưu bằng một SELECT mỗi trang): vòng duyệt lại 200k khách
//   trước đây bắn ~430k câu lệnh/giờ vào D1 làm web chậm và tra phiên đăng nhập lỗi (hiện 401).
// - Ngoài ra ghi chú còn được lấy từ trường customer.notes trong mỗi đơn hàng khi đồng bộ đơn (lib/sync.ts).
import { normalizePhone } from '@/lib/reports/customer-stats';
import { listCustomersPage, loadCustomerNotes, PancakeError, type SourceCustomer, type SourceNote } from '@/lib/pancake/pancake';
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { enqueueNotes, loadNotesPending, NOTES_PENDING_LIMIT, removePendingNotes, saveNotesPending, settledMark, type NotesPending } from '@/lib/pancake/notes-pending';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { teamSubqueryFull } from '@/lib/teams/team';

const PAGE_SIZE = 100;
const OVERLAP_MS = 30 * 60000;
export type CustomerCursor = {
  page: number; completed?: boolean; startedAt?: string; completedAt?: string;
  /** Lần đầu duyệt xong toàn bộ (giữ qua các vòng duyệt lại). */ firstCompletedAt?: string;
  /** Tổng số khách Pancake báo (để hiện tiến độ). */ total?: number;
  /** Duyệt theo cửa sổ thời gian cập nhật (giây Unix): mốc cuối cửa sổ hiện tại, độ rộng cửa sổ (ngày), số khách đã duyệt trong vòng này. */
  windowEnd?: number; windowDays?: number; fetched?: number;
  /** Trần lượt gọi mỗi giờ mỗi POS (10/12/2026): giờ VN đang đếm ('YYYY-MM-DDTHH') và số lượt đã gọi trong giờ đó. */
  hourKey?: string; hourCalls?: number;
  /** Dấu trang vừa đọc (mã khách đầu + cuối) để nhận ra Pancake trả lại đúng trang cũ. */
  lastSig?: string;
  /** Lý do dừng vòng sớm (đã đủ số khách / đủ số ngày / Pancake bỏ qua lọc thời gian). */ stopReason?: string;
  /** Số lượt cron liền mà trang đang đứng báo lỗi (không tính 429). */ errorRuns?: number;
};
/** Vòng dừng vì lý do này là chưa đọc hết cửa hàng: không tính là đã nạp xong lần đầu, đêm sau đọc lại từ đầu. */
export const WALK_FILTER_IGNORED = 'Pancake bỏ qua lọc thời gian';
/** Một trang lỗi chừng này lượt cron liền mà Pancake vẫn trả lời lời gọi khác thì bỏ qua trang đó, để một trang hỏng không giữ vòng duyệt hết đêm này sang đêm khác. */
export const CUSTOMER_WALK_ERROR_RUNS = 3;
const statusOf = (error: unknown) => (error instanceof PancakeError ? error.status : undefined);
/** Trần lượt gọi danh sách khách mỗi giờ mỗi POS khi nạp khách cũ (10/12/2026, sau cảnh báo truy cập bất thường của Pancake):
 *  150 lượt × 100 khách = 15 nghìn dòng/giờ (đêm 09/12 có POS đọc 250–330 nghìn dòng/giờ). */
export const CUSTOMER_WALK_CALLS_PER_HOUR = 150;
/** Trang tối đa trong một cửa sổ thời gian (chặn vòng không dừng khi Pancake trả mãi trang đầy). */
export const CUSTOMER_WALK_MAX_PAGES_PER_WINDOW = 60;
/** Vòng đêm, sau lần nạp đầu: chỉ đọc lại khách có sửa trong chừng này ngày (24/12/2026). Đủ rộng hơn 45 ngày của bước dò thiếu, và POS đông nhất vẫn xong trong một đêm. */
export const CUSTOMER_WALK_REPEAT_DAYS = 60;
/** Cửa hàng tới chừng này khách thì đêm nào cũng đọc hết danh sách như trước, không cắt ở 60 ngày (tối đa khoảng 200 lượt gọi). */
export const CUSTOMER_WALK_FULL = 10_000;
export const customerWalkHour = (ms: number) => new Date(ms + 7 * 3600000).toISOString().slice(0, 13);
/** Số khách trong trang có updated_at nằm ngoài cửa sổ đã hỏi (giây Unix, nới 1 giờ hai đầu). */
export function outsideWindow(rows: readonly SourceCustomer[], start: number, end: number) {
  let n = 0;
  for (const c of rows) {
    // Giờ Pancake là giờ UTC mà không có chữ Z: để Date.parse tự đoán thì máy đặt giờ Việt Nam lệch 7 tiếng, khách sửa lúc nửa đêm bị coi là ngoài cửa sổ.
    const t = Date.parse(`${isoOf(c.updated_at) ?? ''}Z`) / 1000;
    if (Number.isFinite(t) && (t < start - 3600 || t > end + 3600)) n++;
  }
  return n;
}
// Mốc dừng duyệt lùi: trước ngày này không còn khách (Pancake POS của công ty dùng từ 2024).
const WALK_STOP_SEC = Math.floor(Date.UTC(2023, 0, 1) / 1000);
const str = (v: unknown) => v === null || v === undefined ? null : String(v as string | number | boolean);
const phoneOf = (c: SourceCustomer) => (Array.isArray(c.phone_numbers) ? c.phone_numbers : []).map((p) => normalizePhone(String(p))).find(Boolean) ?? null;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
/** Số giây hoặc mili giây Unix → mili giây; null khi trống, không phải số hoặc ngoài khoảng ngày hợp lệ. */
const noteMs = (v: unknown) => { const n = Number(v), ms = n > 1e12 ? n : n * 1000; return n && Math.abs(ms) <= 8.64e15 ? ms : null; };
const isoFromMs = (v: unknown) => { const ms = noteMs(v); return ms === null ? null : new Date(ms).toISOString().slice(0, 19); };
const isoOf = (v: unknown) => typeof v === 'number' ? isoFromMs(v) : typeof v === 'string' && v ? v.replace(/Z$/, '').slice(0, 19) : null;

export function parseCustomerCursor(raw: string | null): CustomerCursor | null {
  if (!raw) return null;
  try { const c = JSON.parse(raw) as CustomerCursor; return typeof c.page === 'number' ? c : null; } catch { return null; }
}

/** Câu lệnh upsert ghi chú (dùng chung cho đồng bộ khách và đồng bộ đơn). Ghi chú bị xoá trên Pancake: đánh dấu dòng đã lưu để thôi đếm, chưa lưu thì bỏ qua.
 *  `source`: 'customer' = ghi chú kèm danh sách khách, chỗ duy nhất được bỏ dấu đã xoá khi Pancake trả lại như còn; 'full' = load_customer_notes, 'order' = ghi chú kèm đơn,
 *  hai chỗ này chưa chắc kèm giờ xoá nên chỉ được đánh dấu. Cột source lưu 'full' thành 'customer' như trước.
 *  Một mã ghi chú có thể nằm ở hai khách, một bên đã xoá một bên còn: chỉ khách đang đứng tên dòng (`customerId`) mới đánh dấu được, bên còn thì nhận dòng về mình
 *  lúc bỏ dấu. Không có luật này thì hai bên thay nhau đánh dấu và bỏ dấu, số cuộc gọi lật 0/1 cả ngày. */
export function noteStatements(db: D1Database, posId: string, customerId: string | null, phone: string | null, notes: SourceNote[] | null | undefined, now: string, source: 'customer' | 'full' | 'order') {
  if (!Array.isArray(notes)) return [];
  const list = source === 'customer', saved = source === 'order' ? 'order' : 'customer';
  const out: D1PreparedStatement[] = [];
  for (const n of notes) {
    if (!n?.id) continue;
    if (n.removed_at) { out.push(db.prepare('UPDATE customer_notes SET removed_at=? WHERE id=? AND removed_at IS NULL AND (customer_id IS NULL OR customer_id=COALESCE(?,customer_id))').bind(isoOf(n.removed_at) ?? now.slice(0, 19), String(n.id), customerId)); continue; }
    const createdAt = isoFromMs(n.created_at);
    if (!createdAt) continue;
    out.push(db.prepare(
      `INSERT INTO customer_notes (id,pos_id,customer_id,phone,author_id,author_name,message,order_id,created_at,updated_at,fetched_at,source)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET customer_id=COALESCE(excluded.customer_id,customer_notes.customer_id),phone=COALESCE(excluded.phone,customer_notes.phone),
         author_id=excluded.author_id,author_name=excluded.author_name,message=excluded.message,order_id=excluded.order_id,updated_at=excluded.updated_at,fetched_at=excluded.fetched_at${list ? ',removed_at=NULL' : ''}
       WHERE ${list ? 'customer_notes.removed_at IS NOT NULL OR ' : ''}customer_notes.message<>excluded.message OR COALESCE(customer_notes.updated_at,'')<>COALESCE(excluded.updated_at,'') OR (customer_notes.customer_id IS NULL AND excluded.customer_id IS NOT NULL)`,
    ).bind(String(n.id), posId, customerId, phone, str(n.created_by?.id ?? n.created_by?.uid), str(n.created_by?.fb_name ?? n.created_by?.name), String(n.message ?? '').slice(0, 4000),
      str(n.order_id) || null, createdAt, isoFromMs(n.updated_at), now, saved));
  }
  return out;
}

type StoredRow = Record<string, string | number | null>;

function customerRow(posId: string, c: SourceCustomer, now: string): StoredRow | null {
  const customerId = str(c.id) ?? str(c.customer_id);
  if (!customerId) return null;
  const phones = (Array.isArray(c.phone_numbers) ? c.phone_numbers : []).map((p) => normalizePhone(String(p))).filter(Boolean);
  const tags = (Array.isArray(c.tags) ? c.tags : []).map((t) => (typeof t === 'string' ? t : (t as { name?: string; text?: string })?.name ?? (t as { text?: string })?.text ?? '')).filter(Boolean);
  return {
    id: `${posId}:${customerId}`, pos_id: posId, customer_id: customerId,
    // Mã Pancake dùng cho load_customer_notes và bộ lọc customer_ids (khác trường id; gọi thử 03/12/2026).
    source_customer_id: str(c.customer_id),
    name: String(c.name ?? '').slice(0, 200), phone: phones[0] ?? null, phones_json: JSON.stringify(phones),
    assigned_user_id: str(c.assigned_user_id), level: str(c.level ?? c.level_id),
    order_count: num(c.order_count) ?? 0, succeed_order_count: num(c.succeed_order_count) ?? 0, purchased_amount: num(c.purchased_amount) ?? 0,
    last_order_at: isoOf(c.last_order_at), inserted_at: isoOf(c.inserted_at), updated_at: isoOf(c.updated_at), tags_json: JSON.stringify(tags),
    // Không tính ghi chú đã xoá, giống noteSummary: hai nơi khác nhau thì khách có ghi chú mới nhất bị xoá sẽ bị hỏi lại mãi (25/12/2026).
    note_count: noteSummary(c).count,
    last_note_at: noteSummary(c).last,
    fetched_at: now,
  };
}

function customerChanges(row: StoredRow, stored: StoredRow) {
  return Object.keys(row).filter((c) => !['id', 'pos_id', 'customer_id', 'fetched_at'].includes(c)
    && (c === 'inserted_at' ? stored[c] ?? row[c] : row[c]) !== stored[c]);
}

export function customerStatements(db: D1Database, posId: string, c: SourceCustomer, now: string, stored?: StoredRow, pending?: Map<string, StoredRow>) {
  const row = customerRow(posId, c, now);
  if (!row) return [];
  const statements: D1PreparedStatement[] = [];
  if (stored) {
    row.inserted_at = stored.inserted_at ?? row.inserted_at;
    const changed = customerChanges(row, stored);
    if (pending && !changed.length) return [];
    if (changed.length) {
      changed.push('fetched_at');
      statements.push(db.prepare(`UPDATE pos_customers SET ${changed.map((c) => `${c}=?`).join(',')} WHERE id=?`).bind(...changed.map((c) => row[c]), row.id));
    }
  } else {
    const cols = Object.keys(row);
    // Một khách mới có thể xuất hiện lại ở trang khác trước khi batch được ghi.
    const values = cols.filter((c) => !['id', 'pos_id', 'customer_id'].includes(c));
    const incoming = (c: string) => c === 'inserted_at' ? 'COALESCE(pos_customers.inserted_at,excluded.inserted_at)' : `excluded.${c}`;
    statements.push(db.prepare(`INSERT INTO pos_customers (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
      ON CONFLICT(id) DO UPDATE SET ${values.map((c) => `${c}=${incoming(c)}`).join(',')}
      WHERE ${values.filter((c) => c !== 'fetched_at').map((c) => `pos_customers.${c} IS NOT ${incoming(c)}`).join(' OR ')}`).bind(...Object.values(row)));
  }
  if (pending) pending.set(String(row.id), statements.length ? row : stored ?? row);
  statements.push(...noteStatements(db, posId, String(row.customer_id), row.phone as string | null, c.notes, now, 'customer'));
  return statements;
}

/** Read unseen IDs once; allRows lets callers compare duplicates sequentially as pending writes advance. */
export async function changedCustomers(db: D1Database, posId: string, rows: SourceCustomer[], stored = new Map<string, StoredRow>(), allRows = false) {
  const ids = [...new Set(rows.map((c) => str(c.id) ?? str(c.customer_id)).filter((x): x is string => !!x))].filter((id) => !stored.has(`${posId}:${id}`));
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const r = await db.prepare(`SELECT * FROM pos_customers WHERE id IN (${chunk.map(() => '?').join(',')})`)
      .bind(...chunk.map((id) => `${posId}:${id}`)).all<StoredRow>();
    for (const row of r.results) stored.set(String(row.id), row);
  }
  if (allRows) return rows;
  return rows.filter((c) => {
    const row = customerRow(posId, c, '');
    if (!row) return false;
    const prev = stored.get(String(row.id));
    return !prev || customerChanges(row, prev).length > 0;
  });
}

// Cột source_customer_id (drizzle/0055): máy PC không tự chạy migration nên thêm cột lúc chạy, một lần mỗi DB.
const sourceIdReady = new WeakSet<object>();
export async function ensureSourceCustomerId(db: D1Database) {
  if (sourceIdReady.has(db)) return;
  try { await db.prepare('ALTER TABLE pos_customers ADD COLUMN source_customer_id TEXT').run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  sourceIdReady.add(db);
}

async function write(db: D1Database, statements: D1PreparedStatement[]) {
  let writes = 0;
  for (let i = 0; i < statements.length; i += 60) {
    const results = await db.batch(statements.slice(i, i + 60));
    for (const r of results) writes += Number(r.meta?.rows_written ?? 0);
  }
  return writes;
}

const noteSummary = (c: SourceCustomer) => {
  const notes = Array.isArray(c.notes) ? c.notes.filter((n) => !n.removed_at) : [];
  return { count: notes.length, last: notes.map((n) => isoFromMs(n.created_at)).filter((v): v is string => !!v).sort((a, b) => a.localeCompare(b)).at(-1) ?? null };
};

/**
 * Khách vừa thay đổi (kể cả có ghi chú mới) từ lần đồng bộ trước. Với khách mà số ghi chú / ghi chú mới nhất khác
 * bản đã lưu, gọi thêm load_customer_notes để lấy ĐỦ ghi chú (danh sách khách có thể chỉ kèm vài ghi chú gần nhất),
 * tối đa `fullNotesCap` khách mỗi lượt để không kéo dài lượt đồng bộ.
 * Tối đa 3 trang mỗi lượt để không "ăn" hết thời gian của vòng duyệt toàn bộ; phần dư sẽ được vòng duyệt toàn bộ lấy bù.
 */
export async function syncCustomersRecent(db: D1Database, shop: { id: string; shop_id: string | null; customers_synced_at?: string | null }, apiKey: string, maxPages = 3, fullNotesCap = 25, pending?: NotesPending) {
  await ensureSourceCustomerId(db);
  const now = new Date();
  const since = shop.customers_synced_at ? new Date(Date.parse(shop.customers_synced_at) - OVERLAP_MS) : new Date(now.getTime() - 24 * 3600000);
  const statements: D1PreparedStatement[] = [];
  const customers: SourceCustomer[] = [];
  let records = 0;
  const storedPage = new Map<string, StoredRow>();
  for (let page = 1; page <= maxPages; page++) {
    const result = await listCustomersPage(shop.shop_id!, apiKey, { page_size: String(PAGE_SIZE), page_number: String(page), start_time_updated_at: String(Math.floor(since.getTime() / 1000)), end_time_updated_at: String(Math.floor(now.getTime() / 1000) + 60) });
    const rows = result.data ?? [];
    // Chỉ tạo câu lệnh cho khách khác bản đã lưu (tránh bắn hàng trăm câu lệnh không đổi vào D1); vẫn gom đủ rows để so ghi chú bên dưới.
    for (const c of await changedCustomers(db, shop.id, rows, storedPage, true)) statements.push(...customerStatements(db, shop.id, c, now.toISOString(), storedPage.get(`${shop.id}:${str(c.id) ?? str(c.customer_id)}`), storedPage));
    customers.push(...rows);
    records += rows.length;
    if (rows.length < PAGE_SIZE) break;
    if (page === maxPages) console.warn(`customers recent ${shop.id}: quá ${maxPages} trang, phần còn lại chờ vòng duyệt toàn bộ`);
  }
  // Khách có ghi chú thay đổi so với bản đã lưu → lấy đủ ghi chú.
  const idOf = (c: SourceCustomer) => str(c.id) ?? str(c.customer_id);
  const ids = customers.map(idOf).filter((id): id is string => !!id);
  const stored = new Map<string, { note_count: number; last_note_at: string | null }>();
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    const rows = await db.prepare(`SELECT customer_id, note_count, last_note_at FROM pos_customers WHERE pos_id=? AND customer_id IN (${chunk.map(() => '?').join(',')})`)
      .bind(shop.id, ...chunk).all<{ customer_id: string; note_count: number; last_note_at: string | null }>();
    for (const r of rows.results) stored.set(r.customer_id, { note_count: Number(r.note_count), last_note_at: r.last_note_at });
  }
  const changed = customers.filter((c) => {
    const id = idOf(c);
    if (!id) return false;
    const s = noteSummary(c), prev = stored.get(id);
    return prev ? prev.note_count !== s.count || prev.last_note_at !== s.last : s.count > 0;
  });
  const queue = pending ?? await loadNotesPending(db);
  const uniqueChanged = [...new Map(changed.map((c) => [idOf(c)!, c])).values()];
  enqueueNotes(queue, shop.id, uniqueChanged.map((c) => idOf(c)!));
  let fullNotes = 0, fullNoteRows = 0;
  const completed: string[] = [];
  for (const c of uniqueChanged.slice(0, fullNotesCap)) {
    const id = idOf(c)!;
    const phone = phoneOf(c);
    try {
      const notes = await loadCustomerNotes(shop.shop_id!, str(c.customer_id) ?? id, apiKey);
      // Danh sách khách vừa báo ghi chú này đã xoá mà ở đây không kèm giờ xoá: bỏ, không thì ghi chú gõ nhầm rồi xoá ngay (web chưa từng lưu) bị ghi vào như còn.
      const gone = new Set(listedNotes(c).filter((n) => n?.id && n.removed_at).map((n) => String(n.id)));
      statements.push(...noteStatements(db, shop.id, id, phone, gone.size ? notes.filter((n) => n?.removed_at || !gone.has(String(n?.id))) : notes, now.toISOString(), 'full'));
      completed.push(id);
      fullNotes++; fullNoteRows += notes.length;
    } catch (error) {
      // Endpoint lỗi (hoặc không có quyền): vẫn còn ghi chú từ danh sách khách; ghi log để đối chiếu, không dừng lượt.
      console.warn(`load_customer_notes ${shop.id}/${id} failed`, error instanceof Error ? error.message : error);
      continue;
    }
  }
  statements.push(db.prepare('UPDATE pos_shops SET customers_synced_at=? WHERE id=?').bind(now.toISOString(), shop.id));
  let writes = await write(db, statements);
  removePendingNotes(queue, shop.id, completed);
  if (!pending) writes += await saveNotesPending(db, queue);
  return { records, writes, fullNotes, fullNoteRows, changedNotes: changed.length };
}

/** Duyệt toàn bộ danh sách khách theo CỬA SỔ THỜI GIAN CẬP NHẬT, lùi dần từ hiện tại về quá khứ.
 *  Mỗi cửa sổ chỉ vài trang nên không có trang "sâu" (offset lớn làm Pancake trả chậm/timeout).
 *  Cửa sổ tự co giãn: ít khách thì nới rộng (tối đa 30 ngày), nhiều khách thì thu hẹp (tối thiểu 1 ngày). */
export async function syncCustomersBackfill(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, cursor: CustomerCursor, maxPages = 5, pending?: NotesPending, callsPerHour = CUSTOMER_WALK_CALLS_PER_HOUR) {
  await ensureSourceCustomerId(db);
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  let windowEnd = cursor.windowEnd ?? Math.floor(Date.now() / 1000) + 60;
  let windowDays = cursor.windowDays ?? 1;
  let page = cursor.windowEnd ? (cursor.page || 1) : 1;
  let fetched = cursor.fetched ?? 0, total = cursor.total, records = 0, completed = false, capped = false;
  let lastSig = cursor.lastSig, stopReason: string | undefined, pageError: unknown, errorRuns = cursor.errorRuns ?? 0;
  // Trần lượt gọi mỗi giờ mỗi POS: sang giờ mới thì đếm lại.
  const hourKey = customerWalkHour(Date.now());
  let hourCalls = cursor.hourKey === hourKey ? cursor.hourCalls ?? 0 : 0;
  const canCall = () => { if (hourCalls >= callsPerHour) { capped = true; return false; } hourCalls++; return true; };
  // Lỗi mạng, 5xx, 429 là pancakeGet đã gọi đủ 3 lượt: hai lượt gọi lại cũng tính vào trần. Lỗi 4xx khác thì chỉ gọi một lượt.
  const countRetries = (error: unknown) => { const s = statusOf(error); if (!s || s === 429 || s >= 500) hourCalls += 2; };
  // Tổng số khách toàn cửa hàng (để hiện tiến độ và biết khi nào đã duyệt hết) lấy bằng một lời gọi không cửa sổ, chỉ khi chưa biết.
  if (!total && canCall()) { try { const t = await listCustomersPage(shop.shop_id!, apiKey, { page_size: '1', page_number: '1' }); if (typeof t.total_entries === 'number') total = t.total_entries; } catch (error) { countRetries(error); } }
  const repeatFloor = cursor.firstCompletedAt && !(total && total <= CUSTOMER_WALK_FULL) ? Date.parse(cursor.startedAt ?? now) / 1000 - CUSTOMER_WALK_REPEAT_DAYS * 86400 : -Infinity;
  const storedPage = new Map<string, StoredRow>();
  const queue = pending ?? await loadNotesPending(db);
  const marks: NoteMarks = { ...noteMarks(Date.now() - NOTES_REMOVED_BACK_DAYS * 86400000), other: otherOf(shop.id, Date.now()) };
  for (let i = 0; i < maxPages && canCall(); i++) {
    const windowStart = windowEnd - windowDays * 86400;
    let result: Awaited<ReturnType<typeof listCustomersPage>>;
    // Trang lỗi: vẫn lưu các trang đã đọc và số lượt đã gọi, lượt cron sau đọc tiếp từ đúng trang này; lỗi được báo sau khi lưu.
    try { result = await listCustomersPage(shop.shop_id!, apiKey, { page_size: String(PAGE_SIZE), page_number: String(page), start_time_updated_at: String(windowStart), end_time_updated_at: String(windowEnd) }); }
    catch (error) {
      pageError = error; countRetries(error);
      // Chỉ bỏ qua trang khi Pancake còn trả lời một lời gọi nhẹ: cả Pancake hay mạng đang hỏng thì giữ nguyên trang, không bỏ nhầm trang tốt.
      if (statusOf(error) !== 429 && ++errorRuns >= CUSTOMER_WALK_ERROR_RUNS && canCall() && await listCustomersPage(shop.shop_id!, apiKey, { page_size: '1', page_number: '1' }, { attempts: 1 }).then(() => true, () => false)) {
        console.warn(`customers backfill ${shop.id}: bỏ qua trang ${page} (lỗi ${errorRuns} lượt liền)`);
        page++; lastSig = undefined; errorRuns = 0;
      }
      break;
    }
    errorRuns = 0;
    const rows = result.data ?? [];
    const sig = rows.length ? `${str(rows[0].id) ?? ''}|${str(rows.at(-1)!.id) ?? ''}|${rows.length}` : '';
    // Pancake trả lại đúng trang vừa đọc (trang sau không tiến): coi như hết cửa sổ, không ghi lại.
    const repeat = page > 1 && !!sig && sig === lastSig;
    // Pancake bỏ qua lọc thời gian (đa số khách ngoài cửa sổ): duyệt tiếp chỉ đọc lại cả cửa hàng nhiều lần, dừng vòng.
    if (rows.length && outsideWindow(rows, windowStart, windowEnd) * 2 > rows.length) { completed = true; stopReason = WALK_FILTER_IGNORED; break; }
    if (!repeat) {
      lastSig = sig;
      const pendingIds: string[] = [];
      for (const c of await changedCustomers(db, shop.id, rows, storedPage, true)) {
        const id = str(c.id) ?? str(c.customer_id);
        if (!id) continue;
        const prev = storedPage.get(`${shop.id}:${id}`), summary = noteSummary(c);
        // So trước khi customerStatements cập nhật cả bản lưu tạm của trang.
        if (prev ? Number(prev.note_count) !== summary.count || prev.last_note_at !== summary.last : summary.count > 0) pendingIds.push(id);
        statements.push(...customerStatements(db, shop.id, c, now, prev, storedPage));
      }
      enqueueNotes(queue, shop.id, pendingIds);
      // Khách không đổi gì thì customerStatements bỏ qua, nên ghi chú cũ bị xoá hoặc được khôi phục phải rà riêng.
      removedIn(rows, marks);
      await restoredIn(db, rows, marks);
      records += rows.length; fetched += rows.length;
    }
    if (repeat || rows.length < PAGE_SIZE || page >= CUSTOMER_WALK_MAX_PAGES_PER_WINDOW) {
      // Hết cửa sổ này → lùi sang cửa sổ trước (không chồng mốc: Pancake tính cả hai đầu), co giãn độ rộng theo mật độ khách.
      if (page === 1 && rows.length < 30) windowDays = Math.min(30, windowDays * 2);
      else if (page >= 5) windowDays = Math.max(1, Math.floor(windowDays / 2));
      windowEnd = windowStart - 1; page = 1; lastSig = undefined;
      if (windowEnd < WALK_STOP_SEC) { completed = true; break; }
      if (windowEnd < repeatFloor) { completed = true; stopReason = `đủ ${CUSTOMER_WALK_REPEAT_DAYS} ngày`; break; }
    } else page++;
    // Đã đọc đủ số khách cửa hàng: dừng vòng, không lùi tiếp về quá khứ.
    if (total && fetched >= total) { completed = true; stopReason = 'đã đủ số khách'; break; }
  }
  const marked = await markStatements(db, shop.id, marks, now);
  statements.push(...marked.statements);
  if (marked.removed || marked.restored) console.log(`customers backfill ${shop.id}: ${marked.removed} ghi chú vừa bị xoá trên Pancake, ${marked.restored} ghi chú được bỏ dấu đã xoá`);
  if (stopReason) console.warn(`customers backfill ${shop.id}: dừng vòng (${stopReason}) ${fetched}/${total ?? '?'}${otherText(marks)}`);
  const next: CustomerCursor = { page, windowEnd, windowDays, fetched, completed, startedAt: cursor.startedAt ?? now, completedAt: completed ? now : undefined, firstCompletedAt: cursor.firstCompletedAt ?? (completed && stopReason !== WALK_FILTER_IGNORED ? now : undefined), total,
    hourKey, hourCalls, ...(lastSig ? { lastSig } : {}), ...(stopReason ? { stopReason } : {}), ...(errorRuns ? { errorRuns } : {}) };
  statements.push(db.prepare('UPDATE pos_shops SET customer_cursor=? WHERE id=?').bind(JSON.stringify(next), shop.id));
  let writes = await write(db, statements);
  marked.forget();
  if (!pending) writes += await saveNotesPending(db, queue);
  if (pageError) throw pageError;
  return { records, writes, cursor: next, completed, capped };
}

export const NOTES_DRAIN_CAP = 40;
/** Khách mà Pancake báo có ghi chú nhưng trả rỗng: vẫn giữ trong hàng chờ, nghỉ 3 giờ mới hỏi lại (hỏi ở mọi lượt cron thì một khách tốn gần 300 lượt gọi mỗi ngày). */
export const NOTES_EMPTY_REST_MS = 3 * 3_600_000;
const rongLuc = new Map<string, number>();
/** Khách vừa dùng hết quỹ thời gian của lượt trước (Pancake treo, hoặc trả 5xx / 429 qua cả ba lần thử). */
const hetQuy = new Set<string>();
const nho = (id: string) => { if (rongLuc.size >= NOTES_PENDING_LIMIT) rongLuc.clear(); rongLuc.set(id, Date.now()); };

type Taken = { id: string; noteCount: number; lastNoteAt: string | null; notes: SourceNote[] };
/** Sau lượt rút (plan 2026-12-26-ghi-chu-thoi-hoi-lai). Khách vừa lấy đủ từ Pancake mà số dòng vẫn ít hơn note_count thì hỏi lại cũng nhận đúng câu trả lời cũ:
 *  ghi chú đứng tên khách hoặc POS khác (customer_notes khoá theo mã ghi chú, Pancake trả cùng ghi chú cho khách có ở hai POS), trùng mã, không có giờ tạo...
 *  Ghi dấu settledMark của khách để lượt dò mỗi sáng (enqueueNotesGaps) thôi xếp lại, tới khi khách có ghi chú mới. Chỉ ghi dấu khi Pancake đã trả tới ghi chú
 *  mới nhất của khách; chưa tới (Pancake trả chậm) thì để hôm sau hỏi lại như trước. Khách đã đủ thì xoá dấu. In một dòng đếm lý do, không in mã khách hay mã ghi chú. */
async function markSettled(db: D1Database, posId: string, pending: NotesPending, taken: Taken[]) {
  const asked = taken.filter((t) => t.noteCount > 0);
  if (!asked.length) return;
  const have = new Map<string, number>();
  for (let i = 0; i < asked.length; i += 90) {
    const chunk = asked.slice(i, i + 90).map((t) => t.id);
    const r = await db.prepare(`SELECT customer_id, COUNT(*) AS n FROM customer_notes INDEXED BY idx_customer_notes_customer
      WHERE pos_id=? AND customer_id IN (${chunk.map(() => '?').join(',')}) AND ${NOTE_LIVE()} GROUP BY customer_id`).bind(posId, ...chunk).all<{ customer_id: string; n: number }>();
    for (const x of r.results) have.set(x.customer_id, Number(x.n));
  }
  const all = (pending.settled ??= {}), marks = (all[posId] ??= {});
  const why = { short: 0, kept: 0, late: 0, otherPos: 0, otherCustomer: 0, removed: 0, dup: 0, noId: 0, noTime: 0, fewer: 0 };
  for (const t of asked) {
    if ((have.get(t.id) ?? 0) >= t.noteCount) { delete marks[t.id]; continue; }
    why.short++;
    const live = t.notes.filter((n) => !!n && typeof n === 'object' && !n.removed_at);
    const ids = live.filter((n) => n.id).map((n) => String(n.id)), uniq = [...new Set(ids)];
    const newest = live.map((n) => isoFromMs(n.created_at)).filter((v): v is string => !!v).sort((a, b) => a.localeCompare(b)).at(-1) ?? null;
    why.noId += live.length - ids.length;
    why.dup += ids.length - uniq.length;
    why.noTime += live.filter((n) => n.id && !isoFromMs(n.created_at)).length;
    why.fewer += Math.max(0, t.noteCount - live.length);
    for (let i = 0; i < uniq.length; i += 90) {
      const chunk = uniq.slice(i, i + 90);
      const r = await db.prepare(`SELECT COALESCE(SUM(pos_id<>?1),0) AS a, COALESCE(SUM(pos_id=?1 AND customer_id IS NOT ?2),0) AS b,
        COALESCE(SUM(pos_id=?1 AND customer_id IS ?2 AND removed_at IS NOT NULL),0) AS c FROM customer_notes WHERE id IN (${chunk.map((_, k) => `?${k + 3}`).join(',')})`)
        .bind(posId, t.id, ...chunk).first<{ a: number; b: number; c: number }>();
      why.otherPos += Number(r?.a ?? 0); why.otherCustomer += Number(r?.b ?? 0); why.removed += Number(r?.c ?? 0);
    }
    if (!t.lastNoteAt || (newest !== null && newest >= t.lastNoteAt)) { marks[t.id] = settledMark(t.noteCount, t.lastNoteAt); why.kept++; }
    else { delete marks[t.id]; why.late++; }
  }
  if (!Object.keys(marks).length) delete all[posId];
  if (why.short) console.log(`notes pending ${posId}: ${why.short} khách hỏi đủ vẫn thiếu, ghi nhớ ${why.kept}, Pancake chưa trả tới ghi chú mới nhất ${why.late}; ghi chú đứng tên POS khác ${why.otherPos}, `
    + `khách khác cùng POS ${why.otherCustomer}, web đang ghi đã xoá ${why.removed}, trùng mã ${why.dup}, không có mã ${why.noId}, không đọc được giờ tạo ${why.noTime}, Pancake trả ít hơn số đã báo ${why.fewer}`);
}

/** Chỉ bỏ mã sau khi đã ghi đủ ghi chú. Khách lấy chưa được (báo lỗi, chưa có mã, trả rỗng) về ĐẦU hàng chờ: mỗi lượt lấy từ cuối, nên khách này không chặn khách khác.
 *  Pancake nhận mã source_customer_id (trường customer_id của khách), không nhận mã id ta lưu ở cột customer_id:
 *  trước 03/12/2026 gọi bằng id nên luôn nhận 0 ghi chú mà vẫn bỏ khách khỏi hàng chờ. */
export async function drainPendingNotes(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, pending: NotesPending, deadline = Infinity, canWrite: (writes: number) => boolean = () => true) {
  const luc = Date.now(), khoa = (id: string) => `${shop.id}/${id}`;
  const ids = (pending.customers[shop.id] ?? []).filter((id) => luc - (rongLuc.get(khoa(id)) ?? -Infinity) >= NOTES_EMPTY_REST_MS).slice(-NOTES_DRAIN_CAP).reverse();
  const veDau = (id: string) => { removePendingNotes(pending, shop.id, [id]); pending.customers[shop.id] = [id, ...(pending.customers[shop.id] ?? [])]; };
  let writes = 0, fetched = 0, consecutiveErrors = 0, empty = 0, noSource = 0;
  const taken: Taken[] = [];
  if (!ids.length || Date.now() >= deadline || !canWrite(writes)) return { writes, fetched, empty, noSource };
  await ensureSourceCustomerId(db);
  const rows = await db.prepare(`SELECT customer_id,phone,source_customer_id,note_count,last_note_at FROM pos_customers WHERE pos_id=? AND customer_id IN (${ids.map(() => '?').join(',')})`)
    .bind(shop.id, ...ids).all<{ customer_id: string; phone: string | null; source_customer_id: string | null; note_count: number | null; last_note_at: string | null }>();
  const byId = new Map(rows.results.map((r) => [r.customer_id, r]));
  for (const id of ids) {
    const row = byId.get(id);
    // Có dòng mà chưa có mã Pancake (khách chưa được vòng duyệt gặp lại kể từ bản này): giữ trong hàng chờ.
    // Không có dòng (hiếm): hỏi bằng chính mã trong hàng chờ như trước.
    if (row && !row.source_customer_id) { noSource++; veDau(id); continue; }
    if (Date.now() >= deadline || !canWrite(writes)) break;
    let notes: SourceNote[];
    try {
      notes = await loadCustomerNotes(shop.shop_id!, row?.source_customer_id ?? id, apiKey, deadline);
    } catch (error) {
      console.warn(`load_customer_notes pending ${shop.id}/${id} failed`, error instanceof Error ? error.message : error);
      // Hết quỹ thời gian của lượt cron thì chưa chắc tại khách: lần đầu để nguyên chỗ, lượt sau hỏi lại ngay; hai lượt liền thì về đầu hàng như khách lỗi.
      const lanHai = hetQuy.delete(khoa(id));
      if (deadline - Date.now() > 50 || lanHai) veDau(id);
      else { if (hetQuy.size >= NOTES_PENDING_LIMIT) hetQuy.clear(); hetQuy.add(khoa(id)); }
      // Pancake nói không có khách này: hỏi lại ở mọi lượt cron cũng vô ích, nghỉ như khách trả rỗng.
      if (statusOf(error) === 404) nho(khoa(id));
      // Quá 3 lỗi liền: dừng POS này; mã lỗi vẫn nằm trong hàng chờ, lượt sau thử khách khác trước.
      if (++consecutiveErrors > 3) break;
      continue;
    }
    consecutiveErrors = 0;
    if (!notes.length && Number(row?.note_count ?? 0) > 0) {
      // Danh sách khách báo có ghi chú mà Pancake trả rỗng: không coi là xong; đưa về đầu hàng chờ, NOTES_EMPTY_REST_MS sau mới hỏi lại.
      empty++;
      nho(khoa(id));
      veDau(id);
      continue;
    }
    // Lỗi ghi D1 phải truyền ra ngoài, không coi là lỗi Pancake rồi tiếp tục ghi.
    writes += await write(db, noteStatements(db, shop.id, id, row?.phone ?? null, notes, new Date().toISOString(), 'full'));
    removePendingNotes(pending, shop.id, [id]);
    rongLuc.delete(khoa(id)); hetQuy.delete(khoa(id));
    fetched++;
    if (row) taken.push({ id, noteCount: Number(row.note_count ?? 0), lastNoteAt: row.last_note_at, notes });
  }
  // Dấu chỉ để bớt lượt hỏi thừa: đếm lại lỗi thì lượt rút vẫn tính là xong, hôm sau các khách này được hỏi lại như trước.
  await markSettled(db, shop.id, pending, taken).catch((error: unknown) => console.warn(`notes pending ${shop.id}: chưa ghi dấu được khách hỏi đủ vẫn thiếu`, error));
  if (empty) console.warn(`notes pending ${shop.id}: ${empty} khách có ghi chú trong danh sách nhưng load_customer_notes trả rỗng`);
  return { writes, fetched, empty, noSource };
}

/** Tiến độ duyệt danh sách khách của từng POS (để báo trên web khi số liệu ghi chú còn thiếu). */
export function customerBackfillProgress(rows: { id: string; customer_cursor: string | null }[]) {
  return rows.map((r) => {
    const c = parseCustomerCursor(r.customer_cursor);
    const done = c ? (c.fetched ?? Math.max(0, (c.page - 1) * PAGE_SIZE)) : 0;
    // initial: chưa từng duyệt xong lần nào → số liệu còn thiếu thật; các vòng duyệt lại sau đó không cần báo.
    return { posId: r.id, completed: !!c?.completed, initial: !c?.firstCompletedAt && !c?.completed, page: c?.page ?? 0, done, total: c?.total ?? null, percent: c?.completed ? 100 : c?.total ? Math.min(99, Math.round(done / c.total * 100)) : null };
  });
}

// Canh khách CSKH (anh Vũ 28/10/2026: "riêng mục cskh, số liệu được cập nhật nhanh nhất, chuẩn nhất"). Khoảng 1/5 ghi chú mới
// không làm đổi updated_at của khách nên lượt "gần đây" không thấy. Ở đây hỏi thẳng Pancake theo customer_ids (100 khách/lời gọi)
// xoay vòng các khách đang giao cho nhân viên CSKH; ghi chú đổi thì vào hàng chờ lấy đủ ngay.
// 03/12/2026: bộ lọc customer_ids chỉ nhận mã source_customer_id (trường customer_id của Pancake), không nhận mã id ta lưu;
// trước đó mọi lô đều nhận 0 khách. Thêm vòng "nóng": khách CSKH có ghi chú / cập nhật trong 2 ngày, đi hết trong vài phút.
export const CSKH_WATCH_KEY = 'cskh_watch_v1';
export const CSKH_WATCH_BATCHES = 5;
export const CSKH_HOT_BATCHES = 5;
export const CSKH_HOT_DAYS = 2;
/** Vị trí xoay vòng mỗi POS: thứ tự nhân viên (u) và rowid khách cuối đã hỏi (r); lapAt = lúc xong vòng gần nhất. */
export type CskhWatchCursor = { u: number; r: number; lapAt?: string; lapStartedAt?: string };
export type CskhWatchState = { cursors: Record<string, CskhWatchCursor>; saved: string };
export type WatchResult = { writes: number; asked: number; checked: number; changed: number; batches: number; empty: number };

export async function loadCskhWatch(db: D1Database): Promise<CskhWatchState> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(CSKH_WATCH_KEY).first<{ value: string }>();
  let cursors: Record<string, CskhWatchCursor> = {};
  try { const v: unknown = row ? JSON.parse(row.value) : {}; if (v && typeof v === 'object' && !Array.isArray(v)) cursors = v as Record<string, CskhWatchCursor>; } catch { /* hỏng thì xoay lại từ đầu */ }
  return { cursors, saved: JSON.stringify(cursors) };
}

export async function saveCskhWatch(db: D1Database, state: CskhWatchState) {
  const value = JSON.stringify(state.cursors);
  if (value === state.saved) return 0;
  const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(CSKH_WATCH_KEY, value, new Date().toISOString()).run();
  state.saved = value;
  return Number(r.meta?.rows_written ?? 0);
}

/** Hỏi Pancake một lô (tối đa 100) theo source_customer_id, ghi khách đổi, đưa khách có ghi chú đổi vào hàng chờ.
 *  Trả null khi Pancake trả 0 khách cho lô có mã (bộ lọc không nhận mã): người gọi dừng lượt, không hỏi tiếp vô ích. */
async function watchBatch(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, rows: { customer_id: string; source_customer_id: string }[], storedPage: Map<string, StoredRow>, pending: NotesPending, now: string, label: string) {
  const ids = rows.map((x) => x.source_customer_id);
  const result = await listCustomersPage(shop.shop_id!, apiKey, { page_size: String(PAGE_SIZE), page_number: '1', customer_ids: ids.join(',') });
  const wanted = new Set(rows.map((x) => x.customer_id));
  const data = result.data ?? [];
  const got = data.filter((c) => wanted.has(str(c.id) ?? '') || ids.includes(str(c.customer_id) ?? ''));
  if (!got.length) {
    console.warn(`${label} ${shop.id}: hỏi ${ids.length} khách, Pancake trả ${data.length} khách đúng mã 0 (bộ lọc customer_ids không khớp)`);
    return null;
  }
  const statements: D1PreparedStatement[] = [], pendingIds: string[] = [];
  for (const c of await changedCustomers(db, shop.id, got, storedPage, true)) {
    const id = str(c.id) ?? str(c.customer_id);
    if (!id) continue;
    const prev = storedPage.get(`${shop.id}:${id}`), summary = noteSummary(c);
    if (prev ? Number(prev.note_count) !== summary.count || prev.last_note_at !== summary.last : summary.count > 0) pendingIds.push(id);
    statements.push(...customerStatements(db, shop.id, c, now, prev, storedPage));
  }
  const writes = await write(db, statements);
  enqueueNotes(pending, shop.id, pendingIds);
  return { writes, got: got.length, changed: pendingIds.length };
}

/** Người giữ khách quá nhiều trang: ban ngày hỏi thêm khách của họ có ghi chú trong chừng này ngày. */
export const HOLDER_WATCH_DAYS = 90;
/** Mọi người giữ khách của một POS dùng chung một trang mỗi lượt. Không ai quá chừng này trang thì cả nhóm được đọc hết trong khoảng một giờ. */
export const HOLDER_WATCH_MIN_PAGES = 12;
/**
 * Ban ngày bước quét theo người (syncNotesByStaff) đã đọc hết khách của từng nhân viên CSKH, nên lượt xoay vòng khách CSKH gần như không tìm
 * thêm được ghi chú nào; còn POS có người ngoài CSKH giữ quá nhiều trang khách thì mỗi lượt chỉ đọc được một trang, một vòng mất vài giờ. Vậy ban
 * ngày các lượt gọi xoay vòng của POS đó đổi sang khách của mọi người giữ khách (24/12/2026): số lượt gọi không đổi. `staffIds` là nhân viên CSKH
 * còn hoạt động của POS (đã được quét theo người). Trả danh sách rỗng là xoay vòng như cũ: ngoài 7h30–18h00, bước quét đang nghỉ vì 429, hoặc
 * danh sách người giữ khách đã quá một ngày không lập lại.
 */
export function holdersToWatch(posId: string, staffIds: readonly string[], state: NotesByStaffData, now = new Date()): string[] {
  if (!notesByStaffOpen(now) || notesDayClosing(now) || notesByStaffPaused(state, now)) return [];
  const h = state.holders[posId];
  if (!Array.isArray(h?.ids) || !(now.getTime() - Date.parse(h.at) < 26 * 3600000)) return [];
  const ids = h.ids.filter((u) => !staffIds.includes(u));
  // Xếp theo mã: danh sách lập lại mỗi giờ theo số khách, đổi chỗ giữa vòng thì con trỏ chỉ sang người khác.
  return ids.some((u) => (state.pages[`${posId}:${u}`] ?? 0) > HOLDER_WATCH_MIN_PAGES) ? ids.sort((a, b) => a.localeCompare(b)) : [];
}

/**
 * Hỏi lại tối đa `maxBatches` × 100 khách đang giao cho nhân viên CSKH (`staffIds`, đã sắp xếp), đi tiếp từ con trỏ.
 * Mỗi lô: một SELECT theo chỉ mục (pos_id, assigned_user_id) (~100 dòng), một lời gọi Pancake, ghi chỉ khách đổi.
 * Khách chưa có source_customer_id (chưa được vòng duyệt gặp lại) bị bỏ qua lượt này.
 * Có `noteSince` (người giữ khách, xem holdersToWatch): chỉ khách có ghi chú từ mốc đó, con trỏ riêng để không làm lệch vòng của CSKH.
 */
export async function syncCskhWatch(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, staffIds: string[], state: CskhWatchState, pending: NotesPending, deadline = Infinity, maxBatches = CSKH_WATCH_BATCHES, noteSince?: string): Promise<WatchResult> {
  await ensureSourceCustomerId(db);
  const now = new Date().toISOString();
  const key = noteSince ? `giu:${shop.id}` : shop.id, label = noteSince ? 'giu khach' : 'cskh watch';
  const sql = `SELECT rowid AS r, customer_id, source_customer_id FROM pos_customers${noteSince ? ' INDEXED BY idx_pos_customers_assigned' : ''} WHERE pos_id=? AND assigned_user_id=? AND rowid>?${noteSince ? ' AND last_note_at>=?' : ''} ORDER BY rowid LIMIT 100`;
  const cur: CskhWatchCursor = state.cursors[key] ? { ...state.cursors[key] } : { u: 0, r: 0 };
  if (cur.u >= staffIds.length) { cur.u = 0; cur.r = 0; }
  const out: WatchResult = { writes: 0, asked: 0, checked: 0, changed: 0, batches: 0, empty: 0 };
  let skips = 0;
  const storedPage = new Map<string, StoredRow>();
  if (!cur.lapStartedAt) cur.lapStartedAt = now;
  while (staffIds.length && out.batches < maxBatches && Date.now() < deadline && skips <= staffIds.length) {
    const all = (await db.prepare(sql).bind(shop.id, staffIds[cur.u], cur.r, ...(noteSince ? [noteSince] : [])).all<{ r: number; customer_id: string; source_customer_id: string | null }>()).results;
    if (!all.length) {
      // Hết khách của người này: sang người tiếp theo; hết danh sách là xong một vòng.
      skips++; cur.u++; cur.r = 0;
      if (cur.u >= staffIds.length) {
        cur.u = 0; cur.lapAt = now; cur.lapStartedAt = now;
        if (noteSince && out.batches) break; // danh sách ngắn: không hỏi lại đúng nhóm này trong cùng một lượt
      }
      continue;
    }
    skips = 0;
    const rows = all.filter((x): x is { r: number; customer_id: string; source_customer_id: string } => !!x.source_customer_id);
    if (rows.length) {
      out.batches++; out.asked += rows.length;
      const r = await watchBatch(db, shop, apiKey, rows, storedPage, pending, now, label);
      if (!r) {
        out.empty++;
        // Lô cuối của một người mà không khách nào còn trên Pancake (đã xoá hoặc gộp): bỏ qua, không thì lượt nào cũng dừng ở đúng lô này.
        if (all.length < 100) cur.r = all[all.length - 1].r;
        break;
      }
      out.writes += r.writes; out.checked += r.got; out.changed += r.changed;
    }
    cur.r = all[all.length - 1].r;
  }
  state.cursors[key] = cur;
  return out;
}

/** Khách CSKH "nóng" (ghi chú hoặc cập nhật trong CSKH_HOT_DAYS ngày) theo rowid sau `after`. */
export const CSKH_HOT_SQL = `SELECT rowid AS r, customer_id, source_customer_id FROM pos_customers
  WHERE pos_id=? AND assigned_user_id IN (SELECT value FROM json_each(?)) AND (last_note_at>=? OR updated_at>=?)
    AND source_customer_id IS NOT NULL AND rowid>? ORDER BY rowid LIMIT 100`;

/** Vòng nóng: hỏi lại khách CSKH vừa có hoạt động, xoay vòng liên tục (vài nghìn khách → vài phút một vòng). */
export async function syncCskhHotWatch(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, staffIds: string[], state: CskhWatchState, pending: NotesPending, now = new Date(), deadline = Infinity, maxBatches = CSKH_HOT_BATCHES): Promise<WatchResult> {
  const out: WatchResult = { writes: 0, asked: 0, checked: 0, changed: 0, batches: 0, empty: 0 };
  if (!staffIds.length) return out;
  await ensureSourceCustomerId(db);
  const key = `hot:${shop.id}`;
  const cur: CskhWatchCursor = state.cursors[key] ? { ...state.cursors[key] } : { u: 0, r: 0 };
  const since = new Date(now.getTime() - CSKH_HOT_DAYS * 86400000).toISOString().slice(0, 19);
  const staff = JSON.stringify(staffIds);
  const storedPage = new Map<string, StoredRow>();
  if (!cur.lapStartedAt) cur.lapStartedAt = now.toISOString();
  while (out.batches < maxBatches && Date.now() < deadline) {
    const rows = (await db.prepare(CSKH_HOT_SQL).bind(shop.id, staff, since, since, cur.r).all<{ r: number; customer_id: string; source_customer_id: string }>()).results;
    if (!rows.length) {
      if (cur.r === 0) break;
      cur.r = 0; cur.lapAt = now.toISOString(); cur.lapStartedAt = now.toISOString();
      continue;
    }
    out.batches++; out.asked += rows.length;
    const r = await watchBatch(db, shop, apiKey, rows, storedPage, pending, now.toISOString(), 'cskh hot');
    if (!r) { out.empty++; break; }
    out.writes += r.writes; out.checked += r.got; out.changed += r.changed;
    cur.r = rows[rows.length - 1].r;
    if (rows.length < 100) { cur.r = 0; cur.lapAt = now.toISOString(); cur.lapStartedAt = now.toISOString(); break; }
  }
  state.cursors[key] = cur;
  return out;
}

// Khách CSKH vừa ghi chú nhưng KHÔNG giao cho nhân viên CSKH (khách của Sale, khách chưa giao ai): lượt canh ở trên không hỏi tới
// (anh Vũ 31/10/2026: cuộc gọi "mấy người ở cuối" thiếu so với thật).
// Mỗi 30 phút lập danh sách khách được CSKH ghi chú trong 3 ngày gần nhất, rồi hỏi lại Pancake theo customer_ids, 100 khách một lần.
export const NOTED_WATCH_DAYS = 3;
export const NOTED_WATCH_EVERY_MS = 30 * 60000;
export type NotedWatchCursor = { at: string; after: string };

/** Mã khách cần hỏi lại (kèm mã Pancake source_customer_id), theo thứ tự customer_id sau `after` (con trỏ xoay vòng). */
export const NOTED_WATCH_SQL = `SELECT DISTINCT n.customer_id, c2.source_customer_id FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  LEFT JOIN pos_customers c2 INDEXED BY idx_pos_customers_customer ON c2.pos_id=n.pos_id AND c2.customer_id=n.customer_id
  WHERE n.pos_id=? AND n.created_at>=? AND n.customer_id IS NOT NULL AND n.customer_id>?
    AND n.author_id IN (SELECT value FROM json_each(?))
    AND NOT EXISTS (SELECT 1 FROM pos_customers c INDEXED BY idx_pos_customers_customer WHERE c.pos_id=n.pos_id AND c.customer_id=n.customer_id
      AND c.assigned_user_id IN (SELECT value FROM json_each(?)))
  ORDER BY n.customer_id LIMIT ?`;

/** Vòng mới khi đã quá 30 phút từ vòng trước; vòng đang chạy thì đi tiếp từ con trỏ. null = chưa tới lượt. */
export function notedWatchStart(cur: NotedWatchCursor | undefined, now: Date): NotedWatchCursor | null {
  if (cur && cur.after) return cur;
  if (cur && now.getTime() - Date.parse(cur.at) < NOTED_WATCH_EVERY_MS) return null;
  return { at: now.toISOString(), after: '' };
}

export async function syncCskhNotedWatch(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, staffIds: string[], state: CskhWatchState, pending: NotesPending, now = new Date(), deadline = Infinity, maxBatches = CSKH_WATCH_BATCHES): Promise<WatchResult> {
  const key = `noted:${shop.id}`;
  const saved = state.cursors[key] as unknown as NotedWatchCursor | undefined;
  const cur = notedWatchStart(saved, now);
  const out: WatchResult = { writes: 0, asked: 0, checked: 0, changed: 0, batches: 0, empty: 0 };
  if (!cur || !staffIds.length) return out;
  await ensureSourceCustomerId(db);
  const since = new Date(now.getTime() - NOTED_WATCH_DAYS * 86400000).toISOString();
  const staff = JSON.stringify(staffIds);
  const storedPage = new Map<string, StoredRow>();
  while (out.batches < maxBatches && Date.now() < deadline) {
    const all = (await db.prepare(NOTED_WATCH_SQL).bind(shop.id, since, cur.after, staff, staff, 100).all<{ customer_id: string; source_customer_id: string | null }>()).results;
    if (!all.length) { cur.after = ''; break; }
    const rows = all.filter((x): x is { customer_id: string; source_customer_id: string } => !!x.source_customer_id);
    if (rows.length) {
      out.batches++; out.asked += rows.length;
      const r = await watchBatch(db, shop, apiKey, rows, storedPage, pending, now.toISOString(), 'cskh noted');
      if (!r) { out.empty++; break; }
      out.writes += r.writes; out.checked += r.got; out.changed += r.changed;
    }
    cur.after = all[all.length - 1].customer_id;
    if (all.length < 100) { cur.after = ''; break; }
  }
  state.cursors[key] = cur as unknown as CskhWatchCursor;
  return out;
}

// Ghi chú trong ngày theo từng nhân viên CSKH (plan 2026-12-17-ghi-chu-trong-ngay, anh Vũ duyệt 17/12/2026 15h56, sửa 16h10 và 16h59).
// Thêm ghi chú thì Pancake KHÔNG đổi updated_at của khách, nên ban ngày web thiếu khoảng 2/3 ghi chú "1 ngày".
// Ở đây hỏi thẳng danh sách khách theo người được giao (assigned_user_id, 1000 khách/trang): mỗi khách kèm đủ ghi chú.
// Chỉ chạy 7h30–18h00 giờ VN; mỗi người NOTES_BY_STAFF_EVERY_MIN phút một lần (anh chốt 30 phút, 17/12 16h59); trần riêng 100 lượt/giờ/POS
// (không cộng trần 150 của vòng duyệt khách); Pancake trả 429 ở một POS thì mọi POS nghỉ hẳn ít nhất 60 phút (notesSlowUntil). Chỉ lấy ghi chú viết hôm nay / hôm qua (giờ VN).
export const NOTES_BY_STAFF_KEY = 'notes_by_staff_v1';
/** Chu kỳ quét mỗi người (phút). Anh chốt 30 (17/12/2026 16h59); đổi số này nếu anh chọn lại. */
export const NOTES_BY_STAFF_EVERY_MIN = 30;
/** Chu kỳ khi Pancake vừa trả 429 (phút), giữ trong NOTES_BY_STAFF_SLOW_MS. */
export const NOTES_BY_STAFF_SLOW_EVERY_MIN = 60;
export const NOTES_BY_STAFF_SLOW_MS = 60 * 60000;
/** Pancake gửi Retry-After dài hơn thì theo Pancake, tối đa chừng này. */
const NOTES_BY_STAFF_SLOW_MAX_MS = 6 * 3600000;
export const NOTES_BY_STAFF_CALLS_PER_HOUR = 100;
/** Người có ghi chú mới trong khoảng này được quét trước. */
export const NOTES_BY_STAFF_HOT_MS = 60 * 60000;
/** Người đang có ghi chú mới được quét dày hơn (22/12/2026), chỉ khi còn dư lượt sau khi đủ vòng 30 phút của mọi người. */
export const NOTES_BY_STAFF_FAST_MIN = 15;
/** Người ngoài CSKH đang giữ khách mà CSKH hay ghi chú: quét 60 phút/lần, tối đa 10 người mỗi POS (22/12/2026). */
export const NOTES_HOLDER_EVERY_MIN = 60;
export const NOTES_HOLDER_MAX = 10;
export const NOTES_HOLDER_MIN_CUSTOMERS = 3;
export const NOTES_HOLDER_DAYS = 7;
export const NOTES_BY_STAFF_PAGE_SIZE = 1000;
/** Chặn trang tối đa mỗi người (60 nghìn khách) phòng khi Pancake bỏ qua phân trang. */
export const NOTES_BY_STAFF_MAX_PAGES = 60;
/** Khung giờ chạy (phút trong ngày, giờ VN): 7h30–18h00. */
export const NOTES_BY_STAFF_OPEN_MIN = 7 * 60 + 30;
export const NOTES_BY_STAFF_CLOSE_MIN = 18 * 60;
/** Vòng chốt ngày 18h00–21h30 (23/12/2026): mỗi người được quét thêm đúng một lần bắt đầu sau 18h00, để báo cáo 22h có đủ ghi chú của ngày
 *  (trước đây khoảng 6% ghi chú về web sau 22h). */
export const NOTES_DAY_CLOSE_END_MIN = 21 * 60 + 30;

/**
 * at: mốc quét xong gần nhất theo `<pos>:<mã nhân viên POS>`; hot: lần gần nhất quét ra ghi chú mới;
 * hour: bộ đếm lượt gọi theo POS trong giờ VN đang chạy; slowUntil: POS đang giãn chu kỳ vì 429 tới lúc nào;
 * pages: số trang của người đó ở lần quét xong gần nhất; next: trang đọc tiếp khi lần trước bị cắt giữa chừng;
 * holders: người ngoài CSKH đang giữ khách CSKH hay ghi chú, theo POS, lập lại mỗi giờ;
 * fail: lần gần nhất đọc người đó bị lỗi (xếp lượt như vừa quét, để một người lỗi mãi không chặn đầu hàng);
 * next.y: số ghi chú 2 ngày gần nhất ở từng trang đã đọc của bản đang dở (để ghi log trang nào nhiều ghi chú);
 * from: lúc BẮT ĐẦU lần quét xong gần nhất: ghi chú trước mốc này chắc chắn đã đọc (quét nhiều lượt thì `at` muộn hơn);
 * closed: giờ chốt ngày gần nhất theo POS; closeCalls: số lượt gọi của vòng chốt ngày, `from` là 18h00 của ngày đó;
 * calls: giờ (giây Unix) của từng lượt gọi HTTP trong 60 phút gần nhất theo POS; hold: số lượt đã giữ chỗ cho lượt đang chạy, lưu TRƯỚC khi
 * gọi, nên web tắt giữa chừng thì lượt sau vẫn tính là đã gọi;
 * rest: ghi bảng lỗi hoặc Pancake lỗi liền nhiều lượt thì POS nghỉ tới lúc này; unclosed: lần gần nhất đã báo log "CHƯA xong" sau 21h30.
 */
export type NotesByStaffData = { at: Record<string, string>; hot: Record<string, string>; hour: Record<string, { key: string; calls: number }>; slowUntil: Record<string, string>; pages: Record<string, number>; next: Record<string, { page: number; at: string; from?: string; y?: (number | null)[] }>; holders: Record<string, { at: string; ids: string[] }>; fail?: Record<string, string>; from?: Record<string, string>; closed?: Record<string, string>; closeCalls?: Record<string, { from: string; calls: number }>; calls?: Record<string, number[]>; hold?: Record<string, { at: number; n: number }>; rest?: Record<string, string>; unclosed?: Record<string, string> };
export type NotesByStaffState = NotesByStaffData & { saved: string };
export type NotesByStaffResult = { writes: number; staff: number; calls: number; hourCalls: number; notes: number; newNotes: number; removed: number; restored: number; moved: number; capped: boolean; throttled: boolean; errors: number; due: number; left: number; oldestMin: number; holderOldestMin: number; holderPages: string; closed: string | null;
  /** Vòng chốt ngày: số khách đang giữ của những người vừa đọc đủ, theo Pancake, và web thiếu / thừa bao nhiêu so với tổng đó. */ held: { staff: number; pancake: number; missing: number; extra: number } | null };
/** Người từ chừng này trang trở lên thì mỗi lần quét xong ghi một dòng log số ghi chú theo trang. */
export const NOTES_PAGE_YIELD_MIN = 5;

const objOf = <T>(v: unknown): Record<string, T> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, T> : {});
const notesByStaffJson = (s: NotesByStaffData) => JSON.stringify({ at: s.at, hot: s.hot, hour: s.hour, slowUntil: s.slowUntil, pages: s.pages, next: s.next, holders: s.holders, fail: s.fail ?? {}, from: s.from ?? {}, closed: s.closed ?? {}, closeCalls: s.closeCalls ?? {}, calls: s.calls ?? {}, hold: s.hold ?? {}, rest: s.rest ?? {}, unclosed: s.unclosed ?? {} });

/** Nhân viên CSKH còn hoạt động theo từng POS: danh sách mà bước quét ghi chú đọc và mốc "Đã đếm tới" xét. Có `posIds` thì chỉ các POS đó, đang được đồng bộ.
 *  Có `khoa` thì ghi thêm vào đó người đã bị khoá tài khoản. */
export async function cskhStaffByPos(db: D1Database, posIds?: readonly string[], khoa?: Map<string, string[]>): Promise<Map<string, string[]>> {
  const [{ results }, shops] = await Promise.all([
    db.prepare(`SELECT DISTINCT pos_id, user_id${khoa ? ', COALESCE(is_active,1) AS con' : ''} FROM pos_users WHERE user_id IN ${teamSubqueryFull('cskh', false)}${khoa ? '' : ' AND COALESCE(is_active,1)=1'} ORDER BY pos_id, user_id`).all<{ pos_id: string; user_id: string; con?: number }>(),
    posIds ? db.prepare('SELECT id, shop_id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL').all<{ id: string; shop_id: string }>() : null,
  ]);
  const synced = posIds && shops && new Set(shops.results.filter((s) => posIds.includes(s.id) && /^\d+$/.test(s.shop_id)).map((s) => s.id));
  const out = new Map<string, string[]>();
  for (const r of results) if (!synced || synced.has(r.pos_id)) { const to = khoa && !r.con ? khoa : out, l = to.get(r.pos_id); if (l) l.push(r.user_id); else to.set(r.pos_id, [r.user_id]); }
  return out;
}

/** `strict`: chưa có sổ hoặc sổ hỏng JSON thì ném lỗi, để nơi chỉ đọc (mốc "Đã đếm tới") không hiểu nhầm là chưa đọc được ai. */
export async function loadNotesByStaff(db: D1Database, strict = false): Promise<NotesByStaffState> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(NOTES_BY_STAFF_KEY).first<{ value: string }>();
  let v: Record<string, unknown> = {};
  if (strict && !row) throw new Error(`Chưa có ${NOTES_BY_STAFF_KEY}`);
  try { v = objOf(row ? JSON.parse(row.value) : {}); } catch (error) { if (strict) throw error; console.error(`${NOTES_BY_STAFF_KEY} hỏng JSON, quét lại từ đầu`, error); }
  const data: NotesByStaffData = { at: objOf(v.at), hot: objOf(v.hot), hour: objOf(v.hour), slowUntil: objOf(v.slowUntil), pages: objOf(v.pages), next: objOf(v.next), holders: objOf(v.holders), fail: objOf(v.fail), from: objOf(v.from), closed: objOf(v.closed), closeCalls: objOf(v.closeCalls), calls: objOf(v.calls), hold: objOf(v.hold), rest: objOf(v.rest), unclosed: objOf(v.unclosed) };
  return { ...data, saved: notesByStaffJson(data) };
}

export async function saveNotesByStaff(db: D1Database, state: NotesByStaffState) {
  const value = notesByStaffJson(state);
  if (value === state.saved) return 0;
  const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(NOTES_BY_STAFF_KEY, value, new Date().toISOString()).run();
  state.saved = value;
  return Number(r.meta?.rows_written ?? 0);
}

/**
 * Mục Cuộc gọi "đủ tới HH:MM" của các nhân viên đang xem ở một POS: mốc bắt đầu quét cũ nhất trong số họ. Ghi chú trên khách đang giao cho
 * chính họ trước mốc này đều đã về web; ghi chú trên khách của người khác có thể về muộn hơn. null = có người chưa quét được hôm nay.
 */
export function notesFullUntil(posId: string, staffIds: readonly string[], state: NotesByStaffData, now = new Date()): string | null {
  const day = (ms: number) => Math.floor((ms + 7 * 3600000) / 86400000);
  let oldest: string | null = null;
  for (const u of new Set(staffIds)) {
    // Bản lưu trước 23/12 chưa có `from`: chưa biết lúc bắt đầu thì coi như chưa rõ.
    const from = state.from?.[`${posId}:${u}`], t = Date.parse(from ?? '');
    if (!from || !Number.isFinite(t) || day(t) !== day(now.getTime())) return null;
    if (!oldest || from < oldest) oldest = from;
  }
  return oldest;
}

const vnClock = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(11, 16);
const vnMinute = (now: Date) => { const vn = new Date(now.getTime() + 7 * 3600000); return vn.getUTCHours() * 60 + vn.getUTCMinutes(); };
/** Công tắc tắt nhanh vòng chốt ngày: app_settings `notes_day_close_off` = 1 thì sau 18h00 không gọi gì. */
export const NOTES_DAY_CLOSE_OFF_KEY = 'notes_day_close_off';
export async function notesDayCloseOff(db: D1Database) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(NOTES_DAY_CLOSE_OFF_KEY).first<{ value: string }>();
  return row?.value?.trim() === '1';
}
/** Đang trong khung vòng chốt ngày 18h00–21h30 giờ VN. */
export const notesDayClosing = (now = new Date()) => vnMinute(now) >= NOTES_BY_STAFF_CLOSE_MIN && vnMinute(now) < NOTES_DAY_CLOSE_END_MIN;
/** 18h00 giờ VN của ngày đang chạy. */
export const notesDayCloseStart = (now = new Date()) => new Date(Math.floor((now.getTime() + 7 * 3600000) / 86400000) * 86400000 - 7 * 3600000 + NOTES_BY_STAFF_CLOSE_MIN * 60000).toISOString();
/** Giờ chốt ngày hôm nay của POS, null khi chưa chốt. */
export const notesClosedAt = (posId: string, state: NotesByStaffData, now = new Date()) => { const at = state.closed?.[posId]; return at && at >= notesDayCloseStart(now) ? at : null; };

/** Vòng chốt ngày: người đọc lỗi được thử lại sau chừng này. */
const NOTES_CLOSE_RETRY_MS = 15 * 60000;
/** Ban ngày: người đọc lỗi được thử lại sau chừng này, xếp sau người chưa lỗi cho tới khi đủ một chu kỳ. */
const NOTES_DAY_RETRY_MS = 10 * 60000;
/** Ghi bảng lỗi (D1 bị khoá, hết hạn mức): POS nghỉ chừng này tính từ lúc lượt bắt đầu, để lịch 5 phút chạy lại đúng ở phút 15. */
const NOTES_WRITE_REST_MS = 14 * 60000;
/** Lỗi liền quá 3 lượt, hoặc cả lượt chạy không đọc được trang nào: các lượt chạy trong chừng này sau đó bỏ qua POS (lịch 5 phút không bị ảnh hưởng, lịch 1 phút không dồn lỗi). */
const NOTES_TRIP_REST_MS = 4 * 60000;
/** Những người chưa có lần quét đủ nào bắt đầu sau 18h00 hôm nay. */
export const notesCloseLeft = (posId: string, people: readonly string[], state: NotesByStaffData, now = new Date()) =>
  [...new Set(people)].filter((u) => (state.from?.[`${posId}:${u}`] ?? '') < notesDayCloseStart(now));

/** Đang trong giờ quét: 7h30–18h00, hoặc vòng chốt ngày 18h00–21h30 giờ VN. */
export function notesByStaffOpen(now = new Date()) {
  return vnMinute(now) >= NOTES_BY_STAFF_OPEN_MIN && vnMinute(now) < NOTES_DAY_CLOSE_END_MIN;
}

/** Lúc hết nghỉ vì 429 muộn nhất trong mọi POS (ms), 0 khi chưa từng gặp. Mọi POS dùng chung một khoá API nên một POS gặp 429 là tất cả cùng nghỉ. */
export const notesSlowUntil = (state: NotesByStaffData) => Math.max(0, ...Object.values(state.slowUntil).map((x) => Date.parse(x)).filter(Number.isFinite));
/** Mốc bắt đầu 60 phút gọi thưa sau khi hết nghỉ: hết nghỉ ngoài khung giờ thì tính từ 7h30 kế tiếp. */
const notesWarmFrom = (slowUntil: number) => {
  const end = new Date(slowUntil);
  if (notesByStaffOpen(end)) return slowUntil;
  const day = Math.floor((slowUntil + 7 * 3600000) / 86400000) * 86400000 - 7 * 3600000 + NOTES_BY_STAFF_OPEN_MIN * 60000;
  return day > slowUntil ? day : day + 86400000;
};
/** Bước ghi chú đang nghỉ hẳn sau 429: không gọi gì, cả ban ngày lẫn vòng chốt. */
export const notesByStaffPaused = (state: NotesByStaffData, now = new Date()) => notesSlowUntil(state) > now.getTime();

/** Người có ghi chú mới trong 60 phút gần nhất. */
const isHot = (posId: string, u: string, state: NotesByStaffData, now: Date) => { const t = Date.parse(state.hot[`${posId}:${u}`] ?? ''); return Number.isFinite(t) && now.getTime() - t <= NOTES_BY_STAFF_HOT_MS; };

/**
 * Người đang gọi được quét 15 phút/lần: chọn dần trong số lượt còn dư mỗi giờ sau khi trừ vòng 30 phút của mọi nhân viên CSKH và vòng
 * 60 phút của người giữ khách, nên không ai mất lượt vì người khác được quét dày. POS đang giãn vì 429 thì không có ai.
 */
export function notesByStaffFast(posId: string, staffIds: readonly string[], holders: readonly string[], state: NotesByStaffData, now = new Date(), callsPerHour = NOTES_BY_STAFF_CALLS_PER_HOUR): Set<string> {
  const fast = new Set<string>();
  if (notesByStaffPaused(state, now)) return fast;
  const staff = [...new Set(staffIds)];
  const pages = (u: string) => state.pages[`${posId}:${u}`] ?? 1;
  const perHour = 60 / NOTES_BY_STAFF_EVERY_MIN, extra = 60 / NOTES_BY_STAFF_FAST_MIN - perHour;
  let spare = callsPerHour - staff.reduce((n, u) => n + pages(u) * perHour, 0) - holders.reduce((n, u) => n + pages(u) * 60 / NOTES_HOLDER_EVERY_MIN, 0);
  // Người ít trang trước: cùng số lượt dư thì được nhiều người hơn.
  for (const u of staff.filter((x) => isHot(posId, x, state, now)).sort((a, b) => pages(a) - pages(b) || a.localeCompare(b))) {
    if (pages(u) * extra > spare) break;
    spare -= pages(u) * extra;
    fast.add(u);
  }
  return fast;
}

/** Giờ riêng cho bước ghi chú theo người mỗi lượt đồng bộ. 23/12/2026: trước đây bước này chỉ được 20% phần giờ còn lại nên mỗi lượt kịp
 *  1–2 người, người "có ghi chú mới" lại luôn đứng trước: có nhân viên hơn 4 giờ không được quét, web thiếu 12 cuộc. */
export const NOTES_BY_STAFF_STEP_MS = 70000;
/** Mỗi nhân viên CSKH đọc nhiều nhất chừng này trang một lượt, lượt sau đọc tiếp trang đang dở. */
export const NOTES_BY_STAFF_PAGES_PER_RUN = 4;
/** Người giữ khách được giữ chỗ 1 trang mỗi lượt khi nhân viên CSKH còn chờ (23/12/2026: một người giữ khách 26 trang đứng đầu hàng làm
 *  cả POS chờ 4 lượt). Hết nhân viên CSKH chờ thì phần lượt còn dư dành cho họ. */
export const NOTES_HOLDER_PAGES_RESERVED = 1;
/** Chừa giờ cho trang giữ chỗ (một trang đo 23/12: 4–9 giây). */
const NOTES_HOLDER_RESERVED_MS = 10000;
/** Chỉ bắt đầu một lượt gọi khi bước còn ít nhất chừng này: lượt bị huỷ ngang vẫn tốn một lượt HTTP mà không đọc được gì. */
const NOTES_CALL_MIN_MS = 10000;
/** Bản đọc dở của người giữ khách còn dùng tiếp được trong 4 giờ. */
const NOTES_HOLDER_RESUME_MS = 4 * 3600000;
/** Một lượt đồng bộ gọi nhiều nhất chừng này trang mỗi POS (5 phút một lượt = 96 lượt/giờ). */
export const NOTES_BY_STAFF_CALLS_PER_RUN = 8;
/** Trong 60 phút sau khi hết nghỉ vì 429 thì mỗi lượt chỉ gọi chừng này. */
export const NOTES_BY_STAFF_CALLS_AFTER_SLOW = 4;
/** Scheduler chạy dày hơn 5 phút: các lượt sát nhau trong khoảng này dùng chung phần của một lượt. */
const NOTES_RUN_GAP_S = 180;

/**
 * Các lượt gọi còn nằm trong 60 phút trượt tính tới `now`, gồm cả số đã giữ chỗ mà lượt trước chưa kịp báo lại (web tắt giữa chừng, tính như vừa
 * gọi). Bản lưu cũ chưa có `calls`: lấy số đếm theo giờ đồng hồ, coi như gọi muộn nhất có thể.
 */
function recentCalls(posId: string, state: NotesByStaffData, now: Date, callsPerHour: number): number[] {
  const nowS = Math.ceil(now.getTime() / 1000), hold = state.hold?.[posId], hour = state.hour[posId];
  let list = state.calls?.[posId];
  if (!list) {
    const end = hour ? Date.parse(`${hour.key}:00:00+07:00`) / 1000 + 3600 : NaN;
    list = Number.isFinite(end) ? Array.from({ length: hour.calls }, () => Math.min(nowS, end)) : [];
    // Bộ đếm cũ chỉ có giờ đang chạy: giờ trước đó không rõ thì coi như đã gọi đủ trần.
    if (end > nowS) list = [...Array.from({ length: callsPerHour }, () => end - 3600), ...list];
  }
  if (hold) list = [...list, ...Array.from({ length: hold.n }, () => nowS)];
  // Mốc gọi làm tròn lên, mốc lọc làm tròn xuống, thêm biên 5 giây: không lượt nào bị bỏ khỏi sổ trước khi đủ 60 phút thật.
  return list.filter((t) => t > Math.floor(now.getTime() / 1000) - 3600 - 5);
}

/** Tới hạn quét: chưa quét bao giờ hoặc quá chu kỳ. Trong mỗi nhóm ai trễ nhiều nhất so với
 *  chu kỳ của mình đi trước; nhân viên CSKH đi trước người giữ khách (`holders`, 60 phút/lần). POS đang nghỉ vì 429 thì
 *  không có ai. Vòng chốt ngày: ai chưa có lần quét bắt đầu sau 18h00; người vừa lỗi xếp sau tất cả, 15 phút thử lại một lần. */
export function notesByStaffDue(posId: string, staffIds: readonly string[], state: NotesByStaffData, now = new Date(), holders: readonly string[] = [], callsPerHour = NOTES_BY_STAFF_CALLS_PER_HOUR) {
  if (notesByStaffPaused(state, now)) return [];
  const staff = [...new Set(staffIds)], extra = [...new Set(holders)].filter((u) => !staff.includes(u));
  const fast = notesByStaffFast(posId, staff, extra, state, now, callsPerHour);
  const last = (u: string) => { const at = state.at[`${posId}:${u}`] ?? '', fail = state.fail?.[`${posId}:${u}`] ?? ''; return fail > at ? fail : at; };
  if (notesDayClosing(now)) {
    if (notesClosedAt(posId, state, now)) return [];
    const start = notesDayCloseStart(now), failed = (u: string) => state.fail?.[`${posId}:${u}`] ?? '';
    const left = notesCloseLeft(posId, [...staff, ...extra], state, now), order = (l: string[]) => l.sort((a, b) => last(a).localeCompare(last(b)) || a.localeCompare(b));
    return [
      ...order(staff.filter((u) => left.includes(u) && failed(u) < start)),
      ...order(extra.filter((u) => left.includes(u) && failed(u) < start)),
      ...order(left.filter((u) => failed(u) >= start && now.getTime() - Date.parse(failed(u)) >= NOTES_CLOSE_RETRY_MS)),
    ];
  }
  const cycle = new Map<string, number>([
    ...staff.map((u) => [u, (fast.has(u) ? NOTES_BY_STAFF_FAST_MIN : NOTES_BY_STAFF_EVERY_MIN) * 60000] as const),
    ...extra.map((u) => [u, NOTES_HOLDER_EVERY_MIN * 60000] as const),
  ]);
  const late = (u: string) => { const t = Date.parse(last(u)); return Number.isFinite(t) ? (now.getTime() - t) / cycle.get(u)! : Number.MAX_VALUE; };
  // Người vừa lỗi chưa đủ chu kỳ: 10 phút thử lại một lần, sau những người đã đủ chu kỳ.
  const retry = (u: string) => { const at = state.at[`${posId}:${u}`] ?? '', fail = state.fail?.[`${posId}:${u}`] ?? ''; return fail > at && now.getTime() - Date.parse(fail) >= NOTES_DAY_RETRY_MS; };
  const line = (l: string[]) => l.filter((u) => late(u) >= 1 || retry(u)).sort((a, b) => late(b) - late(a) || a.localeCompare(b));
  return [...line(staff), ...line(extra)];
}

/** Người ngoài CSKH đang giữ khách mà nhân viên CSKH ghi chú trong 7 ngày: nhiều khách trước. */
export const NOTES_HOLDERS_SQL = `SELECT c.assigned_user_id AS id, COUNT(DISTINCT n.customer_id) AS n
  FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
  WHERE n.pos_id=? AND n.created_at>=? AND n.author_id IN (SELECT value FROM json_each(?))
    AND c.assigned_user_id IS NOT NULL AND c.assigned_user_id<>'' AND c.assigned_user_id NOT IN (SELECT value FROM json_each(?))
  GROUP BY 1 HAVING COUNT(DISTINCT n.customer_id)>=? ORDER BY 2 DESC, 1 LIMIT ?`;

/** Danh sách người giữ khách của POS, lập lại mỗi giờ. */
export async function notesHolders(db: D1Database, posId: string, staffIds: readonly string[], state: NotesByStaffState, now = new Date()): Promise<string[]> {
  const cur = state.holders[posId];
  if (cur && now.getTime() - Date.parse(cur.at) < NOTES_HOLDER_EVERY_MIN * 60000) return cur.ids;
  const staff = JSON.stringify(staffIds), since = new Date(now.getTime() - NOTES_HOLDER_DAYS * 86400000).toISOString();
  const rows = (await db.prepare(NOTES_HOLDERS_SQL).bind(posId, since, staff, staff, NOTES_HOLDER_MIN_CUSTOMERS, NOTES_HOLDER_MAX).all<{ id: string }>()).results;
  state.holders[posId] = { at: now.toISOString(), ids: rows.map((r) => r.id) };
  return state.holders[posId].ids;
}

/** Đầu ngày hôm qua (giờ VN). */
const yesterdayMs = (now: Date) => Date.parse(`${vnDayStartUtc(addDays(todayVn(now.getTime()), -1))}Z`);
/** Ghi chú viết từ đầu ngày hôm qua (giờ VN) tới nay, chưa bị xoá. Ghi chú đã xoá (removed_at) không thêm mới, chỉ đánh dấu dòng đã lưu (removedIn). */
export function recentDayNotes(c: SourceCustomer, now = new Date()): SourceNote[] {
  const since = yesterdayMs(now);
  return listedNotes(c).filter((n) => !!n?.id && !n.removed_at && (noteMs(n.created_at) ?? 0) >= since);
}

/** Vòng chốt ngày và vòng duyệt đêm rà ghi chú bị xoá lùi về chừng này ngày (đủ tháng này và tháng trước); ban ngày chỉ hôm nay, hôm qua. */
export const NOTES_REMOVED_BACK_DAYS = 62;
type Gone = { c: SourceCustomer; note: SourceNote };
/** Sổ rà của một lượt đọc danh sách khách, chỉ xét ghi chú viết từ mốc `since`: `gone` = Pancake báo đã xoá (một mã có thể ở nhiều khách), `alive` = còn ở một khách nào
 *  đó trong lượt, `back` = còn mà web đang mang dấu đã xoá, `other` = còn ở một khách mà dòng trên web đang đứng tên khách khác (nhớ qua các lượt, xem otherOf). */
type NoteMarks = { since: number; gone: Map<string, Gone[]>; alive: Map<string, Gone>; back: Map<string, Gone>; other?: Map<string, SeenAt> };
type SeenAt = Gone & { at: number };
/**
 * Ghi chú vừa thấy còn ở một khách mà web đang ghi ở khách khác (một mã ở hai khách, hoặc Pancake đã gộp khách), nhớ từ vòng chốt 18h00 tới hết vòng duyệt đêm theo từng POS.
 * Hai khách thường được đọc ở hai lượt khác nhau: đọc bên còn trước, tới bên đang đứng tên mà Pancake báo đã xoá thì chuyển dòng sang bên còn, không đánh dấu nhầm (25/12/2026).
 */
const NOTES_OTHER_KEEP_MS = 12 * 3600000;
export const NOTES_OTHER_MAX = 2000;
const otherSeen = new Map<string, Map<string, SeenAt>>();
/** Chỉ cho bài kiểm: quên phần nhớ giữa các lượt. */
export const forgetOtherSeen = () => otherSeen.clear();
function otherOf(posId: string, now: number) {
  const m = otherSeen.get(posId) ?? new Map<string, SeenAt>();
  for (const [id, x] of m) if (now - x.at > NOTES_OTHER_KEEP_MS || x.at > now) m.delete(id);
  otherSeen.set(posId, m);
  return m;
}
const noteMarks = (since: number): NoteMarks => ({ since, gone: new Map(), alive: new Map(), back: new Map() });
/** Đọc log là biết cửa hàng có nhiều ghi chú nằm ở hai khách, hay khách đã bị gộp trên Pancake, hay không: những khách đó web thấy thiếu ghi chú mãi. */
const otherText = (marks: Pick<NoteMarks, 'other'>) => (marks.other?.size ? `, ${marks.other.size}${marks.other.size >= NOTES_OTHER_MAX ? ' trở lên' : ''} ghi chú web đang ghi ở khách khác` : '');
const sourceIdOf = (c: SourceCustomer) => str(c.id) ?? str(c.customer_id);
/** Dòng ghi chú đang đứng tên đúng khách này không: dòng ghi từ đơn có thể mang mã Pancake còn lại của cùng khách, hoặc chưa có mã khách. */
const ownedBy = (customerId: string | null, c: SourceCustomer) => !customerId || customerId === str(c.id) || customerId === str(c.customer_id);
/** Ghi chú mà Pancake báo đã xoá, theo mã ghi chú. */
function removedIn(customers: SourceCustomer[], marks: NoteMarks) {
  for (const c of customers) for (const note of listedNotes(c)) if (note?.id && note.removed_at && (noteMs(note.created_at) ?? 0) >= marks.since) {
    const id = String(note.id), l = marks.gone.get(id), o = marks.other?.get(id);
    if (l) l.push({ c, note }); else marks.gone.set(id, [{ c, note }]);
    if (o && sourceIdOf(o.c) === sourceIdOf(c)) marks.other!.delete(id);
  }
}
/** Ghi chú danh sách trả như còn mà web đang mang dấu đã xoá: được khôi phục trên Pancake, hoặc còn ở khách khác. Khách không đổi gì thì không bước nào khác bỏ dấu.
 *  Tra bảng lỗi thì bỏ qua trang này, vòng duyệt đêm sau rà lại: số vừa đọc từ Pancake không được mất theo. */
async function restoredIn(db: D1Database, customers: SourceCustomer[], marks: NoteMarks) {
  const live = new Map<string, Gone>();
  for (const c of customers) if (sourceIdOf(c)) for (const note of listedNotes(c)) if (note?.id && !note.removed_at && (noteMs(note.created_at) ?? 0) >= marks.since) live.set(String(note.id), { c, note });
  if (!live.size) return;
  for (const [id, x] of live) marks.alive.set(id, x);
  try {
    const rows = await db.prepare(NOTES_LIVE_CHECK_SQL).bind(JSON.stringify(Object.fromEntries([...live].map(([id, x]) => [id, sourceIdOf(x.c)])))).all<{ id: string; customer_id: string | null; gone: number }>();
    for (const r of rows.results) {
      const x = live.get(r.id)!, { c, note } = x;
      if (r.gone) marks.back.set(r.id, x);
      // Chỉ giữ mã và số điện thoại của khách, không giữ cả hồ sơ. Chỗ nhớ đầy thì ghi chú đang nhớ vẫn được cập nhật giờ vừa thấy.
      else if (marks.other && (marks.other.size < NOTES_OTHER_MAX || marks.other.has(r.id)) && !ownedBy(r.customer_id, c)) marks.other.set(r.id, { c: { id: c.id, customer_id: c.customer_id, phone_numbers: c.phone_numbers } as SourceCustomer, note, at: Date.now() });
    }
  } catch (error) { console.error('chưa rà được ghi chú khôi phục', error); }
}
/** Trong các ghi chú Pancake trả như còn (mã ghi chú → mã khách): ghi chú web đang mang dấu đã xoá, và ghi chú web đang ghi ở khách khác. */
export const NOTES_LIVE_CHECK_SQL = `SELECT n.id, n.customer_id, n.removed_at IS NOT NULL AS gone FROM json_each(?) j CROSS JOIN customer_notes n
  WHERE n.id=j.key AND (n.removed_at IS NOT NULL OR n.customer_id IS NOT j.value)`;
/** Giờ Pancake ghi là đã xoá (ms). Không đọc được thì coi như vừa xoá. */
const removedMs = (n: SourceNote) => { const t = Date.parse(`${isoOf(n.removed_at) ?? ''}Z`); return Number.isFinite(t) ? t : Infinity; };
/** Chuyển dòng ghi chú sang khách còn giữ nó, đổi luôn số điện thoại (khách đó không có số thì để trống): Lịch sử cuộc gọi, hồ sơ khách tìm ghi chú và đơn cùng ngày theo cột
 *  này, giữ số cũ thì hiện tên khách này với số và đơn của khách kia. ?4 = mã Pancake còn lại của chính khách đó: không phải đổi khách. Bỏ dấu đã xoá ngay ở câu này: lần ghi
 *  dừng giữa câu này và câu ghi nội dung thì dòng không kẹt ở khách mới với dấu cũ. */
const NOTE_MOVE_SQL = 'UPDATE customer_notes SET customer_id=?1,phone=?2,removed_at=NULL WHERE id=?3 AND customer_id NOT IN (?1,?4)';
/** Câu ghi sau khi đọc xong lượt: bỏ dấu ghi chú còn sống, đánh dấu ghi chú đã xoá mà web vẫn đang đếm ở đúng khách đó. `forget` chỉ gọi khi đã ghi xong: lần ghi hỏng thì lượt
 *  chạy lại còn cần chỗ nhớ. */
async function markStatements(db: D1Database, posId: string, marks: NoteMarks, now: string) {
  const restored = marks.back.size, statements: D1PreparedStatement[] = [], moved: string[] = [];
  // Còn ở một khách khác (đọc trong cùng lượt, hoặc ở lượt trước của buổi tối) thì không đánh dấu, mà chuyển hẳn dòng sang khách đó: hôm sau đọc bên nào trước cũng đúng.
  const move = (id: string, to: Gone) => { marks.gone.delete(id); marks.back.set(id, to); moved.push(id); };
  for (const id of marks.gone.keys()) { const to = marks.alive.get(id); if (to) move(id, to); }
  const ids = [...marks.gone.keys()];
  let removed = 0;
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    const rows = await db.prepare(`SELECT id, customer_id, removed_at IS NOT NULL AS gone FROM customer_notes WHERE id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<{ id: string; customer_id: string | null; gone: number }>();
    for (const r of rows.results) {
      const own = marks.gone.get(r.id)!.find(({ c }) => ownedBy(r.customer_id, c)), to = marks.other?.get(r.id);
      if (!own) continue;
      // Chỗ nhớ có thể đã cũ. Bên này xoá TRƯỚC lúc thấy bên kia còn thì bên kia còn thật; xoá SAU lúc đó thì có thể cả hai bên cùng bị xoá: đánh dấu, đọc lại bên kia mà còn thì bỏ dấu.
      if (to && removedMs(own.note) <= to.at) move(r.id, to);
      else if (!r.gone) { removed++; statements.push(...noteStatements(db, posId, r.customer_id, null, [own.note], now, 'customer')); }
    }
  }
  // Ghi lại bản còn sau cùng: câu ghi của khách bên đã xoá (customerStatements) có thể vừa đánh dấu nó.
  for (const { c, note } of marks.back.values()) {
    const id = sourceIdOf(c), phone = phoneOf(c);
    if (id) statements.push(db.prepare(NOTE_MOVE_SQL).bind(id, phone, String(note.id), str(c.customer_id) ?? id));
    statements.push(...noteStatements(db, posId, id, phone, [note], now, 'customer'));
  }
  return { statements, removed, restored, forget: () => { for (const id of moved) marks.other?.delete(id); } };
}

/** Ghi chú kèm theo khách trong danh sách của Pancake: thường ở `notes`, có khi ở `shop_customer.notes`. */
function listedNotes(c: SourceCustomer): SourceNote[] {
  const raw = c as SourceCustomer & { shop_customer?: { notes?: SourceNote[] | null } | null };
  return Array.isArray(c.notes) ? c.notes : Array.isArray(raw.shop_customer?.notes) ? raw.shop_customer.notes : [];
}

/** Dòng khách theo kịp ghi chú vừa bị xoá trên Pancake, để cột "Note hôm nay", "Cần note", "Số ghi chú" không tính ghi chú đó: hạ số ghi chú về số còn lại; lần note cuối chỉ
 *  lùi khi đang mang đúng giờ của một ghi chú đã xoá, có ghi chú mới hơn thì giữ nguyên cả dòng. Dòng đã đúng thì không ghi, nên lượt nào thấy ghi chú đã xoá cũng gọi lại được:
 *  lượt trước ghi lỗi, hoặc đơn hàng đã đánh dấu trước bước này, thì lượt sau vẫn sửa. */
function lowerLastNotes(db: D1Database, posId: string, removed: Iterable<Gone>, now: string) {
  const khach = new Map<string, { c: SourceCustomer; luc: Set<string> }>();
  for (const { c, note } of removed) {
    const id = sourceIdOf(c), at = isoFromMs(note.created_at);
    if (!id || !at) continue;
    const x = khach.get(id) ?? { c, luc: new Set<string>() };
    x.luc.add(at); khach.set(id, x);
  }
  return [...khach.values()].flatMap(({ c, luc }) => {
    const row = customerRow(posId, { ...c, notes: listedNotes(c).filter((n) => !!n && typeof n === 'object') }, now);
    return row ? [db.prepare(LOWER_LAST_SQL).bind(row.last_note_at, row.note_count, row.id, JSON.stringify([...luc]))] : [];
  });
}
const LOWER_LAST_SQL = `UPDATE pos_customers SET last_note_at=?1,note_count=?2 WHERE id=?3
  AND ((last_note_at IS ?1 AND note_count>?2) OR (last_note_at>COALESCE(?1,'') AND last_note_at IN (SELECT value FROM json_each(?4))))`;

/**
 * Khách vừa có ghi chú mới: ghi luôn lần note cuối và số ghi chú lên dòng khách, để cột "Note hôm nay", "Cần note" ở mục CSKH theo kịp số cuộc
 * gọi, không phải chờ các lượt hỏi customer_ids (24/12/2026). Chỉ ghi khi Pancake có ghi chú mới hơn bản đang lưu, kèm mọi ghi chú có trong danh
 * sách. Số ghi chú web giữ khác số Pancake vừa báo (danh sách có thể chỉ kèm vài ghi chú gần nhất) thì xếp vào hàng chờ lấy đủ như các lượt hỏi khách.
 */
async function writeLastNotes(db: D1Database, posId: string, customers: Iterable<SourceCustomer>, now: string, pending?: NotesPending) {
  const rows = new Map<string, { row: StoredRow; notes: SourceNote[] }>();
  for (const c of customers) {
    const notes = listedNotes(c).filter((n) => !!n && typeof n === 'object'), row = customerRow(posId, { ...c, notes }, now);
    if (row?.last_note_at) rows.set(String(row.id), { row, notes });
  }
  const ids = [...rows.keys()], changed: string[] = [], statements: D1PreparedStatement[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const stored = await db.prepare(`SELECT id, phone, last_note_at FROM pos_customers WHERE id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<{ id: string; phone: string | null; last_note_at: string | null }>();
    for (const s of stored.results) {
      const { row, notes } = rows.get(s.id)!, last = String(row.last_note_at);
      if ((s.last_note_at ?? '') >= last) continue;
      changed.push(s.id);
      statements.push(db.prepare("UPDATE pos_customers SET last_note_at=?,note_count=? WHERE id=? AND COALESCE(last_note_at,'')<?").bind(last, row.note_count, s.id, last), ...noteStatements(db, posId, String(row.customer_id), s.phone, notes, now, 'customer'));
    }
  }
  const writes = await write(db, statements);
  if (pending) for (let i = 0; i < changed.length; i += 90) {
    const chunk = changed.slice(i, i + 90);
    const uneven = await db.prepare(`SELECT c.customer_id FROM pos_customers c WHERE c.id IN (${chunk.map(() => '?').join(',')})
      AND c.note_count<>(SELECT COUNT(*) FROM customer_notes n INDEXED BY idx_customer_notes_customer WHERE n.pos_id=c.pos_id AND n.customer_id=c.customer_id AND ${NOTE_LIVE('n.')})`).bind(...chunk).all<{ customer_id: string }>();
    enqueueNotes(pending, posId, uneven.results.map((r) => r.customer_id));
  }
  return writes;
}

/** Khách trong danh sách của một người mà web còn ghi đang giao cho người khác hoặc chưa giao ai: đổi sang người này, để cột "Data cầm" và "Cần note" theo kịp
 *  trong ngày (25/12/2026). Danh sách đã đọc sẵn nên không gọi Pancake thêm lượt nào. Khách chưa có trên web thì để bước đồng bộ khách thêm.
 *  Đọc trước rồi mới ghi đúng những khách lệch: trang nào không ai đổi thì không giữ luồng ghi, người đang bấm lưu trên web không phải chờ. */
const NOTES_MOVED_SQL = "SELECT id FROM pos_customers WHERE id IN (SELECT ?||':'||value FROM json_each(?)) AND assigned_user_id IS NOT ?";
const NOTES_MOVE_SQL = 'UPDATE pos_customers SET assigned_user_id=?1 WHERE id IN (SELECT value FROM json_each(?2)) AND assigned_user_id IS NOT ?1';
/** Số khách web đang ghi là của từng người. */
const HELD_SQL = 'SELECT assigned_user_id AS u, COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id IN (SELECT value FROM json_each(?)) GROUP BY 1';

/**
 * Một POS: quét các nhân viên CSKH tới hạn (`staffIds` = mã nhân viên POS của bộ phận CSKH), mỗi người đủ các trang assigned_user_id.
 * Ghi đè / thêm customer_notes theo id ghi chú. Hết trần lượt gọi giờ này, gặp 429 hoặc hết giờ thì người còn lại để lượt sau.
 * Ngoài 7h30–18h00 không gọi gì (vòng đêm lo phần còn lại).
 */
export async function syncNotesByStaff(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, staffIds: readonly string[], state: NotesByStaffState, now = new Date(), deadline = Infinity, callsPerHour = NOTES_BY_STAFF_CALLS_PER_HOUR, callsThisRun = NOTES_BY_STAFF_CALLS_PER_RUN, pending?: NotesPending): Promise<NotesByStaffResult> {
  const read = { any: false, held: false };
  try {
    return await scanNotesByStaff(db, shop, apiKey, staffIds, state, now, deadline, callsPerHour, callsThisRun, read, pending);
  } catch (error) {
    // Đã đọc Pancake mà không ghi được vào bảng: nghỉ, không đọc lại đúng nhóm này ở từng lượt cho tới khi bảng ghi được.
    if (read.any) (state.rest ??= {})[shop.id] = new Date(now.getTime() + NOTES_WRITE_REST_MS).toISOString();
    throw error;
  } finally {
    // Lượt này đã đặt chỗ giữ thì mọi lượt gọi thật đã nằm trong `calls`. Trả về sớm mà sổ còn chỗ giữ của lượt trước (web tắt giữa chừng)
    // thì đổi nó thành mốc gọi rồi mới xoá, không thì mất tới 8 lượt đã gọi thật.
    if (!read.held && state.hold?.[shop.id]) (state.calls ??= {})[shop.id] = recentCalls(shop.id, state, now, callsPerHour);
    delete state.hold?.[shop.id];
  }
}

async function scanNotesByStaff(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, staffIds: readonly string[], state: NotesByStaffState, now: Date, deadline: number, callsPerHour: number, callsThisRun: number, read: { any: boolean; held: boolean }, pending?: NotesPending): Promise<NotesByStaffResult> {
  const out: NotesByStaffResult = { writes: 0, staff: 0, calls: 0, hourCalls: 0, notes: 0, newNotes: 0, removed: 0, restored: 0, moved: 0, capped: false, throttled: false, errors: 0, due: 0, left: 0, oldestMin: 0, holderOldestMin: 0, holderPages: '', closed: null, held: null };
  if (!shop.shop_id || !notesByStaffOpen(now)) return out;
  // Giờ thật trong lúc chạy: `now` là lúc bước này bắt đầu.
  const t0 = Date.now(), clock = () => new Date(now.getTime() + Date.now() - t0);
  const closing = notesDayClosing(now), closeStart = notesDayCloseStart(now), nowIso = now.toISOString();
  const slowUntil = notesSlowUntil(state);
  if (slowUntil > now.getTime()) { console.log(`notes by staff ${shop.id}: đang nghỉ vì 429 tới ${vnClock(new Date(slowUntil).toISOString())}`); return out; }
  if (Date.parse(state.rest?.[shop.id] ?? '') > now.getTime()) { console.log(`notes by staff ${shop.id}: đang nghỉ sau lỗi tới ${vnClock(state.rest![shop.id])}`); return out; }
  const holders = staffIds.length ? await notesHolders(db, shop.id, staffIds, state, now) : [];
  const close = () => {
    const people = [...new Set([...staffIds, ...holders])];
    if (!closing || !staffIds.length || notesClosedAt(shop.id, state, now) || notesCloseLeft(shop.id, people, state, now).length) return;
    (state.closed ??= {})[shop.id] = out.closed = clock().toISOString();
    console.log(`vòng chốt ngày ${shop.id} xong ${vnClock(out.closed)}, ${people.length} người, ${state.closeCalls?.[shop.id]?.calls ?? 0} lượt${otherText({ other: otherOf(shop.id, Date.now()) })}`);
  };
  const due = notesByStaffDue(shop.id, staffIds, state, now, holders, callsPerHour);
  if (!due.length) { close(); return out; }
  out.due = due.length;
  // Trần cho 60 phút bất kỳ: đếm từng lượt HTTP theo lúc gọi thật.
  const calls = recentCalls(shop.id, state, now, callsPerHour), nowS = now.getTime() / 1000;
  const warm = slowUntil > 0 && now.getTime() - notesWarmFrom(slowUntil) < 3600000;
  const perRun = Math.min(callsThisRun, warm ? NOTES_BY_STAFF_CALLS_AFTER_SLOW : Infinity);
  const inRun = Number.isFinite(perRun) ? perRun - calls.filter((t) => t > nowS - NOTES_RUN_GAP_S).length : Infinity;
  const hourLeft = Math.max(0, callsPerHour - calls.length), room = Math.max(0, Math.min(hourLeft, inRun));
  // Giữ chỗ và lưu trước khi gọi. Lưu lỗi thì ném ra, chưa gọi lượt nào.
  (state.calls ??= {})[shop.id] = calls;
  (state.hold ??= {})[shop.id] = { at: Math.ceil(nowS), n: room };
  read.held = true;
  if (room) out.writes += await saveNotesByStaff(db, state);
  const found = new Map<string, { customerId: string | null; phone: string | null; note: SourceNote }>();
  const foundBy = new Map<string, string[]>(), noted = new Map<string, SourceCustomer>(), lists: { uid: string; ids: string }[] = [], totals = new Map<string, number>();
  const backMs = now.getTime() - NOTES_REMOVED_BACK_DAYS * 86400000, marks = noteMarks(closing ? backMs : yesterdayMs(now)), liveIds = new Set<string>();
  if (closing) marks.other = otherOf(shop.id, Date.now());
  // Mốc quét của từng người chỉ ghi vào sổ sau khi ghi chú đã vào bảng.
  const settle: (() => void)[] = [];
  let consecutiveErrors = 0, staffTripped = false, anyPage = false;
  const staffSet = new Set(staffIds), holdersDue = due.filter((u) => !staffSet.has(u));
  // Lượt có hạn: chừa chỗ cho người giữ khách, để họ chậm mà không mất lượt hẳn.
  const reserved = !closing && holdersDue.length && Number.isFinite(perRun) ? Math.min(NOTES_HOLDER_PAGES_RESERVED, Math.max(0, room - 1)) : 0;
  const staffDeadline = reserved ? deadline - NOTES_HOLDER_RESERVED_MS : deadline;
  // Sang 18h00 hoặc 21h30 giữa lượt thì dừng, kể cả khi người sau còn tới hạn.
  const shut = () => { const t = clock(); return !notesByStaffOpen(t) || notesDayClosing(t) !== closing; };
  staffLoop: for (const uid of due) {
    const holder = !staffSet.has(uid);
    // Nhân viên lỗi liền: bỏ qua những người đang mang dấu lỗi, người lành tới hạn vẫn được đọc.
    if (staffTripped && !holder && (state.fail?.[`${shop.id}:${uid}`] ?? '') > (state.at[`${shop.id}:${uid}`] ?? '')) continue;
    const spent = () => Date.now() > (holder ? deadline : staffDeadline) - NOTES_CALL_MIN_MS || out.calls >= (holder ? room : room - reserved) || notesByStaffPaused(state, clock()) || shut();
    if (spent()) { if (reserved && !holder) continue; break; }
    let done = false, full = false, lastPage = 1;
    const mine: string[] = [], key = `${shop.id}:${uid}`;
    // Lần trước bị cắt giữa chừng (hết trần / hết giờ) trong vòng một chu kỳ: đọc tiếp từ trang đang dở, không đọc lại từ đầu.
    const resume = state.next[key];
    // Vòng chốt ngày phải đọc lại từ trang 1 nếu bản dở bắt đầu trước 18h00.
    const fresh = !closing || (resume?.from ?? '') >= closeStart;
    const first = resume && fresh && now.getTime() - Date.parse(resume.at) < (holder ? NOTES_HOLDER_RESUME_MS : NOTES_BY_STAFF_SLOW_EVERY_MIN * 60000) ? resume.page : 1;
    // Bản dở do web cũ để lại không có `from`: không rõ bắt đầu đọc lúc nào, nên lần đọc này không ghi mốc `from`.
    const from = first > 1 ? resume?.from : nowIso;
    const perPage: (number | null)[] = first > 1 ? [...(resume?.y ?? [])] : [];
    const cut = (page: number) => { if (page > 1) settle.push(() => { state.next[key] = { page, at: page === first && resume ? resume.at : nowIso, from, y: perPage }; }); };
    foundBy.set(uid, mine);
    for (let page = first; page <= NOTES_BY_STAFF_MAX_PAGES; page++) {
      if (spent() || (!holder && Number.isFinite(perRun) && page - first >= NOTES_BY_STAFF_PAGES_PER_RUN)) { cut(page); break; }
      calls.push(Math.ceil(clock().getTime() / 1000)); out.calls++; read.any = true;
      let rows: SourceCustomer[], total: number | undefined;
      try {
        // Một lượt HTTP, không tự thử lại: người này được đọc lại ở lượt sau (10 phút ban ngày, 15 phút trong vòng chốt).
        ({ data: rows = [], total_entries: total } = await listCustomersPage(shop.shop_id, apiKey, { page_size: String(NOTES_BY_STAFF_PAGE_SIZE), page_number: String(page), assigned_user_id: uid }, { attempts: 1, timeoutMs: Math.max(1, Math.min(30000, deadline - Date.now())) }));
      } catch (error) {
        if (error instanceof PancakeError && error.status === 429) {
          // Pancake báo gọi quá nhiều: mọi POS nghỉ hẳn 1 giờ, hoặc lâu hơn nếu Pancake bảo chờ lâu hơn (tối đa 6 giờ), dừng lượt.
          out.errors++;
          out.throttled = true;
          state.slowUntil[shop.id] = new Date(clock().getTime() + Math.min(NOTES_BY_STAFF_SLOW_MAX_MS, Math.max(NOTES_BY_STAFF_SLOW_MS, (error.retryAfter ?? 0) * 1000))).toISOString();
          console.warn(`notes by staff ${shop.id}: Pancake trả 429, nghỉ tới ${vnClock(state.slowUntil[shop.id])}`);
          cut(page);
          // Lưu ngay: web tắt trước cuối bước thì vẫn còn mốc nghỉ.
          try { out.writes += await saveNotesByStaff(db, state); } catch (e) { console.error(`notes by staff ${shop.id}: chưa lưu được mốc nghỉ 429`, e); }
          break staffLoop;
        }
        // Hết giờ của bước chứ không phải người này lỗi: lượt sau đọc tiếp. Bộ hẹn giờ có khi nổ sớm 1 ms nên nới một chút.
        if (Date.now() >= deadline - 50) { cut(page); break staffLoop; }
        out.errors++;
        console.warn(`notes by staff ${shop.id}/${uid} trang ${page} lỗi`, error instanceof Error ? error.message : error);
        (state.fail ??= {})[key] = nowIso;
        // Quá 3 lượt lỗi liền: dừng POS này, người còn lại để lượt sau. Có trang giữ chỗ thì từ lượt lỗi thứ 3 bỏ qua các nhân viên
        // đang mang dấu lỗi, lượt thứ 4 dành cho người lành hoặc người giữ khách: nhân viên lỗi mãi không làm họ mất lượt, mà Pancake lỗi toàn bộ vẫn chỉ 4 lượt.
        if (++consecutiveErrors > 3) { (state.rest ??= {})[shop.id] = new Date(now.getTime() + NOTES_TRIP_REST_MS).toISOString(); break staffLoop; }
        if (reserved && !holder && consecutiveErrors === 3) staffTripped = true;
        break;
      }
      consecutiveErrors = 0; anyPage = true;
      lastPage = page;
      const before = mine.length;
      // Phần tử lạ (null, chuỗi) thì bỏ qua; độ dài gốc của trang vẫn dùng để biết đã tới trang cuối.
      const list = rows.filter((c) => !!c && typeof c === 'object');
      for (const c of list) {
        const customerId = str(c.id) ?? str(c.customer_id);
        const phone = phoneOf(c);
        for (const note of recentDayNotes(c, now)) { found.set(String(note.id), { customerId, phone, note }); marks.alive.set(String(note.id), { c, note }); mine.push(String(note.id)); if (customerId) noted.set(customerId, c); }
      }
      removedIn(list, marks);
      // Ban ngày chỉ xét hôm nay, hôm qua: ghi chú còn sống của hai ngày này đã được ghi lại ở trên, dấu tự mất.
      if (closing) await restoredIn(db, list, marks);
      else for (const c of list) for (const n of listedNotes(c)) if (n?.id && !n.removed_at) liveIds.add(String(n.id));
      const held = list.filter((c) => str(c.assigned_user_id) === uid).map((c) => str(c.id) ?? str(c.customer_id)).filter(Boolean);
      if (held.length) lists.push({ uid, ids: JSON.stringify(held) });
      perPage[page - 1] = mine.length - before;
      // Pancake bỏ qua bộ lọc (đa số khách của người khác): không đọc tiếp cả cửa hàng.
      const others = list.filter((c) => { const a = str(c.assigned_user_id); return !!a && a !== uid; }).length;
      if (list.length && others * 2 > list.length) { console.warn(`notes by staff ${shop.id}/${uid}: Pancake trả ${others}/${list.length} khách của người khác, dừng người này, không tính là đã đọc đủ`); done = true; break; }
      if (rows.length < NOTES_BY_STAFF_PAGE_SIZE) { done = full = true; if (closing && typeof total === 'number') totals.set(uid, total); break; }
      if (page === NOTES_BY_STAFF_MAX_PAGES) { console.warn(`notes by staff ${shop.id}/${uid}: quá ${NOTES_BY_STAFF_MAX_PAGES} trang, dừng người này, không tính là đã đọc đủ`); done = true; }
    }
    if (!done) continue;
    out.staff++;
    settle.push(() => {
      state.at[key] = nowIso;
      if (full && lastPage >= NOTES_PAGE_YIELD_MIN) console.log(`notes by staff ${shop.id}/${uid}: ${lastPage} trang, ghi chú 2 ngày theo trang ${Array.from({ length: lastPage }, (_, i) => perPage[i] ?? '?').join(' ')}`);
      state.pages[key] = lastPage;
      delete state.next[key];
      // Chưa đọc đủ thì không có mốc `from`; vòng chốt coi như lỗi để không đọc đi đọc lại mỗi lượt.
      if (full) { if (from) (state.from ??= {})[key] = from; delete state.fail?.[key]; } else if (closing) (state.fail ??= {})[key] = nowIso;
    });
  }
  // Lỗi chậm thì bước hết giờ trước khi đủ 4 lượt lỗi liền: từ 2 lượt gọi mà không đọc được trang nào cũng nghỉ như vậy.
  if (!anyPage && out.calls >= 2 && !out.throttled) (state.rest ??= {})[shop.id] = new Date(now.getTime() + NOTES_TRIP_REST_MS).toISOString();
  out.capped = out.calls >= hourLeft;
  if (out.capped) console.warn(`notes by staff ${shop.id}: chạm trần ${callsPerHour} lượt trong 60 phút, người còn lại để lượt sau`);
  out.hourCalls = calls.length;
  // Bộ đếm theo giờ đồng hồ giữ cho bản web cũ đọc khi phải quay lại.
  const hourKey = customerWalkHour(now.getTime()), hour = state.hour[shop.id];
  state.hour[shop.id] = { key: hourKey, calls: (hour?.key === hourKey ? hour.calls : 0) + out.calls };
  if (closing) {
    const prev = state.closeCalls?.[shop.id];
    (state.closeCalls ??= {})[shop.id] = { from: closeStart, calls: (prev?.from === closeStart ? prev.calls : 0) + out.calls };
  }
  // Ghi chú mới = chưa có trong customer_notes (đếm để ghi log và xếp người "nóng"), rồi upsert theo id như các bước khác.
  const ids = [...found.keys()];
  const known = new Set<string>();
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    const rows = await db.prepare(`SELECT id FROM customer_notes WHERE id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<{ id: string }>();
    for (const r of rows.results) known.add(r.id);
  }
  const statements: D1PreparedStatement[] = [];
  for (const { customerId, phone, note } of found.values()) statements.push(...noteStatements(db, shop.id, customerId, phone, [note], nowIso, 'customer'));
  out.notes = ids.length;
  out.newNotes = ids.filter((id) => !known.has(id)).length;
  // Ban ngày chỉ rà hôm nay, hôm qua. Khách có ghi chú vừa bị xoá thì rà luôn ghi chú cũ hơn của chính khách đó, cả cái bị xoá lẫn cái được khôi phục: dòng khách sắp hạ về
  // đúng số còn lại, lượt sau không còn thấy gì khác để rà nên ngày cũ sẽ đếm thừa tới vòng chốt. Ghi chú cũ còn ở khách của người khác mà người đó đọc ở lượt khác thì ngày cũ
  // thiếu 1 tới vòng chốt: rất hiếm, để vậy.
  if (!closing && marks.gone.size) {
    const older = noteMarks(backMs), khach = [...new Set([...marks.gone.values()].flat().map((x) => x.c))];
    removedIn(khach, older);
    for (const [id, l] of older.gone) if (!marks.gone.has(id) && !liveIds.has(id)) marks.gone.set(id, l);
    await restoredIn(db, khach, older);
    marks.back = older.back;
  }
  // Bị xoá trên Pancake sau khi web đã lưu. Ghi chú vừa thấy còn ở một khách khác trong lượt này thì thôi.
  const removedSeen = [...marks.gone.values()].flat(), marked = await markStatements(db, shop.id, marks, nowIso);
  statements.push(...marked.statements);
  settle.push(marked.forget);
  out.removed = marked.removed; out.restored = marked.restored;
  out.writes += await write(db, statements);
  for (const [uid, mine] of foundBy) if (mine.some((id) => !known.has(id))) state.hot[`${shop.id}:${uid}`] = nowIso;
  for (const f of settle) f();
  // Mấy cột trên dòng khách chỉ là phần kèm: ghi lỗi thì số cuộc gọi vẫn đủ, lượt sau ghi lại.
  try {
    for (const { uid, ids } of lists) {
      const lech = (await db.prepare(NOTES_MOVED_SQL).bind(shop.id, ids, uid).all<{ id: string }>()).results.map((r) => r.id);
      if (!lech.length) continue;
      const { meta } = await db.prepare(NOTES_MOVE_SQL).bind(uid, JSON.stringify(lech)).run();
      out.moved += Number(meta?.changes ?? 0); out.writes += Number(meta?.rows_written ?? 0);
    }
    out.writes += await writeLastNotes(db, shop.id, noted.values(), nowIso, pending) + await write(db, lowerLastNotes(db, shop.id, removedSeen, nowIso));
    // Vòng chốt ngày so luôn số khách đang giữ với tổng Pancake vừa báo, không gọi thêm: đọc log là biết cột "Data cầm" có theo kịp không.
    if (totals.size) {
      const web = new Map((await db.prepare(HELD_SQL).bind(shop.id, JSON.stringify([...totals.keys()])).all<{ u: string; n: number }>()).results.map((r) => [r.u, r.n]));
      out.held = { staff: totals.size, pancake: 0, missing: 0, extra: 0 };
      for (const [uid, n] of totals) { const lech = (web.get(uid) ?? 0) - n; out.held.pancake += n; if (lech > 0) out.held.extra += lech; else out.held.missing -= lech; }
    }
  } catch (error) { console.error(`notes by staff ${shop.id}: chưa ghi được người phụ trách, lần note cuối của khách`, error); }
  // Còn lại bao nhiêu người tới hạn mà chưa quét xong, và người trễ nhất đã bao nhiêu phút (để đọc log là biết có ai bị bỏ).
  const waiting = closing ? notesCloseLeft(shop.id, [...staffIds, ...holders], state, now) : due.filter((u) => state.at[`${shop.id}:${u}`] !== nowIso);
  out.left = waiting.length;
  const oldest = (l: string[]) => Math.max(0, ...l.map((u) => { const t = Date.parse(state.at[`${shop.id}:${u}`] ?? ''); return Number.isFinite(t) ? Math.round((now.getTime() - t) / 60000) : 0; }));
  const holdersLeft = waiting.filter((u) => !staffSet.has(u));
  out.oldestMin = oldest(waiting.filter((u) => staffSet.has(u)));
  out.holderOldestMin = oldest(holdersLeft);
  out.holderPages = holdersLeft.map((u) => `${shop.id}:${u}`).filter((k) => state.next[k]).map((k) => `${state.next[k].page - 1}/${state.pages[k] ?? '?'}`).join(', ');
  close();
  return out;
}

/** Gần hết khung vòng chốt mà POS chưa chốt thì ghi log còn ai, dù lý do là gì (đọc lỗi, đang nghỉ 429, khoá ghi, ghi lỗi). */
export function warnNotesNotClosed(posId: string, staffIds: readonly string[], state: NotesByStaffData, now = new Date()) {
  if (!staffIds.length || !notesDayClosing(now) || vnMinute(now) < NOTES_DAY_CLOSE_END_MIN - 6 || notesClosedAt(posId, state, now)) return;
  const left = notesCloseLeft(posId, [...staffIds, ...(state.holders[posId]?.ids ?? [])], state, now);
  console.warn(`vòng chốt ngày ${posId} CHƯA xong khi sắp hết giờ${notesByStaffPaused(state, now) ? ' (đang nghỉ vì 429)' : ''}, còn ${left.length} người: ${left.join(', ')}`);
}

/** Đã qua 21h30 giờ VN: vòng chốt hôm nay không chạy thêm nữa. */
export const notesAfterClose = (now = new Date()) => vnMinute(now) >= NOTES_DAY_CLOSE_END_MIN;
/** Các POS hôm nay chưa chốt và chưa được báo sau 21h30. */
export const notesUnclosed = (posIds: readonly string[], state: NotesByStaffData, now = new Date()) =>
  posIds.filter((p) => !notesClosedAt(p, state, now) && (state.unclosed?.[p] ?? '') < notesDayCloseStart(now));
/** Lượt đầu tiên sau 21h30: mỗi POS chưa chốt ghi một dòng, mỗi ngày một lần. */
export function warnNotesUnclosed(posId: string, staffIds: readonly string[], state: NotesByStaffData, now = new Date()) {
  (state.unclosed ??= {})[posId] = now.toISOString();
  if (!staffIds.length) return;
  const left = notesCloseLeft(posId, [...staffIds, ...(state.holders[posId]?.ids ?? [])], state, now);
  console.warn(`vòng chốt ngày ${posId}: hết 21h30 vẫn CHƯA xong, còn ${left.length} người: ${left.join(', ')}`);
}
