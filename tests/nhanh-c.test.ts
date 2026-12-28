import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { careReport } from '../lib/reports/care-report';
import { teamFilter } from '../lib/teams/team';

// Đợt C "nhanh như Pancake" (09/12/2026): trang Chăm sóc CSKH chọn trang qua chỉ mục bao phủ; số và thứ tự giữ như câu cũ.
const SORTS: Record<string, string> = {
  note_old: '(c.last_note_at IS NULL) DESC, c.last_note_at ASC',
  note_new: 'c.last_note_at DESC',
  purchased: 'c.purchased_amount DESC',
  last_order: 'c.last_order_at DESC',
  name: 'c.name COLLATE NOCASE ASC',
};

void test('danh sách khách CSKH: cùng khách, cùng thứ tự, cùng trang như câu cũ; đếm dùng chỉ mục bao phủ', async () => {
  const { raw } = await demoWorld(['2026-10-15'], Date.parse('2026-10-16T03:00:00Z'));
  const users = (raw.prepare("SELECT pos_user_id FROM hr_pos_team ORDER BY pos_user_id").all() as { pos_user_id: string }[]).map((r) => r.pos_user_id);
  const pos = (raw.prepare('SELECT id FROM pos_shops ORDER BY id').all() as { id: string }[]).map((r) => r.id);
  const ins = raw.prepare(`INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,succeed_order_count,purchased_amount,last_order_at,last_note_at,fetched_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,'2026-10-16')`);
  for (let i = 0; i < 400; i++) {
    const p = pos[i % pos.length];
    // Trùng lần note / số tiền / tên để thử thứ tự hoà (sắp tiếp theo mã khách).
    ins.run(`${p}:k${i}`, p, `k${i}`, `Khách ảo ${i % 37}`, `0900${String(i).padStart(6, '0')}`, i % 9 ? users[i % users.length] : null,
      i % 3, (i % 11) * 1000, `2026-10-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00`, i % 5 ? `2026-10-${String(1 + (i % 13)).padStart(2, '0')}T00:00:00` : null);
  }
  const tf = teamFilter('c.assigned_user_id', 'cskh', false);
  const ph = pos.map(() => '?').join(',');
  let compared = 0;
  for (const sort of Object.keys(SORTS)) for (const [size, page] of [[7, 1], [7, 3], [50, 1], [5000, 1]]) {
    const got = (await careReport({ posIds: pos, assigned: 'all', q: '', minDays: 0, size, page, sort })).rows.map((r) => r.id);
    const want = (raw.prepare(`SELECT c.id FROM pos_customers c WHERE c.pos_id IN (${ph})${tf} ORDER BY ${SORTS[sort]}, c.id LIMIT ? OFFSET ?`)
      .all(...pos, size, (page - 1) * size) as { id: string }[]).map((r) => r.id);
    assert.deepEqual(got, want, `${sort} ${size}/${page}`);
    compared += want.length;
  }
  assert.ok(compared > 100, 'phải có khách CSKH để so');
  const plan = raw.prepare(`EXPLAIN QUERY PLAN SELECT COUNT(*), SUM(c.purchased_amount) FROM pos_customers c WHERE c.pos_id IN (${ph})${tf}`).all(...pos).map((r) => String(r.detail)).join(' | ');
  assert.match(plan, /COVERING INDEX idx_pos_customers_care/);
});
