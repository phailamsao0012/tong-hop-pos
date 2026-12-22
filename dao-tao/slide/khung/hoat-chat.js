import { bang, node } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attributes, ...children) => {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};

const choDanh = {
  '30s': 'Đánh vào ribosome 30S, nửa nhỏ của máy làm protein',
  '50s': 'Đánh vào ribosome 50S, nửa lớn của máy làm protein',
  folat1: 'Chặn bước 1 của dây chuyền làm acid folic',
  folat2: 'Chặn bước 2 của dây chuyền làm acid folic',
  mang: 'Phá màng tế bào từ bên ngoài',
  protein: 'Khoá protein cả ngoài vỏ lẫn bên trong',
};

/** Hình vi khuẩn đơn giản, tô đậm đúng chỗ hoạt chất đánh vào. */
function hinhViKhuan(dich) {
  const cho = (ten, ...children) => s('g', {
    class: ten === dich || (dich === 'protein' && ten !== 'folat1' && ten !== 'folat2') ? 'trung' : '',
  }, ...children);
  const chu = (x, y, text) => s('text', { x, y, 'text-anchor': 'middle' }, text);
  const mui = x => s('path', { d: `M${x} 141h30m-7-6 7 6-7 6`, class: 'mui' });
  return node('figure', { class: 'vi-khuan' },
    s('svg', { viewBox: '0 0 340 200', role: 'img', 'aria-label': choDanh[dich] },
      cho('mang', s('rect', { x: 10, y: 14, width: 320, height: 172, rx: 78, class: 'vo' })),
      s('path', { d: 'M62 88c14-26 28 20 42-4s28 20 40-6', class: 'adn' }), chu(100, 54, 'ADN'),
      cho('50s', s('ellipse', { cx: 236, cy: 66, rx: 44, ry: 27, class: 'khoi' }), chu(236, 71, '50S')),
      cho('30s', s('ellipse', { cx: 236, cy: 106, rx: 38, ry: 14, class: 'khoi' }), chu(236, 111, '30S')),
      ...[88, 158, 228].map(cx => s('circle', { cx, cy: 141, r: 11, class: 'hat' })),
      cho('folat1', mui(106), chu(121, 166, 'bước 1')),
      cho('folat2', mui(176), chu(191, 166, 'bước 2'))),
    node('figcaption', {}, choDanh[dich]));
}

const danhSach = (ten, items, loai) => items?.length ? node('div', { class: 'hc-muc ' + loai },
  node('h4', {}, ten), node('ul', {}, items.map(text => node('li', {}, text)))) : null;

function chiTiet(chat) {
  return node('div', { class: 'hc-chi-tiet' },
    node('div', { class: 'hc-dau' }, node('h3', {}, chat.ten), node('p', {}, chat.nhom, ' · trên nhãn: ', chat.luong)),
    node('p', { class: 'hc-ngan' }, chat.ngan),
    node('div', { class: 'hc-hai-cot' },
      chat.dich ? hinhViKhuan(chat.dich) : chat.bo_phan && node('div', { class: 'hc-bo-phan' },
        node('h4', {}, 'Tác động lên'), node('ul', {}, chat.bo_phan.map(text => node('li', {}, text)))),
      node('div', { class: 'hc-muc' }, node('h4', {}, 'Tác dụng thế nào'), node('p', {}, chat.cach),
        chat.vao && [node('h4', {}, chat.loai === 'sat-trung' ? 'Dùng sao cho hiệu quả' : 'Vào cơ thể ra sao'), node('p', {}, chat.vao)])),
    node('div', { class: 'hc-luoi' },
      danhSach('Mạnh với', chat.manh, 'hc-manh'), danhSach('Yếu hoặc không có tác dụng', chat.yeu, 'hc-yeu'),
      danhSach('Thiếu thì thấy gì', chat.thieu, 'hc-yeu'), danhSach('Lưu ý khi tư vấn', chat.luu_y, 'hc-luu-y')),
    node('p', { class: 'hc-nguon' }, 'Nguồn: ', chat.nguon.flatMap(({ ten, url }, i) => [i > 0 && ', ',
      url ? node('a', { href: url, target: '_blank', rel: 'noopener' }, ten) : ten])));
}

export function hienHoatChat(block) {
  const out = node('div', { class: 'hc-khung', 'aria-live': 'polite' });
  const tongQuan = () => node('div', { class: 'hc-chi-tiet' },
    bang(['Hoạt chất', 'Để làm gì'], block.chat.map((chat, i) => [
      node('button', { type: 'button', class: 'hc-ten', onclick: () => chon(i + 1, true) }, chat.ten), chat.ngan])),
    node('div', { class: 'hc-muc' }, node('h4', {}, block.chat.length > 1 ? 'Vì sao ghép các chất này' : 'Đọc tên thuốc'),
      node('p', {}, block.ghep)),
    block.noi && node('div', { class: 'hc-muc' }, node('h4', {}, 'Nói với khách'), node('blockquote', { class: 'case-note' }, block.noi)),
    node('p', { class: 'hc-nho' }, node('strong', {}, 'Phải nhớ: '), block.nho));
  const nut = ['Cả công thức', ...block.chat].map((chat, i) => node('button', {
    type: 'button', class: 'hc-nut', 'aria-pressed': String(i === 0), onclick: () => chon(i),
  }, i === 0 ? node('span', {}, chat) : [node('span', {}, chat.ten), node('span', { class: 'hc-luong' }, chat.luong)]));

  function chon(i, focus = false) {
    nut.forEach((button, pos) => button.setAttribute('aria-pressed', String(pos === i)));
    const body = i === 0 ? tongQuan() : chiTiet(block.chat[i - 1]);
    out.replaceChildren(body);
    if (focus) nut[i].focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      body.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' });
    }
  }
  chon(0);
  return node('div', { class: 'hoat-chat' },
    node('div', { class: 'hc-danh-sach', role: 'group', 'aria-label': 'Chọn hoạt chất' },
      node('p', {}, 'Lượng ', block.don_vi), nut), out);
}
