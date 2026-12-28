// Sổ đêm theo giờ (06/12/2026): đơn gom sẵn theo (POS, ngày VN, giờ VN, người bán, Marketer) trong stats_hourly, để các báo cáo
// chia theo giờ đọc sổ cho các ngày trọn tới hôm qua và chỉ quét đơn gốc cho hôm nay (và ngày bị cắt giờ). Số ra phải GIỐNG HỆT đường cũ.
//
// Mỗi dòng giữ hai loại số, mỗi loại theo đúng cột thời gian của báo cáo dùng nó (như stats_daily gộp số theo ngày tạo và ngày chốt):
// - theo GIỜ TẠO ĐƠN (created_at): closed_* = đơn chốt (CLOSED), created_orders = đơn không xoá (số chia), mkt_* = đơn MKT đã chốt
//   (mktClosedSql) → Xu hướng Sale / CSKH / MKT (trend-period.ts) và So cùng kỳ theo giờ (staff-compare-report.ts);
// - theo GIỜ CHỐT (first_closed_at): fc_* = đơn chốt còn lại sau hủy (trạng thái khác 0, 6, 7) → Giờ vàng của Phân tích Sale.
// Người bán và Marketer giữ nguyên NULL (không đổi thành ''), vì bộ lọc team dùng NOT IN phân biệt hai giá trị này.
// Lọc team / người được tính / MKT_STAFF làm lúc đọc (như stats_daily_mkt) nên đổi team không cần dựng lại.
//
// Ngày nào đã có sổ: cờ HOURLY_THROUGH_KEY = "<epoch>|<ngày>" — mọi ngày tới <ngày> đã dựng SAU KHI ngày đó kết thúc. Báo cáo đọc sổ cho
// ngày ≤ min(hôm qua, <ngày>), còn lại đọc đơn gốc; chưa có cờ (hay khác epoch) thì đọc gốc hết như trước.
// Dựng (chỉ ban đêm 22h–06h VN, bộ hẹn giờ gọi hourlyNightly): lần đầu điền các tháng cũ, mới trước cũ sau; sau đó mỗi đêm dựng ngày vừa
// qua cho mọi POS rồi tiến cờ. Hôm nay KHÔNG dựng trong ngày (báo cáo luôn đọc gốc hôm nay), nên đồng bộ 5 phút không ghi thêm dòng nào.
// Trạng thái đơn đổi sau ngày đơn (chốt muộn, hủy, hoàn, xoá): rebuildStats (lib/reports/stats.ts) gọi rebuildHourly cho các (POS, ngày)
// bẩn đã qua — markDirtyOrder đánh dấu ngày tạo và ngày chốt (cũ và mới) của đơn đổi, đúng hai cột thời gian của sổ. Chỉ chạy khi bảng
// đã có (đêm đầu tạo bảng), nên trước đó đồng bộ không tốn thêm gì. Chỉ ghi dòng đổi: UPDATE dòng có sẵn (cột chỉ mục giữ nguyên).
// Bảng tạo lúc chạy, không thuộc migrations, không thuộc bảng sao lưu.
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { CLOSED, NET } from '@/lib/reports/stats';
import { mktClosedSql } from '@/lib/reports/mkt-closed';
import { run } from '@/lib/reports/stats-write';

type Row = Record<string, string | number | null>;

/** Cột số của sổ (đều là số nguyên cộng dồn được qua giờ / ngày / người). */
export const HOURLY_COLUMNS = ['closed_orders', 'closed_net', 'created_orders', 'mkt_orders', 'mkt_net', 'fc_closed', 'fc_net'] as const;
/** Cờ app_settings: "<HOURLY_EPOCH>|<ngày cuối đã có sổ>". Tăng epoch khi đổi cách tính để đêm dựng lại hết. */
export const HOURLY_THROUGH_KEY = 'stats_hourly_through';
export const HOURLY_EPOCH = 1;

