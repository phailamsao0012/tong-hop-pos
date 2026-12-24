import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import {
  loadNotesByStaff, notesByStaffFast, notesHolders, NOTES_BY_STAFF_FAST_MIN, NOTES_HOLDER_EVERY_MIN, NOTES_BY_STAFF_CALLS_PER_HOUR, NOTES_BY_STAFF_EVERY_MIN, NOTES_BY_STAFF_PAGE_SIZE,
  notesByStaffDue, notesByStaffOpen, notesFullUntil, notesClosedAt, notesDayCloseStart, NOTES_BY_STAFF_CALLS_PER_RUN, NOTES_HOLDERS_SQL, NOTES_BY_STAFF_STEP_MS, recentDayNotes, saveNotesByStaff, syncNotesByStaff as syncNotesDefault, warnNotesNotClosed, type NotesByStaffState,
} from '../lib/pancake/customers-sync';
import { DEFAULT_BUDGET, runScheduledSync } from '../lib/pancake/sync';
import { NOTES_GAP_SQL } from '../lib/pancake/notes-pending';
import { listCustomersPage, pancakeGet, setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

// 17/12/2026 10h00 giờ VN (03:00Z): trong khung 7h30–18h00.
const now = new Date('2026-12-17T03:00:00Z');
const sec = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const shop = { id: 'p', shop_id: '1' };
const note = (id: string, iso: string, extra: Partial<SourceNote> = {}): SourceNote => ({ id, message: 'Ghi chú ảo', created_at: sec(iso), created_by: { id: 'cs1', name: 'NV ảo' }, ...extra });
const cust = (id: string, owner: string, notes: SourceNote[]): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: owner, phone_numbers: [], notes });
const emptyState = (): NotesByStaffState => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, pages: {}, next: {}, holders: {}, saved: '' });

/** Bài kiểm không nêu số lượt mỗi lần chạy thì chạy không giới hạn; mặc định thật (8) có bài riêng. */
const syncNotesByStaff = (...a: Parameters<typeof syncNotesDefault>) => { a[8] ??= Infinity; return syncNotesDefault(...a); };

function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  return f;
}
const noteIds = (f: ReturnType<typeof emptyDb>) => (f.raw.prepare('SELECT id FROM customer_notes ORDER BY id').all() as { id: string }[]).map((r) => r.id);

void test('ghi chú theo người: chỉ lấy ghi chú hôm nay/hôm qua giờ VN, bỏ ghi chú đã xoá', () => {
  const c = cust('k1', 'cs1', [
    note('hom-nay', '2026-12-17T01:00:00Z'),
    note('hom-qua-dau-ngay', '2026-12-15T17:00:00Z'), // 00h00 16/12 giờ VN
    note('hom-kia', '2026-12-15T16:59:00Z'), // 23h59 15/12 giờ VN
    note('da-xoa', '2026-12-17T02:00:00Z', { removed_at: sec('2026-12-17T02:30:00Z') }),
    note('ms', '2026-12-17T02:10:00Z', { created_at: Date.parse('2026-12-17T02:10:00Z') }),
  ]);
  assert.deepEqual(recentDayNotes(c, now).map((n) => n.id).sort((a, b) => String(a).localeCompare(String(b))), ['hom-nay', 'hom-qua-dau-ngay', 'ms']);
  // Pancake có thể trả ghi chú trong shop_customer.notes.
  const nested = { id: 'k2', assigned_user_id: 'cs1', shop_customer: { notes: [note('long', '2026-12-17T01:00:00Z')] } } as unknown as SourceCustomer;
  assert.deepEqual(recentDayNotes(nested, now).map((n) => n.id), ['long']);
});

void test('ghi chú theo người: chọn người quá chu kỳ, ai trễ nhiều nhất so với chu kỳ của mình đi trước', () => {
  const s = emptyState();
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  s.at = { 'p:a': ago(NOTES_BY_STAFF_EVERY_MIN + 50), 'p:b': ago(NOTES_BY_STAFF_EVERY_MIN + 5), 'p:c': ago(NOTES_BY_STAFF_EVERY_MIN - 1), 'p:d': ago(NOTES_BY_STAFF_EVERY_MIN + 1) };
  s.hot = { 'p:d': ago(20), 'p:a': ago(120) };
  assert.deepEqual(notesByStaffDue('p', ['a', 'b', 'c', 'd', 'e', 'e'], s, now), ['e', 'a', 'd', 'b']);
  // Vừa gặp 429: nghỉ hẳn tới hết slowUntil, hết nghỉ thì lại tới hạn như thường.
  s.slowUntil = { p: new Date(now.getTime() + 10 * 60000).toISOString() };
  assert.deepEqual(notesByStaffDue('p', ['a', 'b'], s, now), []);
  assert.deepEqual(notesByStaffDue('p', ['a', 'b'], s, new Date(now.getTime() + 10 * 60000)), ['a', 'b']);
});

void test('ghi chú theo người: chỉ chạy 7h30–18h00 và vòng chốt ngày tới 21h30 giờ VN', () => {
  assert.equal(notesByStaffOpen(new Date('2026-12-17T00:29:00Z')), false); // 7h29
  assert.equal(notesByStaffOpen(new Date('2026-12-17T00:30:00Z')), true); // 7h30
  assert.equal(notesByStaffOpen(new Date('2026-12-17T10:59:00Z')), true); // 17h59
  assert.equal(notesByStaffOpen(new Date('2026-12-17T14:29:00Z')), true); // 21h29
  assert.equal(notesByStaffOpen(new Date('2026-12-17T14:30:00Z')), false); // 21h30
});

void test('ghi chú theo người: gọi đủ trang assigned_user_id, ghi theo id không trùng, lưu mốc quét', async (t) => {
  const f = fixture(t);
  const asked: string[] = [];
  // cs1 có 1000 + 3 khách (2 trang); cs2 có 1 khách. Ghi chú h1 xuất hiện ở cả 2 khách (cùng id) chỉ ghi 1 dòng.
  const page1 = Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`a${i}`, 'cs1', i === 0 ? [note('h1', '2026-12-17T01:00:00Z')] : []));
  const page2 = [cust('b1', 'cs1', [note('h1', '2026-12-17T01:00:00Z'), note('h2', '2026-12-16T05:00:00Z'), note('cu', '2026-12-10T05:00:00Z')]), cust('b2', 'cs1', []), cust('b3', 'cs1', [])];
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id') ?? '';
    const page = url.searchParams.get('page_number');
    asked.push(`${uid}:${page}:${url.searchParams.get('page_size')}`);
    if (uid === 'cs1') return Response.json({ success: true, data: page === '1' ? page1 : page2 });
    return Response.json({ success: true, data: [cust('c1', 'cs2', [note('h3', '2026-12-17T02:00:00Z')])] });
  });
  const state = await loadNotesByStaff(f.db);
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['cs1', 'cs2'], state, now);
  assert.deepEqual(asked, ['cs1:1:1000', 'cs1:2:1000', 'cs2:1:1000']);
  assert.equal(r.calls, 3);
  assert.equal(r.staff, 2);
  assert.equal(r.newNotes, 3);
  assert.deepEqual(noteIds(f), ['h1', 'h2', 'h3']);
  assert.equal(state.at['p:cs1'], now.toISOString());
  assert.equal(state.hot['p:cs2'], now.toISOString());
  assert.equal(state.hour.p.calls, 3);
  await saveNotesByStaff(f.db, state);
  // Lượt sau ngay: chưa tới hạn, không gọi gì.
  const again = await loadNotesByStaff(f.db);
  assert.equal(again.at['p:cs1'], now.toISOString());
  const r2 = await syncNotesByStaff(f.db, shop, 'fake', ['cs1', 'cs2'], again, new Date(now.getTime() + 60000));
  assert.equal(r2.calls, 0);
  // Quá chu kỳ: quét lại, ghi chú đã có không tính mới, không tạo trùng.
  const later = new Date(now.getTime() + NOTES_BY_STAFF_EVERY_MIN * 60000);
  const r3 = await syncNotesByStaff(f.db, shop, 'fake', ['cs1', 'cs2'], again, later);
  assert.equal(r3.newNotes, 0);
  assert.deepEqual(noteIds(f), ['h1', 'h2', 'h3']);
});

void test('ghi chú theo người: hết trần lượt gọi giờ này thì dừng, người còn lại để lượt sau', async (t) => {
  const f = fixture(t);
  let calls = 0;
  setPancakeTransport(async (url) => { calls++; return Response.json({ success: true, data: [cust(`k-${url.searchParams.get('assigned_user_id')}`, url.searchParams.get('assigned_user_id') ?? '', [])] }); });
  const state = emptyState();
  state.calls = { p: Array.from({ length: NOTES_BY_STAFF_CALLS_PER_HOUR - 2 }, () => now.getTime() / 1000 - 60) };
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], state, now);
  assert.equal(calls, 2);
  assert.equal(r.capped, true);
  assert.equal(r.staff, 2);
  assert.equal(state.calls.p.length, NOTES_BY_STAFF_CALLS_PER_HOUR);
  assert.ok(state.at['p:a'] && state.at['p:b'] && !state.at['p:c'] && !state.at['p:d']);
  // Quá 60 phút kể từ các lượt gọi cũ: người chưa quét được quét.
  const r2 = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], state, new Date(now.getTime() + 61 * 60000));
  assert.equal(r2.capped, false);
  assert.ok(state.at['p:c'] && state.at['p:d']);
});

void test('ghi chú theo người: Pancake trả 429 thì gọi đúng một lượt rồi nghỉ hẳn 1 giờ; ngoài giờ không gọi', async (t) => {
  const f = fixture(t);
  let calls = 0;
  setPancakeTransport(async () => { calls++; return new Response('too many', { status: 429, headers: { 'retry-after': '0' } }); });
  const state = emptyState();
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now);
  assert.equal(r.throttled, true);
  assert.equal(r.staff, 0);
  const rest = Date.parse(state.slowUntil.p) - now.getTime();
  assert.ok(rest >= 3600000 && rest < 3610000);
  assert.equal(calls, 1);
  assert.equal(r.calls, 1);
  const before = calls;
  const night = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], emptyState(), new Date('2026-12-17T15:00:00Z'));
  assert.equal(night.calls, 0);
  assert.equal(calls, before);
});

void test('ghi chú theo người: người đang gọi quét 15 phút/lần khi còn dư lượt, hết dư thì về 30 phút', () => {
  const s = emptyState();
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  s.at = { 'p:goi': ago(NOTES_BY_STAFF_FAST_MIN), 'p:nghi': ago(NOTES_BY_STAFF_FAST_MIN) };
  s.hot = { 'p:goi': ago(20) };
  s.pages = { 'p:goi': 5, 'p:nghi': 5 };
  assert.deepEqual(notesByStaffDue('p', ['goi', 'nghi'], s, now), ['goi']);
  // Vòng 30 phút của mọi người: 2 × (5 + 40) = 90 lượt; quét dày thêm 2 × 5 = 10 lượt vừa đủ trần 100, thêm 1 trang là không đủ.
  s.pages['p:nghi'] = 40;
  assert.deepEqual([...notesByStaffFast('p', ['goi', 'nghi'], [], s, now)], ['goi']);
  s.pages['p:nghi'] = 41;
  assert.deepEqual([...notesByStaffFast('p', ['goi', 'nghi'], [], s, now)], []);
  // Người giữ khách cũng được trừ lượt trước khi cho quét dày.
  s.pages['p:nghi'] = 40;
  assert.deepEqual([...notesByStaffFast('p', ['goi', 'nghi'], ['giu'], s, now)], []);
  s.pages['p:nghi'] = 5;
  s.slowUntil = { p: new Date(now.getTime() + 60000).toISOString() };
  assert.deepEqual(notesByStaffDue('p', ['goi', 'nghi'], s, now, ['giu']), []);
});

void test('ghi chú theo người: khách do người ngoài CSKH giữ mà CSKH hay ghi chú thì được quét, xếp sau nhân viên CSKH', async (t) => {
  const f = fixture(t);
  const iso = '2026-12-16T03:00:00Z';
  const addNote = f.raw.prepare("INSERT INTO customer_notes (id,pos_id,customer_id,author_id,created_at,message,fetched_at) VALUES (?,'p',?,?,?,'ảo',?)");
  const addCust = f.raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,assigned_user_id,fetched_at) VALUES (?,'p',?,?,?)");
  for (const [owner, n] of [['sale1', 4], ['sale2', 2], ['cs2', 5]] as const) for (let i = 0; i < n; i++) {
    addCust.run(`p:${owner}-${i}`, `${owner}-${i}`, owner, iso);
    addNote.run(`${owner}-n${i}`, `${owner}-${i}`, 'cs1', iso, iso);
  }
  const asked: string[] = [];
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id')!;
    asked.push(uid);
    return Response.json({ success: true, data: [cust(`moi-${uid}`, uid, uid === 'sale1' ? [note('ghi-tren-khach-sale', '2026-12-17T02:30:00Z')] : [])] });
  });
  const state = await loadNotesByStaff(f.db);
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['cs1', 'cs2'], state, now);
  assert.deepEqual(asked, ['cs1', 'cs2', 'sale1']); // sale2 chỉ 2 khách, dưới ngưỡng
  assert.equal(r.newNotes, 1);
  assert.ok(noteIds(f).includes('ghi-tren-khach-sale'));
  // Danh sách người giữ khách dùng lại trong 1 giờ.
  f.raw.exec('DELETE FROM customer_notes');
  assert.deepEqual(await notesHolders(f.db, 'p', ['cs1', 'cs2'], state, new Date(now.getTime() + 59 * 60000)), ['sale1']);
  assert.deepEqual(await notesHolders(f.db, 'p', ['cs1', 'cs2'], state, new Date(now.getTime() + NOTES_HOLDER_EVERY_MIN * 60000)), []);
});

