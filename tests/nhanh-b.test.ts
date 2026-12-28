import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loadStored, orderStatements } from '../lib/pancake/sync';
import type { SourceOrder } from '../lib/pancake/pancake';
import { hasRawJsonOf, rawJsonJoin, rawJsonOf } from '../lib/pancake/raw-json';

// Đợt B "nhanh như Pancake" (anh Vũ duyệt 09/12/2026): JSON gốc đơn nằm ở raw_pos_order_json.
const at = '2026-10-15T02:00:00';
const base = (): SourceOrder => ({ id: 'b1', inserted_at: at, updated_at: at, status: 0, bill_phone_number: '0900000001', total_price: 100, items: [] });
const write = async (db: D1Database, o: SourceOrder) => {
  const s = orderStatements(db, 'p', '1', o, at, (await loadStored(db, 'p', [o])).get(`p:${o.id}`));
  if (s.length) await db.batch(s);
  return s.length;
};
const state = (raw: ReturnType<typeof emptyDb>['raw']) => ({
  inRow: raw.prepare('SELECT raw_json FROM raw_pos_orders WHERE id=?').get('p:b1')?.raw_json ?? null,
  side: raw.prepare('SELECT raw_json FROM raw_pos_order_json WHERE id=?').get('p:b1')?.raw_json ?? null,
});

void test('đơn mới: JSON chỉ ở bảng riêng; lặp lại không ghi; đổi JSON ghi bảng riêng', async () => {
  const { db, raw } = emptyDb(); const o = base();
  await write(db, o);
  const first = state(raw);
  assert.equal(first.inRow, null);
  assert.equal(JSON.parse(String(first.side)).id, 'b1');
  assert.equal(await write(db, o), 0);
  o.note = 'đổi ghi chú';
  await write(db, o);
  assert.equal(JSON.parse(String(state(raw).side)).note, 'đổi ghi chú');
  assert.equal(state(raw).inRow, null);
});

void test('đơn cũ còn JSON ở cột cũ: không đổi thì không ghi; đổi JSON thì chuyển sang bảng riêng và làm rỗng cột cũ', async () => {
  const { db, raw } = emptyDb(); const o = base();
  await write(db, o);
  // Giả dữ liệu trước đêm chuyển: JSON ở cột cũ, bảng riêng chưa có.
  raw.prepare('UPDATE raw_pos_orders SET raw_json=(SELECT raw_json FROM raw_pos_order_json WHERE id=?) WHERE id=?').run('p:b1', 'p:b1');
  raw.prepare('DELETE FROM raw_pos_order_json').run();
  assert.equal(await write(db, o), 0);
  assert.notEqual(state(raw).inRow, null);
  o.status = 1; o.updated_at = '2026-10-16T02:00:00';
  await write(db, o);
  const s = state(raw);
  assert.equal(s.inRow, null);
  assert.equal(JSON.parse(String(s.side)).status, 1);
  // Lượt sau (đọc lại từ DB) không ghi gì thêm.
  assert.equal(await write(db, o), 0);
});

void test('đọc JSON: bảng riêng trước, cột cũ sau; có/không có JSON', () => {
  const { raw } = emptyDb();
  const ins = raw.prepare("INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,fetched_at,raw_json) VALUES (?,'p','1',?,'2026-10-15',?)");
  ins.run('p:old', 'old', '{"v":"cũ"}');
  ins.run('p:new', 'new', null);
  ins.run('p:none', 'none', null);
  raw.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?)').run('p:new', '{"v":"mới"}');
  const sub = raw.prepare(`SELECT o.id, json_extract(${rawJsonOf('o')},'$.v') AS v, ${hasRawJsonOf('o')} AS has FROM raw_pos_orders o ORDER BY o.id`).all();
  assert.deepEqual(sub.map((r) => ({ ...r })), [
    { id: 'p:new', v: 'mới', has: 1 }, { id: 'p:none', v: null, has: 0 }, { id: 'p:old', v: 'cũ', has: 1 },
  ]);
  const rj = rawJsonJoin('o');
  const joined = raw.prepare(`SELECT o.id, json_extract(${rj.expr},'$.v') AS v FROM raw_pos_orders o ${rj.join} ORDER BY o.id`).all();
  assert.deepEqual(joined.map((r) => r.v), ['mới', null, 'cũ']);
});
