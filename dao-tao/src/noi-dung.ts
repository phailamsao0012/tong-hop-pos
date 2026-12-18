// Nhận, lưu phiên bản và đọc nội dung Google Sheet (mục 4.1–4.5, B9–B11, B22–B26).
import { ghiNhatKy, layIp } from './db';
import { sha256Hex, soAnToan } from './ky';
import {
  docCauHinh,
  foldVi,
  gioHienTaiIso,
  type BoPhan,
  type ChuDeCauHoi,
  type Env,
} from './types';

const GIOI_HAN_THAN_BYTE = 8 * 1024 * 1024;
const GIOI_HAN_ANH_BYTE = 200 * 1024;
const SO_ANH_TOI_DA = 300;
const SO_BAN_GIU_LAI = 10;

export interface AnhO {
  hang: number;
  cot: number;
  url?: string;
  base64?: string;
  mime?: string;
}

export interface TabSheet {
  ten: string;
  gid?: number;
  hang: string[][];
  anh?: AnhO[];
}

export interface GoiSheet {
  file?: { id?: string; ten?: string };
  guiLuc?: string;
  tabs: TabSheet[];
}

export interface BuocPancake {
  soBuoc: string;
  lamGi: string;
  anh?: string;
  video?: string;
  luuY?: string;
}

export interface BangDuLieu {
  tenBang: string;
  tieuDeCot: string[];
  hang: string[][];
}

export interface DongKichBanCskh {
  giaiDoan: string;
  noiDung: string;
  thoai: string;
}

export interface MucBaiHoc {
  id: string;
  tieuDe: string;
  noiDung: string;
  anh?: string;
  video?: string;
  nhom?: string;
  quyCach?: string;
  linkTaiNguyen?: string;
  ghiChu?: string;
  bang?: BangDuLieu;
  dongKichBan?: DongKichBanCskh[];
  buoc?: BuocPancake[];
}

export interface CauHoiNganHang {
  ma: string;
  boPhan: 'chung' | BoPhan;
  chuDe: ChuDeCauHoi;
  cauHoi: string;
  dapAn: { nhan: 'A' | 'B' | 'C' | 'D'; chu: string }[];
  dapAnDung: 'A' | 'B' | 'C' | 'D';
  chuDapAnDung: string;
  giaiThich: string;
}

export interface CauHoiLoi {
  ma: string;
  lyDo: string;
}

export interface BanNoiDung {
  id: number;
  nhanLuc: string;
  sha256: string;
  tenFile: string;
  guiLuc: string;
  goi: GoiSheet;
}

export interface ThongTinBanTomTat {
  id: number;
  nhanLuc: string;
  tenFile: string;
  guiLuc: string;
  dangDung: boolean;
  soTab: number;
  soSanPham: number;
  soCauHoi: number;
  soCauLoi: number;
}

function timTab(tabs: TabSheet[], tenMucTieu: string): TabSheet | undefined {
  const dich = foldVi(tenMucTieu);
  return tabs.find((t) => foldVi(t.ten) === dich);
}

function o(hang: string[] | undefined, cot: number): string {
  const v = hang?.[cot];
  return typeof v === 'string' ? v.trim() : '';
}

function laLinkAnh(s: string): boolean {
  return /^https?:\/\/\S+/i.test(s) || s.startsWith('/anh/');
}

function anhCuaO(tab: TabSheet, chiSoHang: number, chiSoCot: number, giaTriO: string): string | undefined {
  if (laLinkAnh(giaTriO)) return giaTriO;
  if (!Array.isArray(tab.anh)) return undefined;
  // Apps Script có thể gửi toạ độ đếm từ 1 hoặc từ 0; khớp cả hai kiểu (ưu tiên 1-based).
  const khop =
    tab.anh.find((a) => a.hang === chiSoHang + 1 && a.cot === chiSoCot + 1 && a.url) ??
    tab.anh.find((a) => a.hang === chiSoHang && a.cot === chiSoCot && a.url);
  return khop?.url;
}

