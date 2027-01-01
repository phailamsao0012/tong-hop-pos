// Khách theo nhân viên (giống mục Khách hàng của Pancake): khách được phân công, ghi chú trao đổi mới nhất,
// thẻ, đã nhận, đã chi, lần mua cuối; lọc "N ngày chưa note" (mọi cuộc gọi đều phải note, nên ghi chú = lần chăm sóc gần nhất).
// Tách khỏi app/api/reports/care/route.ts (01/11/2026) để cache và làm nóng được từ bộ hẹn giờ; số liệu giữ nguyên.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { teamFilter, type Team } from '@/lib/teams/team';
import { customerBackfillProgress } from '@/lib/pancake/customers-sync';
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { BANG_DIA_CHI, coLocDiaChi, dieuKienDiaChi, docLocDiaChi, kiemBangDiaChi, LOC_TRONG, type LocDiaChi } from '@/lib/khach/dia-chi';
import { canNoteSql, docLoaiNote, QUA_HAN_NGAY, tenLoaiNote, type LoaiNote } from '@/lib/reports/can-note';
import { careBasketSql, parseCareBasket, type CareBasket } from '@/lib/reports/care-basket';

type Row = { id: string; pos_id: string; customer_id: string; name: string; phone: string | null; assigned_user_id: string | null; level: string | null; order_count: number; succeed_order_count: number; purchased_amount: number; last_order_at: string | null; inserted_at: string | null; tags_json: string; note_count: number; last_note_at: string | null; days_since_note: number | null };
type NoteRow = { id: string; pos_id: string; customer_id: string; author_id: string | null; author_name: string | null; message: string; created_at: string; rn: number };
const CARE_SORTS: Record<string, string> = {
  note_old: '(c.last_note_at IS NULL) DESC, c.last_note_at ASC',
  note_new: 'c.last_note_at DESC',
  purchased: 'c.purchased_amount DESC',
  last_order: 'c.last_order_at DESC',
  name: 'c.name COLLATE NOCASE ASC',
};

// Đợt C (09/12/2026, plan docs/plans/2026-12-09-nhanh-nhu-pancake): chỉ mục bao phủ cho khách đã phân công, để đếm tổng, đếm theo
// nhân viên và chọn trang danh sách chỉ đọc chỉ mục, không đọc cả dòng khách (đo trên bộ ảo 600k khách: 250 ms → 20–35 ms mỗi câu).
// Tạo một lần mỗi tiến trình nếu chưa có (cũng có ở drizzle/0059).
export const CARE_INDEX_SQL = 'CREATE INDEX IF NOT EXISTS idx_pos_customers_care ON pos_customers (assigned_user_id,pos_id,last_note_at,succeed_order_count,purchased_amount,phone,id) WHERE assigned_user_id IS NOT NULL';
const careIndex = new WeakMap<D1Database, Promise<boolean>>();
export function ensureCareIndex(db: D1Database): Promise<boolean> {
  let p = careIndex.get(db);
  if (!p) {
    const t0 = Date.now();
    p = db.prepare(CARE_INDEX_SQL).run().then(() => { const ms = Date.now() - t0; if (ms > 1000) console.log(`tạo idx_pos_customers_care ${ms} ms`); return true; })
      .catch((e: unknown) => { console.error('idx_pos_customers_care lỗi', e); return false; });
    careIndex.set(db, p);
  }
  return p;
}

export type CareOpts = { posIds: string[]; assigned: string; q: string; minDays: number; size: number; page: number; sort: string; basket?: CareBasket; diaChi?: LocDiaChi; loaiNote?: LoaiNote; canNote?: boolean };

