// Dữ liệu trang Quản lý (/quan-ly và /api/quan-ly/*): bảng học viên, câu hỏi lỗi, nhật ký, xuất CSV (mục 5.5, 5.7, 5.8).
import { baoCaoBai, oCsv } from './bai-hoc';
import { tomTatNgay } from './bai-tien-do';
import { MA_NV_ADMIN, docCauHinh, type BoPhan, type Env } from './types';
import { layNganHang, ngayChuaCoNoiDung } from './ngan-hang-cau';
import {
  docNganHangCauHoi,
  layBanDangDung,
  type CauHoiLoi,
} from './noi-dung';
import { docMucTheoNgay } from './tai-lieu';

export interface DongHocVienQuanLy {
  maNv: string;
  hoTen: string;
  chucVu: string;
  boPhan: BoPhan;
  ngayDangHoc: number;
  soLanThi: number;
  diemCaoNhat: number | null;
  dat: boolean;
  baiThiMoiNhatId: string | null;
  lanCuoi: string;
  baiDaQua: number;
  tongBai: number;
  hocBaiLanCuoi: string | null;
}

export interface DongNhatKyQuanLy {
  luc: string;
  maNv: string | null;
  viec: string;
  chiTiet: Record<string, unknown>;
}

/** Tổng hợp bảng học viên cho Quản lý. */
export async function layBangHocVienQuanLy(env: Env, baoCao?: Awaited<ReturnType<typeof baoCaoBai>>): Promise<DongHocVienQuanLy[]> {
  const report = baoCao ?? await baoCaoBai(env, env.BAI_BAT_BUOC === '1');
  const theoMa = new Map(report.hoc_vien.map(h => [h.ma_nv, h]));
  const ban = await layBanDangDung(env.DB);
  const tongMuc = {
    sale: [1, 2, 3, 4].map((n) => (ban ? docMucTheoNgay(env, ban.goi, n, 'sale').length : 0)),
    cskh: [1, 2, 3, 4].map((n) => (ban ? docMucTheoNgay(env, ban.goi, n, 'cskh').length : 0)),
  };

  const ngayTrong = (bp: BoPhan) => {
    const kho = ban ? layNganHang(env, ban.goi, bp) : [];
    return [1, 2, 3, 4].map((n) => ngayChuaCoNoiDung(env, ban, n, bp, kho));
  };
  const trong = { sale: ngayTrong('sale'), cskh: ngayTrong('cskh') };

  const [hvRes, tdRes, onRes, btRes] = await env.DB.batch([
    env.DB.prepare(
      'SELECT ma_nv, ho_ten, chuc_vu, bo_phan, lan_cuoi FROM hoc_vien WHERE ma_nv != ? ORDER BY lan_cuoi DESC',
    ).bind(MA_NV_ADMIN),
    env.DB.prepare(
      'SELECT ma_nv, ngay, COUNT(*) AS so_xem FROM tien_do WHERE ma_nv != ? GROUP BY ma_nv, ngay',
    ).bind(MA_NV_ADMIN),
    env.DB.prepare(
      'SELECT ma_nv, ngay, MAX(dung) AS max_dung, MAX(tong) AS max_tong FROM on_nhanh WHERE da_nop = 1 AND ma_nv != ? GROUP BY ma_nv, ngay',
    ).bind(MA_NV_ADMIN),
    env.DB.prepare(
      'SELECT id, ma_nv, so_dung, tong, dat, nop_luc FROM bai_thi WHERE nop_luc IS NOT NULL AND ma_nv != ? ORDER BY nop_luc DESC',
    ).bind(MA_NV_ADMIN),
  ]);

  const xemMap = new Map<string, number>();
  for (const r of tdRes.results as { ma_nv: string; ngay: number; so_xem: number }[]) {
    xemMap.set(`${r.ma_nv}:${r.ngay}`, Number(r.so_xem));
  }

  const onMap = new Map<string, { dung: number; tong: number }>();
  for (const r of onRes.results as { ma_nv: string; ngay: number; max_dung: number; max_tong: number }[]) {
    onMap.set(`${r.ma_nv}:${r.ngay}`, {
      dung: Number(r.max_dung ?? 0),
      tong: Number(r.max_tong ?? 0),
    });
  }

  const thiMap = new Map<
    string,
    { soLan: number; diemCao: number | null; dat: boolean; idMoiNhat: string | null }
  >();
  for (const r of btRes.results as {
    id: string;
    ma_nv: string;
    so_dung: number | null;
    tong: number;
    dat: number;
  }[]) {
    const cur = thiMap.get(r.ma_nv) ?? {
      soLan: 0,
      diemCao: null,
      dat: false,
      idMoiNhat: r.id,
    };
    cur.soLan += 1;
    const tong = Number(r.tong) || 1;
    const phanTram = Math.round((Number(r.so_dung ?? 0) * 100) / tong);
    if (cur.diemCao === null || phanTram > cur.diemCao) cur.diemCao = phanTram;
    if (Number(r.dat) === 1) cur.dat = true;
    thiMap.set(r.ma_nv, cur);
  }

  return (hvRes.results as {
    ma_nv: string;
    ho_ten: string;
    chuc_vu: string;
    bo_phan: string;
    lan_cuoi: string;
  }[]).map((h) => {
    const bp: BoPhan = h.bo_phan === 'cskh' ? 'cskh' : 'sale';
    const baoCaoHocVien = theoMa.get(h.ma_nv);
    const tienDoBai = new Map(baoCaoHocVien?.bai.map(bai => [bai.ma_bai, bai]));
    let ngayDangHoc = 5;
    for (let n = 1; n <= 4; n++) {
      if (trong[bp][n - 1]) continue;
      const canXem = tongMuc[bp][n - 1];
      const daXem = xemMap.get(`${h.ma_nv}:${n}`) ?? 0;
      const on = onMap.get(`${h.ma_nv}:${n}`);
      const nguong = on && on.tong > 0 ? Math.min(3, on.tong) : 3;
      const duBai = env.BAI_BAT_BUOC !== '1' || tomTatNgay(env, { boPhan: bp, laAdmin: false }, tienDoBai, n).duBatBuoc;
      const xong = Boolean(ban) && daXem >= canXem && Boolean(on && on.tong > 0 && on.dung >= nguong) && duBai;
      if (!xong) {
        ngayDangHoc = n;
        break;
      }
    }
    const thi = thiMap.get(h.ma_nv);
    return {
      maNv: h.ma_nv,
      hoTen: h.ho_ten,
      chucVu: h.chuc_vu,
      boPhan: bp,
      ngayDangHoc,
      soLanThi: thi?.soLan ?? 0,
      diemCaoNhat: thi?.diemCao ?? null,
      dat: thi?.dat ?? false,
      baiThiMoiNhatId: thi?.idMoiNhat ?? null,
      lanCuoi: h.lan_cuoi,
      baiDaQua: baoCaoHocVien?.da_qua ?? 0,
      tongBai: baoCaoHocVien?.tong ?? 0,
      hocBaiLanCuoi: baoCaoHocVien?.hoc_cuoi ?? null,
    };
  });
}