/** Xử lý POST /api/sheet từ Google Apps Script (mục 4.1). */
export async function nhanNoiDungSheet(
  env: Env,
  req: Request,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const luc = gioHienTaiIso(env, req);
  const ip = layIp(req);

  if (!env.SHEET_KEY?.trim()) {
    return { status: 503, body: { error: 'Chưa cấu hình khoá nhận sheet.' } };
  }
  const khoaGui = req.headers.get('x-sheet-key');
  if (!soAnToan(khoaGui, env.SHEET_KEY)) {
    await ghiNhatKy(env.DB, { luc, viec: 'tu_choi_sheet', chiTiet: { lyDo: 'sai_khoa' }, ip });
    return { status: 401, body: { error: 'Sai khoá nhận nội dung.' } };
  }

  const buf = await req.arrayBuffer();
  if (buf.byteLength > GIOI_HAN_THAN_BYTE) {
    await ghiNhatKy(env.DB, {
      luc,
      viec: 'tu_choi_sheet',
      chiTiet: { lyDo: 'qua_8mb', kichThuoc: buf.byteLength },
      ip,
    });
    return { status: 413, body: { error: 'Nội dung gửi lên vượt quá giới hạn 8 MB.' } };
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    await ghiNhatKy(env.DB, { luc, viec: 'tu_choi_sheet', chiTiet: { lyDo: 'json_loi' }, ip });
    return { status: 422, body: { error: 'Dữ liệu JSON không hợp lệ.' } };
  }

  if (!rawJson || typeof rawJson !== 'object' || !Array.isArray((rawJson as { tabs?: unknown }).tabs)) {
    await ghiNhatKy(env.DB, { luc, viec: 'tu_choi_sheet', chiTiet: { lyDo: 'thieu_tabs' }, ip });
    return { status: 422, body: { error: 'Thiếu danh sách tab trong dữ liệu gửi lên.' } };
  }

  const goi = rawJson as GoiSheet;
  const tabsSach: TabSheet[] = [];
  for (const t of goi.tabs) {
    if (!t || typeof t.ten !== 'string' || !Array.isArray(t.hang)) continue;
    const hangSach = t.hang.map((r) =>
      Array.isArray(r) ? r.map((c) => (c === null || c === undefined ? '' : String(c))) : [],
    );
    const anhSach: AnhO[] = [];
    if (Array.isArray(t.anh)) {
      for (const a of t.anh) {
        if (!a || typeof a.hang !== 'number' || typeof a.cot !== 'number') continue;
        if (typeof a.url === 'string' && a.url.trim()) {
          anhSach.push({ hang: a.hang, cot: a.cot, url: a.url.trim() });
        } else if (typeof a.base64 === 'string' && a.base64.trim()) {
          const b64 = a.base64.trim();
          const uocByte = Math.floor((b64.length * 3) / 4);
          if (uocByte > 0 && uocByte <= GIOI_HAN_ANH_BYTE) {
            const mime = typeof a.mime === 'string' && /^image\/(png|jpeg|webp|gif)$/i.test(a.mime) ? a.mime : 'image/jpeg';
            const idAnh = sha256Hex(b64).slice(0, 24);
            await env.DB.prepare(
              'INSERT INTO anh (id, mime, du_lieu, tao_luc) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
            )
              .bind(idAnh, mime, b64, luc)
              .run();
            anhSach.push({ hang: a.hang, cot: a.cot, url: `/anh/${idAnh}` });
          }
        }
      }
    }
    tabsSach.push({
      ten: t.ten,
      ...(typeof t.gid === 'number' ? { gid: t.gid } : {}),
      hang: hangSach,
      ...(anhSach.length > 0 ? { anh: anhSach } : {}),
    });
  }

  // Giới hạn tối đa 300 ảnh nén trong D1.
  await env.DB.prepare(
    `DELETE FROM anh WHERE id NOT IN (SELECT id FROM anh ORDER BY tao_luc DESC LIMIT ${SO_ANH_TOI_DA})`,
  ).run();

  const tabSp = timTab(tabsSach, 'SẢN PHẨM');
  if (!tabSp || tabSp.hang.length < 2) {
    await ghiNhatKy(env.DB, {
      luc,
      viec: 'tu_choi_sheet',
      chiTiet: { lyDo: 'thieu_tab_san_pham' },
      ip,
    });
    return { status: 422, body: { error: 'Thiếu tab bắt buộc SẢN PHẨM.' } };
  }

  const tenFile = typeof goi.file?.ten === 'string' && goi.file.ten.trim() ? goi.file.ten.trim() : 'MEGATECH TỔNG - THÚ Y';
  const guiLuc = typeof goi.guiLuc === 'string' && goi.guiLuc.trim() ? goi.guiLuc.trim() : luc;
  const goiLuu: GoiSheet = {
    file: { id: typeof goi.file?.id === 'string' ? goi.file.id : '', ten: tenFile },
    guiLuc,
    tabs: tabsSach,
  };

  // Băm theo nội dung các tab để gửi lại định kỳ mỗi giờ không sinh bản trùng.
  const băm = sha256Hex(JSON.stringify(tabsSach));
  const hienTai = await env.DB.prepare(
    'SELECT id, sha256 FROM noi_dung WHERE dang_dung = 1 ORDER BY id DESC LIMIT 1',
  ).first<{ id: number; sha256: string }>();

  if (hienTai && hienTai.sha256 === băm) {
    await ghiNhatKy(env.DB, {
      luc,
      viec: 'nhan_sheet',
      chiTiet: { ban: hienTai.id, moi: false },
      ip,
    });
    return { status: 200, body: { ok: true, ban: hienTai.id, moi: false } };
  }

  const chuoiJson = JSON.stringify(goiLuu);
  await env.DB.batch([
    env.DB.prepare('UPDATE noi_dung SET dang_dung = 0 WHERE dang_dung = 1'),
    env.DB.prepare(
      'INSERT INTO noi_dung (nhan_luc, sha256, ten_file, gui_luc, json, dang_dung) VALUES (?, ?, ?, ?, ?, 1)',
    ).bind(luc, băm, tenFile, guiLuc, chuoiJson),
  ]);

  const banMoi = await env.DB.prepare(
    'SELECT id FROM noi_dung WHERE dang_dung = 1 ORDER BY id DESC LIMIT 1',
  ).first<{ id: number }>();
  const idMoi = banMoi?.id ?? 1;

  // Giữ 10 bản gần nhất để quản lý có thể quay lại bản trước.
  await env.DB.prepare(
    `DELETE FROM noi_dung WHERE dang_dung = 0 AND id NOT IN (SELECT id FROM noi_dung ORDER BY id DESC LIMIT ${SO_BAN_GIU_LAI})`,
  ).run();

  await ghiNhatKy(env.DB, {
    luc,
    viec: 'nhan_sheet',
    chiTiet: { ban: idMoi, moi: true, soTab: tabsSach.length },
    ip,
  });
  return { status: 200, body: { ok: true, ban: idMoi, moi: true } };
}

