// Quyền và rò mã của các đường /api/voucher (24/12/2026). Mã voucher đổi được quà thật: ai chưa được mở trang thì không lấy được gì, và mã không bao giờ vào Nhật ký.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { env } from 'cloudflare:workers';
import * as bo from '../app/api/voucher/bo/route';
import * as kiem from '../app/api/voucher/kiem/route';
import * as phat from '../app/api/voucher/phat/route';
import * as quyet from '../app/api/voucher/quyet/route';
import * as trang from '../app/api/voucher/route';
import { canView, pagesFor, parseAccess, scopeApi } from '../lib/auth/access';
import { classifyApi, scrubSearch } from '../lib/ops/audit';
import { snapshotAllowed } from '../app/snapshot-policy';
import { findPages } from '../lib/shared/tim-kiem';
import { laQrVoucher } from '../lib/voucher/vung-quet';
import { du, ma, P, voucherThu } from './support/voucher-thu';
import { loginAs, logout } from './support/session';
import { marketingOverviewRaw } from '../lib/reports/marketing-overview';
import { RAW_SOURCE } from '../lib/reports/mkt-source';
import { vanDonReport } from '../lib/reports/van-don-report';
import { sendStatic } from '../pc/http';

const gui = (duong: string, body: unknown) => new Request(`http://local/api/voucher/${duong}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const hoi = (q: string) => new Request(`http://local/api/voucher/kiem?q=${encodeURIComponent(q)}`);
const homNay = () => new Date().toISOString().slice(0, 19);
/** Mọi đường, kèm nội dung có mã thật (trong bộ mã giả). */
const MOI_DUONG = (m: string): [string, () => Promise<Response>][] => [
  ['GET /api/voucher', () => trang.GET()], ['GET kiem', () => kiem.GET(hoi(m))], ['POST phat', () => phat.POST(gui('phat', { ma: m, don: '1' }))], ['POST huy', () => phat.POST(gui('phat', { to: '1-1', huy: true }))],
  ['POST quyet', () => quyet.POST(gui('quyet', { to: '1-1', don: `${P}:1`, loai: 'hai_don', chon: 'khong' }))], ['POST bo', () => bo.POST(gui('bo', { action: 'bo_to', to: '1-1' }))],
  ['GET bo', () => bo.GET()],
];
async function dung(t: TestContext) {
  const f = await voucherThu();
  t.after(() => { logout(); f.raw.close(); });
  f.raw.exec("UPDATE voucher_bo SET han='2099-12-31'");
  f.don(1, { luc: homNay() }); f.don(2, { luc: homNay(), sdt: '0900000002' });
  const daGhi = () => f.raw.prepare('SELECT COUNT(don_phat)+COUNT(bo_luc) AS n FROM voucher_ma').get()?.n;
  return { ...f, daGhi };
}

void test('chưa đăng nhập, chưa được mở trang, mentor, đang "Xem như": mọi đường đều chặn, không ghi gì, không lộ mã', async (t) => {
  const f = await dung(t), m = ma(1, 1);
  const thu = async (ten: string, ma401: number, chan: (duong: string) => boolean = () => true) => {
    for (const [duong, goi] of MOI_DUONG(m)) {
      if (!chan(duong)) continue;
      const r = await goi(), chu = await r.text();
      assert.equal(r.status, ma401, `${ten}, ${duong}`); assert.ok(!chu.includes(m) && !chu.includes('Khách A') && !chu.includes('09000'), `${ten}, ${duong}: ${chu}`);
    }
    assert.equal(f.daGhi(), 0, ten);
  };
  logout(); await thu('chưa đăng nhập', 401);
  for (const [vai, x] of [['director', { views: ['overview'] }], ['lead', { views: ['overview', 'van-don', 'customers'] }], ['staff', { views: ['shift', 'compare', 'raw-orders'] }], ['staff', {}], ['mentor', { views: ['voucher'] }]] as const) {
    await loginAs(f.raw, vai, { views: [...('views' in x ? x.views : [])] }); await thu(vai, 403);
  }
  // Chủ hệ thống đang "Xem như" người có trang: xem được đúng như người đó, không bấm được gì.
  const nv = await loginAs(f.raw, 'staff', { views: ['voucher'] }); await loginAs(f.raw, 'owner');
  (globalThis as { __testCookie?: string }).__testCookie += `; thp_as=${nv}`;
  await thu('xem như', 403, (d) => d.startsWith('POST'));
  const r = await (await trang.GET()).text(); assert.ok(r.includes('•••') && !r.includes(m));
});

void test('nhân viên được mở trang: phát và gỡ được, không quyết, không bỏ tờ; trả lời không cho lưu lại', async (t) => {
  const f = await dung(t), m = ma(1, 1);
  await loginAs(f.raw, 'staff', { views: ['voucher'] });
  const r = await phat.POST(gui('phat', { ma: m, don: 1 })), b = await r.json() as { ok: boolean };
  assert.equal(r.status, 200); assert.equal(b.ok, true); assert.equal(r.headers.get('cache-control'), 'private, no-store');
  for (const [, goi] of MOI_DUONG(m).slice(0, 2)) assert.equal((await goi()).headers.get('cache-control'), 'private, no-store');
  // Hạn dùng cho app (26/12/2026): nhân viên xem được loại quà và hạn, không có mã, không đổi được hạn.
  const xb = await bo.GET(), chuBo = await xb.text(), hanBo = JSON.parse(chuBo) as { bat: boolean; sua: boolean; bo: { han: string }[] };
  assert.equal(xb.status, 200); assert.equal(xb.headers.get('cache-control'), 'private, no-store'); assert.ok(!chuBo.includes(m) && !chuBo.includes('XX-Y1-'), chuBo);
  assert.deepEqual([hanBo.bat, hanBo.sua, hanBo.bo.map((x) => x.han)], [true, false, ['2099-12-31', '2099-12-31']]);
  assert.equal((await bo.POST(gui('bo', { action: 'doi_han', han: '2099-01-01' }))).status, 403);
  assert.equal((await quyet.POST(gui('quyet', { to: '1-1', don: `${P}:1`, loai: 'hai_don', chon: 'khong' }))).status, 403); assert.equal((await bo.POST(gui('bo', { action: 'bo_to', to: '1-1' }))).status, 403);
  assert.equal(((await (await phat.POST(gui('phat', { to: '1-1', huy: true }))).json()) as { ok: boolean }).ok, true); assert.equal(f.daGhi(), 0);
});

void test('Nhật ký: mọi câu trả lời của đường ghi đều tự khai câu ghi, không câu nào có mã, tên khách hay số điện thoại', async (t) => {
  const f = await dung(t), loi: string[] = [];
  t.mock.method(console, 'error', (...a: unknown[]) => { loi.push(a.map(String).join(' ')); });
  const cau: string[] = [], ghiLai = async (r: Response) => { const h = r.headers.get('x-audit'); assert.ok(h, 'thiếu câu nhật ký: worker sẽ ghi nguyên nội dung gửi lên'); cau.push(decodeURIComponent(h)); return r; };
  const m = ma(1, 1), sai = `${m.slice(0, 5)}${m[5] === '3' ? '4' : '3'}`, d = f.don(3, { luc: homNay() }); f.ghi(sai, d, `đổi XX-Y1-${sai}`);
  logout(); await ghiLai(await phat.POST(gui('phat', { ma: m, don: '1' })));
  await loginAs(f.raw, 'staff', { views: ['overview'] }); await ghiLai(await phat.POST(gui('phat', { ma: m, don: '1' })));
  await loginAs(f.raw, 'owner');
  for (const x of [{ ma: m, don: '1' }, { ma: m, don: '1' }, { ma: m, don: '2' }, { ma: ma(1, 2), don: '1' }, { ma: sai, don: '2' }, { ma: ma(1, 2), don: '999' }, { ma: ma(1, 2), don: m }, { ma: ma(1, 2) }, `{"ma":"${m}"`, `"${m}"`, [m], { to: m, huy: true }, { to: '1-1', huy: true }]) await ghiLai(await phat.POST(gui('phat', x)));
  for (const x of [{ chu: sai, don: d, loai: 'doc_sai', chon: `la:${m}` }, { chu: sai, don: d, loai: 'doc_sai', chon: null }, { chu: m, don: d, loai: 'doc_sai', chon: 'bo' }, { to: m, don: d, loai: 'hai_don', chon: 'khong' }, { to: '1-1', don: d, loai: 'khach_khac', chon: 'cho' }]) await ghiLai(await quyet.POST(gui('quyet', x)));
  for (const x of [{ action: 'bo_to', to: '1-5', lyDo: 'In hỏng' }, { action: 'mo_to', to: '1-5' }, { action: 'bo_to', to: m }, { action: 'sua', bo: 1, ten: 'Quà mới', han: '2099-12-31', tuKhoa: [] }, { action: 'doi_han', han: '2099-12-30' }, { action: 'doi_han', han: m, bo: 1 }]) await ghiLai(await bo.POST(gui('bo', x)));
  assert.ok(cau.includes('voucher.bo|Đổi hạn dùng voucher, cả 2 loại quà: 2099-12-31 thành 2099-12-30'), cau.filter((c) => c.startsWith('voucher.bo')).join(' / '));
  // Database hỏng giữa chừng: câu báo lỗi cũng phải tự khai.
  const that = f.db.prepare.bind(f.db); f.db.prepare = ((s: string) => { if (s.includes('voucher_ma')) throw new Error('hỏng'); return that(s); }) as typeof f.db.prepare;
  const r = await ghiLai(await phat.POST(gui('phat', { ma: m, don: '1' }))); assert.equal(r.status, 500); assert.equal(loi.length, 1);
  for (const c of [...cau, ...loi]) for (const k of [m, m.toLowerCase(), sai, ma(1, 2), 'Khách A', '0900000001', '0900000002']) assert.ok(!c.includes(k), `lộ "${k}": ${c}`);
  assert.ok(cau.some((c) => c.startsWith('voucher.phat|Phát tờ số 1-1 cho đơn 1'))); assert.ok(cau.some((c) => c.includes('= là tờ số 1-1')));
  // Đường tra mã cũng tự khai: tra đúng, tra sai, tra số điện thoại, gõ thiếu, nửa biểu tượng.
  f.db.prepare = that; const truoc = cau.length;
  for (const q of [m, du(1, 1), sai, '0900000001', '0911111111', m.slice(0, 3), '', `\uD83D${m}`]) await ghiLai(await kiem.GET(hoi(q.toWellFormed())));
  for (const c of cau.slice(truoc)) { assert.ok(c.startsWith('voucher.kiem|Kiểm voucher') || c.startsWith('voucher.kiem|Tìm voucher'), c); for (const k of [m, m.toLowerCase(), sai, 'Khách A', '0900000001', '0911111111']) assert.ok(!c.includes(k), `lộ "${k}": ${c}`); }
  assert.ok(cau.some((c) => c === 'voucher.kiem|Tìm voucher theo số điện thoại •••001: không có tờ nào' || c.startsWith('voucher.kiem|Tìm voucher theo số điện thoại •••001: tờ số')));
  // Worker ghi tên việc và chuỗi hỏi đã che.
  const u = new URL(hoi(du(1, 1)).url); assert.equal(classifyApi('GET', u.pathname, u.searchParams)?.action, 'voucher.kiem'); assert.ok(!scrubSearch(u.search).includes(m.slice(1))); assert.equal(classifyApi('POST', '/api/voucher/phat', new URLSearchParams())?.action, 'voucher.phat'.split('.')[0]);
});

void test('worker không chép nội dung gửi lên của các đường voucher vào Nhật ký', () => {
  const src = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8'), che = src.indexOf("if (pathname.startsWith('/api/voucher')) auditBody = '';"), chep = src.indexOf('auditBody = await request.clone().text()');
  assert.ok(che > 0, 'worker.ts phải bỏ trống auditBody của /api/voucher'); assert.ok(che < chep, 'phải xét voucher trước khi chép nội dung'); assert.match(src.slice(che, chep), /auditBody = '';\s*else if \(request\.method !== 'GET'\)\s*$/);
});

void test('bảng gom ghi chú đơn không xác nhận được ở trang Vận đơn che mã voucher; chưa có voucher thì giữ nguyên văn', async (t) => {
  const f = await dung(t), doc = async () => (await vanDonReport(f.db, [P], '2027-01-10', '2027-01-10', { unit: null }, false)).failedNotes;
  for (const [i, note] of [`ĐỔI ${du(1, 1)}, giao trước 9h`, 'Khách không nghe máy'].entries()) { const d = f.don(20 + i, { ngay: '2027-01-10', status: 6 }); f.raw.prepare('UPDATE raw_pos_orders SET note=?,first_closed_at=created_at WHERE id=?').run(note, d); }
  assert.deepEqual((await doc()).map((x) => x.label).sort(), ['Khách không nghe máy', `ĐỔI •••${ma(1, 1).slice(3)}, giao trước 9h`]);
  // Tắt trang thì tờ khách đang giữ vẫn đổi được quà: vẫn che. Danh sách mã giữ 60 giây nên mỗi bước nhảy qua 2 phút.
  let luc = Date.now(); t.mock.timers.enable({ apis: ['Date'], now: luc }); const sau = async () => { luc += 120000; t.mock.timers.setTime(luc); return (await doc()).map((x) => x.label).sort(); }, CHE = ['Khách không nghe máy', `ĐỔI •••${ma(1, 1).slice(3)}, giao trước 9h`];
  f.raw.exec("INSERT INTO app_settings (key,value,updated_at) VALUES ('voucher_v1','{\"on\":false}','x')"); assert.deepEqual(await sau(), CHE, 'tắt bằng công tắc'); f.raw.exec('DROP TABLE voucher_quyet'); assert.deepEqual(await sau(), CHE, 'thiếu bảng nút đã bấm');
  // Đọc danh sách mã bị lỗi: bỏ trống bảng ghi chú chứ không lộ mã, các số khác vẫn ra.
  const loi: unknown[] = []; t.mock.method(console, 'error', (...a: unknown[]) => { loi.push(a[0]); }); f.raw.exec('ALTER TABLE voucher_bo RENAME COLUMN dau TO dau_cu'); assert.deepEqual(await sau(), []); assert.equal(loi.length, 1);
  luc += 120000; t.mock.timers.setTime(luc); const r = await vanDonReport(f.db, [P], '2027-01-10', '2027-01-10', { unit: null }, false); assert.ok(r.sellers.length > 0 && r.total.failed === 2, JSON.stringify(r.total));
  // Chưa từng nạp mã (không có bảng) thì báo cáo y như cũ.
  f.raw.exec('DROP TABLE voucher_ma; DROP TABLE voucher_bo'); assert.ok((await sau()).some((x) => x.includes(ma(1, 1))));
});

void test('bảng "Đơn gần đây" ở trang Marketing cũng che mã; không đọc được danh sách mã thì bỏ trống ghi chú, không lộ mã', async (t) => {
  const f = await dung(t), doc = async () => (await marketingOverviewRaw({ role: 'owner' }, new URLSearchParams({ team: 'all', stage: 'all' }), [P], '2027-01-10', '2027-01-10', null, RAW_SOURCE))!.recentOrders.map((r) => String(r.note)).sort((a, b) => a.localeCompare(b, 'vi'));
  f.raw.prepare("INSERT INTO pos_users (id,pos_id,user_id,name,fetched_at) VALUES ('p:m1',?,'m1','Người thử MKT','2027-01-01')").run(P);
  for (const [i, note] of [`ĐỔI ${du(1, 1)}, giao trước 9h`, 'Khách quen', null].entries()) f.raw.prepare("UPDATE raw_pos_orders SET note=?,marketer_id='m1' WHERE id=?").run(note, f.don(30 + i, { ngay: '2027-01-10' }));
  assert.deepEqual(await doc(), [`ĐỔI •••${ma(1, 1).slice(3)}, giao trước 9h`, 'Khách quen', 'null']);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 120000 }); const loi: unknown[] = []; t.mock.method(console, 'error', (...a: unknown[]) => { loi.push(a[0]); }); f.raw.exec('ALTER TABLE voucher_bo RENAME COLUMN dau TO dau_cu');
  assert.deepEqual(await doc(), ['', '', 'null']); assert.equal(loi.length, 1);
});

