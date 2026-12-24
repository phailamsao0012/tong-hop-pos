// Báo cáo team và báo cáo tự chọn dạng thẻ số trong app (anh Vũ 22/12/2026). Số ảo của thế giới demo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateCardPayload, type ZbsCardPayload } from '../chat/lib/kho';
import { cheSdt, theCua, type BaoCao, type BaoCaoDong } from '../lib/chat/the-bao-cao';
import { MAX_BAO_CAO } from '../chat/lib/the-bao-cao';
import { theGoi, theTeam } from '../lib/zalo/the-team';
import { gomAnh } from '../lib/zalo/gop-gui';
import { DEFAULT_GOP } from '../lib/zalo/gop';
import { sendGoiReport, themGoi } from '../lib/zalo/zalo-tick';
import { buildMorningReport, withHidden, type MorningData } from '../lib/zalo/morning-report';
import { GOI_METRICS, buildGoiReport } from '../lib/zalo/goi/danh-muc';
import { goiPages } from '../lib/zalo/goi/trang';
import type { GoiScope } from '../lib/zalo/goi/goi';
import type { Contact } from '../lib/zalo/zalo-work';
import { addDays } from '../lib/shared/report-time';
import { money, num, type BossData } from '../lib/zalo/boss-report';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';

/** Thẻ đi qua máy chủ chat không bị trả lại và không mất chữ nào. */
const qua = (b: BaoCao) => {
  const goc = JSON.parse(JSON.stringify(b)) as BaoCao, p = validateCardPayload('zbs', JSON.parse(JSON.stringify(theCua(b)))).payload as ZbsCardPayload;
  assert.deepEqual(p.baoCao, goc, `${b.tieuDe}: máy chủ giữ nguyên thẻ`);
  assert.ok(Buffer.byteLength(JSON.stringify(b)) < MAX_BAO_CAO, b.tieuDe);
  // App cũ (Build 20) chỉ mở được 5 trang này từ nút.
  for (const n of b.nut) assert.match(n.den, /^app:\/\/(tong-quan|sale|cskh|mkt|van-don)\?period=/);
  for (const m of b.muc) for (const x of m.kieu === 'o' ? m.o : m.dong) if (x.den) assert.match(x.den, /^app:\/\/[a-z-]+\?period=(today|yesterday|month)&ngay=\d{4}-\d{2}-\d{2}(&[a-z]+=[^&\s]+)*$/);
  return b;
};
const o = (b: BaoCao, nhan: string) => { for (const m of b.muc) if (m.kieu === 'o') { const x = m.o.find((y) => y.nhan === nhan); if (x) return x; } return undefined; };
const dong = (b: BaoCao, id: string): BaoCaoDong[] => { const m = b.muc.find((x) => x.id === id); return m?.kieu === 'dong' ? m.dong : []; };
const scope = (x: Partial<GoiScope> = {}): GoiScope => ({ dept: 'all', pos: [], teams: [], people: [], ...x });
const MA = GOI_METRICS.map((m) => m.code);

const nen = (x: Partial<MorningData> = {}): MorningData => ({
  team: 'Team ảo A', teamId: 'wt_a', dept: 'sale', today: '2026-10-28',
  days: Array.from({ length: 14 }, (_, i) => ({ day: addDays('2026-10-28', i - 14), net: (10 + i) * 1e6, orders: 10 + i, created: 50, createdClosed: i === 13 ? 15 : 30 })),
  monthNet: 300e6, goal: 600e6, workingDays: 26,
  people: [{ id: 'nv-1', name: 'NV ảo 1 SALE', net: 15.4e6, orders: 12, monthNet: 200e6, goal: 250e6 }, { id: 'nv-2', name: 'NV ảo 2 SALE', net: 488e3, orders: 1, monthNet: 100e6, goal: null }, { id: 'nv-3', name: 'NV ảo 3 SALE', net: 0, orders: 0, monthNet: 0, goal: 50e6 }],
  overdue: [{ who: 'NV ảo 2 SALE', title: 'Gọi lại khách 0912 345 678 về đơn cũ' }], dueToday: [{ who: '', title: '' }], meetings: ['họp số 3 Họp team ảo'], ...x });

