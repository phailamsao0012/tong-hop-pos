import assert from 'node:assert/strict';
import { test } from 'node:test';

import { env } from 'cloudflare:workers';
import { emptyDb } from './support/d1-sqlite';
import { cskhStaffByPos, type NotesByStaffData } from '../lib/pancake/customers-sync';
import { callsHistory } from '../lib/reports/calls-history';
import { callsReport } from '../lib/reports/calls-report';
import { loadScopedStaffCallsS7 } from '../lib/reports/app-s2-s3';
import { tinhDuToi, type XetDuToi } from '../lib/reports/du-toi';
import { POS } from '../lib/shared/report-model';
import { heavyQuery, isHeavyQuery } from '../lib/shared/heavy-query';
import { withSegLens } from '../lib/shared/seg-lens';

// Số ảo, tên ảo. Ngày ghim 10/11/2026.
const D = '2026-11-10', HOM_QUA = '2026-11-09';
const luc = (hms: string, day = D) => Date.parse(`${day}T${hms.length === 5 ? `${hms}:00` : hms}+07:00`);
const iso = (hms: string, day = D) => new Date(luc(hms, day)).toISOString();
const so = (from: Record<string, string>, them: Partial<NotesByStaffData> = {}): NotesByStaffData => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, pages: {}, next: {}, holders: {}, from, ...them });
const xet = (now: string, from: Record<string, string>, them: Partial<XetDuToi> & { so?: Partial<NotesByStaffData> } = {}) => {
  const { so: s, ...o } = them;
  return tinhDuToi({ now: luc(now), staff: new Map([['p', ['a', 'b', 'c']]]), state: so(from, s), closeOff: false, ...o });
};
const the = (...a: Parameters<typeof xet>) => { const t = xet(...a).the; return t && [t.chu, t.muc, t.luc]; };
const ba = (a: string, b: string, c: string) => ({ 'p:a': iso(a), 'p:b': iso(b), 'p:c': iso(c) });

void test('ban ngày: đọc lượt đầu, còn người chưa đọc, đủ mốc, có người chậm', () => {
  assert.deepEqual(the('08:10', { 'p:a': iso('07:40') }), ['Số còn thiếu · web mới lấy xong 1/3 người', 'thuong', null]);
  assert.deepEqual(the('14:00', { 'p:a': iso('13:50'), 'p:b': iso('13:35:59') }), ['Đã đếm tới 13:35, trừ 1 người web chưa lấy được', 'chu-y', iso('13:35:59')]);
  assert.deepEqual(the('14:30', ba('14:20', '14:05:40', '14:10')), ['Đã đếm tới 14:05', 'thuong', iso('14:05:40')]);
  assert.deepEqual(the('14:30', ba('13:02', '13:20', '14:10')), ['Đã đếm tới 13:02 · web đang lấy trễ', 'chu-y', iso('13:02')]);
  // Vừa có người chưa đọc vừa có người chậm: câu ngắn chỉ nói người chưa đọc, câu giải thích nói cả hai.
  const ca = xet('14:30', { 'p:a': iso('13:02'), 'p:b': iso('14:10') }).the!;
  assert.deepEqual([ca.chu, ca.muc, ca.cham], ['Đã đếm tới 13:02, trừ 1 người web chưa lấy được', 'chu-y', 1]);
  assert.match(ca.giai, /chưa lấy được phần khách của 1 nhân viên CSKH.*lấy trễ hơn 60 phút phần khách của 1 nhân viên CSKH/);
  // Từ 9h mà chưa đọc được ai.
  assert.deepEqual(the('09:30', {}), ['Web chưa lấy được ghi chú hôm nay', 'chu-y', null]);
});

void test('đúng 60 phút chưa chậm, 60 phút 1 giây là chậm', () => {
  const dung = xet('14:00', ba('13:00', '13:30', '13:40')), qua = xet('14:00:01', ba('13:00', '13:30', '13:40'));
  assert.deepEqual([dung.the!.chu, dung.the!.cham, dung.nguoi.get('a')], ['Đã đếm tới 13:00', 0, { duToi: iso('13:00'), cham: false, duToiNhan: null }]);
  assert.deepEqual([qua.the!.chu, qua.the!.cham, qua.nguoi.get('a')!.cham, qua.nguoi.get('b')!.cham], ['Đã đếm tới 13:00 · web đang lấy trễ', 1, true, false]);
});

