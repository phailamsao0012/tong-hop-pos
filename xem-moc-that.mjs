var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};

// ../../../../../by/lib/shared/report-time.ts
function todayVn(at = Date.now()) {
  const now2 = new Date(at + VN_OFFSET_HOURS * 36e5);
  return `${now2.getUTCFullYear()}-${pad(now2.getUTCMonth() + 1)}-${pad(now2.getUTCDate())}`;
}
var VN_OFFSET_HOURS, pad;
var init_report_time = __esm({
  "../../../../../by/lib/shared/report-time.ts"() {
    VN_OFFSET_HOURS = 7;
    pad = (n) => String(n).padStart(2, "0");
  }
});

// ../../../../../by/lib/teams/branch.ts
var init_branch = __esm({
  "../../../../../by/lib/teams/branch.ts"() {
  }
});

// ../../../../../by/lib/teams/team.ts
var NAME_WORDS, SUFFIXES, suffixJson, nameSuffixDept, nameSuffix, DEPT_OF, CONDITIONS, hrTeams, lensNow, lensTeam, WORKING, LEFT_STAFF_SQL, PRESENT_ON_POS, REMOVED_STAFF_SQL, HIDDEN_STAFF_SQL, COUNTED_STAFF_KEY, ONE_SPACE_NAME, COUNTED_NAME, COUNTED_EXTRA, COUNTED_IN_TEAM, COUNTED, COUNTED_STAFF, SAN_WORDS, SAN_ACCOUNTS, SALE_CSKH_ONLY, MKT_STAFF, baseTeamSubquery, teamSubqueryFull, inWebTeamOf, pancakeTeamCase;
var init_team = __esm({
  "../../../../../by/lib/teams/team.ts"() {
    init_branch();
    NAME_WORDS = "(' '||REPLACE(REPLACE(REPLACE(REPLACE(TRIM(substr(name,1,instr(name||'(','(')-1)),'-',' '),'_',' '),'  ',' '),'  ',' ')||' ')";
    SUFFIXES = { sale: ["sale", "sales"], cskh: ["cskh"], mkt: ["mkt"] };
    suffixJson = (depts) => JSON.stringify(Object.fromEntries(depts.map((d) => [d, SUFFIXES[d].flatMap((w) => [`% ${w} `, `% ${w} _n `])])));
    nameSuffixDept = (depts = ["sale", "cskh", "mkt"]) => `(SELECT d.key FROM json_each('${suffixJson(depts)}') d, json_each(d.value) p WHERE ${NAME_WORDS} LIKE p.value LIMIT 1)`;
    nameSuffix = (...words) => `(${nameSuffixDept([...new Set(words.map((w) => w === "sales" ? "sale" : w))])} IS NOT NULL)`;
    DEPT_OF = `COALESCE(${nameSuffixDept()},CASE WHEN department LIKE '%sale%' OR department LIKE '%bán hàng%' OR department LIKE '%BÁN HÀNG%' THEN 'sale' WHEN department LIKE '%cskh%' OR department LIKE '%chăm sóc%' OR department LIKE '%CHĂM SÓC%' THEN 'cskh' END)`;
    CONDITIONS = {
      // Hậu tố tên quyết trước (kể cả trưởng phòng "… - TP SALE" có bộ phận Pancake "Quản trị viên"); tên không có hậu tố thì theo bộ phận Pancake.
      sale: `(${DEPT_OF}='sale')`,
      cskh: `(${DEPT_OF}='cskh')`
    };
    hrTeams = false;
    lensNow = () => null;
    lensTeam = () => lensNow();
    WORKING = "user_id NOT IN (SELECT pos_user_id FROM hr_pos_team WHERE status='da_nghi')";
    LEFT_STAFF_SQL = "SELECT pos_user_id AS user_id FROM hr_pos_team WHERE status='da_nghi'";
    PRESENT_ON_POS = "p.is_active=1";
    REMOVED_STAFF_SQL = `SELECT p.user_id FROM pos_users p LEFT JOIN pos_shops s ON s.id=p.pos_id GROUP BY p.user_id HAVING SUM(CASE WHEN ${PRESENT_ON_POS} THEN 1 ELSE 0 END)=0`;
    HIDDEN_STAFF_SQL = `${LEFT_STAFF_SQL} UNION ${REMOVED_STAFF_SQL}`;
    COUNTED_STAFF_KEY = "counted_staff_extra";
    ONE_SPACE_NAME = "replace(replace(replace(name,'  ',' '),'  ',' '),'  ',' ')";
    COUNTED_NAME = `(${nameSuffix("sale", "sales", "cskh", "mkt")} OR ${["Xuân Nghĩa", "XUÂN NGHĨA", "Xuân Nghĩa".normalize("NFD")].map((w) => `${ONE_SPACE_NAME} LIKE '%${w}%'`).join(" OR ")})`;
    COUNTED_EXTRA = `user_id IN (SELECT value FROM json_each((SELECT CASE WHEN json_valid(value) THEN value ELSE '[]' END FROM app_settings WHERE key='${COUNTED_STAFF_KEY}')))`;
    COUNTED_IN_TEAM = `user_id IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key IN ('web_teams_v1','marketing_teams_v1') AND json_valid(s.value))`;
    COUNTED = `(${COUNTED_NAME} OR ${COUNTED_EXTRA} OR ${COUNTED_IN_TEAM})`;
    COUNTED_STAFF = `(SELECT DISTINCT user_id FROM pos_users WHERE ${COUNTED})`;
    SAN_WORDS = ["sàn", "Sàn", "SÀN"].flatMap((w) => [w, w.normalize("NFD")]);
    SAN_ACCOUNTS = `(SELECT DISTINCT user_id FROM pos_users WHERE ${SAN_WORDS.map((w) => `${NAME_WORDS} LIKE '% ${w} %'`).join(" OR ")})`;
    SALE_CSKH_ONLY = `(SELECT user_id FROM pos_users GROUP BY user_id HAVING MAX(${nameSuffixDept(["sale", "cskh"])} IS NOT NULL)=1 AND MAX(${nameSuffix("mkt")})=0
  AND user_id NOT IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key='marketing_teams_v1' AND json_valid(s.value))
  AND user_id NOT IN (SELECT pos_user_id FROM hr_pos_team WHERE team='mkt'))`;
    MKT_STAFF = `(SELECT user_id FROM ${COUNTED_STAFF} AS c WHERE user_id NOT IN ${SALE_CSKH_ONLY} AND user_id NOT IN ${SAN_ACCOUNTS})`;
    baseTeamSubquery = (team, counted) => team === "all" ? null : hrTeams ? `(SELECT DISTINCT user_id FROM pos_users WHERE ${WORKING}${counted ? ` AND ${COUNTED}` : ""} AND CASE WHEN user_id IN (SELECT pos_user_id FROM hr_pos_team) THEN user_id IN (SELECT pos_user_id FROM hr_pos_team WHERE team='${team}') ELSE ${CONDITIONS[team]} END)` : `(SELECT DISTINCT user_id FROM pos_users WHERE ${WORKING}${counted ? ` AND ${COUNTED}` : ""} AND (${CONDITIONS[team]} OR ${inWebTeamOf(team)}))`;
    teamSubqueryFull = (team, counted = true) => baseTeamSubquery(team, counted);
    inWebTeamOf = (team) => `user_id IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key='web_teams_v1' AND json_valid(s.value) AND json_extract(t.value, '$.dept')='${team}')`;
    pancakeTeamCase = `CASE WHEN ${CONDITIONS.sale} THEN 'sale' WHEN ${CONDITIONS.cskh} THEN 'cskh' END`;
  }
});