void test('ghi chú theo người: bị cắt giữa chừng thì lượt sau đọc tiếp trang đang dở', async (t) => {
  const f = fixture(t);
  const asked: string[] = [];
  const full = (p: string) => Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`t${p}-${i}`, 'cs1', i === 0 ? [note(`n${p}`, '2026-12-17T01:00:00Z')] : []));
  setPancakeTransport(async (url) => {
    const p = url.searchParams.get('page_number')!;
    asked.push(p);
    return Response.json({ success: true, data: p === '4' ? [cust('cuoi', 'cs1', [note('n4', '2026-12-17T01:00:00Z')])] : full(p) });
  });
  const state = emptyState();
  await syncNotesByStaff(f.db, shop, 'fake', ['cs1'], state, now, Infinity, 2);
  assert.deepEqual(asked, ['1', '2']);
  assert.equal(state.at['p:cs1'], undefined);
  assert.equal(state.next['p:cs1'].page, 3);
  await saveNotesByStaff(f.db, state);
  const again = await loadNotesByStaff(f.db);
  await syncNotesByStaff(f.db, shop, 'fake', ['cs1'], again, new Date(now.getTime() + 60000));
  assert.deepEqual(asked, ['1', '2', '3', '4']);
  assert.deepEqual(noteIds(f), ['n1', 'n2', 'n3', 'n4']);
  assert.equal(again.pages['p:cs1'], 4);
  assert.equal(again.next['p:cs1'], undefined);
});

// 23/12/2026: mỗi lượt 5 phút chỉ đủ giờ đọc vài trang, người đang gọi luôn đứng trước nên người ít ghi chú có thể mất lượt mãi.
void test('ghi chú theo người: mỗi lượt chỉ kịp vài trang thì vẫn không ai mất lượt', async (t) => {
  const f = fixture(t);
  // 30 người × 2 trang = 60 trang một vòng; mỗi lượt 18 giây (chừa 10 giây cho lượt gọi cuối), mỗi trang 2 giây = 5 trang. Chỉ người cuối danh sách không có ghi chú mới.
  const staff = Array.from({ length: 30 }, (_, i) => `u${String(i).padStart(2, '0')}`), quiet = 'u29';
  let clock = now.getTime();
  t.mock.method(Date, 'now', () => clock);
  setPancakeTransport(async (url) => {
    clock += 2000;
    const uid = url.searchParams.get('assigned_user_id') ?? '';
    if (Number(url.searchParams.get('page_number')) > 1) return Response.json({ success: true, data: [] });
    const fresh = uid === quiet ? [] : [note(`${uid}-${clock}`, new Date(clock).toISOString())];
    return Response.json({ success: true, data: Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${i}`, uid, i ? [] : fresh)) });
  });
  const state = emptyState();
  let worst = 0;
  for (let min = 0; min <= 240; min += 5) {
    const at = new Date(now.getTime() + min * 60000);
    clock = at.getTime();
    await syncNotesByStaff(f.db, shop, 'fake', staff, state, at, clock + 18000);
    for (const u of staff) worst = Math.max(worst, (at.getTime() - Date.parse(state.at[`p:${u}`] ?? now.toISOString())) / 60000);
  }
  assert.ok(worst <= 75, `trễ nhất ${worst} phút`);
});

void test('ghi chú theo người: một vòng tốn nhiều lượt gọi hơn trần thì giờ sau chạy tiếp từ người bị bỏ', async (t) => {
  const f = fixture(t);
  // 60 người × 2 trang = 120 lượt một vòng, trần 100. Người cuối danh sách không có ghi chú mới.
  const staff = Array.from({ length: 60 }, (_, i) => `u${String(i).padStart(2, '0')}`), quiet = 'u59';
  let clock = now, asked: string[] = [];
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id') ?? '';
    if (Number(url.searchParams.get('page_number')) > 1) return Response.json({ success: true, data: [] });
    asked.push(uid);
    const fresh = uid === quiet ? [] : [note(`${uid}-${clock.getTime()}`, clock.toISOString())];
    return Response.json({ success: true, data: Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${i}`, uid, i ? [] : fresh)) });
  });
  const state = emptyState();
  const r1 = await syncNotesByStaff(f.db, shop, 'fake', staff, state, clock);
  assert.ok(r1.capped && r1.calls === NOTES_BY_STAFF_CALLS_PER_HOUR && asked.length === 50);
  // Giờ sau: 10 người bị bỏ đi trước, rồi mới quay lại đầu danh sách.
  asked = [];
  clock = new Date(now.getTime() + 61 * 60000);
  await syncNotesByStaff(f.db, shop, 'fake', staff, state, clock);
  assert.deepEqual(asked.slice(0, 11), [...staff.slice(50), 'u00']);
  // Giờ thứ ba: người đang gọi không được chen trước người chưa kịp quét ở giờ thứ hai.
  asked = [];
  clock = new Date(now.getTime() + 122 * 60000);
  await syncNotesByStaff(f.db, shop, 'fake', staff, state, clock);
  assert.deepEqual(asked.slice(0, 10), staff.slice(40, 50));
});

void test('ghi chú theo người: 32 người, 59 trang, trần 100: sau giờ đầu không ai trễ quá 40 phút', async (t) => {
  const f = fixture(t);
  const staff = Array.from({ length: 32 }, (_, i) => `u${String(i).padStart(2, '0')}`), pages = (u: string) => (Number(u.slice(1)) < 27 ? 2 : 1);
  let clock = now;
  const perHour: Record<string, number> = {};
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id') ?? '', page = Number(url.searchParams.get('page_number'));
    const key = clock.toISOString().slice(0, 13);
    perHour[key] = (perHour[key] ?? 0) + 1;
    // Người cuối danh sách không có ghi chú mới, trang cuối trả danh sách trống.
    const fresh = uid === 'u31' ? [] : [note(`${uid}-${clock.getTime()}`, clock.toISOString())];
    return Response.json({ success: true, data: page < pages(uid) ? Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${i}`, uid, i ? [] : fresh)) : [] });
  });
  const state = emptyState();
  let worst = 0, most = 0;
  for (let min = 0; min <= 240; min += 5) {
    clock = new Date(now.getTime() + min * 60000);
    const r = await syncNotesByStaff(f.db, shop, 'fake', staff, state, clock, Infinity, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
    most = Math.max(most, r.calls);
    if (min >= 60) for (const u of staff) worst = Math.max(worst, (clock.getTime() - Date.parse(state.at[`p:${u}`] ?? now.toISOString())) / 60000);
  }
  assert.ok(worst <= 40, `trễ nhất ${worst} phút`);
  assert.ok(most <= NOTES_BY_STAFF_CALLS_PER_RUN, `một lượt gọi ${most} trang`);
  assert.ok(Math.max(...Object.values(perHour)) <= NOTES_BY_STAFF_CALLS_PER_HOUR);
});

void test('ghi chú theo người: người đọc lỗi mãi không chặn đầu hàng', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async (url) => url.searchParams.get('assigned_user_id') === 'loi'
    ? new Response('không', { status: 403 }) : Response.json({ success: true, data: [] }));
  const state = emptyState();
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'loi', 'z'], state, now);
  assert.equal(r.errors, 1);
  assert.deepEqual([r.due, r.staff, r.left], [3, 2, 1]);
  assert.deepEqual(notesByStaffDue('p', ['a', 'loi', 'z'], state, new Date(now.getTime() + 5 * 60000)), []);
  assert.ok(notesByStaffDue('p', ['a', 'loi', 'z'], state, new Date(now.getTime() + NOTES_BY_STAFF_EVERY_MIN * 60000)).includes('loi'));
});

void test('đồng bộ nền: hết quỹ giờ chung thì bước ghi chú theo người vẫn chạy bằng giờ riêng', async (t) => {
  const f = fixture(t);
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('sieu-vo-gao','POS ảo','1','connected',1);
    INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:a','sieu-vo-gao','a','Người ảo CSKH','CSKH',1,'2026-12-17'),('s:b','sieu-vo-gao','b','Người ảo 2 CSKH','CSKH',1,'2026-12-17')`);
  const asked: string[] = [];
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id');
    if (uid) asked.push(uid);
    return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
  });
  await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, now, 0, DEFAULT_BUDGET);
  assert.deepEqual(asked, ['a', 'b']);
  // Công tắc tắt vòng chốt ngày: chỉ tắt phần sau 18h00.
  const evening = new Date('2026-12-17T11:05:00Z'), run = (at: Date) => runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, at, 0, DEFAULT_BUDGET);
  asked.length = 0;
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','2026-12-17')");
  await run(evening);
  assert.deepEqual(asked, []);
  await run(new Date('2026-12-17T10:00:00Z'));
  assert.deepEqual(asked, ['a', 'b']);
  asked.length = 0;
  f.raw.exec("UPDATE app_settings SET value='0' WHERE key='notes_day_close_off'");
  await run(evening);
  assert.deepEqual(asked, ['a', 'b']);
});

void test('ghi chú theo người: người giữ khách 26 trang không chặn nhân viên CSKH và vẫn được đọc hết dần', async (t) => {
  const f = fixture(t);
  const staff = Array.from({ length: 31 }, (_, i) => `u${String(i).padStart(2, '0')}`), pages = (u: string) => (u === 'giu' ? 26 : Number(u.slice(1)) < 26 ? 2 : 1);
  let clock = now.getTime();
  t.mock.method(Date, 'now', () => clock);
  setPancakeTransport(async (url) => {
    clock += 6300; // đo thật 23/12: trung bình 6,3 giây một trang
    const uid = url.searchParams.get('assigned_user_id') ?? '', page = Number(url.searchParams.get('page_number'));
    return Response.json({ success: true, data: page < pages(uid) ? Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${page}-${i}`, uid, uid === 'giu' && page === 25 && i < 3 ? [note(`giu-${i}`, now.toISOString())] : [])) : [] });
  });
  const state = emptyState();
  const logs = t.mock.method(console, 'log', () => {});
  let worst = 0, holderDone = 0, longest = 0, half = '';
  for (let min = 0; min <= 240; min += 5) {
    const at = new Date(now.getTime() + min * 60000);
    clock = at.getTime();
    // Danh sách người giữ khách cố định trong test.
    state.holders.p = { at: at.toISOString(), ids: ['giu'] };
    const r = await syncNotesByStaff(f.db, shop, 'fake', staff, state, at, clock + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
    if (!half && r.holderPages) half = r.holderPages;
    if (state.at['p:giu']) assert.ok(r.oldestMin <= 50, 'số trễ của CSKH không lẫn người giữ khách');
    longest = Math.max(longest, clock - at.getTime());
    if (!holderDone && state.at['p:giu']) holderDone = min;
    if (min >= 60) for (const u of staff) worst = Math.max(worst, (at.getTime() - Date.parse(state.at[`p:${u}`] ?? now.toISOString())) / 60000);
  }
  t.diagnostic(`CSKH trễ nhất ${worst} phút, người giữ khách xong sau ${holderDone} phút, lượt dài nhất ${longest} ms`);
  assert.ok(worst <= 50, `CSKH trễ nhất ${worst} phút`);
  assert.ok(holderDone > 0 && holderDone <= 150, `người giữ khách đọc hết sau ${holderDone} phút`);
  assert.ok(longest <= NOTES_BY_STAFF_STEP_MS + 6300, `một lượt chạy ${longest} ms`);
  assert.match(half, /^\d+\/\?$/); // lần đầu chưa biết người đó có mấy trang
  // Đọc xong 26 trang: một dòng số ghi chú theo trang, đủ 26 số dù đọc qua nhiều lượt.
  const line = logs.mock.calls.map((c) => String(c.arguments[0])).find((x) => x.includes('/giu: 26 trang'));
  assert.equal(line?.split('theo trang ')[1], Array.from({ length: 26 }, (_, i) => (i === 24 ? 3 : 0)).join(' '));
  // Đọc nhiều lượt: mốc "đủ tới" là lúc bắt đầu, không phải lúc đọc xong.
  assert.ok(state.from!['p:giu'] < state.at['p:giu']);
});

void test('ghi chú theo người: bị cắt hai lần hay đọc xong muộn thì mốc "đủ tới" vẫn là lúc bắt đầu đọc trang 1', async (t) => {
  const f = fixture(t), start = now.getTime(), c = timed(t, start, 9000, (uid, page) => (uid === 'a' && page < 10 ? fullPage(uid, page) : empty()));
  let state = emptyState();
  for (const min of [0, 5, 10]) { c.t = start + min * 60000; state = await viaTable(f, c.t, ['a', 'b']); }
  assert.deepEqual(c.asked, ['a:1', 'a:2', 'a:3', 'a:4', 'b:1', 'a:5', 'a:6', 'a:7', 'a:8', 'a:9', 'a:10']);
  assert.deepEqual([state.from?.['p:a'], state.from?.['p:b']], [now.toISOString(), now.toISOString()]);
});

void test('ghi chú theo người: "đủ tới" là mốc bắt đầu quét cũ nhất, thiếu một người hoặc mốc hôm trước thì chưa rõ', () => {
  const s = emptyState();
  s.from = { 'p:a': '2026-12-17T02:30:00.000Z', 'p:b': '2026-12-17T02:10:00.000Z', 'p:c': '2026-12-16T10:00:00.000Z' };
  assert.equal(notesFullUntil('p', ['a', 'b'], s, now), '2026-12-17T02:10:00.000Z');
  assert.equal(notesFullUntil('p', ['a', 'c'], s, now), null);
  assert.equal(notesFullUntil('p', ['a', 'moi'], s, now), null);
  assert.equal(notesFullUntil('p', [], s, now), null);
});

void test('vòng chốt ngày: sau 18h mỗi người quét đúng một lần bắt đầu sau 18h, đủ người mới chốt, sau đó và sau 21h30 không gọi gì', async (t) => {
  const f = fixture(t);
  const staff = Array.from({ length: 31 }, (_, i) => `u${String(i).padStart(2, '0')}`), pages = (u: string) => (u === 'giu' ? 26 : u === 'giu2' ? 4 : u === 'giu3' ? 3 : Number(u.slice(1)) < 26 ? 2 : 1);
  const six = Date.parse('2026-12-17T11:00:00Z');
  assert.equal(notesDayCloseStart(new Date(six + 3600000)), '2026-12-17T11:00:00.000Z');
  let clock = six, block = true;
  t.mock.method(Date, 'now', () => clock);
  const logs = t.mock.method(console, 'log', () => {});
  const firstPages: string[] = [];
  let calls = 0;
  setPancakeTransport(async (url) => {
    clock += 6300; calls++;
    const uid = url.searchParams.get('assigned_user_id') ?? '', page = Number(url.searchParams.get('page_number'));
    if (uid === 'u05' && block) return new Response('không', { status: 403 });
    if (page === 1) firstPages.push(uid);
    return Response.json({ success: true, data: page < pages(uid) ? Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${page}-${i}`, uid, [])) : [] });
  });
  const state = emptyState();
  // Mọi người vừa quét lúc 17h55; người giữ khách đang dở ở trang 20 từ trước 18h: phải đọc lại từ đầu.
  for (const u of [...staff, 'giu', 'giu2', 'giu3']) { state.at[`p:${u}`] = '2026-12-17T10:55:00.000Z'; (state.from ??= {})[`p:${u}`] = '2026-12-17T10:55:00.000Z'; }
  state.next['p:giu'] = { page: 20, at: '2026-12-17T10:55:00.000Z', from: '2026-12-17T10:00:00.000Z' };
  const run = async (min: number) => {
    const at = new Date(six + min * 60000);
    clock = at.getTime();
    state.holders.p = { at: at.toISOString(), ids: ['giu', 'giu2', 'giu3'] };
    return syncNotesByStaff(f.db, shop, 'fake', staff, state, at, clock + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
  };
  let min = 0;
  for (; min < 60; min += 5) { await run(min); assert.ok(calls <= NOTES_BY_STAFF_CALLS_PER_HOUR); }
  // u05 đọc lỗi suốt: chưa được chốt.
  assert.equal(notesClosedAt('p', state, new Date(six + min * 60000)), null);
  block = false;
  for (; min < 210 && !notesClosedAt('p', state, new Date(six + min * 60000)); min += 5) await run(min);
  t.diagnostic(`chốt sau ${min} phút, ${calls} lượt gọi`);
  assert.ok(min <= 80, `chốt sau ${min} phút`);
  assert.deepEqual([...firstPages].sort(), [...staff, 'giu', 'giu2', 'giu3'].sort(), 'mỗi người đọc từ trang 1 đúng một lần');
  assert.ok(Object.values(state.from!).every((x) => x >= '2026-12-17T11:00:00.000Z'));
  assert.equal(logs.mock.calls.filter((c) => String(c.arguments[0]).startsWith('vòng chốt ngày p xong')).length, 1);
  // Đã chốt: không gọi thêm. Hôm sau và sau 21h30: chưa chốt / không gọi.
  const before = calls;
  await run(min + 5);
  await run(211);
  assert.equal(calls, before);
  assert.equal(notesClosedAt('p', state, new Date(six + 86400000 - 3600000)), null);
  await saveNotesByStaff(f.db, state);
  assert.equal((await loadNotesByStaff(f.db)).closed!.p, state.closed!.p);
});

