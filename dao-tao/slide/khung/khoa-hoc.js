import { baiUrl, kho, node } from './ui.js';

const cards = document.querySelector('#lo-trinh');
const progress = document.querySelector('#tien-do');
const map = document.querySelector('#ban-do');
const tiers = [
  ['N', 'Nền tảng'], ['L', 'Bệnh lợn'], ['G', 'Bệnh gà'],
  ['K', 'Vấn đề không do mầm bệnh'], ['SP', 'Sản phẩm'],
  ['P', 'Dùng Pancake'],
];
const role = { T: 'Thuốc theo nhãn', H: 'Hỗ trợ hồi phục', M: 'Xử lý môi trường' };

function card(bai, images) {
  const art = images[bai.ma];
  const credit = art.loai === 'anh' && node('figcaption', {}, art.nguon + ' · ' + art.giay_phep);
  const status = kho.doc(bai.ma);
  const completed = status.qua_bai === true;
  const action = completed ? 'Xem lại bài' : status.slide > 0 ? 'Học tiếp' : 'Mở bài';
  return node('article', { class: 'course-card', 'data-bai': bai.ma, 'data-nhom': art.nhom },
    node('figure', { class: 'card-image', 'data-kind': art.loai },
      node('div', { class: 'course-art' }, node('img', { src: art.tep, alt: '', loading: 'lazy', decoding: 'async' })),
      credit),
    node('div', { class: 'course-card-body' },
      node('p', { class: 'card-meta' }, bai.ma, ' · ', bai.phut, ' phút'),
      node('h3', {}, node('a', { href: baiUrl(bai.ma) }, bai.ten)),
      completed && node('p', { class: 'feedback-good' }, 'Đã qua bài'),
      node('a', { class: 'card-action', href: baiUrl(bai.ma), 'aria-label': action + ' ' + bai.ten }, action + ' →')));
}

function khoiBai(list, prefix, title, images) {
  const group = list.filter(bai => bai.ma.startsWith(prefix));
  return group.length && node('section', { class: 'course-tier' },
    node('h2', {}, title), node('div', { class: 'course-cards' }, group.map(bai => card(bai, images))));
}

const folded = value => value.toLocaleLowerCase('vi').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

function courseList(list, images) {
  const results = node('div', { class: 'course-tiers' });
  const search = node('input', { type: 'search', placeholder: 'Nhập tên hoặc mã bài' });
  const filter = node('select', {}, node('option', { value: '' }, 'Tất cả'),
    tiers.map(([value, title]) => node('option', { value }, title)));
  const status = node('p', { class: 'card-meta', role: 'status' });

  function refresh() {
    const query = folded(search.value);
    const found = list.filter(bai =>
      bai.ma.startsWith(filter.value) && folded(bai.ma + ' ' + bai.ten).includes(query));
    results.replaceChildren(...tiers.map(([prefix, title]) => khoiBai(found, prefix, title, images)).filter(Boolean));
    status.textContent = found.length ? found.length + ' bài học' : 'Không tìm thấy bài học.';
  }

  search.addEventListener('input', refresh);
  filter.addEventListener('change', refresh);
  refresh();
  return node('div', { class: 'course-tiers' },
    node('div', { class: 'map-filters course-search' }, node('label', {}, 'Tìm bài học', search),
      node('label', {}, 'Lọc nhóm bài', filter)), status, results);
}

function productGroup(ma) {
  const code = Number(ma.slice(2));
  if (code <= 6) return 'Kháng sinh, kháng khuẩn (thuốc kê đơn)';
  if (code <= 9) return 'Giải độc, bổ gan thận';
  if (code <= 16) return 'Dinh dưỡng, đề kháng';
  if (code === 17) return 'Men tiêu hoá';
  return 'Môi trường chuồng trại';
}

function relationships(list, edges) {
  const lookup = new Map(list.map(bai => [bai.ma, bai]));
  const available = edges.filter(edge => lookup.has(edge.benh) && lookup.has(edge.ma));
  const filter = node('select', { 'aria-label': 'Lọc liên kết' },
    [['', 'Tất cả'], ['L', 'Bệnh lợn'], ['G', 'Bệnh gà'], ['K', 'Vấn đề không do mầm bệnh'],
     ...new Set(list.filter(b => b.ma.startsWith('SP')).map(b => productGroup(b.ma)))]
      .map(value => typeof value === 'string' ? node('option', { value }, value)
        : node('option', { value: value[0] }, value[1])));
  const choose = node('select', { 'aria-label': 'Bài trong bản đồ' });
  const panel = node('div', { class: 'map-detail', 'aria-live': 'polite' });

  function show() {
    const selected = choose.value;
    const links = available.filter(edge => selected === edge.benh || selected === edge.ma);
    panel.replaceChildren(node('ul', { class: 'map-links' }, links.map(edge => {
      const other = lookup.get(edge.benh === selected ? edge.ma : edge.benh);
      return node('li', {}, node('a', { href: baiUrl(other.ma) }, other.ten),
        edge.vai && node('span', { class: 'card-meta' }, role[edge.vai]));
    })));
  }

  function fill() {
    const group = filter.value;
    const eligible = new Set(available.flatMap(edge => {
      if (!group) return [edge.benh, edge.ma];
      if (group.length === 1) return edge.benh.startsWith(group) ? [edge.benh] : [];
      return productGroup(edge.ma) === group ? [edge.ma] : [];
    }));
    choose.replaceChildren(...list.filter(b => eligible.has(b.ma)).map(b =>
      node('option', { value: b.ma }, b.ma + ' · ' + b.ten)));
    show();
  }

  choose.addEventListener('change', show);
  filter.addEventListener('change', fill);
  fill();
  return node('div', { class: 'stack' },
    node('div', { class: 'map-filters' }, node('label', {}, 'Nhóm liên kết', filter),
      node('label', {}, 'Bài học', choose)), panel);
}

try {
  const responses = await Promise.all(['danh-muc', 'lien-ket', 'anh-dai-dien'].map(async name => {
    const response = await fetch('./du-lieu/' + name + '.json');
    if (!response.ok) throw new Error('Không tải được ' + name);
    return response.json();
  }).concat(kho.nap()));
  const [list, edges, images] = responses;
  cards.replaceChildren(courseList(list, images));
  const counted = kho.web ? list.filter(bai => kho.doc(bai.ma).co_kiem_tra) : list;
  const passed = counted.filter(bai => kho.doc(bai.ma).qua_bai === true).length;
  progress.replaceChildren(node('strong', {}, passed + '/' + counted.length),
    node('span', {}, ' bài đã qua'), node('progress', { max: counted.length || 1, value: passed, 'aria-label': 'Số bài đã qua' }));
  map.replaceChildren(relationships(list, edges));
} catch {
  cards.replaceChildren(node('p', { role: 'status' }, 'Không tải được danh sách bài. Tải lại trang để thử lại.'));
} finally {
  cards.removeAttribute('aria-busy');
}
