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
  const scroll = (el: HTMLElement, smooth: boolean) => {
    // Khối cao hơn màn thì cuộn sát đầu khối, chừa chỗ cho thanh trên đang dính (kiểm đợt 2, 06/12/2026: đầu khối bị che 24px).
    const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    el.style.scrollMarginTop = `${Math.max(0, Math.round(top)) + 12}px`;
    el.scrollIntoView({ behavior: smooth && motionOK() ? 'smooth' : 'auto', block: el.offsetHeight > window.innerHeight * 0.7 ? 'start' : 'center' });
  };
  const tick = () => {
    const el = document.getElementById(id);
    // Khối nằm trong phần đang gập (Điều hành, khung mới G2): mở phần đó rồi chờ lượt sau mới cuộn.
    const gap = el?.closest('[data-gap-closed]');
    if (gap) { gap.dispatchEvent(new Event('thp-gap-open')); window.setTimeout(tick, 200); return; }
    if (el && !el.classList.contains('is-loading')) {
      scroll(el, true);
      el.classList.add('nav-flash');
      window.setTimeout(() => el.classList.remove('nav-flash'), 2400);
      keepInView(el, () => scroll(el, false));
      return;
    }
    if (Date.now() - started < 15000) window.setTimeout(tick, 200);
  };
  window.setTimeout(tick, 250);
}

/** Trang còn đang tải các khối phía trên (trang Marketing) nên khối đích bị đẩy xuống sau khi đã cuộn: trong 3 giây đầu, khối trôi
 *  khỏi màn thì cuộn lại (kiểm đợt 2, 06/12/2026: "xếp hạng marketer" nằm dưới mép màn 1629px). Người dùng tự cuộn hay bấm phím thì thôi. */
function keepInView(el: HTMLElement, again: () => void) {
  let stop = false;
  const quit = () => { stop = true; };
  const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  for (const e of events) window.addEventListener(e, quit, { once: true, passive: true });
  const end = Date.now() + 3000;
  const check = () => {
    if (stop || !el.isConnected) return done();
    const r = el.getBoundingClientRect();
    // Đã cuộn xong (chờ cuộn mượt) mà khối vẫn ngoài màn hoặc chỉ ló một mép: cuộn lại ngay, không mượt.
    if (r.top > window.innerHeight * 0.8 || r.bottom < 80) again();
    if (Date.now() < end) window.setTimeout(check, 300);
    else done();
  };
  const done = () => { for (const e of events) window.removeEventListener(e, quit); };
  window.setTimeout(check, 700);
}
