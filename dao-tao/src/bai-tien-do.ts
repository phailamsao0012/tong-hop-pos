import { danhMuc, layBai, type BaiHoc } from './bai-du-lieu';
import loTrinh from './lo-trinh.json';
import type { Env, HocVien } from './types';

export interface TienDoBai {
  ma_bai: string;
  slide: number;
  da_xem: number[];
  qua_bai: number;
  diem_cao: number;
  so_lan: number;
  qua_luc: string | null;
  cap_nhat: string | null;
}

export const CHUA_CO_BAI_KIEM_TRA = 'Bài này chưa có bài kiểm tra';
export const cauChamDiem = (bai: BaiHoc) => bai.cau_hoi.filter(q => !q.cho_duyet && !q.on_tap);
export const coBaiKiemTra = (ma: string) => cauChamDiem(layBai(ma)!).length >= 5;

export function loTrinhHien(env: Env, hocVien?: Pick<HocVien, 'boPhan' | 'laAdmin'>) {
  const an = new Set((env.BAI_AN ?? '').split(',').map(ma => ma.trim().toUpperCase()));
  return loTrinh.filter(({ ma, bo_phan }) => !an.has(ma) &&
    (!hocVien || hocVien.laAdmin || bo_phan === 'chung' || bo_phan === hocVien.boPhan));
}

export function danhMucHien(env: Env, hocVien?: Pick<HocVien, 'boPhan' | 'laAdmin'>) {
  const allowed = new Set(loTrinhHien(env, hocVien).map(row => row.ma));
  return danhMuc.filter(({ ma }) => allowed.has(ma));
}

export async function docTienDo(db: D1Database, maNv: string): Promise<Map<string, TienDoBai>> {
  const { results } = await db.prepare(`
    SELECT ma_bai, slide, da_xem, qua_bai, diem_cao, so_lan, qua_luc, cap_nhat
    FROM bai_hoc WHERE ma_nv = ?
  `).bind(maNv).all<Omit<TienDoBai, 'da_xem'> & { da_xem: string }>();
  return new Map(results.map(row => [row.ma_bai, { ...row, da_xem: JSON.parse(row.da_xem) }]));
}

export function tomTatNgay(env: Env, hocVien: Pick<HocVien, 'boPhan' | 'laAdmin'>, rows: Map<string, TienDoBai>, ngay: number) {
  const bai = loTrinhHien(env, hocVien).filter(row => row.ngay === ngay && coBaiKiemTra(row.ma));
  return {
    tong: bai.length,
    qua: bai.filter(({ ma }) => rows.get(ma)?.qua_bai).length,
    duBatBuoc: bai.every(({ ma, bat_buoc }) => !bat_buoc || rows.get(ma)?.qua_bai),
  };
}