void test('chữ dưới tên từng người: web lấy tới đâu, hoặc chưa lấy được; trước 9h chưa ghi', () => {
  const nhan = (now: string, from: Record<string, string>) => [...xet(now, from).nguoi].map(([u, n]) => `${u}: ${n.duToiNhan}`);
  assert.deepEqual(nhan('14:30', { 'p:a': iso('13:05:59'), 'p:b': iso('14:10') }), ['a: web mới lấy tới 13:05', 'b: null', 'c: web chưa lấy được hôm nay']);
  assert.deepEqual(nhan('08:59:59', { 'p:a': iso('07:40') }), ['a: web mới lấy tới 07:40', 'b: null', 'c: null']);
  assert.deepEqual(nhan('09:00', {}), ['a: web chưa lấy được hôm nay', 'b: web chưa lấy được hôm nay', 'c: web chưa lấy được hôm nay']);
});

void test('đúng các mốc giờ 7h30, 9h00, 18h00, 21h30', () => {
  assert.equal(the('07:29:59', {}), null);
  assert.deepEqual(the('07:30:00', {})!.slice(0, 2), ['Số còn thiếu · web mới lấy xong 0/3 người', 'thuong']);
  const mot = { 'p:a': iso('07:40'), 'p:b': iso('08:30') };
  assert.equal(the('08:59:59', mot)![0], 'Số còn thiếu · web mới lấy xong 2/3 người');
  assert.equal(the('09:00:00', mot)![0], 'Đã đếm tới 07:40, trừ 1 người web chưa lấy được');
  const chieu = ba('17:25', '17:30', '17:40');
  assert.equal(the('17:59:59', chieu)![0], 'Đã đếm tới 17:25');
  assert.deepEqual(the('18:00:00', chieu)!.slice(0, 2), ['Đã đếm tới 17:25 · web đang lấy nốt', 'thuong']);
  assert.equal(the('21:29:59', chieu)![0], 'Đã đếm tới 17:25 · web đang lấy nốt');
  assert.deepEqual(the('21:30:00', chieu)!.slice(0, 2), ['Đã đếm tới 17:25 · tối nay web chưa lấy xong', 'chu-y']);
});

void test('0h tới 7h30: sổ chỉ có mốc và giờ chốt của hôm qua thì không hiện gì', () => {
  const homQua = Object.fromEntries(['a', 'b', 'c'].map((u) => [`p:${u}`, iso('18:05', HOM_QUA)]));
  for (const h of ['00:00:00', '00:30', '06:59:59', '07:00:00', '07:29:59']) assert.equal(the(h, homQua, { so: { closed: { p: iso('18:30', HOM_QUA) } } }), null, h);
});

void test('buổi tối: còn bao nhiêu người, đã chốt, tắt vòng chốt', () => {
  const dang = { 'p:a': iso('18:05'), 'p:b': iso('17:25'), 'p:c': iso('17:40'), 'p:h': iso('17:00') };
  // Người giữ khách cũng phải đọc lại thì POS mới chốt, nên được đếm vào số còn lại.
  const t = xet('18:20', dang, { so: { holders: { p: { at: iso('17:00'), ids: ['h'] } } } }).the!;
  assert.deepEqual([t.chu, t.muc, t.luc], ['Đã đếm tới 17:25 · web đang lấy nốt', 'thuong', iso('17:25')]);
  assert.match(t.giai, /Web còn lấy nốt phần khách của 3 người\./);
  const xong = { 'p:a': iso('18:05'), 'p:b': iso('18:10'), 'p:c': iso('18:15') };
  const chot = { so: { closed: { p: iso('18:20') } } };
  assert.deepEqual(the('18:30', xong, chot), ['Đã đếm xong tới 18:00', 'tot', iso('18:00')]);
  assert.deepEqual(the('23:30', xong, chot), ['Đã đếm xong tới 18:00', 'tot', iso('18:00')]);
  assert.match(xet('18:30', xong, chot).the!.giai, /viết trước 18:00\./);
  // Chốt của hôm qua không tính; chưa chốt đủ mọi POS thì chưa xanh.
  assert.equal(the('18:30', xong, { so: { closed: { p: iso('18:20', HOM_QUA) } } })![1], 'thuong');
  const haiPos = { staff: new Map([['p', ['a']], ['q', ['b']]]), so: { closed: { p: iso('18:20') } } };
  const h = xet('18:40', { 'p:a': iso('18:05'), 'q:b': iso('17:45') }, haiPos).the!;
  assert.deepEqual([h.chu, h.muc], ['Đã đếm tới 17:45 · web đang lấy nốt', 'thuong']);
  assert.match(h.giai, /của 1 người\./);
  // Tắt vòng chốt.
  assert.deepEqual(the('19:00', ba('17:25', '17:30', '17:40'), { closeOff: true }), ['Đã đếm tới 17:25', 'thuong', iso('17:25')]);
  assert.deepEqual(the('22:00', ba('17:25', '17:30', '17:40'), { closeOff: true })!.slice(0, 2), ['Đã đếm tới 17:25', 'thuong']);
  // Buổi tối không ai bị đánh dấu chậm chỉ vì web đã nghỉ đọc, còn người chậm từ trước 17h thì vẫn chậm.
  assert.equal(xet('21:00', ba('17:25', '17:30', '17:40')).the!.cham, 0);
  assert.equal(xet('21:00', ba('16:30', '17:30', '17:40')).nguoi.get('a')!.cham, true);
});

