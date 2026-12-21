// Đăng nhập, quản lý phiên 12 giờ (1 người chỉ 1 phiên còn hạn) và tự xác minh lại với web tổng sau 12 giờ (mục 5.4).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ghiNhatKy, layIp } from './db';
import { goiWebTong, ngauNhienHex, sha256Hex, soMatKhauHangThoiGian } from './ky';
import {
  MA_NV_ADMIN,
  gioHienTaiIso,
  gioHienTaiMs,
  type BoPhan,
  type Env,
  type HocVien,
} from './types';

export const TEN_COOKIE_PHIEN = 'dt_phien';
const THOI_LUONG_PHIEN_MS = 12 * 3_600_000;
const CHU_KY_XAC_MINH_LAI_MS = 12 * 3_600_000;
const NHO_CHUC_VU_MS = 3_600_000;
const CUA_SO_KHOA_ADMIN_MS = 15 * 60_000;
const GIOI_HAN_SAI_ADMIN = 5;

export const THONG_BAO_KHONG_KHOP =
  'Thông tin chưa khớp hồ sơ nhân sự. Kiểm tra lại hoặc liên hệ HR.';
export const THONG_BAO_LOI_WEB_TONG =
  'Chưa kiểm tra được hồ sơ, thử lại sau ít phút.';
export const THONG_BAO_NHAP_SAI_NHIEU =
  'Nhập sai nhiều lần, thử lại sau 15 phút.';
export const THONG_BAO_CHUA_BAT_ADMIN = 'Chưa bật chế độ admin.';
export const THONG_BAO_SAI_MAT_KHAU_ADMIN = 'Mật khẩu không đúng.';

let boNhoChucVu: { luc: number; ds: string[] } | null = null;

function kyTokenPhien(biMat: string | undefined, tokenTho: string): string {
  const key = biMat?.trim();
  if (!key) return tokenTho;
  const sig = createHmac('sha256', key).update(tokenTho).digest('hex');
  return `${tokenTho}.${sig}`;
}

function tachTokenPhien(biMat: string | undefined, giaTriCookie: string): string | null {
  const key = biMat?.trim();
  if (!key) {
    return /^[0-9a-f]{64}$/i.test(giaTriCookie) ? giaTriCookie.toLowerCase() : null;
  }
  const idx = giaTriCookie.indexOf('.');
  if (idx <= 0) return null;
  const tokenTho = giaTriCookie.slice(0, idx).toLowerCase();
  const sig = giaTriCookie.slice(idx + 1).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(tokenTho) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const mong = createHmac('sha256', key).update(tokenTho).digest('hex');
  const b1 = Buffer.from(sig, 'hex');
  const b2 = Buffer.from(mong, 'hex');
  if (b1.length !== 32 || b2.length !== 32 || !timingSafeEqual(b1, b2)) return null;
  return tokenTho;
}

export function docCookie(req: Request, ten: string): string | null {
  const raw = req.headers.get('cookie') ?? '';
  for (const phan of raw.split(';')) {
    const s = phan.trim();
    if (!s) continue;
    const eq = s.indexOf('=');
    if (eq <= 0) continue;
    if (s.slice(0, eq).trim() === ten) {
      return decodeURIComponent(s.slice(eq + 1).trim());
    }
  }
  return null;
}

export function taoHeaderCookiePhien(giaTri: string): string {
  return `${TEN_COOKIE_PHIEN}=${giaTri}; Path=/; Max-Age=${THOI_LUONG_PHIEN_MS / 1000}; HttpOnly; Secure; SameSite=Lax`;
}

