// Lịch sử sửa mục Lương và hoàn tác từng lần (anh Vũ 28/12/2026: ai sửa, lúc nào, từ số nào sang số nào). Hàm thuần.
// app_settings luong_lich_su_v1 = MucLichSu[] (cũ → mới). Mỗi mục chỉ chụp các bản bị đổi, để mỗi lần tự lưu ghi ít.
import type { PhienBanLuu, TiLeRieng } from '@/lib/luong/phien-ban';

export const LUONG_LICH_SU_KEY = 'luong_lich_su_v1';
const MAX_DONG = 500, MAX_LUI = 30;

/** Một bản lưu: tu = áp từ tháng nào (null = bản gốc, mọi tháng); value null = chưa có. */
export type Ban = { tu: string | null; value: string | null; rieng: TiLeRieng };
/** Bản `tu` trước khi sửa; truoc null = lúc đó chưa có bản này. */
type ChupBan = { tu: string | null; truoc: Ban | null };
export type DongLichSu = { luc: string; boi: string; thang: string | null; caThangTruoc: boolean; chiThangNay?: boolean; chu: string; daLui?: boolean };
export type MucLichSu = DongLichSu & { lui?: ChupBan[] };

export function docLichSu(value: string | null | undefined): MucLichSu[] {
  try {
    const v = JSON.parse(value ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is MucLichSu => !!x && typeof x === 'object' && typeof (x as MucLichSu).luc === 'string' && typeof (x as MucLichSu).chu === 'string') : [];
  } catch { return []; }
}
/** Để hiện: mới nhất trước, không kèm bản chụp. */
export const lichSuChu = (list: MucLichSu[]): DongLichSu[] => list.map(({ lui: _lui, ...d }) => d).reverse();

/** Thêm một mục; chỉ giữ bản chụp của các mục gần nhất. */
export function themLichSu(list: MucLichSu[], muc: MucLichSu): MucLichSu[] {
  const all = [...list, muc].slice(-MAX_DONG);
  let con = MAX_LUI;
  for (let i = all.length - 1; i >= 0; i--) if (all[i].lui && con-- <= 0) { const { lui: _lui, ...d } = all[i]; all[i] = d; }
  return all;
}

type TrangThai = { goc: string | null; pb: Pick<PhienBanLuu, 'phienBan' | 'riengGoc'> };
const cacBan = (s: TrangThai): Ban[] => [{ tu: null, value: s.goc, rieng: s.pb.riengGoc }, ...s.pb.phienBan];
const xep = (l: Ban[]) => [...l].sort((a, b) => (a.tu ?? '').localeCompare(b.tu ?? ''));
export const thangSau = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).toISOString().slice(0, 7);

/** Các bản sau một lần sửa. Tháng đang chạy (hoặc sau đó): bản của tháng đó đổi, tháng sau đi theo. Tháng đã qua: chỉ tháng đó đổi, tháng
 *  kế chưa có bản riêng thì chép giữ số cũ. caThangTruoc: sửa mọi bản có tới tháng đó. Các bản sau tháng đó luôn giữ nguyên. */
export function xepBan(s: TrangThai, p: { thang: string; thangNay: string; caThangTruoc: boolean }, ghi: (b: Ban) => Ban): { bans: Ban[]; lui: ChupBan[] } {
  const cu = cacBan(s), lui: ChupBan[] = [];
  if (p.caThangTruoc) {
    const bans = cu.map((b) => { if (b.tu !== null && b.tu > p.thang) return b; lui.push({ tu: b.tu, truoc: b }); return ghi(b); });
    return { bans, lui };
  }
  const nen = [...cu].reverse().find((b) => b.tu === null || b.tu <= p.thang)!, co = nen.tu === p.thang;
  const them: Ban[] = [ghi({ ...nen, tu: p.thang })];
  lui.push({ tu: p.thang, truoc: co ? nen : null });
  const ke = thangSau(p.thang);
  if (p.thang < p.thangNay && !cu.some((b) => b.tu === ke)) { them.push({ ...nen, tu: ke }); lui.push({ tu: ke, truoc: null }); }
  return { bans: xep([...cu.filter((b) => b.tu !== p.thang), ...them]), lui };
}

/** Trả các bản về trước lần sửa gần nhất còn bản chụp; lịch sử giữ dòng cũ (gạch) và thêm dòng "Hoàn tác". */
export function luiLanCuoi(s: TrangThai, list: MucLichSu[], boi: string, luc: string): { bans: Ban[]; lichSu: MucLichSu[]; chu: string } | null {
  const i = list.findLastIndex((l) => l.lui);
  if (i < 0) return null;
  const { lui, ...muc } = list[i], doi = new Set(lui!.map((l) => l.tu));
  const bans = xep([...cacBan(s).filter((b) => !doi.has(b.tu)), ...lui!.flatMap((l) => (l.truoc ? [l.truoc] : []))]);
  const lichSu = [...list.slice(0, i), { ...muc, daLui: true }, ...list.slice(i + 1), { luc, boi, thang: muc.thang, caThangTruoc: muc.caThangTruoc, chu: `Hoàn tác: ${muc.chu}` }].slice(-MAX_DONG);
  return { bans, lichSu, chu: muc.chu };
}
