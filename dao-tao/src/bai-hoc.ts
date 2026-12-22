import { Hono, type Context } from 'hono';
import { danhMuc, layBai, type CauBaiHoc } from './bai-du-lieu';
import { CHUA_CO_BAI_KIEM_TRA, cauChamDiem, coBaiKiemTra, danhMucHien, docTienDo,
  loTrinhHien, type TienDoBai } from './bai-tien-do';
import { tinhTrangThai5Ngay } from './hoc-thi';
import { ghiNhatKy, layIp } from './db';
import { layHocVienTuPhien } from './phien';
import { coQuyenQuanLy, gioHienTaiIso, type Env, type HocVien } from './types';

function tron<T>(list: readonly T[]): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function taoCau(q: CauBaiHoc, id: number) {
  const choices = q.kieu === 'dung-sai' ? ['Đúng', 'Sai'] : q.lua_chon;
  const thuTu = choices && tron(choices.map((_, index) => index));
  const lua_chon = thuTu?.map(i => choices![i]);
  const cap = q.cap && tron(q.cap);
  const { kieu, de, slide_lien_quan, cho_duyet, on_tap, nhieu, con, man, truong, ngu_canh } = q;
  return {
    hien: {
      id, kieu, de, slide_lien_quan, cho_duyet, on_tap, nhieu, con, man, truong, ngu_canh, lua_chon,
      ve_trai: cap?.map(([trai]) => trai),
      ve_phai: cap && tron([...new Set(cap.map(([, phai]) => phai))]),
    },
    dung: cap?.map(([, phai]) => phai) ?? q.dap_an?.map(i => thuTu ? thuTu.indexOf(Number(i)) : i),
    giai_thich: q.giai_thich ?? (thuTu && q.dap_an?.map(i => choices![Number(i)]).join(', ')) ?? '',
    thuTu: Boolean(cap || truong),
    ketQua: null as boolean | null,
  };
}

interface DeBai {
  on_tap: boolean;
  cau: ReturnType<typeof taoCau>[];
  seal?: string;
}

interface LanLam {
  id: string;
  ma_bai: string;
  nop_luc: string | null;
  de_json: string;
  dung: number | null;
  tong: number;
  dat: number;
}

type BaiContext = { Bindings: Env; Variables: { hocVien: HocVien } };
export const apiBai = new Hono<BaiContext>();
const canDangNhap = async (c: Context<BaiContext>, next: () => Promise<void>) => {
  const phien = await layHocVienTuPhien(c.env, c.req.raw, false);
  if (!phien) return c.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401);
  c.set('hocVien', phien.hocVien);
  await next();
};

