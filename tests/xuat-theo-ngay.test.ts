// "Xuất theo ngày" (anh Vũ 29/12/2026): cộng các ngày của một người ra đúng dòng của người đó trên trang; file mở được, ngày là ô ngày thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
// @ts-expect-error Trình duyệt dùng đúng tệp này (có CFB), gói không kèm khai báo kiểu cho nó; node lấy tệp khác nên phải chỉ rõ.
import * as BanWeb from '../node_modules/xlsx/xlsx.mjs';
import { scopeApi, type Access } from '../lib/auth/access';
import { addDays } from '../lib/shared/report-time';
import { docTrang, dungFile, oNgay, soDong, xepTrang, type Cfb, type Trang } from '../lib/shared/trang-excel';
import { cotMkt, trangCskh, trangMkt, trangMktKy, trangSale, type ChiPhiNgay, type MktNgay, type NhanVienNgay, type SoMkt } from '../lib/shared/xuat-theo-ngay';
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
  for (const loc of ['', '&team=sale', '&team=cskh', `&team=sale&posIds=${pos}`, '&team=sale&status=delivered', '&team=sale&productSegment=skgk']) {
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
  assert.equal(sale[0].dau[0], 'Sale theo ngày');
  assert.match(sale[0].dau[1], /^Kỳ 13\/10\/2026 đến 14\/10\/2026 · POS: tất cả · Xuất lúc 10:00/);
  assert.match(sale[0].dau[2], /đơn chốt ÷ đơn lên/);
  assert.deepEqual(sale[0].rows.slice(1).map((r) => [r[0], r[3], r[4], r[5]]), [[oNgay('2026-10-13'), '', 5, 2], [oNgay('2026-10-14'), 3, 3, 1], ['Tổng', '', 8, 3]]);
  assert.equal(sale[1].rows[1][7], 3 / 8 * 100, 'tỉ lệ cả kỳ tính lại từ tổng');

  const so = { createdOrders: 3, createdPhones: 3, createdNewPhones: 3, newConfirmed: 2, cskhConfirmed: 1, newNet: 2500000, cskhNet: 0, newPacked: 1, shipNet: 0, newCancelled: 0, newReturned: 0, refundNet: 0, netAfterRefund: 0, revenuePerPhone: 1, averageOrder: 1, shippedOrders: 1, deliveredOrders: 0, deliveryRate: 0, returnedOrders: 0, cancelledOrders: 0 } satisfies SoMkt;
  const p = { ...so, marketerId: 'm|1', marketerName: 'MKT mẫu', marketingTeamName: 'Team mẫu' }, tong = { tong: so, ngoaiPos: null };
  const mkt = trangMkt({ ...chung, ...tong, rows: [{ ...so, ngay: '2026-10-13', marketerId: 'm|1' }, { ...so, ngay: '2026-10-13', marketerId: 'khac' }], people: [p], chiPhi: [{ id: 'm|1', ngay: '2026-10-14', chiPhi: 700 }, { id: 'khac', ngay: '2026-10-14', chiPhi: 9 }], theoXacNhan: false, mocXep: 'mốc' });
  assert.equal(mkt[0].rows.length, 4, 'ngày chỉ có chi phí vẫn có dòng, thêm dòng tổng');
  assert.ok(mkt.slice(0, 2).every((t) => t.rows.every((r) => r.length === t.rows[0].length)) && mkt[1].rows[0].length === 2 + cotMkt(true).length);
  const phi = mkt[0].rows[0].indexOf('Chi phí QC');
  assert.deepEqual([mkt[1].rows[1][phi - 1], mkt[0].rows[3][phi], mkt[0].rows[3][3]], [700, 700, 3], 'chi phí và dòng tổng chỉ của người đang xem');
  assert.ok(!trangMkt({ ...chung, ...tong, rows: [], people: [p], chiPhi: null, theoXacNhan: false, mocXep: '' })[0].rows[0].includes('Chi phí QC'));

  const { lai, xml } = mo(mkt), ws = lai.Sheets['Theo ngày'], hang = 5; // 3 dòng đầu + 1 dòng cách + tiêu đề
  assert.equal(ws.A6.v, 46308); assert.equal(ws.A6.w, '13/10/2026');
  const dau = mkt[0].rows[0] as string[], o = (ten: string, r = hang) => ws[XLSX.utils.encode_cell({ r, c: dau.indexOf(ten) })];
  assert.deepEqual([o('DT chốt').v, o('DT chốt').w], [2500000, '2,500,000']);
  assert.deepEqual([o('TL chốt New %').v, o('TL chốt New %').w], [0.6667, '66.7%']);
  assert.equal(o('TL chốt New %', 4).v, 'TL chốt New', 'ô đã có dấu % thì tiêu đề không lặp');
  assert.match(xml(1), /<pane xSplit="2" ySplit="5" topLeftCell="C6" activePane="bottomRight" state="frozen"\/>/);
  assert.match(xml(1), /<autoFilter ref="A5:[A-Z]+7"\/>.*<mergeCell ref="A1:.*orientation="landscape" fitToWidth="1" fitToHeight="0"/);
});