void test('máy chủ PC trả tệp bộ đọc QR đúng kiểu wasm', () => {
  const h: Record<string, unknown> = {}, res = { statusCode: 200, setHeader: (k: string, v: unknown) => { h[k] = v; }, hasHeader: () => true, end: () => {} };
  sendStatic({ headers: {}, method: 'HEAD' } as never, res as never, new URL('../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', import.meta.url).pathname, []);
  assert.equal(h['content-type'], 'application/wasm');
});

void test('tìm theo số điện thoại dùng chung hạn mức tìm khách; tra mã thì không vướng', async (t) => {
  const f = await dung(t), e = env as unknown as { SEARCH_LIMIT?: unknown };
  t.after(() => { delete e.SEARCH_LIMIT; }); e.SEARCH_LIMIT = { limit: async () => ({ success: false }) };
  await loginAs(f.raw, 'staff', { views: ['voucher'] });
  assert.equal((await kiem.GET(hoi('0900000001'))).status, 429); assert.equal((await kiem.GET(hoi(ma(1, 1)))).status, 200);
});

void test('chỉ ai được tick mới có trang; cổng chung chặn đúng; không lưu bản cũ trong trình duyệt; tìm nhanh ra trang', () => {
  const quyen = (role: string, views: string[]) => parseAccess({ role, views_json: JSON.stringify(views), pos_ids_json: null, team: 'all' });
  assert.equal(canView(quyen('owner', []), 'voucher'), true);
  for (const vai of ['director', 'lead', 'staff']) { assert.equal(canView(quyen(vai, ['overview', 'customers', 'van-don', 'care', 'calls', 'marketing', 'pipeline', 'products']), 'voucher'), false, vai); assert.equal(canView(quyen(vai, ['voucher']), 'voucher'), true, vai); }
  assert.equal(canView(quyen('mentor', ['voucher']), 'voucher'), false); assert.ok(pagesFor(quyen('staff', ['voucher'])).includes('voucher'));
  const cong = (a: ReturnType<typeof quyen>, duong: string) => !!scopeApi(a, 'GET', new URL(`http://local${duong}`)).blocked;
  for (const d of ['/api/voucher', '/api/voucher/kiem?q=1', '/api/voucher/phat', '/api/voucher/quyet', '/api/voucher/bo']) { assert.equal(cong(quyen('lead', ['overview']), d), true, d); assert.equal(cong(quyen('mentor', ['voucher']), d), true, d); assert.equal(cong(quyen('staff', ['voucher']), d), false, d); }
  for (const d of ['/api/voucher', '/api/voucher/kiem?q=1']) assert.equal(snapshotAllowed(d), false, d);
  assert.equal(findPages('đổi quà', (v) => v !== 'voucher').some((h) => h.route.view === 'voucher'), false, 'chưa được tick thì tìm không ra');
  assert.equal(laQrVoucher(du(1, 1), ['XX-Y1-', 'XX-Y2-']), true);
});
