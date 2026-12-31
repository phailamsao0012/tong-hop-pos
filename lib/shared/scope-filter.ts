import { branchFilter, BRANCH_RE } from '@/lib/teams/branch';
import { parseTeam, scopeSet, teamFilter, type HrUnit } from '@/lib/teams/team';
import type { Team } from '@/lib/teams/team';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { marketingTeamFilter } from '@/lib/teams/marketing-teams';
import { parseScope } from '@/lib/shared/seg-lens';
import { locSql, parseLoc, type LocRule } from '@/lib/shared/loc-filter';

export type MktLens = { id: string; name: string; sql: string; ordersSql?: string;
  /** Chỉ áp cho bảng đơn gốc raw_pos_orders (bộ lọc Bao gồm / Loại trừ, lib/shared/loc-filter.ts), cột ghi kèm tên bảng. */
  rawSql?: string;
  /** Luật đã ghi vào rawSql và phần rawSql có trước đó, để lib/reports/loc-ids.ts xét bộ lọc một lần. */
  loc?: readonly LocRule[]; rawNen?: string };
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Chỉ đọc bản sao local; danh sách team dùng cùng nguồn với trang MKT (B1). */
export async function resolveMktLens(db: D1Database, params: URLSearchParams): Promise<MktLens | Response | null> {
  const id = params.get('mktTeam');
  if (!id || id === '__all') return null;
  const branch = params.get('branch');
  if (branch && !BRANCH_RE.test(branch)) return Response.json({ error: 'Mã chi nhánh không hợp lệ.' }, { status: 400 });
  const start = params.get('start'), end = params.get('end');
  if (start && end && (Date.parse(end) - Date.parse(start)) / 86400000 >= 120)
    return Response.json({ error: 'Lọc team MKT: chọn kỳ ngắn hơn (tối đa 120 ngày).' }, { status: 400 });
  const { teams } = await mktTeams(db);
  if (id !== '__unassigned' && !teams.some((t) => t.id === id))
    return Response.json({ error: 'Team Marketing không còn tồn tại.' }, { status: 400 });
  // Dùng danh sách thành viên đã giải quyết nguồn HR/local, kể cả nhóm không thuộc team.
  const members = id === '__unassigned' ? teams.flatMap((t) => t.memberIds) : teams.find((t) => t.id === id)!.memberIds;
  const filter = marketingTeamFilter(id === '__unassigned' ? id : 'selected', [{ id: 'selected', name: '', memberIds: members }], "COALESCE(NULLIF(TRIM(marketer_id),''),'')")!;
  let sql = filter.sql;
  for (const bind of filter.binds) sql = sql.replace('?', literal(bind));
  return { id, name: teams.find((t) => t.id === id)?.name ?? 'Không thuộc team MKT', sql };
}

/** Phạm vi MKT của tài khoản (?mscope=, chỉ scopeApi ghi): mã marketer được xem; null = không giới hạn. */
export const mscopeIds = (p: URLSearchParams): string[] | null => parseScope(p.get('mscope'))?.filter((x) => x.startsWith('ng_')).map((x) => x.slice(3)) ?? null;
export const mscopeSql = (p: URLSearchParams, cot: string): string => {
  const ids = mscopeIds(p);
  return ids === null ? '' : ids.length ? ` AND ${cot} IN (${ids.map(literal).join(',')})` : ' AND 0=1';
};

/** Như resolveMktLens, thêm phạm vi của Leader, Mentor MKT (31/12/2026): Tổng quan của họ chỉ tính đơn của marketer trong team. */
export async function resolveScopeLens(db: D1Database, params: URLSearchParams): Promise<MktLens | Response | null> {
  const lens = await resolveMktLens(db, params), sql = mscopeSql(params, 'marketer_id');
  if (!sql || lens instanceof Response) return lens;
  return { id: lens?.id ?? MSCOPE_LENS, name: lens?.name ?? '', sql: (lens?.sql ?? '') + sql };
}
export const MSCOPE_LENS = '__mscope';

/** Lọc ngay nguồn đơn, giữ nguyên bind và thời gian sự kiện của câu báo cáo cũ. */
export function lensSql(sql: string, lens: MktLens): string {
  // mkt_orders_slim: bảng gọn Marketing (báo cáo kỳ dài, lib/reports/mkt-source.ts) lọc đúng như bảng đơn gốc.
  return sql.replace(/\bFROM (raw_pos_orders|mkt_orders_slim|ad_costs)(?:\s+(o))?(?:\s+INDEXED BY (\w+))?/g,
    (_match, table: string, alias: string | undefined, index: string | undefined) =>
      `FROM (SELECT * FROM ${table}${index ? ` INDEXED BY ${index}` : ''} WHERE 1=1${lens.sql}${table !== 'ad_costs' ? lens.ordersSql ?? '' : ''}${table === 'raw_pos_orders' ? lens.rawSql ?? '' : ''}) AS ${alias ?? table}`);
}

