// Danh sách đơn ĐÚNG của một con số (25/12/2026, plan docs/plans/2026-12-25-app-dung-kieu).
// App iPhone bấm vào một con số thì gửi dem=<khoá> cho /api/raw/orders. Mỗi khoá chép đúng câu WHERE đang tính ra con số đó (tên file ghi ở từng khoá),
// nên số dòng của danh sách bằng con số vừa bấm. Sửa cách tính một con số thì sửa khoá của nó ở đây; tests/so-bam-ra-danh-sach.test.ts so từng cặp.
// Trang web không gửi dem nên câu SQL và danh sách trên web giữ nguyên từng chữ.
// Không khoá nào mở thêm quyền: POS, bộ phận, team và phạm vi Mentor / Leader của tài khoản vẫn áp lên danh sách như cũ.
import { DATE_RE, vnRangeUtc } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { resolveBranchUnit } from '@/lib/shared/scope-filter';
import { vdPeopleMap, type VdDeptRow, type VdHrRow, type VdUserRow } from '@/lib/reports/van-don-report';
import { SHIFTS } from '@/lib/reports/shift-report';
import { listStaffSettings } from '@/lib/teams/staff-settings';
import { countedFilter, scopeTeams, teamFilter, type HrUnit, type Team } from '@/lib/teams/team';

type Cach = {
  /** Cột ngày của khoảng ngày (cũng là cột xếp thứ tự danh sách). */
  cot: 'created_at' | 'first_closed_at' | 'first_sent_at' | 'seller_assigned_at';
  /** Điều kiện của con số; nhóm trạng thái (group) và bộ lọc loc vẫn thu hẹp thêm như cũ. */
  dk: string;
  /** Xem Tất cả thì chỉ tính người có hậu tố MKT / CSKH / SALE hoặc đơn chưa có người bán (countedFilter), như Tổng quan. */
  tinh?: true;
  /** Lọc theo team thì tính đủ người trong team, kể cả người chưa có hậu tố (trang Vận đơn). */
  duNguoi?: true;
};

const CACH: Record<string, Cach> = {
  // Đơn chốt, Doanh thu và 6 nhóm trạng thái ở Tổng quan, Trang chủ, Sale, CSKH, KPI, Báo cáo tháng, Chi tiết nhân viên (overview-report.ts, stats.ts): kèm group.
  'tong-quan': { cot: 'created_at', dk: '', tinh: true },
  // "Đơn tạo", "Tổng đơn hàng" (stats.ts: mọi đơn trừ đơn đã xoá).
  'don-tao': { cot: 'created_at', dk: 'status_code<>7', tinh: true },
  // "Số chia", "Số được chia" (stats.ts assigned_orders): đơn TẠO trong kỳ đã giao người bán.
  'don-chia': { cot: 'created_at', dk: 'seller_assigned_at IS NOT NULL AND status_code<>7', tinh: true },
  // Cột Đơn chốt của trang Cuộc gọi (calls-report.ts): như Tổng quan nhưng đơn phải có người bán và tính cả người chưa có hậu tố; kèm group=closed.
  'cuoc-goi': { cot: 'created_at', dk: 'seller_id IS NOT NULL' },
  // Vận hành đơn theo ngày tạo (pipeline-report.ts basis=created): mọi người bán.
  'hanh-trinh': { cot: 'created_at', dk: 'status_code<>7' },
  // Đơn vào Chờ xác nhận lần đầu trong kỳ: Vận hành đơn theo giờ chốt (pipeline-report.ts), trang Vận đơn (van-don-report.ts).
  'vao-cho-xn': { cot: 'first_closed_at', dk: 'first_closed_at IS NOT NULL AND status_code NOT IN (0,7)', duNguoi: true },
  // Đơn giao cho hãng vận chuyển lần đầu trong kỳ (van-don-sent.ts, van-don-by-pos.ts); đơn gửi rồi hủy vẫn nằm trong số.
  'chuyen-di': { cot: 'first_sent_at', dk: 'first_sent_at IS NOT NULL AND status_code<>7', duNguoi: true },
  // "Chốt đơn cũ" (lib/zalo/don-cu.ts): chốt trong kỳ, đơn tạo trước ngày đầu kỳ.
  'chot-don-cu': { cot: 'first_closed_at', dk: "status_code<>7 AND NULLIF(seller_id,'') IS NOT NULL" },
  // Trong ca (lib/kpi/hot-close.ts, shift-report.ts): đơn tạo trong khung giờ của ca (shift=), đã có người bán, có SĐT.
  'trong-ca': { cot: 'created_at', dk: "status_code<>7 AND seller_id IS NOT NULL AND phone IS NOT NULL AND phone<>''" },
  // Data được cấp (batches-report.ts): mỗi SĐT một đơn, đơn được giao người bán lần đầu trong kỳ; người bán = người đang phụ trách SĐT đó.
  'data-cap': { cot: 'seller_assigned_at', dk: '' },
};

