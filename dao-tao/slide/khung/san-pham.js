import { bang, ghiDoan, node, haiCot } from './ui.js';
import { chonPhan } from './benh.js';
import { hienHoatChat } from './hoat-chat.js';

const so = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const khoang = (min, max) => min === max ? so.format(min) : so.format(min) + '–' + so.format(max);
const draco = new URL('./thu-vien/draco/', import.meta.url).href;

export function tinhLieu(config, index, soCon, canNang) {
  const nhom = config.nhom[index];
  if (!nhom || !Number.isSafeInteger(soCon) || soCon < 1 || !Number.isFinite(canNang) || canNang <= 0) return null;
  const tong = soCon * canNang;
  const moiNgay = nhom.gam.map(rate => tong * rate / config.moc_kg);
  const lieuTrinh = config.ngay.map(ngay => ({
    ngay, goi: nhom.gam.map(rate => Math.ceil(tong * rate * ngay / (config.moc_kg * config.goi_g))),
  }));
  if (!moiNgay.every(Number.isFinite) || !lieuTrinh.every(row => row.goi.every(Number.isSafeInteger))) return null;
  return { moiNgay, lieuTrinh };
}

function anhSanPham(slide, bai) {
  const stage = node('div', { class: 'product-stage' });
  const status = node('p', { role: 'status' });
  const media = bai.media;
  const image = node('img', { alt: '', width: '2000', height: '2000' });
  const thumb = node('div', { class: 'segmented', role: 'group', 'aria-label': 'Góc xem' });
  const button3d = node('button', { class: 'button primary' }, 'Xoay 3D');
  let viTri = 0;
  let model;
  const views = media.anh.map((goc, i) => node('button', {
    type: 'button', class: 'button secondary', 'aria-pressed': String(i === 0),
    onclick: () => chonGoc(i),
  }, goc.ten));
  thumb.append(...views);

  function chonGoc(i) {
    viTri = i;
    views.forEach((button, pos) => button.setAttribute('aria-pressed', String(pos === i)));
    const angle = media.anh[i];
    if (model) {
      model.setAttribute('camera-target', angle.tam ?? 'auto auto auto');
      model.setAttribute('camera-orbit', angle.orbit);
      return;
    }
    // Hông, nắp, đáy chỉ có trên mô hình, không có ảnh studio riêng.
    if (!angle.tep) {
      hien3D();
      return;
    }
    image.src = new URL(angle.tep, document.baseURI);
    image.alt = bai.ten + ' · ' + angle.ten;
  }

  function hienAnh(message = '') {
    model = undefined;
    stage.replaceChildren(image);
    status.textContent = message;
    button3d.disabled = false;
    button3d.textContent = 'Xoay 3D';
    button3d.onclick = hien3D;
    chonGoc(media.anh[viTri].tep ? viTri : 0);
  }

  async function hien3D() {
    button3d.disabled = true;
    status.textContent = 'Đang tải mô hình…';
    try {
      globalThis.ModelViewerElement ||= {};
      globalThis.ModelViewerElement.dracoDecoderLocation = draco;
      await import('./thu-vien/model-viewer.min.js');
      if (!stage.isConnected) return;
      const angle = media.anh[viTri];
      const poster = (angle.tep ? angle : media.anh[0]).tep;
      model = node('model-viewer', {
        alt: 'Mô hình ' + bai.ten + ' có thể xoay', 'camera-controls': '',
        'touch-action': 'pan-y', 'environment-image': 'neutral', 'tone-mapping': 'neutral',
        'camera-target': angle.tam ?? 'auto auto auto', 'camera-orbit': angle.orbit, 'min-camera-orbit': 'auto 0deg auto', 'max-camera-orbit': 'auto 180deg auto', poster, loading: 'eager', 'interaction-prompt': 'none',
        onload: () => { status.textContent = ''; },
        onerror: () => hienAnh('Không tải được mô hình. Có thể xem ảnh studio.'),
      });
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) model.setAttribute('interpolation-decay', '0');
      model.setAttribute('src', media.mo_hinh);
      stage.replaceChildren(model);
      button3d.textContent = 'Xem ảnh studio';
      button3d.disabled = false;
      button3d.onclick = () => hienAnh();
    } catch {
      hienAnh('Không tải được mô hình. Có thể xem ảnh studio.');
    }
  }

  hienAnh();
  return haiCot(node('div', { class: 'product-media' }, stage, thumb, button3d, status,
    media.ghi_chu && node('p', { class: 'media-note' }, media.ghi_chu)), slide.dong.map(ghiDoan));
}

