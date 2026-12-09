// Bảng nhớ Hồ sơ nhân sự (anh Vũ 04/12/2026 8h14: "đừng chờ đến khi t ấn vào mới tính toán ... tính sẵn các bộ lọc đơn giản";
// plan docs/plans/2026-12-04-ho-so-tinh-san). Mỗi người một dòng staff_profile_cache, tính ban đêm (03h15–05h00 giờ VN, sau sao lưu 02h30):
// - hồ sơ chính (mọi POS) như lib/reports/staff-profile.ts;
// - "sổ ngày": mỗi ngày × mỗi POS các số cộng được (DT chốt, đơn chốt, đơn lên, đơn lên đã chốt, hủy, xoá), tới hết hôm qua;
// - sản phẩm theo ngày × POS (đã bỏ quà tặng).
// Khi bấm: khối "Theo kỳ" cộng sổ ngày trong bộ nhớ cho mọi kỳ và mọi lựa chọn POS; LIVE_DAYS ngày gần nhất tới hôm nay đọc lại bảng ngày
// lúc bấm (đơn tạo hôm qua có thể chốt muộn), nên số giống hệt cách tính lúc bấm (lib/reports/staff-profile-period.ts).
// Hồ sơ chính trả bản tính sẵn kèm giờ tính, trình duyệt gọi lại ?fresh=1 để tính lại và ghi đè.
// Bảng trống, hỏng, khác phiên bản hay bảng ngày đang dựng lại: tính như cũ. Công tắc THP_PROFILE_CACHE=0 tắt hẳn.
import { addDays, todayVn, VN_OFFSET_HOURS } from '@/lib/shared/report-time';
import { loadSharedBooks, pickPos, profileBasics, profilePeople, staffProfile, type ProfileDept, type SharedBooks, type StaffProfile } from '@/lib/reports/staff-profile';
import { periodBody, prevRange, type PeriodSums, type StaffProfilePeriod } from '@/lib/reports/staff-profile-period';
import { revenueStatsReady } from '@/lib/reports/stats';

export const PROFILE_CACHE_VERSION = 1;
export const PROFILE_CACHE_STATE_KEY = 'staff_profile_cache_state';
/** Số ngày gần nhất của sổ (tính tới hết up_to) luôn đọc lại lúc bấm, cộng thêm mọi ngày sau up_to (hôm nay). */
export const LIVE_DAYS = 3;
/** Bản tính sẵn cũ hơn chừng này ngày thì bỏ, tính như cũ (việc đêm hỏng nhiều đêm liền). */
const STALE_DAYS = 7;
const CC = 'confirmed_orders+shipping_orders+delivered_orders+returned_orders';
const NIGHT_FROM = '03:15', NIGHT_TO = '05:00';

/** [ngày, POS, DT chốt, đơn chốt, đơn lên, đơn lên đã chốt, hủy, xoá]. MKT: [ngày, POS, doanh số, đơn, đơn, đơn, 0, 0]. */
export type LedgerRow = [string, string, number, number, number, number, number, number];
/** [ngày, POS, tên sản phẩm (đã TRIM), số lượng, tiền]. */
export type ProductRow = [string, string, string, number, number];
export type ProfileCacheBody = { name: string; dept: ProfileDept; account: string[]; profile: StaffProfile; ledger: LedgerRow[]; products: ProductRow[] };
export type ProfileCacheRow = { id: string; builtDay: string; upTo: string; computedAt: string; body: ProfileCacheBody };

export const profileCacheOn = (env: { THP_PROFILE_CACHE?: string }) => env.THP_PROFILE_CACHE !== '0';

