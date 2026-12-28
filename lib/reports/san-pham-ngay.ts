// Sổ đêm Sản phẩm (06/12/2026): số của trang Sản phẩm (lib/reports/products-report.ts) tính sẵn theo (POS, ngày VN, tên dòng hàng đã TRIM),
// để trang đọc sổ cho các ngày tới hôm qua và chỉ đọc đơn gốc cho hôm nay (và ngày chưa có sổ / bẩn). Số ra phải GIỐNG HỆT đường cũ.
//
// Vì sao cộng được theo ngày: cột "đơn" là COUNT(DISTINCT o.id) theo tên. Một đơn chỉ thuộc một POS (id = "<pos>:<mã>") và một ngày
// (theo giờ tạo created_at = revenueDate), nên số đơn khác nhau có tên X trong một khoảng ngày = tổng số đơn khác nhau có tên X của
// từng (POS, ngày). SL, SL hoàn, tiền hàng là tổng nên cộng thẳng. Ngày của sổ cắt đúng như câu cũ: created_at>=đầu ngày VN và
// <đầu ngày VN hôm sau (vnDayStartUtc), nên ghép các ngày ra đúng khoảng [đầu ngày đầu, đầu ngày sau ngày cuối) của câu cũ.
//
// Hoàn phụ thuộc trạng thái hiện tại và returned_count, đổi nhiều ngày sau ngày tạo đơn. Mọi lần ghi raw_pos_orders /
// raw_pos_order_items đều qua đồng bộ (lib/pancake/sync.ts orderStatements, cùng giả định với khach-ky.ts); lượt đồng bộ gom các
// (POS, ngày) có đơn đổi (DirtyBuckets, gồm ngày tạo cũ và mới của đơn) để dựng stats_daily, và gọi markSanPhamDirty ghi các ngày đã
// qua vào san_pham_ngay_dirty. Không dùng trigger trên bảng đơn gốc (bảng nóng nhất, upsert ON CONFLICT). Ngày bẩn đọc đơn gốc tới
// khi đêm dựng lại đúng (POS, ngày) đó. Đổi công thức: tăng SAN_PHAM_NGAY_EPOCH, ngày có chữ ký cũ đọc đơn gốc tới khi đêm dựng lại.
// Bảng tạo lúc chạy (chỉ bộ dựng đêm tạo), không thuộc migrations, không thuộc bảng sao lưu.
import type { DirtyBuckets } from '@/lib/reports/stats';
import { dayExpr, revenueDate } from '@/lib/reports/stats';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';

/** Tăng khi đổi điều kiện / cách tính của trang Sản phẩm: mọi ngày đã cất coi như chưa có, đêm dựng lại. */
export const SAN_PHAM_NGAY_EPOCH = 1;
export const sanPhamNgaySig = () => String(SAN_PHAM_NGAY_EPOCH);
/** Cờ app_settings: đã dựng xong mọi (POS, ngày) cũ với chữ ký hiện tại (để bộ hẹn giờ không phải liệt kê lại mỗi lượt). */
export const SAN_PHAM_NGAY_READY_KEY = 'san_pham_ngay_ready';

export type SanPhamRow = { name: string; orders: number; qty: number; ret_qty: number; revenue: number };
export type SanPhamPoint = { name: string; day: string; revenue: number; qty: number };

// Điều kiện dòng hàng của trang Sản phẩm (đúng câu cũ): đơn từ Chờ xác nhận trở đi (không Mới / Hủy / Xóa), bỏ quà tặng, SL > 0, có tên.
const ORDER_OK = 'o.status_code NOT IN (0,6,7)';
const ITEM_OK = "i.is_bonus=0 AND i.quantity>0 AND TRIM(i.name)<>'' AND TRIM(i.name) NOT LIKE 'quà tặng%'";
const RET_QTY = 'SUM(CASE WHEN o.status_code IN (4,5,15) THEN i.quantity ELSE MIN(i.returned_count, i.quantity) END)';
const ph = (n: number) => Array.from({ length: n }, () => '?').join(',');

