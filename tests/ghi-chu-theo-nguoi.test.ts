import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import {
  loadNotesByStaff, NOTES_BY_STAFF_CALLS_PER_HOUR, NOTES_BY_STAFF_EVERY_MIN, NOTES_BY_STAFF_PAGE_SIZE, NOTES_BY_STAFF_SLOW_EVERY_MIN,
  notesByStaffDue, notesByStaffOpen, recentDayNotes, saveNotesByStaff, syncNotesByStaff, type NotesByStaffState,
} from '../lib/pancake/customers-sync';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

// 17/12/2026 10h00 giờ VN (03:00Z): trong khung 7h30–18h00.
const now = new Date('2026-12-17T03:00:00Z');
const sec = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const shop = { id: 'p', shop_id: '1' };
const note = (id: string, iso: string, extra: Partial<SourceNote> = {}): SourceNote => ({ id, message: 'Ghi chú ảo', created_at: sec(iso), created_by: { id: 'cs1', name: 'NV ảo' }, ...extra });
const cust = (id: string, owner: string, notes: SourceNote[]): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: owner, phone_numbers: [], notes });
const emptyState = (): NotesByStaffState => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, saved: '' });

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

void test('ghi chú theo người: chọn người quá chu kỳ, người có ghi chú mới trong 60 phút trước, rồi cũ nhất trước', () => {
  const s = emptyState();
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  s.at = { 'p:a': ago(NOTES_BY_STAFF_EVERY_MIN + 50), 'p:b': ago(NOTES_BY_STAFF_EVERY_MIN + 5), 'p:c': ago(NOTES_BY_STAFF_EVERY_MIN - 1), 'p:d': ago(NOTES_BY_STAFF_EVERY_MIN + 1) };
  s.hot = { 'p:d': ago(20), 'p:a': ago(120) };
  assert.deepEqual(notesByStaffDue('p', ['a', 'b', 'c', 'd', 'e', 'e'], s, now), ['d', 'e', 'a', 'b']);
  // Vừa gặp 429: chu kỳ giãn, người quá chu kỳ thường nhưng chưa quá chu kỳ giãn thì chưa tới hạn.
  s.slowUntil = { p: new Date(now.getTime() + 10 * 60000).toISOString() };
  assert.ok(NOTES_BY_STAFF_SLOW_EVERY_MIN > NOTES_BY_STAFF_EVERY_MIN + 5 && NOTES_BY_STAFF_SLOW_EVERY_MIN <= NOTES_BY_STAFF_EVERY_MIN + 50);
  assert.deepEqual(notesByStaffDue('p', ['a', 'b'], s, now), ['a']);
});

void test('ghi chú theo người: chỉ chạy 7h30–18h00 giờ VN', () => {
  assert.equal(notesByStaffOpen(new Date('2026-12-17T00:29:00Z')), false); // 7h29
  assert.equal(notesByStaffOpen(new Date('2026-12-17T00:30:00Z')), true); // 7h30
  assert.equal(notesByStaffOpen(new Date('2026-12-17T10:59:00Z')), true); // 17h59
  assert.equal(notesByStaffOpen(new Date('2026-12-17T11:00:00Z')), false); // 18h00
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
  state.hour.p = { key: '2026-12-17T10', calls: NOTES_BY_STAFF_CALLS_PER_HOUR - 2 };
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], state, now);
  assert.equal(calls, 2);
  assert.equal(r.capped, true);
  assert.equal(r.staff, 2);
  assert.equal(state.hour.p.calls, NOTES_BY_STAFF_CALLS_PER_HOUR);
  assert.ok(state.at['p:a'] && state.at['p:b'] && !state.at['p:c'] && !state.at['p:d']);
  // Sang giờ mới thì đếm lại từ 0, người chưa quét được quét.
  const r2 = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b', 'c', 'd'], state, new Date(now.getTime() + 3600000));
  assert.equal(r2.capped, false);
  assert.ok(state.at['p:c'] && state.at['p:d']);
});

void test('ghi chú theo người: Pancake trả 429 thì giãn chu kỳ 1 giờ; ngoài giờ không gọi', async (t) => {
  const f = fixture(t);
  let calls = 0;
  setPancakeTransport(async () => { calls++; return new Response('too many', { status: 429, headers: { 'retry-after': '0' } }); });
  const state = emptyState();
  const r = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], state, now);
  assert.equal(r.throttled, true);
  assert.equal(r.staff, 0);
  assert.ok(Date.parse(state.slowUntil.p) - now.getTime() === 3600000);
  assert.ok(calls >= 1);
  const before = calls;
  const night = await syncNotesByStaff(f.db, shop, 'fake', ['a', 'b'], emptyState(), new Date('2026-12-17T15:00:00Z'));
  assert.equal(night.calls, 0);
  assert.equal(calls, before);
});
