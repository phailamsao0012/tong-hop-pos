// Tính chung một kỳ (26/12/2026, plan docs/plans/2026-12-26-giu-nong-tinh-chung-ky).
// Nhiều khối trên một trang, và lượt làm nóng, xin cùng một kỳ của cùng phạm vi bằng các URL viết khác nhau (có / không so sánh, có / không
// dự báo, thứ tự tham số khác). Bản lưu báo cáo khoá theo URL nên kỳ đó bị tính lại mỗi URL một lần (sổ lượt xem 24–26/12: Tổng quan CSKH
// tính kỳ này 2 lần, trang Theo team 3 lần). Ở đây gộp theo đúng tham số của phần tính:
//  - cùng khoá đang tính thì chờ chung một kết quả (tách theo loại luồng, để lượt của người xem không chờ một việc nền);
//  - request được worker gắn phiên bản dữ liệu (chuỗi đang làm khoá bản lưu báo cáo) thì kết quả được giữ theo phiên bản đó, tối đa
//    PERIOD_KEEP_MS; không có phiên bản (gọi thẳng hàm, cron, test) thì không giữ lại gì.
// Người vừa ghi gì đó (worker.ts, cookie thp_w) vẫn đi qua đây: worker đọc lại phiên bản dữ liệu cho lượt đó, mà lượt đang tính và số
// đang giữ đều khoá theo đúng phiên bản, nên thứ dùng chung chỉ có thể được tính sau khi phiên bản đó đã có, tức sau lượt ghi.
// (Lượt mở trang nào cũng mang dấu "vừa ghi" vì trang ghi sổ lượt xem lúc mở; loại các lượt đó ra thì phần tính chung mất tác dụng.)
// Mỗi nơi gọi nhận một bản sao riêng: các bước sau còn ghi thêm vào kết quả (mẫu số tỷ lệ chốt, tỷ lệ theo cài đặt, che số theo vai trò).
import { AsyncLocalStorage } from 'node:async_hooks';
import { backgroundTimeoutMs, isHeavyQuery } from '@/lib/shared/heavy-query';
import { luotChung } from '@/lib/shared/query-priority';

/** Ngắn hơn bản lưu báo cáo (15 phút): số giữ ở đây không bao giờ cũ hơn bản lưu đang có. */
export const PERIOD_KEEP_MS = 5 * 60000;
export const PERIOD_KEEP_MAX = 24;

// Một kho qua globalThis như heavy-query: worker và route có thể là hai bản sao module trong bản build. Số giữ theo từng DB
// (như versionedMemo): mỗi test dựng một DB riêng, hai DB có thể trùng chuỗi phiên bản.
const KEY = Symbol.for('thp.periodShare');
// chung: dấu nhường của lượt đang tính (lib/shared/query-priority.ts). Lượt do việc nền mở (làm nóng) mà có người đang xem vào chờ
// chung thì chạy như việc thường, nên người xem không đứng chờ sau một việc đang nhường.
type Flight = { p: Promise<unknown>; chung: ReturnType<typeof luotChung> };
type Store = { flights: Map<string, Flight>; kept: Map<string, { at: number; value: unknown }> };
type State = { version: AsyncLocalStorage<string>; byDb: WeakMap<D1Database, Store> };
const g = globalThis as { [KEY]?: State };
const state = (g[KEY] ??= { version: new AsyncLocalStorage<string>(), byDb: new WeakMap() });
const storeOf = (db: D1Database) => {
  let s = state.byDb.get(db);
  if (!s) state.byDb.set(db, (s = { flights: new Map(), kept: new Map() }));
  return s;
};

/** Chạy run với phiên bản dữ liệu của request; chuỗi rỗng thì chạy thường (không giữ kết quả). */
export const withPeriodVersion = <T>(version: string, run: () => T): T => (version ? state.version.run(version, run) : run());

const lane = () => (isHeavyQuery() ? 'n' : backgroundTimeoutMs() !== undefined ? 'b' : 't');

/** Kết quả của compute cho khoá này; `key` phải gồm mọi thứ làm số khác đi (tham số và phạm vi người xem). */
export async function sharedPeriod<T>(db: D1Database, key: string, compute: () => Promise<T>): Promise<T> {
  const { flights, kept } = storeOf(db);
  const version = state.version.getStore() ?? '';
  const keepKey = `${version}|${key}`;
  // Mục hết hạn thì bỏ ngay ở lượt gọi kế tiếp bất kỳ, không đợi bị đẩy ra: lúc vắng người không giữ số của giờ trước trong RAM.
  // Mục được thêm theo thứ tự thời gian nên chỉ cần xét từ đầu tới mục còn hạn đầu tiên.
  const now = Date.now();
  for (const [k, e] of kept) { if (now - e.at < PERIOD_KEEP_MS) break; kept.delete(k); }
  if (version) {
    const hit = kept.get(keepKey);
    if (hit) return structuredClone(hit.value) as T;
  }
  const flightKey = `${lane()}|${keepKey}`;
  let flight = flights.get(flightKey);
  if (flight) flight.chung.them();
  else {
    const chung = luotChung();
    chung.them();
    const p = chung.chay(async () => {
      const value = await compute();
      if (version) {
        kept.delete(keepKey);
        kept.set(keepKey, { at: Date.now(), value });
        while (kept.size > PERIOD_KEEP_MAX) kept.delete(kept.keys().next().value!);
      }
      return value;
    }).finally(() => flights.delete(flightKey));
    flights.set(flightKey, (flight = { p, chung }));
  }
  // Bản gốc không trao cho ai: người tính và người chờ chung đều nhận bản sao, nên không ai sửa vào số của người khác.
  return structuredClone(await flight.p) as T;
}

/** Cho test: số mục đang giữ và đang tính của một DB. */
export const periodShareSize = (db: D1Database) => ({ flights: storeOf(db).flights.size, kept: storeOf(db).kept.size });
