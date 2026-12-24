// Sổ đêm Sản phẩm (06/12/2026): trang Sản phẩm đọc sổ san_pham_ngay phải ra GIỐNG HỆT đọc đơn gốc (cùng dòng, cùng thứ tự, cùng số),
// với nhiều kỳ (chỉ hôm nay, kỳ bắt đầu trước khi có đơn, kỳ trước cắt giờ) × bộ POS; cả khi đơn cũ hoàn / trả một phần / bị xoá / bớt hàng
// sau khi đã dựng (ngày bẩn qua lượt đồng bộ thật), khi sổ chưa dựng / dựng dở / chữ ký cũ. Số ảo của bản demo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { demoWorld } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import { addDays, compareWindow, comparePeriod, todayVn } from '../lib/shared/report-time';
import { dayData, toSourceOrder } from '../lib/demo/world';
import { setPancakeTransport, type SourceOrder } from '../lib/pancake/pancake';
import { syncBackfill, syncRecent, type ShopRow } from '../lib/pancake/sync';
import { markDirtyOrder, type DirtyBuckets } from '../lib/reports/stats';
import { productsReport } from '../lib/reports/products-report';
import { SAN_PHAM_NGAY_READY_KEY, buildSanPhamDay, buildSanPhamNgayNightly, markSanPhamDirty, sanPhamNgaySig } from '../lib/reports/san-pham-ngay';

const now = Date.now();
const today = todayVn(now);
const DAYS = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
const ALL = POS.map((p) => p.id);
const POS_SETS = [ALL, [ALL[0]], ALL.slice(1, 3), ALL.slice(3), ['khong-co-pos']];
const monthStart = `${today.slice(0, 7)}-01`;
const PERIODS: [string, string][] = [
  [today, today], [DAYS[7], today], [DAYS[7], DAYS[12]], [DAYS[10], DAYS[10]], [addDays(DAYS[0], -8), DAYS[3]], [DAYS[0], today],
  ...(monthStart < today && monthStart > DAYS[0] ? [[monthStart, today] as [string, string]] : []),
];
const count = (raw: DatabaseSync, sql: string) => Number((raw.prepare(sql).get() as { n: number }).n);
const allDone = () => true;

async function sameAsRaw(label: string, opts: { periods?: [string, string][]; posSets?: string[][] } = {}) {
  for (const [start, end] of opts.periods ?? PERIODS) for (const posIds of opts.posSets ?? POS_SETS) {
    const q = { posIds, start, end };
    assert.deepEqual(await productsReport(q, { now }), await productsReport(q, { soDem: false, now }), `${label}: ${start}..${end} ${posIds.join(',')}`);
  }
}

/** Đơn demo của (POS, ngày) như Pancake trả lúc này, lọc theo điều kiện. */
function demoOrder(pos: string, day: string, ok: (o: SourceOrder) => boolean) {
  return orderOn(pos, [day], ok).order;
}
/** Đơn hợp điều kiện ở ngày đầu tiên có (trạng thái đơn ảo đổi theo giờ chạy: 0h50 ngày 25/12/2026 cả ngày 21/12 chưa có đơn đã nhận). Lấy ngày nào thì bỏ khỏi `days`. */
function orderOn(pos: string, days: string[], ok: (o: SourceOrder) => boolean) {
  for (const day of days) for (const d of dayData(pos, day).orders) {
    const order = toSourceOrder(d, now);
    if (!order || !ok(order)) continue;
    days.splice(days.indexOf(day), 1);
    return { day, order };
  }
  throw new Error(`không có đơn hợp ở ${pos} ${days.join(', ')}`);
}
const saleItems = (o: SourceOrder) => (o.items ?? []).filter((i) => !i.is_bonus_product && Number(i.quantity) > 0);

