// Người nhận cảnh báo tỷ lệ chốt (plan 2026-12-07-chot-theo-nguon, anh Vũ 08/12/2026).
// - Chạy thử (alertTrial bật, mặc định): chỉ chủ hệ thống có tài khoản web nằm trong danh sách đã chọn (alertTrialUsers, anh Vũ 08/12/2026 9h53: "thử chỉ cho t thấy thôi nha").
//   Chưa chọn, hoặc người đó ngừng / chưa nối Zalo: không gửi ai (không rơi về gửi mọi chủ hệ thống).
// - Tắt chạy thử: leader / mentor team Sale (như cảnh báo cũ) và leader / mentor team MKT cho tin "nguồn yếu".
import type { Contact } from '@/lib/zalo/zalo-work';
import type { MarketingTeam } from '@/lib/teams/marketing-teams';

/** Khoá app_settings: cặp Sale × team MKT và nguồn yếu đã báo trong khung nào (mỗi cặp 1 lần mỗi khung). */
export const SOURCE_ALERT_KEY = 'zalo_chot_nguon_v1';

/** Chủ hệ thống đã gắn Zalo (mỗi chat một lần). only = chỉ các tài khoản web này (người nhận tin thử); mảng rỗng = không ai. */
export async function ownerContacts(db: D1Database, contacts: Contact[], only?: readonly string[]) {
  if (only && !only.length) return [];
  const ids = (await db.prepare("SELECT id FROM users WHERE role='owner' AND disabled=0").all<{ id: string }>()).results.map((r) => r.id).filter((id) => !only || only.includes(id));
  return uniqueChats(contacts.filter((c) => c.active && c.chat_id && c.user_id && ids.includes(c.user_id)));
}

/** Leader / Mentor của team MKT: tài khoản phụ trách team (leaderUserId / mentorUserId) hoặc mã POS người cầm team (leaderPosId / mentorPosId). */
export function mktLeaderContacts(contacts: Contact[], teams: MarketingTeam[]) {
  const out: (Contact & { mktTeam: string })[] = [];
  for (const t of teams) {
    const users = [t.leaderUserId, t.mentorUserId].filter((x): x is string => !!x);
    const pos = [t.leaderPosId, t.mentorPosId].filter((x): x is string => !!x);
    for (const c of contacts) {
      if (!c.active || !c.chat_id) continue;
      const mine = (c.user_id && users.includes(c.user_id)) || sellerIds(c).some((s) => pos.includes(s));
      if (mine && !out.some((o) => o.mktTeam === t.id && o.chat_id === c.chat_id)) out.push({ ...c, mktTeam: t.id });
    }
  }
  return out;
}

/** pos_seller_ids lưu dạng JSON mảng chuỗi. */
function sellerIds(c: Contact): string[] {
  try { const v: unknown = JSON.parse(c.pos_seller_ids || '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}

function uniqueChats<T extends Contact>(list: T[]) {
  const seen = new Set<string>();
  return list.filter((c) => !seen.has(c.chat_id!) && !!seen.add(c.chat_id!));
}
