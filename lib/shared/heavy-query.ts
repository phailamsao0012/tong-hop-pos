// Câu báo cáo nặng (sự cố 08/12/2026 10h07–10h22: /api/reports/customers mỗi lượt 400–600 s, 6–8 lượt cùng lúc chiếm hết
// 6 luồng đọc trên PC, mọi trang và đồng bộ xếp hàng). Đánh dấu theo từng request bằng AsyncLocalStorage: D1 trên PC (pc/d1.ts)
// chỉ cho câu nặng chạy trên 2 luồng đọc riêng và cắt câu quá HEAVY_TIMEOUT_MS. Trên Cloudflare chỉ có tác dụng gộp lượt trùng.
import { AsyncLocalStorage } from 'node:async_hooks';
import { todayVn } from '@/lib/shared/report-time';
import { luotChung } from '@/lib/shared/query-priority';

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
/** Vài câu nhỏ (dưới chục ms) nằm trong một báo cáo nặng: đi luồng thường để không xếp hàng lại từng câu sau các báo cáo khác (24/12/2026). */
export const lightQuery = <T>(fn: () => T): T => store.run(undefined as unknown as Mark, fn);
export const isHeavyQuery = () => store.getStore() === true;
/** Câu của việc nền đang chạy: giới hạn (ms); undefined = không phải việc nền. */
export const backgroundTimeoutMs = () => { const v = store.getStore(); return typeof v === 'object' ? v.timeoutMs : undefined; };

/** Giới hạn một câu của việc nền (đồng bộ, cron): rộng hơn câu báo cáo vì lỗi giữa chừng làm lượt đồng bộ phải chạy lại. */
export const BACKGROUND_TIMEOUT_MS = 300_000;
/** Việc nền trên PC (bộ hẹn giờ đồng bộ, cron; đợt E 09/12/2026): mọi câu đọc đi luồng nền riêng (pc/d1.ts), không chiếm luồng của
 *  trang hay của báo cáo nặng. Câu bên trong tự gọi heavyQuery (làm nóng báo cáo) thì đi luồng nặng như báo cáo. */
export const backgroundQuery = <T>(fn: () => T, timeoutMs = BACKGROUND_TIMEOUT_MS): T => store.run({ background: true, timeoutMs }, fn);

/** Gộp lượt trùng: cùng khoá đang tính thì chờ chung kết quả, không chạy câu thứ hai.
 *  Lượt đang tính chỉ nhường (lib/shared/query-priority.ts) khi mọi nơi đang chờ nó đều nhường: người đang xem vào chờ chung một lượt
 *  do việc nền mở thì lượt đó chạy như việc thường. */
export function singleFlight<T>() {
  const running = new Map<string, { p: Promise<T>; chung: ReturnType<typeof luotChung> }>();
  return {
    run(key: string, fn: () => Promise<T>): Promise<T> {
      const got = running.get(key);
      if (got) { got.chung.them(); return got.p; }
      const chung = luotChung();
      chung.them();
      const p = chung.chay(fn).finally(() => running.delete(key));
      running.set(key, { p, chung });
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

/** Dưới mốc này coi là số mới, không tính lại. */
export const SAN_MOI_MS = 60_000;
/** luc: lúc bắt đầu tính (ms), nơi trả số phải ghi kèm giờ này; cu: đang trả số cũ trong khi tính lại ở nền. */
export type CoSan<T> = { value: T; luc: number; cu: boolean };

/** Giữ sẵn kết quả, trả ngay rồi tính lại ở nền (23/12/2026: màn Vận đơn app 38,7 s lúc ổ đĩa nguội, huy hiệu CSKH 24,6 s chiếm luồng).
 *  Theo khoá, theo từng DB: dưới moiMs trả luôn; tới hết giuMs trả luôn và tính lại một lượt ở luồng nền; quá giuMs hoặc sang ngày
 *  VN khác thì chờ tính. Luồng nền chỉ có một (cron dùng chung), nên câu nặng phải đặt moiMs dài để không tính lại mỗi phút.
 *  lay(..., choMs): người xem kéo tải lại thì chờ số mới tối đa choMs, quá thì vẫn trả số cũ. Khác versionedMemo: không tính lại ngay khi dữ liệu đổi, nên luôn trả kèm giờ tính.
 *  Lượt nền không qua waitUntil: chỉ dùng cho bản chạy trên PC (tiến trình sống lâu). */
export function giuSan<T>(ten: string, giuMs = 10 * 60_000, moiMs = SAN_MOI_MS) {
  type Muc = { value: T; luc: number };
  const kho = new WeakMap<D1Database, { map: Map<string, Muc>; dang: ReturnType<typeof singleFlight<Muc>> }>();
  const cua = (db: D1Database) => {
    let k = kho.get(db);
    if (!k) kho.set(db, k = { map: new Map(), dang: singleFlight<Muc>() });
    return k;
  };
  // Khoá đang tính có ngày: lượt bắt đầu hôm qua không được trả cho người hỏi hôm nay.
  const tinh = (db: D1Database, key: string, compute: () => Promise<T>) => {
    const { map, dang } = cua(db);
    return dang.run(`${key}|${todayVn(Date.now())}`, async () => {
      const luc = Date.now(), muc = { value: await compute(), luc };
      if ((map.get(key)?.luc ?? 0) <= luc) { map.delete(key); map.set(key, muc); }
      if (map.size > 300) map.delete(map.keys().next().value!);
      return muc;
    });
  };
  return {
    async lay(db: D1Database, key: string, compute: () => Promise<T>, choMs = 0): Promise<CoSan<T>> {
      const co = cua(db).map.get(key), now = Date.now(), tuoi = co ? now - co.luc : Infinity;
      if (co && tuoi <= giuMs && todayVn(co.luc) === todayVn(now)) {
        if (tuoi < moiMs) return { ...co, cu: false };
        const cu = { ...co, cu: true };
        const moi = backgroundQuery(() => tinh(db, key, compute)).then((m) => ({ ...m, cu: false }), (e) => {
          console.error(`tính lại ${ten} lỗi, giữ số cũ`, e);
          return cu;
        });
        if (choMs <= 0) return cu;
        let hen: ReturnType<typeof setTimeout> | undefined;
        return Promise.race([moi, new Promise<CoSan<T>>((r) => { hen = setTimeout(() => r(cu), choMs); })]).finally(() => clearTimeout(hen));
      }
      return { ...await tinh(db, key, compute), cu: false };
    },
    /** Tính lại ngay ở luồng nền (cron). */
    tinhLai: (db: D1Database, key: string, compute: () => Promise<T>): Promise<CoSan<T>> =>
      backgroundQuery(() => tinh(db, key, compute)).then((m) => ({ ...m, cu: false })),
    xoa: (db: D1Database) => { kho.delete(db); },
  };
}
