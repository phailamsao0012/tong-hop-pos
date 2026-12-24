// Ghi chú bị xoá trên Pancake, phần hiếm gặp (plan 2026-12-17-ghi-chu-trong-ngay mục 11.9, 25/12/2026): một mã ở hai khách mà hai khách được đọc ở hai lượt khác nhau,
// hai ghi chú của một khách cùng bị xoá, và ranh giới của từng bước. Phần cơ bản ở tests/ghi-chu-da-xoa.test.ts và tests/ghi-chu-da-xoa-2.test.ts.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { d1 } from './support/d1-sqlite';
import { POS_ID, cust, fixture, note, now, pancake, sau, shop, so, xoa } from './support/ghi-chu-ao';
import { NOTES_LIVE_CHECK_SQL, noteStatements, syncCustomersBackfill, syncNotesByStaff, type CustomerCursor } from '../lib/pancake/customers-sync';
import { ensureNoteRemovedAt } from '../lib/pancake/note-removed';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

const CHOT = Date.parse('2026-12-24T11:05:00Z'), DEM = Date.parse('2026-12-24T16:00:00Z'), PHUT = 60000, GIO = 60 * PHUT, NGAY = 24 * GIO; // 18h05 và 23h00 giờ VN
type T = { after: (fn: () => void) => void; mock: typeof import('node:test').mock };
/** Đồng hồ giả, không in log; `chot` đọc một người (cs1 trước, cs2 sau) ở vòng chốt, `dem` là một lượt vòng duyệt đêm. */
function dung(t: T) {
  for (const k of ['log', 'warn'] as const) t.mock.method(console, k, () => {});
  t.mock.timers.enable({ apis: ['Date'], now });
  const f = fixture(t), s = so();
  const quet = async (luc: number) => { t.mock.timers.setTime(luc); await syncNotesByStaff(f.db, shop, 'k', ['cs1', 'cs2'], s, new Date(luc), Infinity, 100, 1); };
  const dem = async (luc: number) => { t.mock.timers.setTime(luc); await syncCustomersBackfill(f.db, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db)); };
  return { f, quet, duyet: dem };
}
const muoiLam = (gio: string) => note('chung', gio);

void test('ghi chú đã xoá: một mã ở hai khách của hai người, đọc ở hai lượt chốt khác nhau: bên còn đọc trước thì không mất phút nào, đọc sau thì lượt kế tiếp có lại ngay', async (t) => {
  const ra: Record<string, unknown[]> = {};
  for (const [loai, gio, ngay] of [['hôm nay', '24T01:00', '2026-12-24'], ['cũ', '15T01:00', '2026-12-15']] as const) for (const conTruoc of [true, false]) for (const xoaSom of [true, false]) {
    await t.test(`${loai}, bên ${conTruoc ? 'còn' : 'xoá'} đọc trước, xoá ${xoaSom ? 'trước' : 'sau'} lượt ban ngày`, async (u) => {
      const { f, quet, duyet } = dung(u as never as T), chung = muoiLam(gio), con = conTruoc ? 'cs1' : 'cs2', mat = conTruoc ? 'cs2' : 'cs1', so1: number[] = [];
      await f.luu([cust('a', [chung], con), cust('b', [chung], mat)]);
      f.raw.exec("UPDATE customer_notes SET customer_id='b' WHERE id='chung'");
      let da = xoaSom;
      pancake(() => [cust('a', [chung], con), cust('b', [da ? xoa(chung) : chung], mat)]);
      const xem = async () => { so1.push((await f.dem(ngay))[1]); };
      for (const p of [0, 5, 31, 36]) await quet(now.getTime() + p * PHUT);
      await xem(); da = true;
      await quet(CHOT); await xem(); await quet(CHOT + 5 * PHUT); await xem();
      await duyet(DEM); await xem();
      for (const p of [0, 5]) await quet(CHOT + NGAY + p * PHUT);
      await xem();
      ra[`${loai} ${conTruoc} ${xoaSom}`] = [...so1, f.cua('chung')];
    });
  }
  // Số cuộc: cuối ngày, 18h05, 18h10, 23h, tối hôm sau; rồi khách đang đứng tên. Bên xoá đọc trước thì chưa thể biết bên kia còn: sai đúng một lượt.
  const dung1 = [1, 1, 1, 1, 1, 'a'], mot = [1, 0, 1, 1, 1, 'a'];
  assert.deepEqual(ra, { 'hôm nay true true': dung1, 'hôm nay true false': dung1, 'hôm nay false true': dung1, 'hôm nay false false': mot, 'cũ true true': dung1, 'cũ true false': dung1, 'cũ false true': mot, 'cũ false false': mot });
});

