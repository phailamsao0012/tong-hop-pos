// Cảnh báo chốt theo nguồn MKT (plan docs/plans/2026-12-07-chot-theo-nguon, anh Vũ 08/12/2026). Số ảo, không người thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { NO_TEAM, analyzeSources, pickSourceAlerts, sourceAlertText, sourceRows, tachSale, weakSourceText, type SourceRow } from '../lib/reports/sale-nguon';
import { mktLeaderContacts, ownerContacts } from '../lib/zalo/alert-recipients';
import { maybeZaloTick } from '../lib/zalo/zalo-tick';
import { DEFAULT_ZALO_SETTINGS, saveContact, writeZaloSetting, type Contact } from '../lib/zalo/zalo-work';

const TEAMS = [{ id: 'mA', name: 'Team MKT A', memberIds: ['ma1', 'ma2'] }, { id: 'mB', name: 'Team MKT B', memberIds: ['mb1'] }, { id: 'mC', name: 'Team MKT C', memberIds: ['mc1'] }];
const names = new Map([['s1', 'Sale Một SALE'], ['s2', 'Sale Hai SALE'], ['s3', 'Sale Ba SALE']]);
const row = (seller: string, marketer: string, base: number, closed: number): SourceRow => ({ seller_id: seller, marketer_id: marketer, base, closed });

void test('cặp Sale × team MKT bị đánh dấu khi đủ 3 điều kiện: ≥5 số, <40%, thấp hơn mức chung nguồn ≥10 điểm', () => {
  const a = analyzeSources([
    row('s1', 'ma1', 6, 1), row('s1', 'ma2', 4, 1), // s1 × A: 10 số, 2 chốt = 20%
    row('s2', 'ma1', 10, 7), // s2 × A: 70% → mức chung A = 9/20 = 45%
    row('s1', 'mb1', 4, 0), // s1 × B: chỉ 4 số → không xét
    row('s2', 'mb1', 10, 5), row('s3', 'mb1', 10, 3), // s3 × B 30%, chung B = 8/24 ≈ 33% → lệch 3 điểm, không đánh dấu
    row('s1', 'lạ', 5, 1), // Marketer không thuộc team nào
  ], TEAMS, names);
  const s1 = a.sellers.find((s) => s.sellerId === 's1')!;
  assert.deepEqual([s1.base, s1.closed], [19, 3], 'dòng tổng của Sale giữ đủ mọi nguồn');
  const A = s1.sources.find((x) => x.team === 'mA')!;
  assert.equal(A.low, true); assert.equal(Math.round(A.rate), 20); assert.equal(Math.round(A.teamRate), 45);
  assert.equal(s1.sources.find((x) => x.team === 'mB')!.low, false, 'dưới 5 số');
  assert.equal(s1.sources.find((x) => x.team === NO_TEAM)!.name, 'Không thuộc team MKT');
  const s3 = a.sellers.find((s) => s.sellerId === 's3')!;
  assert.equal(s3.sources[0].low, false, 'dưới 40% nhưng không thấp hơn mức chung nguồn 10 điểm');
  assert.equal(a.sellers.find((s) => s.sellerId === 's2')!.sources.some((x) => x.low), false);
});

void test('nguồn thấp với mọi Sale: là nguồn yếu chung, không quy cho Sale', () => {
  const a = analyzeSources([row('s1', 'mc1', 10, 1), row('s2', 'mc1', 8, 2), row('s3', 'mc1', 3, 3)], TEAMS, names);
  assert.deepEqual(a.weak.map((w) => [w.team, w.sellers.length]), [['mC', 2]], 'chỉ tính Sale đủ 5 số');
  assert.ok(a.sellers.every((s) => s.sources.every((x) => !x.low)), 'không đánh dấu cặp của nguồn yếu chung');
  assert.ok(a.sellers.find((s) => s.sellerId === 's1')!.sources[0].weak);
  // Một Sale đủ số thì chưa gọi là nguồn yếu chung.
  assert.equal(analyzeSources([row('s1', 'mc1', 10, 1), row('s2', 'mc1', 4, 0)], TEAMS, names).weak.length, 0);
});

