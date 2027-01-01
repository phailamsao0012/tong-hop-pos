// Đọc số cho bảng "Chi tiết theo người" (cách tính ở lib/reports/van-don-chi-tiet.ts). Hai câu gộp đi theo chỉ mục có sẵn, chỉ đọc.
import { vnRangeUtc } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { nameSuffixDept, unitSubquery, type HrUnit } from '@/lib/teams/team';
import { SENT_ESTIMATED_KEY } from '@/lib/reports/stats';
import { estimatedIn } from '@/lib/reports/van-don-report';
import { DOI_KEY, docKhoDoi, traDoi, type DongDoi } from '@/lib/teams/doi-bo-phan';
import { CT_BO_PHAN, CT_TRANG_THAI, KHONG_NGUOI, chiTietBang, duAnMacDinh, theoNgayGui, type CtBang, type CtBoPhan, type CtCot, type CtRow } from '@/lib/reports/van-don-chi-tiet';

const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
export type CtBaoCao = CtBang & { ky: { start: string; end: string }; /** Đơn thiếu giờ gửi trên Pancake trong các tháng của kỳ, ngày gửi là ước tính. */ guiUocTinh: number; /** false: chưa điền đủ ngày gửi cho đơn cũ, chuyển đi tạm tính theo ngày vào Chờ xác nhận. */ theoNgayGui: boolean; /** Tên các POS đang cộng. */ posTinh: string[] };
type Nguoi = { pos_id: string; user_id: string; name: string | null; dept: string | null };
const tenPos = new Map<string, string>(POS.map((p) => [p.id, p.name]));

function pham(posIds: string[], start: string, end: string, unit: HrUnit | null) {
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  return { dau: startUtc, cuoi: endUtc, ph: posIds.map(() => '?').join(','), unitSql: unit ? ` AND o.seller_id IN ${unitSubquery(unit, false)}` : '' };
}
/** Bộ phận theo hậu tố tên Pancake ở đúng POS của đơn; POS đó không có tên thì lấy tên ở POS khác. */
const NGUOI = `SELECT pos_id, user_id, name, ${nameSuffixDept()} AS dept FROM pos_users`;
function danhBa(rows: Nguoi[]) {
  const theoPos = new Map(rows.map((r) => [`${r.pos_id}|${r.user_id}`, r])), chung = new Map<string, Nguoi>();
  for (const r of rows) { const c = chung.get(r.user_id); if (!c || (!c.dept && r.dept)) chung.set(r.user_id, r); }
  const tim = (pos: string | null, id: string) => { const o = pos ? theoPos.get(`${pos}|${id}`) : undefined; return o?.dept ? o : chung.get(id) ?? o; };
  return { dept: (pos: string, id: string | null) => id ? tim(pos, id)?.dept ?? null : null, ten: (pos: string | null, id: string) => tim(pos, id)?.name || 'Người không còn trên Pancake' };
}

/** Ngày lên đơn (giờ VN), chỉ lấy cho người có trong bảng Đổi bộ phận để các dòng khác vẫn gộp gọn. */
const ngayLen = (ds: readonly DongDoi[]) => ({
  sql: ds.length ? `CASE WHEN o.seller_id IN (SELECT value FROM json_each(?)) THEN substr(datetime(COALESCE(o.first_closed_at,o.created_at),'+7 hours'),1,10) END` : 'NULL',
  bien: ds.length ? [JSON.stringify([...new Set(ds.map((d) => d.nguoi))])] : [],
});
const gopSql = (db: D1Database, cot: string, ph: string, unitSql: string, ngay: ReturnType<typeof ngayLen>, bien: string[]) => db.prepare(`SELECT o.pos_id, o.seller_id, o.status_code, ${ngay.sql} AS ngay, COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders o
    WHERE o.pos_id IN (${ph}) AND o.${cot}>=? AND o.${cot}<? AND o.status_code NOT IN (0,7)${unitSql} GROUP BY 1, 2, 3, 4`).bind(...ngay.bien, ...bien);
const docDs = async (db: D1Database) => docKhoDoi((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DOI_KEY).first<{ value?: string }>())?.value).ds;
type RowNgay = CtRow & { ngay: string | null };
/** Xếp mỗi dòng gộp vào bộ phận, dự án: bảng Đổi bộ phận trước, chưa ghi thì theo hậu tố tên. */
function xep<T extends { pos_id: string; seller_id: string | null; ngay: string | null }>(rows: readonly T[], ba: ReturnType<typeof danhBa>, ds: readonly DongDoi[]) {
  const tra = traDoi(ds);
  return rows.map((x) => { const d = tra(x.seller_id, x.ngay); return { ...x, dept: d?.dong ? d.dong.boPhan : ba.dept(x.pos_id, x.seller_id), du_an: d?.dong?.duAn ?? null, ...(d ? { quang: d.nhan } : {}) }; });
}

