import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHO_MAC_DINH, KHONG_RO, choBang, choDanhSach, choMotDon, choSo, docCho, kiemCho, type ChoRow } from '../lib/reports/cho-xac-nhan';
import { choDon, choReport, luuCho } from '../lib/reports/cho-xac-nhan-report';
import { POS } from '../lib/shared/report-model';
import type { VdPerson } from '../lib/reports/van-don';
import { demoWorld } from './support/d1-sqlite';

const nguoi = (id: string, dept: VdPerson['dept']): [string, VdPerson] => [id, { id, name: id, team: '', dept }];
const people = new Map([nguoi('s1', 'Sale'), nguoi('s2', 'Sale'), nguoi('c1', 'CSKH'), nguoi('v1', 'Vận đơn'), nguoi('v2', 'Vận đơn')]);
const NOW = Date.parse('2026-12-28T09:00:00Z'); // 16h00 giờ VN
/** Bước: [mã trạng thái, giờ VN, người bấm] của ngày 28/12/2026. */
const don = (status_code: number, ...b: [number, string, string][]): ChoRow => ({ id: 'x', order_id: 'X', pos_id: 'p1', status_code, seller_id: 's1',
  history: JSON.stringify(b.map(([status, gio, editor_id]) => ({ old_status: null, status, editor_id, updated_at: new Date(Date.parse(`2026-12-28T${gio}:00+07:00`)).toISOString().slice(0, 19) }))) });
const xep = (r: ChoRow) => choMotDon(r, people, CHO_MAC_DINH, NOW);

