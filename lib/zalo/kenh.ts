// Kênh gửi báo cáo theo từng người trong danh bạ Zalo (anh Vũ 13/12/2026 "ok chuyển báo cáo sang app").
// app_settings KENH_KEY = { "<id danh bạ>": "app" | "ca_hai" }; không có = "zalo" (mặc định, không đổi ai khác).
// Mọi tin chủ động gửi tới một người (ảnh báo cáo sếp theo giờ, báo cáo team, nhắc quá hạn, nhắc họp, sổ nhắc việc, cảnh báo, tin thử)
// đi qua kenhTextSender / kenhPhotoSender. Trả lời hội thoại Zalo (người nhắn bot) vẫn ở Zalo.
// kenh 'app': gửi vào app (người "Hệ thống" trên máy chủ chat, /noi-bo/gui) tới tài khoản web gắn với người đó;
// app lỗi / người chưa gắn tài khoản → ghi log rồi gửi Zalo để không hụt báo cáo. 'ca_hai': gửi cả hai.
import { callChat } from '@/lib/chat/noi-bo';
import type { BotId } from '@/lib/chat/bot';
import { theCua, type BaoCao } from '@/lib/chat/the-bao-cao';
import { createZaloSender, sendZaloPhoto } from '@/lib/zalo/zalo';
import { duocGuiChuDong } from '@/lib/zalo/han-muc';
import { env } from 'cloudflare:workers';
import { loadTat, locNhanDuoc } from '@/lib/zalo/tat-bot';
import { loadBotCaiDat } from '@/lib/zalo/bot-kho';
import type { BotCaiDatMap } from '@/lib/chat/bot-cai-dat';
import { deliverByKenh, kenhOf, parseKenhMap, toBase64, tomTatOf, KENH_KEY, type Kenh, type KenhMap } from '@/lib/zalo/kenh-ten';

export * from '@/lib/zalo/kenh-ten';

const docKenh = async (db: D1Database): Promise<KenhMap> => parseKenhMap((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KENH_KEY).first<{ value: string }>())?.value ?? null);
/** Đọc lỗi thì coi như chưa ai đổi kênh. */
export const loadKenh = (db: D1Database): Promise<KenhMap> => docKenh(db).catch(() => ({}));

/** Danh bạ dùng để gửi tin chủ động: bot Zalo đang tắt thì chỉ còn người nhận trong app (lib/zalo/tat-bot.ts). Đọc kênh lỗi thì báo lỗi, không coi là không có
 *  ai nhận: báo cáo theo giờ nhờ vậy được làm lại ở lượt sau (lib/zalo/so-moc.ts). */
export async function nguoiNhanDuoc<T extends { id: string; user_id?: string | null; chat_id?: string | null }>(db: D1Database, list: T[]): Promise<T[]> {
  return (await loadTat(db)) ? locNhanDuoc(list, true, await docKenh(db)) : list;
}

/** Ai nhận CHỈ trong app: mỗi loại báo cáo một tin, từ bot của loại đó (anh Vũ 22/12/2026 "Mỗi con báo cáo 1 loại"). Người còn nhận ở Zalo vẫn ghép ảnh để tiết kiệm hạn mức. */
export async function chiNhanApp(db: D1Database): Promise<(c: { id: string }) => boolean> {
  const map = await docKenh(db);
  return (c) => kenhOf(map, c.id) === 'app';
}

/** Gửi một tin vào app qua máy chủ chat (/noi-bo/gui), từ bot `bot` (lib/chat/bot.ts), không có thì từ người "Hệ thống". true khi máy chủ chat nhận. */
export type AppSend = (userId: string, msg: { text?: string; png?: Uint8Array; tomTat?: string; bot?: BotId; /** Thẻ báo cáo thay ảnh (theCua). */ zbs?: unknown }) => Promise<boolean>;
export const sendToApp: AppSend = async (userId, msg) => {
  const out = await callChat<{ ok?: boolean }>('gui', { body: { uid: userId, text: msg.text, png: msg.png ? toBase64(msg.png) : undefined, tomTat: msg.tomTat, bot: msg.bot, zbs: msg.zbs }, timeoutMs: 20000 });
  return out?.status === 200 && out.data.ok === true;
};
type Who = { id: string; user_id: string | null } | null;
type Deps = { db: D1Database; map?: KenhMap; contactOf?: (chatId: string) => Promise<Who>; app?: AppSend; log?: (msg: string) => void };
function resolver(deps: Deps) {
  let map: Promise<KenhMap> | null = deps.map ? Promise.resolve(deps.map) : null;
  const contactOf = deps.contactOf ?? ((chatId: string) => deps.db.prepare('SELECT id,user_id FROM zalo_contacts WHERE chat_id=? AND active=1').bind(chatId).first<{ id: string; user_id: string | null }>());
  return async (chatId: string) => {
    map ??= loadKenh(deps.db);
    const m = await map;
    if (!Object.keys(m).length) return { kenh: 'zalo' as Kenh, who: null };
    const who = await contactOf(chatId).catch(() => null);
    return { kenh: kenhOf(m, who?.id), who };
  };
}

