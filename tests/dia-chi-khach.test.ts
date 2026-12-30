import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { careReport, parseCareParams, type CareOpts } from '../lib/reports/care-report';
import { docDiaChi, docLocDiaChi, ghiDiaChi, taoBangDiaChi } from '../lib/khach/dia-chi';
import { dienMotLo } from '../lib/khach/dien-dia-chi';
import { POS } from '../lib/shared/report-model';
import { diaChiChiTiet, doiTinh, khongDau, TINH } from '../lib/khach/tinh';
import { orderStatements } from '../lib/pancake/sync';

// Lọc khách theo địa chỉ (plan 2026-12-30, phần B). Mọi khách, số điện thoại, địa chỉ trong tệp này là số ảo.
const CU: Record<string, string[]> = {
  bac: ['Hà Nội', 'Hà Giang', 'Cao Bằng', 'Bắc Kạn', 'Tuyên Quang', 'Lào Cai', 'Điện Biên', 'Lai Châu', 'Sơn La', 'Yên Bái', 'Hoà Bình', 'Thái Nguyên', 'Lạng Sơn', 'Quảng Ninh', 'Bắc Giang', 'Phú Thọ', 'Vĩnh Phúc', 'Bắc Ninh', 'Hải Dương', 'Hải Phòng', 'Hưng Yên', 'Thái Bình', 'Hà Nam', 'Nam Định', 'Ninh Bình'],
  trung: ['Thanh Hóa', 'Nghệ An', 'Hà Tĩnh', 'Quảng Bình', 'Quảng Trị', 'Thừa Thiên Huế', 'Đà Nẵng', 'Quảng Nam', 'Quảng Ngãi', 'Bình Định', 'Phú Yên', 'Khánh Hòa', 'Ninh Thuận', 'Bình Thuận', 'Kon Tum', 'Gia Lai', 'Đắk Lắk', 'Đắk Nông', 'Lâm Đồng'],
  nam: ['Bình Phước', 'Tây Ninh', 'Bình Dương', 'Đồng Nai', 'Bà Rịa - Vũng Tàu', 'Hồ Chí Minh', 'Long An', 'Tiền Giang', 'Bến Tre', 'Trà Vinh', 'Vĩnh Long', 'Đồng Tháp', 'An Giang', 'Kiên Giang', 'Cần Thơ', 'Hậu Giang', 'Sóc Trăng', 'Bạc Liêu', 'Cà Mau'],
};

void test('63 tỉnh cũ quy về đúng 34 tỉnh mới và đúng miền, có dấu, không dấu hay có chữ Tỉnh / Thành phố', () => {
  const cu = Object.values(CU).flat();
  assert.equal(cu.length, 63);
  assert.equal(new Set(cu.map(khongDau)).size, 63);
  assert.equal(TINH.length, 34);
  const ra = new Set<string>();
  for (const [mien, ds] of Object.entries(CU)) for (const ten of ds) {
    for (const cach of [ten, khongDau(ten), `Tỉnh ${ten}`, `Thành phố ${ten}`, `TP. ${ten}`, `  ${ten.toUpperCase()} `]) assert.equal(doiTinh(cach).mien, mien, cach);
    ra.add(doiTinh(ten).ten!);
  }
  assert.deepEqual([...ra].sort(), TINH.map((t) => t.ten).sort());
  for (const t of TINH) assert.deepEqual(doiTinh(t.ten), t);
  assert.equal(doiTinh('Hà Giang').ten, 'Tuyên Quang');
  assert.equal(doiTinh('Bình Định').ten, 'Gia Lai');
  assert.equal(doiTinh('Đắc Lắc').ten, 'Đắk Lắk');
  assert.equal(doiTinh('TP.HCM').ten, 'TP Hồ Chí Minh');
  assert.deepEqual(doiTinh('Nơi Lạ'), { ten: 'Nơi Lạ', mien: null });
  assert.deepEqual(doiTinh(''), { ten: null, mien: null });
});

