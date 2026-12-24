// Vùng hình đưa vào bộ đọc QR của nút Quét voucher (24/12/2026). QR in chỉ 13 mm: thu nhỏ cả khung hình thì ô QR vỡ, nên lượt chẵn đọc giữa khung
// ở đúng độ nét của camera, lượt lẻ đọc cả ô vuông đang hiện (tờ đưa sát hoặc lệch giữa).
export const CANH_DOC = 640;
export type Vung = { x: number; y: number; canh: number; ra: number };

/** Ô vuông cần cắt từ khung hình rong x cao, và cạnh hình đưa vào bộ đọc. */
export function vungDoc(rong: number, cao: number, luot: number): Vung {
  const het = Math.min(rong, cao), canh = luot % 2 === 0 ? Math.min(het, CANH_DOC) : het;
  return { x: Math.round((rong - canh) / 2), y: Math.round((cao - canh) / 2), canh, ra: Math.min(canh, CANH_DOC) };
}

/** Ảnh chụp: thử cả ảnh thu nhỏ, rồi từng ô lớn ở độ nét gốc (ô chồng nhau một nửa để QR không bị cắt đôi). */
export function vungAnh(rong: number, cao: number, toi = 1400): { x: number; y: number; rong: number; cao: number; tyLe: number }[] {
  const ca = { x: 0, y: 0, rong, cao, tyLe: Math.min(1, toi / Math.max(rong, cao)) };
  if (ca.tyLe === 1) return [ca];
  const o = Math.min(toi, rong, cao), buoc = (dai: number) => { const n = Math.max(1, Math.ceil((dai - o) / (o / 2)) + 1); return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : Math.round((i * (dai - o)) / (n - 1)))); };
  const giua = (v: number, dai: number) => Math.abs(v + o / 2 - dai / 2);
  return [ca, ...buoc(rong).flatMap((x) => buoc(cao).map((y) => ({ x, y, rong: o, cao: o, tyLe: 1 }))).sort((a, b) => giua(a.x, rong) + giua(a.y, cao) - giua(b.x, rong) - giua(b.y, cao))];
}

/** QR của tờ voucher chỉ chứa mã. Đường link hay đoạn chữ dài là QR của thứ khác. */
export const laQrVoucher = (chu: string) => { const s = chu.trim(); return s.length >= 6 && s.length <= 40 && !/[:/?=&@]/.test(s); };
