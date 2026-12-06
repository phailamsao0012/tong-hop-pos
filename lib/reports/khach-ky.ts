// Số khách kỳ đang chạy tính sẵn (sổ đêm, Đầu não duyệt cách C' 06/12/2026). Số khách = SĐT KHÁC NHAU nên không cộng ngày / người được:
// mỗi đêm dựng TẬP khách của tuần này và tháng này (theo POS × phạm vi Tất cả / Sale / CSKH × khách có đơn / khách có đơn chốt) và số đếm
// sẵn. Lượt đồng bộ ghi lại mọi (POS, SĐT) có đơn đổi sau lúc dựng (khach_ky_doi). Khi xem kỳ đang chạy:
//   số = đếm sẵn − SĐT đổi đang nằm trong tập + SĐT đổi đếm lại thẳng từ đơn gốc trong kỳ.
// Đúng tuyệt đối với đơn gốc vì mọi lần ghi raw_pos_orders đều qua đồng bộ (lib/pancake/sync.ts orderStatements) và đều đánh dấu SĐT.
// Đổi team (dấu team khác lúc dựng), kỳ mới chưa dựng, có lọc người / chi nhánh / nhóm hàng / trạng thái, hoặc đường này đã tắt: đọc đơn gốc.
// Tập chỉ để đếm: không xuất ra báo cáo, không sao lưu (không thuộc BACKUP_TABLES), kỳ cũ xoá ngay khi dựng kỳ mới.
import { CLOSED, revenueDate } from '@/lib/reports/stats';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { weekStart } from '@/lib/shared/periods';
import { countedFilter, teamFilter } from '@/lib/teams/team';
import type { DirtyCustomers } from '@/lib/reports/customer-stats';

export const KHACH_KY_META = 'khach_ky_meta';
export const KINDS = ['week', 'month'] as const;
export const SCOPES = ['all', 'sale', 'cskh'] as const;
export type Kind = (typeof KINDS)[number];
export type Scope = (typeof SCOPES)[number];
/** counts[kind][pos][scope] = [khách có đơn, khách có đơn chốt] lúc dựng. */
export type KhachKyMeta = { builtAt: string; buildDay: string; periods: Record<Kind, string>; sig: string; counts: Record<Kind, Record<string, Partial<Record<Scope, [number, number]>>>>; nights: number; off?: string };