void test('báo cáo team buổi sáng: đủ mục, đúng số, bấm ra đúng team, đúng người, đúng ngày', () => {
  const b = qua(theTeam(buildMorningReport(nen())));
  assert.deepEqual([b.loai, b.ngay, b.tieuDe, b.phu], ['sale', '2026-10-27', 'Team ảo A: báo cáo sáng thứ Tư 28/10', 'Số của ngày 27/10']);
  assert.deepEqual(o(b, 'Doanh số hôm qua'), { nhan: 'Doanh số hôm qua', so: '23 tr', lech: '+5%', sac: 'tot', den: 'app://sale-team?period=yesterday&ngay=2026-10-27&team=wt_a&dept=sale', phu: 'so hôm trước · +44% so thứ Ba tuần trước' });
  assert.deepEqual([o(b, 'Tỉ lệ chốt')!.so, o(b, 'Tỉ lệ chốt')!.do, o(b, 'Tỉ lệ chốt')!.phu, o(b, 'Tỉ lệ chốt')!.lech], ['30%', true, '15/50 số đã chốt', '−30 điểm']);
  assert.deepEqual([o(b, 'KPI tháng 10')!.so, o(b, 'KPI tháng 10')!.lech, o(b, 'KPI tháng 10')!.sac], ['50%', '−222,6 tr', 'xau']);
  assert.match(o(b, 'KPI tháng 10')!.den!, /^app:\/\/sale-team\?period=month&ngay=2026-10-27&team=wt_a/);
  assert.deepEqual(dong(b, 'nguoi').map((x) => [x.ten, x.so, x.den]), [
    ['NV ảo 1 SALE', '15,4 tr', 'app://nhan-vien?period=yesterday&ngay=2026-10-27&id=nv-1&dept=sale'],
    ['NV ảo 2 SALE', '488k', 'app://nhan-vien?period=yesterday&ngay=2026-10-27&id=nv-2&dept=sale'],
    ['NV ảo 3 SALE', '0', 'app://nhan-vien?period=yesterday&ngay=2026-10-27&id=nv-3&dept=sale'],
  ]);
  assert.equal(dong(b, 'nguoi')[0].phu, '12 đơn · KPI tháng 80% · thiếu 50 tr');
  assert.deepEqual(dong(b, 'tuan').slice(0, 2).map((x) => [x.ten, x.so, x.lech, x.phu, x.den]), [
    ['Thứ Ba 27/10', '23 tr', '+44%', 'so 20/10', 'app://sale-team?period=yesterday&ngay=2026-10-27&team=wt_a&dept=sale'],
    ['Thứ Hai 26/10', '22 tr', '+47%', 'so 19/10', 'app://sale-team?period=yesterday&ngay=2026-10-26&team=wt_a&dept=sale'],
  ]);
  // Tên việc có số điện thoại khách: che, không để máy chủ chat trả lại cả thẻ.
  const viec = b.muc.find((m) => m.id === 'chu-y')!;
  assert.deepEqual(viec.kieu === 'chu-y' && viec.dong.map((x) => x.t), ['NV ảo 2 SALE · Gọi lại khách số đã ẩn về đơn cũ']);
  assert.equal(dong(b, 'toi-han')[0].ten, 'Việc chưa có tên');
  assert.equal(cheSdt('+84 912.345.678, 0912345678; mã 12345678901234'), 'số đã ẩn, số đã ẩn; mã 12345678901234');
});

