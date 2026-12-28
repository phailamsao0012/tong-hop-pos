// Xoá hẳn người ở Danh bạ Zalo (plan 14 việc 09/12/2026, việc 6). Người giả, số giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { createPairCode, createTask, deactivateContact, moveTask, saveContact, writeZaloSetting } from '../lib/zalo/zalo-work';
import { GOI_KEY, emptyGoi } from '../lib/zalo/goi/goi';
import { REMOVED_KEY, REMOVED_REASON, readRemoved, removeContact, removedNames, sameName } from '../lib/zalo/xoa-han';

const now = Date.parse('2026-12-09T10:00:00+07:00');

void test('so tên xác nhận: bỏ khoảng trắng thừa, không phân biệt hoa thường', () => {
  assert.ok(sameName('  nhân VIÊN   ảo ', 'Nhân viên ảo'));
  assert.ok(!sameName('Nhân viên', 'Nhân viên ảo'));
});

void test('chỉ xoá người đã Ngừng, phải gõ đúng tên; xoá dòng, mã nối, gói; huỷ việc chưa xong; việc cũ giữ tên', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  try {
    const boss = await saveContact(db, { name: 'Sếp ảo', kind: 'boss' }, now);
    const leader = await saveContact(db, { name: 'Leader ảo', kind: 'leader', team_id: 'ta', team_name: 'Team A', dept: 'sale' }, now);
    const other = await saveContact(db, { name: 'Leader khác', kind: 'leader', team_id: 'tb', team_name: 'Team B', dept: 'sale' }, now);
    const staff = await saveContact(db, { name: 'Nhân viên ảo', kind: 'staff', team_id: 'ta', team_name: 'Team A', dept: 'sale', leader_id: leader.id }, now);
    const open = await createTask(db, boss, { title: 'Việc đang làm', assigneeId: leader.id }, now);
    const done = await createTask(db, boss, { title: 'Việc đã xong', assigneeId: leader.id }, now);
    await moveTask(db, leader, done.no, 'dang_lam', '', now);
    await moveTask(db, leader, done.no, 'xong', '', now);
    const keep = await createTask(db, boss, { title: 'Việc người khác', assigneeId: other.id }, now);
    await createPairCode(db, leader.id, now);
    await createPairCode(db, other.id, now);
    await writeZaloSetting(db, GOI_KEY, { v: 1, at: '', people: { [leader.id]: emptyGoi(), [other.id]: emptyGoi() } });

    await assert.rejects(removeContact(db, { id: leader.id, confirmName: 'Leader ảo', by: boss.id }, now), /đã Ngừng/);
    await deactivateContact(db, leader.id, now);
    await assert.rejects(removeContact(db, { id: leader.id, confirmName: 'Leader', by: boss.id }, now), /Gõ đúng tên/);
    await assert.rejects(removeContact(db, { id: boss.id, confirmName: 'Sếp ảo', by: boss.id }, now), /Sếp/);

    const r = await removeContact(db, { id: leader.id, confirmName: 'leader ảo', by: boss.id }, now);
    assert.deepEqual(r, { id: leader.id, name: 'Leader ảo', cancelledTasks: 1, hadGoi: true, hadPairCode: true });
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM zalo_contacts WHERE id=?').get(leader.id)!.n, 0);
    // Sổ người đã xoá giữ bản chép dòng.
    const book = await readRemoved(db);
    assert.equal(book[leader.id].row.team_name, 'Team A');
    assert.deepEqual(await removedNames(db), { [leader.id]: 'Leader ảo' });
    assert.ok(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(REMOVED_KEY));
    // Việc: chưa xong → huỷ kèm lý do; đã xong giữ; việc người khác giữ.
    const st = (id: string) => ({ ...raw.prepare('SELECT status, reason FROM zalo_tasks WHERE id=?').get(id) }) as { status: string; reason: string };
    assert.deepEqual(st(open.id), { status: 'huy', reason: REMOVED_REASON });
    assert.equal(st(done.id).status, 'xong');
    assert.equal(st(keep.id).status, 'moi');
    // Nhân viên dưới leader mất leader, không bị xoá.
    assert.equal(raw.prepare('SELECT leader_id FROM zalo_contacts WHERE id=?').get(staff.id)!.leader_id, null);
    // Mã nối và gói: chỉ của người bị xoá.
    const pair = JSON.parse(String(raw.prepare("SELECT value FROM app_settings WHERE key='zalo_pair_v1'").get()!.value)) as { codes: Record<string, { contactId: string }> };
    assert.deepEqual(Object.values(pair.codes).map((c) => c.contactId), [other.id]);
    const goi = JSON.parse(String(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(GOI_KEY)!.value)) as { people: Record<string, unknown> };
    assert.deepEqual(Object.keys(goi.people), [other.id]);
    await assert.rejects(removeContact(db, { id: leader.id, confirmName: 'Leader ảo', by: boss.id }, now), /Không tìm thấy/);
  } finally { raw.close(); }
});
