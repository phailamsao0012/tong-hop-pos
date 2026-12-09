import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markPcRuntime, onPc } from '@/lib/shared/pc-runtime';

// A2 sửa (09/12/2026): làm nóng chạy trên PC; cờ PC đặt lúc khởi động pc/server.ts, dùng chung qua globalThis.
void test('cờ PC: mặc định tắt (Cloudflare), bật sau markPcRuntime, đọc được qua globalThis', () => {
  assert.equal(onPc(), false);
  markPcRuntime();
  assert.equal(onPc(), true);
  assert.equal((globalThis as Record<symbol, unknown>)[Symbol.for('thp.pcRuntime')], true);
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('thp.pcRuntime')];
});
