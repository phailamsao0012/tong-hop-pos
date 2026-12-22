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
  const dung = danhSach.filter(hopLe);
  // Nhiều ảnh: hiện một ảnh lớn, dãy ảnh nhỏ bên dưới để đổi, slide không bị kéo dài.
  const day = dung.length > 1 && node('div', { class: 'case-photo-thumbs', role: 'group', 'aria-label': 'Chọn ảnh' });
  const chon = figure => {
    for (const nut of day.children) {
      nut.figure.hidden = nut.figure !== figure;
      nut.setAttribute('aria-pressed', String(nut.figure === figure));
    }
  };
  for (const anh of dung) {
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

    const nho = day && node('button', {
      type: 'button', class: 'case-photo-thumb', 'aria-label': 'Hiện ảnh · ' + anh.dau_hieu, onclick: () => chon(figure),
    }, node('span', { class: anh.benh_tich ? 'case-photo-covered' : 'case-photo-image' },
      node('img', { src, alt: '', decoding: 'async' })));

    function boAnh() {
      figure.remove();
      if (nho) {
        nho.remove();
        if (day.childElementCount && !figure.hidden) chon(day.firstElementChild.figure);
        if (day.childElementCount < 2) day.remove();
      }
      if (!gallery.childElementCount) gallery.append(chuaCoAnhThat());
    }

    figure.append(button, chuThich(anh));
    gallery.append(figure);
    if (nho) {
      nho.figure = figure;
      day.append(nho);
    }
  }
  if (day) {
    chon(day.firstElementChild.figure);
    gallery.append(day);
  }
  if (!gallery.childElementCount) gallery.append(chuaCoAnhThat());
  return gallery;
}

function nguonAnh(nguon) {
  const [, tacGia, url] = nguon.match(/^(.*?)(?: · (https:\/\/\S+))?$/su);
  return url ? [tacGia, ' · ', node('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Xem ảnh gốc')] : tacGia;
}

function chuThich(anh) {
  return node('figcaption', { class: 'case-photo-caption' },
    anh.tu_lieu && node('p', { class: 'card-meta' }, 'Tư liệu tham khảo'),
    node('dl', {}, fields.map(([key, label]) =>
      node('div', {}, node('dt', {}, label), node('dd', {}, key === 'nguon' ? nguonAnh(anh.nguon) : anh[key])))),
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
