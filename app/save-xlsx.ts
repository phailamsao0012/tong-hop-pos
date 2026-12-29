// Lưu file Excel trên trình duyệt và ghi nhật ký lượt xuất (mọi cỡ, không chỉ ≥1000 dòng): luật bảo vệ dữ liệu cá nhân, QA 11/10/2026.
// Chỉ gửi tên file + số dòng, không gửi nội dung. Ghi nhật ký lỗi cũng không chặn việc tải file.
import type { WorkBook } from 'xlsx';
import { coDongYen, dungTrang, giuYenTieuDe, rongTuDong, type Trang } from '@/lib/shared/trang-excel';

type XlsxLib = typeof import('xlsx');

export function countRows(XLSX: { utils: { decode_range: (ref: string) => { s: { r: number }; e: { r: number } } } }, wb: WorkBook) {
  return wb.SheetNames.reduce((n, name) => {
    const ref = wb.Sheets[name]?.['!ref'];
    if (!ref) return n;
    const r = XLSX.utils.decode_range(ref);
    const dau = (wb.Sheets[name]['!yen'] as { dong: number } | undefined)?.dong ?? 1; // các dòng tiêu đề không phải dữ liệu
    return n + Math.max(0, r.e.r - r.s.r + 1 - dau);
  }, 0);
}

export function saveXlsx(XLSX: XlsxLib, wb: WorkBook, fileName: string) {
  try {
    const view = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('view') ?? '';
    void fetch('/api/activity', {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ view: view || 'export', export: { file: fileName, rows: countRows(XLSX, wb), sheets: wb.SheetNames.length } }),
    }).catch(() => {});
  } catch { /* nhật ký không được làm hỏng việc tải file */ }
  for (const n of wb.SheetNames) rongTuDong(XLSX.utils, wb.Sheets[n]);
  const cfb = (XLSX as unknown as { CFB?: Parameters<typeof giuYenTieuDe>[0] }).CFB; // bản cho trình duyệt (xlsx.mjs) có CFB, kiểu khai báo thì thiếu
  if (!coDongYen(wb) || !cfb) { XLSX.writeFile(wb, fileName); return; }
  const bytes = giuYenTieuDe(cfb, (c) => XLSX.utils.encode_cell(c), wb, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Dựng và lưu file từ các trang đã có dòng đầu, định dạng số (lib/shared/trang-excel.ts). */
export function luuTrang(XLSX: XlsxLib, trangs: Trang[], fileName: string) {
  const wb = XLSX.utils.book_new();
  for (const t of trangs) XLSX.utils.book_append_sheet(wb, dungTrang(XLSX.utils, t), t.ten);
  saveXlsx(XLSX, wb, fileName);
}