/** Câu cũ của trang Sản phẩm trên đơn gốc, [startUtc, endUtc). */
export async function sanPhamRaw(db: D1Database, posIds: string[], startUtc: string, endUtc: string) {
  return (await db.prepare(`SELECT TRIM(i.name) AS name, COUNT(DISTINCT o.id) AS orders, SUM(i.quantity) AS qty,
      ${RET_QTY} AS ret_qty, SUM(i.line_total) AS revenue
    FROM raw_pos_orders o JOIN raw_pos_order_items i ON i.order_id=o.id
    WHERE o.pos_id IN (${ph(posIds.length)}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${ORDER_OK}
      AND ${ITEM_OK}
    GROUP BY 1`).bind(...posIds, startUtc, endUtc).all<SanPhamRow>()).results;
}

/** Câu xu hướng cũ (theo ngày, các tên `names`) trên đơn gốc, [startUtc, endUtc). */
export async function sanPhamSeriesRaw(db: D1Database, posIds: string[], startUtc: string, endUtc: string, names: string[]) {
  return (await db.prepare(`SELECT TRIM(i.name) AS name, ${dayExpr(revenueDate('o.'))} AS day, SUM(i.line_total) AS revenue, SUM(i.quantity) AS qty
      FROM raw_pos_orders o JOIN raw_pos_order_items i ON i.order_id=o.id
      WHERE o.pos_id IN (${ph(posIds.length)}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${ORDER_OK}
        AND i.is_bonus=0 AND i.quantity>0 AND TRIM(i.name) IN (${ph(names.length)})
      GROUP BY 1,2 ORDER BY 2`).bind(...posIds, startUtc, endUtc, ...names).all<SanPhamPoint>()).results;
}

