import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { adCostSource } from '@/lib/ops/cost-allocation';
import { saleTeamSql } from '@/lib/teams/sale-team-filter';
// Phân tích Marketing đầu trang Tổng quan (anh Vũ 09/10/2026: "các con số phải đấm vào mặt", "rõ ràng theo khoảng thời gian, theo ngày,
// theo nhân sự, theo từng con sản phẩm, theo đủ thứ"). Chi phí lấy ở ad_costs (Google Sheet CPQC Daily + nhập tay), doanh thu / đơn / số ở đơn Pancake.
// Cách tính giống trang Chi phí & ROAS (lib/ad-costs.ts roasReport): doanh thu = đơn đã xác nhận, theo ngày tạo đơn, sau giảm trừ;
// số = SĐT khác nhau trên đơn tạo trong kỳ của từng marketer; ROAS, chi phí / đơn, chi phí / số chỉ tính marketer có chi phí trong phạm vi đang xem.
// Sản phẩm: cột "Sản phẩm" của sheet (lưu ở ad_costs.campaign). Đơn Pancake thuộc sản phẩm đó khi nhãn đơn hoặc tên sản phẩm trong đơn chứa đúng tên ấy
// (so không dấu, bỏ dấu cách); "Kháng sinh" / "Combo" dùng nhóm chính của web. Một đơn nhiều sản phẩm được tính ở mỗi sản phẩm.
import { env } from 'cloudflare:workers';
import { mktClosedStatus } from '@/lib/reports/mkt-closed';
import { ensureAdCostSchema, mktTotal, emptyNewSplit, newSplitSql, unmatchedSheetCosts, type NewSplit } from '@/lib/ops/ad-costs';
import { NET } from '@/lib/reports/stats';
import { MKT_STAFF, type Team, leadSellerFilter, notSan, teamSubquery } from '@/lib/teams/team';
import { MARKETING_TEAMS_KEY, UNASSIGNED_TEAM } from '@/lib/teams/marketing-teams';
import { MAIN_GROUPS, mainGroupSql } from '@/lib/reports/product-groups';
import { addDays, bucketExpr, comparePeriod, compareWindow, daysBetween, vnRangeUtc } from '@/lib/shared/report-time';
import { RAW_SOURCE, mktReadSource, withItems, type MktSource } from '@/lib/reports/mkt-source';

export const NO_PRODUCT = '';
export type Bucket = 'day' | 'week' | 'month';
export type Metrics = NewSplit & { cost: number; net: number; closed: number; orders: number; phones: number; coveredNet: number; coveredClosed: number; coveredPhones: number; marketers: number; roas: number | null; costPerClosed: number | null; costPerLead: number | null; costShare?: number | null };
/** newCancelled: giữ cho tương thích, luôn 0 từ 24/11/2026 (đơn chốt rồi huỷ đã nằm trong newOrders). Trước đây: đơn người bán Sale đã chốt trong kỳ rồi huỷ (bảng đầu trang). */
type Base = NewSplit & Pick<Metrics, 'cost' | 'net' | 'closed' | 'orders' | 'phones'> & { newCancelled: number; /** DT New đã nhận (29/12/2026): phần của newNet đang ở Đã nhận / Đã thu tiền. Chỉ có ở số theo marketer của kỳ đang xem. */ receivedNet?: number };
/** Doanh thu MKT tách theo người bán trên đơn (anh Vũ 12/10/2026): Sale chốt = doanh thu New, CSKH chốt = doanh thu CSKH, Khác = người bán ngoài hai bộ phận. */
export type Split = { sale: { net: number; closed: number }; cskh: { net: number; closed: number }; other: { net: number; closed: number } };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const zero = (): Base => ({ cost: 0, net: 0, closed: 0, orders: 0, phones: 0, newCancelled: 0, ...emptyNewSplit() });

/** Cộng các dòng theo marketer thành một ô số; "có chi phí" xét theo từng marketer trong cùng phạm vi. */
export function finish(rows: Iterable<Base>, team: Team = 'all'): Metrics & { newCancelled: number } {
  const list = [...rows], t = mktTotal(list, team);
  return { ...t, newCancelled: list.reduce((s, r) => s + (r.newCancelled ?? 0), 0), coveredNet: t.covered.net, coveredClosed: t.covered.closed, coveredPhones: t.covered.phones, marketers: t.covered.marketers };
}