/** Đưa đơn qua lượt đồng bộ thật (Pancake giả trả đúng đơn này): ghi đơn, dựng stats_daily, đánh dấu ngày bẩn. */
async function syncOrders(db: D1Database, pos: string, orders: SourceOrder[], backfill = false) {
  setPancakeTransport(async () => Response.json({ success: true, data: orders, total_entries: orders.length }));
  const shop = { id: pos, shop_id: '1', enabled: 1, cursor: null, last_sync_at: null, users_synced_at: null, products_synced_at: null } as ShopRow;
  return backfill ? syncBackfill(db, shop, 'fake', { month: today.slice(0, 7), page: 1 }, 1) : syncRecent(db, shop, 'fake', 1);
}

void test('Sản phẩm: sổ đêm ra đúng số đơn gốc (kỳ, POS, cắt giờ), cả khi đơn cũ đổi sau khi dựng', async () => {
  const { raw, db } = await demoWorld(DAYS, now);
  try {
    assert.ok(count(raw, 'SELECT COUNT(*) AS n FROM raw_pos_order_items') > 500, 'bộ số ảo có dòng hàng');
    const cut = compareWindow(today, comparePeriod(DAYS[7], today, 'previous'), now);
    assert.ok(cut.cutoff, 'kỳ trước của kỳ tới hôm nay có cắt giờ');

    // 1. Chưa có bảng: đọc gốc. Chụp lại để so sau khi dựng.
    const snap = new Map<string, unknown>();
    for (const [start, end] of PERIODS) for (const posIds of POS_SETS) snap.set(`${start}|${end}|${posIds.join(',')}`, await productsReport({ posIds, start, end }, { soDem: false, now }));
    await sameAsRaw('chưa có sổ', { posSets: [ALL] });
    assert.ok((await productsReport({ posIds: ALL, start: DAYS[0], end: today }, { now })).rows.length > 3, 'có sản phẩm');

    // 2. Dựng dở: một (POS, ngày) có sổ, còn lại đọc gốc.
    await buildSanPhamDay(db, ALL[0], DAYS[9], now);
    await sameAsRaw('dựng một ngày', { posSets: [ALL, [ALL[0]]] });

    // 3. Dựng đủ: hôm nay không cất; cờ đã xong bật; số giống hệt bản chụp.
    await buildSanPhamNgayNightly(db, allDone, now);
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM san_pham_ngay WHERE day>='${today}'`), 0, 'không cất hôm nay');
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM san_pham_ngay_days WHERE day='${DAYS[12]}'`), ALL.length, 'mọi POS có dấu hôm qua');
    assert.equal((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(SAN_PHAM_NGAY_READY_KEY) as { value: string }).value, sanPhamNgaySig());
    for (const [start, end] of PERIODS) for (const posIds of POS_SETS) {
      assert.deepEqual(await productsReport({ posIds, start, end }, { now }), snap.get(`${start}|${end}|${posIds.join(',')}`), `đã dựng: ${start}..${end} ${posIds.join(',')}`);
    }
    // Dựng lại khi không có gì đổi: không ghi dòng sổ nào (chỉ dấu đã dựng).
    const before = count(raw, 'SELECT COUNT(*) AS n FROM san_pham_ngay');
    let w = 0;
    for (const p of ALL) w += await buildSanPhamDay(db, p, DAYS[11], now);
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM san_pham_ngay'), before);
    assert.equal(w, ALL.length * 2, 'chỉ xoá + ghi lại dấu đã dựng');

    // 4. Đúng là đọc sổ: sửa tay sổ thì kết quả lệch gốc; dựng lại thì khớp.
    raw.exec(`UPDATE san_pham_ngay SET revenue=revenue+1000000, qty=qty+5 WHERE day='${DAYS[10]}'`);
    const q = { posIds: ALL, start: DAYS[7], end: DAYS[12] };
    assert.notDeepEqual(await productsReport(q, { now }), await productsReport(q, { soDem: false, now }), 'sổ sửa tay phải làm lệch');
    for (const p of ALL) await buildSanPhamDay(db, p, DAYS[10], now);
    // Kỳ trước cắt giờ cũng đọc sổ cho các ngày đủ (ngày bị cắt đọc gốc).
    // Kỳ bắt đầu ngày 01 thì kỳ trước là cùng ngày tháng trước (ngoài bộ số ảo 14 ngày): chọn kỳ khác ngày 01, sửa tay ngày đầu
    // của chính kỳ trước (test hỏng ngày 07/12/2026 vì DAYS[7] rơi vào 01/12).
    const cutStart = DAYS[7].endsWith('-01') ? DAYS[8] : DAYS[7];
    const prevDay = comparePeriod(cutStart, today, 'previous').start;
    assert.ok(DAYS.includes(prevDay) && prevDay < cutStart, 'ngày sửa tay thuộc kỳ trước và có số ảo');
    raw.exec(`UPDATE san_pham_ngay SET revenue=revenue+1000000 WHERE day='${prevDay}'`);
    const cutQ = { posIds: ALL, start: cutStart, end: today };
    const a = await productsReport(cutQ, { now }), b = await productsReport(cutQ, { soDem: false, now });
    assert.ok(a.total.prevRevenue > b.total.prevRevenue, 'kỳ trước cắt giờ đọc sổ');
    assert.deepEqual(a.rows.map((r) => [r.name, r.revenue, r.qty, r.orders, r.returnedQty]), b.rows.map((r) => [r.name, r.revenue, r.qty, r.orders, r.returnedQty]));
    raw.exec(`UPDATE san_pham_ngay SET revenue=revenue-1000000 WHERE day='${prevDay}'`);
    await sameAsRaw('dựng lại sau sửa tay', { posSets: [ALL] });

    // 5. Đơn cũ đổi sau khi dựng, qua lượt đồng bộ thật: hoàn cả đơn, trả một phần, xoá đơn, bớt một dòng hàng.
    const pos = ALL[0];
    const older = [DAYS[8], DAYS[9], DAYS[7]], newer = [DAYS[10], DAYS[11], DAYS[12]];
    const { day: day1, order: returned } = orderOn(pos, older, (o) => o.status === 3 && saleItems(o).length > 0);
    returned.status = 5; returned.updated_at = new Date(now).toISOString().slice(0, 19);
    for (const i of returned.items ?? []) i.returned_count = i.quantity;
    const { day: day2, order: partial } = orderOn(pos, older, (o) => o.status === 3 && saleItems(o).some((i) => Number(i.quantity) >= 1));
    const pi = saleItems(partial)[0];
    pi.returned_count = 1;
    partial.updated_at = returned.updated_at;
    const { day: day3, order: deleted } = orderOn(pos, newer, (o) => ![0, 6, 7].includes(Number(o.status)) && saleItems(o).length > 0);
    deleted.status = 7; deleted.updated_at = returned.updated_at;
    const { day: day4, order: fewer } = orderOn(pos, newer, (o) => ![0, 6, 7].includes(Number(o.status)) && (o.items ?? []).length > 1 && saleItems(o).length > 0);
    fewer.items = (fewer.items ?? []).filter((i) => i !== saleItems(fewer)[0]);
    fewer.updated_at = returned.updated_at;

    const qPos = { posIds: [pos], start: DAYS[7], end: DAYS[12] };
    const oldNumbers = await productsReport(qPos, { now });
    await syncOrders(db, pos, [returned, partial]);
    await syncOrders(db, pos, [deleted, fewer], true);
    const dirtyDays = (raw.prepare('SELECT day FROM san_pham_ngay_dirty WHERE pos_id=? ORDER BY day').all(pos) as { day: string }[]).map((r) => r.day);
    for (const d of [day1, day2, day3, day4]) assert.ok(dirtyDays.includes(d), `ngày ${d} bẩn sau đồng bộ`);
    assert.ok(!dirtyDays.includes(today), 'không đánh dấu hôm nay');
    const fresh = await productsReport(qPos, { soDem: false, now });
    assert.notDeepEqual(fresh, oldNumbers, 'đơn đổi làm đổi số');
    await sameAsRaw('ngày bẩn đọc gốc');

    // Không đánh dấu bẩn thì sổ cũ sẽ sai: chứng minh dấu bẩn là cần (bỏ dấu tạm, so lệch, rồi trả lại).
    raw.exec('CREATE TEMP TABLE keep AS SELECT * FROM san_pham_ngay_dirty; DELETE FROM san_pham_ngay_dirty;');
    assert.notDeepEqual(await productsReport(qPos, { now }), fresh, 'bỏ dấu bẩn thì sổ cũ ra số cũ');
    raw.exec('INSERT INTO san_pham_ngay_dirty SELECT * FROM keep; DROP TABLE keep;');

    // Đêm dựng lại ngày bẩn: hết bẩn, số vẫn giống hệt gốc.
    await buildSanPhamNgayNightly(db, allDone, now);
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM san_pham_ngay_dirty'), 0);
    await sameAsRaw('sau khi dựng lại ngày bẩn');
    assert.deepEqual(await productsReport(qPos, { now }), fresh);

    // 6. Chữ ký cũ (đổi công thức): mọi ngày đọc gốc, vẫn đúng số.
    raw.exec("UPDATE san_pham_ngay_days SET sig='0'");
    raw.exec(`UPDATE san_pham_ngay SET revenue=revenue+7 WHERE day='${DAYS[12]}'`);
    await sameAsRaw('chữ ký cũ', { posSets: [ALL, [ALL[0]]] });
  } finally { raw.close(); }
});

