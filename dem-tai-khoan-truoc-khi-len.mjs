// CHI DOC. Dem tai khoan theo pham vi moi (Quyen xem Dot 2, 3), chi in so dem, khong ten, khong email. Chay: node dem-tai-khoan-truoc-khi-len.mjs <tep SQLite cua web>

// ../../../tmp/claude-0/mk/q2/dem/dem.ts
import { DatabaseSync } from "node:sqlite";

// lib/shared/report-model.ts
var POS = [
  { id: "sieu-vo-gao", name: "MGT - GENTADOX" },
  { id: "mgt-apex", name: "MGT - APEX" },
  { id: "thuy-san", name: "MGT - THU\u1EF6 S\u1EA2N" },
  { id: "bio-nano", name: "MGT - DOXY TYLO" },
  { id: "megaroot", name: "MGT - MEGAROOT" },
  { id: "oxytetra", name: "MGT - MYCOS SUIS" },
  // Thêm 01/12/2026 (anh Vũ "đưa vào"). Tên đúng như trên Pancake. 02/12/2026 bỏ MGT: là cửa hàng tổng trên Pancake, đưa vào sẽ cộng trùng doanh thu.
  { id: "ho-hap-combo-2", name: "MGT - H\xD4 H\u1EA4P & COMBO 2" }
];
var POS_THU_TU = ["sieu-vo-gao", "oxytetra", "ho-hap-combo-2", "bio-nano", "thuy-san", "megaroot", "mgt-apex"];
var posTheoThuTu = (list) => {
  const rank = (id) => {
    const i = POS_THU_TU.indexOf(id);
    return i < 0 ? POS_THU_TU.length : i;
  };
  return [...list].sort((a, b) => rank(a.id) - rank(b.id));
};
var POS_CHON = posTheoThuTu(POS);

// lib/auth/staff-paths.ts
var CHUNG_GET = ["/api/top", "/api/reports/overview", "/api/reports/staff-compare", "/api/reports/staff-detail", "/api/reports/product-groups"];
var MKT_GET = ["/api/top", "/api/reports/marketing", "/api/reports/marketing/don", "/api/reports/marketing/products", "/api/marketing/marketer-detail", "/api/marketing/orders"];
var NHAN_VIEN_GET = {
  sale: [...CHUNG_GET, "/api/reports/sale-nguon"],
  cskh: [...CHUNG_GET, "/api/reports/calls", "/api/reports/calls/history", "/api/reports/care", "/api/reports/care/ladder", "/api/reports/care/notes", "/api/reports/repurchase", "/api/reports/cskh-origin", "/api/reports/origin", "/api/reports/customers", "/api/reports/cskh-badge"],
  mkt: MKT_GET
};
var LEADER_GET = [
  .../* @__PURE__ */ new Set([...NHAN_VIEN_GET.sale, ...NHAN_VIEN_GET.cskh]),
  "/api/reports/customers/detail",
  "/api/reports/customer-detail",
  "/api/reports/customer360",
  "/api/reports/cskh-analytics",
  "/api/reports/sale-analytics",
  "/api/reports/sale-quality",
  "/api/reports/sale-ladder",
  "/api/reports/batches",
  "/api/reports/shift",
  "/api/reports/returns",
  "/api/reports/trend-cards",
  "/api/reports/loc-options",
  "/api/reports/kpi-extra",
  "/api/raw/orders",
  "/api/raw/orders/detail",
  "/api/search",
  "/api/targets",
  "/api/targets/pos-share",
  "/api/kpi2",
  "/api/teams",
  "/api/employees",
  "/api/staff-settings",
  "/api/staff-status",
  "/api/staff-tenure",
  "/api/voucher",
  "/api/voucher/bo",
  "/api/voucher/kiem",
  "/api/app/khach-chi-tiet",
  "/api/app/khach-goi",
  "/api/app/khach-the",
  "/api/app/khach-tim",
  "/api/app/don-chi-tiet",
  "/api/app/don-the",
  "/api/app/cuoc-goi-nv",
  "/api/app/cskh-s2"
];

