// Thẻ theo giờ phải đủ số của thẻ tự chọn cùng bot (24/12/2026): anh Vũ chọn "chỉ thẻ theo giờ", gói xem cả công ty không gửi thẻ tự chọn nữa, nên ai có số
// ở thẻ tự chọn thì phải có ở thẻ theo giờ, đúng cùng số; người bằng 0 thì thẻ ghi rõ còn bao nhiêu người. Số ảo của thế giới demo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BaoCao, BaoCaoDong } from '../lib/chat/the-bao-cao';
import { money, num, type BossData, type PersonRow, type TeamRow } from '../lib/zalo/boss-report';
import { GOI_METRICS } from '../lib/zalo/goi/danh-muc';
import { theBaoCao } from '../lib/zalo/the-bao-cao';
import { theGoi } from '../lib/zalo/the-team';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';

const MA = GOI_METRICS.map((m) => m.code), CA = { dept: 'all' as const, pos: [], teams: [], people: [] };
const vn = (t: string) => Date.parse(`${t}:00+07:00`);
const muc = (b: BaoCao, id: string) => { const m = b.muc.find((x) => x.id === id); return m?.kieu === 'dong' ? m : null; };
const dongCua = (ds: BaoCaoDong[], id: string) => ds.find((x) => x.den?.includes(`id=${id}`));
const o = (b: BaoCao, nhan: string) => b.muc.flatMap((m) => (m.kieu === 'o' ? m.o : [])).find((x) => x.nhan === nhan);

type Cong = { net: number; orders: number; base: number };
/** Cộng các ô người × POS (nguồn của thẻ tự chọn) theo người. */
const theoNguoi = (d: BossData, dept: 'sale' | 'cskh') => {
  const m = new Map<string, Cong>();
  for (const c of d[dept].cells ?? []) { const x = m.get(c.id) ?? { net: 0, orders: 0, base: 0 }; m.set(c.id, { net: x.net + c.net, orders: x.orders + c.orders, base: x.base + c.base }); }
  return m;
};
/** Ai có số ở ô người × POS thì có đúng một dòng ở thẻ theo giờ, cùng số; ai bằng 0 thì nằm trong số người ghi ở chú thích. */
function duNguoi(d: BossData, dept: 'sale' | 'cskh', khi: string) {
  const all = theoNguoi(d, dept), co = [...all].filter(([, x]) => x.net || x.orders || x.base), m = muc(theBaoCao(d, dept), 'nguoi');
  assert.ok(m && co.length && co.length <= 30, `${khi} ${dept}: có bảng người`);
  assert.equal(m.dong.length, co.length, `${khi} ${dept}: đủ người có số`);
  for (const [id, x] of co) {
    const r = dongCua(m.dong, id);
    assert.ok(r, `${khi} ${dept}: thiếu một người có số`);
    assert.equal(r.so, money(x.net)); assert.ok(r.phu!.includes(`${num(x.orders)} đơn`));
    if (dept === 'sale') assert.ok(r.phu!.includes(`${num(x.base)} số chia`));
  }
  const vang = all.size - co.length;
  assert.equal(m.ghiChu ?? '', vang ? `${vang} người ${d.until ? 'chưa có số hôm nay' : 'không có số trong ngày'}, không ghi ở đây` : '', `${khi} ${dept}: ghi rõ số người bằng 0`);
  // Bảng theo team, theo POS: dòng nào của thẻ tự chọn có doanh thu thì thẻ theo giờ có dòng cùng tên, cùng số.
  const rieng = theGoi(d, CA, MA).find((b) => b.loai === dept)!;
  for (const [ten, ma] of [['theo team', 'team'], ['theo POS', 'pos']] as const) {
    const bang = rieng.muc.find((x) => x.kieu === 'dong' && x.ten.endsWith(ten)), gio = new Map(muc(theBaoCao(d, dept), ma)?.dong.map((x) => [x.ten, x.so]));
    assert.ok(bang?.kieu === 'dong' && bang.dong.length, `${khi} ${dept}: thẻ tự chọn có bảng ${ten}`);
    for (const x of bang.dong) if (x.so !== '0') assert.equal(gio.get(x.ten), x.so, `${khi} ${dept} ${ten}`);
  }
  return vang;
}

