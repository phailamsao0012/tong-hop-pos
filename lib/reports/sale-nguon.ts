// Tỷ lệ chốt của từng Sale tách theo từng team MKT (nguồn số) — anh Vũ 08/12/2026 8h07 "ok plan chốt theo nguồn"
// (plan docs/plans/2026-12-07-chot-theo-nguon). "Sale a chốt cho team a tỉ lệ chốt thấp, nhưng team b team c lại cao thì báo cáo đầy đủ
// chi tiết … để biết còn tắt bật số của bạn sale đấy".
// Đơn tính: đơn tạo trong kỳ, người bán thuộc Sale, đơn có Marketer. Số nhận = đơn không xoá; đã chốt = CLOSED (cách tính mặc định của web,
// như cảnh báo tỷ lệ chốt cũ). Team MKT của Marketer theo Chia team MKT (lib/teams/mkt-teams-source.ts); Marketer không thuộc team nào
// gộp thành một nguồn "Không thuộc team MKT".
// Hôm nay đọc đơn gốc qua chỉ mục (pos_id, created_at) — sổ stats_hourly chỉ có tới hết hôm qua (dựng ban đêm). Các ngày trọn đã có sổ đọc sổ.
import { CLOSED } from '@/lib/reports/stats';
import { CLOSE_RATE_RED as SOURCE_LOW } from '@/lib/shared/close-rate';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { teamFilter, type HrUnit } from '@/lib/teams/team';
import { hourlyThrough } from '@/lib/reports/so-theo-gio';

/** Mỗi cặp Sale × team MKT cần ít nhất ngần này số mới xét (anh chốt 08/12/2026). */
export const SOURCE_MIN_BASE = 5;
/** Cặp phải thấp hơn mức chung của chính team MKT đó hôm nay ít nhất ngần này điểm %. */
export const SOURCE_GAP = 10;
/** Nguồn yếu chung: ít nhất ngần này Sale đủ số với nguồn, và mọi Sale đó đều dưới ngưỡng. */
export const WEAK_MIN_SELLERS = 2;
export const NO_TEAM = '__none';
export const NO_TEAM_NAME = 'Không thuộc team MKT';

export type SourceRow = { seller_id: string; marketer_id: string; base: number; closed: number };
export type MktTeamRef = { id: string; name: string; memberIds: string[] };
export type SourceLine = { team: string; name: string; base: number; closed: number; rate: number; teamRate: number; low: boolean; weak: boolean };
export type SellerSources = { sellerId: string; name: string; base: number; closed: number; rate: number; sources: SourceLine[] };
export type WeakSource = { team: string; name: string; base: number; closed: number; rate: number; sellers: { sellerId: string; name: string; base: number; closed: number; rate: number }[] };
export type SourceAnalysis = { sellers: SellerSources[]; teams: { team: string; name: string; base: number; closed: number; rate: number }[]; weak: WeakSource[] };

const rate = (closed: number, base: number) => base > 0 ? closed / base * 100 : 0;

/** Marketer → team MKT (team đầu tiên chứa Marketer đó). */
export function marketerTeams(teams: MktTeamRef[]) {
  const m = new Map<string, { id: string; name: string }>();
  for (const t of teams) for (const id of t.memberIds) if (!m.has(id)) m.set(id, { id: t.id, name: t.name });
  return m;
}

/**
 * Gom dòng (seller × marketer) thành Sale × team MKT, tính mức chung từng team MKT (mọi Sale), đánh dấu cặp thấp và nguồn yếu chung.
 * Cặp thấp: đủ SOURCE_MIN_BASE số, dưới SOURCE_LOW %, và thấp hơn mức chung của team MKT đó ≥ SOURCE_GAP điểm. Nguồn yếu chung
 * (≥ WEAK_MIN_SELLERS Sale đủ số, mọi Sale đó đều dưới ngưỡng) không quy cho Sale: cặp của nguồn đó không đánh dấu thấp.
 */
