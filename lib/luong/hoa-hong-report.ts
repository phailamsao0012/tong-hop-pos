// Bảng hoa hồng theo cơ chế cho Sale và CSKH trong một tháng (mục Lương, anh Vũ duyệt 30/11/2026; theo dự án từ 06/12/2026, áp từ tháng 11/2026;
// luật ở lib/luong/hoa-hong-rules.ts).
// Doanh số = "doanh thu đã nhận" (received_net của stats_daily): trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền, theo ngày
// tạo đơn như mọi số doanh thu trên web. Kỳ: ngày 1 tới hết ngày cuối tháng. POS là lớp lọc đầu tiên: chỉ cộng các POS đang chọn.
// Người được tính: Sale / CSKH theo đúng bộ lọc bộ phận của Tổng quan (teamSubquery: hậu tố tên SALE / CSKH, người đã xếp team, "Vẫn tính";
// bỏ người web nhân sự ghi đã nghỉ), nên tổng doanh số của người đang làm khớp "DT đã nhận" của Sale + CSKH cùng tháng, cùng POS ở Tổng quan.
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
  MA_CO_CHE, TEN_CO_CHE, apTiLeRieng, giaiDoanCuaThang, goiYCoCheLyDo, phanTramDat, posChinhTu, tinhHoaHong,
  type BoPhanLuong, type CoChe, type DoanhSoPos, type DuAn, type GiaiDoan, type KetQuaHoaHong, type LyDoGoiY, type MaCoChe, type PosDuAn,
} from '@/lib/luong/hoa-hong-rules';

export const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const THU_TU_POS = POS.map((p) => p.id) as string[];

export type DongHoaHong = {
  id: string; ten: string; boPhan: BoPhanLuong;
  /** Web nhân sự ghi đã nghỉ: vẫn có dòng nếu còn doanh số đã nhận trong tháng (vẫn nợ hoa hồng). */
  daNghi: boolean;
  /** POS chính trong tháng (doanh số đã nhận lớn nhất trên mọi POS): ngoài 4 dự án thì chưa xếp. */
  posChinh: string | null;
  vanPhong: string | null; vanPhongNguon: 'team-web' | 'nhan-su' | 'ten' | null;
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
  /** Doanh số theo từng POS đang chọn (để mở danh sách đơn đúng POS). */
  theoPos: { posId: string; doanhSo: number; don: number }[];
  kpi: number; phanTramDat: number | null;
  /** % riêng của người này (09/12/2026), thay % của bậc; null = theo bậc. */ phanTramRieng?: number | null;
} & KetQuaHoaHong;

export type BaoCaoHoaHong = {
  thang: string; start: string; end: string; posIds: string[];
  chuaCaiDat: boolean; chuaSanSang: boolean;
  coChe: CoChe[]; posDuAn: PosDuAn;
  /** Cài đặt còn là bản cũ chuyển lúc đọc (chưa Lưu lần nào theo dự án): cơ chế nào chép bậc từ đâu. */
  chepTu: CaiDatLuong['chepTu'];
  capNhat: CaiDatLuong['capNhat'];
  /** Bản cơ chế áp cho tháng này áp từ tháng nào (sửa ở trang Lương, 09/12/2026); null = bản gốc (mọi tháng). */
  apTu: string | null;
  rows: DongHoaHong[];
  tong: { doanhSo: number; donDaNhan: number; hoaHong: number; thuong: number; tong: number; nguoi: number };
  /** Dòng tổng theo từng cơ chế (đủ 8, theo thứ tự MA_CO_CHE). */
  theoCoChe: TongNhom<MaCoChe>[];
  /** Người chưa xếp dự án (POS chính ngoài 4 dự án), hoa hồng chưa tính. */
  chuaXep: TongNhom<null>;
  /** Giờ đồng bộ cũ nhất trong các POS đang chọn (số tính tới lúc này). */
  tinhDenLuc: string | null;
  definitions: Record<string, string>;
};

export type TongNhom<I> = { id: I; ten: string; nguoi: number; doanhSo: number; hoaHong: number; thuong: number; tong: number };

