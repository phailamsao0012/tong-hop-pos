// env.DB kiểu D1 cho web tổng chạy bằng Node trên PC (plan docs/plans/2026-11-01-chay-web-pc-node, bước N1).
// Gỡ nút thắt "một luồng" của wrangler dev: câu đọc chia cho nhiều luồng phụ, mỗi luồng một kết nối chỉ đọc (SQLite WAL
// cho phép đọc song song); câu ghi, batch có ghi và exec đi qua một luồng ghi duy nhất. Kết quả, lỗi, meta giữ đúng dạng D1.
import { Worker } from 'node:worker_threads';
import { bindValue, handle, openConn, type Bound, type Conn, type Reply, type Request } from './d1-core';
import { HEAVY_TIMEOUT_MS, backgroundTimeoutMs, isHeavyQuery } from '../lib/shared/heavy-query';
import { SLOW_QUERY_MS, queryOrigin, slowQueryLine } from '../lib/shared/query-origin';
import { dangNhuong, dauNhuong, type DauNhuong } from '../lib/shared/query-priority';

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
  /** Ngưỡng ghi log câu chậm (mặc định SLOW_QUERY_MS); test hạ xuống để không phụ thuộc tốc độ máy. */
  slowMs?: number;
  /** Câu nhường chờ tối đa bao lâu rồi tới lượt như câu thường (mặc định LOW_MAX_WAIT_MS); test dùng số nhỏ. */
  lowMaxWaitMs?: number;
};
/** Số luồng đọc dành cho câu nặng (Đầu não 08/12/2026: tối đa 2/6). */
export const HEAVY_LANES = 2;
/** Luồng đọc riêng của việc nền (đồng bộ, cron), sau các luồng nặng (đợt E 09/12/2026): với 6 luồng là r1–r2 nặng, r3 nền, r4–r6 nhẹ.
 *  Ít luồng quá (dưới HEAVY_LANES + 2) thì việc nền dùng chung luồng nặng. */
export const BACKGROUND_LANES = 1;
/** Câu nhường (lib/shared/query-priority.ts: làm nóng báo cáo, lượt người xem đã bỏ) đứng sau câu của người đang chờ trên cùng luồng
 *  tối đa chừng này, rồi tới lượt theo thứ tự vào hàng. Đủ ngắn để lượt làm nóng không bị bỏ đói và không chạm HEAVY_TIMEOUT_MS. */
export const LOW_MAX_WAIT_MS = 5000;
/** Tắt web: luồng đọc đóng tối đa 10 s rồi dừng hẳn; luồng ghi chờ tối đa 30 s (SQLite WAL tự lùi giao dịch dở). */
const READER_CLOSE_MS = 10_000, WRITER_CLOSE_MS = 30_000;
/** low: số câu đọc vào hàng lúc đang nhường; jumped: số lần một câu của người đang chờ được lấy trước câu nhường vào hàng sớm hơn. */
export type PcD1 = D1Database & { close(): Promise<void>; stats(): { reads: number; writes: number; rerouted: number; heavy: number; background: number; low: number; jumped: number } };

const READ = /^\s*(?:SELECT|WITH|VALUES)\b/i;
const WRITE_WORD = /\b(?:INSERT|UPDATE|DELETE|REPLACE\s+INTO|CREATE|DROP|ALTER)\b/i;
/** Câu chỉ đọc thì đi luồng đọc. Đoán sai cũng không hỏng: kết nối đọc báo SQLITE_READONLY thì chạy lại trên luồng ghi. */
export const isReadSql = (sql: string) => READ.test(sql) && !(/^\s*WITH\b/i.test(sql) && WRITE_WORD.test(sql)) && !/\bRETURNING\b/i.test(sql);

type Slow = { origin: string; log: (line: string) => void; ms?: number };
/** pending: mọi câu đang chờ và đang chạy; ahead: số câu một câu thường mới vào sẽ phải đứng sau (không tính câu đang nhường). */
type Lane = { run(req: Omit<Request, 'id'>, timeoutMs?: number, slow?: Slow, low?: DauNhuong): Promise<unknown>; ready(): Promise<void>; pending(): number; ahead(): number; jumped(): number; close(graceMs?: number): Promise<void> };

