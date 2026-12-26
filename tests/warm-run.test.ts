// Lượt làm nóng báo cáo chạy bằng phiên của người vừa xem (tới 3 giờ sau lần xem cuối, 26/12/2026) không được tính là một lần dùng của
// phiên: "Lần cuối dùng" ở danh sách thiết bị chỉ ghi lượt do chính người dùng gọi.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { getSessionUserFromRequest } from '../lib/auth/auth';
import { isWarmRun, warmRun } from '../lib/shared/warm-run';

const nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));

void test('lượt làm nóng không ghi "Lần cuối dùng" của phiên; lượt của người dùng ngay sau đó vẫn ghi', async () => {
  const { raw } = emptyDb();
  try {
    const id = await loginAs(raw, 'lead');
    const cookie = (globalThis as { __testCookie?: string }).__testCookie!;
    const req = () => new Request('http://local/api/reports/overview', { headers: { cookie } });
    const seen = () => (raw.prepare('SELECT last_seen_at FROM sessions WHERE user_id=?').get(id) as { last_seen_at: string | null }).last_seen_at;

    assert.equal(isWarmRun(), false);
    const warm = await warmRun(async () => {
      assert.equal(isWarmRun(), true);
      await nghi(1);
      assert.equal(isWarmRun(), true, 'dấu đi theo cả phần chạy sau await');
      return getSessionUserFromRequest(req());
    });
    assert.equal(warm?.userId, id, 'lượt làm nóng vẫn nhận ra phiên');
    await nghi(20);
    assert.equal(seen(), null, 'lượt làm nóng không ghi lần cuối dùng');

    // Lượt làm nóng vừa điền bộ nhớ phiên; lượt của người dùng trúng bộ nhớ đó vẫn phải ghi.
    assert.equal((await getSessionUserFromRequest(req()))?.userId, id);
    await nghi(20);
    const first = seen();
    assert.ok(first, 'lượt của người dùng ghi lần cuối dùng');

    // Trong 5 phút không ghi lại; lượt làm nóng sau đó cũng không đổi gì.
    await getSessionUserFromRequest(req());
    await warmRun(() => getSessionUserFromRequest(req()));
    await nghi(20);
    assert.equal(seen(), first);
  } finally { raw.close(); }
});
