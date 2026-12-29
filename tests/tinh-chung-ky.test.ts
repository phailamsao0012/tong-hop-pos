// Tính chung một kỳ và giữ nóng 3 giờ (26/12/2026, plan docs/plans/2026-12-26-giu-nong-tinh-chung-ky).
// Các lượt overview xin cùng một kỳ bằng URL viết khác nhau phải dùng chung một lần tính, mà thân JSON không đổi một trường nào;
// khác phạm vi, khác bộ phận đang soi, khác phiên bản dữ liệu thì không dùng chung; lượt bị che số theo vai trò không làm bẩn số giữ lại.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';
import { backgroundQuery, heavyQuery } from '../lib/shared/heavy-query';
import { withSegLens } from '../lib/shared/seg-lens';
import { PERIOD_KEEP_MAX, PERIOD_KEEP_MS, periodShareSize, sharedPeriod, withPeriodVersion } from '../lib/reports/period-share';

const NOW = Date.parse('2026-11-05T05:00:00Z'); // 12:00 giờ Việt Nam
const TODAY = '2026-11-05';
const DAYS = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13));
const ALL = POS.map((p) => p.id).join(',');
const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fakeDb = () => ({}) as D1Database;

void test('sharedPeriod: cùng khoá đang tính thì chờ chung, mỗi nơi một bản sao; không có phiên bản thì không giữ', async () => {
  const db = fakeDb();
  let n = 0;
  const compute = async () => { n++; await nghi(5); return { total: { a: 1 }, rows: [1, 2] }; };
  const [x, y] = await Promise.all([sharedPeriod(db, 'k', compute), sharedPeriod(db, 'k', compute)]);
  assert.equal(n, 1, 'hai lượt cùng khoá chỉ tính một lần');
  assert.deepEqual(x, y);
  assert.notEqual(x, y, 'mỗi nơi một bản sao');
  x.total.a = 9; x.rows.push(3);
  assert.deepEqual(y, { total: { a: 1 }, rows: [1, 2] }, 'sửa bản của mình không đụng bản của người khác');
  await sharedPeriod(db, 'k', compute);
  assert.equal(n, 2, 'không có phiên bản dữ liệu: xong là quên, lượt sau tính lại');
  await sharedPeriod(db, 'khác', compute);
  assert.equal(n, 3, 'khác khoá thì tính riêng');
  assert.deepEqual(periodShareSize(db), { flights: 0, kept: 0 });
});

void test('sharedPeriod có phiên bản: giữ theo phiên bản và theo DB, hết hạn hoặc đổi phiên bản thì tính lại, tối đa PERIOD_KEEP_MAX mục', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const db = fakeDb();
    let n = 0;
    const compute = async () => ({ n: ++n });
    const lay = (version: string, key = 'k', d = db) => withPeriodVersion(version, () => sharedPeriod(d, key, compute));
    const a = await lay('v1'), b = await lay('v1');
    assert.equal(n, 1, 'cùng phiên bản: lượt sau dùng số đã giữ');
    assert.deepEqual(a, b);
    b.n = 99;
    assert.deepEqual(await lay('v1'), { n: 1 }, 'số đang giữ không bị người nhận sửa');
    await lay('v2');
    assert.equal(n, 2, 'phiên bản dữ liệu đổi thì tính lại');
    await sharedPeriod(db, 'k', compute);
    assert.equal(n, 3, 'lượt không có phiên bản không dùng số đang giữ');
    await lay('v1', 'k', fakeDb());
    assert.equal(n, 4, 'DB khác thì không dùng chung');
    mock.timers.tick(PERIOD_KEEP_MS - 1);
    await lay('v1');
    assert.equal(n, 4, 'chưa hết hạn');
    mock.timers.tick(1);
    await lay('v1');
    assert.equal(n, 5, 'hết hạn thì tính lại');
    // Mục hết hạn được dọn ở lượt gọi kế tiếp bất kỳ (kể cả lượt không có phiên bản), không nằm lại trong RAM tới khi bị đẩy ra.
    for (const k of ['x', 'y', 'z']) await lay('v1', k);
    assert.equal(periodShareSize(db).kept, 4, 'k của v1 vừa tính lại, cùng x, y, z');
    mock.timers.tick(PERIOD_KEEP_MS);
    await sharedPeriod(db, 'lượt không phiên bản', compute);
    assert.equal(periodShareSize(db).kept, 0, 'hết hạn là dọn');
    for (let i = 0; i < PERIOD_KEEP_MAX + 5; i++) await lay('v1', `k${i}`);
    assert.equal(periodShareSize(db).kept, PERIOD_KEEP_MAX);
  } finally { mock.timers.reset(); }
});

