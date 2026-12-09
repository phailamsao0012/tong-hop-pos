// Bot Zalo nhận tin bị Zalo chặn 429 (30/11/2026): nhịp nghỉ giữa các lượt getUpdates. Đồng hồ giả + fetch giả, không gọi Zalo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { env } from 'cloudflare:workers';
import { d1 } from './support/d1-sqlite';
import { pollZaloUpdates, type ZaloPollStats } from '../lib/zalo/zalo';
import { maybeZaloPoll } from '../lib/zalo/zalo-poll';
import { decodeBackoff, encodeBackoff, parseRetryAfter, pollPause, POLL_EMPTY_MS, RATE_MAX_MS } from '../lib/zalo/poll-backoff';

const T0 = Date.parse('2026-12-01T03:00:00Z');
const newStats = (): ZaloPollStats => ({ calls: 0, got: 0, handled: 0, webhook: '', last: '', err: '', shape: '' });
/** Đồng hồ giả: setTimeout chạy ngay và đẩy đồng hồ lên đúng số ms; fetch giả gọi tick để giả thời gian Zalo trả lời. */
function fakeWorld(reply: (method: string, body: { timeout?: string }) => Response) {
  const realNow = Date.now, realTimeout = globalThis.setTimeout, realFetch = globalThis.fetch, realLog = console.log;
  let clock = T0;
  const sleeps: number[] = [], methods: string[] = [], logs: string[] = [];
  Date.now = () => clock;
  globalThis.setTimeout = ((fn: () => void, ms?: number) => { sleeps.push(ms ?? 0); clock += ms ?? 0; fn(); return 0; }) as unknown as typeof setTimeout;
  globalThis.fetch = async (url, init) => {
    const href = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
    const method = href.split('/').pop()!;
    methods.push(method);
    clock += 50;
    return reply(method, JSON.parse((init?.body as string) || '{}') as { timeout?: string });
  };
  console.log = (...args: unknown[]) => { logs.push(args.map(String).join(' ')); };
  return {
    sleeps, methods, logs, now: () => clock, tick: (ms: number) => { clock += ms; },
    polls: () => methods.filter(m => m === 'getUpdates').length,
    restore: () => { Date.now = realNow; globalThis.setTimeout = realTimeout; globalThis.fetch = realFetch; console.log = realLog; },
  };
}
const noHook = () => Response.json({ ok: true, result: { url: '' } });
const html429 = (headers: Record<string, string> = {}) => new Response('<html>\r\n<head><title>429 Too Many Requests</title></head>\r\n<body></body>\r\n</html>', { status: 429, headers });

void test('pollPause: 408 nghỉ 1,5 giây; 429 tăng 5-10-20-40 rồi trần 60 giây; trả lời tốt về 0; lỗi khác giữ mức', () => {
  assert.deepEqual(pollPause('empty', 0), { pauseMs: POLL_EMPTY_MS, level: 0 });
  assert.deepEqual(pollPause('empty', 40000), { pauseMs: 1500, level: 0 });
  let level = 0;
  const pauses: number[] = [];
  for (let i = 0; i < 6; i++) { const p = pollPause('rate', level); pauses.push(p.pauseMs); level = p.level; }
  assert.deepEqual(pauses, [5000, 10000, 20000, 40000, 60000, 60000]);
  assert.equal(level, RATE_MAX_MS);
  assert.deepEqual(pollPause('ok', level), { pauseMs: 0, level: 0 });
  assert.deepEqual(pollPause('error', 20000), { pauseMs: 2000, level: 20000 });
  // Retry-After: không hỏi sớm hơn Zalo bảo, nhưng vẫn trần 60 giây.
  assert.deepEqual(pollPause('rate', 0, 30), { pauseMs: 30000, level: 5000 });
  assert.deepEqual(pollPause('rate', 10000, 3), { pauseMs: 20000, level: 20000 });
  assert.equal(pollPause('rate', 0, 3600).pauseMs, 60000);
});