/** Danh sách câu hỏi lỗi trong bản sheet đang dùng + cảnh báo thiếu câu theo tỉ lệ đề thi. */
export async function layCauLoiVaCanhBao(env: Env): Promise<{
  cauLoi: CauHoiLoi[];
  canhBaoDe: string[];
}> {
  const ban = await layBanDangDung(env.DB);
  if (!ban) return { cauLoi: [], canhBaoDe: ['Chưa có bản nội dung nào được đẩy từ Google Sheet.'] };

  const { cauLoi } = docNganHangCauHoi(ban.goi);
  const ch = docCauHinh(env);
  const canhBaoDe: string[] = [];

  for (const bp of ['sale', 'cskh'] as const) {
    const kho = layNganHang(env, ban.goi, bp);
    for (const tl of ch.tiLeCau) {
      const co = kho.filter((c) => c.chuDe === tl.chuDe).length;
      if (co < tl.soCau) {
        canhBaoDe.push(
          `Bộ phận ${bp === 'sale' ? 'Sale' : 'CSKH'} · chủ đề "${tl.chuDe}": chỉ có ${co}/${tl.soCau} câu đang bật.`,
        );
      }
    }
  }

  return { cauLoi, canhBaoDe };
}

/** 500 dòng nhật ký mới nhất, có thể lọc theo mã nhân viên. */
export async function layNhatKyQuanLy(
  db: D1Database,
  maNvLoc?: string | null,
): Promise<DongNhatKyQuanLy[]> {
  const ma = maNvLoc?.replace(/\s+/g, '').toUpperCase() ?? '';
  const res = ma
    ? await db
        .prepare(
          'SELECT luc, ma_nv, viec, chi_tiet FROM nhat_ky WHERE ma_nv = ? ORDER BY luc DESC, id DESC LIMIT 500',
        )
        .bind(ma)
        .all<{ luc: string; ma_nv: string | null; viec: string; chi_tiet: string }>()
    : await db
        .prepare(
          'SELECT luc, ma_nv, viec, chi_tiet FROM nhat_ky ORDER BY luc DESC, id DESC LIMIT 500',
        )
        .all<{ luc: string; ma_nv: string | null; viec: string; chi_tiet: string }>();

  return res.results.map((r) => {
    let chiTiet: Record<string, unknown> = {};
    try {
      chiTiet = JSON.parse(r.chi_tiet) as Record<string, unknown>;
    } catch {
      /* giữ rỗng */
    }
    return {
      luc: r.luc,
      maNv: r.ma_nv,
      viec: r.viec,
      chiTiet,
    };
  });
}

/** Xuất bảng học viên ra CSV UTF-8 có BOM để mở thẳng bằng Excel tiếng Việt không lỗi dấu. */
export function xuatCsvHocVien(ds: DongHocVienQuanLy[]): string {
  const dong: string[] = [
    ['Mã NV', 'Họ và tên', 'Chức vụ', 'Bộ phận', 'Ngày đang học', 'Số lần thi', 'Điểm cao nhất (%)', 'Kết quả', 'Bài đã qua', 'Học bài lần cuối']
      .map(oCsv)
      .join(','),
  ];
  for (const h of ds) {
    dong.push(
      [
        h.maNv,
        h.hoTen,
        h.chucVu,
        h.boPhan === 'sale' ? 'Sale' : 'CSKH',
        `Ngày ${h.ngayDangHoc}`,
        h.soLanThi,
        h.diemCaoNhat === null ? '' : h.diemCaoNhat,
        h.dat ? 'Đạt' : 'Chưa đạt',
        `${h.baiDaQua}/${h.tongBai}`,
        h.hocBaiLanCuoi,
      ]
        .map(oCsv)
        .join(','),
    );
  }
  return `\uFEFF${dong.join('\r\n')}\r\n`;
}