const DDL = [
  `CREATE TABLE IF NOT EXISTS stats_hourly (id TEXT PRIMARY KEY NOT NULL, pos_id TEXT NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL,
    seller_id TEXT, marketer_id TEXT, ${HOURLY_COLUMNS.map((c) => `${c} INTEGER NOT NULL DEFAULT 0`).join(', ')}, updated_at TEXT NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS idx_stats_hourly_pos_day ON stats_hourly (pos_id, day)',
];
const schemas = new WeakSet<D1Database>();
/** Tạo bảng nếu chưa có (nhớ riêng từng DB). Chỉ bộ dựng đêm gọi. */
export async function ensureHourlySchema(db: D1Database) {
  if (schemas.has(db)) return;
  for (const sql of DDL) await db.prepare(sql).run();
  schemas.add(db);
}
/** Bảng đã có chưa (đồng bộ chỉ dựng lại ngày bẩn khi đêm đã tạo bảng). */
async function hasTable(db: D1Database) {
  if (schemas.has(db)) return true;
  const r = await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type='table' AND name='stats_hourly'").first();
  if (r) schemas.add(db);
  return !!r;
}

/** Ngày cuối đã có sổ theo epoch hiện tại (đọc thẳng, không nhớ). */
async function readThrough(db: D1Database) {
  try {
    const r = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(HOURLY_THROUGH_KEY).first<{ value: string }>();
    const [epoch, day] = (r?.value ?? '').split('|');
    return epoch === String(HOURLY_EPOCH) && /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day : null;
  } catch { return null; }
}
let through = { value: null as string | null, at: 0 };
/** Ngày cuối báo cáo được đọc sổ (nhớ 1 phút mỗi isolate); null = đọc đơn gốc. */
export async function hourlyThrough(db: D1Database) {
  if (Date.now() - through.at < 60000) return through.value;
  through = { value: await readThrough(db), at: Date.now() };
  return through.value;
}
/** Chỉ cho test: quên cờ đã nhớ. */
export function resetHourlyMemo() { through = { value: null, at: 0 }; }
const setThrough = async (db: D1Database, day: string) => Number((await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at WHERE app_settings.value IS NOT excluded.value')
  .bind(HOURLY_THROUGH_KEY, `${HOURLY_EPOCH}|${day}`, new Date().toISOString()).run()).meta?.rows_written ?? 0);

const DAY = (col: string) => `date(${col},'+7 hours')`;
const HOUR = (col: string) => `CAST(strftime('%H',${col},'+7 hours') AS INTEGER)`;
// Câu dựng lúc gọi (không lúc nạp module): stats.ts nạp file này, CLOSED / NET của stats.ts chưa có khi vòng nạp còn dở.
// Theo giờ tạo đơn: cùng điều kiện với câu gốc của từng báo cáo (CLOSED; status_code<>7; mktClosedSql).
const createdSql = (MKT = mktClosedSql('')) => `SELECT ${DAY('created_at')} AS day, ${HOUR('created_at')} AS hour, seller_id, marketer_id,
    SUM(CASE WHEN ${CLOSED} THEN 1 ELSE 0 END) AS closed_orders, COALESCE(SUM(CASE WHEN ${CLOSED} THEN ${NET} END),0) AS closed_net,
    SUM(CASE WHEN status_code<>7 THEN 1 ELSE 0 END) AS created_orders,
    SUM(CASE WHEN ${MKT} THEN 1 ELSE 0 END) AS mkt_orders, COALESCE(SUM(CASE WHEN ${MKT} THEN ${NET} END),0) AS mkt_net
  FROM raw_pos_orders WHERE pos_id=? AND created_at>=? AND created_at<? GROUP BY 1, 2, 3, 4`;
// Theo giờ chốt: Giờ vàng (sale-analytics.ts) = đơn trạng thái khác 0, 7 trừ đơn hủy (6) → chỉ giữ trạng thái khác 0, 6, 7.
const closedAtSql = () => `SELECT ${DAY('first_closed_at')} AS day, ${HOUR('first_closed_at')} AS hour, seller_id, marketer_id,
    COUNT(*) AS fc_closed, COALESCE(SUM(${NET}),0) AS fc_net
  FROM raw_pos_orders WHERE pos_id=? AND first_closed_at>=? AND first_closed_at<? AND status_code NOT IN (0,6,7) GROUP BY 1, 2, 3, 4`;
const existingSql = `SELECT id, ${HOURLY_COLUMNS.join(',')} FROM stats_hourly WHERE pos_id=? AND day>=? AND day<=?`;

/** Ba câu đọc cho một khoảng ngày VN: đơn theo giờ tạo, đơn theo giờ chốt, dòng sổ đang có. */
export function hourlyReads(db: D1Database, posId: string, range: { start: string; end: string }) {
  const startUtc = vnDayStartUtc(range.start), endUtc = vnDayStartUtc(addDays(range.end, 1));
  return [
    db.prepare(createdSql()).bind(posId, startUtc, endUtc),
    db.prepare(closedAtSql()).bind(posId, startUtc, endUtc),
    db.prepare(existingSql).bind(posId, range.start, range.end),
  ];
}

/** Khóa dòng: JSON để NULL và '' không trùng nhau. */
export const hourlyId = (posId: string, day: string, hour: number, seller: string | null, marketer: string | null) =>
  JSON.stringify([posId, day, hour, seller, marketer]);

/** Câu ghi cho một khoảng ngày từ kết quả hourlyReads: chỉ ghi dòng mới / đổi, xoá dòng không còn. */
export function hourlyStatements(db: D1Database, posId: string, range: { start: string; end: string }, results: { results: unknown[] }[], now: string) {
  const [created, closedAt, existing] = results.map((r) => r.results as Row[]);
  const want = new Map<string, { day: string; hour: number; seller: string | null; marketer: string | null; v: Record<string, number> }>();
  const add = (r: Row, cols: readonly string[]) => {
    if (r.day === null || r.hour === null) return;
    const day = String(r.day), hour = Number(r.hour);
    if (day < range.start || day > range.end) return;
    const seller = r.seller_id === null ? null : String(r.seller_id), marketer = r.marketer_id === null ? null : String(r.marketer_id);
    const id = hourlyId(posId, day, hour, seller, marketer);
    let w = want.get(id);
    if (!w) want.set(id, w = { day, hour, seller, marketer, v: Object.fromEntries(HOURLY_COLUMNS.map((c) => [c, 0])) });
    for (const c of cols) w.v[c] = Number(r[c] ?? 0);
  };
  for (const r of created) add(r, ['closed_orders', 'closed_net', 'created_orders', 'mkt_orders', 'mkt_net']);
  for (const r of closedAt) add(r, ['fc_closed', 'fc_net']);
  const old = new Map(existing.map((r) => [String(r.id), r]));
  const statements: D1PreparedStatement[] = [];
  const cols = HOURLY_COLUMNS.join(',');
  for (const [id, w] of want) {
    const prev = old.get(id);
    old.delete(id);
    const values = HOURLY_COLUMNS.map((c) => w.v[c]);
    if (!prev) statements.push(db.prepare(`INSERT INTO stats_hourly (id,pos_id,day,hour,seller_id,marketer_id,${cols},updated_at) VALUES (?,?,?,?,?,?,${HOURLY_COLUMNS.map(() => '?').join(',')},?)`)
      .bind(id, posId, w.day, w.hour, w.seller, w.marketer, ...values, now));
    else if (HOURLY_COLUMNS.some((c) => Number(prev[c] ?? 0) !== w.v[c]))
      statements.push(db.prepare(`UPDATE stats_hourly SET ${HOURLY_COLUMNS.map((c) => `${c}=?`).join(',')},updated_at=? WHERE id=?`).bind(...values, now, id));
  }
  const gone = [...old.keys()];
  for (let i = 0; i < gone.length; i += 500)
    statements.push(db.prepare('DELETE FROM stats_hourly WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(gone.slice(i, i + 500))));
  return statements;
}

/** Dựng lại sổ cho một (POS, khoảng ngày) từ đơn gốc. Trả về số dòng ghi. */
async function buildRange(db: D1Database, posId: string, range: { start: string; end: string }) {
  const results = await db.batch(hourlyReads(db, posId, range));
  return run(db, hourlyStatements(db, posId, range, results, new Date().toISOString()));
}
/** Dựng sổ cho một (POS, tháng), chỉ các ngày đã qua (hôm nay để đêm sau). */
export async function buildHourlyMonth(db: D1Database, posId: string, month: string, now = Date.now()) {
  await ensureHourlySchema(db);
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), yesterday = addDays(todayVn(now), -1);
  const range = { start: `${month}-01`, end: last < yesterday ? last : yesterday };
  return range.end < range.start ? 0 : buildRange(db, posId, range);
}
/** Dựng sổ một ngày đã qua cho mọi POS. */
export async function buildHourlyDay(db: D1Database, day: string) {
  await ensureHourlySchema(db);
  let writes = 0;
  for (const { id } of (await db.prepare('SELECT id FROM pos_shops ORDER BY id').all<{ id: string }>()).results) writes += await buildRange(db, id, { start: day, end: day });
  return writes;
}

/** Đồng bộ (rebuildStats) gọi: dựng lại các (POS, ngày) bẩn ĐÃ QUA khi bảng đã có. Hôm nay bỏ qua (đêm dựng sau khi hết ngày). */
export async function rebuildHourly(db: D1Database, dirty: Map<string, Set<string>>, now = Date.now()) {
  if (!dirty.size || !await hasTable(db)) return 0;
  const today = todayVn(now);
  let writes = 0;
  for (const [posId, days] of dirty) {
    const sorted = [...days].filter((d) => d < today).sort();
    for (let i = 0; i < sorted.length;) {
      let j = i;
      while (j + 1 < sorted.length && addDays(sorted[j], 1) === sorted[j + 1]) j++;
      writes += await buildRange(db, posId, { start: sorted[i], end: sorted[j] });
      i = j + 1;
    }
  }
  return writes;
}

/** Việc đêm của bộ hẹn giờ (trạng thái job lưu ở đó): điền tháng cũ một lần, rồi dựng từng ngày đã qua chưa có sổ và tiến cờ.
 *  ok() = còn thời gian / hạn mức ghi; save() = lưu job. Trả về số dòng ghi. */
export async function hourlyNightly(db: D1Database, job: { pending: string[] | null; listDay: string | null }, ok: () => boolean, save: () => Promise<void>, now = Date.now()) {
  let writes = 0;
  const yesterday = addDays(todayVn(now), -1);
  let last = await readThrough(db);
  if (last === null) {
    if (job.pending == null || !job.listDay) { job.pending = await hourlyMonths(db, now); job.listDay = todayVn(now); await save(); }
    while (job.pending.length && ok()) {
      const [posId, month] = job.pending[0].split(':');
      writes += await buildHourlyMonth(db, posId, month, now);
      job.pending.shift();
      await save();
    }
    if (job.pending.length) return writes;
    // Mọi ngày trước ngày liệt kê đã dựng sau khi hết ngày (mỗi tháng dựng tới hôm qua của lúc dựng); từ ngày liệt kê dựng từng ngày dưới.
    last = addDays(job.listDay, -1);
    await ensureHourlySchema(db);
    writes += await setThrough(db, last);
  }
  for (let d = addDays(last, 1); d <= yesterday && ok(); d = addDays(d, 1)) {
    writes += await buildHourlyDay(db, d);
    writes += await setThrough(db, d);
  }
  return writes;
}

/** (POS:tháng) phải điền, mới trước cũ sau: từ tháng có đơn tạo sớm nhất của từng POS tới tháng này (giờ chốt luôn sau giờ tạo).
 *  Một câu MIN theo chỉ mục (pos_id, created_at) mỗi POS, không quét cả bảng đơn. */
export async function hourlyMonths(db: D1Database, now = Date.now()) {
  const shops = (await db.prepare('SELECT id FROM pos_shops ORDER BY id').all<{ id: string }>()).results;
  const thisMonth = todayVn(now).slice(0, 7);
  const out: string[] = [];
  for (const { id } of shops) {
    const r = await db.prepare('SELECT MIN(created_at) AS t FROM raw_pos_orders WHERE pos_id=?').bind(id).first<{ t: string | null }>();
    if (!r?.t) continue;
    const t = Date.parse(r.t.endsWith('Z') || r.t.includes('+') ? r.t : `${r.t}Z`);
    if (Number.isNaN(t)) continue;
    for (let mo = todayVn(t).slice(0, 7); mo <= thisMonth; mo = nextMonth(mo)) out.push(`${id}:${mo}`);
  }
  return out.sort((a, b) => b.slice(-7).localeCompare(a.slice(-7)) || a.localeCompare(b));
}
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };

/**
 * Chia một khoảng đọc [fromDay 00:00 VN, endUtc) thành phần đọc sổ (các ngày TRỌN fromDay..lastDay, không quá hôm qua và ngày cờ) và phần đọc
 * đơn gốc [restUtc, endUtc). Ngày bị endUtc cắt giữa chừng và hôm nay luôn đọc gốc. lastDay < fromDay = không đọc sổ.
 */
export function splitHourly(fromDay: string, endUtc: string, through: string, now = Date.now()) {
  const endDay = todayVn(Date.parse(`${endUtc}Z`));
  const lastDay = [addDays(endDay, -1), addDays(todayVn(now), -1), through].sort()[0];
  const restUtc = lastDay >= fromDay ? vnDayStartUtc(addDays(lastDay, 1)) : vnDayStartUtc(fromDay);
  return { lastDay, restUtc };
}

/** Câu đọc sổ cho Xu hướng (trend-period.ts trendQuery, sale / cskh / mkt, theo giờ): cùng cột trả về, cùng thứ tự (ngày, giờ, người),
 *  chỉ trả nhóm có ít nhất một đơn như GROUP BY của câu gốc. `condition` là điều kiện người của bộ phận (không gồm trạng thái). */
export function trendHourlyQuery(dept: 'sale' | 'cskh' | 'mkt', posIds: string[], fromDay: string, toDay: string, condition: string, scopeSql: string, scopeBinds: string[]) {
  const person = dept === 'mkt' ? 'marketer_id' : 'seller_id';
  const [n, value] = dept === 'mkt' ? ['mkt_orders', 'mkt_net'] : ['closed_orders', 'closed_net'];
  const sql = `SELECT o.day AS day, o.hour AS hour, COALESCE(o.${person},'') AS id, SUM(o.${value}) AS value
    FROM stats_hourly o WHERE o.pos_id IN (${posIds.map(() => '?').join(',')}) AND o.day>=? AND o.day<=?${condition}${scopeSql}
    GROUP BY 1,2,3 HAVING SUM(o.${n})>0 ORDER BY 1,2,3`;
  return { sql, binds: [...posIds, fromDay, toDay, ...scopeBinds] };
}