// ../../../../../by/lib/pancake/pancake.ts
var ORDER_STATUS;
var init_pancake = __esm({
  "../../../../../by/lib/pancake/pancake.ts"() {
    ORDER_STATUS = {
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
  }
});

// ../../../../../by/lib/pancake/order-status.ts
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
var STATUS_ORDER, STATUS_NAMES, ALL, STATUS_PRESETS, DEFAULT_STATUS, sameSet;
var init_order_status = __esm({
  "../../../../../by/lib/pancake/order-status.ts"() {
    init_pancake();
    STATUS_ORDER = [0, 17, 1, 11, 20, 12, 13, 8, 9, 2, 3, 16, 4, 15, 5, 6, 7];
    STATUS_NAMES = ORDER_STATUS;
    ALL = STATUS_ORDER.filter((c) => c !== 7);
    STATUS_PRESETS = {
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
    DEFAULT_STATUS = "closed";
    sameSet = (a, b) => a.length === b.length && a.every((c) => b.includes(c));
  }
});

// ../../../../../by/lib/pancake/order-segments.ts
var COMBO_OXY_POS, GENTADOX_POS, DOXYTYLO_POS, HO_HAP_POS, POS_SEGMENTS, EMPTY_ORDER_FILTERS;
var init_order_segments = __esm({
  "../../../../../by/lib/pancake/order-segments.ts"() {
    init_report_time();
    init_stats();
    init_team();
    init_order_status();
    COMBO_OXY_POS = "oxytetra";
    GENTADOX_POS = "sieu-vo-gao";
    DOXYTYLO_POS = "bio-nano";
    HO_HAP_POS = "ho-hap-combo-2";
    POS_SEGMENTS = {
      [GENTADOX_POS]: ["gentadox", "oxy", "sat-trung", "flo-doxy", "doxytylo"],
      [DOXYTYLO_POS]: ["doxytylo"],
      [HO_HAP_POS]: ["ho-hap", "sat-trung"],
      [COMBO_OXY_POS]: ["oxy"]
    };
    EMPTY_ORDER_FILTERS = { productSegment: "all", orderOrigin: "all", marketerId: "", status: parseStatus(null) };
  }
});

// ../../../../../by/lib/reports/product-groups.ts
var OTHER, MAIN_GROUPS, MAIN_LABELS, likeRe, RE;
var init_product_groups = __esm({
  "../../../../../by/lib/reports/product-groups.ts"() {
    OTHER = "Khác";
    MAIN_GROUPS = [
      // 29/09/2026: thẻ "BIO NANO" (không ghi SHIELD / CLEAN) luôn là Kháng sinh; BIO NANO CLEAN, GODKILL, SK + GK — mua lẻ hay combo —
      // đều là một nhóm "Combo" (trước đây gọi SK + GK).
      { key: "khang-sinh", label: "Kháng sinh", products: ["%gentadox%", "%nano shield%", "%oxy%huy%"], tags: ["OXY+B%HUY%", "GENTADOX%", "BIONANOSHIELD%", "BIONANO"] },
      { key: "sk-gk", label: "Combo", products: ["%godkill%", "%god kill%", "%sk + gk%", "%sk+gk%", "%nano clean%"], tags: ["SK+GK%", "GODKILL%", "BIONANOCLEAN%", "COMBO%"] }
    ];
    MAIN_LABELS = [...MAIN_GROUPS.map((g2) => g2.label), OTHER];
    likeRe = (pattern) => new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i");
    RE = MAIN_GROUPS.map((g2) => ({ label: g2.label, products: g2.products.map(likeRe), tags: g2.tags.map(likeRe) }));
  }
});

// ../../../../../by/lib/reports/shipping-lines.ts
var init_shipping_lines = __esm({
  "../../../../../by/lib/reports/shipping-lines.ts"() {
    init_product_groups();
  }
});

// ../../../../../by/lib/reports/stats-write.ts
var init_stats_write = __esm({
  "../../../../../by/lib/reports/stats-write.ts"() {
  }
});

// ../../../../../by/lib/reports/mkt-closed.ts
var MKT_CLOSED_EXCLUDED, mktClosedStatus;
var init_mkt_closed = __esm({
  "../../../../../by/lib/reports/mkt-closed.ts"() {
    MKT_CLOSED_EXCLUDED = "0,17,7";
    mktClosedStatus = (col = "o.status_code") => `${col} NOT IN (${MKT_CLOSED_EXCLUDED})`;
  }
});

// ../../../../../by/lib/reports/stats-mkt.ts
var MKT_COLUMNS, MKT_CONFIRMED, NET2, mktSql, mktExisting;
var init_stats_mkt = __esm({
  "../../../../../by/lib/reports/stats-mkt.ts"() {
    init_report_time();
    init_stats_write();
    init_mkt_closed();
    MKT_COLUMNS = ["orders", "net"];
    MKT_CONFIRMED = `first_confirmed_at IS NOT NULL AND ${mktClosedStatus("status_code")} AND NULLIF(TRIM(marketer_id),'') IS NOT NULL`;
    NET2 = "COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))";
    mktSql = `SELECT date(datetime(created_at,'+7 hours')) AS day, marketer_id, COALESCE(seller_id,'') AS seller_id,
    COUNT(*) AS orders, COALESCE(SUM(${NET2}),0) AS net
  FROM raw_pos_orders WHERE pos_id=? AND created_at>=? AND created_at<? AND ${MKT_CONFIRMED} GROUP BY 1, 2, 3`;
    mktExisting = `SELECT id, ${MKT_COLUMNS.join(",")} FROM stats_daily_mkt WHERE pos_id=? AND day>=? AND day<=?`;
  }
});

// ../../../../../by/lib/reports/so-theo-gio.ts
var HOURLY_COLUMNS, DDL, existingSql;
var init_so_theo_gio = __esm({
  "../../../../../by/lib/reports/so-theo-gio.ts"() {
    init_report_time();
    init_stats();
    init_mkt_closed();
    init_stats_write();
    HOURLY_COLUMNS = ["closed_orders", "closed_net", "created_orders", "mkt_orders", "mkt_net", "fc_closed", "fc_net"];
    DDL = [
      `CREATE TABLE IF NOT EXISTS stats_hourly (id TEXT PRIMARY KEY NOT NULL, pos_id TEXT NOT NULL, day TEXT NOT NULL, hour INTEGER NOT NULL,
    seller_id TEXT, marketer_id TEXT, ${HOURLY_COLUMNS.map((c) => `${c} INTEGER NOT NULL DEFAULT 0`).join(", ")}, updated_at TEXT NOT NULL)`,
      "CREATE INDEX IF NOT EXISTS idx_stats_hourly_pos_day ON stats_hourly (pos_id, day)"
    ];
    existingSql = `SELECT id, ${HOURLY_COLUMNS.join(",")} FROM stats_hourly WHERE pos_id=? AND day>=? AND day<=?`;
  }
});

// ../../../../../by/lib/reports/stats.ts
var STATUS_GROUPS, inList, NET, DISCOUNT, SHIPPED, NOT_CLOSED, NOT_CLOSED_CODES, CLOSED, REVENUE_AT, revenueDate, dayExpr, DAY_EXPR, CREATED_COLUMNS, CLOSED_COLUMNS, STAT_COLUMNS, PRODUCT_COLUMNS, SELLER_PRODUCT_COLUMNS, SALE_ITEM, sellerProductSql, sellerProductExisting, createdSelect, closedSelect, SEGMENT_EPOCH, SEGMENT_READY_VALUE;
var init_stats = __esm({
  "../../../../../by/lib/reports/stats.ts"() {
    init_order_segments();
    init_report_time();
    init_shipping_lines();
    init_stats_write();
    init_stats_mkt();
    init_so_theo_gio();
    STATUS_GROUPS = {
      new: [0],
      confirmed: [17, 1, 11, 12, 13, 20],
      shipping: [8, 9, 2],
      delivered: [3, 16],
      returned: [4, 15, 5],
      cancelled: [6, 7]
    };
    inList = (codes) => codes.join(",");
    NET = "COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0))";
    DISCOUNT = "(COALESCE(current_total,0)-COALESCE(net_total,COALESCE(current_total,0)-COALESCE(total_discount,0)))";
    SHIPPED = [2, ...STATUS_GROUPS.delivered, ...STATUS_GROUPS.returned];
    NOT_CLOSED = [...STATUS_GROUPS.new, ...STATUS_GROUPS.cancelled];
    NOT_CLOSED_CODES = [...NOT_CLOSED];
    CLOSED = `status_code NOT IN (${inList(NOT_CLOSED)})`;
    REVENUE_AT = "created_at";
    revenueDate = (alias = "") => `${alias}${REVENUE_AT}`;
    dayExpr = (column) => `date(datetime(${column},'+${VN_OFFSET_HOURS} hours'))`;
    DAY_EXPR = dayExpr("created_at");
    CREATED_COLUMNS = [
      "orders",
      "deleted_orders",
      "gross",
      "discount",
      "net",
      "shipping_fee",
      "cod",
      ...Object.keys(STATUS_GROUPS).flatMap((k) => [`${k}_orders`, `${k}_net`])
    ];
    CLOSED_COLUMNS = [
      "closed_orders",
      "closed_gross",
      "closed_discount",
      "closed_net",
      "closed_shipping_fee",
      "closed_quantity",
      "received_orders",
      "received_net"
    ];
    STAT_COLUMNS = [...CREATED_COLUMNS, ...CLOSED_COLUMNS, "assigned_orders", "assigned_closed_orders"];
    PRODUCT_COLUMNS = [
      "orders",
      "quantity",
      "total",
      "closed_quantity",
      "closed_total",
      "delivered_quantity",
      "delivered_total",
      "returned_quantity"
    ];
    SELLER_PRODUCT_COLUMNS = [...PRODUCT_COLUMNS, "sale_quantity", "sale_total"];
    SALE_ITEM = "i.is_bonus=0 AND i.quantity>0";
    sellerProductSql = `SELECT ${dayExpr(revenueDate("o."))} AS day, COALESCE(o.seller_id,'') AS seller_id, COALESCE(i.product_id,'') AS product_id,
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
    sellerProductExisting = `SELECT id, ${SELLER_PRODUCT_COLUMNS.join(",")} FROM stats_daily_seller_product WHERE pos_id=? AND day>=? AND day<=?`;
    createdSelect = `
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
    closedSelect = `
  COUNT(*) AS closed_orders,
  COALESCE(SUM(current_total),0) AS closed_gross,
  COALESCE(SUM(${DISCOUNT}),0) AS closed_discount,
  COALESCE(SUM(${NET}),0) AS closed_net,
  COALESCE(SUM(shipping_fee),0) AS closed_shipping_fee,
  SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN 1 ELSE 0 END) AS received_orders,
  COALESCE(SUM(CASE WHEN status_code IN (${inList(STATUS_GROUPS.delivered)}) THEN ${NET} ELSE 0 END),0) AS received_net
`;
    SEGMENT_EPOCH = 4;
    SEGMENT_READY_VALUE = String(SEGMENT_EPOCH);
  }
});

// ../../../../../by/lib/shared/periods.ts
var init_periods = __esm({
  "../../../../../by/lib/shared/periods.ts"() {
    init_report_time();
  }
});

// ../../../../../by/lib/reports/khach-ky.ts
var init_khach_ky = __esm({
  "../../../../../by/lib/reports/khach-ky.ts"() {
    init_stats();
    init_report_time();
    init_periods();
    init_team();
  }
});

// ../../../../../by/lib/reports/san-pham-ngay.ts
var init_san_pham_ngay = __esm({
  "../../../../../by/lib/reports/san-pham-ngay.ts"() {
    init_stats();
    init_report_time();
  }
});

// ../../../../../by/lib/reports/van-don.ts
var historyHas;
var init_van_don = __esm({
  "../../../../../by/lib/reports/van-don.ts"() {
    init_shipping_lines();
    historyHas = (a, codes) => `EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(${a}.status_history_json) AND json_type(${a}.status_history_json)='array' THEN ${a}.status_history_json ELSE '[]' END) h WHERE h.type='object' AND json_extract(h.value,'$.status') IN (${codes}))`;
  }
});

// ../../../../../by/lib/reports/mkt-slim.ts
var SLIM_ORDERS, SLIM_ITEMS, SLIM_ORDER_COLUMNS, SLIM_ITEM_COLUMNS, DDL2, WAS_PACKED, WAS_SENT, SLIM_ORDER_INSERT, SLIM_ITEM_INSERT;
var init_mkt_slim = __esm({
  "../../../../../by/lib/reports/mkt-slim.ts"() {
    init_van_don();
    SLIM_ORDERS = "mkt_orders_slim";
    SLIM_ITEMS = "mkt_order_items_slim";
    SLIM_ORDER_COLUMNS = [
      "id",
      "pos_id",
      "source_order_id",
      "created_at",
      "first_confirmed_at",
      "first_closed_at",
      "status_code",
      "marketer_id",
      "seller_id",
      "care_id",
      "first_confirmed_by",
      "phone",
      "current_total",
      "total_discount",
      "net_total",
      "order_source",
      "tags_json",
      "note"
    ];
    SLIM_ITEM_COLUMNS = ["id", "order_id", "product_id", "variation_id", "name", "quantity", "line_total", "is_bonus"];
    DDL2 = [
      `CREATE TABLE IF NOT EXISTS ${SLIM_ORDERS} (id TEXT PRIMARY KEY NOT NULL, pos_id TEXT NOT NULL, source_order_id TEXT, created_at TEXT, first_confirmed_at TEXT, first_closed_at TEXT,
    status_code INTEGER, marketer_id TEXT, seller_id TEXT, care_id TEXT, first_confirmed_by TEXT, phone TEXT, current_total INTEGER, total_discount INTEGER, net_total INTEGER,
    order_source TEXT, tags_json TEXT, note TEXT, was_packed INTEGER NOT NULL DEFAULT 0, was_sent INTEGER NOT NULL DEFAULT 0)`,
      `CREATE INDEX IF NOT EXISTS idx_${SLIM_ORDERS}_pos_created ON ${SLIM_ORDERS} (pos_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_${SLIM_ORDERS}_pos_confirmed ON ${SLIM_ORDERS} (pos_id, first_confirmed_at)`,
      `CREATE TABLE IF NOT EXISTS ${SLIM_ITEMS} (id TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL, product_id TEXT, variation_id TEXT, name TEXT,
    quantity INTEGER, line_total INTEGER, is_bonus INTEGER)`,
      `CREATE INDEX IF NOT EXISTS idx_${SLIM_ITEMS}_order ON ${SLIM_ITEMS} (order_id)`
    ];
    WAS_PACKED = historyHas("o", "8");
    WAS_SENT = historyHas("o", "2,3,16,4,15,5");
    SLIM_ORDER_INSERT = `INSERT OR REPLACE INTO ${SLIM_ORDERS} (${SLIM_ORDER_COLUMNS.join(",")},was_packed,was_sent) SELECT ${SLIM_ORDER_COLUMNS.map((c) => `o.${c}`).join(",")},${WAS_PACKED},${WAS_SENT}`;
    SLIM_ITEM_INSERT = `INSERT OR REPLACE INTO ${SLIM_ITEMS} (${SLIM_ITEM_COLUMNS.join(",")}) SELECT ${SLIM_ITEM_COLUMNS.map((c) => `i.${c}`).join(",")}`;
  }
});

// cf.mjs
var env;
var init_cf = __esm({
  "cf.mjs"() {
    env = globalThis.__THP_ENV__ ?? (globalThis.__THP_ENV__ = {});
  }
});

// headers.mjs
var init_headers = __esm({
  "headers.mjs"() {
  }
});

// ../../../../../by/lib/shared/report-model.ts
var POS, POS_THU_TU, posTheoThuTu, POS_CHON;
var init_report_model = __esm({
  "../../../../../by/lib/shared/report-model.ts"() {
    POS = [
      { id: "sieu-vo-gao", name: "MGT - GENTADOX" },
      { id: "mgt-apex", name: "MGT - APEX" },
      { id: "thuy-san", name: "MGT - THUỶ SẢN" },
      { id: "bio-nano", name: "MGT - DOXY TYLO" },
      { id: "megaroot", name: "MGT - MEGAROOT" },
      { id: "oxytetra", name: "MGT - MYCOS SUIS" },
      // Thêm 01/12/2026 (anh Vũ "đưa vào"). Tên đúng như trên Pancake. 02/12/2026 bỏ MGT: là cửa hàng tổng trên Pancake, đưa vào sẽ cộng trùng doanh thu.
      { id: "ho-hap-combo-2", name: "MGT - HÔ HẤP & COMBO 2" }
    ];
    POS_THU_TU = ["sieu-vo-gao", "oxytetra", "ho-hap-combo-2", "bio-nano", "thuy-san", "megaroot", "mgt-apex"];
    posTheoThuTu = (list) => {
      const rank = (id) => {
        const i2 = POS_THU_TU.indexOf(id);
        return i2 < 0 ? POS_THU_TU.length : i2;
      };
      return [...list].sort((a, b) => rank(a.id) - rank(b.id));
    };
    POS_CHON = posTheoThuTu(POS);
  }
});

// ../../../../../by/lib/auth/access.ts
var VIEW_LABELS, ALL_VIEWS, KPI_VIEWS, OWNER_VIEWS, VIEW_GATES;
var init_access = __esm({
  "../../../../../by/lib/auth/access.ts"() {
    init_report_model();
    VIEW_LABELS = {
      "ai-ask": "Hỏi AI",
      mentor: "Team của tôi",
      "giao-viec": "Giao việc",
      "giao-viec-chat": "Chat",
      "giao-viec-hop": "Họp",
      "giao-viec-zalo": "Danh bạ Zalo",
      "giao-viec-kpi": "KPI team",
      "giao-viec-bao-cao": "Cài đặt báo cáo",
      tasks: "Việc của tôi",
      returns: "Lý do hoàn",
      center: "Điều hành",
      overview: "Tổng quan POS",
      shift: "Trong ngày · chốt nóng",
      "cskh-overview": "Tổng quan CSKH",
      "sale-overview": "Tổng quan Sale",
      calls: "Cuộc gọi CSKH",
      care: "Khách theo nhân viên",
      repurchase: "Mua lại & Upsell",
      dormant: "Khách lâu chưa mua",
      origin: "Tự ups & từ MKT",
      marketing: "Tổng quan MKT",
      compare: "So sánh nhân viên",
      batches: "Data được cấp",
      pipeline: "Vận hành đơn",
      "van-don": "Vận đơn",
      customers: "Hồ sơ khách hàng",
      monthly: "Báo cáo cuối tháng",
      custom: "Báo cáo tùy chỉnh",
      "raw-orders": "Đơn nguồn Pancake POS",
      recruit: "Tuyển dụng",
      "cskh-analytics": "Phân tích CSKH",
      "sale-analytics": "Phân tích Sale",
      "sale-quality": "Chất lượng khách Sale",
      "mkt-roas": "Chi phí & ROAS",
      "customer360": "Khách hàng 360",
      products: "Sản phẩm",
      "sale-teams": "Sale theo team",
      "cskh-teams": "CSKH theo team",
      uncounted: "Doanh thu ngoài hậu tố",
      voucher: "Voucher giấy"
    };
    ALL_VIEWS = Object.keys(VIEW_LABELS);
    KPI_VIEWS = ["cskh-kpi", "sale-kpi"];
    OWNER_VIEWS = ["ai-ask", "config", "audit", "thoi-quen-xem", "dispatch", "growth", "ho-so", "luong", ...KPI_VIEWS];
    VIEW_GATES = [
      ["/api/reports/advisor", ["overview", "sale-overview", "cskh-overview", "marketing", "van-don"]],
      ["/api/reports/trend-cards", ["overview", "sale-overview", "cskh-overview", "marketing", "van-don"]],
      ["/api/reports/calls", ["calls", "cskh-overview"]],
      ["/api/reports/origin", ["origin", "calls", "care"]],
      ["/api/reports/product-groups", ["sale-overview", "cskh-overview", "overview"]],
      ["/api/reports/staff-compare", ["sale-overview", "cskh-overview"]],
      ["/api/reports/sale-nguon", ["sale-overview"]],
      ["/api/reports/staff-detail", ["overview", "center", "compare", "cskh-overview", "sale-overview"]],
      ["/api/reports/cskh-origin", ["cskh-overview"]],
      ["/api/reports/care", ["care"]],
      ["/api/reports/repurchase", ["repurchase"]],
      ["/api/reports/marketing", ["marketing"]],
      ["/api/marketing-teams", ["marketing"]],
      ["/api/reports/pipeline", ["pipeline"]],
      ["/api/reports/van-don", ["van-don"]],
      ["/api/reports/shipping-lines", ["pipeline", "marketing"]],
      ["/api/reports/batches", ["batches"]],
      ["/api/reports/customers", ["customers", "dormant", "care", "repurchase"]],
      ["/api/reports/shift", ["shift", "center"]],
      ["/api/reports/live", ["shift", "center"]],
      ["/api/raw", ["raw-orders"]],
      ["/api/data", ["custom"]],
      ["/api/presets", ["custom"]],
      ["/api/reports/sections", ["overview"]],
      ["/api/reports/uncounted", ["uncounted", "overview"]],
      ["/api/reports/trends", ["overview"]],
      ["/api/reports/overview", ["overview", "center", "monthly", "compare", "custom", "batches", "cskh-overview", "sale-overview", ...KPI_VIEWS]],
      ["/api/reports/pancake-ref", ["overview", "center", "cskh-overview", "sale-overview"]],
      ["/api/reports/exec", ["center"]],
      ["/api/ai/forecast", ["center"]],
      ["/api/ai/summary", ["center"]],
      ["/api/reports/cskh-analytics", ["cskh-analytics"]],
      ["/api/reports/sale-analytics", ["sale-analytics"]],
      ["/api/reports/sale-quality", ["sale-quality"]],
      ["/api/reports/sale-ladder", ["sale-quality"]],
      ["/api/marketing/roas", ["mkt-roas"]],
      // Số chính Marketing (chi phí, doanh thu, ROAS từng marketer) đầu trang Tổng quan: cùng quyền với Chi phí & ROAS.
      ["/api/marketing/analytics", ["mkt-roas"]],
      ["/api/marketing/trend", ["marketing"]],
      // Danh sách đơn kèm SĐT khách sau ô "x đơn", chi tiết từng marketer, bảng chéo team Sale × MKT (plan sửa web 1.2, 17/11/2026:
      // trước đây chỉ kiểm đăng nhập). Danh sách đơn còn mở từ ô số Marketing ở Chi phí & ROAS nên nhận cả quyền đó.
      ["/api/marketing/orders", ["marketing", "mkt-roas"]],
      ["/api/marketing/marketer-detail", ["marketing"]],
      ["/api/marketing/cross", ["marketing"]],
      // Đối chiếu SĐT / Đơn / DT trên sheet CPQC Daily với đơn Pancake (12/10/2026): cùng quyền.
      ["/api/marketing/sheet-check", ["mkt-roas"]],
      ["/api/reports/customer360", ["customer360"]],
      ["/api/reports/products", ["products"]],
      ["/api/reports/delivered-products", ["products"]],
      ["/api/marketing/costs", ["mkt-roas"]],
      ["/api/marketing/sheet", ["mkt-roas"]],
      // Danh sách team (ô chọn team trên thanh lọc, 10/10/2026): ai xem được trang có lọc theo team (Tổng quan Sale / CSKH / POS, Vận đơn).
      ["/api/teams", ["sale-teams", "cskh-teams", "van-don", ...KPI_VIEWS]],
      // Phần Nhân sự trong app (qua web nhân sự): chỉ chủ hệ thống và giám đốc.
      ["/api/sat/hr", ["people"]],
      // M2 (17/12/2026): các đường báo cáo riêng của app iPhone phải qua đúng quyền xem trang như web.
      ["/api/app/van-don-s3", ["van-don"]],
      ["/api/app/cskh-s2", ["calls", "cskh-overview", "care"]],
      // Voucher giấy tặng quà (24/12/2026): trang riêng, ai được tick mới mở được mọi đường.
      ["/api/voucher", ["voucher"]]
    ];
  }
});

// ../../../../../by/lib/auth/mfa.ts
var enc;
var init_mfa = __esm({
  "../../../../../by/lib/auth/mfa.ts"() {
    init_cf();
    enc = new TextEncoder();
  }
});

// ../../../../../by/lib/auth/auth-schema.ts
var init_auth_schema = __esm({
  "../../../../../by/lib/auth/auth-schema.ts"() {
    init_cf();
  }
});

// ../../../../../by/lib/teams/web-teams.ts
var init_web_teams = __esm({
  "../../../../../by/lib/teams/web-teams.ts"() {
  }
});

// ../../../../../by/lib/auth/auth.ts
var encoder;
var init_auth = __esm({
  "../../../../../by/lib/auth/auth.ts"() {
    init_cf();
    init_headers();
    init_access();
    init_mfa();
    init_auth_schema();
    init_web_teams();
    init_access();
    encoder = new TextEncoder();
  }
});

// ../../../../../by/lib/ops/cost-allocation.ts
var init_cost_allocation = __esm({
  "../../../../../by/lib/ops/cost-allocation.ts"() {
    init_report_model();
    init_report_time();
  }
});

// ../../../../../by/lib/ops/ad-costs.ts
var init_ad_costs = __esm({
  "../../../../../by/lib/ops/ad-costs.ts"() {
    init_cf();
    init_cost_allocation();
    init_stats();
    init_report_time();
    init_team();
    init_mkt_closed();
  }
});

// ../../../../../by/lib/demo/world.ts
function hash(s) {
  let h = 2166136261;
  for (let i2 = 0; i2 < s.length; i2++) {
    h ^= s.charCodeAt(i2);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = hash(seed);
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function lru(max) {
  const map = /* @__PURE__ */ new Map();
  return {
    get(k) {
      const v = map.get(k);
      if (v !== void 0) {
        map.delete(k);
        map.set(k, v);
      }
      return v;
    },
    set(k, v) {
      if (map.size >= max) map.delete(map.keys().next().value);
      map.set(k, v);
    }
  };
}
var VN_MS, between, hex, uuidOf, SHOPS, PEOPLE, UNITS, slug, TITLES, STAFF, POS_VOLUME, POS_ORDER, leadCache, dayCache;
var init_world = __esm({
  "../../../../../by/lib/demo/world.ts"() {
    init_report_model();
    VN_MS = 7 * 36e5;
    between = (r, lo, hi) => lo + r() * (hi - lo);
    hex = (seed, n) => {
      let out = "";
      for (let i2 = 0; out.length < n; i2++) out += hash(`${seed}#${i2}`).toString(16).padStart(8, "0");
      return out.slice(0, n);
    };
    uuidOf = (seed) => {
      const h = hex(seed, 32);
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    };
    SHOPS = POS.map((p, i2) => ({ posId: p.id, shopId: String(1001 + i2), name: p.name }));
    PEOPLE = [
      // key, phòng, chi nhánh, đơn vị (team), cấp, ngày vào, ngày nghỉ
      ["Đỗ Quang Huy", "boss", "HN", "bgd", "gd", "2025-03-01"],
      ["Phan Thị Mai Anh", "boss", "HN", "kd-hn", "tp", "2025-03-01"],
      ["Lương Văn Toàn", "boss", "TN", "kd-tn", "tp", "2025-06-01"],
      ["Nguyễn Đức Mạnh", "sale", "HN", "sale-hn-1", "leader", "2025-03-10"],
      ["Trần Thị Thu Hằng", "sale", "HN", "sale-hn-1", "nv", "2025-05-02"],
      ["Lê Minh Quân", "sale", "HN", "sale-hn-1", "nv", "2025-08-15"],
      ["Vũ Thị Ngọc Ánh", "sale", "HN", "sale-hn-1", "nv", "2026-01-05"],
      ["Hoàng Văn Kiên", "sale", "HN", "sale-hn-1", "nv", "2026-07-01"],
      ["Bùi Thanh Tùng", "sale", "HN", "sale-hn-2", "leader", "2025-04-01"],
      ["Đinh Thị Phương Thảo", "sale", "HN", "sale-hn-2", "nv", "2025-09-01"],
      ["Ngô Văn Lực", "sale", "HN", "sale-hn-2", "nv", "2025-11-11", "2026-08-20"],
      ["Phạm Thị Kim Oanh", "sale", "HN", "sale-hn-2", "nv", "2026-02-16"],
      ["Trịnh Công Sơn", "sale", "HN", "sale-hn-2", "nv", "2026-08-25"],
      ["Mai Văn Hậu", "sale", "TN", "sale-tn", "leader", "2025-06-01"],
      ["Dương Thị Hồng Nhung", "sale", "TN", "sale-tn", "nv", "2025-07-20"],
      ["Tạ Văn Bình", "sale", "TN", "sale-tn", "nv", "2025-12-01"],
      ["Hà Thị Lan Chi", "sale", "TN", "sale-tn", "nv", "2026-03-09"],
      ["Kiều Văn Phúc", "sale", "TN", "sale-tn", "nv", "2026-06-15"],
      ["Nguyễn Thị Bích Ngọc", "cskh", "HN", "cskh-hn-1", "leader", "2025-03-15"],
      ["Lê Thị Hồng Vân", "cskh", "HN", "cskh-hn-1", "nv", "2025-07-01"],
      ["Trần Văn Đạt", "cskh", "HN", "cskh-hn-1", "nv", "2026-01-12"],
      ["Phùng Thị Yến", "cskh", "HN", "cskh-hn-1", "nv", "2026-05-04"],
      ["Cao Thị Thanh Tâm", "cskh", "HN", "cskh-hn-2", "leader", "2025-05-01"],
      ["Đặng Văn Khải", "cskh", "HN", "cskh-hn-2", "nv", "2025-10-01"],
      ["Lại Thị Minh Thư", "cskh", "HN", "cskh-hn-2", "nv", "2026-02-02"],
      ["Võ Thị Diệu Linh", "cskh", "HN", "cskh-hn-2", "nv", "2026-06-01"],
      ["Chu Thị Hoài Thu", "cskh", "TN", "cskh-tn", "leader", "2025-06-10"],
      ["Âu Văn Trọng", "cskh", "TN", "cskh-tn", "nv", "2025-11-03"],
      ["Lò Thị Mỹ Duyên", "cskh", "TN", "cskh-tn", "nv", "2026-04-01"],
      ["Hứa Thị Kim Liên", "cskh", "TN", "cskh-tn", "nv", "2026-07-15"],
      ["Tô Minh Khoa", "mkt", "HN", "mkt", "leader", "2025-03-01"],
      ["Quách Thị Ngân", "mkt", "HN", "mkt", "nv", "2025-06-01"],
      ["Lâm Văn Thắng", "mkt", "HN", "mkt", "nv", "2025-10-15"],
      ["Từ Thị Hải Yến", "mkt", "HN", "mkt", "nv", "2026-03-01"],
      ["Khúc Văn Long", "mkt", "TN", "mkt", "nv", "2026-05-15"],
      // Vận đơn (08/10/2026): gọi khách xác nhận đơn Sale / CSKH đã chốt, rồi giao đi.
      ["Nghiêm Thị Thu Trang", "vd", "HN", "vd-hn", "leader", "2025-03-01"],
      ["Phí Văn Hưng", "vd", "HN", "vd-hn", "nv", "2025-08-01"],
      ["Mạc Thị Lệ Quyên", "vd", "HN", "vd-hn", "nv", "2026-01-10"],
      ["Ông Văn Tiến", "vd", "HN", "vd-hn", "nv", "2026-06-20"],
      ["Giáp Thị Hồng Hạnh", "vd", "TN", "vd-tn", "leader", "2025-06-01"],
      ["Lưu Văn Sáng", "vd", "TN", "vd-tn", "nv", "2026-03-02"]
    ];
    UNITS = {
      "bgd": { name: "Ban Giám đốc", parent: null, kind: "phong", office: "HN" },
      "kd-hn": { name: "Phòng Kinh doanh Hà Nội", parent: null, kind: "phong", office: "HN" },
      "kd-tn": { name: "Phòng Kinh doanh Thái Nguyên", parent: null, kind: "phong", office: "TN" },
      "sale-hn-1": { name: "Sale HN · Team Đại Bàng", parent: "kd-hn", kind: "team", office: "HN" },
      "sale-hn-2": { name: "Sale HN · Team Sói Xám", parent: "kd-hn", kind: "team", office: "HN" },
      "cskh-hn-1": { name: "CSKH HN · Team Hướng Dương", parent: "kd-hn", kind: "team", office: "HN" },
      "cskh-hn-2": { name: "CSKH HN · Team Bồ Công Anh", parent: "kd-hn", kind: "team", office: "HN" },
      "sale-tn": { name: "Sale TN · Team Thái Nguyên", parent: "kd-tn", kind: "team", office: "TN" },
      "cskh-tn": { name: "CSKH TN · Team Chè Xanh", parent: "kd-tn", kind: "team", office: "TN" },
      "mkt": { name: "Phòng Marketing", parent: null, kind: "phong", office: "HN" },
      "vd": { name: "Phòng Vận đơn và Kho", parent: null, kind: "phong", office: "HN" },
      "vd-hn": { name: "Vận đơn HN · Team Xác nhận Hà Nội", parent: "vd", kind: "team", office: "HN" },
      "vd-tn": { name: "Vận đơn TN · Team Xác nhận Thái Nguyên", parent: "vd", kind: "team", office: "TN" }
    };
    slug = (name) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().split(" ").filter(Boolean);
    TITLES = {
      sale: { nv: "Nhân viên Sale", leader: "Leader Sale", tp: "Trưởng phòng", gd: "Giám đốc" },
      cskh: { nv: "Nhân viên CSKH", leader: "Leader CSKH", tp: "Trưởng phòng", gd: "Giám đốc" },
      mkt: { nv: "Marketer", leader: "Trưởng nhóm Marketing", tp: "Trưởng phòng", gd: "Giám đốc" },
      vd: { nv: "Nhân viên Vận đơn", leader: "Leader Vận đơn", tp: "Trưởng phòng", gd: "Giám đốc" },
      boss: { nv: "Nhân viên", leader: "Leader", tp: "Trưởng phòng Kinh doanh", gd: "Giám đốc" }
    };
    STAFF = PEOPLE.map(([name, dept, branch, unit, level, joined, left]) => {
      const parts = slug(name);
      const key = `${parts.at(-1)}.${parts.slice(0, -1).map((p) => p[0]).join("")}`;
      const r = rng(`staff:${name}`);
      return {
        key,
        id: uuidOf(`user:${name}`),
        name,
        email: `${key}@demo.megatech.vn`,
        phone: `09${String(Math.floor(r() * 1e8)).padStart(8, "0")}`,
        dept,
        branch,
        unit,
        level,
        title: TITLES[dept][level],
        skill: level === "leader" ? between(r, 0.42, 0.52) : between(r, 0.26, 0.48),
        joined: joined ?? "2025-03-01",
        left: left ?? null,
        group: UNITS[unit].name.split(" · ")[1] ?? UNITS[unit].name
      };
    });
    POS_VOLUME = { "sieu-vo-gao": 30, "mgt-apex": 22, "thuy-san": 40, "bio-nano": 28, "megaroot": 18, "oxytetra": 20, "ho-hap-combo-2": 14 };
    POS_ORDER = Object.keys(POS_VOLUME);
    leadCache = lru(500);
    dayCache = lru(300);
  }
});

// ../../../../../by/lib/demo/fake-pancake.ts
var init_fake_pancake = __esm({
  "../../../../../by/lib/demo/fake-pancake.ts"() {
    init_world();
  }
});

// ../../../../../by/lib/teams/marketing-teams.ts
var init_marketing_teams = __esm({
  "../../../../../by/lib/teams/marketing-teams.ts"() {
    init_web_teams();
  }
});

// ../../../../../by/lib/luong/phien-ban.ts
var init_phien_ban = __esm({
  "../../../../../by/lib/luong/phien-ban.ts"() {
  }
});

// ../../../../../by/lib/luong/hoa-hong-rules.ts
var TEN_DU_AN, MA_CO_CHE, BO_PHAN_CO_CHE, DU_AN_CO_CHE, TEN_BO_PHAN, TEN_CO_CHE;
var init_hoa_hong_rules = __esm({
  "../../../../../by/lib/luong/hoa-hong-rules.ts"() {
    TEN_DU_AN = { mycos: "Mycos", ga: "Gà", lon: "Lợn", "thuy-san": "Thủy sản" };
    MA_CO_CHE = ["sale-mycos", "cskh-mycos", "sale-ga", "cskh-ga", "sale-lon", "cskh-lon", "sale-thuy-san", "cskh-thuy-san"];
    BO_PHAN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, m.startsWith("sale-") ? "sale" : "cskh"]));
    DU_AN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, m.replace(/^(sale|cskh)-/, "")]));
    TEN_BO_PHAN = { sale: "Sale", cskh: "CSKH" };
    TEN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, `${TEN_BO_PHAN[BO_PHAN_CO_CHE[m]]} ${TEN_DU_AN[DU_AN_CO_CHE[m]]}`]));
  }
});

