// Thẻ theo giờ phải đủ số của thẻ tự chọn cùng bot (24/12/2026): anh Vũ chọn "chỉ thẻ theo giờ", gói xem cả công ty không gửi thẻ tự chọn nữa, nên ai có số
// ở thẻ tự chọn thì phải có ở thẻ theo giờ, đúng cùng số; người bằng 0 thì thẻ ghi rõ còn bao nhiêu người. Số ảo của thế giới demo; không gọi mạng ngoài.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { docBaoCao } from '../chat/lib/the-bao-cao';
import type { BaoCao, BaoCaoDong } from '../lib/chat/the-bao-cao';
import { coach, coachMkt, money, num, warningList, type BossData, type MktPersonRow, type PersonRow, type TeamRow } from '../lib/zalo/boss-report';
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
/** Câu chú thích: n người bằng 0 không có dòng. */
const vangCau = (n: number, d: BossData, gi: string) => (n ? `${n} người có đơn từ ${d.day.endsWith('-01') ? 'hôm trước' : 'đầu tháng'} nhưng ${d.until ? `trong ngày tới ${d.until} chưa có` : 'cả ngày không có'} ${gi}, không nằm trong bảng` : '');
/** Ai có số ở ô người × POS thì có đúng một dòng ở thẻ theo giờ, cùng số; ai bằng 0 thì nằm trong số người ghi ở chú thích. CSKH không xét số chia
 *  (bảng không có cột đó); CSKH chỉ chốt đơn cũ vẫn có dòng. */
function duNguoi(d: BossData, dept: 'sale' | 'cskh', khi: string) {
  const cu = new Set(d[dept].people.filter((p) => p.old?.orders).map((p) => p.id)), all = theoNguoi(d, dept);
  for (const { id } of d[dept].people) if (id && !all.has(id)) all.set(id, { net: 0, orders: 0, base: 0 });
  const co = [...all].filter(([id, x]) => x.net || x.orders || (dept === 'sale' && x.base) || cu.has(id)), m = muc(theBaoCao(d, dept), 'nguoi');
  assert.ok(m && co.length && co.length <= 30, `${khi} ${dept}: có bảng người`);
  assert.equal(m.dong.length, co.length, `${khi} ${dept}: đủ người có số`);
  for (const [id, x] of co) {
    const r = dongCua(m.dong, id);
    assert.ok(r, `${khi} ${dept}: thiếu một người có số`);
    assert.equal(r.so, money(x.net)); assert.ok(r.phu!.includes(`${num(x.orders)} đơn`));
    if (dept === 'sale') assert.ok(r.phu!.includes(`${num(x.base)} số chia`));
  }
  const vang = all.size - co.length;
  assert.equal(m.ghiChu ?? '', vangCau(vang, d, dept === 'sale' ? 'đơn chốt hay số chia' : 'đơn chốt'), `${khi} ${dept}: ghi rõ số người bằng 0`);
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
    // Đọc tên lỗi thì báo cáo vẫn ra đủ số, tên là mã ngắn.
    const loi = new Proxy(db, { get: (t, k) => (k === 'prepare' ? (sql: string) => { if (sql.startsWith('SELECT user_id AS id, MAX(name) AS name')) return { bind: () => ({ all: () => Promise.reject(new Error('khoá')) }) }; return t.prepare(sql); } : Reflect.get(t, k).bind?.(t) ?? Reflect.get(t, k)) }) as D1Database;
    const dLoi = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), loi);
    assert.deepEqual(dLoi.sale.people.filter((x) => x.id === id).map((x) => [x.name, x.base]), [[id.slice(0, 8), 25]]);
    assert.equal(dLoi.sale.kpi.todayNet, d.sale.kpi.todayNet);
    // Không còn ai kiểu này thì câu đọc tên không chạy và số không đổi.
    raw.prepare("DELETE FROM raw_pos_orders WHERE id LIKE 'moi-%'").run();
    const sau = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    assert.ok(!sau.sale.people.some((x) => x.id === id));
  } finally { raw.close(); }
});