function nhapLieu(slide, bai) {
  const config = bai.tinh_lieu;
  const group = node('select', { name: 'doi-tuong' }, config.nhom.map((entry, i) =>
    node('option', { value: i }, entry.ten)));
  const con = node('input', { name: 'so-con', type: 'number', min: '1', step: '1', required: '', inputmode: 'numeric' });
  const kg = node('input', { name: 'can-nang', type: 'number', min: '0', step: 'any', required: '', inputmode: 'decimal' });
  const result = node('div', { class: 'dose-result', role: 'status' });
  const form = node('form', { class: 'dose-form', onsubmit: tinh },
    node('label', {}, 'Đối tượng', group), node('label', {}, 'Số con', con),
    node('label', {}, 'Cân nặng trung bình (kg)', kg), node('button', { class: 'button primary' }, 'Tính liều'));
  let phien = 0;

  function tinh(event) {
    event.preventDefault();
    phien++;
    const lieu = tinhLieu(config, Number(group.value), con.valueAsNumber, kg.valueAsNumber);
    if (!lieu) {
      result.replaceChildren(node('p', {}, 'Nhập số con và cân nặng hợp lệ.'));
      return;
    }
    const giaTri = node('strong', { 'data-moi-ngay': lieu.moiNgay.join(',') }, khoang(...lieu.moiNgay));
    result.replaceChildren(node('p', {}, giaTri, ' g/ngày theo nhãn'),
      ...lieu.lieuTrinh.map(({ ngay, goi }) => node('p', { 'data-lieu-trinh': ngay, 'data-goi': goi.join(',') },
        ngay, ' ngày · ', khoang(...goi), ' gói nguyên cần chuẩn bị')));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const lan = phien;
      const batDau = performance.now();
      const dem = time => {
        if (lan !== phien || !giaTri.isConnected) return;
        const step = Math.min(1, Math.max(0, (time - batDau) / 260));
        giaTri.textContent = khoang(...lieu.moiNgay.map(gam => gam * step));
        if (step < 1) requestAnimationFrame(dem);
      };
      requestAnimationFrame(dem);
    }
  }

  return [ghiDoan(slide.dong[0]), form, result];
}

export function tinhTheoTyLeNhan(group, count, kg) {
  if (!group || !Number.isSafeInteger(count) || count < 1 || !Number.isFinite(kg) || kg <= 0) return null;
  const values = [group.kg_max, group.kg_min].map(weight => count * kg * group.luong / weight);
  return values.every(Number.isFinite) ? values : null;
}

function nhapTheoNhan(slide, bai) {
  const config = bai.tinh_lieu_nhan;
  const group = node('select', {}, config.nhom.map((entry, i) => node('option', { value: i }, entry.ten || 'Theo nhãn')));
  const count = node('input', { type: 'number', min: '1', step: '1', required: '' });
  const kg = node('input', { type: 'number', min: '0', step: 'any', required: '' });
  const result = node('p', { class: 'dose-result', role: 'status' });
  const form = node('form', { class: 'dose-form', onsubmit(event) {
    event.preventDefault();
    const entry = config.nhom[Number(group.value)];
    const amounts = tinhTheoTyLeNhan(entry, count.valueAsNumber, kg.valueAsNumber);
    result.textContent = amounts ? khoang(...amounts) + ' ' + entry.don_vi : 'Nhập số con và cân nặng hợp lệ.';
    if (amounts) result.dataset.luong = amounts.join(',');
    else delete result.dataset.luong;
  } }, node('label', {}, 'Đối tượng', group), node('label', {}, 'Số con', count),
  node('label', {}, 'Cân nặng trung bình (kg)', kg), node('button', { class: 'button primary' }, 'Tính liều'));
  return [ghiDoan(config.nhan), form, result];
}

export const slideSanPham = {
  'xem-san-pham': anhSanPham,
  'bang-lieu': slide => chonPhan(slide.phan, 'Nguồn liều', item => item.cot
    ? bang(item.cot, item.dong) : node('p', {}, item.dong[0])),
  'hoat-chat': hienHoatChat,
  'tinh-lieu': nhapLieu,
  'tinh-lieu-nhan': nhapTheoNhan,
};
