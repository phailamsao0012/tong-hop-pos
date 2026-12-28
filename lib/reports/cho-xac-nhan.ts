// Thời gian chờ Vận đơn xác nhận (sếp muốn, anh Vũ duyệt 28/12/2026): từ lúc người lên đơn bấm "Đã xác nhận" (mã 1) tới lúc Vận đơn
// gọi khách xong và chuyển "Đang đóng hàng" (mã 8), lấy từ lịch sử trạng thái đã đồng bộ. Web chỉ biết lúc đổi trạng thái, không biết lúc nhấc máy.
// File thuần (không phụ thuộc Cloudflare) để test được.
import type { VdPerson } from '@/lib/reports/van-don';

export type ChoCaiDat = { /** Chờ quá bao nhiêu phút là lâu. */ nguong: number; /** Giờ làm Vận đơn, phút trong ngày (giờ VN). */ tu: number; den: number };
export const CHO_MAC_DINH: ChoCaiDat = { nguong: 30, tu: 8 * 60, den: 17 * 60 + 30 };
export const CHO_KEY = 'van_don_cho_v1';

const nguyen = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
/** Kiểm cài đặt gửi lên; sai thì trả câu báo lỗi. */
export function kiemCho(x: unknown): { caiDat?: ChoCaiDat; loi?: string } {
  const v = (x ?? {}) as Partial<ChoCaiDat>;
  if (!nguyen(v.nguong, 1, 1440)) return { loi: 'Ngưỡng chờ lâu phải từ 1 tới 1.440 phút.' };
  if (!nguyen(v.tu, 0, 1439) || !nguyen(v.den, 1, 1440) || v.tu! >= v.den!) return { loi: 'Giờ bắt đầu phải trước giờ kết thúc.' };
  return { caiDat: { nguong: v.nguong!, tu: v.tu!, den: v.den! } };
}
export function docCho(value: string | null | undefined): ChoCaiDat {
  try { return kiemCho(JSON.parse(value ?? 'null')).caiDat ?? CHO_MAC_DINH; } catch { return CHO_MAC_DINH; }
}

/**
 * Nhóm của một đơn, mỗi đơn đúng một nhóm:
 * xong = đủ hai mốc, bấm trong giờ làm; ngoaiGio = đủ hai mốc, bấm ngoài giờ làm; dangCho = chưa có mốc hai và còn ở Đã xác nhận;
 * quaCho17 = đi qua Chờ xác nhận (Vận đơn bấm Đã xác nhận, luồng khác); nguoiKhac = mốc một không do người lên đơn, Sale hay CSKH bấm;
 * mayTu = máy tự chuyển: không bước nào ghi người bấm và không qua Đang đóng hàng (POS bán qua kênh tự đẩy trạng thái);
 * khongRo = Pancake không ghi ai bấm mốc một (khác với nguoiKhac: có ghi, nhưng là người ngoài Sale, CSKH);
 * huy = hủy trước khi đóng hàng; nhayCoc = đã đi tiếp mà không qua Đang đóng hàng; luiLai = bị đưa về bước trước; thieu = không đủ lịch sử.
 */
export type ChoNhom = 'xong' | 'ngoaiGio' | 'dangCho' | 'quaCho17' | 'nguoiKhac' | 'mayTu' | 'khongRo' | 'huy' | 'nhayCoc' | 'luiLai' | 'thieu';
export const BO_RA: ChoNhom[] = ['nhayCoc', 'quaCho17', 'mayTu', 'khongRo', 'nguoiKhac', 'huy', 'luiLai', 'thieu'];

export type ChoRow = { id: string; order_id: string; pos_id: string; status_code: number; seller_id: string | null; history: string | null };
export type ChoDon = { id: string; orderId: string; pos: string; status: number; sale: string; vd: string; nhom: ChoNhom; /** Mốc một, mốc hai (ISO UTC). */ a: string | null; b: string | null; /** Phút chờ, làm tròn xuống; đơn đang chờ tính tới lúc xem. */ phut: number | null };

