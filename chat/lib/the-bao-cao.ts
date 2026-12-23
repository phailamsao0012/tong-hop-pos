// Kiểm thẻ báo cáo trước khi lưu (anh Vũ 22/12/2026). Chỉ web tổng gửi được (đường nội bộ), nhưng vẫn kiểm đủ: chữ có giới hạn, không số điện thoại đầy đủ,
// đường dẫn chỉ mở trong app (app://). Dòng có đường dẫn hỏng thì bỏ đường dẫn, giữ số, để không mất báo cáo.
// Thẻ kiểu B (23/12/2026): cho qua mức (tt), lý do (ly), thanh KPI (kpi), team (nhom), bảng theo cột (cot + c), nhãn tab, tên và số của dòng cảnh báo.
// Phần thêm mà hỏng thì bỏ riêng phần đó, thẻ vẫn đi như khuôn cũ: bảng thiếu ô ở một dòng thì bỏ cả cot, c và tên ngắn (ngan) của mục, app vẽ dòng kiểu cũ.
import { isBotId } from '../../lib/chat/bot';
import { MAX_BAO_CAO, MAX_COT, MUC3, SDT, type BaoCao, type BaoCaoChuY, type BaoCaoCot, type BaoCaoDong, type BaoCaoKpi, type BaoCaoMuc, type BaoCaoO, type Muc3, type Sac } from '../../lib/chat/the-bao-cao';
import { zbsActionLinkProblem } from './kiem-duyet';

export { MAX_BAO_CAO };
const MAX_MUC = 10, MAX_DONG = 30, MAX_O = 6;

