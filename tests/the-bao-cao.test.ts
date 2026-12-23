// Báo cáo trong app dạng thẻ số thay ảnh (anh Vũ 22/12/2026: "không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác,
// ấn vào là ra thông tin chi tiết, có thể chuyển tiếp cho nhân sự khác"). Số ảo của thế giới demo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createChatApp } from '../chat/app';
import { RULES_VERSION, validateCardPayload, type ZbsCardPayload } from '../chat/lib/kho';
import { docBaoCao, MAX_BAO_CAO } from '../chat/lib/the-bao-cao';
import { chonMuc, dongGon, theCua, type BaoCao } from '../lib/chat/the-bao-cao';
import { PHAN_BOT, locPhan, macDinhBot } from '../lib/chat/bot-cai-dat';
import { signChatTicket } from '../lib/chat/ve';
import { theBat, theBaoCao } from '../lib/zalo/the-bao-cao';
import { BOSS_PAGES, money, num, warnings, type BossData, type BossPage, type PersonRow } from '../lib/zalo/boss-report';
import { POS } from '../lib/shared/report-model';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';

const SECRET = 'khoa-thu-chi-dung-trong-test-123';
const blank = (day: string): BossData => ({ day, until: '17h', title: '17h thứ Ba 27/10', range: 'số từ 0h tới 17h', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });
const links = (b: BaoCao) => [...b.nut.map((n) => n.den), ...b.muc.flatMap((m) => (m.kieu === 'o' ? m.o : m.dong).map((x) => x.den))].filter((x): x is string => !!x);
const qua = (b: BaoCao) => { const { payload } = validateCardPayload('zbs', JSON.parse(JSON.stringify(theCua(b)))); return payload as ZbsCardPayload; };

void test('thẻ 5 loại từ số thật của báo cáo: đủ mục, đúng số, mọi dòng có chỗ mở, qua được máy chủ chat không mất gì', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const d = await bossReportData('2026-10-16', '17', false, Date.parse('2026-10-16T17:00:00+07:00'), db);
    const the = Object.fromEntries(BOSS_PAGES.map(({ page }) => [page, theBaoCao(d, page)])) as Record<BossPage, BaoCao>;
    for (const { page } of BOSS_PAGES) {
      const b = the[page], p = qua(b);
      // Cài đặt bot chưa chỉnh: thẻ y như trước, chỉ bỏ mã mục nội bộ của ô số.
      assert.deepEqual(p.baoCao, JSON.parse(JSON.stringify(locPhan(b, macDinhBot(page)))), `${page}: máy chủ giữ nguyên thẻ`);
      assert.deepEqual(new Set(b.muc.flatMap((m) => (m.kieu === 'o' ? m.o.map((x) => x.phan!) : [m.id]))).size > 0 && b.muc.flatMap((m) => (m.kieu === 'o' ? m.o.map((x) => x.phan!) : [m.id])).filter((x) => !PHAN_BOT[page].some((y) => y.id === x)), [], `${page}: mục nào cũng tắt được ở cài đặt bot`);
      assert.ok(Buffer.byteLength(JSON.stringify(b)) < MAX_BAO_CAO, page);
      assert.ok(p.rows.length >= 3 && p.rows.length <= 5, `${page}: thẻ gọn cho app cũ`);
      assert.ok(b.muc.length >= 3, `${page}: ${b.muc.length} mục`);
      for (const m of b.muc) for (const x of m.kieu === 'o' ? m.o : m.dong) assert.ok(x.den, `${page}/${m.id}: ${'t' in x ? x.t : 'ten' in x ? x.ten : x.nhan} chưa có chỗ mở`);
      // App cũ (Build 20) chỉ mở được 5 trang này từ nút; ngày của số luôn đi kèm.
      for (const n of b.nut) assert.match(n.den, /^app:\/\/(tong-quan|sale|cskh|mkt|van-don)\?period=(today|month)&ngay=2026-10-16/);
      for (const l of links(b)) assert.match(l, /^app:\/\/[a-z-]+\?period=(today|month)&ngay=2026-10-16(&[a-z]+=[^&\s]+)*$/);
    }
    const tong = the.tong, o = (b: BaoCao, nhan: string) => { const m = b.muc[0]; return m.kieu === 'o' ? m.o.find((x) => x.nhan === nhan) : undefined; };
    assert.equal(o(tong, 'Doanh thu công ty')!.so, money(d.company.net));
    assert.equal(o(the.cskh, 'Đơn chốt')!.so, num(d.cskh.orders));
    const pos = tong.muc.find((m) => m.id === 'pos')!;
    assert.deepEqual((pos.kieu === 'dong' ? pos.dong : []).map((x) => [x.ten, x.so]), d.pos.map((p) => [p.name, money(p.net)]));
    assert.ok((pos.kieu === 'dong' ? pos.dong : []).every((x) => /&pos=[a-z0-9-]+$/.test(x.den!)), 'mỗi POS mở đúng POS đó');
    const chuY = tong.muc.find((m) => m.id === 'chu-y');
    assert.deepEqual(chuY && chuY.kieu === 'chu-y' ? chuY.dong.map((x) => x.t) : [], warnings(d));
    // Từng nhân viên: bấm vào mở đúng người (mã người bán), không phải theo tên.
    const nguoi = the.sale.muc.find((m) => m.id === 'nguoi')!;
    const top = [...d.sale.people].filter((p) => p.net || p.orders || p.base).sort((a, b) => b.net - a.net);
    assert.ok(top.length > 0 && nguoi.kieu === 'dong');
    assert.deepEqual(nguoi.dong.map((x) => [x.ten, new URL(x.den!).searchParams.get('id')]), top.slice(0, 30).map((p) => [p.name, p.id]));
    // Bấm ô Đơn đi / Hoàn / Hủy (tháng) ra danh sách đúng bằng số trên ô.
    const { rawOrdersPage } = await import('../lib/pancake/raw-orders');
    const sang = await bossReportData('2026-10-17', '08', true, Date.parse('2026-10-17T08:00:00+07:00'), db), saleSang = theBaoCao(sang, 'sale');
    for (const [nhan, n] of [['Đơn đi (tháng)', sang.sale.packed], ['Hoàn (tháng)', sang.sale.returned], ['Hủy (tháng)', sang.sale.cancelled]] as const) {
      const q = new URL(o(saleSang, nhan)!.den!).searchParams;
      assert.equal(q.get('ngay'), '2026-10-16');
      let dem = 0;
      for (let trang = 1, con = true; con; trang++) { const kq = await rawOrdersPage(q, POS.map((p) => p.id), trang, 100, '2026-10-01', '2026-10-16', q.get('group')!, '', '') as { orders: unknown[]; hasMore: boolean }; dem += kq.orders.length; con = kq.hasMore; }
      assert.deepEqual([nhan, dem, o(saleSang, nhan)!.so], [nhan, n, num(n)]);
    }
    assert.ok(the.vandon.muc.some((m) => m.id === 'du-an') && the.vandon.muc.some((m) => m.id === 'hang-thang'));
  } finally { raw.close(); }
});

