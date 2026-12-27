// Hồ sơ nhân sự tính trực tiếp là câu đọc nặng (đo 04/12/2026: 7–8 phút khi chưa có bản tính sẵn). Hai lần tính chạy song song
// chiếm hết luồng đọc, mọi trang khác phải xếp hàng. Lane này cho chạy MỘT lần tính mỗi lúc trong tiến trình; cùng người, cùng POS
// thì dùng chung một lần tính đang chạy (plan việc tồn 04/12/2026, phần A).
// Lần tính ở đây không bao giờ nhường (lib/shared/query-priority.ts): người tới sau phải chờ nó xong mới tới lượt mình.
import { khongNhuong } from '@/lib/shared/query-priority';

export function createLane() {
  const inflight = new Map<string, Promise<unknown>>();
  let tail: Promise<unknown> = Promise.resolve();
  return function lane<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const hit = inflight.get(key);
    if (hit) return hit as Promise<T>;
    const chay = () => khongNhuong(fn);
    const run = tail.then(chay, chay);
    tail = run.then(() => undefined, () => undefined);
    inflight.set(key, run);
    void run.then(() => inflight.delete(key), () => inflight.delete(key));
    return run;
  };
}

/** Lane dùng chung cho route hồ sơ. */
export const profileLane = createLane();