// lib/auth/access.ts
var parseRole = (v) => v === "owner" || v === "admin" ? "owner" : v === "director" ? "director" : v === "lead" ? "lead" : v === "mentor" ? "mentor" : "staff";
var VIEW_LABELS = {
  "ai-ask": "H\u1ECFi AI",
  mentor: "Team c\u1EE7a t\xF4i",
  "giao-viec": "Giao vi\u1EC7c",
  "giao-viec-chat": "Chat",
  "giao-viec-hop": "H\u1ECDp",
  "giao-viec-zalo": "Danh b\u1EA1 Zalo",
  "giao-viec-kpi": "KPI team",
  "giao-viec-bao-cao": "C\xE0i \u0111\u1EB7t b\xE1o c\xE1o",
  tasks: "Vi\u1EC7c c\u1EE7a t\xF4i",
  returns: "L\xFD do ho\xE0n",
  center: "\u0110i\u1EC1u h\xE0nh",
  overview: "T\u1ED5ng quan POS",
  shift: "Trong ng\xE0y \xB7 ch\u1ED1t n\xF3ng",
  "cskh-overview": "T\u1ED5ng quan CSKH",
  "sale-overview": "T\u1ED5ng quan Sale",
  calls: "Cu\u1ED9c g\u1ECDi CSKH",
  care: "Kh\xE1ch theo nh\xE2n vi\xEAn",
  repurchase: "Mua l\u1EA1i & Upsell",
  dormant: "Kh\xE1ch l\xE2u ch\u01B0a mua",
  origin: "T\u1EF1 ups & t\u1EEB MKT",
  marketing: "T\u1ED5ng quan MKT",
  compare: "So s\xE1nh nh\xE2n vi\xEAn",
  batches: "Data \u0111\u01B0\u1EE3c c\u1EA5p",
  pipeline: "V\u1EADn h\xE0nh \u0111\u01A1n",
  "van-don": "V\u1EADn \u0111\u01A1n",
  customers: "H\u1ED3 s\u01A1 kh\xE1ch h\xE0ng",
  monthly: "B\xE1o c\xE1o cu\u1ED1i th\xE1ng",
  custom: "B\xE1o c\xE1o t\xF9y ch\u1EC9nh",
  "raw-orders": "\u0110\u01A1n ngu\u1ED3n Pancake POS",
  recruit: "Tuy\u1EC3n d\u1EE5ng",
  "cskh-analytics": "Ph\xE2n t\xEDch CSKH",
  "sale-analytics": "Ph\xE2n t\xEDch Sale",
  "sale-quality": "Ch\u1EA5t l\u01B0\u1EE3ng kh\xE1ch Sale",
  "mkt-roas": "Chi ph\xED & ROAS",
  "customer360": "Kh\xE1ch h\xE0ng 360",
  products: "S\u1EA3n ph\u1EA9m",
  "sale-teams": "Sale theo team",
  "cskh-teams": "CSKH theo team",
  uncounted: "Doanh thu ngo\xE0i h\u1EADu t\u1ED1",
  voucher: "Voucher gi\u1EA5y"
};
var ALL_VIEWS = Object.keys(VIEW_LABELS);
var DEPT_VIEWS = {
  mkt: ["marketing"],
  sale: ["sale-overview", "compare"],
  cskh: ["cskh-overview", "calls", "care", "origin", "repurchase", "dormant"]
};
var TICK_CHUNG = ["tasks", "mentor", "voucher", "returns", "customers", "customer360", "raw-orders"];
var TICK_BO_PHAN = {
  mkt: ["tasks", "voucher"],
  sale: [...TICK_CHUNG, "sale-analytics", "sale-quality", "sale-teams", "batches", "shift"],
  cskh: [...TICK_CHUNG, "cskh-analytics", "cskh-teams"]
};
var tickDuoc = (s, view) => view.startsWith("giao-viec") || (s.dept === "all" ? [...TICK_BO_PHAN.sale, ...TICK_BO_PHAN.cskh] : TICK_BO_PHAN[s.dept]).includes(view);
var scopeViews = (s) => s.dept === "all" ? [...DEPT_VIEWS.sale, ...DEPT_VIEWS.cskh] : DEPT_VIEWS[s.dept];
var isOwner = (a) => a.role === "owner";
var KPI_VIEWS = ["cskh-kpi", "sale-kpi"];
var OWNER_VIEWS = ["ai-ask", "config", "audit", "thoi-quen-xem", "dispatch", "growth", "ho-so", "luong", ...KPI_VIEWS];
var DIRECTOR_VIEWS = ["recruit", "people", "person", "levels", "org"];
var IMPLIED = {
  returns: ["van-don", "pipeline", "sale-overview"],
  origin: ["calls", "care"],
  "cskh-overview": ["calls", "care", "origin", "repurchase", "dormant"],
  "sale-overview": ["compare", "batches", "overview"],
  "sale-teams": ["sale-overview", "compare", "batches", "overview", "sale-analytics"],
  "cskh-teams": ["cskh-overview", "calls", "care", "origin", "repurchase", "dormant", "cskh-analytics"],
  "mkt-roas": ["marketing"],
  products: ["overview", "center", "pipeline"],
  "van-don": ["pipeline"],
  // Doanh thu của người không có hậu tố tên (08/10/2026): ai xem được Tổng quan POS thì xem và ghi nguyên nhân được.
  uncounted: ["overview"],
  customer360: ["customers", "repurchase", "dormant", "care"],
  "sale-analytics": ["compare", "batches", "overview", "sale-overview", "shift"],
  "sale-quality": ["sale-analytics", "compare", "sale-overview"],
  "cskh-analytics": ["calls", "care", "origin", "repurchase", "dormant", "cskh-overview"]
};
var teamKpiViews = (a) => a.teamScope && (a.role === "mentor" || a.role === "lead") ? a.teamScope.dept === "all" ? [...KPI_VIEWS] : a.teamScope.dept === "mkt" ? [] : [`${a.teamScope.dept}-kpi`] : [];
var ticked = (a, view) => !OWNER_VIEWS.includes(view) && [view, ...IMPLIED[view] ?? []].some((v) => (a.views ?? []).includes(v));
var canView = (a, view) => a.teamScope && a.role === "staff" ? view === "security" || view === "voucher" && ticked(a, view) || !!a.teamScope.ids.length && (view === "tasks" || scopeViews(a.teamScope).includes(view)) : a.teamScope && !a.teamScope.ids.length ? view === "security" : a.teamScope ? view === "security" || scopeViews(a.teamScope).includes(view) || teamKpiViews(a).includes(view) || tickDuoc(a.teamScope, view) && ticked(a, view) : view === "mentor" ? a.role === "mentor" : a.role === "mentor" ? view === "security" : view === "security" || view === "tasks" ? true : isOwner(a) ? true : view.startsWith("giao-viec") ? a.role === "director" || a.role === "lead" : DIRECTOR_VIEWS.includes(view) ? a.role === "director" : !OWNER_VIEWS.includes(view) && [view, ...IMPLIED[view] ?? []].some((v) => (a.views ?? []).includes(v));
var NO_POS = "__none__";
function parseAccess(row) {
  const role = parseRole(row.role);
  if (role === "owner") return { role, views: null, posIds: null, team: "all" };
  const parseList = (v) => {
    if (!v) return null;
    try {
      const a = JSON.parse(v);
      return Array.isArray(a) ? a.map(String) : null;
    } catch {
      return null;
    }
  };
  const views = parseList(row.views_json) ?? [];
  const pos = parseList(row.pos_ids_json);
  const team = row.team === "sale" || row.team === "cskh" ? row.team : "all";
  const kept = pos && pos.length ? pos.filter((id) => POS.some((p) => p.id === id)) : null;
  return { role, views: views.filter((v) => !OWNER_VIEWS.includes(v)), posIds: kept && !kept.length ? [NO_POS] : kept, team };
}
var VIEW_GATES = [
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
  ["/api/voucher", ["voucher"]],
  // Top 1-2-3 (28/12/2026): route kiểm tiếp đúng trang của bộ phận đang hỏi.
  ["/api/top", ["sale-overview", "cskh-overview", "marketing"]]
];

