// Bảng hoa hồng theo cơ chế cho Sale và CSKH trong một tháng (mục Lương, anh Vũ duyệt 30/11/2026; luật ở lib/luong/hoa-hong-rules.ts).
// Doanh số = "doanh thu đã nhận" (received_net của stats_daily): trong các đơn tính doanh thu, đơn đang ở Đã nhận / Đã thu tiền, theo ngày
// tạo đơn như mọi số doanh thu trên web. Kỳ: ngày 1 tới hết ngày cuối tháng. POS là lớp lọc đầu tiên: chỉ cộng các POS đang chọn.
// Người được tính: Sale / CSKH theo đúng bộ lọc bộ phận của Tổng quan (teamSubquery: hậu tố tên SALE / CSKH, người đã xếp team, "Vẫn tính";
// bỏ người web nhân sự ghi đã nghỉ), nên tổng doanh số khớp "DT đã nhận" của Sale + CSKH cùng tháng, cùng POS ở Tổng quan.
// Đọc: một câu gộp theo (người, POS) trên stats_daily cho mỗi bộ phận, theo chỉ mục (pos_id, day). Không đọc bảng đơn gốc: bảng tính sẵn chưa
// dựng xong theo ngày tạo đơn thì trả chuaSanSang, không tính.
import { POS } from '@/lib/shared/report-model';
import { teamSubquery } from '@/lib/teams/team';
import { parseWebTeams, officeList, WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { staffTenure } from '@/lib/teams/tenure';
import { revenueStatsReady } from '@/lib/reports/stats';
import { readLuongSettings, type CaiDatLuong } from '@/lib/luong/cai-dat';
import {
  MA_CO_CHE, TEN_CO_CHE, giaiDoanCuaThang, goiYCoChe, phanTramDat, tinhHoaHong,
  type BoPhanLuong, type CoChe, type GiaiDoan, type KetQuaHoaHong, type MaCoChe,
} from '@/lib/luong/hoa-hong-rules';

export const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type DongHoaHong = {
  id: string; ten: string; boPhan: BoPhanLuong;
  vanPhong: string | null; vanPhongNguon: 'team-web' | 'nhan-su' | 'ten' | null;
  /** Cơ chế đang tính (gán tay nếu có, không thì gợi ý); goiY = cơ chế gợi ý; ganTay = đang theo gán tay. */
  coChe: MaCoChe; goiY: MaCoChe; ganTay: boolean;
  /** Cơ chế đã có bậc trong cài đặt chưa; chưa có thì mọi số tiền là 0. */
  coCaiDat: boolean;
  ngayVaoLam: string | null; giaiDoan: GiaiDoan; chuaRoNgayVao: boolean;
  doanhSo: number; donDaNhan: number;
  /** Doanh số theo từng POS đang chọn (để mở danh sách đơn đúng POS). */
  theoPos: { posId: string; doanhSo: number; don: number }[];
  kpi: number; phanTramDat: number | null;
} & KetQuaHoaHong;

export type BaoCaoHoaHong = {
  thang: string; start: string; end: string; posIds: string[];
  chuaCaiDat: boolean; chuaSanSang: boolean;
  coChe: CoChe[]; posNhomGaMycos: string[]; capNhat: CaiDatLuong['capNhat'];
  rows: DongHoaHong[];
  tong: { doanhSo: number; donDaNhan: number; hoaHong: number; thuong: number; tong: number; nguoi: number };
  theoCoChe: { id: MaCoChe; ten: string; nguoi: number; tong: number }[];
  /** Giờ đồng bộ cũ nhất trong các POS đang chọn (số tính tới lúc này). */
  tinhDenLuc: string | null;
  definitions: Record<string, string>;
};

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
  pham_vi: 'Tạm tính từ đơn khách đã nhận trên POS. Đơn tạo trong tháng chưa giao xong thì chưa tính. Số cuối cùng do kế toán chốt.',
};

