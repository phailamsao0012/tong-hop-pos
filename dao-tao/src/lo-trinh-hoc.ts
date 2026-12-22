// Ghép bài học và tài liệu thành lộ trình: mỗi ngày có phần chung, phần riêng của bộ phận, chia chương.
import { danhMuc, layBai } from './bai-du-lieu';
import { coBaiKiemTra, loTrinhHien, type TienDoBai } from './bai-tien-do';
import type { TenBieuTuong } from './bieu-tuong';
import type { TrangThaiNgay } from './hoc-thi';
import type { PhanHoc, TaiLieu } from './tai-lieu';
import type { Env, HocVien } from './types';

export interface MucHoc {
  loai: 'bai' | 'tai-lieu';
  ma: string;
  ten: string;
  phu: string;
  href: string;
  xong: boolean;
  dang: boolean;
  anh?: string;
  bieuTuong: TenBieuTuong;
}

export interface Chuong {
  ten: string;
  muc: MucHoc[];
}

export interface LanHoc {
  phan: PhanHoc;
  chuong: Chuong[];
  tong: number;
  xong: number;
}

export interface NgayHoc {
  tt: TrangThaiNgay;
  lan: LanHoc[];
  tong: number;
  xong: number;
}

const day = (dau: string, tu: number, den: number) =>
  Array.from({ length: den - tu + 1 }, (_, i) => dau + String(tu + i).padStart(2, '0'));

/** Tài liệu ghi bằng slug, bài học ghi bằng mã. Mục nào không có ở đây thì vào chương "Bài khác". */
const CHUONG: Record<number, [string, string[]][]> = {
  1: [
    ['Nền tảng trước khi tư vấn', ['N1', 'N2', 'N3', 'N4']],
    ['Kháng sinh', day('SP', 1, 6)],
    ['Giải độc, bổ gan thận', day('SP', 7, 9)],
    ['Dinh dưỡng, tăng trọng, đề kháng', day('SP', 10, 16)],
    ['Men tiêu hoá và sát trùng', day('SP', 17, 19)],
    ['Tra lại khi cần', ['san-pham']],
  ],
  2: [
    ['Gọi khách sau khi mua hàng', ['kich-ban-goi', ...day('KB', 1, 5)]],
    ['Bán Mycos', ['sale-mycos', ...day('SM', 1, 2)]],
    ['Chương trình Mycos', ['cskh-mycos']],
    ['Bệnh lợn do vi khuẩn', day('L', 1, 9)],
    ['Bệnh lợn do virus', day('L', 10, 14)],
    ['Da, heo nái và chăm cả đàn', ['L15', 'L16', ...day('K', 1, 4)]],
    ['Tài liệu đọc và tra lại', ['ca-thuong-gap', 'vac-xin-lon', 'vo-gao']],
  ],
  3: [
    ['Bệnh gà về hô hấp', day('G', 1, 6)],
    ['Bệnh gà về ruột, máu và virus', day('G', 7, 12)],
    ['Tài liệu đọc và tra lại', ['lich-cham-ga', 'phac-do-ga']],
    ['Giá, combo và quà tặng', ['gia-lon', 'gia-ga', 'CG01', 'chuong-trinh-sale']],
    ['Luyện gọi bán', ['SM03']],
  ],
  4: [
    ['Dùng Pancake hằng ngày', day('PK', 1, 10)],
    ['Pancake cho Sale', day('PS', 1, 3)],
    ['Pancake cho CSKH', day('PC', 1, 4)],
  ],
};

const SP_CO_ANH = new Set(['01', '03', '04', '05', '06', '07', '08', '10', '11', '12', '13', '14', '15', '17', '18', '19']);

export function hinhBai(ma: string): Pick<MucHoc, 'anh' | 'bieuTuong'> {
  if (/^(?:[NLKG]|KB|SM|CG|P[KSC])\d/.test(ma)) return { anh: `/hoc/hinh/bia/${ma}.webp`, bieuTuong: 'sach' };
  if (ma.startsWith('SP')) {
    const so = ma.slice(2);
    return { bieuTuong: 'hop', ...(SP_CO_ANH.has(so) ? { anh: `/hoc/hinh/sp/sp${so}.webp` } : {}) };
  }
  return { bieuTuong: 'man-hinh' };
}