export async function layBanDangDung(db: D1Database): Promise<BanNoiDung | null> {
  const r = await db
    .prepare(
      'SELECT id, nhan_luc, sha256, ten_file, gui_luc, json FROM noi_dung WHERE dang_dung = 1 ORDER BY id DESC LIMIT 1',
    )
    .first<{
      id: number;
      nhan_luc: string;
      sha256: string;
      ten_file: string | null;
      gui_luc: string | null;
      json: string;
    }>();
  if (!r) return null;
  try {
    const goi = JSON.parse(r.json) as GoiSheet;
    return {
      id: Number(r.id),
      nhanLuc: r.nhan_luc,
      sha256: r.sha256,
      tenFile: r.ten_file ?? 'MEGATECH TỔNG - THÚ Y',
      guiLuc: r.gui_luc ?? r.nhan_luc,
      goi,
    };
  } catch {
    return null;
  }
}

export async function danhSachBanNoiDung(db: D1Database): Promise<ThongTinBanTomTat[]> {
  const res = await db
    .prepare(
      'SELECT id, nhan_luc, ten_file, gui_luc, json, dang_dung FROM noi_dung ORDER BY id DESC LIMIT 10',
    )
    .all<{
      id: number;
      nhan_luc: string;
      ten_file: string | null;
      gui_luc: string | null;
      json: string;
      dang_dung: number;
    }>();
  return res.results.map((r) => {
    let soTab = 0;
    let soSanPham = 0;
    let soCauHoi = 0;
    let soCauLoi = 0;
    try {
      const goi = JSON.parse(r.json) as GoiSheet;
      soTab = goi.tabs?.length ?? 0;
      soSanPham = docMucNgay1(goi).length;
      const nh = docNganHangCauHoi(goi);
      soCauHoi = nh.cauHopLe.length;
      soCauLoi = nh.cauLoi.length;
    } catch {
      /* bỏ qua bản hỏng */
    }
    return {
      id: Number(r.id),
      nhanLuc: r.nhan_luc,
      tenFile: r.ten_file ?? 'MEGATECH TỔNG - THÚ Y',
      guiLuc: r.gui_luc ?? r.nhan_luc,
      dangDung: Number(r.dang_dung) === 1,
      soTab,
      soSanPham,
      soCauHoi,
      soCauLoi,
    };
  });
}