export function taoHeaderXoaCookiePhien(): string {
  return `${TEN_COOKIE_PHIEN}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

/** Lấy danh sách chức vụ từ web tổng (A4), lưu tạm 1 giờ trong bộ nhớ Worker. */
export async function layChucVuChoForm(env: Env): Promise<string[]> {
  if (boNhoChucVu && Date.now() - boNhoChucVu.luc < NHO_CHUC_VU_MS) {
    return boNhoChucVu.ds;
  }
  const r = await goiWebTong(env, 'GET', '/api/dao-tao/chuc-vu', undefined, 5_000);
  if (r.ok) {
    try {
      const parsed = JSON.parse(r.text) as { chucVu?: unknown };
      if (Array.isArray(parsed.chucVu)) {
        const ds = parsed.chucVu.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
        if (ds.length > 0) {
          boNhoChucVu = { luc: Date.now(), ds };
          return ds;
        }
      }
    } catch {
      /* dùng dự phòng bên dưới */
    }
  }
  return boNhoChucVu?.ds ?? ['Leader', 'Mentor', 'Nhân viên', 'Nhân viên CSKH', 'Nhân viên Sale'];
}

interface PhanHoiXacMinhKhop {
  khop: true;
  maNv: string;
  hoTen: string;
  chucVu: string;
  boPhan: BoPhan;
  trangThai: string;
}

export async function xuLyDangNhap(
  env: Env,
  req: Request,
  vao: unknown,
): Promise<{ status: number; body: Record<string, unknown>; setCookie?: string }> {
  const nowMs = gioHienTaiMs(env, req);
  const luc = new Date(nowMs).toISOString();
  const ip = layIp(req);

  if (!vao || typeof vao !== 'object') {
    return { status: 400, body: { error: 'Vui lòng nhập đủ Họ và tên, Mã nhân viên và Chức vụ.' } };
  }
  const rec = vao as Record<string, unknown>;
  const hoTen = typeof rec.hoTen === 'string' ? rec.hoTen.trim() : '';
  const maNvGoc = typeof rec.maNv === 'string' ? rec.maNv.trim() : '';
  const chucVu = typeof rec.chucVu === 'string' ? rec.chucVu.trim() : '';
  if (!hoTen || !maNvGoc || !chucVu) {
    return { status: 400, body: { error: 'Vui lòng nhập đủ Họ và tên, Mã nhân viên và Chức vụ.' } };
  }
  const maNvTam = maNvGoc.replace(/\s+/g, '').toUpperCase();

  const kq = await goiWebTong(
    env,
    'POST',
    '/api/dao-tao/xac-minh',
    { hoTen, maNv: maNvGoc, chucVu },
    5_000,
  );

  if (kq.status === 429) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: maNvTam,
      viec: 'dang_nhap_khong_khop',
      chiTiet: { maHttp: 429 },
      ip,
    });
    return { status: 429, body: { error: THONG_BAO_NHAP_SAI_NHIEU } };
  }

  if (kq.loiMang || kq.status >= 500 || kq.status === 401) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: maNvTam,
      viec: 'dang_nhap_loi',
      chiTiet: { maHttp: kq.status },
      ip,
    });
    return { status: 503, body: { error: THONG_BAO_LOI_WEB_TONG } };
  }

  if (kq.status === 400) {
    return { status: 400, body: { error: 'Vui lòng nhập đủ Họ và tên, Mã nhân viên và Chức vụ.' } };
  }

  let data: { khop?: boolean } & Partial<PhanHoiXacMinhKhop>;
  try {
    data = JSON.parse(kq.text) as { khop?: boolean } & Partial<PhanHoiXacMinhKhop>;
  } catch {
    await ghiNhatKy(env.DB, { luc, maNv: maNvTam, viec: 'dang_nhap_loi', chiTiet: { lyDo: 'json' }, ip });
    return { status: 503, body: { error: THONG_BAO_LOI_WEB_TONG } };
  }

  if (
    data.khop !== true ||
    !data.maNv ||
    !data.hoTen ||
    (data.boPhan !== 'sale' && data.boPhan !== 'cskh')
  ) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: maNvTam,
      viec: 'dang_nhap_khong_khop',
      chiTiet: {},
      ip,
    });
    return { status: 401, body: { error: THONG_BAO_KHONG_KHOP } };
  }

  const maChuan = data.maNv.trim().toUpperCase();
  if (maChuan === MA_NV_ADMIN) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: maNvTam,
      viec: 'dang_nhap_khong_khop',
      chiTiet: {},
      ip,
    });
    return { status: 401, body: { error: THONG_BAO_KHONG_KHOP } };
  }
  const chucVuChuan = data.chucVu?.trim() || chucVu;
  const trangThaiChuan = data.trangThai?.trim() || 'chinh_thuc';

  // Kiểm tra phiên cũ còn hạn để huỷ và ghi nhật ký phien_bi_thay (mục 5.4.6).
  const phienCu = await env.DB.prepare(
    'SELECT COUNT(*) AS so FROM phien WHERE ma_nv = ? AND con_han = 1 AND het_luc > ?',
  )
    .bind(maChuan, luc)
    .first<{ so: number }>();

  const tokenTho = ngauNhienHex(32);
  const idPhien = sha256Hex(tokenTho);
  const hetLuc = new Date(nowMs + THOI_LUONG_PHIEN_MS).toISOString();
  const trinhDuyet = (req.headers.get('user-agent') ?? '').slice(0, 200);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO hoc_vien (ma_nv, ho_ten, chuc_vu, bo_phan, trang_thai, lan_dau, lan_cuoi, xac_minh_luc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(ma_nv) DO UPDATE SET
         ho_ten = excluded.ho_ten,
         chuc_vu = excluded.chuc_vu,
         bo_phan = excluded.bo_phan,
         trang_thai = excluded.trang_thai,
         lan_cuoi = excluded.lan_cuoi,
         xac_minh_luc = excluded.xac_minh_luc`,
    ).bind(maChuan, data.hoTen.trim(), chucVuChuan, data.boPhan, trangThaiChuan, luc, luc, luc),
    env.DB.prepare('UPDATE phien SET con_han = 0 WHERE ma_nv = ? AND con_han = 1').bind(maChuan),
    env.DB.prepare(
      'INSERT INTO phien (id, ma_nv, tao_luc, het_luc, con_han, ip, trinh_duyet) VALUES (?, ?, ?, ?, 1, ?, ?)',
    ).bind(idPhien, maChuan, luc, hetLuc, ip, trinhDuyet),
  ]);

  if ((phienCu?.so ?? 0) > 0) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: maChuan,
      viec: 'phien_bi_thay',
      chiTiet: { soPhienCu: phienCu?.so ?? 1 },
      ip,
    });
  }
  await ghiNhatKy(env.DB, {
    luc,
    maNv: maChuan,
    viec: 'dang_nhap',
    chiTiet: { boPhan: data.boPhan },
    ip,
  });

  const giaTriCookie = kyTokenPhien(env.SESSION_SECRET, tokenTho);
  return {
    status: 200,
    body: { ok: true },
    setCookie: taoHeaderCookiePhien(giaTriCookie),
  };
}

