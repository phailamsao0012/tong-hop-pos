// Móc đọc mã voucher trong lượt kéo đơn (lib/voucher/moc-dong-bo.ts): Pancake giả, D1 giả, mọi mã và số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { setPancakeTransport, type SourceOrder } from '../lib/pancake/pancake';
import { loadShop, saveOrders, syncBackfill, syncRecent, type ShopRow } from '../lib/pancake/sync';
import { KHOA_BAT, khoMa, taoBangVoucher, voucherBat } from '../lib/voucher/bang';
import { chuGhiChu, docVoucherTrongDon } from '../lib/voucher/moc-dong-bo';
import { ghiKieu } from '../lib/voucher/nhan-ma';

const NOW = Date.parse('2027-01-20T03:00:00Z'), at = '2027-01-20T02:55:00';
const P = 'sieu-vo-gao', Q = 'oxytetra';
const order = (id: number, x: Partial<SourceOrder> = {}): SourceOrder => ({ id, status: 1, inserted_at: at, updated_at: at, bill_phone_number: '0900000001', bill_full_name: 'Khách giả', total_price: 100,
  items: [{ product_id: 'a', variation_id: 'a1', quantity: 1, variation_info: { name: 'Hàng giả', retail_price: 100 } }], status_history: [], ...x });