export async function doiBanNoiDung(db: D1Database, banId: number): Promise<boolean> {
  const co = await db
    .prepare('SELECT id FROM noi_dung WHERE id = ? LIMIT 1')
    .bind(banId)
    .first<{ id: number }>();
  if (!co) return false;
  await db.batch([
    db.prepare('UPDATE noi_dung SET dang_dung = 0 WHERE dang_dung = 1'),
    db.prepare('UPDATE noi_dung SET dang_dung = 1 WHERE id = ?').bind(banId),
  ]);
  return true;
}

/** Ngày 1: SẢN PHẨM (chung cho cả Sale và CSKH). */
export function docMucNgay1(goi: GoiSheet): MucBaiHoc[] {
  const tab = timTab(goi.tabs, 'SẢN PHẨM');
  if (!tab || tab.hang.length < 2) return [];
  const kq: MucBaiHoc[] = [];
  for (let i = 1; i < tab.hang.length; i++) {
    const r = tab.hang[i];
    const tenSp = o(r, 1);
    if (!tenSp || foldVi(tenSp) === 'ten san pham') continue;
    const quyCach = o(r, 2);
    const anh = anhCuaO(tab, i, 3, o(r, 3));
    const thongTin = o(r, 4);
    const linkTaiNguyen = o(r, 5);
    const ghiChu = o(r, 6);
    kq.push({
      id: `sp-${i}`,
      tieuDe: tenSp,
      noiDung: thongTin || tenSp,
      ...(anh ? { anh } : {}),
      ...(quyCach ? { quyCach } : {}),
      ...(linkTaiNguyen ? { linkTaiNguyen } : {}),
      ...(ghiChu ? { ghiChu } : {}),
    });
  }
  return kq;
}

function docKichBanTheoO(tab: TabSheet, tienToId: string, tenMacDinh: string): MucBaiHoc[] {
  const oCoChu: string[] = [];
  for (const r of tab.hang) {
    for (const c of r) {
      const s = typeof c === 'string' ? c.trim() : '';
      if (s && !/^https?:\/\/docs\.google\.com\/spreadsheets/i.test(s)) {
        oCoChu.push(s);
      }
    }
  }
  if (oCoChu.length === 0) return [];

  let tenNhom = tenMacDinh;
  let batDau = 0;
  // Nếu ô đầu chỉ có 1 dòng tiêu đề chung (vd "KỊCH BẢN THỬ SALE") và còn các bước phía sau thì lấy làm tên nhóm.
  if (oCoChu.length > 1 && !oCoChu[0].includes('\n') && !/^\d+[.)\s]/.test(oCoChu[0])) {
    tenNhom = oCoChu[0];
    batDau = 1;
  }

  const kq: MucBaiHoc[] = [];
  const dsBuoc = oCoChu.slice(batDau);
  dsBuoc.forEach((chu, idx) => {
    const dong = chu.split(/\r?\n/).map((d) => d.trim()).filter(Boolean);
    const tieuDe = dong[0] ?? `Bước ${idx + 1}`;
    const phanThan = dong.length > 1 ? dong.slice(1).join('\n') : tieuDe;
    kq.push({
      id: `${tienToId}-${idx + 1}`,
      tieuDe,
      noiDung: `${tenNhom}\n${phanThan}`,
      nhom: tenNhom,
    });
  });
  return kq;
}

