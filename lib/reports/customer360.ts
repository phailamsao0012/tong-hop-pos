// Khách hàng 360 (kế hoạch quản trị, giai đoạn 4a · 26/09/2026): gộp khách theo SĐT trên các POS đang chọn (không đếm trùng),
// vòng đời khách, khoảng cách giữa hai lần mua, và danh sách khách tới hạn gọi lại.
// Đọc bảng tổng hợp theo khách (customer_stats: một dòng mỗi POS × SĐT), không quét đơn gốc.
// Mua thành công theo bảng này = đang giao, đã nhận, đã thu tiền (2, 3, 16).
// Từ 07/12/2026 chỉ TÍNH BAN ĐÊM (lib/reports/khach-360-dem.ts, anh Vũ "tính nặng không chạy ban ngày"); ban ngày trang đọc bản lưu.
// Gộp theo SĐT trên ~255 nghìn dòng chỉ chạy 2 lần (WITH … MATERIALIZED) thay cho 4 lần như trước; số giống hệt (test so bản cũ).
import { POS } from '@/lib/shared/report-model';
import { DUE_MAX } from '@/lib/shared/due-max';
import { vnDayStartUtc } from '@/lib/shared/report-time';
import { scopeSet } from '@/lib/teams/team';

export const STAGES = [
  { key: 'new', label: 'Khách mới', hint: 'Mua thành công 1 lần, lần gần nhất trong 60 ngày' },
  { key: 'repeat', label: 'Mua lại', hint: 'Mua 2–3 lần, lần gần nhất trong 60 ngày' },
  { key: 'loyal', label: 'Thân thiết', hint: 'Mua từ 4 lần, lần gần nhất trong 60 ngày' },
  { key: 'risk', label: 'Có nguy cơ', hint: 'Lần mua gần nhất cách đây 61–90 ngày' },
  { key: 'sleep', label: 'Đang ngủ', hint: 'Lần mua gần nhất cách đây hơn 90 ngày' },
  { key: 'never', label: 'Chưa mua thành công', hint: 'Có đơn nhưng chưa đơn nào đang giao / đã nhận / đã thu tiền' },
] as const;
export const GAP_BUCKETS = [
  { key: 'g15', label: '≤ 15 ngày', max: 15 }, { key: 'g30', label: '16–30 ngày', max: 30 }, { key: 'g45', label: '31–45 ngày', max: 45 },
  { key: 'g60', label: '46–60 ngày', max: 60 }, { key: 'g90', label: '61–90 ngày', max: 90 }, { key: 'more', label: 'Trên 90 ngày', max: 1e9 },
] as const;

export type Customer360 = Awaited<ReturnType<typeof customer360>>;

/** Tính Khách hàng 360 cho các POS `posIds`, mốc "hôm nay" = `today` (YYYY-MM-DD giờ VN). Cả công ty thì chỉ việc đêm gọi.
 *  opts.scope: mã phạm vi của Leader, Mentor; chỉ tính khách người trong phạm vi đang giữ, đọc theo chỉ mục (pos_id, seller_id). */
