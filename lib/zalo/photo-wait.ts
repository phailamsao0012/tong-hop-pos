// Ảnh báo cáo sếp chưa gửi được thì chờ, không gửi bản chữ thay ảnh (anh Vũ 20/11/2026: "gửi chậm hoặc không kịp thì chờ có ảnh mới gửi").
// 20/11 đường hầm chết từ 2h tới 14h, Zalo không tải được ảnh, báo cáo 8h và 12h chỉ còn chữ.
// Hàng chờ nằm trong một dòng app_settings (không thêm bảng): mỗi lượt cron (mỗi phút) thử lại ảnh nào đã chờ đủ 2 phút; gửi được thì bỏ khỏi hàng.
// Quá 60 phút vẫn không được thì nhắn một tin ngắn, không kèm số. Ghi hàng bằng câu UPDATE có điều kiện giá trị cũ, nên hai lượt cron chạy chồng
// không gửi trùng; web khởi động lại giữa chừng thì hàng vẫn còn.
// Người nhận trong app nhận báo cáo dạng thẻ (anh Vũ 22/12/2026: "báo cáo giờ t không muốn là ảnh"), nên lúc gửi lại cũng gửi thẻ trước, thẻ không được mới tới ảnh (25/12/2026).

import type { BotId } from '@/lib/chat/bot';
import type { BaoCao } from '@/lib/chat/the-bao-cao';

export const PHOTO_WAIT_KEY = 'zalo_photo_wait_v1';
export const PHOTO_RETRY_MS = 2 * 60000;
export const PHOTO_GIVE_UP_MS = 60 * 60000;

/** Một ảnh đang chờ gửi: imageId là mã ảnh đã lưu (lib/zalo/morning-store.ts), first = lúc lẽ ra gửi, last = lần thử gần nhất. */
export type PhotoWait = { imageId: string; chatId: string; caption: string; label: string; first: number; last: number; tries: number; /** Bot gửi trong app (lib/chat/bot.ts). */ bot?: BotId;
  /** Các thẻ còn phải gửi của báo cáo này (người nhận trong app). */ the?: BaoCao[];
  /** Các trang ảnh sau của cùng báo cáo: chỉ gửi khi thẻ không được mà phải dùng ảnh. */ sau?: { imageId: string; caption: string }[];
  /** Tin ghi vào tab Chat khi đã tới tay (leader, nhân viên; tin cho sếp không ghi). */ ghi?: { contactId: string; body: string } };
export type PhotoSender = (chatId: string, photoUrl: string, caption: string, bot?: BotId) => Promise<boolean>;
export type TextSender = (chatId: string, text: string, bot?: BotId) => Promise<unknown>;
export type CardSender = (chatId: string, b: BaoCao) => Promise<boolean>;

const parse = (s: string | null | undefined): PhotoWait[] => {
  try { const v = s ? JSON.parse(s) as unknown : []; return Array.isArray(v) ? v as PhotoWait[] : []; } catch { return []; }
};
async function read(db: D1Database) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(PHOTO_WAIT_KEY).first<{ value: string }>();
  return { raw: row?.value ?? null, list: parse(row?.value) };
}
/** Ghi hàng mới nếu hàng chưa bị lượt khác đổi; trả về false khi đã bị đổi (lượt này bỏ qua, lượt sau làm tiếp). */
async function swap(db: D1Database, raw: string | null, list: PhotoWait[], now: number) {
  const value = JSON.stringify(list), at = new Date(now).toISOString();
  const r = raw === null
    ? await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING').bind(PHOTO_WAIT_KEY, value, at).run()
    : await db.prepare('UPDATE app_settings SET value=?, updated_at=? WHERE key=? AND value=?').bind(value, at, PHOTO_WAIT_KEY, raw).run();
  return Number(r.meta?.changes ?? 0) > 0;
}

/** Đưa một ảnh chưa gửi được vào hàng chờ (cùng ảnh, cùng người thì không thêm lần nữa). false = không ghi được hàng. */
export async function queuePhoto(db: D1Database, item: Omit<PhotoWait, 'last' | 'tries'>, now: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { raw, list } = await read(db);
    if (list.some((x) => x.imageId === item.imageId && x.chatId === item.chatId)) return true;
    if (await swap(db, raw, [...list, { ...item, last: now, tries: 1 }], now)) {
      console.error(`zalo photo wait: giữ ${item.the?.length ? 'thẻ' : 'ảnh'} ${item.label} để gửi lại`);
      return true;
    }
  }
  console.error('zalo photo wait: không ghi được hàng chờ');
  return false;
}