function docBangKichBanTheoGiaiDoan(
  tab: TabSheet,
  tienToId = 'kb-cskh',
  tenNhom = 'Kịch bản CSKH theo giai đoạn',
  tienToTieuDe = '',
): MucBaiHoc[] {
  const nhomTheoGiaiDoan: { giaiDoan: string; dong: DongKichBanCskh[] }[] = [];
  let giaiDoanHienTai = tenNhom;

  for (const r of tab.hang) {
    const c0 = o(r, 0);
    const c1 = o(r, 1);
    const c2 = o(r, 2);
    if (!c0 && !c1 && !c2) continue;
    // Bỏ ô link Google Sheet thừa ở đầu tab (danh-gia.md mục 3.5) và dòng tiêu đề cột.
    if (/^https?:\/\/docs\.google\.com\/spreadsheets/i.test(c0 + c1 + c2)) continue;
    if (foldVi(c1) === 'noi dung' && foldVi(c2) === 'thoai') continue;
    if (foldVi(c0) === 'giai doan' && (foldVi(c1) === 'noi dung' || foldVi(c2) === 'thoai')) continue;

    if (c0) giaiDoanHienTai = c0;
    let nhom = nhomTheoGiaiDoan.find((n) => n.giaiDoan === giaiDoanHienTai);
    if (!nhom) {
      nhom = { giaiDoan: giaiDoanHienTai, dong: [] };
      nhomTheoGiaiDoan.push(nhom);
    }
    if (c1 || c2) {
      nhom.dong.push({ giaiDoan: giaiDoanHienTai, noiDung: c1, thoai: c2 });
    }
  }

  return nhomTheoGiaiDoan
    .filter((n) => n.dong.length > 0)
    .map((n, idx) => ({
      id: `${tienToId}-${idx + 1}`,
      tieuDe: tienToTieuDe ? `${tienToTieuDe} · ${n.giaiDoan}` : n.giaiDoan,
      nhom: tenNhom,
      noiDung: `${tenNhom}\n${n.dong.map((d) => `${d.noiDung ? d.noiDung + ': ' : ''}${d.thoai}`).join('\n')}`,
      dongKichBan: n.dong,
    }));
}

function laBangNhieuCotKichBan(tab: TabSheet): boolean {
  let soHangNhieuCot = 0;
  for (const r of tab.hang) {
    const c0 = o(r, 0);
    const c1 = o(r, 1);
    const c2 = o(r, 2);
    if (!c0 && !c1 && !c2) continue;
    if (foldVi(c1) === 'noi dung' && foldVi(c2) === 'thoai') return true;
    if (foldVi(c0) === 'giai doan' && (foldVi(c1) === 'noi dung' || foldVi(c2) === 'thoai')) return true;
    if (c1 && c2) soHangNhieuCot++;
  }
  return soHangNhieuCot >= 2;
}

const TEN_MUC_VO_GAO = 'Kịch bản Vô gạo (lúa)';

function docMucVoGao(tab: TabSheet): MucBaiHoc[] {
  if (laBangNhieuCotKichBan(tab)) {
    return docBangKichBanTheoGiaiDoan(tab, 'kb-vo-gao', TEN_MUC_VO_GAO, TEN_MUC_VO_GAO);
  }
  const ds = docKichBanTheoO(tab, 'kb-vo-gao', TEN_MUC_VO_GAO);
  return ds.map((m) => ({
    ...m,
    nhom: TEN_MUC_VO_GAO,
    tieuDe: `${TEN_MUC_VO_GAO} · ${m.tieuDe}`,
    noiDung: m.noiDung.startsWith(TEN_MUC_VO_GAO) ? m.noiDung : `${TEN_MUC_VO_GAO}\n${m.noiDung}`,
  }));
}

