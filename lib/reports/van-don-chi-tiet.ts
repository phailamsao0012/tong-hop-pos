// Bảng "Chi tiết theo người" ở trang Vận đơn (sếp muốn, anh Vũ duyệt 28/12/2026): theo bộ phận, POS và từng người lên đơn.
// Hai nhóm đơn, ghi rõ trên trang:
// - Chuyển đi / đã nhận / đang giao / hoàn: đơn giao cho đơn vị vận chuyển lần đầu trong kỳ (first_sent_at), xét trạng thái hiện tại.
// - Đã lên / trong đó đã chuyển đi: đơn vào Chờ xác nhận trong kỳ (first_closed_at), kể cả đơn hủy sau đó; hai tỉ lệ chuyển đi cùng nhóm này.
// Chỉ người có hậu tố SALE, CSKH, hoặc được chủ hệ thống ghi ở bảng "Đổi bộ phận, dự án" (lib/teams/doi-bo-phan.ts); người còn lại, kể cả MKT
// (sếp bỏ khối MKT 01/01/2027), nằm ở `ngoai`, không cộng vào bộ phận nào. Không cộng các bộ phận với nhau. File thuần để test được.
import { DELIVERED_CODES, RETURNED_CODES, SENT_CODES } from '@/lib/reports/shipping-lines';

export type CtBoPhan = 'sale' | 'cskh';
export const CT_BO_PHAN: { ma: CtBoPhan; ten: string }[] = [{ ma: 'sale', ten: 'Sale' }, { ma: 'cskh', ten: 'CSKH' }];
/** don = số đơn, tien = giá trị đơn sau giảm giá, chưa gồm phí vận chuyển. */
export type CtO = { don: number; tien: number };
export type CtSo = {
  chuyenDi: CtO; daNhan: CtO; dangGiao: CtO; hoan: CtO;
  daLen: CtO; /** Trong các đơn đã lên của kỳ. */ daLenDaChuyen: CtO; /** Như daLenDaChuyen, bỏ đơn hoàn: cách đếm "đơn chuyển" của bảng sếp. */ daLenTruHoan: CtO;
  /** Phần trăm theo đơn và theo giá trị; null khi mẫu số bằng 0. */
  tiLe: { daNhan: CtTiLe; dangGiao: CtTiLe; hoan: CtTiLe; daChuyen: CtTiLe; truHoan: CtTiLe };
};
export type CtTiLe = { don: number | null; tien: number | null };
export type CtDong = CtSo & { ma: string; ten: string; /** Người có trong bảng Đổi bộ phận: dòng này chỉ gồm đơn lên trong quãng ngày nào; gồm mọi quãng thì không ghi. */ quang?: string };
export type CtPos = { ma: string; ten: string; tong: CtSo; nguoi: CtDong[] };
export type CtKhoi = { ma: CtBoPhan; ten: string; tong: CtSo; /** Gộp mọi POS đang chọn. */ nguoi: CtDong[]; pos: CtPos[]; /** Mỗi người một dòng dưới dự án chính, cộng mọi POS đang chọn. */ duAn: CtPos[] };
export type CtRow = { pos_id: string; seller_id: string | null; dept: string | null; status_code: number; n: number; net: number; /** Dự án ghi ở bảng Đổi bộ phận; không có thì theo POS nhiều đơn nhất. */ du_an?: string | null; quang?: string };
/** Người đứng tên đơn không có trên Pancake. */
export const KHONG_NGUOI = '__khong';
export type CtBang = { khoi: CtKhoi[]; /** Đơn của người không thuộc Sale, CSKH, không cộng vào bộ phận nào. */ ngoai: { chuyenDi: number; daLen: number; tong: CtSo; nguoi: CtDong[] } };

type Tho = Omit<CtSo, 'tiLe'>;
const COT = ['chuyenDi', 'daNhan', 'dangGiao', 'hoan', 'daLen', 'daLenDaChuyen', 'daLenTruHoan'] as const;
export type CtCot = (typeof COT)[number];
export const laCot = (v: string): v is CtCot => (COT as readonly string[]).includes(v);
const khong = (): Tho => Object.fromEntries(COT.map((k) => [k, { don: 0, tien: 0 }])) as Tho;
/** Trạng thái đơn của từng cột; null = mọi trạng thái đã lên. */
export const CT_TRANG_THAI: Record<CtCot, readonly number[] | null> = {
  chuyenDi: SENT_CODES, daNhan: DELIVERED_CODES, dangGiao: SENT_CODES.filter((c) => !DELIVERED_CODES.includes(c) && !RETURNED_CODES.includes(c)), hoan: RETURNED_CODES,
  daLen: null, daLenDaChuyen: SENT_CODES, daLenTruHoan: SENT_CODES.filter((c) => !RETURNED_CODES.includes(c)),
};
export const theoNgayGui = (c: CtCot) => c !== 'daLen' && c !== 'daLenDaChuyen' && c !== 'daLenTruHoan';
const phan = (a: CtO, b: CtO): CtTiLe => ({ don: b.don ? a.don / b.don * 100 : null, tien: b.tien ? a.tien / b.tien * 100 : null });
const xong = (t: Tho): CtSo => ({ ...t, tiLe: { daNhan: phan(t.daNhan, t.chuyenDi), dangGiao: phan(t.dangGiao, t.chuyenDi), hoan: phan(t.hoan, t.chuyenDi), daChuyen: phan(t.daLenDaChuyen, t.daLen), truHoan: phan(t.daLenTruHoan, t.daLen) } });

