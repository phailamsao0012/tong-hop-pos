import { anhCaThat } from './anh-ca-that.js';
import { slideBenh } from './benh.js';
import { taoKiemTra } from './cau-hoi.js';
import { slideGoiDien } from './goi-dien.js';
import { slideSanPham } from './san-pham.js';
import { renderNhom } from './trinh-bay.js';
import { bang, bieuTuong, boMa, ghiDoan, haiCot, kho, loaiBai, node } from './ui.js';
import { tenGon, xepMan } from './xep-man.js';

const main = document.querySelector('#ung-dung');
const ma = new URLSearchParams(location.search).get('bai') || 'N1';
const maHopLe = /^(?:N[1-4]|L(?:0[1-9]|1[0-6])|G(?:0[1-9]|1[0-2])|K0[1-4]|SP(?:0[1-9]|1[0-9])|PK(?:0[1245-9]|10)|PS0[1-3]|PC0[1-4]|KB0[1-5]|SM0[1-3]|CG01)$/;

const hienSlide = {
  ...slideBenh,
  ...slideSanPham,
  ...slideGoiDien,
  'noi-dung': slide => slide.dong.map(ghiDoan),
  'bang-quan-sat': slide => bang(slide.cot, slide.dong),
  'bang-noi-dung': slide => bang(slide.cot, slide.dong),
};

/** Ảnh bìa bên phải màn mở đầu. Sản phẩm dùng ảnh xoay được nên không có bìa riêng. */
function anhBia(bai) {
  const pancake = /^P[KSC]/.test(bai.ma);
  if (bai.loai === 'san-pham') return null;
  return node('div', { class: 'bia-hinh' + (pancake ? ' man' : bai.loai === 'goi-dien' ? ' goi' : '') },
    node('img', { src: './hinh/' + (pancake ? 'pancake/' + bai.anh_bia : 'bia/' + bai.ma) + '.webp', alt: '',
      onerror(event) { event.target.parentElement.remove(); } }));
}

function noiDungSlide(slide, bai) {
  const body = slide.khoi ? renderNhom(slide, bai) : hienSlide[slide.kieu]?.(slide, bai);
  const lienKet = slide.lien_ket?.map(({ ma: maBai, ten, vai }) =>
    node('p', {}, node('a', { href: './bai.html?bai=' + encodeURIComponent(maBai) }, ten), vai ? ' · ' + vai : ''));
  const chu = [body, slide.chuyen_bac_si &&
    node('p', { class: 'red-card' }, 'Chuyển bác sĩ thú y của công ty'), lienKet].flat(Infinity).filter(Boolean);
  return slide.anh?.length ? [haiCot(anhCaThat(bai.ma, slide.anh), chu)] : chu;
}

const doDaiChu = slide => (slide.khoi ?? [slide]).reduce((t, k) => t + JSON.stringify(k.dong ?? k.dau_hieu ?? k.phan ?? '').length, 0);
const PHAN_RONG = /^(xem-san-pham|khach-noi|bang-lieu|tinh-lieu|dau-hieu-theo-vung|bang-quan-sat|duong-lay|so-sanh)$/;
/** Mục có ảnh, bảng hay phần bấm thử thì chiếm cả hàng, mục vài câu thì đứng hai cột. */
function laRong(slide) {
  // Bảng nhỏ ba cột trở xuống vẫn đọc tốt ở nửa hàng.
  const khoi = slide.khoi ?? [slide];
  if (!slide.anh?.length && khoi.length === 1 && khoi[0].cot?.length <= 3 && khoi[0].dong.length <= 5 && doDaiChu(slide) < 420) return false;
  return Boolean(slide.anh?.length) || PHAN_RONG.test(slide.kieu) || (slide.khoi?.length ?? 0) > 1 ||
    slide.khoi?.some(k => k.cot || k.vung || /chup-man|hoat-chat|luyen-goi|hoi-thoai|dem-cuoc-goi|tinh-lieu/.test(k.kieu)) || doDaiChu(slide) > 330;
}

