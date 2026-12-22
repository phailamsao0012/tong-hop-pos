// Tắt bot Zalo (anh Vũ 20/12/2026: "Lỗi thì tắt đi, đừng cho gửi tin nữa"; 22/12/2026: chạy thông báo như bên Zalo qua app).
// app_settings TAT_KEY = {"on":true}: web không gọi Zalo gửi tin nào nữa (chữ, ảnh, gửi lại, trả lời). Người để kênh App (hoặc Cả hai) và đã gắn
// tài khoản web vẫn nhận đủ báo cáo, cảnh báo trong app; app lỗi thì chờ gửi lại, không rơi về Zalo. Người còn để kênh Zalo không nhận gì.
// Không có dòng này = như trước.
import { kenhOf, type KenhMap } from '@/lib/zalo/kenh-ten';

export const TAT_KEY = 'zalo_tat_v1';
export function parseTat(raw: unknown): boolean {
  try { const v = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { on?: unknown } | null; return !!v && typeof v === 'object' && v.on === true; } catch { return false; }
}
/** Bot Zalo có đang tắt không. Không đọc được cài đặt thì coi là đang tắt: thà thiếu một tin còn hơn gửi nhầm. */
export async function loadTat(db: D1Database): Promise<boolean> {
  try { return parseTat((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(TAT_KEY).first<{ value: string }>())?.value ?? null); }
  catch (e) { console.error('zalo: không đọc được cài đặt tắt bot, coi như đang tắt', e instanceof Error ? e.message : e); return true; }
}
type Nguoi = { id: string; user_id?: string | null; chat_id?: string | null };
/** Bot tắt: ai không nhận được trong app thì coi như chưa nối (chat_id null), mọi chỗ gửi tự bỏ qua họ như người chưa nối Zalo. */
export function locNhanDuoc<T extends Nguoi>(list: T[], tat: boolean, kenh: KenhMap): T[] {
  if (!tat) return list;
  return list.map((c) => (c.chat_id && c.user_id && kenhOf(kenh, c.id) !== 'zalo' ? c : { ...c, chat_id: null }));
}
