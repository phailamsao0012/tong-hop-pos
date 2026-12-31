// Bấm ô ở bảng Xếp hạng marketer: danh sách từng đơn / từng số của đúng ô đó (anh Vũ duyệt 11/12/2026 15h25 "ok popup đơn chốt").
// Điều kiện mỗi ô chép đúng câu tính số của bảng (lib/reports/marketing-overview.ts, rankSums / sums), cùng phạm vi trang (mktScope),
// nên dòng cộng cuối khớp con số đã bấm. Một câu SQL mỗi ô, tối đa CELL_LIMIT dòng; tổng đếm trên đủ tập (hàm cửa sổ) để vẫn khớp khi bị cắt.
// Chỉ đọc bảng đơn gốc (có tên khách, tỉnh, đường dẫn đơn); không gọi Pancake. SĐT luôn che giữa.
import { env } from 'cloudflare:workers';
import type { resolveMktLens } from '@/lib/shared/scope-filter';
import { NET } from '@/lib/reports/stats';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { POS } from '@/lib/shared/report-model';
import { jsonDuoc, rawJsonJoin } from '@/lib/pancake/raw-json';
import { saleItemPredicate, stageSql, STAGES, type MarketingStage } from '@/lib/reports/marketing-report';
import { RAW_SOURCE } from '@/lib/reports/mkt-source';
import { bothSides, orderHasSpKey } from '@/lib/reports/mkt-cskh-chot';
import { EVER_CONFIRMED, mktScope } from '@/lib/reports/marketing-overview';

export const CELL_LIMIT = 2000;
/** Ô bấm được. Số đơn: new, xnKho, di, nhan. Tiền: dt, dtNhan, cskh, huy, hoan. Số điện thoại: ve, chua. */
export const MKT_CELLS = ['ve', 'chua', 'new', 'xnKho', 'dt', 'dtNhan', 'cskh', 'di', 'huy', 'hoan', 'nhan'] as const;
export type MktCell = (typeof MKT_CELLS)[number];
/** Khối "Đơn MKT do CSKH chốt" (28/12/2026): mọi đơn chốt, do CSKH, do Sale, người bán khác. Luôn mốc đã chốt, không theo nút Sale / CSKH đầu trang. */
export const CHOT_CELLS = ['chot', 'chotCskh', 'chotSale', 'chotKhac'] as const;
export type ChotCell = (typeof CHOT_CELLS)[number];
export type DonCell = MktCell | ChotCell;
export const isChotCell = (cell: string): cell is ChotCell => (CHOT_CELLS as readonly string[]).includes(cell);
export const PHONE_CELLS: readonly MktCell[] = ['ve', 'chua'];
/** Ô nào cộng tiền (dòng cộng khớp tiền), ô nào đếm đơn. */
export const MONEY_CELLS: readonly MktCell[] = ['dt', 'dtNhan', 'cskh', 'huy', 'hoan'];

/** SĐT che giữa: 3 số đầu, ba chấm, 3 số cuối. */
export const maskMid = (v: string | null) => {
  const d = (v ?? '').replace(/\D/g, '');
  return d.length >= 7 ? `${d.slice(0, 3)}•••${d.slice(-3)}` : d ? '•••' : '';
};

type Lens = Exclude<Awaited<ReturnType<typeof resolveMktLens>>, Response>;
export type CellOrder = { id: string; orderId: string; pos: string; closedAt: string | null; createdAt: string; assignedAt: string | null; customer: string; phone: string; province: string | null;
  items: { name: string; qty: number }[]; seller: string | null; status: string; statusCode: number; bad: boolean; net: number; link: string | null };
export type CellPhone = { phone: string; firstAt: string; assignedAt: string | null; seller: string | null; orders: number; closed: boolean; customer: string };
export type CellResult = { cell: DonCell; kind: 'orders' | 'phones'; count: number; money: number; sent: number; bad: number; truncated: boolean; limit: number;
  orders: CellOrder[]; phones: CellPhone[] };