/** Bảng hoa hồng tháng `thang` (yyyy-mm) trên các POS `pick` (rỗng = mọi POS). `today` (yyyy-mm-dd, giờ VN) để chọn ngày vào làm. */
export async function hoaHongReport(db: D1Database, thang: string, pick: string[], today: string): Promise<BaoCaoHoaHong> {
  if (!THANG_RE.test(thang)) throw new Error('Tháng không hợp lệ.');
  const valid = POS.map((p) => p.id) as string[];
  const posIds = pick.filter((p) => valid.includes(p));
  const pos = posIds.length ? posIds : valid;
  const start = `${thang}-01`, end = lastDay(thang);
  const { caiDat, gan } = await readLuongSettings(db);
  const base: BaoCaoHoaHong = {
    thang, start, end, posIds: pos, chuaCaiDat: !caiDat.coChe.length, chuaSanSang: false,
    coChe: caiDat.coChe, posNhomGaMycos: caiDat.posNhomGaMycos, capNhat: caiDat.capNhat, rows: [],
    tong: { doanhSo: 0, donDaNhan: 0, hoaHong: 0, thuong: 0, tong: 0, nguoi: 0 }, theoCoChe: [], tinhDenLuc: null, definitions: DINH_NGHIA,
  };
  // Chưa nhập bậc: không tính gì (trang hiện "Chưa nhập bậc hoa hồng").
  if (base.chuaCaiDat) return base;
  if (!(await revenueStatsReady(db))) return { ...base, chuaSanSang: true };

  const ph = pos.map(() => '?').join(',');
  const byDept = (dept: BoPhanLuong) => db.prepare(`SELECT seller_id AS id, pos_id, SUM(received_net) AS net, SUM(received_orders) AS orders
    FROM stats_daily WHERE pos_id IN (${ph}) AND day>=? AND day<=? AND seller_id IN ${teamSubquery(dept)} GROUP BY seller_id, pos_id`).bind(...pos, start, end);
  const [sale, cskh, sync] = await db.batch([
    byDept('sale'), byDept('cskh'),
    db.prepare(`SELECT MIN(last_sync_at) AS at FROM pos_shops WHERE id IN (${ph})`).bind(...pos),
  ]);
  type Agg = { id: string; pos_id: string; net: number; orders: number };
  type Nguoi = { boPhan: BoPhanLuong; theoPos: DongHoaHong['theoPos'] };
  const people = new Map<string, Nguoi>();
  for (const [dept, res] of [['sale', sale], ['cskh', cskh]] as const) for (const r of res.results as Agg[]) {
    const id = String(r.id);
    // Một người lọt cả hai bộ phận (xếp team cả hai bên): tính một lần, theo Sale.
    const cur = people.get(id);
    if (cur && cur.boPhan !== dept) continue;
    const p: Nguoi = cur ?? { boPhan: dept, theoPos: [] };
    p.theoPos.push({ posId: String(r.pos_id), doanhSo: Number(r.net) || 0, don: Number(r.orders) || 0 });
    people.set(id, p);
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
  // Văn phòng theo team chia trên web tổng (Cài đặt → Chia team): chỉ lấy khi team ghi đúng một văn phòng.
  const webOf = new Map<string, string>();
  for (const t of parseWebTeams((webTeams.results[0] as { value?: string } | undefined)?.value)) {
    const offices = officeList(t.office);
    if (offices.length === 1) for (const m of t.memberIds) if (!webOf.has(m)) webOf.set(m, offices[0]);
  }
  const tenure = await staffTenure(db, today).catch(() => ({} as Awaited<ReturnType<typeof staffTenure>>));

  const rows: DongHoaHong[] = [];
  for (const [id, p] of people) {
    const ten = nameOf.get(id) || id;
    const web = webOf.get(id) ?? null, hr = hrOf.get(id) ?? null, byName = vanPhongTheoTen(ten);
    const vanPhong = web ?? hr ?? byName;
    const vanPhongNguon = web ? 'team-web' : hr ? 'nhan-su' : byName ? 'ten' : null;
    const theoPos = p.theoPos.sort((a, b) => b.doanhSo - a.doanhSo);
    const posCoSo = theoPos.filter((x) => x.don > 0 || x.doanhSo > 0).map((x) => x.posId);
    const goiY = goiYCoChe({ boPhan: p.boPhan, vanPhong, posIds: posCoSo.length ? posCoSo : theoPos.map((x) => x.posId) }, caiDat.posNhomGaMycos);
    const ganTay = gan[id];
    const ma = ganTay ?? goiY;
    const coChe = caiDat.coChe.find((c) => c.id === ma) ?? null;
    const doanhSo = theoPos.reduce((s, x) => s + x.doanhSo, 0), donDaNhan = theoPos.reduce((s, x) => s + x.don, 0);
    const ngayVaoLam = tenure[id]?.joined ?? null;
    const gd = giaiDoanCuaThang(ngayVaoLam, thang);
    const kq: KetQuaHoaHong = coChe ? tinhHoaHong(coChe, doanhSo, gd.giaiDoan)
      : { bac: null, theoThuViec: false, phanTram: 0, hoaHong: 0, thuong: 0, tong: 0, conThieuDeLenBac: null };
    rows.push({
      id, ten, boPhan: p.boPhan, vanPhong, vanPhongNguon, coChe: ma, goiY, ganTay: !!ganTay, coCaiDat: !!coChe,
      ngayVaoLam, giaiDoan: gd.giaiDoan, chuaRoNgayVao: gd.chuaRoNgayVao, doanhSo, donDaNhan, theoPos,
      kpi: coChe?.kpi ?? 0, phanTramDat: coChe ? phanTramDat(doanhSo, coChe.kpi) : null, ...kq,
    });
  }
  rows.sort((a, b) => b.tong - a.tong || b.doanhSo - a.doanhSo || a.ten.localeCompare(b.ten, 'vi'));
  const sum = (f: (r: DongHoaHong) => number, list = rows) => list.reduce((s, r) => s + f(r), 0);
  return {
    ...base, rows,
    tong: { doanhSo: sum((r) => r.doanhSo), donDaNhan: sum((r) => r.donDaNhan), hoaHong: sum((r) => r.hoaHong), thuong: sum((r) => r.thuong), tong: sum((r) => r.tong), nguoi: rows.length },
    theoCoChe: MA_CO_CHE.map((id) => {
      const list = rows.filter((r) => r.coChe === id);
      return { id, ten: caiDat.coChe.find((c) => c.id === id)?.ten ?? TEN_CO_CHE[id], nguoi: list.length, tong: sum((r) => r.tong, list) };
    }),
    tinhDenLuc: (sync.results[0] as { at: string | null } | undefined)?.at ?? null,
  };
}
