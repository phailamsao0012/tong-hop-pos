// Đọc đơn cho khối "Thời gian chờ Vận đơn xác nhận" (cách tính ở lib/reports/cho-xac-nhan.ts). Chỉ đọc bảng đã đồng bộ, không gọi Pancake.
// Đơn thuộc kỳ theo ngày vào Chờ xác nhận hoặc Đã xác nhận lần đầu (first_closed_at), cùng gốc với "Đơn vào Chờ xác nhận" của trang.
import { vnRangeUtc } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { unitSubquery, type HrUnit } from '@/lib/teams/team';
import { vdPeopleMap, type VdDeptRow, type VdHrRow, type VdUserRow } from '@/lib/reports/van-don-report';
import { CHO_KEY, choBang, choDanhSach, choMotDon, docCho, type ChoBang, type ChoCaiDat, type ChoChieu, type ChoDon, type ChoNhom, type ChoRow } from '@/lib/reports/cho-xac-nhan';

export type ChoBaoCao = ChoBang & { /** Đơn đã đi tiếp mà không có giờ vào Chờ xác nhận hay Đã xác nhận, xếp theo ngày tạo. */ khongGio: number; luc: string };
export type ChoDonHien = Omit<ChoDon, 'sale' | 'vd'> & { sale: string; vd: string };
const TRANG = 20;

async function docDon(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, now: number) {
  const { startUtc, endUtc } = vnRangeUtc(start, end), ph = posIds.map(() => '?').join(',');
  const unitSql = unit ? ` AND o.seller_id IN ${unitSubquery(unit, false)}` : '';
  const [orders, khongGio, hr, depts, users, cai] = await db.batch([
    db.prepare(`SELECT o.id, o.source_order_id AS order_id, o.pos_id, o.status_code, o.seller_id, o.status_history_json AS history FROM raw_pos_orders o
      WHERE o.pos_id IN (${ph}) AND o.first_closed_at>=? AND o.first_closed_at<? AND o.status_code NOT IN (0,7)${unitSql}`).bind(...posIds, startUtc, endUtc),
    db.prepare(`SELECT COUNT(*) AS n FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.created_at>=? AND o.created_at<? AND o.status_code NOT IN (0,6,7) AND o.first_closed_at IS NULL${unitSql}`).bind(...posIds, startUtc, endUtc),
    db.prepare('SELECT pos_user_id, employee_name, team, department, department_id FROM hr_pos_team'),
    db.prepare('SELECT id, name, parent_id FROM hr_departments'),
    // Mọi POS: người Vận đơn có thể đứng tên ở POS khác với POS của đơn.
    db.prepare('SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users GROUP BY user_id'),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(CHO_KEY),
  ]);
  const people = vdPeopleMap(users.results as VdUserRow[], hr.results as VdHrRow[], depts.results as VdDeptRow[]);
  const caiDat = docCho((cai.results[0] as { value?: string } | undefined)?.value);
  const dons = (orders.results as ChoRow[]).map((r) => choMotDon(r, people, caiDat, now));
  return { dons, people, caiDat, khongGio: Number((khongGio.results[0] as { n?: number } | undefined)?.n ?? 0) };
}
const tenPos = new Map<string, string>(POS.map((p) => [p.id, p.name]));

export async function choReport(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, now = Date.now()): Promise<ChoBaoCao> {
  const { dons, people, caiDat, khongGio } = await docDon(db, posIds, start, end, unit, now);
  return { ...choBang(dons, (chieu, ma) => chieu === 'pos' ? tenPos.get(ma) ?? ma : people.get(ma)?.name ?? 'Người không còn trên Pancake', caiDat), khongGio, luc: new Date(now).toISOString() };
}

/** Một trang đơn của số vừa bấm: chỉ mã đơn, tên người làm, giờ; không trả khách, số điện thoại hay tiền. */
export async function choDon(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, loc: { nhom: ChoNhom; qua?: boolean; chieu?: ChoChieu; ma?: string }, offset: number, now = Date.now()): Promise<{ tong: number; dons: ChoDonHien[] }> {
  const { dons, people, caiDat } = await docDon(db, posIds, start, end, unit, now);
  const l = choDanhSach(dons, loc, caiDat.nguong), ten = (id: string) => id ? people.get(id)?.name ?? 'Người không còn trên Pancake' : '';
  return { tong: l.length, dons: l.slice(offset, offset + TRANG).map((d) => ({ ...d, pos: tenPos.get(d.pos) ?? d.pos, sale: ten(d.sale), vd: ten(d.vd) })) };
}

export async function luuCho(db: D1Database, caiDat: ChoCaiDat, at: string) {
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(CHO_KEY, JSON.stringify(caiDat), at).run();
}
