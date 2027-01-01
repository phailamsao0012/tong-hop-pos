// Ai có lương trong tháng và mức lương đang áp cho từng người (người, nhóm, văn phòng, team). Một chỗ tính cho trang Lương và cho KPI công ty
// (01/01/2027: KPI công ty của một người = mốc nhận đủ 100% lương cơ bản của người đó).
import { POS } from '@/lib/shared/report-model';
import { COUNTED, LEFT_STAFF_SQL, khoaPhamVi, nameSuffixDept, teamSubquery } from '@/lib/teams/team';
import { parseWebTeams, officeList, WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { readLuongSettings, type CaiDatLuong } from '@/lib/luong/cai-dat';
import { goiYCoCheLyDo, maVanPhong, type BoPhanLuong, type DoanhSoPos, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { mocDuLuong, mucCuaNguoi, type NguoiRieng } from '@/lib/luong/muc-luong';

export const THU_TU_POS = POS.map((p) => p.id) as string[];
export const lastDay = (thang: string) => new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** Chi nhánh ghi sau hậu tố tên ("Lan SALE TN", "Hà CSKH HN"): chỉ dùng khi không có team web tổng hay hồ sơ nhân sự. */
const vanPhongTheoTen = (name: string) => {
  const w = ` ${name.split('(')[0].replaceAll(/[-_]/g, ' ').trim()} `.toLowerCase();
  return / (sale|sales|cskh) tn /.test(w) ? 'Thái Nguyên' : / (sale|sales|cskh) hn /.test(w) ? 'Hà Nội' : null;
};

type Nguoi = { boPhan: BoPhanLuong; daNghi: boolean; theoPos: DoanhSoPos[]; /** Doanh số chốt mọi POS. */ chot: number };

/** Đọc mọi POS của tháng: người Sale, CSKH (kể cả đã nghỉ còn doanh số), tên, team, văn phòng và mức lương đang áp. */
export async function docMucNguoi(db: D1Database, thang: string, caiDat: CaiDatLuong, nguoi: NguoiRieng) {
  const start = `${thang}-01`, end = lastDay(thang);
  const phAll = THU_TU_POS.map(() => '?').join(',');
  // Theo chỉ mục (pos_id, day): pos_id IN (mọi mã) + khoảng ngày của một tháng.
  const agg = 'SELECT seller_id AS id, pos_id, SUM(received_net) AS net, SUM(received_orders) AS orders, SUM(orders) AS created, SUM(closed_net) AS closed FROM stats_daily';
  const where = `pos_id IN (${phAll}) AND day>=? AND day<=?`;
  const byDept = (dept: BoPhanLuong) => db.prepare(`${agg} WHERE ${where} AND seller_id IN ${teamSubquery(dept)} GROUP BY seller_id, pos_id`).bind(...THU_TU_POS, start, end);
  const nguoiCua = (dept: BoPhanLuong) => db.prepare(`SELECT DISTINCT user_id AS id FROM pos_users WHERE user_id IN ${teamSubquery(dept)}`);
  const [sale, cskh, nghi, sync, dsSale, dsCskh] = await db.batch([
    byDept('sale'), byDept('cskh'),
    // Người đã nghỉ (teamSubquery bỏ họ): vẫn còn hoa hồng các đơn đã nhận trong tháng. Bộ phận xét ở bước sau.
    db.prepare(`${agg} WHERE ${where} AND seller_id IN (${LEFT_STAFF_SQL}) GROUP BY seller_id, pos_id`).bind(...THU_TU_POS, start, end),
    db.prepare(`SELECT MIN(last_sync_at) AS at FROM pos_shops WHERE id IN (${phAll})`).bind(...THU_TU_POS),
    nguoiCua('sale'), nguoiCua('cskh'),
  ]);
  type Agg = { id: string; pos_id: string; net: number; orders: number; created: number; closed: number };
  const people = new Map<string, Nguoi>();
  const add = (id: string, boPhan: BoPhanLuong, daNghi: boolean, r: Agg) => {
    // Một người lọt cả hai bộ phận (xếp team cả hai bên): tính một lần, theo Sale.
    const cur = people.get(id);
    if (cur && (cur.boPhan !== boPhan || cur.daNghi !== daNghi)) return;
    const p: Nguoi = cur ?? { boPhan, daNghi, theoPos: [], chot: 0 };
    p.chot += Number(r.closed) || 0;
    p.theoPos.push({ posId: String(r.pos_id), doanhSo: Number(r.net) || 0, don: Number(r.orders) || 0, donTao: Number(r.created) || 0 });
    people.set(id, p);
  };
  for (const [dept, res] of [['sale', sale], ['cskh', cskh]] as const) for (const r of res.results as Agg[]) add(String(r.id), dept, false, r);
  // Bộ phận của người đã nghỉ: team bên web nhân sự (hr_pos_team), không có thì hậu tố tên; phải là người được tính doanh số (COUNTED).
  const nghiRows = (nghi.results as Agg[]).filter((r) => !people.has(String(r.id)));
  if (nghiRows.length) {
    const deptRows = await db.prepare(`SELECT user_id AS id,
        MAX((SELECT h.team FROM hr_pos_team h WHERE h.pos_user_id=pos_users.user_id AND h.team IN ('sale','cskh') LIMIT 1)) AS hr,
        MAX(${nameSuffixDept(['sale', 'cskh'])}) AS suffix, MAX(CASE WHEN ${COUNTED} THEN 1 ELSE 0 END) AS counted
      FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?)) GROUP BY user_id`).bind(JSON.stringify([...new Set(nghiRows.map((r) => String(r.id)))])).all<{ id: string; hr: string | null; suffix: string | null; counted: number }>();
    const deptOf = new Map(deptRows.results.filter((d) => Number(d.counted) === 1).map((d) => [String(d.id), d.hr === 'sale' || d.hr === 'cskh' ? d.hr : d.suffix === 'sale' || d.suffix === 'cskh' ? d.suffix : null] as const));
    for (const r of nghiRows) { const d = deptOf.get(String(r.id)); if (d) add(String(r.id), d, true, r); }
  }
  // Người đang làm chưa có đơn nào trong tháng: vẫn có lương cơ bản, nên vẫn có dòng (28/12/2026).
  for (const [dept, res] of [['sale', dsSale], ['cskh', dsCskh]] as const) for (const r of res.results as { id: string }[]) {
    if (!people.has(String(r.id))) people.set(String(r.id), { boPhan: dept, daNghi: false, theoPos: [], chot: 0 });
  }
  const ids = [...people.keys()];
  const idsJson = JSON.stringify(ids);
  const [names, hrOffice, webTeams] = await db.batch([
    db.prepare('SELECT user_id AS id, MAX(name) AS name FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?)) GROUP BY user_id').bind(idsJson),
    // Văn phòng theo web nhân sự: cùng quy tắc lọc chi nhánh ở Tổng quan (lib/teams/branch.ts): team chính, không có team thì văn phòng hồ sơ.
    db.prepare(`SELECT t.pos_user_id AS id, MAX(o.name) AS office FROM hr_pos_team t
        LEFT JOIN hr_departments d ON d.id=t.department_id AND d.kind='team'
        LEFT JOIN hr_employees e ON e.id=t.employee_id
        JOIN hr_offices o ON o.id = CASE WHEN d.id IS NOT NULL THEN d.office_id ELSE e.office_id END
      WHERE t.pos_user_id IN (SELECT value FROM json_each(?)) GROUP BY t.pos_user_id`).bind(idsJson),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY),
  ]);
  const nameOf = new Map((names.results as { id: string; name: string | null }[]).map((r) => [String(r.id), (r.name ?? '').trim()]));
  const hrOf = new Map((hrOffice.results as { id: string; office: string | null }[]).map((r) => [String(r.id), r.office]));
  // Văn phòng theo team chia trên web tổng (Cài đặt → Chia team): chỉ lấy khi team ghi đúng một văn phòng. Dùng chọn lương cơ bản theo văn phòng (29/12/2026), không dùng xếp nhóm.
  const webOf = new Map<string, string>(), teamOf = new Map<string, { id: string; ten: string; so: number }>();
  const dsTeam = parseWebTeams((webTeams.results[0] as { value?: string } | undefined)?.value);
  for (const t of dsTeam) {
    // Mức theo team (30/12/2026): người ở nhiều team lấy team đầu tiên theo thứ tự Chia team.
    for (const m of new Set(t.memberIds)) { const c = teamOf.get(m); if (c) c.so++; else teamOf.set(m, { id: t.id, ten: t.name, so: 1 }); }
    const offices = officeList(t.office);
    if (offices.length === 1) for (const m of t.memberIds) if (!webOf.has(m)) webOf.set(m, offices[0]);
  }
  const muc = new Map(ids.map((id) => {
    const p = people.get(id)!, g = goiYCoCheLyDo(p.boPhan, p.theoPos, caiDat.posDuAn, THU_TU_POS), rieng = nguoi[id];
    const ma = rieng?.coChe ?? g.ma, web = maVanPhong(webOf.get(id)), hr = maVanPhong(hrOf.get(id)), byName = maVanPhong(vanPhongTheoTen(nameOf.get(id) ?? '')), tay = rieng?.vanPhong ?? null;
    const vp = web ?? hr ?? byName ?? tay, vpNguon = web ? 'team-web' : hr ? 'nhan-su' : byName ? 'ten' : tay ? 'tay' : null;
    const team = teamOf.get(id) ?? null;
    return [id, { g, ma, rieng, vp, vpNguon, team, m: mucCuaNguoi(caiDat, ma, rieng, vp, team && caiDat.team?.[team.id]) }] as const;
  }));
  return { people, nameOf, dsTeam, muc, tinhDenLuc: (sync.results[0] as { at: string | null } | undefined)?.at ?? null };
}

/** Mốc nhận đủ 100% lương cơ bản của một người; `duPhong`: nhóm dùng khi tháng chưa có đơn nên trang Lương chưa xếp được nhóm. */
export type MocLuong = { ids: string[]; cua: (id: string, duPhong: MaCoChe | null) => number | null };
const GIU = 60_000, kho = new WeakMap<D1Database, Map<string, { khoa: string; luc: number; v: Promise<MocLuong> }>>();
/** null = tháng này không ai đặt mốc tiền. Hàm KPI gọi nhiều lần mỗi trang nên giữ một phút; đổi cài đặt lương thì đọc lại ngay.
 *  Danh sách người theo phạm vi xem, nên giữ riêng từng phạm vi. */
export async function docMocLuong(db: D1Database, thang: string): Promise<MocLuong | null> {
  const { caiDat, nguoi } = await readLuongSettings(db, thang), chu = JSON.stringify([thang, caiDat.coChe, caiDat.team, caiDat.posDuAn, nguoi]);
  if (!chu.includes('"xet":"tien"')) return null;
  let cua = kho.get(db);
  if (!cua) kho.set(db, cua = new Map());
  const giu = cua, o = `${thang}|${khoaPhamVi()}`;
  for (const [k, x] of giu) if (Date.now() - x.luc >= GIU) giu.delete(k);
  const co = giu.get(o);
  if (co && co.khoa === chu && Date.now() - co.luc < GIU) return co.v;
  const v = docMucNguoi(db, thang, caiDat, nguoi).then(({ muc, people }): MocLuong => ({
    ids: [...muc.keys()].filter((id) => !people.get(id)!.daNghi),
    cua: (id, duPhong) => {
      const x = muc.get(id);
      if (!x) return null;
      const m = x.ma || !duPhong ? x.m : mucCuaNguoi(caiDat, duPhong, x.rieng, x.vp, x.team && caiDat.team?.[x.team.id]);
      return mocDuLuong(m.luongCoBan, m.kpi);
    },
  }));
  giu.set(o, { khoa: chu, luc: Date.now(), v });
  v.catch(() => { if (giu.get(o)?.v === v) giu.delete(o); });
  return v;
}
