// Đọc số gõ tay ở mục Lương (28/12/2026): "6tr", "6,5 triệu", "6.000.000", "1,5%". Không hiểu thì null, không đoán.
export function docTien(chu: string): number | null {
  const s = chu.trim().toLowerCase().replace(/\s*(₫|đồng|đ)$/, '').trim();
  const q = /^(\d+(?:[.,]\d+)?)\s*(tr|triệu|trieu|k|nghìn|ngàn)$/.exec(s);
  if (q) return Math.round(Number(q[1].replace(',', '.')) * (q[2].startsWith('tr') ? 1_000_000 : 1000));
  // Dấu chấm, phẩy, cách chỉ được làm dấu ngăn nghìn; "6,5" không rõ đơn vị thì không nhận.
  if (!/^\d+$|^\d{1,3}([.,\s]\d{3})+$/.test(s)) return null;
  return Number(s.replace(/\D/g, ''));
}
export function docPhan(chu: string, max = 100): number | null {
  const s = chu.trim().replace(/\s*%$/, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s) * 1000) / 1000;
  return n <= max ? n : null;
}
/** Ô "Doanh số từ ... triệu" (30/12/2026): "100", "62,5" là triệu; "100tr" hay đủ số "100.000.000" cũng hiểu. */
export function docTrieu(chu: string): number | null {
  const s = chu.trim();
  if (/^\d{1,5}([.,]\d{1,2})?$/.test(s)) return Math.round(Number(s.replace(',', '.')) * 1_000_000);
  const n = docTien(s);
  return n === null ? null : /[a-zđ]/i.test(s) || n >= 100_000 ? n : n * 1_000_000;
}
