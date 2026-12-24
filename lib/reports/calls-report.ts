// Cuộc gọi CSKH: đếm theo ghi chú trên hồ sơ khách Pancake (không có nhật ký cuộc gọi); luật gộp cuộc ở calls-rules.ts (30/11/2026).
// Theo nhân viên (người viết ghi chú) và theo ngày (giờ VN): số ghi chú, số khách khác nhau, đơn chốt của khách đó trong ngày.
// Tách khỏi app/api/reports/calls/route.ts (01/11/2026) để cache và làm nóng được từ bộ hẹn giờ; số liệu giữ nguyên.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, addDays, vnRangeUtc } from '@/lib/shared/report-time';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { parseTeam, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';
import { customerBackfillProgress } from '@/lib/pancake/customers-sync';
import { countPendingNotes } from '@/lib/pancake/notes-pending';
import { CLOSED, revenueDate } from '@/lib/reports/stats';
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { demCuocNhanh } from '@/lib/reports/calls-daily';
import { docDuToi, type DuToiNguoi } from '@/lib/reports/du-toi';
import { gopKy, tongKyRong, type TongKy, type TongNgay } from '@/lib/reports/calls-rules';

const VN_DAY = (col: string) => `date(datetime(${col},'+7 hours'))`;
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';

export type CallsOpts = { posIds: string[]; start: string; end: string; team: Team; unit: HrUnit | null };

/** Đọc bộ lọc từ URL (route và lượt làm nóng cache dùng chung); sai thì trả Response 400 (team/chi nhánh phải tra D1). */
export async function parseCallsParams(p: URLSearchParams): Promise<CallsOpts | Response> {
  const start = p.get('start') ?? '', end = p.get('end') ?? '';
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
  const validPos = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !validPos.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const unitScope = await resolveBranchUnit(p, parseTeam(p.get('team')));
  if (unitScope instanceof Response) return unitScope;
  return { posIds: requested.length ? requested : POS.map((x) => x.id), start, end, team: unitScope.team, unit: unitScope.unit };
}

type Coverage = { customers: number; notes: number; first_note: string | null; last_fetch: string | null };
/** Lưu sẵn 15 phút (app_settings) số khách / số ghi chú đã gom ở đầu trang Cuộc gọi: câu đếm đọc hơn 1 triệu dòng mỗi lần
 *  (số đo D1 04/11/2026), mà số này chỉ để biết dữ liệu đã gom tới đâu. */
