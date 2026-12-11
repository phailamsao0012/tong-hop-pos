import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { emptyDb, demoWorld } from './support/d1-sqlite';
import { zaloTeamSnapshot, zaloMorningData } from '../lib/zalo/zalo-tick';
import { saveContact } from '../lib/zalo/zalo-work';
import { buildMorningReport } from '../lib/zalo/morning-report';
import { KHONG_BAO_CAO_KEY, addKhongBaoCao, cleanCode, hiddenReportIds, khongBaoCaoView, loadKhongBaoCao, parseKhongBaoCao, removeKhongBaoCao } from '../lib/zalo/khong-bao-cao';

const at = (time: string) => Date.parse(`2026-10-27T${time}:00+07:00`);

void test('Không báo cáo: mã viết hoa, bỏ trùng, bỏ mã sai dạng; thêm / bỏ ghi app_settings', async () => {
  assert.equal(cleanCode(' ab12 '), 'AB12');
  assert.equal(cleanCode('a b'), null);
  assert.equal(cleanCode(12), null);
  assert.deepEqual(parseKhongBaoCao('["x1","X1","bad code",null,"y2"]'), ['X1', 'Y2']);
  assert.deepEqual(parseKhongBaoCao('{"codes":["z9"]}'), ['Z9']);
  assert.deepEqual(parseKhongBaoCao('hỏng'), []);
  const { db } = emptyDb();
  assert.deepEqual(await loadKhongBaoCao(db), []);
  assert.deepEqual((await addKhongBaoCao(db, 'demo01')).codes, ['DEMO01']);
  assert.equal((await addKhongBaoCao(db, 'DEMO01')).added, null);
  await addKhongBaoCao(db, 'demo02');
  assert.deepEqual(await loadKhongBaoCao(db), ['DEMO01', 'DEMO02']);
  assert.deepEqual((await removeKhongBaoCao(db, 'demo01')).codes, ['DEMO02']);
  await assert.rejects(addKhongBaoCao(db, 'có dấu'), /không hợp lệ/);
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KHONG_BAO_CAO_KEY).first<{ value: string }>();
  assert.equal(row?.value, '["DEMO02"]');
});

void test('Người đã nghỉ ra khỏi danh sách theo người của báo cáo team; tổng team giữ nguyên', async () => {
  const f = await demoWorld(['2026-10-27'], at('23:00')); Object.assign(env, { DEMO_MODE: '1' });
  const team = f.raw.prepare("SELECT department_id FROM hr_pos_team WHERE team='sale' AND status<>'da_nghi' GROUP BY department_id HAVING COUNT(*)>=3 LIMIT 1").get() as { department_id: string };
  const leader = await saveContact(f.db, { name: 'Leader demo', kind: 'leader', team_id: team.department_id, dept: 'sale' });
  const before = (await zaloTeamSnapshot(leader, '2026-10-27'))!;
  const ids = Object.keys(before.people);
  assert.ok(ids.length >= 3);
  const [locked, listed] = ids;
  // (1) Mọi tài khoản Pancake của người này đã khoá, web nhân sự vẫn ghi đang làm.
  f.raw.prepare('UPDATE pos_users SET is_active=0 WHERE user_id=?').run(locked);
  // (2) Người có mã trong danh sách "Không báo cáo".
  const code = (f.raw.prepare('SELECT e.code FROM hr_employees e JOIN hr_pos_team t ON t.employee_id=e.id WHERE t.pos_user_id=?').get(listed) as { code: string }).code;
  await addKhongBaoCao(f.db, code);
  const hidden = await hiddenReportIds(f.db);
  assert.ok(hidden.has(locked) && hidden.has(listed));
  const after = (await zaloTeamSnapshot(leader, '2026-10-27'))!;
  assert.equal(after.total, before.total);
  assert.equal(after.orders, before.orders);
  assert.deepEqual(Object.keys(after.people).sort(), ids.filter((id) => id !== locked && id !== listed).sort());
  // Báo cáo 8h: người ẩn không có trong "Người có đơn x/y" và "Cần kèm (0 đơn)"; doanh số các ngày không đổi.
  const morning = (await zaloMorningData(leader, '2026-10-28'))!;
  const names = new Set(morning.people.map((p) => p.name));
  assert.ok(!names.has(before.people[locked].name) && !names.has(before.people[listed].name));
  const report = buildMorningReport({ ...morning, overdue: [], dueToday: [] });
  assert.ok(!report.coach.includes(before.people[locked].name));
  // Gợi ý: người còn đang làm nhưng mọi tài khoản đã khoá; người đã trong danh sách không gợi ý lại.
  const view = await khongBaoCaoView(f.db);
  const lockedCode = (f.raw.prepare('SELECT e.code FROM hr_employees e JOIN hr_pos_team t ON t.employee_id=e.id WHERE t.pos_user_id=?').get(locked) as { code: string }).code;
  assert.ok(view.suggest.some((s) => s.code === lockedCode));
  assert.ok(!view.suggest.some((s) => s.code === code));
  assert.deepEqual(view.list.map((r) => r.code), [code]);
  assert.equal(view.list[0].note, 'Web nhân sự vẫn ghi đang làm');
  // Bỏ khỏi danh sách: người đó vào lại báo cáo.
  await removeKhongBaoCao(f.db, code);
  const again = (await zaloTeamSnapshot(leader, '2026-10-27'))!;
  assert.ok(listed in again.people && !(locked in again.people));
});