void test('vòng chốt ngày: gặp 429 thì nghỉ một giờ, không coi là đã chốt', async (t) => {
  const f = fixture(t);
  let calls = 0;
  setPancakeTransport(async () => { calls++; return new Response('nhiều quá', { status: 429, headers: { 'retry-after': '0' } }); });
  const state = emptyState(), six = Date.parse('2026-12-17T11:00:00Z');
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, new Date(six));
  const before = calls;
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, new Date(six + 5 * 60000));
  assert.equal(calls, before);
  assert.equal(notesClosedAt('p', state, new Date(six + 5 * 60000)), null);
});

/** Đếm lượt HTTP thật theo giờ gọi. `ms`: mỗi lượt mất bao lâu. */
function timed(t: Parameters<typeof fixture>[0] & { mock: { method: typeof import('node:test').mock.method } }, startMs: number, ms: number, answer: (uid: string, page: number, at: number) => Response) {
  const c = { t: startMs, http: [] as number[], asked: [] as string[] };
  t.mock.method(Date, 'now', () => c.t);
  setPancakeTransport(async (url) => {
    const at = c.t, uid = url.searchParams.get('assigned_user_id') ?? '', page = Number(url.searchParams.get('page_number'));
    c.http.push(at); c.asked.push(`${uid}:${page}`); c.t += ms;
    return answer(uid, page, at);
  });
  return c;
}
/** Nhiều lượt nhất trong 60 phút bất kỳ. */
const busiestHour = (http: number[]) => Math.max(0, ...http.map((a) => http.filter((b) => b >= a && b < a + 3600000).length));
const fullPage = (uid: string, page: number) => Response.json({ success: true, data: Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${page}-${i}`, uid, [])) });
const empty = () => Response.json({ success: true, data: [] });

void test('ghi chú theo người: Pancake lỗi 503, 429 hay rớt mạng thì mỗi trang đúng một lượt HTTP, không tự thử lại', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  let http = 0;
  for (const [status, people, want] of [[503, ['a', 'b'], 2], [429, ['a', 'b'], 1], [0, ['a', 'b'], 2]] as const) {
    http = 0;
    setPancakeTransport(async () => { http++; if (!status) throw new Error('rớt mạng'); return new Response('lỗi', { status, headers: { 'retry-after': '0' } }); });
    const r = await syncNotesByStaff(f.db, shop, 'fake', people, emptyState(), now);
    assert.equal(http, want, `mã ${status}`);
    assert.equal(r.calls, http, 'số ghi sổ bằng số HTTP thật');
  }
  // Bước khác của đồng bộ vẫn thử lại như cũ.
  http = 0;
  setPancakeTransport(async () => { http++; return new Response('lỗi', { status: 503 }); });
  await assert.rejects(listCustomersPage('1', 'fake', {}));
  assert.equal(http, 3);
});

for (const [label, startIso, everyMin, gap] of [
  ['mở cửa 7h30, 5 phút một lượt', '2026-12-17T00:30:00Z', 5, 0],
  ['mở cửa 7h30, 1 phút một lượt', '2026-12-17T00:30:00Z', 1, 0],
  ['im 40 phút giữa buổi rồi chạy lại', '2026-12-17T02:20:00Z', 5, 40],
] as const) {
  void test(`ghi chú theo người: 60 phút bất kỳ không quá trần (${label})`, async (t) => {
    const f = fixture(t);
    const start = Date.parse(startIso), staff = Array.from({ length: 80 }, (_, i) => `u${i}`);
    const c = timed(t, start, 1500, (uid, page) => (page === 1 ? fullPage(uid, page) : empty()));
    const state = emptyState();
    let most = 0;
    for (let min = 0; min <= 150; min += everyMin) {
      if (gap && min >= 30 && min < 30 + gap) continue;
      const at = start + min * 60000, before = c.http.length;
      if (c.t > at) continue; // lượt trước còn chạy
      c.t = at;
      await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(at), at + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
      most = Math.max(most, c.http.length - before);
    }
    const busiest = busiestHour(c.http);
    t.diagnostic(`60 phút dày nhất ${busiest} lượt`);
    assert.ok(busiest <= NOTES_BY_STAFF_CALLS_PER_HOUR && busiest >= 80, `60 phút dày nhất ${busiest} lượt`);
    assert.equal(most, 8);
  });
}

void test('ghi chú theo người: trần giữ được khi không giới hạn theo lượt, giờ gọi tính lúc gọi thật chứ không phải lúc bắt đầu lượt', async (t) => {
  const f = fixture(t);
  const start = Date.parse('2026-12-17T01:59:00Z'), staff = Array.from({ length: 300 }, (_, i) => `u${i}`);
  const c = timed(t, start, 20000, () => empty()); // 100 lượt kéo dài 33 phút, vắt qua giờ mới
  const state = emptyState();
  for (let min = 0; min <= 180; min += 5) { const at = start + min * 60000; if (c.t > at) continue; c.t = at; await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(at)); }
  assert.equal(busiestHour(c.http), NOTES_BY_STAFF_CALLS_PER_HOUR);
});

void test('ghi chú theo người: giữ chỗ lưu trước khi gọi, web tắt giữa chừng thì lượt sau vẫn tính', async (t) => {
  const f = fixture(t);
  const start = now.getTime();
  let saved: NotesByStaffState | null = null;
  setPancakeTransport(async () => { saved ??= await loadNotesByStaff(f.db); return empty(); });
  await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], await loadNotesByStaff(f.db), now, Infinity, undefined, 8);
  // `saved` là sổ trong bảng ở lúc gọi lượt đầu tiên, cũng là thứ web đọc lại nếu tắt ngay sau đó.
  assert.equal(saved!.hold!.p.n, 8);
  const people = Array.from({ length: 200 }, (_, i) => `n${i}`);
  const r = await syncNotesByStaff(f.db, shop, 'fake', people, saved!, new Date(start + 5 * 60000));
  assert.equal(r.calls, NOTES_BY_STAFF_CALLS_PER_HOUR - 8);
  // Lưu giữ chỗ lỗi: không gọi lượt nào.
  let http = 0;
  setPancakeTransport(async () => { http++; return empty(); });
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON app_settings BEGIN SELECT RAISE(ABORT,'khoá ghi'); END; CREATE TRIGGER chan2 BEFORE UPDATE ON app_settings BEGIN SELECT RAISE(ABORT,'khoá ghi'); END;");
  const state = emptyState();
  await assert.rejects(syncNotesByStaff(f.db, shop, 'fake', many(30), state, now, Infinity, undefined, 8));
  assert.equal(http, 0);
  // Chưa gọi lượt nào thì không để lại chỗ giữ, POS cũng không nghỉ: gỡ khoá là chạy lại đủ 8 lượt.
  assert.deepEqual([state.hold ?? {}, state.rest ?? {}], [{}, {}]);
  f.raw.exec('DROP TRIGGER chan; DROP TRIGGER chan2');
  assert.equal((await syncNotesByStaff(f.db, shop, 'fake', many(30), state, new Date(start + 60000), Infinity, undefined, 8)).calls, 8);
});

void test('ghi chú theo người: sau 429 nghỉ hẳn kể cả ban ngày, hết nghỉ thì 60 phút đầu mỗi lượt nhiều nhất 4 lượt gọi', async (t) => {
  const f = fixture(t);
  const start = now.getTime(), staff = Array.from({ length: 60 }, (_, i) => `u${i}`);
  t.mock.method(console, 'warn', () => {});
  const c = timed(t, start, 1000, (_u, _p, at) => (at === start ? new Response('nhiều quá', { status: 429, headers: { 'retry-after': '0' } }) : empty()));
  const state = emptyState(), perRun: Record<number, number> = {};
  for (let min = 0; min <= 150; min += 5) {
    c.t = start + min * 60000;
    const before = c.http.length;
    await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(c.t), c.t + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
    perRun[min] = c.http.length - before;
  }
  assert.equal(perRun[0], 1);
  for (let m = 5; m < 60; m += 5) assert.equal(perRun[m], 0, `phút ${m} phải nghỉ`);
  // 429 trả về ở giây thứ 1 nên lượt phút 60 vẫn còn nghỉ.
  for (let m = 65; m <= 120; m += 5) assert.equal(perRun[m], 4, `phút ${m}`);
  assert.equal(perRun[125], 8);
});

for (const [label, iso] of [['18h00', '2026-12-17T10:59:58Z'], ['21h30', '2026-12-17T14:29:58Z']] as const) {
  void test(`ghi chú theo người: lượt bắt đầu ngay trước ${label} dừng gọi khi đồng hồ sang ${label}`, async (t) => {
    const f = fixture(t);
    const start = Date.parse(iso), edge = start + 2000;
    const c = timed(t, start, 1500, () => empty());
    await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], emptyState(), new Date(start), start + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
    assert.equal(c.http.length, 2);
    assert.ok(c.http.every((x) => x < edge));
  });
}

void test('đồng bộ nền: bước trước chạy lâu quá giờ đóng thì bước ghi chú không gọi nữa', async (t) => {
  const f = fixture(t);
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('sieu-vo-gao','POS ảo','1','connected',1);
    INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:a','sieu-vo-gao','a','Người ảo CSKH','CSKH',1,'2026-12-17')`);
  const start = Date.parse('2026-12-17T14:29:30Z'), asked: string[] = [];
  let clock = start;
  t.mock.method(Date, 'now', () => clock);
  setPancakeTransport(async (url) => { const u = url.searchParams.get('assigned_user_id'); if (u) asked.push(u); clock += 40000; return Response.json({ success: true, data: [], shops: [], total_entries: 0 }); });
  await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date(start), 0, DEFAULT_BUDGET);
  assert.ok(clock > start + 30000, 'các bước trước đã chạy quá 21h30');
  assert.deepEqual(asked, []);
});

void test('vòng chốt ngày: người đọc lỗi suốt tới 21h30 xếp sau người giữ khách, 15 phút thử một lần, không chốt và có cảnh báo', async (t) => {
  const f = fixture(t);
  const six = Date.parse('2026-12-17T11:00:00Z'), staff = ['a', 'loi1', 'loi2', 'loi3', 'loi4', 'loi5', 'z'];
  const warns = t.mock.method(console, 'warn', () => {});
  const c = timed(t, six, 1000, (uid) => (uid.startsWith('loi') ? new Response('không', { status: 403 }) : empty()));
  const state = emptyState();
  state.holders.p = { at: new Date(six).toISOString(), ids: ['giu'] };
  for (let min = 0; min < 210; min += 5) {
    c.t = six + min * 60000;
    state.holders.p.at = new Date(c.t).toISOString();
    await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(c.t), c.t + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
    warnNotesNotClosed('p', staff, state, new Date(c.t));
  }
  for (const u of ['a', 'z', 'giu']) assert.equal(c.asked.filter((x) => x === `${u}:1`).length, 1, `${u} đọc đúng một lần`);
  assert.ok(c.asked.indexOf('giu:1') < c.asked.lastIndexOf('loi1:1'));
  const tries = c.http.filter((_, i) => c.asked[i] === 'loi1:1');
  assert.ok(tries.length >= 10 && tries.slice(1).every((x, i) => x - tries[i] >= 14 * 60000));
  assert.equal(notesClosedAt('p', state, new Date(c.t)), null);
  const last = warns.mock.calls.map((x) => String(x.arguments[0])).filter((x) => x.includes('CHƯA xong'));
  assert.equal(last.length, 1);
  assert.match(last[0], /còn 5 người: loi1, loi2, loi3, loi4, loi5/);
});

