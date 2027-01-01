// Làm nóng cache báo cáo nặng (lib/reports/report-warm.ts): chọn URL, và hàm đọc bộ lọc dùng chung giữa route và lượt làm nóng.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WARM_BODY_PATHS, WARM_FRESH_MS, WARM_MAX, WARM_OLD_BUDGET_MS, WARM_BUDGET_MS, WARM_OLD_MAX_DAYS, WARM_PATHS, WARM_RECENT_MS, WARM_REFRESH_MS, WARM_ROUTE_PATHS, pickWarm, recentKey, warmDue, warmExpired, warmOldOk, warmRound, warmSessionOk, type RecentReport, type WarmCopy } from '../lib/reports/report-warm';
import { parseTrendsParams } from '../lib/reports/trends-report';
import { parseCareParams } from '../lib/reports/care-report';
import { parseCallsParams } from '../lib/reports/calls-report';
import { POS } from '../lib/shared/report-model';

void test('báo cáo được làm nóng: ba báo cáo hàm riêng + các trang hay mở (A2, 09/12/2026), đều nằm trong cache báo cáo', () => {
  assert.deepEqual([...WARM_BODY_PATHS].sort(), ['/api/reports/calls', '/api/reports/care', '/api/reports/trends']);
  for (const p of ['/api/reports/overview', '/api/reports/exec', '/api/reports/marketing', '/api/reports/customers', '/api/reports/sections', '/api/reports/product-groups', '/api/reports/trend-cards'])
    assert.ok(WARM_ROUTE_PATHS.has(p), p);
  for (const p of WARM_PATHS) assert.ok(p.startsWith('/api/reports/'), 'chỉ đường dẫn có cache báo cáo (worker.ts cacheable)');
  assert.equal(WARM_PATHS.size, WARM_BODY_PATHS.size + WARM_ROUTE_PATHS.size);
  // Khoá nhớ gồm vai trò + phạm vi người xem (cacheScopeFor) + URL: hai người khác phạm vi không dùng chung lượt làm nóng.
  assert.notEqual(recentKey('lead', 'v=a', '/api/reports/trend-cards?x=1'), recentKey('lead', 'v=b', '/api/reports/trend-cards?x=1'));
  assert.notEqual(recentKey('owner', '', '/u'), recentKey('director', '', '/u'));
});

void test('chọn URL làm nóng: vừa có người xem, bỏ Mentor, mới xem trước, tối đa WARM_MAX', () => {
  const now = 10 * 60 * 60000;
  const entries = [
    { url: 'a', role: 'owner', at: now - 60000 },
    { url: 'b', role: 'mentor', at: now - 1000 },
    { url: 'c', role: 'staff', at: now - WARM_RECENT_MS - 1 },
    { url: 'd', role: 'lead', at: now - 5000 },
  ].map((e) => ({ ...e, scope: '', key: recentKey(e.role, '', e.url) }));
  assert.deepEqual(pickWarm(entries, now).map((e) => e.url), ['d', 'a']);
  const many = Array.from({ length: 30 }, (_, i) => ({ url: `u${i}`, role: 'owner', scope: '', key: `u${i}`, at: now - i * 1000 }));
  assert.equal(pickWarm(many, now).length, WARM_MAX);
});

void test('giữ nóng 3 giờ (26/12/2026): mục xem cách 2 giờ vẫn làm nóng, quá 3 giờ thì bỏ; phiên đổi vai trò hay phạm vi thì không lưu', () => {
  assert.equal(WARM_RECENT_MS, 180 * 60000);
  const now = 10 * 60 * 60000;
  const entries = [
    { url: 'vừa xem', at: now - 60000 },
    { url: 'cách 2 giờ', at: now - 120 * 60000 },
    { url: 'cách 3 giờ', at: now - 180 * 60000 },
  ].map((e) => ({ ...e, role: 'owner', scope: '', key: e.url }));
  assert.deepEqual(pickWarm(entries, now).map((e) => e.url), ['vừa xem', 'cách 2 giờ']);
  const e = { role: 'lead', scope: 'v=a;p=*;t=cskh;s=' };
  assert.equal(warmSessionOk({ role: 'lead', scope: 'v=a;p=*;t=cskh;s=' }, e), true);
  assert.equal(warmSessionOk({ role: 'director', scope: 'v=a;p=*;t=cskh;s=' }, e), false, 'đổi vai trò');
  assert.equal(warmSessionOk({ role: 'lead', scope: 'v=a,b;p=*;t=cskh;s=' }, e), false, 'đổi phạm vi');
  assert.equal(warmSessionOk(null, e), false, 'phiên đã hết');
});