async function docBody(c: Context<BaiContext>): Promise<Record<string, unknown> | null> {
  const reader = c.req.raw.body?.getReader();
  if (!reader) return null;
  try {
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 16_384) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
function baiHien(c: Context<BaiContext>, ma: string) {
  return loTrinhHien(c.env, c.get('hocVien')).some(item => item.ma === ma) ? layBai(ma) : undefined;
}
function lanCuaToi(c: Context<BaiContext>, id: string) {
  return c.env.DB.prepare(`
    SELECT id, ma_bai, nop_luc, de_json, dung, tong, dat FROM bai_hoc_lan WHERE id = ? AND ma_nv = ?
  `).bind(id, c.get('hocVien').maNv).first<LanLam>();
}
function cauSai(de: DeBai) {
  return de.cau.filter(q => q.ketQua === false && !q.hien.on_tap)
    .map(q => ({ de: q.hien.de, slide_lien_quan: q.hien.slide_lien_quan }));
}
function ketQua(row: LanLam) {
  const de: DeBai | { on_tap: boolean; sai: ReturnType<typeof cauSai> } = JSON.parse(row.de_json);
  return {
    dung: row.dung, tong: row.tong, dat: Boolean(row.dat), on_tap: de.on_tap,
    sai: 'sai' in de ? de.sai : cauSai(de),
  };
}

apiBai.get('/api/bai', canDangNhap, async c => {
  const hocVien = c.get('hocVien');
  const [rows, tt] = await Promise.all([
    docTienDo(c.env.DB, hocVien.maNv),
    hocVien.laAdmin ? [] : tinhTrangThai5Ngay(c.env, hocVien),
  ]);
  const ten = new Map(danhMuc.map(b => [b.ma, b.ten]));
  return c.json({ quan_tri: Boolean(hocVien.laAdmin), bai: loTrinhHien(c.env, hocVien).map(({ ma, ngay }) => ({
    ngay, ten: ten.get(ma),
    khoa: tt[ngay - 1]?.khoa ?? false,
    ...(rows.get(ma) ?? { ma_bai: ma, slide: 0, da_xem: [], qua_bai: 0, diem_cao: 0, so_lan: 0, qua_luc: null, cap_nhat: null }),
    co_kiem_tra: coBaiKiemTra(ma),
  })) });
});

export async function ngayBaiDangKhoa(env: Env, hocVien: HocVien, ma: string) {
  const ngay = loTrinhHien(env, hocVien).find(bai => bai.ma === ma)?.ngay;
  if (!ngay || ngay === 1 || hocVien.laAdmin || env.MO_KHOA_THEO_NGAY === '0') return undefined;
  const trangThai = await tinhTrangThai5Ngay(env, hocVien);
  return trangThai[ngay - 1]?.khoa ? ngay : undefined;
}

apiBai.post('/api/bai/:ma/tien-do', canDangNhap, async c => {
  const ma = c.req.param('ma')!;
  const bai = baiHien(c, ma);
  if (!bai) return c.json({ error: 'Không tìm thấy bài.' }, 404);
  const khoa = await ngayBaiDangKhoa(c.env, c.get('hocVien'), ma);
  if (khoa) return c.json({ error: `Học xong Ngày ${khoa - 1} để mở.` }, 403);
  const data = await docBody(c);
  const valid = (item: unknown): item is number =>
    typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < bai.slide.length;
  if (!data || !valid(data.slide) || !Array.isArray(data.da_xem) || data.da_xem.length > bai.slide.length ||
      !data.da_xem.every(valid)) return c.json({ error: 'Tiến độ không hợp lệ.' }, 400);
  const daXem = [...new Set([...data.da_xem, data.slide])];
  await c.env.DB.prepare(`
    INSERT INTO bai_hoc (ma_nv, ma_bai, slide, da_xem, cap_nhat) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (ma_nv, ma_bai) DO UPDATE SET slide = excluded.slide, cap_nhat = MAX(cap_nhat, excluded.cap_nhat),
      da_xem = (SELECT json_group_array(value) FROM (
        SELECT value FROM json_each(bai_hoc.da_xem) UNION SELECT value FROM json_each(excluded.da_xem)
      ))
  `).bind(c.get('hocVien').maNv, ma, data.slide, JSON.stringify(daXem), gioHienTaiIso(c.env, c.req.raw)).run();
  return c.json({ ok: true });
});

apiBai.post('/api/bai/:ma/bat-dau', canDangNhap, async c => {
  const ma = c.req.param('ma')!;
  const bai = baiHien(c, ma);
  if (!bai) return c.json({ error: 'Không tìm thấy bài.' }, 404);
  const khoa = await ngayBaiDangKhoa(c.env, c.get('hocVien'), ma);
  if (khoa) return c.json({ error: `Học xong Ngày ${khoa - 1} để mở.` }, 403);
  const data = await docBody(c);
  const on_tap = data?.on_tap === true;
  const scored = cauChamDiem(bai);
  if (!on_tap && scored.length < 5) return c.json({ ma: 'chua_co_bai_kiem_tra', error: CHUA_CO_BAI_KIEM_TRA }, 422);
  const bank = on_tap ? scored.length < 5 ? bai.cau_hoi : bai.cau_hoi.filter(q => q.cho_duyet || q.on_tap) : scored;
  if (bank.length === 0) return c.json({ error: 'Bài này chưa có câu ôn tập.' }, 422);
  const cau = tron(bank).slice(0, 5).map(taoCau);
  const id = crypto.randomUUID();
  const maNv = c.get('hocVien').maNv;
  const luc = gioHienTaiIso(c.env, c.req.raw);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO bai_hoc_lan (id, ma_nv, ma_bai, bat_dau, de_json, tong) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, maNv, ma, luc, JSON.stringify({ on_tap, cau }), cau.length),
    c.env.DB.prepare("INSERT INTO nhat_ky (luc, ma_nv, viec, chi_tiet, ip) VALUES (?, ?, 'bai_bat_dau', ?, ?)")
      .bind(luc, maNv, JSON.stringify({ ma, id, on_tap }), layIp(c.req.raw)),
  ]);
  return c.json({ id, on_tap, cau: cau.map(q => q.hien) });
});