void test('vòng chốt chỉ cam kết tới 18:00: mọi người đọc lại sau 18h mà còn người giữ khách thì mốc là 18:00, chưa xanh', () => {
  const t = xet('18:30', { ...ba('18:05', '18:10', '18:15'), 'p:h': iso('17:00') }, { so: { holders: { p: { at: iso('17:00'), ids: ['h'] } } } });
  assert.deepEqual([t.the!.chu, t.the!.muc, t.the!.luc, t.nguoi.get('a')!.duToi], ['Đã đếm tới 18:00 · web đang lấy nốt', 'thuong', iso('18:00'), iso('18:00')]);
});

void test('buổi tối còn người cả ngày chưa đọc được: câu nào cũng phải nói; chưa đọc được ai thì không có giờ', () => {
  const thieu = { 'p:a': iso('17:25'), 'p:b': iso('17:40') };
  assert.deepEqual(the('18:20', thieu)!.slice(0, 2), ['Đã đếm tới 17:25, trừ 1 người web chưa lấy được · web đang lấy nốt', 'chu-y']);
  assert.deepEqual(the('22:00', thieu)!.slice(0, 2), ['Đã đếm tới 17:25, trừ 1 người web chưa lấy được · tối nay web chưa lấy xong', 'chu-y']);
  assert.deepEqual(the('19:00', thieu, { closeOff: true })!.slice(0, 2), ['Đã đếm tới 17:25, trừ 1 người web chưa lấy được', 'chu-y']);
  for (const [h, them] of [['19:00', {}], ['19:00', { closeOff: true }], ['22:00', {}]] as const) assert.deepEqual(the(h, {}, them), ['Web chưa lấy được ghi chú hôm nay', 'chu-y', null]);
});

void test('đã chốt mà danh sách có người chưa đủ tới 18:00 (vào CSKH sau giờ chốt, giờ chốt hỏng): không hứa 18:00 thay họ', () => {
  const chot = { so: { closed: { p: iso('18:40') } } };
  assert.deepEqual(the('20:00', { 'p:a': iso('18:05'), 'p:b': iso('18:10') }, chot), ['Đã đếm tới 18:00, trừ 1 người web chưa lấy được', 'chu-y', iso('18:00')]);
  assert.deepEqual(the('20:00', ba('18:05', '18:10', '17:10'), chot), ['Đã đếm tới 17:10', 'thuong', iso('17:10')]);
  assert.deepEqual(the('18:30', ba('14:00', '14:00', '14:00'), { so: { closed: { p: 'x' } } })!.slice(1), ['thuong', iso('14:00')]);
});

void test('mốc không bao giờ muộn hơn giờ đang xem; muộn hơn 5 phút là đồng hồ sai, coi như chưa đọc', () => {
  assert.deepEqual(the('14:20', ba('14:20:03', '14:24', '14:25'))!, ['Đã đếm tới 14:20', 'thuong', iso('14:20')]);
  assert.deepEqual(the('14:20', ba('14:10', '14:15', '16:40')), ['Đã đếm tới 14:10, trừ 1 người web chưa lấy được', 'chu-y', iso('14:10')]);
  assert.deepEqual(the('14:20', ba('19:00', '19:00', '19:00')), ['Web chưa lấy được ghi chú hôm nay', 'chu-y', null]);
});

