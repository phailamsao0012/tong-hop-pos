// Lộ trình học 5 ngày, ôn nhanh 5 câu (≥ 3/5), tạo đề và chấm bài thi tự động ở máy chủ (mục 5.5, 5.6, 5.8).
import { randomBytes } from 'node:crypto';
import { docTienDo, tomTatNgay } from './bai-tien-do';
import { ghiNhatKy, layIp } from './db';
import { ngauNhienHex } from './ky';
import {
  docMucTheoNgay,
  docNganHangCauHoi,
  layBanDangDung,
  type BanNoiDung,
  type CauHoiNganHang,
  type MucBaiHoc,
} from './noi-dung';
import {
  coQuyenQuanLy,
  dinhDangGioVn,
  docCauHinh,
  gioHienTaiMs,
  type ChuDeCauHoi,
  type Env,
  type HocVien,
} from './types';

const GIA_HAN_NOP_MUON_MS = 30_000;

export interface TrangThaiNgay {
  ngay: number;
  xong: boolean;
  phanTram: number;
  khoa: boolean;
  soDaXem: number;
  tongMuc: number;
  diemOnTapCaoNhat: number | null;
}

export interface CauOnTapLuu {
  thuTu: number;
  maCau: string;
  cauHoi: string;
  dapAn: string[];
  chiSoDung: number;
}

export interface CauThiTraVe {
  thuTu: number;
  cauHoi: string;
  dapAn: string[];
  chon?: number;
}

export interface CauSaiKetQua {
  cauHoi: string;
  dapAnDung: string;
  giaiThich: string;
}

export interface KetQuaBaiThi {
  id: string;
  maNv: string;
  batDau: string;
  nopLuc: string;
  soDung: number;
  tong: number;
  dat: boolean;
  sai: CauSaiKetQua[];
}

function soNgauNhien(gioiHanTren: number): number {
  if (gioiHanTren <= 1) return 0;
  const buf = randomBytes(4);
  const val = buf.readUInt32BE(0);
  return val % gioiHanTren;
}

