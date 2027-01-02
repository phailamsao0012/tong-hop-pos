// Khuôn ảnh voucher điện tử. Chỗ đặt tên khách, mã và QR (app/voucher-dien-tu-anh.tsx) tính theo khổ hình này.
export const RONG = 1080, CAO = 1720;
/** Bề rộng gần đúng của chữ đậm Be Vietnam Pro, theo cỡ chữ. Tính dư một chút để không bao giờ chạm vào mã. */
const rong = (s: string) => Array.from(s.normalize('NFC')).reduce((t, c) => t + (/[mwMW]/.test(c) ? 0.95 : /[\p{Lu}]/u.test(c) ? 0.75 : /[iljtfrI .,'-]/.test(c) ? 0.4 : 0.62), 0);
/** Tên dài thì bỏ bớt ở giữa, giữ họ và tên gọi; vẫn dài thì cắt đuôi. */
export function tenGon(ten: string, toiDa: number): string {
  const t = ten.replace(/\s+/g, ' ').trim(), chu = t.split(' ');
  if (rong(t) <= toiDa) return t;
  for (let giu = Math.min(chu.length - 2, 4); giu >= 1; giu--) { const x = `${chu[0]} … ${chu.slice(-giu).join(' ')}`; if (rong(x) <= toiDa) return x; }
  let x = '';
  for (const c of t) { if (rong(`${x}${c}…`) > toiDa) break; x += c; }
  return `${x.trim()}…`;
}