export async function chiTietReport(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, bySent: boolean): Promise<CtBaoCao> {
  const { dau, cuoi, ph, unitSql } = pham(posIds, start, end, unit);
  const ds = await docDs(db), gop = (cot: string) => gopSql(db, cot, ph, unitSql, ngayLen(ds), [...posIds, dau, cuoi]);
  const [gui, len, nguoi, uoc] = await db.batch([
    gop(bySent ? 'first_sent_at' : 'first_closed_at'), gop('first_closed_at'), db.prepare(NGUOI), db.prepare('SELECT value FROM app_settings WHERE key=?').bind(SENT_ESTIMATED_KEY),
  ]);
  const ba = danhBa(nguoi.results as Nguoi[]), gan = (r: D1Result) => xep(r.results as RowNgay[], ba, ds);
  return {
    ky: { start, end }, posTinh: POS.filter((p) => posIds.includes(p.id)).map((p) => p.name), theoNgayGui: bySent, guiUocTinh: bySent ? estimatedIn(uoc.results[0] as { value?: string } | undefined, start, end) : 0,
    ...chiTietBang(gan(gui), gan(len), ba.ten, (id) => tenPos.get(id) ?? id, POS.map((p) => p.id)),
  };
}

export type CtDon = { id: string; orderId: string; pos: string; nguoi: string; status: number; tien: number; luc: string };
const TRANG = 50;
/** Danh sách đơn của một số vừa bấm: cột, bộ phận (hoặc `ngoai` = không thuộc Sale, CSKH), và nếu có thì POS (nằm trong posIds), dự án chính và người. Không trả khách hay số điện thoại. */
export async function chiTietDon(db: D1Database, posIds: string[], start: string, end: string, unit: HrUnit | null, bySent: boolean, loc: { cot: CtCot; bp: CtBoPhan | 'ngoai'; nguoi: string | null; /** Chỉ người có dự án chính này (chế độ Theo dự án chính). */ duAn?: string | null }, offset: number): Promise<{ tong: number; don: CtDon[] }> {
  const { dau, cuoi, ph, unitSql } = pham(posIds, start, end, unit), cot = bySent && theoNgayGui(loc.cot) ? 'first_sent_at' : 'first_closed_at', tt = CT_TRANG_THAI[loc.cot];
  const ds = await docDs(db), ngay = ngayLen(ds), dem = { sql: 'NULL', bien: [] };
  const ai = loc.nguoi === KHONG_NGUOI ? ' AND o.seller_id IS NULL' : loc.nguoi ? ' AND o.seller_id=?' : loc.bp === 'ngoai' ? '' : ' AND o.seller_id IS NOT NULL';
  const [don, nguoi, ...gop] = await db.batch([
    db.prepare(`SELECT o.id, o.source_order_id AS order_id, o.pos_id, o.seller_id, o.status_code, ${NET} AS net, o.${cot} AS luc, ${ngay.sql} AS ngay FROM raw_pos_orders o
      WHERE o.pos_id IN (${ph}) AND o.${cot}>=? AND o.${cot}<? AND ${tt ? `o.status_code IN (${tt.join(',')})` : 'o.status_code NOT IN (0,7)'}${ai}${unitSql} ORDER BY o.${cot} DESC, o.id`)
      .bind(...ngay.bien, ...posIds, dau, cuoi, ...(loc.nguoi && loc.nguoi !== KHONG_NGUOI ? [loc.nguoi] : [])),
    db.prepare(NGUOI),
    // Dự án chính của người chưa ghi ở bảng Đổi bộ phận phải tính trên cùng số đơn với bảng.
    ...(loc.duAn ? [bySent ? 'first_sent_at' : 'first_closed_at', 'first_closed_at'].map((c) => gopSql(db, c, ph, unitSql, dem, [...posIds, dau, cuoi])) : []),
  ]);
  const ba = danhBa(nguoi.results as Nguoi[]), macDinh = loc.duAn ? duAnMacDinh(gop.flatMap((r) => r.results as CtRow[]), POS.map((p) => p.id)) : null;
  const l = xep(don.results as { id: string; order_id: string; pos_id: string; seller_id: string | null; status_code: number; net: number; luc: string; ngay: string | null }[], ba, ds)
    .filter((o) => (loc.bp === 'ngoai' ? !o.seller_id || !CT_BO_PHAN.some((b) => b.ma === o.dept) : o.dept === loc.bp) && (!macDinh || (o.du_an ?? macDinh.get(o.seller_id ?? '')) === loc.duAn));
  return { tong: l.length, don: l.slice(offset, offset + TRANG).map((o) => ({ id: o.id, orderId: o.order_id, pos: tenPos.get(o.pos_id) ?? o.pos_id, nguoi: o.seller_id ? ba.ten(o.pos_id, o.seller_id) : 'Không ghi người lên', status: o.status_code, tien: o.net, luc: o.luc })) };
}
