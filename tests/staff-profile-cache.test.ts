// Hồ sơ nhân sự tính sẵn ban đêm (anh Vũ 04/12/2026, plan docs/plans/2026-12-04-ho-so-tinh-san). Dữ liệu demo giả, không tên / số thật.
// Số từ bản tính sẵn (sổ ngày + 3 ngày gần nhất đọc lại lúc bấm) phải BẰNG số tính lúc bấm, cho mọi bộ lọc, 1 POS và nhiều POS, Sale / CSKH / MKT.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { presetRange } from '../lib/shared/periods';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { profilePeople, staffProfile } from '../lib/reports/staff-profile';
import { staffProfilePeriod } from '../lib/reports/staff-profile-period';
import {
  PROFILE_CACHE_STATE_KEY, buildProfileCache, inProfileNightWindow, maybeProfileCacheNightly, periodFromCache, profileFromCache, readProfileCache,
} from '../lib/reports/staff-profile-cache';

const DAYS = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16'];
const TODAY = '2026-10-17';
// 03h20 giờ VN ngày 17/10 = 20h20 UTC ngày 16/10.
const NIGHT = new Date('2026-10-16T20:20:00Z');

async function world() {
  const w = await demoWorld(DAYS, Date.parse('2026-10-16T20:00:00Z'));
  w.raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(SEGMENT_READY_KEY, SEGMENT_READY_VALUE, 'x');
  resetSegmentReadyMemo();
  return w;
}

/** Chép số của một ngày sang ngày khác (giả lập số hôm nay có sau khi tính sẵn). */
function copyDay(raw: Awaited<ReturnType<typeof demoWorld>>['raw'], table: string, from: string, to: string, suffix: string) {
  const cols = (raw.prepare(`SELECT name FROM pragma_table_info('${table}')`).all() as { name: string }[]).map((c) => c.name);
  const sel = cols.map((c) => (c === 'id' ? `id||'${suffix}'` : c === 'day' ? `'${to}'` : c)).join(',');
  raw.prepare(`INSERT INTO ${table} (${cols.join(',')}) SELECT ${sel} FROM ${table} WHERE day=?`).run(from);
}

/** Bỏ phần ghi giờ tính sẵn để so số. */
const strip = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'cache'));

void test('bản tính sẵn + 3 ngày đọc lại lúc bấm = số tính lúc bấm: mọi bộ lọc, 1 / nhiều POS, Sale / CSKH / MKT', async () => {
  const { raw, db } = await world();
  const people = await profilePeople(db);
  // Mỗi bộ phận lấy người nhiều số nhất.
  const busiest = (dept: string) => {
    const ids = people.filter((p) => p.dept === dept).map((p) => p.id);
    if (!ids.length) return null;
    const table = dept === 'mkt' ? 'stats_daily_mkt' : 'stats_daily', col = dept === 'mkt' ? 'marketer_id' : 'seller_id';
    const r = raw.prepare(`SELECT ${col} AS id FROM ${table} WHERE ${col} IN (SELECT value FROM json_each(?)) GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1`).get(JSON.stringify(ids)) as { id: string } | undefined;
    return r?.id ?? null;
  };
  const picked: [string, string][] = [];
  for (const d of ['sale', 'cskh', 'mkt']) { const id = busiest(d); if (id) picked.push([d, id]); }
  assert.ok(picked.some(([d]) => d === 'sale') && picked.some(([d]) => d === 'mkt'), 'demo có người Sale và MKT có số');

  const built = new Map<string, NonNullable<Awaited<ReturnType<typeof buildProfileCache>>>>();
  for (const [, id] of picked) {
    const b = await buildProfileCache(db, id, TODAY, undefined, NIGHT);
    assert.ok(b, 'tính sẵn được khi bảng ngày đã sẵn sàng');
    assert.equal(b.upTo, '2026-10-16');
    built.set(id, b);
  }
  // Sau khi tính sẵn: số hôm qua đổi (đơn chốt muộn) và có số hôm nay.
  raw.exec("UPDATE stats_daily SET closed_net=closed_net+1000, closed_orders=closed_orders+1 WHERE day='2026-10-16'");
  raw.exec("UPDATE stats_daily_mkt SET net=net+1000 WHERE day='2026-10-16'");
  copyDay(raw, 'stats_daily', '2026-10-15', TODAY, '-t');
  copyDay(raw, 'stats_daily_mkt', '2026-10-15', TODAY, '-t');
  copyDay(raw, 'stats_daily_seller_product', '2026-10-15', TODAY, '-t');

  const ranges = ['today', 'yesterday', 'week', 'thisWeek', 'month', 'lastMonth', 'all'].map((p) => presetRange(p, TODAY)!);
  ranges.push({ start: '2026-10-12', end: '2026-10-13' }, { start: '2026-10-13', end: '2026-10-16' });
  for (const [dept, id] of picked) {
    const row = (await readProfileCache(db, id))!;
    assert.ok(row, `${dept}: đọc lại được bản tính sẵn`);
    const account = row.body.account;
    const picks = [[], account.slice(0, 1), account.slice(0, 2)].filter((p, i) => i === 0 || p.length);
    for (const pick of picks) for (const r of ranges) {
      const fromCache = await periodFromCache(db, row, r.start, r.end, TODAY, pick);
      assert.ok(fromCache, `${dept} ${r.start}..${r.end}: có số tính sẵn`);
      assert.ok(fromCache.cache && fromCache.cache.liveFrom === '2026-10-14');
      const direct = await staffProfilePeriod(db, id, r.start, r.end, TODAY, pick);
      assert.deepEqual(strip(fromCache), strip(direct), `${dept} ${r.start}..${r.end} POS [${pick.join(',')}]`);
    }
  }
  // Hồ sơ chính: bản tính sẵn giống tính lúc bấm (cùng dữ liệu lúc tính); chọn POS riêng thì tính lại.
  const db2 = (await world()).db;
  for (const [dept, id] of picked) {
    const b = (await buildProfileCache(db2, id, TODAY, undefined, NIGHT))!;
    const p = profileFromCache(b, TODAY, []);
    assert.ok(p?.cache, dept);
    assert.deepEqual(strip(p!), strip(await staffProfile(db2, id, TODAY)), `${dept}: hồ sơ chính`);
    assert.equal(profileFromCache(b, '2026-10-18', []), null, 'tính từ hôm trước: tính lại');
    if (b.body.account.length > 1) assert.equal(profileFromCache(b, TODAY, b.body.account.slice(0, 1)), null, 'chọn POS riêng: tính lại');
  }
});

