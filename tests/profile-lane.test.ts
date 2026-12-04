import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLane } from '../lib/reports/profile-lane';

const defer = () => { let resolve!: (v: string) => void; const p = new Promise<string>((r) => { resolve = r; }); return { p, resolve }; };

void test('cùng khoá dùng chung một lần tính đang chạy', async () => {
  const lane = createLane();
  let runs = 0;
  const d = defer();
  const a = lane('id1|', () => { runs++; return d.p; });
  const b = lane('id1|', () => { runs++; return d.p; });
  d.resolve('xong');
  assert.equal(await a, 'xong');
  assert.equal(await b, 'xong');
  assert.equal(runs, 1);
});

void test('khoá khác chờ lần trước xong mới chạy, lỗi không chặn hàng', async () => {
  const lane = createLane();
  const order: string[] = [];
  const d = defer();
  const a = lane('a', async () => { order.push('a bắt đầu'); const v = await d.p; order.push('a xong'); return v; });
  const b = lane('b', async () => { order.push('b bắt đầu'); return 'b'; });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(order, ['a bắt đầu']);
  d.resolve('a');
  assert.equal(await a, 'a');
  assert.equal(await b, 'b');
  assert.deepEqual(order, ['a bắt đầu', 'a xong', 'b bắt đầu']);
  const c = lane('c', () => Promise.reject(new Error('hỏng')));
  await assert.rejects(c, /hỏng/);
  assert.equal(await lane('d', async () => 'd'), 'd');
  assert.equal(await lane('c', async () => 'c lại'), 'c lại');
});
