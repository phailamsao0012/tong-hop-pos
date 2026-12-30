// Khối "Đơn MKT do CSKH chốt" ở trang Marketing (anh duyệt plan 28/12/2026 13h47): trong đơn của marketer, bao nhiêu do CSKH chốt, theo từng
// marketer, team MKT, cả bộ phận; theo đơn, doanh thu, sản phẩm. Web và app dùng chung hàm này.
// Cùng phạm vi với bảng Xếp hạng marketer (mktScope) ở mốc đã chốt, chỉ bỏ nút Sale / CSKH đầu trang vì tỉ lệ cần đủ hai bên.
// Người bán không thuộc Sale lẫn CSKH để riêng ("người bán khác") nên tổng luôn bằng số đơn chốt của trang Marketing.
import { env } from 'cloudflare:workers';
import type { SessionUser } from '@/lib/auth/auth';
import type { resolveMktLens } from '@/lib/shared/scope-filter';
import { SP_BY_KH, SP_CHUNG, spKhSql } from '@/lib/shared/san-pham-chung';
import { mktScope } from '@/lib/reports/marketing-overview';
import { saleItemPredicate, stageSql } from '@/lib/reports/marketing-report';
import { mktReadSource, withItems, type MktSource } from '@/lib/reports/mkt-source';
import { NET } from '@/lib/reports/stats';
import { xemSoCskh } from '@/lib/reports/so-cskh';
import { UNASSIGNED_TEAM } from '@/lib/teams/marketing-teams';
import { lensTeam, scopeTeams } from '@/lib/teams/team';

type Lens = Exclude<Awaited<ReturnType<typeof resolveMktLens>>, Response>;
type Nums = { orders: number; net: number; cskhOrders: number; cskhNet: number; saleOrders: number; saleNet: number; otherOrders: number; otherNet: number };
export type ChotLine = Nums & { row: string; id: string; name: string; teamName: string | null; cskhOrderRate: number | null; cskhNetRate: number | null };
export type ChotProduct = { key: string; name: string; orders: number; quantity: number; lineTotal: number; cskhOrders: number; cskhQuantity: number; cskhLineTotal: number; cskhOrderRate: number | null };
export type ChotGifts = Omit<ChotProduct, 'lineTotal' | 'cskhLineTotal'>;
export type MktCskhChot = {
  period: { start: string; end: string }; basis: 'created' | 'confirmed'; limited: boolean; row: string;
  /** Số điện thoại khác nhau trên đơn tạo trong kỳ: moi = giao Sale (đúng "Số về"), cskh = giao CSKH, chung = nằm ở cả hai. null: không được xem số chia của CSKH. */
  so: { moi: number; cskh: number; chung: number } | null;
  /** Trong đơn CSKH chốt, phần hủy sau khi chốt: trang CSKH không tính phần này, nên "CSKH" ở đây trừ phần này = "Từ Marketing" ở trang CSKH. */
  cskhHuy: { orders: number; net: number };
  total: ChotLine | null; teams: ChotLine[]; marketers: ChotLine[]; products: ChotProduct[]; gifts: ChotGifts | null; definitions: Record<string, string>;
};

export const GIFT_KEY = 'qua';
export const ROW_RE = /^(all|[mt]:[\w.:-]{1,100})$/;
/** Khoá sản phẩm: ký hiệu tên chung, 'qua' (quà tặng, phụ kiện), hoặc 'n:<tên>' khi tên chưa xếp nhóm. */
export const isSpKey = (v: string) => v === GIFT_KEY || Object.hasOwn(SP_BY_KH, v) || (v.startsWith('n:') && v.length > 2 && v.length <= 200);
const NOT_GOODS = SP_CHUNG.filter((s) => s.nhom === 'Không tính là hàng bán').map((s) => `'${s.kh}'`).join(',');
/** Khoá sản phẩm của một dòng hàng (bí danh a, số lượng > 0). */
const spKeySql = (a: string) => `(CASE WHEN NOT (${saleItemPredicate(a)}) OR COALESCE(${spKhSql(`${a}.name`)},'') IN (${NOT_GOODS}) THEN '${GIFT_KEY}' ELSE COALESCE(${spKhSql(`${a}.name`)},'n:'||TRIM(COALESCE(${a}.name,''))) END)`;
/** Đơn (bí danh o) có dòng hàng mang khoá sản phẩm (một tham số bind). */
export const orderHasSpKey = () => `EXISTS (SELECT 1 FROM raw_pos_order_items sp WHERE sp.order_id=o.id AND COALESCE(sp.quantity,0)>0 AND ${spKeySql('sp')}=?)`;

