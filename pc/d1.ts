// env.DB kiểu D1 cho web tổng chạy bằng Node trên PC (plan docs/plans/2026-11-01-chay-web-pc-node, bước N1).
// Gỡ nút thắt "một luồng" của wrangler dev: câu đọc chia cho nhiều luồng phụ, mỗi luồng một kết nối chỉ đọc (SQLite WAL
// cho phép đọc song song); câu ghi, batch có ghi và exec đi qua một luồng ghi duy nhất. Kết quả, lỗi, meta giữ đúng dạng D1.
import { Worker } from 'node:worker_threads';
import { bindValue, handle, openConn, type Bound, type Conn, type Reply, type Request } from './d1-core';
import { HEAVY_TIMEOUT_MS, backgroundTimeoutMs, isHeavyQuery } from '../lib/shared/heavy-query';
import { SLOW_QUERY_MS, queryOrigin, slowQueryLine } from '../lib/shared/query-origin';

export type PcD1Options = {
  /** Số luồng đọc. 0 = chạy hết trên luồng chính, một kết nối (dùng cho test và máy yếu). */
  readers?: number;
  /** Đường dẫn file worker; mặc định là d1-worker cạnh file này (.ts khi chạy test, .js khi đã build). */
  workerUrl?: URL;
  /** Giới hạn câu nặng (mặc định HEAVY_TIMEOUT_MS); test dùng số nhỏ. */
  heavyTimeoutMs?: number;
  /** Thời gian chờ luồng đọc đóng gọn trước khi dừng hẳn (mặc định 10 s); test dùng số nhỏ. */
  readerCloseMs?: number;
  /** Ghi log câu chậm (mặc định console.warn khi chờ + chạy từ SLOW_QUERY_MS); test thay để đếm. */
  onSlow?: (line: string) => void;
};
/** Số luồng đọc dành cho câu nặng (Đầu não 08/12/2026: tối đa 2/6). */
export const HEAVY_LANES = 2;
/** Luồng đọc riêng của việc nền (đồng bộ, cron), sau các luồng nặng (đợt E 09/12/2026): với 6 luồng là r1–r2 nặng, r3 nền, r4–r6 nhẹ.
 *  Ít luồng quá (dưới HEAVY_LANES + 2) thì việc nền dùng chung luồng nặng. */
export const BACKGROUND_LANES = 1;
/** Tắt web: luồng đọc đóng tối đa 10 s rồi dừng hẳn; luồng ghi chờ tối đa 30 s (SQLite WAL tự lùi giao dịch dở). */
const READER_CLOSE_MS = 10_000, WRITER_CLOSE_MS = 30_000;
export type PcD1 = D1Database & { close(): Promise<void>; stats(): { reads: number; writes: number; rerouted: number; heavy: number; background: number } };

const READ = /^\s*(?:SELECT|WITH|VALUES)\b/i;
const WRITE_WORD = /\b(?:INSERT|UPDATE|DELETE|REPLACE\s+INTO|CREATE|DROP|ALTER)\b/i;
/** Câu chỉ đọc thì đi luồng đọc. Đoán sai cũng không hỏng: kết nối đọc báo SQLITE_READONLY thì chạy lại trên luồng ghi. */
export const isReadSql = (sql: string) => READ.test(sql) && !(/^\s*WITH\b/i.test(sql) && WRITE_WORD.test(sql)) && !/\bRETURNING\b/i.test(sql);

type Slow = { origin: string; log: (line: string) => void };
type Lane = { run(req: Omit<Request, 'id'>, timeoutMs?: number, slow?: Slow): Promise<unknown>; pending(): number; close(graceMs?: number): Promise<void> };

/** Luồng phụ giữ một kết nối, gửi từng câu một (hàng chờ nằm ở luồng chính). Câu có timeoutMs (tính từ lúc vào hàng) quá giờ thì
 *  báo lỗi ngay cho người gọi; câu đang chạy dở vẫn chạy nốt trong luồng (node:sqlite không ngắt được câu đang chạy, terminate
 *  cũng chỉ có hiệu lực khi câu xong), luồng bận tới lúc đó. Sự cố 08/12/2026: câu khách hàng 600 s giữ luồng đọc. */