function tronMang<T>(mang: readonly T[]): T[] {
  const kq = [...mang];
  for (let i = kq.length - 1; i > 0; i--) {
    const j = soNgauNhien(i + 1);
    const tam = kq[i];
    kq[i] = kq[j];
    kq[j] = tam;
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

/** Tính tiến độ, hoàn thành và trạng thái mở khoá cho Ngày 1–5 của học viên. */
export async function tinhTrangThai5Ngay(
  env: Env,
  hocVien: HocVien,
  banSan?: BanNoiDung | null,
): Promise<TrangThaiNgay[]> {
  const ch = docCauHinh(env);
  const ban = banSan === undefined ? await layBanDangDung(env.DB) : banSan;

  const [tienDoRes, onNhanhRes, datThiRes] = await env.DB.batch([
    env.DB.prepare('SELECT ngay, muc FROM tien_do WHERE ma_nv = ?').bind(hocVien.maNv),
    env.DB.prepare(
      'SELECT ngay, MAX(dung) AS max_dung, MAX(tong) AS max_tong FROM on_nhanh WHERE ma_nv = ? AND da_nop = 1 GROUP BY ngay',
    ).bind(hocVien.maNv),
    env.DB.prepare(
      'SELECT MAX(dat) AS da_dat FROM bai_thi WHERE ma_nv = ? AND nop_luc IS NOT NULL',
    ).bind(hocVien.maNv),
  ]);

  const daXemTheoNgay = new Map<number, Set<string>>();
  for (const r of tienDoRes.results as { ngay: number; muc: string }[]) {
    const n = Number(r.ngay);
    let tap = daXemTheoNgay.get(n);
    if (!tap) {
      tap = new Set<string>();
      daXemTheoNgay.set(n, tap);
    }
    tap.add(r.muc);
  }

  const onTapTheoNgay = new Map<number, { maxDung: number; maxTong: number }>();
  for (const r of onNhanhRes.results as { ngay: number; max_dung: number; max_tong: number }[]) {
    onTapTheoNgay.set(Number(r.ngay), {
      maxDung: Number(r.max_dung ?? 0),
      maxTong: Number(r.max_tong ?? 0),
    });
  }

  const daDatThi =
    Number(((datThiRes.results[0] as { da_dat?: number | null } | undefined)?.da_dat) ?? 0) === 1;

  const bai = env.BAI_BAT_BUOC === '1' && !hocVien.laAdmin ? await docTienDo(env.DB, hocVien.maNv) : null;
  const ds: TrangThaiNgay[] = [];
  for (let n = 1; n <= 4; n++) {
    const mucList = ban ? docMucTheoNgay(ban.goi, n, hocVien.boPhan) : [];
    const daXem = daXemTheoNgay.get(n) ?? new Set<string>();
    const soDaXem = mucList.filter((m) => daXem.has(m.id)).length;
    const tongMuc = mucList.length;

    const on = onTapTheoNgay.get(n);
    const nguongOnTap = on && on.maxTong > 0 ? Math.min(3, on.maxTong) : 3;
    const onTapDat = Boolean(on && on.maxTong > 0 && on.maxDung >= nguongOnTap);

    const xemHet = Boolean(ban) && (tongMuc > 0 ? soDaXem >= tongMuc : true);
    const xong = xemHet && onTapDat && (!bai || tomTatNgay(env, hocVien, bai, n).duBatBuoc);
    const phanTram =
      tongMuc > 0
        ? Math.round((soDaXem / tongMuc) * 100)
        : xong
          ? 100
          : 0;

    const khoa = hocVien.laAdmin
      ? false
      : n === 1
        ? false
        : ch.moKhoaTheoNgay
          ? !ds[n - 2].xong
          : false;

    ds.push({
      ngay: n,
      xong,
      phanTram,
      khoa,
      soDaXem,
      tongMuc,
      diemOnTapCaoNhat: on ? on.maxDung : null,
    });
  }

  const khoaNgay5 = hocVien.laAdmin ? false : ch.moKhoaTheoNgay ? !ds[3].xong : false;
  ds.push({
    ngay: 5,
    xong: daDatThi,
    phanTram: daDatThi ? 100 : 0,
    khoa: khoaNgay5,
    soDaXem: daDatThi ? 1 : 0,
    tongMuc: 1,
    diemOnTapCaoNhat: null,
  });

  return ds;
}

/** GET /api/ngay/:n (n = 1..4). */
export async function layNoiDungNgay(
  env: Env,
  hocVien: HocVien,
  ngay: number,
): Promise<
  | { status: 200; body: { ngay: number; muc: (MucBaiHoc & { daXem: boolean })[]; trangThai: TrangThaiNgay } }
  | { status: 403 | 404; body: { error: string } }
> {
  if (!Number.isInteger(ngay) || ngay < 1 || ngay > 4) {
    return { status: 404, body: { error: 'Không tìm thấy ngày học.' } };
  }
  const ban = await layBanDangDung(env.DB);
  const tt = await tinhTrangThai5Ngay(env, hocVien, ban);
  const cuaNgay = tt[ngay - 1];
  if (cuaNgay.khoa) {
    return { status: 403, body: { error: `Học xong Ngày ${ngay - 1} để mở.` } };
  }

  const mucGoc = ban ? docMucTheoNgay(ban.goi, ngay, hocVien.boPhan) : [];
  const xemRes = await env.DB.prepare(
    'SELECT muc FROM tien_do WHERE ma_nv = ? AND ngay = ?',
  )
    .bind(hocVien.maNv, ngay)
    .all<{ muc: string }>();
  const daXemSet = new Set(xemRes.results.map((r) => r.muc));

  return {
    status: 200,
    body: {
      ngay,
      muc: mucGoc.map((m) => ({ ...m, daXem: daXemSet.has(m.id) })),
      trangThai: cuaNgay,
    },
  };
}

/** POST /api/ngay/:n/xem ({ muc }). */
export async function danhDauXemMuc(
  env: Env,
  req: Request,
  hocVien: HocVien,
  ngay: number,
  mucId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!Number.isInteger(ngay) || ngay < 1 || ngay > 4) {
    return { status: 404, body: { error: 'Không tìm thấy ngày học.' } };
  }
  const idSach = mucId.trim();
  if (!idSach) {
    return { status: 400, body: { error: 'Thiếu mã mục bài học.' } };
  }

  const ban = await layBanDangDung(env.DB);
  const ttTruoc = await tinhTrangThai5Ngay(env, hocVien, ban);
  if (ttTruoc[ngay - 1].khoa) {
    return { status: 403, body: { error: `Học xong Ngày ${ngay - 1} để mở.` } };
  }

  const dsMuc = ban ? docMucTheoNgay(ban.goi, ngay, hocVien.boPhan) : [];
  if (!dsMuc.some((m) => m.id === idSach)) {
    return { status: 400, body: { error: 'Mục bài học không tồn tại.' } };
  }

  const luc = new Date(gioHienTaiMs(env, req)).toISOString();
  const ip = layIp(req);

  await env.DB.prepare(
    `INSERT INTO tien_do (ma_nv, ngay, muc, xem_luc)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(ma_nv, ngay, muc) DO UPDATE SET xem_luc = excluded.xem_luc`,
  )
    .bind(hocVien.maNv, ngay, idSach, luc)
    .run();

  await ghiNhatKy(env.DB, {
    luc,
    maNv: hocVien.maNv,
    viec: 'xem_muc',
    chiTiet: { ngay, muc: idSach },
    ip,
  });

  const ttSau = await tinhTrangThai5Ngay(env, hocVien, ban);
  if (!ttTruoc[ngay - 1].xong && ttSau[ngay - 1].xong) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: hocVien.maNv,
      viec: 'xong_ngay',
      chiTiet: { ngay },
      ip,
    });
  }

  return { status: 200, body: { phanTram: ttSau[ngay - 1].phanTram, xongNgay: ttSau[ngay - 1].xong } };
}

