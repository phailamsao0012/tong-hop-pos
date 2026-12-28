// Link mở bot Zalo của công ty (anh Vũ 04/12/2026: "giải quyết triệt để"): chủ hệ thống dán một lần ngay trong khung "Nối Zalo",
// lưu ở app_settings, mọi khung nối Zalo sau đó hiện mã QR. Đổi bot thì dán link mới, không cần build lại.
export const BOT_LINK_KEY = 'zalo_bot_link';
/** Bot Quản Lý MEGATECH (anh Vũ gửi 04/12/2026). Link công khai mở chat với bot, không phải khoá. Dùng khi chưa đặt link khác. */
export const DEFAULT_BOT_LINK = 'https://zalo.me/1807516381377104997';
const HOSTS = ['zalo.me', 'zapps.me', 'zaloapp.com'];

/** Chuẩn hoá link người dán: chỉ nhận https của Zalo (zalo.me, *.zapps.me, *.zaloapp.com). Trả '' khi xoá (về link mặc định), null khi không hợp lệ. */
export function normalizeBotLink(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return '';
  if (s.length > 300) return null;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = url.hostname.toLowerCase();
  // Dán nhầm link trang quản trị bot (bot.zaloplatforms.com/bots/<số>): đổi sang link mở chat zalo.me/<số>.
  const admin = /^(?:[\w-]+\.)*zaloplatforms\.com$/.test(host) ? url.pathname.match(/^\/bots\/(\d{6,25})\/?$/) : null;
  if (admin) return `https://zalo.me/${admin[1]}`;
  if (!HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return null;
  if (url.username || url.password || url.port) return null;
  url.protocol = 'https:';
  return url.toString();
}

export async function readBotLink(db: D1Database): Promise<string> {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(BOT_LINK_KEY).first<{ value: string }>();
  return normalizeBotLink(row?.value ?? '') || DEFAULT_BOT_LINK;
}

export async function saveBotLink(db: D1Database, link: string) {
  if (!link) { await db.prepare('DELETE FROM app_settings WHERE key=?').bind(BOT_LINK_KEY).run(); return; }
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at')
    .bind(BOT_LINK_KEY, link, new Date().toISOString()).run();
}
