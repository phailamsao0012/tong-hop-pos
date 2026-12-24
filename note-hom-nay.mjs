// vao.ts
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// ../../../../../by/lib/shared/report-time.ts
var VN_OFFSET_HOURS = 7;

// ../../../../../by/lib/teams/team.ts
var NAME_WORDS = "(' '||REPLACE(REPLACE(REPLACE(REPLACE(TRIM(substr(name,1,instr(name||'(','(')-1)),'-',' '),'_',' '),'  ',' '),'  ',' ')||' ')";
var SUFFIXES = { sale: ["sale", "sales"], cskh: ["cskh"], mkt: ["mkt"] };
var suffixJson = (depts) => JSON.stringify(Object.fromEntries(depts.map((d) => [d, SUFFIXES[d].flatMap((w) => [`% ${w} `, `% ${w} _n `])])));
var nameSuffixDept = (depts = ["sale", "cskh", "mkt"]) => `(SELECT d.key FROM json_each('${suffixJson(depts)}') d, json_each(d.value) p WHERE ${NAME_WORDS} LIKE p.value LIMIT 1)`;
var nameSuffix = (...words) => `(${nameSuffixDept([...new Set(words.map((w) => w === "sales" ? "sale" : w))])} IS NOT NULL)`;
var DEPT_OF = `COALESCE(${nameSuffixDept()},CASE WHEN department LIKE '%sale%' OR department LIKE '%bán hàng%' OR department LIKE '%BÁN HÀNG%' THEN 'sale' WHEN department LIKE '%cskh%' OR department LIKE '%chăm sóc%' OR department LIKE '%CHĂM SÓC%' THEN 'cskh' END)`;
var CONDITIONS = {
  // Hậu tố tên quyết trước (kể cả trưởng phòng "… - TP SALE" có bộ phận Pancake "Quản trị viên"); tên không có hậu tố thì theo bộ phận Pancake.
  sale: `(${DEPT_OF}='sale')`,
  cskh: `(${DEPT_OF}='cskh')`
};
var hrTeams = false;
var WORKING = "user_id NOT IN (SELECT pos_user_id FROM hr_pos_team WHERE status='da_nghi')";
var LEFT_STAFF_SQL = "SELECT pos_user_id AS user_id FROM hr_pos_team WHERE status='da_nghi'";
var PRESENT_ON_POS = "p.is_active=1";
var REMOVED_STAFF_SQL = `SELECT p.user_id FROM pos_users p LEFT JOIN pos_shops s ON s.id=p.pos_id GROUP BY p.user_id HAVING SUM(CASE WHEN ${PRESENT_ON_POS} THEN 1 ELSE 0 END)=0`;
var HIDDEN_STAFF_SQL = `${LEFT_STAFF_SQL} UNION ${REMOVED_STAFF_SQL}`;
var COUNTED_STAFF_KEY = "counted_staff_extra";
var ONE_SPACE_NAME = "replace(replace(replace(name,'  ',' '),'  ',' '),'  ',' ')";
var COUNTED_NAME = `(${nameSuffix("sale", "sales", "cskh", "mkt")} OR ${["Xuân Nghĩa", "XUÂN NGHĨA", "Xuân Nghĩa".normalize("NFD")].map((w) => `${ONE_SPACE_NAME} LIKE '%${w}%'`).join(" OR ")})`;
var COUNTED_EXTRA = `user_id IN (SELECT value FROM json_each((SELECT CASE WHEN json_valid(value) THEN value ELSE '[]' END FROM app_settings WHERE key='${COUNTED_STAFF_KEY}')))`;
var COUNTED_IN_TEAM = `user_id IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key IN ('web_teams_v1','marketing_teams_v1') AND json_valid(s.value))`;
var COUNTED = `(${COUNTED_NAME} OR ${COUNTED_EXTRA} OR ${COUNTED_IN_TEAM})`;
var COUNTED_STAFF = `(SELECT DISTINCT user_id FROM pos_users WHERE ${COUNTED})`;
var SAN_WORDS = ["sàn", "Sàn", "SÀN"].flatMap((w) => [w, w.normalize("NFD")]);
var SAN_ACCOUNTS = `(SELECT DISTINCT user_id FROM pos_users WHERE ${SAN_WORDS.map((w) => `${NAME_WORDS} LIKE '% ${w} %'`).join(" OR ")})`;
var SALE_CSKH_ONLY = `(SELECT user_id FROM pos_users GROUP BY user_id HAVING MAX(${nameSuffixDept(["sale", "cskh"])} IS NOT NULL)=1 AND MAX(${nameSuffix("mkt")})=0
  AND user_id NOT IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key='marketing_teams_v1' AND json_valid(s.value))
  AND user_id NOT IN (SELECT pos_user_id FROM hr_pos_team WHERE team='mkt'))`;