/** Lượt cron: thử lại các ảnh đã chờ đủ 2 phút; quá 60 phút thì nhắn tin ngắn rồi bỏ. Trả về số báo cáo gửi được.
 *  card: gửi thẻ vào app; xong: gọi khi một báo cáo đã tới tay. */
export async function retryWaitingPhotos(db: D1Database, now: number, photo: PhotoSender, text: TextSender, photoUrl: (imageId: string) => string, card?: CardSender, xong?: (x: PhotoWait, kieu: 'the' | 'anh') => Promise<unknown>) {
  const { raw, list } = await read(db);
  if (!list.length) return 0;
  const due = list.filter((x) => now - x.last >= PHOTO_RETRY_MS);
  if (!due.length) return 0;
  // Nhận việc trước khi gửi (đặt last = now): lượt cron chạy chồng thấy chưa đủ 2 phút nên không gửi trùng.
  const claimed = list.map((x) => (due.includes(x) ? { ...x, last: now, tries: x.tries + 1 } : x));
  if (!await swap(db, raw, claimed, now)) return 0;
  const done = new Set<PhotoWait>(), them: PhotoWait[] = [], conThe = new Map<string, BaoCao[]>(), khoa = (x: PhotoWait) => `${x.imageId} ${x.chatId}`;
  let ok = 0;
  for (const x of due) {
    const key = claimed.find((y) => y.imageId === x.imageId && y.chatId === x.chatId)!;
    if (now - x.first >= PHOTO_GIVE_UP_MS) {
      try { await text(x.chatId, `Báo cáo ${x.label} chưa gửi được${x.the?.length ? '' : ' ảnh'}, em đang kiểm.`, x.bot); } catch { console.error('zalo photo wait: nhắn báo lỗi không được'); }
      console.error(`zalo photo wait: bỏ ảnh ${x.label} sau ${x.tries} lần thử`);
      done.add(key);
      continue;
    }
    const the = x.the ?? [];
    let den = false, gui = 0;
    if (card && the.length) {
      while (gui < the.length && await card(x.chatId, the[gui]).catch(() => false)) gui++;
      den = gui === the.length;
      // Tới được một phần: lần sau chỉ gửi các thẻ còn lại.
      if (!den && gui) conThe.set(khoa(x), the.slice(gui));
    }
    // Thẻ không được mà ảnh được nghĩa là máy chủ chat không nhận thẻ đó: ảnh có đủ mọi phần nên coi như xong, còn trang sau thì đưa vào hàng để lượt sau gửi.
    const kieu = den ? 'thẻ' : 'ảnh';
    if (!den && (den = await photo(x.chatId, photoUrl(x.imageId), x.caption, x.bot)))
      for (const t of x.sau ?? []) them.push({ imageId: t.imageId, chatId: x.chatId, caption: t.caption, label: x.label, first: x.first, last: 0, tries: 0, ...(x.bot ? { bot: x.bot } : {}), ...(x.ghi ? { ghi: { ...x.ghi, body: `[Ảnh ${x.label}]\n${t.caption}` } } : {}) });
    if (den) { ok++; done.add(key); console.log(`zalo photo wait: đã gửi ${kieu} ${x.label} (lần ${x.tries + 1})`); await xong?.(x, kieu === 'thẻ' ? 'the' : 'anh'); }
  }
  if (done.size || conThe.size) {
    // Bỏ các ảnh đã xong khỏi hàng; hàng có thể vừa được thêm ảnh mới nên đọc lại trước khi ghi.
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await read(db);
      const rest = cur.list.filter((x) => ![...done].some((d) => d.imageId === x.imageId && d.chatId === x.chatId))
        .map((x) => (conThe.has(khoa(x)) ? { ...x, the: conThe.get(khoa(x)) } : x)).concat(them);
      if (await swap(db, cur.raw, rest, now)) break;
    }
  }
  return ok;
}
