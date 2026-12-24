// Ghi chú bị xoá trên Pancake (plan 2026-12-17-ghi-chu-trong-ngay mục 11.9, 25/12/2026): chỗ nhớ "còn ở khách khác" đã cũ, số điện thoại theo dòng khi đổi khách,
// ghi chú cũ được khôi phục trong ngày, lần ghi hỏng. Ngày của ghi chú ảo là 15/12, `f.dem` đếm cuộc của ngày đó.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { H, POS_ID, cust, dung, note, now, pancake, xoa, type T } from './support/ghi-chu-ao';
import { NOTES_OTHER_MAX, noteStatements, syncCustomersRecent } from '../lib/pancake/customers-sync';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';
import { callsHistory } from '../lib/reports/calls-history';

const N15 = '2026-12-15', x = note('x', '15T03:00'), bo = (n: SourceNote, luc: number): SourceNote => ({ ...n, removed_at: Math.floor(luc / 1000) });
type F = ReturnType<typeof dung>['f'];
/** Hai khách cùng giữ ghi chú x, dòng trên web đứng tên b. */
async function haiKhach(f: F, a: SourceCustomer = cust('a', [x], 'cs1'), b: SourceCustomer = cust('b', [x], 'cs2')) {
  await f.luu([a, b]);
  f.raw.prepare("UPDATE customer_notes SET customer_id='b', phone=? WHERE id='x'").run(b.phone_numbers?.[0] ?? null);
}
const dem = async (f: F) => (await f.dem(N15))[1];
/** Lần đầu ghi vào customer_notes thì chỉ `cat` câu đầu tới được bảng rồi báo lỗi (tắt web, ổ đĩa bận giữa chừng); `so` = số câu của lần ghi đó. */
function dut(f: F, cat: number) {
  const r = { so: 0, db: f.db };
  r.db = new Proxy(f.db, { get: (o, p) => { const v = Reflect.get(o, p) as unknown; return p !== 'batch' ? (typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(o) : v) : async (l: { sql: string }[]) => {
    if (r.so || !l.some((s) => s.sql.includes('customer_notes'))) return f.db.batch(l as never);
    r.so = l.length; await f.db.batch(l.slice(0, cat) as never); throw new Error('database is locked');
  }; } });
  return r;
}

void test('ghi chú đã xoá, chỗ nhớ đã cũ: cả hai bên cùng bị xoá sau lúc nhớ thì không sống lại, kể cả khi khách còn giữ nó đã bị gộp trên Pancake', async (t) => {
  for (const gop of [false, true]) await t.test(gop ? 'khách a bị gộp vào khách c' : 'hai khách còn nguyên', async (u) => {
    const { f, quet, duyet } = dung(u as never as T), het = bo(x, H(18, 20)), so1: number[] = [];
    await haiKhach(f);
    let l = [cust('a', [x], 'cs1'), cust('b', [x], 'cs2')]; pancake(() => l);
    await quet(H(18, 5)); so1.push(await dem(f)); // đọc a: còn, web đang ghi ở b nên nhớ lại
    l = [cust(gop ? 'c' : 'a', [het], 'cs1'), cust('b', [het], 'cs2')];
    await quet(H(18, 30)); so1.push(await dem(f)); // đọc b: vừa bị xoá
    const ca = l; l = [ca[1]]; await duyet(H(23)); so1.push(await dem(f)); l = ca; // vòng đêm chỉ gặp b
    for (const p of [5, 10]) await quet(H(18, p, 1));
    so1.push(await dem(f));
    assert.deepEqual([so1, f.con()], [[1, 0, 0, 0], ['x xoá']]);
  });
});

void test('ghi chú đã xoá, chỗ nhớ đã cũ: dòng đã về khách a rồi bị xoá ở a thì vòng đêm gặp khách b không làm nó sống lại', async (t) => {
  const { f, log, quet, duyet } = dung(t as never as T), b = cust('b', [bo(x, H(15, 30))], 'cs2');
  await haiKhach(f);
  let l: SourceCustomer[] = [cust('a', [x], 'cs1'), b]; pancake(() => l);
  await quet(H(18, 5)); await quet(H(18, 10)); assert.deepEqual([f.cua('x'), await dem(f)], ['a', 1]);
  // Chuyển xong trong vòng chốt thì câu log cuối vòng không còn kể ghi chú này.
  assert.match(log.find((s) => s.startsWith('vòng chốt ngày'))!, /xong 18:10, 2 người, 2 lượt$/);
  l = [{ ...cust('a', [bo(x, H(18, 12))], 'cs1'), updated_at: '2026-12-24T11:12:00' }];
  t.mock.timers.setTime(H(18, 15)); await syncCustomersRecent(f.db, { id: POS_ID, shop_id: '1' }, 'k', 3, 25, await loadNotesPending(f.db));
  assert.equal(await dem(f), 0);
  l = [b]; await duyet(H(23)); assert.deepEqual([f.con(), f.cua('x')], [['x xoá'], 'a']);
});

