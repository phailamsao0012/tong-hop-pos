// Đo CHỈ ĐỌC (24/12/2026): ghi chú CSKH viết trên khách đứng tên người ngoài CSKH rơi vào loại khách nào, để biết hỏi Pancake theo
// danh sách khách ngắn có thay được việc lật hết trang của người giữ khách không. Chỉ in số đếm, không in mã người, tên, số điện thoại.
// Mỗi người giữ khách đi qua danh sách khách đúng một lần, quá 40 giây thì tự dừng. Chạy: node do-nguoi-giu.mjs --db <thp.sqlite>
import { DatabaseSync } from 'node:sqlite';

const i = process.argv.indexOf('--db'), tep = i > 0 ? process.argv[i + 1] : '';
if (!tep) { console.error('Thiếu --db <đường dẫn thp.sqlite>'); process.exit(1); }
const db = new DatabaseSync(tep, { readOnly: true });
db.exec('PRAGMA busy_timeout=5000');
const NGAY = 86400000, nay = Date.now(), t0 = Date.now(), MUC = [3, 7, 14, 30, 60, 90, 180];
const iso = (m) => new Date(m).toISOString().slice(0, 19), ms = (s) => (s ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s.replace(' ', 'T')}Z`) : NaN);
const tuoi = (moc, s) => { const x = (moc - ms(s)) / NGAY; return Number.isFinite(x) ? x : Infinity; };
const so = JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='notes_by_staff_v1'").get()?.value ?? '{}');
const pt = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '-');

const qKhach = db.prepare('SELECT customer_id AS k, phone AS sdt, inserted_at AS tao, last_note_at AS ghi FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=?');
const qGhi = db.prepare(`SELECT n.customer_id AS k, n.created_at AS luc, c.phone AS sdt, c.inserted_at AS tao FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
  WHERE n.pos_id=? AND n.created_at>=? AND c.assigned_user_id=? AND n.author_id IN (SELECT value FROM json_each(?))`);
const qTruoc = db.prepare('SELECT MAX(created_at) AS luc FROM customer_notes INDEXED BY idx_customer_notes_customer WHERE pos_id=? AND customer_id=? AND created_at<?');
const qDon = db.prepare('SELECT created_at AS luc, status_code AS tt FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id=? AND phone=?');
/** Đơn mới nhất và đơn đã giao mới nhất của một số điện thoại, tính tới `truoc` (chuỗi giờ UTC). */
const don = (pos, sdt, truoc) => { let a = null, b = null; if (sdt) for (const d of qDon.iterate(pos, sdt)) { if (!d.luc || d.luc >= truoc) continue; if (!a || d.luc > a) a = d.luc; if ((d.tt === 3 || d.tt === 16) && (!b || d.luc > b)) b = d.luc; } return [a, b]; };

for (const [pos, h] of Object.entries(so.holders ?? {})) {
  const giu = h?.ids ?? [], nv = Object.keys(so.at ?? {}).filter((k) => k.startsWith(`${pos}:`)).map((k) => k.slice(pos.length + 1)).filter((x) => !giu.includes(x));
  giu.forEach((nguoi, stt) => {
    const ghi = qGhi.all(pos, iso(nay - 7 * NGAY), nguoi, JSON.stringify(nv)), n = ghi.length;
    if (n < 5) { console.log(`\n${pos}, người giữ thứ ${stt + 1}: ${n} ghi chú CSKH trong 7 ngày, bỏ qua`); return; }
    // Mỗi ghi chú: [tuổi ghi chú trước, tuổi đơn mới nhất, tuổi đơn đã giao, tuổi khách] tính tại lúc viết ghi chú đó (ngày).
    const G = ghi.map((g) => { const luc = ms(g.luc), [a, b] = don(pos, g.sdt, g.luc); return [tuoi(luc, qTruoc.get(pos, g.k, iso(luc - 30 * 60000)).luc), tuoi(luc, a), tuoi(luc, b), tuoi(luc, g.tao)]; });
    const K = [], han = Date.now() + 40000; let dung = false;
    for (const c of qKhach.iterate(pos, nguoi)) { if (Date.now() > han) { dung = true; break; } const [a, b] = don(pos, c.sdt, '9'); K.push([tuoi(nay, c.ghi), tuoi(nay, a), tuoi(nay, b), tuoi(nay, c.tao)]); }
    console.log(`\n${pos}, người giữ thứ ${stt + 1}: ${K.length}${dung ? ' (dừng ở 40 giây)' : ''} khách, ${n} ghi chú CSKH trong 7 ngày trên ${new Set(ghi.map((x) => x.k)).size} khách`);
    console.log(`  trong vòng (ngày)              ${MUC.map((m) => String(m).padStart(7)).join('')}`);
    ['đã có ghi chú trước đó', 'có đơn tạo trước đó', 'có đơn đã giao', 'khách mới tạo'].forEach((ten, j) => {
      console.log(`  ${ten.padEnd(24)}% ghi${MUC.map((m) => pt(G.filter((x) => x[j] <= m).length, n).padStart(7)).join('')}`);
      console.log(`  ${''.padEnd(22)}số khách${MUC.map((m) => String(K.filter((x) => x[j] <= m).length).padStart(7)).join('')}`);
    });
    // Ghép ba loại khách: với mỗi mức số lượt gọi (100 khách/lượt) thì cách ghép nào bắt được nhiều ghi chú nhất.
    const ghep = [];
    for (const a of [0, 3, 7, 14, 30, 60, 90, 180]) for (const b of [0, 3, 7, 14, 30, 60]) for (const c of [0, 3, 7, 14, 30, 60]) for (const d of [0, 3, 7]) {
      const co = (x) => (a && x[0] <= a) || (b && x[1] <= b) || (c && x[2] <= c) || (d && x[3] <= d);
      ghep.push({ a, b, c, d, bat: G.filter(co).length, khach: K.filter(co).length });
    }
    for (const goi of [3, 5, 8, 12, 20, 40]) {
      const g = ghep.filter((x) => x.khach <= goi * 100).sort((x, y) => y.bat - x.bat || x.khach - y.khach)[0];
      if (g) console.log(`  tới ${String(goi).padStart(2)} lượt gọi mỗi vòng: bắt ${pt(g.bat, n)} ghi chú, ${g.khach} khách (ghi chú ≤ ${g.a}, đơn ≤ ${g.b}, đơn đã giao ≤ ${g.c}, khách mới ≤ ${g.d} ngày)`);
    }
  });
}
console.log(`\nXong trong ${Date.now() - t0} ms, chỉ đọc.`);
db.close();
