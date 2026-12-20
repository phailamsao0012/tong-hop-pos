import { baiUrl, ghiDoan, kho, loaiBai, node } from './ui.js';

const roots = ['N1', 'L01', 'SP05'];
const cards = document.querySelector('#lo-trinh');
const progress = document.querySelector('#tien-do');
const map = document.querySelector('#ban-do');

function card(bai) {
  const status = kho.doc(bai.ma);
  const completed = status.qua_bai === true;
  const action = completed ? 'Xem lại bài' : status.slide > 0 ? 'Học tiếp' : 'Mở bài';
  let art;
  if (bai.media) {
    art = node('img', { src: bai.media.anh[0].tep, alt: bai.ten + ' · ảnh studio mặt trước' });
  } else {
    const animals = bai.ma === 'N1' ? ['lon', 'ga'] : ['lon'];
    const ten = bai.ma === 'N1' ? 'lợn và gà' : 'lợn';
    art = node('figure', {}, animals.map(con => node('img', {
      src: './hinh/' + con + '.svg', alt: 'Sơ đồ con ' + (con === 'ga' ? 'gà' : 'lợn'),
    })), node('figcaption', {}, 'Hình minh hoạ'));
    art.setAttribute('aria-label', 'Hình minh hoạ ' + ten);
  }
  return node('article', { class: 'course-card', 'data-bai': bai.ma },
    node('div', { class: 'course-art' }, art),
    node('div', { class: 'course-card-body' },
      node('div', { class: 'card-meta' }, loaiBai[bai.loai], ' · ', bai.phut, ' phút'),
      node('h2', {}, node('a', { href: baiUrl(bai.ma) }, bai.ten)),
      completed && node('p', { class: 'feedback-good' }, 'Đã qua bài'),
      node('a', { class: 'card-action', href: baiUrl(bai.ma), 'aria-label': action + ' ' + bai.ten }, action + ' →')));
}

function relationships(benh, sanPham) {
  const vaiTro = benh.lien_ket.find(link => link.ma === sanPham.ma).vai;
  const panel = node('div', { class: 'map-detail', 'aria-live': 'polite' });
  const options = [benh, sanPham].map((bai, index) => node('button', {
    type: 'button', class: 'button secondary', 'aria-pressed': 'false',
    onclick: () => select(index),
  }, bai.ten));

  function select(index) {
    options.forEach((button, pos) => button.setAttribute('aria-pressed', String(pos === index)));
    const other = index === 0 ? sanPham : benh;
    panel.replaceChildren(node('p', {}, vaiTro + ' · Thuốc theo nhãn'),
      node('a', { class: 'inline-link', href: baiUrl(other.ma) }, 'Mở bài ' + other.ten));
  }

  select(0);
  return node('div', { class: 'map-row' },
    node('div', { class: 'map-buttons segmented', role: 'group', 'aria-label': 'Chọn bệnh hoặc sản phẩm' },
      options[0], node('span', { 'aria-hidden': 'true', class: 'map-arrow' }, '↔'), options[1]),
    panel);
}

try {
  const list = await Promise.all(roots.map(async ma => {
    const response = await fetch('./du-lieu/' + ma + '.json');
    if (!response.ok) throw new Error('Không tải được ' + ma);
    return response.json();
  }));
  cards.replaceChildren(...list.map(card));
  const passed = list.filter(bai => kho.doc(bai.ma).qua_bai === true).length;
  progress.replaceChildren(node('strong', {}, passed + '/' + list.length), ghiDoan(' bài đã qua'),
    node('progress', { max: list.length, value: passed, 'aria-label': 'Số bài đã qua' }));
  map.replaceChildren(relationships(list[1], list[2]));
} catch {
  cards.replaceChildren(node('p', { role: 'status' }, 'Không tải được danh sách bài. Tải lại trang để thử lại.'));
} finally {
  cards.removeAttribute('aria-busy');
}