async function dung(t: TestContext, nap = true) {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const ghi: string[] = [], f = emptyDb({}, { onWrite: (sql, n) => { if (n) ghi.push(sql.replace(/\s+/g, ' ').trim()); } });
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  const nguon: Record<string, SourceOrder[]> = { 1: [], 2: [] };
  [P, Q].forEach((id, i) => f.raw.prepare("INSERT INTO pos_shops (id,name,shop_id,status,enabled,last_sync_at) VALUES (?,?,?,'connected',1,?)").run(id, id, String(i + 1), '2027-01-20T02:50:00Z'));
  setPancakeTransport(async (url) => {
    const shop = url.pathname.match(/\/shops\/(\d+)\//)?.[1] ?? '1', page = Number(url.searchParams.get('page_number') ?? 1);
    return Response.json({ success: true, data: page > 1 ? [] : nguon[shop], total_entries: nguon[shop].length });
  });
  if (nap) {
    await taoBangVoucher(f.db);
    f.raw.prepare("INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (1,'Quà A','XX-YY','[]','2027-02-15',?)").run(at);
    ['7K4MPA', '9QX3TD', 'C6HW4N'].forEach((ma, i) => f.raw.prepare('INSERT INTO voucher_ma (ma,bo,stt) VALUES (?,1,?)').run(ma, i + 1));
  }
  const shop = async (id = P) => (await loadShop(f.db, id)) as ShopRow;
  const keo = async (orders: SourceOrder[], id = P) => { nguon[id === P ? 1 : 2] = orders; ghi.length = 0; const r = await syncRecent(f.db, await shop(id), 'gia', 1); return { ...r, ghi: [...ghi] }; };
  const dong = () => f.raw.prepare('SELECT ma,don FROM voucher_don ORDER BY ma,don').all().map((r) => `${String(r.ma)}@${String(r.don)}`);
  return { ...f, keo, dong, shop, ghi };
}

void test('đơn không có mã: câu ghi giống hệt lúc chưa có voucher, từng dòng', async (t) => {
  const don = [order(1), order(2, { note: 'giao giờ hành chính, gọi trước 30 phút' }), order(3, { note: null, note_print: 'tặng 500g men' })];
  const khong = await dung(t, false), a = await khong.keo(don);
  t.mock.timers.reset();
  const co = await dung(t), b = await co.keo(don);
  // Lượt đầu sau khi lên bản tạo bảng đính và lịch sử, một lần duy nhất.
  // Bỏ ALTER: SQLite báo số dòng của câu đứng trước nó.
  const cu = (s: string) => !/voucher_(dinh|su|nho)|^ALTER /.test(s);
  assert.ok(a.ghi.length > 5); assert.deepEqual(b.ghi.filter(cu), a.ghi.filter(cu));
  assert.deepEqual((await co.keo(don)).ghi.filter((s) => s.includes('voucher_')), []);
  assert.equal(b.writes, a.writes); assert.deepEqual(co.dong(), []);
});

void test('có mã trong ghi chú thì ghi một dòng; kéo lại không đổi thì ghi 0 dòng', async (t) => {
  const f = await dung(t), don = [order(1, { note: 'ĐỔI XX-YY-7K4MPA' }), order(2, { note_print: 'kèm 9qx3td' }), order(3, { note: 'đổi 7K4MPC' }), order(4)];
  await f.keo(don);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:1`, `7K4MPC@${P}:3`, `9QX3TD@${P}:2`]);
  const lai = await f.keo(don);
  assert.deepEqual(lai.ghi.filter((s) => s.includes('voucher_')), []);
});

void test('sửa ghi chú: đơn chưa gửi thì bỏ mã, đơn đã gửi thì giữ, sửa đúng mã ghi sai thì thay', async (t) => {
  const f = await dung(t);
  await f.keo([order(1, { note: 'đổi 7K4MPA' }), order(2, { note: 'đổi 9QX3TD', status: 2 }), order(3, { note: 'đổi C6HW4M', status: 2 })]);
  await f.keo([order(1, { note: 'khách không đổi nữa', updated_at: '2027-01-20T02:56:00' }), order(2, { note: 'khách hẹn giao lại', status: 3, updated_at: '2027-01-20T02:56:00' }), order(3, { note: 'đổi C6HW4N', status: 2, updated_at: '2027-01-20T02:56:00' })]);
  assert.deepEqual(f.dong(), [`9QX3TD@${P}:2`, `C6HW4N@${P}:3`]);
  assert.equal(f.raw.prepare("SELECT ghi_chu FROM voucher_don WHERE ma='9QX3TD'").get()?.ghi_chu, 'đổi 9QX3TD');
});

void test('đơn đã gửi sửa ghi chú sang một mã thật khác gần giống: mã cũ cũng là mã thật nên vẫn giữ, phải có người xem', async (t) => {
  const f = await dung(t); f.raw.prepare("INSERT INTO voucher_ma (ma,bo,stt) VALUES ('9QX3TE',1,9)").run();
  await f.keo([order(1, { note: 'đổi 9QX3TD', status: 2 }), order(2, { note: 'đổi 9QX3TD' })]);
  await f.keo([1, 2].map((id) => order(id, { note: 'đổi 9QX3TE', status: id === 1 ? 2 : 1, updated_at: '2027-01-20T02:56:00' })));
  assert.deepEqual(f.dong(), [`9QX3TD@${P}:1`, `9QX3TE@${P}:1`, `9QX3TE@${P}:2`]);
});

void test('mã ghi sai ở đơn đã gửi: xoá hẳn chữ đó thì vẫn giữ, sửa thành mã đúng gần giống thì thay, đơn chưa gửi thì bỏ', async (t) => {
  const f = await dung(t), sua = { updated_at: '2027-01-20T02:56:00' }, lam = async (status: number, note: string, dau = 'đổi C6HW4M') => { f.raw.exec('DELETE FROM voucher_don; DELETE FROM raw_pos_orders'); await f.keo([order(1, { note: dau })]); await f.keo([order(1, { note, status, ...sua })]); return f.dong(); };
  for (const status of [2, 3, 4, 5, 15, 16]) {
    assert.deepEqual(await lam(status, 'khách hẹn lại'), [`C6HW4M@${P}:1`], `xoá hẳn (${status})`); assert.deepEqual(await lam(status, 'đổi C6HW4N'), [`C6HW4N@${P}:1`], `sửa đúng (${status})`);
    assert.deepEqual(await lam(status, 'đổi 9QX3TD'), [`9QX3TD@${P}:1`, `C6HW4M@${P}:1`], `ghi thêm mã khác hẳn thì chữ cũ còn đó (${status})`);
  }
  for (const status of [1, 6, 7]) assert.deepEqual(await lam(status, 'khách hẹn lại'), [], String(status));
});

void test('ghi chú đổi nghĩa thì câu đã bấm ở Cần xem hết hiệu lực; nghĩa còn nguyên thì giữ', async (t) => {
  const f = await dung(t); let phut = 0;
  const LOAI = ['khong_ro', 'hai_don', 'go_qua', 'tinh_lai', 'khach_khac', 'goi', 'doc_sai'];
  /** Kéo đơn với ghi chú `a`, sếp trả lời đủ loại câu cho đơn đó (và một câu ở đơn khác), rồi kéo lại với ghi chú `b`. Trả các câu còn lại của đơn. */
  const con = async (a: string, b: string, status = 1, m = '7K4MPA', chon = 'phat') => {
    f.raw.exec('DELETE FROM voucher_don; DELETE FROM raw_pos_orders; DELETE FROM voucher_quyet'); await f.keo([order(1, { note: a, status, updated_at: `2027-01-20T01:${String(phut++).padStart(2, '0')}:00` })]);
    for (const [d, l] of [...LOAI.map((x) => [1, x] as const), [2, 'khong_ro'] as const]) f.raw.prepare("INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,?,?,'Chủ','x')").run(m, `${P}:${d}`, l, chon);
    await f.keo([order(1, { note: b, status, updated_at: `2027-01-20T01:${String(phut++).padStart(2, '0')}:00` })]);
    const ds = f.raw.prepare('SELECT don,loai FROM voucher_quyet').all(); assert.ok(ds.some((x) => x.don === `${P}:2`), 'câu của đơn khác không bị đụng');
    return ds.filter((x) => x.don === `${P}:1`).map((x) => String(x.loai)).sort().join(' ');
  };
  const HET = [...LOAI].sort().join(' '), CHI_GOI = 'doc_sai goi';
  // "KÈM", "chưa đổi", mã trơn sửa thành "ĐỔI" và ngược lại; viết nối thêm câu đổi quà.
  for (const status of [1, 2, 3]) for (const [a, b] of [['KÈM 7K4MPA', 'ĐỔI 7K4MPA'], ['khách chưa đổi 7K4MPA', 'ĐỔI 7K4MPA'], ['7K4MPA', 'ĐỔI 7K4MPA'], ['ĐỔI 7K4MPA', 'khách chưa đổi 7K4MPA'], ['khách có voucher 7K4MPA chưa đổi', 'khách có voucher 7K4MPA chưa đổi\nĐỔI 7K4MPA']]) assert.equal(await con(a, b, status), CHI_GOI, `${a} → ${b} (${status})`);
  // Nghĩa còn nguyên: đơn chưa gửi thì hỏi lại "phát hay đổi" vì quà có khi vừa thêm vào gói; đơn đã gửi thì không đụng câu nào.
  assert.equal(await con('KÈM 7K4MPA', 'KÈM 7K4MPA, giao trước 9h'), LOAI.filter((x) => x !== 'khong_ro').sort().join(' ')); for (const status of [2, 3]) assert.equal(await con('KÈM 7K4MPA', 'KÈM 7K4MPA, giao trước 9h', status), HET, String(status));
  assert.equal(await con('ĐỔI 7K4MPA', 'ĐỔI 7K4MPA'), HET, 'ghi chú không đổi');
  // Câu "là đổi quà" thì viết thêm chữ không bỏ: bỏ đi là mã đã đổi lại mở ra.
  assert.equal(await con('KÈM 7K4MPA', 'KÈM 7K4MPA, giao trước 9h', 1, '7K4MPA', 'doi'), HET); assert.equal(await con('KÈM 7K4MPA', 'ĐỔI 7K4MPA', 1, '7K4MPA', 'doi'), CHI_GOI);
  // Mã bị xoá khỏi ghi chú: đơn chưa gửi thì bỏ hết câu của đơn đó, chỉ giữ dấu "Đã gọi"; đơn đã gửi thì dòng còn, câu cũng còn.
  assert.equal(await con('ĐỔI 7K4MPA', 'khách thôi đổi'), 'goi'); assert.equal(await con('ĐỔI 7K4MPA', 'khách thôi đổi', 3), HET);
});

void test('chữ ghi sai đã được chỉ đúng tờ: sửa ghi chú thì câu bấm ở tờ đó cũng bỏ theo, câu chỉ tờ còn thì còn', async (t) => {
  const f = await dung(t), dem = () => f.raw.prepare('SELECT ma,loai FROM voucher_quyet').all().map((x) => `${String(x.ma)} ${String(x.loai)}`).sort();
  const dat = async (note: string, status = 1) => { f.raw.exec('DELETE FROM voucher_don; DELETE FROM raw_pos_orders; DELETE FROM voucher_quyet'); await f.keo([order(1, { note, status, updated_at: '2027-01-20T01:00:00' })]);
    for (const [m, l, c] of [['7K4MPC', 'doc_sai', 'la:7K4MPA'], ['7K4MPA', 'khong_ro', 'phat'], ['7K4MPA', 'goi', 'roi'], ['9QX3TD', 'khong_ro', 'phat']]) f.raw.prepare("INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,?,?,'Chủ','x')").run(m, `${P}:1`, l, c); };
  await dat('KÈM 7K4MPC'); await f.keo([order(1, { note: 'ĐỔI 7K4MPC', updated_at: '2027-01-20T02:00:00' })]); assert.deepEqual(dem(), ['7K4MPA goi', '7K4MPC doc_sai', '9QX3TD khong_ro']);
  await dat('KÈM 7K4MPC'); await f.keo([order(1, { note: 'khách hẹn lại', updated_at: '2027-01-20T02:00:00' })]); assert.deepEqual(dem(), ['7K4MPA goi', '9QX3TD khong_ro']); assert.deepEqual(f.dong(), []);
  await dat('KÈM 7K4MPC', 2); await f.keo([order(1, { note: 'khách hẹn lại', status: 2, updated_at: '2027-01-20T02:00:00' })]); assert.deepEqual(dem(), ['7K4MPA goi', '7K4MPA khong_ro', '7K4MPC doc_sai', '9QX3TD khong_ro']); assert.deepEqual(f.dong(), [`7K4MPC@${P}:1`]);
});

void test('đơn đang hoàn, đã hoàn mà xoá mã khỏi ghi chú thì vẫn giữ mã; đơn huỷ thì bỏ', async (t) => {
  const f = await dung(t), sua = { updated_at: '2027-01-20T02:56:00' };
  for (const [status, con] of [[4, 1], [5, 1], [15, 1], [16, 1], [6, 0], [7, 0], [9, 0]] as const) {
    f.raw.exec('DELETE FROM voucher_don; DELETE FROM raw_pos_orders');
    await f.keo([order(1, { note: 'đổi 7K4MPA', status: 2 })]); await f.keo([order(1, { note: 'khách hẹn lại', status, ...sua })]); assert.equal(f.dong().length, con, `trạng thái ${status}`);
  }
});

void test('ghi chú dài: mã nằm sau 500 chữ vẫn giữ được chữ "đổi"; biểu tượng ở chỗ cắt không làm lượt nào cũng ghi lại', async (t) => {
  const f = await dung(t), doc = () => String(f.raw.prepare("SELECT ghi_chu FROM voucher_don WHERE ma='7K4MPA'").get()?.ghi_chu);
  await f.keo([order(1, { note: `${'giao giờ hành chính, '.repeat(40)}ĐỔI 7K4MPA` })]); assert.ok(doc().endsWith('ĐỔI 7K4MPA')); assert.equal(ghiKieu(doc(), '7K4MPA', (await khoMa(f.db))!), 'doi');
  for (const dau of [1999, 1998]) {
    const don = [order(1, { note: `ĐỔI 7K4MPA ${'a'.repeat(dau - 11)}😀${'b'.repeat(50)}`, updated_at: `2027-01-20T02:5${dau - 1992}:00` })];
    await f.keo(don); assert.doesNotThrow(() => encodeURIComponent(doc())); assert.ok(doc().length <= 2000);
    assert.deepEqual((await f.keo(don)).ghi.filter((s) => s.includes('voucher_')), [], String(dau));
  }
});

void test('nguồn không trả ô ghi chú thì không kết luận gì, không xoá mã đã thấy', async (t) => {
  const f = await dung(t);
  await f.keo([order(1, { note: 'đổi 7K4MPA' })]);
  assert.equal(await docVoucherTrongDon(f.db, P, [order(1)], at), 0);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:1`]);
  assert.equal(chuGhiChu({}), null); assert.equal(chuGhiChu({ note: null }), ''); assert.equal(chuGhiChu({ note: ' a ', note_print: 'b' }), 'a\nb');
});

