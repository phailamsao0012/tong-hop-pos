// Chọn ô QR trong khung camera (lib/voucher/vung-quet.ts) và bộ voucher ảo của bản demo (lib/demo/voucher.ts). Không có mã thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BO_AO, maAo, seedVoucher } from '../lib/demo/voucher';
import { addDays, todayVn } from '../lib/shared/report-time';
import { trangVoucher, type TrangVoucher } from '../lib/voucher/so-lieu';
import { chonQr, duGo, laQrVoucher, laSoDon, mucGo, oGiua, tachMa } from '../lib/voucher/vung-quet';
import { demoWorld } from './support/d1-sqlite';
import { nguoi } from './support/voucher-thu';

const M = 'XX-YY-7K4MPA', M2 = 'XX-YY-9QX3TD', LINK = 'https://vidu.test/abc', DAU = ['XX-YY-', 'XX-ZW-'];
void test('chỉ coi là QR voucher khi đúng dạng mã: mã vận đơn, đường link, số điện thoại, chữ khác thì không', () => {
  for (const s of [M, '7K4MPA', ` ${M}\n`, 'xx-zw-9qx3td']) assert.equal(laQrVoucher(s, DAU), true, s);
  for (const s of [LINK, 'http:/a', 'WIFI:S:kho;T:WPA;P:1234;;', 'a@b.vn', '12345', '123456', 'ABCDEF', '', 'x'.repeat(41), 'shop=1&id=2', 'SPXVN0612345678', '861234567890', 'GYN8Q4WK', '0900000001', 'QQ-YY-7K4MPA', 'XX-YY-', 'XX-YY-7K4MP', 'XX-YY-7K4MPAA']) assert.equal(laQrVoucher(s, DAU), false, s);
  assert.equal(laQrVoucher(M, []), false, 'chưa có danh sách bộ thì chỉ nhận mã 6 ký tự'); assert.equal(laQrVoucher('7K4MPA', []), true);
});

void test('súng quét gõ nhầm ô: tách mã voucher khỏi số đơn, nhận ra số đơn ở ô mã', () => {
  assert.deepEqual(tachMa(M, DAU), { ma: M, don: '' }); assert.deepEqual(tachMa('7K4MPA', DAU), { ma: '7K4MPA', don: '' });
  assert.deepEqual(tachMa(`12345${M}`, DAU), { ma: M, don: '12345' }); assert.deepEqual(tachMa(`12345 ${M.toLowerCase()} `, DAU), { ma: M.toLowerCase(), don: '12345' });
  for (const s of ['12345', '', '123457K4MPA', `${M}12345`, LINK, 'https://pos.pancake.vn/shop/1/orders?order_id=12']) assert.equal(tachMa(s, DAU), null, s);
  for (const s of ['12345', ' #12345 ', 'https://pos.pancake.vn/shop/1/orders?order_id=12']) assert.equal(laSoDon(s), true, s);
  for (const s of ['12', M, '7K4MPA', '123A', '', LINK]) assert.equal(laSoDon(s), false, s);
});

void test('súng quét gõ từng chữ vào ô số đơn: số đơn mấy chữ số cũng chỉ tách đúng một lần, khi mã đã đủ', () => {
  // Như ô "Số đơn": chữ tới đâu xét tới đó, tách được thì ô còn lại số đơn, chữ gõ sau nối tiếp vào đó.
  const go = (so: string, ma: string) => { let don = '', maO = ''; for (const c of so + ma) { don += c; const x = tachMa(don, DAU); if (x) { maO = x.ma; don = x.don; } } return { don, ma: maO }; };
  for (const so of ['101', '2001', '20012', '200123', '2001234', '20012345']) for (const ma of [M, M.toLowerCase(), 'XX-ZW-9QX3TD']) assert.deepEqual(go(so, ma), { don: so, ma }, `${so} + ${ma}`);
  for (const so of ['101', '2001', '20012', '200123', '2001234', '20012345']) assert.deepEqual(go(so, ''), { don: so, ma: '' });
  assert.deepEqual(go('', M), { don: '', ma: M }); assert.equal(tachMa('2001XX', DAU), null); assert.deepEqual(tachMa('2001QQ', DAU), { ma: '2001QQ', don: '' }, 'không phải đoạn đầu của phần đầu mã thì vẫn là một mã 6 ký tự');
});

