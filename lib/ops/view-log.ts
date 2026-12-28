// Sổ lượt xem (sổ đêm bước 2, anh Vũ 06/12/2026): ai mở trang nào, chọn kỳ / POS / team nào, bấm hay nhìn thông số nào, báo cáo mất bao lâu.
// Để biết sếp hay xem gì mà tính sẵn ban đêm đúng chỗ. Chỉ cất mã trang, mã thông số và số đếm: không tên khách, không SĐT, không từ khoá tìm.
// Bảng tạo lúc chạy (PC không chạy migration, cùng mẫu staff_profile_cache). Ghi gom trong bộ nhớ, đẩy xuống DB tối đa mỗi phút một lần.
// Mọi hàm ghi nuốt lỗi: sổ hỏng không bao giờ làm hỏng trang đang xem.
import { POS } from '@/lib/shared/report-model';
import { DATE_RE } from '@/lib/shared/report-time';

export const VIEW_LOG_KEEP_DAYS = 180;
export const VIEW_LOG_KINDS = ['open', 'filter', 'metric', 'api'] as const;
export type ViewLogKind = (typeof VIEW_LOG_KINDS)[number];
export type ViewLogRow = { at: string; userId: string; kind: ViewLogKind; view: string; period: string; pos: string; team: string; dept: string; metric: string; ms: number | null; /** Tên thông số tiếng Việt (chữ trên thẻ), chỉ dòng metric. */ label?: string };

const FLUSH_EVERY_MS = 60000;
const FLUSH_MAX_ROWS = 300;
const MAX_MS = 30 * 60000;
const VALID_POS = new Set<string>(POS.map((p) => p.id));

