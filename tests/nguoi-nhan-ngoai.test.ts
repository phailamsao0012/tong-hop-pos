// Người nhận ngoài (anh Vũ duyệt 10/12/2026): chỉ nhận báo cáo Zalo theo gói, chỉ chủ hệ thống thấy và tạo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { createPairCode, createTask, handleZaloUpdate, isNgoai, NGOAI_REPLY, saveContact, writeZaloSetting } from '../lib/zalo/zalo-work';
import { defaultReceives } from '../lib/zalo/report-recipients';
import { fromCurrent } from '../lib/zalo/goi/chep';
import { GOI_KEY, emptyGoi, type GoiStore } from '../lib/zalo/goi/goi';
import { DEFAULT_REPORT_SCHEDULE } from '../lib/zalo/report-schedule';

const now = Date.parse('2026-12-10T03:00:00Z');
const json = { 'Content-Type': 'application/json' };

void test('người nhận ngoài: lưu gọn (không team, không tài khoản), mặc định không nhận gì, không giao việc được', async () => {
  const { db } = emptyDb();
  const n = await saveContact(db, { name: 'Ngoài Ảo', kind: 'ngoai', team_name: '  Kế toán  ', team_id: 'ta', dept: 'sale', user_id: 'u1', leader_id: 'x', pos_seller_ids: '["a"]' }, now);
  assert.ok(isNgoai(n));
  assert.deepEqual([n.team_id, n.dept, n.user_id, n.leader_id, n.pos_seller_ids, n.team_name], [null, '', null, null, '[]', 'Kế toán']);
  for (const k of ['morning', 'slots', 'bossTimes', 'bossYesterday', 'overdue', 'meeting'] as const) assert.equal(defaultReceives(n, k), false, k);
  const g = fromCurrent({ contacts: [n], teams: [], recipients: {}, directorUserIds: new Set(), schedule: DEFAULT_REPORT_SCHEDULE, mktLeaderIds: new Set() })[n.id];
  assert.deepEqual(g, emptyGoi(), 'chưa có gói: không nhận gì');
  const boss = await saveContact(db, { id: 'boss', name: 'Sếp Ảo', kind: 'boss' }, now);
  await assert.rejects(createTask(db, boss, { title: 'Việc thử', assigneeId: n.id }, now), 'không giao việc cho người ngoài');
});

void test('bot: người ngoài gắn Zalo bằng mã nối (ghi nhật ký), mọi lệnh sau đó chỉ nhận "Bạn chỉ được nhận báo cáo"', async () => {
  const { raw, db } = emptyDb();
  const leader = await saveContact(db, { id: 'leader', name: 'Leader Ảo', kind: 'leader', team_id: 'ta', team_name: 'Team A', dept: 'sale' }, now);
  await saveContact(db, { id: 'staff', name: 'Nhân viên Ảo', kind: 'staff', leader_id: leader.id }, now);
  const n = await saveContact(db, { id: 'ngoai', name: 'Ngoài Ảo', kind: 'ngoai', team_name: 'Kế toán' }, now);
  const sent: string[] = [];
  const say = (text: string) => handleZaloUpdate(db, { message: { chat: { id: 'chat-ngoai' }, text } }, async (_to, t) => { sent.push(t); }, now, async () => 'KPI lộ số');
  const code = await createPairCode(db, n.id, now);
  await say(code);
  assert.match(sent.at(-1)!, /Đã nối Zalo\. Bạn chỉ được nhận báo cáo/);
  assert.equal((raw.prepare('SELECT chat_id FROM zalo_contacts WHERE id=?').get(n.id) as { chat_id: string }).chat_id, 'chat-ngoai');
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='giao-viec.ngoai.gan-zalo' AND target=?").get(n.id) as { n: number }).n, 1);
  for (const cmd of ['việc của tôi', 'nhân viên', 'giao việc: 1, thử, hạn 30/12', 'xem kpi', 'hướng dẫn', 'xong việc 1', 'đi họp 1', 'linh tinh']) {
    await say(cmd);
    assert.equal(sent.at(-1), NGOAI_REPLY, cmd);
  }
  assert.ok(!sent.some((t) => /Leader Ảo|Nhân viên Ảo|KPI lộ số/.test(t)), 'không lộ tên hay số');
  assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM zalo_tasks').get() as { n: number }).n, 0);
});

