// Kiểm thẻ báo cáo trước khi lưu (anh Vũ 22/12/2026). Chỉ web tổng gửi được (đường nội bộ), nhưng vẫn kiểm đủ: chữ có giới hạn, không số điện thoại đầy đủ,
// đường dẫn chỉ mở trong app (app://). Dòng có đường dẫn hỏng thì bỏ đường dẫn, giữ số, để không mất báo cáo.
import { isBotId } from '../../lib/chat/bot';
import type { BaoCao, BaoCaoDong, BaoCaoMuc, BaoCaoO, Sac } from '../../lib/chat/the-bao-cao';
import { zbsActionLinkProblem } from './kiem-duyet';

const SDT = /(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/;
export const MAX_BAO_CAO = 24 * 1024;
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
  const ds = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : loi('quá nhiều dòng.'));
  const b = vat(raw);
  if (b.v !== 1 || !isBotId(b.loai) || typeof b.ngay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.ngay)) loi('thiếu loại hoặc ngày.');
  const daCo = new Set<string>();
  const muc = ds(b.muc, MAX_MUC).map((x): BaoCaoMuc => {
    const m = vat(x), id = chu(m.id, 30, true), ten = chu(m.ten, 80, true);
    if (!/^[a-z0-9-]+$/.test(id) || daCo.has(id)) loi('mã mục trùng hoặc sai.');
    daCo.add(id);
    if (m.kieu === 'o') return { id, kieu: 'o', ten, o: ds(m.o, MAX_O).map((y): BaoCaoO => { const o = vat(y); return { nhan: chu(o.nhan, 40, true), so: chu(o.so, 40, true), ...co('lech', chu(o.lech, 40)), ...sac(o.sac), ...co('phu', chu(o.phu, 120)), ...(o.do === true ? { do: true } : {}), ...den(o.den) }; }) };
    if (m.kieu === 'chu-y') return { id, kieu: 'chu-y', ten, dong: ds(m.dong, MAX_DONG).map((y) => { const d = vat(y); return { t: chu(d.t, 200, true), ...den(d.den) }; }) };
    if (m.kieu !== 'dong') loi('kiểu mục lạ.');
    const hien = Number(m.hien);
    return { id, kieu: 'dong', ten, dong: ds(m.dong, MAX_DONG).map((y): BaoCaoDong => {
      const d = vat(y), c = d.chip && typeof d.chip === 'object' ? d.chip as Record<string, unknown> : null, ct = c ? chu(c.t, 40) : '';
      return { ten: chu(d.ten, 100, true), ...co('so', chu(d.so, 40)), ...co('phu', chu(d.phu, 200)), ...co('lech', chu(d.lech, 40)), ...sac(d.sac), ...(ct ? { chip: { t: ct, ...(c!.xau === true ? { xau: true } : {}) } } : {}), ...den(d.den) };
    }), ...(Number.isInteger(hien) && hien > 0 ? { hien } : {}), ...co('ghiChu', chu(m.ghiChu, 400)) };
  });
  if (!muc.length) loi('không có mục nào.');
  const nut = ds(b.nut, 2).map((x) => { const n = vat(x), d = den(n.den); if (!d.den) loi('nút không mở được trong app.'); return { ten: chu(n.ten, 60, true), den: d.den! }; });
  if (!nut.length) loi('thiếu nút.');
  const out: BaoCao = { v: 1, loai: b.loai as BaoCao['loai'], ngay: b.ngay as string, tieuDe: chu(b.tieuDe, 120, true), phu: chu(b.phu, 240), muc, nut, ...co('ghiChu', chu(b.ghiChu, 800)) };
  if (Buffer.byteLength(JSON.stringify(out)) > MAX_BAO_CAO) loi('quá dài.');
  return out;
}
