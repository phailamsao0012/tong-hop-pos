import { chonPhan } from './benh.js';
import { node } from './ui.js';

// Cùng luật với lib/reports/calls-rules.ts của web tổng.
const GOP_PHUT = 30;
const khongNgheMay = text =>
  /^(?:\d{1,2}(?:\s*[-–]\s*\d{1,2})?\s*[/.]\s*\d{1,2}(?:\s*[/.]\s*\d{2,4})?\s*[:,-]?\s*)?knm(?:\s*[x×*]\s*(?:\d{1,3})?)?\s*[.!,;…]*$/u
    .test(text.normalize('NFC').trim().toLowerCase());
const phut = gio => { const [h, m] = gio.split(':').map(Number); return h * 60 + m; };

export function demGhiChu(rows) {
  const cuoc = [];
  for (const row of rows.filter(({ noi }) => noi.trim())) {
    const truoc = cuoc.at(-1);
    if (truoc?.khach === row.khach && phut(row.gio) - truoc.cuoi < GOP_PHUT) {
      truoc.cuoi = phut(row.gio);
      truoc.noi.push(row.noi);
    } else cuoc.push({ khach: row.khach, cuoi: phut(row.gio), noi: [row.noi] });
  }
  return {
    cuoc: cuoc.length,
    khach: new Set(cuoc.map(item => item.khach)).size,
    khongNghe: cuoc.filter(item => item.noi.every(khongNgheMay)).length,
  };
}

const TINH_HUONG = [
  { ten: 'Gọi 3 khách', dong: [['8:10', 'A', 'Heo 60 con, hết ho, gọi lại thứ Sáu'], ['8:25', 'B', 'knm'], ['8:40', 'C', 'Gà phân khô, còn 1 gói']] },
  { ten: 'Ghi 3 lần cho 1 khách', dong: [['9:00', 'A', 'Heo 60 con'], ['9:02', 'A', 'Còn 5 con kém ăn'], ['9:05', 'A', 'Gọi lại thứ Sáu 9h']] },
  { ten: 'Sáng gọi, chiều gọi lại', dong: [['9:00', 'A', 'knm'], ['15:20', 'A', 'Khách đã pha đúng liều']] },
  { ten: 'Quên ghi', dong: [['10:00', 'A', ''], ['10:15', 'B', ''], ['10:30', 'C', 'Đã dặn cách pha']] },
];

export function demCuocGoi() {
  return chonPhan(TINH_HUONG, 'Tình huống', ({ dong }) => {
    const rows = dong.map(([gio, khach, noi]) => ({ gio, khach, noi }));
    const ket = node('div', { class: 'dem-ket', 'aria-live': 'polite' });
    const tinh = () => {
      const { cuoc, khach, khongNghe } = demGhiChu(rows);
      ket.replaceChildren(...[[cuoc, 'cuộc'], [khach, 'khách'], [khongNghe, 'không nghe máy']]
        .map(([so, chu]) => node('span', {}, node('strong', {}, String(so)), chu)));
    };
    tinh();
    return node('div', { class: 'dem-goi', 'data-giu-phim': '' },
      node('p', {}, 'Sửa chữ trong ô ghi chú, số cuộc gọi đổi theo. Thử xoá trắng một ô, hoặc gõ "knm".'),
      node('ol', {}, rows.map(row => node('li', {}, node('time', {}, row.gio), node('span', {}, 'Khách ' + row.khach),
        node('label', {}, node('input', {
          type: 'text', value: row.noi, 'aria-label': 'Ghi chú khách ' + row.khach + ' lúc ' + row.gio, placeholder: 'Chưa ghi chú',
          oninput(event) { row.noi = event.target.value; tinh(); },
        }))))),
      node('p', {}, 'Web tính:'), ket);
  });
}
