// Ô "Hôm nay đã chuyển đi N đơn tới HH:MM · hôm qua cùng giờ M" (plan 14 việc 09/12/2026, việc 11). Đơn giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { sentToday, sentTodayOrders, sentWindows } from '../lib/reports/chuyen-hom-nay';

const now = Date.parse('2026-12-09T15:30:00+07:00');

void test('mốc giờ: hôm nay 0h tới giờ này, hôm qua 0h tới cùng giờ', () => {
  const w = sentWindows(now);
  assert.equal(w.day, '2026-12-09');
  assert.equal(w.until, '15:30');
  assert.deepEqual(w.today, ['2026-12-08T17:00:00', '2026-12-09T08:30:00']);
  assert.deepEqual(w.yesterday, ['2026-12-07T17:00:00', '2026-12-08T08:30:00']);
});

void test('đếm theo giờ gửi lần đầu hôm nay, tách ĐVVC, so hôm qua cùng giờ; bỏ POS khác, đơn xoá, đơn gửi sau giờ đó', async () => {
  const { raw, db } = emptyDb();
  try {
    const add = (id: string, sent: string, partner: string, pos = 'sieu-vo-gao', status = 2) => {
      raw.prepare('INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,status_code,net_total,first_sent_at,created_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?)').run(id, pos, '1', `M${id}`, status, 100000, sent, sent, 'x');
      raw.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?)').run(id, JSON.stringify({ partner: { partner_name: partner } }));
    };
    add('a', '2026-12-09T01:00:00', 'Viettel Post');
    add('b', '2026-12-09T08:00:00', 'Shopee Express');
    add('c', '2026-12-09T02:00:00', 'Viettel Post', 'mgt-apex');
    add('d', '2026-12-09T03:00:00', 'Viettel Post', 'sieu-vo-gao', 7);
    add('e', '2026-12-09T09:00:00', 'Viettel Post'); // sau 15:30 VN chưa tới
    add('f', '2026-12-08T02:00:00', 'Viettel Post'); // hôm qua trước cùng giờ
    add('g', '2026-12-08T09:00:00', 'Viettel Post'); // hôm qua sau cùng giờ
    add('h', '2026-12-08T03:00:00', 'GHN');
    const r = await sentToday(db, ['sieu-vo-gao'], now);
    assert.equal(r.until, '15:30');
    assert.equal(r.today, 2);
    assert.equal(r.yesterday, 2);
    assert.deepEqual(r.carriers, [{ carrier: 'VTP', today: 1, yesterday: 1 }, { carrier: 'SPX', today: 1, yesterday: 0 }, { carrier: 'GHN', today: 0, yesterday: 1 }]);
    const list = await sentTodayOrders(db, ['sieu-vo-gao'], null, now);
    assert.deepEqual(list.orders.map((o) => o.orderId), ['Mb', 'Ma']);
    assert.deepEqual((await sentTodayOrders(db, ['sieu-vo-gao'], 'SPX', now)).orders.map((o) => o.carrier), ['SPX']);
    assert.equal((await sentToday(db, [], now)).today, 0);
  } finally { raw.close(); }
});