export type DungSo = {
  cot: Cach['cot'];
  /** Câu đếm số SĐT của dòng tổng (Trong ca đếm theo từng người). */
  demSdt: string;
  where: string[]; binds: (string | number)[];
};

const loi = (error: string) => Response.json({ error }, { status: 400 });
const chu = (v: string) => `'${v.replaceAll("'", "''")}'`;
const GIO = (cot: string) => `CAST(strftime('%H', datetime(${cot},'+7 hours')) AS INTEGER)`;
const DON = 'raw_pos_orders';

/** Khung giờ của ca trên một dòng đơn (bí danh `a`). Ca cá nhân: bỏ đơn ngoài khung giờ riêng của người bán. */
async function khungCa(shift: string): Promise<((a: string) => string) | null> {
  if (!Object.hasOwn(SHIFTS, shift)) return null;
  const [h0, h1] = SHIFTS[shift];
  if (shift !== 'personal') return (a) => (h0 > 0 || h1 < 24 ? ` AND ${GIO(`${a}.created_at`)} BETWEEN ${h0} AND ${h1 - 1}` : '');
  const rieng = (await listStaffSettings()).filter((s) => s.shiftStart !== null && s.shiftEnd !== null && s.shiftEnd > s.shiftStart).map((s) => ({ id: s.userId, a: s.shiftStart, b: s.shiftEnd }));
  return (a) => (rieng.length ? ` AND NOT EXISTS (SELECT 1 FROM json_each(${chu(JSON.stringify(rieng))}) w WHERE json_extract(w.value,'$.id')=${a}.seller_id
    AND (${GIO(`${a}.created_at`)}<json_extract(w.value,'$.a') OR ${GIO(`${a}.created_at`)}>=json_extract(w.value,'$.b')))` : '');
}

/** Người lên đơn thuộc Sale hay CSKH theo đúng luật của trang Vận đơn (vdPeopleMap): cột Sale / CSKH / Khác của bảng "Theo dự án". */
async function nguoiVanDon(db: D1Database, dept: 'sale' | 'cskh' | 'khac') {
  const [hr, depts, users] = await db.batch([
    db.prepare('SELECT pos_user_id, employee_name, team, department, department_id FROM hr_pos_team'),
    db.prepare('SELECT id, name, parent_id FROM hr_departments'),
    db.prepare(`SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE pos_id IN (${POS.map(() => '?').join(',')}) GROUP BY user_id`).bind(...POS.map((p) => p.id)),
  ]);
  const people = vdPeopleMap(users.results as VdUserRow[], hr.results as VdHrRow[], depts.results as VdDeptRow[]);
  return JSON.stringify([...people.values()].filter((p) => (dept === 'khac' ? p.dept === 'Sale' || p.dept === 'CSKH' : p.dept === (dept === 'sale' ? 'Sale' : 'CSKH'))).map((p) => p.id));
}

/**
 * Đọc dem=<khoá> và các ô đi kèm (hrTeam, shift, vdDept, sellerId=__none). null = yêu cầu không gửi dem: mọi yêu cầu của trang web và của app bản 25 trở về trước.
 * `team` = bộ phận trong yêu cầu sau khi đã áp quyền, `rieng` = tài khoản chỉ được xem một bộ phận.
 */
