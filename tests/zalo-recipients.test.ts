// Ai nhận báo cáo nào (anh Vũ 04/12/2026: "chọn người nào nhận được báo cáo nào nhé"). Người nhận giả, số giả, hàm gửi giả ghi vào mảng.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { createMeeting, createTask, saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';
import { REPORT_RECIPIENTS_KEY, defaultReceives, parseRecipients, receives, validateRecipients } from '../lib/zalo/report-recipients';
import type { BossData } from '../lib/zalo/boss-report';
import { GOI_KEY } from '../lib/zalo/goi/goi';

const at = (time: string) => Date.parse(`2026-10-27T${time}:00+07:00`);
const blank = (day: string, hour: string, morning: boolean): BossData => ({ day, until: morning ? null : `${Number(hour.slice(0, 2))}h`, title: 't', range: 'r', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });

/** Một sếp, hai leader hai team ảo; đã nối Zalo (chat_id = id). */
async function fixture() {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const boss = await saveContact(db, { name: 'Sếp demo', kind: 'boss' });
  const a = await saveContact(db, { name: 'Leader demo A', kind: 'leader', team_id: 'team-a', team_name: 'Team A', dept: 'sale' });
  const b = await saveContact(db, { name: 'Leader demo B', kind: 'leader', team_id: 'team-b', team_name: 'Team B', dept: 'sale' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  // Ca này soi từng ảnh rời: tắt ghép ảnh (ghép kiểm ở tests/zalo-gop.test.ts).
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_gop_v1','{\"on\":false}','2026-10-27T00:00:00Z')").run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-10-27T00:00:00Z')").run();
  const messages: { chat: string; text: string }[] = [], photos: { chat: string; caption: string }[] = [];
  const send = async (chat: string, text: string) => { messages.push({ chat, text }); };
  const sendPhoto = async (chat: string, _url: string, caption: string) => { photos.push({ chat, caption }); return true; };
  const snapshot = async () => ({ total: 100, orders: 1, people: {} });
  const morningData = async (leader: Contact, today: string) => ({ team: leader.team_name, dept: 'sale' as const, today, days: [{ day: '2026-10-26', net: 90, orders: 9, created: 20, createdClosed: 8 }], monthNet: 900, goal: null, workingDays: null, people: [] });
  const bossData = async (day: string, hour: string, morning: boolean) => blank(day, hour, morning);
  const { maybeZaloTick, sendBossReportNow } = await import('../lib/zalo/zalo-tick');
  const tick = (time: string) => maybeZaloTick(at(time), { db, send, sendPhoto, snapshot, morningData, bossData });
  const to = (c: Contact) => [...photos.filter((p) => p.chat === c.id).map((p) => p.caption), ...messages.filter((m) => m.chat === c.id).map((m) => m.text)];
  const clear = () => { photos.length = 0; messages.length = 0; };
  return { raw, db, boss, a, b, tick, to, clear, photos, messages, send, sendPhoto, bossData, sendBossReportNow };
}

void test('mặc định như trước: leader nhận sáng / ca, sếp nhận ảnh sếp, ai cũng nhận nhắc việc và nhắc họp', () => {
  const boss = { id: 's', kind: 'boss' as const }, leader = { id: 'l', kind: 'leader' as const }, staff = { id: 'n', kind: 'staff' as const };
  assert.deepEqual(['morning', 'slots', 'bossTimes', 'bossYesterday', 'overdue', 'meeting'].map((k) => defaultReceives(leader, k as never)), [true, true, false, false, true, true]);
  assert.deepEqual(['morning', 'slots', 'bossTimes', 'bossYesterday', 'overdue', 'meeting'].map((k) => defaultReceives(boss, k as never)), [false, false, true, true, true, true]);
  assert.equal(defaultReceives(boss, 'morning', true), true, 'sếp vai trò Giám đốc nhận bản từng team như cũ');
  assert.equal(defaultReceives(staff, 'slots'), false);
  assert.equal(receives({ l: { slots: false } }, leader, 'slots'), false);
  assert.equal(receives({ l: { slots: false } }, leader, 'morning'), true, 'ô khác giữ mặc định');
  assert.equal(receives({ l: { bossTimes: true } }, leader, 'bossTimes'), true);
  assert.deepEqual(parseRecipients('{"l":{"slots":false,"la":true,"morning":"x"},"m":[]}'), { l: { slots: false } }, 'bỏ phần lạ');
  assert.deepEqual(parseRecipients('hỏng'), {});
  assert.deepEqual(validateRecipients({ l: { slots: false, meeting: true } }, new Set(['l'])), { l: { slots: false, meeting: true } });
  assert.throws(() => validateRecipients({ x: { slots: false } }, new Set(['l'])), /danh bạ/);
  assert.throws(() => validateRecipients({ l: { slots: 'không' } }, new Set(['l'])), /không hợp lệ/);
  assert.throws(() => validateRecipients({ l: { la: true } }, new Set(['l'])), /không hợp lệ/);
  assert.throws(() => validateRecipients([], new Set(['l'])), /không hợp lệ/);
});

void test('bỏ tick: người đó không nhận đúng loại đó; tick thêm: leader nhận ảnh sếp', async () => {
  const f = await fixture();
  await writeZaloSetting(f.db, REPORT_RECIPIENTS_KEY, { [f.boss.id]: { bossTimes: false }, [f.a.id]: { slots: false, bossTimes: true }, [f.b.id]: { morning: false } });
  await f.tick('08:00');
  assert.equal(f.to(f.boss).length, 0, 'sếp bỏ "Ảnh sếp theo giờ": 8h không nhận');
  assert.ok(f.to(f.a).some((t) => /Doanh số hôm qua/.test(t)), 'leader A nhận báo cáo sáng');
  assert.ok(f.to(f.a).some((t) => /Chi tiết & cảnh báo/.test(t)), 'leader A được tick ảnh sếp: nhận ảnh 8h');
  assert.ok(!f.to(f.b).some((t) => /Doanh số hôm qua/.test(t)), 'leader B bỏ báo cáo sáng');
  f.clear();
  await f.tick('09:30');
  assert.equal(f.to(f.boss).length, 2, 'ảnh hôm qua vẫn giữ mặc định cho sếp');
  assert.equal(f.to(f.a).length, 0, 'leader A chỉ được tick ảnh theo giờ, không tick ảnh hôm qua');
  f.clear();
  await f.tick('12:00');
  assert.ok(!f.to(f.a).some((t) => /Báo cáo 12h/.test(t)), 'leader A bỏ báo cáo ca');
  assert.ok(f.to(f.b).some((t) => /Báo cáo 12h/.test(t)), 'leader B vẫn nhận ca');
  // Leader A không nhận ca nhưng số team A vẫn được chụp: ca 17h của leader B không đổi, và bật lại thì A nhận bình thường.
  // Gói báo cáo từng người (09/12/2026): bảng cũ chỉ dùng để chép gói lần đầu. Sửa bảng sau đó không đổi gì; xoá gói thì lượt sau chép lại.
  await writeZaloSetting(f.db, REPORT_RECIPIENTS_KEY, {});
  f.clear();
  await f.tick('15:00');
  assert.equal(f.to(f.boss).length, 0, 'bảng cũ đổi nhưng gói giữ nguyên');
  f.raw.prepare(`DELETE FROM app_settings WHERE key='${GOI_KEY}'`).run();
  await f.tick('17:00');
  assert.ok(f.to(f.a).some((t) => /Báo cáo 17h/.test(t)));
  assert.equal(f.to(f.boss).length, 2, 'xoá khoá: sếp nhận lại ảnh sếp');
});

void test('nhắc việc quá hạn và nhắc họp theo từng người; tắt nhắc họp vẫn đánh dấu đã nhắc', async () => {
  const f = await fixture();
  await createTask(f.db, f.boss, { title: 'Việc thử', assigneeId: f.a.id, dueDate: '2026-10-26' }, at('07:00'));
  await createTask(f.db, f.boss, { title: 'Việc thử 2', assigneeId: f.b.id, dueDate: '2026-10-26' }, at('07:00'));
  await writeZaloSetting(f.db, REPORT_RECIPIENTS_KEY, { [f.a.id]: { overdue: false, meeting: false }, [f.boss.id]: { overdue: false } });
  await f.tick('08:00');
  assert.ok(!f.messages.some((m) => m.chat === f.a.id && /Việc số/.test(m.text)), 'leader A tắt nhắc việc');
  assert.ok(f.messages.some((m) => m.chat === f.b.id && /Việc số/.test(m.text)), 'leader B vẫn nhận');
  assert.ok(!f.messages.some((m) => m.chat === f.boss.id && /quá hạn/.test(m.text)), 'sếp tắt nhắc việc');
  await createMeeting(f.db, f.boss, { title: 'Họp thử', place: '', startAt: new Date(at('10:00')).toISOString(), note: '', inviteeIds: [f.a.id, f.b.id] }, at('07:00'));
  f.clear();
  await f.tick('09:01');
  assert.deepEqual(f.messages.filter((m) => /Nhắc họp/.test(m.text)).map((m) => m.chat), [f.b.id]);
  const left = f.raw.prepare('SELECT COUNT(*) AS n FROM zalo_meeting_invites WHERE reminded_at IS NULL').get() as { n: number };
  assert.equal(left.n, 0, 'người tắt nhắc họp cũng được đánh dấu, lượt sau không đọc lại');
});

void test('sếp vai trò Giám đốc: mặc định nhận báo cáo ca từng team; bỏ tick thì không; sếp thường được tick thì nhận', async () => {
  const f = await fixture();
  const uid = await loginAs(f.raw, 'director'); logout();
  f.raw.prepare('UPDATE zalo_contacts SET user_id=? WHERE id=?').run(uid, f.boss.id);
  const other = await saveContact(f.db, { name: 'Sếp demo 2', kind: 'boss' });
  f.raw.prepare('UPDATE zalo_contacts SET chat_id=id WHERE id=?').run(other.id);
  await f.tick('08:00'); f.clear();
  await f.tick('12:00');
  const teamCopies = (c: Contact) => f.to(c).filter((t) => t.startsWith('📊 Team')).length;
  assert.equal(teamCopies(f.boss), 2, 'Giám đốc nhận bản từng team (2 team)');
  assert.equal(teamCopies(other), 0, 'sếp thường không nhận như cũ');
  await writeZaloSetting(f.db, REPORT_RECIPIENTS_KEY, { [f.boss.id]: { slots: false }, [other.id]: { slots: true } });
  f.raw.prepare(`DELETE FROM app_settings WHERE key='${GOI_KEY}'`).run(); // chép lại gói từ bảng mới
  await writeZaloSetting(f.db, 'zalo_tick_v1', { morningTest: 'anh-1' }); f.raw.prepare("DELETE FROM app_settings WHERE key='bao_cao_moc_v1'").run();
  await f.tick('08:00'); f.clear();
  await f.tick('12:00');
  assert.equal(teamCopies(f.boss), 0);
  assert.equal(teamCopies(other), 2);
});

void test('gửi ngay báo cáo sếp theo bảng; gửi thử "to" vẫn chỉ gửi đúng người', async () => {
  const f = await fixture();
  await writeZaloSetting(f.db, REPORT_RECIPIENTS_KEY, { [f.boss.id]: { bossTimes: false }, [f.a.id]: { bossTimes: true } });
  const out = await f.sendBossReportNow(f.db, '2026-10-27', '12', { sendPhoto: f.sendPhoto, send: f.send, bossData: f.bossData });
  assert.deepEqual([...new Set(f.photos.map((p) => p.chat))], [f.a.id]);
  assert.equal(out.length, 2);
  f.clear();
  await f.sendBossReportNow(f.db, '2026-10-27', '09:30', { sendPhoto: f.sendPhoto, send: f.send, bossData: f.bossData });
  assert.deepEqual([...new Set(f.photos.map((p) => p.chat))], [f.boss.id], 'ảnh hôm qua theo ô "Ảnh hôm qua"');
  f.clear();
  await f.sendBossReportNow(f.db, '2026-10-27', '12', { sendPhoto: f.sendPhoto, send: f.send, bossData: f.bossData, to: f.boss.id });
  assert.deepEqual([...new Set(f.photos.map((p) => p.chat))], [f.boss.id], 'gửi thử bỏ qua bảng');
});

void test('API người nhận: xem được danh sách sếp + leader đã nối Zalo; chỉ chủ hệ thống lưu; id lạ bị từ chối', async () => {
  const f = await fixture();
  const staff = await saveContact(f.db, { name: 'Nhân viên demo', kind: 'staff', leader_id: f.a.id });
  const off = await saveContact(f.db, { name: 'Leader chưa nối', kind: 'leader', team_id: 'team-c', team_name: 'Team C', dept: 'sale' });
  const { GET, PUT } = await import('../app/api/giao-viec/nguoi-nhan/route');
  const url = 'https://web.test/api/giao-viec/nguoi-nhan';
  const put = (body: unknown) => PUT(new Request(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  try {
    await loginAs(f.raw, 'owner');
    const first = await (await GET(new Request(url))).json() as { people: { id: string; kind: string }[]; recipients: object; owner: boolean };
    const ids = first.people.map((p) => p.id);
    assert.ok(ids.includes(f.boss.id) && ids.includes(f.a.id) && ids.includes(f.b.id));
    assert.ok(!ids.includes(staff.id), 'không có nhân viên'); assert.ok(!ids.includes(off.id), 'không có người chưa nối Zalo');
    assert.deepEqual(first.recipients, {}); assert.equal(first.owner, true);
    assert.equal((await put({ recipients: { [f.a.id]: { slots: false } } })).status, 200);
    assert.deepEqual((await (await GET(new Request(url))).json() as { recipients: object }).recipients, { [f.a.id]: { slots: false } });
    assert.equal((await put({ recipients: { 'khong-co': { slots: false } } })).status, 400);
    assert.equal((await put({ recipients: { [f.a.id]: { slots: 1 } } })).status, 400);
    assert.equal((await put({})).status, 400);
    logout();
    const dir = await loginAs(f.raw, 'director');
    await writeZaloSetting(f.db, 'zalo_bosses_v1', [dir]);
    const view = await GET(new Request(url));
    assert.equal(view.status, 200); assert.equal((await view.json() as { owner: boolean }).owner, false);
    assert.equal((await put({ recipients: {} })).status, 403, 'người được giao việc không phải chủ: chỉ xem');
    logout(); await loginAs(f.raw, 'staff');
    assert.equal((await GET(new Request(url))).status, 403);
  } finally { logout(); }
});
