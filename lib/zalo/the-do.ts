// Ảnh báo cáo Zalo kiểu thẻ, giống hẳn mẫu thẻ ZBS (anh Vũ chốt 12/12/2026: màu xanh lá; "Giống hẳn mẫu thẻ ZBS").
// Mẫu: docs/plans/2026-12-12-anh-zalo-kieu-the/mau-the.html, lớp .c.green. Mỗi ảnh là MỘT thẻ: đầu thẻ (logo, MEGATECH, nhãn góc),
// tiêu đề in hoa, câu "Kính gửi …", các dòng nhãn trái – số phải, 2 nút chỉ để nhìn, chú thích nhỏ dưới nút.
// File này thuần (không React): kiểu dữ liệu của thẻ và số đo, để lib/ tính chiều cao ảnh; phần vẽ ở app/zalo-the.tsx.

/** Màu chữ của một mảnh: a = số chính (xanh đậm), up = tốt (xanh lá), dn = xấu (đỏ), warn = chậm (cam), mut = xám. */
export type TheTone = 'a' | 'up' | 'dn' | 'warn' | 'mut';
export type TheSeg = { t: string; tone?: TheTone; b?: boolean };
/** Một dòng: nhãn trái (xám), giá trị phải (đậm, tối đa 3 số nối " · "), dòng phụ nhỏ dưới (các số còn lại, so hôm qua…). */
export type TheRow = { label: string; labelTone?: TheTone; sp?: { kh: string; src?: string }; value: TheSeg[]; subs?: TheSeg[][] };
/** Nhóm dòng dưới nhãn mục in hoa nhỏ ("THEO POS"); cols = chú giải cột của bảng cũ (giữ tên cột). */
export type TheSection = { head?: string; cols?: string; rows: TheRow[] };
export type TheDoc = {
  pill?: string;
  title: string;
  /** Câu dưới tiêu đề; mảnh b = chữ đậm. */
  greet: TheSeg[];
  sections: TheSection[];
  /** Nút xanh đặc và nút viền cuối thẻ (chỉ là hình, bấm không mở). */
  b1?: string;
  b2?: string;
  notes: string[];
};

/** Hệ số phóng: thẻ mẫu rộng 500 điểm, phóng theo chiều rộng ảnh (1080 → 2,16; 720 → 1,44). */
export const theK = (width: number) => width / 500;
/** Số đo mẫu (điểm, trước khi phóng). */
export const M = {
  out: 14, pad: 21, topH: 64, logo: 36, h3: 18, h3Line: 18 * 1.375, greetFont: 15.5, greetLine: 15.5 * 1.625, greetTop: 8, greetBottom: 16,
  rowFont: 15.5, rowPadY: 10, rowLine: 15.5 * 1.375, subFont: 12, subLine: 12 * 1.4, headFont: 12, headTop: 14, headLine: 12 * 1.4, colsFont: 11.5, colsLine: 11.5 * 1.4,
  b1Top: 16, b1PadY: 13, b1Font: 16, b2Top: 10, b2PadY: 10, b2Font: 15.5, btnLine: 1.5, noteTop: 12, noteFont: 11.5, noteLine: 11.5 * 1.45, bottom: 21,
};
/** Bề rộng trung bình một chữ (theo cỡ chữ), ước dư để không thiếu chỗ. */
const CHAR_W = 0.58;
export const theLines = (text: string, fontPt: number, widthPt: number, charW = CHAR_W) =>
  Math.max(1, text.split('\n').reduce((a, part) => a + Math.max(1, Math.ceil((part.length * fontPt * charW) / widthPt)), 0));
const segText = (s: TheSeg[]) => s.map((x) => x.t).join('');
/** Bề rộng chữ trong thẻ (điểm). */
export const theInner = (width: number) => width / theK(width) - 2 * M.out - 2 * M.pad;

