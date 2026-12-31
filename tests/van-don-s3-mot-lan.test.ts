// Màn Vận đơn của app: đọc tên hãng một lần mỗi đơn (22/12/2026), số phải đúng bằng cách tính cũ. Dữ liệu demo ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loadCarrierDetailS3b as oldDetail, loadRawOtherPartners, loadVanDonDailyMatrix } from './support/van-don-s3-cu';
import { buildVanDonS3Bundle, loadCarrierDetailS3b, xoaVanDonS3San } from '../lib/reports/app-s2-s3';
import { vanDonCarriers, type CarrierKey } from '../lib/reports/van-don-carriers';
import { clearSentPartnerCache, resetSentPartnerWarm, sentGroups, warmSentPartners, warmSentThangTruoc } from '../lib/reports/van-don-sent';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';

const posIds = POS.map((p) => p.id);
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const byName = (a: { name: string; orders: number }, b: { name: string; orders: number }) => b.orders - a.orders || a.name.localeCompare(b.name);

void test('Vận đơn app: số bằng cách cũ, đơn chung chỉ mở JSON một lần, đơn đổi hãng thì đọc lại', async () => {
  const today = '2026-10-12', monthStart = '2026-10-01', days = Array.from({ length: 16 }, (_, i) => addDays('2026-09-27', i));
  const { raw, db } = await demoWorld(days, Date.parse('2026-10-12T09:00:00Z'));
  // Trộn đủ kiểu tên hãng, đơn đã xoá, đơn không tên hãng, thẻ VTP / SPX.
  const names = ['Viettel Post', 'SPX Express', ' J&T Express ', 'GHN', 'Giao Hàng Tiết Kiệm', 'Hãng Ảo B', 'Hãng Ảo A', null];
  const ids = (raw.prepare('SELECT id FROM raw_pos_orders ORDER BY id').all() as { id: string }[]).map((r) => r.id);
  raw.exec('BEGIN');
  ids.forEach((id, i) => {
    const n = names[i % names.length];
    const json = JSON.stringify(n === null ? {} : i % 3 === 0 ? { partner: { partner_name: n } } : i % 3 === 1 ? { partner_name: n } : { partner: { name: n } });
    raw.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET raw_json=excluded.raw_json').run(id, json);
    if (i % 2 === 0) raw.prepare('UPDATE raw_pos_orders SET first_sent_at=COALESCE(first_sent_at,created_at),status_code=? WHERE id=?').run([2, 3, 4, 5, 6, 7, 15, 16][(i / 2) % 8], id);
    if (i % 5 === 0) raw.prepare('UPDATE raw_pos_orders SET tags_json=? WHERE id=?').run(JSON.stringify([{ name: i % 2 ? 'vtp ' : 'SPX' }]), id);
  });
  raw.exec('COMMIT');
  // Đếm số lần mở JSON cả câu.
  const jsonIds: number[] = [];
  const spy = new Proxy(db, { get: (t, k) => (k === 'prepare' ? (sql: string) => {
    const st = t.prepare(sql);
    if (!/partner_name[\s\S]*json_each\(\?\)/.test(sql)) return st;
    return { bind: (...a: string[]) => { jsonIds.push((JSON.parse(a[0]) as string[]).length); return st.bind(...a); } };
  } : Reflect.get(t, k) as unknown) });

  const check = async (start: string, end: string) => {
    xoaVanDonS3San(spy); // so cách tính, không so bản giữ sẵn (tests/giu-san.test.ts)
    const b = await buildVanDonS3Bundle(spy, posIds, today, monthStart, start, end);
    assert.deepEqual(plain(b.monthCarriers), plain(await vanDonCarriers(posIds, monthStart, today, undefined, db)));
    assert.deepEqual(plain(b.periodCarriers), plain(await vanDonCarriers(posIds, start, end, undefined, db)));
    // Số từng ngày như cách cũ; chỉ tên ô J&T và dạng { rows, total } là theo đúng kiểu app đọc (25/12/2026).
    for (const [moi, s, e, hang] of [[b.monthByDay, monthStart, today, b.monthCarriers], [b.periodByDay, start, end, b.periodCarriers]] as const) {
      assert.deepEqual(plain(moi.rows), plain(await loadVanDonDailyMatrix(db, posIds, s, e)).map(({ jt, ...r }) => ({ ...r, jnt: jt })));
      assert.deepEqual([moi.total.total, moi.total.net], [hang.total.orders, hang.total.net], 'dòng Tổng của bảng theo ngày bằng tổng bảng theo hãng');
      for (const o of ['vtp', 'spx', 'jnt', 'ghn', 'ghtk', 'other', 'total', 'net'] as const) assert.equal(moi.rows.reduce((t, r) => t + r[o], 0), moi.total[o], o);
    }
    assert.deepEqual(plain(b.otherPartners).sort(byName), plain(await loadRawOtherPartners(db, posIds, start, end)).sort(byName));
    return b;
  };
  clearSentPartnerCache();
  const b = await check(monthStart, today);
  assert.ok(b.monthCarriers.rows.length === 6 && b.otherPartners.length === 3, 'dữ liệu thử có đủ kiểu hãng');
  const once = jsonIds.reduce((a, n) => a + n, 0);
  assert.equal(once, b.monthCarriers.total.orders);
  await check(monthStart, today);
  await check('2026-10-05', '2026-10-06');
  assert.equal(jsonIds.reduce((a, n) => a + n, 0), once, 'lần sau không mở lại JSON');
  await check('2026-09-28', '2026-10-03');
  await check('2026-08-01', today); // kỳ dài: SQL gộp sẵn
  assert.deepEqual(plain(await sentGroups(db, posIds, '2026-08-10', today)), plain(await sentGroups(db, posIds, '2026-08-20', today)), 'hai cách gộp cho cùng các dòng');

  for (const c of ['VTP', 'Khác'] as CarrierKey[]) for (const [s, e] of [[monthStart, today], ['2026-08-01', today]]) {
    const [x, y] = [plain(await loadCarrierDetailS3b(db, posIds, s, e, c)), plain(await oldDetail(db, posIds, s, e, c))];
    assert.ok(Math.abs(Date.now() - Date.parse(x.luc)) < 60_000); Reflect.deleteProperty(x, 'luc'); // trường mới: giờ tính
    for (const d of [x, y]) { d.otherPartners.sort(byName); d.byPos.sort((p, q) => p.posId.localeCompare(q.posId)); }
    assert.deepEqual(x, y);
  }

  // Đơn đổi hãng (đồng bộ luôn đổi fetched_at khi JSON đổi) thì đọc lại đúng đơn đó.
  const one = (raw.prepare("SELECT o.id FROM raw_pos_orders o JOIN raw_pos_order_json j ON j.id=o.id WHERE j.raw_json LIKE '%Viettel%' AND o.status_code=2 AND o.first_sent_at>='2026-10-02' LIMIT 1").get() as { id: string }).id;
  raw.prepare('UPDATE raw_pos_order_json SET raw_json=? WHERE id=?').run(JSON.stringify({ partner_name: 'GHN' }), one);
  raw.prepare("UPDATE raw_pos_orders SET fetched_at='2026-10-12T09:30:00.000Z' WHERE id=?").run(one);
  const before = jsonIds.reduce((a, n) => a + n, 0);
  await check(monthStart, today);
  assert.equal(jsonIds.reduce((a, n) => a + n, 0) - before, 1);

  // Web vừa khởi động lại: cron đọc sẵn, người mở màn sau đó không phải mở JSON lần nữa; đủ rồi thì nghỉ 10 phút.
  clearSentPartnerCache(); resetSentPartnerWarm();
  const now = Date.parse('2026-10-12T09:40:00Z');
  const truoc = jsonIds.length;
  const plan = raw.prepare("EXPLAIN QUERY PLAN SELECT o.rowid AS r FROM raw_pos_orders o WHERE o.pos_id IN ('a','b') AND o.first_sent_at IS NOT NULL AND o.first_sent_at>='x' AND o.first_sent_at<'y' AND o.status_code<>7 ORDER BY o.first_sent_at DESC").all().map((x) => String(x.detail)).join(' ');
  assert.match(plan, /USING COVERING INDEX/, 'danh sách đơn đọc trọn trong chỉ mục, không mở từng dòng');
  let luot = await warmSentPartners(spy, posIds, now, 1);
  assert.ok(luot.doc > 0);
  assert.ok(jsonIds.slice(truoc).length > 0 && jsonIds.slice(truoc).every((n) => n <= 100), 'đọc từng ít, không giữ luồng cron lâu');
  while (!luot.xong) luot = await warmSentPartners(spy, posIds, now, 1); // đọc nốt
  const warmed = jsonIds.reduce((x, n) => x + n, 0);
  await check(monthStart, today);
  assert.equal(jsonIds.reduce((x, n) => x + n, 0), warmed, 'đã đọc sẵn đủ cả tháng');
  raw.prepare("UPDATE raw_pos_orders SET fetched_at='2026-10-12T09:41:00.000Z' WHERE id=?").run(one);
  assert.deepEqual(await warmSentPartners(spy, posIds, now + 60_000), { doc: 0, xong: true }, 'đang nghỉ');
  let moi = 0; do { luot = await warmSentPartners(spy, posIds, now + 11 * 60_000, 1); moi += luot.doc; } while (!luot.xong);
  assert.equal(moi, 1, 'chỉ đọc lại đơn vừa đổi');

  // Tháng trước: chỉ đọc lúc phần tháng này đang nghỉ, xong rồi thì thôi.
  const luc = now + 12 * 60_000, soTruoc = Number(raw.prepare("SELECT COUNT(*) AS n FROM raw_pos_orders WHERE first_sent_at>='2026-08-31T17:00:00' AND first_sent_at<'2026-09-30T17:00:00' AND status_code<>7").get()?.n);
  let docTruoc = 0; for (let i = 0; i < 20; i++) docTruoc += await warmSentThangTruoc(spy, posIds, luc, 0);
  assert.ok(soTruoc > 0); assert.equal(docTruoc, soTruoc);
  assert.equal(await warmSentThangTruoc(spy, posIds, luc, 0), 0);
});
