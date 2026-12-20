import { anhCaThat } from './anh-ca-that.js';
import { bang, ghiDoan, nguonLienKet, nhanDuyet, node, haiCot } from './ui.js';

const regions = {
  lon: [
    ['tai', 'Tai', 26, 26], ['mat', 'Mắt', 16, 48], ['da', 'Da', 59, 23],
    ['ho-hap', 'Hô hấp', 39, 47], ['tieu-hoa', 'Tiêu hoá', 63, 48],
    ['chan', 'Chân', 35, 76], ['sinh-san', 'Sinh sản', 73, 73],
  ],
  ga: [
    ['tai', 'Tai', 28, 23], ['mat', 'Mắt', 17, 39], ['da', 'Da', 68, 32],
    ['ho-hap', 'Hô hấp', 32, 51], ['tieu-hoa', 'Tiêu hoá', 55, 57],
    ['chan', 'Chân', 46, 79], ['sinh-san', 'Sinh sản', 71, 68],
  ],
};

export function hinhCon(con, khiBam, nhieu = false) {
  const ten = con === 'ga' ? 'gà' : 'lợn';
  const selected = new Set();
  const pins = [];
  const keys = [];
  regions[con].forEach(([ma, label, x, y], index) => {
    const so = String(index + 1);
    const change = () => {
      const pressed = !nhieu || !selected.has(ma);
      if (!nhieu) selected.clear();
      if (pressed) selected.add(ma);
      else selected.delete(ma);
      regions[con].forEach(([region], i) => {
        const value = String(selected.has(region));
        pins[i].setAttribute('aria-pressed', value);
        keys[i].setAttribute('aria-pressed', value);
      });
      khiBam(ma, label, pressed);
    };
    pins.push(node('button', {
      type: 'button', class: 'animal-pin', 'data-vung': ma, 'aria-pressed': 'false',
      'aria-label': so + '. ' + label, style: '--pin-x:' + x + '%;--pin-y:' + y + '%', onclick: change,
    }, so));
    keys.push(node('button', {
      type: 'button', class: 'animal-key', 'data-vung-key': ma, 'aria-pressed': 'false', onclick: change,
    }, node('span', { class: 'animal-key-number' }, so), label));
  });
  return {
    hinh: node('figure', { class: 'animal-figure', 'data-giu-phim': '' },
      node('div', { class: 'animal-map' }, node('img', { src: './hinh/' + con + '.svg', width: '640', height: '360', alt: 'Sơ đồ các vùng cơ thể con ' + ten }), pins),
      node('figcaption', {}, 'Hình minh hoạ vị trí')),
    danhSach: node('div', { class: 'animal-keys', role: 'group', 'aria-label': 'Vùng cơ thể' }, keys),
  };
}

export function chonPhan(items, label, render) {
  const out = node('div', { class: 'switch-panel', 'aria-live': 'polite' });
  const buttons = items.map((item, index) => node('button', {
    class: 'button secondary', type: 'button', 'aria-pressed': String(index === 0),
    onclick() {
      buttons.forEach((button, pos) => button.setAttribute('aria-pressed', String(pos === index)));
      out.replaceChildren(render(item, index));
    },
  }, item.ten));
  out.append(render(items[0], 0));
  return node('div', { class: 'switcher' }, node('div', { class: 'segmented', role: 'group', 'aria-label': label }, buttons), out);
}

const lienKet = sp => sp.ma === 'SP05' || sp.ma === 'L01'
  ? nguonLienKet(sp.ma, sp.ten)
  : node('span', {}, sp.ten);

export const slideBenh = {
  'tinh-huong': slide => {
    const options = slide.lua_chon.map(text => node('button', {
      class: 'button secondary', 'aria-pressed': 'false', onclick(event) {
        options.forEach(option => option.setAttribute('aria-pressed', String(option === event.currentTarget)));
      },
    }, text));
    return [node('blockquote', { class: 'case-note' }, slide.tin_khach),
      node('p', {}, slide.cau_hoi_mo), node('div', { class: 'segmented' }, options)];
  },
  'ten-goi': slide => node('dl', { class: 'info-list' }, [
    ['Thường gọi', slide.thuong_goi.join(', ')],
    ['Tên quốc tế', slide.quoc_te], ['Viết tắt', slide.viet_tat], ['Tác nhân', slide.tac_nhan],
  ].map(([name, value]) => node('div', {}, node('dt', {}, name), node('dd', {}, value)))),
  'cac-phan': slide => chonPhan(slide.phan, slide.tieu_de, item => node('div', { class: 'stack' },
    item.cau_hoi && node('h3', {}, item.cau_hoi), item.dong.map(ghiDoan))),
  'duong-lay': slide => haiCot(
    node('figure', { class: 'transmission' }, node('img', { src: './hinh/lay-qua-mau.svg', width: '590', height: '120', alt: 'Sơ đồ đường lây qua máu' }),
      node('span', { class: 'transmission-dot', 'aria-hidden': 'true' }), node('figcaption', {}, 'Hình minh hoạ')),
    chonPhan(slide.phan, slide.tieu_de, item => node('div', { class: 'stack' }, item.dong.map(ghiDoan)))),

  'dau-hieu-theo-vung': (slide, bai) => {
    const photos = slide.anh ?? [];
    const photoArea = node('div', {}, anhCaThat(bai.ma));
    const out = node('div', { class: 'region-detail' }, node('p', {}, 'Bấm một vùng trên hình.'));
    const { hinh, danhSach } = hinhCon(slide.con, (ma, label) => {
      const rows = slide.vung.filter(vung => vung.ma === ma);
      out.replaceChildren(node('h3', {}, label),
        ...(rows.length ? rows.map(vung => node('p', {}, node('strong', {}, vung.the + ' · '), vung.mo_ta))
          : [node('p', {}, 'Chưa có dữ liệu cho vùng này.')]));
      photoArea.replaceChildren(anhCaThat(bai.ma, photos.filter(anh => anh.vung === ma)));
    });
    return chonPhan([{ ten: 'Theo vùng' }, { ten: 'Theo thể' }], slide.tieu_de, (_, index) => index === 0
      ? haiCot(node('div', { class: 'stack' }, hinh, photoArea),
        node('div', { class: 'stack' }, danhSach, out))
      : chonPhan(slide.the, 'Dấu hiệu theo thể', item => haiCot(
        anhCaThat(bai.ma, photos.filter(anh => anh.the === item.ten)), node('p', {}, item.mo_ta))));
  },
  'khach-noi': slide => chonPhan([
    { ten: 'Dấu hiệu thường gặp', dong: slide.dong.slice(0, 4) },
    { ten: 'Trên nái', dong: slide.dong.slice(4) },
  ], slide.tieu_de, item => bang(['Khách nói', 'Nghĩa là'], item.dong.map(row => [row.noi, row.nghia]))),
  'so-sanh': slide => chonPhan(slide.benh, 'Bệnh dễ nhầm', item => node('div', { class: 'stack' },
    bang(['Giống', 'Khác'], [[item.giong, item.khac]]),
    item.voi?.map(({ ma, ten }) => nguonLienKet(ma, ten)))),
  'huong-xu-ly': slide => [
    ...slide.dong.map(ghiDoan),
    slide.san_pham?.map(sp => node('div', { class: 'related-line' },
      lienKet(sp), sp.cho_duyet && nhanDuyet())),
  ].flat(),
  'den-do': slide => node('ul', { class: 'red-card' }, slide.dau_hieu.map(t => node('li', {}, t))),
  'tom-tat': slide => node('ul', { class: 'summary-list' }, slide.dong.map(t => node('li', {}, t))),
};
