import { nhanDuyet, node } from './ui.js';

export const chuaCoAnhThat = () => node('p', { class: 'case-photo-empty' }, 'Chưa có ảnh ca thật');

const fields = [
  ['dau_hieu', 'Dấu hiệu'],
  ['nguon', 'Nguồn'],
  ['giay_phep', 'Giấy phép'],
];

function hopLe(anh) {
  return anh && typeof anh.tep === 'string' && /^[^/\\?#]+\.(jpe?g|png|webp)$/iu.test(anh.tep) &&
    typeof anh.duyet === 'boolean' &&
    fields.every(([key]) => typeof anh[key] === 'string' && anh[key].trim());
}

export function anhCaThat(maBai, danhSach = []) {
  const gallery = node('div', { class: 'case-photo-gallery' });
  for (const anh of danhSach.filter(hopLe)) {
    const src = new URL('./anh-that/' + encodeURIComponent(maBai) + '/' + encodeURIComponent(anh.tep), document.baseURI);
    const figure = node('figure', { class: 'case-photo' });
    const image = node('img', { src, 'data-anh-tep': anh.tep, loading: 'lazy', decoding: 'async', alt: anh.dau_hieu });
    const button = node('button', {
      class: 'case-photo-open', type: 'button',
      'aria-label': (anh.benh_tich ? 'Xem ảnh · ' : 'Phóng to · ') + anh.dau_hieu,
      onclick() { moAnh(anh, src, button); },
    }, node('span', { class: anh.benh_tich ? 'case-photo-covered' : 'case-photo-image' }, image),
    node('span', { class: 'case-photo-action' }, anh.benh_tich ? 'Xem ảnh' : 'Phóng to'));

    image.addEventListener('load', () => {
      if (Math.max(image.naturalWidth, image.naturalHeight) > 1600) boAnh();
    }, { once: true });
    image.addEventListener('error', boAnh, { once: true });

    function boAnh() {
      figure.remove();
      if (!gallery.childElementCount) gallery.append(chuaCoAnhThat());
    }

    figure.append(button, chuThich(anh));
    gallery.append(figure);
  }
  if (!gallery.childElementCount) gallery.append(chuaCoAnhThat());
  return gallery;
}

function chuThich(anh) {
  return node('figcaption', { class: 'case-photo-caption' },
    anh.tu_lieu && node('p', { class: 'card-meta' }, 'Tư liệu tham khảo'),
    node('dl', {}, fields.map(([key, label]) =>
      node('div', {}, node('dt', {}, label), node('dd', {}, anh[key])))),
    !anh.duyet && nhanDuyet());
}

function moAnh(anh, src, trigger) {
  const dialog = node('dialog', { class: 'case-photo-dialog', 'aria-label': anh.tu_lieu ? 'Tư liệu tham khảo' : 'Ảnh ca thật' });
  dialog.append(
    node('button', { type: 'button', class: 'button secondary', autofocus: '', onclick: () => dialog.close() }, 'Đóng ảnh'),
    node('figure', { class: 'case-photo' }, node('img', { src, alt: anh.dau_hieu }), chuThich(anh)),
  );
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (trigger.isConnected) trigger.focus();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
