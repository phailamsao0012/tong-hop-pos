// Ngân hàng câu hỏi dùng cho ôn nhanh và bài thi: tab BÀI TEST của sheet, thiếu thì lấy thêm câu từ 55 bài học.
import { randomBytes } from 'node:crypto';
import { layBai, type CauBaiHoc } from './bai-du-lieu';
import { cauChamDiem, loTrinhHien } from './bai-tien-do';
import {
  docNganHangCauHoi,
  type BanNoiDung,
  type CauHoiNganHang,
  type GoiSheet,
} from './noi-dung';
import { docMucTheoNgay } from './tai-lieu';
import type { BoPhan, ChuDeCauHoi, Env } from './types';

/** Đủ một lượt ôn nhanh thì chỉ dùng câu của sheet. */
const SO_CAU_SHEET_DU = 5;
const TOI_DA_MOT_BAI = 2;
const NHAN = ['A', 'B', 'C', 'D'] as const;

export interface CauTrongKho extends CauHoiNganHang {
  /** Mã bài học, có khi câu lấy từ bài học. */
  baiMa?: string;
  /** Các câu cùng nhóm hỏi cùng một ý, một đề chỉ lấy một câu. */
  nhomCau?: string;
  /** Câu Đúng/Sai: luôn để "Đúng" trước "Sai". */
  giuThuTu?: boolean;
}

export function soNgauNhien(gioiHanTren: number): number {
  return gioiHanTren <= 1 ? 0 : randomBytes(4).readUInt32BE(0) % gioiHanTren;
}

export function tronMang<T>(mang: readonly T[]): T[] {
  const kq = [...mang];
  for (let i = kq.length - 1; i > 0; i--) {
    const j = soNgauNhien(i + 1);
    [kq[i], kq[j]] = [kq[j], kq[i]];
  }
  return kq;
}

export function chuDeCuaNgay(ngay: number): ChuDeCauHoi | null {
  if (ngay === 1) return 'Sản phẩm';
  if (ngay === 2) return 'Kịch bản';
  if (ngay === 3) return 'Chương trình';
  if (ngay === 4) return 'Pancake';
  return null;
}

function doiCauBaiHoc(ma: string, viTri: number, q: CauBaiHoc, chuDe: ChuDeCauHoi): CauTrongKho | null {
  if (q.chi_trong_bai || q.dap_an?.length !== 1) return null;
  const dungSai = q.kieu === 'dung-sai';
  const luaChon = dungSai ? ['Đúng', 'Sai'] : q.lua_chon;
  const dung = Number(q.dap_an[0]);
  if (!luaChon || luaChon.length < 2 || luaChon.length > 4 || !luaChon[dung]) return null;
  const loi = q.de_rieng ?? (q.ngu_canh ? `${q.ngu_canh}\n${q.de}` : q.de);
  return {
    ma: `BAI-${ma}-${viTri}`,
    boPhan: 'chung',
    chuDe,
    cauHoi: dungSai ? `Đúng hay sai: ${loi}` : loi,
    dapAn: luaChon.map((chu, i) => ({ nhan: NHAN[i], chu })),
    dapAnDung: NHAN[dung],
    chuDapAnDung: luaChon[dung],
    giaiThich: q.giai_thich ?? luaChon[dung],
    baiMa: ma,
    ...(q.nhom_cau ? { nhomCau: q.nhom_cau } : {}),
    ...(dungSai ? { giuThuTu: true } : {}),
  };
}

function cauTuBaiHoc(env: Env, boPhan: BoPhan, chuDe: ChuDeCauHoi): CauTrongKho[] {
  return loTrinhHien(env, { boPhan })
    .filter(({ ngay }) => chuDeCuaNgay(ngay) === chuDe)
    .flatMap(({ ma }) => {
      const bai = layBai(ma);
      if (!bai) return [];
      return cauChamDiem(bai).flatMap(q => doiCauBaiHoc(ma, bai.cau_hoi.indexOf(q) + 1, q, chuDe) ?? []);
    });
}

