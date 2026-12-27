// Câu "nhường" (27/12/2026, plan docs/plans/2026-12-27-nguoi-xem-truoc). Đo cụm chậm tối 26/12: câu của người đang chờ số xếp
// hàng trên 2 luồng đọc nặng sau lượt làm nóng (20 báo cáo, 36,6 giây) và sau các lượt người xem đã bỏ (đổi bộ lọc khi lượt trước
// chưa xong); chờ luồng ở giữa ~6 giây trong khi câu chỉ chạy 12–32 ms. Ở đây đánh dấu việc "không còn ai chờ kết quả": trên D1 của
// PC (pc/d1.ts) câu của việc đó đứng sau câu của người đang chờ trên cùng luồng, tối đa LOW_MAX_WAIT_MS rồi tới lượt như thường.
// Không bỏ câu nào, không đổi kết quả; chỉ đổi thứ tự chờ của câu đọc. Trên Cloudflare không có tác dụng.
// Kho dùng chung qua globalThis như heavy-query.ts: web (dist/server) và D1 của PC (dist/pc) là hai bản build riêng.
import { AsyncLocalStorage } from 'node:async_hooks';

/** Trả true khi việc đang chạy không còn ai chờ. Luồng đọc hỏi lại mỗi lần chọn câu kế tiếp, nên dấu đổi được giữa chừng. */
export type DauNhuong = () => boolean;

type Kho = AsyncLocalStorage<DauNhuong | undefined>;
let khoDaCo: Kho | undefined;
/** Kho tạo lúc dùng lần đầu, không tạo lúc nạp tệp: tệp này bị kéo vào cả phần dựng cho trình duyệt (qua lib/ops/long-job.ts), nơi
 *  không có gì để đánh dấu; không có lệnh nào chạy lúc nạp thì phần dựng đó bỏ hẳn tệp này. */
function kho(): Kho {
  if (khoDaCo) return khoDaCo;
  const g = globalThis as { [k: symbol]: Kho | undefined }, key = Symbol.for('thp.queryPriority');
  return (khoDaCo = g[key] ??= new AsyncLocalStorage<DauNhuong | undefined>());
}
const LUON: DauNhuong = () => true;

/** Việc không ai chờ (làm nóng báo cáo, tính lại ở nền sau khi đã trả số cũ): mọi câu D1 bên trong là câu nhường. */
export const nhuong = <T>(fn: () => T): T => kho().run(LUON, fn);
/** Như nhuong, nhưng chỉ nhường lúc test() trả true (vd. người xem của request đã rời). */
export const nhuongKhi = <T>(test: DauNhuong, fn: () => T): T => kho().run(test, fn);
/** Bỏ dấu nhường của ngữ cảnh ngoài: dùng cho việc xếp hàng nối nhau, nơi người tới sau phải chờ việc này xong. */
export const khongNhuong = <T>(fn: () => T): T => kho().run(undefined, fn);
/** Dấu nhường của ngữ cảnh hiện tại; undefined = việc thường. */
export const dauNhuong = (): DauNhuong | undefined => kho().getStore();
/** Ngữ cảnh hiện tại có đang nhường không (dấu lỗi thì coi là việc thường). */
export const dangNhuong = (test: DauNhuong | undefined = kho().getStore()): boolean => {
  if (!test) return false;
  try { return test(); } catch { return false; }
};

/** Lượt tính nhiều nơi chờ chung (gộp lượt trùng, tính chung một kỳ, bản lưu báo cáo): chỉ nhường khi MỌI nơi đang chờ nó đều
 *  nhường. Một người đang xem vào chờ chung lượt do việc nền mở thì lượt đó thành việc thường ngay, nên người xem không bao giờ
 *  đứng chờ sau một việc đang nhường. */
export function luotChung() {
  const cho: DauNhuong[] = [];
  let thuong = false, dangHoi = false;
  const test: DauNhuong = () => {
    if (thuong) return false;
    // Hai lượt chờ lẫn nhau (không xảy ra với mã hiện tại): không hỏi vòng.
    if (dangHoi) return true;
    dangHoi = true;
    try { return cho.every((t) => dangNhuong(t)); } finally { dangHoi = false; }
  };
  return {
    /** Ngữ cảnh hiện tại vào chờ lượt này. */
    them() {
      const t = kho().getStore();
      if (!t) thuong = true;
      else if (t !== test && !cho.includes(t)) cho.push(t);
    },
    /** Chạy fn: mọi câu D1 bên trong mang dấu của lượt chung. */
    chay: <T>(fn: () => T): T => kho().run(test, fn),
    /** Cho test: lượt này có đang nhường không. */
    nhuong: test,
  };
}
