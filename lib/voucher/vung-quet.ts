// Chọn ô QR trong khung hình của nút Quét voucher (24/12/2026). Hàm thuần, để thử được không cần camera.

/** QR của tờ voucher chỉ chứa mã. Đường link hay đoạn chữ dài là QR của thứ khác. */
export const laQrVoucher = (chu: string) => { const s = chu.trim(); return s.length >= 6 && s.length <= 40 && !/[:/?=&@]/.test(s); };

/** Ô vuông giữa khung hình: đúng phần người quét đang nhìn thấy. */
export function oGiua(rong: number, cao: number): { x: number; y: number; canh: number } {
  const canh = Math.min(rong, cao);
  return { x: Math.round((rong - canh) / 2), y: Math.round((cao - canh) / 2), canh };
}

/** Một QR đọc được: chữ và tâm ô QR (điểm ảnh của khung hình). */
export type QrThay = { chu: string; x: number; y: number };
/**
 * Trong khung có nhiều QR (nhiều tờ cạnh nhau, QR in trên bao hàng): lấy QR giống voucher trước, rồi tới ô gần giữa khung nhất.
 * `trongO` = bỏ QR nằm ngoài ô vuông đang nhìn thấy (bộ đọc của Android đọc cả phần khung bị cắt đi).
 */
export function chonQr(ds: readonly QrThay[], rong: number, cao: number, trongO = false): string | null {
  const o = oGiua(rong, cao), xa = (d: QrThay) => Math.hypot(d.x - rong / 2, d.y - cao / 2);
  const co = ds.filter((d) => d.chu && (!trongO || (d.x >= o.x && d.x <= o.x + o.canh && d.y >= o.y && d.y <= o.y + o.canh)));
  return [...co].sort((a, b) => Number(laQrVoucher(b.chu)) - Number(laQrVoucher(a.chu)) || xa(a) - xa(b))[0]?.chu ?? null;
}
