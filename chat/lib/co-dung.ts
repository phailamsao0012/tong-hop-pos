// File cờ tự tắt của máy chủ nhắn tin (22/12/2026): đổi bản mà không phải tắt tiến trình bằng quyền quản trị Windows.
// Cách đổi: trỏ chay-chat sang bản mới, chạy lại vòng lặp, rồi tạo file cờ → bản cũ đóng gọn và thoát, vòng lặp mở bản mới.
import { existsSync, rmSync } from 'node:fs';

/** Gọi sau khi đã nghe được cổng: cờ còn sót từ trước thì bỏ. Từ đó, thấy cờ thì xoá cờ rồi dừng; không xoá được thì không dừng (tránh dừng lặp mãi). Trả hàm thôi canh. */
export function canhCoDung(file: string, stop: () => void, everyMs = 2000): () => void {
  const xoa = () => { try { rmSync(file, { force: true }); return !existsSync(file); } catch { return false; } };
  xoa();
  const timer = setInterval(() => {
    if (!existsSync(file) || !xoa()) return;
    clearInterval(timer);
    stop();
  }, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