void test('mục tới lượt làm nóng: chưa có bản của phiên bản dữ liệu này, hoặc bản đang giữ đã cũ 10 phút; xem đã lâu cũng vậy', () => {
  assert.equal(WARM_FRESH_MS, 30 * 60000, 'mức vừa xem giữ đúng 30 phút như trước');
  // Bản lưu chỉ được dùng 15 phút (worker.ts REPORT_CACHE_TTL_MS): nhịp tính lại phải ngắn hơn, chừa vài lượt cron.
  assert.ok(WARM_REFRESH_MS <= 12 * 60000);
  assert.ok(WARM_OLD_BUDGET_MS < WARM_BUDGET_MS, 'phần thêm có ngân sách riêng, nhỏ hơn');
  const now = 12 * 60 * 60000, M = 60000;
  const U = 'http://x/api/reports/overview?start=2026-12-20&end=2026-12-26&posIds=a';
  const e = (name: string, agoMin: number, more: Partial<RecentReport> = {}): RecentReport => ({ url: `${U}&n=${name}`, role: 'owner', scope: '', key: name, at: now - agoMin * M, ...more });
  const due = (list: RecentReport[], copies: Record<string, WarmCopy>, version = 'v2') =>
    warmDue(list, now, version, (x) => copies[x.key] ?? { current: false }).map((x) => x.key);
  const cur = (agoMin: number): WarmCopy => ({ current: true, at: now - agoMin * M }), old = (agoMin: number): WarmCopy => ({ current: false, at: now - agoMin * M });

  // Vừa xem và xem đã lâu cùng một luật. Lượt mở trang không được trả bản cũ, nên chỉ bản của đúng phiên bản hiện tại mới giúp trang ra ngay.
  for (const ago of [5, 31, 170]) {
    assert.deepEqual(due([e('a', ago)], { a: old(1) }), ['a'], `xem cách ${ago} phút: dữ liệu vừa đổi thì tính`);
    assert.deepEqual(due([e('a', ago)], { a: cur(1) }), [], `xem cách ${ago} phút: có bản của phiên bản này rồi thì thôi`);
    assert.deepEqual(due([e('a', ago)], { a: cur(10) }), ['a'], `xem cách ${ago} phút: bản cũ 10 phút thì tính lại dù dữ liệu không đổi`);
    assert.deepEqual(due([e('a', ago)], { a: cur(9) }), []);
    assert.deepEqual(due([e('a', ago)], {}), ['a'], 'chưa có bản nào thì tính');
    // Lần thử trước không lưu được: mỗi phiên bản dữ liệu thử một lần, không thử lại mỗi phút.
    assert.deepEqual(due([e('a', ago, { tried: now - M, triedV: 'v2' })], {}), []);
    assert.deepEqual(due([e('a', ago, { tried: now - M, triedV: 'v1' })], {}), ['a'], 'dữ liệu đổi thì thử lại');
    assert.deepEqual(due([e('a', ago, { tried: now - 10 * M, triedV: 'v2' })], {}), ['a'], 'thử lại sau 10 phút');
  }
  assert.deepEqual(due([e('b', 180)], {}), [], 'quá 3 giờ thì thôi');
  assert.deepEqual(due([e('b', 60, { role: 'mentor' })], {}), [], 'Mentor không làm nóng');
  // Mới xem trước, tối đa WARM_MAX: mục vừa xem luôn đứng trước mục xem đã lâu.
  assert.deepEqual(due([e('b', 90), e('a', 2), e('c', 45)], {}), ['a', 'c', 'b']);
  const many = Array.from({ length: 40 }, (_, i) => e(`m${i}`, 31 + i));
  assert.equal(warmDue(many, now, 'v', () => ({ current: false })).length, WARM_MAX);
});