// ../../../../../by/lib/luong/cai-dat.ts
var init_cai_dat = __esm({
  "../../../../../by/lib/luong/cai-dat.ts"() {
    init_report_model();
    init_phien_ban();
    init_hoa_hong_rules();
  }
});

// ../../../../../by/lib/demo/luong-ao.ts
var TR, TEAM_CSKH_AO, coChe, LUONG_AO, LUONG_AO_BAN_CU;
var init_luong_ao = __esm({
  "../../../../../by/lib/demo/luong-ao.ts"() {
    init_hoa_hong_rules();
    TR = 1e6;
    TEAM_CSKH_AO = { id: "wt_0000a0a0-0000-4000-a000-00000000c5a1", name: "CSKH Gà (ảo)", dept: "cskh", office: null, unit: "cskh-hn-1" };
    coChe = (id, kpi, thuViec, bac) => ({ id, ten: TEN_CO_CHE[id], boPhan: BO_PHAN_CO_CHE[id], kpi, thuViec, phanTramThuViec: 1, bac });
    LUONG_AO = {
      coChe: [
        coChe("sale-mycos", 200 * TR, [40 * TR, 80 * TR], [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 200 * TR, den: null, phanTram: 2.5, thuong: 2 * TR }]),
        coChe("cskh-mycos", 100 * TR, [20 * TR, 40 * TR], [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }]),
        coChe("sale-ga", 200 * TR, [40 * TR, 80 * TR], [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 150 * TR, den: null, phanTram: 2, thuong: 1 * TR }]),
        coChe("cskh-ga", 100 * TR, [20 * TR, 40 * TR], [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }]),
        coChe("sale-lon", 150 * TR, [30 * TR, 60 * TR], [{ tu: 60 * TR, den: 100 * TR, phanTram: 1.5, thuong: 0 }, { tu: 100 * TR, den: 150 * TR, phanTram: 2, thuong: 5e5 }, { tu: 150 * TR, den: null, phanTram: 2.5, thuong: 1 * TR }]),
        coChe("cskh-lon", 80 * TR, [20 * TR, 30 * TR], [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: 5e5 }]),
        coChe("sale-thuy-san", 150 * TR, [30 * TR, 60 * TR], [{ tu: 60 * TR, den: 120 * TR, phanTram: 1.5, thuong: 0 }, { tu: 120 * TR, den: null, phanTram: 2, thuong: 1 * TR }]),
        coChe("cskh-thuy-san", 80 * TR, [20 * TR, 30 * TR], [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 2.5, thuong: 5e5 }])
      ],
      // Chia ẢO: hai POS để trống (megaroot, ho-hap-combo-2) nên người bán chủ yếu ở đó vào nhóm "Chưa xếp dự án".
      posDuAn: { mycos: ["oxytetra", "mgt-apex"], ga: ["bio-nano"], lon: ["sieu-vo-gao"], "thuy-san": ["thuy-san"] }
    };
    LUONG_AO_BAN_CU = {
      coChe: [
        {
          id: "cskh-ga-mycos",
          ten: "CSKH Gà và Mycos",
          boPhan: "cskh",
          kpi: 100 * TR,
          thuViec: [20 * TR, 40 * TR],
          phanTramThuViec: 1,
          bac: [{ tu: 50 * TR, den: 100 * TR, phanTram: 2, thuong: 0 }, { tu: 100 * TR, den: null, phanTram: 3, thuong: 1 * TR }]
        },
        {
          id: "cskh-tn",
          ten: "CSKH Thái Nguyên",
          boPhan: "cskh",
          kpi: 80 * TR,
          thuViec: [20 * TR, 30 * TR],
          phanTramThuViec: 1,
          bac: [{ tu: 40 * TR, den: 80 * TR, phanTram: 2, thuong: 0 }, { tu: 80 * TR, den: null, tuLoaiTru: true, phanTram: 3, thuong: 5e5 }]
        },
        {
          id: "sale-tn",
          ten: "Sale Thái Nguyên",
          boPhan: "sale",
          kpi: 150 * TR,
          thuViec: [30 * TR, 60 * TR],
          phanTramThuViec: 1,
          bac: [{ tu: 60 * TR, den: 100 * TR, phanTram: 1.5, thuong: 0 }]
        },
        {
          id: "sale",
          ten: "Sale",
          boPhan: "sale",
          kpi: 200 * TR,
          thuViec: [40 * TR, 80 * TR],
          phanTramThuViec: 1,
          bac: [{ tu: 80 * TR, den: 150 * TR, phanTram: 1.5, thuong: 0 }, { tu: 200 * TR, den: null, phanTram: 2.5, thuong: 2 * TR }]
        }
      ],
      posNhomGaMycos: ["thuy-san", "oxytetra"],
      teamNhomGaMycos: [TEAM_CSKH_AO.id]
    };
  }
});