void test('CSKH chưa có đơn chốt nào từ ngày 1: chỉ chốt đơn tạo từ tháng trước thì vẫn có tên, chỉ được chia số thì vào đúng CSKH và không có dòng toàn 0', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], vn('2026-10-16T17:30'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const cs = raw.prepare("SELECT user_id AS id, MAX(name) AS name FROM pos_users WHERE name LIKE '%CSKH%' AND user_id IN (SELECT seller_id FROM raw_pos_orders) GROUP BY user_id ORDER BY user_id LIMIT 2").all() as { id: string; name: string }[];
    const mau = raw.prepare('SELECT * FROM raw_pos_orders WHERE seller_id=? LIMIT 1').get(cs[0].id) as Record<string, unknown>;
    for (const c of cs) raw.prepare('DELETE FROM raw_pos_orders WHERE seller_id=?').run(c.id);
    const them = (k: string, x: Record<string, unknown>) => {
      const r = { ...mau, id: k, ...('order_id' in mau ? { order_id: k } : {}), ...('system_id' in mau ? { system_id: 980000 + Number(k.slice(3)) } : {}), ...x };
      raw.prepare(`INSERT INTO raw_pos_orders(${Object.keys(r).map((c) => `"${c}"`).join(',')}) VALUES(${Object.keys(r).map(() => '?').join(',')})`).run(...(Object.values(r) as never[]));
    };
    // Người thứ nhất: chỉ chốt 1 đơn tạo từ tháng trước. Người thứ hai: 22 đơn lên sáng nay, chưa đơn nào chốt.
    them('cu-1', { seller_id: cs[0].id, status_code: 1, created_at: '2026-09-28T03:00:00', first_closed_at: '2026-10-16T03:00:00', first_confirmed_at: '2026-10-16T03:00:00' });
    for (let i = 0; i < 22; i++) them(`cs-${100 + i}`, { seller_id: cs[1].id, status_code: 0, created_at: `2026-10-16T01:${10 + i}:00`, first_closed_at: null, first_confirmed_at: null });
    const d = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    const p = (id: string) => d.cskh.people.filter((x) => x.id === id);
    assert.deepEqual(p(cs[0].id).map((x) => [x.name, x.net, x.orders, x.base, x.old?.orders]), [[cs[0].name, 0, 0, 0, 1]]);
    assert.deepEqual(p(cs[1].id).map((x) => [x.name, x.net, x.orders, x.base, x.old]), [[cs[1].name, 0, 0, 22, undefined]]);
    assert.ok(!d.sale.people.some((x) => cs.some((c) => c.id === x.id)), 'không lẫn sang Sale');
    assert.equal(d.cskh.people.reduce((a, x) => a + (x.old?.orders ?? 0), 0), d.cskh.old!.orders, 'cộng đơn cũ từng người ra đúng ô "Chốt đơn cũ"');
    const m = muc(theBaoCao(d, 'cskh'), 'nguoi')!;
    assert.equal(dongCua(m.dong, cs[0].id)?.ten, cs[0].name);
    assert.equal(dongCua(m.dong, cs[1].id), undefined);
    duNguoi(d, 'cskh', '17h');
  } finally { raw.close(); }
});

