// Thẻ nhóm đơn ở Tổng quan Sale trong một lượt gọi (26/12/2026, plan docs/plans/2026-12-26-the-nhom-don-mot-luot).
// /api/reports/overview?segmentCards=1 phải ra đúng số của từng lượt ?productSegment=<thẻ> đủ bộ mà khối thẻ gọi trước đây,
// ở mọi đường tính: đọc đơn gốc, đọc bảng tính sẵn theo thẻ, kỳ so sánh cắt giờ, lọc người bán, lọc trạng thái, bộ lọc Bao gồm / Loại trừ.
// Và phải nhẹ hơn hẳn: số câu SQL đọc đơn gốc của một lượt mới ít hơn nhiều so với 7 lượt cũ.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';
import { SEGMENT_KEYS, segmentsFor, type SegmentKey } from '../lib/pancake/order-segments';
import { SEGMENT_EPOCH, SEGMENT_READY_KEY, SELLER_PRODUCT_EPOCH, SELLER_PRODUCT_READY_KEY, resetSegmentReadyMemo } from '../lib/reports/stats';
import type { SegmentCards } from '../lib/reports/segment-cards';

const NOW = Date.parse('2026-11-05T05:00:00Z'); // 12:00 giờ Việt Nam
const TODAY = '2026-11-05';
const DAYS = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13));
const ALL = POS.map((p) => p.id);

type Total = { closedNet: number; closedOrders: number; averageOrder: number | null };
type Full = {
  filters: { productSegment: string };
  current: { total: Total; byEmployee: ({ sellerId: string; name: string } & Total)[]; byProduct: { name: string; closedQuantity: number; closedTotal: number }[] };
  compare: { total: Total } | null;
};
const pickTotal = (t: Total) => ({ closedNet: t.closedNet, closedOrders: t.closedOrders, averageOrder: t.averageOrder });

/** Dạng thẻ rút từ bản đủ của một thẻ: đúng các trường khối thẻ hiện. */
function expectedCard(key: SegmentKey, full: Full) {
  return {
    key,
    current: {
      total: pickTotal(full.current.total),
      byEmployee: full.current.byEmployee.map((r) => ({ sellerId: r.sellerId, name: r.name, closedNet: r.closedNet, closedOrders: r.closedOrders })),
      byProduct: key === 'khac' ? full.current.byProduct.map((p) => ({ name: p.name, closedQuantity: p.closedQuantity, closedTotal: p.closedTotal })) : [],
    },
    compare: full.compare ? { total: pickTotal(full.compare.total) } : null,
  };
}

function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}

