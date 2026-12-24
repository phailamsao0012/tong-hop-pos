// Đối chiếu đơn với Pancake mỗi đêm (plan 2026-12-22-kiem-so, anh Vũ chọn "Sửa cả 7" 22/12/2026).
// Lượt đồng bộ thường đi theo giờ sửa (updated_at) nên không thấy đơn đã xoá trên Pancake và đơn có giờ sửa cũ.
// Ở đây đọc lại từng ngày tạo đơn, từ hôm qua lùi về DAYS ngày: đơn thiếu / cũ thì ghi lại; đơn web còn đếm mà Pancake không còn
// thì chuyển sang mã 7 "Đã xóa" (chỉ thôi đếm, không xoá dòng nào) và ghi vào sổ `hidden` để đặt lại được.
import { listOrdersPage, PancakeError, pancakeGet, type SourceOrder } from '@/lib/pancake/pancake';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';

export const DOI_CHIEU_KEY = 'doi_chieu_don_v1';
export const DOI_CHIEU_DAYS = 35;
/** Tối đa số đơn thôi đếm mỗi đêm mỗi POS: nhiều hơn là bất thường, để đêm sau và ghi log. */
export const DOI_CHIEU_MAX_HIDE = 100;
/** Mỗi lượt đồng bộ tối đa bấy nhiêu ngày mỗi POS, để Pancake không bị gọi dồn. */
export const DOI_CHIEU_DAYS_PER_RUN = 10;
/** Số đơn hỏi thẳng cùng lúc; một ngày có quá MAX_UNCLEAR đơn trả lời không rõ thì thôi hỏi ngày đó. */
const ASK_PARALLEL = 4;
const MAX_UNCLEAR = 8;
/** Ngày lỗi liên tiếp bao nhiêu lần thì nghỉ POS đó tới đêm sau. */
const MAX_FAILS = 3;
const PAGE_SIZE = 100;
const MAX_PAGES = 100;
const HIDDEN_KEEP = 3000;
const UNCLEAR_KEEP = 500;
/** Đơn Pancake từ chối cho xem (24/12/2026): đủ chừng này đêm thì gắn nhãn, sau đó cách chừng này ngày mới hỏi lại. */
export const REFUSED_NIGHTS = 3;
export const REFUSED_ASK_DAYS = 7;
/** Chung cho mọi POS. Tràn thì đơn cũ bị đẩy ra trước khi đủ số đêm, không đơn nào gắn được nhãn, nên để rộng như sổ đơn ẩn. */
const REFUSED_KEEP = 3000;
const REFUSED_TEXT = /không có quyền xem/i;

/** night: mốc mở đêm đang làm; next: ngày tạo đơn (VN) sẽ đọc tiếp; hid: số đơn thôi đếm đêm nay. */
export type DoiChieuCursor = { night: number; next: string; done?: boolean; fails?: number; hid?: number };
export type HiddenOrder = { id: string; status: number | null; at: string };
/** Đơn web còn đếm mà hỏi thẳng Pancake không ra câu trả lời rõ. Chỉ ghi lại để người xem, không đụng tới đơn. `why`: Pancake trả gì. */
export type UnclearOrder = { id: string; pos: string; day: string; status: number | null; why: string };
/** Đơn web còn đếm mà Pancake từ chối cho xem, trong khi đơn khác cùng ngày vẫn xem được. Chưa chứng minh được là đơn đã xoá nên đơn vẫn được đếm;
 *  chỉ tách khỏi `unclear` khi đủ REFUSED_NIGHTS đêm. `first`, `last`: đêm đầu, đêm gần nhất (ngày VN). */
export type RefusedOrder = { id: string; pos: string; day: string; status: number | null; first: string; last: string; nights: number };
export type DoiChieuState = { cursors: Record<string, DoiChieuCursor>; hidden: HiddenOrder[]; unclear: UnclearOrder[]; refused: RefusedOrder[]; saved: string };
/** Phần ghi đơn nằm ở lib/pancake/sync.ts (cùng đường ghi với đồng bộ thường), truyền vào để hai file không gọi vòng. */
export type DoiChieuIo = {
  save: (orders: SourceOrder[]) => Promise<{ changed: number; writes: number }>;
  hide: (ids: string[]) => Promise<number>;
};
/** `refused`: số đơn của POS này đang mang nhãn "Pancake từ chối", không tính là chưa rõ. */
export type DoiChieuResult = { writes: number; days: number; calls: number; fixed: number; hidden: number; unclear: number; refused: number; done: boolean };