void test('thẻ theo giờ có đủ mọi người có số ở thẻ tự chọn, người bằng 0 được ghi thành số đếm (8h, 17h, trọn ngày hôm qua)', async () => {
  const { raw, db } = await demoWorld(['2026-10-14', '2026-10-15', '2026-10-16'], vn('2026-10-17T10:00'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    let vang = 0;
    for (const [ngay, gio, homQua] of [['2026-10-16', '08', false], ['2026-10-16', '17', false], ['2026-10-17', '10:15', true]] as const) {
      const d = await bossReportData(ngay, gio, homQua, vn(`${ngay}T${gio.length === 2 ? `${gio}:00` : gio}`), db);
      for (const dept of ['sale', 'cskh'] as const) vang += duNguoi(d, dept, `${ngay} ${gio}`);
      // Cộng từng người ra đúng ô tổng.
      const tong = (f: (p: PersonRow) => number) => d.sale.people.reduce((a, p) => a + f(p), 0);
      assert.deepEqual([tong((p) => p.net), tong((p) => p.base), tong((p) => p.closed)], [d.sale.kpi.todayNet, d.sale.base, d.sale.closed]);
    }
    assert.ok(vang > 0, 'mốc 8h của số ảo có người chưa có số');
  } finally { raw.close(); }
});

void test('Sale được chia số mà chưa có đơn chốt nào từ ngày 1 vẫn có dòng, đúng tên, và lên "Cần kèm"', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], vn('2026-10-16T17:30'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    // Một Sale có sẵn: xoá hết đơn, thêm 25 đơn lên sáng nay chưa đơn nào chốt (như nhân viên mới).
    const mau = raw.prepare("SELECT * FROM raw_pos_orders WHERE seller_id IN (SELECT user_id FROM pos_users WHERE name LIKE '%SALE%') AND created_at>='2026-10-15T17' LIMIT 1").get() as Record<string, unknown>;
    const id = String(mau.seller_id), ten = (raw.prepare("SELECT MAX(name) AS n FROM pos_users WHERE user_id=? AND name<>''").get(id) as { n: string }).n;
    raw.prepare('DELETE FROM raw_pos_orders WHERE seller_id=?').run(id);
    for (let i = 0; i < 25; i++) {
      const r = { ...mau, id: `moi-${i}`, ...('order_id' in mau ? { order_id: `moi-${i}` } : {}), ...('system_id' in mau ? { system_id: 990000 + i } : {}), first_closed_at: null, first_confirmed_at: null, status_code: 0, created_at: `2026-10-16T01:${10 + i}:00` };
      raw.prepare(`INSERT INTO raw_pos_orders(${Object.keys(r).map((k) => `"${k}"`).join(',')}) VALUES(${Object.keys(r).map(() => '?').join(',')})`).run(...(Object.values(r) as never[]));
    }
    const d = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    const p = d.sale.people.filter((x) => x.id === id);
    assert.deepEqual(p.map((x) => [x.name, x.net, x.orders, x.base, x.closed]), [[ten, 0, 0, 25, 0]]);
    assert.equal(d.sale.people.reduce((a, x) => a + x.base, 0), d.sale.base, 'cộng số chia từng người ra đúng ô tổng');
    assert.ok(d.sale.cells!.filter((c) => c.id === id).every((c) => c.name === ten), 'thẻ tự chọn cũng ghi tên, không ghi mã');
    duNguoi(d, 'sale', '17h');
    const the = theBaoCao(d, 'sale'), r = dongCua(muc(the, 'nguoi')!.dong, id)!;
    assert.deepEqual([r.ten, r.so, r.chip, r.tt], [ten, '0', { t: 'Chốt 0,0%', xau: true }, 'xau']);
    const kem = the.muc.find((m) => m.id === 'chu-y')!;
    assert.ok(kem.kieu === 'chu-y' && kem.dong[0].ten === ten && kem.dong[0].so === '0% / 25 số', 'chốt thấp nhất đứng đầu "Cần kèm"');
    // Không còn ai kiểu này thì câu đọc tên không chạy và số không đổi.
    raw.prepare("DELETE FROM raw_pos_orders WHERE id LIKE 'moi-%'").run();
    const sau = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    assert.ok(!sau.sale.people.some((x) => x.id === id));
  } finally { raw.close(); }
});

