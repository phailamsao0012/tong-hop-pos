// Kiểm số ảo cho nút Demo của app iPhone (16/12/2026, plan sửa app iPhone lần 2, S15): gọi qua /api/demo-app mọi đường app dùng,
// kiểm từng đường trả 200 + header x-thp-so-ao, và các số tự khớp (tổng = cộng phần, thẻ = danh sách, chi tiết đơn = danh sách).
//   node scripts/dev/kiem-so-ao-app.mjs [--url http://127.0.0.1:8791] [--cap gd]
// Chỉ chạy với web có THP_DEMO_UPSTREAM trỏ vào tiến trình số ảo (DEMO_MODE=1). Chỉ đọc. Thoát 1 nếu có chỗ sai.
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const B = `${arg('url', 'http://127.0.0.1:8791').replace(/\/$/, '')}/api/demo-app`;
const CAP = arg('cap', 'gd');
const vnDay = (n) => new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
const T = vnDay(0), S = vnDay(6), M = T.slice(0, 7), M1 = `${M}-01`;
const sum = (rows, k) => rows.reduce((a, r) => a + (Number(typeof k === 'function' ? k(r) : r[k]) || 0), 0);
let fails = 0;
const check = (ok, what) => { if (!ok) fails++; console.log(`${ok ? 'đạt ' : 'SAI '} ${what}`); };
async function get(p) {
  const r = await fetch(`${B}${p}${p.includes('?') ? '&' : '?'}cap=${CAP}`);
  const body = await r.json().catch(() => null);
  check(r.status === 200 && r.headers.get('x-thp-so-ao') === '1' && r.headers.get('cache-control') === 'no-store', `${p.split('?')[0]} → ${r.status}`);
  return body;
}

const PATHS = [
  `/reports/shift?posIds=&date=${T}&shift=all&team=all`, `/reports/marketing?posIds=&start=${S}&end=${T}&basis=created&stage=all`,
  `/reports/pipeline?posIds=&start=${S}&end=${T}&basis=created&team=all&productSegment=all`, '/sync/pos', '/reports/cskh-badge', '/employees',
  `/reports/repurchase?posIds=&start=${S}&end=${T}&sellerId=&team=all&productSegment=all`, `/reports/batches?posIds=&start=${S}&end=${T}&team=all`,
  '/marketing-teams', `/targets?month=${M}`, '/teams?list=1', '/app/modules', `/reports/sections?start=${S}&end=${T}&posIds=&productSegment=all`,
  `/reports/van-don?start=${S}&end=${T}&posIds=`, `/reports/pancake-ref?start=${S}&end=${T}&posIds=`,
  `/reports/product-groups?start=${S}&end=${T}&posIds=&team=sale&dim=tag&basis=both&by=seller`, `/marketing/analytics?start=${S}&end=${T}&posIds=`,
  `/kpi2?month=${M}`, '/sat/hr/org',
];
for (const p of PATHS) await get(p);

const ov = (await get(`/reports/overview?posIds=&team=all&start=${S}&end=${T}&groupBy=day&compare=previous`)).current;
for (const k of ['orders', 'net', 'closedOrders', 'closedNet']) {
  check(sum(ov.byPos, k) === ov.total[k], `Tổng quan ${k}: tổng ${ov.total[k]} = cộng POS ${sum(ov.byPos, k)}`);
  check(sum(ov.series, k) === ov.total[k], `Tổng quan ${k}: tổng = cộng ngày ${sum(ov.series, k)}`);
}
const vc = await get(`/reports/van-don-carriers?start=${S}&end=${T}&posIds=`);
for (const k of ['orders', 'net', 'delivered', 'returned']) check(sum(vc.rows, k) === vc.total[k], `Vận đơn theo hãng ${k}: tổng ${vc.total[k]} = cộng hãng ${sum(vc.rows, k)}`);

const calls = await get(`/reports/calls?posIds=&start=${S}&end=${T}&team=cskh`);
check(calls.staff.length > 0, `Cuộc gọi CSKH: ${calls.staff.length} nhân viên có số`);
for (const s of calls.staff) {
  const h = await get(`/reports/calls/history?start=${S}&end=${T}&authorId=${encodeURIComponent(s.authorId)}`);
  check(sum(h.days, 'calls') === s.notes && h.items.length === s.notes, `Cuộc gọi: hàng ${s.notes} cuộc = lịch sử ${sum(h.days, 'calls')} ngày / ${h.items.length} dòng`);
}
const care = await get('/reports/care?posIds=&assigned=all&sort=due&minDays=0&q=&page=1&size=50');
check(care.summary.total === care.total && care.total > 0, `Khách đang cầm: thẻ ${care.summary.total} = danh sách ${care.total}`);
const cus = await get('/reports/customers?posIds=&segment=all&sort=recent&q=&page=1&size=20');
check(cus.total > 0 && cus.customers.length > 0, `Khách hàng: ${cus.total} khách`);
const found = await get(`/reports/customers?posIds=&q=${encodeURIComponent(cus.customers[0].phone ?? '')}&sort=recent&page=1&size=20`);
check(found.customers.length > 0, 'Tìm khách theo SĐT ra kết quả');

const list = await get(`/raw/orders?posIds=&start=${S}&end=${T}&page=1&size=50`);
const st = {};
for (const o of list.orders.slice(0, 10)) {
  const d = await get(`/raw/orders/detail?id=${encodeURIComponent(o.id)}`);
  check(['id', 'posId', 'statusName', 'net', 'customer', 'createdAt'].every((k) => d[k] === o[k]), `Đơn ${o.id}: chi tiết = danh sách`);
  st[o.statusName] = (st[o.statusName] ?? 0) + 1;
}
console.log('Trạng thái 10 đơn đầu:', JSON.stringify(st));

const hov = await get(`/sat/hr/overview?from=${M1}&to=${T}`);
const hp = await get('/sat/hr/people');
check(sum(hov.offices, 'headcount') === hov.total.end, `Nhân sự: quân số ${hov.total.end} = cộng chi nhánh`);
check(hp.people.filter((p) => p.status !== 'da_nghi').length === hov.total.end, 'Nhân sự: Danh sách đang làm = quân số');
const per = await get(`/sat/hr/person?id=${encodeURIComponent(hp.people[0].id)}`);
check(per.employee.id === hp.people[0].id, 'Nhân sự: hồ sơ mở đúng người');

console.log(fails ? `\n${fails} chỗ SAI` : '\nTất cả đạt');
process.exit(fails ? 1 : 0);