function workerLane(url: URL, file: string, readonly: boolean, label: string): Lane {
  const w = new Worker(url, { workerData: { file, readonly, label } });
  type Job = { id: number; req: Omit<Request, 'id'>; ok(v: unknown): void; fail(e: Error): void; timer?: ReturnType<typeof setTimeout>; gone?: boolean; slow?: Slow; queued: number; sent?: number };
  let seq = 0;
  const queue: Job[] = [];
  let running: Job | null = null;
  let dead: Error | null = null;
  let ready!: () => void;
  let broken!: (e: Error) => void;
  const started = new Promise<void>((r, f) => { ready = r; broken = f; });
  started.catch(() => {});
  const next = () => {
    if (running || dead) return;
    const job = queue.shift();
    if (!job) return;
    running = job;
    job.sent = Date.now();
    w.postMessage({ ...job.req, id: job.id });
  };
  w.on('message', (m: Reply) => {
    if (m.id === 0) { ready(); return next(); }
    const job = running;
    if (!job || job.id !== m.id) return;
    running = null;
    clearTimeout(job.timer);
    logSlow(job, label);
    if (!job.gone) {
      if (m.ok) job.ok(m.value);
      else job.fail(Object.assign(new Error(m.message), { readonlyConn: m.readonly }));
    }
    next();
  });
  // Luồng chết (lỗi nạp, hết bộ nhớ): báo lỗi cho mọi câu đang chờ thay vì treo.
  const die = (e: Error) => {
    dead = e; broken(e);
    for (const j of [...(running ? [running] : []), ...queue.splice(0)]) { clearTimeout(j.timer); if (!j.gone) j.fail(e); }
    running = null;
  };
  w.on('error', die);
  w.on('exit', (code) => die(new Error(`D1_ERROR: luồng ${label} đã dừng (mã ${code})`)));
  return {
    async run(req, timeoutMs, slow) {
      await started;
      if (dead) throw dead;
      return new Promise((ok, fail) => {
        const job: Job = { id: ++seq, req, ok, fail, slow, queued: Date.now() };
        if (timeoutMs) job.timer = setTimeout(() => {
          job.gone = true;
          const i = queue.indexOf(job);
          if (i >= 0) queue.splice(i, 1);
          else console.warn(`${label}: câu nặng quá ${Math.round(timeoutMs / 1000)} s, trả lỗi; luồng bận tới khi câu chạy xong`);
          fail(new Error(`D1_ERROR: câu quá ${Math.round(timeoutMs / 1000)} giây, đã dừng chờ (${label})`));
        }, timeoutMs);
        queue.push(job);
        next();
      });
    },
    pending: () => queue.length + (running ? 1 : 0),
    /** Đóng gọn: chờ câu đang chạy xong tối đa graceMs; quá thì bỏ luồng (terminate + unref) để tiến trình thoát được ngay. */
    async close(graceMs) {
      await started.catch(() => {});
      for (const j of queue.splice(0)) { clearTimeout(j.timer); j.fail(new Error(`D1_ERROR: luồng ${label} đã dừng (đang tắt web)`)); }
      if (dead) return;
      const exited = new Promise((r) => w.once('exit', r));
      w.postMessage('close');
      if (graceMs === undefined) { await exited; return; }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = await Promise.race([exited.then(() => false), new Promise<boolean>((r) => { timer = setTimeout(() => r(true), graceMs); })]);
      clearTimeout(timer);
      if (late) {
        console.warn(`${label}: quá ${Math.round(graceMs / 1000)} s chưa đóng (câu đọc dài), bỏ luồng`);
        const job = running as Job | null;
        if (job) { clearTimeout(job.timer); if (!job.gone) { job.gone = true; job.fail(new Error(`D1_ERROR: luồng ${label} đã dừng (đang tắt web)`)); } }
        w.unref();
        void w.terminate();
      }
    },
  };
}

/** Câu chạy xong: chờ + chạy từ SLOW_QUERY_MS thì ghi một dòng (nguồn, luồng, ms, 200 ký tự SQL; không ghi giá trị bind). */
function logSlow(job: { req: Omit<Request, 'id'>; slow?: Slow; queued: number; sent?: number }, label: string) {
  if (!job.slow) return;
  const end = Date.now(), sent = job.sent ?? job.queued;
  if (end - job.queued < SLOW_QUERY_MS) return;
  const r = job.req as { op?: { sql: string }; batch?: { sql: string }[]; exec?: string };
  const sql = r.op?.sql ?? r.batch?.[0]?.sql ?? r.exec ?? '';
  job.slow.log(slowQueryLine({ origin: job.slow.origin, lane: label, sql, runMs: end - sent, waitMs: sent - job.queued, batch: r.batch?.length, at: end }));
}

function inlineLane(conn: Conn): Lane {
  return {
    async run(req, _timeoutMs, slow) {
      const queued = Date.now();
      const m = handle(conn, { ...req, id: 1 } as Request);
      logSlow({ req, slow, queued }, 'pc-sqlite');
      if (m.ok) return m.value;
      throw Object.assign(new Error(m.message), { readonlyConn: m.readonly });
    },
    pending: () => 0,
    async close() { conn.db.close(); },
  };
}