void test('team có KPI mà chưa có số vẫn ghi dòng; "Ngoài team" bằng 0 thì không; CSKH chỉ chốt đơn cũ vẫn có tên', () => {
  const team = (name: string, x: Partial<TeamRow> = {}): TeamRow => ({ name, net: 0, orders: 0, base: 0, closed: 0, monthNet: 0, goal: null, ...x });
  const bp = { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0 };
  const nguoi = (id: string, x: Partial<PersonRow> = {}): PersonRow => ({ id, name: `NV ảo ${id}`, team: 'Team ảo 1', net: 0, orders: 0, base: 0, closed: 0, ...x });
  const d = { day: '2026-10-27', until: '8h', title: 't', range: 'số từ 0h tới 8h', company: { net: 0, orders: 0, yesterday: 0 }, pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0,
    sale: { ...bp, packed: 0, returned: 0, cancelled: 0, people: [nguoi('a', { net: 2e6, orders: 1, base: 4, closed: 1 }), nguoi('b'), nguoi('c')],
      teams: [team('Team ảo 1', { net: 2e6, orders: 1, base: 4, closed: 1, monthNet: 50e6, goal: 100e6 }), team('Team ảo 2', { monthNet: 70e6, goal: 100e6 }), team('Team ảo 3', { monthNet: 5e6 }), team('Ngoài team', { monthNet: 6e6, goal: 100e6 })] },
    cskh: { ...bp, orders: 1, prevOrders: 0, teams: [], old: { orders: 2, net: 3e6 }, people: [nguoi('d', { net: 1e6, orders: 1 }), nguoi('e', { old: { orders: 2, net: 3e6 } }), nguoi('f')] },
    mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 108, monthLeads: 0, leadsGoal: null, cost: 5e6, teams: [{ name: 'Team MKT ảo', cost: 5e6, newNet: 0, leads: 108, closed: 26, receivedNet: 0, leadsGoal: null }], people: [] } } as unknown as BossData;
  const sale = theBaoCao(d, 'sale'), cskh = theBaoCao(d, 'cskh'), mkt = theBaoCao(d, 'mkt');
  assert.deepEqual(muc(sale, 'team')!.dong.map((x) => [x.ten, x.so, x.c!.at(-1)!.t]), [['Team ảo 1', '2 tr', '50%'], ['Team ảo 2', '0', '70%']]);
  assert.equal(muc(sale, 'nguoi')!.ghiChu, '2 người chưa có số hôm nay, không ghi ở đây');
  assert.deepEqual(muc(cskh, 'nguoi')!.dong.map((x) => [x.ten, x.so, x.c!.at(-1)!.t]), [['NV ảo d', '1 tr', '–'], ['NV ảo e', '0', '+3 tr']]);
  assert.equal(muc(cskh, 'nguoi')!.ghiChu, '1 người chưa có số hôm nay, không ghi ở đây');
  assert.equal(muc(theBaoCao({ ...d, until: null }, 'sale'), 'nguoi')!.ghiChu, '2 người không có số trong ngày, không ghi ở đây');
  // Marketing: số đơn New đã chốt có ở ô Tỉ lệ chốt; có chi phí mà chưa ra DT New thì không ghi "chưa có chi phí".
  assert.equal(o(mkt, 'Tỉ lệ chốt')!.phu, '26/108 số new đã chốt');
  assert.equal(o(mkt, 'Chi phí QC')!.phu, 'chưa ra DT New');
  const voi = (cost: number, todayNet: number) => o(theBaoCao({ ...d, mkt: { ...d.mkt, cost, kpi: { ...d.mkt.kpi, todayNet } } }, 'mkt'), 'Chi phí QC')!.phu;
  assert.deepEqual([voi(0, 0), voi(0, 9e6), voi(5e6, 10e6)], ['chưa có chi phí', 'chưa có chi phí', '50% DT New']);
});

void test('Marketing: marketer chỉ có chi phí hoặc chỉ có số new vẫn có dòng, người bằng 0 được đếm ở chú thích, tỉ lệ chốt không vượt 100%', () => {
  const nguoi = (id: string, x: { newNet?: number; leads?: number; cost?: number; closed?: number } = {}) => ({ id, name: `MKT ảo ${id}`, team: 'Team MKT ảo', newNet: 0, leads: 0, cost: 0, closed: 0, ...x });
  const people = [nguoi('chi', { cost: 2e6 }), nguoi('khong'), nguoi('so', { leads: 9 }), nguoi('khong-2'), nguoi('ra-don', { newNet: 5e6, leads: 20, cost: 1e6, closed: 11 })];
  const the = (until: string | null, closed = 11) => theBaoCao({ day: '2026-10-27', until, title: 't', range: 'số từ 0h tới 8h', mkt: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, leads: 29, monthLeads: 0, leadsGoal: null, cost: 3e6,
    teams: [{ name: 'Team MKT ảo', cost: 3e6, newNet: 5e6, leads: 29, closed, receivedNet: 0, leadsGoal: null }], people }, sale: { packed: 0, returned: 0, cancelled: 0 }, cskh: {}, pos: [], ship: {} } as unknown as BossData, 'mkt');
  const m = muc(the('8h'), 'nguoi')!;
  assert.deepEqual(m.dong.map((x) => [x.ten, x.so]), [['MKT ảo ra-don', '5 tr'], ['MKT ảo chi', '0'], ['MKT ảo so', '0']]);
  assert.equal(m.ghiChu, '2 người chưa có số hôm nay, không ghi ở đây');
  assert.equal(muc(the(null), 'nguoi')!.ghiChu, '2 người không có số trong ngày, không ghi ở đây');
  // Đơn New chốt trong ngày có thể nhiều hơn số new của ngày (số cũ chốt muộn): không ghi quá tổng số new.
  assert.deepEqual([o(the('8h'), 'Tỉ lệ chốt')!.phu, o(the('8h', 40), 'Tỉ lệ chốt')!.phu], ['11/29 số new đã chốt', '29/29 số new đã chốt']);
  assert.ok(the('8h').ghiChu!.includes('Tỉ lệ chốt: đơn New đã chốt ÷ số new.'));
});
