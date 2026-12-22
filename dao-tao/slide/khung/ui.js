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

export const loaiBai = { nen: 'Nền tảng', benh: 'Bệnh trên lợn', ga: 'Bệnh trên gà', khong: 'Vấn đề không do mầm bệnh', 'san-pham': 'Sản phẩm', pancake: 'Dùng Pancake' };
export const nhanDuyet = () => node('span', { class: 'review' }, 'Chờ duyệt chuyên môn');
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
  document.querySelector('.lesson-bar')?.after(notice);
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
  async nap() {
    if (!web) return;
    const { bai } = await goiMayChu('/api/bai');
    for (const row of bai) tienDo.set(row.ma_bai, { ...row, qua_bai: Boolean(row.qua_bai) });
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
  return typeof doan === 'string' ? doan.replace(/^\p{Ll}(?!\p{Lu})/u, chu => chu.toLocaleUpperCase('vi')) : doan;
}

export function ghiDoan(doan) {
  return node('p', { class: 'copy' }, hoaDau(doan));
}

export function bang(cot, dong) {
  return node('table', { class: 'data-table' },
    node('thead', {}, node('tr', {}, cot.map(ten => node('th', { scope: 'col' }, ten)))),
    node('tbody', {}, dong.map(row => node('tr', {}, row.map((cell, index) =>
      node(index === 0 ? 'th' : 'td', index === 0 ? { scope: 'row' } : { 'data-cot': cot[index] ?? '' }, cell))))));
}

export function nguonLienKet(ma, ten) {
  const link = baiUrl(ma);
  return node('a', { class: 'inline-link', href: link }, ten);
}

export function haiCot(media, content) {
  return node('div', { class: 'slide-columns' },
    node('div', { class: 'slide-media' }, media),
    node('div', { class: 'slide-copy' }, content));
}