void test('gõ tới đâu thì hỏi máy chủ: đủ 6 ký tự cuối, đủ số điện thoại, hoặc chữ đã bị bộ gõ gộp phím', () => {
  for (const s of ['7K4MPA', M, 'xx-yy-7k4mpa', '7K4 MPA', 'xxyy7k4mpa', '0900000001', '+84 900 000 001', 'R9J3Ũ', 'xx-yy-r9j3ũ', '7K4MPAX']) assert.equal(duGo(s, DAU), true, s);
  for (const s of ['', '7K4MP', 'XX-YY-', 'XX-YY-7K4MP', 'XXYY7K', '09000', '0900 000', 'Ả7', '1234567']) assert.equal(duGo(s, DAU), false, s);
  assert.equal(duGo('R9J3Ũ'.normalize('NFD'), DAU), true);
  // Chữ đang mang dấu thì không tự hỏi, đợi người gõ bấm Enter: hỏi giữa chừng là mỗi đoạn gõ dở tính một lượt sai.
  for (const [s, n] of [['7K4MPA', 2], ['0900000001', 2], ['R9J3Ũ', 1], ['xx-yy-r9j3ũ', 1], ['7K4MP', 0], ['Ả7', 0]] as const) assert.equal(mucGo(s, DAU), n, s);
});

void test('nhiều QR trong khung: lấy mã voucher trước, rồi tới ô gần giữa nhất; Android bỏ ô nằm ngoài phần nhìn thấy', () => {
  assert.deepEqual(oGiua(1920, 1080), { x: 420, y: 0, canh: 1080 }); assert.deepEqual(oGiua(720, 1280), { x: 0, y: 280, canh: 720 });
  const o = (chu: string, x: number, y = 540) => ({ chu, x, y });
  assert.equal(chonQr([], 1920, 1080, DAU), null); assert.equal(chonQr([o('', 960)], 1920, 1080, DAU), null);
  for (const la of [LINK, 'SPXVN0612345678']) assert.equal(chonQr([o(la, 960), o(M, 600)], 1920, 1080, DAU), M, `${la} nằm giữa vẫn nhường mã voucher`);
  assert.equal(chonQr([o(M, 600), o(M2, 1000)], 1920, 1080, DAU), M2, 'hai tờ cạnh nhau: lấy tờ gần giữa');
  assert.equal(chonQr([o(LINK, 960)], 1920, 1080, DAU), LINK, 'chỉ có link thì trả về để nhắc');
  assert.equal(chonQr([o(M, 100)], 1920, 1080, DAU, true), null); assert.equal(chonQr([o(M, 100)], 1920, 1080, DAU), M); assert.equal(chonQr([o(M, 430)], 1920, 1080, DAU, true), M);
});

void test('bản demo: 300 mã ảo khác nhau, đủ mọi tình huống, nạp lại không sinh thêm', async (t) => {
  const ds = maAo(); assert.equal(new Set(ds).size, 300); assert.ok(ds.every((m) => /^[A-Z0-9]{6}$/.test(m) && /\d/.test(m) && /[A-Z]/.test(m))); assert.deepEqual(maAo(), ds);
  const now = Date.now(), nay = todayVn(now), f = await demoWorld(Array.from({ length: 45 }, (_, i) => addDays(nay, i - 44)), now); t.after(() => f.raw.close());
  assert.equal(await seedVoucher(f.db, now), true);
  const r = await trangVoucher(f.db, nguoi('owner'), now) as TrangVoucher;
  assert.equal(r.tong.tong, 300); assert.ok(r.tong.doi > 35 && r.tong.giu > 200); assert.equal(r.tong.chua, 0); assert.equal(r.tong.bo, 2); assert.equal(r.ngauNhien, true); assert.equal(r.goi.length, 0);
  assert.equal(r.dinh.length, 7); assert.equal(r.dinh.filter((d) => d.choDon).length, 3);
  assert.equal(new Set(r.can.map((v) => v.tieuDe)).size, r.can.length, 'mỗi loại việc một tờ'); assert.ok(r.can.length >= 6, r.can.map((v) => v.tieuDe).join(' | '));
  assert.ok(r.bo.every((b, i) => b.ten === BO_AO[i].ten));
  const dem = () => f.raw.prepare('SELECT (SELECT COUNT(*) FROM voucher_ma) AS a,(SELECT COUNT(*) FROM voucher_don) AS b').get(), truoc = { ...dem() };
  assert.equal(await seedVoucher(f.db, now), true); assert.deepEqual({ ...dem() }, truoc);
});
