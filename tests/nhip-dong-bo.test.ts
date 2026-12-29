import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KICK_STALE_MS, SYNC_INTERVAL_MS, SyncScheduler } from '../lib/ops/scheduler';
import { SCHED_DEAD_MS } from '../lib/bot/watch-core';

// 29/12/2026: lượt lúc :42 bị cắt khi đổi bản, cron :00 chạy bù; từ đó hai nhịp cùng chạy mãi, mỗi 5 phút hai lượt đồng bộ.
void test('Đồng bộ mỗi 5 phút một lượt dù lượt chạy nhanh; hẹn giờ hỏng thì cron vẫn chạy bù', async (t) => {
  const goc = Date.parse('2026-12-29T12:30:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: goc });
  const data = new Map<string, unknown>([['state', { lastRunAt: goc - 9 * 60000 }]]); // lượt :42 trước đó bị cắt, chưa ghi giờ xong
  let hen: number | null = goc + 42000;
  const ctx = { storage: { get: async (k: string) => data.get(k), put: async (k: string, v: unknown) => { data.set(k, v); }, delete: async (k: string) => data.delete(k),
    getAlarm: async () => hen, setAlarm: async (at: number) => { hen = at; } } } as unknown as DurableObjectState;
  const s = new SyncScheduler(ctx, {} as Cloudflare.Env);
  const luot: number[] = [];
  Object.assign(s, { runOnce: async () => {
    luot.push(Date.now());
    data.set('state', { lastRunAt: Date.now() + 5000 }); // lượt nhanh: 5 giây
    return { backfillPending: false, blocked: false };
  } });
  const chay = async (phut: number, conHen: boolean) => {
    const dau = Date.now();
    for (let at = dau; at < dau + phut * 60000; at += 1000) {
      t.mock.timers.setTime(at);
      if (conHen && hen !== null && at >= hen) await s.alarm();
      if (at % SYNC_INTERVAL_MS === 0) await s.kick();
    }
    t.mock.timers.setTime(dau + phut * 60000);
  };
  await chay(60, true);
  assert.equal(luot.length, 13, '12 lượt hẹn giờ và đúng 1 lượt bù cho lượt bị cắt');
  const truoc = luot.length;
  await chay(60, false);
  assert.ok(luot.length > truoc, 'cron chạy bù khi hẹn giờ im');
  const moc = luot.slice(truoc - 1);
  for (let i = 1; i < moc.length; i++) assert.ok(moc[i] - moc[i - 1] < SCHED_DEAD_MS, 'chạy bù trước khi báo động 15 phút');
  assert.ok(KICK_STALE_MS > SYNC_INTERVAL_MS);
});