void test('hai POS trùng số đơn không lẫn nhau', async (t) => {
  const f = await dung(t);
  await f.keo([order(7, { note: 'đổi 7K4MPA' })], P); await f.keo([order(7, { note: 'đổi 9QX3TD' })], Q);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:7`, `9QX3TD@${Q}:7`]);
  await f.keo([order(7, { note: '', updated_at: '2027-01-20T02:57:00' })], Q);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:7`]);
});

void test('kéo đơn cũ và đối chiếu đêm cũng đọc mã, kể cả đơn không đổi gì', async (t) => {
  const f = await dung(t), don = order(1, { note: 'đổi 7K4MPA' });
  await f.keo([don]); f.raw.exec('DELETE FROM voucher_don');
  await saveOrders(f.db, await f.shop(), [don]);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:1`]);
  f.raw.exec('DELETE FROM voucher_don');
  await syncBackfill(f.db, await f.shop(), 'gia', { month: '2027-01', page: 1 }, 1);
  assert.deepEqual(f.dong(), [`7K4MPA@${P}:1`]);
});

void test('phần voucher hỏng thì lượt kéo đơn vẫn xong, đơn vẫn được ghi', async (t) => {
  const f = await dung(t), loi: unknown[] = [];
  t.mock.method(console, 'error', (...a: unknown[]) => { loi.push(a[0]); });
  const prepare = f.db.prepare.bind(f.db);
  f.db.prepare = ((sql: string) => { if (sql.includes('voucher_don')) throw new Error('hỏng'); return prepare(sql); }) as typeof f.db.prepare;
  const r = await f.keo([order(1, { note: 'đổi 7K4MPA' })]);
  assert.equal(r.records, 1); assert.equal(r.caughtUp, true); assert.equal(loi.length, 1);
  assert.equal(f.raw.prepare('SELECT note FROM raw_pos_orders WHERE id=?').get(`${P}:1`)?.note, 'đổi 7K4MPA');
});

void test('công tắc tắt thì ngừng đọc mã; chưa nạp mã thì không có bảng nào được tạo', async (t) => {
  const f = await dung(t);
  assert.equal(await voucherBat(f.db), true);
  f.raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(KHOA_BAT, '{"on":false}', at);
  assert.equal(await voucherBat(f.db), false);
  await f.keo([order(1, { note: 'đổi 7K4MPA' })]);
  assert.deepEqual(f.dong(), []);
  // Danh sách mã giữ 60 giây rồi đọc lại.
  f.raw.exec(`DELETE FROM app_settings WHERE key='${KHOA_BAT}'`);
  assert.equal(await khoMa(f.db, NOW + 59000), null);
  assert.equal((await khoMa(f.db, NOW + 61000))?.ma.size, 3);
  t.mock.timers.reset();
  const g = await dung(t, false);
  assert.equal(await voucherBat(g.db), false);
  await g.keo([order(1, { note: 'đổi 7K4MPA' })]);
  assert.equal(g.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'voucher%'").get()?.n, 0);
});
