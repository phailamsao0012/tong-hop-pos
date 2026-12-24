import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { CUSTOMER_WALK_CALLS_PER_HOUR, CUSTOMER_WALK_MAX_PAGES_PER_WINDOW, CUSTOMER_WALK_REPEAT_DAYS, outsideWindow, syncCustomersBackfill, type CustomerCursor } from '../lib/pancake/customers-sync';
import { setPancakeTransport } from '../lib/pancake/pancake';

// Sửa nạp khách cũ đọc lặp vòng (10/12/2026): một POS ~13,7 nghìn khách mà bộ đếm vòng lên 19 nghìn, đọc hàng trăm nghìn dòng/giờ.
// Pancake giả: khách ảo với updated_at rải đều; lọc theo cửa sổ tính cả hai đầu (giống Pancake), đếm số lượt gọi.
const NOW = Date.parse('2026-12-09T16:00:00Z'); // 23h VN
type Fake = { calls: number; listed: Map<string, number> };
function fakePancake(n: number, opts: { ignoreWindow?: boolean; stuckPage?: boolean; spacingSec?: number } = {}): Fake {
  const spacing = opts.spacingSec ?? 3600;
  // Mốc trùng ranh giới cửa sổ: khách cách nhau đúng số giây tròn, nhiều khách rơi đúng mốc đầu/cuối cửa sổ.
  const all = Array.from({ length: n }, (_, i) => ({ id: `kh-${i}`, customer_id: `src-${i}`, name: 'Khách ảo', notes: [], updated_at: new Date((Math.floor(NOW / 1000) - 60 - i * spacing) * 1000).toISOString() }));
  const fake: Fake = { calls: 0, listed: new Map() };
  setPancakeTransport(async (url) => {
    fake.calls++;
    const q = url.searchParams, size = Number(q.get('page_size')), page = Number(q.get('page_number'));
    const s = Number(q.get('start_time_updated_at') ?? -Infinity), e = Number(q.get('end_time_updated_at') ?? Infinity);
    const inWin = opts.ignoreWindow ? all : all.filter((c) => { const t = Date.parse(c.updated_at) / 1000; return t >= s && t <= e; });
    const data = opts.stuckPage ? inWin.slice(0, size) : inWin.slice((page - 1) * size, page * size);
    if (size > 1) for (const c of data) fake.listed.set(c.id, (fake.listed.get(c.id) ?? 0) + 1);
    return Response.json({ success: true, data, total_entries: all.length });
  });
  return fake;
}
async function walk(fake: Fake, opts: { maxBatches?: number; hourStepMs?: number; callsPerHour?: number; tu?: CustomerCursor } = {}, t?: { mock: { timers: { setTime(n: number): void } } }) {
  const f = emptyDb({}, { estimateIndexes: true });
  let cursor: CustomerCursor = opts.tu ?? { page: 1 }, batches = 0, clock = NOW;
  const perHour = new Map<string, number>();
  try {
    for (; batches < (opts.maxBatches ?? 500); batches++) {
      const before = fake.calls;
      const r = await syncCustomersBackfill(f.db, { id: 'pos-ao', shop_id: '1' }, 'fake', cursor, 12, undefined, opts.callsPerHour);
      cursor = r.cursor;
      perHour.set(cursor.hourKey!, (perHour.get(cursor.hourKey!) ?? 0) + fake.calls - before);
      if (r.completed) break;
      if (r.capped && opts.hourStepMs && t) { clock += opts.hourStepMs; t.mock.timers.setTime(clock); }
    }
    return { cursor, batches, perHour };
  } finally { f.raw.close(); }
}

void test('một vòng đọc mỗi khách đúng một lần, kể cả khách nằm đúng mốc cửa sổ; đủ số khách thì dừng', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const fake = fakePancake(1500, { spacingSec: 86400 / 50 }); // 50 khách/ngày, nhiều khách trùng mốc ngày
    const { cursor } = await walk(fake, { callsPerHour: Infinity });
    assert.equal(cursor.completed, true);
    assert.equal(fake.listed.size, 1500);
    assert.ok([...fake.listed.values()].every((v) => v === 1), 'không khách nào đọc hai lần');
    assert.equal(cursor.fetched, 1500);
    // Dừng khi đủ số khách, không lùi tiếp tới 2023 (1500 khách / 50 mỗi ngày = 30 ngày).
    assert.equal(cursor.stopReason, 'đã đủ số khách');
    assert.ok(fake.calls < 60, `số lượt gọi ${fake.calls}`);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});