void test('vòng chốt ngày: ghi bảng lỗi một lần thì chưa ghi mốc, lượt sau đọc lại rồi mới chốt', async (t) => {
  const f = fixture(t);
  const six = Date.parse('2026-12-17T11:00:00Z');
  const c = timed(t, six, 1000, (uid) => Response.json({ success: true, data: [cust(`k-${uid}`, uid, [note(`n-${uid}`, '2026-12-17T10:30:00Z')])] }));
  const state = emptyState(), run = (min: number) => { c.t = six + min * 60000; return syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, new Date(c.t), Infinity, undefined, 8); };
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  await assert.rejects(run(0));
  assert.deepEqual([state.at, state.from ?? {}, state.closed ?? {}], [{}, {}, {}]);
  assert.equal(state.calls!.p.length, 2, 'lượt gọi vẫn được đếm');
  f.raw.exec('DROP TRIGGER chan');
  // Ghi lỗi thì POS nghỉ 15 phút, không đọc lại đúng nhóm này ở từng lượt.
  const before = c.http.length;
  await run(5); await run(10);
  assert.equal(c.http.length, before);
  const r = await run(16);
  assert.deepEqual(noteIds(f), ['n-a', 'n-b']);
  assert.ok(r.closed && notesClosedAt('p', state, new Date(c.t)));
});

void test('ghi chú theo người: Pancake bỏ qua bộ lọc thì không tính là đã đọc đủ, vòng chốt không chốt', async (t) => {
  const f = fixture(t);
  const warns = t.mock.method(console, 'warn', () => {});
  const six = Date.parse('2026-12-17T11:00:00Z');
  const c = timed(t, six, 1000, (uid) => Response.json({ success: true, data: [cust('k', uid === 'la' ? 'nguoi-khac' : uid, [])] }));
  const state = emptyState();
  for (let min = 0; min < 30; min += 5) { c.t = six + min * 60000; await syncNotesByStaff(f.db, shop, 'fake', ['a', 'la'], state, new Date(c.t), Infinity, undefined, 8); }
  assert.ok(state.from!['p:a'] && !state.from!['p:la']);
  assert.equal(c.asked.filter((x) => x === 'la:1').length, 2);
  assert.equal(notesClosedAt('p', state, new Date(c.t)), null);
  assert.ok(warns.mock.calls.some((x) => String(x.arguments[0]).includes('/la: Pancake trả')));
});

void test('ghi chú theo người: nhân viên dùng hết giờ thì người giữ khách vẫn được một trang', async (t) => {
  const f = fixture(t);
  const c = timed(t, now.getTime(), 9000, () => empty());
  const state = emptyState();
  state.holders.p = { at: now.toISOString(), ids: ['giu'] };
  // 35 giây, mỗi trang 9 giây: nhân viên chỉ bắt đầu lượt gọi tới giây 15, còn chỗ cho người giữ khách.
  await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], state, now, now.getTime() + 35000, undefined, 8);
  assert.deepEqual(c.asked, ['a:1', 'b:1', 'giu:1']);
});

void test('ghi chú theo người: sổ quét hỏng thì ghi log, bản lưu cũ chưa có giờ gọi thì lấy số đếm theo giờ', async (t) => {
  const f = fixture(t);
  const errors = t.mock.method(console, 'error', () => {});
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_by_staff_v1','{hỏng','2026-12-17')");
  await loadNotesByStaff(f.db);
  assert.equal(errors.mock.callCount(), 1);
  setPancakeTransport(async () => empty());
  const state = emptyState();
  state.hour.p = { key: '2026-12-17T10', calls: 95 };
  const r = await syncNotesByStaff(f.db, shop, 'fake', Array.from({ length: 20 }, (_, i) => `u${i}`), state, new Date(now.getTime() + 70 * 60000));
  assert.equal(r.calls, 5);
});

void test('ghi chú theo người: 429 kèm Retry-After dài hơn 1 giờ thì nghỉ theo Pancake, tối đa 6 giờ', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime();
  let header: string | null = null;
  timed(t, start, 0, () => new Response('nhiều quá', { status: 429, headers: header === null ? {} : { 'retry-after': header } }));
  for (const [value, minutes] of [[null, 60], ['30', 60], ['7200', 120], [new Date(start + 3 * 3600000).toUTCString(), 180], ['999999', 360], ['linh tinh', 60], ['-5', 60], ['7200, 7200', 120]] as const) {
    header = value;
    const state = emptyState();
    await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now);
    assert.equal((Date.parse(state.slowUntil.p) - start) / 60000, minutes, `Retry-After ${value}`);
  }
});

for (const [label, ms, status] of [['mỗi lượt gọi 1 giây', 1000, 200], ['lượt lỗi trả về trong vài chục mili giây', 30, 403]] as const) {
  void test(`ghi chú theo người: 60 phút đo theo mili giây thật không quá trần (${label})`, async (t) => {
    const f = fixture(t);
    t.mock.method(console, 'warn', () => {});
    const start = Date.parse('2026-12-17T02:00:00.400Z'), staff = Array.from({ length: 200 }, (_, i) => `u${i}`);
    // Lỗi xen kẽ thành công để chốt chặn 3 lỗi liền không dừng lượt.
    let n = 0;
    const c = timed(t, start, ms, () => (status === 200 || n++ % 3 === 0 ? empty() : new Response('không', { status })));
    const state = emptyState();
    const run = async (at: number) => { c.t = at; const before = c.http.length; await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(at), at + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN); return c.http.length - before; };
    for (let k = 0; k <= 14; k++) await run(start + k * 240000);
    assert.equal(c.http.length, NOTES_BY_STAFF_CALLS_PER_HOUR);
    assert.equal(await run(Date.parse('2026-12-17T03:00:00.200Z')), 0);
    for (let k = 1; k <= 60; k++) await run(Date.parse('2026-12-17T03:00:00.200Z') + k * 60000);
    assert.ok(busiestHour(c.http) <= NOTES_BY_STAFF_CALLS_PER_HOUR, `60 phút dày nhất ${busiestHour(c.http)} lượt`);
  });
}

void test('ghi chú theo người: 429 thì lưu mốc nghỉ ngay, web tắt trước cuối bước vẫn nghỉ đủ 60 phút', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime();
  const c = timed(t, start, 1000, () => new Response('nhiều quá', { status: 429 }));
  const state = await loadNotesByStaff(f.db);
  await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now, Infinity, undefined, 8);
  // Không gọi saveNotesByStaff cuối bước, như khi web tắt: nạp lại sổ từ bảng.
  const again = await loadNotesByStaff(f.db);
  assert.ok(Date.parse(again.slowUntil.p) >= start + 3600000);
  for (const min of [10, 59]) { c.t = start + min * 60000; await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], again, new Date(c.t), Infinity, undefined, 8); }
  assert.equal(c.http.length, 1);
});

for (const [label, iso] of [['ban ngày', '2026-12-17T03:00:00Z'], ['vòng chốt', '2026-12-17T11:00:00Z']] as const) {
  void test(`ghi chú theo người: Pancake lỗi toàn bộ khi ai cũng đã có dấu lỗi thì lượt 5 phút nào cũng đúng 4 lượt gọi (${label})`, async (t) => {
    const f = fixture(t);
    t.mock.method(console, 'warn', () => {});
    const start = Date.parse(iso), staff = Array.from({ length: 31 }, (_, i) => `u${i}`), state = emptyState();
    state.fail = Object.fromEntries(staff.map((u) => [`p:${u}`, new Date(start - 3600000).toISOString()]));
    const c = timed(t, start, 500, () => new Response('không', { status: 403 }));
    const perRun: number[] = [];
    for (let min = 0; min < 120; min += 5) {
      c.t = start + min * 60000;
      const before = c.http.length;
      await syncNotesByStaff(f.db, shop, 'fake', staff, state, new Date(c.t), c.t + NOTES_BY_STAFF_STEP_MS, undefined, NOTES_BY_STAFF_CALLS_PER_RUN);
      perRun.push(c.http.length - before);
    }
    // Đúng 4 ở mọi lượt: lịch 5 phút không lượt nào bị bỏ vì nghỉ sau lỗi liền.
    assert.deepEqual(perRun, Array.from({ length: 24 }, () => 4));
    assert.deepEqual(state.slowUntil, {});
  });
}

const people = (n: number) => Array.from({ length: n }, (_, i) => `u${String(i).padStart(3, '0')}`);
/** Nhiều lượt nhất trong 60 phút, tính cả hai đầu. */
const busiestHourClosed = (http: number[]) => Math.max(0, ...http.map((a) => http.filter((b) => b >= a && b <= a + 3600000).length));
for (const late of [3000, 4000, 4900]) {
  void test(`ghi chú theo người: giờ truyền vào chậm ${late} ms so với giờ gọi thật thì 60 phút dày nhất vẫn không quá trần`, async (t) => {
    const f = fixture(t), start = now.getTime(), c = timed(t, start, 1000, () => empty()), state = emptyState(), all = people(200);
    // Mỗi lượt 8 người mới, để lượt nào cũng còn người tới hạn.
    const run = async (i: number, at: number, lag: number) => { c.t = at; await syncNotesByStaff(f.db, shop, 'fake', all.slice(i * 8, i * 8 + 8), state, new Date(at - lag), Infinity, undefined, 8); };
    for (let i = 0; i < 15; i++) await run(i, start + i * 240000, late);
    assert.equal(c.http.length, 100);
    await run(15, start + 3600000, 0);
    assert.equal(c.http.length, 100);
    assert.ok(busiestHourClosed(c.http) <= 100);
  });
}

type SlowRead = 'câu đọc nhân viên' | 'câu đọc công tắc' | 'câu đọc sổ' | 'câu đọc cửa hàng';
/** Đồng bộ nền với một POS ảo; `c.wait`: câu đọc `slow` phải chờ bao lâu. */
function slowBackground(t: Parameters<typeof timed>[0], n: number, startMs: number, reply: () => Response = empty, slow: SlowRead = 'câu đọc nhân viên') {
  const f = fixture(t), c = { t: startMs, wait: 0, http: [] as number[], asked: [] as string[] };
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('sieu-vo-gao','POS ảo','1','connected',1)`);
  for (const u of people(n)) f.raw.exec(`INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:${u}','sieu-vo-gao','${u}','Người ảo ${u} CSKH','CSKH',1,'2026-12-17')`);
  t.mock.method(Date, 'now', () => c.t);
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id');
    if (uid) { c.http.push(c.t); c.asked.push(`${uid}:${url.searchParams.get('page_number')}`); c.t += 1000; return reply(); }
    return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
  });
  const prepare = f.db.prepare.bind(f.db);
  t.mock.method(f.db, 'prepare', (sql: string) => {
    if (slow === 'câu đọc nhân viên' && sql.includes('SELECT DISTINCT pos_id, user_id')) c.t += c.wait;
    if (slow === 'câu đọc cửa hàng' && sql.includes('FROM pos_shops WHERE enabled=1')) c.t += c.wait;
    const st = prepare(sql);
    if (slow === 'câu đọc nhân viên' || slow === 'câu đọc cửa hàng' || !sql.startsWith('SELECT value FROM app_settings')) return st;
    const bind = st.bind.bind(st), key = slow === 'câu đọc sổ' ? 'notes_by_staff_v1' : 'notes_day_close_off';
    st.bind = (...args) => { if (args[0] === key) c.t += c.wait; return bind(...args); };
    return st;
  });
  const run = async (at: number, wait: number) => { c.t = at; c.wait = wait; await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date(at), 0, DEFAULT_BUDGET); };
  return { c, f, run };
}

for (const [slow, wait] of [
  ...[3000, 5000, 5001, 7000, 8000, 10000].map((w) => ['câu đọc nhân viên', w] as const),
  ...(['câu đọc công tắc', 'câu đọc sổ', 'câu đọc cửa hàng'] as const).flatMap((s) => [5001, 7000, 8000, 10000].map((w) => [s, w] as const)),
]) {
  void test(`đồng bộ nền: ${slow} chờ ${wait} ms thì sổ vẫn ghi đúng giờ gọi thật, 60 phút dày nhất không quá trần`, async (t) => {
    const start = now.getTime(), { c, f, run } = slowBackground(t, 200, start, empty, slow);
    await run(start, wait);
    assert.equal(c.http[0], start + wait);
    assert.deepEqual((await loadNotesByStaff(f.db)).calls?.['sieu-vo-gao'], c.http.map((x) => Math.ceil(x / 1000)));
    for (let i = 1; i < 15; i++) await run(start + i * 240000, 0);
    assert.equal(c.http.length, 100);
    await run(c.http[0] + 3600000, 0);
    assert.ok(busiestHourClosed(c.http) <= 100, `60 phút dày nhất ${busiestHourClosed(c.http)} lượt`);
    assert.equal(c.http.length, 100);
  });
}

void test('đồng bộ nền: câu đọc nhân viên chờ 10 giây thì mốc nghỉ 429 vẫn đủ 60 phút tính từ lúc nhận 429', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime(), { c, f, run } = slowBackground(t, 3, start, () => new Response('nhiều quá', { status: 429 }));
  await run(start, 10000);
  assert.equal(c.http.length, 1);
  assert.ok(Date.parse((await loadNotesByStaff(f.db)).slowUntil['sieu-vo-gao']) >= c.http[0] + 1000 + 3600000);
});