void test('một lượt làm nóng: mục vừa xem làm trong 40 giây, mục xem đã lâu chỉ trong 15 giây đầu; có thử là có ghi dấu', async () => {
  const T0 = 12 * 60 * 60000, M = 60000;
  const U = 'http://x/api/reports/overview?start=2026-12-20&end=2026-12-26&posIds=a';
  const mk = (name: string, agoMin: number): RecentReport => ({ url: `${U}&n=${name}`, role: 'owner', scope: '', key: name, at: T0 - agoMin * M });
  // Đồng hồ giả: mỗi lần tính một mục tốn `cost` mili giây.
  const run = async (list: RecentReport[], cost: Record<string, number>, opts: { busy?: string[]; fail?: string[]; boom?: string[] } = {}) => {
    let t = T0;
    const ran: string[] = [];
    const done = await warmRound(list, 'v9', {
      now: () => t,
      copy: () => ({ current: false }),
      busy: (e) => !!opts.busy?.includes(e.key),
      compute: async (e) => {
        ran.push(e.key);
        t += cost[e.key] ?? 1000;
        if (opts.boom?.includes(e.key)) throw new Error('hỏng');
        return !opts.fail?.includes(e.key);
      },
    });
    return { ran, done };
  };
  const quiet = console.error;
  console.error = () => undefined;
  try {
    // 2 mục vừa xem + 3 mục xem đã lâu, mỗi mục 6 giây: tới mục xem đã lâu thứ hai thì đã 18 giây, dừng.
    let list = [mk('f1', 1), mk('f2', 2), mk('o1', 40), mk('o2', 50), mk('o3', 60)];
    let r = await run(list, { f1: 6000, f2: 6000, o1: 6000, o2: 6000, o3: 6000 });
    assert.deepEqual(r, { ran: ['f1', 'f2', 'o1'], done: 3 });
    assert.deepEqual(list.map((e) => e.triedV), ['v9', 'v9', 'v9', undefined, undefined], 'chỉ mục đã thử mới có dấu');
    assert.equal(list[2].tried, T0 + 12000, 'giờ thử là lúc bắt đầu tính mục đó');
    // Mục vừa xem không bị ngân sách 15 giây chặn: chạy tới khi quá 40 giây.
    list = Array.from({ length: 6 }, (_, i) => mk(`f${i}`, i + 1));
    r = await run(list, Object.fromEntries(list.map((e) => [e.key, 9000])));
    assert.deepEqual(r.ran, ['f0', 'f1', 'f2', 'f3', 'f4'], '5 mục × 9 giây = 45 giây, mục thứ sáu để lượt sau');
    // Mục vừa xem ngốn hết 15 giây thì lượt này không đụng tới mục xem đã lâu.
    list = [mk('f1', 1), mk('o1', 40)];
    assert.deepEqual((await run(list, { f1: 16000 })).ran, ['f1']);
    // Mục đang có người tính dở: bỏ qua, không ghi dấu. Mục không lưu được hoặc lỗi: vẫn ghi dấu để không thử lại mỗi phút.
    list = [mk('a', 1), mk('b', 2), mk('c', 3), mk('d', 4)];
    r = await run(list, {}, { busy: ['a'], fail: ['b'], boom: ['c'] });
    assert.deepEqual(r, { ran: ['b', 'c', 'd'], done: 1 });
    assert.deepEqual(list.map((e) => e.triedV), [undefined, 'v9', 'v9', 'v9']);
    // Lượt kế tiếp cùng phiên bản dữ liệu: mục vừa thử hỏng không tới lượt nữa.
    assert.deepEqual(warmDue(list, T0 + M, 'v9', () => ({ current: false })).map((e) => e.key), ['a']);
  } finally { console.error = quiet; }
});