void test('chữ đầu câu theo kỳ và bộ lọc; câu giải thích', () => {
  const m = ba('14:05', '14:10', '14:20');
  assert.equal(the('14:30', m, { nhieuNgay: true })![0], 'Hôm nay đã đếm tới 14:05');
  assert.equal(the('14:30', m, { tatCa: true })![0], 'CSKH: đã đếm tới 14:05');
  assert.equal(the('14:30', m, { tatCa: true, nhieuNgay: true })![0], 'CSKH hôm nay: đã đếm tới 14:05');
  assert.equal(xet('14:30', m).the!.giai, 'Muốn đếm lại trên Pancake thì chỉ đếm ghi chú viết trước 14:05. Số trên web có thể nhiều hơn, vì web đã lấy thêm ghi chú viết sau giờ đó. Một số ghi chú viết trên khách của người ngoài CSKH, khách chưa giao hoặc khách mới đổi người hôm nay có thể tới đêm mới về.');
  assert.equal(the('08:10', { 'p:a': iso('07:40') }, { nhieuNgay: true })![0], 'Hôm nay số còn thiếu · web mới lấy xong 1/3 người');
  assert.equal(the('08:10', { 'p:a': iso('07:40') }, { tatCa: true, nhieuNgay: true })![0], 'CSKH hôm nay: số còn thiếu · web mới lấy xong 1/3 người');
  // Đã có "Hôm nay" ở đầu câu thì không lặp ở cuối.
  assert.equal(the('09:30', {}, { nhieuNgay: true })![0], 'Hôm nay web chưa lấy được ghi chú');
  assert.equal(the('09:30', {}, { tatCa: true })![0], 'CSKH: web chưa lấy được ghi chú hôm nay');
  // Người chậm có khi ngoài bảng đang xem (Leader, lọc team): câu phải nói trước.
  assert.equal(xet('14:30', ba('13:02', '13:20', '14:10')).the!.giai, 'Muốn đếm lại trên Pancake thì chỉ đếm ghi chú viết trước 13:02. Số trên web có thể nhiều hơn, vì web đã lấy thêm ghi chú viết sau giờ đó. Web lấy trễ hơn 60 phút phần khách của 2 nhân viên CSKH, có thể ngoài team đang xem. Một số ghi chú viết trên khách của người ngoài CSKH, khách chưa giao hoặc khách mới đổi người hôm nay có thể tới đêm mới về.');
  const giu = { so: { holders: { p: { at: iso('08:00'), ids: ['h', 'k'] } } } };
  assert.deepEqual(xet('14:30', { ...m, 'p:h': iso('13:20') }, giu).the, xet('14:30', m).the, 'người giữ khách ngoài CSKH không kéo mốc của thẻ');
});

void test('người ở 2 POS lấy mốc cũ nhất, xem 1 POS chỉ xét POS đó, không nhận mốc hôm qua', () => {
  const from = { 'p:a': iso('14:10'), 'q:a': iso('13:50') };
  const hai = xet('14:20', from, { staff: new Map([['p', ['a']], ['q', ['a']]]) });
  assert.deepEqual([hai.the!.chu, hai.the!.nguoi, hai.nguoi.get('a')!.duToi], ['Đã đếm tới 13:50', 1, iso('13:50')]);
  assert.equal(the('14:20', from, { staff: new Map([['p', ['a']]]) })![0], 'Đã đếm tới 14:10');
  const thieuPos = xet('14:20', { 'p:a': iso('14:10') }, { staff: new Map([['p', ['a']], ['q', ['a']]]) });
  assert.deepEqual([thieuPos.the!.chu, thieuPos.nguoi.get('a')!.duToi], ['Web chưa lấy được ghi chú hôm nay', null], 'thiếu một POS là chưa đủ');
  const chua = { duToi: null, cham: false, duToiNhan: 'web chưa lấy được hôm nay' };
  const cu = xet('14:20', { 'p:a': iso('14:10'), 'p:b': iso('14:00'), 'p:c': iso('17:50', HOM_QUA) });
  assert.deepEqual([cu.the!.chu, cu.nguoi.get('c')], ['Đã đếm tới 14:00, trừ 1 người web chưa lấy được', chua]);
  // Đọc không đủ (có `at`, không có `from`) cũng là chưa đọc.
  const dang = xet('14:20', { 'p:a': iso('14:10'), 'p:b': iso('14:00') }, { so: { at: { 'p:c': iso('14:05') } } });
  assert.deepEqual([dang.the!.chu, dang.nguoi.get('c')], ['Đã đếm tới 14:00, trừ 1 người web chưa lấy được', chua]);
  assert.equal(xet('14:20', from, { staff: new Map([['p', []]]) }).the, null, 'không có nhân viên CSKH');
});