var MKT_STAFF = `(SELECT user_id FROM ${COUNTED_STAFF} AS c WHERE user_id NOT IN ${SALE_CSKH_ONLY} AND user_id NOT IN ${SAN_ACCOUNTS})`;
var baseTeamSubquery = (team, counted) => team === "all" ? null : hrTeams ? `(SELECT DISTINCT user_id FROM pos_users WHERE ${WORKING}${counted ? ` AND ${COUNTED}` : ""} AND CASE WHEN user_id IN (SELECT pos_user_id FROM hr_pos_team) THEN user_id IN (SELECT pos_user_id FROM hr_pos_team WHERE team='${team}') ELSE ${CONDITIONS[team]} END)` : `(SELECT DISTINCT user_id FROM pos_users WHERE ${WORKING}${counted ? ` AND ${COUNTED}` : ""} AND (${CONDITIONS[team]} OR ${inWebTeamOf(team)}))`;
var teamSubqueryFull = (team, counted = true) => baseTeamSubquery(team, counted);
var inWebTeamOf = (team) => `user_id IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key='web_teams_v1' AND json_valid(s.value) AND json_extract(t.value, '$.dept')='${team}')`;
var pancakeTeamCase = `CASE WHEN ${CONDITIONS.sale} THEN 'sale' WHEN ${CONDITIONS.cskh} THEN 'cskh' END`;

// ../../../../../by/lib/pancake/pancake.ts
var ORDER_STATUS = {
  0: "Mới",
  17: "Chờ xác nhận",
  11: "Chờ hàng",
  12: "Chờ in",
  13: "Đã in",
  20: "Đã đặt hàng",
  1: "Đã xác nhận",
  8: "Đang đóng hàng",
  9: "Chờ chuyển hàng",
  2: "Đã gửi hàng",
  3: "Đã nhận",
  16: "Đã thu tiền",
  4: "Đang hoàn",
  15: "Hoàn một phần",
  5: "Đã hoàn",
  6: "Đã hủy",
  7: "Đã xóa"
};