/** Đọc bộ lọc từ URL (route và lượt làm nóng cache dùng chung); POS sai thì trả câu báo lỗi. */
export function parseCareParams(p: URLSearchParams): CareOpts | { error: string } {
  const validPos = new Set<string>(POS.map((x) => x.id));
  const requested = (p.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !validPos.has(id))) return { error: 'POS không hợp lệ.' };
  const posIds = requested.length ? requested : POS.map((x) => x.id);
  const assigned = (p.get('assigned') ?? 'all').slice(0, 100);
  const q = (p.get('q') ?? '').trim().slice(0, 100);
  // minDays=-1: chỉ khách chưa note lần nào (sổ tay anh Vũ 08/10/2026: CSKH → Phân công NV → xem khách chưa note lần nào).
  const never = Number(p.get('minDays')) === -1;
  const minDays = never ? -1 : Math.max(0, Math.min(3650, Number(p.get('minDays') ?? 0) || 0));
  const size = Math.max(1, Math.min(20000, Number(p.get('size') ?? 50) || 50));
  const page = Math.max(1, Number(p.get('page') ?? 1) || 1);
  // Object.hasOwn: chặn sort=constructor / __proto__ (thuộc tính kế thừa) lọt vào ORDER BY gây lỗi 500.
  const sort = Object.hasOwn(CARE_SORTS, p.get('sort') ?? '') ? (p.get('sort') as string) : 'note_old';
  const diaChi = docLocDiaChi(p);
  return { posIds, assigned, q, minDays, size, page, sort, basket: parseCareBasket(p.get('basket')), loaiNote: docLoaiNote(p.get('loaiNote')), canNote: p.get('canNote') === '1', ...(coLocDiaChi(diaChi) ? { diaChi } : {}) };
}

