// Điểm vào Cloudflare Worker cho web đào tạo Thú y 5 ngày (daotao.posmegatech.com).
import { Hono } from 'hono';
import { apiBai, baoCaoBai, ngayBaiDangKhoa } from './bai-hoc';
import { danhMucHien, docTienDo } from './bai-tien-do';
import { danhMuc, layDuLieuBai } from './bai-du-lieu';
import { damBaoBang, ghiNhatKy, layIp } from './db';
import {
  batDauHoacTiepTucThi,
  chonDapAnBaiThi,
  danhDauDocTaiLieu,
  danhDauXemMuc,
  docBaiThiDangLam,
  layNoiDungNgay,
  nopBaiThi,
  nopDeOnTap,
  taoDeOnTap,
  thongTinTruocThi,
  tinhTrangThai5Ngay,
  xemKetQuaBaiThi,
} from './hoc-thi';
import {
  danhSachBanNoiDung,
  doiBanNoiDung,
  layBanDangDung,
  nhanNoiDungSheet,
} from './noi-dung';
import { dungLoTrinh } from './lo-trinh-hoc';
import {
  daBatAdmin,
  layChucVuChoForm,
  layHocVienTuPhien,
  xuLyDangNhap,
  xuLyDangNhapQuanTri,
  xuLyDangXuat,
  xuLyDoiVaiQuanTri,
  xuLyXoaDuLieuThuQuanTri,
} from './phien';
import {
  layBangHocVienQuanLy,
  layCauLoiVaCanhBao,
  layNhatKyQuanLy,
  xuatCsvHocVien,
} from './quan-ly';
import { dsTaiLieu } from './tai-lieu';
import {
  trangDangNhap,
  trangDangThi,
  trangKetQuaThi,
  trangNgay5,
  trangOnTapNgay,
  trangQuanLy,
  trangQuanTri,
  trangThongBaoLoi,
} from './trang';
import { trangChu, trangNgay } from './trang-hoc';
import { trangBenhSanPham, trangNguonAnh, trangTaiLieu, trangTraCuu } from './trang-tai-lieu';
import {
  coQuyenQuanLy,
  docCauHinh,
  gioHienTaiIso,
  gioHienTaiMs,
  type Env,
  type HocVien,
} from './types';

const app = new Hono<{ Bindings: Env }>();

app.use('*', async (c, next) => {
  await damBaoBang(c.env.DB);
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!c.res.headers.has('Cache-Control')) {
    c.header('Cache-Control', 'private, no-store');
  }
});

for (const path of ['/hoc', '/hoc/', '/hoc/index.html']) app.get(path, (c) => c.redirect('/', 302));

app.get('/hoc/bai.html', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const url = new URL(c.req.url);
  const khoa = await ngayBaiDangKhoa(c.env, phien.hocVien, c.req.query('bai') || 'N1');
  if (khoa) return c.html(trangThongBaoLoi(`Ngày ${khoa} đang khoá`, `Học xong Ngày ${khoa - 1} để mở.`,
    phien.hocVien, coQuyenQuanLy(c.env, phien.hocVien)), 403);
  const asset = await c.env.ASSETS.fetch(new Request(url, c.req.raw));
  const headers = new Headers(asset.headers);
  headers.set('Cache-Control', 'private, no-store');
  return new Response(asset.body, { status: asset.status, headers });
});

app.get('/hoc/du-lieu/:tep', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const tep = c.req.param('tep');
  const ten = tep.slice(0, -5);
  const hien = danhMucHien(c.env, phien.hocVien);
  if (tep === 'danh-muc.json') return c.json(hien);
  const data = tep.endsWith('.json') && (
    ['lien-ket', 'anh-dai-dien'].includes(ten) || hien.some(bai => bai.ma === ten)
  ) && layDuLieuBai(ten);
  const khoa = hien.some(bai => bai.ma === ten) ? await ngayBaiDangKhoa(c.env, phien.hocVien, ten) : undefined;
  if (khoa) return c.json({ error: `Học xong Ngày ${khoa - 1} để mở.` }, 403);
  return data ? c.json(data) : c.json({ error: 'Không tìm thấy bài.' }, 404);
});

// ======================== SỨC KHOẺ & SHEET ========================

app.get('/suc-khoe', async (c) => {
  const ban = await layBanDangDung(c.env.DB);
  return c.json({
    ok: true,
    ban: ban?.id ?? null,
    nhanLuc: ban?.nhanLuc ?? null,
  });
});