void test('đọc địa chỉ: nhận cả cột xã viết sai chính tả của Pancake; không có gì thì bỏ qua', () => {
  assert.equal(docDiaChi({ province_name: 'Hà Giang', commnue_name: 'Xã Ảo' })?.xa, 'Xã Ảo');
  assert.equal(docDiaChi({ province_name: ' ', commune_name: null, full_address: '' }), null);
  assert.equal(docDiaChi(null), null);
  const a = docDiaChi({ province_name: 'Bình Dương', commune_name: 'Xã Đông', address: 'Thôn 1' })!;
  assert.match(a.tim, /thon 1/); assert.match(a.tim, /binh duong/); assert.match(a.tim, /ho chi minh/);
});

void test('bộ lọc từ URL: tỉnh phải thuộc miền đang chọn, xã chỉ nhận khi có tỉnh', () => {
  const doc = (q: string) => docLocDiaChi(new URLSearchParams(q));
  assert.deepEqual(doc('mien=bac&tinh=Hà Nội&xa=Xã A&diaChi=Thôn  Đông'), { mien: 'bac', tinh: 'Hà Nội', xa: 'Xã A', tim: 'thon dong' });
  assert.deepEqual(doc('mien=nam&tinh=Hà Nội&xa=Xã A'), { mien: 'nam', tinh: '', xa: '', tim: '' });
  assert.deepEqual(doc('mien=constructor&tinh=x'), { mien: '', tinh: '', xa: '', tim: '' });
});