/** Dự án chính của người không ghi ở bảng Đổi bộ phận: POS đang chọn mà người đó có nhiều đơn nhất (chuyển đi và đã lên); bằng nhau thì theo thứ tự POS. */
export function duAnMacDinh(rows: readonly CtRow[], thuTuPos: readonly string[]): Map<string, string> {
  const dem = new Map<string, Map<string, number>>();
  for (const r of rows) if (r.seller_id) { let m = dem.get(r.seller_id); if (!m) dem.set(r.seller_id, m = new Map()); m.set(r.pos_id, (m.get(r.pos_id) ?? 0) + Number(r.n)); }
  return new Map([...dem].map(([ma, m]) => [ma, [...m].sort((a, b) => b[1] - a[1] || thuTuPos.indexOf(a[0]) - thuTuPos.indexOf(b[0]))[0][0]]));
}

export function chiTietBang(gui: readonly CtRow[], len: readonly CtRow[], tenNguoi: (posId: string | null, ma: string) => string, tenPos: (ma: string) => string, thuTuPos: readonly string[]): CtBang {
  type Nhom = { tong: Tho; nguoi: Map<string, Tho> };
  type Gom = Nhom & { pos: Map<string, Nhom>; duAn: Map<string, Nhom> };
  const ngoai: Nhom = { tong: khong(), nguoi: new Map() }, macDinh = duAnMacDinh([...gui, ...len], thuTuPos), quang = new Map<string, Set<string>>(), moiQuang = new Map<string, Set<string>>();
  const nhom = (m: Map<string, Nhom>, k: string) => { let v = m.get(k); if (!v) m.set(k, v = { tong: khong(), nguoi: new Map() }); return v; };
  const g = new Map<CtBoPhan, Gom>();
  const lay = <K>(m: Map<K, Tho>, k: K) => { let v = m.get(k); if (!v) m.set(k, v = khong()); return v; };
  const nhap = (rows: readonly CtRow[], theoGui: boolean) => {
    for (const r of rows) {
      const n = Number(r.n), net = Number(r.net), bp = CT_BO_PHAN.find((b) => b.ma === r.dept)?.ma;
      const cot = COT.filter((c) => theoNgayGui(c) === theoGui && (CT_TRANG_THAI[c]?.includes(r.status_code) ?? true));
      if (!cot.length) continue;
      if (r.quang && r.seller_id) { const s = moiQuang.get(r.seller_id); if (s) s.add(r.quang); else moiQuang.set(r.seller_id, new Set([r.quang])); }
      const ma = r.seller_id ?? KHONG_NGUOI, vao: Tho[] = [], them = (x: Nhom, khoa: string) => {
        vao.push(x.tong, lay(x.nguoi, ma));
        if (r.quang) { const q = `${khoa}|${ma}`, s = quang.get(q); if (s) s.add(r.quang); else quang.set(q, new Set([r.quang])); }
      };
      if (!bp || !r.seller_id) them(ngoai, 'ngoai');
      else {
        let k = g.get(bp); if (!k) g.set(bp, k = { tong: khong(), nguoi: new Map(), pos: new Map(), duAn: new Map() });
        const da = r.du_an || macDinh.get(r.seller_id)!;
        them(k, bp); them(nhom(k.pos, r.pos_id), `${bp}|p|${r.pos_id}`); them(nhom(k.duAn, da), `${bp}|d|${da}`);
      }
      for (const t of vao) for (const c of cot) { t[c].don += n; t[c].tien += net; }
    }
  };
  nhap(gui, true); nhap(len, false);
  const dong = (m: Map<string, Tho>, pos: string | null, khoa: string) => [...m].map(([ma, t]): CtDong => { const c = quang.get(`${khoa}|${ma}`), q = c && c.size < (moiQuang.get(ma)?.size ?? 0) ? c : undefined; return { ma, ten: ma === KHONG_NGUOI ? 'Đơn không ghi người lên' : tenNguoi(pos, ma), ...(q ? { quang: [...q].sort().join(', ') } : {}), ...xong(t) }; })
    .sort((a, b) => b.chuyenDi.don - a.chuyenDi.don || b.daLen.don - a.daLen.don || a.ten.localeCompare(b.ten, 'vi'));
  const cac = (m: Map<string, Nhom>, loai: string, bp: string) => [...m].sort((a, b) => thuTuPos.indexOf(a[0]) - thuTuPos.indexOf(b[0]))
    .map(([id, p]) => ({ ma: id, ten: tenPos(id), tong: xong(p.tong), nguoi: dong(p.nguoi, loai === 'p' ? id : null, `${bp}|${loai}|${id}`) }));
  return {
    ngoai: { chuyenDi: ngoai.tong.chuyenDi.don, daLen: ngoai.tong.daLen.don, tong: xong(ngoai.tong), nguoi: dong(ngoai.nguoi, null, 'ngoai') },
    khoi: CT_BO_PHAN.flatMap(({ ma, ten }) => {
      const k = g.get(ma);
      return k ? [{ ma, ten, tong: xong(k.tong), nguoi: dong(k.nguoi, null, ma), pos: cac(k.pos, 'p', ma), duAn: cac(k.duAn, 'd', ma) }] : [];
    }),
  };
}