void test('báo cáo team theo mốc: chỉ số hôm nay bấm được, ngày trước là số cùng giờ nên không bấm; bỏ mục ở Cài đặt báo cáo thì thẻ cũng bỏ', () => {
  const b = qua(theTeam(buildMorningReport(nen({ slotHour: '12', dept: 'cskh', old: { orders: 6, net: 6.6e6 } }))));
  assert.deepEqual([b.loai, b.tieuDe, b.phu], ['cskh', 'Team ảo A: báo cáo 12h thứ Ba 27/10', 'Số từ 0h tới 12h']);
  assert.match(o(b, 'Doanh số tới 12h')!.den!, /period=today&ngay=2026-10-27/);
  assert.deepEqual([o(b, 'Chốt đơn cũ')!.so, o(b, 'Chốt đơn cũ')!.phu], ['6 đơn', '6,6 tr']);
  // Đơn cũ của một người có thể âm: ghi một dấu trừ, không ghi "+−". Hai dạng bảng: có KPI từng người, và "Tốt nhất".
  const cu = (net: number, goal?: number): MorningData['people'][number] => ({ id: 'nv-1', name: 'NV ảo 1 CSKH', net: 2e6, orders: 1, ...(goal ? { monthNet: 2e6, goal } : {}), old: { orders: 1, net } });
  for (const goal of [undefined, 8e6]) for (const [net, chu] of [[-3e5, 'đơn cũ −300k'], [3e5, 'đơn cũ +300k']] as const) {
    const t = qua(theTeam(buildMorningReport(nen({ slotHour: '12', dept: 'cskh', old: { orders: 1, net }, people: [cu(net, goal)] }))));
    assert.equal(dong(t, 'nguoi')[0].phu!.split(' · ')[1], chu);
  }
  assert.deepEqual(dong(b, 'tuan').map((x) => !!x.den), [true, false, false, false, false, false, false]);
  const it = qua(theTeam(withHidden(buildMorningReport(nen({ teamId: undefined, goal: null })), ['tiles', 'kpi', 'best', 'tasks', 'meetings', 'chart'])));
  assert.deepEqual(it.muc.map((m) => [m.id, m.kieu === 'o' ? m.o.length : 0]), [['so', 1]]);
  assert.equal(o(it, 'Doanh số hôm qua')!.den, 'app://sale?period=yesterday&ngay=2026-10-27', 'chưa có mã team thì mở trang bộ phận');
  // Team trống: không có số nào vẫn ra thẻ hợp lệ.
  qua(theTeam(buildMorningReport(nen({ days: [], people: [], overdue: [], dueToday: [], meetings: [], goal: null }))));
  // Team rất đông: cắt 30 dòng, ghi còn bao nhiêu.
  const dongNguoi = qua(theTeam(buildMorningReport(nen({ people: Array.from({ length: 41 }, (_, i) => ({ id: `00000000-aaaa-bbbb-cccc-0123456789${10 + i}`, name: `NV ảo có tên rất dài số ${i} SALE`, net: (50 - i) * 1e6, orders: 9, monthNet: 90e6, goal: 100e6 })) }))));
  const m = dongNguoi.muc.find((x) => x.id === 'nguoi')!;
  assert.ok(m.kieu === 'dong' && m.dong.length === 30 && m.hien === 10 && m.ghiChu!.endsWith('Còn 11 dòng, xem ở trang của bộ phận'));
});