export async function careReport({ posIds, assigned, q, minDays, size, page, sort, basket = 'all', diaChi = LOC_TRONG, loaiNote = 'ks', canNote = false }: CareOpts) {
  // Trang Khách theo nhân viên chỉ dành cho CSKH (yêu cầu 21/09/2026): bỏ qua nút Tất cả/Sale, luôn lọc nhân viên CSKH.
  const team: Team = 'cskh';
  const never = minDays === -1;
  const ph = posIds.map(() => '?').join(',');
  const cutoff = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 19);

  const where: string[] = [`c.pos_id IN (${ph})`];
  const binds: (string | number)[] = [...posIds];
  if (assigned === '__none') where.push('c.assigned_user_id IS NULL');
  else if (assigned !== 'all') { where.push('c.assigned_user_id=?'); binds.push(assigned); }
  const tf = assigned === '__none' ? '' : teamFilter('c.assigned_user_id', team, false);
  if (q) { where.push('(c.name LIKE ? OR c.phone LIKE ? OR c.phones_json LIKE ?)'); binds.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (never) where.push('c.last_note_at IS NULL');
  else if (minDays > 0) { where.push('(c.last_note_at IS NULL OR c.last_note_at<?)'); binds.push(cutoff(minDays)); }
  // Cần note (01/01/2027): ô tổng, cột từng nhân viên và danh sách dùng chung một biểu thức.
  const can = canNoteSql(loaiNote), hanCan = cutoff(QUA_HAN_NGAY);
  if (canNote) { where.push(can); binds.push(hanCan); }
  // Lọc theo hàng đã mua: nối customer_stats theo khoá pos:phone (một dòng mỗi khách), chỉ khi có chọn.
  if (basket !== 'all') where.push(`c.phone IS NOT NULL AND EXISTS (SELECT 1 FROM customer_stats cs WHERE cs.id=c.pos_id||':'||c.phone${careBasketSql(basket)})`);
  // Lọc theo địa chỉ (30/12/2026): bảng địa chỉ khách, khoá pos:phone. Danh sách xã chỉ lấy khi đã chọn tỉnh, trong đúng bộ lọc còn lại.
  const coDiaChi = await kiemBangDiaChi(env.DB);
  const whereXa = [...where], bindsXa = [...binds];
  const dc = coDiaChi ? dieuKienDiaChi(diaChi) : null;
  if (dc) { where.push(dc.sql); binds.push(...dc.binds); }
  const whereSql = `WHERE ${where.join(' AND ')}${tf}`;
  // Bảng theo nhân viên theo đúng bộ lọc địa chỉ (30/12/2026), để cộng lại khớp số khách đang xem.
  const dcNv = dc ? ` AND ${dc.sql}` : '', bindsNv = dc?.binds ?? [];
  await ensureCareIndex(env.DB);

  // Doanh thu nối cùng câu đếm (30/12/2026): mỗi khách tối đa một dòng ở mỗi bảng tổng hợp nên không nhân dòng; đỡ quét lại khách khi lọc địa chỉ.
  // Doanh thu tự chốt: chỉ đơn chốt mà chính người đang cầm khách đứng tên bán, không tính đơn người khác bán cho khách đó (customer_seller_stats).
  const ownJoin = `LEFT JOIN customer_seller_stats s ON s.id=c.pos_id||':'||c.phone||':'||c.assigned_user_id`;
  const ownCols = 'COALESCE(SUM(s.closed_orders),0) AS own_o, COALESCE(SUM(s.closed_net),0) AS own_n';
  // Danh sách: chọn mã khách của trang trước (chỉ đọc chỉ mục khi sắp theo lần note), rồi mới đọc đủ cột của đúng các khách đó.
  // Cùng điều kiện, cùng thứ tự, cùng trang như câu cũ.
  const [list, summary, staff, names, shops] = await env.DB.batch([
    env.DB.prepare(`SELECT c.id, c.pos_id, c.customer_id, c.name, c.phone, c.assigned_user_id, c.level, c.order_count, c.succeed_order_count, c.purchased_amount, c.last_order_at, c.inserted_at, c.tags_json, c.note_count, c.last_note_at,
        CASE WHEN c.last_note_at IS NULL THEN NULL ELSE CAST(julianday('now') - julianday(c.last_note_at) AS INTEGER) END AS days_since_note
      FROM pos_customers c WHERE c.id IN (SELECT c.id FROM pos_customers c ${whereSql} ORDER BY ${CARE_SORTS[sort]}, c.id LIMIT ? OFFSET ?)
      ORDER BY ${CARE_SORTS[sort]}, c.id`).bind(...binds, size, (page - 1) * size),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(c.last_note_at IS NULL) AS never_noted, SUM(c.last_note_at IS NOT NULL AND c.last_note_at<?) AS over20, ${canNote ? 'COUNT(*)' : `SUM(${can})`} AS can, SUM(c.succeed_order_count>0) AS buyers, SUM(c.purchased_amount) AS purchased,
        COALESCE(SUM(cs.closed_orders),0) AS closed_o, COALESCE(SUM(cs.closed_net),0) AS closed_n, ${ownCols}
      FROM pos_customers c LEFT JOIN customer_stats cs ON cs.id=c.pos_id||':'||c.phone ${ownJoin} ${whereSql}`).bind(cutoff(20), ...(canNote ? [] : [hanCan]), ...binds),
    // Theo nhân viên được phân công (không phụ thuộc bộ lọc nhân viên/tìm kiếm/N ngày, chỉ theo POS + nhóm + địa chỉ).
    // Tách theo POS (30/12/2026, sếp: "nó vẫn gộp nhiều pos"): cộng lại ở dưới ra đúng số của người đó.
    env.DB.prepare(`SELECT c.assigned_user_id, c.pos_id, COUNT(*) AS n, SUM(c.last_note_at IS NULL) AS never_noted, SUM(c.last_note_at IS NOT NULL AND c.last_note_at<?) AS over7, SUM(c.last_note_at IS NOT NULL AND c.last_note_at<?) AS over20, SUM(c.last_note_at>=?) AS noted_today, SUM(${can}) AS can, ${ownCols}
      FROM pos_customers c ${ownJoin} WHERE c.pos_id IN (${ph}) AND c.assigned_user_id IS NOT NULL${dcNv}${teamFilter('c.assigned_user_id', team, false)} GROUP BY 1, 2`).bind(cutoff(7), cutoff(20), cutoff(1), hanCan, ...posIds, ...bindsNv),
    env.DB.prepare("SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE name<>'' GROUP BY user_id"),
    env.DB.prepare('SELECT id, shop_id, customer_cursor FROM pos_shops'),
  ]);
  const rows = list.results as Row[];
  const [diaChiRows, xaRows] = await Promise.all([
    coDiaChi ? docDiaChiTrang(rows) : new Map<string, DiaChiRow>(),
    // CROSS JOIN: bắt SQLite đi từ khách sang địa chỉ theo khoá; để nó tự chọn thì đi ngược lại, đo 85 giây.
    dc && diaChi.tinh ? env.DB.prepare(`SELECT a.xa AS xa, COUNT(*) AS n FROM pos_customers c CROSS JOIN ${BANG_DIA_CHI} a ON a.id=c.pos_id||':'||c.phone
      WHERE ${whereXa.join(' AND ')}${tf} AND a.tinh=? AND a.xa IS NOT NULL GROUP BY a.xa`).bind(...bindsXa, diaChi.tinh).all<{ xa: string; n: number }>() : null,
  ]);
  const nameMap = new Map((names.results as { user_id: string; name: string; department: string | null }[]).map((r) => [r.user_id, r]));
  const shopMap = new Map((shops.results as { id: string; shop_id: string | null }[]).map((r) => [r.id, r.shop_id]));
  const backfill = customerBackfillProgress((shops.results as { id: string; customer_cursor: string | null }[]).filter((r) => posIds.includes(r.id)));

  // 3 ghi chú mới nhất của các khách trong trang (theo lô, mỗi POS).
  const notesByCustomer = new Map<string, NoteRow[]>();
  const byPos = new Map<string, string[]>();
  for (const r of rows) { if (!byPos.has(r.pos_id)) byPos.set(r.pos_id, []); byPos.get(r.pos_id)!.push(r.customer_id); }
  for (const [posId, ids] of byPos) {
    for (let i = 0; i < ids.length; i += 90) {
      const chunk = ids.slice(i, i + 90);
      const r = await env.DB.prepare(`SELECT id, pos_id, customer_id, author_id, author_name, message, created_at, rn FROM (
          SELECT n.id, n.pos_id, n.customer_id, n.author_id, n.author_name, n.message, n.created_at, ROW_NUMBER() OVER (PARTITION BY n.customer_id ORDER BY n.created_at DESC) AS rn
          FROM customer_notes n WHERE n.pos_id=? AND n.customer_id IN (${chunk.map(() => '?').join(',')}) AND ${NOTE_LIVE('n.')}
        ) WHERE rn<=3 ORDER BY customer_id, rn`).bind(posId, ...chunk).all<NoteRow>();
      for (const n of r.results) { const k = `${n.pos_id}:${n.customer_id}`; notesByCustomer.set(k, [...(notesByCustomer.get(k) ?? []), n]); }
    }
  }
  const sum = summary.results[0] as { total: number; never_noted: number; over20: number; can: number; buyers: number; purchased: number; closed_o: number; closed_n: number; own_o: number; own_n: number };
  // Doanh thu đơn chốt (sau giảm giá) của khách trong bộ lọc — như Pancake "Tổng quan" lọc "Phân công cho NV".
  // Đọc từ customer_stats (mỗi khách một dòng, khoá pos:phone) — nối thẳng vào raw_pos_orders mất ~25 s với 72k khách CSKH.
  const total = Number(sum?.total ?? 0);
  return {
    page, size, total: Number(sum?.total ?? 0), minDays, sort, basket, loaiNote, canNote, backfill, coDiaChi,
    nguoiChon: assigned !== 'all' && assigned !== '__none' ? { id: assigned, name: nameMap.get(assigned)?.name ?? 'Nhân viên' } : null,
    xa: (xaRows?.results ?? []).map((x) => ({ ten: x.xa, n: Number(x.n) })).sort((a, b) => a.ten.localeCompare(b.ten, 'vi')),
    summary: { total, neverNoted: Number(sum?.never_noted ?? 0), over20: Number(sum?.over20 ?? 0), can: Number(sum?.can ?? 0), buyers: Number(sum?.buyers ?? 0), purchased: Number(sum?.purchased ?? 0), closedOrders: Number(sum?.closed_o ?? 0), closedNet: Number(sum?.closed_n ?? 0), ownOrders: Number(sum?.own_o ?? 0), ownNet: Number(sum?.own_n ?? 0) },
    staff: gopNhanVien(staff.results as DongNv[]).map(({ id, ...so }) => ({ id, name: nameMap.get(id)?.name ?? id, department: nameMap.get(id)?.department ?? null, ...so })),
    rows: rows.map((r) => ({
      id: r.id, posId: r.pos_id, posName: POS.find((x) => x.id === r.pos_id)?.name ?? r.pos_id, shopId: shopMap.get(r.pos_id) ?? null, customerId: r.customer_id, name: r.name, phone: r.phone,
      assignedId: r.assigned_user_id, assignedName: r.assigned_user_id ? nameMap.get(r.assigned_user_id)?.name ?? r.assigned_user_id : null,
      level: r.level, orderCount: Number(r.order_count), succeedOrders: Number(r.succeed_order_count), purchased: Number(r.purchased_amount), lastOrderAt: r.last_order_at, insertedAt: r.inserted_at,
      tinh: diaChiRows.get(`${r.pos_id}:${r.phone}`)?.tinh ?? null, xa: diaChiRows.get(`${r.pos_id}:${r.phone}`)?.xa ?? null, diaChi: diaChiRows.get(`${r.pos_id}:${r.phone}`)?.dia_chi ?? null,
      tags: safeTags(r.tags_json), noteCount: Number(r.note_count), lastNoteAt: r.last_note_at, daysSinceNote: r.days_since_note === null ? null : Number(r.days_since_note),
      notes: (notesByCustomer.get(r.id) ?? []).map((n) => ({ id: n.id, author: n.author_name ?? (n.author_id ? nameMap.get(n.author_id)?.name ?? '' : ''), message: n.message, createdAt: n.created_at })),
    })),
    definitions: {
      note: 'Ghi chú trao đổi = ghi chú nhân viên viết trên hồ sơ khách ở Pancake (mục Khách hàng). Mọi cuộc gọi đều phải ghi chú, nên "lần note cuối" = lần chăm sóc gần nhất.',
      days: '"N ngày chưa note" tính từ ghi chú mới nhất của bất kỳ ai; khách chưa có ghi chú nào được đưa vào danh sách và đánh dấu "Chưa note".',
      canNote: `Cần note: khách chưa note lần nào hoặc quá ${QUA_HAN_NGAY} ngày chưa note${loaiNote === 'all' ? '' : `, từng mua ${loaiNote === 'ks' ? 'kháng sinh (Gentadox, Doxy Tylo, Flo-Doxy, Combo Oxytetra, Oxy + Bổ huyết, Bio Nano Shield)' : tenLoaiNote(loaiNote)} trong đơn thành công`}.${loaiNote === 'all' ? '' : ' Món tặng không tính. Khách chưa có đơn thành công xem ở Tất cả.'}`,
      basket: '"Chỉ mua kháng sinh": mọi sản phẩm khách đã mua trong đơn thành công là Gentadox / Detox (POS MGT - GENTADOX thêm Oxy + Bổ huyết, Bio Nano Shield). "Chỉ mua combo SK + GK": mọi sản phẩm đã mua là SK, GK hoặc Godkill. Hàng tặng không tính.',
      source: 'Đã nhận, số tiền đã chi, lần mua cuối, thẻ và người phân công lấy đúng theo hồ sơ khách Pancake (cập nhật theo đồng bộ khách hàng, vài phút một lần).',
    },
  };
}

type DongNv = { assigned_user_id: string; pos_id: string; n: number; never_noted: number; over7: number; over20: number; noted_today: number; can: number; own_o: number; own_n: number };
export type SoNv = { assigned: number; neverNoted: number; over7: number; over20: number; notedToday: number; can: number; ownOrders: number; ownNet: number };
/** Cộng các dòng (người, POS) thành từng người, xếp theo số khách; theoPos giữ số riêng từng POS. */
export function gopNhanVien(ds: DongNv[]): (SoNv & { id: string; theoPos: (SoNv & { posId: string })[] })[] {
  const m = new Map<string, SoNv & { id: string; theoPos: (SoNv & { posId: string })[] }>();
  for (const r of ds) {
    const so: SoNv = { assigned: Number(r.n), neverNoted: Number(r.never_noted), over7: Number(r.over7), over20: Number(r.over20), notedToday: Number(r.noted_today), can: Number(r.can ?? 0), ownOrders: Number(r.own_o), ownNet: Number(r.own_n) };
    const x = m.get(r.assigned_user_id);
    if (!x) { m.set(r.assigned_user_id, { id: r.assigned_user_id, ...so, theoPos: [{ posId: r.pos_id, ...so }] }); continue; }
    for (const k of Object.keys(so) as (keyof SoNv)[]) x[k] += so[k];
    x.theoPos.push({ posId: r.pos_id, ...so });
  }
  const nhieu = (a: SoNv, b: SoNv) => b.assigned - a.assigned;
  return [...m.values()].sort(nhieu).map((x) => ({ ...x, theoPos: x.theoPos.sort(nhieu) }));
}

type DiaChiRow = { id: string; tinh: string | null; xa: string | null; dia_chi: string | null };
/** Địa chỉ của các khách trong trang đang xem. */
async function docDiaChiTrang(rows: Row[]) {
  const ids = [...new Set(rows.filter((r) => r.phone).map((r) => `${r.pos_id}:${r.phone}`))], out = new Map<string, DiaChiRow>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT id,tinh,xa,dia_chi FROM ${BANG_DIA_CHI} WHERE id IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<DiaChiRow>();
    for (const x of r.results) out.set(x.id, x);
  }
  return out;
}

function safeTags(json: string): string[] {
  try { const v = JSON.parse(json); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}
