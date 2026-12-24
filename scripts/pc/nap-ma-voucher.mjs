// Nạp mã voucher giấy vào database của web trên PC (plan docs/plans/2026-12-24-voucher-giay). Chạy từ thư mục repo:
//   node scripts/pc/nap-ma-voucher.mjs --db <tệp sqlite của web> --tep <tệp mã .json>          chỉ kiểm, không ghi gì
//   node scripts/pc/nap-ma-voucher.mjs --db <tệp sqlite của web> --tep <tệp mã .json> --ghi    ghi (sao lưu database trước)
// Tệp mã nằm ngoài repo, không bao giờ commit:
//   { "bo": [{ "id": 1, "ten": "tên quà", "dau": "XX-YY-", "tuKhoa": ["chữ nhận ra quà"], "han": "2027-01-31", "so": 100, "ma": "6 ký tự cách nhau dấu cách" }], "sha256": "..." }
// Lệnh này không in mã nào ra màn hình, không xoá và không sửa tờ đã có. Chạy lại lần nữa với đúng tệp đó thì không ghi gì.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';

/** Chép đúng BANG_VOUCHER ở lib/voucher/bang.ts (tests/voucher-nap.test.ts so hai bên). */
const BANG = [
  "CREATE TABLE IF NOT EXISTS voucher_bo (id INTEGER PRIMARY KEY, ten TEXT NOT NULL, dau TEXT NOT NULL, tu_khoa TEXT NOT NULL DEFAULT '[]', han TEXT NOT NULL, tao_luc TEXT NOT NULL)",
  'CREATE TABLE IF NOT EXISTS voucher_ma (ma TEXT PRIMARY KEY, bo INTEGER NOT NULL, stt INTEGER NOT NULL, don_phat TEXT, phat_luc TEXT, phat_boi TEXT, sdt TEXT, bo_luc TEXT, bo_ly_do TEXT, bo_boi TEXT) WITHOUT ROWID',
  'CREATE UNIQUE INDEX IF NOT EXISTS voucher_ma_to ON voucher_ma (bo, stt)',
  'CREATE UNIQUE INDEX IF NOT EXISTS voucher_ma_don_phat ON voucher_ma (don_phat) WHERE don_phat IS NOT NULL AND bo_luc IS NULL',
  'CREATE TABLE IF NOT EXISTS voucher_don (ma TEXT NOT NULL, don TEXT NOT NULL, ghi_chu TEXT NOT NULL, thay_luc TEXT NOT NULL, PRIMARY KEY (ma, don)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS voucher_don_theo_don ON voucher_don (don)',
  'CREATE TABLE IF NOT EXISTS voucher_quyet (ma TEXT NOT NULL, don TEXT NOT NULL, loai TEXT NOT NULL, chon TEXT NOT NULL, giu TEXT, boi TEXT, luc TEXT NOT NULL, PRIMARY KEY (ma, don, loai)) WITHOUT ROWID',
];

const thoi = (cau) => { console.error(`DUNG: ${cau}`); process.exit(1); };
const thamSo = (ten) => { const i = process.argv.indexOf(ten); return i > 0 ? process.argv[i + 1] : undefined; };
const tepDb = thamSo('--db'), tepMa = thamSo('--tep'), ghi = process.argv.includes('--ghi');
if (!tepDb || !tepMa) thoi('cần --db và --tep.');
for (const f of [tepDb, tepMa]) if (!existsSync(resolve(f))) thoi(`không thấy tệp ${resolve(f)}`);

