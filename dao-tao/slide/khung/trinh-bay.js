import { bang, chuCoLink, ghiDoan, haiCot, hoaDau, node, nguonLienKet } from './ui.js';
import { chonPhan, hinhCon, slideBenh } from './benh.js';
import { slideGoiDien } from './goi-dien.js';
import { slideSanPham } from './san-pham.js';

// Sheet ghi tắt vai trò sản phẩm bằng một chữ.
const vaiTro = { T: 'Điều trị', H: 'Hỗ trợ', M: 'Môi trường' };
const doiVai = text => text.replace(/^[THM](?=$|\s)/u, chu => vaiTro[chu]);

function lienKet(block) {
  return block.lien_ket?.map(({ ma, ten, vai }) => node('p', { class: 'related-line' },
    nguonLienKet(ma, ten), vai ? ' · ' + doiVai(vai) : ''));
}

function suKienNoi(text) {
  // Only a source-supplied explanation is shown in the second column.
  const pair = text.match(/^("[^"]+")\s*(?::|→)\s*(.+)$/u);
  return pair ? [pair[1], pair[2]] : [text, ''];
}

function theoThe(paragraphs) {
  const entries = paragraphs.flatMap(paragraph =>
    paragraph.split(/(?<=\.\s)(?=Thể (?:quá cấp|cấp|mạn|dưới cấp)\b)/u));
  const forms = entries.map(text => ({
    ten: text.match(/^Thể (?:quá cấp|dưới cấp|cấp tính|mạn tính|cấp|mạn)\b/iu)?.[0],
    text,
  }));
  if (forms.length > 1 && forms.every(item => item.ten)) {
    return chonPhan(forms, 'Thể bệnh', item => ghiDoan(item.text));
  }
  return node('div', { class: 'stack' }, paragraphs.map(ghiDoan));
}

function renderBlock(block, bai, mode) {
  const special = slideSanPham[block.kieu] ?? slideGoiDien[block.kieu];
  let body;
  if (special) body = special(block, bai);
  else if (block.kieu === 'anh-san-pham-thieu') {
    body = anhBaoBi(bai);
  } else if (block.kieu === 'dau-hieu-theo-vung') {
    const paragraphs = block.the.map(item => item.mo_ta);
    body = mode === 'khach-noi'
      ? bang(['Khách nói', 'Nghĩa là'], paragraphs.map(suKienNoi))
      : theoThe(paragraphs);
  } else if (block.cot?.join() === 'Mục,Nội dung') {
    body = node('dl', { class: 'info-list cap-muc' }, block.dong.map(([muc, chu]) =>
      node('div', {}, node('dt', {}, muc), node('dd', {}, chuCoLink(hoaDau(chu))))));
  } else if (block.cot) {
    body = bang(block.cot, block.dong.map(row => row.map((cell, index) =>
      hoaDau(block.cot[index] === 'Vai trò' ? doiVai(cell) : cell))));
  } else if (slideBenh[block.kieu] && block.kieu !== 'noi-dung') {
    body = slideBenh[block.kieu](block, bai);
  } else if (mode === 'khach-noi' && block.dong?.length) {
    body = bang(['Khách nói', 'Nghĩa là'], block.dong.map(suKienNoi));
  } else if (mode === 'den-do' && block.dong?.length) {
    body = node('ul', { class: 'red-card' }, block.dong.map(text => node('li', {}, chuCoLink(hoaDau(text)))));
  } else {
    // Câu liệt kê dài "bệnh này; bệnh kia; bệnh nọ" thì tách mỗi bệnh một dòng.
    const y = mode === 'so-sanh' && block.dong?.length === 1 ? block.dong[0].split(/;\s*(?![^(]*\))/) : [];
    body = y.length > 2 ? node('ul', { class: 'ds-cham' }, y.map(chu => node('li', {}, chuCoLink(hoaDau(chu.replace(/\.$/, '')))))) : block.dong?.map(ghiDoan);
  }
  return [body, block.chuyen_bac_si && node('p', { class: 'red-card' }, 'Chuyển bác sĩ thú y của công ty'), lienKet(block)];
}

const CHUA_CO_ANH = ['SP02', 'SP09', 'SP16'];
/** Sản phẩm chưa có bộ ảnh xoay: dùng ảnh bao bì trên web công ty, không có nữa thì để ô trống. */
function anhBaoBi(bai) {
  if (CHUA_CO_ANH.includes(bai.ma)) return node('p', { class: 'case-photo-empty' }, 'Chưa có ảnh sản phẩm');
  const khung = node('div', { class: 'product-stage' });
  khung.append(node('img', { src: './hinh/sp/' + bai.ma.toLowerCase() + '.webp', alt: bai.ten,
    onerror() { khung.replaceWith(node('p', { class: 'case-photo-empty' }, 'Chưa có ảnh sản phẩm')); } }));
  return khung;
}

const laChu = block => block.kieu === 'noi-dung' && !block.cot;

function hasBody(block) {
  return block.kieu !== 'anh-lien-quan' &&
    (block.kieu !== 'noi-dung' || block.dong?.length || block.lien_ket?.length || block.chuyen_bac_si);
}

function detail(slide, bai) {
  const groups = new Map();
  for (const block of slide.khoi.filter(hasBody)) {
    const parts = groups.get(block.tieu_de) ?? [];
    parts.push(block);
    groups.set(block.tieu_de, parts);
  }
  const sections = Array.from(groups, ([ten, parts]) => ({ ten, parts }));
  const show = ({ parts }) => node('div', { class: 'stack' },
    parts.map(block => renderBlock(block, bai, slide.kieu)));
  if (sections.length === 0) return null;
  if (sections.length === 1) return show(sections[0]);
  // Vài mục chữ ngắn thì bày hết ra, khỏi bắt người học bấm từng tab.
  const dai = sections.reduce((t, { parts }) => t + parts.reduce((n, k) => n + (k.dong?.join('').length ?? 0), 0), 0);
  if (sections.length <= 4 && sections.every(({ parts }) => parts.every(laChu)) && dai < 1100) {
    return node('div', { class: 'luoi-muc' }, sections.map(muc => node('div', {}, node('h4', {}, muc.ten), show(muc))));
  }
  return chonPhan(sections, slide.tieu_de, show);
}

export function renderNhom(slide, bai) {
  if (slide.kieu === 'ten-goi' &&
      slide.khoi.every(block => block.kieu === 'noi-dung' && !block.lien_ket && !block.chuyen_bac_si)) {
    return node('dl', { class: 'info-list names-grid' }, slide.khoi.map(block =>
      node('div', {}, node('dt', {}, block.tieu_de), node('dd', {}, block.dong.map(ghiDoan)))));
  }
  if (slide.kieu === 'xem-san-pham') {
    const hero = slide.khoi.find(block => /^(?:xem-san-pham|anh-san-pham-thieu)$/.test(block.kieu));
    if (hero) {
      return haiCot(renderBlock(hero, bai, slide.kieu),
        detail({ ...slide, khoi: slide.khoi.filter(block => block !== hero) }, bai));
    }
  }
  if (slide.kieu === 'dau-hieu-theo-vung') {
    const selected = node('p', {}, 'Chọn một vùng trên hình.');
    const allowed = new Set(slide.vung.map(item => item.ma));
    const { hinh, danhSach } = hinhCon(slide.con, ma => {
      selected.textContent = slide.vung.find(item => item.ma === ma).mo_ta;
    }, false, allowed);
    return chonPhan([{ ten: 'Theo vùng' }, { ten: 'Theo thể' }], slide.tieu_de, (_, i) =>
      i === 0 ? haiCot(hinh, [danhSach, selected]) : detail(slide, bai));
  }
  return detail(slide, bai);
}
