// Đơn đã giao cho hãng trong kỳ, gộp theo POS × ngày gửi × tên hãng (22/12/2026, plan 2026-12-22-kiem-so).
// Tên hãng nằm trong JSON gốc (~10 KB/đơn). Màn Vận đơn của app trước đây mở JSON cả tháng ở nhiều câu cùng lúc nên tải hơn một phút.
// Ở đây đọc cột thường trước, chỉ mở JSON của đơn chưa biết hãng; tên hãng nhớ theo fetched_at (đơn đổi thì fetched_at đổi, đọc lại).
import { jsonDuoc, rawJsonJoin } from '@/lib/pancake/raw-json';
import { NET } from '@/lib/reports/stats';
import { addDays, todayVn, vnRangeUtc } from '@/lib/shared/report-time';

export type SentGroup = {
  pos_id: string; day: string | null; partner: string; orders: number;
  shipping: number; delivered: number; returned: number; cancelled: number; net: number; tag_vtp: number; tag_spx: number;
};

/** Kỳ dài hơn thì để SQL gộp sẵn, không kéo từng đơn về. */
const ROW_MODE_DAYS = 62;
const CACHE_MAX = 150_000;
const CHUNK = 500;
const cache = new Map<string, { at: string; partner: string }>();
export const clearSentPartnerCache = () => cache.clear();

const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
const rj = rawJsonJoin('o'), RJ = jsonDuoc(rj.expr);
const PARTNER = `TRIM(COALESCE(json_extract(${RJ},'$.partner.partner_name'), json_extract(${RJ},'$.partner_name'), json_extract(${RJ},'$.partner.name'), ''))`;
const DAY = "substr(datetime(o.first_sent_at, '+7 hours'), 1, 10)";
const tag = (t: string) => `EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(o.tags_json) THEN o.tags_json ELSE '[]' END) g WHERE UPPER(TRIM(COALESCE(json_extract(g.value,'$.name'), g.value)))='${t}')`;
const where = (n: number) => `o.pos_id IN (${Array.from({ length: n }, () => '?').join(',')}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7`;