void test('ghi chú đã xoá: bên b xoá SAU lúc thấy a còn thì chưa biết a có bị xoá theo không, nên đánh dấu; đọc lại a mà còn thì có lại', async (t) => {
  const { f, quet, duyet } = dung(t as never as T);
  await haiKhach(f);
  let l = [cust('a', [x], 'cs1'), cust('b', [x], 'cs2')]; pancake(() => l);
  await quet(H(18, 5));
  l = [cust('a', [x], 'cs1'), cust('b', [bo(x, H(18, 6))], 'cs2')];
  await quet(H(18, 10)); assert.deepEqual([f.con(), f.cua('x')], [['x xoá'], 'b']);
  await duyet(H(23)); assert.deepEqual([f.con(), f.cua('x'), await dem(f)], [['x'], 'a', 1]);
});

void test('ghi chú đã xoá, chỗ nhớ đã cũ: nội dung nhân viên vừa sửa không bị bản nhớ ghi đè', async (t) => {
  const { f, quet, duyet } = dung(t as never as T), moi = { ...x, message: 'Nội dung mới', updated_at: H(19) / 1000 };
  await haiKhach(f);
  let l: SourceCustomer[] = [cust('a', [x], 'cs1'), cust('b', [x], 'cs2')]; pancake(() => l);
  await quet(H(18, 5)); // nhớ: x còn ở a với nội dung cũ
  l = [{ ...cust('a', [moi], 'cs1'), updated_at: '2026-12-24T12:00:00' }];
  t.mock.timers.setTime(H(19, 5)); await syncCustomersRecent(f.db, { id: POS_ID, shop_id: '1' }, 'k', 3, 25, await loadNotesPending(f.db));
  l = [cust('b', [bo(x, H(17))], 'cs2')]; await duyet(H(23));
  assert.deepEqual({ ...f.raw.prepare("SELECT customer_id AS c, message AS m, removed_at AS r FROM customer_notes WHERE id='x'").get() }, { c: 'a', m: 'Nội dung mới', r: null });
});

void test('ghi chú đã xoá: chuyển dòng sang khách khác thì số điện thoại đi theo, khách đó không có số thì để trống; Lịch sử cuộc gọi không ghép tên khách này với số của khách kia', async (t) => {
  const SO = { a: '0911111111', b: '0922222222' }, kh = (id: 'a' | 'b', notes: SourceNote[], giu: string, coSo = true): SourceCustomer => ({ ...cust(id, notes, giu), name: `Khách ảo ${id}`, phone_numbers: coSo ? [SO[id]] : [] });
  // dòng còn sống đọc cùng lượt / đọc hai lượt qua chỗ nhớ / dòng đang mang dấu đã xoá.
  for (const cach of ['cùng lượt', 'hai lượt', 'đang mang dấu'] as const) for (const coSo of [true, false]) await t.test(`${cach}, khách a ${coSo ? 'có' : 'không có'} số`, async (u) => {
    const { f, quet, duyet } = dung(u as never as T), a = kh('a', [x], 'cs1', coSo), b = kh('b', [x], 'cs2'), bXoa = kh('b', [bo(x, H(17))], 'cs2');
    await haiKhach(f, a, b);
    if (cach === 'đang mang dấu') f.raw.exec("UPDATE customer_notes SET removed_at='2026-12-24T10:00:00'");
    pancake(() => (cach === 'đang mang dấu' ? [a] : [a, bXoa]));
    if (cach === 'cùng lượt') await duyet(H(23)); else { await quet(H(18, 5)); await quet(H(18, 10)); }
    assert.deepEqual({ ...f.raw.prepare("SELECT customer_id AS c, phone AS p, removed_at AS r FROM customer_notes WHERE id='x'").get() }, { c: 'a', p: coSo ? SO.a : null, r: null });
    Object.assign(env as object, { DB: f.db });
    const ls = await callsHistory('cs1', N15, N15, [POS_ID], H(23, 30));
    assert.deepEqual(ls.items.map((i) => [i.customer, i.customerId, i.phone]), [['Khách ảo a', 'a', coSo ? SO.a : null]]);
  });
  // Dòng ghi từ đơn mang mã Pancake còn lại của chính khách đó, hoặc chưa có mã khách: không phải đổi khách, số trên đơn được giữ.
  for (const ma of ['a-src', null]) await t.test(`dòng ghi từ đơn, mã khách ${ma ?? 'trống'}`, async (u) => {
    const { f, quet } = dung(u as never as T), a = kh('a', [x], 'cs1', false);
    await f.db.batch(noteStatements(f.db, POS_ID, ma, '0933333333', [x], now.toISOString(), 'order'));
    f.raw.exec("UPDATE customer_notes SET removed_at='2026-12-24T10:00:00'");
    pancake(() => [a]); await quet(H(18, 5));
    assert.deepEqual({ ...f.raw.prepare("SELECT customer_id AS c, phone AS p, removed_at AS r FROM customer_notes WHERE id='x'").get() }, { c: 'a', p: '0933333333', r: null });
  });
});

