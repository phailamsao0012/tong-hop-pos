// CHỈ CHẠY TRÊN PC. Áp mức sàn doanh số cho các nhóm và team từ tệp JSON ở máy PC (anh Vũ giao 31/12/2026).
// Mặc định là CHẠY THỬ, không ghi gì. Muốn ghi: thêm --ghi --sao-luu <tệp mới>; DB thật C:\thp\db\thp.sqlite phải thêm --db-that.
// Chỉ đổi phần mốc nhận lương cơ bản. Không đụng lương cơ bản, hoa hồng, phần riêng từng người. Chỉ in số người, không in tên hay tiền.
// Tệp JSON (số sàn tính bằng triệu; KHÔNG chép tệp này vào repo):
//   { "nguoiSua": "...", "toiThieuTrieu": 1, "nhom": [{ "ma": "sale-ga", "sanTrieu": 1 }], "team": [{ "id": "wt_...", "sanTrieu": 1 }] }
//   "toiThieuTrieu": tiền ít nhất được nhận, chung cả tệp; dòng nào khác thì ghi thêm ở dòng đó; bỏ hẳn là không có tối thiểu.
//   Bỏ "nhom" hoặc "team" nếu chỉ áp một tầng. Mã nhóm: sale-mycos, cskh-mycos, sale-ga, cskh-ga, sale-lon, cskh-lon, sale-thuy-san, cskh-thuy-san.
// Chạy:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/dat-muc-san.ts --db <db> --tep <tệp.json> --thang 2027-01 [--ghi --sao-luu <tệp mới>] [--db-that]
// Quay lại: trả nguyên các khoá trong tệp sao lưu (khoá không có trong đó thì xoá).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { env } from 'cloudflare:workers';
import { openD1 } from '../../pc/d1';
import { WEB_TEAMS_KEY } from '../../lib/teams/web-teams';
import { todayVn } from '../../lib/shared/report-time';
import { readLuongSettings } from '../../lib/luong/cai-dat';
import { KHOA_LUONG, apMucSan, banSauThang, demMucSan, docTepSan, kiemThangAp } from '../../lib/luong/dat-muc-san';

const args = process.argv.slice(2);
const str = (n: string) => { const i = args.indexOf(n), v = i >= 0 ? args[i + 1] : undefined; return v && !v.startsWith('--') ? v : null; };
const dung = (chu: string): never => { console.error(`DỪNG, chưa ghi gì: ${chu}`); process.exit(2); };
const file = str('--db'), tepFile = str('--tep'), ghi = args.includes('--ghi'), saoLuu = str('--sao-luu');
if (!file || !existsSync(file)) dung('thiếu hoặc sai --db.');
if (!tepFile || !existsSync(tepFile)) dung('thiếu hoặc sai --tep.');
if (ghi && /[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file!) && !args.includes('--db-that')) dung('đây là DB thật, muốn ghi phải thêm --db-that.');
if (ghi && (!saoLuu || existsSync(saoLuu))) dung('ghi thì phải có --sao-luu là một tệp chưa có.');

const db = await openD1(file!, { readers: 0 }) as unknown as D1Database, nhap = await openD1(':memory:', { readers: 0 }) as unknown as D1Database;
(env as unknown as { DB: D1Database }).DB = db;
let daGhi = false;
try {
  const homNay = todayVn(), thangNay = homNay.slice(0, 7), thang = kiemThangAp(str('--thang'), thangNay), luc = new Date().toISOString();
  let tho: unknown;
  try { tho = JSON.parse(readFileSync(tepFile!, 'utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('tệp JSON không đọc được.'); }
  const tep = docTepSan(tho);
  // Áp thử trên bản nháp trong RAM, đúng hàm sẽ ghi thật. Lỗi ở bước nào thì DB vẫn nguyên.
  const doc = async () => (await db.prepare('SELECT key,value,updated_at FROM app_settings WHERE key IN (?,?,?,?,?)').bind(...KHOA_LUONG, WEB_TEAMS_KEY).all<{ key: string; value: string; updated_at: string }>()).results;
  const truoc = await doc();
  await nhap.exec('CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)');
  await nhap.exec('CREATE TABLE pos_users (user_id TEXT, name TEXT)');
  for (const r of truoc) await nhap.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').bind(r.key, r.value, r.updated_at).run();
  const p = { thang, thangNay, luc }, thu = await apMucSan(nhap, tep, p), dem = await demMucSan(db, nhap, thang, homNay);
  const cong = (k: 'nguoi' | 'doiMoc' | 'daDung' | 'giuRieng' | 'coBan0') => dem.reduce((s, d) => s + d[k], 0);
  const dong = (ten: string, d: { nguoi: number; doiMoc: number; daDung: number; giuRieng: number; coBan0: number }) => `${ten}: ${d.nguoi} người, đổi mốc ${d.doiMoc}, không đổi ${d.daDung}, giữ mốc riêng ${d.giuRieng}, lương cơ bản bằng 0: ${d.coBan0}`;
  console.log(`${ghi ? 'GHI' : 'CHẠY THỬ, không ghi'}. Áp từ tháng ${thang}: ${tep.nhom.length} nhóm, ${tep.team.length} team, ${thu.ghi} lần sửa.`);
  for (const d of dem) console.log(`  ${dong(d.ten, d)}`);
  console.log(`  ${dong('TỔNG', { nguoi: cong('nguoi'), doiMoc: cong('doiMoc'), daDung: cong('daDung'), giuRieng: cong('giuRieng'), coBan0: cong('coBan0') })}`);
  if (thu.vanPhong) console.log(`  ${thu.vanPhong} văn phòng trong các nhóm này đang có mốc riêng, sẽ bỏ để theo sàn của nhóm (lương cơ bản của văn phòng giữ nguyên).`);
  const sau = await banSauThang(db, thang);
  if (sau.length) console.log(`  CHÚ Ý: đã có bản lương riêng từ tháng ${sau.join(', ')}, các tháng đó KHÔNG đổi theo.`);
  if (ghi) {
    if (JSON.stringify(await doc()) !== JSON.stringify(truoc)) throw new Error('có người vừa sửa Lương, chạy lại.');
    writeFileSync(saoLuu!, JSON.stringify(Object.fromEntries(truoc.filter((r) => r.key !== WEB_TEAMS_KEY).map((r) => [r.key, r.value]))), { flag: 'wx' });
    daGhi = true;
    await apMucSan(db, tep, p);
    const [a, b] = [await readLuongSettings(db, thang), await readLuongSettings(nhap, thang)];
    if (JSON.stringify([a.caiDat, a.nguoi]) !== JSON.stringify([b.caiDat, b.nguoi])) throw new Error('đọc lại không khớp bản nháp.');
    console.log(`ĐÃ GHI, đọc lại khớp. Sao lưu: ${saoLuu}`);
  }
  process.exit(0);
} catch (e) {
  const chu = e instanceof Error ? e.message : 'lỗi lạ';
  if (!daGhi) dung(chu);
  console.error(`LỖI KHI ĐANG GHI: ${chu} Trả lại các khoá từ ${saoLuu}.`);
  process.exit(1);
}