/** Ngày 2: Kịch bản riêng theo bộ phận + mục chung "Kịch bản Vô gạo (lúa)" đặt ở cuối (việc sửa lần 2). */
export function docMucNgay2(goi: GoiSheet, boPhan: BoPhan): MucBaiHoc[] {
  const kq: MucBaiHoc[] = [];
  if (boPhan === 'sale') {
    const tabSale = timTab(goi.tabs, 'SALE MYCOS');
    if (tabSale) kq.push(...docKichBanTheoO(tabSale, 'kb-sale', 'Kịch bản Sale'));
  } else {
    const tabKb = timTab(goi.tabs, 'KỊCH BẢN');
    if (tabKb) kq.push(...docBangKichBanTheoGiaiDoan(tabKb));
    const tabMycos = timTab(goi.tabs, 'CSKH MYCOS');
    if (tabMycos) kq.push(...docKichBanTheoO(tabMycos, 'kb-cskh-mycos', 'Kịch bản CSKH Mycos'));
  }
  const tabVoGao = timTab(goi.tabs, 'KỊCH BẢN VÔ GẠO');
  if (tabVoGao) {
    kq.push(...docMucVoGao(tabVoGao));
  }
  return kq;
}

function docTabBang(tab: TabSheet, id: string, tenBang: string): MucBaiHoc | null {
  const hangCoChu = tab.hang.filter((r) => r.some((x) => x.trim() !== ''));
  if (hangCoChu.length < 2) return null;
  const soCot = Math.max(...hangCoChu.map((r) => r.length));
  const chuanHang = (r: string[]) => Array.from({ length: soCot }, (_, i) => o(r, i));
  const tieuDeCot = chuanHang(hangCoChu[0]);
  const duLieu = hangCoChu.slice(1).map(chuanHang);
  const tomTat = duLieu.map((r) => r.filter(Boolean).join(' · ')).join('\n');
  return {
    id,
    tieuDe: tenBang,
    noiDung: tomTat || tenBang,
    bang: { tenBang, tieuDeCot, hang: duLieu },
  };
}

/** Ngày 3: Chương trình bán hàng theo bộ phận. */
export function docMucNgay3(goi: GoiSheet, boPhan: BoPhan): MucBaiHoc[] {
  if (boPhan === 'sale') {
    const tab = timTab(goi.tabs, 'CHƯƠNG TRÌNH SALE');
    if (!tab) return [];
    const m = docTabBang(tab, 'ct-sale-1', 'Chương trình bán hàng Sale');
    return m ? [m] : [];
  }
  const kq: MucBaiHoc[] = [];
  const tabLon = timTab(goi.tabs, 'GIÁ CSKH LỢN');
  if (tabLon) {
    const m = docTabBang(tabLon, 'ct-cskh-lon', 'Chương trình & Combo CSKH Lợn');
    if (m) kq.push(m);
  }
  const tabGa = timTab(goi.tabs, 'GIÁ CSKH GÀ');
  if (tabGa) {
    const m = docTabBang(tabGa, 'ct-cskh-ga', 'Chương trình & Combo CSKH Gà');
    if (m) kq.push(m);
  }
  return kq;
}

