// Kho tin của máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C2 + C6 + C7 + C9). Tên đều là tên ảo.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ChatError, Kho, MAX_TEXT, RULES_VERSION, newId } from '../chat/lib/kho';

function setup() {
  let now = Date.parse('2026-12-12T03:00:00Z');
  const kho = new Kho(new DatabaseSync(':memory:'), () => now);
  kho.syncPeople([
    { uid: 'u1', name: 'Người Một', title: 'Sale', team: 'A' }, { uid: 'u2', name: 'Người Hai', title: 'Sale', team: 'A' },
    { uid: 'u3', name: 'Người Ba', title: 'CSKH', team: 'B' }, { uid: 'u4', name: 'Người Bốn', title: 'CSKH', team: 'B' },
  ]);
  return { kho, tick: (ms: number) => { now += ms; } };
}
const status = (fn: () => unknown) => { try { fn(); } catch (e) { if (e instanceof ChatError) return e.status; throw e; } return 0; };

void test('mã tin sắp theo thời gian, cùng mili giây vẫn tăng', () => {
  const a = newId('m', 1000), b = newId('m', 1000), c = newId('m', 999);
  assert.ok(a < b && b < c);
});

void test('chat 1-1 không trùng, gửi trùng clientId không nhân đôi, đã xem / chưa xem', () => {
  const { kho, tick } = setup();
  const r = kho.openDirect('u1', 'u2');
  assert.equal(kho.openDirect('u2', 'u1'), r);
  assert.equal(kho.room(r, 'u1').name, 'Người Hai');
  const first = kho.postMessage(r, 'u1', { clientId: 'k1', text: ' chào ' });
  assert.equal(first.created, true);
  assert.equal(first.message.text, 'chào');
  const again = kho.postMessage(r, 'u1', { clientId: 'k1', text: 'chào' });
  assert.equal(again.created, false);
  assert.equal(again.message.id, first.message.id);
  tick(5);
  const m2 = kho.postMessage(r, 'u1', { clientId: 'k2', text: 'có đó không', replyTo: first.message.id }).message;
  assert.equal(m2.replyTo?.text, 'chào');
  assert.equal(kho.unread(r, 'u2'), 2);
  assert.equal(kho.unreadTotal('u2'), 2);
  assert.equal(kho.unread(r, 'u1'), 0);
  assert.equal(kho.markRead(r, 'u2', first.message.id), true);
  assert.equal(kho.markRead(r, 'u2', first.message.id), false);
  assert.equal(kho.unread(r, 'u2'), 1);
  assert.equal(kho.room(r, 'u1').readUpTo.u2, first.message.id);
  const page = kho.listMessages(r, 'u2', {});
  assert.deepEqual(page.messages.map((m) => m.id), [first.message.id, m2.id]);
  assert.deepEqual(kho.listMessages(r, 'u2', { after: first.message.id }).messages.map((m) => m.id), [m2.id]);
  assert.equal(status(() => kho.listMessages(r, 'u3', {})), 404);
  assert.equal(status(() => kho.postMessage(r, 'u1', { clientId: 'k3', text: 'x'.repeat(MAX_TEXT + 1) })), 413);
  assert.equal(status(() => kho.postMessage(r, 'u1', { clientId: 'k4' })), 400);
  assert.equal(kho.rooms('u2').rooms[0].lastMessage?.id, m2.id);
});

void test('nhóm: trưởng nhóm đổi tên, thêm bớt, chuyển trưởng nhóm; thành viên không làm được', () => {
  const { kho } = setup();
  assert.equal(status(() => kho.createGroup('u1', 'Nhỏ', ['u2'])), 400);
  const g = kho.createGroup('u1', 'Nhóm thử', ['u2', 'u3']);
  assert.equal(kho.room(g, 'u2').members[0].role, 'truong');
  assert.equal(status(() => kho.updateRoom(g, 'u2', { name: 'Đổi' })), 403);
  kho.updateRoom(g, 'u1', { name: 'Nhóm mới' });
  assert.equal(kho.room(g, 'u3').name, 'Nhóm mới');
  assert.equal(status(() => kho.addMembers(g, 'u2', ['u4'])), 403);
  kho.addMembers(g, 'u1', ['u4']);
  kho.removeMember(g, 'u1', 'u4');
  assert.equal(status(() => kho.room(g, 'u4')), 404);
  kho.transferLeader(g, 'u1', 'u2');
  assert.equal(kho.room(g, 'u1').members.find((m) => m.uid === 'u2')?.role, 'truong');
  kho.removeMember(g, 'u2', 'u2');
  assert.ok(kho.room(g, 'u1').members.some((m) => m.role === 'truong'));
  kho.updateRoom(g, 'u3', { muted: true, pinned: true });
  assert.equal(kho.room(g, 'u3').muted, true);
  assert.equal(kho.room(g, 'u1').muted, false);
});

