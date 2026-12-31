// Bảng nhập mốc doanh số bằng tiền (30/12/2026): chữ trong ô ↔ mốc lưu. Hàm thuần, dùng chung cho team, nhóm, văn phòng, từng người.
import type { KpiLuong, MocKpi } from '@/lib/luong/hoa-hong-rules';
import { docPhan, docTien, docTrieu } from '@/lib/luong/doc-so';
import { kpiSan, tienMoc } from '@/lib/luong/muc-luong';

/** Một hàng: doanh số từ bao nhiêu triệu, nhận bao nhiêu (% hoặc đ). Hàng cuối là phần dưới mốc thấp nhất, không có ô doanh số. */
export type HangNhap = { id: number; tu: string; nhan: string; kieu: '%' | 'đ' };
const chuSo = (n: number, le = 0) => n.toLocaleString('vi-VN', { maximumFractionDigits: le });
export const chuTrieu = (n: number) => chuSo(n / 1e6, 6);
export const chuTien = (n: number) => chuSo(Math.round(n));

/** Ô mức sàn và ô tối thiểu → mốc để lưu; sàn để trống là chưa đặt, tối thiểu để trống là không có. */
export function kpiTuSan(chu: string, chuToiThieu = ''): { kpi: KpiLuong | null; loi?: string } {
  if (!chu.trim()) return chuToiThieu.trim() ? { kpi: null, loi: 'Chưa ghi đủ lương từ bao nhiêu' } : { kpi: null };
  const n = docTrieu(chu), it = chuToiThieu.trim() ? docTien(chuToiThieu) : undefined;
  if (n && it === null) return { kpi: null, loi: 'Mức tối thiểu chưa đúng' };
  return n ? { kpi: kpiSan(n, it ?? undefined) } : { kpi: null, loi: 'Doanh số chưa đúng' };
}
/** Mốc đã lưu → hàng, cao xuống thấp. Chưa có mốc thì để ô trống, không tự điền số. */
export function hangTuKpi(kpi: KpiLuong | null): HangNhap[] {
  if (kpi?.xet !== 'tien' || kpi.tyLe) return [1, 2, 3, 4].map((id) => ({ id, tu: '', nhan: '', kieu: '%' as const }));
  return [...kpi.moc].reverse().map((m, i) => ({ id: i + 1, tu: m.tu ? chuTrieu(m.tu) : '', nhan: m.tien === undefined ? chuSo(m.nhan, 3) : chuTien(m.tien), kieu: m.tien === undefined ? '%' as const : 'đ' as const }));
}
const nhanCua = (h: HangNhap): Pick<MocKpi, 'nhan' | 'tien'> | null => {
  if (h.kieu === '%') { const n = docPhan(h.nhan); return n === null ? null : { nhan: n }; }
  const n = docTien(h.nhan);
  return n === null ? null : { nhan: 0, tien: n };
};
/** Tiền nhận của một hàng khi biết lương cơ bản; ô chưa gõ xong thì null. */
export function tienHang(h: HangNhap, coBan: number | null): number | null {
  const n = nhanCua(h);
  return n && coBan !== null ? tienMoc(coBan, { tu: 0, ...n }) : null;
}

/** Hàng → mốc để lưu. Hàng để trống hẳn thì bỏ qua; mọi hàng trống thì kpi null (chưa đặt). loi: câu báo ngắn. */
export function kpiTuHang(hang: HangNhap[]): { kpi: KpiLuong | null; loi?: string } {
  const cuoi = hang.at(-1)!, tren = hang.slice(0, -1).filter((h) => h.tu.trim() || h.nhan.trim());
  if (!tren.length && !cuoi.nhan.trim()) return { kpi: null };
  const moc: MocKpi[] = [];
  for (const h of tren) {
    const tu = docTrieu(h.tu), n = nhanCua(h);
    if (!tu) return { kpi: null, loi: 'Có mốc chưa ghi đúng doanh số' };
    if (!n) return { kpi: null, loi: `Mốc ${chuTrieu(tu)} triệu chưa ghi đúng mức nhận` };
    if (moc.some((m) => m.tu === tu)) return { kpi: null, loi: `Trùng mốc ${chuTrieu(tu)} triệu` };
    moc.push({ tu, ...n });
  }
  if (!moc.length) return { kpi: null, loi: 'Chưa ghi doanh số của mốc nào' };
  const n = nhanCua(cuoi);
  if (!n) return { kpi: null, loi: 'Chưa ghi mức nhận khi dưới mốc thấp nhất' };
  return { kpi: { xet: 'tien', moc: [{ tu: 0, ...n }, ...moc.sort((a, b) => a.tu - b.tu)] } };
}
/** Xếp các mốc cao xuống thấp; hàng chưa ghi doanh số nằm sau, hàng cuối giữ chỗ. */
export function xepHang(hang: HangNhap[]): HangNhap[] {
  return [...hang.slice(0, -1).sort((a, b) => (docTrieu(b.tu) ?? -1) - (docTrieu(a.tu) ?? -1)), hang.at(-1)!];
}
/** Đổi cách ghi của một hàng, giữ đúng số tiền khi biết lương cơ bản; không biết thì để trống cho gõ lại. */
export function doiKieu(h: HangNhap, kieu: '%' | 'đ', coBan: number | null): HangNhap {
  if (h.kieu === kieu) return h;
  const t = tienHang(h, coBan);
  return { ...h, kieu, nhan: t === null || !coBan ? '' : kieu === 'đ' ? chuTien(t) : chuSo((t / coBan) * 100, 3) };
}
/** Thêm một mốc ngay trên hàng cuối, doanh số bằng nửa mốc thấp nhất đang có. */
export function themHang(hang: HangNhap[]): HangNhap[] {
  const thap = docTrieu(hang.at(-2)?.tu ?? ''), id = Math.max(...hang.map((h) => h.id)) + 1;
  return [...hang.slice(0, -1), { id, tu: thap ? chuTrieu(Math.round(thap / 2e6) * 1e6 || thap / 2) : '', nhan: '', kieu: '%' }, hang.at(-1)!];
}