export const COVERAGE_TTL_MS = 15 * 60 * 1000;
export function freshCoverage(value: string | null | undefined, now: number): Coverage | null {
  if (!value) return null;
  try {
    const c = JSON.parse(value) as { at?: number; cov?: Coverage };
    return typeof c.at === 'number' && c.cov && now - c.at <= COVERAGE_TTL_MS && c.at <= now ? c.cov : null;
  } catch { return null; }
}
// Vá nóng 09/11/2026: nhớ trong isolate 10 phút và gộp các lượt gọi cùng lúc (câu đếm đọc 1,2 triệu dòng, hết hạn là nhiều request cùng chạy).
const COVERAGE_MEMO_MS = 10 * 60000;
const coverageMemo = new WeakMap<D1Database, Map<string, { at: number; cov: Coverage }>>();
export async function callsCoverage(db: D1Database, posIds: string[], now = Date.now()): Promise<Coverage> {
  const prepared = await db.prepare(`SELECT COUNT(*) AS ready, COALESCE(SUM(customers),0) AS customers, COALESCE(SUM(notes),0) AS notes, MIN(first_note) AS first_note, MAX(last_fetch) AS last_fetch FROM calls_coverage_pos WHERE pos_id IN (${posIds.map(() => '?').join(',')})`).bind(...posIds).first<Coverage & { ready: number }>();
  // Chỉ bỏ cache khi tất cả POS được chọn đã có số chính xác. Chưa điền xong giữ đường cũ.
  if (prepared && Number(prepared.ready) === new Set(posIds).size) return { customers: prepared.customers, notes: prepared.notes, first_note: prepared.first_note, last_fetch: prepared.last_fetch };
  const key = `calls_coverage:${[...posIds].sort().join(',')}`;
  const memo = coverageMemo.get(db) ?? new Map<string, { at: number; cov: Coverage }>();
  coverageMemo.set(db, memo);
  const hit = memo.get(key);
  if (hit && now - hit.at < COVERAGE_MEMO_MS && hit.at <= now) return hit.cov;
  const cov = await loadCoverage(db, posIds, key, now);
  memo.set(key, { at: now, cov });
  return cov;
}
async function loadCoverage(db: D1Database, posIds: string[], key: string, now: number): Promise<Coverage> {
  const saved = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
  const cached = freshCoverage(saved?.value, now);
  if (cached) return cached;
  const ph = posIds.map(() => '?').join(',');
  const cov = await db.prepare(`SELECT (SELECT COUNT(*) FROM pos_customers WHERE pos_id IN (${ph})) AS customers, (SELECT COUNT(*) FROM customer_notes WHERE pos_id IN (${ph})) AS notes, (SELECT MIN(created_at) FROM customer_notes WHERE pos_id IN (${ph})) AS first_note, (SELECT MAX(fetched_at) FROM customer_notes WHERE pos_id IN (${ph})) AS last_fetch`)
    .bind(...posIds, ...posIds, ...posIds, ...posIds).first<Coverage>() ?? { customers: 0, notes: 0, first_note: null, last_fetch: null };
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(key, JSON.stringify({ at: now, cov }), new Date(now).toISOString()).run();
  return cov;
}