export async function xuLyDangXuat(env: Env, req: Request): Promise<{ setCookie: string }> {
  const luc = gioHienTaiIso(env, req);
  const ip = layIp(req);
  const ck = docCookie(req, TEN_COOKIE_PHIEN);
  if (ck) {
    const tokenTho = tachTokenPhien(env.SESSION_SECRET, ck);
    if (tokenTho) {
      const idPhien = sha256Hex(tokenTho);
      const p = await env.DB.prepare('SELECT ma_nv FROM phien WHERE id = ? LIMIT 1')
        .bind(idPhien)
        .first<{ ma_nv: string }>();
      await env.DB.prepare('UPDATE phien SET con_han = 0 WHERE id = ?').bind(idPhien).run();
      if (p?.ma_nv) {
        await ghiNhatKy(env.DB, { luc, maNv: p.ma_nv, viec: 'dang_xuat', chiTiet: {}, ip });
      }
    }
  }
  return { setCookie: taoHeaderXoaCookiePhien() };
}

function layMatKhauAdminHopLe(env: Env): string | null {
  const raw = (env.ADMIN_MAT_KHAU ?? '').replace(/\r?\n$/, '');
  return raw.trim().length >= 12 ? raw : null;
}

export function daBatAdmin(env: Env): boolean {
  return layMatKhauAdminHopLe(env) !== null;
}

