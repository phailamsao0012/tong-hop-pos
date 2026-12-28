import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { HR_NIGHT_KEY, hrNightDue, maybeNightlyHr } from '../lib/teams/hr-sync';

const vn = (s: string) => Date.parse(`${s}:00+07:00`);

void test('Kéo web nhân sự một lần mỗi đêm 02:00–02:30 giờ VN, không còn mỗi 5 phút', async () => {
  assert.equal(hrNightDue(vn('2026-12-11T01:59'), null), null);
  assert.equal(hrNightDue(vn('2026-12-11T02:00'), null), '2026-12-11');
  assert.equal(hrNightDue(vn('2026-12-11T02:29'), '2026-12-10'), '2026-12-11');
  assert.equal(hrNightDue(vn('2026-12-11T02:05'), '2026-12-11'), null);
  assert.equal(hrNightDue(vn('2026-12-11T02:30'), null), null);
  assert.equal(hrNightDue(vn('2026-12-11T10:15'), null), null);
  const { raw } = emptyDb();
  // Ngoài khung giờ: không kéo, không ghi gì.
  assert.equal(await maybeNightlyHr(vn('2026-12-11T10:15')), null);
  assert.equal(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(HR_NIGHT_KEY), undefined);
  // Trong khung: ghi ngày rồi kéo (bài test không nối web nhân sự nên lượt kéo báo lỗi, vẫn chỉ một lần).
  assert.notEqual(await maybeNightlyHr(vn('2026-12-11T02:01')), null);
  assert.equal((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(HR_NIGHT_KEY) as { value: string }).value, '2026-12-11');
  assert.equal(await maybeNightlyHr(vn('2026-12-11T02:02')), null);
});