/** Thay createZaloSender cho tin chủ động: (chatId, chữ) → theo kênh của người đó. */
export function kenhTextSender(deps: Deps & { zalo?: (chatId: string, text: string) => Promise<unknown> }, now = Date.now()) {
  // Gần hết hạn mức tháng thì tin chủ động chỉ còn gửi sếp; hết hẳn thì không gửi (lib/zalo/han-muc.ts).
  const gui = createZaloSender(deps.db, now);
  const zalo = deps.zalo ?? (async (chatId: string, text: string) => (await duocGuiChuDong(deps.db, chatId, now)) ? gui(chatId, text) : false);
  const app = deps.app ?? sendToApp, pick = resolver(deps);
  return async (chatId: string, text: string, bot?: BotId) => {
    const { kenh, who } = await pick(chatId);
    return deliverByKenh(kenh, !!who?.user_id, async () => (await zalo(chatId, text)) !== false, () => app(who!.user_id!, { text, tomTat: tomTatOf(text), ...(bot ? { bot } : {}) }), deps.log);
  };
}

/** Thay sendZaloPhoto cho ảnh báo cáo: tải ảnh PNG từ đường ảnh (đã vẽ sẵn) rồi gửi app kèm chữ. Trả true khi tới ít nhất một kênh. */
export function kenhPhotoSender(deps: Deps & { zalo?: (chatId: string, url: string, caption: string) => Promise<boolean>; fetchPng?: (url: string) => Promise<Uint8Array | null> }, now = Date.now()) {
  const zalo = deps.zalo ?? (async (chatId: string, url: string, caption: string) => (await duocGuiChuDong(deps.db, chatId, now)) && sendZaloPhoto(env.ZALO_BOT_TOKEN, chatId, url, caption, deps.db, now));
  const app = deps.app ?? sendToApp, pick = resolver(deps);
  const fetchPng = deps.fetchPng ?? (async (url: string) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
    if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/png')) return null;
    return new Uint8Array(await r.arrayBuffer());
  });
  return async (chatId: string, url: string, caption: string, bot?: BotId) => {
    const { kenh, who } = await pick(chatId);
    return deliverByKenh(kenh, !!who?.user_id, () => zalo(chatId, url, caption), async () => {
      const png = await fetchPng(url).catch(() => null);
      return !!png && app(who!.user_id!, { text: caption || undefined, png, tomTat: tomTatOf(caption), ...(bot ? { bot } : {}) });
    }, deps.log);
  };
}

/** Gửi báo cáo dạng thẻ số (lib/chat/the-bao-cao.ts) cho người chỉ nhận trong app. false: chưa gắn tài khoản, hoặc máy chủ chat không nhận → người gọi gửi ảnh như cũ. */
export function kenhTheSender(deps: Deps) {
  const app = deps.app ?? sendToApp, pick = resolver(deps);
  // Tên bot anh đặt ở trang cài đặt (chữ dưới thẻ, thông báo). Đọc một lần khi gửi thẻ đầu tiên.
  let bots: Promise<BotCaiDatMap> | null = null;
  return async (chatId: string, b: BaoCao) => {
    const { kenh, who } = await pick(chatId);
    if (kenh !== 'app' || !who?.user_id) return false;
    const ten = (await (bots ??= loadBotCaiDat(deps.db)))[b.loai].ten;
    return app(who.user_id, { zbs: theCua(b, ten), bot: b.loai }).catch(() => false);
  };
}