void test('team có KPI mà chưa có số vẫn ghi dòng; "Ngoài team" bằng 0 thì không; CSKH chỉ chốt đơn cũ vẫn có tên', () => {
  const team = (name: string, x: Partial<TeamRow> = {}): TeamRow => ({ name, net: 0, orders: 0, base: 0, closed: 0, monthNet: 0, goal: null, ...x });
  const bp = { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0 };
  const nguoi = (id: string, x: Partial<PersonRow> = {}): PersonRow => ({ id, name: `NV ảo ${id}`, team: 'Team ảo 1', net: 0, orders: 0, base: 0, closed: 0, ...x });
  const d = { day: '2026-10-27', until: '8h', title: 't', range: 'số từ 0h tới 8h', company: { net: 0, orders: 0, yesterday: 0 }, pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0,
    sale: { ...bp, packed: 0, returned: 0, cancelled: 0, people: [nguoi('a', { net: 2e6, orders: 1, base: 4, closed: 1 }), nguoi('b'), nguoi('c')],
      teams: [team('Team ảo 1', { net: 2e6, orders: 1, base: 4, closed: 1, monthNet: 50e6, goal: 100e6 }), team('Team ảo 2', { monthNet: 70e6, goal: 100e6 }), team('Team ảo 3', { monthNet: 5e6 }), team('Ngoài team', { monthNet: 6e6, goal: 100e6 })] },
    cskh: { ...bp, orders: 1, prevOrders: 0, teams: [], old: { orders: 2, net: 3e6 }, people: [nguoi('d', { net: 1e6, orders: 1 }), nguoi('e', { old: { orders: 2, net: 3e6 } }), nguoi('f'), nguoi('g', { base: 7 })] },
    mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 108, monthLeads: 0, leadsGoal: null, cost: 5e6, teams: [{ name: 'Team MKT ảo', cost: 5e6, newNet: 0, leads: 108, closed: 26, receivedNet: 0, leadsGoal: null }], people: [] } } as unknown as BossData;
  const sale = theBaoCao(d, 'sale'), cskh = theBaoCao(d, 'cskh'), mkt = theBaoCao(d, 'mkt');
  assert.deepEqual(muc(sale, 'team')!.dong.map((x) => [x.ten, x.so, x.c!.at(-1)!.t]), [['Team ảo 1', '2 tr', '50%'], ['Team ảo 2', '0', '70%']]);
  assert.equal(muc(sale, 'nguoi')!.ghiChu, '2 người có đơn từ đầu tháng nhưng trong ngày tới 8h chưa có đơn chốt hay số chia, không nằm trong bảng');
  assert.deepEqual(muc(cskh, 'nguoi')!.dong.map((x) => [x.ten, x.so, x.c!.at(-1)!.t]), [['NV ảo d', '1 tr', '–'], ['NV ảo e', '0', '+3 tr']]);
  assert.equal(muc(cskh, 'nguoi')!.ghiChu, '2 người có đơn từ đầu tháng nhưng trong ngày tới 8h chưa có đơn chốt, không nằm trong bảng', 'người chỉ được chia số không có dòng vì bảng CSKH không có cột đó');
  assert.equal(muc(theBaoCao({ ...d, day: '2026-10-01' }, 'sale'), 'nguoi')!.ghiChu, '2 người có đơn từ hôm trước nhưng trong ngày tới 8h chưa có đơn chốt hay số chia, không nằm trong bảng');
  assert.equal(muc(theBaoCao({ ...d, until: null }, 'sale'), 'nguoi')!.ghiChu, '2 người có đơn từ đầu tháng nhưng cả ngày không có đơn chốt hay số chia, không nằm trong bảng');
  // Marketing: số đơn New đã chốt có ở ô Tỉ lệ chốt; có chi phí mà chưa ra DT New thì không ghi "chưa có chi phí".
  assert.equal(o(mkt, 'Tỉ lệ chốt')!.phu, '26 đơn New ÷ 108 số new');
  assert.equal(o(mkt, 'Chi phí QC')!.phu, 'chưa ra DT New');
  const voi = (cost: number, todayNet: number) => o(theBaoCao({ ...d, mkt: { ...d.mkt, cost, kpi: { ...d.mkt.kpi, todayNet } } }, 'mkt'), 'Chi phí QC')!.phu;
  assert.deepEqual([voi(0, 0), voi(0, 9e6), voi(5e6, 10e6)], ['chưa có chi phí', 'chưa có chi phí', '50% DT New']);
});