/** row: 'all' | 'm:<mã marketer>' | 't:<mã team>'. stage: mốc của các ô theo mốc (DT chốt, DT đã nhận, DT CSKH). */
export async function mktCellOrders(p: URLSearchParams, posIds: string[], start: string, end: string, lens: Lens, cell: DonCell, row: string, stage: MarketingStage, sp = '', nguoi: string[] = []): Promise<CellResult | null> {
  const chot = isChotCell(cell);
  const sc = await mktScope(chot ? bothSides(p) : p, posIds, start, end, lens, RAW_SOURCE);
  if (!sc) return null;
  const src = RAW_SOURCE, net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const sale = `o.seller_id IN ${sc.saleSellers}`, cskh = `o.seller_id IN ${sc.cskhSellers}`;
  let rowSql = '';
  const rowBinds: string[] = [];
  if (row.startsWith('m:')) { rowSql = ` AND ${sc.marketer}=?`; rowBinds.push(row.slice(2, 102)); }
  else if (row.startsWith('t:')) { rowSql = ` AND (${sc.teamGroup.sql})=?`; rowBinds.push(...sc.teamGroup.binds, row.slice(2, 102)); }
  // Ô % chi phí / DT New đã nhận: dòng team, dòng tổng chỉ tính người có chi phí, nên danh sách thu hẹp đúng các marketer đó.
  if (nguoi.length) { rowSql += ` AND ${sc.marketer} IN (SELECT value FROM json_each(?))`; rowBinds.push(JSON.stringify(nguoi)); }
  if (chot && sp) { rowSql += ` AND ${orderHasSpKey()}`; rowBinds.push(sp); }
  const S = STAGES.includes(stage) ? stage : 'confirmed';
  const rank = { where: `${sc.scoped} AND ${sc.period}`, binds: sc.selectedBinds };
  const cohort = { where: sc.cohortWhere, binds: sc.cohortBinds };
  const conds: Record<Exclude<DonCell, 've' | 'chua'>, [typeof rank, string]> = {
    new: [rank, `${EVER_CONFIRMED} AND ${sale}`],
    xnKho: [rank, `${EVER_CONFIRMED} AND ${sale} AND ${src.packed('o')}`],
    dt: [rank, `(${stageSql(S, 'o', src.packed)}) AND ${sale}`],
    dtNhan: [rank, `(${stageSql(S, 'o', src.packed)}) AND ${sale} AND o.status_code IN (3,16)`],
    cskh: [rank, `(${stageSql(S, 'o', src.packed)}) AND ${cskh}`],
    di: [rank, `${EVER_CONFIRMED} AND ${sale} AND ${src.packed('o')}`],
    huy: [rank, `${EVER_CONFIRMED} AND ${sale} AND ${src.neverSentCancelled('o')}`],
    hoan: [rank, `${EVER_CONFIRMED} AND ${sale} AND ${src.packed('o')} AND ${src.afterPackReturned('o')}`],
    nhan: [cohort, 'o.status_code IN (3,16)'],
    chot: [rank, stageSql('confirmed', 'o', src.packed)],
    chotCskh: [rank, `${stageSql('confirmed', 'o', src.packed)} AND ${cskh}`],
    chotSale: [rank, `${stageSql('confirmed', 'o', src.packed)} AND ${sale}`],
    chotKhac: [rank, `${stageSql('confirmed', 'o', src.packed)} AND (o.seller_id IS NULL OR (o.seller_id NOT IN ${sc.cskhSellers} AND o.seller_id NOT IN ${sc.saleSellers}))`],
  };
  const names = new Map(((await env.DB.prepare(sc.namesSql).all<{ user_id: string; name: string }>()).results).map((r) => [String(r.user_id), r.name]));
  const nameOf = (id: string | null) => (id ? names.get(id) ?? `NV ${id.slice(0, 8)}` : null);
  const posName = (id: string) => POS.find((x) => x.id === id)?.name ?? id;
  const empty = { orders: [] as CellOrder[], phones: [] as CellPhone[] };

  if (cell === 've' || cell === 'chua') {
    // Số về = SĐT khác nhau trên đơn tạo trong kỳ đã chia cho Sale (createdNewPhones); chưa chốt = trong đó chưa có đơn Sale nào đã chốt.
    const phone = "NULLIF(TRIM(o.phone),'')";
    const rows = (await env.DB.prepare(`SELECT ${phone} AS phone, MIN(o.created_at) AS first_at, MIN(o.seller_assigned_at) AS assigned_at,
        MAX(o.seller_id) AS seller_id, COUNT(*) AS orders, MAX(CASE WHEN ${EVER_CONFIRMED} THEN 1 ELSE 0 END) AS closed, MAX(COALESCE(o.customer_name,'')) AS customer,
        COUNT(*) OVER () AS total_n
      FROM raw_pos_orders o WHERE ${cohort.where}${rowSql} AND ${sale} AND ${phone} IS NOT NULL
      GROUP BY ${phone}${cell === 'chua' ? ` HAVING MAX(CASE WHEN ${EVER_CONFIRMED} THEN 1 ELSE 0 END)=0` : ''}
      ORDER BY first_at LIMIT ${CELL_LIMIT}`).bind(...cohort.binds, ...rowBinds).all<{ phone: string; first_at: string; assigned_at: string | null; seller_id: string | null; orders: number; closed: number; customer: string; total_n: number }>()).results;
    const count = Number(rows[0]?.total_n ?? 0);
    return { cell, kind: 'phones', count, money: 0, sent: 0, bad: 0, truncated: count > rows.length, limit: CELL_LIMIT, ...empty,
      phones: rows.map((r) => ({ phone: maskMid(r.phone), firstAt: r.first_at, assignedAt: r.assigned_at, seller: nameOf(r.seller_id), orders: Number(r.orders), closed: !!Number(r.closed), customer: r.customer })) };
  }

  const [base, cond] = conds[cell];
  const rj = rawJsonJoin('o');
  const timeCol = base === cohort ? 'o.created_at' : `COALESCE(o.first_confirmed_at,o.created_at)`;
  const rows = (await env.DB.prepare(`SELECT o.id, o.source_order_id, o.pos_id, o.first_confirmed_at, o.created_at, o.seller_assigned_at, o.customer_name, o.phone, o.seller_id, o.status_code,
      ${net} AS net, json_extract(${jsonDuoc(rj.expr)},'$.shipping_address.province_name') AS province, json_extract(${jsonDuoc(rj.expr)},'$.order_link') AS link,
      (SELECT json_group_array(json_object('n',i.name,'q',i.quantity)) FROM raw_pos_order_items i WHERE i.order_id=o.id AND ${saleItemPredicate('i')}) AS items,
      COUNT(*) OVER () AS total_n, SUM(${net}) OVER () AS total_net,
      SUM(CASE WHEN o.status_code IN (2,3,16) THEN 1 ELSE 0 END) OVER () AS total_sent, SUM(CASE WHEN o.status_code IN (4,5,15,6) THEN 1 ELSE 0 END) OVER () AS total_bad
    FROM raw_pos_orders o ${rj.join} WHERE ${base.where}${rowSql} AND ${cond}
    ORDER BY ${timeCol}, o.id LIMIT ${CELL_LIMIT}`).bind(...base.binds, ...rowBinds).all<Record<string, string | number | null>>()).results;
  const f = rows[0];
  const count = Number(f?.total_n ?? 0);
  const items = (v: unknown) => { try { return (JSON.parse(typeof v === 'string' ? v : '[]') as { n: string; q: number }[]).map((x) => ({ name: String(x.n ?? ''), qty: Number(x.q ?? 0) })); } catch { return []; } };
  return { cell, kind: 'orders', count, money: Number(f?.total_net ?? 0), sent: Number(f?.total_sent ?? 0), bad: Number(f?.total_bad ?? 0), truncated: count > rows.length, limit: CELL_LIMIT, ...empty,
    orders: rows.map((r) => {
      const code = Number(r.status_code);
      return { id: String(r.id), orderId: String(r.source_order_id ?? ''), pos: posName(String(r.pos_id)), closedAt: (r.first_confirmed_at as string | null) ?? null, createdAt: String(r.created_at),
        assignedAt: (r.seller_assigned_at as string | null) ?? null, customer: String(r.customer_name ?? ''), phone: maskMid(r.phone as string | null), province: (r.province as string | null) ?? null,
        items: items(r.items), seller: nameOf((r.seller_id as string | null) ?? null), status: ORDER_STATUS[code] ?? String(code), statusCode: code, bad: [4, 5, 15, 6].includes(code), net: Number(r.net ?? 0),
        link: typeof r.link === 'string' && r.link.startsWith('https://') ? r.link : null };
    }) };
}