void test('ghi chú đã xoá: xoá nhầm ghi chú hôm nay và ghi chú cũ rồi khôi phục ghi chú cũ thì ngày cũ có lại ngay trong ngày', async (t) => {
  const { f, quet } = dung(t as never as T), moi = note('moi', '24T02:00');
  await f.luu([cust('a', [x, moi], 'cs1')]);
  let l = [cust('a', [bo(x, H(9, 30)), bo(moi, H(9, 30))], 'cs1')]; pancake(() => l);
  await quet(H(10)); assert.deepEqual([f.con(), await dem(f)], [['moi xoá', 'x xoá'], 0]);
  l = [cust('a', [x, bo(moi, H(9, 30))], 'cs1')];
  for (const p of [0, 5]) await quet(H(11, p)); // cs2 rồi tới cs1
  assert.deepEqual([f.con(), await dem(f)], [['moi xoá', 'x'], 1]);
});

void test('ghi chú đã xoá: lần ghi của vòng đêm bị hỏng thì lượt sau vẫn chuyển đúng khách; chuyển xong thì log thôi đếm', async (t) => {
  for (const hong of [false, true]) await t.test(hong ? 'hỏng một lần' : 'ghi được ngay', async (u) => {
    const { f, log, quet, duyet } = dung(u as never as T), cau = () => log.splice(0).filter((s) => /dừng vòng|vòng chốt ngày/.test(s)).map((s) => /\d+(?: trở lên)? ghi chú web đang ghi ở khách khác/.exec(s)?.[0] ?? 'không nói');
    await haiKhach(f);
    let l: SourceCustomer[] = [cust('a', [x], 'cs1'), cust('b', [xoa(x)], 'sale9')]; pancake(() => l);
    for (const p of [5, 10]) await quet(H(18, p)); // b do người ngoài CSKH giữ, vòng chốt không đọc tới
    assert.deepEqual([cau(), f.cua('x')], [['1 ghi chú web đang ghi ở khách khác'], 'b']);
    l = [cust('b', [xoa(x)], 'sale9')];
    if (hong) { await assert.rejects(duyet(H(23), dut(f, 0).db), /database is locked/); assert.deepEqual([f.cua('x'), cau()], ['b', ['1 ghi chú web đang ghi ở khách khác']]); }
    await duyet(H(23, 1)); assert.deepEqual([f.con(), f.cua('x')], [['x'], 'a']);
    log.length = 0; await duyet(H(23, 2)); assert.deepEqual(cau(), ['không nói']);
  });
});

void test('ghi chú đã xoá: chỗ nhớ có trần, đầy thì log ghi "trở lên" và ghi chú không nhớ được thì đánh dấu như khi chưa có chỗ nhớ', async (t) => {
  const { f, log, quet, duyet } = dung(t as never as T), l1 = Array.from({ length: NOTES_OTHER_MAX + 1 }, (_, i) => note(`n${i}`, '15T03:00'));
  await f.luu([cust('a', [], 'cs1'), cust('b', l1, 'sale9')]);
  let l = [cust('a', l1, 'cs1')]; pancake(() => l);
  for (const p of [5, 10]) await quet(H(18, p));
  assert.ok(log.some((s) => s.includes(`${NOTES_OTHER_MAX} trở lên ghi chú web đang ghi ở khách khác`)));
  l = [cust('b', l1.map((n) => xoa(n)), 'sale9')]; await duyet(H(23));
  assert.deepEqual({ ...f.raw.prepare("SELECT SUM(customer_id='a' AND removed_at IS NULL) AS a, SUM(customer_id='b' AND removed_at IS NOT NULL) AS b, COUNT(*) AS n FROM customer_notes").get() }, { a: NOTES_OTHER_MAX, b: 1, n: NOTES_OTHER_MAX + 1 });
});

