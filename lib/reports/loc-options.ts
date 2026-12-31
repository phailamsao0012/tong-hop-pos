// Giá trị chọn được cho bộ lọc Bao gồm / Loại trừ (lib/shared/loc-filter.ts, việc 3 plan 14 việc 09/12/2026), theo POS đang chọn.
// Sản phẩm: bảng tên chung (việc 13), cố định, không đọc đơn. Thẻ Pancake và marketer lấy từ đơn 60 ngày gần nhất (đếm số đơn để xếp, thẻ hay dùng lên trước); nhân viên từ tài khoản POS.
// Chỉ chạy khi người dùng mở ô bộ lọc, nhớ 30 phút mỗi bộ POS.
import { STATUS_NAMES, STATUS_ORDER } from '@/lib/pancake/order-status';
import { CARRIERS, NO_MARKETER, type LocField } from '@/lib/shared/loc-filter';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { SP_HANG_BAN } from '@/lib/shared/san-pham-chung';
import { HIDDEN_STAFF_SQL } from '@/lib/teams/team';

export type LocOption = { value: string; label: string; count?: number; group?: string };
export type LocOptions = Record<LocField, LocOption[]>;
export const LOC_OPTION_DAYS = 60;

const memos = new WeakMap<D1Database, Map<string, { at: number; value: LocOptions }>>();
const TTL = 30 * 60000;

/** team: xem theo phạm vi thì thẻ và marketer chỉ lấy từ đơn của team (db đã thu về đơn của team), nhớ riêng theo khoá. */
export async function locOptions(db: D1Database, posIds: string[], today = todayVn(), team?: { db: D1Database; khoa: string }): Promise<LocOptions> {
  let memo = memos.get(db);
  if (!memo) memos.set(db, memo = new Map());
  const key = `${[...posIds].sort().join(',')}|${today}|${team?.khoa ?? ''}`, don = team?.db ?? db;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const ph = posIds.map(() => '?').join(',');
  const since = vnDayStartUtc(addDays(today, -(LOC_OPTION_DAYS - 1)));
  const [tags, marketers, staff] = posIds.length ? await Promise.all([
    don.prepare(`SELECT TRIM(COALESCE(json_extract(g.value,'$.name'), g.value)) AS name, COUNT(*) AS n
      FROM raw_pos_orders o, json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) g
      WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.status_code<>7 GROUP BY 1 HAVING name<>'' ORDER BY n DESC, name LIMIT 150`)
      .bind(...posIds, since).all<{ name: string; n: number }>(),
    don.prepare(`SELECT NULLIF(TRIM(o.marketer_id),'') AS id, COUNT(*) AS n FROM raw_pos_orders o
      WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.status_code<>7 GROUP BY 1 ORDER BY n DESC LIMIT 200`)
      .bind(...posIds, since).all<{ id: string | null; n: number }>(),
    db.prepare(`SELECT user_id, MAX(name) AS name FROM pos_users WHERE pos_id IN (${ph}) AND name<>''
      AND user_id NOT IN (${HIDDEN_STAFF_SQL}) GROUP BY user_id ORDER BY name`).bind(...posIds).all<{ user_id: string; name: string }>(),
  ]).then((r) => r.map((x) => x.results)) as [{ name: string; n: number }[], { id: string | null; n: number }[], { user_id: string; name: string }[]] : [[], [], []];
  const names = new Map(staff.map((s) => [s.user_id, s.name]));
  const value: LocOptions = {
    product: SP_HANG_BAN.map((s) => ({ value: s.kh, label: s.ten, group: s.nhom })),
    tag: tags.map((t) => ({ value: t.name, label: t.name, count: Number(t.n) })),
    marketer: marketers.map((m) => m.id === null
      ? { value: NO_MARKETER, label: 'Không có marketer', count: Number(m.n) }
      : { value: m.id, label: names.get(m.id) ?? `Mã ${m.id.slice(0, 8)}`, count: Number(m.n) }),
    staff: staff.map((s) => ({ value: s.user_id, label: s.name })),
    status: STATUS_ORDER.filter((c) => c !== 7).map((c) => ({ value: String(c), label: STATUS_NAMES[c] ?? String(c) })),
    carrier: CARRIERS.map((c) => ({ value: c, label: c === 'Khác' ? 'Hãng khác' : c })),
  };
  memo.set(key, { at: Date.now(), value });
  if (memo.size > 100) memo.delete(memo.keys().next().value!);
  return value;
}