const TEAM = 'wt_00000000-0000-4000-8000-000000000001';
/** p, q đang đồng bộ; r tắt đồng bộ; s không có mã cửa hàng. */
const kho = (state: NotesByStaffData | string | null) => {
  const f = emptyDb();
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('p','POS P','1',1),('q','POS Q','2',1),('r','POS R','3',0),('s','POS S',NULL,1);
    INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ('p:a','p','a','Người A CSKH',1,'${D}'),('p:b','p','b','Người B CSKH',1,'${D}'),('p:x','p','x','Người X CSKH',0,'${D}'),
      ('p:z','p','z','Người Z SALE',1,'${D}'),('q:b','q','b','Người B CSKH',1,'${D}'),('r:c','r','c','Người C CSKH',1,'${D}'),('s:d','s','d','Người D CSKH',1,'${D}');
    INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: TEAM, name: 'Team ảo', dept: 'cskh', memberIds: ['a'] }])}','${D}');
    INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ('n1','p','k1','a','gọi','${iso('10:00').slice(0, 19)}','${D}'),('n2','p','k2','b','gọi','${iso('10:05').slice(0, 19)}','${D}'),('n3','p','k3','z','gọi','${iso('10:06').slice(0, 19)}','${D}')`);
  if (state !== null) f.raw.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_by_staff_v1',?,?)").run(typeof state === 'string' ? state : JSON.stringify(state), D);
  return f;
};
const MOC = so({ 'p:a': iso('14:10'), 'p:b': iso('12:50'), 'q:b': iso('14:00') });
const NOW = luc('14:20');
const o = { posIds: ['p', 'q', 'r', 's'], start: D, end: D, team: 'cskh' as const, unit: null };
/** Bỏ các trường mới để so với báo cáo không có mốc. */
const boMoc = (r: Awaited<ReturnType<typeof callsReport>>) => ({ ...r, coverage: { ...r.coverage, duToi: null }, staff: r.staff.map((s) => ({ ...s, duToi: null, cham: false, duToiNhan: null })) });

void test('báo cáo: chỉ xét POS đang đồng bộ và người còn làm; từng người có mốc riêng', async () => {
  const f = kho(MOC);
  try {
    assert.deepEqual([...await cskhStaffByPos(f.db, o.posIds)], [['p', ['a', 'b']], ['q', ['b']]]);
    const r = await callsReport(o, NOW);
    assert.deepEqual([r.coverage.duToi!.chu, r.coverage.duToi!.nguoi, r.coverage.duToi!.cham], ['Đã đếm tới 12:50 · web đang lấy trễ', 2, 1]);
    assert.deepEqual(Object.fromEntries(r.staff.map((s) => [s.authorId, [s.duToi, s.cham, s.duToiNhan]])), { a: [iso('14:10'), false, null], b: [iso('12:50'), true, 'web mới lấy tới 12:50'] });
    assert.equal((await callsReport({ ...o, posIds: ['q'] }, NOW)).coverage.duToi!.chu, 'Đã đếm tới 14:00');
    assert.equal((await callsReport({ ...o, posIds: ['r'] }, NOW)).coverage.duToi, null);
    const tatCa = await callsReport({ ...o, start: HOM_QUA, team: 'all' }, NOW);
    assert.equal(tatCa.coverage.duToi!.chu, 'CSKH hôm nay: đã đếm tới 12:50 · web đang lấy trễ');
    assert.equal((await callsReport({ ...o, team: 'all' }, NOW)).coverage.duToi!.chu, 'CSKH: đã đếm tới 12:50 · web đang lấy trễ');
    assert.equal((await callsReport({ ...o, start: HOM_QUA }, NOW)).coverage.duToi!.chu, 'Hôm nay đã đếm tới 12:50 · web đang lấy trễ');
    assert.equal((await callsReport({ ...o, start: HOM_QUA, end: '2026-11-12' }, NOW)).coverage.duToi!.chu, 'Hôm nay đã đếm tới 12:50 · web đang lấy trễ', 'kỳ kéo qua sau hôm nay');
    assert.deepEqual(tatCa.staff.filter((s) => s.authorId === 'z').map((s) => [s.duToi, s.cham, s.duToiNhan]), [[null, false, null]], 'người Sale không có chữ dưới tên');
    assert.equal((await callsReport({ ...o, team: 'sale' }, NOW)).coverage.duToi, null);
    assert.deepEqual(await callsReport(o, NOW), r, 'gọi lại cùng giờ ra cùng kết quả');
    const e = env as unknown as { DEMO_MODE?: string }, cu = e.DEMO_MODE;
    e.DEMO_MODE = '1';
    try { assert.equal((await callsReport(o, NOW)).coverage.duToi, null, 'bản demo không có sổ quét'); } finally { if (cu === undefined) delete e.DEMO_MODE; else e.DEMO_MODE = cu; }
  } finally { f.raw.close(); }
});

void test('khoá tài khoản giữa ngày: mốc của thẻ không xét người đó, dưới tên ghi web ngừng lấy từ lúc nào', async () => {
  const ca = xet('14:20', ba('14:10', '14:05', '14:00'), { khoa: new Map([['p', ['x', 'y', 'a']], ['q', ['x']]]), so: { from: { ...ba('14:10', '14:05', '14:00'), 'p:x': iso('12:05'), 'q:x': iso('11:50'), 'p:y': iso('12:00', HOM_QUA) } } });
  assert.deepEqual([ca.the!.chu, ca.the!.nguoi], ['Đã đếm tới 14:00', 3]);
  assert.deepEqual([...ca.ngung], [['x', { duToi: iso('11:50'), cham: false, duToiNhan: 'web ngừng lấy từ 11:50' }]], 'nghỉ từ hôm qua hoặc còn làm ở POS khác thì không ghi');
  // Đã đọc lại sau 18:00 rồi mới bị khoá: phần của ngày đã đủ, không phải ghi gì.
  assert.equal(xet('19:00', {}, { khoa: new Map([['p', ['x']]]), so: { from: { 'p:x': iso('18:10') } } }).ngung.size, 0);
  const f = kho(so({ ...MOC.from, 'p:x': iso('12:05') }));
  try {
    f.raw.exec(`INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ('n4','p','k4','x','gọi','${iso('10:07').slice(0, 19)}','${D}')`);
    const r = await callsReport(o, NOW), x = r.staff.find((s) => s.authorId === 'x')!;
    assert.deepEqual([x.duToi, x.cham, x.duToiNhan, r.coverage.duToi!.nguoi], [iso('12:05'), false, 'web ngừng lấy từ 12:05', 2]);
    assert.equal((await callsHistory('x', D, D, ['p'], NOW)).duToi, null, 'mốc chung không phải của người đã khoá');
  } finally { f.raw.close(); }
});

void test('công tắc tắt vòng chốt được đọc từ kho sau 18h00', async () => {
  const f = kho(so({ 'p:a': iso('17:40'), 'p:b': iso('17:25'), 'q:b': iso('17:30') }));
  try {
    assert.equal((await callsReport(o, luc('19:00'))).coverage.duToi!.chu, 'Đã đếm tới 17:25 · web đang lấy nốt');
    f.raw.exec(`INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','${D}')`);
    assert.equal((await callsReport(o, luc('19:00'))).coverage.duToi!.chu, 'Đã đếm tới 17:25');
  } finally { f.raw.close(); }
});

