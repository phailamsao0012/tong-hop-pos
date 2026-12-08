// Lỗi giao diện tối (anh Vũ 08/12/2026 8h20, Sale > Tổng quan): khối ghi cứng nền trắng thành nền trắng chữ sáng ở chế độ tối,
// và thanh trên cùng nền trong để lộ chữ hàng Đang xem cuộn bên dưới. Nền khối phải theo token theme (bg-surface…).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []);
// Mô phỏng màn Zalo + mã QR: cố ý trắng như ảnh chụp điện thoại.
const ALLOW = new Set(['app/zalo-link-guide.tsx']);

void test('không ghi cứng nền trắng (bg-white) trong app/**/*.tsx, trừ mô phỏng màn Zalo', () => {
  const bad = files('app').filter((f) => !ALLOW.has(f) && /\bbg-white\b(?!\/)/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

void test('khối Dự đoán & khuyến nghị và khối ghép thiết bị dùng nền theo theme', () => {
  for (const f of ['app/advisor-panel.tsx', 'app/device-pair-panel.tsx']) assert.match(readFileSync(f, 'utf8'), /rounded-2xl border border-line bg-surface p-4/, f);
});

void test('thanh trên cùng nền đặc theo theme, không trong suốt (chữ cuộn bên dưới không lộ ra)', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  const topbar = css.match(/\.topbar \{ position: sticky;[^}]*\}/)?.[0] ?? '';
  assert.match(topbar, /background: var\(--bg\);/);
  assert.doesNotMatch(topbar, /transparent|backdrop-filter/);
});