/** V2.1: Đăng nhập chế độ Admin bằng mật khẩu riêng (không gọi web tổng, chống dò lưu trong D1). */
export async function xuLyDangNhapQuanTri(
  env: Env,
  req: Request,
  vao: unknown,
): Promise<{ status: number; body: Record<string, unknown>; setCookie?: string }> {
  const mkCauHinh = layMatKhauAdminHopLe(env);
  if (!mkCauHinh) {
    return { status: 503, body: { error: THONG_BAO_CHUA_BAT_ADMIN } };
  }

  const nowMs = gioHienTaiMs(env, req);
  const luc = new Date(nowMs).toISOString();
  const ip = layIp(req);
  const mocKhoaIso = new Date(nowMs - CUA_SO_KHOA_ADMIN_MS).toISOString();

  const demSai = await env.DB.prepare(
    `SELECT COUNT(*) AS so
     FROM nhat_ky
     WHERE viec = 'quan_tri_sai_mat_khau'
       AND ip = ?
       AND luc > ?`,
  )
    .bind(ip, mocKhoaIso)
    .first<{ so: number }>();

  if (Number(demSai?.so ?? 0) >= GIOI_HAN_SAI_ADMIN) {
    return { status: 429, body: { error: THONG_BAO_NHAP_SAI_NHIEU } };
  }

  const rec = (vao && typeof vao === 'object' ? vao : {}) as Record<string, unknown>;
  const matKhau = typeof rec.matKhau === 'string' ? rec.matKhau : '';
  const khop = matKhau.length > 0 && soMatKhauHangThoiGian(matKhau, mkCauHinh);

  if (!khop) {
    await ghiNhatKy(env.DB, {
      luc,
      maNv: null,
      viec: 'quan_tri_sai_mat_khau',
      chiTiet: {},
      ip,
    });
    return { status: 401, body: { error: THONG_BAO_SAI_MAT_KHAU_ADMIN } };
  }

  const tokenTho = ngauNhienHex(32);
  const idPhien = sha256Hex(tokenTho);
  const hetLuc = new Date(nowMs + THOI_LUONG_PHIEN_MS).toISOString();
  const trinhDuyet = (req.headers.get('user-agent') ?? '').slice(0, 200);

  await env.DB.prepare(
    `INSERT INTO phien (id, ma_nv, tao_luc, het_luc, con_han, ip, trinh_duyet, la_admin, vai_bo_phan)
     VALUES (?, ?, ?, ?, 1, ?, ?, 1, 'sale')`,
  )
    .bind(idPhien, MA_NV_ADMIN, luc, hetLuc, ip, trinhDuyet)
    .run();

  await ghiNhatKy(env.DB, {
    luc,
    maNv: MA_NV_ADMIN,
    viec: 'quan_tri_dang_nhap',
    chiTiet: {},
    ip,
  });

  const giaTriCookie = kyTokenPhien(env.SESSION_SECRET, tokenTho);
  return {
    status: 200,
    body: { ok: true },
    setCookie: taoHeaderCookiePhien(giaTriCookie),
  };
}

/** V2.2 #2: Đổi vai xem thử Sale | CSKH lưu ngay trên phiên của Admin. */
export async function xuLyDoiVaiQuanTri(
  env: Env,
  req: Request,
  idPhien: string,
  vao: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const rec = (vao && typeof vao === 'object' ? vao : {}) as Record<string, unknown>;
  const boPhan = rec.boPhan;
  if (boPhan !== 'sale' && boPhan !== 'cskh') {
    return { status: 400, body: { error: 'Bộ phận xem thử phải là sale hoặc cskh.' } };
  }

  await env.DB.prepare('UPDATE phien SET vai_bo_phan = ? WHERE id = ? AND la_admin = 1')
    .bind(boPhan, idPhien)
    .run();

  await ghiNhatKy(env.DB, {
    luc: gioHienTaiIso(env, req),
    maNv: MA_NV_ADMIN,
    viec: 'quan_tri_doi_vai',
    chiTiet: { boPhan },
    ip: layIp(req),
  });

  return { status: 200, body: { ok: true, boPhan } };
}

/** V2.2 #6: Xoá sạch tiến độ, ôn nhanh và bài thi thử của Admin (không đụng học viên). */
export async function xuLyXoaDuLieuThuQuanTri(
  env: Env,
  req: Request,
): Promise<{ status: number; body: Record<string, unknown> }> {
  await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM cau_bai_thi WHERE bai_thi_id IN (SELECT id FROM bai_thi WHERE ma_nv = ?)',
    ).bind(MA_NV_ADMIN),
    env.DB.prepare('DELETE FROM bai_thi WHERE ma_nv = ?').bind(MA_NV_ADMIN),
    env.DB.prepare('DELETE FROM on_nhanh WHERE ma_nv = ?').bind(MA_NV_ADMIN),
    env.DB.prepare('DELETE FROM tien_do WHERE ma_nv = ?').bind(MA_NV_ADMIN),
    env.DB.prepare('DELETE FROM bai_hoc_lan WHERE ma_nv = ?').bind(MA_NV_ADMIN),
    env.DB.prepare('DELETE FROM bai_hoc WHERE ma_nv = ?').bind(MA_NV_ADMIN),
  ]);

  await ghiNhatKy(env.DB, {
    luc: gioHienTaiIso(env, req),
    maNv: MA_NV_ADMIN,
    viec: 'quan_tri_xoa_thu',
    chiTiet: {},
    ip: layIp(req),
  });

  return { status: 200, body: { ok: true } };
}

