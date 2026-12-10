// Gói báo cáo: liên hệ gắn tài khoản Chủ hệ thống / Giám đốc luôn hiện ở nhóm Sếp (10/12/2026), kể cả liên hệ tạo kiểu leader khi đồng bộ team.
// Chỉ đổi nhóm hiển thị, không đổi zalo_contacts. Người, tài khoản giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { saveContact } from '../lib/zalo/zalo-work';
import { bossPageLabel, goiGroupKind, goiOptions, previewItem, teamPageLabel } from '../lib/zalo/goi/may-chu';
import type { BossData } from '../lib/zalo/boss-report';

void test('nhóm hiển thị theo vai trò tài khoản web', () => {
  assert.equal(goiGroupKind('leader', 'director'), 'boss');
  assert.equal(goiGroupKind('staff', 'owner'), 'boss');
  assert.equal(goiGroupKind('leader', 'lead'), 'leader');
  assert.equal(goiGroupKind('leader', undefined), 'leader');
  assert.equal(goiGroupKind('boss', null), 'boss');
});

void test('goiOptions: liên hệ kiểu leader gắn tài khoản Giám đốc hiện ở nhóm Sếp, dữ liệu liên hệ không đổi', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  try {
    const user = raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES (?,?,?,'x',?,0,'2026-12-01','2026-12-01')");
    user.run('u-gd', 'gd@example.test', 'Giám đốc ảo', 'director');
    user.run('u-ld', 'ld@example.test', 'Leader ảo', 'lead');
    user.run('u-off', 'off@example.test', 'Giám đốc đã khoá', 'director');
    raw.prepare("UPDATE users SET disabled=1 WHERE id='u-off'").run();
    await saveContact(db, { id: 'c-gd', name: 'Giám đốc ảo', kind: 'leader', user_id: 'u-gd' });
    await saveContact(db, { id: 'c-ld', name: 'Leader ảo', kind: 'leader', user_id: 'u-ld' });
    await saveContact(db, { id: 'c-off', name: 'Giám đốc đã khoá', kind: 'leader', user_id: 'u-off' });
    await saveContact(db, { id: 'c-free', name: 'Leader không tài khoản', kind: 'leader' });
    const o = await goiOptions(db);
    const kind = Object.fromEntries(o.people.map((p) => [p.id, p.kind]));
    assert.deepEqual(kind, { 'c-gd': 'boss', 'c-ld': 'leader', 'c-off': 'leader', 'c-free': 'leader' });
    assert.equal(raw.prepare("SELECT kind FROM zalo_contacts WHERE id='c-gd'").get()!.kind, 'leader', 'không đổi dữ liệu liên hệ');
  } finally { raw.close(); }
});

void test('tên mục dưới ảnh nhỏ ở khung xem trước', async () => {
  const d = {} as BossData;
  assert.equal(teamPageLabel({ name: 'Team A', dept: 'cskh' }), 'CSKH - Team A');
  assert.equal(teamPageLabel({ name: 'Team B', dept: 'sale' }), 'Sale - Team B');
  assert.equal(teamPageLabel({ name: 'Team C', dept: '' }), 'Team C');
  assert.equal(bossPageLabel({ kind: 'bossReport', part: 1, page: 'cskh', data: d }), 'CSKH');
  assert.equal(bossPageLabel({ kind: 'bossReport', part: 1, data: d }), 'Tổng quan');
  assert.equal(bossPageLabel({ kind: 'bossReport', part: 2, data: d }), 'Chi tiết');
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  try {
    const r = await previewItem(db, { kind: 'morning', teams: [{ id: 'ta', name: 'Team A', dept: 'cskh' }, { id: 'tb', name: 'Team B', dept: 'sale' }] }, Date.parse('2026-12-10T03:00:00Z'));
    assert.deepEqual(r.labels, ['CSKH - Team A', 'Sale - Team B']);
    assert.equal(r.pages.length, r.labels.length, 'mỗi ảnh một tên mục');
    const t = await previewItem(db, { kind: 'idle' });
    assert.deepEqual(t.labels, []);
  } finally { raw.close(); }
});