void test('đồng bộ nền: sang 18h00 trong lúc chờ đọc bảng thì lượt đó không gọi khi công tắc tắt vòng chốt đang bật', async (t) => {
  const six = Date.parse('2026-12-17T11:00:00Z'), { c, f, run } = slowBackground(t, 3, six);
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','2026-12-17')");
  await run(six - 2000, 7000);
  assert.deepEqual(c.http, []);
  await run(six - 60000, 7000);
  assert.equal(c.http.length, 3);
  // Sau 18h00, công tắc tắt vòng chốt đang bật: vẫn không gọi.
  c.http.length = 0;
  await run(six + 300000, 0);
  assert.deepEqual(c.http, []);
  // Gỡ công tắc: vào vòng chốt, đủ người.
  f.raw.exec("UPDATE app_settings SET value='0' WHERE key='notes_day_close_off'");
  await run(six + 600000, 0);
  const state = await loadNotesByStaff(f.db), start = new Date(six).toISOString();
  assert.equal(c.http.length, 3);
  assert.deepEqual(state.closeCalls?.['sieu-vo-gao'], { from: start, calls: 3 });
  assert.equal(Object.keys(state.from ?? {}).length, 3);
  assert.ok(Object.values(state.from ?? {}).every((x) => x >= start) && (state.closed?.['sieu-vo-gao'] ?? '') >= start);
});

void test('đồng bộ nền: sang 18h00 trong lúc chờ đọc bảng, vòng chốt không bị tắt thì lượt đó chạy luôn vòng chốt', async (t) => {
  const six = Date.parse('2026-12-17T11:00:00Z'), { c, f, run } = slowBackground(t, 3, six), start = new Date(six).toISOString();
  const seed = emptyState(), before = new Date(six - 600000).toISOString();
  seed.next['sieu-vo-gao:u001'] = { page: 2, at: before, from: before };
  await saveNotesByStaff(f.db, seed);
  await run(six - 2000, 7000);
  assert.deepEqual(c.http, [5000, 6000, 7000].map((x) => six + x));
  assert.deepEqual([...c.asked].sort((a, b) => a.localeCompare(b)), ['u000:1', 'u001:1', 'u002:1']);
  const state = await loadNotesByStaff(f.db);
  assert.deepEqual(state.closeCalls?.['sieu-vo-gao'], { from: start, calls: 3 });
  assert.equal(Object.values(state.from ?? {}).filter((x) => x >= start).length, 3);
  assert.ok((state.closed?.['sieu-vo-gao'] ?? '') >= start);
});

void test('đồng bộ nền: sang 21h30 trong lúc chờ đọc bảng thì không gọi', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const end = Date.parse('2026-12-17T14:30:00Z'), { c, run } = slowBackground(t, 3, end);
  await run(end - 2000, 7000);
  assert.deepEqual(c.http, []);
  await run(end - 60000, 7000);
  assert.equal(c.http.length, 3);
});

/** Chạy một lượt đúng như sync.ts: đọc sổ từ bảng, quét, lưu lại (mỗi POS một lượt chạy song song khi có nhiều POS). */
async function viaTable(f: ReturnType<typeof emptyDb>, at: number, staff: readonly string[], posIds: readonly string[] = ['p']) {
  const state = await loadNotesByStaff(f.db);
  await Promise.all(posIds.map((id) => syncNotesDefault(f.db, { id, shop_id: '1' }, 'fake', staff, state, new Date(at), at + NOTES_BY_STAFF_STEP_MS).catch(() => null)));
  await saveNotesByStaff(f.db, state);
  return state;
}
const many = (n: number) => Array.from({ length: n }, (_, i) => `u${String(i).padStart(3, '0')}`);
const denied = (status: number) => new Response('không', { status });

for (const [label, everyMin, answer, callMs] of [
  ['1 phút một lượt', 1, 'ok', 1500], ['5 phút một lượt', 5, 'ok', 1500], ['503 suốt, 1 phút một lượt', 1, '503', 300], ['lượt gọi chậm rồi nhanh, 1 phút một lượt', 1, 'ok', 0],
] as const) {
  void test(`ghi chú theo người: trần 60 phút và phần mỗi 3 phút vẫn đúng khi sổ đọc lại từ bảng mỗi lượt (${label})`, async (t) => {
    const f = fixture(t);
    t.mock.method(console, 'warn', () => {});
    const start = Date.parse('2026-12-17T00:30:00Z');
    const c = { t: start, http: [] as number[] };
    t.mock.method(Date, 'now', () => c.t);
    setPancakeTransport(async () => { c.http.push(c.t); c.t += callMs || (c.t < start + 40 * 60000 ? 20000 : 1000); return answer === '503' ? denied(503) : empty(); });
    for (let min = 0; min <= 150; min += everyMin) { const at = start + min * 60000; if (c.t > at) continue; c.t = at; await viaTable(f, at, many(120)); }
    assert.ok(busiestHour(c.http) <= NOTES_BY_STAFF_CALLS_PER_HOUR, `60 phút dày nhất ${busiestHour(c.http)} lượt`);
    assert.ok(c.http.length > (answer === '503' ? 40 : 100));
    // Tính theo mili giây: 179 giây bất kỳ không quá một phần 8 lượt.
    assert.ok(Math.max(...c.http.map((a) => c.http.filter((b) => b >= a && b < a + 179000).length)) <= NOTES_BY_STAFF_CALLS_PER_RUN);
  });
}

void test('ghi chú theo người: 429 với sổ đọc lại từ bảng mỗi lượt vẫn nghỉ đủ rồi mới gọi lại 4 lượt', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime(), perRun: number[] = [];
  const c = timed(t, start, 1000, (_u, _p, at) => (at === start ? denied(429) : empty()));
  for (let min = 0; min <= 70; min += 5) { c.t = start + min * 60000; const n = c.http.length; await viaTable(f, c.t, many(40)); perRun.push(c.http.length - n); }
  assert.deepEqual(perRun, [1, ...Array.from({ length: 12 }, () => 0), 4, 4]);
});

void test('ghi chú theo người: một POS gặp 429 thì mọi POS cùng nghỉ, kể cả POS đang chạy song song', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime();
  const c = { t: start, http: [] as string[] };
  t.mock.method(Date, 'now', () => c.t);
  setPancakeTransport(async (url) => { const uid = url.searchParams.get('assigned_user_id')!; const nth = c.http.push(uid); c.t += 1000; await new Promise((r) => { setImmediate(r); }); return nth === 2 ? denied(429) : empty(); });
  await viaTable(f, start, many(20), ['p', 'q']);
  assert.equal(c.http.length, 3, 'hai lượt đầu và một lượt đã đi trước khi 429 về');
  const n = c.http.length;
  for (const min of [5, 30, 59]) { c.t = start + min * 60000; await viaTable(f, c.t, many(20), ['p', 'q']); }
  assert.equal(c.http.length, n);
  c.t = start + 66 * 60000;
  await viaTable(f, c.t, many(20), ['p', 'q']);
  assert.equal(c.http.length - n, 8, 'hết nghỉ: 4 lượt mỗi POS');
});

for (const uid of ['a', 'giu']) {
  void test(`ghi chú theo người: đang đọc dở người nhiều trang thì dừng ngay khi POS khác nhận 429 (${uid === 'a' ? 'nhân viên' : 'người giữ khách'})`, async (t) => {
    const f = fixture(t), asked: string[] = [];
    t.mock.method(console, 'warn', () => {});
    setPancakeTransport(async (url) => {
      const nth = asked.push(`${/shops\/(\d+)/.exec(url.pathname)?.[1]}:${url.searchParams.get('assigned_user_id')}:${url.searchParams.get('page_number')}`);
      if (nth === 2) return denied(429);
      for (let i = 0; i < 5; i++) await new Promise((r) => { setImmediate(r); });
      return fullPage(uid, nth);
    });
    const state = emptyState(), done = now.toISOString();
    for (const p of ['p', 'q']) { if (uid === 'giu') { state.at[`${p}:a`] = done; state.holders[p] = { at: done, ids: ['giu'] }; } else state.holders[p] = { at: done, ids: [] }; }
    await Promise.all([['p', '1'], ['q', '2']].map(([id, shop_id]) => syncNotesDefault(f.db, { id, shop_id }, 'fake', ['a'], state, now)));
    assert.deepEqual(asked, [`1:${uid}:1`, `2:${uid}:1`]);
  });
}

void test('ghi chú theo người: một mốc nghỉ không đọc được không làm mất mốc nghỉ còn hạn của POS khác', async (t) => {
  const f = fixture(t);
  let http = 0;
  setPancakeTransport(async () => { http++; return empty(); });
  for (const id of ['p', 'q', 'r']) {
    const state = emptyState();
    state.slowUntil = { p: 'rác', q: new Date(now.getTime() + 1800000).toISOString() };
    await syncNotesDefault(f.db, { id, shop_id: '1' }, 'fake', ['a'], state, now);
  }
  assert.equal(http, 0);
});

void test('đồng bộ nền: hai POS, một POS nhận 429 giữa lượt thì POS kia dừng và cả hai cùng nghỉ ở lượt sau', async (t) => {
  const f = fixture(t), c = { t: now.getTime(), asked: [] as string[] };
  t.mock.method(console, 'warn', () => {});
  t.mock.method(Date, 'now', () => c.t);
  for (const [i, id] of ['sieu-vo-gao', 'thuy-san'].entries()) {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('${id}','POS ảo ${i}','${i + 1}','connected',1)`);
    for (const u of many(10)) f.raw.exec(`INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('${id}:${u}','${id}','${u}','Người ảo ${u} CSKH','CSKH',1,'2026-12-17')`);
  }
  setPancakeTransport(async (url) => {
    if (!url.searchParams.get('assigned_user_id')) return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
    const pos = /shops\/(\d+)/.exec(url.pathname)![1];
    c.asked.push(pos); c.t += 1000;
    if (pos === '1' && c.asked.filter((x) => x === '1').length === 2) return denied(429);
    await new Promise((r) => { setImmediate(r); });
    return empty();
  });
  const run = async (at: number) => { c.t = at; c.asked.length = 0; await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date(at), 0, DEFAULT_BUDGET); };
  await run(now.getTime());
  assert.deepEqual([c.asked.filter((x) => x === '1').length, c.asked.filter((x) => x === '2').length], [2, 1]);
  const state = await loadNotesByStaff(f.db);
  assert.deepEqual(Object.keys(state.slowUntil), ['sieu-vo-gao']);
  assert.deepEqual([state.calls?.['sieu-vo-gao']?.length, state.calls?.['thuy-san']?.length], [2, 1]);
  await run(now.getTime() + 300000);
  assert.deepEqual(c.asked, []);
});

void test('ghi chú theo người: không nêu số lượt thì mặc định 8 lượt mỗi lần chạy', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async () => empty());
  assert.equal((await syncNotesDefault(f.db, shop, 'fake', many(30), emptyState(), now)).calls, 8);
});

void test('ghi chú theo người: phần tử lạ trong trang bị bỏ qua, người khác vẫn được ghi, không để lại giữ chỗ', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id')!;
    return Response.json({ success: true, data: [null, 'lạ', 7, cust(`k-${uid}`, uid, [note(`n-${uid}`, '2026-12-17T01:00:00Z')])] });
  });
  const state = emptyState();
  await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now, Infinity, undefined, 8);
  assert.deepEqual(noteIds(f), ['n-a', 'n-b']);
  assert.deepEqual(state.hold, {});
  assert.ok(state.from!['p:a'] && state.from!['p:b']);
});

void test('ghi chú theo người: trang đủ 1.000 phần tử có xen phần tử lạ thì vẫn đọc tiếp trang sau', async (t) => {
  const f = fixture(t);
  const c = timed(t, now.getTime(), 1000, (uid, page) => Response.json({ success: true, data: page === 1 ? Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => (i === 7 ? null : cust(`k${i}`, uid, []))) : [cust('cuoi', uid, [note('n-trang-2', '2026-12-17T01:00:00Z')])] }));
  const state = emptyState();
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now, Infinity, undefined, 8);
  assert.deepEqual(c.asked, ['a:1', 'a:2']);
  assert.deepEqual(noteIds(f), ['n-trang-2']);
  assert.equal(state.pages['p:a'], 2);
});

void test('ghi chú theo người: bản dở của web cũ không có mốc bắt đầu thì đọc tiếp nhưng không ghi mốc "đủ tới" mới', async (t) => {
  const f = fixture(t);
  const c = timed(t, now.getTime(), 1000, () => empty());
  const state = emptyState();
  state.next['p:a'] = { page: 2, at: new Date(now.getTime() - 10 * 60000).toISOString() };
  const old = new Date(now.getTime() - 50 * 60000).toISOString();
  state.from = { 'p:a': old };
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now, Infinity, undefined, 8);
  assert.deepEqual(c.asked, ['a:2']);
  assert.ok(state.at['p:a']);
  assert.equal(notesFullUntil('p', ['a'], state, now), old, 'mốc của lần đọc đủ trước còn nguyên');
  // Vòng chốt: cùng bản dở đó phải đọc lại từ trang 1.
  const six = Date.parse('2026-12-17T11:00:00Z');
  c.t = six; c.asked.length = 0;
  const s2 = emptyState();
  s2.next['p:a'] = { page: 2, at: new Date(six - 60000).toISOString() };
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], s2, new Date(six), Infinity, undefined, 8);
  assert.deepEqual(c.asked, ['a:1']);
});

void test('ghi chú theo người: ban ngày người lỗi được thử lại sau 10 phút, xếp sau người đã đủ chu kỳ', () => {
  const s = emptyState(), ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  s.at = { 'p:a': ago(40), 'p:loi': ago(45), 'p:moi-loi': ago(45), 'p:b': ago(31), 'p:lau': ago(90) };
  s.fail = { 'p:loi': ago(10), 'p:moi-loi': ago(9), 'p:lau': ago(35) };
  assert.deepEqual(notesByStaffDue('p', ['a', 'b', 'loi', 'moi-loi', 'lau'], s, now), ['a', 'lau', 'b', 'loi']);
});

void test('ghi chú theo người: không bắt đầu lượt gọi khi bước còn dưới 10 giây, hẹn giờ nổ sớm 1 ms không bị ghi là người đó lỗi', async (t) => {
  const f = fixture(t);
  const start = now.getTime(), end = start + NOTES_BY_STAFF_STEP_MS;
  const c = timed(t, start, 9000, () => empty());
  await syncNotesByStaff(f.db, shop, 'fake', many(20), emptyState(), now, end, undefined, 20);
  assert.ok(c.http.every((x) => end - x >= 10000));
  assert.equal(c.http.length, 7);
  // Lượt gọi treo tới sát hạn của bước.
  c.t = start;
  setPancakeTransport(async () => { c.t = end - 1; throw new Error('hết giờ'); });
  const state = emptyState();
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now, end, undefined, 8);
  assert.equal(r.errors, 0);
  assert.deepEqual(state.fail ?? {}, {});
});

void test('ghi chú theo người: còn dưới 10 giây thì không bắt đầu trang kế, cả ở trang giữ chỗ của người giữ khách', async (t) => {
  const f = fixture(t), start = now.getTime();
  const c = timed(t, start, 9000, (uid, page) => fullPage(uid, page));
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], emptyState(), now, start + 30000, undefined, 8);
  assert.deepEqual(c.http.map((x) => x - start), [0, 9000, 18000]);
  const asked: string[] = [], state = emptyState();
  state.holders.p = { at: now.toISOString(), ids: ['giu'] };
  c.t = start;
  setPancakeTransport(async (url) => { const uid = url.searchParams.get('assigned_user_id')!; asked.push(uid); c.t += uid === 'a' ? 9000 : 20000; return empty(); });
  await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now, start + 35000, undefined, 8);
  assert.deepEqual(asked, ['a', 'b']);
});

void test('ghi chú theo người: đổi từ web cũ giữa ban ngày thì giờ trước coi như đã gọi đủ trần', async (t) => {
  const f = fixture(t);
  const at = Date.parse('2026-12-17T03:20:00Z'); // 10h20
  const c = timed(t, at, 200, () => empty());
  const old = async (key: string, calls: number) => {
    f.raw.exec(`DELETE FROM app_settings; INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_by_staff_v1','${JSON.stringify({ at: {}, hot: {}, hour: { p: { key, calls } }, slowUntil: {}, pages: {}, next: {} })}','2026-12-17')`);
    c.http.length = 0;
  };
  await old('2026-12-17T10', 0);
  c.t = at;
  await viaTable(f, c.t, many(60));
  assert.equal(c.http.length, 0, 'bộ đếm giờ này bằng 0 thì giờ trước vẫn coi như đủ 100');
  await old('2026-12-17T10', 5);
  for (let min = 0; min <= 40; min += 5) { c.t = at + min * 60000; await viaTable(f, c.t, many(60)); }
  assert.equal(c.http.length, 0, 'tới 11h00 vẫn chưa gọi');
  c.t = at + 45 * 60000;
  await viaTable(f, c.t, many(60));
  assert.equal(c.http.length, 8);
  // Bộ đếm của giờ vừa qua: 95 lượt thì còn 5. Của hôm trước: không tính.
  await old('2026-12-17T10', 95);
  c.t = Date.parse('2026-12-17T04:10:00Z');
  await viaTable(f, c.t, many(60));
  assert.equal(c.http.length, 5);
  await old('2026-12-16T11', 100);
  await viaTable(f, Date.parse('2026-12-17T04:10:00Z'), many(60));
  assert.equal(c.http.length, 8);
});

