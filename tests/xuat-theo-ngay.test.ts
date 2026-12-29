// "Xuất theo ngày" (anh Vũ 29/12/2026): cộng các ngày của một người ra đúng dòng của người đó trên trang; file mở được, ngày là ô ngày thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
// @ts-expect-error Trình duyệt dùng đúng tệp này (có CFB), gói không kèm khai báo kiểu cho nó; node lấy tệp khác nên phải chỉ rõ.
import * as BanWeb from '../node_modules/xlsx/xlsx.mjs';
import { scopeApi, type Access } from '../lib/auth/access';
import { addDays } from '../lib/shared/report-time';
import { coDongYen, dungTrang, giuYenTieuDe, oNgay, rongTuDong } from '../lib/shared/trang-excel';
import { COT_MKT, trangMkt, trangSale, type ChiPhiNgay, type MktNgay, type NhanVienNgay, type SoMkt } from '../lib/shared/xuat-theo-ngay';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const DAYS = ['2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16'], KY = `start=${DAYS[0]}&end=${DAYS[3]}`;
type Dong = Record<string, number> & { posId: string; sellerId: string; assignedHidden?: boolean };
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} khác ${b}`);

async function world() {
  const { raw } = await demoWorld(DAYS, Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const h = { tongQuan: (await import('../app/api/reports/overview/route')).GET, mkt: (await import('../app/api/reports/marketing/route')).GET, phi: (await import('../app/api/marketing/analytics/route')).GET };
  const goi = (k: keyof typeof h, q: string) => h[k](new Request(`http://local/api/${k}?${q}`));
  const get = async <T>(k: keyof typeof h, q: string) => { const r = await goi(k, q); assert.equal(r.status, 200, `${k} ${q}`); return await r.json() as T; };
  return { raw, goi, get };
}

