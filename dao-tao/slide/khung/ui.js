export function node(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'class') element.className = value;
    else if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value);
  }
  element.append(...children.flat(Infinity).filter(child => child != null && child !== false));
  return element;
}

export const loaiBai = { nen: 'Nền tảng', benh: 'Bệnh trên lợn', ga: 'Bệnh trên gà', khong: 'Vấn đề không do mầm bệnh', 'san-pham': 'Sản phẩm', pancake: 'Dùng Pancake', 'goi-dien': 'Gọi khách' };

const NET = {
  trai: ['m15 18-6-6 6-6'],
  phai: ['m9 18 6-6-6-6'],
  xong: ['M20 6 9 17l-5-5'],
  'canh-bao': ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'],
};
/** Nét vẽ Lucide (giấy phép ISC). */
export function bieuTuong(ten) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: 'ic', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const d of NET[ten]) {
    const net = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    net.setAttribute('d', d);
    svg.append(net);
  }
  return svg;
}
export const baiUrl = ma => new URL('./bai.html?bai=' + encodeURIComponent(ma), document.baseURI);
const web = location.pathname.startsWith('/hoc/');
const tienDo = new Map();
let pending;
let saving;
let timer;
let last = -Infinity;
let notice;

export async function goiMayChu(path, data, keepalive = false) {
  const response = await fetch(path, data === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), keepalive,
  });
  const result = await response.json();
  if (response.ok) return result;
  if (response.status === 409 && result.ma === 'da_chon') return result.ket_qua;
  throw new Error(result.error ?? 'Không tải được dữ liệu.');
}

function baoLoi() {
  if (notice) return;
  notice = node('button', {
    type: 'button', class: 'button secondary', 'aria-live': 'polite',
    onclick() { gui(true); },
  }, 'Chưa lưu được, bấm để thử lại');
  document.querySelector('.lesson-stage')?.prepend(notice);
}

function doiGhi() {
  clearTimeout(timer);
  timer = setTimeout(gui, Math.max(0, last + 5000 - performance.now()));
}

async function gui(force = false, keepalive = false) {
  if (!pending || saving) return;
  clearTimeout(timer);
  if (!force && performance.now() - last < 5000) { doiGhi(); return; }
  const task = pending;
  pending = undefined;
  saving = task;
  last = performance.now();
  try {
    await goiMayChu('/api/bai/' + encodeURIComponent(task.ma) + '/tien-do', task.tienDo, keepalive);
    notice?.remove();
    notice = undefined;
  } catch {
    pending ??= task;
    baoLoi();
    return;
  } finally {
    saving = undefined;
  }
  if (pending) doiGhi();
}

if (web) {
  addEventListener('online', () => gui());
  addEventListener('pagehide', () => {
    if (!saving) gui(true, true);
    else if (pending) {
      const task = pending;
      goiMayChu('/api/bai/' + encodeURIComponent(task.ma) + '/tien-do', task.tienDo, true).catch(() => {});
    }
  });
}

export const kho = {
  web,
  quanTri: false,
  async nap() {
    if (!web) return;
    const { bai, quan_tri: quanTri } = await goiMayChu('/api/bai');
    kho.quanTri = Boolean(quanTri);
    for (const row of bai) tienDo.set(row.ma_bai, { ...row, qua_bai: Boolean(row.qua_bai) });
  },
  /** Bài thuộc ngày nào và bài nên học tiếp trong cùng ngày. */
  viTri(ma) {
    const ngay = tienDo.get(ma)?.ngay;
    const cung = [...tienDo.values()].filter(row => row.ngay === ngay);
    const tu = cung.findIndex(row => row.ma_bai === ma);
    const sau = [...cung.slice(tu + 1), ...cung.slice(0, Math.max(0, tu))].find(row => row.co_kiem_tra && !row.qua_bai);
    return { ngay, sau: ngay && sau ? { ma: sau.ma_bai, ten: sau.ten } : undefined };
  },
  doc(ma) {
    if (web) return tienDo.get(ma) ?? {};
    try { return JSON.parse(localStorage.getItem('megatech-bai:' + ma)) ?? {}; }
    catch { return {}; }
  },
  ghi(ma, giaTri) {
    const merged = { ...kho.doc(ma), ...giaTri };
    if (web) {
      const before = kho.doc(ma);
      tienDo.set(ma, merged);
      if (before.slide === merged.slide && before.da_xem?.length === merged.da_xem?.length) return;
      pending = { ma, tienDo: { slide: merged.slide, da_xem: merged.da_xem } };
      if (!notice) doiGhi();
      return;
    }
    try { localStorage.setItem('megatech-bai:' + ma, JSON.stringify(merged)); }
    catch { /* Slide and quiz still work with storage disabled. */ }
  },
};

