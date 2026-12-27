// Người đang xem chạy trước (plan docs/plans/2026-12-27-nguoi-xem-truoc). Phần A: dấu nhường, lượt chờ chung, thứ tự lấy câu trên
// luồng đọc của PC. Phần B: request chung ở trình duyệt bị huỷ khi không còn ai chờ, máy chủ PC biết người xem đã rời.
// Phần C: tab đang mở biết web đã lên bản mới và tự nhận mã mới ở lúc an toàn.
// Số ảo, không có dữ liệu thật.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { heavyQuery, singleFlight } from '../lib/shared/heavy-query';
import { slowQueryLine } from '../lib/shared/query-origin';
import { dangNhuong, dauNhuong, khongNhuong, luotChung, nhuong, nhuongKhi } from '../lib/shared/query-priority';
import { sharedPeriod } from '../lib/reports/period-share';
import { createLane } from '../lib/reports/profile-lane';
import { LOW_MAX_WAIT_MS, openD1, type PcD1 } from '../pc/d1';
import { buildIdOf, watchViewer, writeResponse } from '../pc/http';
import { shareInflight } from '../app/inflight-share';
import { BAN_GAP_MS, BAN_HEADER, BAN_IDLE_MS, nenTaiDayDu, nenTaiLaiKhiThieuTep, nenTuTaiLai, taoTheoDoiBan } from '../app/ban-moi';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'nguoi-xem-truoc-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
function fresh() {
  const file = join(dir, `t${++n}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES ('a')");
  db.close();
  return file;
}
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const COUNT = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<?) SELECT count(*) AS n FROM c';
/** Số vòng để câu đếm chạy khoảng `ms` trên máy này (đo một lần, máy nào cũng đủ dài để các câu khác kịp vào hàng). */
let perMs = 0;
async function rounds(db: PcD1, ms: number) {
  if (!perMs) {
    await db.prepare(COUNT).bind(200000).first();
    const t0 = Date.now();
    await db.prepare(COUNT).bind(1500000).first();
    perMs = 1500000 / Math.max(1, Date.now() - t0);
  }
  return Math.round(perMs * ms);
}

void test('dấu nhường: mặc định là việc thường; nhuong, nhuongKhi, khongNhuong đi theo cả phần chạy sau await', async () => {
  assert.equal(dauNhuong(), undefined);
  assert.equal(dangNhuong(), false);
  assert.equal(nhuong(() => dangNhuong()), true);
  assert.equal(await nhuong(async () => { await tick(5); return dangNhuong(); }), true);
  let roi = false;
  await nhuongKhi(() => roi, async () => {
    assert.equal(dangNhuong(), false);
    roi = true;
    await tick(1);
    assert.equal(dangNhuong(), true, 'dấu được hỏi lại mỗi lần, đổi được giữa chừng');
    assert.equal(khongNhuong(() => dangNhuong()), false);
  });
  assert.equal(dangNhuong(), false);
  assert.equal(dangNhuong(() => { throw new Error('hỏng'); }), false, 'dấu lỗi thì coi là việc thường');
});

void test('lượt chờ chung: chỉ nhường khi mọi nơi đang chờ đều nhường; có người đang xem vào chờ thì thành việc thường', () => {
  const khongAi = luotChung();
  assert.equal(khongAi.nhuong(), true, 'chưa ai chờ (lượt làm nóng tự mở): nhường');
  const a = luotChung();
  nhuong(() => a.them());
  assert.equal(a.nhuong(), true);
  assert.equal(a.chay(() => dangNhuong()), true);
  let roi = false;
  nhuongKhi(() => roi, () => a.them());
  assert.equal(a.nhuong(), false, 'một người xem còn chờ');
  roi = true;
  assert.equal(a.nhuong(), true, 'người xem đó rời thì lại nhường');
  a.them();
  assert.equal(a.nhuong(), false, 'nơi gọi không mang dấu nào (cron, test) luôn là việc thường');
  // Lượt lồng nhau: lượt trong chờ theo dấu của lượt ngoài.
  const ngoai = luotChung(), trong = luotChung();
  nhuong(() => ngoai.them());
  ngoai.chay(() => trong.them());
  assert.equal(trong.nhuong(), true);
  nhuongKhi(() => false, () => ngoai.them());
  assert.equal(trong.nhuong(), false, 'lượt ngoài có người chờ thì lượt trong cũng thành việc thường');
});

void test('gộp lượt trùng và tính chung một kỳ: lượt do việc nền mở, người đang xem vào chờ chung thì hết nhường', async () => {
  const flights = singleFlight<boolean[]>();
  let open!: () => void;
  const gate = new Promise<void>((r) => { open = r; });
  const seen = async () => { const before = dangNhuong(); await gate; return [before, dangNhuong()]; };
  const warm = nhuong(() => flights.run('k', seen));
  await tick(1);
  const viewer = nhuongKhi(() => false, () => flights.run('k', async () => { throw new Error('không được chạy lần hai'); }));
  open();
  assert.deepEqual(await warm, [true, false]);
  assert.deepEqual(await viewer, [true, false]);
  assert.equal(flights.size(), 0);
  // Lượt do người xem mở, người đó rời, không ai khác chờ: nhường.
  let roi = false, open2!: () => void;
  const gate2 = new Promise<void>((r) => { open2 = r; });
  const bo = nhuongKhi(() => roi, () => flights.run('k2', async () => { const before = dangNhuong(); roi = true; await gate2; return [before, dangNhuong()]; }));
  open2();
  assert.deepEqual(await bo, [false, true]);

  const db = {} as D1Database;
  let open3!: () => void;
  const gate3 = new Promise<void>((r) => { open3 = r; });
  let runs = 0;
  const compute = async () => { runs += 1; const before = dangNhuong(); await gate3; return { before, after: dangNhuong() }; };
  const w = nhuong(() => sharedPeriod(db, 'ky', compute));
  await tick(1);
  const v = sharedPeriod(db, 'ky', compute);
  open3();
  assert.deepEqual(await w, { before: true, after: false });
  assert.deepEqual(await v, { before: true, after: false });
  assert.equal(runs, 1);
});

void test('hàng hồ sơ (chạy nối nhau): lần tính không nhường, người tới sau không phải chờ sau một việc đang nhường', async () => {
  const lane = createLane();
  assert.equal(await nhuong(() => lane('a', async () => dangNhuong())), false);
});

void test('dòng log: câu của việc không ai chờ ghi "câu nhường", không lẫn vào "câu chậm"', () => {
  const q = { origin: 'cron', lane: 'r1', sql: 'SELECT 1', runMs: 20, waitMs: 5200, at: Date.parse('2026-12-27T02:00:00Z') };
  assert.match(slowQueryLine(q), /^09:00:00 câu chậm 5220 ms \(chờ luồng 5200 ms, chạy 20 ms\) cron r1: SELECT 1$/);
  assert.match(slowQueryLine({ ...q, low: true }), /^09:00:00 câu nhường 5220 ms \(chờ luồng 5200 ms, chạy 20 ms\) cron r1: SELECT 1$/);
});

void test('PC một luồng: câu của người đang chờ được lấy trước câu nhường vào hàng sớm hơn; không có dấu thì vào trước ra trước', { timeout: 60000 }, async () => {
  assert.equal(LOW_MAX_WAIT_MS, 5000);
  const lines: string[] = [];
  // Không phụ thuộc tốc độ máy: câu nhường không bao giờ quá hạn chờ trong bài này, và câu nào phải chờ từ 1 ms cũng ghi log.
  const db = await openD1(fresh(), { readers: 1, readerCloseMs: 300, lowMaxWaitMs: 600000, slowMs: 1, onSlow: (l) => lines.push(l) });
  try {
    const order: string[] = [];
    const q = (name: string, sql = 'SELECT v FROM t', ...args: unknown[]) => db.prepare(sql).bind(...args).first().then(() => { order.push(name); });
    // Luồng đang bận một câu dài; trong lúc đó câu làm nóng vào hàng trước, câu của người xem vào sau.
    const busy = q('dài', COUNT, await rounds(db, 600));
    await tick(30);
    const all = [busy, nhuong(() => q('nóng 1')), nhuong(() => q('nóng 2')), q('xem 1'), q('xem 2')];
    await Promise.all(all);
    assert.deepEqual(order, ['dài', 'xem 1', 'xem 2', 'nóng 1', 'nóng 2']);
    const s = db.stats();
    assert.equal(s.low, 2);
    assert.equal(s.jumped, 2, 'hai lần câu của người xem được lấy trước câu nhường');
    // Bốn câu ngắn đều phải chờ sau câu dài: câu làm nóng ghi "câu nhường", câu của người xem ghi "câu chậm".
    assert.equal(lines.filter((l) => l.includes('câu nhường') && l.includes('SELECT v FROM t')).length, 2, lines.join('\n'));
    assert.equal(lines.filter((l) => l.includes('câu chậm') && l.includes('SELECT v FROM t')).length, 2, lines.join('\n'));
    // Đối chứng: không ai mang dấu nhường thì giữ đúng thứ tự vào hàng.
    order.length = 0;
    const busy2 = q('dài', COUNT, await rounds(db, 300));
    await tick(30);
    await Promise.all([busy2, q('a'), q('b'), q('c')]);
    assert.deepEqual(order, ['dài', 'a', 'b', 'c']);
    assert.equal(db.stats().jumped, 2);
  } finally { await db.close(); }
});

void test('PC một luồng: câu nhường chờ quá hạn thì tới lượt theo thứ tự vào hàng; có người vào chờ thì thành câu thường ngay', { timeout: 60000 }, async () => {
  const db = await openD1(fresh(), { readers: 1, readerCloseMs: 300, lowMaxWaitMs: 100 });
  try {
    const order: string[] = [];
    const q = (name: string, sql = 'SELECT v FROM t', ...args: unknown[]) => db.prepare(sql).bind(...args).first().then(() => { order.push(name); });
    const slow = await rounds(db, 1500);
    // Câu nhường vào hàng sau câu dài; tới lúc câu dài xong nó đã chờ quá 100 ms nên đứng đúng chỗ của nó, trước hai câu vào sau.
    // (Câu dài ~1,5 giây so với hạn 100 ms: máy nhanh chậm hơn chục lần vẫn đúng.)
    const busy = q('dài', COUNT, slow);
    await tick(30);
    await Promise.all([busy, nhuong(() => q('nóng')), q('xem 1'), q('xem 2')]);
    assert.deepEqual(order, ['dài', 'nóng', 'xem 1', 'xem 2']);
  } finally { await db.close(); }
  const db2 = await openD1(fresh(), { readers: 1, readerCloseMs: 300 });
  try {
    const order: string[] = [];
    const q = (name: string, sql = 'SELECT v FROM t', ...args: unknown[]) => db2.prepare(sql).bind(...args).first().then(() => { order.push(name); });
    let roi = true;
    const busy = q('dài', COUNT, await rounds(db2, 400));
    await tick(30);
    const all = [busy, nhuongKhi(() => roi, () => q('lượt cũ')), q('xem 1'), q('xem 2')];
    // Người xem quay lại chờ đúng lượt cũ đó trước khi luồng rảnh: nó là câu thường, vào trước nên ra trước.
    roi = false;
    await Promise.all(all);
    assert.deepEqual(order, ['dài', 'lượt cũ', 'xem 1', 'xem 2']);
    assert.equal(db2.stats().jumped, 0);
  } finally { await db2.close(); }
});

void test('PC hai luồng nặng: câu của người đang chờ chọn luồng theo số câu nó phải đứng sau, không tính câu nhường', { timeout: 60000 }, async () => {
  const db = await openD1(fresh(), { readers: 2, readerCloseMs: 300, heavyTimeoutMs: 600000, lowMaxWaitMs: 600000 });
  try {
    const order: string[] = [];
    const q = (name: string, sql = 'SELECT v FROM t', ...args: unknown[]) => heavyQuery(() => db.prepare(sql).bind(...args).first()).then(() => { order.push(name); });
    const slow = await rounds(db, 500);
    // r1: câu dài + hai câu nhường chờ. r2: câu dài + một câu dài của người xem chờ.
    const all = [q('dài 1', COUNT, slow), q('dài 2', COUNT, slow)];
    await tick(30);
    all.push(nhuong(() => q('nóng 1')));
    all.push(q('xem dài', COUNT, slow));
    all.push(nhuong(() => q('nóng 2')));
    // Câu mới của người xem: r1 chỉ có 1 câu phải chờ (câu đang chạy), r2 có 2. Cách đếm cũ (mọi câu) sẽ chọn r2 và xong sau "xem dài".
    all.push(q('xem mới'));
    await Promise.all(all);
    assert.ok(order.indexOf('xem mới') < order.indexOf('xem dài'), order.join(', '));
    assert.ok(order.indexOf('xem mới') < order.indexOf('nóng 1'), order.join(', '));
    assert.ok(order.indexOf('nóng 1') < order.indexOf('nóng 2'), order.join(', '));
    assert.equal(db.stats().heavy, 6);
  } finally { await db.close(); }
});

void test('request chung ở trình duyệt: còn nơi chờ thì chạy tiếp; nơi cuối cùng huỷ thì request bị huỷ và nơi tới sau gửi request mới', async () => {
  const seen: { url: string; signal: AbortSignal }[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const s = shareInflight(async (url, signal) => {
    seen.push({ url, signal });
    await new Promise<void>((ok, fail) => { void gate.then(ok); signal.addEventListener('abort', () => fail(signal.reason as Error), { once: true }); });
    return Response.json({ url, n: seen.length });
  }, 20);
  const a = new AbortController(), b = new AbortController();
  const p1 = s.fetch('/api/reports/overview?x=1', a.signal);
  const p2 = s.fetch('/api/reports/overview?x=1', b.signal);
  assert.equal(seen.length, 1);
  a.abort();
  await assert.rejects(p1, /abort|hủy/i);
  await tick(40);
  assert.equal(seen[0].signal.aborted, false, 'còn một nơi chờ: request chung vẫn chạy');
  b.abort();
  await assert.rejects(p2, /abort|hủy/i);
  assert.equal(seen[0].signal.aborted, false, 'chưa hết nhịp chờ thì chưa huỷ');
  assert.equal(s.size(), 1);
  await tick(40);
  assert.equal(seen[0].signal.aborted, true, 'không còn ai chờ: request chung bị huỷ');
  assert.equal(s.size(), 0);
  // Nơi tới sau lượt huỷ gửi request mới, và nhận trả lời bình thường.
  const c = new AbortController();
  const p3 = s.fetch('/api/reports/overview?x=1', c.signal);
  assert.equal(seen.length, 2);
  release();
  assert.equal((await (await p3).json() as { n: number }).n, 2);
  assert.equal(s.size(), 0);
});

void test('request chung ở trình duyệt: nơi mới tới trong nhịp chờ thì dùng tiếp request cũ; nơi không đưa signal giữ request; signal đã huỷ thì không gửi gì', async () => {
  let calls = 0;
  const signals: AbortSignal[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const s = shareInflight(async (url, signal) => { calls += 1; signals.push(signal); await gate; return Response.json({ url }); }, 30);
  const a = new AbortController();
  const p1 = s.fetch('/u', a.signal);
  a.abort();
  await assert.rejects(p1);
  // Khối khác gắn vào ngay sau đó, hỏi đúng URL ấy.
  const b = new AbortController();
  const p2 = s.fetch('/u', b.signal);
  await tick(60);
  assert.equal(calls, 1);
  assert.equal(signals[0].aborted, false);
  // Nơi không đưa signal: dù mọi nơi khác huỷ, request vẫn chạy tới cùng.
  const p3 = s.fetch('/u', null);
  b.abort();
  await assert.rejects(p2);
  await tick(60);
  assert.equal(signals[0].aborted, false);
  const dead = new AbortController();
  dead.abort();
  await assert.rejects(s.fetch('/khac', dead.signal));
  assert.equal(calls, 1, 'signal đã huỷ từ trước: không mở request');
  release();
  assert.equal((await (await p3).json() as { url: string }).url, '/u');
});

void test('máy chủ PC: kết nối đóng trước khi trả lời xong thì người xem tính là đã rời; trả lời xong rồi đóng thì không', { timeout: 20000 }, async () => {
  const viewers: { roi: boolean }[] = [];
  let gone = 0;
  const pending: (() => void)[] = [];
  const server = createServer((req, res) => {
    viewers.push(watchViewer(res, () => { gone += 1; }));
    if (req.url === '/nhanh') { res.end('xong'); return; }
    pending.push(() => res.end('muộn'));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;
  try {
    // Lượt trả lời xong bình thường.
    await new Promise<void>((ok, fail) => {
      const rq = httpRequest({ port, host: '127.0.0.1', path: '/nhanh', agent: false }, (rs) => { rs.resume(); rs.on('end', ok); });
      rq.on('error', fail); rq.end();
    });
    // Lượt người xem bỏ giữa chừng: máy chủ chưa trả lời thì trình duyệt đã ngắt.
    await new Promise<void>((ok) => {
      const rq = httpRequest({ port, host: '127.0.0.1', path: '/cham', agent: false });
      rq.on('error', () => ok());
      rq.end();
      setTimeout(() => rq.destroy(), 100);
    });
    for (let i = 0; i < 50 && gone === 0; i += 1) await tick(20);
    assert.equal(viewers.length, 2);
    assert.equal(viewers[0].roi, false);
    assert.equal(viewers[1].roi, true);
    assert.equal(gone, 1);
    // Dấu nhường của request đi theo người xem: rời rồi thì phần tính còn lại là việc không ai chờ.
    assert.equal(nhuongKhi(() => viewers[1].roi, () => dangNhuong()), true);
    assert.equal(nhuongKhi(() => viewers[0].roi, () => dangNhuong()), false);
  } finally {
    for (const f of pending) f();
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

void test('tab tự nhận bản mới: mã đầu tiên là của trang; thấy mã khác là có bản mới; máy chủ quay về mã cũ thì hết; không có header thì bỏ qua', () => {
  assert.equal(BAN_HEADER, 'x-thp-ban');
  const t = taoTheoDoiBan();
  t.ghi(null); t.ghi(''); t.ghi(undefined);
  assert.equal(t.coBanMoi(), false);
  t.ghi('ban-a');
  assert.equal(t.coBanMoi(), false);
  t.ghi('ban-a'); t.ghi(null);
  assert.equal(t.coBanMoi(), false);
  t.ghi('ban-b');
  assert.equal(t.coBanMoi(), true);
  t.ghi(null);
  assert.equal(t.coBanMoi(), true, 'trả lời không có header (máy chủ khác) không xoá dấu');
  t.ghi('ban-a');
  assert.equal(t.coBanMoi(), false, 'máy chủ quay về bản của trang này');
});

void test('tab tự nhận bản mới: đổi trang thì tải đầy đủ; tự tải lại chỉ khi để yên 10 phút, không gõ, không khung nổi, không tự khoá, không trình chiếu', () => {
  const now = 1_800_000_000_000;
  const co = { coBanMoi: true, trinhChieu: false, lanTruoc: null, now };
  assert.equal(nenTaiDayDu(co), true);
  assert.equal(nenTaiDayDu({ ...co, coBanMoi: false }), false);
  assert.equal(nenTaiDayDu({ ...co, trinhChieu: true }), false);
  assert.equal(nenTaiDayDu({ ...co, lanTruoc: now - BAN_GAP_MS + 1000 }), false, 'vừa tự tải lại chưa đầy 5 phút: không tải lại nữa');
  assert.equal(nenTaiDayDu({ ...co, lanTruoc: now - BAN_GAP_MS }), true);
  const yen = { ...co, nghiMs: BAN_IDLE_MS, dangGo: false, khungNoi: false, tuKhoa: false };
  assert.equal(nenTuTaiLai(yen), true);
  assert.equal(nenTuTaiLai({ ...yen, nghiMs: BAN_IDLE_MS - 1 }), false);
  assert.equal(nenTuTaiLai({ ...yen, dangGo: true }), false);
  assert.equal(nenTuTaiLai({ ...yen, khungNoi: true }), false);
  assert.equal(nenTuTaiLai({ ...yen, tuKhoa: true }), false, 'tài khoản có tự khoá màn hình: không tải lại tại chỗ');
  assert.equal(nenTuTaiLai({ ...yen, trinhChieu: true }), false);
  assert.equal(nenTuTaiLai({ ...yen, coBanMoi: false }), false);
  assert.equal(nenTuTaiLai({ ...yen, lanTruoc: now - 60000 }), false);
  assert.equal(nenTaiLaiKhiThieuTep({ lanTruoc: null, now }), true);
  assert.equal(nenTaiLaiKhiThieuTep({ lanTruoc: now - 60000, now }), false);
  assert.equal(nenTaiLaiKhiThieuTep({ lanTruoc: now - BAN_GAP_MS, now }), true);
});

void test('máy chủ PC: đọc mã bản build từ thư mục client; header đặt sẵn trên res còn nguyên sau khi ghi trả lời', { timeout: 20000 }, async () => {
  const client = join(dir, 'client');
  assert.equal(buildIdOf(client), '');
  mkdirSync(join(client, '_next', 'static', 'chunks'), { recursive: true });
  mkdirSync(join(client, '_next', 'static', 'ma-ban-1'), { recursive: true });
  assert.equal(buildIdOf(client), '', 'chưa có _buildManifest.js');
  writeFileSync(join(client, '_next', 'static', 'ma-ban-1', '_buildManifest.js'), '');
  assert.equal(buildIdOf(client), 'ma-ban-1');
  // Cùng thứ tự như pc/server.ts: đặt mã bản lên res rồi mới ghi trả lời của worker (trả lời không có header cùng tên).
  const server = createServer((_req, res) => {
    res.setHeader(BAN_HEADER, buildIdOf(client));
    void writeResponse(res, Response.json({ ok: true }, { headers: { 'x-khac': '1' } }), false, ['a=1; Path=/']);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/x`);
    assert.equal(res.headers.get(BAN_HEADER), 'ma-ban-1');
    assert.equal(res.headers.get('x-khac'), '1');
    assert.deepEqual(res.headers.getSetCookie(), ['a=1; Path=/']);
    assert.deepEqual(await res.json(), { ok: true });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  }
});