apiBai.post('/api/bai/lan/:id/chon', canDangNhap, async c => {
  const id = c.req.param('id')!;
  const data = await docBody(c);
  if (!data || typeof data.cau !== 'number' || !Array.isArray(data.chon)) {
    return c.json({ error: 'Câu trả lời không hợp lệ.' }, 400);
  }
  const values: unknown[] = data.chon;
  if (values.length > 30 || !values.every(v => typeof v === 'number' || typeof v === 'string')) {
    return c.json({ error: 'Câu trả lời không hợp lệ.' }, 400);
  }
  for (let i = 0; i < 5; i++) {
    const row = await lanCuaToi(c, id);
    if (!row || !baiHien(c, row.ma_bai)) return c.json({ error: 'Không tìm thấy lần làm bài.' }, 404);
    if (row.nop_luc) return c.json({ error: 'Bài đã nộp.' }, 409);
    const de: DeBai = JSON.parse(row.de_json);
    const q = de.cau.find(item => item.hien.id === data.cau);
    if (!q) return c.json({ error: 'Câu hỏi không nằm trong đề.' }, 400);
    const feedback = (dung: boolean) => ({
      dung, giai_thich: q.giai_thich, slide_lien_quan: q.hien.slide_lien_quan,
      ...((q.hien.lua_chon || q.hien.man) && !q.hien.on_tap ? { dap_an: q.dung } : {}),
      ...(!dung && q.hien.ve_trai ? { cap_dung: q.hien.ve_trai.map((trai, j) => [trai, q.dung?.[j]]) } : {}),
    });
    if (q.ketQua !== null) return c.json({
      error: 'Câu này đã được trả lời.', ma: 'da_chon', ket_qua: feedback(q.ketQua),
    }, 409);
    const key = q.dung ?? [];
    const dung = !q.hien.on_tap && key.length > 0 && values.length === key.length &&
      (q.thuTu ? key.every((v, j) => values[j] === v) : key.every(v => values.includes(v)));
    q.ketQua = dung;
    const update = await c.env.DB.prepare(`
      UPDATE bai_hoc_lan SET de_json = ?
      WHERE id = ? AND ma_nv = ? AND nop_luc IS NULL AND de_json = ?
    `).bind(JSON.stringify(de), id, c.get('hocVien').maNv, row.de_json).run();
    if (update.meta.changes) return c.json(feedback(dung));
  }
  return c.json({ error: 'Chưa lưu được, bấm để thử lại.' }, 409);
});

apiBai.post('/api/bai/lan/:id/nop', canDangNhap, async c => {
  const id = c.req.param('id')!;
  const row = await lanCuaToi(c, id);
  if (!row || !baiHien(c, row.ma_bai)) return c.json({ error: 'Không tìm thấy lần làm bài.' }, 404);
  if (row.nop_luc) return c.json(ketQua(row));
  const de: DeBai = JSON.parse(row.de_json);
  if (de.cau.some(q => q.ketQua === null)) return c.json({ error: 'Còn câu chưa trả lời.' }, 400);
  const dung = de.cau.filter(q => q.ketQua).length;
  const dat = Number(!de.on_tap && row.tong === 5 && dung >= 4);
  const luc = gioHienTaiIso(c.env, c.req.raw);
  const maNv = c.get('hocVien').maNv;
  const deJson = JSON.stringify({ on_tap: de.on_tap, sai: cauSai(de), seal: crypto.randomUUID() });
  const guard = 'id = ? AND ma_nv = ? AND de_json = ?';
  const nhatKy = (viec: string, dieuKien = '') => c.env.DB.prepare(`
    INSERT INTO nhat_ky (luc, ma_nv, viec, chi_tiet, ip)
    SELECT ?, ma_nv, ?, ?, ? FROM bai_hoc_lan WHERE ${guard} ${dieuKien}
  `).bind(luc, viec, JSON.stringify({ ma: row.ma_bai, id, dung, tong: row.tong, on_tap: de.on_tap }),
    layIp(c.req.raw), id, maNv, deJson);

  const batch = [
    c.env.DB.prepare(`UPDATE bai_hoc_lan SET nop_luc = ?, dung = ?, dat = ?, de_json = ?
      WHERE id = ? AND ma_nv = ? AND nop_luc IS NULL AND de_json = ?`)
      .bind(luc, dung, dat, deJson, id, maNv, row.de_json),
    nhatKy('bai_nop'),
  ];
  if (!de.on_tap) {
    if (dat) batch.push(nhatKy('bai_qua', `AND NOT EXISTS (
      SELECT 1 FROM bai_hoc WHERE ma_nv = bai_hoc_lan.ma_nv AND ma_bai = bai_hoc_lan.ma_bai AND qua_bai = 1
    )`));
    batch.push(c.env.DB.prepare(`
      INSERT INTO bai_hoc (ma_nv, ma_bai, qua_bai, diem_cao, so_lan, qua_luc, cap_nhat)
      SELECT ma_nv, ma_bai, dat, dung, 1, CASE WHEN dat = 1 THEN nop_luc END, nop_luc
      FROM bai_hoc_lan WHERE ${guard}
      ON CONFLICT (ma_nv, ma_bai) DO UPDATE SET
        qua_bai = MAX(qua_bai, excluded.qua_bai), diem_cao = MAX(diem_cao, excluded.diem_cao),
        so_lan = so_lan + 1, qua_luc = COALESCE(qua_luc, excluded.qua_luc),
        cap_nhat = MAX(cap_nhat, excluded.cap_nhat)
    `).bind(id, maNv, deJson));
  }
  const [update] = await c.env.DB.batch(batch);
  if (!update.meta.changes) {
    const daNop = await lanCuaToi(c, id);
    return daNop?.nop_luc ? c.json(ketQua(daNop)) : c.json({ error: 'Chưa lưu được, bấm để thử lại.' }, 409);
  }
  return c.json(ketQua({ ...row, dung, dat, de_json: deJson }));
});

