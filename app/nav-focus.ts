'use client';

// Bấm một số ở Tổng quan POS thì sang trang đã có (anh Vũ 08/10/2026: "ấn vào nó phải đẩy đến trang thông tin"), rồi cuộn tới đúng
// khối tính ra số đó và nháy viền. Trang đích chỉ cần gắn id cho khối (KpiCard / ChartCard có prop id). Kỳ và POS là bộ lọc chung nên giữ nguyên.
import { motionOK } from './ui/motion';

let hints: Record<string, { value: string; at: number }> = {};
/**
 * Gợi ý cho trang đích (ví dụ cách xem mặc định, ngày và trạng thái cần lọc). Còn hiệu lực 8 giây sau khi bấm: trang đích có thể dựng
 * lại vài lần lúc mở (tải lười, chờ quyền) nên không xoá khi đọc; quá hạn thì lần mở sau không bị lọc theo cú bấm cũ.
 */
export function takeNavHint(key: string): string | undefined { const h = hints[key]; return h && Date.now() - h.at < 8000 ? h.value : undefined; }

/** Đọc rồi xoá gợi ý (việc chỉ được làm một lần, ví dụ tự gửi câu Hỏi AI từ Ô Tìm mọi thứ). */
export function takeNavHintOnce(key: string): string | undefined { const v = takeNavHint(key); if (key in hints) { const { [key]: _drop, ...rest } = hints; hints = rest; } return v; }

/** Ghi gợi ý cho trang sắp mở (hết hiệu lực sau 8 giây, xem takeNavHint); dùng cả khi trang đích không có khối để cuộn tới. */
export function setNavHint(hint: Record<string, string>) {
  const at = Date.now();
  hints = { ...hints, ...Object.fromEntries(Object.entries(hint).map(([k, value]) => [k, { value, at }])) };
}

/** Chờ phần tử #id có mặt và tải xong (trang mới mở còn đang lấy số), cuộn tới giữa màn hình và nháy viền 2 giây. */
export function focusAfterNav(id: string, hint?: Record<string, string>) {
  if (hint) setNavHint(hint);
  const started = Date.now();
  const tick = () => {
    const el = document.getElementById(id);
    if (el && !el.classList.contains('is-loading')) {
      // Khối cao hơn màn thì cuộn sát đầu khối, chừa chỗ cho thanh trên đang dính (kiểm đợt 2, 06/12/2026: đầu khối bị che 24px).
      const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      el.style.scrollMarginTop = `${Math.max(0, Math.round(top)) + 12}px`;
      el.scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: el.offsetHeight > window.innerHeight * 0.7 ? 'start' : 'center' });
      el.classList.add('nav-flash');
      window.setTimeout(() => el.classList.remove('nav-flash'), 2400);
      return;
    }
    if (Date.now() - started < 15000) window.setTimeout(tick, 200);
  };
  window.setTimeout(tick, 250);
}