void test('lọc khách theo địa chỉ: đơn mới nhất thắng, gộp bộ lọc, giữ phạm vi; điền lại không đổi gì', async () => {
  const { raw, db } = await demoWorld(['2026-10-15'], Date.parse('2026-10-16T03:00:00Z'));
  const nv = (raw.prepare("SELECT pos_user_id AS id FROM hr_pos_team WHERE team='cskh' ORDER BY 1").all() as { id: string }[]).map((r) => r.id);
  assert.ok(nv.length >= 2);
  const pos = POS[0].id, dt = (i: number) => `09990000${String(i).padStart(2, '0')}`;
  raw.exec('DELETE FROM pos_customers');
  const them = raw.prepare(`INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,succeed_order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,0,0,'2026-10-16')`);
  for (let i = 0; i < 6; i++) them.run(`${pos}:k${i}`, pos, `k${i}`, `Khách ảo ${i}`, i === 5 ? null : dt(i), nv[i % 2]);
  const opts = (q = ''): CareOpts => { const o = parseCareParams(new URLSearchParams(`posIds=${pos}&${q}`)); assert.ok(!('error' in o)); return o; };
  const loc = async (q = '') => { const r = await careReport(opts(q)); assert.equal(r.total, r.rows.length); return r.rows.map((x) => x.customerId).sort(); };

  // Chưa có bảng: trang vẫn chạy như cũ, bộ lọc địa chỉ bỏ qua.
  assert.equal((await careReport(opts('mien=bac'))).coDiaChi, false);
  assert.equal((await loc('mien=bac')).length, 6);

  await taoBangDiaChi(db);
  const don = (i: number, ma: string, luc: string, dc: Record<string, string> | null) => orderStatements(db, pos, 's', { id: ma, inserted_at: luc, bill_phone_number: dt(i), status: 1, shipping_address: dc } as never, '2026-10-16T00:00:00Z');
  const ghi = async (...a: Parameters<typeof don>) => { await db.batch(don(...a)); };
  await ghi(0, 'm', '2026-10-10T00:00:00', { province_name: 'Hà Giang', commune_name: 'Xã Một', full_address: 'Thôn Đông, Xã Một' });
  await ghi(0, 'cu', '2026-09-01T00:00:00', { province_name: 'Cần Thơ', commune_name: 'Xã Cũ' });
  await ghi(1, 'a1', '2026-10-01T00:00:00', { province_name: 'Tuyên Quang', commune_name: 'Xã Hai' });
  await ghi(2, 'a2', '2026-10-01T00:00:00', { province_name: 'Kon Tum', commune_name: 'Xã Một' });
  await ghi(3, 'a3', '2026-10-01T00:00:00', { province_name: 'Nơi Lạ', full_address: '100% ảo' });
  await ghi(4, 'a4', '2026-10-01T00:00:00', null);

  assert.deepEqual(await loc('mien=bac'), ['k0', 'k1']);
  assert.deepEqual(await loc('mien=trung'), ['k2']);
  assert.deepEqual(await loc('mien=nam'), [], 'đơn cũ hơn không đè đơn mới');
  assert.deepEqual(await loc('mien=chua_ro'), ['k3']);
  assert.deepEqual(await loc('mien=chua_co'), ['k4', 'k5']);
  assert.deepEqual(await loc('tinh=Tuyên Quang'), ['k0', 'k1']);
  assert.deepEqual(await loc('tinh=Tuyên Quang&xa=Xã Một'), ['k0']);
  assert.deepEqual(await loc('diaChi=thon dong'), ['k0']);
  assert.deepEqual(await loc('diaChi=100%25'), ['k3']);
  assert.deepEqual(await loc('diaChi=Hà Giang'), ['k0'], 'tìm bằng tên tỉnh cũ vẫn ra');
  assert.deepEqual(await loc(`mien=bac&assigned=${nv[1]}`), ['k1'], 'gộp với bộ lọc nhân viên');
  assert.deepEqual(await loc('mien=bac&q=ảo 0'), ['k0']);

  // Danh sách xã chỉ gồm khách của người đang chọn.
  assert.deepEqual((await careReport(opts('tinh=Tuyên Quang'))).xa, [{ ten: 'Xã Hai', n: 1 }, { ten: 'Xã Một', n: 1 }]);
  assert.deepEqual((await careReport(opts(`tinh=Tuyên Quang&assigned=${nv[0]}`))).xa, [{ ten: 'Xã Một', n: 1 }]);
  // Bảng theo nhân viên đếm trong phần đang lọc; bỏ lọc thì như cũ; không phụ thuộc người đang chọn.
  const nvBang = async (q: string) => (await careReport(opts(q))).staff.map((s) => [s.id, s.assigned, s.neverNoted]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const du = await nvBang('');
  assert.equal(du.reduce((t, s) => t + Number(s[1]), 0), 6);
  assert.deepEqual(await nvBang('tinh=Tuyên Quang'), [[nv[0], 1, 1], [nv[1], 1, 1]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  assert.deepEqual((await nvBang('mien=trung')).map((s) => s.slice(0, 2)), [[nv[0], 1]]);
  assert.deepEqual(await nvBang(`tinh=Tuyên Quang&assigned=${nv[0]}`), await nvBang('tinh=Tuyên Quang'));
  assert.equal((await careReport(opts(`mien=nam&assigned=${nv[0]}`))).nguoiChon?.id, nv[0]);
  assert.deepEqual([diaChiChiTiet('Thôn 5, Xã An Phú, Hà Nội, Việt Nam', 'Xã An Phú', 'Hà Nội'), diaChiChiTiet('Xã An Phú, Hà Nội', 'Xã An Phú', 'Hà Nội'), diaChiChiTiet('số 1, Huyện Cũ', null, 'Hà Nội')], ['Thôn 5', null, 'số 1, Huyện Cũ']);
  const k0 = (await careReport(opts('q=ảo 0'))).rows[0];
  assert.deepEqual([k0.tinh, k0.xa, k0.diaChi], ['Tuyên Quang', 'Xã Một', 'Thôn Đông, Xã Một']);

  // Sửa địa chỉ trên chính đơn đó thì cập nhật; sửa đơn cũ hơn thì không.
  await db.batch(ghiDiaChi(db, { id: `${pos}:m`, posId: pos, phone: dt(0), luc: '2026-10-10T00:00:00', diaChi: { province_name: 'Bến Tre' } }));
  assert.deepEqual(await loc('mien=nam'), ['k0']);
  await ghi(0, 'm', '2026-10-10T00:00:00', { province_name: 'Hà Giang', commune_name: 'Xã Một', full_address: 'Thôn Đông, Xã Một' });

  // Điền từ đơn đã lưu: ra đúng bảng như ghi kèm, chạy hai lần vẫn vậy.
  const bang = () => raw.prepare("SELECT * FROM customer_address WHERE id LIKE '%:0999%' ORDER BY id").all();
  const truoc = bang();
  assert.equal(truoc.length, 4);
  for (let lan = 0; lan < 2; lan++) {
    if (!lan) raw.exec('DELETE FROM customer_address');
    let rowid = 0, het = false; const la = new Set<string>();
    while (!het) { const r = await dienMotLo(db, rowid, 7); rowid = r.rowid; het = r.het; r.tinhLa.forEach((t) => la.add(t)); }
    assert.deepEqual(bang(), truoc);
    assert.ok(la.has('Nơi Lạ'));
  }
});
