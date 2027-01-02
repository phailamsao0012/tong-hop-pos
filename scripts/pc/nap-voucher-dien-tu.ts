// CHỈ CHẠY TRÊN PC. Nạp hoặc sửa loại voucher điện tử (tên, ngày, mức giảm, hình hai mặt) từ tệp JSON ở máy PC (docs/plans/2027-01-02-voucher-dien-tu).
// Mặc định là CHẠY THỬ, không ghi gì. Muốn ghi: thêm --ghi --sao-luu <tệp mới>; DB thật C:\thp\db\thp.sqlite phải thêm --db-that.
// Không đụng mã giấy, không tạo mã nào. Chỉ in số mức và khổ hình, không in tiền hay phần đầu mã.
// Tệp JSON (KHÔNG chép tệp này hay hình vào repo; đường dẫn hình tính từ thư mục của tệp):
//   { "ten": "...", "dau": "AB12-", "tu": "2027-01-10", "han": "2027-01-31", "qua": "", "truoc": "truoc.png", "sau": "sau.png",
//     "muc": [{ "tu": 1000, "tuHon": false, "den": 2000, "denHet": false, "giam": 100 }] }
//   Một mức: tuHon = phải trên "tu"; denHet = tính cả đúng số "den"; "den": null = không có trần. Khoảng trống giữa hai mức = không giảm.
//   Đã có loại trùng phần đầu mã thì sửa loại đó.
// Chạy:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/nap-voucher-dien-tu.ts --db <db> --tep <tệp.json> [--ghi --sao-luu <tệp mới>] [--db-that]
// Quay lại: đặt app_settings voucher_dien_tu_v1 = {"on":false}. Tệp sao lưu giữ loại voucher trước khi ghi.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { env } from 'cloudflare:workers';
import { openD1 } from '../../pc/d1';
import { luuLoai, type VaoLoai } from '../../lib/voucher/dien-tu-viec';
import { napVoucher, type NguoiXem } from '../../lib/voucher/so-lieu';

const args = process.argv.slice(2);
const str = (n: string) => { const i = args.indexOf(n), v = i >= 0 ? args[i + 1] : undefined; return v && !v.startsWith('--') ? v : null; };
const dung = (chu: string): never => { console.error(`DỪNG, chưa ghi gì: ${chu}`); process.exit(2); };
const file = str('--db'), tepFile = str('--tep'), ghi = args.includes('--ghi'), saoLuu = str('--sao-luu');
if (!file || !existsSync(file)) dung('thiếu hoặc sai --db.');
if (!tepFile || !existsSync(tepFile)) dung('thiếu hoặc sai --tep.');
if (ghi && /[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file!) && !args.includes('--db-that')) dung('đây là DB thật, muốn ghi phải thêm --db-that.');
if (ghi && (!saoLuu || existsSync(saoLuu))) dung('ghi thì phải có --sao-luu là một tệp chưa có.');

const db = await openD1(file!, { readers: 0 }) as unknown as D1Database;
(env as unknown as { DB: D1Database }).DB = db;
let daGhi = false;
try {
  let vao: VaoLoai & { truoc?: string; sau?: string };
  try { vao = JSON.parse(readFileSync(tepFile!, 'utf8').replace(/^\uFEFF/, '')) as typeof vao; } catch { throw new Error('tệp JSON không đọc được.'); }
  const hinh = (t?: string) => { if (!t) return undefined; const p = resolve(dirname(resolve(tepFile!)), t); if (!existsSync(p)) throw new Error(`không thấy hình ${t}.`); return readFileSync(p).toString('base64'); };
  const chu = { role: 'owner', views: ['voucher'], posIds: null, team: 'all', displayName: 'Chủ hệ thống (nạp từ máy PC)' } as unknown as NguoiXem;
  const nap = await napVoucher(db), giay = async () => JSON.stringify((await db.prepare('SELECT m.* FROM voucher_ma m ORDER BY m.ma').all()).results), truocGiay = await giay();
  const dau = typeof vao.dau === 'string' ? vao.dau.trim().toUpperCase() : '', co = nap && [...nap.dt.loai.keys()].find((id) => nap.bo.get(id)?.dau === dau);
  const gui: VaoLoai = { ...vao, ...(co ? { id: co } : { id: undefined }), truoc: hinh(vao.truoc), sau: hinh(vao.sau) };
  const thu = await luuLoai(db, chu, gui, Date.now(), true);
  if (!thu.body.ok) throw new Error(thu.body.error ?? 'dữ liệu chưa đúng.');
  console.log(`${ghi ? 'GHI' : 'CHẠY THỬ, không ghi'}. ${co ? `Sửa loại số ${co}` : 'Thêm loại mới'}: áp dụng ${String(vao.tu)} đến hết ${String(vao.han)}, ${Array.isArray(vao.muc) ? vao.muc.length : 0} mức giảm, hình ${[gui.truoc && 'mặt trước', gui.sau && 'mặt sau'].filter(Boolean).join(' và ') || 'giữ như cũ'}.`);
  console.log(`  Mã đang có trên web: ${nap?.kho.ma.size ?? 0}, không đổi.`);
  if (ghi) {
    writeFileSync(saoLuu!, JSON.stringify({ loai: co && nap ? { ...nap.dt.loai.get(co), ...nap.bo.get(co) } : null, luc: new Date().toISOString() }), { flag: 'wx' });
    daGhi = true;
    const r = await luuLoai(db, chu, gui);
    if (!r.body.ok) throw new Error(r.body.error ?? 'không ghi được.');
    const sau = await napVoucher(db), l = sau?.dt.loai.get(r.body.id!);
    if (!l || l.tu !== vao.tu || sau!.bo.get(l.bo)?.han !== vao.han || l.muc.length !== (vao.muc as unknown[] | undefined ?? []).length || (await giay()) !== truocGiay) throw new Error('đọc lại không khớp.');
    console.log(`ĐÃ GHI loại số ${r.body.id}, đọc lại khớp, mã đang có y nguyên. Sao lưu: ${saoLuu}`);
  }
  process.exit(0);
} catch (e) {
  const chu = e instanceof Error ? e.message : 'lỗi lạ';
  if (!daGhi) dung(chu);
  console.error(`LỖI KHI ĐANG GHI: ${chu}`);
  process.exit(1);
}