/** Luồng phụ giữ một kết nối, gửi từng câu một (hàng chờ nằm ở luồng chính). Câu có timeoutMs (tính từ lúc vào hàng) quá giờ thì
 *  báo lỗi ngay cho người gọi; câu đang chạy dở vẫn chạy nốt trong luồng (node:sqlite không ngắt được câu đang chạy, terminate
 *  cũng chỉ có hiệu lực khi câu xong), luồng bận tới lúc đó. Sự cố 08/12/2026: câu khách hàng 600 s giữ luồng đọc.
 *  Thứ tự lấy câu (27/12/2026): câu vào trước ra trước; riêng câu đang nhường (job.low trả true, chưa chờ quá lowMaxWaitMs) đứng sau
 *  mọi câu thường. Luồng ghi không nhận low nên giữ nguyên thứ tự. */
function workerLane(url: URL, file: string, readonly: boolean, label: string, lowMaxWaitMs = LOW_MAX_WAIT_MS): Lane {
  const w = new Worker(url, { workerData: { file, readonly, label } });
  type Job = { id: number; req: Omit<Request, 'id'>; ok(v: unknown): void; fail(e: Error): void; timer?: ReturnType<typeof setTimeout>; gone?: boolean; slow?: Slow; queued: number; sent?: number; low?: DauNhuong; yielded?: boolean };
  const yielding = (j: Job, now: number) => !!j.low && now - j.queued < lowMaxWaitMs && dangNhuong(j.low);
  let seq = 0, jumped = 0, up = false;
  const queue: Job[] = [];
  let running: Job | null = null;
  let dead: Error | null = null;
  let ready!: () => void;
  let broken!: (e: Error) => void;
  const started = new Promise<void>((r, f) => { ready = r; broken = f; });
  started.catch(() => {});
  const next = () => {
    if (running || dead || !queue.length) return;
    // Không câu nào mang dấu nhường (lúc bình thường): lấy đầu hàng như trước.
    let i = 0;
    if (queue.some((j) => j.low)) {
      const now = Date.now();
      i = queue.findIndex((j) => !yielding(j, now));
      if (i > 0) jumped++;
      // Cả hàng đang nhường: không ai chờ, chạy câu đầu hàng.
      else if (i < 0) i = 0;
    }
    const job = queue.splice(i, 1)[0];
    // Lúc được lấy vẫn không ai chờ (kể cả câu nhường đã chờ quá hạn): dòng log câu chậm ghi là "câu nhường".
    job.yielded = dangNhuong(job.low);
    running = job;
    job.sent = Date.now();
    w.postMessage({ ...job.req, id: job.id });
  };
  w.on('message', (m: Reply) => {
    if (m.id === 0) { up = true; ready(); return next(); }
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
  // Luồng đã chạy thì câu vào hàng ngay trong nhịp gọi, không qua một nhịp chờ: các câu bắn cùng lúc (Promise.all trong một báo cáo)
  // thấy nhau khi chọn luồng. Đo 27/12/2026: trước đó 6 câu bắn cùng nhịp dồn hết vào một luồng (841 ms thay vì ~310 ms với 3 luồng).
  const lane: Lane = {
    run(req, timeoutMs, slow, low) {
      if (dead) return Promise.reject(dead);
      if (!up) return started.then(() => lane.run(req, timeoutMs, slow, low));
      return new Promise((ok, fail) => {
        const job: Job = { id: ++seq, req, ok, fail, slow, low, queued: Date.now() };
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
    ready: () => started,
    pending: () => queue.length + (running ? 1 : 0),
    ahead: () => {
      if (!queue.some((j) => j.low)) return queue.length + (running ? 1 : 0);
      const now = Date.now();
      return queue.reduce((n, j) => n + (yielding(j, now) ? 0 : 1), running ? 1 : 0);
    },
    jumped: () => jumped,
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
  return lane;
}

/** Câu chạy xong: chờ + chạy từ SLOW_QUERY_MS thì ghi một dòng (nguồn, luồng, ms, 200 ký tự SQL; không ghi giá trị bind).
 *  Câu lúc được lấy vẫn không ai chờ (yielded) ghi là "câu nhường", không lẫn vào "câu chậm" của người đang xem. */
function logSlow(job: { req: Omit<Request, 'id'>; slow?: Slow; queued: number; sent?: number; yielded?: boolean }, label: string) {
  if (!job.slow) return;
  const end = Date.now(), sent = job.sent ?? job.queued;
  if (end - job.queued < (job.slow.ms ?? SLOW_QUERY_MS)) return;
  const r = job.req as { op?: { sql: string }; batch?: { sql: string }[]; exec?: string };
  const sql = r.op?.sql ?? r.batch?.[0]?.sql ?? r.exec ?? '';
  job.slow.log(slowQueryLine({ origin: job.slow.origin, lane: label, sql, runMs: end - sent, waitMs: sent - job.queued, batch: r.batch?.length, at: end, low: job.yielded }));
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
    ready: async () => {},
    pending: () => 0,
    ahead: () => 0,
    jumped: () => 0,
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
    readers = Array.from({ length: n }, (_, i) => workerLane(url, file, true, `pc-sqlite-r${i + 1}`, opts.lowMaxWaitMs));
    // Chờ các luồng đọc mở xong kết nối rồi mới phục vụ: câu đầu tiên đã chọn luồng theo hàng chờ thật. Luồng nào mở lỗi thì vẫn
    // chạy tiếp như trước (câu rơi vào luồng đó nhận lỗi của luồng).
    await Promise.all(readers.map((l) => l.ready().catch(() => {})));
  }
  const learnedWrites = new Set<string>();
  const stats = { reads: 0, writes: 0, rerouted: 0, heavy: 0, background: 0, low: 0 };
  // Câu nặng (lib/shared/heavy-query.ts) chỉ chạy trên HEAVY_LANES luồng đầu và bị cắt sau HEAVY_TIMEOUT_MS; câu thường dùng các luồng còn lại
  // (ít luồng quá thì dùng chung). Sự cố 08/12/2026: 6–8 câu khách hàng chiếm hết 6 luồng, mọi trang và đồng bộ phải xếp hàng.
  // Câu thường chọn luồng theo số câu nó phải đứng sau (không tính câu đang nhường), bằng nhau thì luồng ít việc hơn; câu nhường
  // chọn theo tổng số câu như trước.
  const least = (list: Lane[], low = false) => list.reduce((a, b) => {
    if (low) return b.pending() < a.pending() ? b : a;
    const x = a.ahead(), y = b.ahead();
    return y < x || (y === x && b.pending() < a.pending()) ? b : a;
  });
  const heavyLanes = () => readers.slice(0, Math.min(HEAVY_LANES, readers.length));
  const ownBackground = readers.length >= HEAVY_LANES + BACKGROUND_LANES + 1;
  const backgroundLanes = () => (ownBackground ? readers.slice(HEAVY_LANES, HEAVY_LANES + BACKGROUND_LANES) : heavyLanes());
  const lightFrom = ownBackground ? HEAVY_LANES + BACKGROUND_LANES : HEAVY_LANES;
  const pick = (low: boolean) => least(readers.length > lightFrom ? readers.slice(lightFrom) : readers, low);

  /** Chạy trên luồng đọc nếu là câu đọc; luồng đọc từ chối vì chỉ đọc thì nhớ câu đó và chạy lại trên luồng ghi. */
  const slowLog = opts.onSlow ?? ((line: string) => console.warn(line));
  async function route(req: Omit<Request, 'id'>, sqls: string[]) {
    const slow: Slow = { origin: queryOrigin(), log: slowLog, ms: opts.slowMs };
    const read = readers.length > 0 && sqls.every((s) => isReadSql(s) && !learnedWrites.has(s));
    if (!read) { stats.writes++; return writer.run(req, undefined, slow); }
    stats.reads++;
    const heavy = isHeavyQuery();
    const background = heavy ? undefined : backgroundTimeoutMs();
    if (heavy) stats.heavy++;
    if (background !== undefined) stats.background++;
    // Dấu nhường của nơi gọi (lib/shared/query-priority.ts) đi theo câu vào hàng chờ của luồng đọc.
    const low = dauNhuong(), lowNow = dangNhuong(low);
    if (lowNow) stats.low++;
    try {
      return await (heavy ? least(heavyLanes(), lowNow).run(req, opts.heavyTimeoutMs ?? HEAVY_TIMEOUT_MS, slow, low)
        : background !== undefined ? least(backgroundLanes(), lowNow).run(req, background, slow, low)
          : pick(lowNow).run(req, undefined, slow, low));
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
    exec: (sql: string) => { stats.writes++; return writer.run({ exec: sql }, undefined, { origin: queryOrigin(), log: slowLog, ms: opts.slowMs }); },
    dump: () => Promise.reject(new Error('D1_ERROR: dump không hỗ trợ trên PC')),
    withSession: () => db,
    stats: () => ({ ...stats, jumped: readers.reduce((n, l) => n + l.jumped(), 0) }),
    async close() { await Promise.all([...readers.map((l) => l.close(opts.readerCloseMs ?? READER_CLOSE_MS)), writer.close(WRITER_CLOSE_MS)]); },
  };
  return db as unknown as PcD1;
}
