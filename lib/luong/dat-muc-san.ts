// Áp mức sàn cho nhiều nhóm và team một lượt từ tệp trên máy PC (31/12/2026). Số sàn nằm trong tệp, không ghi vào repo.
// Chỉ đổi phần mốc: lương cơ bản, hoa hồng, phần riêng từng người giữ nguyên. Ghi qua suaLuong nên có lịch sử như sửa trên web.
import { POS } from '@/lib/shared/report-model';
import { LUONG_CO_CHE_KEY, LUONG_GAN_KEY, readLuongSettings, suaLuong, teamCuaLuong } from '@/lib/luong/cai-dat';
import { LUONG_LICH_SU_KEY, thangSau } from '@/lib/luong/lich-su';
import { hoaHongReport } from '@/lib/luong/hoa-hong-report';
import { MA_CO_CHE, TEN_CO_CHE, type KpiLuong, type MaCoChe } from '@/lib/luong/hoa-hong-rules';
import { kiemSua, kpiSan, mucCuaNguoi, type SuaLuong } from '@/lib/luong/muc-luong';
import { LUONG_THANG_KEY, docPhienBan, laThang } from '@/lib/luong/phien-ban';

export const KHOA_LUONG = [LUONG_CO_CHE_KEY, LUONG_GAN_KEY, LUONG_THANG_KEY, LUONG_LICH_SU_KEY] as const;
/** Đồng. */
type Muc = { san: number; toiThieu?: number };
export type TepSan = { nguoiSua: string; nhom: ({ ma: MaCoChe } & Muc)[]; team: ({ id: string } & Muc)[] };

/** Đọc tệp { nguoiSua, toiThieuTrieu?, nhom: [{ ma, sanTrieu, toiThieuTrieu? }], team: [{ id, sanTrieu, toiThieuTrieu? }] }; tối thiểu ở dòng nào thì thay số chung của dòng đó. Sai chỗ nào thì dừng cả tệp; lỗi không nhắc lại số. */
export function docTepSan(input: unknown): TepSan {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  // Ghi theo triệu; số quá lớn là gõ nhầm sang đồng.
  const trieu = (n: unknown, cho: string, max: number) => {
    if (typeof n !== 'number' || !(n > 0) || n > max) throw new Error(`${cho} phải là số triệu.`);
    return Math.round(n * 1e6);
  };
  const chung = r.toiThieuTrieu === undefined ? undefined : trieu(r.toiThieuTrieu, '"toiThieuTrieu"', 1000);
  const ds = (k: 'nhom' | 'team', ma: 'ma' | 'id') => {
    const l = r[k] ?? [];
    if (!Array.isArray(l)) throw new Error(`"${k}" phải là danh sách.`);
    const da = new Set<string>();
    return l.map((x: unknown, i) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, id = o[ma], n = o.sanTrieu;
      if (typeof id !== 'string' || !id || da.has(id)) throw new Error(`"${k}" dòng ${i + 1}: thiếu hoặc trùng "${ma}".`);
      if (Object.keys(o).some((x) => ![ma, 'sanTrieu', 'toiThieuTrieu'].includes(x))) throw new Error(`"${k}" dòng ${i + 1}: có phần không hiểu.`);
      da.add(id);
      const toiThieu = o.toiThieuTrieu === undefined ? chung : trieu(o.toiThieuTrieu, `"${k}" dòng ${i + 1}: "toiThieuTrieu"`, 1000);
      return { ma: id, muc: { san: trieu(n, `"${k}" dòng ${i + 1}: "sanTrieu"`, 100_000), ...(toiThieu ? { toiThieu } : {}) } };
    });
  };
  const la = Object.keys(r).filter((k) => !['nguoiSua', 'toiThieuTrieu', 'nhom', 'team'].includes(k));
  if (la.length) throw new Error(`Phần không hiểu: ${la.join(', ')}.`);
  if (typeof r.nguoiSua !== 'string' || !r.nguoiSua.trim()) throw new Error('Thiếu "nguoiSua".');
  const nhom = ds('nhom', 'ma').map((x) => {
    const ma = MA_CO_CHE.find((m) => m === x.ma);
    if (!ma) throw new Error(`Không có nhóm "${x.ma}".`);
    return { ma, ...x.muc };
  });
  const team = ds('team', 'id').map((x) => ({ id: x.ma, ...x.muc }));
  if (!nhom.length && !team.length) throw new Error('Tệp không có nhóm hay team nào.');
  return { nguoiSua: r.nguoiSua.trim(), nhom, team };
}

/** Tháng bắt đầu áp: tháng này hoặc tháng sau. Tháng đã qua chỉ đổi đúng tháng đó nên không nhận ở đây. */
export function kiemThangAp(thang: unknown, thangNay: string): string {
  if (!laThang(thang) || (thang !== thangNay && thang !== thangSau(thangNay))) throw new Error(`Tháng áp phải là ${thangNay} hoặc ${thangSau(thangNay)}.`);
  return thang;
}