void test('ghi chú đã xoá: chỗ nhớ đầy thì ghi chú đang nhớ vẫn được cập nhật giờ vừa thấy còn', async (t) => {
  const { f, quet, duyet } = dung(t as never as T), khac = Array.from({ length: NOTES_OTHER_MAX }, (_, i) => note(`n${i}`, '16T03:00')), ca = [x, ...khac];
  await f.luu([cust('a', ca, 'cs1'), cust('b', ca, 'cs2')]); f.raw.exec("UPDATE customer_notes SET customer_id='b'");
  let l = [cust('a', ca, 'cs1'), cust('b', ca, 'cs2')]; pancake(() => l);
  await quet(H(18, 5));
  // 19h00 khách b bị xoá x. Vòng đêm đọc lại a, vẫn còn, rồi mới tới b.
  l = [cust('a', ca, 'cs1')]; await duyet(H(23));
  l = [cust('b', [bo(x, H(19)), ...khac], 'cs2')]; await duyet(H(23, 5));
  assert.deepEqual([f.cua('x'), await dem(f)], ['a', 1]);
});

void test('ghi chú đã xoá: lần ghi dừng sau bất kỳ câu nào thì lượt sau vẫn chuyển đúng khách và vẫn đếm', async (t) => {
  // Khách b có thay đổi khác, nên câu ghi của b cũng đánh dấu x trong cùng lần ghi.
  for (const luot of ['vòng đêm', 'vòng chốt'] as const) for (let cat = 0, so = 1; cat < so; cat++) await t.test(`${luot}, dừng sau ${cat} câu`, async (u) => {
    const { f, quet, duyet } = dung(u as never as T), a = cust('a', [x], 'cs1'), b = { ...cust('b', [bo(x, H(15, 30))], 'cs2'), updated_at: '2026-12-24T09:00:00' }, d = dut(f, cat);
    await haiKhach(f);
    let l: SourceCustomer[] = [a, b]; pancake(() => l);
    await quet(H(18, 5)); // đọc a: còn, web đang ghi ở b nên nhớ
    if (luot === 'vòng đêm') { l = [b]; await assert.rejects(duyet(H(23), d.db), /database is locked/); await duyet(H(23, 10)); }
    else { await assert.rejects(quet(H(18, 10), d.db), /database is locked/); for (const p of [25, 30]) await quet(H(18, p)); }
    assert.deepEqual([f.con(), f.cua('x'), await dem(f)], [['x'], 'a', 1]);
    so = d.so; assert.ok(so >= 2);
  });
});

void test('ghi chú đã xoá: chỉ chuyển khách khi bên kia xoá trước hoặc đúng lúc thấy bên này còn, giờ xoá không đọc được thì đánh dấu; máy đặt múi giờ nào cũng vậy', async (t) => {
  const cu = process.env.TZ, luc = H(18, 5) / 1000;
  try {
    for (const tz of ['UTC', 'Asia/Ho_Chi_Minh', 'America/Los_Angeles']) for (const [ten, removed_at, con] of [['trước 1 giây', luc - 1, 'x'], ['đúng lúc', luc, 'x'], ['đúng lúc, giờ dạng chữ', '2026-12-24T11:05:00', 'x'],
      ['sau 1 giây', luc + 1, 'x xoá'], ['không đọc được', 'không rõ', 'x xoá']] as const) await t.test(`xoá ${ten}, máy ${tz}`, async (u) => {
      process.env.TZ = tz;
      const { f, quet } = dung(u as never as T);
      await haiKhach(f);
      pancake(() => [cust('a', [x], 'cs1'), cust('b', [{ ...x, removed_at }], 'cs2')]);
      for (const p of [5, 10]) await quet(H(18, p));
      assert.deepEqual([f.con(), f.cua('x')], [[con], con === 'x' ? 'a' : 'b']);
    });
  } finally { if (cu === undefined) delete process.env.TZ; else process.env.TZ = cu; }
});

void test('ghi chú đã xoá: bước đồng bộ 5 phút đánh dấu ở khách b trước, vòng chốt đọc tới b mà đang nhớ a còn thì chuyển sang a, có lại ngay trong tối', async (t) => {
  const { f, quet } = dung(t as never as T), b = { ...cust('b', [bo(x, H(17))], 'cs2'), updated_at: '2026-12-24T11:06:00' };
  await haiKhach(f);
  let l: SourceCustomer[] = [cust('a', [x], 'cs1'), cust('b', [x], 'cs2')]; pancake(() => l);
  await quet(H(18, 5));
  l = [b]; t.mock.timers.setTime(H(18, 7)); await syncCustomersRecent(f.db, { id: POS_ID, shop_id: '1' }, 'k', 3, 25, await loadNotesPending(f.db));
  assert.deepEqual([f.con(), f.cua('x')], [['x xoá'], 'b']);
  await quet(H(18, 10)); assert.deepEqual([f.con(), f.cua('x'), await dem(f)], [['x'], 'a', 1]);
});