export async function docDungSo(db: D1Database, params: URLSearchParams, start: string, end: string, team: Team, group: string, rieng: boolean): Promise<DungSo | null | Response> {
  const khoa = params.get('dem');
  if (!khoa) return null;
  const cach = Object.hasOwn(CACH, khoa) ? CACH[khoa] : null;
  if (!cach) return loi('Cách đếm không hợp lệ.');
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return loi('Chọn khoảng ngày.');
  const scope = await resolveBranchUnit(params, team);
  if (scope instanceof Response) return scope;
  const unit: HrUnit | null = scope.unit, dept: Team = scope.team;
  // Tài khoản bị giới hạn (một bộ phận, hoặc Mentor / Leader) luôn theo luật hẹp như danh sách cũ.
  const gioiHan = rieng || scopeTeams() !== null, counted = gioiHan || !cach.duNguoi || !unit;
  const nguoi = (cot: string) => teamFilter(cot, dept, counted, unit);
  const sellerId = (params.get('sellerId') ?? '').slice(0, 100), where: string[] = [], binds: (string | number)[] = [];
  if (cach.dk) where.push(cach.dk);
  let demSdt = "COUNT(DISTINCT pos_id||':'||NULLIF(phone,''))";

  if (khoa === 'data-cap') {
    // Người đang phụ trách khách có thể khác người bán trên đơn đầu tiên: tài khoản bị giới hạn vẫn chỉ mở được đơn của người bán trong phạm vi mình.
    const cua = sellerId === '__none' ? " AND NULLIF(c.seller_id,'') IS NULL" : sellerId ? ' AND c.seller_id=?' : '';
    if (sellerId && sellerId !== '__none') binds.push(sellerId);
    where.push(`EXISTS (SELECT 1 FROM customer_stats c WHERE c.id=${DON}.pos_id||':'||${DON}.phone AND c.first_assigned_at=${DON}.seller_assigned_at${cua}${nguoi('c.seller_id')})`,
      // Một SĐT có hai đơn giao cùng giờ thì chỉ lấy một, để số dòng bằng số SĐT.
      `NOT EXISTS (SELECT 1 FROM ${DON} x INDEXED BY idx_raw_orders_phone WHERE x.pos_id=${DON}.pos_id AND x.phone=${DON}.phone AND x.seller_assigned_at=${DON}.seller_assigned_at AND x.id<${DON}.id)`);
    if (gioiHan && nguoi('seller_id')) where.push(nguoi('seller_id').slice(5));
    return { cot: cach.cot, demSdt, where, binds };
  }

  if (nguoi('seller_id')) where.push(nguoi('seller_id').slice(5));
  else if (cach.tinh && !sellerId) where.push(countedFilter('seller_id').slice(5));
  if (khoa === 'chot-don-cu') { where.push('created_at<?'); binds.push(vnRangeUtc(start, start).startUtc); }

  if (khoa === 'trong-ca') {
    const ca = await khungCa(params.get('shift') ?? 'day');
    if (!ca) return loi('Ca không hợp lệ.');
    if (ca(DON)) where.push(ca(DON).slice(5));
    // Số nhận tính cho người bán của đơn. Số chốt tính cho người chốt nếu người đó cũng có đơn của SĐT này trong khung, không thì cho người bán.
    const { startUtc, endUtc } = vnRangeUtc(start, end), chot = `COALESCE(${DON}.first_confirmed_by,${DON}.seller_id)`;
    const huong = group !== 'closed' ? `${DON}.seller_id` : `CASE WHEN EXISTS (SELECT 1 FROM ${DON} r INDEXED BY idx_raw_orders_phone WHERE r.pos_id=${DON}.pos_id AND r.phone=${DON}.phone AND r.seller_id=${chot}
      AND r.status_code<>7 AND r.created_at>=${chu(startUtc)} AND r.created_at<${chu(endUtc)}${ca('r')}${nguoi('r.seller_id')}) THEN ${chot} ELSE ${DON}.seller_id END`;
    if (sellerId) { where.push(`${huong}=?`); binds.push(sellerId); }
    demSdt = `COUNT(DISTINCT pos_id||':'||phone||':'||${huong})`;
    return { cot: cach.cot, demSdt, where, binds };
  }

  if (sellerId === '__none') where.push("NULLIF(seller_id,'') IS NULL");
  else if (sellerId) { where.push('seller_id=?'); binds.push(sellerId); }
  const vd = params.get('vdDept');
  if (vd) {
    if (khoa !== 'chuyen-di' || (vd !== 'sale' && vd !== 'cskh' && vd !== 'khac')) return loi('Bộ phận không hợp lệ.');
    where.push(vd === 'khac' ? "(NULLIF(seller_id,'') IS NULL OR seller_id NOT IN (SELECT value FROM json_each(?)))" : 'seller_id IN (SELECT value FROM json_each(?))');
    binds.push(await nguoiVanDon(db, vd));
  }
  return { cot: cach.cot, demSdt, where, binds };
}
