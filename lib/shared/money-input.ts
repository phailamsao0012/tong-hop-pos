// Ô nhập tiền KPI (anh Vũ 04/12/2026: "điền có dấu chấm dấu phẩy để biết điền bao nhiêu").
// Gõ số thường thì tự thêm dấu chấm ngăn hàng nghìn: 1234500000 → 1.234.500.000.
// Có chữ (500tr, 1,5 tỷ, 450k) thì để nguyên, vì parseMoney đọc được cả hai dạng.

const group = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

export function groupMoney(v: string) {
  if (!/^[\d.,\s]*$/.test(v)) return v;
  const digits = v.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits ? group.format(Number(digits)) : '';
}

/** Vị trí con trỏ sau khi thêm dấu chấm: đứng sau đúng số chữ số đã có trước con trỏ, không nhảy về cuối. */
export function caretAfterGroup(raw: string, caret: number, formatted: string) {
  if (raw === formatted) return caret;
  if (!/^[\d.,\s]*$/.test(raw)) return caret;
  const before = raw.slice(0, caret).replace(/\D/g, '').replace(/^0+(?=\d)/, '').length;
  if (!before) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) if (/\d/.test(formatted[i]) && ++seen === before) return i + 1;
  return formatted.length;
}