void test('mục xem đã lâu chỉ giữ sẵn khi kỳ không dài: kỳ quá 31 ngày, kỳ chọn bằng tên, ngày sai đều không tính lại định kỳ', () => {
  assert.equal(WARM_OLD_MAX_DAYS, 31);
  const u = (q: string) => `http://x/api/reports/overview?posIds=a&${q}`;
  assert.equal(warmOldOk(u('start=2026-12-26&end=2026-12-26')), true);
  assert.equal(warmOldOk(u('start=2026-12-01&end=2026-12-31')), true, 'trọn một tháng');
  assert.equal(warmOldOk(u('start=2026-11-30&end=2026-12-31')), false, '32 ngày');
  assert.equal(warmOldOk(u('start=2026-01-01&end=2026-12-31')), false, 'kỳ dài chạy thành việc nền riêng');
  assert.equal(warmOldOk(u('start=2026-12-01&end=2026-12-07&compare=custom&cstart=2026-01-01&cend=2026-06-30')), false, 'kỳ so sánh tự chọn dài');
  assert.equal(warmOldOk(u('start=2026-12-01&end=2026-12-07&compare=custom&cstart=2026-11-01&cend=2026-11-07')), true);
  assert.equal(warmOldOk(u('start=2026-12-07&end=2026-12-01')), false, 'ngày ngược');
  assert.equal(warmOldOk(u('start=2026-12-01')), false, 'thiếu ngày cuối');
  assert.equal(warmOldOk(u('start=hom-nay&end=2026-12-01')), false);
  assert.equal(warmOldOk(u('preset=90d')), false, 'kỳ chọn bằng tên: không biết dài bao nhiêu');
  assert.equal(warmOldOk('http://x/api/reports/cskh-badge?posIds=a'), true, 'không có kỳ');
  assert.equal(warmOldOk('http://x/api/reports/exec?month=2026-12&posIds=a'), true);
  // Mục hết lượt làm nóng thì bỏ khỏi danh sách (cùng cookie): quá 3 giờ, hoặc qua 30 phút mà kỳ dài.
  const T = 12 * 60 * 60000, ngan = u('start=2026-12-26&end=2026-12-26'), kyDai = u('start=2026-01-01&end=2026-12-31');
  assert.equal(warmExpired({ url: ngan, at: T - 179 * 60000 }, T), false);
  assert.equal(warmExpired({ url: ngan, at: T - 180 * 60000 }, T), true);
  assert.equal(warmExpired({ url: kyDai, at: T - 29 * 60000 }, T), false, 'kỳ dài vừa xem: vẫn như trước');
  assert.equal(warmExpired({ url: kyDai, at: T - 30 * 60000 }, T), true, 'kỳ dài qua 30 phút: bỏ luôn, không giữ cookie tới 3 giờ');
  // Xem đã lâu + kỳ dài: không bao giờ tới lượt; vừa xem thì vẫn như trước.
  const now = 12 * 60 * 60000;
  const dai = { url: u('start=2026-01-01&end=2026-12-31'), role: 'owner', scope: '', key: 'd' };
  assert.deepEqual(warmDue([{ ...dai, at: now - 60 * 60000 }], now, 'v', () => ({ current: false })), []);
  assert.equal(warmDue([{ ...dai, at: now - 60000 }], now, 'v', () => ({ current: false })).length, 1);
});

void test('bộ lọc Xu hướng: POS mặc định là tất cả, nhóm hàng lạ về all, ngày sai báo lỗi', () => {
  const all = POS.map((x) => x.id);
  assert.deepEqual(parseTrendsParams(new URLSearchParams('start=2026-10-01&end=2026-10-07&posIds=&productSegment=xyz')), { posIds: all, productSegment: 'all', start: '2026-10-01', end: '2026-10-07' });
  assert.deepEqual(parseTrendsParams(new URLSearchParams(`start=2026-10-01&end=2026-10-07&posIds=${all[0]}`)), { posIds: [all[0]], productSegment: 'all', start: '2026-10-01', end: '2026-10-07' });
  assert.deepEqual(parseTrendsParams(new URLSearchParams('start=2026-10-08&end=2026-10-07')), { error: 'Khoảng ngày không hợp lệ.' });
  assert.deepEqual(parseTrendsParams(new URLSearchParams('start=2026-10-01&end=2026-10-07&posIds=khong_co')), { error: 'POS không hợp lệ.' });
});

void test('bộ lọc Khách theo nhân viên: giới hạn trang, sắp xếp lạ về note_old, minDays=-1 là chưa note', () => {
  const all = POS.map((x) => x.id);
  assert.deepEqual(parseCareParams(new URLSearchParams('posIds=&assigned=all&q=&minDays=0&sort=note_old&size=50&page=1&team=cskh')), { posIds: all, assigned: 'all', q: '', minDays: 0, size: 50, page: 1, sort: 'note_old', basket: 'all', loaiNote: 'ks', canNote: false });
  assert.deepEqual(parseCareParams(new URLSearchParams('minDays=-1&sort=__proto__&size=99999&page=0&q=%20abc%20')), { posIds: all, assigned: 'all', q: 'abc', minDays: -1, size: 20000, page: 1, sort: 'note_old', basket: 'all', loaiNote: 'ks', canNote: false });
  assert.equal((parseCareParams(new URLSearchParams('basket=ks')) as { basket: string }).basket, 'ks');
  assert.deepEqual(parseCareParams(new URLSearchParams('posIds=khong_co')), { error: 'POS không hợp lệ.' });
});

void test('bộ lọc Cuộc gọi: ngày sai hay POS sai trả Response 400 trước khi hỏi D1', async () => {
  const bad = await parseCallsParams(new URLSearchParams('start=2026-10-08&end=2026-10-07'));
  assert.ok(bad instanceof Response); assert.equal(bad.status, 400);
  const badPos = await parseCallsParams(new URLSearchParams('start=2026-10-01&end=2026-10-07&posIds=khong_co'));
  assert.ok(badPos instanceof Response); assert.equal(badPos.status, 400);
});
