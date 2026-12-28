// Sổ đêm cuộc gọi CSKH (06/12/2026): số cuộc / ghi chú tính sẵn theo ngày VN × người viết × bộ POS, để trang Cuộc gọi đọc sổ
// cho các ngày tới hôm qua và chỉ đọc ghi chú gốc cho hôm nay (và ngày chưa có sổ). Số ra phải GIỐNG HỆT đường cũ (demCuocTheoNgay).
//
// Vì sao không chỉ cất theo từng POS: luật cuộc (calls-rules.ts) chạy trên mọi ghi chú của một người trong ngày ở các POS đang chọn:
// khách POS khác chen giữa thì tách cuộc, "sát nhau", "trùng nội dung", giờ có ghi, quãng trống đều tính trên cả nhóm. Nên số của
// hai POS cộng lại có thể khác số khi chọn cả hai. Sổ cất mỗi (ngày, người) một dòng cho từng TẬP CON các POS người đó có ghi chú
// hôm đó (pos_mask; all_mask = mọi POS người đó có ghi chú). Khi xem với bộ POS S, dòng cần là pos_mask = all_mask & S.
// Người ghi ở nhiều hơn TAP_CON_TOI_DA POS trong một ngày chỉ cất từng POS lẻ + cả nhóm; bộ POS khác thì ngày đó đọc ghi chú gốc.
//
// Ghi chú về trễ (luật "Nguồn về trễ / sửa sau" của plan sổ đêm): trigger trên customer_notes ghi ngày VN (trước hôm nay) của mọi
// ghi chú thêm / sửa / xoá vào calls_daily_dirty. Ngày bẩn đọc ghi chú gốc cho tới khi đêm tính lại đúng ngày đó.
// Đổi công thức đếm: tăng CALLS_DAILY_EPOCH; đổi danh sách POS: chữ ký đổi. Ngày có chữ ký cũ đọc ghi chú gốc tới khi đêm dựng lại.
// Bảng tạo lúc chạy, không thuộc migrations, không thuộc bảng sao lưu.
import { POS } from '@/lib/shared/report-model';
import { addDays, todayVn } from '@/lib/shared/report-time';
import { demCacNgay, docNgay, gomNgay, type DongGhiChu, type NgayNguoi } from '@/lib/reports/calls-count';

/** Tăng khi đổi luật đếm cuộc (calls-rules.ts) hoặc cách gom: mọi ngày đã cất coi như chưa có, đêm dựng lại. */
export const CALLS_DAILY_EPOCH = 1;
/** Cờ app_settings: đã dựng xong mọi ngày cũ với chữ ký hiện tại (để bộ hẹn giờ không phải liệt kê lại mỗi lượt). */
export const CALLS_DAILY_READY_KEY = 'calls_daily_ready';
export const TAP_CON_TOI_DA = 4;

const POS_IDS: readonly string[] = POS.map((p) => p.id);
/** Chữ ký sổ: phiên bản công thức + thứ tự POS (bit của mask theo thứ tự này). */
export const callsDailySig = () => `${CALLS_DAILY_EPOCH}|${POS_IDS.join(',')}`;
const bitOf = (posId: string) => { const i = POS_IDS.indexOf(posId); return i < 0 ? 0 : 2 ** i; };
export const posMask = (posIds: readonly string[]) => posIds.reduce((m, id) => m | bitOf(id), 0);

const tables = new WeakSet<D1Database>();
const VN_DAY = (col: string) => `date(datetime(${col},'+7 hours'))`;
const PAST = (col: string) => `${VN_DAY(col)} < date('now','+7 hours')`;
const MARK = (row: 'NEW' | 'OLD') => `INSERT INTO calls_daily_dirty (day) SELECT ${VN_DAY(`${row}.created_at`)} WHERE ${PAST(`${row}.created_at`)}
  AND NOT EXISTS (SELECT 1 FROM calls_daily_dirty WHERE day=${VN_DAY(`${row}.created_at`)})`;