export async function customer360(db: D1Database, opts: { posIds: string[]; scope?: string[] }, today: string) {
  const ph = opts.posIds.map(() => '?').join(',');
  const cua = opts.scope ? ` AND seller_id IN ${scopeSet(opts.scope)}` : '';
  const now = vnDayStartUtc(today); // mốc "hôm nay" theo giờ VN
  // Một dòng mỗi SĐT: gộp mọi POS đang chọn.
  const merged = `SELECT phone, COUNT(*) AS pos_n, MAX(name) AS name, SUM(orders) AS orders, SUM(success_orders) AS so, SUM(success_net) AS net,
      MIN(first_success_at) AS fs, MAX(last_success_at) AS ls, MAX(seller_id) AS seller_id, GROUP_CONCAT(pos_id) AS pos_list
    FROM customer_stats WHERE pos_id IN (${ph}) AND phone<>''${cua} GROUP BY phone`;
  const days = `(julianday(?) - julianday(ls))`;
  const stage = `CASE WHEN so=0 OR ls IS NULL THEN 'never' WHEN ${days}>90 THEN 'sleep' WHEN ${days}>60 THEN 'risk' WHEN so>=4 THEN 'loyal' WHEN so>=2 THEN 'repeat' ELSE 'new' END`;
  const gap = `((julianday(ls) - julianday(fs)) / (so - 1))`;
  // Câu 1 (một lượt gộp): vòng đời, khoảng cách mua lại, trung vị khoảng cách (khách ở giữa), số dòng theo POS.
  const sums = await db.prepare(`WITH m AS MATERIALIZED (${merged}), g AS (SELECT ${gap} AS g FROM m WHERE so>=2 AND fs IS NOT NULL AND ls>fs)
    SELECT 'stage' AS kind, ${stage} AS k, COUNT(*) AS n, COALESCE(SUM(net),0) AS net, SUM(pos_n>1) AS multi FROM m GROUP BY 2
    UNION ALL SELECT 'gap', CASE ${GAP_BUCKETS.map((b) => `WHEN g<=${b.max} THEN '${b.key}'`).join(' ')} END, COUNT(*), 0, 0 FROM g GROUP BY 2
    UNION ALL SELECT 'median', NULL, g, 0, 0 FROM (SELECT g FROM g ORDER BY g LIMIT 1 OFFSET (SELECT COUNT(*) / 2 FROM g))
    UNION ALL SELECT 'rows', NULL, (SELECT COUNT(*) FROM customer_stats WHERE pos_id IN (${ph}) AND phone<>''${cua}), 0, 0`)
    .bind(...opts.posIds, now, now, ...opts.posIds).all<{ kind: string; k: string | null; n: number; net: number; multi: number }>();
  const of = (kind: string) => sums.results.filter((r) => r.kind === kind);
  const stages = { results: of('stage').map((r) => ({ stage: String(r.k), n: r.n, net: r.net, multi: r.multi })) };
  const gaps = { results: of('gap').map((r) => ({ b: String(r.k), n: r.n })) };
  const rows = { results: [{ n: of('rows')[0]?.n ?? 0 }] };
  const gapRows = gaps.results;
  const medianGap = of('median')[0] ? Number(of('median')[0].n) : null;
  // Tới hạn gọi lại (câu 2, lượt gộp thứ hai): đã mua, chưa mua lại, hôm nay đã qua (khoảng cách riêng của khách, khách mua 1 lần lấy trung vị) − 3 ngày,
  // và chưa quá 30 ngày sau hạn (quá nữa thì thuộc nhóm nguy cơ / ngủ, xem ở Khách lâu chưa mua).
  const due = `CASE WHEN so>=2 AND ls>fs THEN ${gap} ELSE ? END`;
  const dueList = medianGap === null ? { results: [] } : await db.prepare(`SELECT phone, name, pos_n, pos_list, so, net, ls, seller_id, ${due} AS gap, ${days} AS since, COUNT(*) OVER () AS tat FROM (${merged})
      WHERE so>=1 AND ls IS NOT NULL AND ${days} >= ${due} - 3 AND ${days} <= ${due} + 30 ORDER BY net DESC LIMIT ${DUE_MAX}`)
    .bind(medianGap, now, ...opts.posIds, now, medianGap, now, medianGap).all<{ phone: string; name: string; pos_n: number; pos_list: string; so: number; net: number; ls: string; seller_id: string | null; gap: number; since: number; tat: number }>();
  const names = await db.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id").all<{ user_id: string; name: string }>();
  const who = new Map(names.results.map((r) => [r.user_id, r.name]));
  const st = new Map((stages.results as { stage: string; n: number; net: number; multi: number }[]).map((r) => [r.stage, r]));
  const unique = [...st.values()].reduce((t, r) => t + Number(r.n), 0);
  const multi = [...st.values()].reduce((t, r) => t + Number(r.multi), 0);
  return {
    posIds: opts.posIds.length === POS.length ? null : opts.posIds,
    total: { unique, perPosRows: Number((rows.results[0] as { n?: number } | undefined)?.n ?? 0), multiPos: multi,
      buyers: unique - Number(st.get('never')?.n ?? 0), net: [...st.values()].reduce((t, r) => t + Number(r.net), 0) },
    stages: STAGES.map((s) => ({ ...s, n: Number(st.get(s.key)?.n ?? 0), net: Number(st.get(s.key)?.net ?? 0) })),
    gaps: GAP_BUCKETS.map((b) => ({ key: b.key, label: b.label, n: Number(gapRows.find((r) => r.b === b.key)?.n ?? 0) })),
    medianGap,
    /** Số khách tới hạn thật; danh sách `due` chỉ giữ DUE_MAX khách mua nhiều nhất. Bản tính đêm cũ chưa có trường này. */
    dueTotal: Number(dueList.results[0]?.tat ?? 0) as number | undefined,
    due: dueList.results.map((r) => ({
      phone: r.phone, name: r.name || 'Khách', posN: Number(r.pos_n), posIds: String(r.pos_list ?? '').split(',').filter(Boolean), posNames: String(r.pos_list ?? '').split(',').map((id) => POS.find((p) => p.id === id)?.name ?? id),
      orders: Number(r.so), net: Number(r.net), lastAt: r.ls, since: Math.floor(Number(r.since)), gap: Math.round(Number(r.gap)), overdue: Math.floor(Number(r.since) - Number(r.gap)),
      seller: r.seller_id ? who.get(r.seller_id) ?? null : null,
    })),
    definitions: {
      merge: 'Khách = số điện thoại khác nhau trên các POS đang chọn. Khách mua ở nhiều POS chỉ tính một lần (trước đây mỗi POS tính riêng).',
      stages: 'Vòng đời theo lần mua thành công gần nhất (đang giao, đã nhận, đã thu tiền) tính tới hôm nay và số lần mua thành công trên mọi POS đang chọn.',
      gap: 'Khoảng cách mua lại của một khách = (lần mua gần nhất − lần mua đầu) ÷ (số lần mua − 1), chỉ khách mua từ 2 lần.',
      due: 'Tới hạn gọi lại = số ngày từ lần mua gần nhất đã đạt khoảng cách mua lại quen thuộc của khách (trừ 3 ngày để gọi sớm); khách mua 1 lần dùng trung vị của mọi khách. Quá hạn hơn 30 ngày thì xem ở Khách lâu chưa mua. Xếp theo tiền đã mua.',
    },
  };
}