void test('ghi chú đã xoá: ghi chú còn ở cả hai khách thì đứng yên một chỗ, bốn tối không ghi thêm dòng nào', async (t) => {
  const { f, quet, duyet } = dung(t as never as T), chung = muoiLam('15T01:10'), thay: unknown[] = [];
  const l = [cust('a', [chung, note('rieng', '15T01:00')], 'cs1'), cust('b', [chung], 'cs2')];
  await f.luu(l); pancake(() => l);
  f.raw.exec('CREATE TABLE dem_ghi (n INTEGER); INSERT INTO dem_ghi VALUES (0); CREATE TRIGGER dg AFTER UPDATE ON customer_notes BEGIN UPDATE dem_ghi SET n=n+1; END');
  for (let d = 0; d < 4; d++) { for (const p of [0, 5]) await quet(CHOT + d * NGAY + p * PHUT); await duyet(DEM + d * NGAY); thay.push(f.cua('chung'), (await f.dem('2026-12-15'))[0]); }
  assert.deepEqual([thay, f.raw.prepare('SELECT n FROM dem_ghi').get()!.n], [Array(4).fill(['a', 2]).flat(), 0]);
});

void test('ghi chú đã xoá: chỗ nhớ "còn ở khách khác" dùng chung cho vòng chốt và vòng duyệt đêm, quên sau 12 tiếng, và thôi nhớ khi bên đó cũng xoá', async (t) => {
  const chung = muoiLam('15T01:10'), a = cust('a', [chung], 'cs1'), b = cust('b', [xoa(chung)], 'cs2');
  for (const [ten, luc, ds, ra] of [
    ['đêm cùng ngày, trang chỉ có bên đã xoá', DEM, [b], ['chung', 'a']],
    ['quá 12 tiếng', CHOT + 13 * GIO, [b], ['chung xoá', 'b']],
    ['bên kia cũng xoá rồi, đọc bên kia trước', DEM, [cust('a', [xoa(chung)], 'cs1'), b], ['chung xoá', 'b']],
    ['bên kia cũng xoá rồi, đọc bên kia sau', DEM, [b, cust('a', [xoa(chung)], 'cs1')], ['chung xoá', 'b']],
  ] as [string, number, SourceCustomer[], string[]][]) await t.test(ten, async (u) => {
    const { f, quet, duyet } = dung(u as never as T);
    await f.luu([cust('a', [], 'cs1'), cust('b', [chung], 'cs2')]);
    let l: SourceCustomer[] = [a];
    pancake(() => l);
    await quet(CHOT); // chỉ đọc cs1: ghi chú còn ở a, web đang ghi ở b
    assert.deepEqual([f.con(), f.cua('chung')], [['chung'], 'b'], 'thấy còn ở khách khác thì chỉ nhớ, chưa chuyển');
    l = ds; await duyet(luc);
    assert.deepEqual([f.con()[0], f.cua('chung')], ra);
  });
  // Hai POS không dùng chung chỗ nhớ.
  await t.test('POS khác', async (u) => {
    const { f, quet } = dung(u as never as T), khac = { id: 'bio-nano', shop_id: '2' };
    await f.luu([cust('a', [], 'cs1'), cust('b', [chung], 'cs2')]);
    pancake(() => [a]); await quet(CHOT);
    pancake(() => [b]); u.mock.timers.setTime(DEM);
    await syncCustomersBackfill(f.db, khac, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db));
    assert.deepEqual([f.con()[0], f.cua('chung')], ['chung xoá', 'b']);
  });
});