// ../../../../../by/lib/pancake/order-status.ts
var STATUS_ORDER = [0, 17, 1, 11, 20, 12, 13, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7];
var STATUS_NAMES = ORDER_STATUS;
var ALL = STATUS_ORDER.filter((c) => c !== 7);
var STATUS_PRESETS = {
  closed: { short: "Đã chốt trở đi", label: "Đã chốt trở đi", hint: "Mặc định · từ Chờ xác nhận trở đi, trừ hủy", codes: ALL.filter((c) => ![0, 6].includes(c)) },
  confirmed: { short: "Đã XN trở đi", label: "Đã xác nhận trở đi", hint: "Như ô Đơn chốt Pancake (không tính chờ XN)", codes: ALL.filter((c) => ![0, 17, 6].includes(c)) },
  created: { short: "Mọi đơn lên", label: "Tất cả đơn lên", hint: "Mọi đơn đã tạo (kể cả mới, hủy, hoàn)", codes: ALL },
  valid: { short: "Trừ hủy", label: "Đơn lên trừ hủy", hint: "Mọi đơn đã tạo, bỏ đơn hủy", codes: ALL.filter((c) => c !== 6) },
  processing: { short: "Chưa gửi hàng", label: "Chưa gửi hàng", hint: "Chờ XN → chờ chuyển", codes: [17, 1, 11, 20, 12, 13, 8, 9] },
  shipped: { short: "Đã đưa ĐVVC", label: "Đã đưa ĐVVC", hint: "Đã gửi, đã nhận, hoàn", codes: [2, 3, 16, 4, 15, 5] },
  delivered: { short: "Giao TC", label: "Giao thành công", hint: "Đã nhận, đã thu tiền", codes: [3, 16] },
  returned: { short: "Hoàn", label: "Hoàn", hint: "Đang hoàn, hoàn một phần, đã hoàn", codes: [4, 15, 5] },
  new: { short: "Mới", label: "Mới (chưa chốt)", hint: "", codes: [0] },
  cancelled: { short: "Đã hủy", label: "Đã hủy", hint: "", codes: [6] }
};
var DEFAULT_STATUS = "closed";
var sameSet = (a, b) => a.length === b.length && a.every((c) => b.includes(c));
function parseStatus(raw, fallback = DEFAULT_STATUS) {
  const v = (raw ?? "").trim();
  let codes;
  if (Object.hasOwn(STATUS_PRESETS, v)) codes = [...STATUS_PRESETS[v].codes];
  else if (v.startsWith("c:")) {
    codes = [...new Set(v.slice(2).split(",").map(Number).filter((n) => Number.isInteger(n) && Object.hasOwn(ORDER_STATUS, n)))];
    if (!codes.length) codes = [...STATUS_PRESETS[fallback].codes];
  } else codes = [...STATUS_PRESETS[fallback].codes];
  return describeStatus(codes);
}
function describeStatus(codes) {
  const preset = Object.keys(STATUS_PRESETS).find((k) => sameSet(STATUS_PRESETS[k].codes, codes));
  const sorted = STATUS_ORDER.filter((c) => codes.includes(c));
  const label = preset ? STATUS_PRESETS[preset].label : sorted.length <= 3 ? sorted.map((c) => STATUS_NAMES[c]).join(", ") : `${sorted.length} trạng thái`;
  return {
    value: preset ?? `c:${sorted.join(",")}`,
    codes: sorted,
    label,
    short: preset ? STATUS_PRESETS[preset].short : sorted.length <= 2 ? label : `${sorted.length} trạng thái`,
    isDefault: preset === DEFAULT_STATUS,
    // Có trạng thái chưa chốt (mới) → không thể xếp theo ngày chốt.
    hasUnconfirmed: sorted.some((c) => c === 0)
  };
}

// ../../../../../by/lib/pancake/order-segments.ts
var COMBO_OXY_POS = "oxytetra";
var GENTADOX_POS = "sieu-vo-gao";
var DOXYTYLO_POS = "bio-nano";
var HO_HAP_POS = "ho-hap-combo-2";
var POS_SEGMENTS = {
  [GENTADOX_POS]: ["gentadox", "oxy", "sat-trung", "flo-doxy", "doxytylo"],
  [DOXYTYLO_POS]: ["doxytylo"],
  [HO_HAP_POS]: ["ho-hap", "sat-trung"],
  [COMBO_OXY_POS]: ["oxy"]
};
var EMPTY_ORDER_FILTERS = { productSegment: "all", orderOrigin: "all", marketerId: "", status: parseStatus(null) };

// ../../../../../by/lib/reports/product-groups.ts
var OTHER = "Khác";
var MAIN_GROUPS = [
  // 29/09/2026: thẻ "BIO NANO" (không ghi SHIELD / CLEAN) luôn là Kháng sinh; BIO NANO CLEAN, GODKILL, SK + GK — mua lẻ hay combo —
  // đều là một nhóm "Combo" (trước đây gọi SK + GK).
  { key: "khang-sinh", label: "Kháng sinh", products: ["%gentadox%", "%nano shield%", "%oxy%huy%"], tags: ["OXY+B%HUY%", "GENTADOX%", "BIONANOSHIELD%", "BIONANO"] },
  { key: "sk-gk", label: "Combo", products: ["%godkill%", "%god kill%", "%sk + gk%", "%sk+gk%", "%nano clean%"], tags: ["SK+GK%", "GODKILL%", "BIONANOCLEAN%", "COMBO%"] }
];
var MAIN_LABELS = [...MAIN_GROUPS.map((g) => g.label), OTHER];
var likeRe = (pattern) => new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i");
var RE = MAIN_GROUPS.map((g) => ({ label: g.label, products: g.products.map(likeRe), tags: g.tags.map(likeRe) }));

// ../../../../../by/lib/reports/mkt-closed.ts
var MKT_CLOSED_EXCLUDED = "0,17,7";
var mktClosedStatus = (col = "o.status_code") => `${col} NOT IN (${MKT_CLOSED_EXCLUDED})`;

