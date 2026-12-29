// Trình bày file Excel chung (anh Vũ 29/12/2026: "cái file gì đây", cột hẹp cắt chữ): dòng đầu ghi tên báo cáo, kỳ, phạm vi, giờ xuất;
// cột rộng theo chữ; tiền có dấu phân cách; tỉ lệ (tiêu đề có %) một chữ số lẻ; giữ yên dòng tiêu đề khi cuộn. Ô vẫn là số thật.
import type { WorkBook, WorkSheet } from 'xlsx';

export type O = string | number | null | { t: 'n'; v: number; z: string };
/** dau: các dòng ghi trên đầu trang; rows[0] là dòng tiêu đề; cotYen: số cột đầu giữ yên khi cuộn ngang. */
export type Trang = { ten: string; dau: string[]; rows: O[][]; cotYen?: number; rong?: number[] };
type Utils = { aoa_to_sheet: (rows: O[][]) => WorkSheet; encode_cell: (c: { r: number; c: number }) => string; sheet_to_json: (ws: WorkSheet, o: { header: 1; raw: false }) => unknown[][] };

/** Ô ngày thật của Excel (lọc, sắp xếp được), hiện dd/mm/yyyy, không phụ thuộc múi giờ máy. */
export const oNgay = (day: string): O => ({ t: 'n', v: Date.parse(`${day}T00:00:00Z`) / 86400000 + 25569, z: 'dd/mm/yyyy' });
const dai = (v: unknown) => typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 1 }).length : typeof v === 'string' ? v.length : v ? 10 : 0;
const RONG_NHAT = 60;
/** Độ rộng từng cột: vừa tiêu đề (chừa chỗ nút lọc) và vừa nội dung. */
const doRong = (rows: unknown[][]) => Array.from({ length: rows.reduce((n, r) => Math.max(n, r.length), 0) }, (_, c) => ({ wch: Math.min(RONG_NHAT, rows.reduce((w, r, i) => Math.max(w, dai(r[c]) + (i ? 2 : 4)), 8)) }));

export function dungTrang(utils: Utils, t: Trang): WorkSheet {
  const pct = (t.rows[0] ?? []).map((h) => typeof h === 'string' && h.includes('%'));
  const o = t.rows.map((r, i) => i ? r.map((v, c): O => typeof v !== 'number' ? v : pct[c] ? { t: 'n', v: Math.round(v * 10) / 10, z: '0.0' } : { t: 'n', v, z: Number.isInteger(v) ? '#,##0' : '#,##0.0' }) : r);
  const ws = utils.aoa_to_sheet([...t.dau.map((x) => [x]), ...o]), r0 = t.dau.length, cot = t.rows[0]?.length ?? 1;
  ws['!cols'] = t.rong ? t.rong.map((wch) => ({ wch })) : doRong(t.rows);
  if (t.rows.length > 1) ws['!autofilter'] = { ref: `A${r0 + 1}:${utils.encode_cell({ r: r0 + t.rows.length - 1, c: cot - 1 })}` };
  ws['!yen'] = { dong: r0 + 1, cot: t.cotYen ?? 0 };
  return ws;
}

/** Trang dựng kiểu cũ chưa đặt độ rộng: đặt theo nội dung (đọc 500 dòng đầu). */
export function rongTuDong(utils: Utils, ws: WorkSheet) {
  if (!ws['!cols'] && ws['!ref']) ws['!cols'] = doRong(utils.sheet_to_json(ws, { header: 1, raw: false }).slice(0, 500));
}

type Cfb = { read: (d: Uint8Array, o: { type: 'array' }) => object; write: (z: object, o: { fileType: 'zip'; type: 'array'; compression: true }) => ArrayLike<number>; find: (z: object, path: string) => { content: ArrayLike<number>; size: number } | null };
export const coDongYen = (wb: WorkBook) => wb.SheetNames.some((n) => wb.Sheets[n]['!yen']);
/** Bản xlsx đang dùng không ghi được "giữ yên dòng tiêu đề", nên thêm thẻ <pane> vào từng trang sau khi dựng file. */
export function giuYenTieuDe(cfb: Cfb, encodeCell: Utils['encode_cell'], wb: WorkBook, file: ArrayLike<number> | ArrayBuffer): Uint8Array {
  const zip = cfb.read(new Uint8Array(file as ArrayBuffer), { type: 'array' });
  wb.SheetNames.forEach((ten, i) => {
    const yen = wb.Sheets[ten]['!yen'] as { dong: number; cot: number } | undefined, f = cfb.find(zip, `/xl/worksheets/sheet${i + 1}.xml`);
    if (!yen || !f) return;
    const pane = `<pane ${yen.cot ? `xSplit="${yen.cot}" ` : ''}ySplit="${yen.dong}" topLeftCell="${encodeCell({ r: yen.dong, c: yen.cot })}" activePane="${yen.cot ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>`;
    const xml = new TextDecoder().decode(new Uint8Array(f.content)).replace(/<sheetView([^>]*?)\/>/, (_, a: string) => `<sheetView${a}>${pane}</sheetView>`);
    const b = new TextEncoder().encode(xml);
    f.content = b; f.size = b.length;
  });
  return new Uint8Array(cfb.write(zip, { fileType: 'zip', type: 'array', compression: true }));
}