void test('Retry-After và mức chờ ghi trong zalo_poll_v1', () => {
  assert.equal(parseRetryAfter('7'), 7);
  assert.equal(parseRetryAfter(new Date(T0 + 12000).toUTCString(), T0), 12);
  assert.equal(parseRetryAfter(null), undefined);
  assert.equal(parseRetryAfter('abc'), undefined);
  assert.equal(encodeBackoff(0, T0), '');
  assert.deepEqual(decodeBackoff(`lượt 10:00:00 ...; lần cuối: HTTP 429${encodeBackoff(20000, T0 + 5000)}`), { level: 20000, until: T0 + 5000 });
  assert.deepEqual(decodeBackoff('lượt cũ không có mức chờ'), { level: 0, until: 0 });
  assert.deepEqual(decodeBackoff(null), { level: 0, until: 0 });
});

void test('408 liên tiếp: nghỉ 1,5 giây mỗi lần, không quá khoảng 40 lượt mỗi phút', async () => {
  env.DEMO_MODE = '0';
  let n = 0;
  const w = fakeWorld(m => m === 'getUpdates' ? (n++ % 2 ? Response.json({ ok: false, error_code: 408, description: 'Request timeout' }, { status: 408 }) : Response.json({ ok: false, description: 'Request timeout' })) : noHook());
  try {
    const stats = newStats();
    await pollZaloUpdates('test-bot', async () => {}, 60000, 20, stats);
    assert.ok(w.polls() <= 40, `hỏi ${w.polls()} lần trong 60 giây`);
    assert.ok(w.polls() >= 30, 'vẫn hỏi đều, không bỏ trống lâu');
    assert.equal(stats.n408, w.polls());
    assert.equal(stats.n429, 0);
    assert.ok(w.sleeps.every(ms => ms <= 1500));
    assert.ok(!w.logs.some(l => l.includes('getUpdates')), '408 là bình thường, không ghi log');
  } finally { w.restore(); }
});

void test('long polling hết giờ chờ bình thường thì hỏi tiếp ngay, không nghỉ', async () => {
  env.DEMO_MODE = '0';
  const w = fakeWorld((m, body) => { if (m !== 'getUpdates') return noHook(); w.tick(Number(body.timeout) * 1000); return Response.json({ ok: true, result: [] }); });
  try {
    await pollZaloUpdates('test-bot', async () => {}, 64000, 20);
    assert.deepEqual(w.sleeps, []);
    assert.ok(w.polls() >= 3);
  } finally { w.restore(); }
});

void test('429: nghỉ tăng dần có trần, log một dòng ngắn không có HTML, lưu mức chờ ngay; trả lời tốt thì về 0', async () => {
  env.DEMO_MODE = '0';
  let replies: (() => Response)[] = [];
  const w = fakeWorld(m => m === 'getUpdates' ? (replies.shift() ?? (() => Response.json({ ok: true, result: [] })))() : noHook());
  try {
    const stats = newStats(), saved: number[] = [];
    replies = Array.from({ length: 10 }, () => () => html429());
    await pollZaloUpdates('test-bot', async () => {}, 64000, 20, stats, async s => { saved.push(s.rate ?? 0); });
    // 5 + 10 + 20 = 35 giây, lượt 40 giây bị cắt ở cuối quỹ giờ: chỉ 4 lần hỏi trong 64 giây (trước đây ~30 lần).
    assert.equal(w.polls(), 4);
    assert.deepEqual(saved, [5000, 10000, 20000, 40000]);
    assert.equal(stats.n429, 4);
    assert.equal(stats.rate, 40000);
    assert.ok((stats.until ?? 0) > w.now(), 'mốc hỏi lại còn ở phía trước, lượt sau phải chờ');
    const lines = w.logs.filter(l => l.includes('429'));
    assert.equal(lines.length, 4);
    assert.ok(lines.every(l => !l.includes('<html>') && !l.includes('\n') && !l.includes('test-bot')));
    assert.match(lines[0], /nghỉ 5 giây/);
    assert.ok(!stats.last.includes('\n') && stats.last.length < 60);

    // Lượt cron sau nối tiếp: chờ tới mốc cũ, gặp 429 nữa thì lên trần 60 giây, rồi Zalo trả lời tốt thì về 0.
    w.sleeps.length = 0; w.methods.length = 0;
    const waitLeft = (stats.until ?? 0) - w.now();
    const next: ZaloPollStats = { ...newStats(), rate: stats.rate, until: stats.until };
    replies = [() => html429(), () => html429(), () => Response.json({ ok: true, result: [] })];
    await pollZaloUpdates('test-bot', async () => {}, 200000, 20, next);
    assert.equal(w.sleeps[0], waitLeft);
    assert.equal(w.methods[0], 'getWebhookInfo', 'chưa tới mốc thì không hỏi Zalo');
    assert.deepEqual(w.sleeps.slice(1, 3), [60000, 60000]);
    assert.equal(next.rate, 0);
    assert.equal(next.until, 0);
  } finally { w.restore(); }
});

