// CHỈ CHẠY TRÊN PC, khi đã được chia sẻ sheet chi phí MKT của team QA (danh mục sếp 01/01/2027, việc 2). CHƯA GẮN.
// Tạo mã nối RIÊNG cho sheet QA (sheet CPQC Daily giữ mã cũ, không phải dán lại) rồi ghi đoạn Apps Script đủ mã ra một tệp để dán vào sheet.
// Mã nối chỉ nằm trong tệp đó, không in ra màn hình; web chỉ giữ SHA-256. Chạy lại thì mã QA cũ hết dùng.
// Mặc định là CHẠY THỬ, không ghi gì:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/tao-script-sheet-qa.ts --db <db> --web https://<web> --ra <tệp mới trong C:\thp\bi-mat> [--ghi] [--db-that]
// Ngắt sheet QA: thêm --ngat thay cho --web, --ra. Chỉ xoá mã nối; chi phí đã nhận giữ nguyên.
import { existsSync, writeFileSync } from 'node:fs';
import { openD1 } from '../../pc/d1';

const args = process.argv.slice(2);
const str = (n: string) => { const i = args.indexOf(n), v = i >= 0 ? args[i + 1] : undefined; return v && !v.startsWith('--') ? v : null; };
const dung = (chu: string): never => { console.error(`DỪNG, chưa ghi gì: ${chu}`); process.exit(2); };
const file = str('--db'), web = str('--web'), ra = str('--ra'), ghi = args.includes('--ghi'), ngat = args.includes('--ngat');
if (!file || !existsSync(file)) dung('thiếu hoặc sai --db.');
if (ghi && /[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file!) && !args.includes('--db-that')) dung('đây là DB thật, muốn ghi phải thêm --db-that.');
if (!ngat && (!/^https:\/\/[\w.-]+$/.test(web ?? '') || !ra || existsSync(ra))) dung('cần --web dạng https://tên-miền và --ra là một tệp chưa có.');

const db = await openD1(file!, { readers: 0 }) as unknown as D1Database;
try {
  const { env } = await import('cloudflare:workers') as unknown as { env: { DB: D1Database } };
  env.DB = db;
  const { newSheetKey } = await import('../../lib/ops/sheet-costs');
  const { sheetCostScript } = await import('../../lib/ops/sheet-cost-script');
  const co = await db.prepare("SELECT id FROM sheet_cost_keys WHERE id='qa'").first().catch(() => null);
  if (!ghi) console.log(`CHẠY THỬ, không ghi: sẽ ${ngat ? (co ? 'xoá mã nối sheet QA' : 'không làm gì, chưa có mã QA') : `${co ? 'đổi' : 'tạo'} mã nối sheet QA và ghi script ra ${ra}`}.`);
  else if (ngat) { await db.prepare("DELETE FROM sheet_cost_keys WHERE id='qa'").run().catch(() => undefined); console.log('ĐÃ NGẮT sheet QA. Chi phí đã nhận giữ nguyên.'); }
  else {
    writeFileSync(ra!, '', { flag: 'wx' });
    writeFileSync(ra!, sheetCostScript(`${web}/api/marketing/sheet-webhook`, await newSheetKey('pc', 'qa'), true));
    console.log(`ĐÃ TẠO mã nối sheet QA. Script để dán: ${ra}`);
  }
  process.exit(0);
} catch (e) { console.error(`LỖI: ${e instanceof Error ? e.message : 'lỗi lạ'}`); process.exit(1); }