void test('lọc team con hoặc phạm vi Leader: bảng chỉ có team, mốc vẫn xét mọi nhân viên CSKH của POS', async () => {
  const f = kho(MOC);
  try {
    const url = (q: string) => new URL(`https://demo.invalid/api/reports/calls?${q}`);
    const r = await withSegLens(url(`wscope=${TEAM}`), () => callsReport(o, NOW));
    assert.deepEqual(r.staff.map((s) => s.authorId), ['a']);
    assert.deepEqual([r.coverage.duToi!.nguoi, r.coverage.duToi!.chu], [2, 'Đã đếm tới 12:50 · web đang lấy trễ']);
    assert.equal((await withSegLens(url('seg=cskh'), () => callsReport({ ...o, team: 'all' }, NOW))).coverage.duToi!.chu, 'Đã đếm tới 12:50 · web đang lấy trễ');
    assert.equal((await withSegLens(url('seg=sale'), () => callsReport({ ...o, team: 'all' }, NOW))).coverage.duToi, null);
  } finally { f.raw.close(); }
});

type Stmt = D1PreparedStatement & { cau?: string; goc?: D1PreparedStatement };
/** D1 ghi lại lúc bắt đầu và lúc xong của từng câu; `hong` làm một câu ném lỗi; câu đọc sổ được làm chậm để lộ thứ tự sai. */
const nghe = (db: D1Database, nhat: string[], hong?: RegExp) => {
  const chay = async <T>(cau: string, run: () => Promise<T>) => {
    nhat.push(`> ${cau}`);
    if (cau.includes('notes_by_staff_v1')) await new Promise((r) => { setTimeout(r, 5); });
    if (hong?.test(cau)) throw new Error('D1 lỗi giả');
    const r = await run();
    nhat.push(`< ${cau}`);
    return r;
  };
  const boc = (s: D1PreparedStatement, sql: string, args: unknown[]): Stmt => {
    const cau = `${sql} ${args.join(',')}`;
    return Object.assign({
      bind: (...a: unknown[]) => boc(s.bind(...a), sql, a),
      all: () => chay(cau, () => s.all()), run: () => chay(cau, () => s.run()), first: (c?: string) => chay(cau, () => (c ? s.first(c) : s.first())), raw: () => chay(cau, () => s.raw()),
    } as unknown as D1PreparedStatement, { cau, goc: s });
  };
  return { prepare: (sql: string) => boc(db.prepare(sql), sql, []), batch: (list: Stmt[]) => chay(list.map((s) => s.cau).join(' ; '), () => db.batch(list.map((s) => s.goc!))) } as unknown as D1Database;
};
const theoDoi = async <T>(f: ReturnType<typeof kho>, run: () => Promise<T>, hong?: RegExp) => {
  const nhat: string[] = [];
  Object.assign(env as object, { DB: nghe(f.db, nhat, hong) });
  try { return { r: await run(), nhat }; } finally { Object.assign(env as object, { DB: f.db }); }
};