/** Câu ra đề được cho một bộ phận. Chủ đề nào sheet có từ 5 câu thì chỉ dùng câu của sheet. */
export function layNganHang(env: Env, goi: GoiSheet, boPhan: BoPhan): CauTrongKho[] {
  const cuaSheet = docNganHangCauHoi(goi).cauHopLe.filter(c => c.boPhan === 'chung' || c.boPhan === boPhan);
  return (['Sản phẩm', 'Kịch bản', 'Chương trình', 'Pancake'] as const).flatMap(chuDe => {
    const sheet: CauTrongKho[] = cuaSheet.filter(c => c.chuDe === chuDe);
    return sheet.length >= SO_CAU_SHEET_DU ? sheet : [...sheet, ...cauTuBaiHoc(env, boPhan, chuDe)];
  });
}

/** Lấy ngẫu nhiên `so` câu, mỗi bài tối đa 2 câu và không trùng ý; chỉ nới giới hạn khi thiếu câu. */
export function chonCau(kho: readonly CauTrongKho[], so: number, daChon: readonly CauTrongKho[] = []): CauTrongKho[] {
  const kq: CauTrongKho[] = [];
  const ma = new Set(daChon.map(c => c.ma));
  const nhom = new Set(daChon.flatMap(c => c.nhomCau ?? []));
  const demBai = new Map<string, number>();
  for (const c of daChon) if (c.baiMa) demBai.set(c.baiMa, (demBai.get(c.baiMa) ?? 0) + 1);
  const thuTu = tronMang(kho);
  for (const noiGioiHan of [false, true]) {
    for (const c of thuTu) {
      if (kq.length >= so) return kq;
      if (ma.has(c.ma) || (c.nhomCau && nhom.has(c.nhomCau))) continue;
      const daLay = c.baiMa ? demBai.get(c.baiMa) ?? 0 : 0;
      if (!noiGioiHan && daLay >= TOI_DA_MOT_BAI) continue;
      kq.push(c);
      ma.add(c.ma);
      if (c.nhomCau) nhom.add(c.nhomCau);
      if (c.baiMa) demBai.set(c.baiMa, daLay + 1);
    }
  }
  return kq;
}

/** Chia `so` theo tỉ lệ, phần dư cho chủ đề lẻ nhiều nhất. */
function chiaTheoTiLe(so: number, tiLe: readonly number[]): number[] {
  const tong = tiLe.reduce((s, x) => s + x, 0);
  if (tong <= 0) return tiLe.map(() => 0);
  const dung = tiLe.map(x => (so * x) / tong);
  const kq = dung.map(Math.floor);
  const theoLe = dung.map((x, i) => ({ i, le: x - kq[i] })).sort((a, b) => b.le - a.le);
  for (let con = so - kq.reduce((s, x) => s + x, 0), k = 0; con > 0; con--, k++) kq[theoLe[k].i]++;
  return kq;
}

/** Ra đề thi theo tỉ lệ; chủ đề thiếu câu thì chia phần thiếu cho các chủ đề còn câu. */
export function chonDeThi(
  kho: readonly CauTrongKho[],
  tiLe: readonly { chuDe: ChuDeCauHoi; soCau: number }[],
  soCauThi: number,
): CauTrongKho[] {
  const de: CauTrongKho[] = [];
  let can = tiLe.map(x => ({ ...x, them: x.soCau }));
  while (can.length > 0) {
    can = can.filter(({ chuDe, them }) => {
      const lay = chonCau(kho.filter(c => c.chuDe === chuDe), them, de);
      de.push(...lay);
      return lay.length === them;
    });
    const thieu = soCauThi - de.length;
    if (thieu <= 0) break;
    const them = chiaTheoTiLe(thieu, can.map(x => x.soCau));
    can = can.map((x, i) => ({ ...x, them: them[i] })).filter(x => x.them > 0);
  }
  if (de.length < soCauThi) de.push(...chonCau(kho, soCauThi - de.length, de));
  return tronMang(de).slice(0, soCauThi);
}

/** Ngày chưa có mục nào từ sheet, chưa có bài học và chưa có câu hỏi thì không bắt học viên học. */
export function ngayChuaCoNoiDung(
  env: Env,
  ban: BanNoiDung | null,
  ngay: number,
  boPhan: BoPhan,
  kho: readonly CauTrongKho[],
): boolean {
  return Boolean(ban) &&
    docMucTheoNgay(env, ban!.goi, ngay, boPhan).length === 0 &&
    !loTrinhHien(env, { boPhan }).some(bai => bai.ngay === ngay) &&
    !kho.some(c => c.chuDe === chuDeCuaNgay(ngay));
}
