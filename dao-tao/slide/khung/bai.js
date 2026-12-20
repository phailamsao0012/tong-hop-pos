import { anhCaThat } from './anh-ca-that.js';
import { node, kho, loaiBai, nhanDuyet, ghiDoan, bang } from './ui.js';

import { slideBenh } from './benh.js';

import { slideSanPham } from './san-pham.js';

import { taoKiemTra } from './cau-hoi.js';

const main = document.querySelector('#ung-dung');
const ma = new URLSearchParams(location.search).get('bai') || 'N1';
const loaiHoTro = new Set(['N1', 'L01', 'SP05']);

// These lesson views discuss clinical signs without an anatomical selector.
const clinicalViews = new Set(['bang-quan-sat', 'tinh-huong', 'khach-noi', 'so-sanh', 'den-do', 'tom-tat']);

const hienSlide = {
  ...slideBenh,
  ...slideSanPham,
  'noi-dung': slide => slide.dong.map(ghiDoan),
  'bang-quan-sat': slide => bang(slide.cot, slide.dong),
};

function batDau(bai) {
  const kiemTra = taoKiemTra(bai, den);
  let viTri = Math.max(0, Math.min(bai.slide.length - 1, Number(kho.doc(ma).slide) || 0));
  const phanLoai = node('p', { class: 'category' }, loaiBai[bai.loai], ' · ', bai.phut, ' phút');
  const ten = node('h1', {}, bai.ten);
  const thanh = node('progress', { max: bai.slide.length, 'aria-label': 'Tiến độ bài học' });
  const soTrang = node('span', { class: 'count', 'aria-live': 'polite' });
  const tieuDe = node('h2', { tabindex: '-1' });
  const noiDung = node('div', { class: 'slide-body' });
  const the = node('article', { class: 'slide-card', 'aria-label': 'Nội dung slide' }, tieuDe, noiDung);
  const lui = node('button', { class: 'button secondary', onclick: () => den(viTri - 1) }, '← Trước');
  const toi = node('button', { class: 'button primary', onclick: () => den(viTri + 1) }, 'Tiếp →');
  const thanhNut = node('nav', { class: 'lesson-controls', 'aria-label': 'Điều hướng slide' }, lui, toi);
  main.append(node('div', { class: 'lesson-heading' }, phanLoai, ten),
    node('div', { class: 'progress-line' }, thanh, soTrang), the, thanhNut);
  main.dataset.nhom = bai.nhom_mau;

  function den(muc, focus = true) {
    if (muc < 0 || muc >= bai.slide.length) return;
    viTri = muc;
    const slide = bai.slide[viTri];
    tieuDe.textContent = slide.tieu_de;
    const render = slide.kieu === 'kiem-tra' ? kiemTra : hienSlide[slide.kieu];
    const media = clinicalViews.has(slide.kieu) && anhCaThat(bai.ma, slide.anh);
    noiDung.replaceChildren(...[slide.cho_duyet && nhanDuyet(), render?.(slide, bai, den), media]
      .flat().filter(Boolean));
    thanh.value = viTri + 1;
    soTrang.textContent = (viTri + 1) + ' / ' + bai.slide.length;
    lui.disabled = viTri === 0;
    toi.disabled = viTri === bai.slide.length - 1;
    kho.ghi(ma, { slide: viTri });
    if (focus) {
      tieuDe.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.target.closest('input, select, textarea, button, a, model-viewer, [contenteditable], [data-giu-phim]')) return;
    if (event.key === 'ArrowLeft') den(viTri - 1);
    if (event.key === 'ArrowRight') den(viTri + 1);
  });
  let diemDau;
  the.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || event.target.closest('button, a, input, select, model-viewer, [data-giu-phim]')) {
      diemDau = undefined;
      return;
    }
    const { clientX, clientY } = event.touches[0];
    diemDau = { clientX, clientY };
  }, { passive: true });
  the.addEventListener('touchend', event => {
    if (!diemDau) return;
    const { clientX, clientY } = event.changedTouches[0];
    const dx = clientX - diemDau.clientX;
    const dy = clientY - diemDau.clientY;
    diemDau = undefined;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) den(viTri + (dx < 0 ? 1 : -1));
  }, { passive: true });
  the.addEventListener('touchcancel', () => { diemDau = undefined; });
  den(viTri, false);
}

try {
  if (!loaiHoTro.has(ma)) {
    main.replaceChildren(node('h1', {}, 'Bài này chưa có trong đợt 1'),
      node('a', { href: './index.html' }, 'Về khoá học'));
  } else {
    const response = await fetch('./du-lieu/' + ma + '.json');
    if (!response.ok) throw new Error('Không tải được dữ liệu bài học.');
    const bai = await response.json();
    document.title = bai.ten + ' · Thú y Megatech';
    main.replaceChildren();
    batDau(bai);
  }
} catch {
  main.replaceChildren(node('h1', {}, 'Không mở được bài học'),
    node('p', {}, 'Tải lại trang để thử lại.'),
    node('a', { href: './index.html' }, 'Về khoá học'));
} finally {
  main.removeAttribute('aria-busy');
}
