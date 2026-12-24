// Chọn ô QR trong khung camera (lib/voucher/vung-quet.ts) và bộ voucher ảo của bản demo (lib/demo/voucher.ts). Không có mã thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BO_AO, maAo, seedVoucher } from '../lib/demo/voucher';
import { addDays, todayVn } from '../lib/shared/report-time';
import { trangVoucher, type TrangVoucher } from '../lib/voucher/so-lieu';
import { chonQr, laQrVoucher, oGiua } from '../lib/voucher/vung-quet';
import { demoWorld } from './support/d1-sqlite';
import { nguoi } from './support/voucher-thu';

const M = 'XX-YY-7K4MPA', M2 = 'XX-YY-9QX3TD', LINK = 'https://vidu.test/abc';
void test('chỉ coi là QR voucher khi giống một mã: đường link, chữ dài, chữ quá ngắn thì không', () => {
  for (const s of [M, '7K4MPA', ` ${M}\n`]) assert.equal(laQrVoucher(s), true, s);
  for (const s of [LINK, 'http:/a', 'WIFI:S:kho;T:WPA;P:1234;;', 'a@b.vn', '12345', '', 'x'.repeat(41), 'shop=1&id=2']) assert.equal(laQrVoucher(s), false, s);
});

void test('nhiều QR trong khung: lấy mã voucher trước, rồi tới ô gần giữa nhất; Android bỏ ô nằm ngoài phần nhìn thấy', () => {
  assert.deepEqual(oGiua(1920, 1080), { x: 420, y: 0, canh: 1080 }); assert.deepEqual(oGiua(720, 1280), { x: 0, y: 280, canh: 720 });
  const o = (chu: string, x: number, y = 540) => ({ chu, x, y });
  assert.equal(chonQr([], 1920, 1080), null); assert.equal(chonQr([o('', 960)], 1920, 1080), null);
  assert.equal(chonQr([o(LINK, 960), o(M, 600)], 1920, 1080), M, 'link nằm giữa vẫn nhường mã voucher');
  assert.equal(chonQr([o(M, 600), o(M2, 1000)], 1920, 1080), M2, 'hai tờ cạnh nhau: lấy tờ gần giữa');
  assert.equal(chonQr([o(LINK, 960)], 1920, 1080), LINK, 'chỉ có link thì trả về để nhắc');
  assert.equal(chonQr([o(M, 100)], 1920, 1080, true), null); assert.equal(chonQr([o(M, 100)], 1920, 1080), M); assert.equal(chonQr([o(M, 430)], 1920, 1080, true), M);
});

void test('bản demo: 300 mã ảo khác nhau, đủ mọi tình huống, nạp lại không sinh thêm', async (t) => {
  const ds = maAo(); assert.equal(new Set(ds).size, 300); assert.ok(ds.every((m) => /^[A-Z0-9]{6}$/.test(m) && /\d/.test(m) && /[A-Z]/.test(m))); assert.deepEqual(maAo(), ds);
  const now = Date.now(), nay = todayVn(now), f = await demoWorld(Array.from({ length: 45 }, (_, i) => addDays(nay, i - 44)), now); t.after(() => f.raw.close());
  assert.equal(await seedVoucher(f.db, now), true);
  const r = await trangVoucher(f.db, nguoi('owner'), now) as TrangVoucher;
  assert.equal(r.tong.tong, 300); assert.ok(r.tong.doi > 30 && r.tong.giu > 100 && r.tong.chua > 80); assert.equal(r.tong.bo, 2); assert.equal(r.vua.length, 6); assert.ok(r.goi.length > 20);
  assert.equal(new Set(r.can.map((v) => v.tieuDe)).size, r.can.length, 'mỗi loại việc một tờ'); assert.ok(r.can.length >= 6, r.can.map((v) => v.tieuDe).join(' | '));
  assert.ok(r.bo.every((b, i) => b.ten === BO_AO[i].ten));
  const dem = () => f.raw.prepare('SELECT (SELECT COUNT(*) FROM voucher_ma) AS a,(SELECT COUNT(*) FROM voucher_don) AS b').get(), truoc = { ...dem() };
  assert.equal(await seedVoucher(f.db, now), true); assert.deepEqual({ ...dem() }, truoc);
});
