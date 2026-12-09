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
/** Giờ VN HH:MM:SS của mốc ms. */
const vnClock = (ms: number) => new Date(ms + 7 * 3600000).toISOString().slice(11, 19);
/** Một dòng log câu chậm: giờ VN lúc câu xong, tổng, thời gian chờ luồng và thời gian chạy tách riêng (đợt E 09/12/2026: để biết câu
 *  chậm vì chính nó hay vì xếp hàng sau câu khác), nguồn, luồng, 200 ký tự đầu của câu (không có giá trị bind). */
export function slowQueryLine(q: { origin: string; lane: string; sql: string; runMs: number; waitMs: number; batch?: number; at?: number }) {
  const sql = q.sql.replace(/\s+/g, ' ').trim().slice(0, 200);
  return `${vnClock(q.at ?? Date.now())} câu chậm ${q.runMs + q.waitMs} ms (chờ luồng ${q.waitMs} ms, chạy ${q.runMs} ms) ${q.origin || 'không rõ nguồn'} ${q.lane}${q.batch && q.batch > 1 ? ` lô ${q.batch} câu` : ''}: ${sql}`;
}