interface DongHocVien {
  ma_nv: string;
  ho_ten: string;
  bo_phan: string;
  da_qua: number;
  tong: number;
  hoc_cuoi: string | null;
  bai: TienDoBai[];
}

export async function baoCaoBai(env: Env, chiTiet = false) {
  const danhSach = danhMucHien(env);
  const active = new Set(danhSach.map(({ ma }) => ma));
  const eligible = new Set(danhSach.filter(({ ma }) => coBaiKiemTra(ma)).map(({ ma }) => ma));
  const [hv, td] = await env.DB.batch([
    env.DB.prepare("SELECT ma_nv, ho_ten, bo_phan FROM hoc_vien WHERE ma_nv != 'ADMIN' ORDER BY ho_ten, ma_nv"),
    env.DB.prepare(`SELECT ma_nv, ma_bai, slide, da_xem, qua_bai, diem_cao, so_lan, qua_luc, cap_nhat
      FROM bai_hoc WHERE ma_nv != 'ADMIN'`),
  ]);
  const rows = new Map((hv.results as Pick<DongHocVien, 'ma_nv' | 'ho_ten' | 'bo_phan'>[])
    .map(row => [row.ma_nv, { ...row, da_qua: 0, tong: eligible.size, hoc_cuoi: null, bai: [] } as DongHocVien]));
  const passes = new Map<string, number>();
  for (const r of td.results as (Omit<TienDoBai, 'da_xem'> & { ma_nv: string; da_xem: string })[]) {
    const user = rows.get(r.ma_nv);
    if (!user || !active.has(r.ma_bai)) continue;
    if (eligible.has(r.ma_bai) && r.qua_bai) {
      user.da_qua++;
      passes.set(r.ma_bai, (passes.get(r.ma_bai) ?? 0) + 1);
    }
    if (r.cap_nhat && (!user.hoc_cuoi || r.cap_nhat > user.hoc_cuoi)) user.hoc_cuoi = r.cap_nhat;
    if (chiTiet) {
      const { ma_nv: _maNv, ...progress } = r;
      user.bai.push({ ...progress, da_xem: JSON.parse(r.da_xem) });
    }
  }
  return {
    hoc_vien: [...rows.values()],
    bai: danhSach.map(x => ({ ...x, co_kiem_tra: eligible.has(x.ma) })),
    chua_qua: danhSach.filter(x => eligible.has(x.ma))
      .map(x => ({ ...x, so_nguoi: rows.size - (passes.get(x.ma) ?? 0) }))
      .filter(x => x.so_nguoi > 0)
      .sort((a, b) => b.so_nguoi - a.so_nguoi).slice(0, 5),
  };
}

export function oCsv(value: unknown): string {
  let s = String(value ?? '');
  if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}

apiBai.get('/api/quan-ly/bai-hoc', canDangNhap, async c => {
  if (!coQuyenQuanLy(c.env, c.get('hocVien'))) return c.json({ error: 'Bạn không có quyền quản lý.' }, 403);
  await ghiNhatKy(c.env.DB, { luc: gioHienTaiIso(c.env, c.req.raw), maNv: c.get('hocVien').maNv,
    viec: 'quan_ly_xem', chiTiet: { muc: 'bai-hoc' }, ip: layIp(c.req.raw) });
  return c.json(await baoCaoBai(c.env, true));
});
apiBai.get('/api/quan-ly/bai-hoc.csv', canDangNhap, async c => {
  if (!coQuyenQuanLy(c.env, c.get('hocVien'))) return c.json({ error: 'Bạn không có quyền quản lý.' }, 403);
  const { hoc_vien } = await baoCaoBai(c.env);
  await ghiNhatKy(c.env.DB, { luc: gioHienTaiIso(c.env, c.req.raw), maNv: c.get('hocVien').maNv,
    viec: 'quan_ly_tai_csv', chiTiet: { muc: 'bai-hoc' }, ip: layIp(c.req.raw) });
  const rows = [['Mã NV', 'Họ tên', 'Bộ phận', 'Bài đã qua', 'Tổng bài chấm điểm', 'Học bài lần cuối'],
    ...hoc_vien.map(x => [x.ma_nv, x.ho_ten, x.bo_phan, x.da_qua, x.tong, x.hoc_cuoi])];
  return c.body('\uFEFF' + rows.map(row => row.map(oCsv).join(',')).join('\r\n'), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="bai-hoc.csv"',
  });
});