/** POST /api/ngay/:n/on-tap: tạo 5 câu ôn nhanh theo chủ đề của ngày. */
export async function taoDeOnTap(
  env: Env,
  req: Request,
  hocVien: HocVien,
  ngay: number,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const chuDe = chuDeCuaNgay(ngay);
  if (!chuDe) {
    return { status: 404, body: { error: 'Không tìm thấy ngày ôn tập.' } };
  }

  const ban = await layBanDangDung(env.DB);
  const tt = await tinhTrangThai5Ngay(env, hocVien, ban);
  if (tt[ngay - 1].khoa) {
    return { status: 403, body: { error: `Học xong Ngày ${ngay - 1} để mở.` } };
  }
  if (!ban) {
    return { status: 409, body: { error: 'Nội dung đang được cập nhật.' } };
  }

  const { cauHopLe } = docNganHangCauHoi(ban.goi);
  const phuHop = cauHopLe.filter(
    (c) => c.chuDe === chuDe && (c.boPhan === 'chung' || c.boPhan === hocVien.boPhan),
  );
  if (phuHop.length === 0) {
    return { status: 409, body: { error: 'Chưa có câu hỏi ôn nhanh cho ngày này.' } };
  }

  const daChon = tronMang(phuHop).slice(0, 5);
  const deLuu: CauOnTapLuu[] = daChon.map((c, idx) => {
    const dapAnTron = tronMang(c.dapAn);
    const chiSoDung = dapAnTron.findIndex((x) => x.nhan === c.dapAnDung);
    return {
      thuTu: idx + 1,
      maCau: c.ma,
      cauHoi: c.cauHoi,
      dapAn: dapAnTron.map((x) => x.chu),
      chiSoDung,
    };
  });

  const demLan = await env.DB.prepare(
    'SELECT COUNT(*) AS so FROM on_nhanh WHERE ma_nv = ? AND ngay = ?',
  )
    .bind(hocVien.maNv, ngay)
    .first<{ so: number }>();

  const id = ngauNhienHex(16);
  const luc = new Date(gioHienTaiMs(env, req)).toISOString();
  await env.DB.prepare(
    `INSERT INTO on_nhanh (id, ma_nv, ngay, lan, dung, tong, luc, da_nop, de_json)
     VALUES (?, ?, ?, ?, 0, ?, ?, 0, ?)`,
  )
    .bind(
      id,
      hocVien.maNv,
      ngay,
      Number(demLan?.so ?? 0) + 1,
      deLuu.length,
      luc,
      JSON.stringify(deLuu),
    )
    .run();

  return {
    status: 200,
    body: {
      id,
      cau: deLuu.map((c) => ({
        thuTu: c.thuTu,
        cauHoi: c.cauHoi,
        dapAn: c.dapAn,
      })),
    },
  };
}

