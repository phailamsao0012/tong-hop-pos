// Lịch tính nặng + nguồn AI cắm được (việc 4, plan 14 việc 09/12/2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb } from './support/d1-sqlite';
import { MIN_FREE_BYTES, runDeferred, deferHeavy, dueDeferred, heavyGate, heavyTable, inPeak, runHeavy, setFreeMemReader, slotAt, vnMinute } from '../lib/ops/lich-nang';
import { chooseAiSource } from '../lib/ai/ai-provider';

const vn = (hm: string) => new Date(`2026-12-09T${hm}:00+07:00`);

void test('giờ cao điểm 8–12h và 13–17h30 giờ VN', () => {
  for (const hm of ['07:59', '12:00', '12:59', '17:30', '22:00', '06:00']) assert.equal(inPeak(vnMinute(vn(hm))), false, hm);
  for (const hm of ['08:00', '11:59', '13:00', '17:29']) assert.equal(inPeak(vnMinute(vn(hm))), true, hm);
});

void test('chỉ chạy khi ngoài cao điểm và đủ RAM (không đo được RAM thì không chặn)', () => {
  assert.deepEqual(heavyGate(vn('06:30'), null), { ok: true });
  assert.deepEqual(heavyGate(vn('06:30'), MIN_FREE_BYTES), { ok: true });
  assert.equal((heavyGate(vn('06:30'), MIN_FREE_BYTES - 1) as { reason: string }).reason, 'ram');
  assert.equal((heavyGate(vn('09:00'), MIN_FREE_BYTES * 4) as { reason: string }).reason, 'peak');
});

void test('giờ hẹn: hôm nay nếu chưa qua, không thì mai', () => {
  assert.equal(slotAt('12:00', vn('09:00')).toISOString(), vn('12:00').toISOString());
  assert.equal(slotAt('12:00', vn('14:00')).toISOString(), new Date('2026-12-10T12:00:00+07:00').toISOString());
  assert.equal(slotAt('18:00', vn('14:00')).toISOString(), vn('18:00').toISOString());
});

void test('runHeavy: cao điểm không chạy, thiếu RAM ghi chờ, chạy được thì ghi thời gian và RAM; hẹn giờ', async () => {
  const { db } = emptyDb();
  let ran = 0;
  const work = async () => { ran++; return 'xong'; };
  setFreeMemReader(() => 8 * 1024 ** 3);
  assert.equal(await runHeavy(db, 'forecast', vn('09:00'), work), null);
  assert.equal(ran, 0);
  assert.equal((await heavyTable(db)).rows.find((r) => r.job === 'forecast')!.last, null);
  setFreeMemReader(() => 1024 ** 3);
  assert.equal(await runHeavy(db, 'forecast', vn('18:00'), work), null);
  assert.equal((await heavyTable(db)).rows.find((r) => r.job === 'forecast')!.last?.status, 'cho');
  setFreeMemReader(() => 6 * 1024 ** 3);
  assert.equal(await runHeavy(db, 'forecast', vn('18:05'), work), 'xong');
  const row = (await heavyTable(db)).rows.find((r) => r.job === 'forecast')!;
  assert.equal(row.last?.status, 'ok'); assert.equal(row.last?.freeGb, 6); assert.equal(ran, 1);
  await assert.rejects(runHeavy(db, 'summary', vn('18:10'), async () => { throw new Error('hỏng'); }));
  assert.equal((await heavyTable(db)).rows.find((r) => r.job === 'summary')!.last?.status, 'error');
  assert.equal(await dueDeferred(db, 'summary', vn('09:00')), false);
  await deferHeavy(db, 'summary', '12:00', vn('09:00'));
  assert.equal(await dueDeferred(db, 'summary', vn('11:59')), false);
  assert.equal(await dueDeferred(db, 'summary', vn('12:00')), true);
  assert.equal((await heavyTable(db)).rows.find((r) => r.job === 'summary')!.hen, vn('12:00').toISOString());
});

void test('nguồn AI: chọn theo cấu hình, thiếu khoá thì tắt kèm lý do, không tự tiêu tiền Claude', () => {
  assert.equal(chooseAiSource({}).source, null);
  assert.deepEqual(chooseAiSource({ CF_AI_ACCOUNT_ID: 'a', CF_AI_TOKEN: 't' }), { source: 'workers', via: 'rest' });
  assert.equal(chooseAiSource({ ANTHROPIC_API_KEY: 'k' }).source, null);
  assert.deepEqual(chooseAiSource({ THP_AI_SOURCE: 'claude', ANTHROPIC_API_KEY: 'k' }), { source: 'claude' });
  assert.match((chooseAiSource({ THP_AI_SOURCE: 'claude' }) as { reason: string }).reason, /ANTHROPIC_API_KEY/);
  assert.deepEqual(chooseAiSource({ THP_AI_SOURCE: 'ollama', OLLAMA_URL: 'http://127.0.0.1:11434', OLLAMA_MODEL: 'm' }), { source: 'ollama' });
  assert.match((chooseAiSource({ THP_AI_SOURCE: 'ollama' }) as { reason: string }).reason, /OLLAMA/);
  assert.match((chooseAiSource({ THP_AI_SOURCE: 'gpt' }) as { reason: string }).reason, /không hợp lệ/);
});

void test('việc đã hẹn: thiếu RAM lúc tới giờ thì giữ hẹn, chạy thật mới xoá hẹn (kể cả khi lỗi)', async () => {
  const { db } = emptyDb();
  let ran = 0;
  await deferHeavy(db, 'trends', '18:00', vn('14:00'));
  assert.equal(await runDeferred(db, 'trends', vn('17:00'), async () => { ran++; }), 'none');
  setFreeMemReader(() => 1024 ** 3);
  assert.equal(await runDeferred(db, 'trends', vn('18:00'), async () => { ran++; }), 'waiting');
  assert.equal(ran, 0); assert.equal(await dueDeferred(db, 'trends', vn('18:05')), true);
  setFreeMemReader(() => 8 * 1024 ** 3);
  assert.equal(await runDeferred(db, 'trends', vn('18:05'), async () => { ran++; }), 'ran');
  assert.equal(ran, 1); assert.equal(await dueDeferred(db, 'trends', vn('18:10')), false);
  await deferHeavy(db, 'trends', '18:00', vn('14:00'));
  await assert.rejects(runDeferred(db, 'trends', vn('18:00'), async () => { throw new Error('hỏng'); }));
  assert.equal(await dueDeferred(db, 'trends', vn('18:10')), false);
});
