import { baiUrl, kho, node } from './ui.js';

const cards = document.querySelector('#lo-trinh');
const progress = document.querySelector('#tien-do');
const map = document.querySelector('#ban-do');
const tiers = [
  ['N', 'Nền tảng'], ['L', 'Bệnh lợn'], ['G', 'Bệnh gà'],
  ['K', 'Vấn đề không do mầm bệnh'], ['SP', 'Sản phẩm'],
];
const role = { T: 'Thuốc theo nhãn', H: 'Hỗ trợ hồi phục', M: 'Xử lý môi trường' };

function card(bai) {
  const status = kho.doc(bai.ma);
  const completed = status.qua_bai === true;
  const action = completed ? 'Xem lại bài' : status.slide > 0 ? 'Học tiếp' : 'Mở bài';
  return node('article', { class: 'course-card', 'data-bai': bai.ma },
    node('div', { class: 'course-card-body' },
      node('p', { class: 'card-meta' }, bai.ma, ' · ', bai.phut, ' phút'),
      node('h3', {}, node('a', { href: baiUrl(bai.ma) }, bai.ten)),
      completed && node('p', { class: 'feedback-good' }, 'Đã qua bài'),
      node('a', { class: 'card-action', href: baiUrl(bai.ma), 'aria-label': action + ' ' + bai.ten }, action + ' →')));
}

function khoiBai(list, prefix, title) {
  const group = list.filter(bai => bai.ma.startsWith(prefix));
  return group.length && node('section', { class: 'course-tier' },
    node('h2', {}, title), node('div', { class: 'course-cards' }, group.map(card)));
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
  const responses = await Promise.all(['danh-muc', 'lien-ket'].map(async name => {
    const response = await fetch('./du-lieu/' + name + '.json');
    if (!response.ok) throw new Error('Không tải được ' + name);
    return response.json();
  }));
  const [list, edges] = responses;
  cards.replaceChildren(...tiers.map(([prefix, title]) => khoiBai(list, prefix, title)).filter(Boolean));
  const passed = list.filter(bai => kho.doc(bai.ma).qua_bai === true).length;
  progress.replaceChildren(node('strong', {}, passed + '/' + list.length),
    node('span', {}, ' bài đã qua'), node('progress', { max: list.length, value: passed, 'aria-label': 'Số bài đã qua' }));
  map.replaceChildren(relationships(list, edges));
} catch {
  cards.replaceChildren(node('p', { role: 'status' }, 'Không tải được danh sách bài. Tải lại trang để thử lại.'));
} finally {
  cards.removeAttribute('aria-busy');
}
