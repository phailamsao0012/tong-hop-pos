// Các bot báo cáo trong app (anh Vũ 22/12/2026: "gửi tin riêng từng tổ không gửi chung", "chia thành nhiều con bot", "Mỗi con báo cáo 1 loại").
// Mỗi bot là một người gửi riêng trên máy chủ chat, mỗi người nhận có một phòng riêng với từng bot. Thuần: web, máy chủ chat và test dùng chung.
export const BOT_IDS = ['tong', 'sale', 'cskh', 'mkt', 'vandon', 'viec', 'hop', 'canh-bao'] as const;
export type BotId = (typeof BOT_IDS)[number];
export const BOTS: Record<BotId, { uid: string; name: string; title: string }> = {
  tong: { uid: 'bot-tong', name: 'Bot Tổng quan', title: 'Báo cáo toàn công ty' },
  sale: { uid: 'bot-sale', name: 'Bot Sale', title: 'Báo cáo Sale' },
  cskh: { uid: 'bot-cskh', name: 'Bot CSKH', title: 'Báo cáo CSKH' },
  mkt: { uid: 'bot-mkt', name: 'Bot Marketing', title: 'Báo cáo Marketing' },
  vandon: { uid: 'bot-vandon', name: 'Bot Vận đơn', title: 'Báo cáo Vận đơn' },
  viec: { uid: 'bot-viec', name: 'Bot Nhắc việc', title: 'Việc tới hạn, quá hạn' },
  hop: { uid: 'bot-hop', name: 'Bot Nhắc họp', title: 'Lịch họp' },
  'canh-bao': { uid: 'bot-canh-bao', name: 'Bot Cảnh báo', title: 'Tỷ lệ chốt thấp, chưa chia số' },
};
export const isBotId = (v: unknown): v is BotId => (BOT_IDS as readonly unknown[]).includes(v);
const BY_UID = new Map(BOT_IDS.map((id) => [BOTS[id].uid, id]));
/** Mã bot của một người gửi trên máy chủ chat; null = không phải bot. */
export const botOfUid = (uid: string): BotId | null => BY_UID.get(uid) ?? null;