// lib/shared/report-time.ts
var VN_OFFSET_HOURS = 7;
var pad = (n) => String(n).padStart(2, "0");
function todayVn(at = Date.now()) {
  const now = new Date(at + VN_OFFSET_HOURS * 36e5);
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

// lib/auth/nguoi-cua-toi.ts
async function ownPosUserIds(db2, user, today = todayVn()) {
  const out = /* @__PURE__ */ new Set();
  const empRows = await db2.prepare("SELECT id FROM hr_employees WHERE main_user_id=? AND status<>'da_nghi' AND (left_on IS NULL OR left_on>=?)").bind(user.userId, today).all().catch(() => ({ results: [] }));
  let empId = empRows.results.length === 1 ? empRows.results[0].id : null;
  if (!empId) {
    const saved = await db2.prepare("SELECT value FROM app_settings WHERE key=?").bind(`user_employee:${user.userId}`).first().catch(() => null);
    if (saved?.value) empId = saved.value;
  }
  if (empId) {
    const posRows = await db2.prepare("SELECT pos_user_id FROM hr_pos_team WHERE employee_id=? AND status<>'da_nghi'").bind(empId).all().catch(() => ({ results: [] }));
    for (const r of posRows.results) if (r.pos_user_id) out.add(r.pos_user_id);
  }
  if (user.email) {
    const byEmail = await db2.prepare("SELECT DISTINCT user_id FROM pos_users WHERE lower(email)=lower(?)").bind(user.email).all().catch(() => ({ results: [] }));
    for (const r of byEmail.results) if (r.user_id) out.add(r.user_id);
  }
  return [...out];
}

// lib/teams/team.ts
var NAME_WORDS = "(' '||REPLACE(REPLACE(REPLACE(REPLACE(TRIM(substr(name,1,instr(name||'(','(')-1)),'-',' '),'_',' '),'  ',' '),'  ',' ')||' ')";
var SUFFIXES = { sale: ["sale", "sales"], cskh: ["cskh"], mkt: ["mkt"] };
var suffixJson = (depts) => JSON.stringify(Object.fromEntries(depts.map((d) => [d, SUFFIXES[d].flatMap((w) => [`% ${w} `, `% ${w} _n `])])));
var nameSuffixDept = (depts = ["sale", "cskh", "mkt"]) => `(SELECT d.key FROM json_each('${suffixJson(depts)}') d, json_each(d.value) p WHERE ${NAME_WORDS} LIKE p.value LIMIT 1)`;
var nameSuffix = (...words) => `(${nameSuffixDept([...new Set(words.map((w) => w === "sales" ? "sale" : w))])} IS NOT NULL)`;
var DEPT_OF = `COALESCE(${nameSuffixDept()},CASE WHEN department LIKE '%sale%' OR department LIKE '%b\xE1n h\xE0ng%' OR department LIKE '%B\xC1N H\xC0NG%' THEN 'sale' WHEN department LIKE '%cskh%' OR department LIKE '%ch\u0103m s\xF3c%' OR department LIKE '%CH\u0102M S\xD3C%' THEN 'cskh' END)`;
var CONDITIONS = {
  // Hậu tố tên quyết trước (kể cả trưởng phòng "… - TP SALE" có bộ phận Pancake "Quản trị viên"); tên không có hậu tố thì theo bộ phận Pancake.
  sale: `(${DEPT_OF}='sale')`,
  cskh: `(${DEPT_OF}='cskh')`
};
var LEFT_STAFF_SQL = "SELECT pos_user_id AS user_id FROM hr_pos_team WHERE status='da_nghi'";
var PRESENT_ON_POS = "p.is_active=1";
var REMOVED_STAFF_SQL = `SELECT p.user_id FROM pos_users p LEFT JOIN pos_shops s ON s.id=p.pos_id GROUP BY p.user_id HAVING SUM(CASE WHEN ${PRESENT_ON_POS} THEN 1 ELSE 0 END)=0`;
var HIDDEN_STAFF_SQL = `${LEFT_STAFF_SQL} UNION ${REMOVED_STAFF_SQL}`;
var COUNTED_STAFF_KEY = "counted_staff_extra";
var ONE_SPACE_NAME = "replace(replace(replace(name,'  ',' '),'  ',' '),'  ',' ')";
var COUNTED_NAME = `(${nameSuffix("sale", "sales", "cskh", "mkt")} OR ${["Xu\xE2n Ngh\u0129a", "XU\xC2N NGH\u0128A", "Xu\xE2n Ngh\u0129a".normalize("NFD")].map((w) => `${ONE_SPACE_NAME} LIKE '%${w}%'`).join(" OR ")})`;
var COUNTED_EXTRA = `user_id IN (SELECT value FROM json_each((SELECT CASE WHEN json_valid(value) THEN value ELSE '[]' END FROM app_settings WHERE key='${COUNTED_STAFF_KEY}')))`;
var COUNTED_IN_TEAM = `user_id IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key IN ('web_teams_v1','marketing_teams_v1') AND json_valid(s.value))`;
var COUNTED = `(${COUNTED_NAME} OR ${COUNTED_EXTRA} OR ${COUNTED_IN_TEAM})`;
var COUNTED_STAFF = `(SELECT DISTINCT user_id FROM pos_users WHERE ${COUNTED})`;
var SAN_WORDS = ["s\xE0n", "S\xE0n", "S\xC0N"].flatMap((w) => [w, w.normalize("NFD")]);
var SAN_ACCOUNTS = `(SELECT DISTINCT user_id FROM pos_users WHERE ${SAN_WORDS.map((w) => `${NAME_WORDS} LIKE '% ${w} %'`).join(" OR ")})`;
var SALE_CSKH_ONLY = `(SELECT user_id FROM pos_users GROUP BY user_id HAVING MAX(${nameSuffixDept(["sale", "cskh"])} IS NOT NULL)=1 AND MAX(${nameSuffix("mkt")})=0
  AND user_id NOT IN (SELECT m.value FROM app_settings s, json_each(s.value) t, json_each(t.value, '$.memberIds') m WHERE s.key='marketing_teams_v1' AND json_valid(s.value))
  AND user_id NOT IN (SELECT pos_user_id FROM hr_pos_team WHERE team='mkt'))`;
var MKT_STAFF = `(SELECT user_id FROM ${COUNTED_STAFF} AS c WHERE user_id NOT IN ${SALE_CSKH_ONLY} AND user_id NOT IN ${SAN_ACCOUNTS})`;
var pancakeTeamCase = `CASE WHEN ${CONDITIONS.sale} THEN 'sale' WHEN ${CONDITIONS.cskh} THEN 'cskh' END`;

// lib/teams/web-teams.ts
var WEB_TEAMS_KEY = "web_teams_v1";
var WEB_TEAM_ID = /^wt_[a-f0-9-]{36}$/;
var maNguoi = (posUserId) => `ng_${posUserId}`;
function parseWebTeams(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => !!x && typeof x === "object" && typeof x.id === "string" && typeof x.name === "string" && (x.dept === "sale" || x.dept === "cskh") && Array.isArray(x.memberIds));
  } catch {
    return [];
  }
}
function teamScopeFor(teams, userId) {
  const mine = teams.filter((t) => WEB_TEAM_ID.test(t.id) && (t.mentorUserId === userId || t.leaderUserId === userId));
  if (!mine.length) return null;
  const depts = new Set(mine.map((t) => t.dept));
  return { ids: mine.map((t) => t.id), dept: depts.size === 1 ? mine[0].dept : "all" };
}