/** Các lần sửa cần ghi: từng nhóm, bỏ mốc riêng của văn phòng trong nhóm đó (không thì văn phòng che mất sàn), rồi team gom theo cùng mức. */
async function lanSua(db: D1Database, tep: TepSan, thang: string): Promise<SuaLuong[]> {
  const { caiDat } = await readLuongSettings(db, thang), teams = await teamCuaLuong(db), theoMuc = new Map<string, { kpi: KpiLuong; ids: string[] }>();
  for (const t of tep.team) { const kpi = kpiSan(t.san, t.toiThieu), k = JSON.stringify(kpi), c = theoMuc.get(k); if (c) c.ids.push(t.id); else theoMuc.set(k, { kpi, ids: [t.id] }); }
  const tho: unknown[] = [
    ...tep.nhom.flatMap(({ ma, san, toiThieu }) => {
      const vp = caiDat.coChe.find((c) => c.id === ma)?.vanPhong ?? {};
      return [{ loai: 'nhom', ma, dat: { kpi: kpiSan(san, toiThieu) } }, ...(['hn', 'tn'] as const).filter((v) => vp[v]?.kpiLuong).map((v) => ({ loai: 'van-phong', ma, vp: v, dat: { kpi: null } }))];
    }),
    ...[...theoMuc.values()].map(({ kpi, ids }) => ({ loai: 'team', ids, dat: { kpi } })),
  ];
  return tho.map((x) => {
    const { sua, loi } = kiemSua(x, POS.map((p) => p.id), teams);
    if (!sua) throw new Error(loi === 'Team không hợp lệ.' ? 'Có mã team không còn ở Chia team.' : loi);
    return sua;
  });
}

/** Ghi cả tệp vào `db`. Chạy lại lần nữa thì không đổi gì. Trả số lần ghi và số văn phòng bị bỏ mốc riêng. */
export async function apMucSan(db: D1Database, tep: TepSan, p: { thang: string; thangNay: string; luc: string }): Promise<{ ghi: number; vanPhong: number }> {
  const sua = await lanSua(db, tep, kiemThangAp(p.thang, p.thangNay));
  let ghi = 0;
  for (const s of sua) if (await suaLuong(db, { sua: s, thang: p.thang, thangNay: p.thangNay, caThangTruoc: false, nhomCua: null }, tep.nguoiSua, p.luc)) ghi++;
  return { ghi, vanPhong: sua.filter((s) => s.loai === 'van-phong').length };
}

/** Các bản lưu của tháng sau tháng áp: không đổi theo, phải nói rõ trước khi ghi. */
export async function banSauThang(db: D1Database, thang: string): Promise<string[]> {
  const v = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(LUONG_THANG_KEY).first<{ value: string }>();
  return docPhienBan(v?.value).phienBan.map((b) => b.tu).filter((t) => t > thang);
}

export type DemNhom = { ten: string; nguoi: number; doiMoc: number; daDung: number; giuRieng: number; coBan0: number };
/** Đếm ai bị ảnh hưởng: so mốc đang áp của từng người trước (`db`) và sau (`dbSau`: bản nháp đã áp tệp). Chỉ trả số người, không tên, không tiền. */
export async function demMucSan(db: D1Database, dbSau: D1Database, thang: string, homNay: string): Promise<DemNhom[]> {
  // Danh sách người và nhóm, team lấy ở tháng này: tháng sau chưa có đơn nên chưa có ai.
  const thangNay = homNay.slice(0, 7), bc = await hoaHongReport(db, thang < thangNay ? thang : thangNay, homNay);
  if (!bc.rows.length) throw new Error('Bảng lương chưa có người nào, không đếm được.');
  const [a, b] = [await readLuongSettings(db, thang), await readLuongSettings(dbSau, thang)], ra = new Map<string, DemNhom>();
  for (const r of bc.rows) {
    if (r.daNghi) continue;
    const muc = (s: typeof a) => mucCuaNguoi(s.caiDat, r.coChe, s.nguoi[r.id], r.vanPhong, r.team && s.caiDat.team?.[r.team.id]);
    const x = muc(a), y = muc(b), ten = r.coChe ? TEN_CO_CHE[r.coChe] : 'Chưa có nhóm', d = ra.get(ten) ?? { ten, nguoi: 0, doiMoc: 0, daDung: 0, giuRieng: 0, coBan0: 0 }, cung = (m: KpiLuong, n: KpiLuong) => JSON.stringify(m) === JSON.stringify(n);
    d.nguoi++;
    if (b.nguoi[r.id]?.kpi) d.giuRieng++; else if (cung(x.kpi, y.kpi)) d.daDung++; else d.doiMoc++;
    if (!y.luongCoBan) d.coBan0++;
    ra.set(ten, d);
  }
  return [...MA_CO_CHE.map((m) => TEN_CO_CHE[m]), 'Chưa có nhóm'].flatMap((t) => ra.get(t) ?? []);
}
