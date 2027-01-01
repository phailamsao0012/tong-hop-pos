// Đặt cảnh báo "Tỉ lệ chốt Sale" từ script trên PC (scripts/pc/dat-canh-bao-chot.ts, danh mục sếp 01/01/2027). Ghi qua kho chung nên có lịch sử và hoàn tác như sửa trên web.
import { docKho, luuCanhBao } from '@/lib/canh-bao/kho';
import { CANH_BAO_KEY, canhBaoMoi, kiemCauHinh, moTaSua, tenCb, type CauHinhCb } from '@/lib/canh-bao/luat';

const ID = 'chot-sale';
/** Nguyên dòng cài đặt lúc sao lưu; value null = chưa có dòng nào. */
export type KhoaCu = { key: typeof CANH_BAO_KEY; value: string | null };
export const docKhoaCanhBao = async (db: D1Database): Promise<KhoaCu> =>
  ({ key: CANH_BAO_KEY, value: (await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(CANH_BAO_KEY).first<{ value: string }>())?.value ?? null });

/** Cấu hình sau khi đặt: chỉ cảnh báo chốt Sale đổi, mọi POS, mọi team, từ 10 số. */
export function cauHinhChotSale(c: CauHinhCb, nguong: number): CauHinhCb {
  const moi = { ...canhBaoMoi(ID, 'chot', 'sale', ['10:00', '15:00', '17:00']), rieng: true as const, nguong, mau: 10, nhanVien: false, leader: true, sep: true, bat: true };
  const ra = kiemCauHinh({ ...c, ds: c.ds.some((a) => a.id === ID) ? c.ds.map((a) => (a.id === ID ? moi : a)) : [moi, ...c.ds] });
  if (!ra) throw new Error('Ngưỡng hoặc cấu hình đang lưu không hợp lệ.');
  return ra;
}
export async function batChotSale(db: D1Database, nguong: number, p: { ghi: boolean }): Promise<{ sua: string[]; dangBat: string[] }> {
  const { value } = await docKhoaCanhBao(db), kho = docKho(value);
  // Dòng đang có mà không đọc được thì dừng, không thay bằng mặc định.
  if (value !== null && !kho.ban) throw new Error('Cài đặt cảnh báo đang lưu không đọc được.');
  const moi = cauHinhChotSale(kho.cauHinh, nguong), sua = moTaSua(kho.cauHinh, moi);
  if (p.ghi && sua.length && !(await luuCanhBao(db, kho, moi, sua.join('; ').slice(0, 500), 'PC', new Date().toISOString()))) throw new Error('Có người vừa sửa cảnh báo, chạy lại.');
  return { sua, dangBat: moi.ds.filter((a) => a.bat).map(tenCb) };
}
/** Trả nguyên dòng cài đặt đã sao lưu; lúc sao lưu chưa có dòng thì bỏ dòng, cảnh báo về mặc định (tắt). */
export async function traKhoaCanhBao(db: D1Database, cu: KhoaCu, ghi: boolean): Promise<string> {
  if (cu?.key !== CANH_BAO_KEY || (cu.value !== null && typeof cu.value !== 'string')) throw new Error('Tệp sao lưu không đúng.');
  if (ghi) await (cu.value === null ? db.prepare('DELETE FROM app_settings WHERE key=?').bind(CANH_BAO_KEY)
    : db.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(CANH_BAO_KEY, cu.value, new Date().toISOString())).run();
  return cu.value === null ? 'bỏ cài đặt cảnh báo, mọi cảnh báo về tắt' : 'cài đặt cảnh báo như lúc sao lưu';
}