const tables = new WeakSet<D1Database>();
/** Tạo bảng (chỉ bộ dựng đêm gọi; đường xem và lượt đồng bộ không tạo gì). */
export async function ensureSanPhamNgayTables(db: D1Database) {
  if (tables.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS san_pham_ngay (pos_id TEXT NOT NULL, day TEXT NOT NULL, name TEXT NOT NULL, orders INTEGER NOT NULL,
      qty INTEGER, ret_qty INTEGER, revenue INTEGER, PRIMARY KEY (pos_id, day, name)) WITHOUT ROWID`),
    db.prepare('CREATE TABLE IF NOT EXISTS san_pham_ngay_days (pos_id TEXT NOT NULL, day TEXT NOT NULL, sig TEXT NOT NULL, built_at TEXT NOT NULL, PRIMARY KEY (pos_id, day)) WITHOUT ROWID'),
    db.prepare('CREATE TABLE IF NOT EXISTS san_pham_ngay_dirty (pos_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (pos_id, day)) WITHOUT ROWID'),
  ]);
  tables.add(db);
}

/**
 * Lượt đồng bộ gọi sau khi ghi đơn (cùng DirtyBuckets dùng cho rebuildStats): ghi các (POS, ngày) ĐÃ QUA có đơn đổi vào san_pham_ngay_dirty.
 * Hôm nay luôn đọc đơn gốc nên không cần. Bảng chưa có (đêm chưa dựng lần nào) thì chưa có ngày nào để bẩn: bỏ qua.
 */
export async function markSanPhamDirty(db: D1Database, dirty: DirtyBuckets, now = Date.now()) {
  const today = todayVn(now);
  const rows = [...dirty].flatMap(([pos, days]) => [...days].filter((d) => d < today).map((d) => [pos, d] as const));
  if (!rows.length) return 0;
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40);
    statements.push(db.prepare(`INSERT OR IGNORE INTO san_pham_ngay_dirty (pos_id, day) VALUES ${chunk.map(() => '(?,?)').join(',')}`).bind(...chunk.flat()));
  }
  let writes = 0;
  try {
    for (let i = 0; i < statements.length; i += 50) for (const r of await db.batch(statements.slice(i, i + 50))) writes += Number(r.meta?.rows_written ?? 0);
  } catch (e) {
    if (!/no such table/i.test(String(e))) throw e;
  }
  return writes;
}

const COLS = ['orders', 'qty', 'ret_qty', 'revenue'] as const;
const cell = (v: string | number | null | undefined) => (v === null || v === undefined ? '\u0000' : String(v));

/**
 * Dựng lại sổ một (POS, ngày) đã qua. Bỏ dấu "đã dựng" và dấu bẩn TRƯỚC khi đọc đơn gốc: trong lúc ghi trang đọc đơn gốc, dừng giữa
 * chừng thì ngày vẫn là "chưa dựng"; đơn đổi giữa chừng đánh dấu bẩn lại. Chỉ ghi dòng có số khác. Trả số dòng ghi.
 */
export async function buildSanPhamDay(db: D1Database, posId: string, day: string, now = Date.now()) {
  if (day >= todayVn(now)) return 0;
  await ensureSanPhamNgayTables(db);
  let writes = 0;
  for (const r of await db.batch([
    db.prepare('DELETE FROM san_pham_ngay_days WHERE pos_id=? AND day=?').bind(posId, day),
    db.prepare('DELETE FROM san_pham_ngay_dirty WHERE pos_id=? AND day=?').bind(posId, day),
  ])) writes += Number(r.meta?.rows_written ?? 0);
  const fresh = await sanPhamRaw(db, [posId], vnDayStartUtc(day), vnDayStartUtc(addDays(day, 1)));
  const old = (await db.prepare('SELECT name, orders, qty, ret_qty, revenue FROM san_pham_ngay WHERE pos_id=? AND day=?').bind(posId, day).all<SanPhamRow>()).results;
  const oldMap = new Map(old.map((r) => [r.name, r]));
  const statements: D1PreparedStatement[] = [];
  for (const r of fresh) {
    const o = oldMap.get(r.name);
    oldMap.delete(r.name);
    if (o && COLS.every((c) => cell(o[c]) === cell(r[c]))) continue;
    statements.push(db.prepare('INSERT OR REPLACE INTO san_pham_ngay (pos_id, day, name, orders, qty, ret_qty, revenue) VALUES (?,?,?,?,?,?,?)')
      .bind(posId, day, r.name, r.orders, r.qty, r.ret_qty, r.revenue));
  }
  for (const name of oldMap.keys()) statements.push(db.prepare('DELETE FROM san_pham_ngay WHERE pos_id=? AND day=? AND name=?').bind(posId, day, name));
  for (let i = 0; i < statements.length; i += 50) for (const r of await db.batch(statements.slice(i, i + 50))) writes += Number(r.meta?.rows_written ?? 0);
  // Dấu "đã dựng" ghi sau cùng, khi mọi dòng của ngày đã đúng.
  const r = await db.prepare('INSERT OR REPLACE INTO san_pham_ngay_days (pos_id, day, sig, built_at) VALUES (?,?,?,?)').bind(posId, day, sanPhamNgaySig(), new Date(now).toISOString()).run();
  writes += Number(r.meta?.rows_written ?? 0);
  return writes;
}

/** Ngày đầu tiên có đơn của từng POS (chỉ mục pos_id, created_at). */
async function firstOrderDays(db: D1Database) {
  const rows = (await db.prepare('SELECT id FROM pos_shops').all<{ id: string }>()).results;
  if (!rows.length) return new Map<string, string>();
  const rs = await db.batch(rows.map((p) => db.prepare('SELECT MIN(created_at) AS t FROM raw_pos_orders WHERE pos_id=?').bind(p.id)));
  const out = new Map<string, string>();
  rows.forEach((p, i) => {
    const t = (rs[i].results[0] as { t: string | null } | undefined)?.t;
    // Giờ Pancake không múi giờ là UTC, có thể kèm phần lẻ micro giây: chỉ lấy tới giây.
    const ms = t ? Date.parse(`${t.slice(0, 19)}Z`) : NaN;
    if (!Number.isNaN(ms)) out.set(p.id, todayVn(ms));
  });
  return out;
}

/**
 * Việc đêm: dựng (POS, ngày) bẩn, hôm qua, rồi lùi dần các ngày cũ chưa có sổ (mới trước cũ sau). more(số dòng đã ghi) = còn được làm
 * tiếp (giờ / ghi của lượt). Trả số dòng ghi. Xong hết ngày cũ thì ghi cờ SAN_PHAM_NGAY_READY_KEY để lượt sau chỉ làm ngày bẩn + 14 ngày gần nhất.
 */
export async function buildSanPhamNgayNightly(db: D1Database, more: (writes: number) => boolean, now = Date.now()) {
  await ensureSanPhamNgayTables(db);
  const sig = sanPhamNgaySig();
  const yesterday = addDays(todayVn(now), -1);
  const [dirty, ready] = await db.batch([
    db.prepare('SELECT pos_id, day FROM san_pham_ngay_dirty WHERE day<=? ORDER BY day DESC').bind(yesterday),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(SAN_PHAM_NGAY_READY_KEY),
  ]);
  const fullDone = (ready.results[0] as { value: string } | undefined)?.value === sig;
  const firsts = await firstOrderDays(db);
  const todo = new Map<string, [string, string]>();
  for (const r of dirty.results as { pos_id: string; day: string }[]) todo.set(`${r.pos_id}|${r.day}`, [r.pos_id, r.day]);
  // Đã xong ngày cũ: chỉ soát 14 ngày gần nhất (đêm nào lỡ chưa chạy thì bù); chưa xong: từ hôm qua lùi tới ngày có đơn đầu tiên của POS.
  const from = (pos: string) => (fullDone ? addDays(yesterday, -13) : firsts.get(pos) ?? yesterday);
  const lowest = [...firsts.keys()].map(from).sort()[0] ?? yesterday;
  const built = new Set((await db.prepare('SELECT pos_id, day FROM san_pham_ngay_days WHERE sig=? AND day>=?').bind(sig, lowest).all<{ pos_id: string; day: string }>()).results.map((r) => `${r.pos_id}|${r.day}`));
  const missing: [string, string][] = [];
  for (const pos of firsts.keys()) for (let d = yesterday; d >= from(pos); d = addDays(d, -1)) if (!built.has(`${pos}|${d}`)) missing.push([pos, d]);
  // Mới trước cũ sau, xen các POS trong cùng ngày.
  missing.sort((a, b) => (a[1] === b[1] ? (a[0] < b[0] ? -1 : 1) : a[1] < b[1] ? 1 : -1));
  for (const [pos, d] of missing) todo.set(`${pos}|${d}`, [pos, d]);
  let writes = 0, left = 0;
  for (const [pos, d] of todo.values()) {
    if (!more(writes)) { left++; continue; }
    writes += await buildSanPhamDay(db, pos, d, now);
  }
  if (!fullDone && !left) {
    const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at WHERE app_settings.value IS NOT excluded.value')
      .bind(SAN_PHAM_NGAY_READY_KEY, sig, new Date(now).toISOString()).run();
    writes += Number(r.meta?.rows_written ?? 0);
  }
  return writes;
}

/** Bản demo xoá đơn gốc không qua đồng bộ (lib/demo/mode.ts): bỏ hết sổ để trang đọc đơn gốc tới khi đêm dựng lại. */
export async function clearSanPhamNgay(db: D1Database) {
  try { await db.batch([db.prepare('DELETE FROM san_pham_ngay_days'), db.prepare('DELETE FROM san_pham_ngay'), db.prepare(`DELETE FROM app_settings WHERE key='${SAN_PHAM_NGAY_READY_KEY}'`)]); }
  catch (e) { if (!/no such table/i.test(String(e))) throw e; }
}

// So sánh chuỗi theo mã ký tự (= thứ tự byte UTF-8 = thứ tự BINARY của SQLite, như GROUP BY của câu cũ).
const byCodePoint = (a: string, b: string) => {
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const x = a.codePointAt(i)!, y = b.codePointAt(j)!;
    if (x !== y) return x < y ? -1 : 1;
    i += x > 0xffff ? 2 : 1;
    j += y > 0xffff ? 2 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
};

/**
 * Các khoảng đọc đơn gốc: mỗi POS, các ngày liền nhau KHÔNG đọc sổ (chưa dựng, bẩn, chữ ký cũ), cộng phần cuối `tail` (ngày bị cắt giờ,
 * hôm nay). POS cùng khoảng gộp một câu. Ngày đọc sổ (good) lấy trong cùng lô với dòng sổ (một giao dịch) nên hai bên khớp nhau.
 */
function rawRangesOf(posIds: string[], days: string[], good: Set<string>, tail: { startUtc: string; endUtc: string } | null) {
  const byKey = new Map<string, { posIds: string[]; startUtc: string; endUtc: string }>();
  for (const pos of posIds) {
    const ranges: { startUtc: string; endUtc: string }[] = [];
    for (let i = 0; i < days.length; i++) {
      if (good.has(`${pos}|${days[i]}`)) continue;
      let j = i;
      while (j + 1 < days.length && !good.has(`${pos}|${days[j + 1]}`)) j++;
      ranges.push({ startUtc: vnDayStartUtc(days[i]), endUtc: vnDayStartUtc(addDays(days[j], 1)) });
      i = j;
    }
    // Phần cuối (ngày cắt giờ hoặc ngày chưa qua) nối liền khoảng gốc ngay trước nếu có.
    if (tail) {
      const last = ranges.at(-1);
      if (last && last.endUtc === tail.startUtc) last.endUtc = tail.endUtc;
      else ranges.push({ ...tail });
    }
    for (const r of ranges) {
      const k = `${r.startUtc}|${r.endUtc}`;
      const x = byKey.get(k);
      if (x) x.posIds.push(pos); else byKey.set(k, { posIds: [pos], ...r });
    }
  }
  return [...byKey.values()];
}

/**
 * Như câu cũ của trang Sản phẩm (cùng dòng, cùng thứ tự, cùng số): [đầu ngày start, endUtc) với endUtc = cutoffUtc (kỳ trước cắt giờ)
 * hoặc đầu ngày sau end. Ngày đã qua có sổ sạch đọc sổ; phần còn lại đọc đơn gốc. Chưa có bảng / lỗi đọc sổ: đọc gốc hết.
 */
export async function sanPhamNhanh(db: D1Database, o: { posIds: string[]; start: string; end: string; cutoffUtc?: string | null; now?: number }): Promise<SanPhamRow[]> {
  const { posIds } = o;
  const startUtc = vnDayStartUtc(o.start), endUtc = o.cutoffUtc ?? vnDayStartUtc(addDays(o.end, 1));
  if (!posIds.length) return sanPhamRaw(db, posIds, startUtc, endUtc);
  // Ngày đủ (cất được): đã qua và (khi có cắt giờ) trước ngày bị cắt.
  const lastStored = addDays(todayVn(o.now ?? Date.now()), -1);
  const lastFull = o.cutoffUtc ? addDays(o.end, -1) : o.end;
  const to = lastFull < lastStored ? lastFull : lastStored;
  if (o.start > to) return sanPhamRaw(db, posIds, startUtc, endUtc);
  let good: Set<string>, stored: SanPhamRow[];
  try {
    const [ok, rows] = await db.batch([
      db.prepare(`SELECT d.pos_id, d.day FROM san_pham_ngay_days d WHERE d.pos_id IN (${ph(posIds.length)}) AND d.day>=? AND d.day<=? AND d.sig=?
        AND NOT EXISTS (SELECT 1 FROM san_pham_ngay_dirty x WHERE x.pos_id=d.pos_id AND x.day=d.day)`).bind(...posIds, o.start, to, sanPhamNgaySig()),
      db.prepare(`SELECT s.name, SUM(s.orders) AS orders, SUM(s.qty) AS qty, SUM(s.ret_qty) AS ret_qty, SUM(s.revenue) AS revenue
        FROM san_pham_ngay s JOIN san_pham_ngay_days d ON d.pos_id=s.pos_id AND d.day=s.day AND d.sig=?
        WHERE s.pos_id IN (${ph(posIds.length)}) AND s.day>=? AND s.day<=?
          AND NOT EXISTS (SELECT 1 FROM san_pham_ngay_dirty x WHERE x.pos_id=s.pos_id AND x.day=s.day)
        GROUP BY 1`).bind(sanPhamNgaySig(), ...posIds, o.start, to),
    ]);
    good = new Set((ok.results as { pos_id: string; day: string }[]).map((r) => `${r.pos_id}|${r.day}`));
    stored = rows.results as SanPhamRow[];
  } catch {
    return sanPhamRaw(db, posIds, startUtc, endUtc);
  }
  if (!good.size) return sanPhamRaw(db, posIds, startUtc, endUtc);
  const days: string[] = [];
  for (let d = o.start; d <= to; d = addDays(d, 1)) days.push(d);
  const tailStart = vnDayStartUtc(addDays(to, 1));
  const tail = tailStart < endUtc ? { startUtc: tailStart, endUtc } : null;
  const merged = new Map<string, SanPhamRow>();
  const add = (r: SanPhamRow) => {
    const m = merged.get(r.name);
    if (!m) { merged.set(r.name, { ...r }); return; }
    // SUM của SQLite: bỏ NULL; cả nhóm NULL thì NULL.
    for (const c of COLS) m[c] = (m[c] === null ? r[c] : r[c] === null ? m[c] : Number(m[c]) + Number(r[c])) as number;
  };
  for (const r of stored) add(r);
  for (const r of rawRangesOf(posIds, days, good, tail)) for (const x of await sanPhamRaw(db, r.posIds, r.startUtc, r.endUtc)) add(x);
  return [...merged.values()].sort((a, b) => byCodePoint(a.name, b.name));
}

/** Như câu xu hướng cũ (điểm theo ngày của các tên `names`, xếp theo ngày), ngày đã qua có sổ sạch đọc sổ. */
export async function sanPhamSeriesNhanh(db: D1Database, o: { posIds: string[]; start: string; end: string; names: string[]; now?: number }): Promise<SanPhamPoint[]> {
  const { posIds, names } = o;
  const startUtc = vnDayStartUtc(o.start), endUtc = vnDayStartUtc(addDays(o.end, 1));
  if (!names.length) return [];
  const lastStored = addDays(todayVn(o.now ?? Date.now()), -1);
  const to = o.end < lastStored ? o.end : lastStored;
  if (!posIds.length || o.start > to) return sanPhamSeriesRaw(db, posIds, startUtc, endUtc, names);
  let good: Set<string>, stored: SanPhamPoint[];
  try {
    const [ok, rows] = await db.batch([
      db.prepare(`SELECT d.pos_id, d.day FROM san_pham_ngay_days d WHERE d.pos_id IN (${ph(posIds.length)}) AND d.day>=? AND d.day<=? AND d.sig=?
        AND NOT EXISTS (SELECT 1 FROM san_pham_ngay_dirty x WHERE x.pos_id=d.pos_id AND x.day=d.day)`).bind(...posIds, o.start, to, sanPhamNgaySig()),
      db.prepare(`SELECT s.name, s.day, SUM(s.revenue) AS revenue, SUM(s.qty) AS qty
        FROM san_pham_ngay s JOIN san_pham_ngay_days d ON d.pos_id=s.pos_id AND d.day=s.day AND d.sig=?
        WHERE s.pos_id IN (${ph(posIds.length)}) AND s.day>=? AND s.day<=? AND s.name IN (${ph(names.length)})
          AND NOT EXISTS (SELECT 1 FROM san_pham_ngay_dirty x WHERE x.pos_id=s.pos_id AND x.day=s.day)
        GROUP BY 1,2`).bind(sanPhamNgaySig(), ...posIds, o.start, to, ...names),
    ]);
    good = new Set((ok.results as { pos_id: string; day: string }[]).map((r) => `${r.pos_id}|${r.day}`));
    stored = rows.results as SanPhamPoint[];
  } catch {
    return sanPhamSeriesRaw(db, posIds, startUtc, endUtc, names);
  }
  if (!good.size) return sanPhamSeriesRaw(db, posIds, startUtc, endUtc, names);
  const days: string[] = [];
  for (let d = o.start; d <= to; d = addDays(d, 1)) days.push(d);
  const tailStart = vnDayStartUtc(addDays(to, 1));
  const tail = tailStart < endUtc ? { startUtc: tailStart, endUtc } : null;
  const merged = new Map<string, SanPhamPoint>();
  const add = (r: SanPhamPoint) => {
    const k = `${r.day}|${r.name}`;
    const m = merged.get(k);
    if (!m) { merged.set(k, { ...r }); return; }
    for (const c of ['revenue', 'qty'] as const) m[c] = (m[c] === null ? r[c] : r[c] === null ? m[c] : Number(m[c]) + Number(r[c])) as number;
  };
  for (const r of stored) add(r);
  for (const r of rawRangesOf(posIds, days, good, tail)) for (const x of await sanPhamSeriesRaw(db, r.posIds, r.startUtc, r.endUtc, names)) add(x);
  // Nơi gọi lọc theo tên rồi giữ thứ tự: chỉ cần xếp theo ngày như ORDER BY 2.
  return [...merged.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