const tables = new WeakSet<D1Database>();
export async function ensureKhachKyTables(db: D1Database) {
  if (tables.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS khach_ky_tap (kind TEXT NOT NULL, period TEXT NOT NULL, pos_id TEXT NOT NULL, scope TEXT NOT NULL, closed INTEGER NOT NULL,
      phone TEXT NOT NULL, PRIMARY KEY (kind, period, pos_id, scope, closed, phone)) WITHOUT ROWID`),
    db.prepare('CREATE TABLE IF NOT EXISTS khach_ky_doi (pos_id TEXT NOT NULL, phone TEXT NOT NULL, PRIMARY KEY (pos_id, phone)) WITHOUT ROWID'),
  ]);
  tables.add(db);
}

/** Điều kiện đúng như câu đếm khách của Tổng quan (lib/reports/overview-report.ts customerWhere, không lọc người / nhóm hàng / trạng thái). */
const scopeSql = (scope: Scope, a = 'o.') => teamFilter(`${a}seller_id`, scope, true, null) + countedFilter(`${a}seller_id`);
const baseSql = (a = 'o.') => `${a}phone IS NOT NULL AND ${a}phone<>'' AND ${a}status_code<>7`;
const closedSql = (a = 'o.') => ` AND ${a}${CLOSED}`;
export const periodStart = (kind: Kind, day: string) => (kind === 'week' ? weekStart(day) : `${day.slice(0, 7)}-01`);

/** Dấu team: câu lọc của từng phạm vi + danh sách người lọt qua. Đổi team / tên / ống kính MKT là dấu đổi. */
export async function teamSig(db: D1Database) {
  const parts = await db.batch(SCOPES.map((s) => db.prepare(`SELECT GROUP_CONCAT(seller_id, ',') AS ids FROM (SELECT seller_id FROM (SELECT user_id AS seller_id FROM pos_users
    UNION SELECT pos_user_id FROM hr_pos_team) o WHERE 1=1${scopeSql(s)} ORDER BY seller_id)`)));
  const text = SCOPES.map((s, i) => `${scopeSql(s)}|${String((parts[i].results[0] as { ids: string | null } | undefined)?.ids ?? '')}`).join('\n');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return `${text.length}:${h.toString(16)}`;
}

export async function readKhachKyMeta(db: D1Database): Promise<KhachKyMeta | null> {
  try {
    const r = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KHACH_KY_META).first<{ value: string }>();
    return r?.value ? (JSON.parse(r.value) as KhachKyMeta) : null;
  } catch { return null; }
}
async function writeMeta(db: D1Database, meta: KhachKyMeta) {
  const r = await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(KHACH_KY_META, JSON.stringify(meta), new Date().toISOString()).run();
  return Number(r.meta?.rows_written ?? 1);
}

/** Lượt đồng bộ gọi sau khi ghi đơn: ghi (POS, SĐT) có đơn đổi. Chưa dựng lần nào thì bỏ qua. */
export async function markKhachKyDirty(db: D1Database, dirty: DirtyCustomers) {
  const rows = [...dirty].flatMap(([pos, phones]) => [...phones].filter(Boolean).map((p) => [pos, p] as const));
  if (!rows.length) return 0;
  const meta = await readKhachKyMeta(db);
  if (!meta || meta.off) return 0;
  await ensureKhachKyTables(db);
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40);
    statements.push(db.prepare(`INSERT OR IGNORE INTO khach_ky_doi (pos_id, phone) VALUES ${chunk.map(() => '(?,?)').join(',')}`).bind(...chunk.flat()));
  }
  let writes = 0;
  for (let i = 0; i < statements.length; i += 50) for (const r of await db.batch(statements.slice(i, i + 50))) writes += Number(r.meta?.rows_written ?? 0);
  return writes;
}

/** Dựng lại tập tuần này + tháng này (ban đêm). Xoá danh sách SĐT đổi TRƯỚC khi đọc đơn gốc, nên đơn đổi giữa chừng vẫn được đánh dấu lại. */
export async function buildKhachKy(db: D1Database, now = new Date()) {
  await ensureKhachKyTables(db);
  const old = await readKhachKyMeta(db);
  const today = todayVn(now.getTime());
  const sig = await teamSig(db);
  let writes = 0;
  const run = async (s: D1PreparedStatement[]) => { for (const r of await db.batch(s)) writes += Number(r.meta?.rows_written ?? 0); };
  await run([db.prepare('DELETE FROM khach_ky_doi')]);
  const meta: KhachKyMeta = { builtAt: now.toISOString(), buildDay: today, periods: { week: '', month: '' }, sig, counts: { week: {}, month: {} }, nights: (old?.nights ?? 0) + 1, ...(old?.off ? { off: old.off } : {}) };
  const endUtc = vnDayStartUtc(addDays(today, 1));
  for (const kind of KINDS) {
    const period = periodStart(kind, today), startUtc = vnDayStartUtc(period);
    meta.periods[kind] = period;
    const steps: D1PreparedStatement[] = [db.prepare('DELETE FROM khach_ky_tap WHERE kind=? AND period<>?').bind(kind, period)];
    for (const scope of SCOPES) for (const closed of [0, 1]) {
      const where = `o.created_at>=? AND o.created_at<? AND ${baseSql()}${scopeSql(scope)}${closed ? closedSql() : ''}`;
      steps.push(
        db.prepare(`DELETE FROM khach_ky_tap WHERE kind=? AND period=? AND scope=? AND closed=? AND (pos_id, phone) NOT IN (SELECT o.pos_id, o.phone FROM raw_pos_orders o WHERE ${where})`)
          .bind(kind, period, scope, closed, startUtc, endUtc),
        db.prepare(`INSERT OR IGNORE INTO khach_ky_tap (kind, period, pos_id, scope, closed, phone) SELECT DISTINCT ?, ?, o.pos_id, ?, ?, o.phone FROM raw_pos_orders o WHERE ${where}`)
          .bind(kind, period, scope, closed, startUtc, endUtc),
      );
    }
    await run(steps);
    const counts = await db.prepare('SELECT pos_id, scope, closed, COUNT(*) AS n FROM khach_ky_tap WHERE kind=? AND period=? GROUP BY 1,2,3').bind(kind, period).all<{ pos_id: string; scope: Scope; closed: number; n: number }>();
    for (const r of counts.results) {
      const cell = ((meta.counts[kind][r.pos_id] ??= {})[r.scope] ??= [0, 0]);
      cell[r.closed ? 1 : 0] = Number(r.n);
    }
  }
  writes += await writeMeta(db, meta);
  return writes;
}

/** Tắt hẳn đường tính sẵn (đối chiếu đêm thấy lệch trong 7 đêm đầu). Không tự bật lại. */
export async function turnOffKhachKy(db: D1Database, reason: string) {
  const meta = await readKhachKyMeta(db);
  if (!meta || meta.off) return 0;
  return writeMeta(db, { ...meta, off: reason });
}

export type KhachKyQuery = { posIds: string[]; start: string; end: string; team: string; plain: boolean; today?: string };
/** Số khách theo POS của kỳ đang chạy (tuần này / tháng này tới hôm nay) từ tập tính sẵn; null = không dùng được, nơi gọi đọc đơn gốc. */
export async function khachKyCounts(db: D1Database, q: KhachKyQuery, opts: { ignoreOff?: boolean } = {}): Promise<Map<string, { all: number; closed: number }> | null> {
  if (!q.plain || !(SCOPES as readonly string[]).includes(q.team) || !q.posIds.length) return null;
  const today = q.today ?? todayVn();
  if (q.end !== today) return null;
  const kind = KINDS.find((k) => periodStart(k, today) === q.start);
  if (!kind) return null;
  const meta = await readKhachKyMeta(db);
  if (!meta || (meta.off && !opts.ignoreOff) || meta.periods[kind] !== q.start || meta.buildDay > today) return null;
  if ((await teamSig(db)) !== meta.sig) return null;
  const scope = q.team as Scope;
  const ph = q.posIds.map(() => '?').join(',');
  const startUtc = vnDayStartUtc(q.start), endUtc = vnDayStartUtc(addDays(q.end, 1));
  const recount = (closed: boolean) => db.prepare(`SELECT o.pos_id, COUNT(DISTINCT o.phone) AS n FROM khach_ky_doi d JOIN raw_pos_orders o ON o.pos_id=d.pos_id AND o.phone=d.phone
    WHERE d.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${baseSql()}${scopeSql(scope)}${closed ? closedSql() : ''} GROUP BY 1`).bind(...q.posIds, startUtc, endUtc);
  const [inter, all, closed] = await db.batch([
    db.prepare(`SELECT t.pos_id, t.closed, COUNT(*) AS n FROM khach_ky_doi d JOIN khach_ky_tap t ON t.kind=? AND t.period=? AND t.pos_id=d.pos_id AND t.scope=? AND t.phone=d.phone
      WHERE d.pos_id IN (${ph}) GROUP BY 1,2`).bind(kind, q.start, scope, ...q.posIds),
    recount(false), recount(true),
  ]);
  const out = new Map<string, { all: number; closed: number }>();
  for (const pos of q.posIds) {
    const c = meta.counts[kind][pos]?.[scope] ?? [0, 0];
    out.set(pos, { all: c[0], closed: c[1] });
  }
  for (const r of inter.results as { pos_id: string; closed: number; n: number }[]) { const c = out.get(r.pos_id); if (c) { if (r.closed) c.closed -= Number(r.n); else c.all -= Number(r.n); } }
  for (const r of all.results as { pos_id: string; n: number }[]) { const c = out.get(r.pos_id); if (c) c.all += Number(r.n); }
  for (const r of closed.results as { pos_id: string; n: number }[]) { const c = out.get(r.pos_id); if (c) c.closed += Number(r.n); }
  for (const [pos, c] of out) if (!c.all && !c.closed) out.delete(pos);
  return out;
}

/** Đếm thẳng đơn gốc, đúng câu Tổng quan (để đối chiếu đêm và test). */
export async function khachKyFromRaw(db: D1Database, posIds: string[], scope: Scope, start: string, end: string) {
  const ph = posIds.map(() => '?').join(',');
  const startUtc = vnDayStartUtc(start), endUtc = vnDayStartUtc(addDays(end, 1));
  const q = (closed: boolean) => db.prepare(`SELECT o.pos_id, COUNT(DISTINCT o.phone) AS n FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<?
    AND ${baseSql()}${scopeSql(scope)}${closed ? closedSql() : ''} GROUP BY 1`).bind(...posIds, startUtc, endUtc);
  const [all, closed] = await db.batch([q(false), q(true)]);
  const out = new Map<string, { all: number; closed: number }>();
  for (const r of all.results as { pos_id: string; n: number }[]) out.set(r.pos_id, { all: Number(r.n), closed: 0 });
  for (const r of closed.results as { pos_id: string; n: number }[]) { const c = out.get(r.pos_id) ?? { all: 0, closed: 0 }; c.closed = Number(r.n); out.set(r.pos_id, c); }
  return out;
}

export type KhachKyCheck = { ok: boolean; nights: number; off?: string; checked: string[]; lech: { kind: Kind; scope: Scope; posId: string; so: [number, number]; goc: [number, number] }[] };
/** Đối chiếu đêm: số từ tập (kể cả SĐT đổi trong ngày) so với đếm thẳng đơn gốc, mọi POS, mọi phạm vi, kỳ còn chạy. Chưa dựng lần nào thì null. */
export async function checkKhachKy(db: D1Database, posIds: string[], today: string): Promise<KhachKyCheck | null> {
  const meta = await readKhachKyMeta(db);
  if (!meta) return null;
  const out: KhachKyCheck = { ok: true, nights: meta.nights, ...(meta.off ? { off: meta.off } : {}), checked: [], lech: [] };
  for (const kind of KINDS) {
    const start = periodStart(kind, today);
    if (meta.periods[kind] !== start) continue;
    for (const scope of SCOPES) {
      const so = await khachKyCounts(db, { posIds, start, end: today, team: scope, plain: true, today }, { ignoreOff: true });
      if (!so) continue;
      out.checked.push(`${kind}:${scope}`);
      const goc = await khachKyFromRaw(db, posIds, scope, start, today);
      for (const pos of new Set([...so.keys(), ...goc.keys()])) {
        const a = so.get(pos) ?? { all: 0, closed: 0 }, b = goc.get(pos) ?? { all: 0, closed: 0 };
        if (a.all !== b.all || a.closed !== b.closed) out.lech.push({ kind, scope, posId: pos, so: [a.all, a.closed], goc: [b.all, b.closed] });
      }
    }
  }
  out.ok = out.lech.length === 0;
  out.lech = out.lech.slice(0, 20);
  return out;
}
