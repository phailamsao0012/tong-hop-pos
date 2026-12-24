// Chống dò mã voucher (24/12/2026). Danh sách tờ cho mọi người có trang thấy 3 ký tự cuối, nên chỉ còn 3 ký tự phải đoán: không giới hạn số
// lần thử thì một đoạn lệnh nhỏ ra được mã đủ trong vài giây. Đếm lượt sai theo tài khoản, trong bộ nhớ của tiến trình web (trên PC là một
// tiến trình duy nhất). Chủ hệ thống và giám đốc vốn thấy đủ mã nên không đếm.

/** Quá chừng này lượt sai thì nghỉ: trong 10 phút, và trong 24 giờ. */
export const SAI_10_PHUT = 20, SAI_MOT_NGAY = 60;
const PHUT = 60000, NGAY = 24 * 60 * PHUT;
const luot = new Map<string, number[]>();

const con = (ai: string, now: number) => (luot.get(ai) ?? []).filter((t) => now - t < NGAY);
/** Còn phải chờ bao nhiêu phút nữa; 0 = thử tiếp được. */
export function phaiCho(ai: string, now = Date.now()): number {
  const ds = con(ai, now), ngan = ds.filter((t) => now - t < 10 * PHUT);
  const toi = Math.max(ds.length >= SAI_MOT_NGAY ? ds[ds.length - SAI_MOT_NGAY] + NGAY : 0, ngan.length >= SAI_10_PHUT ? ngan[ngan.length - SAI_10_PHUT] + 10 * PHUT : 0);
  return toi > now ? Math.ceil((toi - now) / PHUT) : 0;
}
/** Ghi `so` lượt sai (một câu dán nhiều mã là nhiều lượt). */
export function ghiSai(ai: string, so = 1, now = Date.now()): void {
  const ds = con(ai, now);
  for (let i = 0; i < Math.min(so, SAI_MOT_NGAY); i++) ds.push(now);
  luot.set(ai, ds.slice(-SAI_MOT_NGAY));
  if (luot.size > 500) for (const k of luot.keys()) if (!con(k, now).length) luot.delete(k);
}
/** Cho bài kiểm. */
export const xoaHanThu = () => luot.clear();
