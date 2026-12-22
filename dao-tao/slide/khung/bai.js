import { anhCaThat } from './anh-ca-that.js';
import { node, kho, loaiBai, nhanDuyet, ghiDoan, bang, haiCot } from './ui.js';

import { slideBenh } from './benh.js';
import { renderNhom } from './trinh-bay.js';

import { slideSanPham } from './san-pham.js';

import { taoKiemTra } from './cau-hoi.js';

const main = document.querySelector('#ung-dung');
const ma = new URLSearchParams(location.search).get('bai') || 'N1';
const maHopLe = /^(?:N[1-4]|L(?:0[1-9]|1[0-6])|G(?:0[1-9]|1[0-2])|K0[1-4]|SP(?:0[1-9]|1[0-9])|PK(?:0[1-9]|10)|PS0[1-3]|PC0[1-4])$/;

const hienSlide = {
  ...slideBenh,
  ...slideSanPham,
  'noi-dung': slide => slide.dong.map(ghiDoan),
  'bang-quan-sat': slide => bang(slide.cot, slide.dong),
  'bang-noi-dung': slide => bang(slide.cot, slide.dong),
  'anh-san-pham-thieu': () => node('p', { class: 'case-photo-empty' }, 'Chưa có ảnh sản phẩm'),
};

function batDau(bai) {
  const kiemTra = taoKiemTra(bai, den);
  const saved = kho.doc(ma);
  const daXem = new Set(Array.isArray(saved.da_xem) ? saved.da_xem : []);
  let chuyenSlide;
  let viTri = Math.max(0, Math.min(bai.slide.length - 1, Math.trunc(Number(saved.slide) || 0)));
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
  const tocButtons = bai.slide.map((slide, index) => node('button', {
    type: 'button', class: 'toc-step', onclick() { if (manHep.matches) hienMucLuc(false); den(index); },
  }, node('span', { class: 'toc-index', 'aria-hidden': 'true' }, String(index + 1).padStart(2, '0')),
  node('span', {}, slide.tieu_de), node('span', { class: 'toc-mark', 'aria-hidden': 'true' })));
  const mucLuc = node('nav', { id: 'muc-luc', class: 'lesson-toc', 'aria-label': 'Mục lục bài' },
    node('h2', {}, 'Mục lục bài'), node('ol', {}, tocButtons.map(button => node('li', {}, button))));
  const workspace = node('div', { class: 'lesson-workspace' }, mucLuc,
    node('div', { class: 'lesson-stage' }, the, thanhNut));
  // Dưới 70rem mục lục nằm trên slide, nên đóng sẵn và tự đóng khi đã chọn mục.
  const manHep = matchMedia('(max-width: 69.99rem)');
  const toggleToc = node('button', {
    type: 'button', class: 'button secondary toc-toggle', 'aria-controls': 'muc-luc',
    onclick: () => hienMucLuc(mucLuc.hidden),
  });
  function hienMucLuc(show) {
    mucLuc.hidden = !show;
    workspace.classList.toggle('toc-collapsed', !show);
    toggleToc.setAttribute('aria-expanded', String(show));
    toggleToc.textContent = show ? 'Ẩn mục lục' : 'Hiện mục lục';
  }
  hienMucLuc(!manHep.matches);
  manHep.addEventListener('change', () => hienMucLuc(!manHep.matches));
  main.append(node('div', { class: 'lesson-bar' },
    node('div', { class: 'lesson-heading' }, phanLoai, ten),
    node('div', { class: 'lesson-tools' }, toggleToc, node('div', { class: 'progress-line' }, thanh, soTrang))),
  workspace);
  main.dataset.nhom = bai.nhom_mau;

  function den(muc, focus = true) {
    if (muc < 0 || muc >= bai.slide.length) return;
    const huong = Math.sign(muc - viTri);
    viTri = muc;
    const slide = bai.slide[viTri];
    tieuDe.textContent = slide.tieu_de;
    const render = slide.kieu === 'kiem-tra' ? kiemTra : hienSlide[slide.kieu];
    const lienKet = slide.lien_ket?.map(({ ma, ten, vai }) =>
      node('p', {}, node('a', { href: './bai.html?bai=' + encodeURIComponent(ma) }, ten), vai ? ' · ' + vai : ''));
    const body = slide.khoi && slide.kieu !== 'kiem-tra' ? renderNhom(slide, bai) : render?.(slide, bai, den);
    const output = [body, slide.chuyen_bac_si &&
      node('p', { class: 'red-card' }, 'Chuyển bác sĩ thú y của công ty'), lienKet].flat(Infinity);
    const text = [slide.cho_duyet && nhanDuyet(), output];
    const moDau = viTri === 0;
    main.dataset.moDau = String(moDau);
    the.classList.toggle('slide-cover', moDau);
    noiDung.replaceChildren(...(slide.anh?.length
      ? [haiCot(anhCaThat(bai.ma, slide.anh), text)]
      : text.flat().filter(Boolean)));
    if (focus) animateSlide(huong);
    daXem.add(viTri);
    tocButtons.forEach((button, index) => {
      const viewed = daXem.has(index);
      const current = index === viTri;
      button.dataset.viewed = String(viewed);
      button.setAttribute('aria-current', current ? 'step' : 'false');
      button.setAttribute('aria-label', (index + 1) + '. ' + bai.slide[index].tieu_de +
        (viewed ? ', đã xem' : ', chưa xem'));
      button.lastElementChild.textContent = viewed ? '✓' : '';
    });
    thanh.value = viTri + 1;
    soTrang.textContent = (viTri + 1) + ' / ' + bai.slide.length;
    lui.disabled = viTri === 0;
    toi.disabled = viTri === bai.slide.length - 1;
    kho.ghi(ma, { slide: viTri, da_xem: [...daXem] });
    if (focus) {
      tieuDe.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function animateSlide(huong) {
    chuyenSlide?.cancel();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    chuyenSlide = the.animate([
      { transform: 'translateX(' + ((huong || 1) * 8) + 'px)', opacity: .84 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: 200, easing: 'ease-out' });
    const group = noiDung.firstElementChild?.matches('.slide-columns') ? noiDung.firstElementChild : noiDung;
    Array.from(group.children).slice(0, 6).forEach((child, index) => child.animate(
      [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, delay: 28 * index, fill: 'backwards', easing: 'ease-out' },
    ));
  }

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      document.querySelector('dialog[open]') ||
      event.target.closest?.('input, select, textarea, model-viewer, [contenteditable], [data-giu-phim]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    den(viTri + (event.key === 'ArrowLeft' ? -1 : 1));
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
  if (!maHopLe.test(ma)) {
    main.replaceChildren(node('h1', {}, 'Bài này chưa có trong khoá học'),
      node('a', { href: './index.html' }, 'Về khoá học'));
  } else {
    const [response] = await Promise.all([fetch('./du-lieu/' + ma + '.json'), kho.nap()]);
    if (!response.ok) throw new Error('Không tải được dữ liệu bài học.');
    const bai = await response.json();
    if (bai.ma !== ma) throw new Error('Dữ liệu sai mã bài.');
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
