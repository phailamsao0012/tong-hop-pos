/** Bấm một viên POS. Đang "Tất cả" (chỉ viên Tất cả sáng) thì bấm một POS là xem riêng POS đó, không phải bỏ nó ra
 *  (30/12/2026: bấm một POS mà vẫn cộng sáu POS còn lại). Đã lọc rồi thì bấm để thêm hoặc bớt, luôn giữ ít nhất một. */
export function bamVien(id: string, dang: string[], tatCa: boolean): string[] {
  if (tatCa) return [id];
  if (!dang.includes(id)) return [...dang, id];
  return dang.length > 1 ? dang.filter((x) => x !== id) : dang;
}
