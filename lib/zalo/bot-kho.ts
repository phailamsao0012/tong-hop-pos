// Đọc và ghi cài đặt từng bot ở app_settings (lib/chat/bot-cai-dat.ts). Đọc lỗi thì dùng mặc định: thà gửi như cũ còn hơn mất báo cáo.
import { BOT_CAI_DAT_KEY, BOT_DA_GUI_KEY, BOT_IM_KEY, botIm, docCaiDat, docDaGui, docIm, themLanGui, type BotCaiDatMap, type DaGui, type LuotGui } from '@/lib/chat/bot-cai-dat';

const doc = (db: D1Database, key: string) => db.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
export const loadBotCaiDat = (db: D1Database): Promise<BotCaiDatMap> =>
  Promise.resolve().then(() => doc(db, BOT_CAI_DAT_KEY)).then((r) => docCaiDat(r?.value), (e) => { console.error('bot cai dat: đọc lỗi, dùng mặc định', e instanceof Error ? e.message : e); return docCaiDat(null); });
/** Đang tạm im tới lúc nào (null = không im). Đọc lỗi thì coi như không im. */
export const loadIm = (db: D1Database, now = Date.now()): Promise<string | null> =>
  Promise.resolve().then(() => doc(db, BOT_IM_KEY)).then((r) => docIm(r?.value, now), (e) => { console.error('bot im: đọc lỗi, coi như không im', e instanceof Error ? e.message : e); return null; });
/** Cài đặt lúc gửi: đang tạm im thì mọi bot coi như tắt. Trang cài đặt dùng loadBotCaiDat để thấy đúng bản đã lưu. */
export async function loadBotChay(db: D1Database, now = Date.now()): Promise<BotCaiDatMap> {
  const [map, im] = await Promise.all([loadBotCaiDat(db), loadIm(db, now)]);
  return im ? botIm(map) : map;
}
export const loadDaGui = async (db: D1Database): Promise<DaGui> => docDaGui((await doc(db, BOT_DA_GUI_KEY).catch(() => null))?.value);
/** Ghi sổ các lần đã gửi (mỗi bot giữ 12 lần gần nhất). Chỉ để xem ở trang cài đặt nên lỗi thì bỏ qua. */
export async function ghiDaGui(db: D1Database, luot: LuotGui[], now: number) {
  if (!luot.length) return;
  try {
    const at = new Date(now).toISOString();
    await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
      .bind(BOT_DA_GUI_KEY, JSON.stringify(themLanGui(await loadDaGui(db), luot, at)), at).run();
  } catch (e) { console.error('bot da gui: ghi sổ lỗi', e instanceof Error ? e.message : e); }
}