/** Gắn bộ lọc Bao gồm / Loại trừ vào lớp lọc (có hoặc chưa có team MKT). Không có luật → giữ nguyên. */
export function withLocLens(lens: MktLens | null, rules: readonly LocRule[]): MktLens | null {
  if (!rules.length) return lens;
  const rawSql = locSql(rules, 'raw_pos_orders');
  return lens ? { ...lens, rawSql: (lens.rawSql ?? '') + rawSql, loc: rules, rawNen: lens.rawSql } : { id: '__loc', name: '', sql: '', rawSql, loc: rules };
}

/** Đọc ?loc= của route và trả env.DB đã lọc (trang Vận đơn, ô Hôm nay đã chuyển đi); sai cú pháp → 400. */
export function locDatabase(db: D1Database, params: URLSearchParams, lens: MktLens | null = null): D1Database | Response {
  const rules = parseLoc(params.get('loc'));
  if (!Array.isArray(rules)) return Response.json({ error: rules.error }, { status: 400 });
  const loc = withLocLens(lens, rules), team = teamScopeSql(params);
  return lensDatabase(db, team ? { ...(loc ?? { id: '__team', name: '', sql: '' }), rawSql: (loc?.rawSql ?? '') + team } : loc);
}

/** Trang Vận đơn của Leader, Mentor (31/12/2026): chỉ đơn có người lên đơn thuộc team (wscope), team MKT thì theo ô Marketer (mscope). */
function teamScopeSql(params: URLSearchParams): string {
  const team = parseScope(params.get('wscope'));
  return (team ? ` AND raw_pos_orders.seller_id IN ${scopeSet(team)}` : '') + mscopeSql(params, 'raw_pos_orders.marketer_id');
}

/** Cơ sở dữ liệu đã thu bảng đơn gốc về đơn của team (31/12/2026, anh Vũ "không ai được xem của team khác cả"); không có phạm vi thì trả nguyên. */
export function teamDatabase(db: D1Database, params: URLSearchParams): D1Database {
  const rawSql = teamScopeSql(params);
  return lensDatabase(db, rawSql ? { id: '__team', name: '', sql: '', rawSql } : null);
}
/** Yêu cầu của Leader, Mentor đã gán team (scopeApi ghi wscope / mscope). */
export const coPhamViTeam = (params: URLSearchParams): boolean => params.has('wscope') || params.has('mscope');

export function lensDatabase(db: D1Database, lens: MktLens | null): D1Database {
  if (!lens) return db;
  return new Proxy(db, { get(target, property) {
    if (property === 'prepare') return (sql: string) => target.prepare(lensSql(sql, lens));
    const value = Reflect.get(target, property);
    return typeof value === 'function' ? value.bind(target) : value;
  } });
}

/** Nối chi nhánh vào đường lọc team hiện có, không thay đổi bộ phận được cấp quyền. */
export async function resolveBranchUnit(params: URLSearchParams, team: Team) {
  const { resolveHrUnit } = await import('@/lib/teams/hr-unit');
  const scope = await resolveHrUnit(params, team);
  if (scope instanceof Response) return scope;
  const branch = params.get('branch');
  if (!branch) return scope;
  if (!BRANCH_RE.test(branch)) return Response.json({ error: 'Mã chi nhánh không hợp lệ.' }, { status: 400 });
  const { env } = await import('cloudflare:workers');
  const office = await env.DB.prepare('SELECT id,name FROM hr_offices WHERE id=?').bind(branch).first<{ id: string; name: string }>();
  if (!office) return Response.json({ error: 'Không tìm thấy chi nhánh.' }, { status: 400 });
  return { ...scope, unit: scope.unit ? { ...scope.unit, branch } : { id: `branch_${branch}`, name: office.name, dept: scope.team === 'cskh' ? 'cskh' as const : 'sale' as const, branch, branchOnly: true } };
}

/** Bộ lọc đã được kiểm tra cú pháp; unit được route xác thực qua resolveHrUnit. */
export function scopeFromParams(params: URLSearchParams, unit: HrUnit | null = null) {
  const branch = params.get('branch') || null;
  if (branch && !BRANCH_RE.test(branch)) throw new Error('Mã chi nhánh không hợp lệ.');
  const staffIds = params.has('staffIds') ? [...new Set((params.get('staffIds') ?? '').split(',').filter(Boolean))] : null;
  return { team: parseTeam(params.get('team')), unit, branch, staffIds };
}

export function scopeSql(scope: ReturnType<typeof scopeFromParams>, columns: { seller: string; marketer?: string; care?: string }, marketing = false) {
  return teamFilter(columns.seller, scope.team, true, scope.unit)
    + branchFilter(marketing ? (columns.marketer ?? columns.seller) : columns.seller, scope.branch)
    + (scope.staffIds === null ? '' : !scope.staffIds.length ? ' AND 0=1' : ` AND (${columns.seller} IN (${scope.staffIds.map(literal).join(',')})${columns.care ? ` OR ${columns.care} IN (${scope.staffIds.map(literal).join(',')})` : ''})`);
}