/** POST /api/on-tap/:id/nop ({ traLoi: [{ thuTu, chon }] }). */
export async function nopDeOnTap(
  env: Env,
  req: Request,
  hocVien: HocVien,
  onTapId: string,
  vao: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const row = await env.DB.prepare(
    'SELECT id, ma_nv, ngay, da_nop, de_json FROM on_nhanh WHERE id = ? LIMIT 1',
  )
    .bind(onTapId)
    .first<{ id: string; ma_nv: string; ngay: number; da_nop: number; de_json: string }>();

  if (!row || row.ma_nv !== hocVien.maNv) {
    return { status: 404, body: { error: 'Không tìm thấy bài ôn nhanh.' } };
  }
  if (Number(row.da_nop) === 1) {
    return { status: 409, body: { error: 'Bài ôn nhanh này đã được nộp.' } };
  }

  const dsTraLoi = Array.isArray((vao as { traLoi?: unknown } | null)?.traLoi)
    ? ((vao as { traLoi: { thuTu?: unknown; chon?: unknown }[] }).traLoi)
    : [];
  const chonMap = new Map<number, number>();
  for (const tl of dsTraLoi) {
    if (typeof tl?.thuTu === 'number' && typeof tl?.chon === 'number' && Number.isInteger(tl.chon)) {
      chonMap.set(tl.thuTu, tl.chon);
    }
  }

  const de = JSON.parse(row.de_json) as CauOnTapLuu[];
  let soDung = 0;
  for (const c of de) {
    if (chonMap.get(c.thuTu) === c.chiSoDung) soDung++;
  }
  const tong = de.length;
  const ngay = Number(row.ngay);
  const luc = new Date(gioHienTaiMs(env, req)).toISOString();
  const ip = layIp(req);

  const ban = await layBanDangDung(env.DB);
  const ttTruoc = await tinhTrangThai5Ngay(env, hocVien, ban);

  await env.DB.prepare(
    'UPDATE on_nhanh SET dung = ?, tong = ?, luc = ?, da_nop = 1 WHERE id = ?',
  )
    .bind(soDung, tong, luc, row.id)
    .run();

  await ghiNhatKy(env.DB, {
    luc,
    maNv: hocVien.maNv,
    viec: 'on_tap',
    chiTiet: { ngay, dung: soDung, tong },
    ip,
  });

  const ttSau = await tinhTrangThai5Ngay(env, hocVien, ban);
  const xongNgay = ttSau[ngay - 1].xong;
  if (!ttTruoc[ngay - 1].xong && xongNgay) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: hocVien.maNv,
      viec: 'xong_ngay',
      chiTiet: { ngay },
      ip,
    });
  }

  return {
    status: 200,
    body: {
      dung: soDung,
      tong,
      xongNgay,
    },
  };
}

interface BaiThiRow {
  id: string;
  ma_nv: string;
  bo_phan: string;
  bat_dau: string;
  het_han: string;
  nop_luc: string | null;
  so_dung: number | null;
  tong: number;
  dat: number;
  ban_noi_dung: number;
}

interface CauBaiThiRow {
  thu_tu: number;
  ma_cau: string;
  cau_hoi: string;
  dap_an_json: string;
  chi_so_dung: number;
  giai_thich: string;
  chon: number | null;
}

async function docDanhSachCauBaiThi(db: D1Database, baiThiId: string): Promise<CauBaiThiRow[]> {
  const res = await db
    .prepare(
      `SELECT thu_tu, ma_cau, cau_hoi, dap_an_json, chi_so_dung, giai_thich, chon
       FROM cau_bai_thi
       WHERE bai_thi_id = ?
       ORDER BY thu_tu ASC`,
    )
    .bind(baiThiId)
    .all<CauBaiThiRow>();
  return res.results;
}

async function chamVaLuuBaiThi(
  env: Env,
  bai: BaiThiRow,
  nopLuc: string,
  ip: string | null,
  tuDongHetGio: boolean,
): Promise<{ soDung: number; tong: number; dat: boolean; sai: CauSaiKetQua[] }> {
  const ch = docCauHinh(env);
  const dsCau = await docDanhSachCauBaiThi(env.DB, bai.id);
  let soDung = 0;
  const sai: CauSaiKetQua[] = [];
  const capNhatCau: D1PreparedStatement[] = [];

  for (const c of dsCau) {
    const dapAn = JSON.parse(c.dap_an_json) as string[];
    const chon = c.chon === null || c.chon === undefined ? null : Number(c.chon);
    const laDung = chon !== null && chon === Number(c.chi_so_dung);
    if (laDung) {
      soDung++;
    } else {
      sai.push({
        cauHoi: c.cau_hoi,
        dapAnDung: dapAn[Number(c.chi_so_dung)] ?? '',
        giaiThich: c.giai_thich,
      });
    }
    capNhatCau.push(
      env.DB.prepare(
        'UPDATE cau_bai_thi SET dung = ? WHERE bai_thi_id = ? AND thu_tu = ?',
      ).bind(laDung ? 1 : 0, bai.id, Number(c.thu_tu)),
    );
  }

  const tong = dsCau.length;
  const dat = tong > 0 && (soDung * 100) / tong >= ch.diemDat;

  await env.DB.batch([
    env.DB.prepare(
      'UPDATE bai_thi SET nop_luc = ?, so_dung = ?, dat = ? WHERE id = ?',
    ).bind(nopLuc, soDung, dat ? 1 : 0, bai.id),
    ...capNhatCau,
  ]);

  await ghiNhatKy(env.DB, {
    luc: nopLuc,
    maNv: bai.ma_nv,
    viec: 'nop_bai',
    chiTiet: {
      baiThiId: bai.id,
      soDung,
      tong,
      dat,
      hetGio: tuDongHetGio,
    },
    ip,
  });

  return { soDung, tong, dat, sai };
}