app.post('/api/sheet', async (c) => {
  const kq = await nhanNoiDungSheet(c.env, c.req.raw);
  return c.json(kq.body, kq.status as 200 | 401 | 413 | 422 | 503);
});

app.get('/anh/:id', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT mime, du_lieu FROM anh WHERE id = ? LIMIT 1')
    .bind(id)
    .first<{ mime: string; du_lieu: string }>();
  if (!row) return c.text('Không tìm thấy ảnh.', 404);
  const bytes = Uint8Array.from(Buffer.from(row.du_lieu, 'base64'));
  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'private, max-age=3600',
    },
  });
});

// ======================== ĐĂNG NHẬP / ĐĂNG XUẤT ========================

app.post('/api/dang-nhap', async (c) => {
  let vao: unknown;
  try {
    vao = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu đăng nhập không hợp lệ.' }, 400);
  }
  const kq = await xuLyDangNhap(c.env, c.req.raw, vao);
  if (kq.setCookie) c.header('Set-Cookie', kq.setCookie);
  return c.json(kq.body, kq.status as 200 | 400 | 401 | 429 | 503);
});

app.post('/api/dang-xuat', async (c) => {
  const kq = await xuLyDangXuat(c.env, c.req.raw);
  c.header('Set-Cookie', kq.setCookie);
  return c.json({ ok: true });
});

app.get('/dang-nhap', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (phien) return c.redirect('/', 302);
  const dsChucVu = await layChucVuChoForm(c.env);
  return c.html(trangDangNhap(dsChucVu));
});

app.post('/dang-nhap', async (c) => {
  const form = await c.req.parseBody();
  const vao = {
    hoTen: typeof form.hoTen === 'string' ? form.hoTen : '',
    maNv: typeof form.maNv === 'string' ? form.maNv : '',
    chucVu: typeof form.chucVu === 'string' ? form.chucVu : '',
  };
  const kq = await xuLyDangNhap(c.env, c.req.raw, vao);
  if (kq.status === 200 && kq.setCookie) {
    c.header('Set-Cookie', kq.setCookie);
    return c.redirect('/', 302);
  }
  const dsChucVu = await layChucVuChoForm(c.env);
  const tbLoi = typeof kq.body.error === 'string' ? kq.body.error : 'Không đăng nhập được.';
  return c.html(
    trangDangNhap(dsChucVu, tbLoi, vao),
    kq.status as 400 | 401 | 429 | 503,
  );
});

// ======================== CHẾ ĐỘ QUẢN TRỊ (ADMIN V2) ========================

app.get('/quan-tri', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (phien?.hocVien.laAdmin) return c.redirect('/', 302);
  const bat = daBatAdmin(c.env);
  return c.html(trangQuanTri(bat), bat ? 200 : 503);
});

app.post('/quan-tri', async (c) => {
  const form = await c.req.parseBody();
  const matKhau = typeof form.matKhau === 'string' ? form.matKhau : '';
  const kq = await xuLyDangNhapQuanTri(c.env, c.req.raw, { matKhau });
  if (kq.status === 200 && kq.setCookie) {
    c.header('Set-Cookie', kq.setCookie);
    return c.redirect('/', 302);
  }
  const tbLoi = typeof kq.body.error === 'string' ? kq.body.error : 'Mật khẩu không đúng.';
  return c.html(
    trangQuanTri(daBatAdmin(c.env), tbLoi),
    kq.status as 400 | 401 | 429 | 503,
  );
});

app.post('/api/quan-tri/dang-nhap', async (c) => {
  if (!daBatAdmin(c.env)) {
    return c.json({ error: 'Chưa bật chế độ admin.' }, 503);
  }
  let vao: unknown;
  try {
    vao = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu đăng nhập không hợp lệ.' }, 400);
  }
  const kq = await xuLyDangNhapQuanTri(c.env, c.req.raw, vao);
  if (kq.setCookie) c.header('Set-Cookie', kq.setCookie);
  return c.json(kq.body, kq.status as 200 | 401 | 429 | 503);
});

app.post('/api/quan-tri/vai', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!phien.hocVien.laAdmin) {
    return c.json({ error: 'Chỉ quản trị viên mới có quyền đổi vai xem thử.' }, 403);
  }
  let vao: unknown;
  try {
    vao = await c.req.json();
  } catch {
    return c.json({ error: 'JSON không hợp lệ.' }, 400);
  }
  const kq = await xuLyDoiVaiQuanTri(c.env, c.req.raw, phien.idPhien, vao);
  return c.json(kq.body, kq.status as 200 | 400);
});