const lastDay = (thang: string) => new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** Chi nhánh ghi sau hậu tố tên ("Lan SALE TN", "Hà CSKH HN"): chỉ dùng khi không có team web tổng hay hồ sơ nhân sự. */
const vanPhongTheoTen = (name: string) => {
  const w = ` ${name.split('(')[0].replaceAll(/[-_]/g, ' ').trim()} `.toLowerCase();
  return / (sale|sales|cskh) tn /.test(w) ? 'Thái Nguyên' : / (sale|sales|cskh) hn /.test(w) ? 'Hà Nội' : null;
};

const DINH_NGHIA: Record<string, string> = {
  doanhSo: 'Doanh số giao thành công = doanh thu đã nhận: trong các đơn tính doanh thu (theo ngày tạo đơn, cùng cách Tổng quan), tổng tiền đơn đang ở Đã nhận hoặc Đã thu tiền. Cộng các POS đang chọn, từ ngày 1 tới hết ngày cuối tháng.',
  hoaHong: 'Hoa hồng = % hoa hồng của bậc đạt được × toàn bộ doanh số giao thành công (không luỹ tiến), làm tròn tới đồng. Khoảng doanh số cơ chế không ghi mức thì 0.',
  thuong: 'Thưởng doanh số = tiền thưởng của bậc đạt được (theo cơ chế). Thử việc theo mức thử việc thì không có thưởng.',
  tong: 'Tổng = Hoa hồng + Thưởng doanh số. Không gồm lương cơ bản, phụ cấp, công, phạt.',
  giaiDoan: 'Giai đoạn theo ngày vào làm trên web (sửa tay → web nhân sự → ngày tạo tài khoản Pancake → hoạt động đầu tiên): tháng chứa ngày vào làm là thử việc tháng 1, tháng sau là thử việc tháng 2, sau đó chính thức.',
  coChe: 'Cơ chế = bộ phận (Sale / CSKH) + dự án (Mycos, Gà, Lợn, Thủy sản). Dự án = dự án có doanh số giao thành công lớn nhất của người đó trong tháng (cộng các POS của dự án, xét mọi POS, không theo bộ lọc); POS thuộc dự án nào chọn ở Cài đặt → Cơ chế hoa hồng. Toàn bộ doanh số của người đó tính theo bậc của cơ chế ấy. POS chính (POS có doanh số lớn nhất) không thuộc dự án nào thì vào nhóm "Chưa xếp dự án", hoa hồng chưa tính. Gán tay ở Cài đặt ghi đè. Áp từ tháng 11/2026.',
  daNghi: 'Người web nhân sự ghi đã nghỉ vẫn có dòng (gắn "đã nghỉ") nếu còn doanh số đã nhận trong tháng; Tổng quan không tính người đã nghỉ nên tổng bảng này có thể cao hơn phần đó.',
  pham_vi: 'Tạm tính từ đơn khách đã nhận trên POS. Đơn tạo trong tháng chưa giao xong thì chưa tính. Số cuối cùng do kế toán chốt.',
};