void test('Sản phẩm: dấu bẩn bỏ qua hôm nay và khi chưa có bảng; đêm dừng theo hạn mức rồi làm tiếp', async () => {
  const days = [addDays(today, -3), addDays(today, -2), addDays(today, -1), today];
  const { raw, db } = await demoWorld(days, now);
  try {
    const dirty: DirtyBuckets = new Map([[ALL[0], new Set([days[0], today])]]);
    assert.equal(await markSanPhamDirty(db, dirty, now), 0, 'chưa có bảng: bỏ qua, không lỗi');
    // Hạn mức: chỉ làm một (POS, ngày) rồi dừng; chưa bật cờ xong.
    let n = 0;
    await buildSanPhamNgayNightly(db, () => n++ < 1, now);
    assert.equal(count(raw, 'SELECT COUNT(*) AS n FROM san_pham_ngay_days'), 1);
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM app_settings WHERE key='${SAN_PHAM_NGAY_READY_KEY}'`), 0);
    await sameAsRaw('dựng dở theo hạn mức', { periods: [[days[0], today], [days[2], days[2]]], posSets: [ALL] });
    await buildSanPhamNgayNightly(db, allDone, now);
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM app_settings WHERE key='${SAN_PHAM_NGAY_READY_KEY}'`), 1);
    assert.equal(await markSanPhamDirty(db, dirty, now), 1, 'chỉ ngày đã qua');
    assert.equal(await markSanPhamDirty(db, dirty, now), 0, 'đã bẩn: không ghi lại');
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM san_pham_ngay_dirty WHERE day='${today}'`), 0);
    // Đơn mới qua markDirtyOrder: đánh dấu đúng ngày tạo.
    const d2: DirtyBuckets = new Map();
    const o = demoOrder(ALL[1], days[1], () => true);
    markDirtyOrder(d2, ALL[1], o);
    await markSanPhamDirty(db, d2, now);
    assert.equal(count(raw, `SELECT COUNT(*) AS n FROM san_pham_ngay_dirty WHERE pos_id='${ALL[1]}' AND day='${days[1]}'`), 1);
    await sameAsRaw('có ngày bẩn', { periods: [[days[0], today]], posSets: [ALL, [ALL[1]]] });
  } finally { raw.close(); }
});