void test('Marketing: marketer chỉ có chi phí hoặc chỉ có số new vẫn có dòng, người bằng 0 không có dòng, ô Tỉ lệ chốt ghi đủ số đơn New', () => {
  const nguoi = (id: string, x: { newNet?: number; leads?: number; cost?: number; closed?: number } = {}) => ({ id, name: `MKT ảo ${id}`, team: 'Team MKT ảo', newNet: 0, leads: 0, cost: 0, closed: 0, ...x });
  const people = [nguoi('chi', { cost: 2e6 }), nguoi('khong'), nguoi('so', { leads: 9 }), nguoi('khong-2'), nguoi('ra-don', { newNet: 5e6, leads: 20, cost: 1e6, closed: 11 })];
  const the = (until: string | null, closed = 11) => theBaoCao({ day: '2026-10-27', until, title: 't', range: 'số từ 0h tới 8h', mkt: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, leads: 29, monthLeads: 0, leadsGoal: null, cost: 3e6,
    teams: [{ name: 'Team MKT ảo', cost: 3e6, newNet: 5e6, leads: 29, closed, receivedNet: 0, leadsGoal: null }], people }, sale: { packed: 0, returned: 0, cancelled: 0 }, cskh: {}, pos: [], ship: {} } as unknown as BossData, 'mkt');
  const m = muc(the('8h'), 'nguoi')!;
  assert.deepEqual(m.dong.map((x) => [x.ten, x.so]), [['MKT ảo ra-don', '5 tr'], ['MKT ảo chi', '0'], ['MKT ảo so', '0']]);
  assert.equal(m.ghiChu, undefined, 'danh sách marketer chỉ có người có đơn hoặc chi phí trong ngày, đếm người vắng sẽ sai người');
  assert.equal(muc(the(null), 'nguoi')!.ghiChu, undefined);
  // Đơn New có thể nhiều hơn số new (một số lên nhiều đơn): ghi đúng số đơn, tỉ lệ vẫn không quá 100%.
  assert.deepEqual([o(the('8h'), 'Tỉ lệ chốt')!, o(the('8h', 40), 'Tỉ lệ chốt')!].map((x) => [x.so, x.phu]), [['37,9%', '11 đơn New ÷ 29 số new'], ['100,0%', '40 đơn New ÷ 29 số new']]);
  assert.ok(the('8h').ghiChu!.includes('Tỉ lệ chốt: đơn New đã chốt ÷ số new.'));
});

void test('tên tài khoản có số điện thoại thì che, thẻ vẫn được máy chủ nhắn tin nhận', () => {
  const ten = 'NV ảo 0900000000 SALE', d = { day: '2026-10-27', until: '8h', title: 't', range: 'số từ 0h tới 8h', company: { net: 0, orders: 0, yesterday: 0 }, pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0,
    sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 25, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [{ id: 'a', name: ten, team: 'Ngoài team', net: 0, orders: 0, base: 25, closed: 0 }] },
    cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, people: [], teams: [] }, mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, cost: 0, teams: [], people: [] } } as unknown as BossData;
  const rieng = theGoi({ ...d, sale: { ...d.sale, cells: [{ id: 'a', name: ten, teamId: '', team: 'Ngoài team', pos: 'p', net: 0, orders: 0, month: 0, prev: 0, base: 25, closed: 0 }] } }, CA, MA);
  for (const [n, b] of [['giờ sale', theBaoCao(d, 'sale')], ['giờ tổng', theBaoCao(d, 'tong')], ['tự chọn sale', rieng.find((x) => x.loai === 'sale')!]] as const) {
    assert.ok(!JSON.stringify(b).includes('0900000000') && JSON.stringify(b).includes('số đã ẩn'), n);
    assert.ok(docBaoCao(b), `${n}: thẻ hợp lệ`);
  }
});