void test('đọc sổ xong rồi mới đọc ghi chú: bảng và lịch sử', async () => {
  const f = kho(MOC);
  try {
    for (const run of [() => callsReport(o, NOW), () => callsHistory('a', D, D, o.posIds, NOW)]) {
      const { nhat } = await theoDoi<unknown>(f, run);
      const xong = nhat.findIndex((x) => x.startsWith('<') && x.includes('notes_by_staff_v1')), ghiChu = nhat.findIndex((x) => x.startsWith('>') && x.includes('customer_notes'));
      assert.ok(xong >= 0 && ghiChu >= 0, 'phải có cả hai câu');
      assert.ok(xong < ghiChu, 'sổ phải đọc xong trước câu ghi chú đầu tiên');
    }
  } finally { f.raw.close(); }
});

void test('sổ hỏng, chưa có sổ hoặc câu đọc lỗi: báo cáo đủ số, không có mốc', async () => {
  const chuan = kho(MOC);
  const du = boMoc(await callsReport(o, NOW));
  chuan.raw.close();
  const cu = console.error; console.error = () => undefined;
  try {
    for (const [ten, state, hong] of [['hỏng JSON', '{"from":', undefined], ['chưa có', null, undefined], ['câu đọc sổ lỗi', MOC, /notes_by_staff_v1/], ['câu nhân viên lỗi', MOC, /^SELECT DISTINCT pos_id, user_id/]] as const) {
      const f = kho(state);
      try {
        const { r } = await theoDoi(f, () => callsReport(o, NOW), hong);
        assert.equal(r.coverage.duToi, null, ten);
        assert.equal(r.staff.length, 2, ten);
        assert.deepEqual(r, du, ten);
      } finally { f.raw.close(); }
    }
  } finally { console.error = cu; }
});

void test('kỳ không có hôm nay: không đọc thêm câu nào', async () => {
  const f = kho(MOC);
  try {
    for (const [a, b] of [[HOM_QUA, HOM_QUA], ['2026-11-11', '2026-11-12']]) {
      const { r, nhat } = await theoDoi(f, () => callsReport({ ...o, start: a, end: b }, NOW));
      assert.equal(nhat.some((x) => /notes_by_staff_v1|notes_day_close_off|SELECT DISTINCT pos_id, user_id/.test(x)), false);
      assert.deepEqual(r, boMoc(r));
    }
  } finally { f.raw.close(); }
});