app.post('/api/quan-tri/xoa-thu', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!phien.hocVien.laAdmin) {
    return c.json({ error: 'Chỉ quản trị viên mới có quyền xoá dữ liệu thử.' }, 403);
  }
  const kq = await xuLyXoaDuLieuThuQuanTri(c.env, c.req.raw);
  return c.json(kq.body, 200);
});

// ======================== API HỌC VIÊN ========================

app.get('/api/toi', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const ds = await tinhTrangThai5Ngay(c.env, phien.hocVien);
  return c.json({
    maNv: phien.hocVien.maNv,
    hoTen: phien.hocVien.hoTen,
    boPhan: phien.hocVien.boPhan,
    ...(phien.hocVien.laAdmin ? { laAdmin: true } : {}),
    ngay: ds.map((x) => ({
      ngay: x.ngay,
      xong: x.xong,
      phanTram: x.phanTram,
      khoa: x.khoa,
    })),
  });
});

app.get('/api/ngay/:n', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const ngay = Number.parseInt(c.req.param('n'), 10);
  const kq = await layNoiDungNgay(c.env, phien.hocVien, ngay);
  if (kq.status !== 200) return c.json(kq.body, kq.status);
  return c.json({
    ngay: kq.body.ngay,
    muc: kq.body.muc.map((m) => ({
      id: m.id,
      tieuDe: m.tieuDe,
      noiDung: m.noiDung,
      ...(m.anh ? { anh: m.anh } : {}),
      ...(m.video ? { video: m.video } : {}),
    })),
  });
});

app.post('/api/ngay/:n/xem', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const ngay = Number.parseInt(c.req.param('n'), 10);
  let vao: { muc?: unknown };
  try {
    vao = (await c.req.json()) as { muc?: unknown };
  } catch {
    return c.json({ error: 'JSON không hợp lệ.' }, 400);
  }
  const muc = typeof vao.muc === 'string' ? vao.muc : '';
  const kq = await danhDauXemMuc(c.env, c.req.raw, phien.hocVien, ngay, muc);
  return c.json({ phanTram: kq.body.phanTram, ...(kq.body.error ? { error: kq.body.error } : {}) }, kq.status as 200 | 400 | 403 | 404);
});

app.post('/api/tai-lieu/:slug/xong', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const vao = (await c.req.json().catch(() => null)) as { muc?: unknown } | null;
  if (!vao) return c.json({ error: 'JSON không hợp lệ.' }, 400);
  const muc = typeof vao.muc === 'string' && vao.muc ? vao.muc : undefined;
  const kq = await danhDauDocTaiLieu(c.env, c.req.raw, phien.hocVien, c.req.param('slug'), muc);
  return c.json(kq.body, kq.status as 200 | 400 | 403 | 404);
});

app.post('/api/ngay/:n/on-tap', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const ngay = Number.parseInt(c.req.param('n'), 10);
  const kq = await taoDeOnTap(c.env, c.req.raw, phien.hocVien, ngay);
  return c.json(kq.body, kq.status as 200 | 403 | 404 | 409);
});

app.post('/api/on-tap/:id/nop', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  let vao: unknown;
  try {
    vao = await c.req.json();
  } catch {
    return c.json({ error: 'JSON không hợp lệ.' }, 400);
  }
  const kq = await nopDeOnTap(c.env, c.req.raw, phien.hocVien, c.req.param('id'), vao);
  return c.json(kq.body, kq.status as 200 | 404 | 409);
});

// ======================== API BÀI THI ========================

app.post('/api/thi', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const kq = await batDauHoacTiepTucThi(c.env, c.req.raw, phien.hocVien);
  return c.json(kq.body, kq.status as 200 | 403 | 409);
});

app.post('/api/thi/:id/chon', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  let vao: unknown;
  try {
    vao = await c.req.json();
  } catch {
    return c.json({ error: 'JSON không hợp lệ.' }, 400);
  }
  const kq = await chonDapAnBaiThi(c.env, c.req.raw, phien.hocVien, c.req.param('id'), vao);
  return c.json(kq.body, kq.status as 200 | 400 | 404 | 409);
});