const json = (s: Omit<DoiChieuState, 'saved'>) => JSON.stringify({ cursors: s.cursors, hidden: s.hidden, unclear: s.unclear, refused: s.refused });

export async function loadDoiChieu(db: D1Database): Promise<DoiChieuState> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DOI_CHIEU_KEY).first<{ value: string }>();
  // Sổ hỏng thì báo lỗi, không ghi đè: mất sổ là mất đường đặt lại.
  const v = (row ? JSON.parse(row.value) : {}) as Partial<DoiChieuState>;
  const data = { cursors: v.cursors ?? {}, hidden: Array.isArray(v.hidden) ? v.hidden : [], unclear: Array.isArray(v.unclear) ? v.unclear : [], refused: Array.isArray(v.refused) ? v.refused : [] };
  return { ...data, saved: json(data) };
}

export async function saveDoiChieu(db: D1Database, state: DoiChieuState) {
  const value = json(state);
  if (value === state.saved) return 0;
  const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(DOI_CHIEU_KEY, value, new Date().toISOString()).run();
  state.saved = value;
  return Number(r.meta?.rows_written ?? 0);
}

/** Đêm mới thì bắt đầu lại từ hôm qua; đêm đang làm thì đi tiếp. */
export function doiChieuCursor(cur: DoiChieuCursor | undefined, nightStart: number, now: Date): DoiChieuCursor {
  return cur?.night === nightStart ? { ...cur } : { night: nightStart, next: addDays(todayVn(now.getTime()), -1) };
}

/** Đọc đủ đơn tạo trong một ngày VN. `complete` = số đơn nhận được khớp tổng Pancake báo ở mọi trang. */
async function readDay(shopId: string, apiKey: string, day: string) {
  const sec = (d: string) => Date.parse(`${vnDayStartUtc(d)}Z`) / 1000;
  const params = {
    page_size: String(PAGE_SIZE), updateStatus: 'inserted_at', option_sort: 'inserted_at_asc',
    startDateTime: String(sec(day)), endDateTime: String(sec(addDays(day, 1)) - 1),
  };
  const orders = new Map<string, SourceOrder>();
  let calls = 0, total: number | null = null, complete = true;
  for (let page = 1; page <= MAX_PAGES; page++) {
    calls++;
    const r = await listOrdersPage(shopId, apiKey, { ...params, page_number: String(page) });
    if (!r.success || !Array.isArray(r.data)) throw new Error('Trang đơn từ Pancake POS không hợp lệ.');
    const t = typeof r.total_entries === 'number' ? r.total_entries : null;
    if (t === null || (total !== null && t !== total)) complete = false;
    total = t;
    for (const o of r.data) if (o.id !== undefined && o.id !== null) orders.set(String(o.id), o);
    if (r.data.length < PAGE_SIZE || (t !== null && page * PAGE_SIZE >= t)) break;
  }
  return { orders, calls, complete: complete && total === orders.size };
}

/** Hỏi thẳng Pancake một đơn: 'gone' = không còn; SourceOrder = còn; { why } = không rõ, không được đụng tới đơn (`refused`: đúng câu từ chối quyền). */
async function askOrder(shopId: string, apiKey: string, orderId: string, listed: ReadonlySet<string>): Promise<'gone' | { order: SourceOrder } | { why: string; refused?: boolean }> {
  try {
    const r = await pancakeGet<({ success?: boolean; message?: unknown; data?: SourceOrder | null } & SourceOrder) | null>(`/shops/${shopId}/orders/${encodeURIComponent(orderId)}`, apiKey, {}, 15000);
    // Chỉ "thành công mà không có đơn" mới là không còn. HTTP 200 kèm success=false có thể là lỗi quyền hay quá tải: không rõ, không ẩn.
    if (r?.success === true && r.data === null) return 'gone';
    const o = r?.data ?? r;
    const message = typeof r?.message === 'string' ? r.message : '';
    if (r?.success === false || !o || o.id === undefined || o.id === null) return { why: `200 success=${String(r?.success)} ${message}`.trim().slice(0, 120), refused: r?.success === false && REFUSED_TEXT.test(message.normalize('NFC')) };
    if (String(o.id) === orderId) return { order: o };
    // Pancake trả đơn mang mã khác (đơn sàn đổi mã): bản cũ là bản thừa chỉ khi mã mới đã có trong danh sách ngày này.
    return listed.has(String(o.id)) ? 'gone' : { why: 'trả về đơn mang mã khác' };
  } catch (error) {
    if (error instanceof PancakeError && error.status === 404) return 'gone';
    return { why: (error instanceof Error ? error.message : String(error)).slice(0, 120) };
  }
}