function batDau(bai) {
  const man = xepMan(bai).map(m => ({ ...m, ten: boMa(m.ten) }));
  const cuaSlide = i => man.findIndex(m => m.muc.includes(i));
  const { ngay, sau } = kho.viTri(ma);
  const kiemTra = taoKiemTra(bai, slide => den(cuaSlide(slide), slide), { ngay, sau });
  const saved = kho.doc(ma);
  // Bài soạn lại có thể ít phần hơn: bỏ số phần cũ không còn, không thì máy chủ từ chối lưu tiến độ.
  const daXem = new Set((Array.isArray(saved.da_xem) ? saved.da_xem : []).filter(i => i < bai.slide.length));
  let viTri = Math.max(0, cuaSlide(Math.trunc(Number(saved.slide) || 0)));
  let chuyen;

  const soTrang = node('span', { class: 'count', 'aria-live': 'polite' });
  const vach = man.map(() => node('span'));
  const manChu = node('div', { class: 'slide-body' });
  const tieuDe = node('h2', { tabindex: '-1' });
  const lui = node('button', { type: 'button', class: 'button secondary nut-lui', onclick: () => den(viTri - 1) }, bieuTuong('trai'), node('span', {}, 'Trước'));
  const toiChu = node('span');
  const toi = node('button', { type: 'button', class: 'button primary nut-toi', onclick: () => den(viTri + 1) }, toiChu, bieuTuong('phai'));
  const nutMuc = man.map((m, i) => node('button', { type: 'button', class: 'toc-step', onclick: () => den(i) },
    node('span', { class: 'toc-index', 'aria-hidden': 'true' }, String(i + 1)),
    node('span', {}, m.ten, m.muc.length > 1 && node('small', {}, [...new Set(m.muc.map(k => tenGon(bai.slide[k].tieu_de)))]
      .filter(t => !m.ten.toLowerCase().includes(t.toLowerCase())).slice(0, 4).join(', ')))));
  const mucLuc = node('nav', { class: 'lesson-toc', 'aria-label': 'Mục lục bài' }, node('ol', {}, nutMuc.map(b => node('li', {}, b))));
  const san = node('div', { class: 'lesson-stage' }, tieuDe, manChu);

  main.append(
    node('header', { class: 'lesson-bar' },
      node('a', { class: 'nut-ve', href: ngay ? '/ngay/' + ngay : '/', 'aria-label': ngay ? 'Về Ngày ' + ngay : 'Về lộ trình' }, bieuTuong('trai')),
      node('div', { class: 'lesson-heading' }, node('p', {}, ngay ? 'Ngày ' + ngay + ' · ' : '', loaiBai[bai.loai]), node('h1', {}, bai.ten)),
      node('div', { class: 'vach-tien', 'aria-hidden': 'true' }, vach), soTrang),
    node('div', { class: 'lesson-workspace' }, mucLuc, san),
    node('nav', { class: 'lesson-controls', 'aria-label': 'Chuyển màn' }, lui, toi));

  // Nhãn chờ duyệt chỉ sếp và quản trị thấy, để biết bài nào còn phải soát.
  const nhanBai = () => node('p', { class: 'hang-nhan' }, node('span', { class: 'nhan-phan' }, loaiBai[bai.loai], ' · ', bai.phut, ' phút'),
    kho.quanTri && bai.slide.some(slide => slide.cho_duyet) && node('span', { class: 'review' }, 'Chờ duyệt chuyên môn'));

  function veMan(m, dau) {
    if (m.thi) return [node('section', { class: 'phan phan-rong phan-thi' }, kiemTra())];
    const slides = m.muc.map(i => bai.slide[i]);
    const rong = slides.map(laRong);
    return slides.map((slide, k) => {
      const than = noiDungSlide(slide, bai);
      if (!than.length) return null;
      if (dau && k === 0) {
        const an = /^(tình huống|ảnh và quy cách|quy cách)$/i.test(slide.tieu_de);
        // Bài sản phẩm: ảnh xoay được đứng một bên, tên và quy cách đứng bên kia.
        const canhAnh = bai.loai === 'san-pham' && than[0].querySelector?.('.product-stage') && than[0].querySelector('.slide-copy');
        if (canhAnh) {
          canhAnh.prepend(nhanBai(), node('p', { class: 'bia-ten' }, bai.ten));
          return node('section', { class: 'phan phan-rong bia bia-sp', 'data-slide': m.muc[k] }, than);
        }
        if (slide.khoi?.[0].kieu === 'chup-man') {
          return [node('section', { class: 'phan phan-rong bia bia-gon' }, node('div', { class: 'bia-chu' }, nhanBai(), node('p', { class: 'bia-ten' }, bai.ten))),
            node('section', { class: 'phan phan-rong', 'data-slide': m.muc[k] }, node('h3', {}, boMa(tenGon(slide.tieu_de))), than)];
        }
        return node('section', { class: 'phan phan-rong bia', 'data-slide': m.muc[k] },
          node('div', { class: 'bia-chu' }, nhanBai(),
            node('p', { class: 'bia-ten' }, bai.ten), !an && node('h3', {}, boMa(tenGon(slide.tieu_de))), than), anhBia(bai));
      }
      // Mục ngắn đứng lẻ một mình ở cuối hàng thì cho rộng ra, không để trống nửa màn.
      const truoc = rong.slice(dau ? 1 : 0, k).lastIndexOf(true) + (dau ? 1 : 0) + 1;
      const le = !rong[k] && (k - Math.max(truoc, dau ? 1 : 0)) % 2 === 0 && (k === slides.length - 1 || rong[k + 1]);
      const den = slide.kieu === 'den-do' || /chuyển bác sĩ|không được nói|tuyệt đối không|không được làm/i.test(slide.tieu_de);
      return node('section', { class: 'phan' + (rong[k] || le ? ' phan-rong' : '') + (den ? ' phan-do' : ''), 'data-slide': m.muc[k] },
        (den || slides.length > 1 || boMa(tenGon(slide.tieu_de)) !== m.ten) && node('h3', {}, den && bieuTuong('canh-bao'), boMa(tenGon(slide.tieu_de))), than);
    }).flat().filter(Boolean);
  }

  function den(muc, slide) {
    if (muc < 0 || muc >= man.length) return;
    const huong = Math.sign(muc - viTri);
    const lanDau = !manChu.childElementCount;
    viTri = muc;
    const m = man[viTri];
    tieuDe.textContent = m.ten;
    tieuDe.className = viTri === 0 || m.thi ? 'an-mat' : '';
    manChu.replaceChildren(...veMan(m, viTri === 0));
    m.muc.forEach(i => daXem.add(i));
    nutMuc.forEach((nut, i) => {
      const xem = man[i].muc.every(k => daXem.has(k));
      nut.dataset.viewed = String(xem);
      nut.setAttribute('aria-current', i === viTri ? 'step' : 'false');
      nut.firstElementChild.replaceChildren(xem && i !== viTri ? bieuTuong('xong') : String(i + 1));
      vach[i].className = i === viTri ? 'dang' : xem ? 'xong' : '';
    });
    soTrang.textContent = (viTri + 1) + '/' + man.length;
    lui.hidden = viTri === 0;
    toi.hidden = viTri === man.length - 1;
    toiChu.textContent = man[viTri + 1]?.thi ? 'Làm bài kiểm tra' : man[viTri + 1]?.ten ?? '';
    nutMuc[viTri].scrollIntoView({ block: 'nearest', inline: 'center' });
    kho.ghi(ma, { slide: m.muc[0], da_xem: [...daXem] });
    if (lanDau) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    const phan = slide !== undefined && manChu.querySelector('[data-slide="' + slide + '"]');
    if (phan) {
      phan.scrollIntoView({ block: 'center' });
      phan.classList.add('phan-xem-lai');
    }
    tieuDe.focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    chuyen?.cancel();
    chuyen = manChu.animate([{ transform: 'translateX(' + (huong || 1) * 14 + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      document.querySelector('dialog[open]') ||
      event.target.closest?.('input, select, textarea, model-viewer, [contenteditable], [data-giu-phim]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    den(viTri + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  den(viTri);
}

function baoTrang(tieuDe, chu) {
  main.replaceChildren(node('div', { class: 'bao-trang' }, node('h1', {}, tieuDe), node('p', {}, chu),
    node('a', { class: 'button primary', href: '/' }, 'Về lộ trình')));
}

try {
  if (!maHopLe.test(ma)) {
    baoTrang('Bài này chưa có trong khoá học', 'Chọn bài khác trong lộ trình của bạn.');
  } else {
    const [response] = await Promise.all([fetch('./du-lieu/' + ma + '.json'), kho.nap()]);
    if (!response.ok) throw new Error('Không tải được dữ liệu bài học.');
    const bai = await response.json();
    if (bai.ma !== ma) throw new Error('Dữ liệu sai mã bài.');
    document.title = bai.ten + ' · Đào tạo thú y Megatech';
    main.replaceChildren();
    batDau(bai);
  }
} catch {
  baoTrang('Không mở được bài học', 'Tải lại trang để thử lại.');
} finally {
  main.removeAttribute('aria-busy');
}
