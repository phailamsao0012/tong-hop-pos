// CHỈ CHẠY TRÊN PC. Bật cảnh báo "Tỉ lệ chốt Sale" với ngưỡng riêng (danh mục sếp 01/01/2027, việc 8). Màu đỏ trên web không đổi.
// Mặc định là CHẠY THỬ, không ghi gì. Muốn ghi: thêm --ghi --sao-luu <tệp mới>; DB thật C:\thp\db\thp.sqlite phải thêm --db-that.
// Chỉ đổi đúng cảnh báo chot-sale: gửi sếp và leader, mentor lúc 10h, 15h, 17h, người có từ 10 số. Cảnh báo khác giữ nguyên như đang đặt.
// Chạy:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/dat-canh-bao-chot.ts --db <db> --nguong 38 [--ghi --sao-luu <tệp mới>] [--db-that]
// Quay lại:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/dat-canh-bao-chot.ts --db <db> --tra-lai <tệp sao lưu> [--ghi] [--db-that]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { openD1 } from '../../pc/d1';
import { batChotSale, docKhoaCanhBao, traKhoaCanhBao, type KhoaCu } from '../../lib/canh-bao/dat-chot-sale';

const args = process.argv.slice(2);
const str = (n: string) => { const i = args.indexOf(n), v = i >= 0 ? args[i + 1] : undefined; return v && !v.startsWith('--') ? v : null; };
const dung = (chu: string): never => { console.error(`DỪNG, chưa ghi gì: ${chu}`); process.exit(2); };
const file = str('--db'), ghi = args.includes('--ghi'), saoLuu = str('--sao-luu'), traLai = str('--tra-lai'), nguong = Number(str('--nguong'));
if (!file || !existsSync(file)) dung('thiếu hoặc sai --db.');
if (ghi && /[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file!) && !args.includes('--db-that')) dung('đây là DB thật, muốn ghi phải thêm --db-that.');
if (traLai ? !existsSync(traLai) : !(nguong > 0 && nguong < 100)) dung(traLai ? 'không có tệp sao lưu.' : 'thiếu hoặc sai --nguong.');
if (ghi && !traLai && (!saoLuu || existsSync(saoLuu))) dung('ghi thì phải có --sao-luu là một tệp chưa có.');

const db = await openD1(file!, { readers: 0 }) as unknown as D1Database;
try {
  if (traLai) {
    const cu = JSON.parse(readFileSync(traLai, 'utf8').replace(/^\uFEFF/, '')) as KhoaCu;
    console.log(`${ghi ? 'TRẢ LẠI' : 'CHẠY THỬ, không ghi'}: ${await traKhoaCanhBao(db, cu, ghi)}`);
  } else {
    const cu = await docKhoaCanhBao(db), r = await batChotSale(db, nguong, { ghi: false });
    console.log(`${ghi ? 'GHI' : 'CHẠY THỬ, không ghi'}: ${r.sua.join('; ') || 'đã đặt đúng như vậy, không đổi gì'}`);
    console.log(`Đang bật sau khi đặt: ${r.dangBat.join(', ')}`);
    if (ghi && r.sua.length) {
      writeFileSync(saoLuu!, JSON.stringify(cu), { flag: 'wx' });
      await batChotSale(db, nguong, { ghi: true });
      if ((await batChotSale(db, nguong, { ghi: false })).sua.length) throw new Error('đọc lại không khớp');
      console.log(`ĐÃ GHI, đọc lại khớp. Sao lưu: ${saoLuu}`);
    }
  }
  process.exit(0);
} catch (e) { console.error(`LỖI: ${e instanceof Error ? e.message : 'lỗi lạ'}`); process.exit(1); }