void test('sharedPeriod: tách theo loại luồng; lượt lỗi không được giữ', async () => {
  const db = fakeDb();
  let n = 0;
  const slow = async () => { n++; await nghi(5); return n; };
  await Promise.all([
    sharedPeriod(db, 'k', slow),
    backgroundQuery(() => sharedPeriod(db, 'k', slow)),
    heavyQuery(() => sharedPeriod(db, 'k', slow)),
    heavyQuery(() => sharedPeriod(db, 'k', slow)),
  ]);
  assert.equal(n, 3, 'luồng thường, luồng nền, luồng nặng tính riêng; hai lượt nặng chung một');
  let m = 0;
  const bad = async () => { m++; await nghi(2); throw new Error('hỏng'); };
  const lay = () => withPeriodVersion('v', () => sharedPeriod(db, 'lỗi', bad));
  const rs = await Promise.allSettled([lay(), lay()]);
  assert.deepEqual(rs.map((r) => r.status), ['rejected', 'rejected']);
  assert.equal(m, 1);
  assert.deepEqual(periodShareSize(db), { flights: 0, kept: 0 }, 'lượt lỗi không để lại gì');
  await assert.rejects(lay(), /hỏng/);
  assert.equal(m, 2, 'lượt sau tính lại');
  // Lượt đang tính và số đang giữ đều khoá theo đúng phiên bản dữ liệu: lượt mang phiên bản mới (người vừa ghi đọc lại phiên bản)
  // không chờ chung lượt đang tính dở của phiên bản cũ và không dùng số giữ của phiên bản cũ.
  let k = 0;
  const cham = async () => { const luot = ++k; await nghi(5); return { k: luot }; };
  const cu = withPeriodVersion('v1', () => sharedPeriod(db, 'ghi', cham));
  const [moi1, moi2] = await Promise.all([withPeriodVersion('v2', () => sharedPeriod(db, 'ghi', cham)), withPeriodVersion('v2', () => sharedPeriod(db, 'ghi', cham))]);
  assert.equal((await cu).k, 1);
  assert.deepEqual([moi1.k, moi2.k], [2, 2], 'hai lượt phiên bản mới chờ chung nhau, không chờ lượt của phiên bản cũ');
  assert.equal(k, 2);
});

function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}
// Mỗi lần tính một kỳ (bản đủ) soạn đúng một câu chuỗi theo nhân viên × ngày.
const soKy = (seen: string[]) => seen.filter((x) => /GROUP BY seller_id, day/.test(x)).length;

type Body = { current: { total: { closedOrders: number; assignedOrders: number | null } }; compare: unknown; assignedVisible: boolean };