/** Ngày 4: Hướng dẫn dùng Pancake (Chung + bộ phận của học viên). */
export function docMucNgay4(goi: GoiSheet, boPhan: BoPhan): MucBaiHoc[] {
  const tab = timTab(goi.tabs, 'PANCAKE');
  if (!tab || tab.hang.length < 2) return [];

  const baiMap = new Map<
    string,
    { ma: string; boPhan: 'chung' | BoPhan; tenBai: string; buoc: BuocPancake[] }
  >();

  for (let i = 1; i < tab.hang.length; i++) {
    const r = tab.hang[i];
    const ma = o(r, 0);
    const bpRaw = foldVi(o(r, 1));
    if (!ma || foldVi(ma) === 'bai') continue;
    const bp: 'chung' | BoPhan | null =
      bpRaw === 'chung' ? 'chung' : bpRaw === 'sale' ? 'sale' : bpRaw === 'cskh' ? 'cskh' : null;
    if (!bp || (bp !== 'chung' && bp !== boPhan)) continue;

    const tenBai = o(r, 2) || ma;
    const soBuoc = o(r, 3) || String((baiMap.get(ma)?.buoc.length ?? 0) + 1);
    const lamGi = o(r, 4);
    const anh = anhCuaO(tab, i, 5, o(r, 5));
    const video = laLinkAnh(o(r, 6)) ? o(r, 6) : undefined;
    const luuY = o(r, 7) || undefined;

    let bai = baiMap.get(ma);
    if (!bai) {
      bai = { ma, boPhan: bp, tenBai, buoc: [] };
      baiMap.set(ma, bai);
    }
    bai.buoc.push({
      soBuoc,
      lamGi,
      ...(anh ? { anh } : {}),
      ...(video ? { video } : {}),
      ...(luuY ? { luuY } : {}),
    });
  }

  return [...baiMap.values()].map((b) => {
    const anhDau = b.buoc.find((x) => x.anh)?.anh;
    const videoDau = b.buoc.find((x) => x.video)?.video;
    return {
      id: b.ma,
      tieuDe: `${b.ma} · ${b.tenBai}`,
      nhom: b.boPhan === 'chung' ? 'Phần chung (Sale + CSKH)' : b.boPhan === 'sale' ? 'Phần riêng Sale' : 'Phần riêng CSKH',
      noiDung: b.buoc
        .map((x) => `Bước ${x.soBuoc}: ${x.lamGi}${x.luuY ? ` (Lưu ý: ${x.luuY})` : ''}${x.anh ? ` [${x.anh}]` : ''}`)
        .join('\n'),
      ...(anhDau ? { anh: anhDau } : {}),
      ...(videoDau ? { video: videoDau } : {}),
      buoc: b.buoc,
    };
  });
}

export function docMucTheoNgay(goi: GoiSheet, ngay: number, boPhan: BoPhan): MucBaiHoc[] {
  if (ngay === 1) return docMucNgay1(goi);
  if (ngay === 2) return docMucNgay2(goi, boPhan);
  if (ngay === 3) return docMucNgay3(goi, boPhan);
  if (ngay === 4) return docMucNgay4(goi, boPhan);
  return [];
}

/** Tài liệu tham khảo chung; tuyệt đối ẩn tab Bệnh & Phác đồ khi công tắc = 0 (mục 4.2, B10). */
export function docTaiLieuThamKhao(env: Env, goi: GoiSheet): BangDuLieu[] {
  const ch = docCauHinh(env);
  const ds: [string, string, boolean][] = [
    ['VACINE CHO LỢN', 'Lịch vaccine cho lợn', true],
    ['LỊCH CHĂM GÀ', 'Lịch chăm gà', true],
    ['BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC', 'Bệnh thường gặp sau khi chăm sóc', ch.hienTabBenh],
    ['PHÁC ĐỒ GÀ', 'Phác đồ gà', ch.hienPhacDo],
  ];
  const kq: BangDuLieu[] = [];
  for (const [tenTab, nhan, bat] of ds) {
    if (!bat) continue;
    const t = timTab(goi.tabs, tenTab);
    if (!t) continue;
    const m = docTabBang(t, foldVi(tenTab), nhan);
    if (m?.bang) kq.push(m.bang);
  }
  return kq;
}

function chuanChuDeCau(s: string): ChuDeCauHoi | null {
  const f = foldVi(s);
  if (f === 'san pham') return 'Sản phẩm';
  if (f === 'kich ban') return 'Kịch bản';
  if (f === 'chuong trinh') return 'Chương trình';
  if (f === 'pancake') return 'Pancake';
  return null;
}

