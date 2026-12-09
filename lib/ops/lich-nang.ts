// Lịch tính nặng (việc 4, plan 14 việc; anh Vũ duyệt 09/12/2026 16h19): việc AI / việc nặng chỉ chạy NGOÀI giờ cao điểm
// VÀ khi máy còn đủ RAM trống. Cao điểm theo sổ lượt xem 7 ngày (đo 09/12/2026): 8h–12h và 13h–17h30 giờ VN.
// Thiếu RAM thì để lượt cron sau thử lại; việc đêm quá 6h sáng thì bỏ lượt và ghi lý do.
// Mỗi lượt chạy ghi vào app_settings (lich_nang:<việc>): lúc chạy, mất bao lâu, RAM trống, kết quả, để trang Cài đặt hiện bảng.
// Bấm "Tạo ngay" lúc cao điểm: hẹn giờ (lich_nang_hen:<việc>) 12h hoặc 18h, cron chạy khi tới giờ.

/** Khung cao điểm, phút trong ngày giờ VN, [từ, đến). */
export const PEAK_WINDOWS: readonly (readonly [number, number])[] = [[8 * 60, 12 * 60], [13 * 60, 17 * 60 + 30]];
export const PEAK_TEXT = '8h–12h và 13h–17h30';
/** RAM trống tối thiểu để chạy việc nặng. */
export const MIN_FREE_BYTES = 4 * 1024 ** 3;
/** Giờ hẹn cho nút "Tạo ngay" lúc cao điểm (đầu giờ nghỉ trưa, sau cao điểm chiều). */
export const DEFER_SLOTS = ['12:00', '18:00'] as const;
export type DeferSlot = (typeof DEFER_SLOTS)[number];

export const HEAVY_JOBS = {
  summary: { name: 'Tóm tắt AI buổi sáng', when: 'Từ 6h, xong trước 7h30' },
  trends: { name: 'Nhận xét xu hướng theo bộ phận', when: 'Từ 6h, xong trước 7h30' },
  forecast: { name: 'Dự báo doanh thu hôm nay', when: '30 phút một lần từ 7h, ngoài cao điểm' },
} as const;
export type HeavyJob = keyof typeof HEAVY_JOBS;

export type HeavyRun = { at: string; ms?: number; freeGb: number | null; status: 'ok' | 'error' | 'cho' | 'bo'; note?: string };

