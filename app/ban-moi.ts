// Tab đang mở tự nhận bản mới (27/12/2026, plan docs/plans/2026-12-27-nguoi-xem-truoc, phần C).
// Sau mỗi lần lên bản, tab mở từ trước vẫn chạy mã trang cũ cho tới khi người dùng tự tải lại. Đo 26/12: một tab mở từ chiều vẫn bắn
// 7 tới 8 lượt gọi mỗi lần đổi POS sau khi bản sửa (còn 2 lượt) đã lên được hai giờ; tệp mã của bản cũ cũng không còn trên máy chủ.
// Máy chủ PC gắn mã bản build vào mọi trả lời /api/ (header x-thp-ban, pc/server.ts). Trang nhớ mã đầu tiên nó thấy; thấy mã khác là
// đã có bản mới. Khi đó: lần đổi trang kế tiếp đi bằng một lượt tải trang đầy đủ; tab để yên 10 phút thì tự tải lại tại chỗ.
// Không có header (Cloudflare, máy thử, máy chủ chat) thì không làm gì. Phần này không import React hay DOM: test được bằng node.

export const BAN_HEADER = 'x-thp-ban';
/** Có bản mới và tab không ai chạm vào chừng này thì tự tải lại tại chỗ. */
export const BAN_IDLE_MS = 10 * 60000;
/** Hai lượt tự tải lại của một tab cách nhau ít nhất chừng này: có gì sai cũng không tải lại liên tục. */
export const BAN_GAP_MS = 5 * 60000;

/** Sổ theo dõi mã bản của một tab. */
export function taoTheoDoiBan() {
  let cuaToi = '', moi = '';
  return {
    /** Ghi mã bản máy chủ vừa trả. Mã đầu tiên thấy sau khi tải trang là mã của trang này; máy chủ quay về đúng mã đó thì hết "có bản mới". */
    ghi(ma: string | null | undefined) {
      if (!ma) return;
      if (!cuaToi) { cuaToi = ma; return; }
      moi = ma === cuaToi ? '' : ma;
    },
    coBanMoi: () => moi !== '',
  };
}
/** Sổ của tab này (app/api-fetch.ts ghi, app/dashboard.tsx đọc). */
export const banMoi = taoTheoDoiBan();

export type TinhTrangTab = {
  coBanMoi: boolean;
  /** Đang trình chiếu: chế độ này không sống qua một lượt tải lại. */
  trinhChieu: boolean;
  /** Lượt tự tải lại gần nhất của tab (ms), null = chưa có. */
  lanTruoc: number | null;
  now: number;
};
const vuaTaiLai = (t: TinhTrangTab) => t.lanTruoc !== null && t.now - t.lanTruoc < BAN_GAP_MS;

/** Đổi trang lúc đã có bản mới: đi tới trang đích bằng một lượt tải trang đầy đủ thay vì đổi tại chỗ. */
export const nenTaiDayDu = (t: TinhTrangTab) => t.coBanMoi && !t.trinhChieu && !vuaTaiLai(t);

/** Tự tải lại tại chỗ: chỉ khi tab để yên đủ lâu, không ai đang gõ, không khung nổi nào mở, và tài khoản không dùng tự khoá màn hình
 *  (tải lại sẽ làm mới mốc "vừa dùng" của khoá, nên tài khoản có tự khoá chỉ nhận bản mới lúc đổi trang). */
export const nenTuTaiLai = (t: TinhTrangTab & { nghiMs: number; dangGo: boolean; khungNoi: boolean; tuKhoa: boolean }) =>
  t.coBanMoi && !t.trinhChieu && !vuaTaiLai(t) && t.nghiMs >= BAN_IDLE_MS && !t.dangGo && !t.khungNoi && !t.tuKhoa;

/** Tệp mã của một trang con không tải được (bản cũ đã bị gỡ khỏi máy chủ sau khi lên bản): tải lại trang, tối đa một lần mỗi BAN_GAP_MS. */
export const nenTaiLaiKhiThieuTep = (t: { lanTruoc: number | null; now: number }) => t.lanTruoc === null || t.now - t.lanTruoc >= BAN_GAP_MS;
