import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canView, parseAccess, scopeApi, teamKpiViews, type Access } from '../lib/auth/access';
import { canWriteTarget } from '../lib/kpi/targets';
import { withSegLens } from '../lib/shared/seg-lens';
import { POS } from '../lib/shared/report-model';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as getTargets, PUT as putTargets } from '../app/api/targets/route';
import { PUT as putKpi2 } from '../app/api/kpi2/route';
import { GET as getEmployees } from '../app/api/employees/route';
import { GET as getTeams } from '../app/api/teams/route';

// Leader / Mentor đã gán team xem KPI team mình, chỉ xem (anh Vũ 07/12/2026 "Chỉ xem, không sửa");
// luật chung "nếu không tích thì giữ như mặc định, còn nếu tích thì theo tích". Số ảo, mã ảo.
const TA = 'wt_00000000-0000-4000-8000-00000000000a', TB = 'wt_00000000-0000-4000-8000-00000000000b';
const mentorA = (views: string[] = []): Access => ({ role: 'mentor', views, posIds: null, team: 'all', teamScope: { ids: [TA], dept: 'cskh' } });
const leadA = (views: string[] = []): Access => ({ role: 'lead', views, posIds: null, team: 'all', teamScope: { ids: [TA], dept: 'cskh' } });
const u = (path: string) => new URL(`http://x${path}`);

void test('KPI: Mentor / Leader đã gán team luôn xem được KPI bộ phận mình, không xem KPI bộ phận khác', () => {
  for (const a of [mentorA(), leadA()]) {
    assert.ok(canView(a, 'cskh-kpi'));
    assert.equal(canView(a, 'sale-kpi'), false);
    assert.deepEqual(teamKpiViews(a), ['cskh-kpi']);
  }
  assert.deepEqual(teamKpiViews({ ...mentorA(), teamScope: { ids: [TA], dept: 'all' } }).sort(), ['cskh-kpi', 'sale-kpi']);
  // Chưa gán team: không có trang KPI (không biết team mình là ai); giám đốc, nhân viên như cũ.
  for (const role of ['mentor', 'lead', 'director', 'staff'] as const) {
    const a = parseAccess({ role, views_json: JSON.stringify(['cskh-kpi', 'overview']) });
    assert.equal(canView(a, 'cskh-kpi'), false, role);
  }
});

void test('Tick: chưa tick giữ mặc định, tick thì mở thêm đúng trang tick; trang chủ hệ thống / giám đốc vẫn đóng', () => {
  const plain = mentorA();
  for (const v of ['cskh-overview', 'calls', 'care']) assert.ok(canView(plain, v), v);
  for (const v of ['cskh-teams', 'mentor', 'cskh-analytics', 'overview', 'giao-viec-kpi', 'config', 'luong']) assert.equal(canView(plain, v), false, v);
  const ticked = mentorA(['mentor', 'cskh-teams', 'cskh-analytics', 'overview', 'giao-viec-kpi', 'recruit', 'people']);
  // Trang ngoài bộ phận tick rồi vẫn đóng (28/12/2026: Leader, Mentor chỉ xem mục của bộ phận mình).
  for (const v of ['mentor', 'cskh-teams', 'cskh-analytics', 'giao-viec-kpi', 'cskh-overview', 'cskh-kpi']) assert.ok(canView(ticked, v), v);
  for (const v of ['config', 'luong', 'ho-so', 'recruit', 'people', 'sale-kpi', 'overview']) assert.equal(canView(ticked, v), false, v);
  // Trang tick thêm gọi được API (cổng theo trang) và vẫn mang phạm vi team trong URL.
  assert.ok(scopeApi(plain, 'GET', u('/api/teams?team=cskh')).blocked === undefined, 'trang KPI đọc /api/teams');
  assert.ok(scopeApi(mentorA(), 'GET', u('/api/reports/cskh-analytics')).blocked);
  const r = scopeApi(ticked, 'GET', u('/api/reports/cskh-analytics'));
  assert.equal(r.blocked, undefined);
  assert.equal(r.url.searchParams.get('wscope'), TA);
  // Nhân viên không đổi: không tick thì không mở, tick thì mở; KPI không bao giờ.
  const staff = parseAccess({ role: 'staff', views_json: JSON.stringify(['cskh-teams']) });
  assert.ok(canView(staff, 'cskh-teams'));
  assert.equal(canView(parseAccess({ role: 'staff' }), 'cskh-teams'), false);
  assert.ok(scopeApi(parseAccess({ role: 'staff' }), 'GET', u('/api/teams?team=cskh')).blocked);
});

void test('Team của tôi: Mentor đã gán team có tick nhận bảng Mentor (không qua bộ nhớ đệm); không tick thì không', () => {
  const sale = (views: string[]): Access => ({ role: 'mentor', views, posIds: null, team: 'all', teamScope: { ids: [TA], dept: 'sale' } });
  assert.ok(scopeApi(sale([]), 'GET', u('/api/reports/customers?mentorView=1')).blocked);
  const ok = scopeApi(sale(['mentor']), 'GET', u('/api/reports/customers?mentorView=1'));
  assert.equal(ok.blocked, undefined);
  assert.ok(ok.url.searchParams.get('mentorScope'));
  assert.equal(ok.url.searchParams.get('wscope'), TA);
  assert.ok(scopeApi(sale(['mentor']), 'GET', u('/api/reports/customers')).blocked, 'không có mentorView thì theo cổng trang như cũ');
});