void test('chặn, chữ không lọc, khoá chat', () => {
  const { kho } = setup();
  const r = kho.openDirect('u1', 'u2');
  kho.block('u2', 'u1', true);
  assert.deepEqual(kho.blocked('u2'), ['u1']);
  assert.equal(status(() => kho.postMessage(r, 'u1', { clientId: 'a', text: 'hi' })), 403);
  assert.equal(status(() => kho.postMessage(r, 'u2', { clientId: 'b', text: 'hi' })), 403);
  kho.block('u2', 'u1', false);
  // Chữ không lọc (anh 12/12/2026 22h23).
  assert.equal(kho.postMessage(r, 'u1', { clientId: 'c', text: 'nói gì cũng được' }).created, true);
  kho.lockChat('u1', 1);
  assert.equal(status(() => kho.postMessage(r, 'u1', { clientId: 'd', text: 'ok' })), 403);
});

void test('cảm xúc, thu hồi 24 giờ, ghim tối đa 3, tìm không dấu', () => {
  const { kho, tick } = setup();
  const g = kho.createGroup('u1', 'Nhóm', ['u2', 'u3']);
  const ids = ['Báo giá thức ăn gà', 'hẹn chiều', 'ok', 'chốt đơn'].map((text, i) => { tick(1); return kho.postMessage(g, 'u1', { clientId: `c${i}`, text }).message.id; });
  assert.deepEqual(kho.react(ids[0], 'u2', '👍').reactions, { '👍': ['u2'] });
  assert.deepEqual(kho.react(ids[0], 'u2', '❤️').reactions, { '❤️': ['u2'] });
  assert.deepEqual(kho.react(ids[0], 'u2', '').reactions, {});
  // 😆 và 😠: thanh cảm xúc của các bản app đã cài.
  for (const e of ['😆', '😠']) assert.deepEqual(kho.react(ids[0], 'u2', e).reactions, { [e]: ['u2'] });
  kho.react(ids[0], 'u2', '');
  assert.equal(status(() => kho.react(ids[0], 'u2', '🍕')), 400);
  assert.deepEqual(kho.search('u3', 'thuc an').map((m) => m.id), [ids[0]]);
  assert.deepEqual(kho.search('u3', 'cho').map((m) => m.id), [ids[3]]);
  assert.equal(kho.search('u4', 'thuc').length, 0);
  for (const id of ids.slice(0, 3)) kho.pin(id, 'u2', true);
  assert.equal(status(() => kho.pin(ids[3], 'u2', true)), 409);
  assert.equal(kho.room(g, 'u1').pinnedMessages.length, 3);
  assert.equal(status(() => kho.recall(ids[0], 'u2')), 403);
  const rec = kho.recall(ids[0], 'u1');
  assert.equal(rec.recalled, true);
  assert.equal(rec.text, undefined);
  assert.equal(kho.search('u3', 'thuc').length, 0);
  assert.equal(kho.room(g, 'u1').pinnedMessages.length, 2);
  tick(25 * 3600_000);
  assert.equal(status(() => kho.recall(ids[1], 'u1')), 403);
});