/** Bảng hoa hồng tháng `thang` (yyyy-mm) trên các POS `pick` (rỗng = mọi POS). `today` (yyyy-mm-dd, giờ VN) để chọn ngày vào làm. */
export async function hoaHongReport(db: D1Database, thang: string, pick: string[], today: string): Promise<BaoCaoHoaHong> {
  if (!THANG_RE.test(thang)) throw new Error('Tháng không hợp lệ.');
  const valid = POS.map((p) => p.id) as string[];
  const posIds = pick.filter((p) => valid.includes(p));
  const pos = posIds.length ? posIds : valid, sel = new Set(pos);
  const start = `${thang}-01`, end = lastDay(thang);
  const { caiDat, gan, rieng, apTu } = await readLuongSettings(db, thang);
  const nhom = <I,>(id: I, ten: string, list: DongHoaHong[]): TongNhom<I> => ({
    id, ten, nguoi: list.length, doanhSo: list.reduce((s, r) => s + r.doanhSo, 0), hoaHong: list.reduce((s, r) => s + r.hoaHong, 0),
    thuong: list.reduce((s, r) => s + r.thuong, 0), tong: list.reduce((s, r) => s + r.tong, 0),
  });
  const tenCoChe = (id: MaCoChe) => caiDat.coChe.find((c) => c.id === id)?.ten ?? TEN_CO_CHE[id];
  const theoCoChe = (rows: DongHoaHong[]) => MA_CO_CHE.map((id) => nhom(id, tenCoChe(id), rows.filter((r) => r.coChe === id)));
  const base: BaoCaoHoaHong = {
    thang, start, end, posIds: pos, chuaCaiDat: !caiDat.coChe.length, chuaSanSang: false,
    coChe: caiDat.coChe, posDuAn: caiDat.posDuAn, chepTu: caiDat.chepTu, capNhat: caiDat.capNhat, apTu, rows: [],
    tong: { doanhSo: 0, donDaNhan: 0, hoaHong: 0, thuong: 0, tong: 0, nguoi: 0 }, theoCoChe: theoCoChe([]), chuaXep: nhom(null, 'Chưa xếp dự án', []), tinhDenLuc: null,
    definitions: DINH_NGHIA,
  };
  // Chưa nhập bậc: không tính gì (trang hiện "Chưa nhập bậc hoa hồng").
  if (base.chuaCaiDat) return base;
  if (!(await revenueStatsReady(db))) return { ...base, chuaSanSang: true };

  const ph = pos.map(() => '?').join(','), phAll = valid.map(() => '?').join(',');
  // Đọc cả 6 POS (không theo bộ lọc) để biết POS chính của từng người trong tháng; số tiền chỉ cộng POS đang chọn.
  // Vẫn theo chỉ mục (pos_id, day): pos_id IN (6 mã) + khoảng ngày của một tháng.
  const agg = 'SELECT seller_id AS id, pos_id, SUM(received_net) AS net, SUM(received_orders) AS orders, SUM(orders) AS created FROM stats_daily';
  const where = `pos_id IN (${phAll}) AND day>=? AND day<=?`;
  const byDept = (dept: BoPhanLuong) => db.prepare(`${agg} WHERE ${where} AND seller_id IN ${teamSubquery(dept)} GROUP BY seller_id, pos_id`).bind(...valid, start, end);
  const [sale, cskh, nghi, sync] = await db.batch([
    byDept('sale'), byDept('cskh'),
    // Người đã nghỉ (teamSubquery bỏ họ): vẫn còn hoa hồng các đơn đã nhận trong tháng. Bộ phận xét ở bước sau.
    db.prepare(`${agg} WHERE ${where} AND seller_id IN (${LEFT_STAFF_SQL}) GROUP BY seller_id, pos_id`).bind(...valid, start, end),
    db.prepare(`SELECT MIN(last_sync_at) AS at FROM pos_shops WHERE id IN (${ph})`).bind(...pos),
  ]);
  type Agg = { id: string; pos_id: string; net: number; orders: number; created: number };
  type Nguoi = { boPhan: BoPhanLuong; daNghi: boolean; theoPos: DoanhSoPos[] };
  const people = new Map<string, Nguoi>();
  const add = (id: string, boPhan: BoPhanLuong, daNghi: boolean, r: Agg) => {
    // Một người lọt cả hai bộ phận (xếp team cả hai bên): tính một lần, theo Sale.
    const cur = people.get(id);
    if (cur && (cur.boPhan !== boPhan || cur.daNghi !== daNghi)) return;
    const p: Nguoi = cur ?? { boPhan, daNghi, theoPos: [] };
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
  // Văn phòng theo team chia trên web tổng (Cài đặt → Chia team): chỉ lấy khi team ghi đúng một văn phòng. Chỉ để hiện, không dùng xếp cơ chế.
  const webOf = new Map<string, string>();
  for (const t of parseWebTeams((webTeams.results[0] as { value?: string } | undefined)?.value)) {
    const offices = officeList(t.office);
    if (offices.length === 1) for (const m of t.memberIds) if (!webOf.has(m)) webOf.set(m, offices[0]);
  }
  const tenure = await staffTenure(db, today).catch(() => ({} as Awaited<ReturnType<typeof staffTenure>>));

  const rows: DongHoaHong[] = [];
  for (const [id, p] of people) {
    const theoPos = p.theoPos.filter((x) => sel.has(x.posId)).sort((a, b) => b.doanhSo - a.doanhSo);
    const doanhSo = theoPos.reduce((s, x) => s + x.doanhSo, 0), donDaNhan = theoPos.reduce((s, x) => s + x.don, 0);
    // Không có số trên POS đang chọn thì không có dòng; người đã nghỉ chỉ hiện khi còn doanh số đã nhận trong tháng.
    if (!theoPos.length || (p.daNghi && doanhSo <= 0)) continue;
    const ten = nameOf.get(id) || id;
    const web = webOf.get(id) ?? null, hr = hrOf.get(id) ?? null, byName = vanPhongTheoTen(ten);
    const vanPhong = web ?? hr ?? byName;
    const vanPhongNguon = web ? 'team-web' : hr ? 'nhan-su' : byName ? 'ten' : null;
    const posChinh = posChinhTu(p.theoPos.filter((x) => x.doanhSo > 0 || x.don > 0), THU_TU_POS);
    // Dự án: doanh số giao thành công lớn nhất trên mọi POS (không theo bộ lọc), như POS chính trước đây.
    const g = goiYCoCheLyDo(p.boPhan, p.theoPos, caiDat.posDuAn, THU_TU_POS);
    const goiY = g.ma;
    const ganTay = gan[id];
    const ma = ganTay ?? goiY;
    const coChe = ma ? caiDat.coChe.find((c) => c.id === ma) ?? null : null;
    const ngayVaoLam = tenure[id]?.joined ?? null;
    const gd = giaiDoanCuaThang(ngayVaoLam, thang);
    const kq0: KetQuaHoaHong = coChe ? tinhHoaHong(coChe, doanhSo, gd.giaiDoan)
      : { bac: null, theoThuViec: false, phanTram: 0, hoaHong: 0, thuong: 0, tong: 0, conThieuDeLenBac: null };
    // Tỉ lệ riêng (09/12/2026): % riêng của người đó thay % của bậc, thưởng doanh số của bậc giữ nguyên.
    const phanTramRieng = coChe && rieng[id] !== undefined ? rieng[id] : null;
    const kq = phanTramRieng === null ? kq0 : apTiLeRieng(kq0, doanhSo, phanTramRieng);
    rows.push({
      id, ten, boPhan: p.boPhan, daNghi: p.daNghi, posChinh, vanPhong, vanPhongNguon, coChe: ma, goiY, ganTay: !!ganTay, lyDoGoiY: g.lyDo, duAnGoiY: g.duAn, theoDuAn: g.theoDuAn, coCaiDat: !!coChe,
      ngayVaoLam, giaiDoan: gd.giaiDoan, chuaRoNgayVao: gd.chuaRoNgayVao, doanhSo, donDaNhan, theoPos: theoPos.map(({ posId, doanhSo: ds, don }) => ({ posId, doanhSo: ds, don })),
      kpi: coChe?.kpi ?? 0, phanTramDat: coChe ? phanTramDat(doanhSo, coChe.kpi) : null, ...kq, phanTramRieng,
    });
  }
  rows.sort((a, b) => b.tong - a.tong || b.doanhSo - a.doanhSo || a.ten.localeCompare(b.ten, 'vi'));
  const sum = (f: (r: DongHoaHong) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    ...base, rows,
    tong: { doanhSo: sum((r) => r.doanhSo), donDaNhan: sum((r) => r.donDaNhan), hoaHong: sum((r) => r.hoaHong), thuong: sum((r) => r.thuong), tong: sum((r) => r.tong), nguoi: rows.length },
    theoCoChe: theoCoChe(rows), chuaXep: nhom(null, 'Chưa xếp dự án', rows.filter((r) => r.coChe === null)),
    tinhDenLuc: (sync.results[0] as { at: string | null } | undefined)?.at ?? null,
  };
}