void test('ghi chú theo người: bảng ghi chú khoá lâu thì mỗi 15 phút mới đọc lại một nhóm, không ghi mốc hay trang dở', async (t) => {
  const f = fixture(t);
  const c = timed(t, now.getTime(), 1000, (uid, page) => (page < 6 ? Response.json({ success: true, data: Array.from({ length: NOTES_BY_STAFF_PAGE_SIZE }, (_, i) => cust(`${uid}-${page}-${i}`, uid, i ? [] : [note(`n-${uid}-${page}`, '2026-12-17T01:00:00Z')])) }) : empty()));
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  let state = emptyState();
  for (let min = 0; min < 30; min += 5) { c.t = now.getTime() + min * 60000; state = await viaTable(f, c.t, ['a']); }
  assert.equal(c.http.length, 8, 'hai nhóm 4 trang trong 30 phút');
  assert.deepEqual([state.at, state.next, state.from], [{}, {}, {}]);
  // Lỗi ở lần đọc lại bảng ghi chú cũng vậy.
  f.raw.exec('DROP TRIGGER chan; ALTER TABLE customer_notes RENAME TO customer_notes_cat');
  c.t = now.getTime() + 35 * 60000;
  const s2 = emptyState();
  await assert.rejects(syncNotesByStaff(f.db, shop, 'fake', ['a'], { ...s2, holders: { p: { at: new Date(c.t).toISOString(), ids: [] } } }, new Date(c.t), Infinity, undefined, 8));
  assert.deepEqual(s2.at, {});
});

void test('ghi chú theo người: hai POS chung sổ, một POS ghi lỗi thì POS kia vẫn ghi mốc', async (t) => {
  const f = fixture(t);
  const c = timed(t, now.getTime(), 1000, (uid) => Response.json({ success: true, data: [cust(`k-${uid}`, uid, [note(`n-${uid}-${c.http.length}`, '2026-12-17T01:00:00Z')])] }));
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes WHEN NEW.pos_id='q' BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  const state = await viaTable(f, now.getTime(), ['a'], ['p', 'q']);
  assert.ok(state.at['p:a'] && !state.at['q:a']);
  assert.ok(state.rest!.q && !state.rest!.p);
  assert.deepEqual((await loadNotesByStaff(f.db)).hold, {});
});

void test('ghi chú theo người: lưu sổ giữa bước được cộng vào số dòng ghi', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async () => empty());
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a'], await loadNotesByStaff(f.db), now, Infinity, undefined, 8);
  assert.ok(r.writes >= 1, `${r.writes} dòng`);
  // Gặp 429: thêm một lần lưu mốc nghỉ.
  t.mock.method(console, 'warn', () => {});
  setPancakeTransport(async () => denied(429));
  assert.equal((await syncNotesByStaff(f.db, shop, 'fake', ['b'], emptyState(), now, Infinity, undefined, 8)).writes, 2);
});

void test('ghi chú theo người: người chạm 60 trang gọi đúng 60 lượt và không có mốc "đủ tới"', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const c = timed(t, now.getTime(), 100, (uid, page) => fullPage(uid, page));
  const state = emptyState();
  await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now);
  assert.equal(c.http.length, 60);
  assert.ok(state.at['p:a'] && !state.from?.['p:a']);
});

for (const [label, edgeIso] of [['18h00', '2026-12-17T11:00:00Z'], ['21h30', '2026-12-17T14:30:00Z']] as const) {
  void test(`ghi chú theo người: người nhiều trang đang đọc dở cũng dừng ở ${label}`, async (t) => {
    const f = fixture(t);
    const edge = Date.parse(edgeIso), start = edge - 5000;
    const c = timed(t, start, 2000, (uid, page) => fullPage(uid, page));
    const state = emptyState();
    state.holders.p = { at: new Date(start).toISOString(), ids: ['giu'] };
    await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, new Date(start), start + NOTES_BY_STAFF_STEP_MS, undefined, 8);
    assert.equal(c.http.length, 3);
    assert.ok(c.http.every((x) => x < edge));
  });
}

void test('vòng chốt ngày: mọi nhân viên trước mọi người giữ khách, thử lại người lỗi sau lần đầu của tất cả, không đọc tiếp bản dở trước 18h', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const six = Date.parse('2026-12-17T11:00:00Z'), staff = many(30), holders = ['giu1', 'giu2', 'giu3'];
  const c = timed(t, six, 1000, (uid) => (uid === 'u003' ? denied(403) : empty()));
  let state = emptyState();
  state.next['p:giu1'] = { page: 9, at: new Date(six - 60000).toISOString(), from: new Date(six - 3600000).toISOString() };
  state.holders.p = { at: new Date(six + 30 * 60000).toISOString(), ids: holders };
  await saveNotesByStaff(f.db, state);
  for (let min = 0; min < 60; min += 5) { c.t = six + min * 60000; state = await viaTable(f, c.t, staff); }
  assert.ok(c.asked.every((x) => x.endsWith(':1')), 'không lượt nào tới trang dở');
  const firstOf = (u: string) => c.asked.indexOf(`${u}:1`);
  assert.ok(Math.max(...staff.map(firstOf)) < Math.min(...holders.map(firstOf)));
  const second = c.asked.indexOf('u003:1', firstOf('u003') + 1);
  assert.ok(second > Math.max(...holders.map(firstOf)));
  assert.equal(notesClosedAt('p', state, new Date(c.t)), null);
});

void test('vòng chốt ngày: nhân viên đã đủ mà người giữ khách còn dở thì chưa ghi là đã chốt', async (t) => {
  const f = fixture(t), six = Date.parse('2026-12-17T11:00:00Z');
  const c = timed(t, six, 1000, (uid, page) => (uid === 'giu' && page < 10 ? fullPage(uid, page) : empty()));
  let state = emptyState();
  state.holders.p = { at: new Date(six).toISOString(), ids: ['giu'] };
  await saveNotesByStaff(f.db, state);
  state = await viaTable(f, c.t, many(3));
  assert.deepEqual([Object.keys(state.from ?? {}).length, state.next['p:giu']?.page], [3, 6]);
  assert.equal(notesClosedAt('p', state, new Date(c.t)), null);
  c.t = six + 300000;
  state = await viaTable(f, c.t, many(3));
  assert.ok(state.from?.['p:giu'] && notesClosedAt('p', state, new Date(c.t)));
});

/** POS ảo với `n` nhân viên CSKH cho các bài chạy cả lượt đồng bộ nền. */
function backgroundPos(f: ReturnType<typeof emptyDb>, n: number, budgetMs = 0) {
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('sieu-vo-gao','POS ảo','1','connected',1)`);
  for (const u of many(n)) f.raw.exec(`INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:${u}','sieu-vo-gao','${u}','Người ảo ${u} CSKH','CSKH',1,'2026-12-17')`);
  return (at: number) => runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date(at), budgetMs, DEFAULT_BUDGET);
}
/** `before`: các bước trước mất bao lâu; `reply`: trả lời cho lượt hỏi theo người. */
function background(t: Parameters<typeof timed>[0], startMs: number, before: number, reply: () => Response = empty) {
  const c = { t: startMs, http: [] as number[] };
  // Gọi lại trong cùng một bài thì gỡ đồng hồ giả cũ trước, không thì nó còn sót sang bài sau.
  (Date.now as typeof Date.now & { mock?: { restore: () => void } }).mock?.restore();
  t.mock.method(Date, 'now', () => c.t);
  setPancakeTransport(async (url) => {
    if (url.searchParams.get('assigned_user_id')) { c.http.push(c.t); c.t += 1000; return reply(); }
    c.t += before;
    return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
  });
  return c;
}

void test('đồng bộ nền: 30 nhân viên thì mỗi lượt đúng 8 lượt gọi; bước trước chạy lâu thì vẫn không lượt nào sau 18h00 khi công tắc tắt', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 30);
  const c = background(t, now.getTime(), 0);
  await run(c.t);
  assert.equal(c.http.length, 8);
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','2026-12-17')");
  const six = Date.parse('2026-12-17T11:00:00Z');
  c.http.length = 0;
  const c2 = background(t, six - 28000, 25000);
  await run(c2.t);
  assert.ok(c2.http.length > 0 && c2.http.every((x) => x < six), c2.http.map((x) => new Date(x).toISOString()).join());
});

void test('đồng bộ nền: đọc bảng chậm ngay trước giờ đóng thì vẫn không gọi sau 18h00 khi công tắc tắt', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 3);
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','2026-12-17')");
  const six = Date.parse('2026-12-17T11:00:00Z'), c = background(t, six - 1000, 0);
  const prepare = f.db.prepare.bind(f.db);
  t.mock.method(f.db, 'prepare', (sql: string) => { if (sql.includes('SELECT DISTINCT pos_id, user_id')) c.t += 2000; return prepare(sql); });
  await run(c.t);
  assert.ok(c.t > six);
  assert.deepEqual(c.http, []);
});

void test('đồng bộ nền: chưa chốt thì báo lúc 21h25 và một dòng sau 21h30, tắt vòng chốt thì không báo', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 2);
  const warns = t.mock.method(console, 'warn', () => {});
  const lines = () => { const l = warns.mock.calls.map((x) => String(x.arguments[0])).filter((x) => x.includes('CHƯA xong')); warns.mock.resetCalls(); return l.length; };
  const at = (hm: string) => Date.parse(`2026-12-17T${hm}:00+07:00`);
  let c = background(t, at('21:25'), 0, () => denied(403));
  await run(c.t);
  assert.equal(lines(), 1);
  for (const [hm, want] of [['21:31', 1], ['21:36', 0], ['23:50', 0]] as const) { c = background(t, at(hm), 0); await run(c.t); assert.equal(lines(), want, hm); assert.deepEqual(c.http, []); }
  // Hôm sau: chốt xong thì không báo.
  const next = 86400000;
  c = background(t, at('21:00') + next, 0); await run(c.t);
  c = background(t, at('21:31') + next, 0); await run(c.t);
  assert.equal(lines(), 0);
  // Ngày kế, công tắc tắt: không báo.
  f.raw.exec("INSERT INTO app_settings(key,value,updated_at) VALUES ('notes_day_close_off','1','2026-12-17')");
  c = background(t, at('21:31') + 2 * next, 0); await run(c.t);
  assert.equal(lines(), 0);
});