/** Tạo bảng + trigger đánh dấu ngày bẩn (chỉ bộ dựng đêm gọi; đường xem không tạo gì). */
export async function ensureCallsDailyTables(db: D1Database) {
  if (tables.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS calls_daily (day TEXT NOT NULL, author_key TEXT NOT NULL, pos_mask INTEGER NOT NULL, all_mask INTEGER NOT NULL,
      author_id TEXT, author_name TEXT, notes INTEGER NOT NULL, customers INTEGER NOT NULL, ghi_chu INTEGER NOT NULL, cuoc INTEGER NOT NULL,
      khong_nghe_may INTEGER NOT NULL, goi_duoc INTEGER NOT NULL, theo_gio TEXT NOT NULL, gio_co_ghi INTEGER NOT NULL, quang_trong_phut INTEGER, can_soi INTEGER NOT NULL,
      PRIMARY KEY (day, author_key, pos_mask)) WITHOUT ROWID`),
    db.prepare('CREATE TABLE IF NOT EXISTS calls_daily_days (day TEXT PRIMARY KEY, sig TEXT NOT NULL, built_at TEXT NOT NULL) WITHOUT ROWID'),
    db.prepare('CREATE TABLE IF NOT EXISTS calls_daily_dirty (day TEXT PRIMARY KEY) WITHOUT ROWID'),
    // Chỉ ngày trước hôm nay: hôm nay luôn đọc ghi chú gốc nên không cần đánh dấu (đỡ ghi). Không dùng INSERT OR IGNORE trong trigger:
    // câu upsert ghi chú (ON CONFLICT DO UPDATE) đè cách xử lý trùng của câu trong trigger, nên trùng ngày sẽ làm hỏng cả câu ghi.
    db.prepare(`CREATE TRIGGER IF NOT EXISTS calls_daily_note_insert AFTER INSERT ON customer_notes WHEN ${PAST('NEW.created_at')}
      BEGIN ${MARK('NEW')}; END`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS calls_daily_note_update AFTER UPDATE ON customer_notes WHEN ${PAST('NEW.created_at')} OR ${PAST('OLD.created_at')}
      BEGIN ${MARK('NEW')}; ${MARK('OLD')}; END`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS calls_daily_note_delete AFTER DELETE ON customer_notes WHEN ${PAST('OLD.created_at')}
      BEGIN ${MARK('OLD')}; END`),
  ]);
  tables.add(db);
}

const COLS = ['day', 'author_key', 'pos_mask', 'all_mask', 'author_id', 'author_name', 'notes', 'customers', 'ghi_chu', 'cuoc', 'khong_nghe_may', 'goi_duoc', 'theo_gio', 'gio_co_ghi', 'quang_trong_phut', 'can_soi'] as const;
type DbRow = { [K in (typeof COLS)[number]]: string | number | null };

/** Các tập con cần cất cho một người có ghi chú ở các POS `bits` (mỗi phần tử một bit). */
export function tapCon(bits: number[]): number[] {
  const all = bits.reduce((a, b) => a | b, 0);
  if (bits.length > TAP_CON_TOI_DA) return [...new Set([...bits, all])];
  const out: number[] = [];
  for (let m = 1; m < 2 ** bits.length; m++) out.push(bits.reduce((a, b, i) => (m & (2 ** i) ? a | b : a), 0));
  return out;
}

/** Dòng sổ của một ngày (đã qua) từ ghi chú gốc: mọi người × mọi tập con cần cất. */
export function dongSoNgay(rows: DongGhiChu[], day: string, now: number): DbRow[] {
  const byAuthor = new Map<string, Map<number, DongGhiChu[]>>();
  for (const r of rows) {
    const bit = bitOf(r.posId);
    if (!bit) continue;
    const key = r.authorId ?? '';
    const m = byAuthor.get(key) ?? new Map<number, DongGhiChu[]>();
    byAuthor.set(key, m);
    const l = m.get(bit);
    if (l) l.push(r); else m.set(bit, [r]);
  }
  const out: DbRow[] = [];
  for (const [key, byPos] of byAuthor) {
    const bits = [...byPos.keys()].sort((a, b) => a - b);
    const all = bits.reduce((a, b) => a | b, 0);
    for (const mask of tapCon(bits)) {
      const [r] = gomNgay(bits.filter((b) => mask & b).flatMap((b) => byPos.get(b)!), day, now);
      out.push({
        day, author_key: key, pos_mask: mask, all_mask: all, author_id: key === '' ? null : key, author_name: r.authorName, notes: r.notes, customers: r.customers,
        ghi_chu: r.tong.ghiChu, cuoc: r.tong.cuoc, khong_nghe_may: r.tong.khongNgheMay, goi_duoc: r.tong.goiDuoc, theo_gio: JSON.stringify(r.tong.theoGio),
        gio_co_ghi: r.tong.gioCoGhi, quang_trong_phut: r.tong.quangTrongPhut, can_soi: r.tong.canSoi,
      });
    }
  }
  return out;
}

const cell = (v: string | number | null | undefined) => (v === null || v === undefined ? '\u0000' : String(v));
const sameRow = (a: DbRow, b: DbRow) => COLS.every((c) => cell(a[c]) === cell(b[c]));

/**
 * Dựng lại sổ một ngày đã qua. Bỏ dấu "đã dựng" và dấu bẩn TRƯỚC khi đọc ghi chú: trong lúc ghi (nhiều lô) trang đọc ghi chú gốc,
 * dừng giữa chừng thì ngày vẫn là "chưa dựng"; ghi chú về giữa chừng đánh dấu bẩn lại. Chỉ ghi dòng có số khác.
 */
export async function buildCallsDay(db: D1Database, day: string, now = Date.now()) {
  if (day >= todayVn(now)) return 0;
  await ensureCallsDailyTables(db);
  let writes = 0;
  for (const r of await db.batch([db.prepare('DELETE FROM calls_daily_days WHERE day=?').bind(day), db.prepare('DELETE FROM calls_daily_dirty WHERE day=?').bind(day)])) writes += Number(r.meta?.rows_written ?? 0);
  const fresh = dongSoNgay(await docNgay(db, [...POS_IDS], day, ''), day, now);
  const old = (await db.prepare(`SELECT ${COLS.join(',')} FROM calls_daily WHERE day=?`).bind(day).all<DbRow>()).results;
  const oldMap = new Map(old.map((r) => [`${String(r.author_key)}|${Number(r.pos_mask)}`, r]));
  const statements: D1PreparedStatement[] = [];
  for (const r of fresh) {
    const k = `${String(r.author_key)}|${Number(r.pos_mask)}`;
    const o = oldMap.get(k);
    oldMap.delete(k);
    if (o && sameRow(o, r)) continue;
    statements.push(db.prepare(`INSERT OR REPLACE INTO calls_daily (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})`).bind(...COLS.map((c) => r[c])));
  }
  for (const o of oldMap.values()) statements.push(db.prepare('DELETE FROM calls_daily WHERE day=? AND author_key=? AND pos_mask=?').bind(day, o.author_key, o.pos_mask));
  for (let i = 0; i < statements.length; i += 50) for (const r of await db.batch(statements.slice(i, i + 50))) writes += Number(r.meta?.rows_written ?? 0);
  // Dấu "đã dựng" ghi sau cùng, khi mọi dòng của ngày đã đúng.
  const r = await db.prepare('INSERT OR REPLACE INTO calls_daily_days (day, sig, built_at) VALUES (?,?,?)').bind(day, callsDailySig(), new Date(now).toISOString()).run();
  writes += Number(r.meta?.rows_written ?? 0);
  return writes;
}

/** Ngày đầu tiên có ghi chú (theo chỉ mục pos_id, created_at của từng POS). */
async function firstNoteDay(db: D1Database) {
  const rs = await db.batch(POS_IDS.map((id) => db.prepare('SELECT MIN(created_at) AS t FROM customer_notes WHERE pos_id=?').bind(id)));
  const ts = rs.map((r) => (r.results[0] as { t: string | null } | undefined)?.t).filter((t): t is string => !!t).sort();
  return ts.length ? todayVn(Date.parse(`${ts[0].replace(/Z$/, '')}Z`)) : null;
}

/**
 * Việc đêm: dựng ngày bẩn, hôm qua, rồi lùi dần các ngày cũ chưa có sổ (mới trước cũ sau). more(số dòng đã ghi) = còn được làm tiếp (giờ / ghi của lượt).
 * Trả số dòng ghi. Xong hết ngày cũ thì ghi cờ CALLS_DAILY_READY_KEY để lượt sau chỉ làm ngày bẩn + hôm qua.
 */
export async function buildCallsDailyNightly(db: D1Database, more: (writes: number) => boolean, now = Date.now()) {
  await ensureCallsDailyTables(db);
  const sig = callsDailySig();
  const yesterday = addDays(todayVn(now), -1);
  const [dirty, ready] = await db.batch([
    db.prepare('SELECT day FROM calls_daily_dirty WHERE day<=? ORDER BY day DESC').bind(yesterday),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(CALLS_DAILY_READY_KEY),
  ]);
  const fullDone = (ready.results[0] as { value: string } | undefined)?.value === sig;
  // Đã xong ngày cũ: chỉ soát 14 ngày gần nhất (đêm nào lỡ chưa chạy thì bù); chưa xong: từ hôm qua lùi tới ngày ghi chú đầu tiên.
  const from = fullDone ? addDays(yesterday, -13) : await firstNoteDay(db);
  const built = new Set((await db.prepare('SELECT day FROM calls_daily_days WHERE sig=? AND day>=?').bind(sig, from ?? yesterday).all<{ day: string }>()).results.map((r) => r.day));
  const todo = new Set((dirty.results as { day: string }[]).map((r) => r.day));
  if (from) for (let d = yesterday; d >= from; d = addDays(d, -1)) if (!built.has(d)) todo.add(d);
  let writes = 0, left = 0;
  for (const d of todo) {
    if (!more(writes)) { left++; continue; }
    writes += await buildCallsDay(db, d, now);
  }
  if (!fullDone && !left) {
    const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at WHERE app_settings.value IS NOT excluded.value')
      .bind(CALLS_DAILY_READY_KEY, sig, new Date(now).toISOString()).run();
    writes += Number(r.meta?.rows_written ?? 0);
  }
  return writes;
}

/**
 * Như demCuocTheoNgay (cùng kết quả, cùng thứ tự) nhưng các ngày đã qua có sổ sạch, đúng chữ ký thì đọc sổ.
 * Hôm nay, ngày chưa dựng / bẩn / chữ ký cũ, ngày có người thiếu dòng cho bộ POS này: đọc ghi chú gốc như cũ. Bảng chưa có: đọc gốc hết.
 */
export async function demCuocNhanh(db: D1Database, o: { posIds: string[]; start: string; end: string; authorSql?: string; now?: number }): Promise<NgayNguoi[]> {
  const now = o.now ?? Date.now();
  const authorSql = o.authorSql ?? '';
  const days: string[] = [];
  for (let d = o.start; d <= o.end; d = addDays(d, 1)) days.push(d);
  if (!o.posIds.length) return [];
  const lastStored = addDays(todayVn(now), -1);
  const S = posMask(o.posIds);
  // POS lạ (không có bit) thì sổ không biểu diễn được: đọc gốc.
  if (o.start > lastStored || o.posIds.some((id) => !bitOf(id))) return demCacNgay(db, o.posIds, days, authorSql, now);
  const to = o.end < lastStored ? o.end : lastStored;
  let good: Set<string>;
  let byDay: Map<string, NgayNguoi[]>;
  try {
    const [ok, rows] = await db.batch([
      db.prepare('SELECT d.day FROM calls_daily_days d WHERE d.day>=? AND d.day<=? AND d.sig=? AND NOT EXISTS (SELECT 1 FROM calls_daily_dirty x WHERE x.day=d.day)')
        .bind(o.start, to, callsDailySig()),
      // n = dòng cả nhóm (luôn cất) để biết người nào có ghi chú trong bộ POS này; m = dòng đúng bộ POS (có thể thiếu).
      db.prepare(`SELECT n.day, n.author_key, m.pos_mask AS found, m.author_name, m.notes, m.customers, m.ghi_chu, m.cuoc, m.khong_nghe_may, m.goi_duoc, m.theo_gio, m.gio_co_ghi, m.quang_trong_phut, m.can_soi
        FROM calls_daily n LEFT JOIN calls_daily m ON m.day=n.day AND m.author_key=n.author_key AND m.pos_mask=(n.all_mask & CAST(? AS INTEGER))
        WHERE n.day>=? AND n.day<=? AND n.pos_mask=n.all_mask AND (n.all_mask & CAST(? AS INTEGER))<>0${authorSql}`).bind(S, o.start, to, S),
    ]);
    good = new Set((ok.results as { day: string }[]).map((r) => r.day));
    byDay = new Map();
    for (const r of rows.results as (DbRow & { found: number | null })[]) {
      const day = String(r.day);
      if (!good.has(day)) continue;
      if (r.found === null) { good.delete(day); continue; }
      const x: NgayNguoi = {
        authorId: String(r.author_key), authorName: r.author_name === null ? null : String(r.author_name), day, notes: Number(r.notes), customers: Number(r.customers),
        tong: { ghiChu: Number(r.ghi_chu), cuoc: Number(r.cuoc), khongNgheMay: Number(r.khong_nghe_may), goiDuoc: Number(r.goi_duoc), theoGio: JSON.parse(String(r.theo_gio)) as number[],
          gioCoGhi: Number(r.gio_co_ghi), quangTrongPhut: r.quang_trong_phut === null ? null : Number(r.quang_trong_phut), canSoi: Number(r.can_soi) },
      };
      const l = byDay.get(day);
      if (l) l.push(x); else byDay.set(day, [x]);
    }
  } catch {
    // Chưa có bảng (chưa dựng đêm nào) hay lỗi đọc sổ: đường cũ.
    return demCacNgay(db, o.posIds, days, authorSql, now);
  }
  const rawDays = days.filter((d) => !good.has(d));
  const raw = new Map<string, NgayNguoi[]>();
  for (const r of await demCacNgay(db, o.posIds, rawDays, authorSql, now)) { const l = raw.get(r.day); if (l) l.push(r); else raw.set(r.day, [r]); }
  const cmp = (a: NgayNguoi, b: NgayNguoi) => (a.authorId < b.authorId ? -1 : a.authorId > b.authorId ? 1 : 0);
  return days.flatMap((d) => (good.has(d) ? (byDay.get(d) ?? []).sort(cmp) : raw.get(d) ?? []));
}
