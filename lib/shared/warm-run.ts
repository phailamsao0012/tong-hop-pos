// Lượt làm nóng báo cáo (worker.ts warmByRoute) chạy lại route bằng phiên của người vừa xem, có thể tới 3 giờ sau lần xem cuối
// (lib/reports/report-warm.ts WARM_RECENT_MS). Đánh dấu lượt đó để phần đăng nhập không tính nó là một lần dùng của phiên: cột
// "Lần cuối dùng" ở danh sách thiết bị chỉ ghi lượt do chính người dùng gọi.
import { AsyncLocalStorage } from 'node:async_hooks';

// Một kho qua globalThis như lib/shared/heavy-query.ts: worker và route có thể là hai bản sao module trong bản build.
const KEY = Symbol.for('thp.warmRun');
const g = globalThis as { [KEY]?: AsyncLocalStorage<true> };
const store = (g[KEY] ??= new AsyncLocalStorage<true>());

/** Chạy fn như một lượt làm nóng (không phải lượt của người dùng). */
export const warmRun = <T>(fn: () => T): T => store.run(true, fn);
export const isWarmRun = () => store.getStore() === true;