app.post('/api/thi/:id/nop', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const kq = await nopBaiThi(c.env, c.req.raw, phien.hocVien, c.req.param('id'));
  return c.json(kq.body, kq.status as 200 | 404 | 409);
});

app.get('/api/thi/:id/ket-qua', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  const kq = await xemKetQuaBaiThi(c.env, phien.hocVien, c.req.param('id'));
  return c.json(kq.body, kq.status as 200 | 403 | 404 | 409);
});

// ======================== API QUẢN LÝ ========================

app.get('/api/quan-ly/hoc-vien', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.json({ error: 'Bạn không có quyền truy cập mục Quản lý.' }, 403);
  }
  const ds = await layBangHocVienQuanLy(c.env);
  await ghiNhatKy(c.env.DB, {
    luc: gioHienTaiIso(c.env, c.req.raw),
    maNv: phien.hocVien.maNv,
    viec: 'quan_ly_xem',
    chiTiet: { muc: 'hoc-vien' },
    ip: layIp(c.req.raw),
  });
  return c.json({
    hocVien: ds.map((h) => ({
      maNv: h.maNv,
      hoTen: h.hoTen,
      boPhan: h.boPhan,
      ngayDangHoc: h.ngayDangHoc,
      soLanThi: h.soLanThi,
      diemCaoNhat: h.diemCaoNhat,
      dat: h.dat,
      baiDaQua: h.baiDaQua,
      tongBai: h.tongBai,
      hocBaiLanCuoi: h.hocBaiLanCuoi,
    })),
  });
});

app.get('/api/quan-ly/hoc-vien.csv', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.json({ error: 'Bạn không có quyền truy cập mục Quản lý.' }, 403);
  }
  const ds = await layBangHocVienQuanLy(c.env);
  await ghiNhatKy(c.env.DB, {
    luc: gioHienTaiIso(c.env, c.req.raw),
    maNv: phien.hocVien.maNv,
    viec: 'quan_ly_tai_csv',
    chiTiet: { soHocVien: ds.length },
    ip: layIp(c.req.raw),
  });
  return new Response(xuatCsvHocVien(ds), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hoc-vien-dao-tao.csv"',
      'Cache-Control': 'no-store',
    },
  });
});

app.get('/api/quan-ly/cau-loi', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.json({ error: 'Bạn không có quyền truy cập mục Quản lý.' }, 403);
  }
  const { cauLoi } = await layCauLoiVaCanhBao(c.env);
  return c.json({ cauLoi });
});

app.get('/api/quan-ly/nhat-ky', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.json({ error: 'Bạn không có quyền truy cập mục Quản lý.' }, 403);
  }
  const maNv = c.req.query('maNv');
  const dong = await layNhatKyQuanLy(c.env.DB, maNv);
  return c.json({ dong });
});

app.post('/api/quan-ly/noi-dung/doi-ban', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.json({ error: 'Bạn không có quyền truy cập mục Quản lý.' }, 403);
  }
  let vao: { ban?: unknown };
  try {
    vao = (await c.req.json()) as { ban?: unknown };
  } catch {
    return c.json({ error: 'JSON không hợp lệ.' }, 400);
  }
  const banId = typeof vao.ban === 'number' && Number.isInteger(vao.ban) ? vao.ban : 0;
  if (!banId) return c.json({ error: 'Mã bản nội dung không hợp lệ.' }, 400);
  const ok = await doiBanNoiDung(c.env.DB, banId);
  if (!ok) return c.json({ error: 'Không tìm thấy bản nội dung này.' }, 404);
  await ghiNhatKy(c.env.DB, {
    luc: gioHienTaiIso(c.env, c.req.raw),
    maNv: phien.hocVien.maNv,
    viec: 'quan_ly_doi_ban',
    chiTiet: { ban: banId },
    ip: layIp(c.req.raw),
  });
  return c.json({ ok: true, ban: banId });
});

app.route('/', apiBai);

// Bắt mọi đường /api/* không khớp: chưa có phiên thì trả 401 theo B5.
app.all('/api/*', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  return c.json({ error: 'Không tìm thấy đường dẫn API.' }, 404);
});

// ======================== CÁC MÀN HTML ========================