/** % chi phí trên DT New đã nhận (anh Vũ 29/12/2026 "chi phí tính trên doanh số nhận"): cùng cách với costShare, mẫu số là DT New đã nhận của người có chi phí.
 *  Không có chi phí hoặc chưa đơn nào được nhận thì null. */
export function receivedShare(rows: Iterable<Base>, team: Team = 'all') {
  const paid = [...rows].filter((r) => r.cost > 0);
  const cost = paid.reduce((s, r) => s + r.cost, 0), coveredReceived = paid.reduce((s, r) => s + (r.receivedNet ?? 0), 0);
  return { coveredReceived, costShareReceived: team !== 'cskh' && cost > 0 && coveredReceived > 0 ? cost / coveredReceived : null };
}

/** Khớp tên sản phẩm của sheet với nhãn đơn / tên sản phẩm Pancake (không dấu, bỏ dấu cách). Trả về danh sách nhãn, tên khớp để lọc bằng IN. */
export function matchProduct(product: string, tags: string[], items: string[]) {
  const key = fold(product);
  const main = MAIN_GROUPS.find((g) => fold(g.label) === key || (g.key === 'khang-sinh' && key === 'khangsinh'));
  if (main) return { main, tags: [] as string[], items: [] as string[] };
  if (key.length < 3) return { main: null, tags: [], items: [] };
  return {
    main: null,
    tags: tags.filter((t) => fold(t).includes(key)),
    items: items.filter((n) => fold(n).includes(key)),
  };
}

function productSql(m: ReturnType<typeof matchProduct>, src: MktSource = RAW_SOURCE) {
  if (m.main) { const g = mainGroupSql(m.main, 'both'); return { sql: withItems(g.sql, src), binds: g.binds }; }
  const parts: string[] = [], binds: string[] = [];
  if (m.tags.length) {
    parts.push("EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) mt WHERE TRIM(json_extract(mt.value,'$.name')) IN (SELECT value FROM json_each(?)))");
    binds.push(JSON.stringify(m.tags));
  }
  if (m.items.length) {
    parts.push(`EXISTS (SELECT 1 FROM ${src.items} mi WHERE mi.order_id=o.id AND COALESCE(mi.is_bonus,0)=0 AND mi.quantity>0 AND TRIM(mi.name) IN (SELECT value FROM json_each(?)))`);
    binds.push(JSON.stringify(m.items));
  }
  return parts.length ? { sql: `(${parts.join(' OR ')})`, binds } : { sql: '0', binds: [] };
}

export function bucketOf(start: string, end: string): Bucket {
  const n = daysBetween(start, end);
  return n <= 62 ? 'day' : n <= 200 ? 'week' : 'month';
}
/** Ngày (YYYY-MM-DD) → khóa nhóm, khớp bucketExpr của SQL. */
function bucketKey(day: string, b: Bucket) {
  if (b === 'month') return day.slice(0, 7);
  if (b === 'week') { const w = new Date(`${day}T00:00:00Z`).getUTCDay(); return addDays(day, -((w + 6) % 7)); }
  return day;
}