void test('Sale: cộng các ngày của từng người từng POS bằng đúng dòng cả kỳ, với từng kiểu lọc', { timeout: 240_000 }, async () => {
  const { get } = await world();
  const pos = (await get<{ current: { byEmployeePos: Dong[] } }>('tongQuan', `${KY}&team=sale`)).current.byEmployeePos[0].posId;
  for (const loc of ['', '&team=sale', '&team=cskh', `&team=sale&posIds=${pos}`, '&team=sale&orderStatus=delivered', '&team=sale&productSegment=combo']) {
    const ky = (await get<{ current: { byEmployeePos: Dong[] } }>('tongQuan', KY + loc)).current.byEmployeePos;
    const { rows } = await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}${loc}&theoNgay=1`);
    assert.ok(rows.every((r) => DAYS.includes(r.ngay)));
    if (loc === '' || loc === '&team=sale') assert.ok(new Set(rows.map((r) => r.ngay)).size > 1, 'phải có nhiều ngày');
    const cong = new Map<string, number[]>();
    for (const r of rows) { const k = `${r.posId}:${r.sellerId}`, a = cong.get(k) ?? [0, 0, 0, 0, 0]; [r.orders, r.closedOrders, r.closedNet, r.assignedOrders, r.assignedClosedOrders].forEach((v, i) => { a[i] += v; }); cong.set(k, a); }
    const trang = new Map(ky.filter((r) => r.sellerId).map((r) => [`${r.posId}:${r.sellerId}`, r]));
    assert.deepEqual([...cong.keys()].filter((k) => !trang.has(k)), [], `${loc}: người thừa trong file`);
    for (const [k, r] of trang) ['orders', 'closedOrders', 'closedNet', 'assignedOrders', 'assignedClosedOrders'].forEach((f, i) => near(cong.get(k)?.[i] ?? 0, r[f], `${loc} ${k} ${f}`));
  }
});

void test('Marketing: cộng các ngày của từng marketer bằng đúng dòng bảng xếp hạng (đơn, tiền, chi phí), mọi mốc, xem một người', { timeout: 240_000 }, async () => {
  const { raw, get } = await world();
  const cotCong = ['createdOrders', 'newConfirmed', 'newWhConfirmed', 'cskhConfirmed', 'newNet', 'newReceivedNet', 'cskhNet', 'newPacked', 'shipNet', 'newCancelled', 'newReturned', 'refundNet', 'netAfterRefund', 'shippedOrders', 'deliveredOrders', 'returnedOrders', 'cancelledOrders'];
  type Nguoi = Record<string, number> & { marketerId: string; stageMetrics: Record<string, Record<string, number>> };
  const mot = (await get<{ byMarketer: Nguoi[] }>('mkt', `${KY}&stage=confirmed`)).byMarketer.sort((a, b) => b.newNet - a.newNet)[0].marketerId;
  for (const [loc, moc] of [['&stage=confirmed&basis=created', 'confirmed'], ['&stage=confirmed&basis=confirmed', 'confirmed'], ['&stage=confirmed&basis=created', 'delivered'], ['&stage=cancelled&basis=created', ''], [`&stage=confirmed&marketerId=${mot}`, 'confirmed'], ['&stage=confirmed&team=cskh', 'confirmed']]) {
    const ky = (await get<{ byMarketer: Nguoi[] }>('mkt', KY + loc)).byMarketer.map((r) => ({ ...r, ...(moc ? r.stageMetrics[moc] : {}) }) as Nguoi);
    const { rows } = await get<{ rows: (MktNgay & Record<string, number>)[] }>('mkt', `${KY}${loc}&theoNgay=1${moc ? `&moc=${moc}` : ''}`);
    assert.ok(ky.length && rows.length);
    if (loc.includes('marketerId')) assert.ok(rows.every((r) => r.marketerId === mot));
    assert.deepEqual([...new Set(rows.map((r) => r.marketerId))].sort(), ky.map((r) => r.marketerId).sort());
    for (const p of ky) {
      const cua = rows.filter((r) => r.marketerId === p.marketerId);
      for (const f of cotCong) near(cua.reduce((s, r) => s + (r[f] ?? 0), 0), p[f] ?? 0, `${loc} ${moc} ${p.marketerId} ${f}`);
      // SĐT không cộng được: tổng các ngày không nhỏ hơn cả kỳ, và không ngày nào lớn hơn cả kỳ.
      for (const f of ['createdPhones', 'createdNewPhones']) { const v = cua.map((r) => r[f]); assert.ok(v.reduce((a, b) => a + b, 0) >= p[f] && Math.max(0, ...v) <= p[f], f); }
    }
  }
  const them = raw.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,?,?)');
  DAYS.slice(0, 2).forEach((d, i) => them.run(`xn${i}`, d, mot, 1000 * (i + 1), 'Mẫu', d, d));
  const q = `${KY}&marketerId=${mot}`, phi = await get<{ people: { id: string; cost: number }[]; chiPhiNgay: ChiPhiNgay[] }>('phi', `${q}&theoNgay=1`);
  assert.ok(phi.chiPhiNgay.length >= 2 && phi.chiPhiNgay.every((r) => r.id === mot));
  near(phi.chiPhiNgay.reduce((s, r) => s + r.chiPhi, 0), phi.people.find((x) => x.id === mot)!.cost, 'chi phí');
  assert.equal((await get<Record<string, unknown>>('phi', q)).chiPhiNgay, undefined);
});

void test('Phạm vi: leader không thấy đơn chia CSKH, theoNgay không đổi lớp ép phạm vi; kỳ quá dài bị từ chối', { timeout: 240_000 }, async () => {
  const { raw, goi, get } = await world();
  const { rows } = await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}&team=cskh&theoNgay=1`);
  assert.ok(rows.some((r) => r.assignedOrders > 0) && rows.every((r) => !r.assignedHidden), 'chủ hệ thống xem được đơn chia CSKH');
  for (const k of ['tongQuan', 'mkt'] as const) {
    const dai = await goi(k, `start=${addDays(DAYS[3], -92)}&end=${DAYS[3]}&theoNgay=1`);
    assert.equal(dai.status, 400); assert.match(((await dai.json()) as { error: string }).error, /92 ngày/);
  }
  logout();
  await loginAs(raw, 'lead', { views: ['cskh-overview', 'compare'], team: 'cskh' });
  const an = (await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}&team=cskh&theoNgay=1`)).rows;
  assert.ok(an.length && an.every((r) => r.assignedHidden && r.assignedOrders === 0 && r.assignedClosedOrders === 0));
  logout();
  // Đường gọi không đổi nên lớp ép phạm vi chung vẫn áp: tham số theoNgay đi kèm phạm vi, không lách được.
  const a = { userId: 'u1', role: 'lead', team: 'sale', views: ['compare'], posIds: [] } as unknown as Access;
  const co = scopeApi(a, 'GET', new URL('http://l/api/reports/overview?team=cskh&theoNgay=1')), khong = scopeApi(a, 'GET', new URL('http://l/api/reports/overview?team=cskh'));
  assert.deepEqual(JSON.parse(JSON.stringify(co).replaceAll('&theoNgay=1', '')), JSON.parse(JSON.stringify(khong)));
});

void test('Dựng file: ngày là ô ngày, tỉ lệ một chữ số lẻ, tiền có phân cách, tiêu đề giữ yên, cột đủ rộng', () => {
  const nv = (ngay: string, orders: number, closedOrders: number, an = false): NhanVienNgay => ({ ngay, posId: 'p', sellerId: 'a', name: 'NV mẫu A', orders, closedOrders, closedNet: closedOrders * 1500000, assignedOrders: an ? 0 : orders, assignedClosedOrders: 0, assignedHidden: an });
  const chung = { start: '2026-10-13', end: '2026-10-14', loc: 'POS: tất cả', luc: new Date('2026-10-17T03:00:00Z') };
  const sale = trangSale({ ...chung, rows: [nv('2026-10-14', 3, 1), nv('2026-10-13', 5, 2, true), { ...nv('2026-10-13', 9, 9), sellerId: 'ngoai' }], giu: [{ sellerId: 'a', posId: 'p' }], tachPos: false, rateBase: 'created', tenPos: () => 'POS mẫu' });
  assert.match(sale[0].dau[0], /13\/10\/2026 đến 14\/10\/2026 · xuất lúc .*10:00/);
  assert.match(sale[0].dau[2], /đơn chốt ÷ đơn lên/);
  assert.deepEqual(sale[0].rows.slice(1).map((r) => [r[0], r[3], r[4], r[5]]), [[oNgay('2026-10-13'), '', 5, 2], [oNgay('2026-10-14'), 3, 3, 1]]);
  assert.equal(sale[1].rows[1][6], 3 / 8 * 100, 'tỉ lệ cả kỳ tính lại từ tổng');

  const so = { createdOrders: 3, createdPhones: 3, createdNewPhones: 3, newConfirmed: 2, cskhConfirmed: 1, newNet: 2500000, cskhNet: 0, newPacked: 1, shipNet: 0, newCancelled: 0, newReturned: 0, refundNet: 0, netAfterRefund: 0, revenuePerPhone: 1, averageOrder: 1, shippedOrders: 1, deliveredOrders: 0, deliveryRate: 0, returnedOrders: 0, cancelledOrders: 0 } satisfies SoMkt;
  const p = { ...so, marketerId: 'm|1', marketerName: 'MKT mẫu', marketingTeamName: 'Team mẫu' };
  const mkt = trangMkt({ ...chung, rows: [{ ...so, ngay: '2026-10-13', marketerId: 'm|1' }, { ...so, ngay: '2026-10-13', marketerId: 'khac' }], people: [p], chiPhi: [{ id: 'm|1', ngay: '2026-10-14', chiPhi: 700 }, { id: 'khac', ngay: '2026-10-14', chiPhi: 9 }], theoXacNhan: false, mocXep: 'mốc' });
  assert.equal(mkt[0].rows.length, 3, 'ngày chỉ có chi phí vẫn có dòng');
  assert.ok(mkt.slice(0, 2).every((t) => t.rows.every((r) => r.length === t.rows[0].length)) && mkt[1].rows[0].length === 6 + COT_MKT.length);
  assert.equal(mkt[1].rows[1][5], 700);
  assert.ok(!trangMkt({ ...chung, rows: [], people: [p], chiPhi: null, theoXacNhan: false, mocXep: '' })[0].rows[0].includes('Chi phí QC'));

  const wb = XLSX.utils.book_new();
  for (const t of [...mkt, ...sale.slice(1, 2)]) XLSX.utils.book_append_sheet(wb, dungTrang(XLSX.utils, t), t.ten === 'Tổng từng người' && wb.SheetNames.includes(t.ten) ? 'Sale' : t.ten);
  assert.ok(coDongYen(wb));
  const cfb = (BanWeb as unknown as { CFB: Parameters<typeof giuYenTieuDe>[0] }).CFB;
  const file = giuYenTieuDe(cfb, (c) => XLSX.utils.encode_cell(c), wb, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const lai = XLSX.read(file, { type: 'array', cellNF: true, cellStyles: true, cellDates: false }), ws = lai.Sheets['Theo ngày'];
  assert.equal(ws.A5.v, 46308); assert.equal(ws.A5.w, '13/10/2026');
  const dau = mkt[0].rows[0] as string[], o = (ten: string) => ws[XLSX.utils.encode_cell({ r: 4, c: dau.indexOf(ten) })];
  assert.deepEqual([o('DT chốt').v, o('DT chốt').w], [2500000, '2,500,000']);
  assert.deepEqual([o('TL chốt New %').v, o('TL chốt New %').w], [66.7, '66.7']);
  dau.forEach((h, i) => assert.ok((ws['!cols']?.[i]?.wch ?? 0) >= h.length + 2, `cột ${h} hẹp`));
  const xml = new TextDecoder().decode(new Uint8Array(cfb.find(cfb.read(file, { type: 'array' }), '/xl/worksheets/sheet1.xml')!.content));
  assert.match(xml, /<pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"\/>/);
  const cu = XLSX.utils.aoa_to_sheet([['Tiêu đề khá dài đây'], [1]]); rongTuDong(XLSX.utils, cu);
  assert.ok((cu['!cols']?.[0]?.wch ?? 0) >= 21);
});
