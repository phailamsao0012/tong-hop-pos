/** Cột "Bộ phận" chỉ hiện khi bảng thật sự trộn nhiều bộ phận (anh Vũ 16/12/2026: "ở đây ai cũng là cskh cả, nên bộ phận để làm gì").
 *  Đếm các bộ phận khác nhau (bỏ ô trống); từ 2 trở lên mới hiện. Chỗ trống dành cho tên. */
export function hasMixedDept(rows: readonly { department?: string | null }[]): boolean {
  const seen = new Set<string>();
  for (const r of rows) {
    const d = r.department?.trim();
    if (d) seen.add(d.toLowerCase());
    if (seen.size > 1) return true;
  }
  return false;
}