void test('đồng bộ nền: dòng báo sau 21h30 kể cả người giữ khách, POS không có nhân viên CSKH thì không báo', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 2), at = Date.parse('2026-12-17T21:31:00+07:00');
  f.raw.exec("INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('thuy-san','POS ảo 2','2','connected',1)");
  const warns = t.mock.method(console, 'warn', () => {}), seed = emptyState();
  seed.holders['sieu-vo-gao'] = { at: new Date(at).toISOString(), ids: ['giu'] };
  await saveNotesByStaff(f.db, seed);
  background(t, at, 0);
  await run(at);
  const lines = warns.mock.calls.map((x) => String(x.arguments[0])).filter((x) => x.includes('CHƯA xong'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /còn 3 người: u000, u001, giu$/);
});

void test('gọi Pancake: thử lại sau 429 luôn chờ 1–5 giây, kể cả Retry-After dạng ngày giờ hay chuỗi lạ', async (t) => {
  t.after(() => setPancakeTransport(async () => { throw new Error('Transport closed'); }));
  for (const [value, min, max] of [['linh tinh', 950, 2500], ['8', 4900, 5900], ['ngày giờ', 1900, 5500]] as const) {
    // Dựng ngày giờ ngay trước khi gọi, không thì tới lượt nó đã là quá khứ.
    const header = value === 'ngày giờ' ? new Date(Date.now() + 3 * 1000).toUTCString() : value;
    const at: number[] = [];
    setPancakeTransport(async () => { at.push(Date.now()); return at.length === 1 ? new Response('nhiều quá', { status: 429, headers: { 'retry-after': header } }) : Response.json({ ok: 1 }); });
    await pancakeGet('/x', 'fake');
    assert.ok(at[1] - at[0] >= min && at[1] - at[0] <= max, `${value}: chờ ${at[1] - at[0]} ms`);
  }
});

// Hai dòng đầu có 40 người lành để gần như lượt nào cũng dùng hết 8 lượt gọi: người giữ khách chỉ tiến được nhờ trang giữ chỗ.
for (const [n, healthy] of [[4, 40], [6, 40], [12, 12]]) {
  void test(`ghi chú theo người: ${n} nhân viên lỗi mãi không làm người giữ khách và người lành mất lượt`, async (t) => {
    const f = fixture(t);
    t.mock.method(console, 'warn', () => {});
    const start = now.getTime(), bad = Array.from({ length: n }, (_, i) => `loi${i}`), good = many(healthy), staff = [...bad, ...good];
    const c = timed(t, start, 1000, (uid, page) => (uid.startsWith('loi') ? denied(403) : uid === 'giu' && page < 26 ? fullPage(uid, page) : empty()));
    const seed = emptyState();
    seed.fail = Object.fromEntries(bad.map((u) => [`p:${u}`, new Date(start - 3600000).toISOString()]));
    seed.holders.p = { at: new Date(start + 86400000).toISOString(), ids: ['giu'] };
    await saveNotesByStaff(f.db, seed);
    let state: NotesByStaffState = seed;
    for (let min = 0; min <= 150; min += 5) { c.t = start + min * 60000; state = await viaTable(f, c.t, staff); }
    assert.ok(state.at['p:giu'], 'người giữ khách 26 trang đọc hết trong 150 phút');
    for (const u of good) assert.ok(c.t - Date.parse(state.at[`p:${u}`]) <= 50 * 60000, `${u} quét lần cuối ${state.at[`p:${u}`]}`);
  });
}

void test('ghi chú theo người: Pancake lỗi toàn bộ, 1 phút một lượt thì không dồn lượt lỗi, có người giữ khách vẫn nhiều nhất 4 lượt', async (t) => {
  for (const iso of ['2026-12-17T03:00:00Z', '2026-12-17T11:00:00Z']) {
    const f = fixture(t);
    t.mock.method(console, 'warn', () => {});
    const start = Date.parse(iso), c = timed(t, start, 200, () => denied(403));
    const seed = emptyState();
    seed.holders.p = { at: new Date(start + 86400000).toISOString(), ids: ['giu1', 'giu2'] };
    await saveNotesByStaff(f.db, seed);
    let most = 0;
    for (let min = 0; min < 120; min++) { c.t = start + min * 60000; const n = c.http.length; await viaTable(f, c.t, many(60)); most = Math.max(most, c.http.length - n); }
    assert.equal(most, 4);
    assert.ok(busiestHour(c.http) <= 60, `60 phút dày nhất ${busiestHour(c.http)} lượt lỗi`);
    t.mock.restoreAll();
  }
});

void test('ghi chú theo người: đồng hồ của bước chậm 4 giây thì 60 phút thật vẫn không quá trần', async (t) => {
  const f = fixture(t);
  const start = now.getTime(), c = timed(t, start, 100, () => empty());
  const state = emptyState();
  await syncNotesByStaff(f.db, shop, 'fake', many(100), state, new Date(start - 4000));
  assert.equal(c.http.length, 100);
  c.t = start + 3597000;
  await syncNotesByStaff(f.db, shop, 'fake', many(100), state, new Date(c.t));
  assert.equal(c.http.length, 100);
});

void test('ghi chú theo người: mốc nghỉ 429 đã nằm trong bảng trước khi ghi ghi chú; khoá sổ đúng lúc 429 thì bước không ném lỗi', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  setPancakeTransport(async (url) => (url.searchParams.get('assigned_user_id') === 'a' ? Response.json({ success: true, data: [cust('k', 'a', [note('n1', '2026-12-17T01:00:00Z')])] }) : denied(429)));
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  await assert.rejects(syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], await loadNotesByStaff(f.db), now, Infinity, undefined, 8));
  assert.ok(Date.parse((await loadNotesByStaff(f.db)).slowUntil.p) > now.getTime());
  f.raw.exec('DROP TRIGGER chan; DELETE FROM app_settings');
  setPancakeTransport(async () => { f.raw.exec("CREATE TRIGGER IF NOT EXISTS s1 BEFORE INSERT ON app_settings BEGIN SELECT RAISE(ABORT,'khoá'); END; CREATE TRIGGER IF NOT EXISTS s2 BEFORE UPDATE ON app_settings BEGIN SELECT RAISE(ABORT,'khoá'); END"); return denied(429); });
  const state = await loadNotesByStaff(f.db), r = await syncNotesByStaff(f.db, shop, 'fake', ['a'], state, now, Infinity, undefined, 8);
  assert.ok(r.throttled && state.slowUntil.p);
  assert.equal(errors.mock.callCount(), 1);
});

void test('ghi chú theo người: hết nghỉ 429 ngoài khung giờ thì sáng sau vẫn có 60 phút gọi thưa', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async () => empty());
  const run = async (slow: string, at: string) => { const s = emptyState(); s.slowUntil = { p: slow }; return (await syncNotesDefault(f.db, shop, 'fake', many(20), s, new Date(at))).calls; };
  assert.equal(await run('2026-12-16T15:00:00Z', '2026-12-17T00:30:00Z'), 4); // hết nghỉ 22h, chạy 7h30
  assert.equal(await run('2026-12-16T20:00:00Z', '2026-12-17T01:25:00Z'), 4); // hết nghỉ 3h, chạy 8h25
  assert.equal(await run('2026-12-16T15:00:00Z', '2026-12-17T01:30:00Z'), 8); // 8h30
});

void test('ghi chú theo người: nhân viên lỗi liền đứng đầu hàng thì lượt đó người lành vẫn được đọc, người giữ khách vẫn được trang giữ chỗ', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const c = timed(t, now.getTime(), 1000, (uid) => (uid.startsWith('loi') ? denied(403) : empty()));
  const state = emptyState();
  state.holders.p = { at: now.toISOString(), ids: ['giu'] };
  // Đã lỗi từ trước, quá một chu kỳ nên đứng trước người lành.
  const bad = ['loi1', 'loi2', 'loi3', 'loi4', 'loi5'];
  state.fail = Object.fromEntries(bad.map((u) => [`p:${u}`, new Date(now.getTime() - 90 * 60000).toISOString()]));
  state.at['p:z'] = new Date(now.getTime() - 35 * 60000).toISOString();
  await syncNotesDefault(f.db, shop, 'fake', [...bad, 'z'], state, now, now.getTime() + NOTES_BY_STAFF_STEP_MS);
  assert.deepEqual(c.asked, ['loi1:1', 'loi2:1', 'loi3:1', 'z:1', 'giu:1']);
  // Người chưa có dấu lỗi mà cũng lỗi: là lượt lỗi liền thứ 4, dừng.
  const c2 = { asked: [] as string[] }, s2 = emptyState();
  s2.holders.p = { at: now.toISOString(), ids: ['giu'] };
  setPancakeTransport(async (url) => { c2.asked.push(url.searchParams.get('assigned_user_id')!); return denied(403); });
  await syncNotesDefault(f.db, shop, 'fake', many(8), s2, now);
  assert.deepEqual(c2.asked, ['u000', 'u001', 'u002', 'u003']);
});

for (const lag of [0, 3000, 4900]) {
  void test(`ghi chú theo người: nhiều lượt chạy với đồng hồ của bước chậm ${lag} ms thì 60 phút dày nhất vẫn không quá trần`, async (t) => {
    const f = fixture(t), start = now.getTime(), c = timed(t, start, 1000, () => empty()), state = emptyState(), runs = 15, people = many(300);
    // Mỗi lượt 8 người mới, để lượt nào cũng còn người tới hạn.
    const run = async (at: number, late: number, i: number) => { c.t = at; const n = c.http.length; await syncNotesDefault(f.db, shop, 'fake', people.slice(i * 8, i * 8 + 8), state, new Date(at - late)); return c.http.length - n; };
    for (let i = 0; i < runs; i++) await run(start + i * 240000, lag, i);
    assert.equal(c.http.length, 100);
    assert.equal(await run(start + 3599000, 0, runs), 0);
    assert.ok(busiestHour(c.http) <= 100, `60 phút dày nhất ${busiestHour(c.http)} lượt`);
  });
}

void test('đồng bộ nền: đọc bảng chậm 8 giây thì sổ vẫn ghi đúng giờ gọi thật và mốc nghỉ 429 đủ lâu', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 3);
  t.mock.method(console, 'warn', () => {});
  let c = background(t, now.getTime(), 0);
  const prepare = f.db.prepare.bind(f.db);
  // Cả ba lần đọc của bước này đều chậm: công tắc, danh sách nhân viên, sổ quét.
  t.mock.method(f.db, 'prepare', (sql: string) => { if (sql.includes('SELECT DISTINCT pos_id, user_id') || sql.includes('app_settings') && sql.startsWith('SELECT')) c.t += 8000; return prepare(sql); });
  await run(c.t);
  const saved = async () => { const row = f.raw.prepare("SELECT value FROM app_settings WHERE key='notes_by_staff_v1'").get() as { value: string }; return JSON.parse(row.value) as NotesByStaffState; };
  assert.equal(c.http.length, 3);
  assert.deepEqual((await saved()).calls?.['sieu-vo-gao'], c.http.map((x) => Math.ceil(x / 1000)));
  c = background(t, now.getTime() + 3600000, 0, () => denied(429));
  await run(c.t);
  assert.equal(c.http.length, 1);
  assert.ok(Date.parse((await saved()).slowUntil['sieu-vo-gao']) >= c.http[0] + 1000 + 60 * 60000);
});

void test('ghi chú theo người: chỗ giữ do web tắt giữa chừng để lại không bị mất khi lượt sau trả về sớm', async (t) => {
  const f = fixture(t), prepare = f.db.prepare.bind(f.db);
  let holdersFail = false;
  t.mock.method(f.db, 'prepare', (sql: string) => { if (holdersFail && sql === NOTES_HOLDERS_SQL) throw new Error('lỗi đọc bảng'); return prepare(sql); });
  const c = timed(t, now.getTime(), 0, () => empty());
  const day = now.getTime(), before730 = Date.parse('2026-12-17T00:29:00Z');
  for (const [label, at, extra] of [
    ['POS khác đang nghỉ 429', day, (iso) => ({ slowUntil: { q: iso(30) } })],
    ['đang nghỉ sau lỗi', day, (iso) => ({ rest: { p: iso(3) } })],
    ['không ai tới hạn', day, (iso) => ({ at: { 'p:a': iso(-1) }, holders: { p: { at: iso(-1), ids: [] } } })],
    ['ngoài khung giờ', before730, () => ({})],
    ['đọc người giữ khách lỗi', day, () => ({})],
  ] as [string, number, (iso: (min: number) => string) => Partial<NotesByStaffState>][]) for (const n of [8, 1]) {
    const nowS = at / 1000, old = Array.from({ length: 100 - n }, (_, i) => nowS - 60 + (i % 50));
    f.raw.exec('DELETE FROM app_settings');
    await saveNotesByStaff(f.db, { ...emptyState(), ...extra((min) => new Date(at + min * 60000).toISOString()), calls: { p: old }, hold: { p: { at: nowS - 40, n } } });
    c.t = at; holdersFail = label === 'đọc người giữ khách lỗi';
    await viaTable(f, at, ['a']);
    holdersFail = false;
    const again = await loadNotesByStaff(f.db);
    // Không rõ lượt đã gọi lúc nào nên tính như vừa gọi xong.
    assert.deepEqual(again.calls?.p, [...old, ...Array.from({ length: n }, () => nowS)], `${label}, giữ ${n}`);
    assert.equal(again.hold?.p, undefined, `${label}, giữ ${n}`);
    // Phút 59 cả 100 lượt vẫn trong 60 phút: người tới hạn cũng chưa được gọi. Hết 60 phút thì gọi lại được.
    c.t = at + 59 * 60000; await viaTable(f, c.t, ['a']);
    assert.deepEqual(c.http, [], `${label}, giữ ${n}`);
    c.t = at + 61 * 60000; await viaTable(f, c.t, ['a']);
    assert.equal(c.http.length, 1, `${label}, giữ ${n}`);
    c.http.length = 0;
  }
});