// ../../../../../by/lib/reports/stats-mkt.ts
var MKT_COLUMNS = ["orders", "net"];
var MKT_CONFIRMED = `first_confirmed_at IS NOT NULL AND ${mktClosedStatus("status_code")} AND NULLIF(TRIM(marketer_id),'') IS NOT NULL`;
var NET2 = "COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))";
var mktSql = `SELECT date(datetime(created_at,'+7 hours')) AS day, marketer_id, COALESCE(seller_id,'') AS seller_id,
    COUNT(*) AS orders, COALESCE(SUM(${NET2}),0) AS net
  FROM raw_pos_orders WHERE pos_id=? AND created_at>=? AND created_at<? AND ${MKT_CONFIRMED} GROUP BY 1, 2, 3`;
var mktExisting = `SELECT id, ${MKT_COLUMNS.join(",")} FROM stats_daily_mkt WHERE pos_id=? AND day>=? AND day<=?`;

// ../../../../../by/lib/reports/so-theo-gio.ts
var HOURLY_COLUMNS = ["closed_orders", "closed_net", "created_orders", "mkt_orders", "mkt_net", "fc_closed", "fc_net"];
var DDL = [
  `CREATE TABLE IF NOT EXISTS stats_hourly (id TEXT PRIMARY KEY NOT NULL, pos_id TEXT NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL,
    seller_id TEXT, marketer_id TEXT, ${HOURLY_COLUMNS.map((c) => `${c} INTEGER NOT NULL DEFAULT 0`).join(", ")}, updated_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS idx_stats_hourly_pos_day ON stats_hourly (pos_id, day)"
];
var existingSql = `SELECT id, ${HOURLY_COLUMNS.join(",")} FROM stats_hourly WHERE pos_id=? AND day>=? AND day<=?`;

// ../../../../../by/lib/reports/stats.ts
var STATUS_GROUPS = {
  new: [0],
  confirmed: [17, 1, 11, 12, 13, 20],
  shipping: [8, 9, 2],
  delivered: [3, 16],
  returned: [4, 15, 5],
  cancelled: [6, 7]
};
var inList = (codes) => codes.join(",");
var NET = "COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))";
var DISCOUNT = "(COALESCE(current_total,0)-COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0)))";
var SHIPPED = [2, ...STATUS_GROUPS.delivered, ...STATUS_GROUPS.returned];
var NOT_CLOSED = [...STATUS_GROUPS.new, ...STATUS_GROUPS.cancelled];
var NOT_CLOSED_CODES = [...NOT_CLOSED];
var CLOSED = `status_code NOT IN (${inList(NOT_CLOSED)})`;
var REVENUE_AT = "created_at";
var revenueDate = (alias = "") => `${alias}${REVENUE_AT}`;
var dayExpr = (column) => `date(datetime(${column},'+${VN_OFFSET_HOURS} hours'))`;
var DAY_EXPR = dayExpr("created_at");
var CREATED_COLUMNS = [
  "orders",
  "deleted_orders",
  "gross",
  "discount",
  "net",
  "shipping_fee",
  "cod",
  ...Object.keys(STATUS_GROUPS).flatMap((k) => [`${k}_orders`, `${k}_net`])
];
var CLOSED_COLUMNS = [
  "closed_orders",
  "closed_gross",
  "closed_discount",
  "closed_net",
  "closed_shipping_fee",
  "closed_quantity",
  "received_orders",
  "received_net"
];
var STAT_COLUMNS = [...CREATED_COLUMNS, ...CLOSED_COLUMNS, "assigned_orders", "assigned_closed_orders"];
var PRODUCT_COLUMNS = [
  "orders",
  "quantity",
  "total",
  "closed_quantity",
  "closed_total",
  "delivered_quantity",
  "delivered_total",
  "returned_quantity"
];
var SELLER_PRODUCT_COLUMNS = [...PRODUCT_COLUMNS, "sale_quantity", "sale_total"];
var SALE_ITEM = "i.is_bonus=0 AND i.quantity>0";
var sellerProductSql = `SELECT ${dayExpr(revenueDate("o."))} AS day, COALESCE(o.seller_id,'') AS seller_id, COALESCE(i.product_id,'') AS product_id,
    COALESCE(i.name,'') AS name, COUNT(DISTINCT i.order_id) AS orders, SUM(i.quantity) AS quantity, SUM(i.line_total) AS total,
    SUM(CASE WHEN i.is_bonus=0 THEN i.quantity ELSE 0 END) AS closed_quantity,
    SUM(i.line_total) AS closed_total,
    SUM(CASE WHEN o.status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN i.quantity ELSE 0 END) AS delivered_quantity,
    SUM(CASE WHEN o.status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN i.line_total ELSE 0 END) AS delivered_total,
    SUM(i.returned_count) AS returned_quantity,
    SUM(CASE WHEN ${SALE_ITEM} THEN i.quantity ELSE 0 END) AS sale_quantity,
    SUM(CASE WHEN ${SALE_ITEM} THEN i.line_total ELSE 0 END) AS sale_total
  FROM raw_pos_orders o JOIN raw_pos_order_items i ON i.order_id=o.id
  WHERE o.pos_id=? AND ${revenueDate("o.")}>=? AND ${revenueDate("o.")}<? AND o.${CLOSED} GROUP BY 1, 2, 3, 4`;
var sellerProductExisting = `SELECT id, ${SELLER_PRODUCT_COLUMNS.join(",")} FROM stats_daily_seller_product WHERE pos_id=? AND day>=? AND day<=?`;
var createdSelect = `
  SUM(CASE WHEN status_code<>7 THEN 1 ELSE 0 END) AS orders,
  SUM(CASE WHEN status_code=7 THEN 1 ELSE 0 END) AS deleted_orders,
  COALESCE(SUM(CASE WHEN status_code<>7 THEN current_total ELSE 0 END),0) AS gross,
  COALESCE(SUM(CASE WHEN status_code<>7 THEN ${DISCOUNT} ELSE 0 END),0) AS discount,
  COALESCE(SUM(CASE WHEN status_code<>7 THEN ${NET} ELSE 0 END),0) AS net,
  COALESCE(SUM(CASE WHEN status_code<>7 THEN shipping_fee ELSE 0 END),0) AS shipping_fee,
  COALESCE(SUM(CASE WHEN status_code<>7 THEN cod ELSE 0 END),0) AS cod,
  ${Object.keys(STATUS_GROUPS).map((key) => `
  SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS[key])}) THEN 1 ELSE 0 END) AS ${key}_orders,
  COALESCE(SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS[key])}) THEN ${NET} ELSE 0 END),0) AS ${key}_net`).join(",")}
`;
var closedSelect = `
  COUNT(*) AS closed_orders,
  COALESCE(SUM(current_total),0) AS closed_gross,
  COALESCE(SUM(${DISCOUNT}),0) AS closed_discount,
  COALESCE(SUM(${NET}),0) AS closed_net,
  COALESCE(SUM(shipping_fee),0) AS closed_shipping_fee,
  SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN 1 ELSE 0 END) AS received_orders,
  COALESCE(SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN ${NET} ELSE 0 END),0) AS received_net