/** Đóng file đúng đường của trình duyệt rồi mở lại. */
function mo(trangs: Trang[]) {
  const cfb = (BanWeb as unknown as { CFB: Cfb }).CFB, file = dungFile(XLSX, cfb, trangs), zip = cfb.read(file, { type: 'array' });
  return { lai: XLSX.read(file, { type: 'array', cellNF: true, cellStyles: true, cellDates: false }), xml: (i: number) => new TextDecoder().decode(new Uint8Array(cfb.find(zip, `/xl/worksheets/sheet${i}.xml`)!.content)) };
}

void test('Marketing: xem một người thì file không còn bảng team và số người khác; xem cả bộ phận thì có dòng tổng', { timeout: 240_000 }, async () => {
  const { get } = await world();
  type Ky = { byMarketer: (SoMkt & { marketerId: string; marketerName: string; marketingTeamName: string })[]; byTeam: (SoMkt & { marketingTeamName: string; marketerCount: number })[]; byProduct: { productName: string; orders: number; phones: number; quantity: number; lineTotal: number }[]; summary: SoMkt & { orders: number; phones: number; net: number } };
  const ca = await get<Ky>('mkt', `${KY}&stage=confirmed`), [a, b] = [...ca.byMarketer].sort((x, y) => y.newNet - x.newNet), mot = await get<Ky>('mkt', `${KY}&stage=confirmed&marketerId=${a.marketerId}`);
  const dung = (k: Ky, motNguoi: boolean) => trangMktKy({ people: k.byMarketer, teams: k.byTeam, motNguoi, tong: { ...k.summary, newConfirmed: 0, cskhConfirmed: 0, newPacked: 0, shipNet: 0, newCancelled: 0, newReturned: 0 } as SoMkt, ngoaiPos: null, start: DAYS[0], end: DAYS[3], loc: 'x',
    sp: k.byProduct.map((r) => ({ ten: r.productName, don: r.orders, sdt: r.phones, sl: r.quantity, tien: r.lineTotal })), spTong: { don: k.summary.orders, sdt: k.summary.phones, tien: k.summary.net } });
  const t1 = dung(mot, true), t2 = dung(ca, false);
  assert.deepEqual(t1.map((t) => t.ten), ['Hiệu suất marketer', 'Sản phẩm']); assert.deepEqual(t2.map((t) => t.ten), ['Hiệu suất marketer', 'Hiệu suất team MKT', 'Sản phẩm']);
  assert.deepEqual(t1[0].rows.slice(1).map((r) => r[0]), [a.marketerName]);
  assert.ok(!JSON.stringify(t1).includes(b.marketerName));
  assert.ok(mot.summary.orders > 0 && mot.summary.orders < ca.summary.orders);
  const sl = (t: Trang[]) => Number(t.at(-1)!.rows.at(-2)![3]);
  assert.ok(sl(t1) > 0 && sl(t1) < sl(t2), 'sản phẩm chỉ tính đơn của người đó');
  assert.equal(t2[0].rows.at(-1)![0], 'Tổng đơn duy nhất');
});

