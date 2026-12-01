// POS đang chọn lưu trong trình duyệt (app/pos-store.ts). 01/12/2026 thêm 2 POS: trước đây chọn "Tất cả" lưu nguyên danh sách 6 mã,
// nên người đã lưu đủ 6 POS cũ sẽ bị kẹt ở 6/8 POS và không thấy 2 POS mới. Nay "Tất cả" lưu là 'all' (thêm POS về sau tự có),
// và danh sách đúng đủ 6 POS cũ đọc từ khoá lưu cũ (bản trước 01/12/2026) được hiểu là "Tất cả". Khoá mới thì giữ nguyên lựa chọn.
export const POS_BEFORE_0112 = ['sieu-vo-gao', 'mgt-apex', 'thuy-san', 'bio-nano', 'megaroot', 'oxytetra'] as const;

/** Đọc giá trị đã lưu: 'all' hoặc mảng mã POS. Không hợp lệ / rỗng thì trả `all`. Giữ thứ tự của `all`.
 * legacy = giá trị đọc từ khoá lưu cũ (trước 01/12/2026): đủ đúng 6 POS cũ nghĩa là "Tất cả". */
export function restoreSavedPos(saved: unknown, all: readonly string[], legacy = false): string[] {
  if (saved === 'all' || !Array.isArray(saved)) return [...all];
  const ids = new Set(saved.filter((x): x is string => typeof x === 'string' && all.includes(x)));
  if (!ids.size) return [...all];
  if (legacy && ids.size === POS_BEFORE_0112.length && POS_BEFORE_0112.every((id) => ids.has(id))) return [...all];
  return all.filter((id) => ids.has(id));
}

/** Giá trị để lưu: đủ mọi POS thì 'all', còn lại là mảng mã. */
export const savedPosValue = (current: readonly string[], all: readonly string[]): 'all' | string[] =>
  all.every((id) => current.includes(id)) ? 'all' : [...current];