/** Dữ liệu chung của trang chủ, trang ngày và trang tài liệu. */
async function layLoTrinh(env: Env, hocVien: HocVien) {
  const ban = await layBanDangDung(env.DB);
  const [dsNgay, tienDo] = await Promise.all([
    tinhTrangThai5Ngay(env, hocVien, ban), docTienDo(env.DB, hocVien.maNv),
  ]);
  const taiLieu = ban ? dsTaiLieu(env, ban.goi, hocVien.boPhan) : [];
  return { ban, taiLieu, loTrinh: dungLoTrinh(env, hocVien, dsNgay, taiLieu, tienDo) };
}

app.get('/', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const { ban, loTrinh } = await layLoTrinh(c.env, phien.hocVien);
  return c.html(trangChu(phien.hocVien, coQuyenQuanLy(c.env, phien.hocVien), loTrinh, Boolean(ban)));
});

app.get('/tra-cuu', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const ban = await layBanDangDung(c.env.DB);
  return c.html(trangTraCuu(phien.hocVien, coQuyenQuanLy(c.env, phien.hocVien), ban ? dsTaiLieu(c.env, ban.goi, phien.hocVien.boPhan) : []));
});

app.get('/benh-san-pham', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  return c.html(trangBenhSanPham(phien.hocVien, coQuyenQuanLy(c.env, phien.hocVien), new Map(danhMuc.map((b) => [b.ma, b.ten]))));
});

app.get('/nguon-anh', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  return c.html(trangNguonAnh(phien.hocVien, coQuyenQuanLy(c.env, phien.hocVien)));
});

app.get('/tai-lieu/:slug', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  const { taiLieu, loTrinh } = await layLoTrinh(c.env, phien.hocVien);
  const tl = taiLieu.find((t) => t.slug === c.req.param('slug'));
  if (!tl) return c.html(trangThongBaoLoi('Không tìm thấy tài liệu', 'Tài liệu này không có trong khoá học của bạn.', phien.hocVien, ql), 404);
  const { tt, lan } = loTrinh[tl.ngay - 1];
  const muc = lan.flatMap((l) => l.chuong).flatMap((x) => x.muc);
  const viTri = muc.findIndex((m) => m.ma === tl.slug);
  const ke = [...muc.slice(viTri + 1), ...muc.slice(0, viTri)].find((m) => !m.xong);
  const tiep = ke ? { nhan: 'Học mục tiếp theo', href: ke.href } : { nhan: `Về Ngày ${tl.ngay}`, href: `/ngay/${tl.ngay}` };
  return c.html(trangTaiLieu(phien.hocVien, ql, tl, tt.daXem, tt.khoa, tiep));
});

app.get('/ngay/5', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const tt = await thongTinTruocThi(c.env, c.req.raw, phien.hocVien);
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  if (tt.khoa) {
    return c.html(
      trangThongBaoLoi(
        'Ngày 5 đang khoá',
        'Bạn cần học xong Ngày 1–4 và vượt qua bài ôn nhanh từng ngày để mở bài kiểm tra cuối khoá.',
        phien.hocVien,
        ql,
      ),
      403,
    );
  }
  return c.html(trangNgay5(phien.hocVien, ql, docCauHinh(c.env), tt));
});

app.get('/ngay/:n', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const ngay = Number.parseInt(c.req.param('n'), 10);
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  const kq = await layNoiDungNgay(c.env, phien.hocVien, ngay);
  if (kq.status === 403) {
    return c.html(trangThongBaoLoi(`Ngày ${ngay} đang khoá`, kq.body.error, phien.hocVien, ql), 403);
  }
  if (kq.status !== 200) {
    return c.html(trangThongBaoLoi('Không tìm thấy trang', kq.body.error, phien.hocVien, ql), 404);
  }
  if (kq.body.trangThai.chuaCoNoiDung) {
    return c.html(
      trangThongBaoLoi(`Ngày ${ngay} đang soạn nội dung`, 'Tạm thời không cần học ngày này, bạn học tiếp ngày sau được luôn.', phien.hocVien, ql),
    );
  }
  const { loTrinh } = await layLoTrinh(c.env, phien.hocVien);
  return c.html(trangNgay(phien.hocVien, ql, loTrinh[ngay - 1]));
});