void test('overview: có phần tính chung thì thân JSON bằng từng trường với khi tính riêng, ở mọi kiểu URL', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    await loginAs(raw, 'owner');
    const overview = (await import('../app/api/reports/overview/route')).GET;
    const get = async (q: string) => {
      const u = new URL(`http://local/api/reports/overview?${q}`);
      const res = await withSegLens(u, () => overview(new Request(u)));
      assert.equal(res.status, 200, q);
      return await res.json() as Body;
    };
    const seller = String(raw.prepare("SELECT seller_id FROM raw_pos_orders WHERE seller_id IS NOT NULL AND seller_id<>'' GROUP BY seller_id ORDER BY COUNT(*) DESC LIMIT 1").get()!.seller_id);
    const ky = `start=${addDays(TODAY, -6)}&end=${TODAY}`, cu = `start=${addDays(TODAY, -6)}&end=${addDays(TODAY, -2)}`;
    const qs = [
      `${ky}&posIds=${ALL}&team=sale`,
      `${ky}&team=sale&posIds=${ALL}`,
      `${ky}&posIds=${ALL}&team=sale&groupBy=day&compare=previous`,
      `${ky}&posIds=${ALL}&team=sale&groupBy=day&compare=previous&forecast=month`,
      `${ky}&posIds=${ALL}&groupBy=day&compare=none&team=cskh&orderOrigin=all&marketerId=`,
      `${ky}&posIds=${ALL}&team=cskh&groupBy=day&compare=previous&forecast=month`,
      `${ky}&posIds=${ALL}&team=cskh&orderOrigin=self`,
      `${ky}&posIds=${ALL}&team=all&groupBy=day&compare=previous`,
      `${ky}&posIds=${ALL}&team=all&groupBy=day&compare=none&customers=0`,
      `${ky}&posIds=${ALL}&team=all`,
      `${ky}&posIds=${ALL}&team=sale&employeeIds=${seller}&compare=previous`,
      `${ky}&posIds=${ALL}&team=sale&status=delivered`,
      `${ky}&posIds=${ALL}&team=sale&productSegment=gentadox&compare=previous`,
      `${ky}&posIds=${ALL}&team=sale&groupBy=week`,
      `${ky}&posIds=sieu-vo-gao&team=sale&compare=previous`,
      `${cu}&posIds=${ALL}&team=all&compare=previous`,
      `start=${TODAY}&end=${TODAY}&posIds=${ALL}&team=sale&compare=previous`,
      `${ky}&posIds=${ALL}&team=sale&seg=cskh`,
      `${ky}&posIds=${ALL}&team=sale&wscope=wt_00000000-0000-0000-0000-000000000000`,
      `${ky}&posIds=${ALL}&team=sale&compare=previous&segmentCards=1`,
    ];
    // 1) Không có phiên bản dữ liệu: mỗi lượt tự tính, không giữ gì. Đây là số chuẩn.
    const chuan: Body[] = [];
    for (const q of qs) chuan.push(await get(q));
    assert.deepEqual(periodShareSize(db), { flights: 0, kept: 0 });
    assert.ok(chuan[0].current.total.closedOrders > 0, 'bộ số ảo phải có đơn chốt của Sale');
    // Bộ phận đang soi và phạm vi Mentor / Leader làm số khác đi: không được lẫn với lượt không có hai thứ đó.
    assert.notDeepEqual(chuan[17].current.total, chuan[0].current.total, 'soi CSKH trên trang Sale ra số khác');
    assert.equal(chuan[18].current.total.closedOrders, 0, 'phạm vi không có ai thì không có đơn');
    // 2) Có phiên bản dữ liệu: vòng đầu nạp, vòng hai dùng lại; cả hai vòng đều phải ra đúng số chuẩn.
    for (const vong of [1, 2]) {
      for (const [i, q] of qs.entries()) assert.deepEqual(await withPeriodVersion('v1', () => get(q)), chuan[i], `vòng ${vong}: ${q}`);
    }
    assert.ok(periodShareSize(db).kept > 0, 'có giữ kết quả kỳ');
    // 3) Thứ tự ngược lại, phiên bản khác: vẫn đúng số chuẩn.
    for (const i of qs.keys()) { const j = qs.length - 1 - i; assert.deepEqual(await withPeriodVersion('v2', () => get(qs[j])), chuan[j], `ngược: ${qs[j]}`); }

    // 4) Ba lượt của trang Theo team (kỳ này viết hai kiểu, và bản có so sánh).
    const team = [qs[0], qs[2], qs[1]];
    let rec = recordSql(db);
    for (const q of team) await get(q);
    rec.restore();
    assert.equal(soKy(rec.seen), 4, 'không có phiên bản, gọi lần lượt: kỳ này 3 lần, kỳ trước 1 lần (như trước)');
    // Gọi cùng lúc: ba lượt vào phần tính chung bốn lần (kỳ này 3, kỳ trước 1). Giữ các câu đọc lại tới khi đủ bốn lần vào rồi mới cho chạy,
    // để bài không tuỳ máy nhanh hay chậm (29/12/2026; trước đó chờ 3 mili giây, máy bận thì lượt sau tới trễ).
    const { flights } = (globalThis as unknown as Record<symbol, { byDb: WeakMap<D1Database, { flights: Map<string, unknown> }> }>)[Symbol.for('thp.periodShare')].byDb.get(db)!;
    let vao = 0, duMat = () => {};
    const cho = new Promise<void>((r) => { duMat = r; }), lay = flights.get.bind(flights);
    flights.get = (k) => { if (++vao === 4) duMat(); return lay(k); };
    const batch = db.batch.bind(db);
    db.batch = (async (list: D1PreparedStatement[]) => { await cho; return batch(list); }) as typeof db.batch;
    rec = recordSql(db);
    const cungLuc = await Promise.all(team.map(get));
    rec.restore();
    flights.get = lay;
    db.batch = batch;
    assert.equal(vao, 4, 'kỳ này 3 lượt vào, kỳ trước 1 lượt');
    assert.equal(soKy(rec.seen), 2, 'gọi cùng lúc: kỳ này một lần, kỳ trước một lần');
    assert.deepEqual(cungLuc, [chuan[0], chuan[2], chuan[1]], 'gọi cùng lúc vẫn ra đúng số chuẩn');
    rec = recordSql(db);
    for (const q of team) await withPeriodVersion('v3', () => get(q));
    rec.restore();
    assert.equal(soKy(rec.seen), 2, 'có phiên bản, gọi lần lượt: kỳ này một lần, kỳ trước một lần');
    // Hai lượt của Tổng quan CSKH.
    rec = recordSql(db);
    for (const q of [qs[5], qs[4]]) await withPeriodVersion('v3', () => get(q));
    rec.restore();
    assert.equal(soKy(rec.seen), 2, 'Tổng quan CSKH: kỳ này một lần, kỳ trước một lần');
    // Phiên bản dữ liệu đổi: tính lại.
    rec = recordSql(db);
    await withPeriodVersion('v4', () => get(qs[0]));
    rec.restore();
    assert.equal(soKy(rec.seen), 1);

    // 5) Che số theo vai trò không làm bẩn số đang giữ: chủ hệ thống, rồi trưởng nhóm (bị che đơn chia CSKH), rồi lại chủ hệ thống.
    const cskh = qs[5];
    const chu1 = await withPeriodVersion('v5', () => get(cskh));
    await loginAs(raw, 'lead');
    const truong = await withPeriodVersion('v5', () => get(cskh));
    await loginAs(raw, 'owner');
    const chu2 = await withPeriodVersion('v5', () => get(cskh));
    assert.equal(chu1.assignedVisible, true);
    assert.equal(truong.assignedVisible, false);
    assert.ok((chu1.current.total.assignedOrders ?? 0) > 0, 'bộ số ảo phải có đơn chia CSKH');
    assert.notDeepEqual(truong.current.total, chu1.current.total, 'trưởng nhóm không nhận số đơn chia');
    assert.deepEqual(chu2, chu1, 'chủ hệ thống vẫn nhận đủ số sau lượt bị che');
    assert.deepEqual(chu1, chuan[5]);
  } finally { logout(); raw.close(); mock.timers.reset(); }
});