void test('"Cần kèm": cùng tỉ lệ chốt thì ai được chia nhiều số hơn đứng trước', () => {
  const p = (id: string, base: number, closed: number) => ({ id, name: id, team: 'T', net: 0, orders: 0, base, closed }) as PersonRow;
  assert.deepEqual(coach([p('a', 24, 0), p('b', 40, 0), p('c', 100, 1), p('d', 19, 0), p('e', 50, 25)]).map((x) => x.id), ['b', 'a', 'c']);
  const m = (id: string, leads: number, closed: number) => ({ id, name: id, team: 'T', leads, closed, cost: 0, newNet: 0 }) as unknown as MktPersonRow;
  assert.deepEqual(coachMkt([m('a', 24, 0), m('b', 40, 0), m('c', 100, 1)]).map((x) => x.id), ['b', 'a', 'c']);
});

void test('người đã nghỉ hoặc trong danh sách "Không báo cáo" không bị nêu tên ở "Cần kèm", "Cần chú ý", nhưng vẫn có dòng để cộng ra ô tổng', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], vn('2026-10-16T17:30'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const ds = raw.prepare("SELECT user_id AS id, MAX(name) AS name FROM pos_users WHERE name LIKE '%SALE%' AND user_id IN (SELECT seller_id FROM raw_pos_orders) GROUP BY user_id ORDER BY user_id LIMIT 3").all() as { id: string; name: string }[];
    const mau = raw.prepare('SELECT * FROM raw_pos_orders WHERE seller_id=? LIMIT 1').get(ds[0].id) as Record<string, unknown>;
    let k = 0;
    for (const x of ds) {
      raw.prepare('DELETE FROM raw_pos_orders WHERE seller_id=?').run(x.id);
      for (let i = 0; i < 25; i++) {
        const id = `an-${++k}`, r = { ...mau, id, ...('order_id' in mau ? { order_id: id } : {}), ...('system_id' in mau ? { system_id: 990000 + k } : {}), seller_id: x.id, status_code: 0, created_at: `2026-10-16T01:${10 + i}:00`, first_closed_at: null, first_confirmed_at: null };
        raw.prepare(`INSERT INTO raw_pos_orders(${Object.keys(r).map((c) => `"${c}"`).join(',')}) VALUES(${Object.keys(r).map(() => '?').join(',')})`).run(...(Object.values(r) as never[]));
      }
    }
    const [khoa, nghi, thuong] = ds;
    // Người 1: mọi tài khoản đã khoá. Người 2: nằm trong danh sách "Không báo cáo" qua web nhân sự. Người 3: bình thường.
    raw.prepare('UPDATE pos_users SET is_active=0 WHERE user_id=?').run(khoa.id);
    const { addKhongBaoCao, hiddenReportIds } = await import('../lib/zalo/khong-bao-cao');
    const cot = (raw.prepare('PRAGMA table_info(hr_employees)').all() as { name: string; type: string; notnull: number; dflt_value: unknown }[]);
    const nv = Object.fromEntries(cot.filter((c) => c.notnull && c.dflt_value == null).map((c) => [c.name, /INT|REAL/i.test(c.type) ? 0 : 'x'])) as Record<string, unknown>;
    Object.assign(nv, { id: 'nv-ao', code: 'NVAO1', full_name: 'NV ảo', status: 'dang_lam', main_user_id: nghi.id });
    raw.prepare(`INSERT INTO hr_employees(${Object.keys(nv).join(',')}) VALUES(${Object.keys(nv).map(() => '?').join(',')})`).run(...(Object.values(nv) as never[]));
    await addKhongBaoCao(db, 'nvao1');
    const an = await hiddenReportIds(db);
    assert.deepEqual([an.has(khoa.id), an.has(nghi.id), an.has(thuong.id)], [true, true, false]);

    const d = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    assert.deepEqual(ds.map((x) => d.sale.people.find((p) => p.id === x.id)!).map((p) => [p.base, p.an]), [[25, true], [25, true], [25, undefined]]);
    assert.equal(d.sale.people.reduce((a, x) => a + x.base, 0), d.sale.base, 'cộng số chia vẫn ra ô tổng');
    const sale = theBaoCao(d, 'sale'), tong = theBaoCao(d, 'tong'), rieng = theGoi(d, CA, MA).find((x) => x.loai === 'sale')!;
    const chuY = [sale, tong, rieng].map((b) => JSON.stringify(b.muc.filter((m) => m.kieu === 'chu-y')));
    for (const x of [khoa, nghi]) for (const c of chuY) assert.ok(!c.includes(x.name) && !c.includes(x.id), `${x.name} không bị nêu tên`);
    for (const c of chuY) assert.ok(c.includes(thuong.id), 'người bình thường chốt 0% vẫn được nêu');
    for (const x of ds) assert.ok(dongCua(muc(sale, 'nguoi')!.dong, x.id), `${x.name} vẫn có dòng`);
    // Đọc danh sách lỗi thì báo cáo vẫn ra, như chưa có danh sách.
    const { REMOVED_STAFF_SQL } = await import('../lib/teams/team');
    let doc = 0;
    const loi = { batch: (x: D1PreparedStatement[]) => db.batch(x), prepare: (sql: string) => { if (sql === REMOVED_STAFF_SQL) { doc++; throw new Error('khoá'); } return db.prepare(sql); } } as unknown as D1Database;
    const dLoi = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), loi);
    assert.equal(doc, 1, 'có đọc danh sách');
    assert.deepEqual([dLoi.sale.base, dLoi.sale.people.some((p) => p.an)], [d.sale.base, false]);
    // Chốt tốt khi tính chung nên không ai sắp bị nêu tên: vẫn phải biết ai ẩn, vì gói riêng của một POS tính tỉ lệ theo POS đó.
    raw.prepare('UPDATE raw_pos_orders SET first_closed_at=created_at, status_code=3 WHERE seller_id IN (?,?,?)').run(khoa.id, nghi.id, thuong.id);
    const dTot = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00'), db);
    assert.deepEqual(ds.map((x) => dTot.sale.people.find((p) => p.id === x.id)!).map((p) => [p.base, p.closed, p.an]), [[25, 25, true], [25, 25, true], [25, 25, undefined]]);
  } finally { raw.close(); }
});