void test('Ghi KPI: Leader / Mentor (gán team hay chưa) bị chặn ở máy chủ, giám đốc và chủ hệ thống như cũ', () => {
  for (const a of [mentorA(), leadA(), parseAccess({ role: 'mentor' }), parseAccess({ role: 'lead' })]) {
    for (const path of ['/api/targets', '/api/kpi2', '/api/staff-settings']) assert.ok(scopeApi(a, 'PUT', u(path)).blocked, `${a.role} ${path}`);
    assert.equal(canWriteTarget(a, ['c1'], 'employee', 'c1'), false);
  }
  assert.equal(scopeApi(parseAccess({ role: 'director' }), 'PUT', u('/api/targets')).blocked, undefined);
  assert.equal(canWriteTarget(parseAccess({ role: 'director' }), ['c1'], 'employee', 'c1'), true);
  assert.equal(canWriteTarget(parseAccess({ role: 'owner' }), null, 'team', TA), true);
});

const setup = () => {
  const { raw } = emptyDb();
  const pos = POS[0].id, now = new Date().toISOString();
  const people = [['c1', 'An CSKH'], ['c2', 'Bình CSKH'], ['c3', 'Chi CSKH'], ['c4', 'Dũng CSKH'], ['c5', 'Giang CSKH'], ['c6', 'Hà CSKH']];
  for (const [id, name] of people) raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,department,fetched_at) VALUES (?,?,?,?,?,?)').run(`${pos}:${id}`, pos, id, name, 'CSKH', now);
  for (const [id] of people) raw.prepare("INSERT INTO targets (id,month,scope,ref_id,revenue,closed_orders,working_days,updated_at) VALUES (?,'2026-12','employee',?,1000,0,NULL,?)").run(`e:${id}`, id, now);
  raw.prepare("INSERT INTO targets (id,month,scope,ref_id,revenue,closed_orders,working_days,updated_at) VALUES ('t:a','2026-12','team',?,4000,0,NULL,?),('t:b','2026-12','team',?,2000,0,NULL,?)").run(TA, now, TB, now);
  return { raw, now };
};
const saveTeams = (raw: ReturnType<typeof setup>['raw'], mentorId: string, leadId: string) => raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,?)").run(JSON.stringify([
  { id: TA, name: 'Team A', dept: 'cskh', office: null, memberIds: ['c1', 'c2', 'c3', 'c4'], mentorUserId: mentorId, leaderUserId: null },
  { id: TB, name: 'Team B', dept: 'cskh', office: null, memberIds: ['c5', 'c6'], mentorUserId: null, leaderUserId: leadId },
]), new Date().toISOString());

void test('Trang KPI: Mentor team A thấy đúng 4 người team mình và KPI team mình, không sửa được; Leader team B không đọc / ghi người team A', async () => {
  const { raw } = setup();
  const leadB = await loginAs(raw, 'lead');
  const mentor = await loginAs(raw, 'mentor');
  saveTeams(raw, mentor, leadB);
  const scope = scopeApi(mentorA(), 'GET', u('/api/employees?team=cskh')).url;
  const staff = await withSegLens(scope, async () => (await getEmployees(new Request(scope))).json()) as { id: string }[];
  assert.deepEqual(staff.map((p) => p.id).sort(), ['c1', 'c2', 'c3', 'c4']);
  const body = await (await getTargets(new Request('http://x/api/targets?month=2026-12'))).json() as { items: { scope: string; refId: string }[]; seeKpiOf: string[]; editable: string[] };
  assert.deepEqual(body.seeKpiOf.sort(), ['c1', 'c2', 'c3', 'c4']);
  assert.deepEqual(body.items.filter((i) => i.scope === 'employee').map((i) => i.refId).sort(), ['c1', 'c2', 'c3', 'c4']);
  assert.deepEqual(body.items.filter((i) => i.scope === 'team').map((i) => i.refId), [TA]);
  assert.deepEqual(body.editable, []);
  const teams = await (await getTeams(new Request('http://x/api/teams?team=cskh'))).json() as { teams: { id: string }[] };
  assert.deepEqual(teams.teams.map((t) => t.id), [TA]);
  const put = (items: unknown[], only: string[]) => new Request('http://x/api/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: '2026-12', items, only }) });
  assert.equal((await putTargets(put([{ scope: 'employee', refId: 'c1', revenue: 9, closedOrders: 0 }], ['employee:c1']))).status, 403);
  assert.equal((await putKpi2(new Request('http://x/api/kpi2', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: '2026-12', items: [{ key: 'employee:c1', value: { closed: 1 } }] }) }))).status, 403);

  // Leader team B: không thấy KPI người team A, ghi người team A hay team B đều bị chặn.
  raw.prepare('UPDATE sessions SET expires_at=? WHERE user_id=?').run(new Date(0).toISOString(), mentor);
  await loginAs(raw, 'lead').then((id) => raw.prepare("UPDATE app_settings SET value=replace(value, ?, ?) WHERE key='web_teams_v1'").run(leadB, id));
  const b = await (await getTargets(new Request('http://x/api/targets?month=2026-12'))).json() as { items: { scope: string; refId: string }[]; editable: string[] };
  assert.deepEqual(b.items.filter((i) => i.scope === 'employee').map((i) => i.refId).sort(), ['c5', 'c6']);
  assert.deepEqual(b.editable, []);
  for (const id of ['c1', 'c5']) assert.equal((await putTargets(put([{ scope: 'employee', refId: id, revenue: 9, closedOrders: 0 }], [`employee:${id}`]))).status, 403);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM targets WHERE revenue=9").get()?.n, 0);

  // Nhân viên: không vào được trang KPI, không ghi.
  await loginAs(raw, 'staff');
  assert.equal((await putTargets(put([{ scope: 'employee', refId: 'c1', revenue: 9, closedOrders: 0 }], ['employee:c1']))).status, 403);
  logout(); raw.close();
});