void test('chuyển tiếp tệp người khác gửi: xem được thì gửi tiếp được, người nhận tải được; không xem được, đã thu hồi, chờ kiểm, bị chặn thì không', () => {
  const { kho } = setup();
  const tep = (id: string, owner: string, mime: string, sha: string, scan: 'ok' | 'nghi' | 'xau' = 'ok') => { kho.addFile({ id, owner, kind: mime.startsWith('image/') ? 'anh' : 'tep', name: `${id}.bin`, mime, size: 10, path: `/tep/${id}`, thumbPath: null }); kho.setScan(id, sha, scan, null); };
  const r12 = kho.openDirect('u1', 'u2'), r23 = kho.openDirect('u2', 'u3');
  let n = 0;
  const gui = (room: string, uid: string, fileId: string) => kho.postMessage(room, uid, { clientId: `t${++n}`, fileId }).message;
  tep('f-bang', 'u1', 'application/pdf', 'a1'); tep('f-anh', 'u1', 'image/jpeg', 'a2'); tep('f-cho', 'u1', 'image/jpeg', 'a3', 'nghi'); tep('f-xau', 'u1', 'image/jpeg', 'a4', 'xau');
  // Chưa ai gửi tệp này cho u2: biết mã tệp cũng không gửi được.
  assert.equal(status(() => gui(r23, 'u2', 'f-bang')), 400);
  gui(r12, 'u1', 'f-bang'); const anh = gui(r12, 'u1', 'f-anh');
  assert.equal(kho.fileFor('f-anh', 'u3'), null);
  const chuyen = gui(r23, 'u2', 'f-anh');
  assert.deepEqual([chuyen.from.uid, chuyen.file?.fileId, chuyen.moderation], ['u2', 'f-anh', undefined]);
  assert.equal(gui(r23, 'u2', 'f-bang').file?.name, 'f-bang.bin');
  assert.equal((kho.fileFor('f-anh', 'u3') as { id: string }).id, 'f-anh', 'người nhận tin chuyển tiếp tải được');
  assert.equal(kho.fileFor('f-anh', 'u4'), null, 'người ngoài phòng vẫn không');
  // Người thứ ba chuyển tiếp nữa cũng được.
  assert.equal(gui(kho.openDirect('u3', 'u4'), 'u3', 'f-anh').file?.fileId, 'f-anh');
  // Ảnh đang chờ kiểm và ảnh bị chặn.
  assert.equal(gui(r12, 'u1', 'f-cho').moderation, 'cho-kiem'); assert.equal(status(() => gui(r23, 'u2', 'f-cho')), 400);
  assert.equal(gui(r12, 'u1', 'f-xau').moderation, 'chan'); assert.equal(status(() => gui(r23, 'u2', 'f-xau')), 400);
  // Người gửi gốc thu hồi, và không còn tin nào khác: hết chuyển tiếp được.
  tep('f-thu', 'u1', 'application/pdf', 'a5'); const thu = gui(r12, 'u1', 'f-thu'); kho.recall(thu.id, 'u1'); assert.equal(status(() => gui(r23, 'u2', 'f-thu')), 400);
  // Thu hồi ảnh gốc không làm mất tin đã chuyển tiếp.
  kho.recall(anh.id, 'u1'); assert.equal((kho.fileFor('f-anh', 'u3') as { id: string }).id, 'f-anh');
  // Khoá gửi ảnh thì chuyển tiếp ảnh cũng bị khoá, tệp thường thì không.
  for (let i = 0; i < 3; i++) kho.strike('u2');
  assert.equal(status(() => gui(r23, 'u2', 'f-anh')), 403); assert.equal(gui(r23, 'u2', 'f-bang').file?.fileId, 'f-bang');
});

void test('nhóm theo team: tự tạo, đổi thành viên + trưởng nhóm, không tự rời', () => {
  const { kho } = setup();
  let changed = kho.syncTeams([{ key: 'wt_a', name: 'Team A', uids: ['u1', 'u2'], leaderUids: ['u1'] }]);
  assert.equal(changed.length, 1);
  const id = changed[0].roomId;
  const room = kho.room(id, 'u2');
  assert.equal(room.kind, 'team');
  assert.equal(room.members.find((m) => m.uid === 'u1')?.role, 'truong');
  assert.equal(kho.syncTeams([{ key: 'wt_a', name: 'Team A', uids: ['u1', 'u2'], leaderUids: ['u1'] }]).length, 0);
  changed = kho.syncTeams([{ key: 'wt_a', name: 'Team A1', uids: ['u1', 'u3'], leaderUids: ['u3'] }]);
  assert.deepEqual(changed[0].removed, ['u2']);
  assert.equal(kho.room(id, 'u1').name, 'Team A1');
  assert.equal(kho.room(id, 'u1').members[0].uid, 'u3');
  assert.equal(status(() => kho.removeMember(id, 'u1', 'u1')), 403);
  assert.equal(status(() => kho.room(id, 'u2')), 404);
});

void test('tài khoản dùng thử chỉ thấy không gian thử, không nhắn được người thật', () => {
  const { kho } = setup();
  kho.touchPerson('d1', 'Người duyệt', true);
  assert.ok(kho.directory('d1').every((p) => p.uid.startsWith('thu:')));
  assert.ok(kho.directory('u1').every((p) => !p.uid.startsWith('thu:')));
  assert.equal(status(() => kho.openDirect('d1', 'u1')), 400);
  assert.equal(status(() => kho.openDirect('u1', 'thu:1')), 400);
  const rooms = kho.rooms('d1').rooms;
  assert.equal(rooms[0].name, 'Team thử');
  assert.ok(rooms[0].lastMessage?.text);
  kho.touchPerson('d1', 'Người duyệt', true);
  assert.equal(kho.rooms('d1').rooms.length, 1);
});