`;
var SEGMENT_EPOCH = 4;
var SEGMENT_READY_VALUE = String(SEGMENT_EPOCH);

// ../../../../../by/lib/pancake/customers-sync.ts
var OVERLAP_MS = 30 * 6e4;
var WALK_STOP_SEC = Math.floor(Date.UTC(2023, 0, 1) / 1e3);
var HOLDER_WATCH_DAYS = 90;
var HOLDER_WATCH_MIN_PAGES = 12;
function holdersToWatch(posId, staffIds, state2, now2 = /* @__PURE__ */ new Date()) {
  if (!notesByStaffOpen(now2) || notesDayClosing(now2) || notesByStaffPaused(state2, now2)) return [];
  const h = state2.holders[posId];
  if (!Array.isArray(h?.ids) || !(now2.getTime() - Date.parse(h.at) < 26 * 36e5)) return [];
  const ids = h.ids.filter((u) => !staffIds.includes(u));
  return ids.some((u) => (state2.pages[`${posId}:${u}`] ?? 0) > HOLDER_WATCH_MIN_PAGES) ? ids.sort((a, b) => a.localeCompare(b)) : [];
}
var NOTED_WATCH_EVERY_MS = 30 * 6e4;
var NOTES_BY_STAFF_KEY = "notes_by_staff_v1";
var NOTES_BY_STAFF_SLOW_MS = 60 * 6e4;
var NOTES_BY_STAFF_SLOW_MAX_MS = 6 * 36e5;
var NOTES_BY_STAFF_HOT_MS = 60 * 6e4;
var NOTES_BY_STAFF_OPEN_MIN = 7 * 60 + 30;
var NOTES_BY_STAFF_CLOSE_MIN = 18 * 60;
var NOTES_DAY_CLOSE_END_MIN = 21 * 60 + 30;
var objOf = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
var notesByStaffJson = (s) => JSON.stringify({ at: s.at, hot: s.hot, hour: s.hour, slowUntil: s.slowUntil, pages: s.pages, next: s.next, holders: s.holders, fail: s.fail ?? {}, from: s.from ?? {}, closed: s.closed ?? {}, closeCalls: s.closeCalls ?? {}, calls: s.calls ?? {}, hold: s.hold ?? {}, rest: s.rest ?? {}, unclosed: s.unclosed ?? {} });
async function cskhStaffByPos(db2, posIds, khoa2) {
  const [{ results }, shops] = await Promise.all([
    db2.prepare(`SELECT DISTINCT pos_id, user_id${khoa2 ? ", COALESCE(is_active,1) AS con" : ""} FROM pos_users WHERE user_id IN ${teamSubqueryFull("cskh", false)}${khoa2 ? "" : " AND COALESCE(is_active,1)=1"} ORDER BY pos_id, user_id`).all(),
    posIds ? db2.prepare("SELECT id, shop_id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL").all() : null
  ]);
  const synced = posIds && shops && new Set(shops.results.filter((s) => posIds.includes(s.id) && /^\d+$/.test(s.shop_id)).map((s) => s.id));
  const out = /* @__PURE__ */ new Map();
  for (const r of results) if (!synced || synced.has(r.pos_id)) {
    const to = khoa2 && !r.con ? khoa2 : out, l = to.get(r.pos_id);
    if (l) l.push(r.user_id);
    else to.set(r.pos_id, [r.user_id]);
  }
  return out;
}
async function loadNotesByStaff(db2, strict = false) {
  const row = await db2.prepare("SELECT value FROM app_settings WHERE key=?").bind(NOTES_BY_STAFF_KEY).first();
  let v = {};
  if (strict && !row) throw new Error(`Chưa có ${NOTES_BY_STAFF_KEY}`);
  try {
    v = objOf(row ? JSON.parse(row.value) : {});
  } catch (error) {
    if (strict) throw error;
    console.error(`${NOTES_BY_STAFF_KEY} hỏng JSON, quét lại từ đầu`, error);
  }
  const data = { at: objOf(v.at), hot: objOf(v.hot), hour: objOf(v.hour), slowUntil: objOf(v.slowUntil), pages: objOf(v.pages), next: objOf(v.next), holders: objOf(v.holders), fail: objOf(v.fail), from: objOf(v.from), closed: objOf(v.closed), closeCalls: objOf(v.closeCalls), calls: objOf(v.calls), hold: objOf(v.hold), rest: objOf(v.rest), unclosed: objOf(v.unclosed) };
  return { ...data, saved: notesByStaffJson(data) };
}
var vnMinute = (now2) => {
  const vn = new Date(now2.getTime() + 7 * 36e5);
  return vn.getUTCHours() * 60 + vn.getUTCMinutes();
};
var notesDayClosing = (now2 = /* @__PURE__ */ new Date()) => vnMinute(now2) >= NOTES_BY_STAFF_CLOSE_MIN && vnMinute(now2) < NOTES_DAY_CLOSE_END_MIN;
var NOTES_CLOSE_RETRY_MS = 15 * 6e4;
var NOTES_DAY_RETRY_MS = 10 * 6e4;
var NOTES_WRITE_REST_MS = 14 * 6e4;
var NOTES_TRIP_REST_MS = 4 * 6e4;
function notesByStaffOpen(now2 = /* @__PURE__ */ new Date()) {
  return vnMinute(now2) >= NOTES_BY_STAFF_OPEN_MIN && vnMinute(now2) < NOTES_DAY_CLOSE_END_MIN;
}
var notesSlowUntil = (state2) => Math.max(0, ...Object.values(state2.slowUntil).map((x) => Date.parse(x)).filter(Number.isFinite));
var notesByStaffPaused = (state2, now2 = /* @__PURE__ */ new Date()) => notesSlowUntil(state2) > now2.getTime();
var NOTES_HOLDER_RESUME_MS = 4 * 36e5;

// vao.ts
var i = process.argv.indexOf("--db");
var tep = i > 0 ? process.argv[i + 1] : "";
if (!tep || !existsSync(tep)) {
  console.error("Cách dùng: node note-hom-nay.mjs --db <thp.sqlite>");
  process.exit(1);
}
var sq = new DatabaseSync(tep, { readOnly: true });
sq.exec("PRAGMA busy_timeout=5000");
var prepare = (sql) => {
  const cau = (gan) => ({
    bind: (...x) => cau(x),
    all: async () => ({ results: sq.prepare(sql).all(...gan), success: true, meta: {} }),
    first: async (cot) => {
      const r = sq.prepare(sql).get(...gan);
      return r ? cot ? r[cot] : r : null;
    },
    run: async () => {
      throw new Error("Bản đo không được ghi");
    }
  });
  return cau([]);
};
var db = { prepare };
var now = Date.now();
var VN = 7 * 36e5;
var NGAY = 864e5;
var bat = performance.now();
var iso = (t) => new Date(t).toISOString().slice(0, 19);
var gio = (t) => new Date(t + VN).toISOString().slice(11, 16);
var dauNgay = Math.floor((now + VN) / NGAY) * NGAY - VN;
var mot = (sql, ...x) => sq.prepare(sql).get(...x);
var nhieu = (sql, ...x) => sq.prepare(sql).all(...x);
var pt = (a, b) => b ? `${Math.round(a / b * 1e3) / 10}%` : "-";
console.log(`Bây giờ ${gio(now)}`);
console.log(`Chỉ mục có sẵn: ${nhieu("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_pos_customers_assigned','idx_pos_customers_assigned_note','idx_customer_notes_customer','idx_customer_notes_pos_created','idx_pos_customers_customer') ORDER BY name").map((r) => r.name).join(", ")}`);
var pos = nhieu("SELECT id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY id").map((r) => r.id);
var state = await loadNotesByStaff(db, true);
var khoa = /* @__PURE__ */ new Map();
var staff = await cskhStaffByPos(db, pos, khoa);
var moiCskh = new Set([...staff.values(), ...khoa.values()].flat());
for (const p of pos) {
  const co = staff.get(p) ?? [];
  if (!co.length) continue;
  const J = JSON.stringify(co), t24 = iso(now - NGAY), t0 = performance.now();
  const that = mot(`SELECT COUNT(*) AS n, SUM(cot) AS cot, SUM(qua20) AS qua20 FROM (SELECT DISTINCT n.customer_id, COALESCE(c.last_note_at,'')>=? AS cot, COALESCE(c.last_note_at,'')<? AS qua20
    FROM customer_notes n INDEXED BY idx_customer_notes_pos_created JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
    WHERE n.pos_id=? AND n.created_at>=? AND c.assigned_user_id IN (SELECT value FROM json_each(?)))`, t24, iso(now - 20 * NGAY), p, t24, J);
  const web = mot("SELECT COUNT(*) AS n FROM json_each(?) u CROSS JOIN pos_customers c INDEXED BY idx_pos_customers_assigned_note WHERE c.assigned_user_id=u.value AND c.last_note_at>=? AND c.pos_id=?", J, t24, p);
  console.log(`
