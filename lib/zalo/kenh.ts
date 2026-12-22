// Kênh gửi báo cáo theo từng người trong danh bạ Zalo (anh Vũ 13/12/2026 "ok chuyển báo cáo sang app").
// app_settings KENH_KEY = { "<id danh bạ>": "app" | "ca_hai" }; không có = "zalo" (mặc định, không đổi ai khác).
// Mọi tin chủ động gửi tới một người (ảnh báo cáo sếp theo giờ, báo cáo team, nhắc quá hạn, nhắc họp, sổ nhắc việc, cảnh báo, tin thử)
// đi qua kenhTextSender / kenhPhotoSender. Trả lời hội thoại Zalo (người nhắn bot) vẫn ở Zalo.
// kenh 'app': gửi vào app (người "Hệ thống" trên máy chủ chat, /noi-bo/gui) tới tài khoản web gắn với người đó;
// app lỗi / người chưa gắn tài khoản → ghi log rồi gửi Zalo để không hụt báo cáo. 'ca_hai': gửi cả hai.
import { callChat } from '@/lib/chat/noi-bo';
import { createZaloSender, sendZaloPhoto } from '@/lib/zalo/zalo';
import { duocGuiChuDong } from '@/lib/zalo/han-muc';
import { env } from 'cloudflare:workers';
import { loadTat, locNhanDuoc } from '@/lib/zalo/tat-bot';
import { deliverByKenh, kenhOf, parseKenhMap, toBase64, tomTatOf, KENH_KEY, type Kenh, type KenhMap } from '@/lib/zalo/kenh-ten';

export * from '@/lib/zalo/kenh-ten';

export async function loadKenh(db: D1Database): Promise<KenhMap> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(KENH_KEY).first<{ value: string }>().catch(() => null);
  return parseKenhMap(row?.value ?? null);
}

/** Danh bạ dùng để gửi tin chủ động: bot Zalo đang tắt thì chỉ còn người nhận trong app (lib/zalo/tat-bot.ts). */
export async function nguoiNhanDuoc<T extends { id: string; user_id?: string | null; chat_id?: string | null }>(db: D1Database, list: T[]): Promise<T[]> {
  return (await loadTat(db)) ? locNhanDuoc(list, true, await loadKenh(db)) : list;
}

/** Gửi một tin vào app qua người "Hệ thống" (máy chủ chat /noi-bo/gui). true khi máy chủ chat nhận. */
export type AppSend = (userId: string, msg: { text?: string; png?: Uint8Array; tomTat?: string }) => Promise<boolean>;
export const sendToApp: AppSend = async (userId, msg) => {
  const out = await callChat<{ ok?: boolean }>('gui', { body: { uid: userId, text: msg.text, png: msg.png ? toBase64(msg.png) : undefined, tomTat: msg.tomTat }, timeoutMs: 20000 });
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
  return async (chatId: string, text: string) => {
    const { kenh, who } = await pick(chatId);
    return deliverByKenh(kenh, !!who?.user_id, async () => (await zalo(chatId, text)) !== false, () => app(who!.user_id!, { text, tomTat: tomTatOf(text) }), deps.log);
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
  return async (chatId: string, url: string, caption: string) => {
    const { kenh, who } = await pick(chatId);
    return deliverByKenh(kenh, !!who?.user_id, () => zalo(chatId, url, caption), async () => {
      const png = await fetchPng(url).catch(() => null);
      return !!png && app(who!.user_id!, { text: caption || undefined, png, tomTat: tomTatOf(caption) });
    }, deps.log);
  };
}
