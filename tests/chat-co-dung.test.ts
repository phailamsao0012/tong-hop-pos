import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as cho } from 'node:timers/promises';
import { canhCoDung } from '../chat/lib/co-dung';

void test('File cờ tự tắt của chat: cờ sót bị bỏ, cờ mới làm dừng đúng một lần và tự xoá', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'co-dung-')), 'dung.co');
  let dung = 0;
  writeFileSync(file, '');
  const thoi = canhCoDung(file, () => { dung += 1; }, 20);
  const giu = setInterval(() => {}, 1000);
  try {
    assert.equal(existsSync(file), false, 'cờ sót từ lần trước được bỏ lúc mở');
    await cho(80);
    assert.equal(dung, 0, 'không có cờ thì chạy tiếp');
    writeFileSync(file, '');
    await cho(120);
    assert.equal(dung, 1);
    assert.equal(existsSync(file), false, 'đã xoá cờ, bản mở sau không dừng theo');
    writeFileSync(file, '');
    await cho(80);
    assert.equal(dung, 1, 'chỉ dừng một lần');
  } finally { thoi(); clearInterval(giu); }
});