function mucBai(ma: string, td: TienDoBai | undefined): MucHoc {
  const { ten, phut } = danhMuc.find(b => b.ma === ma)!;
  const xong = coBaiKiemTra(ma) ? Boolean(td?.qua_bai) : (td?.da_xem.length ?? 0) >= layBai(ma)!.slide.length;
  return {
    loai: 'bai', ma, ten: ten.replace(/^(?:CSKH|Sale): (.)/, (_, chu: string) => chu.toUpperCase()), href: `/hoc/bai.html?bai=${ma}`, xong, dang: Boolean(td) && !xong,
    phu: xong ? (td?.so_lan ? `Đã qua ${td.diem_cao}/5` : 'Đã xem hết') : td ? `Đang học · ${phut} phút` : `${phut} phút`,
    ...hinhBai(ma),
  };
}

function mucTaiLieu(tl: TaiLieu, daXem: ReadonlySet<string>): MucHoc {
  const daDoc = tl.muc.filter(m => daXem.has(m.id)).length;
  const xong = daDoc === tl.muc.length;
  return {
    loai: 'tai-lieu', ma: tl.slug, ten: tl.ten, href: `/tai-lieu/${tl.slug}`, xong, dang: daDoc > 0 && !xong,
    phu: xong ? 'Đã đọc' : daDoc > 0 ? `Đã đọc ${daDoc}/${tl.muc.length} mục` : tl.moTa, bieuTuong: tl.bieuTuong,
  };
}

export function dungLoTrinh(
  env: Env, hocVien: HocVien, dsNgay: TrangThaiNgay[], taiLieu: TaiLieu[], tienDo: Map<string, TienDoBai>,
): NgayHoc[] {
  const bai = loTrinhHien(env, { boPhan: hocVien.boPhan });
  return dsNgay.map(tt => {
    const muc = new Map<string, { phan: PhanHoc; muc: MucHoc }>();
    for (const b of bai) if (b.ngay === tt.ngay) muc.set(b.ma, { phan: b.bo_phan as PhanHoc, muc: mucBai(b.ma, tienDo.get(b.ma)) });
    for (const t of taiLieu) if (t.ngay === tt.ngay) muc.set(t.slug, { phan: t.boPhan, muc: mucTaiLieu(t, tt.daXem) });
    const sapXep = CHUONG[tt.ngay] ?? [];
    const daXep = new Set(sapXep.flatMap(([, ma]) => ma));
    const khac = [...muc.keys()].filter(ma => !daXep.has(ma));
    const lan: LanHoc[] = [];
    for (const phan of ['chung', hocVien.boPhan] as const) {
      const chuong = [...sapXep, ['Bài khác', khac] as [string, string[]]]
        .map(([ten, dsMa]) => ({ ten, muc: dsMa.flatMap(ma => (muc.get(ma)?.phan === phan ? [muc.get(ma)!.muc] : [])) }))
        .filter(c => c.muc.length > 0);
      const tatCa = chuong.flatMap(c => c.muc);
      if (tatCa.length > 0) lan.push({ phan, chuong, tong: tatCa.length, xong: tatCa.filter(m => m.xong).length });
    }
    return { tt, lan, tong: lan.reduce((t, l) => t + l.tong, 0), xong: lan.reduce((t, l) => t + l.xong, 0) };
  });
}

/** Việc nên làm tiếp: mục đầu tiên chưa xong của ngày đang học, hết mục thì ôn nhanh, hết bốn ngày thì thi. */
export function viecTiepTheo(lt: NgayHoc[]): { nhan: string; ten: string; href: string; batDau: boolean } {
  const batDau = lt.every(n => n.xong === 0);
  const ngay = lt.slice(0, 4).find(n => !n.tt.xong && !n.tt.chuaCoNoiDung);
  if (!ngay) return { nhan: 'Ngày 5', ten: lt[4].tt.xong ? 'Bạn đã đạt bài kiểm tra cuối khoá' : 'Bài kiểm tra cuối khoá', href: '/ngay/5', batDau: false };
  const muc = ngay.lan.flatMap(l => l.chuong).flatMap(c => c.muc);
  const tiep = muc.find(m => m.dang) ?? muc.find(m => !m.xong);
  const nhan = `Ngày ${ngay.tt.ngay}`;
  return tiep
    ? { nhan, ten: tiep.ten, href: tiep.href, batDau }
    : { nhan, ten: 'Ôn nhanh 5 câu', href: `/ngay/${ngay.tt.ngay}/on-tap`, batDau: false };
}