void test('báo cáo tự chọn từ số thật: mỗi bộ phận một thẻ, từ bot của bộ phận đó, đúng số trên ảnh, bấm được', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const d: BossData = await bossReportData('2026-10-16', '17', false, Date.parse('2026-10-16T17:00:00+07:00'), db);
    const ds = theGoi(d, scope(), MA).map(qua);
    assert.deepEqual(ds.map((b) => b.loai), ['sale', 'cskh', 'mkt', 'vandon'], 'cảnh báo nằm trong thẻ Sale');
    const [sale, cskh, mkt, vd] = ds;
    assert.equal(o(sale, 'Doanh thu Sale')!.so, money(d.sale.kpi.todayNet));
    assert.equal(o(cskh, 'Doanh thu CSKH')!.so, money(d.cskh.kpi.todayNet));
    assert.equal(o(mkt, 'Số new')!.so, num(d.mkt.leads));
    assert.equal(o(vd, 'Đơn chuyển đi')!.so, num(d.ship.packed));
    assert.ok(!JSON.stringify(cskh).includes('Marketing') && !vd.phu.includes('cả bộ phận'));
    for (const b of ds) for (const m of b.muc) for (const x of m.kieu === 'o' ? m.o : m.dong) assert.ok(x.den, `${b.loai}/${m.id}: ${'ten' in x ? x.ten : 'nhan' in x ? x.nhan : x.t} chưa có chỗ mở`);
    assert.deepEqual(sale.muc.slice(0, 2).map((m) => [m.id, m.kieu === 'o' && m.o.map((x) => x.nhan)]), [['so', ['Doanh thu Sale', 'Đơn chốt', 'Số được chia', 'Tỉ lệ chốt', 'KPI tháng']], ['so-thang', ['Hoàn (tháng)', 'Hủy (tháng)']]]);
    // Cùng một người, cùng một khoảng giờ thì không ghi hai lần; có bảng theo người thì bỏ bảng Top 5.
    for (const b of ds) { const m = b.muc.find((x) => x.kieu === 'chu-y'); if (m?.kieu === 'chu-y') assert.equal(new Set(m.dong.map((x) => x.den)).size, m.dong.length); }
    assert.ok(!JSON.stringify([sale, cskh]).includes('Top 5') && JSON.stringify(theGoi(d, scope(), ['sale.top'])).includes('Top 5 Sale'));
    assert.equal(o(vd, 'Đơn chuyển đi')!.phu, 'mọi dự án');
    // Bảng theo người: mở đúng người, dài hơn ảnh.
    const nguoi = sale.muc.find((m) => m.ten === 'Sale theo người')!, anh = buildGoiReport(d, scope(), MA)!.blocks.find((b) => b.kind === 'table' && b.title === 'SALE THEO NGƯỜI')!;
    assert.ok(nguoi.kieu === 'dong' && anh.kind === 'table');
    assert.deepEqual(nguoi.dong.slice(0, anh.rows.length).map((x) => [x.ten, x.so]), anh.rows.map((r) => [r[0].t, r[2].t]));
    const idCua = new Map(d.sale.cells!.map((c) => [c.id, c.name]));
    for (const x of nguoi.dong) assert.equal(idCua.get(new URL(x.den!).searchParams.get('id')!), x.ten);
    // Gói một team ở một POS: ô tổng mở đúng team, đúng POS.
    const c = { ...d.sale.cells![0], teamId: 'wt_ao', team: 'Team ảo' }, d2 = { ...d, sale: { ...d.sale, cells: [c, ...d.sale.cells!.slice(1)] } }, hep = qua(theGoi(d2, scope({ teams: [{ id: c.teamId, name: c.team, dept: 'sale' }], pos: [c.pos] }), ['sale.dt', 'sale.nguoi'])[0]);
    assert.equal(o(hep, 'Doanh thu Sale')!.den, `app://sale-team?period=today&ngay=2026-10-16&team=${encodeURIComponent(c.teamId)}&dept=sale&pos=${c.pos}`);
    // Chỉ chọn cảnh báo: thẻ riêng của Bot Cảnh báo, không có gì cảnh báo thì ghi rõ.
    const canh = qua(theGoi({ ...d, sale: { ...d.sale, returned: 0, cancelled: 0 } }, scope(), ['canh.hoan', 'canh.huy'])[0]);
    assert.deepEqual([canh.loai, dong(canh, 'ket-qua').map((x) => x.ten)], ['canh-bao', ['Không có cảnh báo trong phạm vi']]);
    assert.deepEqual(theGoi(d, scope(), []), []);
  } finally { raw.close(); }
});

const nguoi = (id: string, kind: Contact['kind']) => ({ id, name: `Người ${id}`, kind, chat_id: `chat-${id}`, dept: 'sale' }) as unknown as Contact;
const soAo = (): BossData => ({ day: '2026-10-27', until: '17h', title: '17h thứ Ba 27/10', range: 'số từ 0h tới 17h', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, name: `Sale ảo ${i}`, team: 'T', net: 1e6, orders: 1, base: 1, closed: 1 })) },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: `CSKH ảo ${i}`, team: 'T', net: 1e6, orders: 1, base: 1, closed: 1 })) },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });

void test('tên người có số điện thoại ở "Tới hạn hôm nay" và ở dòng Phạm vi thì che, thẻ vẫn được máy chủ nhắn tin nhận', () => {
  const ten = 'NV ảo 0900000000 SALE', team = theTeam(buildMorningReport(nen({ dueToday: [{ who: ten, title: 'Gọi khách' }] })));
  qua(team);
  assert.equal(dong(team, 'toi-han')[0].phu, 'NV ảo số đã ẩn SALE');
  // Thẻ Vận đơn không lọc theo người nên ghi "mọi dự án".
  const cac = theGoi(soAo(), scope({ people: [{ id: 'a', name: ten }] }), MA).map(qua).filter((b) => b.loai !== 'vandon');
  assert.ok(cac.length);
  for (const b of cac) assert.ok(b.phu!.includes('Phạm vi: NV ảo số đã ẩn SALE'), b.phu);
});

