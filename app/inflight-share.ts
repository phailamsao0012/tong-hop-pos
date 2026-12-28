// Gộp lượt GET báo cáo trùng URL đang chạy (nhanh như Pancake A4, anh Vũ duyệt 09/12/2026): nhiều khối trên một trang (hay hai trang
// cùng mở) hỏi cùng một URL Tổng quan thì chỉ gửi một request, mỗi nơi nhận bản sao của cùng câu trả lời.
// Người gọi huỷ (đổi bộ lọc, rời trang) chỉ huỷ phần chờ của mình; request chung vẫn chạy cho những nơi còn chờ.
// Không import DOM / React để test chạy được trên Node.

export function shareInflight(run: (url: string) => Promise<Response>) {
  const running = new Map<string, Promise<Response>>();
  return {
    fetch(url: string, signal: AbortSignal | null): Promise<Response> {
      let shared = running.get(url);
      if (!shared) {
        shared = run(url).finally(() => { running.delete(url); });
        running.set(url, shared);
      }
      const mine = shared.then((r) => r.clone());
      if (!signal) return mine;
      if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Đã hủy.', 'AbortError'));
      return new Promise<Response>((resolve, reject) => {
        const onAbort = () => reject(signal.reason ?? new DOMException('Đã hủy.', 'AbortError'));
        signal.addEventListener('abort', onAbort, { once: true });
        mine.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
      });
    },
    size: () => running.size,
  };
}