void test('ghi chú theo người: web tắt giữa lượt rồi lịch 1 phút chạy lệch pha thì 60 phút dày nhất vẫn không quá trần', async (t) => {
  const f = fixture(t), start = now.getTime(), staff = many(300), c = timed(t, start, 0, () => empty());
  let ms = 9100;
  setPancakeTransport(async () => { c.http.push(c.t); c.t += ms; return empty(); });
  // Web tắt: sổ cuối bước không được lưu, chỉ còn chỗ giữ.
  await syncNotesDefault(f.db, shop, 'fake', staff, await loadNotesByStaff(f.db), new Date(start), start + NOTES_BY_STAFF_STEP_MS);
  assert.equal(c.http.length, 7);
  assert.equal((await loadNotesByStaff(f.db)).hold?.p.n, 8);
  ms = 4200;
  for (let i = 1; i <= 61; i++) { c.t = start + i * 60000 + 6000; await viaTable(f, c.t, staff); }
  assert.ok(c.http.length >= 99);
  assert.ok(busiestHourClosed(c.http) <= 100, `60 phút dày nhất ${busiestHourClosed(c.http)} lượt`);
});

void test('đồng bộ nền: đọc sổ vắt qua 0h00 thì không báo nhầm POS đã chốt là chưa xong', async (t) => {
  const midnight = Date.parse('2026-12-17T17:00:00Z'), { c, f, run } = slowBackground(t, 2, midnight, empty, 'câu đọc sổ');
  const warns = t.mock.method(console, 'warn', () => {}), seed = emptyState();
  seed.closed = { 'sieu-vo-gao': '2026-12-17T11:05:00.000Z' };
  // POS thứ hai chưa chốt, còn đúng một người: vẫn phải báo, theo ngày vừa hết.
  f.raw.exec("INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('thuy-san','POS ảo 2','2','connected',1)");
  for (const u of ['v0', 'v1']) f.raw.exec(`INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('t:${u}','thuy-san','${u}','Người ảo ${u} CSKH','CSKH',1,'2026-12-17')`);
  seed.from = { 'thuy-san:v0': '2026-12-17T11:30:00.000Z' };
  await saveNotesByStaff(f.db, seed);
  await run(midnight - 3000, 7000);
  assert.ok(c.t > midnight);
  const lines = warns.mock.calls.map((x) => String(x.arguments[0])).filter((x) => x.includes('CHƯA xong'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /thuy-san.*còn 1 người: v1$/);
  assert.deepEqual((await loadNotesByStaff(f.db)).unclosed, { 'thuy-san': new Date(midnight - 3000).toISOString() });
});

void test('đồng bộ nền: sau 21h30 không ghi được sổ thì lượt đồng bộ vẫn chạy tiếp', async (t) => {
  const f = fixture(t), run = backgroundPos(f, 2, 50000), at = Date.parse('2026-12-17T21:31:00+07:00'), log: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', (...a: unknown[]) => { log.push(String(a[0])); });
  const prepare = f.db.prepare.bind(f.db);
  t.mock.method(f.db, 'prepare', (sql: string) => { log.push(sql); return prepare(sql); });
  background(t, at, 0);
  f.raw.exec("CREATE TRIGGER s1 BEFORE INSERT ON app_settings WHEN NEW.key='notes_by_staff_v1' BEGIN SELECT RAISE(ABORT,'khoá'); END");
  await run(at);
  const failed = log.findIndex((x) => x.includes('chưa lưu được'));
  assert.ok(failed >= 0);
  // Bước lấp ghi chú thiếu nằm ngay sau câu lưu lỗi.
  assert.ok(log.slice(failed + 1).includes(NOTES_GAP_SQL));
});

void test('ghi chú theo người: ghi bảng lỗi lúc 10h00 thì 10h05 và 10h10 nghỉ, 10h15 chạy lại', async (t) => {
  const f = fixture(t), start = now.getTime(), perRun: number[] = [];
  const c = timed(t, start, 8000, (uid) => Response.json({ success: true, data: [cust(`k-${uid}`, uid, [note(`n-${uid}`, '2026-12-17T01:00:00Z')])] }));
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  // Lượt 10h15 bắt đầu sớm nửa phút so với nhịp vẫn chạy.
  for (const min of [0, 5, 10, 14.5]) { if (min) f.raw.exec('DROP TRIGGER IF EXISTS chan'); c.t = start + min * 60000; const n = c.http.length; await viaTable(f, c.t, many(3)); perRun.push(c.http.length - n); }
  assert.deepEqual(perRun, [3, 0, 0, 3]);
  assert.equal(noteIds(f).length, 3);
});

void test('ghi chú theo người: Pancake lỗi chậm 20–25 giây mỗi lượt thì lịch 1 phút không dồn lượt lỗi, lịch 5 phút lượt nào cũng gọi', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const [everyMin, slow] of [[1, 20000], [1, 25000], [5, 20000], [5, 25000]]) {
    const f = fixture(t), start = now.getTime(), http: number[] = [], perRun: number[] = [];
    const c = timed(t, start, 0, () => empty());
    // Hết hạn chờ thì bị huỷ ngang như thật.
    let end = 0;
    setPancakeTransport(async () => { http.push(c.t); const cut = c.t + slow > end; c.t = cut ? end : c.t + slow; if (cut) throw new Error('hết giờ'); return denied(504); });
    for (let at = start; at < start + 3 * 3600000; at = Math.max(at + everyMin * 60000, c.t + 2000)) { c.t = at; end = at + NOTES_BY_STAFF_STEP_MS; const n = http.length; await viaTable(f, at, many(60)); perRun.push(http.length - n); }
    if (everyMin === 1) assert.ok(busiestHour(http) <= 60, `60 phút dày nhất ${busiestHour(http)} lượt lỗi`);
    else assert.ok(perRun.every((n) => n > 0), perRun.join());
    (Date.now as typeof Date.now & { mock?: { restore: () => void } }).mock?.restore();
  }
});

void test('ghi chú theo người: 16 nhân viên lỗi mãi thì người lành tới hạn không bị nhường lượt cho người giữ khách', async (t) => {
  const f = fixture(t), start = Date.parse('2026-12-17T00:30:00Z'), staff = many(31), bad = new Set(staff.slice(15));
  t.mock.method(console, 'warn', () => {});
  const holderPages: Record<string, number> = { h1: 26, h2: 4, h3: 3 };
  const c = timed(t, start, 5000, (uid, page) => (bad.has(uid) ? denied(403) : page < (holderPages[uid] ?? 2) ? fullPage(uid, page) : empty()));
  let state = emptyState();
  state.holders.p = { at: new Date(start + 86400000).toISOString(), ids: Object.keys(holderPages) };
  await saveNotesByStaff(f.db, state);
  const good = staff.filter((u) => !bad.has(u)), last: Record<string, number> = {};
  let worst = 0;
  for (let min = 0; min < 630; min += 5) {
    const at = start + min * 60000, waiting = good.filter((u) => last[u] !== undefined && at - last[u] >= 30 * 60000), n = c.asked.length;
    c.t = at;
    state = await viaTable(f, at, staff);
    const asked = c.asked.slice(n).map((x) => x.split(':')[0]);
    if (waiting.some((u) => !asked.includes(u))) assert.ok(asked.filter((u) => holderPages[u]).length <= 1, `phút ${min}: ${asked.join()} trong khi ${waiting.join()} đang chờ`);
    for (const u of good) { const t1 = Date.parse(state.at[`p:${u}`] ?? ''); if (t1 === at) { if (last[u] !== undefined) worst = Math.max(worst, (at - last[u]) / 60000); last[u] = at; } }
  }
  assert.equal(Object.keys(last).length, good.length);
  assert.ok(worst <= 45, `đọc lại sau ${worst} phút`);
});

void test('ghi chú theo người: ghi chú có mốc giờ hỏng không làm mất ghi chú hợp lệ của người khác', async (t) => {
  const f = fixture(t);
  setPancakeTransport(async (url) => {
    const uid = url.searchParams.get('assigned_user_id')!, ok = note(`n-${uid}`, '2026-12-17T01:00:00Z');
    const notes = uid === 'a' ? [note('hong-tao', '2026-12-17T01:00:00Z', { created_at: 1e19 }), note('hong-sua', '2026-12-17T01:00:00Z', { updated_at: 1e19 }), note('am-tao', '2026-12-17T01:00:00Z', { created_at: -1e19 }), note('am-sua', '2026-12-17T01:00:00Z', { updated_at: -1e19 }), ok] : [ok];
    return Response.json({ success: true, data: [cust(`k-${uid}`, uid, notes)] });
  });
  const state = emptyState();
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now, Infinity, undefined, 8);
  // Hỏng giờ tạo thì bỏ ghi chú đó; hỏng giờ sửa thì vẫn giữ, để trống giờ sửa.
  assert.deepEqual(noteIds(f), ['am-sua', 'hong-sua', 'n-a', 'n-b']);
  assert.deepEqual((f.raw.prepare("SELECT updated_at FROM customer_notes WHERE id IN ('am-sua','hong-sua')").all() as { updated_at: string | null }[]).map((x) => x.updated_at), [null, null]);
  assert.equal(r.notes, 4);
  assert.ok(state.from?.['p:a'] && state.from['p:b'] && !state.rest?.p);
});

void test('ghi chú theo người: đọc được một trang rồi mới lỗi 4 lượt liền thì vẫn nghỉ, nghỉ tính từ lúc lượt bắt đầu', async (t) => {
  const f = fixture(t), start = now.getTime(), staff = ['a', 'loi1', 'loi2', 'loi3', 'loi4', 'loi5'];
  t.mock.method(console, 'warn', () => {});
  const c = timed(t, start, 9000, (uid) => (uid === 'a' ? empty() : denied(403))), seed = emptyState();
  seed.holders.p = { at: now.toISOString(), ids: [] };
  await saveNotesByStaff(f.db, seed);
  const state = await viaTable(f, start, staff);
  assert.deepEqual(c.asked, ['a:1', 'loi1:1', 'loi2:1', 'loi3:1', 'loi4:1']);
  assert.equal(state.rest?.p, new Date(start + 4 * 60000).toISOString());
  // Lượt kế của lịch 5 phút bắt đầu sớm nửa phút vẫn chạy.
  c.t = start + 4.5 * 60000;
  await viaTable(f, c.t, staff);
  assert.ok(c.asked.length > 5);
});

void test('ghi chú theo người: ghi bảng lỗi ở lượt dài 64 giây thì mốc nghỉ vẫn tính từ lúc lượt bắt đầu', async (t) => {
  const f = fixture(t), start = now.getTime();
  const c = timed(t, start, 8000, (uid) => Response.json({ success: true, data: [cust(`k-${uid}`, uid, [note(`n-${uid}`, '2026-12-17T01:00:00Z')])] }));
  f.raw.exec("CREATE TRIGGER chan BEFORE INSERT ON customer_notes BEGIN SELECT RAISE(ABORT,'lỗi ghi'); END");
  const state = await viaTable(f, start, many(8));
  assert.deepEqual([c.http.length, c.t - start], [8, 64000]);
  assert.equal(state.rest?.p, new Date(start + 14 * 60000).toISOString());
  f.raw.exec('DROP TRIGGER chan');
  c.t = start + 15 * 60000;
  await viaTable(f, c.t, many(8));
  assert.equal(c.http.length, 16);
  assert.equal(noteIds(f).length, 8);
});

void test('ghi chú theo người: một lượt gọi lỗi thì không nghỉ, từ 2 lượt không đọc được trang nào thì nghỉ, tính cả lượt bị cắt vì hết giờ', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const start = now.getTime(), rest = (from: number) => new Date(from + 4 * 60000).toISOString();
  const c = timed(t, start, 0, () => denied(403));
  const scan = async (n: number, begin: number, deadline: number) => {
    const f = fixture(t), state = emptyState(), r = await syncNotesDefault(f.db, shop, 'fake', many(n), state, new Date(begin), deadline);
    return [r.calls, r.errors, state.rest?.p];
  };
  assert.deepEqual(await scan(1, start, start + NOTES_BY_STAFF_STEP_MS), [1, 1, undefined]);
  setPancakeTransport(async () => denied(403));
  assert.deepEqual(await scan(2, start, start + NOTES_BY_STAFF_STEP_MS), [2, 2, rest(start)]);
  // Mỗi lượt gọi treo 30 giây hoặc tới lúc bước hết giờ.
  const end = start + NOTES_BY_STAFF_STEP_MS;
  const hang = async () => { c.t = Math.min(c.t + 30000, end); throw new Error('hết giờ'); };
  // Các bước đọc bảng lấy mất 30 giây: một lượt lỗi thật, một lượt bị cắt ngang.
  setPancakeTransport(hang); c.t = start + 30000;
  assert.deepEqual(await scan(8, start + 30000, end), [2, 1, rest(start + 30000)]);
  // Pancake treo, lượt đầu trễ 5 ms như thật: lượt thứ 3 không còn đủ giờ để bắt đầu.
  c.t = start + 5; setPancakeTransport(hang);
  assert.deepEqual(await scan(8, start, end), [2, 2, rest(start)]);
});

void test('ghi chú theo người: sổ trống mà 3 người đầu hàng lỗi liền thì người chưa có mốc nào vẫn được đọc', async (t) => {
  const f = fixture(t), bad = new Set(['u000', 'u001', 'u002']), state = emptyState();
  t.mock.method(console, 'warn', () => {});
  const c = timed(t, now.getTime(), 1000, (uid) => (bad.has(uid) ? denied(403) : empty()));
  state.holders.p = { at: now.toISOString(), ids: ['giu'] };
  await syncNotesDefault(f.db, shop, 'fake', many(8), state, now, now.getTime() + NOTES_BY_STAFF_STEP_MS);
  assert.deepEqual(c.asked, [...many(7), 'giu'].map((u) => `${u}:1`));
});