/** Từng phần chiều cao (điểm, chưa phóng); dùng chung cho vẽ và cho chiều cao ảnh. */
export function theParts(doc: TheDoc, width: number) {
  const w = theInner(width);
  const titleLines = theLines(doc.title, M.h3, w, 0.68);
  const greetLines = theLines(segText(doc.greet), M.greetFont, w);
  const rowH = (r: TheRow) => M.rowPadY * 2 + M.rowLine * (theStacked(r, w) ? 2 : 1) + (r.subs ?? []).filter((x) => x.length).length * (M.subLine + 2) + 1;
  const colsLines = (s: TheSection) => (s.cols ? theLines(s.cols, M.colsFont, w) : 0);
  const sectionH = (s: TheSection) => (s.head ? M.headTop + M.headLine : 0) + colsLines(s) * M.colsLine + (s.head || s.cols ? 4 : 0) + s.rows.reduce((a, r) => a + rowH(r), 0);
  const noteLines = doc.notes.map((n) => theLines(n, M.noteFont, w));
  const btnH = (doc.b1 ? M.b1Top + M.b1PadY * 2 + M.b1Font * M.btnLine : 0) + (doc.b2 ? M.b2Top + M.b2PadY * 2 + M.b2Font * M.btnLine + 2 : 0);
  const notesH = doc.notes.length ? M.noteTop + noteLines.reduce((a, n) => a + n, 0) * M.noteLine + (doc.notes.length - 1) * 4 : 0;
  return { titleLines, greetLines, rowH, colsLines, sectionH, noteLines, btnH, notesH };
}
/** Nhãn và giá trị không vừa một dòng thì xếp 2 dòng: nhãn đủ chữ ở trên, giá trị ở dưới (không cắt chữ). */
export const theStacked = (r: TheRow, widthPt: number) =>
  r.value.length > 0 && (r.label.length + 3) * M.rowFont * CHAR_W + segText(r.value).length * M.rowFont * 0.62 + (r.sp ? 60 : 0) > widthPt;
/** Chiều cao ảnh (điểm ảnh). Mọi khối trong thẻ có chiều cao cố định theo đúng các số này nên không bị cắt. */
export function theDocHeight(doc: TheDoc, width: number) {
  const p = theParts(doc, width);
  const pt = M.out + M.topH + p.titleLines * M.h3Line + M.greetTop + p.greetLines * M.greetLine + M.greetBottom
    + doc.sections.reduce((a, s) => a + p.sectionH(s), 0) + p.btnH + p.notesH + M.bottom + M.out;
  return Math.ceil(pt * theK(width)) + 8;
}

/** Bảng cũ → nhóm dòng: cột 1 thành nhãn, 3 cột kế thành giá trị (nối " · "), các cột còn lại thành dòng phụ. cols giữ tên cột cũ. */
export type TheCell = { t: string; tone?: TheTone; extra?: TheSeg; subs?: string[]; sp?: { kh: string; src?: string } };
const join = (cells: TheCell[]): TheSeg[] => cells.filter((c) => c.t !== '').flatMap((c, i) => [...(i ? [{ t: ' · ' }] : []), { t: c.t, tone: c.tone }, ...(c.extra ? [{ t: ` ${c.extra.t}`, tone: c.extra.tone }] : [])]);
export function theTable(head: string, cols: string[], rows: TheCell[][]): TheSection {
  const colText = cols.length > 4 ? `${cols.slice(1, 4).join(' · ')} — dòng dưới: ${cols.slice(4).join(' · ')}` : cols.slice(1).join(' · ');
  return {
    head, cols: `${cols[0]} | ${colText}`,
    rows: rows.length ? rows.map((r) => {
      const subs = [join(r.slice(4)), ...r.flatMap((c) => (c.subs ?? []).map((t): TheSeg[] => [{ t }]))].filter((x) => x.length);
      return { label: r[0].t, labelTone: r[0].tone, sp: r[0].sp, value: join(r.slice(1, 4)), ...(subs.length ? { subs } : {}) };
    }) : [{ label: 'Chưa có số', value: [] }],
  };
}
/** "Sale X: tỉ lệ chốt 36,0% (dưới 40%)" → dòng nhãn "Sale X", giá trị đỏ "tỉ lệ chốt 36,0% (dưới 40%)". */
export const theWarnRow = (text: string, bad = true): TheRow => {
  const i = text.indexOf(': ');
  return i > 0 ? { label: text.slice(0, i), value: [{ t: text.slice(i + 2), tone: bad ? 'dn' : 'mut' }] } : { label: text, labelTone: bad ? 'dn' : 'mut', value: [] };
};
/** "11/12/2026" từ ngày "2026-12-11". */
export const theDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