// ----- Kiểm tệp mã -----
let vao;
try { vao = JSON.parse(readFileSync(resolve(tepMa), 'utf8').replace(/^\uFEFF/, '')); } catch { thoi('tệp mã không phải JSON đúng.'); }
if (!Array.isArray(vao?.bo) || !vao.bo.length) thoi('tệp mã không có "bo".');
const chu = (x) => (typeof x === 'string' ? x.trim() : '');
const bo = vao.bo.map((b, i) => {
  const o = { id: Number(b?.id), ten: chu(b?.ten), dau: chu(b?.dau), tuKhoa: Array.isArray(b?.tuKhoa) ? b.tuKhoa.map(chu).filter(Boolean) : [], han: chu(b?.han), ma: chu(b?.ma).split(/\s+/).filter(Boolean) };
  if (!Number.isInteger(o.id) || o.id < 1) thoi(`bộ thứ ${i + 1}: thiếu id.`);
  if (!o.ten || !/^[A-Z0-9]+(-[A-Z0-9]+)*-$/.test(o.dau)) thoi(`bộ ${o.id}: thiếu tên hoặc phần đầu mã chưa đúng dạng XX-YY-.`);
  if (!/^20\d\d-\d\d-\d\d$/.test(o.han) || Number.isNaN(Date.parse(o.han)) || new Date(`${o.han}T00:00:00Z`).toISOString().slice(0, 10) !== o.han) thoi(`bộ ${o.id}: ngày hết hạn chưa đúng.`);
  if (!Number.isInteger(b.so) || o.ma.length !== b.so) thoi(`bộ ${o.id}: có ${o.ma.length} mã, cần ${b.so}.`);
  const sai = o.ma.findIndex((m) => !/^[A-Z0-9]{6}$/.test(m) || !/\d/.test(m) || !/[A-Z]/.test(m));
  if (sai >= 0) thoi(`bộ ${o.id}: mã thứ ${sai + 1} không đúng dạng 6 ký tự có cả chữ lẫn số.`);
  return o;
});
if (new Set(bo.map((b) => b.id)).size !== bo.length || new Set(bo.map((b) => b.dau)).size !== bo.length) thoi('hai bộ trùng id hoặc trùng phần đầu.');
const tatCa = bo.flatMap((b) => b.ma.map((ma, i) => ({ bo: b.id, stt: i + 1, ma })));
// Hai mã phải khác nhau ít nhất 2 ký tự: gõ nhầm một ký tự không bao giờ ra mã của tờ khác.
const soKhac = (a, b) => { let n = 0; for (let k = 0; k < 6; k++) if (a[k] !== b[k]) n++; return n; };
for (let i = 0; i < tatCa.length; i++) for (let j = i + 1; j < tatCa.length; j++) {
  const khac = soKhac(tatCa[i].ma, tatCa[j].ma);
  if (khac < 2) thoi(`mã ${tatCa[i].bo}-${tatCa[i].stt} và ${tatCa[j].bo}-${tatCa[j].stt} ${khac ? 'chỉ khác một ký tự' : 'trùng nhau'}.`);
}
const sha = createHash('sha256').update(bo.map((b) => `${b.id}|${b.dau}|${b.han}|${b.ma.join(' ')}`).join('\n')).digest('hex');
console.log(`Tệp mã: ${bo.length} bộ, ${tatCa.length} mã, dấu kiểm ${sha.slice(0, 16)}`);
if (sha !== chu(vao.sha256)) thoi('dấu kiểm không khớp với "sha256" trong tệp: có mã bị chép sai hoặc sai thứ tự.');

// ----- Database -----
const db = new DatabaseSync(resolve(tepDb));
try {
  db.exec('PRAGMA busy_timeout=20000');
  const co = (ten) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(ten);
  if (!co('raw_pos_orders') || !co('app_settings')) thoi('đây không phải database của web tổng.');
  const cu = co('voucher_ma') ? db.prepare('SELECT ma,bo,stt FROM voucher_ma').all() : [];
  const moi = new Map(tatCa.map((t) => [`${t.bo}-${t.stt}`, t.ma])), boMoi = new Set(bo.map((b) => b.id)), maMoi = new Map(tatCa.map((t) => [t.ma, `${t.bo}-${t.stt}`]));
  for (const t of cu) {
    if (boMoi.has(t.bo) && moi.get(`${t.bo}-${t.stt}`) !== t.ma) thoi(`bộ ${t.bo} đã nạp trước đó với danh sách khác. Không ghi đè.`);
    if (!boMoi.has(t.bo) && maMoi.has(t.ma)) thoi(`mã ${maMoi.get(t.ma)} đã có trong bộ ${t.bo}.`);
    const gan = boMoi.has(t.bo) ? undefined : tatCa.find((x) => soKhac(x.ma, t.ma) < 2);
    if (gan) thoi(`mã ${gan.bo}-${gan.stt} chỉ khác một ký tự với tờ ${t.bo}-${t.stt} đã có trong database.`);
  }
  const daCo = new Set(cu.map((t) => `${t.bo}-${t.stt}`)), can = tatCa.filter((t) => !daCo.has(`${t.bo}-${t.stt}`));
  console.log(`Database: đang có ${cu.length} tờ, cần thêm ${can.length} tờ.`);
  if (!ghi) console.log('Mới kiểm, chưa ghi gì. Thêm --ghi để ghi.');
  else if (!can.length) console.log('Đã đủ từ trước, không ghi gì.');
  else {
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const s of BANG) db.exec(s);
      const luc = new Date().toISOString().slice(0, 19), themBo = db.prepare('INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING'), them = db.prepare('INSERT INTO voucher_ma (ma,bo,stt) VALUES (?,?,?)');
      for (const b of bo) themBo.run(b.id, b.ten, b.dau, JSON.stringify(b.tuKhoa), b.han, luc);
      for (const t of can) them.run(t.ma, t.bo, t.stt);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  if (co('voucher_ma')) {
    const dem = db.prepare('SELECT b.id, b.han, COUNT(m.ma) AS n FROM voucher_bo b LEFT JOIN voucher_ma m ON m.bo=b.id GROUP BY b.id ORDER BY b.id').all();
    console.log(`Trong database: ${dem.map((d) => `bộ ${d.id} có ${d.n} tờ, hạn ${d.han}`).join('; ')}.`);
  }
} finally { db.close(); }
