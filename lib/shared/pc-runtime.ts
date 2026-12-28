// Đánh dấu tiến trình đang chạy trên PC (pc/server.ts đặt cờ lúc khởi động). Dùng globalThis vì web (dist/server) và PC (dist/pc)
// là hai bản build riêng. Trên Cloudflare cờ không có.
const KEY = Symbol.for('thp.pcRuntime');
const g = globalThis as { [KEY]?: boolean };
export const markPcRuntime = () => { g[KEY] = true; };
export const onPc = () => g[KEY] === true;