/** Đọc tab BÀI TEST: tách câu hợp lệ đang BẬT và danh sách câu lỗi (mục 4.3, B11, B25). */
export function docNganHangCauHoi(goi: GoiSheet): {
  cauHopLe: CauHoiNganHang[];
  cauLoi: CauHoiLoi[];
} {
  const tab = timTab(goi.tabs, 'BÀI TEST');
  if (!tab || tab.hang.length < 2) return { cauHopLe: [], cauLoi: [] };

  const cauHopLe: CauHoiNganHang[] = [];
  const cauLoi: CauHoiLoi[] = [];
  const maDaGap = new Set<string>();

  for (let i = 1; i < tab.hang.length; i++) {
    const r = tab.hang[i];
    if (!r || r.every((x) => x.trim() === '')) continue;

    const ma = o(r, 0);
    if (foldVi(ma) === 'ma' && foldVi(o(r, 3)) === 'cau hoi') continue;
    if (!ma) {
      cauLoi.push({ ma: `DONG-${i + 1}`, lyDo: 'Thiếu mã câu hỏi' });
      continue;
    }

    const maKhoa = ma.toUpperCase();
    if (maDaGap.has(maKhoa)) {
      cauLoi.push({ ma, lyDo: 'Trùng mã câu hỏi' });
      continue;
    }
    maDaGap.add(maKhoa);

    const bat = o(r, 10).toLowerCase() === 'x';
    if (!bat) {
      // Câu tạm tắt (BẬT để trống): không ra đề và cũng không tính là câu lỗi.
      continue;
    }

    const bpFold = foldVi(o(r, 1));
    const boPhan: 'chung' | BoPhan | null =
      bpFold === 'chung' ? 'chung' : bpFold === 'sale' ? 'sale' : bpFold === 'cskh' ? 'cskh' : null;
    if (!boPhan) {
      cauLoi.push({ ma, lyDo: 'Bộ phận không hợp lệ (phải là Chung, Sale hoặc CSKH)' });
      continue;
    }

    const chuDe = chuanChuDeCau(o(r, 2));
    if (!chuDe) {
      cauLoi.push({ ma, lyDo: 'Chủ đề không hợp lệ (Sản phẩm, Kịch bản, Chương trình, Pancake)' });
      continue;
    }

    const cauHoi = o(r, 3);
    if (!cauHoi) {
      cauLoi.push({ ma, lyDo: 'Thiếu nội dung câu hỏi' });
      continue;
    }

    const nhanList: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
    const tatCaO: Record<'A' | 'B' | 'C' | 'D', string> = {
      A: o(r, 4),
      B: o(r, 5),
      C: o(r, 6),
      D: o(r, 7),
    };
    const dapAn = nhanList
      .filter((k) => tatCaO[k] !== '')
      .map((k) => ({ nhan: k, chu: tatCaO[k] }));

    if (dapAn.length < 2) {
      cauLoi.push({ ma, lyDo: 'Cần tối thiểu 2 đáp án không trống' });
      continue;
    }

    const dapAnRaw = o(r, 8).toUpperCase();
    if (dapAnRaw !== 'A' && dapAnRaw !== 'B' && dapAnRaw !== 'C' && dapAnRaw !== 'D') {
      cauLoi.push({ ma, lyDo: 'Thiếu đáp án đúng (A–D)' });
      continue;
    }

    const chuDapAnDung = tatCaO[dapAnRaw];
    if (!chuDapAnDung) {
      cauLoi.push({ ma, lyDo: `Đáp án đúng (${dapAnRaw}) trỏ vào ô đang trống` });
      continue;
    }

    cauHopLe.push({
      ma,
      boPhan,
      chuDe,
      cauHoi,
      dapAn,
      dapAnDung: dapAnRaw,
      chuDapAnDung,
      giaiThich: o(r, 9),
    });
  }

  return { cauHopLe, cauLoi };
}