/** Tỉ lệ cần đủ Sale và CSKH: tài khoản chỉ được xem một bên hoặc chỉ team mình thì không có số. */
export const seesOneSide = (user: Pick<SessionUser, 'team' | 'teamScope'>) => user.team !== 'all' || !!user.teamScope || lensTeam() !== null || scopeTeams() !== null;
/** Bỏ nút Sale / CSKH đầu trang và mốc của trang. */
export const bothSides = (p: URLSearchParams) => { const q = new URLSearchParams(p); q.delete('team'); q.delete('stage'); return q; };
/** Điều kiện của dòng đã bấm: 'all' | 'm:<mã marketer>' | 't:<mã team>'. */
export function rowFilter(row: string, sc: { marketer: string; teamGroup: { sql: string; binds: string[] } }) {
  if (row.startsWith('m:')) return { sql: ` AND ${sc.marketer}=?`, binds: [row.slice(2)] };
  if (row.startsWith('t:')) return { sql: ` AND (${sc.teamGroup.sql})=?`, binds: [...sc.teamGroup.binds, row.slice(2)] };
  return { sql: '', binds: [] as string[] };
}

const rate = (a: number, b: number) => (b > 0 ? a / b * 100 : null);
const zero = (): Nums => ({ orders: 0, net: 0, cskhOrders: 0, cskhNet: 0, saleOrders: 0, saleNet: 0, otherOrders: 0, otherNet: 0 });
const line = (row: string, id: string, name: string, teamName: string | null, n: Nums): ChotLine => ({ row, id, name, teamName, ...n, cskhOrderRate: rate(n.cskhOrders, n.orders), cskhNetRate: rate(n.cskhNet, n.net) });
const byOrders = (a: ChotLine, b: ChotLine) => b.orders - a.orders || b.net - a.net || a.name.localeCompare(b.name, 'vi');

const DEFINITIONS = {
  'Đơn MKT': 'Đơn có Marketer là người của bộ phận MKT, đã xác nhận lần đầu (kể cả hủy / hoàn sau đó), đúng cách đếm của bảng Xếp hạng marketer.',
  'Do CSKH chốt': 'Trong các đơn đó, đơn có người bán thuộc CSKH theo hồ sơ Pancake. Tỉ lệ = đơn do CSKH chốt ÷ mọi đơn MKT đã chốt; doanh thu tính tương tự.',
  'Người bán khác': 'Đơn có người bán không thuộc Sale lẫn CSKH, hoặc chưa có người bán. Để riêng, không cộng vào Sale.',
  'Số': 'Số điện thoại khác nhau trên đơn tạo trong kỳ của marketer: New là đơn giao cho Sale (đúng Số về), CSKH là đơn giao cho CSKH. Một số có thể nằm ở cả hai.',
  'Sản phẩm': 'Gộp theo tên chung của sản phẩm trên mọi POS. Đơn có nhiều sản phẩm được đếm ở từng sản phẩm, nên cộng cột đơn sẽ lớn hơn tổng đơn. Quà tặng, phụ kiện để riêng và không tính tiền.',
};

