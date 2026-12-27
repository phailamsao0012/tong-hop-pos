// Gộp lượt GET báo cáo trùng URL đang chạy (nhanh như Pancake A4, anh Vũ duyệt 09/12/2026): nhiều khối trên một trang (hay hai trang
// cùng mở) hỏi cùng một URL Tổng quan thì chỉ gửi một request, mỗi nơi nhận bản sao của cùng câu trả lời.
// Người gọi huỷ (đổi bộ lọc, rời trang) chỉ huỷ phần chờ của mình; request chung vẫn chạy cho những nơi còn chờ.
// 27/12/2026 (plan docs/plans/2026-12-27-nguoi-xem-truoc): không còn nơi nào chờ thì huỷ luôn request chung, để máy chủ biết lượt đó
// đã bị bỏ và nhường lượt mới. Trước đó request chung chạy tới cùng dù không ai chờ: đổi POS 5 lần liền là các lượt cũ vẫn xếp hàng
// trước lượt đang xem. Chờ graceMs rồi mới huỷ: khối này vừa gỡ ra, khối khác gắn vào ngay sau và hỏi đúng URL đó thì dùng tiếp
// request đang chạy. Nơi gọi không đưa signal (không huỷ được) giữ request chạy tới cùng như trước.
// Không import DOM / React để test chạy được trên Node.

/** Không còn ai chờ thì đợi chừng này rồi mới huỷ request chung. */
export const SHARE_GRACE_MS = 100;

const huy = () => new DOMException('Đã hủy.', 'AbortError');

export function shareInflight(run: (url: string, signal: AbortSignal) => Promise<Response>, graceMs = SHARE_GRACE_MS) {
  // waiters: số nơi đang chờ mà huỷ được; pinned: có nơi gọi không đưa signal nên request này không bao giờ bị huỷ.
  type Entry = { shared: Promise<Response>; ac: AbortController; waiters: number; pinned: boolean; timer?: ReturnType<typeof setTimeout> };
  const running = new Map<string, Entry>();
  const start = (url: string) => {
    const entry = { ac: new AbortController(), waiters: 0, pinned: false } as Entry;
    entry.shared = run(url, entry.ac.signal).finally(() => {
      clearTimeout(entry.timer);
      if (running.get(url) === entry) running.delete(url);
    });
    running.set(url, entry);
    return entry;
  };
  return {
    fetch(url: string, signal: AbortSignal | null): Promise<Response> {
      if (signal?.aborted) return Promise.reject(signal.reason ?? huy());
      const entry = running.get(url) ?? start(url);
      clearTimeout(entry.timer);
      const mine = entry.shared.then((r) => r.clone());
      if (!signal) { entry.pinned = true; return mine; }
      entry.waiters += 1;
      return new Promise<Response>((resolve, reject) => {
        let done = false;
        const onAbort = () => {
          if (done) return;
          done = true;
          entry.waiters -= 1;
          reject(signal.reason ?? huy());
          if (entry.waiters > 0 || entry.pinned || running.get(url) !== entry) return;
          // Nơi cuối cùng vừa bỏ: vẫn không ai chờ sau graceMs thì huỷ request chung, gỡ khỏi bảng để nơi tới sau gửi request mới.
          clearTimeout(entry.timer);
          entry.timer = setTimeout(() => {
            if (entry.waiters > 0 || entry.pinned || running.get(url) !== entry) return;
            running.delete(url);
            entry.ac.abort(huy());
          }, graceMs);
        };
        signal.addEventListener('abort', onAbort, { once: true });
        mine.then(resolve, reject).finally(() => { done = true; signal.removeEventListener('abort', onAbort); });
      });
    },
    size: () => running.size,
  };
}
