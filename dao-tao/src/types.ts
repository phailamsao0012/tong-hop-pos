// Kiểu dữ liệu, cấu hình biến môi trường và đồng hồ thử cho web đào tạo Thú y 5 ngày.
export type BoPhan = 'sale' | 'cskh';

export const MA_NV_ADMIN = 'ADMIN';

export interface Env {
  ASSETS: Fetcher;
  BAI_AN?: string;
  BAI_BAT_BUOC?: string;
  DB: D1Database;
  WEB_TONG_URL?: string;
  DAO_TAO_KEY?: string;
  SHEET_KEY?: string;
  SESSION_SECRET?: string;
  ADMIN_MAT_KHAU?: string;
  SO_CAU_THI?: string;
  TI_LE_CAU?: string;
  DIEM_DAT?: string;
  PHUT_THI?: string;
  SO_LAN_THI?: string;
  CHO_THI_LAI_GIO?: string;
  MO_KHOA_THEO_NGAY?: string;
  QUAN_LY_MA_NV?: string;
  HIEN_TAB_BENH?: string;
  HIEN_PHAC_DO?: string;
  CHE_DO_THU?: string;
}

export type MaViecNhatKy =
  | 'dang_nhap'
  | 'dang_nhap_khong_khop'
  | 'dang_nhap_loi'
  | 'phien_bi_thay'
  | 'dang_xuat'
  | 'xem_muc'
  | 'xong_ngay'
  | 'on_tap'
  | 'bat_dau_thi'
  | 'chon_dap_an'
  | 'nop_bai'
  | 'bai_bat_dau'
  | 'bai_nop'
  | 'bai_qua'
  | 'nhan_sheet'
  | 'tu_choi_sheet'
  | 'quan_ly_xem'
  | 'quan_ly_tai_csv'
  | 'quan_ly_doi_ban'
  | 'quan_tri_dang_nhap'
  | 'quan_tri_sai_mat_khau'
  | 'quan_tri_doi_vai'
  | 'quan_tri_xoa_thu';

export type ChuDeCauHoi = 'Sản phẩm' | 'Kịch bản' | 'Chương trình' | 'Pancake';

export interface CauHinhDaoTao {
  webTongUrl: string;
  soCauThi: number;
  tiLeCau: { chuDe: ChuDeCauHoi; soCau: number }[];
  diemDat: number;
  phutThi: number;
  soLanThi: number;
  choThiLaiGio: number;
  moKhoaTheoNgay: boolean;
  quanLyMaNv: Set<string>;
  hienTabBenh: boolean;
  hienPhacDo: boolean;
  cheDoThu: boolean;
}

export interface HocVien {
  maNv: string;
  hoTen: string;
  chucVu: string;
  boPhan: BoPhan;
  trangThai: string;
  lanDau: string;
  lanCuoi: string;
  xacMinhLuc: string;
  laAdmin?: boolean;
}

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng. */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function esc(v: unknown): string {
  const s = v === null || v === undefined ? '' : typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : JSON.stringify(v);
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function soNguyenDuong(raw: string | undefined, macDinh: number): number {
  if (!raw) return macDinh;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : macDinh;
}

function chuanChuDe(ten: string): ChuDeCauHoi | null {
  const f = foldVi(ten);
  if (f === 'san pham') return 'Sản phẩm';
  if (f === 'kich ban') return 'Kịch bản';
  if (f === 'chuong trinh') return 'Chương trình';
  if (f === 'pancake') return 'Pancake';
  return null;
}

export function docTiLeCau(raw: string | undefined): { chuDe: ChuDeCauHoi; soCau: number }[] {
  const macDinh: { chuDe: ChuDeCauHoi; soCau: number }[] = [
    { chuDe: 'Sản phẩm', soCau: 10 },
    { chuDe: 'Kịch bản', soCau: 8 },
    { chuDe: 'Chương trình', soCau: 5 },
    { chuDe: 'Pancake', soCau: 7 },
  ];
  if (!raw?.trim()) return macDinh;
  const kq: { chuDe: ChuDeCauHoi; soCau: number }[] = [];
  for (const phan of raw.split(',')) {
    const idx = phan.indexOf(':');
    if (idx <= 0) continue;
    const cd = chuanChuDe(phan.slice(0, idx));
    const so = Number.parseInt(phan.slice(idx + 1).trim(), 10);
    if (cd && Number.isFinite(so) && so >= 0) {
      kq.push({ chuDe: cd, soCau: so });
    }
  }
  return kq.length > 0 ? kq : macDinh;
}

export function docCauHinh(env: Env): CauHinhDaoTao {
  const ql = new Set<string>();
  for (const m of (env.QUAN_LY_MA_NV ?? '').split(',')) {
    const clean = m.replace(/\s+/g, '').toUpperCase();
    if (clean) ql.add(clean);
  }
  return {
    webTongUrl: (env.WEB_TONG_URL?.trim() || 'https://posmegatech.com').replace(/\/+$/, ''),
    soCauThi: soNguyenDuong(env.SO_CAU_THI, 30),
    tiLeCau: docTiLeCau(env.TI_LE_CAU),
    diemDat: soNguyenDuong(env.DIEM_DAT, 80),
    phutThi: soNguyenDuong(env.PHUT_THI, 30),
    soLanThi: soNguyenDuong(env.SO_LAN_THI, 3),
    choThiLaiGio: soNguyenDuong(env.CHO_THI_LAI_GIO, 24),
    moKhoaTheoNgay: (env.MO_KHOA_THEO_NGAY ?? '1').trim() !== '0',
    quanLyMaNv: ql,
    hienTabBenh: (env.HIEN_TAB_BENH ?? '0').trim() === '1',
    hienPhacDo: (env.HIEN_PHAC_DO ?? '0').trim() === '1',
    cheDoThu: (env.CHE_DO_THU ?? '0').trim() === '1',
  };
}

export function laQuanLy(env: Env, maNv: string): boolean {
  return docCauHinh(env).quanLyMaNv.has(maNv.replace(/\s+/g, '').toUpperCase());
}

export function coQuyenQuanLy(env: Env, hocVien: HocVien): boolean {
  return Boolean(hocVien.laAdmin) || laQuanLy(env, hocVien.maNv);
}

/** Đồng hồ của web đào tạo: chỉ nhận X-Gio-Thu khi CHE_DO_THU=1 (ca B31). */
export function gioHienTaiMs(env: Env, req: Request): number {
  if ((env.CHE_DO_THU ?? '0').trim() === '1') {
    const h = req.headers.get('x-gio-thu')?.trim();
    if (h) {
      const parsed = Date.parse(h);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return Date.now();
}

export function gioHienTaiIso(env: Env, req: Request): string {
  return new Date(gioHienTaiMs(env, req)).toISOString();
}

export function dinhDangGioVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const vn = new Date(t + 7 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()} ${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())}`;
}