/** Mở file SQLite (bản chép D1) thành env.DB. Luồng ghi mở trước để bật WAL, rồi mới mở các luồng đọc. */
export async function openD1(file: string, opts: PcD1Options = {}): Promise<PcD1> {
  const n = opts.readers ?? 6;
  const url = opts.workerUrl ?? new URL(import.meta.url.endsWith('.ts') ? './d1-worker.ts' : './d1-worker.js', import.meta.url);
  let writer: Lane;
  let readers: Lane[] = [];
  if (n <= 0) writer = inlineLane(openConn(file, false, 'pc-sqlite'));
  else {
    writer = workerLane(url, file, false, 'pc-sqlite-w');
    await writer.run({ exec: 'SELECT 1' });
    readers = Array.from({ length: n }, (_, i) => workerLane(url, file, true, `pc-sqlite-r${i + 1}`));
  }
  const learnedWrites = new Set<string>();
  const stats = { reads: 0, writes: 0, rerouted: 0, heavy: 0, background: 0 };
  // Câu nặng (lib/shared/heavy-query.ts) chỉ chạy trên HEAVY_LANES luồng đầu và bị cắt sau HEAVY_TIMEOUT_MS; câu thường dùng các luồng còn lại
  // (ít luồng quá thì dùng chung). Sự cố 08/12/2026: 6–8 câu khách hàng chiếm hết 6 luồng, mọi trang và đồng bộ phải xếp hàng.
  const least = (list: Lane[]) => list.reduce((a, b) => (b.pending() < a.pending() ? b : a));
  const heavyLanes = () => readers.slice(0, Math.min(HEAVY_LANES, readers.length));
  const ownBackground = readers.length >= HEAVY_LANES + BACKGROUND_LANES + 1;
  const backgroundLanes = () => (ownBackground ? readers.slice(HEAVY_LANES, HEAVY_LANES + BACKGROUND_LANES) : heavyLanes());
  const lightFrom = ownBackground ? HEAVY_LANES + BACKGROUND_LANES : HEAVY_LANES;
  const pick = () => least(readers.length > lightFrom ? readers.slice(lightFrom) : readers);

  /** Chạy trên luồng đọc nếu là câu đọc; luồng đọc từ chối vì chỉ đọc thì nhớ câu đó và chạy lại trên luồng ghi. */
  const slowLog = opts.onSlow ?? ((line: string) => console.warn(line));
  async function route(req: Omit<Request, 'id'>, sqls: string[]) {
    const slow: Slow = { origin: queryOrigin(), log: slowLog };
    const read = readers.length > 0 && sqls.every((s) => isReadSql(s) && !learnedWrites.has(s));
    if (!read) { stats.writes++; return writer.run(req, undefined, slow); }
    stats.reads++;
    const heavy = isHeavyQuery();
    const background = heavy ? undefined : backgroundTimeoutMs();
    if (heavy) stats.heavy++;
    if (background !== undefined) stats.background++;
    try {
      return await (heavy ? least(heavyLanes()).run(req, opts.heavyTimeoutMs ?? HEAVY_TIMEOUT_MS, slow)
        : background !== undefined ? least(backgroundLanes()).run(req, background, slow)
          : pick().run(req, undefined, slow));
    } catch (e) {
      if (!(e as { readonlyConn?: boolean }).readonlyConn) throw e;
      for (const s of sqls) learnedWrites.add(s);
      stats.rerouted++;
      return writer.run(req, undefined, slow);
    }
  }

  type Stmt = { sql: string; args: Bound[] };
  const statement = (s: Stmt): D1PreparedStatement => {
    const self = {
      __pc: s,
      bind: (...values: unknown[]) => statement({ sql: s.sql, args: values.map(bindValue) }),
      first: (col?: string) => route({ op: { kind: 'first', sql: s.sql, args: s.args, col } }, [s.sql]),
      all: () => route({ op: { kind: 'all', sql: s.sql, args: s.args } }, [s.sql]),
      run: () => route({ op: { kind: 'run', sql: s.sql, args: s.args } }, [s.sql]),
      raw: (o?: { columnNames?: boolean }) => route({ op: { kind: 'raw', sql: s.sql, args: s.args, columnNames: !!o?.columnNames } }, [s.sql]),
    };
    return self as unknown as D1PreparedStatement;
  };

  const db = {
    prepare: (sql: string) => statement({ sql, args: [] }),
    batch: (list: D1PreparedStatement[]) => {
      const items = list.map((x) => (x as unknown as { __pc: Stmt }).__pc);
      return route({ batch: items }, items.map((i) => i.sql));
    },
    exec: (sql: string) => { stats.writes++; return writer.run({ exec: sql }, undefined, { origin: queryOrigin(), log: slowLog }); },
    dump: () => Promise.reject(new Error('D1_ERROR: dump không hỗ trợ trên PC')),
    withSession: () => db,
    stats: () => ({ ...stats }),
    async close() { await Promise.all([...readers.map((l) => l.close(opts.readerCloseMs ?? READER_CLOSE_MS)), writer.close(WRITER_CLOSE_MS)]); },
  };
  return db as unknown as PcD1;
}
