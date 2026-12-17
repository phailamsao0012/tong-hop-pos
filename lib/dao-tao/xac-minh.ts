// Đối chiếu hồ sơ nhân sự (chỉ đọc bảng hr_*) cho web đào tạo Thú y 5 ngày.
// Thuần logic, không import React, không thêm hay sửa bảng dữ liệu.
import { foldVi } from '@/lib/shared/tim-kiem';

export type BoPhanDaoTao = 'sale' | 'cskh';
export type LyDoKhongKhop =
  | 'khong_co_ma'
  | 'sai_ten'
  | 'sai_chuc_vu'
  | 'da_nghi'
  | 'khong_thuoc_sale_cskh';

export type KetQuaXacMinh =
  | { status: 400; body: { error: string } }
  | { status: 429; body: { error: string } }
  | { status: 200; body: { khop: false }; lyDo: LyDoKhongKhop }
  | {
      status: 200;
      body: {
        khop: true;
        maNv: string;
        hoTen: string;
        chucVu: string;
        boPhan: BoPhanDaoTao;
        trangThai: string;
      };
    };

type HrEmployeeRow = {
  id: string;
  code: string;
  full_name: string;
  status: string;
  left_on: string | null;
};

type HrAssignmentRow = {
  id: string;
  department_id: string | null;
  is_primary: number;
  start_on: string | null;
  end_on: string | null;
  title_name: string | null;
  level_name: string | null;
};

type HrDepartmentRow = {
  id: string;
  name: string;
  parent_id: string | null;
};

const CUA_SO_SAI_MS = 15 * 60_000;
const SO_LAN_SAI_TOI_DA = 5;
const NHO_CHONG_DO_TOI_DA = 5_000;

const saiTheoMa = new Map<string, { lan: number[]; khoaDen: number }>();

export function xoaNhoChongDo(): void {
  saiTheoMa.clear();
}

/** Ngày hôm nay theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD. */
export function ngayHomNayVn(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3_600_000).toISOString().slice(0, 10);
}

function donNhoChongDo(nowMs: number): void {
  for (const [ma, v] of saiTheoMa) {
    const con = v.lan.filter((t) => nowMs - t < CUA_SO_SAI_MS);
    if (v.khoaDen <= nowMs && con.length === 0) saiTheoMa.delete(ma);
    else v.lan = con;
  }
  while (saiTheoMa.size > NHO_CHONG_DO_TOI_DA) {
    const dau = saiTheoMa.keys().next().value;
    if (dau === undefined) break;
    saiTheoMa.delete(dau);
  }
}

function dangBiKhoa(ma: string, nowMs: number): boolean {
  donNhoChongDo(nowMs);
  const v = saiTheoMa.get(ma);
  return Boolean(v && v.khoaDen > nowMs);
}

function ghiLanSai(ma: string, nowMs: number): void {
  donNhoChongDo(nowMs);
  const cur = saiTheoMa.get(ma) ?? { lan: [], khoaDen: 0 };
  cur.lan = cur.lan.filter((t) => nowMs - t < CUA_SO_SAI_MS);
  cur.lan.push(nowMs);
  if (cur.lan.length >= SO_LAN_SAI_TOI_DA) {
    cur.khoaDen = nowMs + CUA_SO_SAI_MS;
  }
  saiTheoMa.set(ma, cur);
}

function chuanChuoi(v: unknown): string {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
}

function chuanMaNv(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, '').toUpperCase() : '';
}

function boPhanTuTen(ten: string | null | undefined): BoPhanDaoTao | null {
  if (!ten) return null;
  const f = foldVi(ten);
  if (f.includes('cskh')) return 'cskh';
  if (f.includes('sale')) return 'sale';
  return null;
}

function xacDinhBoPhan(
  vaiTroChinh: HrAssignmentRow,
  tatCaVaiTro: HrAssignmentRow[],
  donViMap: Map<string, HrDepartmentRow>,
): BoPhanDaoTao | null {
  let curId = vaiTroChinh.department_id;
  const daQua = new Set<string>();
  for (let bac = 0; bac < 6 && curId; bac++) {
    if (daQua.has(curId)) break;
    daQua.add(curId);
    const dv = donViMap.get(curId);
    if (!dv) break;
    const bp = boPhanTuTen(dv.name);
    if (bp) return bp;
    curId = dv.parent_id;
  }
  const tuChinh = boPhanTuTen(vaiTroChinh.title_name);
  if (tuChinh) return tuChinh;
  for (const vt of tatCaVaiTro) {
    const bp = boPhanTuTen(vt.title_name);
    if (bp) return bp;
  }
  return null;
}