void test('một lượt segmentCards ra đúng số từng thẻ của bản đủ, ở mọi đường tính', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(DAYS, NOW);
  try {
    await loginAs(raw, 'owner');
    const overview = (await import('../app/api/reports/overview/route')).GET;
    const get = async <T>(path: string) => {
      const res = await overview(new Request(`http://local${path}`));
      assert.equal(res.status, 200, path);
      return await res.json() as T;
    };
    const seller = String(raw.prepare("SELECT seller_id FROM raw_pos_orders WHERE seller_id IS NOT NULL AND seller_id<>'' GROUP BY seller_id ORDER BY COUNT(*) DESC LIMIT 1").get()!.seller_id);
    const loc = `loc=${encodeURIComponent(JSON.stringify([{ f: 'status', m: 'out', v: ['6'] }]))}`;
    const scenarios: { name: string; q: string; posIds: string[] }[] = [
      { name: 'hôm nay, mọi POS (kỳ so sánh cắt giờ)', q: `start=${TODAY}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale`, posIds: ALL },
      { name: '7 ngày tới hôm nay', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale`, posIds: ALL },
      { name: '5 ngày đã qua (kỳ so sánh đủ ngày)', q: `start=${addDays(TODAY, -6)}&end=${addDays(TODAY, -2)}&posIds=${ALL.join(',')}&team=sale`, posIds: ALL },
      { name: 'một POS', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=sieu-vo-gao&team=sale`, posIds: ['sieu-vo-gao'] },
      { name: 'POS chỉ có một thẻ', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=oxytetra&team=sale`, posIds: ['oxytetra'] },
      { name: 'một người bán', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale&employeeIds=${seller}`, posIds: ALL },
      { name: 'lọc trạng thái Giao thành công', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale&status=delivered`, posIds: ALL },
      { name: 'mọi bộ phận', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=${ALL.join(',')}&team=all`, posIds: ALL },
      { name: 'bộ lọc Loại trừ đơn hủy (đường lọc đơn gốc)', q: `start=${addDays(TODAY, -6)}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale&${loc}`, posIds: ALL },
    ];
    const seenSegments = new Set<string>();
    const check = async (label: string) => {
      for (const s of scenarios) {
        const segs = segmentsFor(s.posIds);
        const got = await get<SegmentCards>(`/api/reports/overview?${s.q}&compare=previous&segmentCards=1`);
        assert.deepEqual(got.cards.map((c) => c.key), segs, `${label} · ${s.name}: đúng các thẻ của POS đang chọn`);
        for (const seg of segs) {
          const full = await get<Full>(`/api/reports/overview?${s.q}&groupBy=day&compare=previous&productSegment=${seg}`);
          assert.equal(full.filters.productSegment, seg);
          assert.deepEqual(got.cards.find((c) => c.key === seg), expectedCard(seg, full), `${label} · ${s.name} · thẻ ${seg}`);
          if (full.current.total.closedOrders > 0) seenSegments.add(seg);
          if (s.name.startsWith('hôm nay')) assert.ok(full.compare, 'kỳ so sánh có số');
        }
      }
    };
    // 1) Bảng tính sẵn theo thẻ chưa bật: mọi số tính từ đơn gốc.
    await check('đơn gốc');
    // 2) Bật bảng tính sẵn theo thẻ và theo người bán × sản phẩm (như web thật): kỳ đủ ngày đọc bảng tính sẵn.
    const set = (k: string, v: string) => raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,'x') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(k, v);
    set(SEGMENT_READY_KEY, String(SEGMENT_EPOCH));
    set(SELLER_PRODUCT_READY_KEY, String(SELLER_PRODUCT_EPOCH));
    resetSegmentReadyMemo();
    mock.timers.tick(11 * 60000);
    await check('bảng tính sẵn');
    // Bộ số ảo phải có đơn chốt ở nhiều thẻ, kể cả Khác, thì phép so mới có nghĩa.
    assert.ok(seenSegments.has('khac') && seenSegments.size >= 4, `thẻ có đơn chốt: ${[...seenSegments].join(', ')}`);

    // 3) Nhẹ hơn hẳn: một lượt mới so với các lượt cũ của cùng trang (mọi POS, hôm nay), đếm câu SQL có đọc đơn gốc.
    const q = scenarios[0].q;
    const rawSql = (seen: string[]) => seen.filter((x) => /raw_pos_orders/.test(x)).length;
    let rec = recordSql(db);
    for (const seg of SEGMENT_KEYS) await get(`/api/reports/overview?${q}&groupBy=day&compare=previous&productSegment=${seg}`);
    rec.restore();
    const old = { all: rec.seen.length, raw: rawSql(rec.seen) };
    rec = recordSql(db);
    await get(`/api/reports/overview?${q}&compare=previous&segmentCards=1`);
    rec.restore();
    const now = { all: rec.seen.length, raw: rawSql(rec.seen) };
    console.log(`thẻ nhóm đơn, mọi POS, hôm nay: 7 lượt cũ ${old.all} câu (${old.raw} câu đọc đơn gốc); 1 lượt mới ${now.all} câu (${now.raw} câu đọc đơn gốc)`);
    assert.ok(now.raw * 5 <= old.raw, `câu đọc đơn gốc phải giảm ít nhất 5 lần: cũ ${old.raw}, mới ${now.raw}`);
    assert.ok(now.all * 2 <= old.all, `tổng số câu phải giảm ít nhất một nửa: cũ ${old.all}, mới ${now.all}`);
  } finally { logout(); raw.close(); mock.timers.reset(); resetSegmentReadyMemo(); }
});

void test('segmentCards giữ quyền như overview: chưa đăng nhập 401, kỳ sai 400', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { raw } = await demoWorld([TODAY], NOW);
  try {
    const overview = (await import('../app/api/reports/overview/route')).GET;
    const q = `start=${TODAY}&end=${TODAY}&posIds=${ALL.join(',')}&team=sale&compare=previous&segmentCards=1`;
    assert.equal((await overview(new Request(`http://local/api/reports/overview?${q}`))).status, 401);
    await loginAs(raw, 'owner');
    assert.equal((await overview(new Request(`http://local/api/reports/overview?${q}`))).status, 200);
    assert.equal((await overview(new Request(`http://local/api/reports/overview?${q.replace(`end=${TODAY}`, 'end=2026-01-01')}`))).status, 400);
    assert.equal((await overview(new Request(`http://local/api/reports/overview?${q.replace('sieu-vo-gao', 'pos-la')}`))).status, 400);
  } finally { logout(); raw.close(); mock.timers.reset(); }
});
