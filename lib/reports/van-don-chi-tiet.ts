// Bảng "Chi tiết theo người" ở trang Vận đơn (sếp muốn, anh Vũ duyệt 28/12/2026): theo bộ phận, POS và từng người lên đơn.
// Hai nhóm đơn, ghi rõ trên trang:
// - Chuyển đi / đã nhận / đang giao / hoàn: đơn giao cho đơn vị vận chuyển lần đầu trong kỳ (first_sent_at), xét trạng thái hiện tại.
// - Đã lên / trong đó đã chuyển đi: đơn vào Chờ xác nhận trong kỳ (first_closed_at), kể cả đơn hủy sau đó; hai tỉ lệ chuyển đi cùng nhóm này.
// Chỉ người có hậu tố SALE, CSKH, MKT; không cộng các bộ phận với nhau. File thuần để test được.
import { DELIVERED_CODES, RETURNED_CODES, SENT_CODES } from '@/lib/reports/shipping-lines';

export type CtBoPhan = 'sale' | 'cskh' | 'mkt';
export const CT_BO_PHAN: { ma: CtBoPhan; ten: string }[] = [{ ma: 'sale', ten: 'Sale' }, { ma: 'cskh', ten: 'CSKH' }, { ma: 'mkt', ten: 'MKT' }];
/** don = số đơn, tien = giá trị đơn sau giảm giá, chưa gồm phí vận chuyển. */
export type CtO = { don: number; tien: number };
export type CtSo = {
  chuyenDi: CtO; daNhan: CtO; dangGiao: CtO; hoan: CtO;
  daLen: CtO; /** Trong các đơn đã lên của kỳ. */ daLenDaChuyen: CtO;
  /** Phần trăm theo đơn và theo giá trị; null khi mẫu số bằng 0. */
  tiLe: { daNhan: CtTiLe; dangGiao: CtTiLe; hoan: CtTiLe; daChuyen: CtTiLe };
};
export type CtTiLe = { don: number | null; tien: number | null };
export type CtDong = CtSo & { ma: string; ten: string };
export type CtPos = { ma: string; ten: string; tong: CtSo; nguoi: CtDong[] };
export type CtKhoi = { ma: CtBoPhan; ten: string; tong: CtSo; /** Gộp mọi POS đang chọn. */ nguoi: CtDong[]; pos: CtPos[] };
export type CtRow = { pos_id: string; seller_id: string | null; dept: string | null; status_code: number; n: number; net: number };
export type CtBang = { khoi: CtKhoi[]; /** Đơn của người không có hậu tố, không nằm trong bảng. */ ngoai: { chuyenDi: number; daLen: number } };

type Tho = Omit<CtSo, 'tiLe'>;
const COT = ['chuyenDi', 'daNhan', 'dangGiao', 'hoan', 'daLen', 'daLenDaChuyen'] as const;
export type CtCot = (typeof COT)[number];
export const laCot = (v: string): v is CtCot => (COT as readonly string[]).includes(v);
const khong = (): Tho => Object.fromEntries(COT.map((k) => [k, { don: 0, tien: 0 }])) as Tho;
/** Trạng thái đơn của từng cột; null = mọi trạng thái đã lên. */
export const CT_TRANG_THAI: Record<CtCot, readonly number[] | null> = {
  chuyenDi: SENT_CODES, daNhan: DELIVERED_CODES, dangGiao: SENT_CODES.filter((c) => !DELIVERED_CODES.includes(c) && !RETURNED_CODES.includes(c)), hoan: RETURNED_CODES,
  daLen: null, daLenDaChuyen: SENT_CODES,
};
export const theoNgayGui = (c: CtCot) => c !== 'daLen' && c !== 'daLenDaChuyen';
const phan = (a: CtO, b: CtO): CtTiLe => ({ don: b.don ? a.don / b.don * 100 : null, tien: b.tien ? a.tien / b.tien * 100 : null });
const xong = (t: Tho): CtSo => ({ ...t, tiLe: { daNhan: phan(t.daNhan, t.chuyenDi), dangGiao: phan(t.dangGiao, t.chuyenDi), hoan: phan(t.hoan, t.chuyenDi), daChuyen: phan(t.daLenDaChuyen, t.daLen) } });

export function chiTietBang(gui: readonly CtRow[], len: readonly CtRow[], tenNguoi: (posId: string | null, ma: string) => string, tenPos: (ma: string) => string, thuTuPos: readonly string[]): CtBang {
  const ngoai = { chuyenDi: 0, daLen: 0 };
  type Gom = { tong: Tho; nguoi: Map<string, Tho>; pos: Map<string, { tong: Tho; nguoi: Map<string, Tho> }> };
  const g = new Map<CtBoPhan, Gom>();
  const lay = <K>(m: Map<K, Tho>, k: K) => { let v = m.get(k); if (!v) m.set(k, v = khong()); return v; };
  const nhap = (rows: readonly CtRow[], theoGui: boolean) => {
    for (const r of rows) {
      const n = Number(r.n), net = Number(r.net), bp = CT_BO_PHAN.find((b) => b.ma === r.dept)?.ma;
      if (!bp || !r.seller_id) { if (theoGui) { if (SENT_CODES.includes(r.status_code)) ngoai.chuyenDi += n; } else ngoai.daLen += n; continue; }
      const cot = COT.filter((c) => theoNgayGui(c) === theoGui && (CT_TRANG_THAI[c]?.includes(r.status_code) ?? true));
      if (!cot.length) continue;
      let k = g.get(bp); if (!k) g.set(bp, k = { tong: khong(), nguoi: new Map(), pos: new Map() });
      let p = k.pos.get(r.pos_id); if (!p) k.pos.set(r.pos_id, p = { tong: khong(), nguoi: new Map() });
      for (const t of [k.tong, lay(k.nguoi, r.seller_id), p.tong, lay(p.nguoi, r.seller_id)]) for (const c of cot) { t[c].don += n; t[c].tien += net; }
    }
  };
  nhap(gui, true); nhap(len, false);
  const dong = (m: Map<string, Tho>, pos: string | null) => [...m].map(([ma, t]): CtDong => ({ ma, ten: tenNguoi(pos, ma), ...xong(t) }))
    .sort((a, b) => b.chuyenDi.don - a.chuyenDi.don || b.daLen.don - a.daLen.don || a.ten.localeCompare(b.ten, 'vi'));
  return {
    ngoai,
    khoi: CT_BO_PHAN.flatMap(({ ma, ten }) => {
      const k = g.get(ma);
      return k ? [{ ma, ten, tong: xong(k.tong), nguoi: dong(k.nguoi, null), pos: [...k.pos].sort((a, b) => thuTuPos.indexOf(a[0]) - thuTuPos.indexOf(b[0])).map(([id, p]) => ({ ma: id, ten: tenPos(id), tong: xong(p.tong), nguoi: dong(p.nguoi, id) })) }] : [];
    }),
  };
}
