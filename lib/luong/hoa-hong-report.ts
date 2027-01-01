// Bảng lương cho Sale và CSKH trong một tháng (mục Lương, anh Vũ duyệt 30/11/2026; theo dự án từ 06/12/2026; bảng sửa ngay, lương cơ bản
// theo KPI, mức riêng từng người từ 28/12/2026). Luật ở lib/luong/hoa-hong-rules.ts và lib/luong/muc-luong.ts.
// Doanh số = "doanh thu đã nhận" (received_net của stats_daily): trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền, theo ngày
// tạo đơn như mọi số doanh thu trên web. Kỳ: ngày 1 tới hết ngày cuối tháng. LUÔN cộng mọi POS (28/12/2026): lương một tháng chỉ có một số,
// không đổi theo nút chọn POS.
// Người được tính: Sale / CSKH theo đúng bộ lọc bộ phận của Tổng quan (teamSubquery: hậu tố tên SALE / CSKH, người đã xếp team, "Vẫn tính";
// bỏ người web nhân sự ghi đã nghỉ), nên tổng doanh số của người đang làm khớp "DT đã nhận" của Sale + CSKH cùng tháng ở Tổng quan khi chọn đủ POS.
// Người đã nghỉ (30/11/2026, Đầu não): vẫn có dòng (gắn "đã nghỉ") nếu còn doanh số đã nhận trong tháng, bộ phận theo team web nhân sự
// hoặc hậu tố tên; không sửa teamSubquery dùng chung.
// Đọc: một câu gộp theo (người, POS) trên stats_daily cho mỗi bộ phận, theo chỉ mục (pos_id, day). Không đọc bảng đơn gốc: bảng tính sẵn chưa
// dựng xong theo ngày tạo đơn thì trả chuaSanSang, không tính.
import { POS } from '@/lib/shared/report-model';
import { COUNTED, LEFT_STAFF_SQL, nameSuffixDept, teamSubquery } from '@/lib/teams/team';
import { parseWebTeams, officeList, WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { staffTenure } from '@/lib/teams/tenure';
import { revenueStatsReady } from '@/lib/reports/stats';
import { readLuongSettings, type CaiDatLuong } from '@/lib/luong/cai-dat';
import {
  MA_CO_CHE, TEN_CO_CHE, TONG_LUONG_CONG_THUC, apTiLeRieng, giaiDoanCuaThang, goiYCoCheLyDo, maVanPhong, posChinhTu, tinhHoaHong,
  type BoPhanLuong, type CoChe, type DoanhSoPos, type DuAn, type GiaiDoan, type KetQuaHoaHong, type KpiLuong, type LyDoGoiY, type MaCoChe, type MaVanPhong, type MucTeam, type PosDuAn,
} from '@/lib/luong/hoa-hong-rules';
import { conDonDangGiao, coRieng, mocDat, mucCuaNguoi, xetDaNhan, tinhLuongCoBan, tinhMocTien, type KetQuaCoBan, type Moc, type RiengNguoi } from '@/lib/luong/muc-luong';
import { kpiTheoThang } from '@/lib/luong/kpi-dat';

export const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const THU_TU_POS = POS.map((p) => p.id) as string[];

export type DongHoaHong = {
  id: string; ten: string; boPhan: BoPhanLuong;
  /** Web nhân sự ghi đã nghỉ: vẫn có dòng nếu còn doanh số đã nhận trong tháng (vẫn nợ hoa hồng). */
  daNghi: boolean;
  /** POS chính trong tháng (doanh số đã nhận lớn nhất trên mọi POS): ngoài 4 dự án thì chưa xếp. */
  posChinh: string | null;
  /** Văn phòng đang tính lương cơ bản; null = chưa rõ, dùng mức chung của nhóm. vanPhongNguon 'tay' = chủ hệ thống chọn vì không nguồn nào biết. */
  vanPhong: MaVanPhong | null; vanPhongNguon: 'team-web' | 'nhan-su' | 'ten' | 'tay' | null;
  /** Team chia trên web đang áp (team đầu tiên có người này); null = không ở team nào. nhieuTeam: có tên ở hơn một team. */
  team: { id: string; ten: string } | null; nhieuTeam: boolean;
  /** Cơ chế đang tính (gán tay nếu có, không thì gợi ý); null = chưa xếp dự án, hoa hồng chưa tính. goiY = cơ chế gợi ý; ganTay = đang theo gán tay. */
  coChe: MaCoChe | null; goiY: MaCoChe | null; ganTay: boolean;
  /** Dự án gợi ý (doanh số lớn nhất tháng) hoặc chưa xếp. */
  lyDoGoiY: LyDoGoiY; duAnGoiY: DuAn | null;
  /** Doanh số giao thành công theo dự án trong tháng (mọi POS, không theo bộ lọc), để khung chi tiết ghi lý do xếp. */
  theoDuAn: { duAn: DuAn; doanhSo: number }[];
  /** Cơ chế đã có bậc trong cài đặt chưa; chưa có (hoặc chưa xếp dự án) thì mọi số tiền là 0. */
  coCaiDat: boolean;
  ngayVaoLam: string | null; giaiDoan: GiaiDoan; chuaRoNgayVao: boolean;
  doanhSo: number; donDaNhan: number;
  /** Doanh số theo từng POS (để mở danh sách đơn đúng POS). */
  theoPos: { posId: string; doanhSo: number; don: number }[];
  /** Một % riêng cho mọi doanh số (09/12/2026), thay % của mốc; null = theo mốc. */ phanTramRieng: number | null;
  /** Mốc hoa hồng đang áp (của nhóm hoặc riêng) và vị trí mốc chứa doanh số. */ moc: Moc[]; mocDat: number | null;
  /** Mức xét KPI đang áp và lương cơ bản được nhận. */ mucKpi: KpiLuong; coBan: KetQuaCoBan;
  /** Phần đặt riêng của người này; null = theo nhóm hoàn toàn. */ rieng: RiengNguoi | null; coRieng: boolean;
  /** Tổng lương = lương cơ bản được nhận + hoa hồng + thưởng. (`tong` = hoa hồng + thưởng.) */ tongLuong: number;
  /** Đang làm nhưng chưa có đơn nào trong tháng: trang gom lại, chỉ hiện khi mở. */ chuaCoDon: boolean;
} & KetQuaHoaHong;

export type BaoCaoHoaHong = {
  thang: string; start: string; end: string;
  /** Tháng chưa hết: số còn đổi, KPI xét theo tiến độ tới hôm nay. */ tamTinh: boolean;
  /** Mốc tiền của tháng này xét bằng doanh số đã nhận (false: doanh số chốt, các tháng trước 12/2026). */ xetDaNhan: boolean;
  /** Chưa tới ngày 10 tháng sau: còn đơn đang giao nên lương còn đổi. */ conDangGiao: boolean;
  chuaCaiDat: boolean; chuaSanSang: boolean;
  coChe: CoChe[]; posDuAn: PosDuAn;
  /** Cài đặt còn là bản cũ chuyển lúc đọc (chưa Lưu lần nào theo dự án): cơ chế nào chép bậc từ đâu. */
  chepTu: CaiDatLuong['chepTu'];
  capNhat: CaiDatLuong['capNhat'];
  /** Bản cơ chế áp cho tháng này áp từ tháng nào (sửa ở trang Lương, 09/12/2026); null = bản gốc (mọi tháng). */
  apTu: string | null;
  rows: DongHoaHong[];
  /** Team Sale, CSKH chia trên web, cùng thứ tự Chia team, và mức đã đặt của từng team. */
  teams: TeamLuong[];
  /** Mức còn lưu của team đã xoá khỏi Chia team: không áp cho ai. */
  teamMat: { id: string; ten: string }[];
  tong: { doanhSo: number; donDaNhan: number; coBan: number; hoaHong: number; thuong: number; tong: number; tongLuong: number; nguoi: number };
  /** Dòng tổng theo từng cơ chế (đủ 8, theo thứ tự MA_CO_CHE). */
  theoCoChe: TongNhom<MaCoChe>[];
  /** Người chưa xếp dự án (POS chính ngoài 4 dự án), hoa hồng chưa tính. */
  chuaXep: TongNhom<null>;
  /** Giờ đồng bộ cũ nhất trong các POS (số tính tới lúc này). */
  tinhDenLuc: string | null;
  definitions: Record<string, string>;
};

export type TeamLuong = { id: string; ten: string; boPhan: BoPhanLuong; vanPhong: string | null; nguoi: number; muc: MucTeam | null;
  /** Lương cơ bản thấp nhất, cao nhất của người trong team theo mức chung (chưa kể mức riêng của người và của team); null = team chưa có ai. */
  chung: [number, number] | null };
export type TongNhom<I> = { id: I; ten: string; nguoi: number; doanhSo: number; coBan: number; hoaHong: number; thuong: number; tong: number; tongLuong: number };

const lastDay = (thang: string) => new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** Chi nhánh ghi sau hậu tố tên ("Lan SALE TN", "Hà CSKH HN"): chỉ dùng khi không có team web tổng hay hồ sơ nhân sự. */
const vanPhongTheoTen = (name: string) => {
  const w = ` ${name.split('(')[0].replaceAll(/[-_]/g, ' ').trim()} `.toLowerCase();
  return / (sale|sales|cskh) tn /.test(w) ? 'Thái Nguyên' : / (sale|sales|cskh) hn /.test(w) ? 'Hà Nội' : null;
};

const DINH_NGHIA: Record<string, string> = {
  tongLuong: `${TONG_LUONG_CONG_THUC}. Không gồm phụ cấp, công, phạt.`,
  coBan: 'Lương cơ bản: mức riêng của từng người, rồi mức của team, rồi mức của văn phòng (Hà Nội, Thái Nguyên) trong nhóm, rồi mức chung của nhóm; tính đủ tháng. Mốc nhận cũng lấy theo thứ tự đó, tách riêng với số lương cơ bản. Mốc doanh số: từ tháng 12/2026 xét bằng doanh số đã nhận của từng người (mọi POS, theo ngày tạo đơn, đơn giao xong sau ngày cuối tháng vẫn tính vào tháng tạo đơn); các tháng trước xét bằng doanh số chốt. Đạt từ mốc nào thì nhận % hoặc số tiền của mốc đó, không vượt lương cơ bản. Mức sàn: đạt sàn thì nhận đủ, dưới sàn đạt bao nhiêu % thì nhận bấy nhiêu % lương cơ bản, vượt sàn không thêm; có đặt tối thiểu thì nhận ít nhất số đó, không vượt lương cơ bản. Mốc % KPI: chưa đặt KPI tháng đó thì nhận đủ và có dấu nhắc.',
  team: 'Team của từng người: theo Chia team trên web. Ai ở nhiều team thì tính team đầu tiên và có dấu nhắc. Ai đổi team giữa tháng thì cả tháng tính theo team lúc xem.',
  vanPhong: 'Văn phòng của từng người: theo team chia trên web, rồi web nhân sự, rồi chữ HN, TN sau tên trên POS. Chưa rõ thì tính mức chung của nhóm và có dấu nhắc. Ai đổi văn phòng giữa tháng thì cả tháng tính theo văn phòng lúc xem.',
  kpi: 'KPI để xét lương cơ bản lấy đúng số ở trang KPI khi chọn đủ POS (doanh số chốt, tỉ lệ chốt của Sale hoặc tỉ lệ tự upsell của CSKH, số đơn chốt). Tháng chưa hết thì so với phần KPI, phần mốc phải có đến hôm nay nên là tạm tính; hết tháng so với cả tháng.',
  doanhSo: 'Doanh số giao thành công = doanh thu đã nhận: trong các đơn tính doanh thu (theo ngày tạo đơn, cùng cách Tổng quan), tổng tiền đơn đang ở Đã nhận hoặc Đã thu tiền. Luôn cộng mọi POS, từ ngày 1 tới hết ngày cuối tháng, không theo nút chọn POS.',
  hoaHong: 'Hoa hồng = % của mốc đạt được × toàn bộ doanh số giao thành công (không luỹ tiến), làm tròn tới đồng. Mốc 0% thì không có hoa hồng.',
  thuong: 'Thưởng doanh số = tiền thưởng của mốc đạt được. Thử việc theo mức thử việc thì không có thưởng.',
  giaiDoan: 'Giai đoạn theo ngày vào làm trên web (sửa tay → web nhân sự → ngày tạo tài khoản Pancake → hoạt động đầu tiên): tháng chứa ngày vào làm là thử việc tháng 1, tháng sau là thử việc tháng 2, sau đó chính thức.',
  coChe: 'Nhóm = bộ phận (Sale / CSKH) + dự án (Mycos, Gà, Lợn, Thủy sản). Dự án gợi ý = dự án có doanh số giao thành công lớn nhất của người đó trong tháng; POS thuộc dự án nào chọn ở Mức chung. Toàn bộ doanh số của người đó tính theo mốc của nhóm ấy. POS có doanh số lớn nhất không thuộc dự án nào thì chưa có nhóm, chọn nhóm ở dòng của người đó. Chọn tay thì thắng gợi ý.',
  daNghi: 'Người web nhân sự ghi đã nghỉ vẫn có dòng (gắn "đã nghỉ") nếu còn doanh số đã nhận trong tháng; Tổng quan không tính người đã nghỉ nên doanh số bảng này có thể cao hơn phần đó.',
  pham_vi: 'Tạm tính từ đơn khách đã nhận trên POS. Đơn tạo trong tháng chưa giao xong thì chưa tính. Số cuối cùng do kế toán chốt.',
};

/** Bảng lương tháng `thang` (yyyy-mm) trên MỌI POS. `today` (yyyy-mm-dd, giờ VN) để chọn ngày vào làm và tiến độ KPI. */
export async function hoaHongReport(db: D1Database, thang: string, today: string): Promise<BaoCaoHoaHong> {
  if (!THANG_RE.test(thang)) throw new Error('Tháng không hợp lệ.');
  const valid = POS.map((p) => p.id) as string[];
  const start = `${thang}-01`, end = lastDay(thang);
  const { caiDat, nguoi, apTu } = await readLuongSettings(db, thang);
  const cong = (list: DongHoaHong[], f: (r: DongHoaHong) => number) => list.reduce((s, r) => s + f(r), 0);
  const nhom = <I,>(id: I, ten: string, list: DongHoaHong[]): TongNhom<I> => ({
    id, ten, nguoi: list.length, doanhSo: cong(list, (r) => r.doanhSo), coBan: cong(list, (r) => r.coBan.tien), hoaHong: cong(list, (r) => r.hoaHong),
    thuong: cong(list, (r) => r.thuong), tong: cong(list, (r) => r.tong), tongLuong: cong(list, (r) => r.tongLuong),
  });
  const tenCoChe = (id: MaCoChe) => caiDat.coChe.find((c) => c.id === id)?.ten ?? TEN_CO_CHE[id];
  const theoCoChe = (rows: DongHoaHong[]) => MA_CO_CHE.map((id) => nhom(id, tenCoChe(id), rows.filter((r) => r.coChe === id)));
  const base: BaoCaoHoaHong = {
    thang, start, end, tamTinh: today <= end, xetDaNhan: xetDaNhan(thang), conDangGiao: conDonDangGiao(thang, today), chuaCaiDat: !caiDat.coChe.length, chuaSanSang: false,
    coChe: caiDat.coChe, posDuAn: caiDat.posDuAn, chepTu: caiDat.chepTu, capNhat: caiDat.capNhat, apTu, rows: [], teams: [], teamMat: [],
    tong: { doanhSo: 0, donDaNhan: 0, coBan: 0, hoaHong: 0, thuong: 0, tong: 0, tongLuong: 0, nguoi: 0 }, theoCoChe: theoCoChe([]), chuaXep: nhom(null, 'Chưa có nhóm', []), tinhDenLuc: null,
    definitions: DINH_NGHIA,
  };
  // Chưa nhập bậc: không tính gì (trang hiện "Chưa nhập bậc hoa hồng").
  if (base.chuaCaiDat) return base;
  if (!(await revenueStatsReady(db))) return { ...base, chuaSanSang: true };

  const phAll = valid.map(() => '?').join(',');
  // Theo chỉ mục (pos_id, day): pos_id IN (mọi mã) + khoảng ngày của một tháng.
  const agg = 'SELECT seller_id AS id, pos_id, SUM(received_net) AS net, SUM(received_orders) AS orders, SUM(orders) AS created, SUM(closed_net) AS closed FROM stats_daily';
  const where = `pos_id IN (${phAll}) AND day>=? AND day<=?`;
  const byDept = (dept: BoPhanLuong) => db.prepare(`${agg} WHERE ${where} AND seller_id IN ${teamSubquery(dept)} GROUP BY seller_id, pos_id`).bind(...valid, start, end);
  const nguoiCua = (dept: BoPhanLuong) => db.prepare(`SELECT DISTINCT user_id AS id FROM pos_users WHERE user_id IN ${teamSubquery(dept)}`);
  const [sale, cskh, nghi, sync, dsSale, dsCskh] = await db.batch([
    byDept('sale'), byDept('cskh'),
    // Người đã nghỉ (teamSubquery bỏ họ): vẫn còn hoa hồng các đơn đã nhận trong tháng. Bộ phận xét ở bước sau.
    db.prepare(`${agg} WHERE ${where} AND seller_id IN (${LEFT_STAFF_SQL}) GROUP BY seller_id, pos_id`).bind(...valid, start, end),
    db.prepare(`SELECT MIN(last_sync_at) AS at FROM pos_shops WHERE id IN (${phAll})`).bind(...valid),
    nguoiCua('sale'), nguoiCua('cskh'),
  ]);
  type Agg = { id: string; pos_id: string; net: number; orders: number; created: number; closed: number };
  type Nguoi = { boPhan: BoPhanLuong; daNghi: boolean; theoPos: DoanhSoPos[]; /** Doanh số chốt mọi POS. */ chot: number };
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
  const tenure = await staffTenure(db, today).catch(() => ({} as Awaited<ReturnType<typeof staffTenure>>));

  const muc = new Map(ids.map((id) => {
    const p = people.get(id)!, g = goiYCoCheLyDo(p.boPhan, p.theoPos, caiDat.posDuAn, THU_TU_POS), rieng = nguoi[id];
    const ma = rieng?.coChe ?? g.ma, web = maVanPhong(webOf.get(id)), hr = maVanPhong(hrOf.get(id)), byName = maVanPhong(vanPhongTheoTen(nameOf.get(id) ?? '')), tay = rieng?.vanPhong ?? null;
    const vp = web ?? hr ?? byName ?? tay, vpNguon = web ? 'team-web' : hr ? 'nhan-su' : byName ? 'ten' : tay ? 'tay' : null;
    const team = teamOf.get(id) ?? null;
    return [id, { g, ma, rieng, vp, vpNguon, team, m: mucCuaNguoi(caiDat, ma, rieng, vp, team && caiDat.team?.[team.id]) }] as const;
  }));
  // Trang KPI đọc nặng hơn: chỉ đọc khi có người đang xét KPI.
  const layKpi = [...muc.values()].some(({ m }) => m.kpi.xet !== 'khong' && m.luongCoBan > 0) ? await kpiTheoThang(db, thang, today) : null;

  const rows: DongHoaHong[] = [];
  for (const [id, p] of people) {
    const theoPos = [...p.theoPos].sort((a, b) => b.doanhSo - a.doanhSo);
    const doanhSo = theoPos.reduce((s, x) => s + x.doanhSo, 0), donDaNhan = theoPos.reduce((s, x) => s + x.don, 0);
    // Người đã nghỉ chỉ hiện khi còn doanh số đã nhận trong tháng.
    if (p.daNghi && doanhSo <= 0) continue;
    const chuaCoDon = !theoPos.length, ngayVaoLam = tenure[id]?.joined ?? null;
    // Chưa có đơn: chỉ người đã vào làm trong tháng đó; không rõ ngày vào thì chỉ hiện ở tháng đang chạy.
    if (chuaCoDon && (ngayVaoLam ? ngayVaoLam.slice(0, 7) > thang : thang !== today.slice(0, 7))) continue;
    const ten = nameOf.get(id) || id;
    const { g, ma, rieng, vp, vpNguon, team, m } = muc.get(id)!;
    const gd = giaiDoanCuaThang(ngayVaoLam, thang);
    const kq0: KetQuaHoaHong = m.coChe ? tinhHoaHong(m.coChe, doanhSo, gd.giaiDoan)
      : { bac: null, theoThuViec: false, phanTram: 0, hoaHong: 0, thuong: 0, tong: 0, conThieuDeLenBac: null };
    // Một % riêng cho mọi doanh số (09/12/2026): thay % của mốc, thưởng doanh số của mốc giữ nguyên.
    const kq = m.phanTram === null ? kq0 : apTiLeRieng(kq0, doanhSo, m.phanTram);
    const chot = m.kpi.xet === 'tien' ? layKpi?.layChot(id, p.boPhan, p.chot) ?? null : null;
    const coBan = m.kpi.xet === 'tien' ? tinhMocTien(m.luongCoBan, m.kpi, chot && base.xetDaNhan ? { ...chot, chot: Math.round(doanhSo) } : chot)
      : tinhLuongCoBan(m.luongCoBan, m.kpi, m.kpi.xet === 'khong' || !m.luongCoBan ? null : layKpi?.laySo(id, p.boPhan, m.kpi.xet) ?? null);
    rows.push({
      id, ten, boPhan: p.boPhan, daNghi: p.daNghi, posChinh: posChinhTu(p.theoPos.filter((x) => x.doanhSo > 0 || x.don > 0), THU_TU_POS),
      vanPhong: vp, vanPhongNguon: vpNguon, team: team && { id: team.id, ten: team.ten }, nhieuTeam: (team?.so ?? 0) > 1,
      coChe: ma, goiY: g.ma, ganTay: !!rieng?.coChe, lyDoGoiY: g.lyDo, duAnGoiY: g.duAn, theoDuAn: g.theoDuAn, coCaiDat: !!m.coChe,
      ngayVaoLam, giaiDoan: gd.giaiDoan, chuaRoNgayVao: gd.chuaRoNgayVao, doanhSo, donDaNhan, theoPos: theoPos.map(({ posId, doanhSo: ds, don }) => ({ posId, doanhSo: ds, don })),
      ...kq, phanTramRieng: m.phanTram, moc: m.moc, mocDat: mocDat(m.moc, doanhSo), mucKpi: m.kpi, coBan, rieng: rieng ?? null, coRieng: coRieng(rieng), tongLuong: coBan.tien + kq.tong, chuaCoDon,
    });
  }
  rows.sort((a, b) => b.tongLuong - a.tongLuong || b.doanhSo - a.doanhSo || a.ten.localeCompare(b.ten, 'vi'));
  const teams = dsTeam.map((t): TeamLuong => {
    const co = [...new Set(t.memberIds)].filter((m) => people.has(m) && !people.get(m)!.daNghi);
    const chung = co.map((m) => { const x = muc.get(m)!; return mucCuaNguoi(caiDat, x.ma, undefined, x.vp).luongCoBan; });
    return { id: t.id, ten: t.name, boPhan: t.dept, vanPhong: t.office, nguoi: co.length, muc: caiDat.team?.[t.id] ?? null, chung: chung.length ? [Math.min(...chung), Math.max(...chung)] : null };
  });
  const teamMat = Object.entries(caiDat.team ?? {}).filter(([id]) => !dsTeam.some((t) => t.id === id)).map(([id, x]) => ({ id, ten: x.ten ?? 'Team đã xoá' }));
  const sum = (f: (r: DongHoaHong) => number) => cong(rows, f);
  return {
    ...base, rows, teams, teamMat,
    tong: { doanhSo: sum((r) => r.doanhSo), donDaNhan: sum((r) => r.donDaNhan), coBan: sum((r) => r.coBan.tien), hoaHong: sum((r) => r.hoaHong), thuong: sum((r) => r.thuong), tong: sum((r) => r.tong), tongLuong: sum((r) => r.tongLuong), nguoi: rows.length },
    theoCoChe: theoCoChe(rows), chuaXep: nhom(null, 'Chưa có nhóm', rows.filter((r) => r.coChe === null)),
    tinhDenLuc: (sync.results[0] as { at: string | null } | undefined)?.at ?? null,
  };
}