void test('mỗi cặp / nguồn yếu chỉ báo 1 lần mỗi khung; khung mới hoặc ngày mới báo lại', () => {
  const a = analyzeSources([row('s1', 'ma1', 10, 1), row('s2', 'ma1', 10, 8), row('s1', 'mc1', 10, 1), row('s2', 'mc1', 10, 2)], TEAMS, names);
  const team = new Set(['s1', 's2']);
  let p = pickSourceAlerts(a, {}, '2026-12-08', '12:00', team);
  assert.deepEqual(p.sellers.map((s) => s.sellerId), ['s1']);
  p = pickSourceAlerts(a, p.state, '2026-12-08', '12:00', team); assert.equal(p.sellers.length, 0, 'cùng khung không báo lại');
  assert.equal(pickSourceAlerts(a, p.state, '2026-12-08', '12:00', new Set(['s9'])).sellers.length, 0, 'Sale ngoài team không báo');
  let w = pickSourceAlerts(a, p.state, '2026-12-08', '12:00');
  assert.deepEqual(w.weak.map((x) => x.team), ['mC']); assert.equal(w.sellers.length, 0);
  w = pickSourceAlerts(a, w.state, '2026-12-08', '12:00'); assert.equal(w.weak.length, 0);
  assert.equal(pickSourceAlerts(a, w.state, '2026-12-08', '17:00', team).sellers.length, 1, 'khung mới báo lại');
  assert.equal(pickSourceAlerts(a, w.state, '2026-12-09', '12:00', team).sellers.length, 1, 'ngày mới báo lại');
});

void test('tin Zalo: mỗi Sale một khối, đủ mọi nguồn, dòng thấp đánh dấu, gợi ý tắt chia số; tin nguồn yếu riêng', () => {
  const a = analyzeSources([row('s1', 'ma1', 10, 2), row('s1', 'mb1', 10, 7), row('s2', 'ma1', 10, 8), row('s2', 'mb1', 10, 6)], TEAMS, names);
  const text = sourceAlertText('Team Sale 1', '10:15', a.sellers.filter((s) => s.sources.some((x) => x.low)));
  assert.match(text, /^🔴 Tỷ lệ chốt theo nguồn MKT thấp · Team Sale 1 · hôm nay tới 10:15/);
  assert.match(text, /👤 Sale Một SALE · tổng 9\/20 số \(45%\)/);
  assert.match(text, /🔴 Team MKT A: 2\/10 \(20%\) · chung nguồn 50%/);
  assert.match(text, /• Team MKT B: 7\/10 \(70%\) · chung nguồn 65%/);
  assert.match(text, /→ Cân nhắc tạm tắt chia số nguồn Team MKT A cho bạn này\./);
  assert.doesNotMatch(text, /Sale Hai/);
  const weak = analyzeSources([row('s1', 'mc1', 10, 1), row('s2', 'mc1', 10, 2)], TEAMS, names).weak;
  assert.match(weakSourceText('10:15', weak), /^🟠 Nguồn số yếu hôm nay tới 10:15\n\nTeam MKT C: chung 3\/20 \(15%\)\n• Sale Một SALE: 1\/10 \(10%\)/);
});

/** DB ảo: 3 Sale trong team Sale "ts1", Marketer thuộc 2 team MKT (Chia team MKT lưu trên web tổng). */
async function world() {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const fill = (table: string, vals: Record<string, string | number | null>) => {
    const cols = raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string; notnull: number; dflt_value: unknown }[];
    const v = { ...Object.fromEntries(cols.filter((c) => c.notnull && c.dflt_value === null).map((c) => [c.name, 0])), ...vals };
    raw.prepare(`INSERT INTO ${table} (${Object.keys(v).join(',')}) VALUES (${Object.keys(v).map(() => '?').join(',')})`).run(...Object.values(v));
  };
  for (const [id, name] of names) fill('pos_users', { id: `pu-${id}`, pos_id: 'sieu-vo-gao', user_id: id, name, department: 'Sale' });
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,'x')").run(JSON.stringify([{ id: 'ts1', name: 'Team Sale 1', dept: 'sale', office: null, memberIds: ['s1', 's2', 's3'] }]));
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('team_source','local','x')").run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('marketing_teams_v1',?,'x')").run(JSON.stringify([{ id: 'mA', name: 'Team MKT A', memberIds: ['ma1'] }, { id: 'mB', name: 'Team MKT B', memberIds: ['mb1'] }]));
  let n = 0;
  const order = (seller: string, marketer: string, createdAt: string, status: number) => fill('raw_pos_orders', { id: `o${n++}`, pos_id: 'sieu-vo-gao', seller_id: seller, marketer_id: marketer, created_at: createdAt, status_code: status });
  // Hôm nay 08/12 (giờ VN): s1 × A 1/8 chốt, s2 × A 7/8, s1 × B 6/8. Đơn xoá (7) và đơn không Marketer không tính. Hôm qua không tính.
  for (let i = 0; i < 8; i++) { order('s1', 'ma1', `2026-12-08T0${i}:00:00.000Z`, i < 1 ? 1 : 0); order('s2', 'ma1', `2026-12-08T0${i}:10:00.000Z`, i < 7 ? 1 : 0); order('s1', 'mb1', `2026-12-08T0${i}:20:00.000Z`, i < 6 ? 2 : 0); }
  order('s1', 'ma1', '2026-12-08T02:00:00.000Z', 7); order('s1', '', '2026-12-08T02:00:00.000Z', 0); order('s1', 'ma1', '2026-12-07T05:00:00.000Z', 0);
  return { raw, db };
}