/** Đọc học viên (hoặc Admin) từ cookie phiên; học viên quá 12 giờ từ lần xác minh gần nhất thì hỏi lại web tổng A3 (Admin không gọi web tổng). */
export async function layHocVienTuPhien(
  env: Env,
  req: Request,
  laTaiTrang = false,
): Promise<{ hocVien: HocVien; idPhien: string } | null> {
  const ck = docCookie(req, TEN_COOKIE_PHIEN);
  if (!ck) return null;
  const tokenTho = tachTokenPhien(env.SESSION_SECRET, ck);
  if (!tokenTho) return null;

  const idPhien = sha256Hex(tokenTho);
  const nowMs = gioHienTaiMs(env, req);
  const lucIso = new Date(nowMs).toISOString();

  const row = await env.DB.prepare(
    `SELECT p.id AS phien_id, p.ma_nv AS p_ma_nv, p.tao_luc, p.het_luc, p.con_han, p.la_admin, p.vai_bo_phan,
            h.ma_nv, h.ho_ten, h.chuc_vu, h.bo_phan, h.trang_thai, h.lan_dau, h.lan_cuoi, h.xac_minh_luc
     FROM phien p
     LEFT JOIN hoc_vien h ON h.ma_nv = p.ma_nv
     WHERE p.id = ?
     LIMIT 1`,
  )
    .bind(idPhien)
    .first<{
      phien_id: string;
      p_ma_nv: string;
      tao_luc: string;
      het_luc: string;
      con_han: number;
      la_admin: number;
      vai_bo_phan: string;
      ma_nv: string | null;
      ho_ten: string | null;
      chuc_vu: string | null;
      bo_phan: string | null;
      trang_thai: string | null;
      lan_dau: string | null;
      lan_cuoi: string | null;
      xac_minh_luc: string | null;
    }>();

  if (!row || Number(row.con_han) !== 1 || row.het_luc <= lucIso) {
    return null;
  }

  if (Number(row.la_admin) === 1) {
    const vai: BoPhan = row.vai_bo_phan === 'cskh' ? 'cskh' : 'sale';
    return {
      idPhien,
      hocVien: {
        maNv: MA_NV_ADMIN,
        hoTen: 'Quản trị viên',
        chucVu: 'Quản trị hệ thống',
        boPhan: vai,
        trangThai: 'quan_tri',
        lanDau: row.tao_luc,
        lanCuoi: lucIso,
        xacMinhLuc: row.tao_luc,
        laAdmin: true,
      },
    };
  }

  if (!row.ma_nv || !row.ho_ten || !row.chuc_vu || !row.trang_thai || !row.lan_dau || !row.lan_cuoi || !row.xac_minh_luc) {
    return null;
  }

  let boPhan: BoPhan = row.bo_phan === 'cskh' ? 'cskh' : 'sale';
  let hoTen = row.ho_ten;
  let chucVu = row.chuc_vu;
  let trangThai = row.trang_thai;
  let xacMinhLuc = row.xac_minh_luc;

  // Mục 5.4.7: mỗi lần tải trang có phiên học viên, nếu lần xác minh gần nhất > 12 giờ thì gọi lại A3.
  const xmMs = Date.parse(xacMinhLuc);
  if (laTaiTrang && (!Number.isFinite(xmMs) || nowMs - xmMs > CHU_KY_XAC_MINH_LAI_MS)) {
    const lai = await goiWebTong(
      env,
      'POST',
      '/api/dao-tao/xac-minh',
      { hoTen, maNv: row.ma_nv, chucVu },
      5_000,
    );
    if (!lai.loiMang && lai.status === 200) {
      try {
        const d = JSON.parse(lai.text) as { khop?: boolean } & Partial<PhanHoiXacMinhKhop>;
        if (d.khop !== true || (d.boPhan !== 'sale' && d.boPhan !== 'cskh')) {
          await env.DB.prepare('UPDATE phien SET con_han = 0 WHERE ma_nv = ?')
            .bind(row.ma_nv)
            .run();
          return null;
        }
        boPhan = d.boPhan;
        hoTen = d.hoTen?.trim() || hoTen;
        chucVu = d.chucVu?.trim() || chucVu;
        trangThai = d.trangThai?.trim() || trangThai;
        xacMinhLuc = lucIso;
        await env.DB.prepare(
          'UPDATE hoc_vien SET ho_ten = ?, chuc_vu = ?, bo_phan = ?, trang_thai = ?, lan_cuoi = ?, xac_minh_luc = ? WHERE ma_nv = ?',
        )
          .bind(hoTen, chucVu, boPhan, trangThai, lucIso, xacMinhLuc, row.ma_nv)
          .run();
      } catch {
        /* lỗi tạm thời không tự huỷ phiên */
      }
    }
  }

  return {
    idPhien,
    hocVien: {
      maNv: row.ma_nv,
      hoTen,
      chucVu,
      boPhan,
      trangThai,
      lanDau: row.lan_dau,
      lanCuoi: row.lan_cuoi,
      xacMinhLuc,
    },
  };
}