export async function callsReport({ posIds, start, end, team, unit }: CallsOpts, now = Date.now()) {
  // Chờ xong mới đọc ghi chú bên dưới: mốc không bao giờ mới hơn số.
  const duToi = await docDuToi(env.DB, { posIds, start, end, team, now });
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const tf = teamFilter('n.author_id', team, false, unit);
  const [daily, [orders, names, assigned, cursors, unknownAuthors], pendingCustomers, cov] = await Promise.all([
    // Ghi chú theo người viết × ngày: số ghi chú, số khách (như cũ) và số cuộc theo luật 30/11/2026 (calls-count.ts, đọc từng ngày, gộp ngay).
    // Sổ đêm (06/12/2026): ngày đã qua có sổ sạch đọc calls_daily, hôm nay và ngày chưa có sổ đọc ghi chú gốc; cùng số (calls-daily.ts).
    demCuocNhanh(env.DB, { posIds, start, end, authorSql: tf, now }),
    env.DB.batch([
    // Đơn chốt / doanh thu theo NGƯỜI BÁN trên đơn, ngày tạo đơn (từ 27/11/2026; đơn từ Chờ xác nhận) — cùng cách tính với Tổng quan POS.
    env.DB.prepare(`SELECT o.seller_id AS author_id, ${VN_DAY(revenueDate('o.'))} AS day, COUNT(*) AS orders, SUM(${NET}) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND o.${CLOSED} AND o.seller_id IS NOT NULL${teamFilter('o.seller_id', team, true, unit)}
      GROUP BY 1,2`).bind(...posIds, startUtc, endUtc),
    env.DB.prepare("SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE name<>'' GROUP BY user_id"),
    // Data đang cầm: số khách đang được phân công cho từng nhân viên (từ mục Khách hàng Pancake).
    env.DB.prepare(`SELECT assigned_user_id AS author_id, COUNT(*) AS assigned FROM pos_customers WHERE pos_id IN (${ph}) AND assigned_user_id IS NOT NULL${teamFilter('assigned_user_id', team, false, unit)} GROUP BY 1`).bind(...posIds),
    env.DB.prepare(`SELECT id, customer_cursor FROM pos_shops WHERE id IN (${ph})`).bind(...posIds),
    // Ghi chú trong kỳ mà người viết không khớp nhân viên nào (pos_users) → bị bỏ khi lọc Sale/CSKH; hiện để biết vì sao số lệch.
    env.DB.prepare(`SELECT COUNT(*) AS n, COUNT(DISTINCT author_name) AS authors FROM customer_notes WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND ${NOTE_LIVE()} AND (author_id IS NULL OR author_id NOT IN (SELECT DISTINCT user_id FROM pos_users))`).bind(...posIds, startUtc, endUtc),
  ]), countPendingNotes(env.DB, posIds), callsCoverage(env.DB, posIds)]);
  const nameMap = new Map((names.results as { user_id: string; name: string; department: string | null }[]).map((r) => [r.user_id, r]));
  const assignedMap = new Map((assigned.results as { author_id: string; assigned: number }[]).map((r) => [r.author_id, Number(r.assigned)]));
  const orderMap = new Map((orders.results as { author_id: string | null; day: string; orders: number; net: number }[]).map((r) => [`${r.author_id ?? ''}|${r.day}`, { orders: Number(r.orders), net: Number(r.net ?? 0) }]));
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  type DayStat = { notes: number; customers: number; orders: number; net: number; cuoc: number; khongNgheMay: number; goiDuoc: number };
  type StaffRow = { authorId: string; name: string; department: string | null; assigned: number; notes: number; customers: number; orders: number; net: number; activeDays: number; byDay: Record<string, DayStat> } & DuToiNguoi & TongKy;
  const staff = new Map<string, StaffRow>();
  const perDay = new Map<string, { day: string; tong: TongNgay }[]>();
  const newStaff = (id: string, fallbackName: string | null): StaffRow => ({ authorId: id, name: nameMap.get(id)?.name ?? fallbackName ?? 'Không rõ', department: nameMap.get(id)?.department ?? null, assigned: assignedMap.get(id) ?? 0, notes: 0, customers: 0, orders: 0, net: 0, activeDays: 0, byDay: {}, ...(duToi.nguoi.get(id) ?? duToi.ngung.get(id) ?? { duToi: null, cham: false, duToiNhan: null }), ...tongKyRong() });
  for (const r of daily) {
    const id = r.authorId;
    if (!staff.has(id)) staff.set(id, newStaff(id, r.authorName));
    const s = staff.get(id)!;
    const o = orderMap.get(`${id}|${r.day}`) ?? { orders: 0, net: 0 };
    s.byDay[r.day] = { notes: r.notes, customers: r.customers, orders: o.orders, net: o.net, cuoc: r.tong.cuoc, khongNgheMay: r.tong.khongNgheMay, goiDuoc: r.tong.goiDuoc };
    s.notes += r.notes; s.customers += r.customers; s.orders += o.orders; s.net += o.net; s.activeDays += 1;
    const list = perDay.get(id); if (list) list.push({ day: r.day, tong: r.tong }); else perDay.set(id, [{ day: r.day, tong: r.tong }]);
  }
  // Số cả kỳ theo luật cuộc: tổng cuộc, dải giờ cả kỳ, TB giờ có ghi trên ngày có ghi chú, quãng trống ngày tệ nhất, số ngày đỏ.
  for (const [id, list] of perDay) Object.assign(staff.get(id)!, gopKy(list));
  // Ngày có đơn chốt nhưng không có ghi chú: vẫn cộng vào tổng để khớp Tổng quan.
  for (const [key, o] of orderMap) {
    const [id, day] = key.split('|');
    if (!nameMap.has(id) && !staff.has(id)) continue;
    if (!staff.has(id)) staff.set(id, newStaff(id, null));
    const s = staff.get(id)!;
    if (s.byDay[day]) continue;
    s.byDay[day] = { notes: 0, customers: 0, orders: o.orders, net: o.net, cuoc: 0, khongNgheMay: 0, goiDuoc: 0 };
    s.orders += o.orders; s.net += o.net;
  }
  const unknown = unknownAuthors.results[0] as { n: number; authors: number } | undefined;
  return {
    period: { start, end, days },
    // Xếp theo số cuộc (sau gộp), bằng nhau thì theo số ghi chú.
    staff: [...staff.values()].sort((a, b) => b.cuoc - a.cuoc || b.notes - a.notes),
    coverage: {
      customers: Number(cov?.customers ?? 0), notes: Number(cov?.notes ?? 0), firstNote: cov?.first_note ?? null, lastFetch: cov?.last_fetch ?? null,
      backfill: customerBackfillProgress(cursors.results as { id: string; customer_cursor: string | null }[]),
      pendingCustomers,
      unknownAuthorNotes: Number(unknown?.n ?? 0), unknownAuthors: Number(unknown?.authors ?? 0),
      duToi: duToi.the,
    },
    definitions: {
      call: 'Đếm theo ghi chú Pancake, không phải nhật ký cuộc gọi. Một cuộc = các ghi chú liền nhau của cùng nhân viên cho cùng một khách, mỗi ghi chú cách ghi chú trước dưới 30 phút, trong cùng ngày (giờ VN). Ghi chú đã bị xoá trên Pancake thì không tính. Có ghi chú cho khách khác chen giữa, hoặc cách từ 30 phút trở lên (sáng gọi, chiều gọi lại), là cuộc mới. "Số khách" = số khách khác nhau được ghi chú trong ngày.',
      knm: 'Không nghe máy = cuộc mà mọi ghi chú chỉ ghi "knm" hoặc "knm x N" (có thể có ngày ở đầu, như "31/10 knm"). Ghi "knm" kèm nội dung khác là gọi được. "knmx2" vẫn là 1 cuộc. Không nghe máy vẫn tính là cuộc gọi; chỉ tiêu và lọc "dưới N/ngày" dùng tổng cuộc. % nghe máy = gọi được ÷ tổng cuộc.',
      hours: 'Theo giờ: số cuộc bắt đầu trong từng giờ 7h–17h (cả kỳ cộng lại). Giờ có ghi = số giờ làm (8h–11h, 13h–17h) có ít nhất một cuộc, trên 9; kỳ nhiều ngày lấy trung bình các ngày có ghi chú. Quãng trống dài nhất = khoảng dài nhất trong giờ làm (8h–12h, 13h30–17h30, trừ nghỉ trưa) không có ghi chú nào, lấy ngày tệ nhất; vàng từ 60 phút, đỏ từ 120 phút. Hôm nay chỉ tính tới 3 giờ trước (ghi chú về web chậm).',
      flags: 'Cần soi (chỉ để xem, không trừ khỏi tổng): nội dung trùng ghi chú trước trong ngày (không tính knm), hai khách khác nhau cách nhau dưới 1 phút, ghi ngoài giờ (trước 7h, từ 18h).',
      orders: 'Đơn chốt / Doanh thu = đơn có người bán là nhân viên đó, tính theo ngày tạo đơn (từ Chờ xác nhận trở đi), cùng cách tính với Tổng quan POS (không tính Mới/Hủy). AOV = doanh thu ÷ số đơn.',
      assigned: 'Data đang cầm = số khách đang được phân công cho nhân viên trong mục Khách hàng Pancake (cập nhật theo đồng bộ khách hàng).',
      coverage: 'Ghi chú được gom từ API khách hàng (khách vừa thay đổi vài phút một lần, và duyệt lại toàn bộ danh sách vài giờ một vòng vì khoảng 1/5 ghi chú mới không làm đổi thời điểm cập nhật của khách trên Pancake) và từ dữ liệu khách kèm trong đơn hàng. Những ngày trước khi bật đồng bộ chỉ có ghi chú mà Pancake còn trả về trong hồ sơ khách. Số ghi chú đã gom tính cả ghi chú đã bị xoá trên Pancake, còn số cuộc thì không.',
    },
  };
}