// lib/teams/marketing-teams.ts
var MARKETING_TEAMS_KEY = "marketing_teams_v1";
function parseMarketingTeams(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => !!x && typeof x === "object" && typeof x.id === "string" && typeof x.name === "string" && Array.isArray(x.memberIds));
  } catch {
    return [];
  }
}

// lib/auth/pham-vi.ts
var VAI_TRO = { staff: "nhan_vien", mentor: "mentor", lead: "leader", director: "giam_doc", owner: "chu" };
var LOI_NHAC = {
  chua_noi_ho_so: "T\xE0i kho\u1EA3n ch\u01B0a n\u1ED1i v\u1EDBi ng\u01B0\u1EDDi tr\xEAn POS n\xEAn ch\u01B0a xem \u0111\u01B0\u1EE3c s\u1ED1. Nh\u1EDD ch\u1EE7 h\u1EC7 th\u1ED1ng n\u1ED1i h\u1ED3 s\u01A1 \u1EDF Team & t\xE0i kho\u1EA3n.",
  chua_ro_bo_phan: "T\xE0i kho\u1EA3n ch\u01B0a r\xF5 b\u1ED9 ph\u1EADn n\xEAn ch\u01B0a xem \u0111\u01B0\u1EE3c s\u1ED1. Nh\u1EDD ch\u1EE7 h\u1EC7 th\u1ED1ng ch\u1ECDn Sale, CSKH ho\u1EB7c MKT \u1EDF Team & t\xE0i kho\u1EA3n.",
  chua_gan_team: "T\xE0i kho\u1EA3n ch\u01B0a \u0111\u01B0\u1EE3c g\xE1n team n\xEAn ch\u01B0a xem \u0111\u01B0\u1EE3c s\u1ED1. Nh\u1EDD ch\u1EE7 h\u1EC7 th\u1ED1ng g\xE1n team \u1EDF Team & t\xE0i kho\u1EA3n.",
  cho_duyet: "T\xE0i kho\u1EA3n \u0111ang ch\u1EDD duy\u1EC7t."
};
var laBoPhan = (v) => v === "sale" || v === "cskh" || v === "mkt";
function tinhPhamVi(role, userId, boPhanGhi, n) {
  const nguoi = n.minh.map(({ id, ten }) => ({ id, ten })), minh = n.minh.map((x) => x.id), vaiTro = VAI_TRO[role];
  const khong = (dept, boPhan, ly_do) => ({ teamScope: { ids: [], dept }, nguoiXem: [], phamVi: { vaiTro, boPhan, xem: "khong", nguoi, team: [], trangThai: "chua_cap_quyen", ly_do, loiNhac: LOI_NHAC[ly_do] } });
  if (role === "staff") {
    const boPhan = laBoPhan(boPhanGhi) ? boPhanGhi : n.minh.map((x) => x.boPhan).find(laBoPhan) ?? null;
    if (!minh.length) return khong(boPhan ?? "all", boPhan, "chua_noi_ho_so");
    if (!boPhan) return khong("all", null, "chua_ro_bo_phan");
    return { teamScope: { ids: minh.map(maNguoi), dept: boPhan }, nguoiXem: minh, phamVi: { vaiTro, boPhan, xem: "minh", nguoi, team: [], trangThai: "ok", loiNhac: null } };
  }
  const web = teamScopeFor(n.web, userId), mkt = n.mkt.filter((t) => t.mentorUserId === userId || t.leaderUserId === userId);
  if (mkt.length && (boPhanGhi === "mkt" || !web)) {
    const ids = [.../* @__PURE__ */ new Set([...mkt.flatMap((t) => t.memberIds), ...minh])];
    return { teamScope: { ids: ids.map(maNguoi), dept: "mkt" }, nguoiXem: ids, phamVi: { vaiTro, boPhan: "mkt", xem: "team", nguoi, team: mkt.map((t) => ({ id: t.id, ten: t.name, boPhan: "mkt" })), trangThai: "ok", loiNhac: null } };
  }
  if (!web) return khong(laBoPhan(boPhanGhi) ? boPhanGhi : "all", laBoPhan(boPhanGhi) ? boPhanGhi : null, "chua_gan_team");
  const team = n.web.filter((t) => web.ids.includes(t.id));
  return {
    teamScope: { ids: [...web.ids, ...minh.map(maNguoi)], dept: web.dept },
    nguoiXem: [.../* @__PURE__ */ new Set([...team.flatMap((t) => t.memberIds), ...minh])],
    phamVi: { vaiTro, boPhan: web.dept === "all" ? "tat_ca" : web.dept, xem: "team", nguoi, team: team.map((t) => ({ id: t.id, ten: t.name, boPhan: t.dept })), trangThai: "ok", loiNhac: null }
  };
}
async function docPhamVi(db2, role, user, boPhanGhi) {
  if (role === "owner" || role === "director") return null;
  const minh = await ownPosUserIds(db2, user);
  const [caiDat, ten] = await db2.batch([
    db2.prepare("SELECT key,value FROM app_settings WHERE key IN (?,?)").bind(WEB_TEAMS_KEY, MARKETING_TEAMS_KEY),
    db2.prepare(`SELECT user_id AS id, MAX(name) AS ten, MAX(${nameSuffixDept()}) AS boPhan FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?)) GROUP BY user_id`).bind(JSON.stringify(minh))
  ]);
  const gia = new Map(caiDat.results.map((r) => [r.key, r.value]));
  return tinhPhamVi(role, user.userId, boPhanGhi, { minh: ten.results, web: parseWebTeams(gia.get(WEB_TEAMS_KEY)), mkt: parseMarketingTeams(gia.get(MARKETING_TEAMS_KEY)) });
}

