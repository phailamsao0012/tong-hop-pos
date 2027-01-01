// Tách khỏi app/api/reports/cskh-badge/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
// 30/11/2026: số cuộc hôm nay đếm theo luật cuộc (calls-count.ts), cùng hàm với trang Cuộc gọi, để số khớp nhau.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { khoaPhamVi, teamFilter } from '@/lib/teams/team';
import { demCuocTheoNgay } from '@/lib/reports/calls-count';
import { ensureCareIndex } from '@/lib/reports/care-report';
import { canNoteSql, QUA_HAN_NGAY } from '@/lib/reports/can-note';

// Hai con số nhỏ hiện dưới nhóm CSKH trên menu: cuộc gọi hôm nay (sau gộp, gồm không nghe máy) và khách cần note (của nhân viên CSKH).
/** Mọi màn đang mở hỏi lại 2 phút/lần: số cuộc hôm nay nhớ chung 2 phút theo (bộ POS, ngày, phạm vi người xem), gộp các lượt hỏi cùng lúc. */
export const BADGE_CALLS_TTL_MS = 2 * 60000;
const callsMemo = new WeakMap<D1Database, Map<string, { at: number; value: Promise<number> }>>();
const callsKey = (ids: string[], today: string) => `${(ids.length ? [...new Set(ids)].sort() : POS.map((p) => p.id)).join(',')}|${today}|${khoaPhamVi()}`;

export function callsTodayShared(db: D1Database, posIds: string[], now = Date.now()): Promise<number> {
  const today = todayVn(now);
  const ids = posIds.length ? [...new Set(posIds)].sort() : POS.map((p) => p.id);
  const key = callsKey(posIds, today);
  const memo = callsMemo.get(db) ?? new Map<string, { at: number; value: Promise<number> }>();
  callsMemo.set(db, memo);
  const hit = memo.get(key);
  if (hit && now - hit.at < BADGE_CALLS_TTL_MS && hit.at <= now) return hit.value;
  for (const [k, v] of memo) if (now - v.at >= BADGE_CALLS_TTL_MS) memo.delete(k);
  const value = demCuocTheoNgay(db, { posIds: ids, start: today, end: today, authorSql: teamFilter('n.author_id', 'cskh', false), now })
    .then((rows) => rows.reduce((a, r) => a + r.tong.cuoc, 0));
  // Lỗi thì không giữ, lượt sau đọc lại.
  value.catch(() => { if (memo.get(key)?.value === value) memo.delete(key); });
  memo.set(key, { at: now, value });
  return value;
}

/** Giờ của số cuộc đang nhớ (callsTodayShared nhớ tối đa 2 phút), để huy hiệu ghi đúng giờ của số cũ hơn. */
const callsAt = (db: D1Database, posIds: string[], now: number) =>
  callsMemo.get(db)?.get(callsKey(posIds, todayVn(now)))?.at ?? now;

/** posIds: POS đang chọn (quy tắc POS 12/11/2026); rỗng = mọi POS. */
export async function cskhBadge(posIds: string[] = []) {
  const pos = posIds.length ? ` AND c.pos_id IN (${posIds.map(() => '?').join(',')})` : '';
  const cutoff = new Date(Date.now() - QUA_HAN_NGAY * 86400000).toISOString().slice(0, 19);
  // Cùng số với ô Cần note (kháng sinh) ở trang Khách theo nhân viên (01/01/2027).
  // Đếm khách quá 20 ngày trên chỉ mục idx_pos_customers_care (đủ cột, không đọc bảng khách). PC đo 09/12/2026: câu đếm 18 s khi bộ
  // chọn chỉ mục đi đường khác. Tạo chỉ mục lỗi thì đếm như cũ.
  const careIndex = (await ensureCareIndex(env.DB)) ? ' INDEXED BY idx_pos_customers_care' : '';
  const now = Date.now(), calls = callsTodayShared(env.DB, posIds, now), luc = Math.min(now, callsAt(env.DB, posIds, now));
  const [callsToday, over] = await Promise.all([
    calls,
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pos_customers c${careIndex} WHERE c.assigned_user_id IS NOT NULL${pos}${teamFilter('c.assigned_user_id', 'cskh', false)} AND ${canNoteSql('ks')}`).bind(...posIds, cutoff).first<{ n: number }>(),
  ]);
  return { callsToday, over20: Number(over?.n ?? 0), luc: new Date(luc).toISOString() };
}