void test('Khuôn chung: file dựng kiểu cũ có dòng đầu, dòng tổng, ngày thật, tỉ lệ %; chữ và số giữ nguyên', () => {
  const luc = new Date('2026-10-17T03:00:00Z'), o = { ten: 'Cuộc gọi', loc: 'POS: tất cả', ky: 'Kỳ 2026-10-01 → 2026-10-16', luc };
  const cu = docTrang('Theo nhân viên', [['Nhân viên', 'SĐT', 'Ngày', '% nghe máy', 'Cuộc/ngày', 'Ghi chú', 'Lúc'], ['A <b>&"', '0900000000', '2026-10-13', 45.27, 3.4, 'chữ '.repeat(40), '10:30 13/10/2026'], ['Tổng 1 người', '', '', '', 12500, '', '']], o);
  assert.deepEqual(cu.dau.slice(0, 2), ['Cuộc gọi · Theo nhân viên', 'Kỳ 01/10/2026 đến 16/10/2026 · POS: tất cả · Xuất lúc 10:00 17/10/2026']);
  const coDau = docTrang('Báo cáo', [['Sản phẩm · 13/10/2026'], [], ['Sản phẩm', 'Tiền'], ['Thuốc 50%', 1200]], { ...o, motTrang: true });
  assert.equal(coDau.dau[0], 'Sản phẩm'); assert.match(coDau.dau[1], /^13\/10\/2026 · POS: tất cả · Xuất lúc/); assert.deepEqual(coDau.rows, [['Sản phẩm', 'Tiền'], ['Thuốc 50%', 1200]]);
  const thang = docTrang('Tổng kết', [['Báo cáo cuối tháng', '2026-12'], ['POS', 'A, B'], ['Đồng bộ lúc', '—'], ['Marketer', ''], [], ['Chỉ số', 'Tháng này']], { ...o, ky: 'Tháng 12/2026' });
  assert.deepEqual(thang.dau, ['Báo cáo cuối tháng · Tổng kết', 'Tháng 12/2026 · POS: tất cả · Xuất lúc 10:00 17/10/2026']);
  const { lai } = mo([cu, { ...coDau, ten: 'Số liệu' }, docTrang('Cách tính', [['Kỳ', 'x']], o)]);
  assert.deepEqual(lai.SheetNames, ['Theo nhân viên', 'Số liệu', 'Cách tính']);
  const ws = lai.Sheets['Theo nhân viên'];
  assert.deepEqual([ws.A5.v, ws.B5.v, ws.C5.w, ws.D5.w, ws.E5.w, ws.G5.w], ['A <b>&"', '0900000000', '13/10/2026', '45.3%', '3.4', '13/10/2026 10:30']);
  assert.deepEqual([ws.A6.v, ws.E6.v], ['Tổng 1 người', 12500]);
  assert.equal(lai.Sheets['Số liệu'].B5.v, 1200, 'tên sản phẩm có % không làm số thành tỉ lệ');
  assert.equal(lai.Sheets['Cách tính'].A4.v, 'Mục');
  const xep = xepTrang(cu);
  assert.ok(xep.o.at(-1)!.every((x) => x.k.endsWith('-tong')), 'dòng tổng đậm'); assert.ok(xep.cao[4]! > 30, 'chữ dài tự xuống dòng'); assert.equal(xep.locDen, 5, 'bộ lọc không gồm dòng tổng');
  assert.equal(soDong('một hai ba', 7), 2);
});

