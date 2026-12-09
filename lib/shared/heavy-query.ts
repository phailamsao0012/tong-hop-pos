// Câu báo cáo nặng (sự cố 08/12/2026 10h07–10h22: /api/reports/customers mỗi lượt 400–600 s, 6–8 lượt cùng lúc chiếm hết
// 6 luồng đọc trên PC, mọi trang và đồng bộ xếp hàng). Đánh dấu theo từng request bằng AsyncLocalStorage: D1 trên PC (pc/d1.ts)
// chỉ cho câu nặng chạy trên 2 luồng đọc riêng và cắt câu quá HEAVY_TIMEOUT_MS. Trên Cloudflare chỉ có tác dụng gộp lượt trùng.
import { AsyncLocalStorage } from 'node:async_hooks';

/** Giới hạn một câu nặng trên PC; quá thì luồng đọc đó bị dừng và dựng lại. */
export const HEAVY_TIMEOUT_MS = 60_000;

// Một kho dùng chung qua globalThis: web (dist/server) và D1 của PC (dist/pc) là hai bản build riêng, mỗi bản có bản sao module này.
const KEY = Symbol.for('thp.heavyQuery');
// Giá trị: true = câu nặng (luồng nặng, giới hạn HEAVY_TIMEOUT_MS); object = việc nền (luồng nền riêng, giới hạn riêng).
type Mark = true | { background: true; timeoutMs: number };
const g = globalThis as { [KEY]?: AsyncLocalStorage<Mark> };
const store = (g[KEY] ??= new AsyncLocalStorage<Mark>());
/** Chạy fn với mọi câu D1 bên trong được coi là câu nặng. */
export const heavyQuery = <T>(fn: () => T): T => store.run(true, fn);
export const isHeavyQuery = () => store.getStore() === true;
/** Câu của việc nền đang chạy: giới hạn (ms); undefined = không phải việc nền. */
export const backgroundTimeoutMs = () => { const v = store.getStore(); return typeof v === 'object' ? v.timeoutMs : undefined; };

/** Giới hạn một câu của việc nền (đồng bộ, cron): rộng hơn câu báo cáo vì lỗi giữa chừng làm lượt đồng bộ phải chạy lại. */
export const BACKGROUND_TIMEOUT_MS = 300_000;
/** Việc nền trên PC (bộ hẹn giờ đồng bộ, cron; đợt E 09/12/2026): mọi câu đọc đi luồng nền riêng (pc/d1.ts), không chiếm luồng của
 *  trang hay của báo cáo nặng. Câu bên trong tự gọi heavyQuery (làm nóng báo cáo) thì đi luồng nặng như báo cáo. */
export const backgroundQuery = <T>(fn: () => T, timeoutMs = BACKGROUND_TIMEOUT_MS): T => store.run({ background: true, timeoutMs }, fn);

/** Gộp lượt trùng: cùng khoá đang tính thì chờ chung kết quả, không chạy câu thứ hai. */
export function singleFlight<T>() {
  const running = new Map<string, Promise<T>>();
  return {
    run(key: string, fn: () => Promise<T>): Promise<T> {
      const got = running.get(key);
      if (got) return got;
      const p = fn().finally(() => running.delete(key));
      running.set(key, p);
      return p;
    },
    size: () => running.size,
  };
}

/** Quá ms thì trả lỗi (việc bên dưới vẫn chạy tiếp tới khi tự xong hoặc bị luồng đọc cắt). */
export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error(message)), ms); })]).finally(() => clearTimeout(timer));
}

/** Nhớ kết quả ttlMs theo khoá, theo từng DB; mốc "dữ liệu đổi" (app_settings data_changed_at, lib/ops/data-version.ts) đổi thì tính lại.
 *  Cùng khoá đang tính thì chờ chung (tốc độ bước 1, anh Vũ duyệt 08/12/2026: huy hiệu CSKH, thâm niên ~3,3 s). */
export function versionedMemo<T>(ttlMs: number) {
  const store = new WeakMap<D1Database, Map<string, { at: number; ver: string; value: T }>>();
  const flights = new WeakMap<D1Database, ReturnType<typeof singleFlight<T>>>();
  return async (db: D1Database, key: string, compute: () => Promise<T>): Promise<T> => {
    const ver = String((await db.prepare("SELECT value FROM app_settings WHERE key='data_changed_at'").first<{ value: string }>().catch(() => null))?.value ?? '');
    let map = store.get(db);
    if (!map) store.set(db, map = new Map());
    const hit = map.get(key);
    if (hit && hit.ver === ver && Date.now() - hit.at < ttlMs) return hit.value;
    let f = flights.get(db);
    if (!f) flights.set(db, f = singleFlight<T>());
    return f.run(`${key}|${ver}`, async () => {
      const value = await compute();
      map.set(key, { at: Date.now(), ver, value });
      if (map.size > 300) map.delete(map.keys().next().value!);
      return value;
    });
  };
}