void test('ghi chú đã xoá: khách không có mã, hoặc web ghi mã Pancake còn lại của cùng khách, thì không coi là khách khác', async (t) => {
  const { f, quet, duyet } = dung(t as never as T), chung = muoiLam('15T01:10');
  const { id: _id, customer_id: _ma, ...khongMa } = cust('a', [chung], 'cs1'); void _id; void _ma;
  for (const [ten, chu, con, ra] of [['không có mã', 'b', khongMa as SourceCustomer, 'chung xoá'], ['mã còn lại của cùng khách', 'b-src', cust('b', [chung], 'cs1'), 'chung xoá']] as const) {
    f.raw.exec('DELETE FROM customer_notes');
    await f.db.batch(noteStatements(f.db, POS_ID, chu, null, [chung], now.toISOString(), 'customer'));
    pancake(() => [con]); await quet(CHOT);
    pancake(() => [cust('b', [xoa(chung)], 'cs2')]); await duyet(DEM);
    assert.deepEqual([f.con()[0], f.cua('chung')], [ra, chu], ten);
  }
});

void test('ghi chú đã xoá: ghi chú hôm nay và ghi chú cũ của một khách cùng bị xoá thì cả hai ngày thôi đếm ngay trong ngày', async (t) => {
  const f = fixture(t), cu = note('cu', '20T03:00'), giu = note('giu', '22T03:00'), moi = note('moi', '24T01:00');
  const xua = (id: string, d: number): SourceNote => ({ ...note(id, '24T01:00'), created_at: Math.floor(now.getTime() / 1000) - d * 86400 });
  const x61 = xua('x61', 61), x63 = xua('x63', 63), chung = note('chung', '20T05:00');
  await f.luu([cust('a', [cu, giu, moi, x61, x63, chung]), cust('b', [note('b1', '20T04:00')])]);
  // Ghi chú "chung" còn ở khách b đọc cùng lượt; khách b chỉ bị xoá một ghi chú cũ, không có gì mới bị xoá: để vòng chốt lo.
  pancake(() => [cust('a', [xoa(cu), giu, xoa(moi), xoa(x61), xoa(x63), xoa(chung)]), cust('b', [xoa(note('b1', '20T04:00')), chung])]);
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now);
  assert.deepEqual([r.removed, f.con()], [3, ['b1', 'chung', 'cu xoá', 'giu', 'moi xoá', 'x61 xoá', 'x63']]);
  assert.deepEqual([(await f.dem())[1], (await f.dem('2026-12-20'))[0], (await f.dem('2026-12-22'))[1], f.dong('a')], [0, 2, 1, ['2026-12-22T03:00:00', 1]]);
  // Tới vòng chốt thì ghi chú cũ của b cũng thôi đếm, "chung" về đúng khách còn giữ nó.
  await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), new Date(CHOT));
  assert.deepEqual([f.con(), f.cua('chung')], [['b1 xoá', 'chung', 'cu xoá', 'giu', 'moi xoá', 'x61 xoá', 'x63'], 'b']);
});

void test('ghi chú đã xoá: một mã đã xoá ở cả hai khách thì dòng đang ở khách nào cũng được đánh dấu, danh sách xếp thế nào cũng vậy', async (t) => {
  for (const giu of ['k1', 'k2']) {
    const f = fixture(t), x = note('chung', '24T01:00'), y = note('y', '24T01:30');
    await f.luu(giu === 'k1' ? [cust('k2', []), cust('k1', [x, y])] : [cust('k1', []), cust('k2', [x, y])]);
    assert.equal(f.cua('chung'), giu);
    let l = [cust('k1', [xoa(x)]), cust('k2', [xoa(x)])];
    pancake(() => l);
    for (const luc of [now, sau(31)]) {
      const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), luc);
      assert.deepEqual([r.removed, f.con()], [1, ['chung xoá', 'y']], `dòng ở ${giu}`);
      f.raw.exec('UPDATE customer_notes SET removed_at=NULL'); l = [...l].reverse();
    }
  }
});