const tableReady = new WeakSet<object>();
/** PC không tự chạy migration (drizzle/0056): tạo bảng lúc chạy, một lần mỗi DB. */
export async function ensureProfileCacheTable(db: D1Database) {
  if (tableReady.has(db)) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS staff_profile_cache (id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL, built_day TEXT NOT NULL,
    up_to TEXT NOT NULL, computed_at TEXT NOT NULL, body TEXT NOT NULL)`).run();
  tableReady.add(db);
}

/** Thâm niên + huy hiệu cả công ty, nhớ 10 phút mỗi DB (API và việc đêm dùng chung). */
const booksMemo = new WeakMap<object, { day: string; at: number; p: Promise<SharedBooks> }>();
export function sharedBooksMemo(db: D1Database, today: string, ttlMs = 10 * 60000) {
  const m = booksMemo.get(db);
  if (m && m.day === today && Date.now() - m.at < ttlMs) return m.p;
  const p = loadSharedBooks(db, today);
  booksMemo.set(db, { day: today, at: Date.now(), p });
  p.catch(() => booksMemo.delete(db));
  return p;
}

/** Sổ ngày + sản phẩm của một người trong [from, to]; posIds rỗng = mọi POS. Cùng bảng và điều kiện với cách tính lúc bấm. */
export async function ledgerRows(db: D1Database, id: string, dept: ProfileDept, from: string, to: string, posIds: string[] = []) {
  const posSql = posIds.length ? `pos_id IN (${posIds.map(() => '?').join(',')}) AND ` : '';
  if (dept === 'mkt') {
    const r = await db.prepare(`SELECT day, pos_id, SUM(net) AS net, SUM(orders) AS orders FROM stats_daily_mkt
      WHERE ${posSql}day>=? AND day<=? AND marketer_id=? GROUP BY day, pos_id`).bind(...posIds, from, to, id).all<{ day: string; pos_id: string; net: number; orders: number }>();
    const ledger = r.results.map((x): LedgerRow => [x.day, x.pos_id, Number(x.net), Number(x.orders), Number(x.orders), Number(x.orders), 0, 0]);
    return { ledger, products: [] as ProductRow[] };
  }
  const [a, b] = await db.batch([
    db.prepare(`SELECT day, pos_id, SUM(closed_net) AS net, SUM(closed_orders) AS closed, SUM(orders) AS orders, SUM(${CC}) AS cc,
        SUM(cancelled_orders) AS cancelled, SUM(deleted_orders) AS deleted
      FROM stats_daily WHERE ${posSql}day>=? AND day<=? AND seller_id=? GROUP BY day, pos_id`).bind(...posIds, from, to, id),
    db.prepare(`SELECT day, pos_id, TRIM(name) AS name, SUM(closed_quantity) AS quantity, SUM(closed_total) AS total FROM stats_daily_seller_product
      WHERE ${posSql}day>=? AND day<=? AND seller_id=? AND closed_quantity>0 AND LOWER(TRIM(name)) NOT LIKE 'quà tặng%' GROUP BY 1, 2, 3`).bind(...posIds, from, to, id),
  ]);
  const ledger = (a.results as { day: string; pos_id: string; net: number; closed: number; orders: number; cc: number; cancelled: number; deleted: number }[])
    .map((x): LedgerRow => [x.day, x.pos_id, Number(x.net), Number(x.closed), Number(x.orders), Number(x.cc), Number(x.cancelled), Number(x.deleted)]);
  const products = (b.results as { day: string; pos_id: string; name: string; quantity: number; total: number }[])
    .map((x): ProductRow => [x.day, x.pos_id, x.name, Number(x.quantity), Number(x.total)]);
  return { ledger, products };
}

export async function readProfileCache(db: D1Database, id: string): Promise<ProfileCacheRow | null> {
  try {
    const r = await db.prepare('SELECT id, version, built_day, up_to, computed_at, body FROM staff_profile_cache WHERE id=?').bind(id)
      .first<{ id: string; version: number; built_day: string; up_to: string; computed_at: string; body: string }>();
    if (!r || Number(r.version) !== PROFILE_CACHE_VERSION) return null;
    const body = JSON.parse(r.body) as ProfileCacheBody;
    if (!body || !Array.isArray(body.ledger) || !Array.isArray(body.products) || !Array.isArray(body.account) || !body.profile) return null;
    return { id: r.id, builtDay: r.built_day, upTo: r.up_to, computedAt: r.computed_at, body };
  } catch {
    // Chưa có bảng, JSON hỏng: tính như cũ.
    return null;
  }
}

/** Tính và ghi bản tính sẵn của một người (sổ tới hết hôm qua). null khi bảng ngày đang dựng lại (không lưu số nửa cũ nửa mới). */
export async function buildProfileCache(db: D1Database, id: string, today: string, shared?: SharedBooks, now = new Date()) {
  if (!(await revenueStatsReady(db))) return null;
  await ensureProfileCacheTable(db);
  const upTo = addDays(today, -1);
  const basics = await profileBasics(db, id, today);
  const profile = await staffProfile(db, id, today, [], shared ?? await sharedBooksMemo(db, today));
  const { ledger, products } = await ledgerRows(db, id, basics.dept, '', upTo);
  const body: ProfileCacheBody = { name: basics.name, dept: basics.dept, account: basics.account, profile, ledger, products };
  const computedAt = now.toISOString();
  await db.prepare(`INSERT INTO staff_profile_cache (id,version,built_day,up_to,computed_at,body) VALUES (?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version, built_day=excluded.built_day, up_to=excluded.up_to, computed_at=excluded.computed_at, body=excluded.body`)
    .bind(id, PROFILE_CACHE_VERSION, today, upTo, computedAt, JSON.stringify(body)).run();
  return { id, builtDay: today, upTo, computedAt, body } satisfies ProfileCacheRow;
}

/** Hồ sơ chính từ bản tính sẵn: chỉ khi tính trong hôm nay và không chọn POS riêng (chọn POS thì xếp hạng phải tính lại). */
export function profileFromCache(row: ProfileCacheRow, today: string, pick: string[]): StaffProfile | null {
  if (row.builtDay !== today || pickPos(row.body.account, pick).posSel.length) return null;
  return { ...row.body.profile, cache: { at: row.computedAt } };
}

const ZERO: PeriodSums = { net: 0, closedOrders: 0, orders: 0, createdClosed: 0, cancelled: 0, deleted: 0 };

/** Khối "Theo kỳ" từ sổ ngày + LIVE_DAYS ngày gần nhất đọc lại lúc bấm. null = tính như cũ. */
export async function periodFromCache(db: D1Database, row: ProfileCacheRow, start: string, end: string, today: string, pick: string[] = []): Promise<StaffProfilePeriod | null> {
  if (row.upTo < addDays(today, -STALE_DAYS) || !(await revenueStatsReady(db))) return null;
  const { name, dept, account } = row.body;
  const { posIds, posSel } = pickPos(account, pick);
  const inPos = new Set(posIds);
  const prev = prevRange(start, end);
  const liveFrom = addDays(row.upTo, -(LIVE_DAYS - 1));
  const lo = prev.start < start ? prev.start : start;
  const live = end >= liveFrom ? await ledgerRows(db, row.id, dept, lo > liveFrom ? lo : liveFrom, end, posIds) : { ledger: [] as LedgerRow[], products: [] as ProductRow[] };
  const ledger = [...row.body.ledger.filter((r) => r[0] < liveFrom && inPos.has(r[1])), ...live.ledger];
  const sums = (s: string, e: string): PeriodSums => {
    const out = { ...ZERO };
    for (const r of ledger) if (r[0] >= s && r[0] <= e) { out.net += r[2]; out.closedOrders += r[3]; out.orders += r[4]; out.createdClosed += r[5]; out.cancelled += r[6]; out.deleted += r[7]; }
    return out;
  };
  const daily = (s: string, e: string) => {
    const by = new Map<string, { day: string; net: number; orders: number }>();
    for (const r of ledger) if (r[0] >= s && r[0] <= e) {
      const d = by.get(r[0]) ?? by.set(r[0], { day: r[0], net: 0, orders: 0 }).get(r[0])!;
      d.net += r[2]; d.orders += r[3];
    }
    return [...by.values()];
  };
  let products: { name: string; quantity: number; total: number }[] = [];
  if (dept !== 'mkt') {
    const by = new Map<string, { name: string; quantity: number; total: number }>();
    for (const p of [...row.body.products.filter((x) => x[0] < liveFrom && inPos.has(x[1])), ...live.products]) if (p[0] >= start && p[0] <= end) {
      const v = by.get(p[2]) ?? by.set(p[2], { name: p[2], quantity: 0, total: 0 }).get(p[2])!;
      v.quantity += p[3]; v.total += p[4];
    }
    // Bằng số lượng: theo tên (thứ tự nhóm của SQLite), cho giống cách tính lúc bấm.
    products = [...by.values()].sort((a, b) => b.quantity - a.quantity || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).slice(0, 8);
  }
  const body = periodBody({ id: row.id, name, dept, posSel }, start, end, sums(start, end), sums(prev.start, prev.end), daily(start, end), daily(prev.start, prev.end), products);
  return { ...body, cache: { at: row.computedAt, liveFrom } };
}

/** Giờ việc đêm (giờ VN): 03h15 tới trước 05h00, sau sao lưu 02h30 (phần đọc DB của sao lưu xong khoảng 03h00), trước mốc báo cáo 8h. */
export function inProfileNightWindow(now: Date) {
  const hm = new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString().slice(11, 16);
  return hm >= NIGHT_FROM && hm < NIGHT_TO;
}

type NightState = { day: string; ids: string[]; i: number; doneAt?: string };

async function readState(db: D1Database): Promise<NightState | null> {
  const r = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(PROFILE_CACHE_STATE_KEY).first<{ value: string }>().catch(() => null);
  try {
    const v = r ? JSON.parse(r.value) as NightState : null;
    return v && typeof v.day === 'string' && Array.isArray(v.ids) && typeof v.i === 'number' ? v : null;
  } catch { return null; }
}

/**
 * Việc đêm trong bộ hẹn giờ: mỗi lượt tính lần lượt từng người trong `budgetMs` rồi nghỉ. Mỗi đêm một vòng mọi người của trang Hồ sơ;
 * đêm trước chưa xong thì những người còn lại được tính trước. Trả số dòng đã ghi.
 */
export async function maybeProfileCacheNightly(db: D1Database, env: { THP_PROFILE_CACHE?: string }, now = new Date(), budgetMs = 30000) {
  if (!profileCacheOn(env) || !inProfileNightWindow(now)) return 0;
  const today = todayVn(now.getTime());
  let state = await readState(db);
  if (state?.day === today && state.i >= state.ids.length) return 0;
  if (!(await revenueStatsReady(db))) return 0;
  if (!state || state.day !== today) {
    const all = (await profilePeople(db)).map((p) => p.id).sort();
    const left = state && state.i < state.ids.length ? state.ids.slice(state.i).filter((id) => all.includes(id)) : [];
    state = { day: today, ids: [...left, ...all.filter((id) => !left.includes(id))], i: 0 };
  }
  await ensureProfileCacheTable(db);
  const deadline = Date.now() + budgetMs;
  const shared = await sharedBooksMemo(db, today);
  let writes = 0;
  while (state.i < state.ids.length && Date.now() < deadline) {
    const id = state.ids[state.i];
    try {
      if (await buildProfileCache(db, id, today, shared, now)) writes++;
    } catch (error) {
      console.warn(`hồ sơ tính sẵn ${id} lỗi`, error instanceof Error ? error.message : error);
    }
    state.i++;
  }
  if (state.i >= state.ids.length && !state.doneAt) {
    state.doneAt = new Date().toISOString();
    console.log(`hồ sơ tính sẵn: xong ${state.ids.length} người`);
  }
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(PROFILE_CACHE_STATE_KEY, JSON.stringify(state), new Date().toISOString()).run();
  return writes + 1;
}