app.get('/ngay/:n/on-tap', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const ngay = Number.parseInt(c.req.param('n'), 10);
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  if (!Number.isInteger(ngay) || ngay < 1 || ngay > 4) {
    return c.html(trangThongBaoLoi('Không tìm thấy ngày ôn tập', 'Chỉ ôn nhanh cho Ngày 1–4.', phien.hocVien, ql), 404);
  }
  const ds = await tinhTrangThai5Ngay(c.env, phien.hocVien);
  const tt = ds[ngay - 1];
  if (tt.chuaCoNoiDung) return c.redirect(`/ngay/${ngay}`, 302);
  if (tt.khoa) {
    return c.html(
      trangThongBaoLoi(`Ngày ${ngay} đang khoá`, `Học xong Ngày ${ngay - 1} để mở.`, phien.hocVien, ql),
      403,
    );
  }
  return c.html(trangOnTapNgay(phien.hocVien, ql, ngay, tt));
});

app.get('/thi/:id', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const id = c.req.param('id');
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  const bai = await docBaiThiDangLam(c.env, c.req.raw, phien.hocVien, id);
  if (bai.trangThai === 'da_nop') {
    return c.redirect(`/thi/${id}/ket-qua`, 302);
  }
  if (bai.trangThai === 'khong_co') {
    return c.html(
      trangThongBaoLoi('Không tìm thấy bài thi', 'Bài thi không tồn tại hoặc không thuộc tài khoản của bạn.', phien.hocVien, ql),
      404,
    );
  }
  return c.html(trangDangThi(phien.hocVien, ql, bai, gioHienTaiMs(c.env, c.req.raw)));
});

app.get('/thi/:id/ket-qua', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  const id = c.req.param('id');
  const ql = coQuyenQuanLy(c.env, phien.hocVien);
  const kq = await xemKetQuaBaiThi(c.env, phien.hocVien, id);
  if (kq.status !== 200 || !kq.meta) {
    const tbLoi = typeof kq.body.error === 'string' ? kq.body.error : 'Bài thi không tồn tại.';
    return c.html(
      trangThongBaoLoi(
        'Không xem được kết quả',
        tbLoi,
        phien.hocVien,
        ql,
      ),
      kq.status as 403 | 404 | 409,
    );
  }
  return c.html(trangKetQuaThi(phien.hocVien, ql, kq.meta, docCauHinh(c.env).diemDat));
});

app.get('/quan-ly', async (c) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, true);
  if (!phien) return c.redirect('/dang-nhap', 302);
  if (!coQuyenQuanLy(c.env, phien.hocVien)) {
    return c.html(
      trangThongBaoLoi(
        'Không có quyền truy cập',
        'Tài khoản của bạn không nằm trong danh sách quản lý đào tạo.',
        phien.hocVien,
        false,
      ),
      403,
    );
  }
  const tabRaw = c.req.query('tab') ?? 'hoc-vien';
  const tab: 'hoc-vien' | 'noi-dung' | 'cau-loi' | 'nhat-ky' =
    tabRaw === 'noi-dung' || tabRaw === 'cau-loi' || tabRaw === 'nhat-ky' ? tabRaw : 'hoc-vien';
  const boPhanLoc = c.req.query('boPhan') ?? '';
  const trangThaiLoc = c.req.query('trangThai') ?? '';
  const maNvNhatKy = c.req.query('maNv') ?? '';

  await ghiNhatKy(c.env.DB, {
    luc: gioHienTaiIso(c.env, c.req.raw),
    maNv: phien.hocVien.maNv,
    viec: 'quan_ly_xem',
    chiTiet: { tab },
    ip: layIp(c.req.raw),
  });

  const baiCua = c.req.query('baiCua');
  const baoCao = tab === 'hoc-vien' ? await baoCaoBai(c.env, Boolean(baiCua) || c.env.BAI_BAT_BUOC === '1') : null;
  const [dsHocVien, dsBan, loiVaCb, nhatKy] = await Promise.all([
    baoCao ? layBangHocVienQuanLy(c.env, baoCao) : [],
    danhSachBanNoiDung(c.env.DB),
    layCauLoiVaCanhBao(c.env),
    tab === 'nhat-ky' ? layNhatKyQuanLy(c.env.DB, maNvNhatKy) : Promise.resolve([]),
  ]);

  return c.html(
    trangQuanLy(phien.hocVien, {
      tab,
      boPhanLoc,
      trangThaiLoc,
      maNvNhatKy,
      dsHocVien,
      baoCao,
      baiCua,
      dsBan,
      cauLoi: loiVaCb.cauLoi,
      canhBaoDe: loiVaCb.canhBaoDe,
      nhatKy,
    }),
  );
});

export default app;
