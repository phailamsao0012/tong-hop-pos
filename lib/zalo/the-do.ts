// Số đo khung ảnh báo cáo Zalo kiểu thẻ (anh Vũ chốt 12/12/2026, màu xanh lá). Hàm thuần để lib/ tính chiều cao ảnh không cần React;
// phần vẽ ở app/zalo-the.tsx. Số đo chép từ mẫu thẻ (lớp .c của mau-the.html) nhân hệ số k theo chiều rộng ảnh.

/** Hệ số phóng theo chiều rộng ảnh: ảnh 1080 (sếp, gói) và ảnh 720 (sáng, ca). */
export const theK = (width: number) => (width >= 1000 ? 1.6 : 1.2);
/** Lề ngoài (nền xám quanh thẻ) và lề trong thẻ hai bên. */
export const theOut = (k: number) => Math.round(17.5 * k);
export const thePad = (k: number) => Math.round(21 * k);
/** Lề chữ hai bên tính từ mép ảnh. */
export const theSide = (k: number) => theOut(k) + thePad(k);
export const theGreetLine = (k: number) => Math.round(15.5 * k * 1.625);
export const theTopH = (k: number) => Math.round(64 * k);
export const theTitleH = (k: number) => Math.round(18 * k * 1.375);
/** Chiều cao phần đầu thẻ (lề ngoài + hàng logo + tiêu đề + câu dưới tiêu đề), lines = số dòng câu dưới tiêu đề. */
export const theHeadH = (k: number, lines = 2) => theOut(k) + theTopH(k) + theTitleH(k) + Math.round(8 * k) + lines * theGreetLine(k) + Math.round(16 * k);
/** Phần chân: ô xám (lề trên + lề trong trên dưới) + lề dưới thẻ + lề ngoài, không kể chữ. */
export const theFootPad = (k: number) => Math.round(12 * k) + 2 * Math.round(10 * k) + thePad(k) + theOut(k);
/** Đáy thẻ khi không có ô chân: lề dưới thẻ + lề ngoài. */
export const theBottom = (k: number) => thePad(k) + theOut(k);
