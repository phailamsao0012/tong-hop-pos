// Phép xếp số theo giờ cho kỳ một ngày (anh Vũ 30/12/2026): chỉ sắp lại số máy chủ trả, không đổi cách tính.
export type GioV = { gio: number; net: number; don: number };
export type HaiNgay<T extends GioV = GioV> = { nay: T[]; truoc: T[] };
export type TrucGio = { dau: number; /** Giờ cuối đã có số của ngày đang xem; -1 khi chưa tới giờ nào của trục. */ den: number; cuoi: number };

/** Giờ hiện tại ở Việt Nam. */
export const gioVn = (now = Date.now()) => new Date(now + 7 * 3600000).getUTCHours();
/** Trục từ giờ sớm nhất có đơn (muộn nhất là 8h) tới hết ngày; ngày đang diễn ra thì số dừng ở giờ hiện tại. */
export function trucGio(g: HaiNgay, homNay: boolean, bayGio = gioVn()): TrucGio {
  const dau = Math.min(8, ...g.nay.map((r) => r.gio), ...g.truoc.map((r) => r.gio)), cuoi = 23;
  return { dau, cuoi, den: homNay ? Math.max(bayGio, ...g.nay.map((r) => r.gio)) : cuoi };
}
/** Đủ mọi giờ từ `dau` tới `den`, giờ không có đơn là 0. */
export function duGio<T extends GioV>(ds: T[], dau: number, den: number, lay: (r: T) => number): number[] {
  const m = new Map(ds.map((r) => [r.gio, lay(r)]));
  return Array.from({ length: Math.max(0, den - dau + 1) }, (_, i) => m.get(dau + i) ?? 0);
}
export const donLai = (ds: number[]) => { let c = 0; return ds.map((v) => (c += v)); };
/** Từng giờ của trục cho khối "Theo giờ": giờ chưa tới thì v = 0 và chưa = true. */
export const cotGio = (g: HaiNgay, homNay: boolean, bayGio = gioVn()) => {
  const t = trucGio(g, homNay, bayGio), lay = (ds: GioV[], k: 'net' | 'don') => duGio(ds, t.dau, t.cuoi, (r) => r[k]);
  const v = lay(g.nay, 'net'), don = lay(g.nay, 'don'), truoc = lay(g.truoc, 'net');
  return v.map((x, i) => ({ day: String(t.dau + i).padStart(2, '0'), v: x, don: don[i], truoc: truoc[i], chua: t.dau + i > t.den }));
};

/** Cộng từng ngày thành từng tháng, cho kỳ dài. Ngày của mỗi cột là mồng một. */
export function gopThang(ngay: { day: string; v: number; don?: number }[]): { day: string; v: number; don: number }[] {
  const m = new Map<string, { day: string; v: number; don: number }>();
  for (const r of ngay) {
    const k = `${r.day.slice(0, 7)}-01`, x = m.get(k) ?? { day: k, v: 0, don: 0 };
    x.v += r.v; x.don += r.don ?? 0; m.set(k, x);
  }
  return [...m.values()];
}