/** Đối chiếu Họ tên + Mã NV + Chức vụ theo đúng thứ tự mục A3 của plan. */
export async function xacMinhNhanSu(
  db: D1Database,
  vao: unknown,
  nowMs = Date.now(),
): Promise<KetQuaXacMinh> {
  if (!vao || typeof vao !== 'object') {
    return { status: 400, body: { error: 'Dữ liệu gửi lên không hợp lệ.' } };
  }
  const rec = vao as Record<string, unknown>;
  const hoTen = chuanChuoi(rec.hoTen);
  const maNv = chuanMaNv(rec.maNv);
  const chucVu = chuanChuoi(rec.chucVu);
  if (!hoTen || !maNv || !chucVu) {
    return { status: 400, body: { error: 'Vui lòng nhập đủ Họ tên, Mã nhân viên và Chức vụ.' } };
  }

  if (dangBiKhoa(maNv, nowMs)) {
    console.info(`[dao-tao] xac-minh ma=${maNv} khop=0 lyDo=tam_khoa`);
    return { status: 429, body: { error: 'Nhập sai nhiều lần, thử lại sau 15 phút.' } };
  }

  const khongKhop = (maGhi: string, lyDo: LyDoKhongKhop): KetQuaXacMinh => {
    ghiLanSai(maNv, nowMs);
    if (maGhi !== maNv) ghiLanSai(maGhi, nowMs);
    console.info(`[dao-tao] xac-minh ma=${maGhi} khop=0 lyDo=${lyDo}`);
    return { status: 200, body: { khop: false }, lyDo };
  };

  const emp = await db
    .prepare(
      "SELECT id, code, full_name, status, left_on FROM hr_employees WHERE UPPER(REPLACE(code, ' ', '')) = ? LIMIT 1",
    )
    .bind(maNv)
    .first<HrEmployeeRow>();

  if (!emp) {
    return khongKhop(maNv, 'khong_co_ma');
  }

  const maChuan = chuanMaNv(emp.code) || maNv;
  const homNay = ngayHomNayVn(nowMs);
  const ngayNghi = emp.left_on?.trim() ?? '';
  if (emp.status === 'da_nghi' || (ngayNghi !== '' && ngayNghi < homNay)) {
    return khongKhop(maChuan, 'da_nghi');
  }

  if (foldVi(hoTen) !== foldVi(emp.full_name)) {
    return khongKhop(maChuan, 'sai_ten');
  }

  const vaiTroRes = await db
    .prepare(
      `SELECT a.id, a.department_id, a.is_primary, a.start_on, a.end_on,
              t.name AS title_name, l.name AS level_name
       FROM hr_assignments a
       LEFT JOIN hr_titles t ON t.id = a.title_id
       LEFT JOIN hr_levels l ON l.id = a.level_id
       WHERE a.employee_id = ?
         AND (a.start_on IS NULL OR TRIM(a.start_on) = '' OR a.start_on <= ?)
         AND (a.end_on IS NULL OR TRIM(a.end_on) = '' OR a.end_on >= ?)
       ORDER BY a.is_primary DESC, COALESCE(a.start_on, '') DESC, a.id ASC`,
    )
    .bind(emp.id, homNay, homNay)
    .all<HrAssignmentRow>();

  const vaiTros = vaiTroRes.results;
  const chucVuFold = foldVi(chucVu);
  let chucVuKhop: string | null = null;
  for (const vt of vaiTros) {
    if (vt.title_name && foldVi(vt.title_name) === chucVuFold) {
      chucVuKhop = vt.title_name.trim().replace(/\s+/g, ' ');
      break;
    }
    if (vt.level_name && foldVi(vt.level_name) === chucVuFold) {
      chucVuKhop = vt.level_name.trim().replace(/\s+/g, ' ');
      break;
    }
  }
  if (!chucVuKhop || vaiTros.length === 0) {
    return khongKhop(maChuan, 'sai_chuc_vu');
  }

  const donViRes = await db
    .prepare('SELECT id, name, parent_id FROM hr_departments')
    .all<HrDepartmentRow>();
  const donViMap = new Map<string, HrDepartmentRow>(
    donViRes.results.map((d) => [d.id, d]),
  );

  const boPhan = xacDinhBoPhan(vaiTros[0], vaiTros, donViMap);
  if (!boPhan) {
    return khongKhop(maChuan, 'khong_thuoc_sale_cskh');
  }

  console.info(`[dao-tao] xac-minh ma=${emp.code.trim()} khop=1 boPhan=${boPhan}`);
  return {
    status: 200,
    body: {
      khop: true,
      maNv: emp.code.trim(),
      hoTen: emp.full_name.trim().replace(/\s+/g, ' '),
      chucVu: chucVuKhop,
      boPhan,
      trangThai: emp.status,
    },
  };
}

/** Danh sách chức danh + cấp bậc đang có ít nhất 1 vai trò hiệu lực dùng, bỏ trùng theo foldVi, xếp A→Z. */
export async function layDanhSachChucVu(
  db: D1Database,
  nowMs = Date.now(),
): Promise<{ chucVu: string[] }> {
  const homNay = ngayHomNayVn(nowMs);
  const res = await db
    .prepare(
      `SELECT t.name AS title_name, l.name AS level_name
       FROM hr_assignments a
       LEFT JOIN hr_titles t ON t.id = a.title_id
       LEFT JOIN hr_levels l ON l.id = a.level_id
       WHERE (a.start_on IS NULL OR TRIM(a.start_on) = '' OR a.start_on <= ?)
         AND (a.end_on IS NULL OR TRIM(a.end_on) = '' OR a.end_on >= ?)`,
    )
    .bind(homNay, homNay)
    .all<{ title_name: string | null; level_name: string | null }>();

  const theoFold = new Map<string, string>();
  for (const r of res.results) {
    for (const raw of [r.title_name, r.level_name]) {
      const clean = chuanChuoi(raw);
      if (!clean) continue;
      const k = foldVi(clean);
      if (k && !theoFold.has(k)) theoFold.set(k, clean);
    }
  }
  const chucVu = [...theoFold.values()].sort((a, b) => a.localeCompare(b, 'vi'));
  return { chucVu };
}