void test('sourceRows đọc đơn gốc hôm nay (một câu mọi POS), chỉ Sale có Marketer, bỏ đơn xoá', async () => {
  const { db } = await world();
  const rows = await sourceRows(db, ['sieu-vo-gao', 'mgt-apex'], '2026-12-08', '2026-12-08', null, Date.parse('2026-12-08T10:15:00+07:00'));
  const get = (s: string, m: string) => rows.find((r) => r.seller_id === s && r.marketer_id === m);
  assert.deepEqual([get('s1', 'ma1')?.base, get('s1', 'ma1')?.closed], [8, 1]);
  assert.deepEqual([get('s2', 'ma1')?.base, get('s2', 'ma1')?.closed], [8, 7]);
  assert.deepEqual([get('s1', 'mb1')?.base, get('s1', 'mb1')?.closed], [8, 6]);
  assert.equal(rows.length, 3);
});

void test('chạy thử (mặc định): cảnh báo cũ và chốt theo nguồn chỉ gửi chủ hệ thống, đầu tin [Thử]; tắt thì gửi leader Sale', async () => {
  const { raw, db } = await world();
  raw.prepare("INSERT INTO users (id,email,name,role,password_hash,disabled,created_at,updated_at) VALUES ('u-owner','owner@demo.invalid','Chủ demo','owner','x',0,'x','x')").run();
  const owner = await saveContact(db, { name: 'Chủ demo', kind: 'boss', user_id: 'u-owner' } as Partial<Contact> as never);
  // Chủ hệ thống thứ hai cũng gắn Zalo nhưng không được chọn nhận tin thử: không bao giờ nhận.
  raw.prepare("INSERT INTO users (id,email,name,role,password_hash,disabled,created_at,updated_at) VALUES ('u-owner2','owner2@demo.invalid','Chủ demo 2','owner','x',0,'x','x')").run();
  const owner2 = await saveContact(db, { name: 'Chủ demo 2', kind: 'boss', user_id: 'u-owner2' } as Partial<Contact> as never);
  const leader = await saveContact(db, { name: 'Leader Sale demo', kind: 'leader', team_id: 'ts1', team_name: 'Team Sale 1', dept: 'sale' } as never);
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','x')").run();
  const messages: { chat: string; text: string }[] = [];
  const send = async (chat: string, text: string) => { messages.push({ chat, text }); };
  // Chạy thử, chưa chọn người nhận thử: không gửi ai (anh Vũ 08/12/2026 9h53).
  await maybeZaloTick(Date.parse('2026-12-08T10:15:00+07:00'), { db, send });
  assert.equal(messages.filter((m) => /Tỷ lệ chốt/.test(m.text)).length, 0, 'chưa chọn người nhận thử thì không gửi');
  await writeZaloSetting(db, 'zalo_settings_v1', { ...DEFAULT_ZALO_SETTINGS, alertTrialUsers: ['u-owner'] });
  await writeZaloSetting(db, 'zalo_chot_nguon_v1', {});
  messages.length = 0; await maybeZaloTick(Date.parse('2026-12-08T10:15:00+07:00'), { db, send });
  const src = messages.filter((m) => /theo nguồn MKT/.test(m.text));
  assert.equal(src.length, 1); assert.equal(src[0].chat, owner.id);
  assert.match(src[0].text, /^\[Thử\] 🔴 Tỷ lệ chốt theo nguồn MKT thấp · Team Sale 1/);
  assert.match(src[0].text, /🔴 Team MKT A: 1\/8 \(13%\) · chung nguồn 50%/);
  assert.ok(!messages.some((m) => m.chat === leader.id), 'chạy thử không gửi leader');
  assert.ok(messages.every((m) => m.text.startsWith('[Thử] ')));
  assert.ok(!messages.some((m) => m.chat === owner2.id), 'chủ hệ thống không được chọn không nhận tin thử');
  // Cùng khung: không báo lại.
  messages.length = 0; await maybeZaloTick(Date.parse('2026-12-08T10:30:00+07:00'), { db, send });
  assert.equal(messages.filter((m) => /theo nguồn MKT/.test(m.text)).length, 0);
  // Tắt chạy thử, ngày mới: gửi leader Sale, không ghi [Thử].
  await writeZaloSetting(db, 'zalo_settings_v1', { ...DEFAULT_ZALO_SETTINGS, alertTrial: false });
  await writeZaloSetting(db, 'zalo_chot_nguon_v1', {});
  messages.length = 0; await maybeZaloTick(Date.parse('2026-12-08T10:45:00+07:00'), { db, send });
  const out = messages.filter((m) => /theo nguồn MKT/.test(m.text));
  assert.deepEqual(out.map((m) => m.chat), [leader.id]); assert.match(out[0].text, /^🔴/);
  // 22:15 ngoài giờ làm việc: không đọc, không gửi.
  messages.length = 0; await writeZaloSetting(db, 'zalo_chot_nguon_v1', {});
  await maybeZaloTick(Date.parse('2026-12-08T22:15:00+07:00'), { db, send });
  assert.equal(messages.filter((m) => /theo nguồn MKT/.test(m.text)).length, 0);
});