/** Thông tin luật thi & tình trạng lượt thi của học viên cho màn /ngay/5. */
export async function thongTinTruocThi(
  env: Env,
  req: Request,
  hocVien: HocVien,
): Promise<{
  khoa: boolean;
  dangLamId: string | null;
  daDat: boolean;
  soLanDaThi: number;
  soLanConLai: number;
  thiLaiLuc: string | null;
  lichSu: { id: string; nopLuc: string; soDung: number; tong: number; dat: boolean }[];
}> {
  const ch = docCauHinh(env);
  const nowMs = gioHienTaiMs(env, req);
  const tt = await tinhTrangThai5Ngay(env, hocVien);

  const res = await env.DB.prepare(
    'SELECT * FROM bai_thi WHERE ma_nv = ? ORDER BY bat_dau DESC',
  )
    .bind(hocVien.maNv)
    .all<BaiThiRow>();

  let dangLamId: string | null = null;
  const daNop: BaiThiRow[] = [];

  for (const b of res.results) {
    if (!b.nop_luc) {
      if (nowMs <= Date.parse(b.het_han) + GIA_HAN_NOP_MUON_MS) {
        if (!hocVien.laAdmin || b.bo_phan === hocVien.boPhan) {
          dangLamId = dangLamId ?? b.id;
        }
      } else {
        await chamVaLuuBaiThi(env, b, b.het_han, layIp(req), true);
        const daCham = await env.DB.prepare('SELECT * FROM bai_thi WHERE id = ?')
          .bind(b.id)
          .first<BaiThiRow>();
        if (daCham) daNop.push(daCham);
      }
    } else {
      daNop.push(b);
    }
  }

  daNop.sort((a, b) => (b.nop_luc ?? '').localeCompare(a.nop_luc ?? ''));
  const daDat = daNop.some((x) => Number(x.dat) === 1);
  const soLanDaThi = daNop.length;
  const soLanConLai = hocVien.laAdmin
    ? ch.soLanThi
    : daDat
      ? 0
      : Math.max(0, ch.soLanThi - soLanDaThi);

  let thiLaiLuc: string | null = null;
  if (!hocVien.laAdmin && !daDat && soLanConLai > 0 && daNop.length > 0 && daNop[0].nop_luc) {
    const moc = Date.parse(daNop[0].nop_luc) + ch.choThiLaiGio * 3_600_000;
    if (nowMs < moc) thiLaiLuc = new Date(moc).toISOString();
  }

  return {
    khoa: tt[4].khoa,
    dangLamId,
    daDat,
    soLanDaThi,
    soLanConLai,
    thiLaiLuc,
    lichSu: daNop.map((b) => ({
      id: b.id,
      nopLuc: b.nop_luc ?? b.bat_dau,
      soDung: Number(b.so_dung ?? 0),
      tong: Number(b.tong),
      dat: Number(b.dat) === 1,
    })),
  };
}