void test('worker: bản lưu báo cáo và lượt làm nóng gắn phiên bản dữ liệu; lượt làm nóng kiểm lại phiên trước khi tính', () => {
  const src = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  const cached = src.slice(src.indexOf('async function cachedReport('), src.indexOf('const RECENT_MAX'));
  // Lượt mở trang nào cũng mang dấu "vừa ghi" (trang ghi sổ lượt xem lúc mở): các lượt đó vẫn phải dùng chung, theo đúng phiên bản vừa đọc lại.
  assert.ok(cached.includes('run = () => withPeriodVersion(version, tinh);'), 'mọi lượt tính đều gắn phiên bản dữ liệu');
  assert.ok(cached.indexOf('const v = await dataVersion(env, wrote);') < cached.indexOf('withPeriodVersion(version, tinh)'), 'phiên bản của người vừa ghi là bản đọc lại');
  assert.ok(cached.indexOf('withPeriodVersion(version, tinh)') < cached.indexOf('const hit = reportCache.get(key)'), 'gắn trước mọi lượt tính');
  const warm = src.slice(src.indexOf('async function warmRecentReports('));
  assert.match(warm, /withPeriodVersion\(version, \(\) => warmBody\(/);
  assert.ok(warm.includes('withPeriodVersion(version, () => warmRun(() => warmByRoute(env, ctx, e)))'), 'làm nóng bằng route: gắn phiên bản, đánh dấu là lượt làm nóng');
  assert.ok(warm.includes('warmRound([...recentReports.values()], version, {'), 'chọn và chạy mục theo hai mức');
  assert.ok(warm.includes('if (warmingSince && Date.now() - warmingSince < WARM_STUCK_MS) return;'), 'lượt trước chưa xong thì nhịp này bỏ qua');
  const ttl = /const REPORT_CACHE_TTL_MS = (\d+) \* 60000;/.exec(src);
  assert.ok(ttl && PERIOD_KEEP_MS <= Number(ttl[1]) * 60000, 'số kỳ không được giữ lâu hơn bản lưu báo cáo');
  const byRoute = src.slice(src.indexOf('async function warmByRoute('), src.indexOf('async function warmRecentReports('));
  assert.ok(byRoute.includes('warmSessionOk('), 'có kiểm phiên');
  assert.ok(byRoute.indexOf('warmSessionOk(') < byRoute.indexOf('handler.fetch(req'), 'kiểm trước khi tính');
});