void test('số rỗng vẫn ra thẻ hợp lệ; nhiều người thì cắt 30 dòng và ghi còn lại; trọn ngày thì mở hôm qua', () => {
  for (const { page } of BOSS_PAGES) assert.ok(qua(theBaoCao(blank('2026-10-27'), page)).baoCao, page);
  const d = blank('2026-10-27');
  d.sale.people = Array.from({ length: 44 }, (_, i): PersonRow => ({ id: `00000000-aaaa-bbbb-cccc-0123456789${String(i).padStart(2, '0')}`, name: `NV ảo có tên rất dài số ${i} SALE`, team: 'Team ảo miền Bắc 1', net: 1e6 * (50 - i), orders: 9, base: 30, closed: i < 3 ? 6 : 15 }));
  const b = theBaoCao(d, 'sale'), m = b.muc.find((x) => x.id === 'nguoi')!;
  assert.ok(m.kieu === 'dong' && m.dong.length === 30 && m.hien === 5 && m.ghiChu === 'Còn 14 dòng, xem ở trang Sale');
  assert.ok(m.dong[0].chip?.xau && m.dong[0].chip.t === 'Chốt 20,0%' && !m.dong[5].chip?.xau);
  assert.ok(qua(b).baoCao);
  const sang = theBaoCao({ ...blank('2026-10-26'), until: null, title: 'Tổng kết thứ Hai 26/10', range: 'số trọn ngày 26/10' }, 'mkt');
  assert.equal(sang.tieuDe, 'Marketing: Tổng kết thứ Hai 26/10');
  assert.match(sang.nut[0].den, /period=yesterday&ngay=2026-10-26/);
  assert.deepEqual([theBat('{"on":false}'), theBat('{"on":true}'), theBat('hỏng'), theBat('null')], [false, true, true, true]);
});

const mau: BaoCao = { v: 1, loai: 'sale', ngay: '2026-10-27', tieuDe: 'Báo cáo Sale 17h thứ Ba 27/10', phu: 'Số từ 0h tới 17h', nut: [{ ten: 'Mở trang Sale', den: 'app://sale?period=today&ngay=2026-10-27' }], muc: [
  { id: 'so', kieu: 'o', ten: 'Số chính', o: [{ nhan: 'Doanh thu Sale', so: '111 tr', den: 'app://sale?period=today' }] },
  { id: 'chu-y', kieu: 'chu-y', ten: 'Cần kèm', dong: [{ t: 'NV ảo A: chốt 20% trên 30 số' }] },
  { id: 'nguoi', kieu: 'dong', ten: 'Từng nhân viên Sale', dong: [{ ten: 'NV ảo B', so: '222 tr' }] },
] };