/** POST /api/thi: tạo bài thi mới hoặc tiếp tục bài đang làm (mục 5.6, B11–B19, B26). */
export async function batDauHoacTiepTucThi(
  env: Env,
  req: Request,
  hocVien: HocVien,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const ch = docCauHinh(env);
  const nowMs = gioHienTaiMs(env, req);
  const luc = new Date(nowMs).toISOString();
  const ip = layIp(req);

  const ban = await layBanDangDung(env.DB);
  const tt = await tinhTrangThai5Ngay(env, hocVien, ban);
  if (tt[4].khoa) {
    return { status: 403, body: { error: 'Học xong Ngày 1–4 trước khi bắt đầu thi.' } };
  }

  // Kiểm bài đang làm (một người chỉ có 1 bài đang làm theo bộ phận hiện tại).
  const dangLam = await env.DB.prepare(
    'SELECT * FROM bai_thi WHERE ma_nv = ? AND bo_phan = ? AND nop_luc IS NULL ORDER BY bat_dau DESC LIMIT 1',
  )
    .bind(hocVien.maNv, hocVien.boPhan)
    .first<BaiThiRow>();

  if (dangLam) {
    if (nowMs <= Date.parse(dangLam.het_han) + GIA_HAN_NOP_MUON_MS) {
      const dsCau = await docDanhSachCauBaiThi(env.DB, dangLam.id);
      const cauTraVe: CauThiTraVe[] = dsCau.map((c) => ({
        thuTu: Number(c.thu_tu),
        cauHoi: c.cau_hoi,
        dapAn: JSON.parse(c.dap_an_json) as string[],
        ...(c.chon !== null && c.chon !== undefined ? { chon: Number(c.chon) } : {}),
      }));
      return {
        status: 200,
        body: {
          id: dangLam.id,
          hetHan: dangLam.het_han,
          cau: cauTraVe,
        },
      };
    }
    // Bài cũ đã quá hạn + 30 giây: tự động nộp trước khi kiểm điều kiện thi tiếp.
    await chamVaLuuBaiThi(env, dangLam, dangLam.het_han, ip, true);
  }

  if (!hocVien.laAdmin) {
    const daNopRes = await env.DB.prepare(
      'SELECT * FROM bai_thi WHERE ma_nv = ? AND nop_luc IS NOT NULL ORDER BY nop_luc DESC',
    )
      .bind(hocVien.maNv)
      .all<BaiThiRow>();
    const daNop = daNopRes.results;

    if (daNop.some((x) => Number(x.dat) === 1)) {
      return { status: 409, body: { error: 'Bạn đã đạt bài thi cuối khoá, không cần thi lại.' } };
    }

    if (daNop.length >= ch.soLanThi) {
      return {
        status: 409,
        body: { error: `Bạn đã dùng hết ${ch.soLanThi} lần thi. Vui lòng liên hệ quản lý để được hỗ trợ.` },
      };
    }

    if (daNop.length > 0 && daNop[0].nop_luc) {
      const thiLaiMs = Date.parse(daNop[0].nop_luc) + ch.choThiLaiGio * 3_600_000;
      if (nowMs < thiLaiMs) {
        const thiLaiLuc = new Date(thiLaiMs).toISOString();
        return {
          status: 409,
          body: {
            error: `Cần chờ đủ ${ch.choThiLaiGio} giờ giữa hai lần thi. Bạn được thi lại lúc ${dinhDangGioVn(thiLaiLuc)}.`,
            thiLaiLuc,
          },
        };
      }
    }
  }

  if (!ban) {
    return { status: 409, body: { error: 'Nội dung bài thi đang được cập nhật.' } };
  }

  const { cauHopLe } = docNganHangCauHoi(ban.goi);
  const nganHangBoPhan = cauHopLe.filter(
    (c) => c.boPhan === 'chung' || c.boPhan === hocVien.boPhan,
  );

  const daLayMa = new Set<string>();
  const deChon: CauHoiNganHang[] = [];

  for (const mucTiLe of ch.tiLeCau) {
    const nhom = nganHangBoPhan.filter(
      (c) => c.chuDe === mucTiLe.chuDe && !daLayMa.has(c.ma),
    );
    const lay = tronMang(nhom).slice(0, mucTiLe.soCau);
    for (const c of lay) {
      daLayMa.add(c.ma);
      deChon.push(c);
    }
  }

  // Nếu tổng tỉ lệ nhỏ hơn SO_CAU_THI mà không cấu hình tỉ lệ đủ thì chỉ bù khi chưa vượt SO_CAU_THI.
  const tongTiLe = ch.tiLeCau.reduce((s, x) => s + x.soCau, 0);
  if (tongTiLe < ch.soCauThi && deChon.length < ch.soCauThi) {
    const conLai = tronMang(nganHangBoPhan.filter((c) => !daLayMa.has(c.ma)));
    for (const c of conLai.slice(0, ch.soCauThi - deChon.length)) {
      daLayMa.add(c.ma);
      deChon.push(c);
    }
  }

  if (deChon.length === 0) {
    return { status: 409, body: { error: 'Ngân hàng câu hỏi hiện chưa có câu nào bật.' } };
  }

  const deTron = tronMang(deChon).slice(0, ch.soCauThi);
  const baiThiId = ngauNhienHex(16);
  const hetHan = new Date(nowMs + ch.phutThi * 60_000).toISOString();

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO bai_thi (id, ma_nv, bo_phan, bat_dau, het_han, nop_luc, so_dung, tong, dat, ban_noi_dung)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 0, ?)`,
    ).bind(baiThiId, hocVien.maNv, hocVien.boPhan, luc, hetHan, deTron.length, ban.id),
  ];

  const cauTraVe: CauThiTraVe[] = [];
  deTron.forEach((c, idx) => {
    const thuTu = idx + 1;
    const dapAnTron = tronMang(c.dapAn);
    const chiSoDung = dapAnTron.findIndex((x) => x.nhan === c.dapAnDung);
    const chuDapAn = dapAnTron.map((x) => x.chu);
    const thuTuNhan = dapAnTron.map((x) => x.nhan);

    stmts.push(
      env.DB.prepare(
        `INSERT INTO cau_bai_thi (bai_thi_id, thu_tu, ma_cau, cau_hoi, thu_tu_dap_an, dap_an_json, chi_so_dung, giai_thich, chon, dung)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
      ).bind(
        baiThiId,
        thuTu,
        c.ma,
        c.cauHoi,
        JSON.stringify(thuTuNhan),
        JSON.stringify(chuDapAn),
        chiSoDung,
        c.giaiThich,
      ),
    );

    cauTraVe.push({
      thuTu,
      cauHoi: c.cauHoi,
      dapAn: chuDapAn,
    });
  });

  await env.DB.batch(stmts);
  await ghiNhatKy(env.DB, {
    luc,
    maNv: hocVien.maNv,
    viec: 'bat_dau_thi',
    chiTiet: { baiThiId, soCau: deTron.length, banNoiDung: ban.id },
    ip,
  });

  return {
    status: 200,
    body: {
      id: baiThiId,
      hetHan,
      cau: cauTraVe,
    },
  };
}