const VN_MS = 7 * 3600_000;
export const vnMinute = (now: Date) => { const d = new Date(now.getTime() + VN_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const inPeak = (minute: number) => PEAK_WINDOWS.some(([a, b]) => minute >= a && minute < b);

// RAM trống: pc/server.ts gắn hàm đọc (os.freemem) vào globalThis lúc khởi động. Trên Cloudflare không có → không chặn theo RAM.
const RAM_KEY = Symbol.for('thp.freeMem');
const g = globalThis as { [RAM_KEY]?: () => number };
export const setFreeMemReader = (read: () => number) => { g[RAM_KEY] = read; };
export const freeMemBytes = (): number | null => { try { return g[RAM_KEY]?.() ?? null; } catch { return null; } };
const gb = (bytes: number | null) => bytes === null ? null : Math.round(bytes / 1024 ** 3 * 10) / 10;

export type Gate = { ok: true } | { ok: false; reason: 'peak' | 'ram'; text: string };
/** Được chạy việc nặng lúc này không. */
export function heavyGate(now: Date, free: number | null = freeMemBytes()): Gate {
  if (inPeak(vnMinute(now))) return { ok: false, reason: 'peak', text: `Giờ cao điểm (${PEAK_TEXT})` };
  if (free !== null && free < MIN_FREE_BYTES) return { ok: false, reason: 'ram', text: `RAM trống ${gb(free)} GB, cần ít nhất ${gb(MIN_FREE_BYTES)} GB` };
  return { ok: true };
}

/** Lúc UTC của giờ hẹn gần nhất (hôm nay, hoặc mai nếu đã qua). */
export function slotAt(slot: DeferSlot, now: Date): Date {
  const [h, m] = slot.split(':').map(Number);
  const vn = new Date(now.getTime() + VN_MS);
  const at = Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate(), h, m) - VN_MS;
  return new Date(at <= now.getTime() ? at + 86400_000 : at);
}

const logKey = (job: HeavyJob) => `lich_nang:${job}`;
const henKey = (job: HeavyJob) => `lich_nang_hen:${job}`;
const put = (db: D1Database, key: string, value: unknown) => db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
  .bind(key, JSON.stringify(value), new Date().toISOString()).run();

export async function logHeavy(db: D1Database, job: HeavyJob, run: HeavyRun) { await put(db, logKey(job), run); }

/** Chạy một việc nặng nếu được phép; ghi lại kết quả. Trả null khi chưa được chạy (cao điểm / thiếu RAM). */
export async function runHeavy<T>(db: D1Database, job: HeavyJob, now: Date, work: () => Promise<T>): Promise<T | null> {
  const free = freeMemBytes();
  const gate = heavyGate(now, free);
  if (!gate.ok) {
    // Chỉ ghi "chờ" vì thiếu RAM (cao điểm là bình thường, không ghi để khỏi ghi D1 mỗi 5 phút).
    if (gate.reason === 'ram') await logHeavy(db, job, { at: now.toISOString(), freeGb: gb(free), status: 'cho', note: gate.text });
    return null;
  }
  const started = Date.now();
  try {
    const out = await work();
    await logHeavy(db, job, { at: now.toISOString(), ms: Date.now() - started, freeGb: gb(free), status: 'ok' });
    return out;
  } catch (error) {
    await logHeavy(db, job, { at: now.toISOString(), ms: Date.now() - started, freeGb: gb(free), status: 'error', note: error instanceof Error ? error.message.slice(0, 200) : 'Lỗi' });
    throw error;
  }
}

/** Hẹn chạy lại một việc vào giờ thấp điểm (nút "Tạo ngay" bấm lúc cao điểm). */
export async function deferHeavy(db: D1Database, job: HeavyJob, slot: DeferSlot, now = new Date()) {
  const at = slotAt(slot, now).toISOString();
  await put(db, henKey(job), { at, slot, askedAt: now.toISOString() });
  return at;
}
/** Hẹn đã tới giờ chưa (chưa hẹn → false). */
export async function dueDeferred(db: D1Database, job: HeavyJob, now: Date) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(henKey(job)).first<{ value: string }>();
  if (!row) return false;
  try { return Date.parse((JSON.parse(row.value) as { at: string }).at) <= now.getTime(); } catch { return true; }
}
/** Chạy việc đã hẹn nếu tới giờ. Chỉ xoá hẹn khi việc chạy thật (kể cả khi lỗi); RAM tụt giữa chừng thì giữ hẹn cho lượt sau.
 * Trả 'none' (không có hẹn tới giờ), 'waiting' (tới giờ mà chưa chạy được), 'ran'. */
export async function runDeferred(db: D1Database, job: HeavyJob, now: Date, work: () => Promise<unknown>): Promise<'none' | 'waiting' | 'ran'> {
  if (!await dueDeferred(db, job, now)) return 'none';
  const out = await runHeavy(db, job, now, async () => { await clearDeferred(db, job); await work(); return true; });
  return out ? 'ran' : 'waiting';
}
export async function clearDeferred(db: D1Database, job: HeavyJob) { await db.prepare('DELETE FROM app_settings WHERE key=?').bind(henKey(job)).run(); }

export type HeavyRow = { job: HeavyJob; name: string; when: string; last: HeavyRun | null; hen: string | null };
/** Bảng cho trang Cài đặt. */
export async function heavyTable(db: D1Database): Promise<{ rows: HeavyRow[]; peak: string; minFreeGb: number; freeGb: number | null }> {
  const keys = (Object.keys(HEAVY_JOBS) as HeavyJob[]).flatMap((j) => [logKey(j), henKey(j)]);
  const got = await db.prepare(`SELECT key,value FROM app_settings WHERE key IN (${keys.map(() => '?').join(',')})`).bind(...keys).all<{ key: string; value: string }>();
  const map = new Map(got.results.map((r) => [r.key, r.value]));
  const parse = <T,>(v: string | undefined): T | null => { try { return v ? JSON.parse(v) as T : null; } catch { return null; } };
  const rows = (Object.keys(HEAVY_JOBS) as HeavyJob[]).map((job) => ({ job, ...HEAVY_JOBS[job], last: parse<HeavyRun>(map.get(logKey(job))), hen: parse<{ at: string }>(map.get(henKey(job)))?.at ?? null }));
  return { rows, peak: PEAK_TEXT, minFreeGb: gb(MIN_FREE_BYTES)!, freeGb: gb(freeMemBytes()) };
}