// ../../../../../by/lib/demo/hr-app.ts
var init_hr_app = __esm({
  "../../../../../by/lib/demo/hr-app.ts"() {
  }
});

// ../../../../../by/lib/demo/mode.ts
var isDemo, staffNamed, SALE_VIEWS, CSKH_VIEWS, DEMO_ACCOUNTS;
var init_mode = __esm({
  "../../../../../by/lib/demo/mode.ts"() {
    init_khach_ky();
    init_san_pham_ngay();
    init_mkt_slim();
    init_cf();
    init_auth();
    init_access();
    init_ad_costs();
    init_report_model();
    init_stats();
    init_report_time();
    init_team();
    init_pancake();
    init_fake_pancake();
    init_world();
    init_marketing_teams();
    init_cai_dat();
    init_luong_ao();
    init_web_teams();
    init_hr_app();
    isDemo = () => env.DEMO_MODE === "1";
    staffNamed = (unit, level) => STAFF.find((s) => s.unit === unit && s.level === level);
    SALE_VIEWS = ["center", "overview", "shift", "sale-overview", "compare", "batches", "sale-analytics", "sale-quality", "sale-teams", "products", "monthly"];
    CSKH_VIEWS = ["center", "cskh-overview", "calls", "care", "repurchase", "dormant", "origin", "cskh-analytics", "cskh-teams", "customers", "customer360"];
    DEMO_ACCOUNTS = [
      { email: "chu@demo.megatech.vn", name: "Chủ hệ thống (demo)", role: "owner", title: "Chủ hệ thống", team: "all", views: null, note: "Xem và cấu hình mọi thứ" },
      { email: "giamdoc@demo.megatech.vn", name: STAFF.find((s) => s.level === "gd").name, role: "director", title: "Giám đốc", team: "all", views: ALL_VIEWS, note: "Xem mọi trang số liệu, trừ KPI" },
      { email: "truongphong@demo.megatech.vn", name: staffNamed("kd-hn", "tp").name, role: "lead", title: "Trưởng phòng Kinh doanh HN", team: "all", views: [.../* @__PURE__ */ new Set([...SALE_VIEWS, ...CSKH_VIEWS])], note: "Sale + CSKH" },
      { email: "leader.sale@demo.megatech.vn", name: staffNamed("sale-hn-1", "leader").name, role: "lead", title: "Leader Sale", team: "sale", views: SALE_VIEWS, note: "Chỉ khối Sale" },
      { email: "leader.cskh@demo.megatech.vn", name: staffNamed("cskh-hn-1", "leader").name, role: "lead", title: "Leader CSKH", team: "cskh", views: CSKH_VIEWS, note: "Chỉ khối CSKH" },
      { email: "nhanvien@demo.megatech.vn", name: STAFF.find((s) => s.unit === "sale-hn-1" && s.level === "nv").name, role: "staff", title: "Nhân viên Sale", team: "sale", views: ["shift", "sale-overview", "compare"], note: "Vài trang Sale" },
      { email: "mentor@demo.megatech.vn", name: "Mentor (demo)", role: "mentor", title: "Mentor", team: "all", views: ["mentor"], note: "Chỉ bản thân và team được kèm" }
    ];
  }
});