/** Đọc dữ liệu bài thi đang làm cho trang HTML /thi/:id (tuyệt đối không kèm đáp án hay giải thích). */
export async function docBaiThiDangLam(
  env: Env,
  req: Request,
  hocVien: HocVien,
  baiThiId: string,
): Promise<
  | { trangThai: 'khong_co' }
  | { trangThai: 'da_nop' }
  | { trangThai: 'dang_lam'; id: string; hetHan: string; batDau: string; cau: CauThiTraVe[] }
> {
  const bai = await env.DB.prepare('SELECT * FROM bai_thi WHERE id = ? LIMIT 1')
    .bind(baiThiId)
    .first<BaiThiRow>();
  if (!bai || bai.ma_nv !== hocVien.maNv) return { trangThai: 'khong_co' };

  const nowMs = gioHienTaiMs(env, req);
  if (bai.nop_luc) return { trangThai: 'da_nop' };
  if (nowMs > Date.parse(bai.het_han) + GIA_HAN_NOP_MUON_MS) {
    await chamVaLuuBaiThi(env, bai, bai.het_han, layIp(req), true);
    return { trangThai: 'da_nop' };
  }

  const dsCau = await docDanhSachCauBaiThi(env.DB, bai.id);
  return {
    trangThai: 'dang_lam',
    id: bai.id,
    hetHan: bai.het_han,
    batDau: bai.bat_dau,
    cau: dsCau.map((c) => ({
      thuTu: Number(c.thu_tu),
      cauHoi: c.cau_hoi,
      dapAn: JSON.parse(c.dap_an_json) as string[],
      ...(c.chon !== null && c.chon !== undefined ? { chon: Number(c.chon) } : {}),
    })),
  };
}