void test('429 có Retry-After: theo Zalo bảo', async () => {
  env.DEMO_MODE = '0';
  let first = true;
  const w = fakeWorld(m => { if (m !== 'getUpdates') return noHook(); if (first) { first = false; return html429({ 'Retry-After': '30' }); } return Response.json({ ok: true, result: [] }); });
  try {
    const stats = newStats();
    await pollZaloUpdates('test-bot', async () => {}, 40000, 20, stats);
    assert.equal(w.sleeps[0], 30000);
    assert.match(w.logs.find(l => l.includes('429'))!, /Retry-After 30/);
  } finally { w.restore(); }
});

void test('mỗi tin nhận ghi một dòng log: giờ, loại tin, mã người gửi rút gọn, không nội dung', async () => {
  env.DEMO_MODE = '0';
  let sent = false;
  const w = fakeWorld(m => {
    if (m !== 'getUpdates') return noHook();
    if (sent) return Response.json({ ok: false, error_code: 401, description: 'Unauthorized' });
    sent = true;
    return Response.json({ ok: true, result: [{ event_name: 'message.text.received', message: { from: { id: 'abcdef123456' }, chat: { id: 'abcdef123456' }, text: 'nội dung bí mật' } }] });
  });
  try {
    assert.equal(await pollZaloUpdates('test-bot', async () => {}, 60000, 20), 1);
    const lines = w.logs.filter(l => l.startsWith('zalo nhận tin:'));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^zalo nhận tin: 10:00:00 message\.text\.received từ …3456$/);
    assert.ok(!w.logs.join('\n').includes('nội dung bí mật') && !w.logs.join('\n').includes('test-bot'));
  } finally { w.restore(); }
});

void test('maybeZaloPoll: đọc mức chờ từ zalo_poll_v1, ghi lại mức mới và số lần 408/429', async () => {
  const raw = new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE app_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL)');
  raw.prepare("INSERT INTO app_settings VALUES ('zalo_poll_v1',?,'x')").run(`lượt cũ; lần cuối: HTTP 429${encodeBackoff(20000, T0 + 3000)}`);
  Object.assign(env, { DB: d1(raw), DEMO_MODE: '0', ZALO_BOT_TOKEN: 'test-bot' });
  const w = fakeWorld(m => m === 'getUpdates' ? html429() : noHook());
  try {
    await maybeZaloPoll();
    assert.equal(w.sleeps[0], 3000, 'chờ hết mốc của lượt trước rồi mới hỏi');
    const row = raw.prepare("SELECT value FROM app_settings WHERE key='zalo_poll_v1'").get() as { value: string };
    assert.match(row.value, /429 2 lần/);
    assert.match(row.value, /408 0 lần/);
    assert.equal(decodeBackoff(row.value).level, 60000, 'nối tiếp 20 giây → 40 → trần 60');
    assert.ok(!row.value.includes('test-bot') && !row.value.includes('\n'));
  } finally { w.restore(); }
});
