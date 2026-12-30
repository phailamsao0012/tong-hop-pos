// Chế độ demo (04/10/2026, anh Vũ): cùng mã nguồn với web thật, chạy ở một Worker riêng (DEMO_MODE=1) với kho dữ liệu D1 riêng.
// Pancake POS và web nhân sự được thay bằng bản giả (lib/demo/world.ts) nên đồng bộ, số liệu ngày, KPI, báo cáo chạy đúng công thức thật
// trên người và số ảo. Không có đường nào từ bản demo chạm tới dữ liệu thật: khác Worker, khác D1, không có khóa Pancake, không nối web nhân sự.
import { KHACH_KY_META } from '@/lib/reports/khach-ky';
import { clearSanPhamNgay } from '@/lib/reports/san-pham-ngay';
import { clearSlimPos } from '@/lib/reports/mkt-slim';
import { env } from 'cloudflare:workers';
import { hashPassword } from '@/lib/auth/auth';
import { ALL_VIEWS } from '@/lib/auth/access';
import { ensureAdCostSchema } from '@/lib/ops/ad-costs';
import { POS } from '@/lib/shared/report-model';
import { NET } from '@/lib/reports/stats';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { teamSubquery } from '@/lib/teams/team';
import { setPancakeTransport } from '@/lib/pancake/pancake';
import { fakePancake } from '@/lib/demo/fake-pancake';
import { DEMO_START, STAFF, UNITS, addDay, dayData, hrSnapshot, toSourceOrder, uuidOf, vnDayOfMs } from '@/lib/demo/world';
import { MARKETING_TEAMS_KEY } from '@/lib/teams/marketing-teams';
import { LUONG_CO_CHE_KEY } from '@/lib/luong/cai-dat';
import { LUONG_AO, TEAM_CSKH_AO } from '@/lib/demo/luong-ao';
import { WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { demoHrApp } from '@/lib/demo/hr-app';

export const isDemo = () => env.DEMO_MODE === '1';

/** Mật khẩu chung của các tài khoản demo (ghi công khai trên trang đăng nhập demo). */
export const DEMO_PASSWORD = 'demo@2026';
/** Bản xem thử trên PC (anh Vũ 07/12/2026): đặt THP_DEMO_PASSWORD thì tài khoản demo dùng mật khẩu đó và trang đăng nhập không in mật khẩu. */
export const demoPassword = () => env.THP_DEMO_PASSWORD?.trim() || DEMO_PASSWORD;
export const demoPasswordPublic = () => !env.THP_DEMO_PASSWORD?.trim();
/** Tiến trình "xem thử" chạy cạnh web thật trên PC (DEMO_MODE=1 + THP_XEM_THU=1, DB ảo riêng). */
export const isXemThu = () => isDemo() && env.THP_XEM_THU === '1';
const staffNamed = (unit: string, level: string) => STAFF.find((s) => s.unit === unit && s.level === level)!;
const SALE_VIEWS = ['center', 'overview', 'shift', 'sale-overview', 'compare', 'batches', 'sale-analytics', 'sale-quality', 'ly-do-chot', 'sale-teams', 'products', 'monthly'];
const CSKH_VIEWS = ['center', 'cskh-overview', 'calls', 'care', 'repurchase', 'dormant', 'origin', 'cskh-analytics', 'cskh-teams', 'customers', 'customer360'];
export const DEMO_ACCOUNTS = [
  { email: 'chu@demo.megatech.vn', name: 'Chủ hệ thống (demo)', role: 'owner', title: 'Chủ hệ thống', team: 'all', views: null as string[] | null, note: 'Xem và cấu hình mọi thứ' },
  { email: 'giamdoc@demo.megatech.vn', name: STAFF.find((s) => s.level === 'gd')!.name, role: 'director', title: 'Giám đốc', team: 'all', views: ALL_VIEWS, note: 'Xem mọi trang số liệu, trừ KPI' },
  { email: 'truongphong@demo.megatech.vn', name: staffNamed('kd-hn', 'tp').name, role: 'lead', title: 'Trưởng phòng Kinh doanh HN', team: 'all', views: [...new Set([...SALE_VIEWS, ...CSKH_VIEWS])], note: 'Sale + CSKH' },
  { email: 'leader.sale@demo.megatech.vn', name: staffNamed('sale-hn-1', 'leader').name, role: 'lead', title: 'Leader Sale', team: 'sale', views: SALE_VIEWS, note: 'Chỉ khối Sale' },
  { email: 'leader.cskh@demo.megatech.vn', name: staffNamed('cskh-hn-1', 'leader').name, role: 'lead', title: 'Leader CSKH', team: 'cskh', views: CSKH_VIEWS, note: 'Chỉ khối CSKH' },
  { email: 'nhanvien@demo.megatech.vn', name: STAFF.find((s) => s.unit === 'sale-hn-1' && s.level === 'nv')!.name, role: 'staff', title: 'Nhân viên Sale', team: 'sale', views: ['shift', 'sale-overview', 'compare'], note: 'Vài trang Sale' },
  { email: 'mentor@demo.megatech.vn', name: 'Mentor (demo)', role: 'mentor', title: 'Mentor', team: 'all', views: ['mentor'], note: 'Chỉ bản thân và team được kèm' },
] as const;

/** Thao tác bị khóa trong bản demo (để người thử sau không bị khóa ngoài hay mất tài khoản demo). null = được phép. */
export function demoBlocked(method: string, path: string): string | null {
  if (method === 'GET' || method === 'HEAD') return null;
  const locked = ['/api/users', '/api/auth/password', '/api/auth/totp', '/api/auth/passkey', '/api/auth/reset', '/api/auth/security', '/api/auth/setup',
    '/api/config', '/api/connection', '/api/telegram', '/api/import', '/api/dispatch', '/api/recruit'];
  return locked.some((p) => path === p || path.startsWith(`${p}/`)) ? 'Bản demo không cho đổi mục này (tài khoản, bảo mật, cấu hình kết nối). Các trang số liệu vẫn dùng bình thường.' : null;
}

let installed = false;
/** Nối Pancake POS giả: mọi lời gọi Pancake (đồng bộ, Chia số, đọc cấu hình) trả dữ liệu ảo. Gọi nhiều lần vẫn an toàn.
 * (Không thay fetch toàn cục: vinext tự bọc fetch nên thứ tự nạp module không chắc.) Telegram và gửi thư không có khóa nên không chạy. */
export function installDemo() {
  if (installed || !isDemo()) return;
  installed = true;
  setPancakeTransport(async (url, init) => {
    const [status, body] = fakePancake((init.method ?? 'GET').toUpperCase(), url);
    return Response.json(body, { status });
  });
}

/** Web nhân sự giả: chỉ có ảnh chụp /api/v1/snapshot (team, Leader, Trưởng phòng, chi nhánh). */
export function demoHrFetch(path: string): Response {
  if (path.split('?')[0] === '/api/v1/snapshot') return Response.json(hrSnapshot());
  // Phần Nhân sự của app iPhone (16/12/2026, S15): Tổng quan, Danh sách, Sơ đồ, Hồ sơ từ cùng ảnh nhân sự ảo.
  const app = demoHrApp(hrSnapshot(), path, vnDayOfMs(Date.now()));
  if (app) return app;
  return Response.json({ error: 'Bản demo không nối web nhân sự.' }, { status: 503 });
}

let seededAt = 0;
/** Tạo tài khoản demo, bật nguồn team theo web nhân sự, mục tiêu tháng và chi phí quảng cáo ảo. Chạy lại tối đa mỗi giờ mỗi isolate. */
export async function ensureDemoSeed() {
  if (!isDemo() || Date.now() - seededAt < 3600000) return;
  seededAt = Date.now();
  const db = env.DB;
  const now = new Date().toISOString();
  const has = await db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  if (!Number(has?.n)) {
    const hash = await hashPassword(demoPassword());
    await db.batch(DEMO_ACCOUNTS.map((a) => db.prepare('INSERT OR IGNORE INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,title,views_json,pos_ids_json,team) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), a.email, a.name, hash, a.role, now, now, a.title, a.views ? JSON.stringify(a.views) : '', '', a.team)));
  }
  await db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('team_source','hr',?) ON CONFLICT(key) DO NOTHING").bind(now).run();
  await resetWorldIfChanged();
  // Tên Pancake ảo có hậu tố bộ phận từ 08/10/2026 (chỉ tính doanh số người có hậu tố): cho lượt Cron kế tiếp kéo lại danh sách nhân viên một lần.
  const names = await db.prepare("SELECT value FROM app_settings WHERE key='demo_pancake_names'").first<{ value: string }>();
  if (names?.value !== '1') {
    await db.prepare('UPDATE pos_shops SET users_synced_at=NULL').run();
    await db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('demo_pancake_names','1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(now).run();
  }
  // Kéo web nhân sự giả ngay lần đầu (sau đó Cron kéo 5 phút một lần như web thật).
  const hr = await import('@/lib/teams/hr-sync');
  if (!(await hr.hrSyncState()).pulledAt) await hr.pullHr();
  const mentorAccount = DEMO_ACCOUNTS.find((account) => account.role === 'mentor')!;
  let mentorUser = await db.prepare('SELECT id FROM users WHERE email=?').bind(mentorAccount.email).first<{ id: string }>();
  if (!mentorUser) {
    const id = crypto.randomUUID();
    await db.prepare('INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,title,views_json,pos_ids_json,team) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)')
      .bind(id, mentorAccount.email, mentorAccount.name, await hashPassword(demoPassword()), 'mentor', now, now, 'Mentor', '["mentor"]', '', 'all').run();
    mentorUser = { id };
  }
  const mentorStaff = staffNamed('sale-hn-1', 'leader');
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING')
    .bind(`user_employee:${mentorUser.id}`, uuidOf(`emp:${mentorStaff.key}`), now).run();
  // Bổ sung ghế Mentor cho D1 demo đã có snapshot cũ, không thay phiên bản thế giới.
  await db.prepare("INSERT OR IGNORE INTO hr_levels (id,name,rank,is_manager) VALUES ('lv_mt','Mentor',2,0)").run();
  await db.prepare('INSERT OR IGNORE INTO hr_assignments (id,employee_id,department_id,level_id,is_primary,start_on) VALUES (?,?,?,?,0,?)')
    .bind(uuidOf('asg:demo-mentor'), uuidOf(`emp:${mentorStaff.key}`), 'dept-sale-hn-1', 'lv_mt', mentorStaff.joined).run();
  await seedAdCosts();
  await seedSheetStats();
  await seedTargets();
  await (await import('@/lib/demo/zalo-work')).seedZaloWork(db);
  await (await import('@/lib/demo/view-log-ao')).seedViewLog(db);
  // Voucher giấy ảo gắn vào đơn ảo: đơn chưa kéo về đủ thì một phút sau thử lại.
  if (!(await (await import('@/lib/demo/voucher')).seedVoucher(db))) seededAt = Date.now() - 3540000;
  // Team Marketing ảo (Hà Nội / Thái Nguyên) để thử tách số theo team ở Tổng quan Marketing; chỉ ghi khi chưa có.
  await db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING").bind(MARKETING_TEAMS_KEY, JSON.stringify((['HN', 'TN'] as const).map((b) => ({
    id: `mkt_${uuidOf(`mkt-team:${b}`)}`, name: b === 'HN' ? 'MKT Hà Nội' : 'MKT Thái Nguyên', memberIds: STAFF.filter((x) => x.dept === 'mkt' && x.branch === b).map((x) => x.id),
  }))), now).run();
  // Cơ chế hoa hồng ẢO cho mục Lương (lib/demo/luong-ao.ts); chỉ ghi khi chưa có.
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING')
    .bind(LUONG_CO_CHE_KEY, JSON.stringify({ ...LUONG_AO, capNhat: { luc: now, boi: 'demo' } }), now).run();
  // Một team CSKH ảo trên web tổng; chỉ ghi khi chưa có team web tổng nào. Nguồn team demo vẫn là web nhân sự.
  const { unit, ...teamAo } = TEAM_CSKH_AO;
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING')
    .bind(WEB_TEAMS_KEY, JSON.stringify([{ ...teamAo, memberIds: STAFF.filter((x) => x.unit === unit).map((x) => x.id) }]), now).run();
}