void test('API: chỉ chủ hệ thống thấy, tạo, sửa, tạm dừng người ngoài; mọi thao tác ghi nhật ký; gói bỏ nhắc việc / họp', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const { loginAs, logout } = await import('./support/session');
  const Z = await import('../app/api/giao-viec/zalo/route');
  const G = await import('../app/api/giao-viec/goi/route');
  const W = await import('../app/api/giao-viec/route');
  const url = 'https://web.test/api/giao-viec/zalo', gurl = 'https://web.test/api/giao-viec/goi';
  const call = (fn: (r: Request) => Promise<Response>, method: string, body: unknown, u = url) => fn(new Request(u, { method, headers: json, body: JSON.stringify(body) }));
  const leader = await saveContact(db, { id: 'leader', name: 'Leader Ảo', kind: 'leader', team_id: 'ta', team_name: 'Team A', dept: 'sale' }, now);
  try {
    // Giám đốc được giao việc nhưng không phải chủ hệ thống: không tạo, không thấy.
    const dir = await loginAs(raw, 'director');
    await writeZaloSetting(db, 'zalo_bosses_v1', [dir]);
    const denied = await call(Z.POST, 'POST', { kind: 'ngoai', name: 'Ngoài Ảo', team_name: 'Kế toán' });
    assert.equal(denied.status, 400);
    assert.match(((await denied.json()) as { error: string }).error, /Chỉ chủ hệ thống/);
    logout();

    await loginAs(raw, 'owner');
    const made = await (await call(Z.POST, 'POST', { kind: 'ngoai', name: 'Ngoài Ảo', team_name: 'Kế toán', team_id: 'ta' })).json() as { id: string; kind: string; team_id: string | null };
    assert.equal(made.kind, 'ngoai'); assert.equal(made.team_id, null);
    const list = await (await Z.GET(new Request(url))).json() as { contacts: { id: string }[] };
    assert.ok(list.contacts.some((c) => c.id === made.id), 'chủ hệ thống thấy');
    assert.equal((await call(Z.POST, 'POST', { action: 'pair', contactId: made.id })).status, 200);
    assert.equal((await call(Z.PATCH, 'PATCH', { id: made.id, name: 'Ngoài Ảo 2', team_name: 'Kế toán trưởng' })).status, 200);
    // Gói: nhóm Ngoài web, mặc định rỗng; lưu gói có nhắc việc / họp thì máy chủ bỏ.
    raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
    const goi = await (await G.GET(new Request(gurl))).json() as { people: { id: string; kind: string }[]; store: GoiStore };
    assert.equal(goi.people.find((p) => p.id === made.id)?.kind, 'ngoai');
    assert.deepEqual(goi.store.people[made.id] ?? emptyGoi(), emptyGoi());
    const want = { ...emptyGoi(), overdue: true, meeting: true, alerts: true, boss: { times: [DEFAULT_REPORT_SCHEDULE.boss.times[0]], days: [0, 1, 2, 3, 4, 5, 6] } };
    const saved = await (await call(G.PUT, 'PUT', { id: made.id, goi: want }, gurl)).json() as { goi: { overdue: boolean; meeting: boolean; alerts: boolean; boss: { times: string[] } } };
    assert.deepEqual([saved.goi.overdue, saved.goi.meeting, saved.goi.alerts, saved.goi.boss.times.length], [false, false, true, 1]);
    const store = JSON.parse((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(GOI_KEY) as { value: string }).value) as GoiStore;
    assert.equal(store.people[made.id].overdue, false);
    assert.ok(store.people[leader.id], 'gói người khác giữ nguyên');
    assert.equal((await call(Z.PATCH, 'PATCH', { id: made.id, active: 0 })).status, 200);
    const actions = (raw.prepare("SELECT action FROM audit_log WHERE action LIKE 'giao-viec.ngoai.%' ORDER BY at").all() as { action: string }[]).map((r) => r.action);
    for (const a of ['giao-viec.ngoai.them', 'giao-viec.ngoai.ma-noi', 'giao-viec.ngoai.sua', 'giao-viec.ngoai.tam-dung']) assert.ok(actions.includes(a), a);
    logout();

    // Giám đốc không thấy người ngoài ở Danh bạ, Gói báo cáo, Giao việc; không sửa / tạo mã nối được.
    raw.prepare('UPDATE zalo_contacts SET active=1 WHERE id=?').run(made.id);
    const dir2 = await loginAs(raw, 'director');
    await writeZaloSetting(db, 'zalo_bosses_v1', [dir, dir2]);
    const seen = await (await Z.GET(new Request(url))).json() as { contacts: { id: string }[] };
    assert.ok(!seen.contacts.some((c) => c.id === made.id));
    assert.ok(seen.contacts.some((c) => c.id === leader.id));
    const g2 = await (await G.GET(new Request(gurl))).json() as { people: { id: string }[] };
    assert.ok(!g2.people.some((p) => p.id === made.id));
    const w = await (await W.GET(new Request('https://web.test/api/giao-viec'))).json() as { contacts: { id: string }[] };
    assert.ok(!w.contacts.some((c) => c.id === made.id));
    assert.equal((await call(Z.PATCH, 'PATCH', { id: made.id, name: 'Đổi' })).status, 400);
    assert.equal((await call(Z.POST, 'POST', { action: 'pair', contactId: made.id })).status, 400);
  } finally { logout(); }
});
