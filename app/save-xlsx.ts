// Lưu file Excel trên trình duyệt và ghi nhật ký lượt xuất (mọi cỡ, không chỉ ≥1000 dòng): luật bảo vệ dữ liệu cá nhân, QA 11/10/2026.
// Chỉ gửi tên file + số dòng, không gửi nội dung. Ghi nhật ký lỗi cũng không chặn việc tải file.
// Mọi file đi qua một khuôn trình bày (lib/shared/trang-excel.ts, anh Vũ 29/12/2026).
import type { WorkBook } from 'xlsx';
import { docTrang, dungFile, type Cfb, type O, type Trang } from '@/lib/shared/trang-excel';

type XlsxLib = typeof import('xlsx');

function ghiNhatKy(fileName: string, rows: number, sheets: number) {
  try {
    const view = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('view') ?? '';
    void fetch('/api/activity', {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ view: view || 'export', export: { file: fileName, rows, sheets } }),
    }).catch(() => {});
  } catch { /* nhật ký không được làm hỏng việc tải file */ }
}

/** Kỳ đọc từ tên file (…_2026-12-01_2026-12-29.xlsx), dùng khi trang không tự ghi kỳ. */
export function kyTuTen(fileName: string): string | undefined {
  const d = fileName.match(/\d{4}-\d{2}-\d{2}/g);
  const thang = d ? null : /(\d{4})-(\d{2})(?!\d)/.exec(fileName);
  if (thang) return `Tháng ${thang[2]}/${thang[1]}`;
  return d ? d.length > 1 && d[0] !== d[1] ? `Kỳ ${d[0]} → ${d[1]}` : `Ngày ${d[0]}` : undefined;
}

/** File dựng kiểu cũ (workbook): đọc lại từng trang, đưa vào khuôn. ten: tên báo cáo; loc: POS và bộ lọc đang chọn. */
export function saveXlsx(XLSX: XlsxLib, wb: WorkBook, fileName: string, o: { ten: string; loc?: string }) {
  const ky = kyTuTen(fileName);
  luuTrang(XLSX, wb.SheetNames.map((n) => docTrang(n, XLSX.utils.sheet_to_json<O[]>(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }), { ten: o.ten, loc: o.loc ?? '', ky, motTrang: wb.SheetNames.length === 1 })), fileName);
}

/** File mẫu để điền rồi nạp lại: giữ dòng 1 là tiêu đề, không khuôn. */
export function luuMau(XLSX: XlsxLib, wb: WorkBook, fileName: string) {
  ghiNhatKy(fileName, 0, wb.SheetNames.length);
  XLSX.writeFile(wb, fileName);
}

/** Dựng và lưu file từ các trang đã có dòng đầu. */
export function luuTrang(XLSX: XlsxLib, trangs: Trang[], fileName: string) {
  ghiNhatKy(fileName, trangs.reduce((n, t) => n + Math.max(0, t.rows.length - 1), 0), trangs.length);
  const cfb = (XLSX as unknown as { CFB: Cfb }).CFB; // bản cho trình duyệt (xlsx.mjs) có CFB, kiểu khai báo thì thiếu
  const url = URL.createObjectURL(new Blob([dungFile(XLSX, cfb, trangs) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