export function analyzeSources(rows: SourceRow[], teams: MktTeamRef[], names: Map<string, string>): SourceAnalysis {
  const teamOf = marketerTeams(teams);
  const pairs = new Map<string, { seller: string; team: string; name: string; base: number; closed: number }>();
  for (const r of rows) {
    const t = teamOf.get(String(r.marketer_id)) ?? { id: NO_TEAM, name: NO_TEAM_NAME };
    const k = `${r.seller_id}\u0000${t.id}`;
    const p = pairs.get(k) ?? { seller: String(r.seller_id), team: t.id, name: t.name, base: 0, closed: 0 };
    p.base += Number(r.base) || 0; p.closed += Math.min(Number(r.closed) || 0, Number(r.base) || 0);
    pairs.set(k, p);
  }
  const totals = new Map<string, { team: string; name: string; base: number; closed: number }>();
  for (const p of pairs.values()) {
    const t = totals.get(p.team) ?? { team: p.team, name: p.name, base: 0, closed: 0 };
    t.base += p.base; t.closed += p.closed; totals.set(p.team, t);
  }
  const weak: WeakSource[] = [];
  for (const t of totals.values()) {
    const enough = [...pairs.values()].filter((p) => p.team === t.team && p.base >= SOURCE_MIN_BASE);
    if (enough.length >= WEAK_MIN_SELLERS && enough.every((p) => rate(p.closed, p.base) < SOURCE_LOW)) {
      weak.push({ team: t.team, name: t.name, base: t.base, closed: t.closed, rate: rate(t.closed, t.base),
        sellers: enough.map((p) => ({ sellerId: p.seller, name: names.get(p.seller) ?? p.seller, base: p.base, closed: p.closed, rate: rate(p.closed, p.base) })).sort((a, b) => a.rate - b.rate) });
    }
  }
  const weakIds = new Set(weak.map((w) => w.team));
  const bySeller = new Map<string, SellerSources>();
  for (const p of pairs.values()) {
    const t = totals.get(p.team)!;
    const r = rate(p.closed, p.base), teamRate = rate(t.closed, t.base);
    const s = bySeller.get(p.seller) ?? { sellerId: p.seller, name: names.get(p.seller) ?? p.seller, base: 0, closed: 0, rate: 0, sources: [] };
    s.base += p.base; s.closed += p.closed;
    s.sources.push({ team: p.team, name: p.name, base: p.base, closed: p.closed, rate: r, teamRate, weak: weakIds.has(p.team),
      low: !weakIds.has(p.team) && p.base >= SOURCE_MIN_BASE && r < SOURCE_LOW && teamRate - r >= SOURCE_GAP });
    bySeller.set(p.seller, s);
  }
  const sellers = [...bySeller.values()].map((s) => ({ ...s, rate: rate(s.closed, s.base), sources: s.sources.sort((a, b) => b.base - a.base || a.name.localeCompare(b.name, 'vi')) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return {
    sellers,
    teams: [...totals.values()].map((t) => ({ ...t, rate: rate(t.closed, t.base) })).sort((a, b) => b.base - a.base),
    weak: weak.sort((a, b) => a.rate - b.rate),
  };
}

export type SourceAlertState = { day?: string; sent?: Record<string, string> };
/**
 * Chưa báo trong khung này (mỗi cặp / nguồn 1 lần mỗi khung báo cáo). Có sellerIds (một team Sale): Sale của team có cặp thấp mới
 * (kèm đủ mọi nguồn của bạn đó). Không có sellerIds: nguồn yếu chung mới (tin cho leader MKT).
 */
export function pickSourceAlerts(a: SourceAnalysis, state: SourceAlertState, day: string, slot: string, sellerIds?: Set<string>) {
  const sent = state.day === day ? { ...state.sent } : {};
  const sellers = !sellerIds ? [] : a.sellers.filter((s) => sellerIds.has(s.sellerId) && s.sources.some((x) => x.low && sent[`p:${s.sellerId}:${x.team}`] !== slot));
  for (const s of sellers) for (const x of s.sources) if (x.low) sent[`p:${s.sellerId}:${x.team}`] = slot;
  const weak = sellerIds ? [] : a.weak.filter((w) => sent[`w:${w.team}`] !== slot);
  for (const w of weak) sent[`w:${w.team}`] = slot;
  return { sellers, weak, state: { day, sent } satisfies SourceAlertState };
}

const pct0 = (n: number) => `${Math.round(n)}%`;
/** Tin Zalo theo team Sale: mỗi Sale một khối, liệt kê mọi nguồn hôm nay; dòng thấp đánh dấu; giữ dòng tổng của bạn đó. */
export function sourceAlertText(team: string, time: string, sellers: SellerSources[]) {
  const blocks = sellers.slice(0, 6).map((s) => {
    const lowNames = s.sources.filter((x) => x.low).map((x) => x.name);
    return [
      `👤 ${s.name} · tổng ${s.closed}/${s.base} số (${pct0(s.rate)})`,
      ...s.sources.map((x) => `${x.low ? '🔴' : '•'} ${x.name}: ${x.closed}/${x.base} (${pct0(x.rate)}) · chung nguồn ${pct0(x.teamRate)}${x.weak ? ' · nguồn yếu chung' : ''}`),
      `→ Cân nhắc tạm tắt chia số nguồn ${lowNames.join(', ')} cho bạn này.`,
    ].join('\n');
  });
  if (sellers.length > 6) blocks.push(`… và ${sellers.length - 6} bạn khác`);
  return [
    `🔴 Tỷ lệ chốt theo nguồn MKT thấp · ${team} · hôm nay tới ${time}`,
    ...blocks,
    `Đánh dấu 🔴 khi nguồn có từ ${SOURCE_MIN_BASE} số, dưới ${SOURCE_LOW}% và thấp hơn mức chung của nguồn đó (mọi Sale) từ ${SOURCE_GAP} điểm. Tỷ lệ = đơn lên hôm nay đã chốt ÷ đơn lên hôm nay.`,
  ].join('\n\n');
}

/** Tin "nguồn yếu" cho leader MKT: nguồn thấp với mọi Sale nên không quy cho Sale. */
export function weakSourceText(time: string, weak: WeakSource[]) {
  return [
    `🟠 Nguồn số yếu hôm nay tới ${time}`,
    ...weak.map((w) => [
      `${w.name}: chung ${w.closed}/${w.base} (${pct0(w.rate)})`,
      ...w.sellers.slice(0, 8).map((s) => `• ${s.name}: ${s.closed}/${s.base} (${pct0(s.rate)})`),
    ].join('\n')),
    `Mọi Sale có từ ${SOURCE_MIN_BASE} số của nguồn này đều dưới ${SOURCE_LOW}%: xem lại chất lượng số của nguồn.`,
  ].join('\n\n');
}

/** Câu đọc (seller × marketer) cho các ngày trọn đã có sổ theo giờ. */
const hourlySql = (pos: number, scope: string) => `SELECT seller_id, marketer_id, SUM(created_orders) AS base, SUM(closed_orders) AS closed FROM stats_hourly
  WHERE pos_id IN (${Array(pos).fill('?').join(',')}) AND day>=? AND day<=? AND seller_id IS NOT NULL AND TRIM(COALESCE(marketer_id,''))<>''${scope}
  GROUP BY seller_id, marketer_id HAVING SUM(created_orders)>0`;
/** Câu đọc đơn gốc theo giờ tạo (qua chỉ mục pos_id, created_at), chỉ vài cột. */
const rawSql = (pos: number, scope: string) => `SELECT seller_id, marketer_id, COUNT(*) AS base, SUM(CASE WHEN ${CLOSED} THEN 1 ELSE 0 END) AS closed
  FROM raw_pos_orders WHERE pos_id IN (${Array(pos).fill('?').join(',')}) AND created_at>=? AND created_at<? AND status_code<>7
  AND seller_id IS NOT NULL AND TRIM(COALESCE(marketer_id,''))<>''${scope} GROUP BY seller_id, marketer_id`;

/** Đơn của Sale có Marketer, tạo trong ngày VN start..end: ngày trọn đã có sổ đọc stats_hourly, còn lại đọc đơn gốc. Một câu mỗi phần, mọi POS. */
export async function sourceRows(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null = null, now = Date.now()): Promise<SourceRow[]> {
  if (!posIds.length) return [];
  const scope = teamFilter('seller_id', 'sale', true, unit);
  const yesterday = addDays(todayVn(now), -1);
  const through = start <= yesterday ? await hourlyThrough(db) : null;
  const fullEnd = through ? [end, yesterday, through].sort()[0] : null;
  const parts: Promise<{ results: SourceRow[] }>[] = [];
  let rawFrom = start;
  if (fullEnd && fullEnd >= start) {
    parts.push(db.prepare(hourlySql(posIds.length, scope)).bind(...posIds, start, fullEnd).all<SourceRow>());
    rawFrom = addDays(fullEnd, 1);
  }
  if (rawFrom <= end) parts.push(db.prepare(rawSql(posIds.length, scope)).bind(...posIds, vnDayStartUtc(rawFrom), vnDayStartUtc(addDays(end, 1))).all<SourceRow>());
  const merged = new Map<string, SourceRow>();
  for (const part of await Promise.all(parts)) for (const r of part.results) {
    const k = `${r.seller_id}\u0000${r.marketer_id}`;
    const m = merged.get(k) ?? { seller_id: String(r.seller_id), marketer_id: String(r.marketer_id), base: 0, closed: 0 };
    m.base += Number(r.base) || 0; m.closed += Number(r.closed) || 0; merged.set(k, m);
  }
  return [...merged.values()];
}

/** Tên người bán theo pos_users. */
export async function sellerNames(db: D1Database, ids: string[]) {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const rows = await db.prepare(`SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' AND user_id IN (${chunk.map(() => '?').join(',')}) GROUP BY user_id`).bind(...chunk).all<{ user_id: string; name: string }>();
    for (const r of rows.results) out.set(String(r.user_id), String(r.name));
  }
  return out;
}

/** Đơn của một ô (Sale × team MKT) trong kỳ, để bấm số mở danh sách đơn (giữ POS, kỳ, phạm vi Sale). keep: Marketer có thuộc ô này không
 *  (lọc trong code để không gửi danh sách Marketer dài vào câu SQL). */
export async function sourceOrders(db: D1Database, posIds: string[], start: string, end: string, sellerId: string, keep: (marketerId: string) => boolean, unit: HrUnit | null = null) {
  const scope = teamFilter('seller_id', 'sale', true, unit);
  const rows = await db.prepare(`SELECT id, pos_id, created_at, status_code, marketer_id, CASE WHEN ${CLOSED} THEN 1 ELSE 0 END AS closed FROM raw_pos_orders
    WHERE pos_id IN (${posIds.map(() => '?').join(',')}) AND created_at>=? AND created_at<? AND status_code<>7 AND seller_id=? AND TRIM(COALESCE(marketer_id,''))<>''${scope}
    ORDER BY created_at DESC LIMIT 3000`).bind(...posIds, vnDayStartUtc(start), vnDayStartUtc(addDays(end, 1)), sellerId).all<{ id: string; pos_id: string; created_at: string; status_code: number; marketer_id: string; closed: number }>();
  return rows.results.filter((r) => keep(String(r.marketer_id))).slice(0, 500);
}

export type ChiTietDong = { ten: string; base: number; closed: number; rate: number };
export type SaleChiTiet = { base: number; closed: number; rate: number; ca: ChiTietDong[]; pos: (ChiTietDong & { posId: string })[]; nguon: ChiTietDong[] };
/** Ca theo giờ TẠO đơn (giờ VN), cùng mốc với trang Điều hành trong ca. */
const CA: [string, number, number][] = [['Đêm 0–8h', 0, 8], ['Sáng 8–12h', 8, 12], ['Chiều 12–17h', 12, 17], ['Tối 17–22h', 17, 22], ['Khuya 22–24h', 22, 24]];
type ChiTietRow = { pos_id: string; marketer_id: string | null; hour: number; base: number; closed: number };
/** Tách tỷ lệ chốt của một Sale theo ca, cửa hàng và team Marketing. Mỗi cách tách cộng lại đúng bằng tổng; dòng thấp nhất đứng đầu. */
export function tachSale(rows: readonly ChiTietRow[], teams: MktTeamRef[]): SaleChiTiet {
  const teamOf = marketerTeams(teams);
  const gom = (khoa: (r: ChiTietRow) => string) => {
    const m = new Map<string, { base: number; closed: number }>();
    for (const r of rows) { const k = khoa(r), v = m.get(k) ?? { base: 0, closed: 0 }; v.base += Number(r.base) || 0; v.closed += Number(r.closed) || 0; m.set(k, v); }
    return [...m].filter(([, v]) => v.base > 0).map(([ten, v]) => ({ ten, ...v, rate: rate(v.closed, v.base) })).sort((a, b) => a.rate - b.rate || b.base - a.base);
  };
  const tong = rows.reduce((t, r) => ({ base: t.base + (Number(r.base) || 0), closed: t.closed + (Number(r.closed) || 0) }), { base: 0, closed: 0 });
  return {
    ...tong, rate: rate(tong.closed, tong.base),
    ca: gom((r) => CA.find(([, tu, den]) => r.hour >= tu && r.hour < den)![0]),
    pos: gom((r) => r.pos_id).map((r) => ({ ...r, posId: r.ten })),
    nguon: gom((r) => { const m = String(r.marketer_id ?? '').trim(); return m ? teamOf.get(m)?.name ?? NO_TEAM_NAME : 'Không ghi Marketer'; }),
  };
}
/** Số nhận và đơn chốt của một Sale (đơn tạo trong kỳ, kể cả đơn không ghi Marketer) theo cửa hàng, Marketer và giờ. Ngày trọn đọc sổ đêm, còn lại đọc đơn gốc. */
export async function saleChiTietRows(db: D1Database, posIds: string[], start: string, end: string, sellerId: string, unit: HrUnit | null = null, now = Date.now()): Promise<ChiTietRow[]> {
  if (!posIds.length) return [];
  const scope = teamFilter('seller_id', 'sale', true, unit), ph = posIds.map(() => '?').join(',');
  const yesterday = addDays(todayVn(now), -1), through = start <= yesterday ? await hourlyThrough(db) : null, fullEnd = through ? [end, yesterday, through].sort()[0] : null;
  const parts: Promise<{ results: ChiTietRow[] }>[] = [];
  let rawFrom = start;
  if (fullEnd && fullEnd >= start) {
    parts.push(db.prepare(`SELECT pos_id, marketer_id, hour, SUM(created_orders) AS base, SUM(closed_orders) AS closed FROM stats_hourly
      WHERE pos_id IN (${ph}) AND day>=? AND day<=? AND seller_id=?${scope} GROUP BY pos_id, marketer_id, hour`).bind(...posIds, start, fullEnd, sellerId).all<ChiTietRow>());
    rawFrom = addDays(fullEnd, 1);
  }
  if (rawFrom <= end) parts.push(db.prepare(`SELECT pos_id, marketer_id, CAST(strftime('%H',created_at,'+7 hours') AS INTEGER) AS hour, COUNT(*) AS base, SUM(CASE WHEN ${CLOSED} THEN 1 ELSE 0 END) AS closed
    FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND status_code<>7 AND seller_id=?${scope} GROUP BY 1, 2, 3`).bind(...posIds, vnDayStartUtc(rawFrom), vnDayStartUtc(addDays(end, 1)), sellerId).all<ChiTietRow>());
  return (await Promise.all(parts)).flatMap((p) => p.results);
}