// ---- Lọc đầu vào (trình duyệt tự khai, nên chỉ nhận đúng dạng mã) ----
const code = (v: unknown, max: number, re = /^[a-z0-9][a-z0-9._:-]*$/) => (typeof v === 'string' && v.length <= max && re.test(v) ? v : '');
/** Mã trang: chữ thường, số, gạch ngang (như nhật ký). */
export const cleanView = (v: unknown) => code(v, 40, /^[a-z0-9-]+$/);
/** Kỳ: mã kỳ có sẵn ('month', 'today', 'last-7'...) hoặc 'YYYY-MM-DD..YYYY-MM-DD'. */
export function cleanPeriod(v: unknown): string {
  if (typeof v !== 'string') return '';
  const m = v.match(/^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  if (m) return DATE_RE.test(m[1]) && DATE_RE.test(m[2]) && m[1] <= m[2] ? v : '';
  return code(v, 24, /^[A-Za-z0-9-]+$/);
}
/** POS: chỉ mã POS có thật, sắp theo thứ tự chuẩn; chọn đủ mọi POS (hoặc không chọn) ghi rỗng = tất cả. */
export function cleanPos(v: unknown): string {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const picked = new Set(list.filter((x): x is string => typeof x === 'string' && VALID_POS.has(x)));
  if (!picked.size || picked.size === VALID_POS.size) return '';
  return POS.map((p) => p.id).filter((id) => picked.has(id)).join(',');
}
/** Nhóm: all / sale / cskh, có thể kèm mã team (sale:<mã>). */
export const cleanTeam = (v: unknown) => code(v, 90, /^(all|sale|cskh|mkt)(:[A-Za-z0-9_,-]{1,80})?$/);
/** Bộ phận đang mở ở thanh bên (sale, cskh, mkt...). */
export const cleanDept = (v: unknown) => code(v, 30, /^[a-z0-9-]+$/);
/** Mã thông số: chữ thường không dấu, có thể kèm '#click' / '#seen'. */
export const cleanMetric = (v: unknown) => code(v, 70, /^[a-z0-9][a-z0-9._-]*(#(click|seen))?$/);
/** Tên thông số hiện trên thẻ (để trang Thói quen xem hiện tên tiếng Việt, Đầu não 06/12/2026): bỏ ký tự điều khiển, gộp khoảng trắng, ≤ 60 ký tự. */
export function cleanLabel(v: unknown): string {
  if (typeof v !== 'string') return '';
  return Array.from(v.replace(/\s+/g, ' ').trim()).filter((ch) => ch.charCodeAt(0) >= 32 && !'<>'.includes(ch)).join('').slice(0, 60).trim();
}
/** Đường dẫn API (kind 'api'): chỉ phần đường dẫn, không query. */
export const cleanApiPath = (v: unknown) => code(v, 80, /^\/api\/[a-z0-9/_-]+$/);
export function cleanMs(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.min(MAX_MS, Math.round(n)) : null;
}
/** Kỳ từ tham số của một API báo cáo (preset hoặc start..end). */
export function periodOfParams(p: URLSearchParams): string {
  const s = p.get('start') ?? p.get('from') ?? '', e = p.get('end') ?? p.get('to') ?? '';
  if (DATE_RE.test(s) && DATE_RE.test(e)) return cleanPeriod(`${s}..${e}`);
  return cleanPeriod(p.get('preset') ?? p.get('period') ?? '');
}

/** Một dòng từ thân lời báo của trình duyệt; null khi thiếu trang hay sai kiểu. */
export function rowFromBody(userId: string, body: Record<string, unknown>, now = new Date()): ViewLogRow | null {
  const kind = body.kind;
  if (kind !== 'open' && kind !== 'filter' && kind !== 'metric') return null;
  const view = cleanView(body.view);
  if (!view) return null;
  const f = body.filters && typeof body.filters === 'object' ? (body.filters as Record<string, unknown>) : {};
  const metric = kind === 'metric' ? cleanMetric(body.metric) : '';
  if (kind === 'metric' && !metric) return null;
  return { at: now.toISOString(), userId, kind, view, period: cleanPeriod(f.period), pos: cleanPos(f.posIds), team: cleanTeam(f.team), dept: cleanDept(f.dept), metric, ms: cleanMs(body.ms), label: metric ? cleanLabel(body.label) : '' };
}

// ---- Bảng + ghi gom ----
const ready = new WeakSet<object>();
export async function ensureViewLogTable(db: D1Database) {
  if (ready.has(db)) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS view_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL,
    view TEXT NOT NULL, period TEXT NOT NULL DEFAULT '', pos TEXT NOT NULL DEFAULT '', team TEXT NOT NULL DEFAULT '', dept TEXT NOT NULL DEFAULT '',
    metric TEXT NOT NULL DEFAULT '', ms INTEGER, label TEXT NOT NULL DEFAULT '')`).run();
  // Bảng tạo trước khi có cột tên thông số: thêm cột (một lần).
  const cols = await db.prepare('PRAGMA table_info(view_log)').all<{ name: string }>();
  if (!cols.results.some((c) => c.name === 'label')) await db.prepare("ALTER TABLE view_log ADD COLUMN label TEXT NOT NULL DEFAULT ''").run();
  await db.prepare('CREATE INDEX IF NOT EXISTS view_log_kind_at ON view_log (kind, at)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS view_log_user_at ON view_log (user_id, at)').run();
  ready.add(db);
}

type Buf = { rows: ViewLogRow[]; since: number; prunedDay: string; flushing: Promise<void> | null };
const bufs = new WeakMap<object, Buf>();
const bufOf = (db: D1Database) => { let b = bufs.get(db); if (!b) { b = { rows: [], since: 0, prunedDay: '', flushing: null }; bufs.set(db, b); } return b; };

/** Thêm một dòng vào hàng chờ; tới hạn (1 phút hoặc 300 dòng) thì đẩy xuống DB. Không bao giờ ném lỗi. */
export function logView(db: D1Database, row: ViewLogRow, now = Date.now()): Promise<void> {
  const b = bufOf(db);
  if (!b.rows.length) b.since = now;
  if (b.rows.length < 5000) b.rows.push(row);
  return flushViewLog(db, false, now);
}

/** Đẩy hàng chờ xuống DB (force: đẩy ngay). Một lượt đẩy mỗi lúc; lỗi thì bỏ lượt này, không thử lại. Mỗi ngày xoá dòng quá 180 ngày một lần. */
export function flushViewLog(db: D1Database, force = false, now = Date.now()): Promise<void> {
  const b = bufOf(db);
  if (b.flushing || !b.rows.length || (!force && now - b.since < FLUSH_EVERY_MS && b.rows.length < FLUSH_MAX_ROWS)) return b.flushing ?? Promise.resolve();
  const rows = b.rows;
  b.rows = [];
  b.flushing = (async () => {
    try {
      await insertViewLogRows(db, rows);
      const day = new Date(now).toISOString().slice(0, 10);
      if (b.prunedDay !== day) { b.prunedDay = day; await pruneViewLog(db, now); }
    } catch (error) {
      console.error('view log flush failed', error);
    } finally {
      b.flushing = null;
    }
  })();
  return b.flushing;
}

/** Ghi thẳng các dòng xuống DB (không qua hàng chờ): lượt đẩy hàng chờ và dữ liệu ảo dùng chung. */
export async function insertViewLogRows(db: D1Database, rows: ViewLogRow[]) {
  await ensureViewLogTable(db);
  const stmts: D1PreparedStatement[] = [];
  // 11 cột mỗi dòng, 9 dòng mỗi câu (99 tham số, D1 giới hạn 100).
  for (let i = 0; i < rows.length; i += 9) {
    const part = rows.slice(i, i + 9);
    stmts.push(db.prepare(`INSERT INTO view_log (at,user_id,kind,view,period,pos,team,dept,metric,ms,label) VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?,?,?)').join(',')}`)
      .bind(...part.flatMap((r) => [r.at, r.userId, r.kind, r.view, r.period, r.pos, r.team, r.dept, r.metric, r.ms, r.label ?? ''])));
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
}

