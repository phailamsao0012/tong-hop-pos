// Phần thuần của nút Quét voucher và các ô gõ mã (24/12/2026): chọn ô QR trong khung hình, nhận ra chữ của voucher. Thử được không cần camera.

const DAI_MA = 6;
/**
 * QR của tờ voucher chứa đúng chữ của mã: phần đầu của một bộ rồi 6 ký tự, hoặc chỉ 6 ký tự có cả chữ lẫn số. `dau` = phần đầu của các bộ ("XX-YY-").
 * Mã vận đơn dán trên gói hàng, đường link, số điện thoại là QR của thứ khác: chỉ nhắc rồi quét tiếp.
 */
export function laQrVoucher(chu: string, dau: readonly string[]): boolean {
  const s = chu.trim().toUpperCase(), d = dau.find((x) => s.startsWith(x.toUpperCase())), ma = d ? s.slice(d.length) : s;
  return ma.length === DAI_MA && /^[A-Z0-9]+$/.test(ma) && /\d/.test(ma) && /[A-Z]/.test(ma);
}

/**
 * Súng quét gõ vào ô đang đứng: ô số đơn mà có lẫn một mã voucher thì tách hai thứ ra. null = không có mã nào.
 * Súng gõ từng chữ một: số đơn rồi tới đoạn đầu của phần đầu mã ("2001XX") thì đợi gõ tiếp, chưa phải mã 6 ký tự.
 */
export function tachMa(chu: string, dau: readonly string[]): { ma: string; don: string } | null {
  const do_ = /^\s*\d{3,}([A-Za-z][A-Za-z0-9]*)$/.exec(chu)?.[1].toUpperCase();
  if (do_ && dau.some((d) => d.toUpperCase().startsWith(do_))) return null;
  if (laQrVoucher(chu, dau)) return { ma: chu.trim(), don: '' };
  const hoa = chu.toUpperCase(), i = Math.max(-1, ...dau.map((d) => hoa.lastIndexOf(d.toUpperCase())));
  return i > 0 && laQrVoucher(chu.slice(i), dau) ? { ma: chu.slice(i).trim(), don: chu.slice(0, i).trim() } : null;
}
/** Số đơn quét nhầm vào ô mã: chỉ có chữ số, hoặc đường dẫn đơn Pancake. */
export const laSoDon = (chu: string) => /^\s*#?\d{3,}\s*$/.test(chu) || /[?&]order_id=/.test(chu);

/**
 * Đủ chữ để hỏi máy chủ chưa. 2 = đủ: 6 ký tự cuối của mã, hoặc đủ số điện thoại. 0 = chưa đủ, đợi gõ tiếp, khỏi báo sai giữa chừng.
 * Bộ gõ tiếng Việt gộp phím thành dấu nên mã ngắn đi ("R9J3UX" thành "R9J3Ũ"): có chữ mang dấu thì từ 3 ký tự là 1, đủ hay chưa chỉ người gõ biết.
 * Tự hỏi giữa chừng thì mỗi đoạn gõ dở là một lượt sai, gõ đúng mã mà vẫn bị khoá.
 */
export function mucGo(q: string, dau: readonly string[]): 0 | 1 | 2 {
  const s = q.normalize('NFC').trim(), gon = (x: string) => x.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase();
  if (/^[\d\s.+-]+$/.test(s)) return s.replace(/\D/g, '').length >= 9 ? 2 : 0;
  const lien = gon(s), d = dau.map(gon).find((x) => x && lien.startsWith(x)), ma = d ? lien.slice(d.length) : gon(s.split('-').pop() ?? '');
  return ma.length >= DAI_MA ? 2 : ma.length >= 3 && /[^A-Z0-9]/.test(ma) ? 1 : 0;
}
export const duGo = (q: string, dau: readonly string[]) => mucGo(q, dau) > 0;

/** Ô vuông giữa khung hình: đúng phần người quét đang nhìn thấy. */
export function oGiua(rong: number, cao: number): { x: number; y: number; canh: number } {
  const canh = Math.min(rong, cao);
  return { x: Math.round((rong - canh) / 2), y: Math.round((cao - canh) / 2), canh };
}

/** Một QR đọc được: chữ và tâm ô QR (điểm ảnh của khung hình). */
export type QrThay = { chu: string; x: number; y: number };
/**
 * Trong khung có nhiều QR (nhiều tờ cạnh nhau, QR in trên bao hàng): lấy QR của voucher trước, rồi tới ô gần giữa khung nhất.
 * `trongO` = bỏ QR nằm ngoài ô vuông đang nhìn thấy (bộ đọc của Android đọc cả phần khung bị cắt đi).
 */
export function chonQr(ds: readonly QrThay[], rong: number, cao: number, dau: readonly string[], trongO = false): string | null {
  const o = oGiua(rong, cao), xa = (d: QrThay) => Math.hypot(d.x - rong / 2, d.y - cao / 2);
  const co = ds.filter((d) => d.chu && (!trongO || (d.x >= o.x && d.x <= o.x + o.canh && d.y >= o.y && d.y <= o.y + o.canh)));
  return [...co].sort((a, b) => Number(laQrVoucher(b.chu, dau)) - Number(laQrVoucher(a.chu, dau)) || xa(a) - xa(b))[0]?.chu ?? null;
}