${p}: ${co.length} nhân viên CSKH, đo ${Math.round(performance.now() - t0)} ms`);
  console.log(`  khách CSKH có ghi chú trong 24 giờ: bảng ghi chú có ${that.n}, cột "Note hôm nay" đang đếm ${web.n}, tức ${pt(Number(that.cot ?? 0), that.n)}; đang bị xếp nhầm vào "quá 20 ngày / chưa note": ${that.qua20 ?? 0}`);
  const gc = nhieu(`SELECT c.note_count AS k, (SELECT COUNT(*) FROM customer_notes n WHERE n.pos_id=c.pos_id AND n.customer_id=c.customer_id) AS co
    FROM json_each(?) u CROSS JOIN pos_customers c INDEXED BY idx_pos_customers_assigned_note WHERE c.assigned_user_id=u.value AND c.last_note_at>=? AND c.pos_id=?`, J, iso(now - 7 * NGAY), p);
  const dem = /* @__PURE__ */ new Map();
  for (const g of gc) dem.set(g.k, (dem.get(g.k) ?? 0) + 1);
  const lon = Math.max(0, ...dem.keys());
  console.log(`  ${gc.length} khách có note 7 ngày: số ghi chú nhiều nhất trên một khách ${lon} (${dem.get(lon) ?? 0} khách đúng bằng số này); từ 5: ${gc.filter((g) => g.k >= 5).length}, từ 10: ${gc.filter((g) => g.k >= 10).length}, từ 20: ${gc.filter((g) => g.k >= 20).length}, từ 50: ${gc.filter((g) => g.k >= 50).length}; web giữ ít hơn: ${gc.filter((g) => g.co < g.k).length}, bằng: ${gc.filter((g) => g.co === g.k).length}, nhiều hơn: ${gc.filter((g) => g.co > g.k).length}`);
}
console.log("\nNgười giữ khách và khách của CSKH đã khoá tài khoản:");
for (const p of pos) {
  const co = staff.get(p) ?? [];
  if (!co.length) continue;
  const tu = iso(now - HOLDER_WATCH_DAYS * NGAY), t0 = performance.now(), gan = iso(now - 7 * NGAY), hn = iso(dauNgay);
  const kh90 = (u) => mot("SELECT COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=? AND last_note_at>=?", p, u, tu).n;
  const giu = state.holders[p]?.ids ?? [], luc = new Date(dauNgay + 14 * 36e5);
  const ds = holdersToWatch(p, co, { ...state, rest: {}, slowUntil: {}, holders: Object.fromEntries(Object.entries(state.holders).map(([k, h]) => [k, { ...h, at: luc.toISOString() }])) }, luc);
  console.log(`
  ${p}: ${giu.length} người giữ khách, trong đó ${giu.filter((u) => moiCskh.has(u)).length} là CSKH đã khoá hoặc của POS khác; ban ngày hỏi thêm khách của ${ds.length} người`);
  for (const u of giu) console.log(`    ${state.pages[`${p}:${u}`] ?? "?"} trang, ${kh90(u)} khách có note trong 90 ngày${ds.includes(u) ? "" : " (không hỏi thêm)"}`);
  if (ds.length) {
    const n = ds.map(kh90), goi = n.reduce((a, x) => a + Math.ceil(x / 100), 0);
    console.log(`    một vòng ${goi} lượt gọi, khoảng ${Math.ceil(goi / 5) * 5} phút`);
  }
  const nghi = [...moiCskh].filter((u) => !co.includes(u) && !giu.includes(u)).map((u) => ({ u, n: kh90(u) })).filter((x) => x.n);
  const N = JSON.stringify(nghi.map((x) => x.u));
  const gh = mot(`SELECT SUM(ngoai AND luc>=?) AS hn, SUM(ngoai) AS b7, COUNT(*) AS tat7 FROM (SELECT n.created_at AS luc, c.assigned_user_id IN (SELECT value FROM json_each(?)) AS ngoai
    FROM customer_notes n INDEXED BY idx_customer_notes_pos_created JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id WHERE n.pos_id=? AND n.created_at>=?)`, hn, N, p, gan);
  console.log(`    CSKH đã khoá hoặc của POS khác còn đứng tên khách: ${nghi.length} người, ${nghi.reduce((a, x) => a + x.n, 0)} khách có note trong 90 ngày (${nghi.reduce((a, x) => a + Math.ceil(x.n / 100), 0)} lượt gọi); ghi chú trên khách của họ: hôm nay ${gh.hn ?? 0}, 7 ngày ${gh.b7 ?? 0} trên ${gh.tat7} (${pt(Number(gh.b7 ?? 0), gh.tat7)}); đo ${Math.round(performance.now() - t0)} ms`);
}
console.log(`
Xong trong ${Math.round(performance.now() - bat)} ms, chỉ đọc.`);
sq.close();