void test('người nhận: chủ hệ thống theo vai trò owner; leader MKT theo tài khoản hoặc mã POS phụ trách team', async () => {
  const { raw, db } = emptyDb();
  raw.prepare("INSERT INTO users (id,email,name,role,password_hash,disabled,created_at,updated_at) VALUES ('u1','a@demo.invalid','A','owner','x',0,'x','x'),('u2','b@demo.invalid','B','director','x',0,'x','x')").run();
  const c = (id: string, user: string | null, sellers: string[] = []): Contact => ({ id, name: id, kind: 'boss', user_id: user, team_id: null, team_name: '', dept: '', leader_id: null, pos_seller_ids: JSON.stringify(sellers), chat_id: id, active: 1 });
  assert.deepEqual((await ownerContacts(db, [c('a', 'u1'), c('b', 'u2'), c('a2', 'u1')])).map((x) => x.id), ['a', 'a2']);
  // Người nhận tin thử: chỉ tài khoản đã chọn; danh sách rỗng = không ai; chọn tài khoản không phải chủ hệ thống thì không gửi.
  raw.prepare("INSERT INTO users (id,email,name,role,password_hash,disabled,created_at,updated_at) VALUES ('u3','c@demo.invalid','C','owner','x',0,'x','x')").run();
  const all = [c('a', 'u1'), c('b', 'u2'), c('d', 'u3')];
  assert.deepEqual((await ownerContacts(db, all)).map((x) => x.id), ['a', 'd']);
  assert.deepEqual((await ownerContacts(db, all, ['u3'])).map((x) => x.id), ['d']);
  assert.deepEqual(await ownerContacts(db, all, []), []);
  assert.deepEqual(await ownerContacts(db, all, ['u2']), []);
  const leaders = mktLeaderContacts([c('x', 'u5'), c('y', null, ['p7']), c('z', 'u9')], [{ id: 'mA', name: 'A', memberIds: [], leaderUserId: 'u5' }, { id: 'mB', name: 'B', memberIds: [], mentorPosId: 'p7' }]);
  assert.deepEqual(leaders.map((l) => [l.id, l.mktTeam]), [['x', 'mA'], ['y', 'mB']]);
});

void test('tách một Sale theo ca, cửa hàng, nguồn: mỗi cách cộng lại bằng tổng, dòng thấp nhất đứng đầu', () => {
  const r = tachSale([
    { pos_id: 'p1', marketer_id: 'ma1', hour: 9, base: 10, closed: 6 }, { pos_id: 'p1', marketer_id: 'ma2', hour: 14, base: 10, closed: 1 },
    { pos_id: 'p2', marketer_id: 'mb1', hour: 23, base: 4, closed: 2 }, { pos_id: 'p2', marketer_id: null, hour: 0, base: 6, closed: 6 },
  ], TEAMS);
  assert.deepEqual([r.base, r.closed], [30, 15]); assert.equal(r.rate, 50);
  for (const ds of [r.ca, r.pos, r.nguon]) assert.deepEqual([ds.reduce((n, x) => n + x.base, 0), ds.reduce((n, x) => n + x.closed, 0)], [30, 15]);
  assert.deepEqual(r.ca.map((x) => x.ten), ['Chiều 12–17h', 'Khuya 22–24h', 'Sáng 8–12h', 'Đêm 0–8h']);
  assert.deepEqual(r.nguon.map((x) => x.ten), ['Team MKT A', 'Team MKT B', 'Không ghi Marketer']);
  assert.deepEqual(r.pos.map((x) => x.posId), ['p1', 'p2']);
});