/** Đọc lại các ngày kế tiếp của một POS tới khi hết giờ hoặc đủ DOI_CHIEU_DAYS ngày. Mỗi ngày làm trọn rồi mới lùi con trỏ. */
export async function doiChieuDon(db: D1Database, shop: { id: string; shop_id: string | null }, apiKey: string, state: DoiChieuState, nightStart: number, now: Date, deadline: number, io: DoiChieuIo): Promise<DoiChieuResult> {
  const out: DoiChieuResult = { writes: 0, days: 0, calls: 0, fixed: 0, hidden: 0, unclear: 0, refused: 0, done: false };
  const cur = doiChieuCursor(state.cursors[shop.id], nightStart, now);
  const tonight = todayVn(nightStart), oldest = addDays(tonight, -DOI_CHIEU_DAYS);
  const labelled = (x: RefusedOrder | undefined) => !!x && x.nights >= REFUSED_NIGHTS;
  // Đêm mới của POS này: bỏ danh sách "chưa rõ" đêm trước, đêm nay hỏi lại từ đầu; đơn từ chối đã ra khỏi khoảng ngày đối chiếu thì thôi theo dõi.
  if (state.cursors[shop.id]?.night !== nightStart) {
    state.unclear = state.unclear.filter((u) => u.pos !== shop.id);
    state.refused = state.refused.filter((u) => u.pos !== shop.id || u.day >= oldest);
  }
  state.cursors[shop.id] = cur;
  while (!cur.done && out.days < DOI_CHIEU_DAYS_PER_RUN && Date.now() < deadline) {
    if (cur.next < oldest) { cur.done = true; break; }
    if ((cur.fails ?? 0) >= MAX_FAILS) { cur.done = true; break; }
    const day = cur.next;
    // Tính là lỗi trước, xong ngày mới xoá: lỗi ghi D1 ném ra ngoài cũng được đếm.
    cur.fails = (cur.fails ?? 0) + 1;
    let read: Awaited<ReturnType<typeof readDay>>;
    try {
      read = await readDay(shop.shop_id!, apiKey, day);
    } catch (error) {
      console.warn(`doi chieu ${shop.id} ngày ${day} lỗi lần ${cur.fails}`, error instanceof Error ? error.message : error);
      break;
    }
    out.calls += read.calls;
    const saved = await io.save([...read.orders.values()]);
    out.fixed += saved.changed; out.writes += saved.writes;
    if (read.complete) {
      const rows = (await db.prepare('SELECT id,source_order_id,status_code FROM raw_pos_orders WHERE pos_id=? AND created_at>=? AND created_at<? AND COALESCE(status_code,-1)<>7 ORDER BY id')
        .bind(shop.id, vnDayStartUtc(day), vnDayStartUtc(addDays(day, 1))).all<{ id: string; source_order_id: string; status_code: number | null }>()).results;
      const listed = new Set(read.orders.keys());
      const gone: HiddenOrder[] = [], alive: SourceOrder[] = [];
      let missing = rows.filter((x) => !listed.has(String(x.source_order_id)));
      // Đơn hiện lại trong danh sách hoặc web đã thôi đếm: ra khỏi sổ từ chối. Đơn đã gắn nhãn chưa tới hẹn thì đêm nay không hỏi, không chiếm chỗ của đơn khác.
      const absent = new Set(missing.map((x) => x.id));
      state.refused = state.refused.filter((u) => u.pos !== shop.id || u.day !== day || absent.has(u.id));
      const known = new Map(state.refused.map((u) => [u.id, u])), refused: typeof missing = [];
      missing = missing.filter((x) => { const u = known.get(x.id); return !(u && labelled(u) && tonight < addDays(u.last, REFUSED_ASK_DAYS)); });
      const room = Math.max(0, DOI_CHIEU_MAX_HIDE - (cur.hid ?? 0));
      if (missing.length > room) {
        console.warn(`doi chieu ${shop.id}: quá ${DOI_CHIEU_MAX_HIDE} đơn không có trong danh sách Pancake, phần còn lại để đêm sau`);
        missing = missing.slice(0, room);
      }
      let unclear = 0;
      for (let i = 0; i < missing.length && unclear < MAX_UNCLEAR; i += ASK_PARALLEL) {
        const part = missing.slice(i, i + ASK_PARALLEL);
        out.calls += part.length;
        const answers = await Promise.all(part.map((r) => askOrder(shop.shop_id!, apiKey, String(r.source_order_id), listed)));
        for (const [n, found] of answers.entries()) {
          if (found === 'gone' || 'order' in found) state.refused = state.refused.filter((u) => u.id !== part[n].id);
          if (found === 'gone') gone.push({ id: part[n].id, status: part[n].status_code, at: now.toISOString() });
          else if ('order' in found) alive.push(found.order);
          else {
            if (found.refused) refused.push(part[n]);
            if (found.refused && labelled(known.get(part[n].id))) continue;
            unclear++;
            console.warn(`doi chieu ${shop.id} ngày ${day}: chưa rõ đơn ${part[n].id}: ${found.why}`);
            state.unclear = [...state.unclear.filter((u) => u.id !== part[n].id), { id: part[n].id, pos: shop.id, day, status: part[n].status_code, why: found.why }].slice(-UNCLEAR_KEEP);
          }
        }
      }
      // Tính một đêm bị từ chối chỉ khi khoá vẫn xem được một đơn khác của ngày này (đơn đối chứng): cả hai đều bị từ chối là khoá thiếu quyền.
      const control = refused.length ? [...read.orders].find(([, o]) => Number(o.status) !== 7)?.[0] : undefined;
      if (control) {
        out.calls++;
        const probe = await askOrder(shop.shop_id!, apiKey, control, listed);
        if (typeof probe === 'object' && 'order' in probe) {
          for (const x of refused) {
            const u = known.get(x.id) ?? { id: x.id, pos: shop.id, day, status: x.status_code, first: tonight, last: '', nights: 0 }, before = labelled(u);
            if (u.last !== tonight) { u.nights++; u.last = tonight; }
            u.status = x.status_code;
            state.refused = [...state.refused.filter((o) => o.id !== x.id), u].slice(-REFUSED_KEEP);
            if (!before && labelled(u)) { unclear--; state.unclear = state.unclear.filter((o) => o.id !== x.id); }
          }
        } else console.warn(`doi chieu ${shop.id} ngày ${day}: đơn đối chứng cũng không xem được, chưa tính đêm cho ${refused.length} đơn bị từ chối`);
      }
      out.unclear += unclear;
      if (alive.length) { const s = await io.save(alive); out.fixed += s.changed; out.writes += s.writes; }
      if (gone.length) {
        // Ghi sổ đặt lại TRƯỚC khi đổi đơn.
        state.hidden = [...state.hidden, ...gone].slice(-HIDDEN_KEEP);
        out.writes += await saveDoiChieu(db, state);
        out.writes += await io.hide(gone.map((g) => g.id));
        out.hidden += gone.length;
        cur.hid = (cur.hid ?? 0) + gone.length;
      }
    } else console.warn(`doi chieu ${shop.id} ngày ${day}: danh sách Pancake chưa đủ, chỉ ghi đơn, không ẩn đơn nào`);
    out.days++;
    cur.next = addDays(day, -1);
    cur.fails = 0;
  }
  out.done = !!cur.done;
  out.refused = state.refused.filter((u) => u.pos === shop.id && labelled(u)).length;
  return out;
}