/** src: nguồn đọc; test gọi thẳng để so hai nguồn. Trả null khi team Marketing trên URL không còn. */
export async function mktCskhChot(user: Pick<SessionUser, 'team' | 'teamScope'> & { role?: SessionUser['role'] }, params: URLSearchParams, posIds: string[], start: string, end: string, lens: Lens, row = 'all', source?: MktSource): Promise<MktCskhChot | null> {
  const p = bothSides(params);
  const src = source ?? await mktReadSource(env.DB, env, start, end);
  const sc = await mktScope(p, posIds, start, end, lens, src);
  if (!sc) return null;
  const base = { period: { start, end }, basis: sc.basis, row, definitions: DEFINITIONS };
  if (seesOneSide(user)) return { ...base, limited: true, so: null, cskhHuy: { orders: 0, net: 0 }, total: null, teams: [], marketers: [], products: [], gifts: null };

  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const side = `CASE WHEN o.seller_id IN ${sc.cskhSellers} THEN 'cskh' WHEN o.seller_id IN ${sc.saleSellers} THEN 'sale' ELSE 'other' END`;
  const from = src.from('o', sc.basis === 'confirmed' ? 'idx_raw_orders_pos_confirmed_status_money' : 'idx_raw_orders_pos_created_status_phone');
  const where = `${sc.scoped} AND ${sc.period} AND ${stageSql('confirmed', 'o', src.packed)}`;
  const only = rowFilter(row, sc);
  const giao = (nguoi: string) => `CASE WHEN o.seller_id IN ${nguoi} THEN NULLIF(TRIM(o.phone),'') END`;
  const xemSo = xemSoCskh(user.role);
  const [people, items, names, huy, so] = await env.DB.batch([
    env.DB.prepare(`SELECT ${sc.teamGroup.sql} AS team_id, ${sc.marketer} AS marketer_id, ${side} AS side, COUNT(*) AS n, COALESCE(SUM(${net}),0) AS net
      FROM ${from} WHERE ${where} GROUP BY 1,2,3`).bind(...sc.teamGroup.binds, ...sc.selectedBinds),
    // Gom từng đơn trước (một đơn có nhiều dòng cùng sản phẩm chỉ đếm một lần).
    env.DB.prepare(`WITH picked AS MATERIALIZED (SELECT o.id, ${side}='cskh' AS cskh FROM ${from} WHERE ${where}${only.sql}),
      per AS (SELECT p.id, p.cskh, ${withItems(spKeySql('i'), src)} AS k, SUM(COALESCE(i.quantity,0)) AS q, SUM(COALESCE(i.line_total,0)) AS money
        FROM picked p JOIN ${src.items} i ON i.order_id=p.id WHERE COALESCE(i.quantity,0)>0 GROUP BY 1,2,3)
      SELECT k, COUNT(*) AS orders, SUM(q) AS quantity, SUM(money) AS money, SUM(cskh) AS cskh_orders,
        SUM(CASE WHEN cskh THEN q ELSE 0 END) AS cskh_quantity, SUM(CASE WHEN cskh THEN money ELSE 0 END) AS cskh_money
      FROM per GROUP BY k ORDER BY orders DESC, money DESC, k`).bind(...sc.selectedBinds, ...only.binds),
    env.DB.prepare(sc.namesSql),
    env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(${net}),0) AS net FROM ${from} WHERE ${where} AND o.seller_id IN ${sc.cskhSellers} AND o.status_code=6`).bind(...sc.selectedBinds),
    // Cùng nhóm đơn với "Số về" (cohortWhere: tạo trong kỳ, bỏ đơn xoá), chỉ thêm người bán CSKH.
    xemSo ? env.DB.prepare(`SELECT COUNT(DISTINCT ${giao(sc.saleSellers)}) AS moi, COUNT(DISTINCT ${giao(sc.cskhSellers)}) AS cskh, COUNT(DISTINCT NULLIF(TRIM(o.phone),'')) AS tong
      FROM ${src.orders} o WHERE ${sc.scopeWith(` AND (o.seller_id IN ${sc.saleSellers} OR o.seller_id IN ${sc.cskhSellers})`)} AND o.created_at>=? AND o.created_at<? AND o.status_code<>7`).bind(...sc.cohortBinds) : env.DB.prepare('SELECT 0 AS moi WHERE 0'),
  ]);
  const h = huy.results[0] as { n: number; net: number } | undefined, d = so.results[0] as { moi: number; cskh: number; tong: number } | undefined;

  const nameOf = new Map((names.results as { user_id: string; name: string }[]).map((r) => [String(r.user_id), r.name]));
  const total = zero(), teams = new Map<string, Nums>(), marketers = new Map<string, Nums>();
  for (const r of people.results as { team_id: string; marketer_id: string; side: 'cskh' | 'sale' | 'other'; n: number; net: number }[]) {
    const t = teams.get(r.team_id) ?? zero(), m = marketers.get(r.marketer_id) ?? zero();
    teams.set(r.team_id, t); marketers.set(r.marketer_id, m);
    const n = Number(r.n), v = Number(r.net);
    for (const s of [total, t, m]) { s.orders += n; s.net += v; s[`${r.side}Orders`] += n; s[`${r.side}Net`] += v; }
  }
  const teamName = (id: string) => id === UNASSIGNED_TEAM ? 'Chưa phân nhóm' : sc.marketingTeams.find((t) => t.id === id)?.name ?? id;
  const products = (items.results as { k: string; orders: number; quantity: number; money: number; cskh_orders: number; cskh_quantity: number; cskh_money: number }[]).map((r): ChotProduct => ({
    key: r.k, name: r.k === GIFT_KEY ? 'Quà tặng, phụ kiện' : SP_BY_KH[r.k]?.ten ?? (r.k.slice(2) || 'Chưa có tên'),
    orders: Number(r.orders), quantity: Number(r.quantity), lineTotal: Number(r.money),
    cskhOrders: Number(r.cskh_orders), cskhQuantity: Number(r.cskh_quantity), cskhLineTotal: Number(r.cskh_money), cskhOrderRate: rate(Number(r.cskh_orders), Number(r.orders)),
  }));
  const g = products.find((x) => x.key === GIFT_KEY);
  return {
    ...base, limited: false,
    so: d ? { moi: Number(d.moi), cskh: Number(d.cskh), chung: Number(d.moi) + Number(d.cskh) - Number(d.tong) } : null,
    cskhHuy: { orders: Number(h?.n ?? 0), net: Number(h?.net ?? 0) },
    total: line('all', 'all', 'Cả bộ phận MKT', null, total),
    teams: [...teams].map(([id, n]) => line(`t:${id}`, id, teamName(id), null, n)).sort(byOrders),
    marketers: [...marketers].map(([id, n]) => line(`m:${id}`, id, nameOf.get(id) ?? `MKT ${id.slice(0, 8)}`, sc.teamByMember.get(id) ?? 'Chưa phân nhóm', n)).sort(byOrders),
    products: products.filter((x) => x.key !== GIFT_KEY),
    gifts: g ? { key: g.key, name: g.name, orders: g.orders, quantity: g.quantity, cskhOrders: g.cskhOrders, cskhQuantity: g.cskhQuantity, cskhOrderRate: g.cskhOrderRate } : null,
  };
}