/**
 * Phiên bản dữ liệu ảo: tăng khi đổi cách sinh đơn (lib/demo/world.ts). Khác bản đã nạp thì xóa đơn ảo và số liệu ngày rồi cho đồng bộ
 * kéo lại từ đầu, vì đơn đã nạp không tự đổi lịch sử. Chỉ chạy ở bản demo (D1 riêng, dữ liệu ảo). 2 = thêm team Vận đơn (08/10/2026).
 */
const WORLD_VERSION = '6'; // 27/11/2026: sản phẩm cho thẻ mới (Doxytylo, Oxytetra, Bencid), bỏ SK + GK khỏi các POS. (5: R2 thêm đơn hủy sau đóng hàng.)
async function resetWorldIfChanged() {
  const db = env.DB;
  const cur = await db.prepare("SELECT value FROM app_settings WHERE key='demo_world'").first<{ value: string }>();
  if (cur?.value === WORLD_VERSION) return;
  // Xóa theo từng POS cho nhẹ (D1 dễ quá thời gian với một câu xóa lớn).
  for (const p of POS) {
    await clearSlimPos(db, p.id);
    await db.prepare('DELETE FROM raw_pos_order_items WHERE pos_id=?').bind(p.id).run();
    await db.prepare('DELETE FROM raw_pos_orders WHERE pos_id=?').bind(p.id).run();
    await db.batch(['stats_daily', 'stats_daily_product', 'stats_daily_seller_product', 'stats_daily_mkt', 'customer_stats', 'customer_seller_stats'].map((t) => db.prepare(`DELETE FROM ${t} WHERE pos_id=?`).bind(p.id)));
    // Sổ theo giờ (lib/reports/so-theo-gio.ts) tạo lúc chạy nên có thể chưa có bảng: xoá riêng, bỏ qua lỗi.
    await db.prepare('DELETE FROM stats_hourly WHERE pos_id=?').bind(p.id).run().catch(() => undefined);
  }
  // Kéo lại từ đầu (Đầu não 27/11/2026: đổi WORLD_VERSION mà file trạng thái hẹn giờ cũ còn mốc nước / con trỏ thì demo không kéo lại đơn):
  // xoá con trỏ lịch sử, mốc nước đơn vừa sửa, giờ đồng bộ; bộ hẹn giờ thấy demo_world đổi thì liệt kê lại việc dựng số liệu (lib/ops/scheduler.ts).
  await db.prepare('UPDATE pos_shops SET cursor=NULL, recent_watermark=NULL, recent_cursor=NULL, last_sync_at=NULL, products_synced_at=NULL').run();
  // Đơn gốc vừa xoá hết không qua đồng bộ: bỏ tập khách kỳ đang chạy để trang đếm đơn gốc tới lần dựng đêm sau (lib/reports/khach-ky.ts).
  await db.prepare(`DELETE FROM app_settings WHERE key='${KHACH_KY_META}'`).run();
  // Sổ Sản phẩm cũng vậy: bỏ sổ, trang đọc đơn gốc tới khi đêm dựng lại (lib/reports/san-pham-ngay.ts).
  await clearSanPhamNgay(db);
  // Sổ theo giờ đã xoá ở trên: bỏ cờ để báo cáo đọc đơn gốc tới khi đêm điền lại (lib/reports/so-theo-gio.ts).
  await db.prepare("DELETE FROM app_settings WHERE key='stats_hourly_through'").run();
  await db.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('demo_world',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at")
    .bind(WORLD_VERSION, new Date().toISOString()).run();
}

const yesterdayVn = () => addDay(vnDayOfMs(Date.now()), -1);

/** Tên cột "Sản phẩm" kiểu sheet CPQC Daily cho từng sản phẩm ảo (viết thường, ngắn như marketer hay ghi). */
const SHEET_PRODUCT: Record<string, string> = {
  gentadox: 'Gentadox', shield: 'Bio Nano Shield', oxy: 'Oxy bổ huyết', clean: 'Bio Nano Clean', godkill: 'Godkill', skgk: 'SK + GK',
  megaroot: 'Megaroot', apex: 'Apex', vogao: 'Siêu vỏ gạo', vitc: 'Vitamin C', men: 'Men tiêu hóa', doxytylo: 'Doxytylo', oxytetra: 'Oxytetra', bencid: 'Bencid',
};

/** Chi phí quảng cáo ảo theo marketer, sản phẩm và ngày (giống sheet CPQC Daily): số data marketer mang về cho sản phẩm chính của đơn × giá mỗi data (90–140 nghìn).
 *  Bản cũ ghi chung "Chiến dịch demo" thì xóa và sinh lại theo sản phẩm (09/10/2026). */
async function seedAdCosts() {
  await ensureAdCostSchema();
  const db = env.DB;
  const old = await db.prepare("SELECT 1 AS x FROM ad_costs WHERE created_by='demo' AND campaign='Chiến dịch demo' LIMIT 1").first();
  if (old) await db.prepare("DELETE FROM ad_costs WHERE created_by='demo'").run();
  const last = await db.prepare("SELECT MAX(day) AS d FROM ad_costs WHERE created_by='demo'").first<{ d: string | null }>();
  const until = yesterdayVn();
  const rows: unknown[][] = [];
  const now = new Date().toISOString();
  for (let day = last?.d ? addDay(last.d, 1) : DEMO_START; day <= until && rows.length < 20000; day = addDay(day, 1)) {
    const leads = new Map<string, number>();
    for (const p of POS) for (const o of dayData(p.id, day).orders) {
      if (!o.lead || !o.marketerId) continue;
      const key = `${o.marketerId}|${o.items[0]?.key ?? 'men'}`;
      leads.set(key, (leads.get(key) ?? 0) + 1);
    }
    for (const [key, n] of leads) {
      const [marketerId, productKey] = key.split('|');
      const cpl = 90000 + (Number.parseInt(marketerId.slice(0, 4), 16) % 51) * 1000;
      rows.push([`demo:${day}:${marketerId}:${productKey}`, day, marketerId, Math.round(n * cpl / 1000) * 1000, SHEET_PRODUCT[productKey] ?? 'Khác', null, 'demo', now, now]);
    }
    // Một tên trên sheet chưa ghép tài khoản POS (tên giả): không cộng vào số Marketing, hiện ở dòng nhắc "Tên trên sheet chưa ghép" (19/11/2026).
    rows.push([`demo:${day}:sheet-chua-ghep`, day, 'sheet:DEMO KHA', 350000, 'Khác', null, 'demo', now, now]);
  }
  // 11 dòng mỗi câu lệnh (99 tham số, D1 giới hạn 100), 50 câu mỗi lô.
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += 11) {
    const part = rows.slice(i, i + 11);
    stmts.push(db.prepare(`INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,note,created_by,created_at,updated_at) VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?)').join(',')}`).bind(...part.flat()));
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
}

/** SĐT / Đơn / DT ảo như marketer tự ghi trên sheet CPQC Daily (để thử khung Đối chiếu POS với sheet, 12/10/2026): lấy từ đơn ảo đã đồng bộ,
 *  theo ngày tạo đơn, chỉ đơn Sale chốt (doanh thu New), làm tròn nghìn; vài ngày cố ý ghi lệch (quên một đơn, cộng nhầm SĐT) như sheet thật.
 *  Mỗi lượt tính lại 3 ngày gần nhất vì đơn tạo hôm trước còn đang được chốt. Chỉ bản demo (D1 ảo). */
async function seedSheetStats() {
  const db = env.DB;
  const until = yesterdayVn();
  const last = await db.prepare("SELECT MAX(day) AS d FROM sheet_mkt_stats WHERE source='demo'").first<{ d: string | null }>();
  const from = last?.d ? (addDay(last.d, -2) < addDay(until, -2) ? addDay(last.d, -2) : addDay(until, -2)) : (addDay(until, -60) > DEMO_START ? addDay(until, -60) : DEMO_START);
  if (from > until) return;
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const closed = `o.first_confirmed_at IS NOT NULL AND o.status_code NOT IN (0,17,6,7) AND o.seller_id IN ${teamSubquery('sale')}`;
  const day = "date(datetime(o.created_at,'+7 hours'))";
  const noise = `(unicode(substr(o.marketer_id,2,1)) + CAST(substr(${day},9,2) AS INTEGER))`;
  await db.batch([
    db.prepare("DELETE FROM sheet_mkt_stats WHERE source='demo' AND day>=?").bind(from),
    db.prepare(`INSERT INTO sheet_mkt_stats (source,day,marketer_id,product,phones,orders,revenue)
      SELECT 'demo', d, m, '', phones + CASE WHEN k % 9 = 0 THEN 2 ELSE 0 END, MAX(0, orders - CASE WHEN k % 7 = 0 AND orders > 0 THEN 1 ELSE 0 END),
        MAX(0, CAST(ROUND((revenue - CASE WHEN k % 7 = 0 AND orders > 0 THEN revenue / orders ELSE 0 END) / 1000.0) AS INTEGER) * 1000)
      FROM (SELECT ${day} AS d, o.marketer_id AS m, MIN(${noise}) AS k, COUNT(DISTINCT o.phone) AS phones,
          SUM(CASE WHEN ${closed} THEN 1 ELSE 0 END) AS orders, COALESCE(SUM(CASE WHEN ${closed} THEN ${net} ELSE 0 END),0) AS revenue
        FROM raw_pos_orders o WHERE o.created_at>=? AND o.created_at<? AND o.status_code<>7 AND NULLIF(TRIM(o.marketer_id),'') IS NOT NULL GROUP BY 1,2)`)
      .bind(vnRangeUtc(from, until).startUtc, vnRangeUtc(from, until).endUtc),
  ]);
}

/** Mục tiêu tháng (POS, nhân viên, team) cho tháng trước và tháng này: lấy doanh thu chốt thực tế của dữ liệu ảo, làm tròn và nâng nhẹ. */
async function seedTargets() {
  const db = env.DB;
  const month = vnDayOfMs(Date.now()).slice(0, 7);
  const prev = addDay(`${month}-01`, -1).slice(0, 7);
  const stmts: D1PreparedStatement[] = [];
  const now = new Date().toISOString();
  for (const m of [prev, month]) {
    if (m < DEMO_START.slice(0, 7)) continue;
    const exists = await db.prepare("SELECT 1 AS x FROM targets WHERE month=? AND updated_by='demo' LIMIT 1").bind(m).first();
    if (exists) continue;
    // Doanh thu chốt cả tháng theo dữ liệu ảo (kể cả phần chưa tới), để mục tiêu sát thực tế.
    const pos = new Map<string, [number, number]>(), emp = new Map<string, [number, number]>(), team = new Map<string, [number, number]>();
    const add = (map: Map<string, [number, number]>, k: string, v: number) => { const x = map.get(k) ?? [0, 0]; x[0] += v; x[1]++; map.set(k, x); };
    for (let day = `${m}-01`; day.startsWith(m); day = addDay(day, 1)) for (const p of POS) for (const o of dayData(p.id, day).orders) {
      const src = toSourceOrder(o, Number.MAX_SAFE_INTEGER);
      if (!src || !o.events.some((e) => e.status === 1)) continue;
      const net = src.total_price_after_sub_discount ?? 0;
      add(pos, p.id, net);
      if (o.sellerId) { add(emp, o.sellerId, net); const unit = STAFF.find((s) => s.id === o.sellerId)?.unit; if (unit && UNITS[unit]?.kind === 'team') add(team, `dept-${unit}`, net); }
    }
    const round = (v: number) => Math.max(1, Math.round(v * 1.06 / 5e6)) * 5e6;
    const push = (scope: string, refId: string, [rev, n]: [number, number], workingDays: number | null) => stmts.push(db.prepare('INSERT OR IGNORE INTO targets (id,month,scope,ref_id,revenue,closed_orders,working_days,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(`${m}:${scope}:${refId}`, m, scope, refId, round(rev), Math.round(n * 1.05), workingDays, 'demo', now));
    for (const [k, v] of pos) push('pos', k, v, null);
    for (const [k, v] of emp) push('employee', k, v, 26);
    for (const [k, v] of team) push('team', k, v, null);
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
}