void test('nội quy, báo cáo kèm 5 tin trước/sau, chủ hệ thống xoá tin + khoá chat; xoá tài khoản', () => {
  const { kho, tick } = setup();
  assert.equal(kho.rulesAccepted('u1'), false);
  assert.equal(status(() => kho.acceptRules('u1', 'cu')), 409);
  kho.acceptRules('u1', RULES_VERSION);
  assert.equal(kho.rulesAccepted('u1'), true);
  const r = kho.openDirect('u1', 'u2');
  const ids = Array.from({ length: 8 }, (_, i) => { tick(1); return kho.postMessage(r, i % 2 ? 'u2' : 'u1', { clientId: `x${i}`, text: `tin ${i}` }).message.id; });
  assert.equal(status(() => kho.report(ids[0], 'u1', 'xấu')), 400);
  kho.report(ids[6], 'u2', 'Nội dung xấu');
  const [rep] = kho.reports();
  const snap = rep.snapshot as { target: { text: string }; before: unknown[]; after: unknown[] };
  assert.equal(snap.target.text, 'tin 6');
  assert.equal(snap.before.length, 5);
  assert.equal(snap.after.length, 1);
  const out = kho.handleReport(rep.id, 'khoa', 'owner', 3);
  assert.ok(out.lockedUntil);
  assert.equal(kho.reports().length, 0);
  assert.ok(!kho.listMessages(r, 'u2', {}).messages.some((m) => m.id === ids[6]));
  kho.addDevice('u1', 'ab'.repeat(32), 'sandbox', 'vn.megatech.tonghoppos.test');
  assert.equal(kho.devices('u1')[0].topic, 'vn.megatech.tonghoppos.test');
  kho.deletePerson('u1');
  assert.equal(kho.devices('u1').length, 0);
  assert.equal(kho.room(r, 'u2').members.length, 1);
  assert.equal(kho.listMessages(r, 'u2', {}).messages[0].from.name, 'Tài khoản đã xoá');
});

void test('kiểm duyệt ảnh: sạch qua, không chắc chờ kiểm (người khác bị 423), xấu chặn + băm, 3 lần/ngày khoá gửi ảnh', () => {
  const { kho, tick } = setup();
  const g = kho.createGroup('u1', 'Nhóm', ['u2', 'u3']);
  const img = (id: string, verdict: 'ok' | 'xau' | 'nghi' | null, sha = id) => {
    kho.addFile({ id, owner: 'u1', kind: 'anh', name: `${id}.jpg`, mime: 'image/jpeg', size: 10, path: `/x/${id}`, thumbPath: null });
    if (verdict) kho.setScan(id, sha, verdict, { khieu_dam: 0 });
    tick(1);
    return kho.postMessage(g, 'u1', { clientId: `c-${id}`, fileId: id }).message;
  };
  assert.equal(img('f_ok', 'ok').moderation, undefined);
  const pend = img('f_nghi', 'nghi');
  assert.equal(pend.moderation, 'cho-kiem');
  assert.equal(kho.fileFor('f_nghi', 'u2'), 'cho-kiem');
  assert.equal(img('f_chua', null).moderation, 'cho-kiem'); // máy quét tắt: không cho lọt
  const bad = img('f_xau', 'xau', 'bam-xau');
  assert.equal(bad.moderation, 'chan');
  assert.ok(kho.hashBlocked('bam-xau'));
  assert.ok(!kho.listMessages(g, 'u2', {}).messages.some((m) => m.id === bad.id));
  assert.ok(kho.listMessages(g, 'u1', {}).messages.some((m) => m.id === bad.id));
  assert.notEqual(kho.room(g, 'u2').lastMessage?.id, bad.id);
  assert.equal(kho.fileFor('f_xau', 'u2'), null);
  assert.equal(status(() => kho.react(bad.id, 'u2', '👍')), 404);
  assert.equal(kho.pendingImages().length, 2);
  kho.decideImage(pend.id, 'cho-qua');
  assert.equal(kho.message(pend.id, 'u2')?.moderation, undefined);
  assert.notEqual(kho.fileFor('f_nghi', 'u2'), 'cho-kiem');
  const second = kho.pendingImages()[0].msgId;
  const out = kho.decideImage(second, 'chan'); // lần chặn thứ 2 trong ngày
  assert.equal(out.locked, false);
  assert.equal(kho.message(second, 'u2')?.file, undefined);
  assert.equal(kho.strike('u1'), true); // lần 3 → khoá
  assert.equal(status(() => img('f_sau', 'ok')), 403);
  assert.deepEqual(kho.imageLockedPeople().map((p) => p.uid), ['u1']);
  kho.unlockImages('u1');
  assert.equal(img('f_mo', 'ok').moderation, undefined);
  tick(366 * 86400_000);
  assert.equal(kho.purgeEvidence().length, 2);
});