/** Tên hãng của từng đơn: đọc sổ nhớ trước, chỉ mở JSON của đơn chưa có hoặc đã đổi. */
export async function partnersOf(db: D1Database, rows: readonly { id: string; fetched_at: string | null }[]) {
  const out = new Map<string, string>(), need: { id: string; fetched_at: string | null }[] = [];
  for (const r of rows) {
    const hit = cache.get(r.id);
    if (hit && r.fetched_at && hit.at === r.fetched_at) out.set(r.id, hit.partner); else need.push(r);
  }
  for (let i = 0; i < need.length; i += CHUNK) {
    const part = need.slice(i, i + CHUNK), at = new Map(part.map((r) => [r.id, r.fetched_at]));
    const got = (await db.prepare(`SELECT o.id, o.fetched_at, ${PARTNER} AS partner FROM raw_pos_orders o ${rj.join} WHERE o.id IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(part.map((r) => r.id))).all<{ id: string; fetched_at: string | null; partner: string }>()).results;
    for (const g of got) {
      out.set(g.id, g.partner);
      if (cache.size >= CACHE_MAX) cache.clear();
      if (g.fetched_at && g.fetched_at === at.get(g.id)) cache.set(g.id, { at: g.fetched_at, partner: g.partner });
    }
  }
  return out;
}

/** Các nhóm xếp theo POS, ngày, hãng (cùng thứ tự với GROUP BY 1, 2, 3). */
export async function sentGroups(db: D1Database, posIds: string[], start: string, end: string): Promise<SentGroup[]> {
  if (!posIds.length) return [];
  const range = vnRangeUtc(start, end), binds = [...posIds, range.startUtc, range.endUtc];
  if ((Date.parse(end) - Date.parse(start)) / 86400000 >= ROW_MODE_DAYS) {
    return (await db.prepare(`SELECT o.pos_id, ${DAY} AS day, ${PARTNER} AS partner, COUNT(*) AS orders,
        SUM(CASE WHEN o.status_code=2 THEN 1 ELSE 0 END) AS shipping,
        SUM(CASE WHEN o.status_code IN (3,16) THEN 1 ELSE 0 END) AS delivered,
        SUM(CASE WHEN o.status_code IN (4,15,5) THEN 1 ELSE 0 END) AS returned,
        SUM(CASE WHEN o.status_code=6 THEN 1 ELSE 0 END) AS cancelled,
        COALESCE(SUM(${net}),0) AS net,
        SUM(CASE WHEN ${tag('VTP')} THEN 1 ELSE 0 END) AS tag_vtp, SUM(CASE WHEN ${tag('SPX')} THEN 1 ELSE 0 END) AS tag_spx
      FROM raw_pos_orders o ${rj.join} WHERE ${where(posIds.length)} GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`).bind(...binds).all<SentGroup>()).results;
  }
  type Row = { id: string; pos_id: string; fetched_at: string | null; day: string | null; status: number; net: number; tag_vtp: number; tag_spx: number };
  const rows = (await db.prepare(`SELECT o.id, o.pos_id, o.fetched_at, ${DAY} AS day, o.status_code AS status, ${net} AS net, ${tag('VTP')} AS tag_vtp, ${tag('SPX')} AS tag_spx
    FROM raw_pos_orders o WHERE ${where(posIds.length)}`).bind(...binds).all<Row>()).results;
  const partners = await partnersOf(db, rows);
  const by = new Map<string, SentGroup>();
  for (const r of rows) {
    const partner = partners.get(r.id) ?? '', key = `${r.pos_id}\u0000${r.day ?? ''}\u0000${partner}`, s = Number(r.status);
    const g = by.get(key) ?? { pos_id: r.pos_id, day: r.day, partner, orders: 0, shipping: 0, delivered: 0, returned: 0, cancelled: 0, net: 0, tag_vtp: 0, tag_spx: 0 };
    g.orders++; g.net += Number(r.net ?? 0); g.tag_vtp += Number(r.tag_vtp); g.tag_spx += Number(r.tag_spx);
    if (s === 2) g.shipping++;
    else if (s === 3 || s === 16) g.delivered++;
    else if (s === 4 || s === 15 || s === 5) g.returned++;
    else if (s === 6) g.cancelled++;
    by.set(key, g);
  }
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, g]) => g);
}

/** Mỗi phút xem tối đa chừng này đơn, làm từng ít để không giành ổ đĩa với người đang xem. */
export const WARM_PER_RUN = 1000;
/** Mỗi câu chỉ 100 đơn rồi nghỉ: câu 500 đơn giữ luồng đọc của cron tới 8 giây, các câu báo cáo theo phút phải xếp hàng (đo 23/12/2026 10h46). */
const WARM_CHUNK = 100, WARM_NGHI_MS = 250;
const WARM_REST_MS = 10 * 60_000;
let truocXong = '', truocCon: number[] | null = null;
let warmRestUntil = 0, warming = false, viTri = 0, batDau = 0, daDiHet = false;
export const resetSentPartnerWarm = () => { warmRestUntil = 0; viTri = 0; daDiHet = false; truocXong = ''; truocCon = null; };
/** Đã đi hết danh sách ít nhất một lần từ lúc web khởi động. */
export const sentPartnersReady = () => daDiHet;

/**
 * Đọc sẵn tên hãng của đơn từ đầu tháng (ít nhất 7 ngày). Sổ nhớ mất mỗi lần web khởi động lại, nên người mở màn Vận đơn đầu tiên
 * phải chờ đọc lại cả tháng: sáng 23/12/2026 đo quá 45 giây. Cron mỗi phút gọi, đi hết danh sách thì nghỉ 10 phút.
 * Danh sách đơn chỉ lấy rowid nên nằm trọn trong chỉ mục: câu cũ lấy id và fetched_at của cả tháng phải mở từng dòng, lúc ổ đĩa nguội
 * mất gần 10 giây và chặn cron (đo 23/12/2026 11h12). doc = số tên hãng vừa đọc, xong = đã đi hết danh sách.
 */
export async function warmSentPartners(db: D1Database, posIds: string[], now = Date.now(), nghiMs = WARM_NGHI_MS): Promise<{ doc: number; xong: boolean }> {
  if (warming || now < warmRestUntil || !posIds.length) return { doc: 0, xong: true };
  warming = true;
  try {
    const today = todayVn(now), month = `${today.slice(0, 7)}-01`, week = addDays(today, -7);
    const range = vnRangeUtc(week < month ? week : month, today);
    const list = (await db.prepare(`SELECT o.rowid AS r FROM raw_pos_orders o WHERE ${where(posIds.length)} ORDER BY o.first_sent_at DESC`)
      .bind(...posIds, range.startUtc, range.endUtc).all<{ r: number }>()).results.map((x) => x.r);
    if (!viTri) batDau = Date.now();
    const den = Math.min(viTri + WARM_PER_RUN, list.length);
    let doc = 0;
    for (let i = viTri; i < den; i += WARM_CHUNK) {
      if (i > viTri && nghiMs) await new Promise((r) => setTimeout(r, nghiMs));
      const rows = (await db.prepare('SELECT o.id, o.fetched_at FROM raw_pos_orders o WHERE o.rowid IN (SELECT value FROM json_each(?))')
        .bind(JSON.stringify(list.slice(i, Math.min(i + WARM_CHUNK, den)))).all<{ id: string; fetched_at: string | null }>()).results;
      const need = rows.filter((r) => r.fetched_at && cache.get(r.id)?.at !== r.fetched_at);
      await partnersOf(db, need);
      doc += need.length;
    }
    const xong = den >= list.length;
    viTri = xong ? 0 : den;
    if (xong) {
      warmRestUntil = now + WARM_REST_MS; daDiHet = true;
      console.log(`đọc sẵn tên hãng: đi hết ${list.length} đơn trong ${((Date.now() - batDau) / 1000).toFixed(1)} giây`);
    }
    return { doc, xong };
  } finally { warming = false; }
}

/**
 * Lúc phần tháng này đang nghỉ thì đọc dần tên hãng của đơn tháng trước, mỗi tháng một lần từ khi web khởi động (31/12/2026): Tổng quan lọc
 * hãng so với kỳ trước, không đọc sẵn thì người mở đầu tiên phải mở JSON của cả tháng trước. Trả số tên hãng vừa đọc.
 */
export async function warmSentThangTruoc(db: D1Database, posIds: string[], now = Date.now(), nghiMs = WARM_NGHI_MS): Promise<number> {
  const cuoi = addDays(`${todayVn(now).slice(0, 7)}-01`, -1), thang = cuoi.slice(0, 7);
  if (warming || !daDiHet || now >= warmRestUntil || truocXong === thang || !posIds.length) return 0;
  warming = true;
  try {
    if (!truocCon) {
      const range = vnRangeUtc(`${thang}-01`, cuoi);
      truocCon = (await db.prepare(`SELECT o.rowid AS r FROM raw_pos_orders o WHERE ${where(posIds.length)} ORDER BY o.first_sent_at DESC`)
        .bind(...posIds, range.startUtc, range.endUtc).all<{ r: number }>()).results.map((x) => x.r);
    }
    let doc = 0;
    const phan = truocCon.splice(0, WARM_PER_RUN);
    for (let i = 0; i < phan.length; i += WARM_CHUNK) {
      if (i && nghiMs) await new Promise((r) => setTimeout(r, nghiMs));
      const rows = (await db.prepare('SELECT o.id, o.fetched_at FROM raw_pos_orders o WHERE o.rowid IN (SELECT value FROM json_each(?))')
        .bind(JSON.stringify(phan.slice(i, i + WARM_CHUNK))).all<{ id: string; fetched_at: string | null }>()).results;
      const need = rows.filter((r) => r.fetched_at && cache.get(r.id)?.at !== r.fetched_at);
      await partnersOf(db, need);
      doc += need.length;
    }
    if (!truocCon.length) { truocCon = null; truocXong = thang; }
    return doc;
  } finally { warming = false; }
}