void test('bảng trống, JSON hỏng, khác phiên bản, bảng ngày đang dựng lại: tính như cũ (null)', async () => {
  const { raw, db } = await world();
  assert.equal(await readProfileCache(db, 'x'), null, 'chưa có bảng');
  const person = (await profilePeople(db))[0];
  const b = (await buildProfileCache(db, person.id, TODAY, undefined, NIGHT))!;
  raw.prepare("UPDATE staff_profile_cache SET body='{hỏng' WHERE id=?").run(person.id);
  assert.equal(await readProfileCache(db, person.id), null);
  raw.prepare('UPDATE staff_profile_cache SET body=?, version=99 WHERE id=?').run(JSON.stringify(b.body), person.id);
  assert.equal(await readProfileCache(db, person.id), null);
  raw.prepare('UPDATE staff_profile_cache SET version=1 WHERE id=?').run(person.id);
  assert.ok(await readProfileCache(db, person.id));
  // Bản cũ hơn 7 ngày: tính như cũ.
  assert.equal(await periodFromCache(db, b, '2026-10-20', '2026-10-25', '2026-10-25'), null);
  // Bảng ngày đang dựng lại: không đọc, không tính sẵn.
  raw.prepare('DELETE FROM app_settings WHERE key=?').run(SEGMENT_READY_KEY);
  resetSegmentReadyMemo();
  assert.equal(await periodFromCache(db, b, '2026-10-12', '2026-10-16', TODAY), null);
  assert.equal(await buildProfileCache(db, person.id, TODAY), null);
});

void test('việc đêm: chỉ 03h15–05h00, dừng theo quỹ thời gian, lượt sau đi tiếp, đêm sau tính trước người còn sót; công tắc tắt', async () => {
  const { raw, db } = await world();
  assert.equal(inProfileNightWindow(new Date('2026-10-16T20:10:00Z')), false, '03h10');
  assert.equal(inProfileNightWindow(NIGHT), true, '03h20');
  assert.equal(inProfileNightWindow(new Date('2026-10-16T22:00:00Z')), false, '05h00');
  assert.equal(await maybeProfileCacheNightly(db, {}, new Date('2026-10-17T03:00:00Z')), 0, '10h sáng không chạy');
  assert.equal(await maybeProfileCacheNightly(db, { THP_PROFILE_CACHE: '0' }, NIGHT), 0, 'công tắc tắt');
  const state = () => JSON.parse(String((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(PROFILE_CACHE_STATE_KEY) as { value: string }).value)) as { day: string; ids: string[]; i: number; doneAt?: string };
  const total = (await profilePeople(db)).length;
  // Quỹ 0: lưu danh sách, chưa tính ai.
  await maybeProfileCacheNightly(db, {}, NIGHT, 0);
  assert.deepEqual([state().day, state().i, state().ids.length], [TODAY, 0, total]);
  // Đêm sau: người còn sót được tính trước.
  const leftover = state().ids.slice(-2);
  raw.prepare('UPDATE app_settings SET value=? WHERE key=?').run(JSON.stringify({ ...state(), day: '2026-10-16', i: total - 2 }), PROFILE_CACHE_STATE_KEY);
  await maybeProfileCacheNightly(db, {}, NIGHT, 0);
  assert.deepEqual(state().ids.slice(0, 2), leftover);
  // Quỹ đủ: xong mọi người, có bản tính sẵn; lượt sau cùng đêm không làm lại.
  await maybeProfileCacheNightly(db, {}, NIGHT, 600000);
  assert.equal(state().i, total);
  assert.ok(state().doneAt);
  assert.equal(Number((raw.prepare('SELECT COUNT(*) AS n FROM staff_profile_cache').get() as { n: number }).n), total);
  assert.equal(await maybeProfileCacheNightly(db, {}, NIGHT, 600000), 0);
});