/** source: nguồn đọc (mặc định chọn theo kỳ, lib/reports/mkt-source.ts); test truyền thẳng để so hai nguồn. */
export async function mktAnalytics(opts: { posIds: string[]; start: string; end: string; marketerId?: string | null; teamId?: string | null; product?: string | null; team?: Team; db?: D1Database; saleTeam?: string | null; untilUtc?: string;
  /** Chỉ tính đơn đã chốt (xác nhận lần đầu) trước mốc này; mặc định = untilUtc (báo cáo sếp cắt giờ). Không có thì không cắt. */ closedUntilUtc?: string; source?: MktSource;
  /** Phạm vi của Leader, Mentor MKT: chỉ các marketer này; null = không giới hạn. */ chiNguoi?: string[] | null;
  /** Kèm chi phí từng người từng ngày (file "Xuất theo ngày", 29/12/2026). */ theoNgay?: boolean; /** Kỳ một ngày: kèm số từng giờ của ngày đó và trọn ngày liền trước (30/12/2026). */ gio?: boolean }) {
  await ensureAdCostSchema();
  const db = opts.db ?? env.DB;
  const src = opts.source ?? await mktReadSource(db, env, opts.start, opts.end);
  const ph = opts.posIds.map(() => '?').join(',');
  const mk = "NULLIF(TRIM(o.marketer_id),'')";
  const label = "COALESCE(NULLIF(TRIM(campaign),''),'')";
  const prev = comparePeriod(opts.start, opts.end, 'previous');
  const win = compareWindow(opts.end, prev);
  // untilUtc: cắt số tới giờ này (báo cáo sếp "0h tới 8h" chạy lúc 10h vẫn ra số tới 8h — anh Vũ 16/11/2026).
  const curFull = vnRangeUtc(opts.start, opts.end);
  const cur = opts.untilUtc && opts.untilUtc < curFull.endUtc ? { ...curFull, endUtc: opts.untilUtc } : curFull;
  const bucket = bucketOf(opts.start, opts.end);
  const product = opts.product ?? null;
  // Chi phí chia theo POS đang chọn (quy tắc POS mục A1, anh Vũ 12/11/2026); đủ mọi POS thì là bảng ad_costs gốc.
  const costFrom = adCostSource(opts.posIds, prev.start < opts.start ? prev.start : opts.start, opts.end, src.orders);

  // Lượt 1: tên sản phẩm trên sheet, nhãn đơn + tên sản phẩm Pancake của đơn MKT trong cả hai kỳ, team MKT, tên nhân viên.
  // Hai nhánh theo đúng chỉ mục (pos_id, created_at) và (pos_id, first_confirmed_at); UNION bỏ trùng.
  const tagSql = `SELECT DISTINCT TRIM(json_extract(t.value,'$.name')) AS v FROM ${src.orders} o, json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) t`;
  const itemSql = `SELECT DISTINCT TRIM(i.name) AS v FROM ${src.orders} o JOIN ${src.items} i ON i.order_id=o.id`;
  const itemOk = 'AND COALESCE(i.is_bonus,0)=0 AND i.quantity>0';
  const scopeOf = (col: string) => `o.pos_id IN (${ph}) AND o.${col}>=? AND o.${col}<? AND ${mk} IS NOT NULL`;
  const scopeBinds = [...opts.posIds, win.startUtc, cur.endUtc];
  const [labels, tagRows, itemRows, _teamRow, nameRows] = await db.batch([
    db.prepare(`SELECT ${label} AS product, SUM(amount) AS amount FROM ${costFrom} WHERE day>=? AND day<=?${notSan('marketer_id')} GROUP BY 1 ORDER BY 2 DESC`).bind(prev.start, opts.end),
    db.prepare(`${tagSql} WHERE ${scopeOf('created_at')} UNION ${tagSql} WHERE ${scopeOf('first_confirmed_at')}`).bind(...scopeBinds, ...scopeBinds),
    db.prepare(`${itemSql} WHERE ${scopeOf('created_at')} ${itemOk} UNION ${itemSql} WHERE ${scopeOf('first_confirmed_at')} ${itemOk}`).bind(...scopeBinds, ...scopeBinds),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(MARKETING_TEAMS_KEY),
    db.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id"),
  ]);
  const tags = (tagRows.results as { v: string | null }[]).map((r) => r.v ?? '').filter(Boolean);
  const items = (itemRows.results as { v: string | null }[]).map((r) => r.v ?? '').filter(Boolean);
  const products = (labels.results as { product: string }[]).map((r) => r.product);
  const matches = new Map(products.map((p) => [p, matchProduct(p, tags, items)]));
  const pf = product === null ? null : product === NO_PRODUCT ? { sql: '0', binds: [] } : productSql(matches.get(product) ?? matchProduct(product, tags, items), src);
  const pfSql = pf ? ` AND ${pf.sql}` : '', pfBinds = pf?.binds ?? [];
  const costPf = product === null ? '' : ` AND ${label}=?`, costPfBinds = product === null ? [] : [product];

  const { teams } = await mktTeams(db);
  const teamOf = new Map(teams.flatMap((t) => t.memberIds.map((id) => [id, t] as const)));
  const names = new Map((nameRows.results as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name]));
  const who = (id: string) => names.get(id) ?? (id.startsWith('sheet:') ? `${id.slice(6)} (Sheet)` : `NV ${id.slice(0, 8)}`);
  // Người đang xem: một marketer, một team, nhóm "Chưa phân team", hoặc tất cả.
  const picked = (id: string) => {
    if (opts.chiNguoi && !opts.chiNguoi.includes(id)) return false;
    if (opts.marketerId) return id === opts.marketerId;
    if (opts.teamId === UNASSIGNED_TEAM) return !teamOf.has(id);
    if (opts.teamId) return teamOf.get(id)?.id === opts.teamId;
    return true;
  };

  // Doanh thu MKT chỉ tính Marketer được tính doanh số (tên có hậu tố MKT…; anh Vũ 10/10/2026 tách doanh thu Sale / CSKH / MKT,
  // mọi trang cùng một số MKT). Chi phí tính đủ mọi người (số về chỉ đơn chia Sale / CSKH, 04/11/2026), nên Marketer chưa có hậu tố hiện chi phí mà doanh thu 0 (xem trang Doanh thu ngoài hậu tố).
  // Nút Sale / CSKH đầu trang (anh Vũ 12/10/2026 "doanh thu sale là doanh thu new, cskh là doanh thu của cskh"): lọc đơn chốt theo người bán trên đơn,
  // cùng cách với bảng marketer bên dưới (teamFilter người bán). Chi phí là của Marketing nên không đổi theo nút; số về theo nút từ 04/11/2026.
  const team = opts.team ?? 'all';
  // Team Sale (anh Vũ 12/11/2026): chỉ đơn do người của team đó xác nhận; số về theo Sale được gán. Chi phí không đổi (trang ẩn chi phí khi chọn team Sale).
  const st = saleTeamSql(opts.saleTeam);
  // Đơn MKT đã chốt (mktClosedStatus, đã xác nhận lần đầu) xếp theo NGÀY TẠO đơn (anh Vũ 27/11/2026, trước là ngày xác nhận đầu).
  // closedBefore: khi báo cáo cắt giờ, chỉ tính đơn đã xác nhận trước mốc để chạy lúc nào cũng ra cùng số.
  const closedWhere = (from: string, to: string, closedBefore: string | null) => [`o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.first_confirmed_at IS NOT NULL${closedBefore ? ' AND o.first_confirmed_at<?' : ''} AND ${mktClosedStatus('o.status_code')} AND ${mk} IS NOT NULL AND o.marketer_id IN ${MKT_STAFF}${notSan('o.marketer_id')}${st ? ` AND ${st.closer}` : ''}`, [...opts.posIds, from, to, ...(closedBefore ? [closedBefore] : [])]] as const;
  const closedCut = opts.closedUntilUtc ?? opts.untilUtc ?? null;
  // Chỉ marketer thuộc MKT_STAFF như bảng Xếp hạng (anh Vũ 30/12/2026 "Bỏ người ghi sai hậu tố").
  // Số về: đơn chia Sale là số Sale, chia CSKH là số CSKH, chưa chia / người khác không tính; theo nút Sale / CSKH (anh Vũ 04/11/2026, ý sếp).
  const leadWhere = (from: string, to: string) => [`o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.status_code<>7 AND ${mk} IS NOT NULL AND o.marketer_id IN ${MKT_STAFF}${leadSellerFilter('o.seller_id', team)}${notSan('o.marketer_id')}${st ? ` AND ${st.lead}` : ''}`, [...opts.posIds, from, to]] as const;
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const [cw, cb] = closedWhere(cur.startUtc, cur.endUtc, closedCut), [lw, lb] = leadWhere(cur.startUtc, cur.endUtc);
  const [pcw, pcb] = closedWhere(win.startUtc, win.endUtc, closedCut ? win.endUtc : null), [plw, plb] = leadWhere(win.startUtc, win.endUtc);
  const saleSub = teamSubquery('sale')!, cskhSub = teamSubquery('cskh')!;
  const splitCols = `${newSplitSql('o.seller_id', net)}, SUM(CASE WHEN o.seller_id IN ${saleSub} THEN 1 ELSE 0 END) AS s_closed, COALESCE(SUM(CASE WHEN o.seller_id IN ${saleSub} THEN ${net} ELSE 0 END),0) AS s_net,
    SUM(CASE WHEN o.seller_id IN ${cskhSub} THEN 1 ELSE 0 END) AS c_closed, COALESCE(SUM(CASE WHEN o.seller_id IN ${cskhSub} THEN ${net} ELSE 0 END),0) AS c_net`;
  // Sản phẩm theo nhãn / tên: gom vào một bảng ghép (tên → sản phẩm) rồi chạy một câu cho đơn chốt, một câu cho đơn tạo.
  // UNION bỏ trùng cặp (đơn, sản phẩm) nên đơn khớp cả nhãn lẫn tên vẫn tính một lần cho mỗi sản phẩm.
  // Riêng "Kháng sinh" / "Combo" (nhóm chính) chạy câu riêng theo mainGroupSql.
  const productList = products.filter((p) => p !== NO_PRODUCT);
  const tagMap = productList.flatMap((p) => (matches.get(p)!.tags).map((t) => [t, p]));
  const itemMap = productList.flatMap((p) => (matches.get(p)!.items).map((t) => [t, p]));
  const mainList = productList.filter((p) => matches.get(p)!.main);
  const hitsOf = (where: string) => `WITH tm AS (SELECT json_extract(value,'$[0]') AS name, json_extract(value,'$[1]') AS product FROM json_each(?)),
    im AS (SELECT json_extract(value,'$[0]') AS name, json_extract(value,'$[1]') AS product FROM json_each(?)),
    base AS (SELECT o.id, ${mk} AS m, o.seller_id, o.phone, ${net} AS net, o.tags_json FROM ${src.orders} o WHERE ${where}),
    hits AS (SELECT b.id, tm.product FROM base b, json_each(CASE WHEN json_valid(b.tags_json) THEN b.tags_json ELSE '[]' END) t JOIN tm ON tm.name=TRIM(json_extract(t.value,'$.name'))
      UNION SELECT b.id, im.product FROM base b JOIN ${src.items} i ON i.order_id=b.id JOIN im ON im.name=TRIM(i.name) WHERE COALESCE(i.is_bonus,0)=0 AND i.quantity>0)`;
  const maps = [JSON.stringify(tagMap), JSON.stringify(itemMap)];

  const stmts = [
    /* 0 */ db.prepare(`SELECT marketer_id, day, SUM(amount) AS amount FROM ${costFrom} WHERE day>=? AND day<=?${notSan('marketer_id')}${costPf} GROUP BY 1,2`).bind(opts.start, opts.end, ...costPfBinds),
    /* 1 */ db.prepare(`SELECT marketer_id, day, SUM(amount) AS amount FROM ${costFrom} WHERE day>=? AND day<=?${notSan('marketer_id')}${costPf} GROUP BY 1,2`).bind(prev.start, prev.end, ...costPfBinds),
    /* 2 */ db.prepare(`SELECT ${label} AS product, marketer_id, SUM(amount) AS amount FROM ${costFrom} WHERE day>=? AND day<=?${notSan('marketer_id')} GROUP BY 1,2`).bind(opts.start, opts.end),
    /* 3 */ db.prepare(`SELECT ${mk} AS m, ${bucketExpr('o.created_at', bucket)} AS b, COUNT(*) AS closed, COALESCE(SUM(${net}),0) AS net, ${splitCols}, COALESCE(SUM(CASE WHEN o.seller_id IN ${saleSub} AND o.status_code IN (3,16) THEN ${net} ELSE 0 END),0) AS received FROM ${src.orders} o WHERE ${cw}${pfSql} GROUP BY 1,2`).bind(...cb, ...pfBinds),
    /* 4 */ db.prepare(`SELECT ${mk} AS m, COUNT(*) AS orders, COUNT(DISTINCT o.phone) AS phones FROM ${src.orders} o WHERE ${lw}${pfSql} GROUP BY 1`).bind(...lb, ...pfBinds),
    /* 5 */ db.prepare(`SELECT ${mk} AS m, ${bucketExpr('o.created_at', bucket)} AS b, COUNT(*) AS orders, COUNT(DISTINCT o.phone) AS phones FROM ${src.orders} o WHERE ${lw}${pfSql} GROUP BY 1,2`).bind(...lb, ...pfBinds),
    /* 6 */ db.prepare(`SELECT ${mk} AS m, COUNT(*) AS closed, COALESCE(SUM(${net}),0) AS net, ${splitCols} FROM ${src.orders} o WHERE ${pcw}${pfSql} GROUP BY 1`).bind(...pcb, ...pfBinds),
    /* 7 */ db.prepare(`SELECT ${mk} AS m, COUNT(*) AS orders, COUNT(DISTINCT o.phone) AS phones FROM ${src.orders} o WHERE ${plw}${pfSql} GROUP BY 1`).bind(...plb, ...pfBinds),
    /* 8 */ db.prepare(`${hitsOf(cw)} SELECT h.product AS p, b.m, COUNT(*) AS closed, COALESCE(SUM(b.net),0) AS net, ${newSplitSql('b.seller_id', 'b.net')} FROM hits h JOIN base b ON b.id=h.id GROUP BY 1,2`).bind(...maps, ...cb),
    /* 9 */ db.prepare(`${hitsOf(lw)} SELECT h.product AS p, b.m, COUNT(*) AS orders, COUNT(DISTINCT b.phone) AS phones FROM hits h JOIN base b ON b.id=h.id GROUP BY 1,2`).bind(...maps, ...lb),
    ...mainList.flatMap((p) => {
      const g = productSql(matches.get(p)!, src);
      return [
        db.prepare(`SELECT ? AS p, ${mk} AS m, COUNT(*) AS closed, COALESCE(SUM(${net}),0) AS net, ${newSplitSql('o.seller_id', net)} FROM ${src.orders} o WHERE ${cw} AND ${g.sql} GROUP BY 2`).bind(p, ...cb, ...g.binds),
        db.prepare(`SELECT ? AS p, ${mk} AS m, COUNT(*) AS orders, COUNT(DISTINCT o.phone) AS phones FROM ${src.orders} o WHERE ${lw} AND ${g.sql} GROUP BY 2`).bind(p, ...lb, ...g.binds),
      ];
    }),
  ];
  // Theo giờ: đúng điều kiện của câu 3 và câu 5, chỉ đổi phần nhóm sang giờ; ngày trước lấy trọn ngày (không cắt theo giờ hiện tại).
  const motNgay = !!opts.gio && opts.start === opts.end, dauGio = stmts.length;
  if (motNgay) for (const day of [opts.start, prev.start]) {
    const r = day === opts.start ? cur : vnRangeUtc(day, day), [gw, gb] = closedWhere(r.startUtc, r.endUtc, closedCut), [hw, hb] = leadWhere(r.startUtc, r.endUtc);
    const gioSql = "CAST(strftime('%H',datetime(o.created_at,'+7 hours')) AS INTEGER)";
    stmts.push(db.prepare(`SELECT ${mk} AS m, ${gioSql} AS g, COUNT(*) AS closed, COALESCE(SUM(${net}),0) AS net, ${splitCols} FROM ${src.orders} o WHERE ${gw}${pfSql} GROUP BY 1,2`).bind(...gb, ...pfBinds),
      db.prepare(`SELECT ${mk} AS m, ${gioSql} AS g, COUNT(DISTINCT o.phone) AS phones FROM ${src.orders} o WHERE ${hw}${pfSql} GROUP BY 1,2`).bind(...hb, ...pfBinds));
  }
  // Từ 24/11/2026 đơn chốt rồi huỷ đã nằm trong đơn chốt (mktClosedStatus), không đếm thêm riêng nữa (newCancelled luôn 0).
  const res = await db.batch(stmts);
  type R = Record<string, string | number | null>;
  const rowsOf = (i: number) => res[i].results as R[];
  const n = (v: unknown) => Number(v ?? 0);

  // Theo marketer, kỳ này và kỳ trước (đã áp lọc sản phẩm, chưa áp lọc người).
  const byM = new Map<string, Base>(), prevM = new Map<string, Base>();
  const get = (m: Map<string, Base>, id: string) => { let x = m.get(id); if (!x) { x = zero(); m.set(id, x); } return x; };
  for (const r of rowsOf(0)) get(byM, String(r.marketer_id)).cost += n(r.amount);
  for (const r of rowsOf(3)) { const x = get(byM, String(r.m)); x.closed += n(r.closed); x.net += n(r.net); x.receivedNet = (x.receivedNet ?? 0) + n(r.received); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] += n(r[k]); }
  for (const r of rowsOf(4)) { const x = get(byM, String(r.m)); x.orders = n(r.orders); x.phones = n(r.phones); }
  // Kỳ đang xem tới hôm nay mà hôm nay chưa có chi phí (sheet thường ghi sau): chi phí kỳ trước cũng chỉ tính tới hết ngày áp chót, để so cùng mốc.
  const todayCost = rowsOf(0).some((r) => r.day === opts.end && picked(String(r.marketer_id)) && n(r.amount) > 0);
  const costUntil = win.cutoff && !todayCost ? addDays(prev.end, -1) : prev.end;
  for (const r of rowsOf(1)) if (String(r.day) <= costUntil) get(prevM, String(r.marketer_id)).cost += n(r.amount);
  for (const r of rowsOf(6)) { const x = get(prevM, String(r.m)); x.closed = n(r.closed); x.net = n(r.net); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] = n(r[k]); }
  for (const r of rowsOf(7)) { const x = get(prevM, String(r.m)); x.orders = n(r.orders); x.phones = n(r.phones); }
  const paidNow = (id: string) => (byM.get(id)?.cost ?? 0) > 0;
  // Tách Sale / CSKH / Khác của người đang xem (đã áp nút Sale / CSKH, lọc sản phẩm). Khác = còn lại.
  const splitOf = (rows: R[]): Split => {
    const s: Split = { sale: { net: 0, closed: 0 }, cskh: { net: 0, closed: 0 }, other: { net: 0, closed: 0 } };
    for (const r of rows) {
      if (!picked(String(r.m))) continue;
      s.sale.net += n(r.s_net); s.sale.closed += n(r.s_closed); s.cskh.net += n(r.c_net); s.cskh.closed += n(r.c_closed);
      s.other.net += n(r.net) - n(r.s_net) - n(r.c_net); s.other.closed += n(r.closed) - n(r.s_closed) - n(r.c_closed);
    }
    return s;
  };

  const people = [...byM.entries()].map(([id, x]) => {
    const p = prevM.get(id);
    return { id, name: who(id), teamId: teamOf.get(id)?.id ?? UNASSIGNED_TEAM, picked: picked(id), ...finish([x], team), ...receivedShare([x], team), prevNet: p ? finish([p], team).net : 0, prevCost: p?.cost ?? 0 };
  }).sort((a, b) => b.net - a.net || b.cost - a.cost);
  const pickedRows = [...byM.entries()].filter(([id]) => picked(id)).map(([, x]) => x);
  const current = { ...finish(pickedRows, team), ...receivedShare(pickedRows, team) };
  const previous = finish([...prevM.entries()].filter(([id]) => picked(id)).map(([, x]) => x), team);

  // Theo team (tổng các marketer của team).
  const teamRows = [...teams.map((t) => ({ id: t.id, name: t.name })), { id: UNASSIGNED_TEAM, name: 'Chưa phân team' }].map((t) => {
    const members = [...byM.entries()].filter(([id]) => (teamOf.get(id)?.id ?? UNASSIGNED_TEAM) === t.id);
    const before = [...prevM.entries()].filter(([id]) => (teamOf.get(id)?.id ?? UNASSIGNED_TEAM) === t.id);
    return { ...t, people: members.length, ...finish(members.map(([, x]) => x), team), ...receivedShare(members.map(([, x]) => x), team), prevNet: finish(before.map(([, x]) => x), team).net, prevCost: before.reduce((s, [, x]) => s + x.cost, 0) };
  }).filter((t) => t.cost || t.net || t.orders);

  // Theo ngày / tuần / tháng (đã áp mọi lọc). Có chi phí = marketer có chi phí trong cả kỳ đang xem.
  const series = new Map<string, Base & { coveredNet: number; coveredClosed: number; coveredPhones: number }>();
  for (let d = opts.start; d <= opts.end; d = addDays(d, 1)) { const k = bucketKey(d, bucket); if (!series.has(k)) series.set(k, { ...zero(), coveredNet: 0, coveredClosed: 0, coveredPhones: 0 }); }
  const at = (k: string) => series.get(k);
  for (const r of rowsOf(0)) if (picked(String(r.marketer_id))) { const x = at(bucketKey(String(r.day), bucket)); if (x) x.cost += n(r.amount); }
  for (const r of rowsOf(3)) if (picked(String(r.m))) { const x = at(String(r.b)); if (x) { x.closed += n(r.closed); x.net += n(r.net); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] += n(r[k]); if (paidNow(String(r.m))) { x.coveredNet += n(r.newNet); x.coveredClosed += n(r.newOrders); } } }
  for (const r of rowsOf(5)) if (picked(String(r.m))) { const x = at(String(r.b)); if (x) { x.orders += n(r.orders); x.phones += n(r.phones); if (paidNow(String(r.m))) x.coveredPhones += n(r.phones); } }
  const timeline = [...series.entries()].map(([key, x]) => ({ key, ...x, costShare: team !== 'cskh' && x.coveredNet ? x.cost / x.coveredNet : null, net: team === 'sale' ? x.newNet : team === 'cskh' ? x.cskhNet : x.net, closed: team === 'sale' ? x.newOrders : team === 'cskh' ? x.cskhOrders : x.closed,
    roas: team !== 'cskh' && x.cost ? x.coveredNet / x.cost : null, costPerClosed: team !== 'cskh' && x.cost && x.coveredClosed ? x.cost / x.coveredClosed : null, costPerLead: x.cost && x.coveredPhones ? x.cost / x.coveredPhones : null }));

  // `don` là đơn của ô đơn đầu trang: mọi người bán hoặc nút Sale thì là đơn New, nút CSKH thì là đơn CSKH chốt.
  const gioCua = (i: number) => {
    const m = new Map<number, { gio: number; net: number; don: number; so: number }>();
    const o = (g: number) => { let x = m.get(g); if (!x) m.set(g, x = { gio: g, net: 0, don: 0, so: 0 }); return x; };
    for (const r of rowsOf(i)) if (picked(String(r.m))) { const x = o(n(r.g)); x.net += n(team === 'sale' ? r.newNet : team === 'cskh' ? r.cskhNet : r.net); x.don += n(team === 'cskh' ? r.cskhOrders : r.newOrders); }
    for (const r of rowsOf(i + 1)) if (picked(String(r.m))) o(n(r.g)).so += n(r.phones);
    return [...m.values()].sort((a, b) => a.gio - b.gio);
  };
  // Theo sản phẩm của sheet (áp lọc người, không áp lọc sản phẩm để thấy cả danh sách).
  const costPM = new Map<string, Map<string, number>>();
  for (const r of rowsOf(2)) {
    const p = String(r.product ?? ''); if (!picked(String(r.marketer_id))) continue;
    if (!costPM.has(p)) costPM.set(p, new Map());
    costPM.get(p)!.set(String(r.marketer_id), n(r.amount));
  }
  const perProduct = new Map<string, Map<string, Base>>();
  const pp = (p: string) => { let x = perProduct.get(p); if (!x) { x = new Map(); perProduct.set(p, x); } return x; };
  const closedRows = [rowsOf(8), ...mainList.map((_, i) => rowsOf(10 + i * 2))].flat();
  const leadRows = [rowsOf(9), ...mainList.map((_, i) => rowsOf(11 + i * 2))].flat();
  for (const r of closedRows) if (picked(String(r.m))) { const x = get(pp(String(r.p)), String(r.m)); x.closed = n(r.closed); x.net = n(r.net); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] = n(r[k]); }
  for (const r of leadRows) if (picked(String(r.m))) { const x = get(pp(String(r.p)), String(r.m)); x.orders = n(r.orders); x.phones = n(r.phones); }
  const productRows = [...new Set([...productList, ...costPM.keys()])].map((p) => {
    const byPerson = pp(p);
    for (const [id, amount] of costPM.get(p) ?? []) get(byPerson, id).cost += amount;
    const m = matches.get(p);
    return { product: p, ...finish(byPerson.values(), team), matched: m?.main ? [`Nhóm ${m.main.label}`] : [...(m?.tags ?? []), ...(m?.items ?? [])].slice(0, 12), linked: !!m && (!!m.main || m.tags.length + m.items.length > 0) };
  }).filter((r) => r.cost || r.net).sort((a, b) => b.cost - a.cost || b.net - a.net);

  return {
    period: { start: opts.start, end: opts.end }, previous: { start: prev.start, end: prev.end, cutoff: win.cutoff, costUntil }, bucket,
    filters: { marketerId: opts.marketerId ?? null, marketerName: opts.marketerId ? who(opts.marketerId) : null, teamId: opts.teamId ?? null, teamName: opts.teamId === UNASSIGNED_TEAM ? 'Chưa phân team' : teams.find((t) => t.id === opts.teamId)?.name ?? null, product },
    team, split: { current: splitOf(rowsOf(3)), prev: splitOf(rowsOf(6)) },
    ...(opts.theoNgay ? { chiPhiNgay: rowsOf(0).filter((r) => picked(String(r.marketer_id))).map((r) => ({ id: String(r.marketer_id), ngay: String(r.day), chiPhi: n(r.amount) })) } : {}),
    ...(motNgay ? { gio: { nay: gioCua(dauGio), truoc: gioCua(dauGio + 2) } } : {}),
    current, prev: previous, timeline, people, teams: teamRows, products: productRows,
    unmatchedSheet: await unmatchedSheetCosts(db, opts.posIds, opts.start, opts.end, src.orders),
  };
}
