// Cuộc gọi CSKH theo team (plan 14 việc 09/12/2026, việc 2). Người giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OUTSIDE_TEAM, groupCallsByTeam, type CallsPerson } from '../lib/reports/calls-team';

const p = (authorId: string, calls: number, gio: number | null, assigned = 10): CallsPerson => ({ authorId, name: `CSKH ${authorId}`, calls, customers: calls - 1, assigned, activeDays: 2, gioCoGhiTB: gio });

void test('gộp theo team con, TB/người, giờ có ghi trung bình, người ngoài team, cộng các team bằng tổng', () => {
  const staff = [p('a', 40, 6), p('b', 20, null), p('c', 90, 8), p('d', 5, 2), p('x', 7, 1)];
  const rows = groupCallsByTeam(staff, [
    { id: 't1', name: 'Team Một', memberIds: ['a', 'b'] },
    { id: 't2', name: 'Team Hai', memberIds: ['c', 'd', 'a'] }, // a đã ở Team Một: chỉ tính một lần
    { id: 't3', name: 'Team trống', memberIds: ['khong-co'] },
  ]);
  assert.deepEqual(rows.map((r) => [r.name, r.people, r.calls, r.perPerson, r.gioCoGhiTB]), [
    ['Team Hai', 2, 95, 47.5, 5],
    ['Team Một', 2, 60, 30, 6],
    [OUTSIDE_TEAM.name, 1, 7, 7, 1],
  ]);
  assert.deepEqual(rows[0].members.map((m) => m.authorId), ['c', 'd']);
  assert.equal(rows.reduce((a, r) => a + r.calls, 0), staff.reduce((a, s) => a + s.calls, 0));
  assert.equal(rows.reduce((a, r) => a + r.assigned, 0), 50);
  assert.deepEqual(groupCallsByTeam([], [{ id: 't1', name: 'T', memberIds: ['a'] }]), []);
});
