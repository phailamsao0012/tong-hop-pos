// Chi phí quảng cáo nhập tay / Excel theo marketer (kế hoạch quản trị, giai đoạn 3c · 26/09/2026).
// Không kéo API quảng cáo (mỗi người một tài khoản): marketer hoặc trưởng team tự nhập chi phí theo ngày, có thể kèm chiến dịch.
// Bảng tự tạo khi cần (một lần mỗi isolate), drizzle/0030_ad_costs.sql ghi lại cùng nội dung.
import { env } from 'cloudflare:workers';
import { adCostSource } from '@/lib/ops/cost-allocation';
import { NET } from '@/lib/reports/stats';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { MKT_STAFF, leadSellerFilter, teamSubquery, type Team, notSan } from '@/lib/teams/team';
import { mktClosedStatus } from '@/lib/reports/mkt-closed';

// Nhớ bằng cờ, không giữ Promise dùng chung giữa các yêu cầu (yêu cầu bị hủy giữa chừng làm yêu cầu khác chờ mãi).
// Các lệnh đều IF NOT EXISTS / kiểm tra cột trước, chạy trùng khi hai yêu cầu cùng lúc vẫn an toàn.
let ready = false;
export async function ensureAdCostSchema() {
  if (ready) return;
  {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ad_costs (
      id TEXT PRIMARY KEY, day TEXT NOT NULL, marketer_id TEXT NOT NULL, amount INTEGER NOT NULL, campaign TEXT, note TEXT,
      created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ad_costs_day ON ad_costs (day, marketer_id)').run();
    // Nguồn dòng: null = nhập tay / Excel; "sheet:<mã file>" = Google Sheet gửi lên (lib/sheet-costs.ts), mỗi lần nhận thay cả nguồn.
    const cols = await env.DB.prepare('PRAGMA table_info(ad_costs)').all<{ name: string }>();
    if (!cols.results.some((c) => c.name === 'source')) await env.DB.prepare('ALTER TABLE ad_costs ADD COLUMN source TEXT').run().catch(() => undefined);
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ad_costs_source ON ad_costs (source)').run();
    // SĐT / Đơn / DT marketer tự ghi trên sheet (lib/sheet-costs.ts), để đối chiếu với đơn Pancake (anh Vũ 12/10/2026). Bảng mới, không đụng ad_costs.
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS sheet_mkt_stats (source TEXT NOT NULL, day TEXT NOT NULL, marketer_id TEXT NOT NULL, product TEXT NOT NULL DEFAULT '',
      phones INTEGER NOT NULL DEFAULT 0, orders INTEGER NOT NULL DEFAULT 0, revenue INTEGER NOT NULL DEFAULT 0)`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sheet_mkt_stats_day ON sheet_mkt_stats (day, marketer_id)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sheet_mkt_stats_source ON sheet_mkt_stats (source)').run();
  }
  ready = true;
}

export type CostInput = { day: string; marketerId: string; amount: number; campaign?: string | null; note?: string | null };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function validCost(c: Partial<CostInput>): c is CostInput {
  return !!c && typeof c.day === 'string' && DAY.test(c.day) && typeof c.marketerId === 'string' && !!c.marketerId.trim()
    && typeof c.amount === 'number' && Number.isFinite(c.amount) && c.amount >= 0 && c.amount < 1e12;
}

export async function addCosts(rows: CostInput[], userId: string) {
  await ensureAdCostSchema();
  const now = new Date().toISOString();
  const stmts = rows.map((r) => env.DB.prepare('INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,note,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), r.day, r.marketerId.trim(), Math.round(r.amount), r.campaign?.trim().slice(0, 120) || null, r.note?.trim().slice(0, 300) || null, userId, now, now));
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return rows.length;
}

/** Xóa một dòng: người đã nhập dòng đó, chủ hệ thống hoặc giám đốc. Trả false khi không có quyền / không thấy. */
export async function deleteCost(id: string, userId: string, canAll: boolean) {
  await ensureAdCostSchema();
  const r = await env.DB.prepare(`DELETE FROM ad_costs WHERE id=?${canAll ? '' : ' AND created_by=?'}`).bind(...(canAll ? [id] : [id, userId])).run();
  return Number(r.meta.changes ?? 0) > 0;
}

export type NewSplit = { newOrders: number; newNet: number; cskhOrders: number; cskhNet: number; otherNet: number };
export const emptyNewSplit = (): NewSplit => ({ newOrders: 0, newNet: 0, cskhOrders: 0, cskhNet: 0, otherNet: 0 });
/** Đơn New = đơn MKT đã xác nhận do người bán thuộc Sale chốt. */
/** Chi phí ghi theo tên trên sheet chưa ghép tài khoản POS ("sheet:<tên>") trong kỳ: không cộng vào số Marketing (anh Vũ 19/11/2026
 *  "bỏ hẳn đi"), chỉ để nhắc ghép ở bảng Marketer và trang Chi phí & ROAS. */
/** orders: bảng đơn dùng chia chi phí theo POS (lib/ops/cost-allocation.ts). */
export async function unmatchedSheetCosts(db: D1Database, posIds: string[], start: string, end: string, orders = 'raw_pos_orders') {
  const r = await db.prepare(`SELECT substr(marketer_id,7) AS name, SUM(amount) AS cost FROM ${adCostSource(posIds, start, end, orders)} WHERE day>=? AND day<=? AND marketer_id LIKE 'sheet:%' GROUP BY 1 HAVING SUM(amount)>0 ORDER BY 2 DESC`)
    .bind(start, end).all<{ name: string; cost: number }>().catch(() => ({ results: [] as { name: string; cost: number }[] }));
  return r.results.map((x) => ({ name: x.name, cost: Number(x.cost) }));
}
export function newSplitSql(seller = 'seller_id', net = NET) {
  const sale = `${seller} IN ${teamSubquery('sale')}`, care = `${seller} IN ${teamSubquery('cskh')}`;
  return `SUM(CASE WHEN ${sale} THEN 1 ELSE 0 END) AS newOrders,
    COALESCE(SUM(CASE WHEN ${sale} THEN ${net} ELSE 0 END),0) AS newNet,
    SUM(CASE WHEN ${care} THEN 1 ELSE 0 END) AS cskhOrders,
    COALESCE(SUM(CASE WHEN ${care} THEN ${net} ELSE 0 END),0) AS cskhNet,
    COALESCE(SUM(CASE WHEN COALESCE(${sale},0)=0 AND COALESCE(${care},0)=0 THEN ${net} ELSE 0 END),0) AS otherNet`;
}
type MktRow = { cost: number; orders: number; phones: number; closed: number; net: number } & NewSplit;
/** Dùng chung ba nơi; giữ phạm vi marketer có chi phí, chỉ dùng New cho tỷ số QC. */
export function mktTotal(rows: MktRow[], team: Team = 'all') {
  const sum = (k: keyof MktRow, only = false) => rows.filter((r) => !only || r.cost > 0).reduce((t, r) => t + r[k], 0);
  const covered = { net: sum('newNet', true), closed: sum('newOrders', true), phones: sum('phones', true), marketers: rows.filter((r) => r.cost > 0).length };
  const cost = sum('cost'), newNet = sum('newNet'), newOrders = sum('newOrders'), cskhNet = sum('cskhNet'), cskhOrders = sum('cskhOrders');
  return {
    cost, orders: sum('orders'), phones: sum('phones'),
    net: team === 'sale' ? newNet : team === 'cskh' ? cskhNet : sum('net'),
    closed: team === 'sale' ? newOrders : team === 'cskh' ? cskhOrders : sum('closed'),
    newNet, newOrders, cskhNet, cskhOrders, otherNet: sum('otherNet'), covered,
    roas: team !== 'cskh' && cost ? covered.net / cost : null,
    costPerClosed: team !== 'cskh' && cost && covered.closed ? cost / covered.closed : null,
    costPerLead: cost && covered.phones ? cost / covered.phones : null,
    costShare: team !== 'cskh' && covered.net ? cost / covered.net : null,
  };
}

/** Số MKT gọn cho Tổng quan POS: cùng câu và cùng cách tính ô tổng với trang Chi phí & ROAS (roasReport), bỏ phần tên và danh sách nhập. */
export async function mktSummary(opts: { posIds: string[]; start: string; end: string; team?: Team }) {
  await ensureAdCostSchema();
  const db = env.DB;
  const { startUtc, endUtc } = vnRangeUtc(opts.start, opts.end);
  const ph = opts.posIds.map(() => '?').join(',');
  const mk = "NULLIF(TRIM(marketer_id),'')";
  const [costs, leads, closed] = await db.batch([
    db.prepare(`SELECT marketer_id, SUM(amount) AS amount FROM ${adCostSource(opts.posIds, opts.start, opts.end)} WHERE day>=? AND day<=?${notSan('marketer_id')} GROUP BY marketer_id`).bind(opts.start, opts.end),
    db.prepare(`SELECT ${mk} AS marketer_id, COUNT(*) AS orders, COUNT(DISTINCT phone) AS phones FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND status_code<>7 AND ${mk} IS NOT NULL AND marketer_id IN ${MKT_STAFF}${leadSellerFilter('seller_id', opts.team)}${notSan('marketer_id')} GROUP BY 1`).bind(...opts.posIds, startUtc, endUtc),
    db.prepare(`SELECT ${mk} AS marketer_id, COUNT(*) AS closed, COALESCE(SUM(${NET}),0) AS net, ${newSplitSql()} FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND first_confirmed_at IS NOT NULL AND ${mktClosedStatus('status_code')} AND ${mk} IS NOT NULL AND marketer_id IN ${MKT_STAFF}${notSan('marketer_id')} GROUP BY 1`).bind(...opts.posIds, startUtc, endUtc),
  ]);
  const m = new Map<string, MktRow>();
  const get = (id: string) => { let x = m.get(id); if (!x) { x = { cost: 0, orders: 0, phones: 0, closed: 0, net: 0, ...emptyNewSplit() }; m.set(id, x); } return x; };
  for (const r of costs.results as { marketer_id: string; amount: number }[]) get(r.marketer_id).cost = Number(r.amount);
  for (const r of leads.results as { marketer_id: string; orders: number; phones: number }[]) { const x = get(r.marketer_id); x.orders = Number(r.orders); x.phones = Number(r.phones); }
  for (const r of closed.results as ({ marketer_id: string; closed: number; net: number } & NewSplit)[]) { const x = get(r.marketer_id); x.closed = Number(r.closed); x.net = Number(r.net); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] = Number(r[k]); }
  return { ...mktTotal([...m.values()], opts.team), hasCost: (costs.results as unknown[]).length > 0 };
}

/** ROAS theo marketer: chi phí đã nhập × số (đơn tạo có marketer) và đơn chốt / doanh thu (đơn đã xác nhận, theo ngày tạo đơn từ 27/11/2026) cùng kỳ. */
export async function roasReport(opts: { posIds: string[]; start: string; end: string; team?: Team; /** Phạm vi của Leader, Mentor MKT: chỉ các marketer này. */ chiNguoi?: string[] | null }) {
  await ensureAdCostSchema();
  const db = env.DB;
  const { startUtc, endUtc } = vnRangeUtc(opts.start, opts.end);
  const ph = opts.posIds.map(() => '?').join(',');
  const mk = "NULLIF(TRIM(marketer_id),'')";
  const chi = opts.chiNguoi ? ` AND marketer_id IN (${opts.chiNguoi.map((x) => `'${x.replaceAll("'", "''")}'`).join(',')})` : '';
  const [costs, entries, leads, closed, names, daily] = await db.batch([
    db.prepare(`SELECT marketer_id, SUM(amount) AS amount, COUNT(*) AS n FROM ${adCostSource(opts.posIds, opts.start, opts.end)} WHERE day>=? AND day<=?${notSan('marketer_id')}${chi} GROUP BY marketer_id`).bind(opts.start, opts.end),
    db.prepare(`SELECT id, day, marketer_id, amount, campaign, note, created_at FROM ad_costs WHERE day>=? AND day<=?${chi} ORDER BY day DESC, created_at DESC LIMIT 500`).bind(opts.start, opts.end),
    db.prepare(`SELECT ${mk} AS marketer_id, COUNT(*) AS orders, COUNT(DISTINCT phone) AS phones, SUM(${mktClosedStatus('status_code')}) AS closed_leads FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND status_code<>7 AND ${mk} IS NOT NULL AND marketer_id IN ${MKT_STAFF}${leadSellerFilter('seller_id', opts.team)}${notSan('marketer_id')}${chi} GROUP BY 1`).bind(...opts.posIds, startUtc, endUtc),
    db.prepare(`SELECT ${mk} AS marketer_id, COUNT(*) AS closed, COALESCE(SUM(${NET}),0) AS net, ${newSplitSql()}, SUM(status_code IN (4,5,15)) AS returned FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND first_confirmed_at IS NOT NULL AND ${mktClosedStatus('status_code')} AND ${mk} IS NOT NULL AND marketer_id IN ${MKT_STAFF}${notSan('marketer_id')}${chi} GROUP BY 1`).bind(...opts.posIds, startUtc, endUtc),
    db.prepare("SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE name<>'' GROUP BY user_id"),
    db.prepare(`SELECT day, SUM(amount) AS amount FROM ${adCostSource(opts.posIds, opts.start, opts.end)} WHERE day>=? AND day<=?${notSan('marketer_id')}${chi} GROUP BY day ORDER BY day`).bind(opts.start, opts.end),
  ]);
  const nameRows = names.results as { user_id: string; name: string; department: string | null }[];
  const nameMap = new Map(nameRows.map((r) => [r.user_id, r]));
  const who = (id: string) => nameMap.get(id)?.name ?? (id.startsWith('sheet:') ? `${id.slice(6)} (Sheet)` : `NV ${id.slice(0, 8)}`);
  const m = new Map<string, { marketerId: string; cost: number; entries: number; orders: number; phones: number; closedLeads: number; closed: number; net: number; returned: number } & NewSplit>();
  const get = (id: string) => { let x = m.get(id); if (!x) { x = { marketerId: id, cost: 0, entries: 0, orders: 0, phones: 0, closedLeads: 0, closed: 0, net: 0, returned: 0, ...emptyNewSplit() }; m.set(id, x); } return x; };
  for (const r of costs.results as { marketer_id: string; amount: number; n: number }[]) { const x = get(r.marketer_id); x.cost = Number(r.amount); x.entries = Number(r.n); }
  for (const r of leads.results as { marketer_id: string; orders: number; phones: number; closed_leads: number }[]) { const x = get(r.marketer_id); x.orders = Number(r.orders); x.phones = Number(r.phones); x.closedLeads = Number(r.closed_leads ?? 0); }
  for (const r of closed.results as ({ marketer_id: string; closed: number; net: number; returned: number } & NewSplit)[]) { const x = get(r.marketer_id); x.closed = Number(r.closed); x.net = Number(r.net); for (const k of ["newOrders", "newNet", "cskhOrders", "cskhNet", "otherNet"] as const) x[k] = Number(r[k]); x.returned = Number(r.returned); }
  const rows = [...m.values()].map((x) => ({
    ...x, name: who(x.marketerId), department: nameMap.get(x.marketerId)?.department ?? null,
    ...mktTotal([x], opts.team),
    // Chốt số = đơn tạo trong kỳ nay đã chốt ÷ đơn tạo trong kỳ (không vượt 100%).
    closeRate: x.orders ? x.closedLeads / x.orders * 100 : null, returnRate: x.closed ? x.returned / x.closed * 100 : null,
  })).sort((a, b) => b.net - a.net);
  // Danh sách marketer để chọn khi nhập: ai có đơn trong kỳ + ai thuộc bộ phận / tên có chữ MKT, Marketing.
  const options = new Map<string, string>();
  for (const r of rows) options.set(r.marketerId, r.name);
  for (const r of nameRows) if ((!opts.chiNguoi || opts.chiNguoi.includes(r.user_id)) && /mkt|marketing/i.test(`${r.department ?? ''} ${r.name}`)) options.set(r.user_id, r.name);
  return {
    period: { start: opts.start, end: opts.end },
    total: mktTotal(rows, opts.team), team: opts.team ?? 'all',
    rows, unmatchedSheet: opts.chiNguoi ? [] : await unmatchedSheetCosts(db, opts.posIds, opts.start, opts.end),
    daily: (daily.results as { day: string; amount: number }[]).map((r) => ({ day: r.day, amount: Number(r.amount) })),
    entries: (entries.results as { id: string; day: string; marketer_id: string; amount: number; campaign: string | null; note: string | null; created_at: string }[])
      .map((e) => ({ id: e.id, day: e.day, marketerId: e.marketer_id, marketerName: who(e.marketer_id), amount: Number(e.amount), campaign: e.campaign, note: e.note, createdAt: e.created_at })),
    marketers: [...options.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    definitions: {
      cost: 'Chi phí = số tiền marketer / trưởng team tự nhập theo ngày (nhập tay hoặc tải file Excel theo mẫu). Web không tự lấy từ tài khoản quảng cáo.',
      leads: 'Số = SĐT khác nhau trên đơn tạo trong kỳ có Marketer là người này (trừ đơn xóa; chỉ nhân viên MKT).',
      roas: 'ROAS = DT chốt (Sale chốt); CP/đơn = chi phí ÷ đơn New; % chi phí = chi phí ÷ DT chốt. CSKH không vào ROAS. Doanh thu (theo ngày tạo đơn, sau giảm trừ, kể cả đơn hủy / hoàn sau đó; chỉ Marketer được tính doanh số, tên có hậu tố MKT…) ÷ chi phí cùng kỳ. Ô tổng chỉ tính các marketer đã nhập chi phí, để marketer chưa nhập không làm ROAS cao ảo.',
      quality: 'Tỷ lệ chốt số = đơn chốt ÷ đơn tạo; hoàn = đơn chốt đang ở trạng thái hoàn ÷ đơn chốt.',
    },
  };
}