type Buoc = { status: number; at: number; by: string };
const ms = (s: string) => Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`);
function lichSu(json: string | null): Buoc[] {
  let h: unknown;
  try { h = JSON.parse(json ?? '[]'); } catch { return []; }
  if (!Array.isArray(h)) return [];
  return h.flatMap((x: { status?: unknown; updated_at?: unknown; editor_id?: unknown } | null) => {
    const at = typeof x?.updated_at === 'string' ? ms(x.updated_at) : NaN;
    return x && typeof x.status === 'number' && Number.isFinite(at) ? [{ status: x.status, at, by: typeof x.editor_id === 'string' ? x.editor_id : '' }] : [];
  }).sort((p, q) => p.at - q.at);
}
const phutVn = (at: number) => Math.floor(at / 60000 + 7 * 60) % 1440;
const iso = (at: number) => new Date(at).toISOString();
const phut = (tu: number, den: number) => Math.max(0, Math.floor((den - tu) / 60000));

/** Xếp một đơn vào nhóm và đo thời gian chờ. */
export function choMotDon(r: ChoRow, people: ReadonlyMap<string, VdPerson>, caiDat: ChoCaiDat, now: number): ChoDon {
  const h = lichSu(r.history), a = h.find((x) => x.status === 1), don = (nhom: ChoNhom, them: Partial<ChoDon> = {}): ChoDon =>
    ({ id: r.id, orderId: r.order_id, pos: r.pos_id, status: r.status_code, sale: r.seller_id ?? '', vd: '', nhom, a: a ? iso(a.at) : null, b: null, phut: null, ...them });
  if (h.some((x) => x.status === 17 && (!a || x.at <= a.at))) return don('quaCho17');
  if (!a) return don(r.status_code === 6 && h.length ? 'huy' : 'thieu');
  const b = h.find((x) => x.status === 8 && x.at >= a.at);
  // Xét đường đi trước, người bấm sau: đơn nhảy cóc hay đã hủy vẫn đếm đủ dù Pancake không ghi người bấm (số thật 28/12/2026).
  if (!b && r.status_code === 6) return don('huy');
  if (!b && h.every((x) => !x.by)) return don('mayTu');
  if (!b && [8, 9, 2, 3, 16, 4, 15, 5].includes(r.status_code)) return don('nhayCoc');
  if (!a.by) return don('khongRo');
  const dept = people.get(a.by)?.dept;
  if (a.by !== r.seller_id && dept !== 'Sale' && dept !== 'CSKH') return don('nguoiKhac');
  if (b) {
    const p = phutVn(a.at);
    return don(p >= caiDat.tu && p < caiDat.den ? 'xong' : 'ngoaiGio', { vd: b.by, b: iso(b.at), phut: phut(a.at, b.at) });
  }
  if (r.status_code === 1) return don('dangCho', { phut: phut(a.at, now) });
  return don('luiLai');
}

export type ChoSo = { don: number; /** Trung vị: một nửa số đơn chờ ít hơn số này. */ giua: number | null; trungBinh: number | null; lauNhat: number | null; qua: number };
export function choSo(phuts: readonly number[], nguong: number): ChoSo {
  const x = [...phuts].sort((p, q) => p - q), n = x.length;
  if (!n) return { don: 0, giua: null, trungBinh: null, lauNhat: null, qua: 0 };
  return { don: n, giua: Math.round(n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2), trungBinh: Math.round(x.reduce((p, q) => p + q, 0) / n), lauNhat: x[n - 1], qua: x.filter((p) => p > nguong).length };
}

export type ChoChieu = 'vd' | 'sale' | 'pos';
export type ChoDong = ChoSo & { ma: string; ten: string };
export type ChoBang = { caiDat: ChoCaiDat; tong: ChoSo; ngoaiGio: ChoSo; dangCho: ChoSo; dem: Record<ChoNhom, number>; vd: ChoDong[]; sale: ChoDong[]; pos: ChoDong[] };
export const KHONG_RO = '__khong_ro';

export function choBang(dons: readonly ChoDon[], ten: (chieu: ChoChieu, ma: string) => string, caiDat: ChoCaiDat): ChoBang {
  const cua = (nhom: ChoNhom) => dons.filter((d) => d.nhom === nhom), so = (l: readonly ChoDon[]) => choSo(l.map((d) => d.phut ?? 0), caiDat.nguong);
  const xong = cua('xong');
  const theo = (chieu: ChoChieu): ChoDong[] => {
    const g = new Map<string, ChoDon[]>();
    for (const d of xong) { const k = d[chieu] || KHONG_RO, l = g.get(k); if (l) l.push(d); else g.set(k, [d]); }
    return [...g].map(([ma, l]) => ({ ma, ten: ma === KHONG_RO ? 'Không rõ người' : ten(chieu, ma), ...so(l) })).sort((p, q) => q.giua! - p.giua! || q.don - p.don || p.ten.localeCompare(q.ten, 'vi'));
  };
  const dem = Object.fromEntries((['xong', 'ngoaiGio', 'dangCho', ...BO_RA] as ChoNhom[]).map((k) => [k, cua(k).length])) as Record<ChoNhom, number>;
  return { caiDat, tong: so(xong), ngoaiGio: so(cua('ngoaiGio')), dangCho: so(cua('dangCho')), dem, vd: theo('vd'), sale: theo('sale'), pos: theo('pos') };
}

/** Danh sách đơn của một số trên trang: nhóm đơn, chỉ đơn quá ngưỡng, và một dòng của bảng (người Vận đơn, Sale hoặc POS). Chờ lâu nhất trước. */
export function choDanhSach(dons: readonly ChoDon[], loc: { nhom: ChoNhom; qua?: boolean; chieu?: ChoChieu; ma?: string }, nguong: number): ChoDon[] {
  return dons.filter((d) => d.nhom === loc.nhom && (!loc.qua || (d.phut ?? 0) > nguong) && (!loc.chieu || (d[loc.chieu] || KHONG_RO) === loc.ma))
    .sort((p, q) => (q.phut ?? -1) - (p.phut ?? -1) || (p.a ?? '').localeCompare(q.a ?? '') || p.id.localeCompare(q.id));
}