/** Trả thẻ đã làm sạch hoặc ném Error (câu tiếng Việt). */
export function docBaoCao(raw: unknown): BaoCao {
  const loi = (t: string): never => { throw new Error(`Thẻ báo cáo: ${t}`); };
  const vat = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : loi('dữ liệu không hợp lệ.'));
  const chu = (v: unknown, max: number, batBuoc = false): string => {
    const t = typeof v === 'string' ? v.trim().slice(0, max) : '';
    if (batBuoc && !t) loi('thiếu chữ.');
    if (SDT.test(t)) loi('không được chứa số điện thoại đầy đủ.');
    return t;
  };
  const co = <K extends string>(k: K, v: string) => (v ? { [k]: v } as Record<K, string> : {});
  const den = (v: unknown) => { const t = typeof v === 'string' ? v.trim() : ''; return t.startsWith('app://') && !zbsActionLinkProblem(t) ? { den: t } : {}; };
  const sac = (v: unknown): { sac?: Sac } => (v === 'tot' || v === 'xau' ? { sac: v } : {});
  const muc3 = (v: unknown): Muc3 | null => (MUC3.includes(v as Muc3) ? v as Muc3 : null);
  const tt = (v: unknown): { tt?: Muc3 } => { const m = muc3(v); return m ? { tt: m } : {}; };
  const kpi = (v: unknown): { kpi?: BaoCaoKpi } => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const k = v as Record<string, unknown>, so = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 10) / 10) : null);
    const dat = so(k.dat, 9999), can = so(k.can, 100);
    return dat == null || can == null ? {} : { kpi: { dat, can, ...(k.cham === true ? { cham: true as const } : {}), ...co('t', chu(k.t, 40)) } };
  };
  const oCot = (v: unknown): BaoCaoCot | null => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const c = v as Record<string, unknown>, t = chu(c.t, 24), m = muc3(c.sac);
    return t ? { t, ...(m ? { sac: m } : {}), ...(c.nen === true ? { nen: true as const } : {}) } : null;
  };
  const ds = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : loi('quá nhiều dòng.'));
  const b = vat(raw);
  if (b.v !== 1 || !isBotId(b.loai) || typeof b.ngay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.ngay)) loi('thiếu loại hoặc ngày.');
  const daCo = new Set<string>();
  const muc = ds(b.muc, MAX_MUC).map((x): BaoCaoMuc => {
    const m = vat(x), id = chu(m.id, 30, true), ten = chu(m.ten, 80, true);
    if (!/^[a-z0-9-]+$/.test(id) || daCo.has(id)) loi('mã mục trùng hoặc sai.');
    daCo.add(id);
    if (m.kieu === 'o') return { id, kieu: 'o', ten, o: ds(m.o, MAX_O).map((y): BaoCaoO => { const o = vat(y); return { nhan: chu(o.nhan, 40, true), so: chu(o.so, 40, true), ...co('lech', chu(o.lech, 40)), ...sac(o.sac), ...co('phu', chu(o.phu, 120)), ...(o.do === true ? { do: true } : {}), ...den(o.den), ...tt(o.tt), ...co('ly', chu(o.ly, 40)), ...kpi(o.kpi) }; }) };
    if (m.kieu === 'chu-y') return { id, kieu: 'chu-y', ten, dong: ds(m.dong, MAX_DONG).map((y): BaoCaoChuY => { const d = vat(y); return { t: chu(d.t, 200, true), ...den(d.den), ...co('ten', chu(d.ten, 100)), ...co('nhom', chu(d.nhom, 60)), ...co('so', chu(d.so, 40)) }; }) };
    if (m.kieu !== 'dong') loi('kiểu mục lạ.');
    const hien = Number(m.hien);
    const tieuDe = Array.isArray(m.cot) && m.cot.length >= 2 && m.cot.length <= MAX_COT ? m.cot.map((y) => chu(y, 24)) : [];
    const dong = ds(m.dong, MAX_DONG).map((y) => {
      const d = vat(y), c = d.chip && typeof d.chip === 'object' ? d.chip as Record<string, unknown> : null, ct = c ? chu(c.t, 40) : '';
      const cu: BaoCaoDong = { ten: chu(d.ten, 100, true), ...co('so', chu(d.so, 40)), ...co('phu', chu(d.phu, 200)), ...co('lech', chu(d.lech, 40)), ...sac(d.sac), ...(ct ? { chip: { t: ct, ...(c!.xau === true ? { xau: true } : {}) } } : {}), ...den(d.den), ...tt(d.tt), ...co('nhom', chu(d.nhom, 60)) };
      return { cu, ngan: chu(d.ngan, 40), o: Array.isArray(d.c) ? d.c.map(oCot) : [] };
    });
    // Bảng theo cột chỉ giữ khi đủ: tiêu đề nào cũng có chữ, dòng nào cũng đủ số ô.
    const duCot = tieuDe.length > 0 && tieuDe.every(Boolean) && dong.every((x) => x.o.length === tieuDe.length - 1 && x.o.every(Boolean));
    return { id, kieu: 'dong', ten, dong: dong.map((x): BaoCaoDong => (duCot ? { ...x.cu, ...co('ngan', x.ngan), c: x.o as BaoCaoCot[] } : x.cu)), ...(Number.isInteger(hien) && hien > 0 ? { hien } : {}), ...co('ghiChu', chu(m.ghiChu, 400)), ...(duCot ? { cot: tieuDe } : {}), ...co('tab', chu(m.tab, 16)) };
  });
  if (!muc.length) loi('không có mục nào.');
  const nut = ds(b.nut, 2).map((x) => { const n = vat(x), d = den(n.den); if (!d.den) loi('nút không mở được trong app.'); return { ten: chu(n.ten, 60, true), den: d.den! }; });
  if (!nut.length) loi('thiếu nút.');
  const out: BaoCao = { v: 1, loai: b.loai as BaoCao['loai'], ngay: b.ngay as string, tieuDe: chu(b.tieuDe, 120, true), phu: chu(b.phu, 240), muc, nut, ...co('ghiChu', chu(b.ghiChu, 800)) };
  if (Buffer.byteLength(JSON.stringify(out)) > MAX_BAO_CAO) loi('quá dài.');
  return out;
}