// ../../../tmp/claude-0/mk/q2/dem/dem.ts
var tep = process.argv[2];
if (!tep) {
  console.error("Thi\u1EBFu \u0111\u01B0\u1EDDng d\u1EABn t\u1EC7p SQLite.");
  process.exit(1);
}
var db = new DatabaseSync(tep, { readOnly: true });
db.exec("PRAGMA query_only=1; PRAGMA busy_timeout=2000");
var cau = (sql, p = []) => ({ bind: (...x) => cau(sql, x), first: async () => db.prepare(sql).get(...p) ?? null, all: async () => ({ results: db.prepare(sql).all(...p) }) });
var d1 = { prepare: (sql) => cau(sql), batch: (l) => Promise.all(l.map((x) => x.all())) };
var rows = db.prepare("SELECT id,email,role,views_json,pos_ids_json,team,disabled FROM users WHERE status<>'cho_duyet' AND COALESCE(is_demo,0)=0").all();
var dem = {};
var them = (o, k) => {
  o[k] = (o[k] ?? 0) + 1;
};
var khoa = 0;
for (const r of rows) {
  if (r.disabled) {
    khoa++;
    continue;
  }
  const a = parseAccess(r), kq = await docPhamVi(d1, a.role, { userId: r.id, email: r.email }, r.team), g = dem[a.role] ??= { taiKhoan: 0 };
  g.taiKhoan++;
  if (!kq) continue;
  them(g.phamVi ??= {}, kq.phamVi.trangThai === "ok" ? `xem ${kq.phamVi.xem}, ${kq.phamVi.boPhan}` : `KH\xD4NG TH\u1EA4Y S\u1ED0: ${kq.phamVi.ly_do}`);
  const moi = a.role === "mentor" && !kq.teamScope?.ids.length ? a : { ...a, teamScope: kq.teamScope, nguoiXem: kq.nguoiXem };
  const mat = ALL_VIEWS.filter((v) => (a.views ?? []).includes(v) && !canView(moi, v));
  if (mat.length) them(g, "taiKhoanMatTrangDangTich");
  for (const v of mat) them(g.trangMat ??= {}, VIEW_LABELS[v] ?? v);
}
console.log(JSON.stringify({ khoa, ...dem }, null, 1));
db.close();
