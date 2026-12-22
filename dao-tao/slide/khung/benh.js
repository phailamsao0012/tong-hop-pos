import { demCuocGoi } from './dem-cuoc-goi.js';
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
  'pancake-hoi-thoai': [
    ['bo-loc', 'Bộ lọc hội thoại', 4, 5], ['danh-sach', 'Danh sách hội thoại', 29.5, 51],
    ['chua-doc', 'Đánh dấu chưa đọc', 69, 5], ['khung-chat', 'Nội dung trao đổi', 64, 53],
    ['tra-loi', 'Ô trả lời, mẫu nhanh', 62, 77], ['ghi-chu', 'Ghi chú khách', 93, 27.5], ['don-hang', 'Đơn hàng, tạo đơn', 93, 56],
  ],
  'pancake-tao-don': [
    ['nhan-vien', 'Nhân viên phụ trách', 93, 26], ['nguon', 'Nguồn đơn', 93, 39.5], ['san-pham', 'Sản phẩm, combo', 31, 26.5],
    ['khach', 'Khách hàng', 93, 53], ['dia-chi', 'Địa chỉ', 93, 68], ['thanh-toan', 'Thanh toán', 31, 70],
    ['van-chuyen', 'Vận chuyển', 93, 85], ['luu', 'Lưu đơn', 33, 89.5],
  ],
  'pancake-khach': [
    ['co-ban', 'Thông tin cơ bản', 33, 28], ['lich-su', 'Lịch sử mua hàng', 68, 29], ['trao-doi', 'Trao đổi (ghi chú)', 88, 73],
    ['dia-chi', 'Địa chỉ', 33, 57], ['phan-cong', 'Phân công cho', 33, 80], ['tao-don', 'Tạo đơn', 77, 10],
  ],
  'pancake-trang-thai': [
    ['moi', 'Mới', 5, 17], ['cho-xac-nhan', 'Chờ xác nhận', 25, 17], ['da-xac-nhan', 'Đã xác nhận', 49, 17],
    ['cho-chuyen', 'Chờ chuyển hàng', 72.5, 17], ['da-gui', 'Đã gửi hàng', 5, 46], ['da-nhan', 'Đã nhận', 32.5, 46],
    ['da-thu', 'Đã thu tiền', 62.5, 46], ['dang-hoan', 'Đang hoàn', 5, 77], ['da-hoan', 'Đã hoàn', 32.5, 77], ['da-huy', 'Đã huỷ', 62.5, 77],
  ],
};
const laManHinh = con => con.startsWith('pancake-');

export function hinhCon(con, khiBam, nhieu = false, allowed = null) {
  const ten = con === 'ga' ? 'gà' : 'lợn';
  const selected = new Set();
  const pins = [];
  const keys = [];
  const points = allowed ? regions[con].filter(([ma]) => allowed.has(ma)) : regions[con];
  points.forEach(([ma, label, x, y], index) => {
    const so = String(index + 1);
    const change = () => {
      const pressed = !nhieu || !selected.has(ma);
      if (!nhieu) selected.clear();
      if (pressed) selected.add(ma);
      else selected.delete(ma);
      points.forEach(([region], i) => {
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
      node('div', { class: 'animal-map' }, node('img', { src: './hinh/' + con + '.svg', width: '640', height: '360', alt: laManHinh(con) ? 'Sơ đồ màn hình Pancake' : 'Sơ đồ các vùng cơ thể con ' + ten }), pins),
      node('figcaption', {}, con === 'pancake-trang-thai' ? 'Bấm một trạng thái để xem nghĩa.' : laManHinh(con)
        ? 'Sơ đồ vẽ lại để học, không phải ảnh chụp. Vị trí nút có thể khác bản Pancake đang dùng.' : 'Hình minh hoạ vị trí')),
    danhSach: node('div', { class: 'animal-keys', role: 'group', 'aria-label': laManHinh(con) ? 'Các chỗ trên màn hình' : 'Vùng cơ thể' }, keys),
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
  'dem-cuoc-goi': demCuocGoi,
  'man-hinh': slide => {
    const out = node('div', { class: 'region-detail', 'aria-live': 'polite' }, node('p', {}, 'Bấm một số trên hình.'));
    const moTa = new Map(slide.diem.map(item => [item.ma, item.mo_ta]));
    const { hinh, danhSach } = hinhCon(slide.man, (ma, label) => {
      const chu = moTa.get(ma);
      out.replaceChildren(node('h3', {}, label), ghiDoan(chu.startsWith(label + ': ') ? chu.slice(label.length + 2) : chu));
    }, false, new Set(moTa.keys()));
    return node('div', { class: 'man-hinh' }, hinh, node('div', { class: 'stack' }, out, danhSach));
  },
  'tinh-huong': slide => {
    const options = (slide.lua_chon ?? []).map(text => node('button', {
      class: 'button secondary', 'aria-pressed': 'false', onclick(event) {
        options.forEach(option => option.setAttribute('aria-pressed', String(option === event.currentTarget)));
      },
    }, text));
    return [node('blockquote', { class: 'case-note' }, slide.tin_khach),
      slide.cau_hoi_mo && node('p', {}, slide.cau_hoi_mo), options.length && node('div', { class: 'segmented' }, options) || null];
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

  'dau-hieu-theo-vung': slide => {
    const out = node('div', { class: 'region-detail' }, node('p', {}, 'Bấm một vùng trên hình.'));
    const allowed = new Set(slide.vung.map(item => item.ma));
    const { hinh, danhSach } = hinhCon(slide.con, (ma, label) => {
      const rows = slide.vung.filter(vung => vung.ma === ma);
      out.replaceChildren(node('h3', {}, label),
        ...(rows.length ? rows.map(vung => node('p', {}, node('strong', {}, vung.the + ' · '), vung.mo_ta))
          : [node('p', {}, 'Chưa có dữ liệu cho vùng này.')]));
    }, false, allowed);
    return chonPhan([{ ten: 'Theo vùng' }, { ten: 'Theo thể' }], slide.tieu_de, (_, index) => index === 0
      ? haiCot(hinh, node('div', { class: 'stack' }, danhSach, out))
      : chonPhan(slide.the, 'Dấu hiệu theo thể', item => node('p', {}, item.mo_ta)));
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