/** POST /api/thi/:id/chon ({ thuTu, chon }). */
export async function chonDapAnBaiThi(
  env: Env,
  req: Request,
  hocVien: HocVien,
  baiThiId: string,
  vao: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const bai = await env.DB.prepare('SELECT * FROM bai_thi WHERE id = ? LIMIT 1')
    .bind(baiThiId)
    .first<BaiThiRow>();

  if (!bai || bai.ma_nv !== hocVien.maNv) {
    return { status: 404, body: { error: 'Không tìm thấy bài thi của bạn.' } };
  }

  const nowMs = gioHienTaiMs(env, req);
  if (bai.nop_luc || nowMs > Date.parse(bai.het_han) + GIA_HAN_NOP_MUON_MS) {
    return { status: 409, body: { error: 'Đã hết thời gian làm bài.' } };
  }

  const rec = (vao && typeof vao === 'object' ? vao : {}) as Record<string, unknown>;
  const thuTu = typeof rec.thuTu === 'number' ? rec.thuTu : Number.NaN;
  const chon = typeof rec.chon === 'number' ? rec.chon : Number.NaN;
  if (!Number.isInteger(thuTu) || thuTu < 1 || !Number.isInteger(chon) || chon < 0) {
    return { status: 400, body: { error: 'Thứ tự câu hoặc đáp án chọn không hợp lệ.' } };
  }

  const cau = await env.DB.prepare(
    'SELECT dap_an_json FROM cau_bai_thi WHERE bai_thi_id = ? AND thu_tu = ? LIMIT 1',
  )
    .bind(bai.id, thuTu)
    .first<{ dap_an_json: string }>();
  if (!cau) {
    return { status: 400, body: { error: 'Câu hỏi không nằm trong bài thi này.' } };
  }
  const dsDapAn = JSON.parse(cau.dap_an_json) as string[];
  if (chon >= dsDapAn.length) {
    return { status: 400, body: { error: 'Đáp án chọn vượt quá số lựa chọn của câu.' } };
  }

  await env.DB.prepare(
    'UPDATE cau_bai_thi SET chon = ? WHERE bai_thi_id = ? AND thu_tu = ?',
  )
    .bind(chon, bai.id, thuTu)
    .run();

  const luc = new Date(nowMs).toISOString();
  await ghiNhatKy(env.DB, {
    luc,
    maNv: hocVien.maNv,
    viec: 'chon_dap_an',
    chiTiet: { baiThiId: bai.id, thuTu, chon },
    ip: layIp(req),
  });

  return { status: 200, body: { ok: true } };
}

/** POST /api/thi/:id/nop. */
export async function nopBaiThi(
  env: Env,
  req: Request,
  hocVien: HocVien,
  baiThiId: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const bai = await env.DB.prepare('SELECT * FROM bai_thi WHERE id = ? LIMIT 1')
    .bind(baiThiId)
    .first<BaiThiRow>();

  if (!bai || bai.ma_nv !== hocVien.maNv) {
    return { status: 404, body: { error: 'Không tìm thấy bài thi của bạn.' } };
  }

  const nowMs = gioHienTaiMs(env, req);
  const luc = new Date(nowMs).toISOString();

  if (bai.nop_luc) {
    const kqCu = await xemKetQuaBaiThi(env, hocVien, baiThiId);
    return { status: kqCu.status, body: kqCu.body };
  }

  const quaGio = nowMs > Date.parse(bai.het_han) + GIA_HAN_NOP_MUON_MS;
  const kq = await chamVaLuuBaiThi(env, bai, luc, layIp(req), quaGio);
  return {
    status: 200,
    body: {
      soDung: kq.soDung,
      tong: kq.tong,
      dat: kq.dat,
      sai: kq.sai,
    },
  };
}

/** GET /api/thi/:id/ket-qua (chỉ người làm bài hoặc quản lý). */
export async function xemKetQuaBaiThi(
  env: Env,
  hocVien: HocVien,
  baiThiId: string,
): Promise<{ status: number; body: Record<string, unknown>; meta?: KetQuaBaiThi }> {
  const bai = await env.DB.prepare('SELECT * FROM bai_thi WHERE id = ? LIMIT 1')
    .bind(baiThiId)
    .first<BaiThiRow>();

  if (!bai) {
    return { status: 404, body: { error: 'Không tìm thấy bài thi.' } };
  }
  if (bai.ma_nv !== hocVien.maNv && !coQuyenQuanLy(env, hocVien)) {
    return { status: 403, body: { error: 'Bạn không có quyền xem kết quả bài thi này.' } };
  }
  if (!bai.nop_luc) {
    return { status: 409, body: { error: 'Bài thi chưa được nộp.' } };
  }

  const dsCau = await docDanhSachCauBaiThi(env.DB, bai.id);
  const sai: CauSaiKetQua[] = [];
  for (const c of dsCau) {
    const dapAn = JSON.parse(c.dap_an_json) as string[];
    const chon = c.chon === null || c.chon === undefined ? null : Number(c.chon);
    if (chon === null || chon !== Number(c.chi_so_dung)) {
      sai.push({
        cauHoi: c.cau_hoi,
        dapAnDung: dapAn[Number(c.chi_so_dung)] ?? '',
        giaiThich: c.giai_thich,
      });
    }
  }

  const soDung = Number(bai.so_dung ?? dsCau.length - sai.length);
  const tong = Number(bai.tong);
  const dat = Number(bai.dat) === 1;

  return {
    status: 200,
    body: { soDung, tong, dat, sai },
    meta: {
      id: bai.id,
      maNv: bai.ma_nv,
      batDau: bai.bat_dau,
      nopLuc: bai.nop_luc,
      soDung,
      tong,
      dat,
      sai,
    },
  };
}