void test('"Cần chú ý" quá 8 dòng thì bớt dòng theo người, giữ dòng của POS, hoàn, hủy và việc quá hạn', () => {
  const pos = (name: string) => ({ name, net: 0, prevNet: 0, orders: 0, base: 30, closed: 5, prevBase: 0, prevClosed: 0 });
  const p = (id: string) => ({ id, name: `NV ảo ${id}`, team: 'T', net: 0, orders: 0, base: 25, closed: 0 }) as PersonRow;
  const d = { day: '2026-10-27', until: '8h', title: 't', range: 'r', overdueTasks: 2, pos: [{ name: 'POS E', net: 5e6, orders: 1, yesterday: 9e6 }, { name: 'POS F', net: 1e6, orders: 1, yesterday: 9e6 }],
    sale: { base: 0, closed: 0, packed: 100, returned: 20, cancelled: 10, byPos: [pos('POS A'), pos('POS B')], people: [p('a'), p('b'), p('c')], teams: [] }, mkt: { teams: [] } } as unknown as BossData;
  const loai = (x: BossData) => warningList(x).map((w) => (w.id ? `người ${w.id}` : w.ten));
  assert.deepEqual(loai(d), ['Sale · POS A', 'Sale · POS B', 'người a', 'Sale · tỉ lệ hoàn', 'Sale · tỉ lệ hủy', 'POS E · doanh thu', 'POS F · doanh thu', 'Giao việc']);
  assert.deepEqual(loai({ ...d, overdueTasks: 0, pos: [] }), ['Sale · POS A', 'Sale · POS B', 'người a', 'người b', 'người c', 'Sale · tỉ lệ hoàn', 'Sale · tỉ lệ hủy']);
});