void test('mấy câu tính mốc không xếp hàng ở luồng của báo cáo nặng, câu ghi chú vẫn ở luồng nặng', async () => {
  const f = kho(MOC), nang: Record<string, boolean> = {};
  const goc = f.db.prepare.bind(f.db);
  const ghi = (sql: string) => { for (const [ten, re] of [['nhân viên', /^SELECT DISTINCT pos_id, user_id/], ['POS', /^SELECT id, shop_id FROM pos_shops/], ['đơn', /FROM raw_pos_orders/]] as const) if (re.test(sql)) nang[ten] = isHeavyQuery(); };
  Object.assign(env as object, { DB: Object.assign(Object.create(f.db) as D1Database, { prepare: (sql: string) => { ghi(sql); return goc(sql); }, batch: (l: D1PreparedStatement[]) => f.db.batch(l) }) });
  try {
    const r = await heavyQuery(() => callsReport(o, NOW));
    assert.equal(r.coverage.duToi!.chu, 'Đã đếm tới 12:50 · web đang lấy trễ');
    assert.deepEqual(nang, { 'nhân viên': false, POS: false, 'đơn': true });
  } finally { Object.assign(env as object, { DB: f.db }); f.raw.close(); }
});

void test('danh sách nhân viên: người thuộc bộ phận CSKH mà tên không có hậu tố vẫn được xét; POS có mã cửa hàng không phải số thì không', async () => {
  const f = kho(MOC);
  try {
    f.raw.exec(`INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('p:e','p','e','Người E','CSKH',1,'${D}'),('t:g','t','g','Người G CSKH',NULL,1,'${D}');
      INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('t','POS T','chua-co',1)`);
    assert.deepEqual([...await cskhStaffByPos(f.db, [...o.posIds, 't'])], [['p', ['a', 'b', 'e']], ['q', ['b']]]);
    assert.deepEqual((await cskhStaffByPos(f.db)).get('p'), ['a', 'b', 'e'], 'bước quét cũng đọc khách của người này');
    assert.equal((await callsReport(o, NOW)).coverage.duToi!.chu, 'Đã đếm tới 12:50, trừ 1 người web chưa lấy được');
  } finally { f.raw.close(); }
});

void test('lịch sử một người: cùng mốc với thẻ, xét đủ mọi POS đang xem; người ngoài CSKH không có mốc', async () => {
  const f = kho(MOC);
  try {
    const r = await callsReport(o, NOW), h = await callsHistory('a', D, D, o.posIds, NOW);
    assert.deepEqual(h.duToi, r.coverage.duToi);
    assert.equal(h.items.length, 1);
    assert.equal((await callsHistory('z', D, D, o.posIds, NOW)).duToi, null);
    assert.equal((await callsHistory('a', HOM_QUA, HOM_QUA, o.posIds, NOW)).duToi, null);
    f.raw.prepare("UPDATE app_settings SET value=? WHERE key='notes_by_staff_v1'").run(JSON.stringify(so({ 'p:a': iso('14:10'), 'p:b': iso('14:00'), 'q:b': iso('12:50') })));
    assert.equal((await callsHistory('a', D, D, o.posIds, NOW)).duToi!.chu, 'Đã đếm tới 12:50 · web đang lấy trễ');
  } finally { f.raw.close(); }
});

void test('đường của app: đúng câu và mốc của hàm lịch sử (giờ ghim, chỉ nhận mã POS có thật)', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const pos = POS[0].id, f = kho(so({ [`${pos}:a`]: iso('14:05:40'), [`${pos}:b`]: iso('14:10') }));
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${pos}','POS thật','9',1) ON CONFLICT(id) DO UPDATE SET shop_id='9', enabled=1;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ('${pos}:a','${pos}','a','Người A CSKH',1,'${D}'),('${pos}:b','${pos}','b','Người B CSKH',1,'${D}')`);
    const chu = { userId: 'chu', email: 'chu@test', displayName: 'Chủ', role: 'owner', title: 'Chủ hệ thống', mfaEnabled: true, mfaRequired: false, status: 'hoat_dong', demo: false, views: [], posIds: [pos], team: 'all' } as unknown as Parameters<typeof loadScopedStaffCallsS7>[1];
    const app = await loadScopedStaffCallsS7(f.db, chu, 'a', D, D, [pos]);
    assert.ok(app.status === 200);
    const { duToi } = app.body as { duToi: { chu: string; luc: string } };
    assert.deepEqual([duToi.chu, duToi.luc], ['Đã đếm tới 14:05', iso('14:05:40')]);
  } finally { f.raw.close(); }
});
