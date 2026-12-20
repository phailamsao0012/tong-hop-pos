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

export const loaiBai = { nen: 'Nền tảng', benh: 'Bệnh trên lợn', ga: 'Bệnh trên gà', khong: 'Vấn đề không do mầm bệnh', 'san-pham': 'Sản phẩm' };
export const nhanDuyet = () => node('span', { class: 'review' }, 'Chờ duyệt chuyên môn');
export const baiUrl = ma => new URL('./bai.html?bai=' + encodeURIComponent(ma), document.baseURI);
export const kho = {
  doc(ma) {
    try { return JSON.parse(localStorage.getItem('megatech-bai:' + ma)) ?? {}; }
    catch { return {}; }
  },
  ghi(ma, giaTri) {
    try { localStorage.setItem('megatech-bai:' + ma, JSON.stringify({ ...kho.doc(ma), ...giaTri })); }
    catch { /* Slide and quiz still work with storage disabled. */ }
  },
};

export function ghiDoan(doan) {
  return node('p', { class: 'copy' }, doan);
}

export function bang(cot, dong) {
  return node('table', { class: 'data-table' },
    node('thead', {}, node('tr', {}, cot.map(ten => node('th', { scope: 'col' }, ten)))),
    node('tbody', {}, dong.map(row => node('tr', {}, row.map((cell, index) =>
      node(index === 0 ? 'th' : 'td', index === 0 ? { scope: 'row' } : {}, cell))))));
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
