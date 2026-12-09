// Nguồn của câu D1 (đường dẫn request hay việc nền), để PC ghi log câu chậm kèm chỗ gọi (nhanh như Pancake A6, anh Vũ duyệt 09/12/2026).
// Kho dùng chung qua globalThis như heavy-query.ts: web (dist/server) và D1 của PC (dist/pc) là hai bản build riêng.
import { AsyncLocalStorage } from 'node:async_hooks';

const KEY = Symbol.for('thp.queryOrigin');
const g = globalThis as { [KEY]?: AsyncLocalStorage<string> };
const store = (g[KEY] ??= new AsyncLocalStorage<string>());
/** Chạy fn với mọi câu D1 bên trong ghi nguồn là `origin` (vd. "GET /api/reports/overview", "cron"). */
export const withQueryOrigin = <T>(origin: string, fn: () => T): T => store.run(origin, fn);
export const queryOrigin = () => store.getStore() ?? '';

/** Ngưỡng ghi log câu chậm (tính cả lúc chờ luồng). */
export const SLOW_QUERY_MS = 1000;
/** Một dòng log câu chậm: nguồn, luồng, thời gian chạy / chờ, 200 ký tự đầu của câu (không có giá trị bind). */
export function slowQueryLine(q: { origin: string; lane: string; sql: string; runMs: number; waitMs: number; batch?: number }) {
  const sql = q.sql.replace(/\s+/g, ' ').trim().slice(0, 200);
  return `câu chậm ${q.runMs + q.waitMs} ms (chạy ${q.runMs}, chờ ${q.waitMs}) ${q.origin || 'không rõ nguồn'} ${q.lane}${q.batch && q.batch > 1 ? ` lô ${q.batch} câu` : ''}: ${sql}`;
}