void test('kiểm thẻ: chặn số điện thoại, mã mục trùng, kiểu lạ, quá dài; đường dẫn ra ngoài bị bỏ nhưng giữ số', () => {
  const sua = (f: (b: Record<string, unknown> & BaoCao) => void) => { const b = JSON.parse(JSON.stringify(mau)) as Record<string, unknown> & BaoCao; f(b); return () => docBaoCao(b); };
  assert.throws(sua((b) => { b.ghiChu = 'Gọi 0912 345 678'; }), /số điện thoại/);
  assert.throws(sua((b) => { b.muc[1].id = 'so'; }), /trùng/);
  assert.throws(sua((b) => { (b.muc[1] as { kieu: string }).kieu = 'anh'; }), /kiểu mục lạ/);
  assert.throws(sua((b) => { b.muc = []; }), /không có mục/);
  assert.throws(sua((b) => { b.nut[0].den = 'https://vi-du.invalid/x'; }), /nút/);
  assert.throws(sua((b) => { (b as { loai: string }).loai = 'bot-la'; }), /loại/);
  assert.throws(sua((b) => { b.muc = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, kieu: 'dong' as const, ten: 'x', dong: Array.from({ length: 30 }, () => ({ ten: 'á'.repeat(100), phu: 'á'.repeat(200) })) })); }), /quá dài/);
  const la = sua((b) => { const m = b.muc[0]; if (m.kieu === 'o') m.o[0].den = 'https://vi-du.invalid/x'; (b as Record<string, unknown>).la = 1; })();
  assert.deepEqual(la.muc[0], { id: 'so', kieu: 'o', ten: 'Số chính', o: [{ nhan: 'Doanh thu Sale', so: '111 tr' }] });
  assert.equal('la' in la, false);
});

void test('chọn mục để chuyển tiếp: thẻ gọn cho app cũ cũng chỉ còn số của các mục đã chọn', () => {
  const b = chonMuc(mau, ['chu-y'])!;
  assert.deepEqual(b.muc.map((m) => m.id), ['chu-y']);
  assert.deepEqual(dongGon(b), [{ label: 'Cần kèm', value: 'NV ảo A: chốt 20% trên 30 số', alert: true }]);
  assert.ok(!JSON.stringify(theCua(b)).includes('111 tr'));
  assert.equal(chonMuc(mau, []), null);
  assert.equal(chonMuc(mau, ['khong-co']), null);
  assert.equal(chonMuc(mau, null), mau);
});