// vao.ts
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// ../../../../../by/lib/reports/du-toi.ts
init_mode();

// ../../../../../by/lib/shared/heavy-query.ts
init_report_time();
import { AsyncLocalStorage } from "node:async_hooks";
var KEY = Symbol.for("thp.heavyQuery");
var g = globalThis;
var store = g[KEY] ??= new AsyncLocalStorage();
var lightQuery = (fn) => store.run(void 0, fn);

// ../../../../../by/lib/reports/customer-stats.ts
init_stats();

// ../../../../../by/lib/pancake/customers-sync.ts
init_pancake();
init_report_time();
init_team();
var OVERLAP_MS = 30 * 6e4;
var WALK_STOP_SEC = Math.floor(Date.UTC(2023, 0, 1) / 1e3);
var HOLDER_WATCH_DAYS = 90;
var HOLDER_WATCH_MIN_PAGES = 12;
function holdersToWatch(posId, staffIds, state2, now2 = /* @__PURE__ */ new Date()) {
  if (!notesByStaffOpen(now2) || notesDayClosing(now2) || notesByStaffPaused(state2, now2)) return [];
  const h = state2.holders[posId];
  if (!h || !(now2.getTime() - Date.parse(h.at) < 26 * 36e5)) return [];
  return h.ids.filter((u) => !staffIds.includes(u) && (state2.pages[`${posId}:${u}`] ?? 0) > HOLDER_WATCH_MIN_PAGES);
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
var NOTES_DAY_CLOSE_OFF_KEY = "notes_day_close_off";
async function notesDayCloseOff(db2) {
  const row = await db2.prepare("SELECT value FROM app_settings WHERE key=?").bind(NOTES_DAY_CLOSE_OFF_KEY).first();
  return row?.value?.trim() === "1";
}
var notesDayClosing = (now2 = /* @__PURE__ */ new Date()) => vnMinute(now2) >= NOTES_BY_STAFF_CLOSE_MIN && vnMinute(now2) < NOTES_DAY_CLOSE_END_MIN;
var notesDayCloseStart = (now2 = /* @__PURE__ */ new Date()) => new Date(Math.floor((now2.getTime() + 7 * 36e5) / 864e5) * 864e5 - 7 * 36e5 + NOTES_BY_STAFF_CLOSE_MIN * 6e4).toISOString();
var notesClosedAt = (posId, state2, now2 = /* @__PURE__ */ new Date()) => {
  const at = state2.closed?.[posId];
  return at && at >= notesDayCloseStart(now2) ? at : null;
};
var NOTES_CLOSE_RETRY_MS = 15 * 6e4;
var NOTES_DAY_RETRY_MS = 10 * 6e4;
var NOTES_WRITE_REST_MS = 14 * 6e4;
var NOTES_TRIP_REST_MS = 4 * 6e4;
var notesCloseLeft = (posId, people, state2, now2 = /* @__PURE__ */ new Date()) => [...new Set(people)].filter((u) => (state2.from?.[`${posId}:${u}`] ?? "") < notesDayCloseStart(now2));
function notesByStaffOpen(now2 = /* @__PURE__ */ new Date()) {
  return vnMinute(now2) >= NOTES_BY_STAFF_OPEN_MIN && vnMinute(now2) < NOTES_DAY_CLOSE_END_MIN;
}
var notesSlowUntil = (state2) => Math.max(0, ...Object.values(state2.slowUntil).map((x) => Date.parse(x)).filter(Number.isFinite));
var notesByStaffPaused = (state2, now2 = /* @__PURE__ */ new Date()) => notesSlowUntil(state2) > now2.getTime();
var NOTES_HOLDER_RESUME_MS = 4 * 36e5;

// ../../../../../by/lib/reports/du-toi.ts
init_report_time();
init_team();
var khongCo = () => ({ the: null, nguoi: /* @__PURE__ */ new Map(), ngung: /* @__PURE__ */ new Map() });
var PHUT = 6e4;
var CHAM_MS = 60 * PHUT;
var LECH_MS = 5 * PHUT;
var VN = 7 * 60 * PHUT;
var gio = (ms) => new Date(ms + VN).toISOString().slice(11, 16);
var CHU = {
  dangDocDau: (da, tong) => `Số còn thiếu · web mới lấy xong ${da}/${tong} người`,
  chuaAi: (nhieuNgay) => `Web chưa lấy được ghi chú${nhieuNgay ? "" : " hôm nay"}`,
  duToi: (luc) => `Đã đếm tới ${gio(luc)}`,
  xong: (luc) => `Đã đếm xong tới ${gio(luc)}`,
  tru: (n) => n ? `, trừ ${n} người web chưa lấy được` : "",
  tre: " · web đang lấy trễ",
  layNot: " · web đang lấy nốt",
  chuaXongToi: " · tối nay web chưa lấy xong",
  nhanCham: (luc) => `web mới lấy tới ${gio(luc)}`,
  nhanChuaDoc: "web chưa lấy được hôm nay",
  nhanNgung: (luc) => `web ngừng lấy từ ${gio(luc)}`,
  giaiChuaCo: "Hôm nay web chưa lấy xong ghi chú trên khách của nhân viên CSKH nào, nên số hôm nay còn thiếu.",
  giaiDangDocDau: "Mỗi sáng web lấy lại ghi chú trên khách của từng nhân viên CSKH. Lượt đầu chưa xong nên số hôm nay còn thiếu.",
  // Mốc xét mọi nhân viên CSKH của POS, nên người chậm có khi không nằm trong bảng đang xem (Leader, lọc team, xem riêng một người).
  giai: (luc, { chuaDoc = 0, cham = 0, con = 0 } = {}) => [
    `Muốn đếm lại trên Pancake thì so các ghi chú viết trước ${gio(luc)}. Số đang hiện có thể đã gồm vài ghi chú viết sau giờ đó.`,
    chuaDoc && `Web chưa lấy được phần khách của ${chuaDoc} nhân viên CSKH, có thể ngoài team đang xem.`,
    cham && `Web lấy trễ hơn 60 phút phần khách của ${cham} nhân viên CSKH, có thể ngoài team đang xem.`,
    con && `Web còn lấy nốt phần khách của ${con} người.`,
    "Vài ghi chú viết trên khách của người ngoài CSKH, khách chưa giao hoặc khách mới đổi người hôm nay có thể tới đêm mới về."
  ].filter(Boolean).join(" ")
};
function tinhDuToi({ now: now2, staff: staff2, khoa: khoa2 = /* @__PURE__ */ new Map(), state: state2, closeOff, tatCa = false, nhieuNgay = false }) {
  const rong = khongCo();
  const pos2 = [...staff2].filter(([, ids]) => ids.length);
  if (!pos2.length) return rong;
  const at = new Date(now2), dauNgay2 = Math.floor((now2 + VN) / 864e5) * 864e5 - VN, phut = (now2 - dauNgay2) / PHUT;
  const sauGio = Date.parse(notesDayCloseStart(at)), buoiToi = now2 >= sauGio;
  const moc = (posId, u) => {
    const t = Date.parse(state2.from?.[`${posId}:${u}`] ?? "");
    return t >= dauNgay2 && t <= now2 + LECH_MS ? Math.min(t, now2, sauGio) : null;
  };
  const cuNhat = (list) => list.includes(null) ? null : Math.min(...list);
  const theoNguoi = /* @__PURE__ */ new Map();
  for (const [posId, ids] of pos2) for (const u of new Set(ids)) theoNguoi.set(u, [...theoNguoi.get(u) ?? [], moc(posId, u)]);
  const nguoi = /* @__PURE__ */ new Map(), ngung = /* @__PURE__ */ new Map(), mocs = [];
  let cham = 0, chuaDoc = 0;
  for (const [u, list] of theoNguoi) {
    const m = cuNhat(list), tre = m !== null && Math.min(now2, sauGio) - m > CHAM_MS;
    if (m === null) chuaDoc++;
    else mocs.push(m);
    if (tre) cham++;
    nguoi.set(u, { duToi: m === null ? null : new Date(m).toISOString(), cham: tre, duToiNhan: m === null ? phut >= 9 * 60 ? CHU.nhanChuaDoc : null : tre ? CHU.nhanCham(m) : null });
  }
  const nghi = /* @__PURE__ */ new Map();
  for (const [posId, ids] of khoa2) for (const u of ids) {
    const m = theoNguoi.has(u) ? null : moc(posId, u);
    if (m !== null && m < sauGio) nghi.set(u, Math.min(m, nghi.get(u) ?? m));
  }
  for (const [u, m] of nghi) ngung.set(u, { duToi: new Date(m).toISOString(), cham: false, duToiNhan: CHU.nhanNgung(m) });
  const tong = theoNguoi.size, luc = mocs.length ? Math.min(...mocs) : null;
  if (luc === null && phut < 7.5 * 60) return rong;
  const dau = tatCa ? nhieuNgay ? "CSKH hôm nay:" : "CSKH:" : nhieuNgay ? "Hôm nay" : "";
  const ra = (chu2, muc, l = luc, giai = l === null ? CHU.giaiChuaCo : CHU.giai(l, { chuaDoc, cham })) => ({ the: { chu: dau ? `${dau} ${chu2[0].toLowerCase()}${chu2.slice(1)}` : chu2, muc, luc: l === null ? null : new Date(l).toISOString(), giai, nguoi: tong, cham }, nguoi, ngung });
  if (chuaDoc && phut < 9 * 60) return ra(CHU.dangDocDau(tong - chuaDoc, tong), "thuong", null, CHU.giaiDangDocDau);
  if (luc === null) return ra(CHU.chuaAi(nhieuNgay), "chu-y");
  const chu = CHU.duToi(luc) + CHU.tru(chuaDoc);
  if (!buoiToi) return ra(chu + (cham && !chuaDoc ? CHU.tre : ""), chuaDoc || cham ? "chu-y" : "thuong");
  const daChot = pos2.every(([posId]) => notesClosedAt(posId, state2, at));
  if (daChot && !chuaDoc && luc === sauGio) return ra(CHU.xong(luc), "tot");
  if (daChot || closeOff) return ra(chu, chuaDoc ? "chu-y" : "thuong");
  if (phut >= 21.5 * 60) return ra(chu + CHU.chuaXongToi, "chu-y");
  const con = new Set(pos2.filter(([posId]) => !notesClosedAt(posId, state2, at)).flatMap(([posId, ids]) => notesCloseLeft(posId, [...ids, ...state2.holders[posId]?.ids ?? []], state2, at))).size;
  return ra(chu + CHU.layNot, chuaDoc ? "chu-y" : "thuong", luc, CHU.giai(luc, { chuaDoc, cham, con }));
}
async function docDuToi(db2, { posIds, start, end, team, now: now2 }) {
  const rong = khongCo(), today = todayVn(now2), lens = lensTeam();
  if (start > today || end < today || team === "sale" || lens === "sale" || isDemo()) return rong;
  try {
    const toi = now2 >= Date.parse(notesDayCloseStart(new Date(now2))), khoa2 = /* @__PURE__ */ new Map();
    const [state2, staff2, closeOff] = await lightQuery(() => Promise.all([loadNotesByStaff(db2, true), cskhStaffByPos(db2, posIds, khoa2), toi ? notesDayCloseOff(db2) : false]));
    return tinhDuToi({ now: now2, staff: staff2, khoa: khoa2, state: state2, closeOff, tatCa: team === "all" && lens !== "cskh", nhieuNgay: start !== end });
  } catch (error) {
    console.error("mốc giờ của mục Cuộc gọi: không tính được", error);
    return rong;
  }
}

// vao.ts
var i = process.argv.indexOf("--db");
var tep = i > 0 ? process.argv[i + 1] : "";
if (!tep || !existsSync(tep)) {
  console.error("Cách dùng: node xem-moc-that.mjs --db <thp.sqlite>");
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
      throw new Error("Bản xem trước không được ghi");
    }
  });
  return cau([]);
};
var db = { prepare };
globalThis.__THP_ENV__.DB = db;
var now = Date.now();
var VN2 = 7 * 36e5;
var gio2 = (t) => new Date(t + VN2).toISOString().slice(11, 16);
var ngay = new Date(now + VN2).toISOString().slice(0, 10);
var dauNgay = Math.floor((now + VN2) / 864e5) * 864e5 - VN2;
console.log(`Bây giờ ${gio2(now)}`);
var pos = sq.prepare("SELECT id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY id").all().map((r) => r.id);
var state = await loadNotesByStaff(db, true);
var khoa = /* @__PURE__ */ new Map();
var staff = await cskhStaffByPos(db, pos, khoa);
for (const [ten, ids] of [...pos.map((p) => [p, [p]]), ["CẢ CÔNG TY", pos]]) for (const team of ["cskh", "all"]) {
  if (team === "all" && ids.length === 1) continue;
  const t = performance.now(), k = await docDuToi(db, { posIds: ids, start: ngay, end: ngay, team, now }), ms = Math.round((performance.now() - t) * 10) / 10;
  const nhan = [...k.nguoi.values()].filter((n) => n.duToiNhan).length;
  console.log(`
${ten}${team === "all" ? " (bộ lọc Tất cả)" : ""}: ${k.the ? `[${k.the.muc}] "${k.the.chu}" (${k.the.nguoi} nhân viên CSKH, ${k.the.cham} người chậm hơn 60 phút, ${nhan} người có chữ nhỏ dưới tên)` : "không có mốc"}; khoá giữa ngày ${k.ngung.size}; tính ${ms} ms`);
  if (k.the) console.log(`   giải thích: ${k.the.giai}`);
}
console.log("\nNgười có mốc hôm nay trong sổ mà không nằm trong danh sách CSKH lúc này:");
for (const p of pos) {
  const co = new Set(staff.get(p) ?? []), kh = new Set(khoa.get(p) ?? []), giu = new Set(state.holders[p]?.ids ?? []), dem = {};
  for (const [k, v] of Object.entries(state.from ?? {})) {
    const u = k.slice(p.length + 1), t = Date.parse(v);
    if (!k.startsWith(`${p}:`) || !(t >= dauNgay) || co.has(u)) continue;
    const r = sq.prepare("SELECT COALESCE(is_active,1) AS con FROM pos_users WHERE pos_id=? AND user_id=? LIMIT 1").get(p, u);
    const loai = giu.has(u) ? "người giữ khách" : kh.has(u) ? "CSKH đã khoá tài khoản" : !r ? "không còn trong danh sách nhân viên" : r.con ? "còn làm, không phải CSKH, không còn là người giữ khách" : "đã khoá, không phải CSKH";
    (dem[loai] ??= []).push(gio2(t));
  }
  console.log(`  ${p}: ${Object.entries(dem).map(([k, x]) => `${k}: ${x.length} (mốc ${x.sort().join(", ")})`).join("; ") || "không có"}; CSKH chưa có mốc hôm nay: ${[...co].filter((u) => !(Date.parse(state.from?.[`${p}:${u}`] ?? "") >= dauNgay)).length}/${co.size}`);
}
console.log("\nKhách của người giữ nhiều trang mà ban ngày sẽ được hỏi theo danh sách ngắn:");
for (const p of pos) {
  const luc = new Date(dauNgay + 14 * 36e5), ids = holdersToWatch(p, staff.get(p) ?? [], { ...state, rest: {}, holders: Object.fromEntries(Object.entries(state.holders).map(([k, h]) => [k, { ...h, at: luc.toISOString() }])) }, luc);
  const tu = new Date(now - HOLDER_WATCH_DAYS * 864e5).toISOString().slice(0, 19), t = performance.now();
  const n = ids.map((u) => sq.prepare("SELECT COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=? AND last_note_at>=?").get(p, u, tu).n), tong = n.reduce((a, b) => a + b, 0);
  if (ids.length) console.log(`  ${p}: ${ids.length} người, ${tong} khách, khoảng ${Math.ceil(tong / 100)} lượt gọi một vòng, 5 lượt mỗi 5 phút thì ${Math.ceil(tong / 500) * 5} phút một vòng (đếm ${Math.round(performance.now() - t)} ms)`);
}
sq.close();
