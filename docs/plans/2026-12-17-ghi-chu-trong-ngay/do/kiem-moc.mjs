// Đo CHỈ ĐỌC (24/12/2026): đối chiếu mốc giờ "đã đếm tới" của mục Cuộc gọi với dữ liệu. Chụp: ghi lại hôm nay database đang có những ghi chú
// nào và mốc của từng nhân viên. So lại sau vài giờ: đếm ghi chú viết trước mốc mà lúc chụp chưa có.
// Chụp: node kiem-moc.mjs --db <thp.sqlite> --chup <tệp mới .json>     So: node kiem-moc.mjs --db <thp.sqlite> --so <tệp .json đã chụp>
// Không ghi gì vào database. Chỉ in số đếm, không in mã người, tên, số điện thoại, nội dung.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const lay = (ten) => { const i = process.argv.indexOf(ten); return i > 0 ? process.argv[i + 1] ?? '' : ''; };
const tep = lay('--db'), chup = lay('--chup'), so = lay('--so');
if (!tep || !chup === !so) { console.error('Cách dùng: --db <thp.sqlite> và một trong hai: --chup <tệp mới> | --so <tệp đã chụp>'); process.exit(1); }
if (!existsSync(tep)) { console.error('Không thấy tệp database'); process.exit(1); }
const db = new DatabaseSync(tep, { readOnly: true });
db.exec('PRAGMA busy_timeout=5000');
const VN = 7 * 3600000, gio = (s) => new Date(Date.parse(s) + VN).toISOString().slice(11, 16), phut = (ms) => `${Math.round(ms / 60000)} phút`;
const pt = (a, b) => `${a}/${b}${b ? ` (${Math.round((a / b) * 10000) / 100}%)` : ''}`;
const ghiTu = (pos, tu, den) => db.prepare(`SELECT n.id AS id, n.created_at AS luc, n.author_id AS nguoi, c.customer_id AS k, c.assigned_user_id AS giu FROM customer_notes n INDEXED BY idx_customer_notes_pos_created
  LEFT JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id WHERE n.pos_id=? AND n.created_at>=? AND n.created_at<?`).all(pos, tu.slice(0, 19), den.slice(0, 19));

if (chup) {
  if (existsSync(chup)) { console.error('Tệp chụp đã có, đặt tên khác'); process.exit(1); }
  const s = JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='notes_by_staff_v1'").get()?.value ?? '{}'), now = Date.now(), dauNgay = Math.floor((now + VN) / 86400000) * 86400000 - VN;
  const ra = { luc: new Date(now).toISOString(), dauNgay: new Date(dauNgay).toISOString(), pos: {} };
  for (const { id } of db.prepare("SELECT id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY id").all()) {
    const giu = new Set(s.holders?.[id]?.ids ?? []), nv = {};
    for (const [k, v] of Object.entries(s.from ?? {})) { const u = k.slice(id.length + 1), t = Date.parse(v); if (k.startsWith(`${id}:`) && !giu.has(u) && t >= dauNgay && t <= now) nv[u] = v; }
    const moc = Object.values(nv).map((v) => Date.parse(v)).sort((a, b) => a - b);
    if (!moc.length) { console.log(`${id}: hôm nay chưa có mốc`); continue; }
    const m = new Date(moc[0]).toISOString(), ghi = ghiTu(id, ra.dauNgay, ra.luc);
    ra.pos[id] = { moc: m, nv, id: ghi.map((g) => g.id) };
    console.log(`${id}: ${moc.length} nhân viên có mốc hôm nay, đã đếm tới ${gio(m)} (trễ ${phut(now - moc[0])}, giữa ${phut(now - moc[moc.length >> 1])}), hôm nay đang có ${ghi.length} ghi chú`);
  }
  writeFileSync(chup, JSON.stringify(ra), { flag: 'wx' });
  console.log(`Đã chụp lúc ${gio(ra.luc)}`);
} else {
  const cu = JSON.parse(readFileSync(so, 'utf8')), cong = { nguoi: [0, 0], moc: [0, 0], luc: [0, 0] };
  console.log(`Bản chụp lúc ${gio(cu.luc)}, so lúc ${gio(new Date().toISOString())}`);
  for (const [id, p] of Object.entries(cu.pos)) {
    const co = new Set(p.id), nv = new Set(Object.keys(p.nv)), ghi = ghiTu(id, cu.dauNgay, cu.luc), moi = (g) => !co.has(g.id), m = p.moc.slice(0, 19);
    // 1) Từng người: ghi chú trên khách của chính họ, viết trước mốc của họ. 2) Cả POS: ghi chú do nhân viên CSKH viết trước mốc chung. 3) Tới lúc chụp.
    const rieng = ghi.filter((g) => nv.has(g.giu) && g.luc < p.nv[g.giu].slice(0, 19)), truoc = ghi.filter((g) => g.luc < m), cskh = ghi.filter((g) => nv.has(g.nguoi)), chung = cskh.filter((g) => g.luc < m);
    const nhom = { 'khách của CSKH': 0, 'khách của người ngoài CSKH': 0, 'khách chưa giao': 0, 'khách web chưa có': 0 };
    for (const g of truoc.filter(moi)) nhom[!g.k ? 'khách web chưa có' : !g.giu ? 'khách chưa giao' : nv.has(g.giu) ? 'khách của CSKH' : 'khách của người ngoài CSKH']++;
    for (const [k, x] of [['nguoi', rieng], ['moc', chung], ['luc', cskh]]) { cong[k][0] += x.filter(moi).length; cong[k][1] += x.length; }
    console.log(`${id}: mốc ${gio(p.moc)}; trên khách của từng người trước mốc của họ thiếu ${pt(rieng.filter(moi).length, rieng.length)}; CSKH viết trước mốc chung thiếu ${pt(chung.filter(moi).length, chung.length)}; tới lúc chụp thiếu ${pt(cskh.filter(moi).length, cskh.length)}; mọi ghi chú thiếu trước mốc: ${Object.entries(nhom).map(([t, n]) => `${t} ${n}`).join(', ')}; ghi chú đã có mà nay mất ${p.id.length - ghi.filter((g) => !moi(g)).length}`);
  }
  console.log(`CỘNG: từng người trước mốc của họ thiếu ${pt(...cong.nguoi)}; trước mốc chung thiếu ${pt(...cong.moc)}; tới lúc chụp thiếu ${pt(...cong.luc)}`);
}
db.close();
