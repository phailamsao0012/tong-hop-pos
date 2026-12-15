// Gửi số lên Dynamic Island khi app đóng (giao diện 2.0 đợt 5): mỗi 15 phút 7h–23h, hỏi máy chủ chat ai đang bật đảo,
// tính số mọi POS như báo cáo sếp rồi đẩy qua /noi-bo/dao (máy chủ gửi APNs liveactivity, tự che tiền cho máy đang ẩn tiền).
// Chỉ gửi cho tài khoản xem được Tổng quan mọi POS (chủ hệ thống, giám đốc không giới hạn POS); đảo theo 1 POS chỉ cập nhật khi mở app.
import { env } from 'cloudflare:workers';
import { callChat, chatConfigured } from '@/lib/chat/noi-bo';
import { canView, parseAccess } from '@/lib/auth/access';
import { bossReportData } from '@/lib/zalo/boss-data';
import { daoDue, daoState } from '@/lib/chat/dao-so';

const ALL_POS = 'Mọi POS';

export async function maybeIslandTick(scheduledTime: number) {
  if (!chatConfigured() || !daoDue(scheduledTime)) return;
  const list = await callChat<{ activities?: { uid: string; scope: string }[] }>('dao');
  const uids = [...new Set((list?.data.activities ?? []).filter((a) => a.scope === ALL_POS).map((a) => a.uid))];
  if (!uids.length) return;
  const rows = await env.DB.prepare(`SELECT id,role,views_json,pos_ids_json,team,disabled,status FROM users WHERE id IN (${uids.map(() => '?').join(',')})`)
    .bind(...uids).all<{ id: string; role: string; views_json: string | null; pos_ids_json: string | null; team: string | null; disabled: number; status: string | null }>();
  const allowed = rows.results.filter((u) => !u.disabled && u.status !== 'cho_duyet').filter((u) => { const a = parseAccess(u); return a.posIds === null && canView(a, 'overview'); });
  if (!allowed.length) return;
  const vn = new Date(scheduledTime + 7 * 3600_000);
  const day = vn.toISOString().slice(0, 10), hm = vn.toISOString().slice(11, 16);
  const data = await bossReportData(day, hm, false, scheduledTime);
  const state = daoState(data);
  for (const u of allowed) await callChat('dao', { body: { uid: u.id, state }, timeoutMs: 15000 });
}