void test('CSKH: đơn được giao + tự tạo bằng đơn lên trên trang, cộng các ngày bằng cả kỳ; ai không được xem số chia thì hai cột trống', { timeout: 240_000 }, async () => {
  const { raw, get } = await world();
  // Trống người tạo thì tính là được giao.
  raw.exec("UPDATE raw_pos_orders SET creator_id=NULL WHERE id IN (SELECT id FROM raw_pos_orders WHERE creator_id=seller_id ORDER BY id LIMIT 5)");
  for (const loc of ['&team=cskh', '&team=cskh&orderOrigin=self', '&team=cskh&orderOrigin=mkt', '&team=cskh&status=delivered', '&team=cskh&productSegment=oxy', `&team=cskh&loc=${encodeURIComponent(JSON.stringify([{ f: 'status', m: 'in', v: ['3'] }]))}`]) {
    const trang = (await get<{ current: { byEmployeePos: Dong[] } }>('tongQuan', KY + loc)).current.byEmployeePos.filter((r) => r.sellerId);
    const { rows } = await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}${loc}&theoNgay=1`);
    for (const r of rows) assert.equal(r.duocGiao! + r.tuTao!, r.orders, `${loc} ${r.ngay}`);
    for (const p of trang) {
      const cua = rows.filter((r) => r.sellerId === p.sellerId && r.posId === p.posId), cong = (f: (r: NhanVienNgay) => number) => cua.reduce((s, r) => s + f(r), 0);
      assert.deepEqual([cong((r) => r.duocGiao! + r.tuTao!), cong((r) => r.closedOrders)], [p.orders, p.closedOrders], loc);
      near(cong((r) => r.closedNet), p.closedNet, loc);
    }
    if (loc !== '&team=cskh') continue;
    assert.ok(rows.some((r) => r.duocGiao) && rows.some((r) => r.tuTao));
    const [mau] = rows.filter((r) => r.tuTao), dem = raw.prepare("SELECT SUM(creator_id=seller_id) AS tu, SUM(creator_id IS NULL OR creator_id<>seller_id) AS giao FROM raw_pos_orders WHERE pos_id=? AND seller_id=? AND status_code<>7 AND date(created_at,'+7 hours')=?").get(mau.posId, mau.sellerId, mau.ngay) as { tu: number; giao: number };
    assert.deepEqual([mau.tuTao, mau.duocGiao], [dem.tu, dem.giao], 'đếm lại thẳng từ đơn gốc');
    const f = trangCskh({ rows, giu: trang, tachPos: true, start: DAYS[0], end: DAYS[3], loc: 'POS: tất cả', tenPos: (p) => p });
    assert.ok(f.every((t) => t.rows.every((r) => r.length === t.rows[0].length)) && !JSON.stringify(f).match(/tỷ lệ|tỉ lệ/i), 'không có tỉ lệ chốt');
    assert.deepEqual(f[0].rows.at(-1)!.slice(3), f[1].rows.at(-1)!.slice(3), 'hai trang cùng một dòng tổng');
    assert.deepEqual(f[1].rows.at(-1)!.slice(3), [2, 3, 4, 5].map((i) => f[0].rows.slice(1, -1).reduce((s, r) => s + Number(r[i + 1]), 0)));
    assert.match(f[0].dau[2], /chưa phát sinh đơn/);
  }
  assert.ok((await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}&team=sale&theoNgay=1`)).rows.every((r) => r.duocGiao === undefined), 'file Sale không đổi');
  logout();
  await loginAs(raw, 'lead', { views: ['cskh-overview', 'compare'], team: 'cskh' });
  const an = (await get<{ rows: NhanVienNgay[] }>('tongQuan', `${KY}&team=cskh&theoNgay=1`)).rows;
  assert.ok(an.length && an.every((r) => r.duocGiao === undefined && r.tuTao === undefined));
  const f = trangCskh({ rows: an, giu: an, tachPos: true, start: DAYS[0], end: DAYS[3], loc: '', tenPos: (p) => p });
  assert.ok(f[0].rows.slice(1).every((r) => r[3] === '' && r[4] === '') && f[0].rows.some((r) => Number(r[5]) > 0));
  assert.match(f[0].dau[3], /không được xem số chia/);
  logout();
});