// Nhiều đoạn chép từ sheet mở đầu bằng chữ thường. "pH" giữ nguyên.
export function hoaDau(doan) {
  if (Array.isArray(doan)) return [hoaDau(doan[0]), ...doan.slice(1)];
  return typeof doan === 'string' ? doan.replace(/^["“]?\p{Ll}(?!\p{Lu})/u, chu => chu.toLocaleUpperCase('vi')) : doan;
}

// Tài liệu gốc gọi bài bằng mã (L10, SP05). Người học không biết mã nên hiện tên bài.
const MA = '(?:N[1-4]|[LG]\\d{2}|K0[1-4]|SP\\d{2})';
const maLe = new RegExp('\\b' + MA + '\\b', 'g');
const maTrongNgoac = new RegExp('\\s*\\(' + MA + '(?:(?:, | đến )' + MA + ')*\\)', 'g');
const khoangMa = new RegExp('\\s*\\(' + MA + ' đến ' + MA + '\\)', 'g');
const dauNgoac = new RegExp('\\((?:' + MA + ', )+', 'g');
const tenBai = ma => tienDo.get(ma)?.ten ?? ma;
/** Bài gà nhắc "Phác đồ A, B": đó là hai phần của trang Phác đồ gà. */
const phacDo = /[Pp]hác đồ ([AB])(?!\p{L})(?: ở Phần chung 2)?/u;
const TEN_PHAC_DO = { A: 'Phác đồ gà, phần tiêu hoá', B: 'Phác đồ gà, phần hô hấp' };
export const boMa = text => text.replace(new RegExp(phacDo, 'gu'), (_, phan) => TEN_PHAC_DO[phan]).replace(maTrongNgoac, '').replace(dauNgoac, '(').replace(maLe, tenBai);

/** Như boMa nhưng giữ đường dẫn sang bài được nhắc tới. */
export function chuCoLink(text) {
  if (Array.isArray(text)) return text.flatMap(chuCoLink);
  if (typeof text !== 'string') return text;
  const manh = text.split(phacDo);
  if (manh.length > 1) {
    return manh.flatMap((m, i) => (i % 2 ? node('a', { class: 'inline-link', href: '/tai-lieu/phac-do-ga' }, TEN_PHAC_DO[m]) : chuCoLink(m)));
  }
  const chu = text.replace(khoangMa, '');
  const out = [];
  let tu = 0;
  for (const khop of chu.matchAll(maLe)) {
    const mo = chu.lastIndexOf('(', khop.index);
    const dong = chu.indexOf(')', khop.index);
    const trong = mo > chu.lastIndexOf(')', khop.index) && dong > 0 ? chu.slice(mo, dong) : '';
    out.push(chu.slice(tu, khop.index), nguonLienKet(khop[0], trong && trong.match(maLe).length === 1 ? 'xem bài' : tenBai(khop[0])));
    tu = khop.index + khop[0].length;
  }
  return [...out, chu.slice(tu)];
}

export function ghiDoan(doan) {
  return node('p', { class: 'copy' }, chuCoLink(hoaDau(doan)));
}

export function bang(cot, dong) {
  return node('table', { class: 'data-table' },
    node('thead', {}, node('tr', {}, cot.map(ten => node('th', { scope: 'col' }, ten)))),
    node('tbody', {}, dong.map(row => node('tr', {}, row.map((cell, index) =>
      node(index === 0 ? 'th' : 'td', index === 0 ? { scope: 'row' } : { 'data-cot': cot[index] ?? '' }, chuCoLink(cell)))))));
}

export function nguonLienKet(ma, ten) {
  const link = baiUrl(ma);
  return node('a', { class: 'inline-link', href: link }, boMa(ten));
}

export function haiCot(media, content) {
  return node('div', { class: 'slide-columns' },
    node('div', { class: 'slide-media' }, media),
    node('div', { class: 'slide-copy' }, content));
}