void test('gửi trong app: thẻ team và thẻ tự chọn, mỗi thẻ một lần; máy chủ không nhận thẻ thì gửi đủ ảnh như cũ; người dùng Zalo vẫn nhận ảnh', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const d = soAo(), ma = ['sale.dt', 'sale.nguoi', 'sale.top', 'sale.pos', 'sale.team', 'cskh.dt', 'cskh.nguoi', 'cskh.top', 'cskh.pos', 'cskh.team', 'mkt.team', 'mkt.top'];
  const report = buildGoiReport(d, scope(), ma)!, ds = theGoi(d, scope(), ma);
  assert.ok(goiPages(report).length > 1, 'ảnh phải dài hơn một trang thì mới thử được gửi trùng');
  const chay = async (the: (chatId: string, b: BaoCao) => Promise<boolean>, app = true) => {
    const the_: string[] = [], anh: string[] = [];
    const gop = gomAnh({ db, now: Date.parse('2026-10-27T17:00:00+07:00'), settings: { ...DEFAULT_GOP, on: false }, chuThich: 'Báo cáo 17h · 27/10', tach: () => app,
      photo: async (chat) => { anh.push(chat); return true; }, sendText: async () => {}, the: async (chat, b) => { qua(b); const ok = await the(chat, b); if (ok) the_.push(`${chat}:${b.loai}`); return ok; } });
    const sep = nguoi('sep', 'boss'), leader = nguoi('leader', 'leader');
    themGoi(gop, [sep, leader], report, 'anh', 'ảnh tự chọn 17h', ds);
    gop.them(leader, { report: buildMorningReport(nen({ slotHour: '17' })), text: 'chữ team', label: 'báo cáo 17h' });
    await gop.gui();
    return { the: the_, anh };
  };
  const tot = await chay(async () => true);
  assert.deepEqual(tot, { the: ['chat-sep:sale', 'chat-sep:cskh', 'chat-sep:mkt', 'chat-leader:sale', 'chat-leader:cskh', 'chat-leader:mkt', 'chat-leader:sale'], anh: [] });
  const nhat = raw.prepare("SELECT body FROM zalo_messages WHERE contact_id='leader' ORDER BY rowid").all() as { body: string }[];
  assert.deepEqual(nhat.map((x) => x.body.split('\n')[0]), ['[Thẻ ảnh tự chọn 17h]', '[Thẻ báo cáo 17h]']);
  const trang = goiPages(report).length;
  const hong = await chay(async () => false);
  assert.deepEqual([hong.the.length, hong.anh.filter((x) => x === 'chat-sep').length, hong.anh.filter((x) => x === 'chat-leader').length], [0, trang, trang + 1]);
  // Hỏng giữa chừng ở báo cáo tự chọn: gửi đủ ảnh để không mất phần nào.
  const nua = await chay(async (_c, b) => b.loai !== 'cskh');
  assert.equal(nua.anh.filter((x) => x === 'chat-sep').length, trang);
  assert.equal((await chay(async () => true, false)).the.length, 0, 'người nhận qua Zalo không nhận thẻ');
  // Nút "Gửi thử" cũng ra thẻ, có chữ [Thử].
  const thu: string[] = [];
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_kenh_v1','{\"sep\":\"app\"}','2026-10-27T00:00:00Z')").run();
  await sendGoiReport(db, [nguoi('sep', 'boss')], report, 'anh', 'gửi thử', Date.parse('2026-10-27T17:00:00+07:00'), async () => { throw new Error('không được gửi ảnh'); }, async () => {},
    { ds: theGoi(d, scope(), ma, '[Thử] '), gui: async (_c, b) => { thu.push(b.tieuDe); return true; } });
  assert.deepEqual(thu, ['[Thử] Báo cáo riêng Sale 17h thứ Ba 27/10', '[Thử] Báo cáo riêng CSKH 17h thứ Ba 27/10', '[Thử] Báo cáo riêng Marketing 17h thứ Ba 27/10']);
  raw.close();
});