void test('máy chủ chat: gửi thẻ từ bot, chuyển tiếp cho người khác từng phần; không ai tự gửi thẻ, không chuyển tin mình không xem được', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-the-'));
  const day: { title?: string; body?: string }[] = [];
  const app = createChatApp({ dbFile: join(dir, 'chat.sqlite'), filesDir: join(dir, 'tep'), secret: SECRET, timers: false, minFreeBytes: 0,
    apns: { send: async (_d: unknown, p: { aps?: { alert?: { title?: string; body?: string } } }) => { day.push(p.aps?.alert ?? {}); return { status: 200, dead: false }; }, close: () => {} } as never });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  app.applyDirectory({ people: ['u1', 'u2', 'u3'].map((uid) => ({ uid, name: `Người ${uid}`, title: null, team: null })) });
  const gui = async (body: unknown) => { const r = await fetch(`${base}/noi-bo/gui`, { method: 'POST', headers: { 'x-chat-secret': SECRET, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() as { roomId: string; msgId: string } }; };
  const ve = async (uid: string) => signChatTicket(SECRET, { uid, name: `Người ${uid}`, demo: false, sid: '', exp: Date.now() + 3600_000 });
  const tk: Record<string, string> = { u1: await ve('u1'), u2: await ve('u2'), u3: await ve('u3') };
  type Tin = { id: string; kind: string; from: { uid: string }; payload: ZbsCardPayload };
  const call = async (uid: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${tk[uid]}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) as { id: string; message: Tin; loiNhan?: { text: string }; messages: Tin[] } };
  };
  const cho = async (n: number) => { for (let i = 0; i < 100 && day.length < n; i++) await new Promise((r) => setTimeout(r, 10)); };
  try {
    for (const u of ['u1', 'u2', 'u3']) { await call(u, '/api/noi-quy', { version: RULES_VERSION }); await call(u, '/api/thiet-bi', { apnsToken: u.charCodeAt(1).toString(16).repeat(32), env: 'production' }); }
    assert.equal((await gui({ uid: 'u1', bot: 'sale', zbs: { ...theCua(mau), baoCao: { ...mau, muc: [] } } })).status, 400); // thẻ hỏng: báo lỗi để web gửi ảnh thay
    const a = await gui({ uid: 'u1', bot: 'sale', zbs: theCua(mau) });
    assert.equal(a.status, 200);
    await cho(1);
    assert.equal(day.at(-1)!.title, mau.tieuDe); // màn khoá: tên báo cáo + số chính
    assert.match(day.at(-1)!.body!, /^Doanh thu Sale: 111 tr/);
    const goc = (await call('u1', `/api/phong/${a.data.roomId}/tin`)).data.messages[0];
    assert.deepEqual([goc.kind, goc.payload.senderTag, goc.payload.baoCao!.muc.length], ['zbs', 'Bot Sale', 3]);

    const p12 = (await call('u1', '/api/phong/rieng', { uid: 'u2' })).data.id, p13 = (await call('u1', '/api/phong/rieng', { uid: 'u3' })).data.id, p23 = (await call('u2', '/api/phong/rieng', { uid: 'u3' })).data.id;
    // Không ai tự dựng thẻ; chuyển tiếp phải là tin mình xem được, vào phòng mình có mặt, không vào phòng bot.
    assert.equal((await call('u1', `/api/phong/${p12}/tin`, { clientId: 'gia', kind: 'zbs', payload: theCua(mau) })).status, 403);
    assert.equal((await call('u2', `/api/phong/${p23}/chuyen-tiep`, { msgId: goc.id, clientId: 'c0' })).status, 404);
    assert.equal((await call('u1', `/api/phong/${p23}/chuyen-tiep`, { msgId: goc.id, clientId: 'c1' })).status, 404);
    assert.equal((await call('u1', `/api/phong/${a.data.roomId}/chuyen-tiep`, { msgId: goc.id, clientId: 'c2' })).status, 403);
    assert.equal((await call('u1', `/api/phong/${p12}/chuyen-tiep`, { msgId: goc.id, clientId: 'c3', muc: [] })).status, 400);
    assert.equal((await call('u1', `/api/phong/${p12}/chuyen-tiep`, { msgId: goc.id, clientId: 'c4', muc: 'so' })).status, 400);
    assert.equal((await call('u1', `/api/phong/${p12}/chuyen-tiep`, { msgId: goc.id, muc: ['so'] })).status, 400); // thiếu clientId

    const truoc = day.length;
    const x = await call('u1', `/api/phong/${p12}/chuyen-tiep`, { msgId: goc.id, clientId: 'c5', muc: ['chu-y'], text: 'Kèm bạn này nhé' });
    assert.equal(x.status, 200);
    await cho(truoc + 2);
    assert.deepEqual([day[truoc].title, day[truoc].body], ['Người u1', `Chuyển tiếp: ${mau.tieuDe}`]); // màn khoá người nhận không có số
    const nhan = (await call('u2', `/api/phong/${p12}/tin`)).data.messages, the = nhan.find((m) => m.kind === 'zbs')!;
    assert.deepEqual([the.from.uid, the.payload.chuyenTu!.ten, the.payload.baoCao!.muc.map((m) => m.id)], ['u1', 'Bot Sale', ['chu-y']]);
    assert.ok(!JSON.stringify(nhan).includes('111 tr') && !JSON.stringify(nhan).includes('222 tr'), 'mục không chọn không được lộ số');
    assert.equal(x.data.loiNhan!.text, 'Kèm bạn này nhé');
    // Gửi lại cùng clientId không nhân đôi (cả thẻ lẫn lời nhắn); người nhận chuyển tiếp nữa vẫn ghi bot gốc.
    assert.equal((await call('u1', `/api/phong/${p12}/chuyen-tiep`, { msgId: goc.id, clientId: 'c5', muc: ['chu-y'], text: 'Kèm bạn này nhé' })).data.message.id, the.id);
    assert.equal((await call('u2', `/api/phong/${p12}/tin`)).data.messages.length, 2);
    const lan2 = await call('u2', `/api/phong/${p23}/chuyen-tiep`, { msgId: the.id, clientId: 'd1' });
    assert.deepEqual([lan2.data.message.payload.chuyenTu!.ten, lan2.data.message.payload.baoCao!.muc.length], ['Bot Sale', 1]);
    // Cả thẻ (không chọn mục): đủ 3 mục. Tin chữ thường không phải thẻ.
    assert.equal((await call('u1', `/api/phong/${p13}/chuyen-tiep`, { msgId: goc.id, clientId: 'c6' })).data.message.payload.baoCao!.muc.length, 3);
    const chu = nhan.find((m) => m.kind !== 'zbs')!;
    assert.equal((await call('u1', `/api/phong/${p13}/chuyen-tiep`, { msgId: chu.id, clientId: 'c7' })).status, 400);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