void test('đủ hai mốc: tính phút từ Đã xác nhận tới Đang đóng hàng, người bấm mốc hai là Vận đơn', () => {
  const d = xep(don(8, [0, '14:45', 's1'], [1, '14:49', 's1'], [8, '14:57', 'v1']));
  assert.deepEqual([d.nhom, d.phut, d.sale, d.vd], ['xong', 8, 's1', 'v1']);
  // CSKH bấm giúp vẫn tính, đơn vẫn thuộc người lên đơn.
  assert.equal(xep(don(2, [1, '09:00', 'c1'], [8, '09:10', 'v1'], [2, '11:00', 'v1'])).nhom, 'xong');
});
void test('chưa tới mốc hai: đang chờ, đo tới lúc xem', () => {
  assert.deepEqual([xep(don(1, [1, '15:20', 's1'])).nhom, xep(don(1, [1, '15:20', 's1'])).phut], ['dangCho', 40]);
});
void test('đổi trạng thái nhiều lần: lấy lần đầu của mốc một và lần đầu mốc hai sau đó; lịch sử lộn thứ tự vẫn đúng', () => {
  const d = xep(don(2, [8, '10:30', 'v2'], [1, '10:00', 's1'], [1, '10:20', 's1'], [8, '10:12', 'v1'], [2, '15:00', 'v1']));
  assert.deepEqual([d.nhom, d.phut, d.vd], ['xong', 12, 'v1']);
  assert.equal(xep(don(1, [8, '09:00', 'v1'], [1, '09:30', 's1'])).nhom, 'dangCho');
});
void test('ngoài giờ làm để riêng, đúng ở hai mép 8h00 và 17h30', () => {
  const nhom = (a: string) => xep(don(8, [1, a, 's1'], [8, '23:50', 'v1'])).nhom;
  assert.deepEqual(['07:59', '08:00', '17:29', '17:30'].map(nhom), ['ngoaiGio', 'xong', 'xong', 'ngoaiGio']);
});
void test('luồng khác và đơn thiếu lịch sử không lẫn vào số chờ', () => {
  assert.equal(xep(don(8, [17, '09:00', 's1'], [1, '09:30', 'v1'], [8, '09:40', 'v1'])).nhom, 'quaCho17');
  assert.equal(xep(don(17, [17, '09:00', 's1'])).nhom, 'quaCho17');
  assert.equal(xep(don(8, [1, '09:30', 'v1'], [8, '09:40', 'v1'])).nhom, 'nguoiKhac');
  assert.equal(xep(don(6, [1, '09:30', 's1'], [6, '09:40', 's1'])).nhom, 'huy');
  assert.equal(xep(don(2, [1, '09:30', 's1'], [2, '09:40', 'v1'])).nhom, 'nhayCoc');
  // Pancake không ghi người bấm: đơn nhảy cóc, đơn hủy vẫn vào đúng nhóm của nó; còn lại đứng riêng.
  assert.equal(xep(don(2, [1, '09:30', ''], [2, '09:40', 'v1'])).nhom, 'nhayCoc');
  // Không bước nào có người bấm và không qua Đang đóng hàng: máy tự chuyển.
  assert.equal(xep(don(2, [1, '09:30', ''], [2, '09:40', ''])).nhom, 'mayTu');
  assert.equal(xep(don(1, [1, '09:30', ''])).nhom, 'mayTu');
  assert.equal(xep(don(8, [1, '09:30', ''], [8, '09:40', ''])).nhom, 'khongRo');
  assert.equal(xep(don(6, [1, '09:30', ''], [6, '09:40', ''])).nhom, 'huy');
  assert.equal(xep(don(8, [1, '09:30', ''], [8, '09:40', 'v1'])).nhom, 'khongRo');
  assert.equal(xep(don(11, [1, '09:30', 's1'])).nhom, 'luiLai');
  for (const history of [null, '', '[]', '{hỏng', '{"a":1}', '[null,{"status":1}]']) assert.equal(xep({ ...don(2), history }).nhom, 'thieu', String(history));
  assert.equal(xep(don(2, [2, '09:40', 'v1'])).nhom, 'thieu');
});
void test('trung vị, trung bình, quá ngưỡng: đúng 30 phút chưa phải quá', () => {
  assert.deepEqual(choSo([30, 5, 31, 90], 30), { don: 4, giua: 31, trungBinh: 39, lauNhat: 90, qua: 2 });
  assert.deepEqual(choSo([], 30), { don: 0, giua: null, trungBinh: null, lauNhat: null, qua: 0 });
});
void test('bảng theo người cộng lại đúng tổng, danh sách khớp số vừa bấm', () => {
  const ds = [don(8, [1, '09:00', 's1'], [8, '09:10', 'v1']), don(8, [1, '09:00', 's1'], [8, '10:10', 'v2']), don(8, [1, '09:00', 's1'], [8, '09:40', '']), don(8, [1, '19:00', 's1'], [8, '19:40', 'v1']), don(1, [1, '09:00', 's1'])]
    .map((r, i) => ({ ...xep(r), id: String(i) }));
  const b = choBang(ds, (_, ma) => ma, CHO_MAC_DINH);
  assert.deepEqual([b.tong.don, b.ngoaiGio.don, b.dangCho.don, Object.values(b.dem).reduce((p, q) => p + q, 0)], [3, 1, 1, 5]);
  for (const k of ['vd', 'sale', 'pos'] as const) assert.equal(b[k].reduce((p, q) => p + q.don, 0), 3);
  assert.deepEqual(b.vd.map((x) => x.ma), ['v2', KHONG_RO, 'v1']);
  assert.equal(choDanhSach(ds, { nhom: 'xong', qua: true }, 30).length, b.tong.qua);
  assert.deepEqual(choDanhSach(ds, { nhom: 'xong' }, 30).map((x) => x.phut), [70, 40, 10]);
  assert.equal(choDanhSach(ds, { nhom: 'xong', chieu: 'vd', ma: KHONG_RO }, 30).length, 1);
});
void test('cài đặt: hỏng hoặc trống thì về mặc định 30 phút, 8h00–17h30', () => {
  assert.deepEqual(docCho(null), { nguong: 30, tu: 480, den: 1050 });
  assert.deepEqual(docCho('{"nguong":"x"}'), CHO_MAC_DINH);
  assert.ok(kiemCho({ nguong: 0, tu: 480, den: 1050 }).loi && kiemCho({ nguong: 30, tu: 1050, den: 480 }).loi && kiemCho(null).loi);
});
void test('chạy trên dữ liệu ảo: theo POS cộng lại bằng cả nhà, đổi ngưỡng thì số quá đổi theo, danh sách không có khách hay tiền', async () => {
  const days = ['2026-10-15', '2026-10-16'], { db } = await demoWorld(days, Date.parse('2026-10-17T03:00:00Z')) as unknown as { db: D1Database };
  const all = POS.map((p) => p.id), now = Date.parse('2026-10-17T03:00:00Z');
  const r = await choReport(db, all, days[0], days[1], null, now);
  let tong = 0; for (const p of all) tong += Object.values((await choReport(db, [p], days[0], days[1], null, now)).dem).reduce((a, b) => a + b, 0);
  assert.equal(tong, Object.values(r.dem).reduce((a, b) => a + b, 0));
  await luuCho(db, { nguong: 1, tu: 0, den: 1440 }, new Date(now).toISOString());
  const m = await choReport(db, all, days[0], days[1], null, now);
  assert.equal(m.tong.don, r.tong.don + r.ngoaiGio.don); assert.equal(m.ngoaiGio.don, 0);
  const l = await choDon(db, all, days[0], days[1], null, { nhom: 'xong', qua: true }, 0, now);
  assert.equal(l.tong, m.tong.qua);
  for (const d of l.dons) assert.deepEqual(Object.keys(d).sort(), ['a', 'b', 'id', 'nhom', 'orderId', 'phut', 'pos', 'sale', 'status', 'vd']);
});
