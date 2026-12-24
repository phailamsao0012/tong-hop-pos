// Đo CHỈ ĐỌC (24/12/2026): ghi chú CSKH viết trên khách đứng tên người ngoài CSKH rơi vào loại khách nào, để biết hỏi Pancake theo
// danh sách khách ngắn có thay được việc lật hết trang của người giữ khách không. Chỉ in số đếm, không in mã người, tên, số điện thoại.
// Chạy: node do-nguoi-giu.mjs --db <thp.sqlite>
import { DatabaseSync } from 'node:sqlite';

const i = process.argv.indexOf('--db'), tep = i > 0 ? process.argv[i + 1] : '';
if (!tep) { console.error('Thiếu --db <đường dẫn thp.sqlite>'); process.exit(1); }
const db = new DatabaseSync(tep, { readOnly: true });
db.exec('PRAGMA busy_timeout=5000');
const NGAY = 86400000, nay = Date.now(), iso = (ms) => new Date(ms).toISOString().slice(0, 19), ms = (s) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
const MUC = [3, 7, 14, 30, 60, 90, 180], t0 = Date.now();
const so = JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='notes_by_staff_v1'").get()?.value ?? '{}');
const pt = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '-');

const qGiu = db.prepare('SELECT COUNT(*) AS n FROM pos_customers WHERE pos_id=? AND assigned_user_id=?');
const qGhi = db.prepare(`SELECT n.customer_id AS k, n.created_at AS luc, c.phone AS sdt, c.inserted_at AS tao FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
  WHERE n.pos_id=? AND n.created_at>=? AND c.assigned_user_id=? AND n.author_id IN (SELECT value FROM json_each(?))`);
const qTruoc = db.prepare('SELECT MAX(created_at) AS luc FROM customer_notes INDEXED BY idx_customer_notes_customer WHERE pos_id=? AND customer_id=? AND created_at<?');
const qDon = db.prepare('SELECT MAX(created_at) AS luc FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id=? AND phone=? AND created_at<?');
const qGiao = db.prepare('SELECT MAX(created_at) AS luc FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id=? AND phone=? AND created_at<? AND status_code IN (3,16)');
const qUng = db.prepare(`SELECT COUNT(DISTINCT c.customer_id) AS n FROM raw_pos_orders o INDEXED BY idx_raw_orders_pos_created_status_phone
  JOIN pos_customers c INDEXED BY idx_pos_customers_phone ON c.pos_id=o.pos_id AND c.phone=o.phone WHERE o.pos_id=? AND o.created_at>=? AND o.phone IS NOT NULL AND o.phone<>'' AND c.assigned_user_id=?`);
const qUngGhi = db.prepare(`SELECT COUNT(DISTINCT n.customer_id) AS n FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id WHERE n.pos_id=? AND n.created_at>=? AND c.assigned_user_id=?`);
const qUngTao = db.prepare('SELECT COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=? AND inserted_at>=?');

for (const [pos, h] of Object.entries(so.holders ?? {})) {
  const giu = h?.ids ?? [], nv = Object.keys(so.at ?? {}).filter((k) => k.startsWith(`${pos}:`)).map((k) => k.slice(pos.length + 1)).filter((x) => !giu.includes(x));
  giu.forEach((nguoi, stt) => {
    const khach = qGiu.get(pos, nguoi).n, ghi = qGhi.all(pos, iso(nay - 7 * NGAY), nguoi, JSON.stringify(nv)), n = ghi.length;
    if (!n) return;
    const dem = { ghi: MUC.map(() => 0), don: MUC.map(() => 0), giao: MUC.map(() => 0), tao: MUC.map(() => 0), gop: MUC.map(() => 0) };
    for (const g of ghi) {
      const luc = ms(g.luc), cach = (r) => (r ? (luc - ms(r)) / NGAY : Infinity), a = cach(qTruoc.get(pos, g.k, iso(luc - 30 * 60000)).luc), b = g.sdt ? cach(qDon.get(pos, g.sdt, g.luc).luc) : Infinity, c = g.sdt ? cach(qGiao.get(pos, g.sdt, g.luc).luc) : Infinity, d = cach(g.tao);
      MUC.forEach((m, j) => { dem.ghi[j] += a <= m; dem.don[j] += b <= m; dem.giao[j] += c <= m; dem.tao[j] += d <= m; dem.gop[j] += a <= m || b <= m || d <= m; });
    }
    console.log(`\n${pos}, người giữ thứ ${stt + 1}: ${khach} khách (${Math.ceil(khach / 1000)} trang), ${n} ghi chú CSKH trong 7 ngày trên ${new Set(ghi.map((x) => x.k)).size} khách`);
    console.log(`  trong vòng (ngày)          ${MUC.map((m) => String(m).padStart(7)).join('')}`);
    for (const [ten, k] of [['đã có ghi chú trước đó', 'ghi'], ['có đơn tạo trước đó', 'don'], ['có đơn đã giao', 'giao'], ['khách mới tạo', 'tao'], ['một trong các loại trên', 'gop']]) console.log(`  ${ten.padEnd(26)}${dem[k].map((x) => pt(x, n).padStart(7)).join('')}`);
    const moc = MUC.map((m) => iso(nay - m * NGAY));
    console.log(`  số khách phải hỏi: có đơn  ${moc.map((x) => String(qUng.get(pos, x, nguoi).n).padStart(7)).join('')}`);
    console.log(`  số khách phải hỏi: ghi chú ${moc.map((x) => String(qUngGhi.get(pos, x, nguoi).n).padStart(7)).join('')}`);
    console.log(`  số khách phải hỏi: mới tạo ${moc.map((x) => String(qUngTao.get(pos, nguoi, x).n).padStart(7)).join('')}`);
  });
}
console.log(`\nXong trong ${Date.now() - t0} ms, chỉ đọc.`);
db.close();
