import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { KICK_STALE_MS, SYNC_INTERVAL_MS, SyncScheduler } from '../lib/ops/scheduler';
import { SCHED_DEAD_MS } from '../lib/bot/watch-core';

const goc = Date.parse('2026-12-29T12:00:00Z');
/** Chạy thật alarm() và kick() trên đồng hồ giả: hẹn giờ rơi vào giây :42, cron mỗi 5 phút chẵn; giay = thời gian một lượt. */
function dung(t: TestContext, lastRunAt: number) {
  t.mock.timers.enable({ apis: ['Date'], now: goc });
  const data = new Map<string, unknown>([['state', { lastRunAt }]]);
  const o = { giay: 5, conHen: true, luot: [] as number[] };
  let hen: number | null = goc + 42000;
  const ctx = { storage: { get: async (k: string) => data.get(k), put: async (k: string, v: unknown) => { data.set(k, v); }, delete: async (k: string) => data.delete(k),
    getAlarm: async () => hen, setAlarm: async (at: number) => { hen = at; } } } as unknown as DurableObjectState;
  const s = new SyncScheduler(ctx, {} as Cloudflare.Env);
  Object.assign(s, { rescheduleForRecruit: async () => {}, runOnce: async () => {
    o.luot.push(Date.now());
    data.set('state', { lastRunAt: Date.now() + o.giay * 1000 });
    return { backfillPending: false, blocked: false };
  } });
  const chay = async (phut: number) => {
    const dau = Date.now(), truoc = o.luot.length;
    for (let at = dau; at < dau + phut * 60000; at += 1000) {
      t.mock.timers.setTime(at);
      if (o.conHen && hen !== null && at >= hen) await s.alarm();
      if (at % SYNC_INTERVAL_MS === 0) await s.kick();
    }
    t.mock.timers.setTime(dau + phut * 60000);
    return o.luot.slice(truoc);
  };
  return { o, chay };
}

// 29/12/2026 19h05: lượt lúc :41 xong nhanh, tới :00 kế tiếp đã quá mốc bù 4 phút nên cron chen thêm lượt, từ đó mỗi 5 phút hai lượt.
void test('Lượt đồng bộ đang chậm chuyển sang nhanh: vẫn mỗi 5 phút một lượt', async (t) => {
  const { o, chay } = dung(t, goc - 5 * 60000 + 42000 + 25000);
  o.giay = 25;
  assert.equal((await chay(60)).length, 12);
  o.giay = 5;
  assert.equal((await chay(60)).length, 12, 'lượt nhanh không làm cron chen thêm');
  assert.ok(KICK_STALE_MS > SYNC_INTERVAL_MS);
});

void test('Lượt trước bị cắt, chưa ghi giờ xong: cron chạy bù đúng một lượt rồi thôi', async (t) => {
  const { chay } = dung(t, goc - 9 * 60000);
  assert.equal((await chay(60)).length, 13);
});

void test('Hẹn giờ im hẳn: cron vẫn chạy bù trước khi báo động 15 phút', async (t) => {
  const { o, chay } = dung(t, goc - 4 * 60000);
  await chay(30);
  const cuoi = o.luot.at(-1)!;
  o.conHen = false;
  const moc = [cuoi, ...(await chay(60))];
  assert.ok(moc.length > 4);
  for (let i = 1; i < moc.length; i++) assert.ok(moc[i] - moc[i - 1] < SCHED_DEAD_MS);
});