/** Xoá dòng cũ hơn 180 ngày. */
export async function pruneViewLog(db: D1Database, now = Date.now(), keepDays = VIEW_LOG_KEEP_DAYS) {
  await ensureViewLogTable(db);
  return db.prepare('DELETE FROM view_log WHERE at<?').bind(new Date(now - keepDays * 86400000).toISOString()).run();
}

// ---- Tổng hợp cho trang Thói quen xem ----
export type HabitData = {
  days: number; userId: string | null; from: string;
  users: { id: string; name: string; opens: number }[];
  pages: { view: string; opens: number; users: number; medianMs: number | null; lastAt: string }[];
  filters: { view: string; period: string; pos: string; team: string; n: number }[];
  metrics: { view: string; metric: string; label: string; clicks: number; seen: number }[];
  slow: { path: string; n: number; p50: number; p90: number; max: number }[];
  hours: { hour: number; n: number }[];
  total: { opens: number; api: number };
};

/** Gom sổ lượt xem trong `days` ngày gần nhất (userId null = mọi người). Chỉ đọc, các câu theo chỉ mục (kind, at). */
export async function viewHabits(db: D1Database, opts: { days: number; userId?: string | null; now?: number }): Promise<HabitData> {
  await ensureViewLogTable(db);
  const days = [7, 30, 90].includes(opts.days) ? opts.days : 30;
  const from = new Date((opts.now ?? Date.now()) - days * 86400000).toISOString();
  const who = opts.userId ? ' AND user_id=?' : '';
  const b = (kind: string) => (opts.userId ? [kind, from, opts.userId] : [kind, from]);
  const q = <T,>(sql: string, binds: unknown[]) => db.prepare(sql).bind(...binds).all<T>().then((r) => r.results);
  const pct = (alias: string) => `WITH x AS (SELECT ${alias} AS k, ms, ROW_NUMBER() OVER (PARTITION BY ${alias} ORDER BY ms) AS rn, COUNT(*) OVER (PARTITION BY ${alias}) AS n
    FROM view_log WHERE kind=? AND at>=?${who} AND ms IS NOT NULL)
    SELECT k, MAX(n) AS n, MAX(CASE WHEN rn=(n+1)/2 THEN ms END) AS p50, MAX(CASE WHEN rn=(n*9+9)/10 THEN ms END) AS p90, MAX(ms) AS mx FROM x GROUP BY k`;
  const [users, pages, pageMs, filters, metrics, slow, hours] = await Promise.all([
    q<{ id: string; name: string | null; opens: number }>(`SELECT v.user_id AS id, MAX(u.name) AS name, COUNT(*) AS opens FROM view_log v LEFT JOIN users u ON u.id=v.user_id
      WHERE v.kind='open' AND v.at>=? GROUP BY v.user_id ORDER BY opens DESC LIMIT 100`, [from]),
    q<{ view: string; opens: number; users: number; lastAt: string }>(`SELECT view, COUNT(*) AS opens, COUNT(DISTINCT user_id) AS users, MAX(at) AS lastAt FROM view_log
      WHERE kind=? AND at>=?${who} GROUP BY view ORDER BY opens DESC LIMIT 40`, b('open')),
    q<{ k: string; p50: number }>(pct('view'), b('open')),
    q<{ view: string; period: string; pos: string; team: string; n: number }>(`SELECT view, period, pos, team, COUNT(*) AS n FROM view_log
      WHERE kind IN ('open','filter') AND at>=?${who} GROUP BY view, period, pos, team ORDER BY n DESC LIMIT 40`, opts.userId ? [from, opts.userId] : [from]),
    q<{ view: string; metric: string; label: string | null; clicks: number; seen: number }>(`SELECT view, CASE WHEN instr(metric,'#')>0 THEN substr(metric,1,instr(metric,'#')-1) ELSE metric END AS metric,
      MAX(label) AS label, SUM(metric NOT LIKE '%#seen') AS clicks, SUM(metric LIKE '%#seen') AS seen FROM view_log WHERE kind=? AND at>=?${who} GROUP BY 1,2 ORDER BY clicks DESC, seen DESC LIMIT 40`, b('metric')),
    q<{ k: string; n: number; p50: number; p90: number; mx: number }>(pct('view'), b('api')),
    q<{ hour: string; n: number }>(`SELECT strftime('%H', at, '+7 hours') AS hour, COUNT(*) AS n FROM view_log WHERE kind=? AND at>=?${who} GROUP BY 1`, b('open')),
  ]);
  const ms = new Map(pageMs.map((r) => [r.k, Number(r.p50)]));
  const byHour = new Map(hours.map((h) => [Number(h.hour), Number(h.n)]));
  const api = slow.reduce((s, r) => s + Number(r.n), 0);
  return {
    days, userId: opts.userId ?? null, from,
    users: users.map((u) => ({ id: u.id, name: u.name ?? 'Tài khoản đã xoá', opens: Number(u.opens) })),
    pages: pages.map((p) => ({ view: p.view, opens: Number(p.opens), users: Number(p.users), medianMs: ms.get(p.view) ?? null, lastAt: p.lastAt })),
    filters: filters.map((f) => ({ ...f, n: Number(f.n) })),
    metrics: metrics.map((m) => ({ ...m, label: m.label || m.metric, clicks: Number(m.clicks), seen: Number(m.seen) })),
    slow: slow.map((s) => ({ path: s.k, n: Number(s.n), p50: Number(s.p50), p90: Number(s.p90), max: Number(s.mx) })).sort((a, z) => z.p90 - a.p90).slice(0, 30),
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, n: byHour.get(hour) ?? 0 })),
    total: { opens: hours.reduce((s, h) => s + Number(h.n), 0), api },
  };
}