void test('Pancake bỏ qua lọc thời gian: dừng ngay sau trang đầu, không đọc lại cả cửa hàng', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const fake = fakePancake(5000, { ignoreWindow: true, spacingSec: 86400 });
    const { cursor } = await walk(fake, { callsPerHour: Infinity });
    assert.equal(cursor.completed, true);
    assert.equal(cursor.stopReason, 'Pancake bỏ qua lọc thời gian');
    assert.ok(fake.calls <= 3, `số lượt gọi ${fake.calls}`);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});

void test('giờ Pancake không có chữ Z là giờ UTC: máy đặt giờ Việt Nam không coi khách sửa lúc nửa đêm là ngoài cửa sổ', () => {
  const cu = process.env.TZ, dau = Date.parse('2026-12-16T15:33:06Z') / 1000, cuoi = dau + 86400;
  const trang = (gio: string) => Array.from({ length: 100 }, (_, i) => ({ id: `k${i}`, updated_at: gio }));
  try {
    for (const tz of ['UTC', 'Asia/Ho_Chi_Minh', 'America/Los_Angeles']) {
      process.env.TZ = tz;
      assert.equal(outsideWindow(trang('2026-12-16T17:00:00'), dau, cuoi), 0, `${tz}: 0h đêm giờ Việt Nam, trong cửa sổ`);
      assert.equal(outsideWindow(trang('2026-12-16T17:00:00.000Z'), dau, cuoi), 0, tz);
      assert.equal(outsideWindow(trang('2026-12-16T14:00:00'), dau, cuoi), 100, `${tz}: trước cửa sổ hơn một giờ`);
      assert.equal(outsideWindow(trang('2026-12-17T17:00:00'), dau, cuoi), 100, `${tz}: sau cửa sổ hơn một giờ`);
    }
  } finally { if (cu === undefined) delete process.env.TZ; else process.env.TZ = cu; }
});

void test('vòng đêm sau lần nạp đầu chỉ đọc lại khách có sửa trong 60 ngày; lần nạp đầu vẫn đọc hết', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const n = 24 * 200; // mỗi giờ một khách, 200 ngày
    const dau = await walk(fakePancake(n), { callsPerHour: Infinity });
    assert.equal(dau.cursor.fetched, n);
    const fake = fakePancake(n), { cursor } = await walk(fake, { callsPerHour: Infinity, tu: { page: 1, firstCompletedAt: '2026-09-19T00:00:00.000Z' } });
    assert.deepEqual([cursor.completed, cursor.stopReason, cursor.firstCompletedAt], [true, 'đủ 60 ngày', '2026-09-19T00:00:00.000Z']);
    const canDoc = 24 * CUSTOMER_WALK_REPEAT_DAYS;
    for (let i = 0; i < canDoc; i++) assert.ok(fake.listed.has(`kh-${i}`), `khách sửa ${i} giờ trước`);
    assert.ok(fake.listed.size <= canDoc + 24 * 31, `đọc ${fake.listed.size} khách`);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});

void test('trang sau không tiến (Pancake trả mãi trang đầu): coi là hết cửa sổ, không đếm lại', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const fake = fakePancake(3000, { stuckPage: true, spacingSec: 60 }); // 3000 khách trong ~2 ngày, mỗi cửa sổ > 100 khách
    const { cursor, batches } = await walk(fake, { callsPerHour: Infinity, maxBatches: 200 });
    assert.ok(batches < 200, 'vòng phải dừng');
    assert.equal(cursor.completed, true);
    // Bộ đếm chỉ cộng trang mới, không cộng trang Pancake trả lặp.
    assert.equal(cursor.fetched, fake.listed.size);
    assert.ok(fake.calls < 100, `số lượt gọi ${fake.calls}`);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});

void test('trần lượt gọi mỗi giờ mỗi POS: chạm trần thì nghỉ tới giờ sau, sang giờ mới chạy tiếp tới xong', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    assert.equal(CUSTOMER_WALK_CALLS_PER_HOUR, 150);
    assert.ok(CUSTOMER_WALK_MAX_PAGES_PER_WINDOW >= 5);
    const fake = fakePancake(40000, { spacingSec: 600 });
    const { cursor, perHour } = await walk(fake, { hourStepMs: 3600000, maxBatches: 2000 }, t);
    assert.equal(cursor.completed, true);
    assert.equal(fake.listed.size, 40000);
    assert.ok(perHour.size >= 3, 'phải trải qua nhiều giờ');
    for (const [h, n] of perHour) assert.ok(n <= CUSTOMER_WALK_CALLS_PER_HOUR, `${h}: ${n} lượt`);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});