void test('ghi chú đã xoá: ghi chú kèm đơn không có mã khách vẫn đánh dấu được, khách khác thì không; mã khách đã có không bị xoá trắng', async (t) => {
  const f = fixture(t), n = note('n1', '24T01:00'), ghi = (khach: string | null, x: SourceNote, nguon: 'customer' | 'order') => f.db.batch(noteStatements(f.db, POS_ID, khach, null, [x], now.toISOString(), nguon));
  await ghi('a', n, 'customer');
  await ghi(null, { ...n, message: 'đã sửa', updated_at: n.created_at }, 'order');
  assert.deepEqual([f.cua('n1'), f.raw.prepare("SELECT message AS m FROM customer_notes WHERE id='n1'").get()!.m], ['a', 'đã sửa']);
  await ghi('b', xoa(n), 'order'); assert.deepEqual(f.con(), ['n1']);
  await ghi(null, xoa(n), 'order'); assert.deepEqual([f.con(), f.cua('n1')], [['n1 xoá'], 'a']);
});

void test('ghi chú đã xoá: xoá hai ghi chú trong ngày thì lần note cuối lùi về đúng ghi chú còn lại; web đang đếm ít hơn Pancake thì bước hạ số không nâng số', async (t) => {
  const a = [note('a1', '10T01:00'), note('a2', '24T02:00'), note('a3', '24T02:30')];
  for (const [mang, soDong] of [['24T02:00', 2], ['24T02:30', 3]] as const) {
    const f = fixture(t);
    await f.luu([cust('a', a)]);
    f.raw.prepare("UPDATE pos_customers SET last_note_at=?, note_count=? WHERE customer_id='a'").run(`2026-12-${mang}:00`, soDong);
    pancake(() => [cust('a', [a[0], xoa(a[1]), xoa(a[2])])]);
    const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now);
    assert.deepEqual([r.removed, f.dong('a')], [2, ['2026-12-10T01:00:00', 1]], `dòng khách đang mang ${mang}`);
  }
  const f = fixture(t), b = [note('b1', '10T01:00'), note('b2', '11T01:00'), note('b3', '24T02:30')];
  await f.luu([cust('b', b)]);
  f.raw.exec("UPDATE pos_customers SET last_note_at='2026-12-11T01:00:00', note_count=1 WHERE customer_id='b'");
  pancake(() => [cust('b', [b[0], b[1], xoa(b[2])])]);
  await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now);
  assert.deepEqual(f.dong('b'), ['2026-12-11T01:00:00', 1]);
});

void test('ghi chú đã xoá: vòng duyệt đêm không đụng ghi chú cũ hơn 62 ngày; ba nơi cùng thêm cột một lúc thì vẫn một cột', async (t) => {
  const { f, duyet } = dung(t as never as T), xa = { ...note('xa', '10T03:00'), created_at: Date.parse('2026-10-20T03:00:00Z') / 1000 };
  await f.luu([cust('a', [xa])]);
  f.raw.exec("UPDATE customer_notes SET removed_at='2026-10-21T00:00:00'");
  pancake(() => [cust('a', [xa])]);
  await duyet(DEM);
  assert.deepEqual(f.con(), ['xa xoá']);
  const raw = new DatabaseSync(':memory:');
  raw.exec('CREATE TABLE customer_notes (id TEXT PRIMARY KEY)');
  await Promise.all([1, 2, 3].map(() => ensureNoteRemovedAt(d1(raw), 1)));
  assert.equal((raw.prepare('PRAGMA table_info(customer_notes)').all() as { name: string }[]).filter((c) => c.name === 'removed_at').length, 1);
  raw.close();
});

void test('ghi chú đã xoá: câu tra ghi chú còn sống tìm thẳng theo mã ghi chú, không quét bảng', async (t) => {
  const f = fixture(t);
  const ke = (f.raw.prepare(`EXPLAIN QUERY PLAN ${NOTES_LIVE_CHECK_SQL}`).all('{"n1":"a"}') as { detail: string }[]).map((r) => r.detail).join('\n');
  assert.match(ke, /SEARCH n USING (COVERING )?INDEX sqlite_autoindex_customer_notes_1 \(id=\?\)/);
  assert.doesNotMatch(ke, /SCAN n\b/);
});
