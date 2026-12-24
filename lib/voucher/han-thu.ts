// Chống dò mã voucher (24/12/2026). Danh sách tờ cho mọi người có trang thấy 3 ký tự cuối, nên chỉ còn 3 ký tự phải đoán: không giới hạn số
// lần thử thì một đoạn lệnh nhỏ ra được mã đủ trong vài giây. Đếm lượt sai theo tài khoản, trong bộ nhớ của tiến trình web (trên PC là một
// tiến trình duy nhất). Chủ hệ thống và giám đốc vốn thấy đủ mã nên không đếm.
// Tra số điện thoại đếm riêng: web chỉ che số còn 3 chữ số cuối, dò trúng số thì ra mã đủ. Tra khách không có tờ là chuyện thường nên trần cao hơn.

/** Quá chừng này lượt sai thì nghỉ: trong 10 phút, và trong 24 giờ. */
export const SAI_10_PHUT = 20, SAI_MOT_NGAY = 60, SO_10_PHUT = 40, SO_MOT_NGAY = 300;
export type SoDem = 'ma' | 'sdt';
const TRAN: Record<SoDem, [number, number]> = { ma: [SAI_10_PHUT, SAI_MOT_NGAY], sdt: [SO_10_PHUT, SO_MOT_NGAY] };
const PHUT = 60000, NGAY = 24 * 60 * PHUT;
const luot = new Map<string, number[]>();

const con = (khoa: string, now: number) => (luot.get(khoa) ?? []).filter((t) => now - t < NGAY);
/** Còn phải chờ bao nhiêu phút nữa; 0 = thử tiếp được. */
export function phaiCho(ai: string, now = Date.now(), so: SoDem = 'ma'): number {
  const [ngan, ngay] = TRAN[so], ds = con(`${so}:${ai}`, now), gan = ds.filter((t) => now - t < 10 * PHUT);
  const toi = Math.max(ds.length >= ngay ? ds[ds.length - ngay] + NGAY : 0, gan.length >= ngan ? gan[gan.length - ngan] + 10 * PHUT : 0);
  return toi > now ? Math.ceil((toi - now) / PHUT) : 0;
}
/** Ghi `luotSai` lượt sai (một câu thử được nhiều mã là nhiều lượt). */
export function ghiSai(ai: string, luotSai = 1, now = Date.now(), so: SoDem = 'ma'): void {
  const khoa = `${so}:${ai}`, ngay = TRAN[so][1], ds = con(khoa, now);
  for (let i = 0; i < Math.min(luotSai, ngay); i++) ds.push(now);
  luot.set(khoa, ds.slice(-ngay));
  if (luot.size > 500) for (const k of luot.keys()) if (!con(k, now).length) luot.delete(k);
}
/** Cho bài kiểm. */
export const xoaHanThu = () => luot.clear();
