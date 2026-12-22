// Ảnh chụp màn hình Pancake thật: đi từng bước, khoanh đỏ đúng ô cần bấm.
import { bieuTuong, ghiDoan, node } from './ui.js';

const duongAnh = anh => './hinh/pancake/' + anh + '.webp';
const phanTram = (so, tong) => (so / tong * 100).toFixed(3) + '%';
const viTriO = ([x, y, w, h], [rong, cao]) =>
  `left:${phanTram(x, rong)};top:${phanTram(y, cao)};width:${phanTram(w, rong)};height:${phanTram(h, cao)}`;
/** Số bước đứng ở góc trên trái của ô, trừ khi góc đó sát mép ảnh. */
const gocSo = ([x, y, w], [rong]) => (y < 22 ? ' so-duoi' : '') + (x < 22 && x + w < rong - 22 ? ' so-phai' : '');

/** Cắt đúng vùng quanh ô cần bấm để xem rõ chữ trên nút. */
function canCanh(o, kho, tiLe = 2.3) {
  const [x, y, w, h] = o;
  let rong = Math.max(w + 70, 380);
  let cao = rong / tiLe;
  if (h + 44 > cao) { cao = h + 44; rong = cao * tiLe; }
  if (rong > kho[0]) { rong = kho[0]; cao = rong / tiLe; }
  if (cao > kho[1]) { cao = kho[1]; rong = cao * tiLe; }
  // Chừa 8 px ngoài mép ảnh để viền đỏ của ô sát mép không bị cắt.
  const trai = Math.min(Math.max(-8, x + w / 2 - rong / 2), kho[0] - rong + 8);
  const tren = Math.min(Math.max(-8, y + h / 2 - cao / 2), kho[1] - cao + 8);
  return `width:${phanTram(kho[0], rong)};left:${phanTram(-trai, rong)};top:${phanTram(-tren, cao)}`;
}

const anhMan = (b, alt) => node('img', { src: duongAnh(b.anh), width: b.kho[0], height: b.kho[1], alt, draggable: 'false' });

export function chupMan(khoi) {
  const { buoc } = khoi;
  const cuoi = buoc.length - 1;
  let dang = 0;
  const so = node('p', { class: 'cm-dem' });
  const ten = node('h4', { tabindex: '-1' });
  const chu = node('div', { class: 'cm-lam' });
  const gan = node('div', { class: 'cm-gan', 'aria-hidden': 'true' });
  const khung = node('div', { class: 'cm-khung' });
  const goiY = node('p', { class: 'media-note' });
  const lui = node('button', { type: 'button', class: 'button secondary', onclick: () => den(dang - 1) }, bieuTuong('trai'), 'Bước trước');
  const chuToi = node('span');
  const toi = node('button', { type: 'button', class: 'button primary', onclick: () => den(dang === cuoi ? 0 : dang + 1) }, chuToi, bieuTuong('phai'));
  const cham = buoc.map((b, i) => node('button', { type: 'button', class: 'cm-cham', 'aria-label': `Bước ${i + 1}: ${b.nut}`, onclick: () => den(i) }, String(i + 1)));
  const hang = buoc.map((b, i) => node('li', {}, node('button', { type: 'button', onclick: () => den(i, true) },
    node('span', { class: 'cm-so' }, String(i + 1)), node('span', {}, node('b', {}, b.nut), b.lam))));
  const goc = node('div', { class: 'chup-man', 'data-giu-phim': '',
    onkeydown(event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      den(dang + (event.key === 'ArrowLeft' ? -1 : 1));
    } },
    buoc.length > 1 && node('div', { class: 'cm-buoc', role: 'group', 'aria-label': 'Các bước' }, cham),
    node('div', { class: 'cm-the' }, node('div', { class: 'cm-chu' }, so, ten, chu,
      buoc.length > 1 && node('div', { class: 'cm-nut' }, lui, toi)), gan),
    khung, goiY,
    buoc.length > 2 && node('details', { class: 'cm-ds' }, node('summary', {}, `Xem cả ${buoc.length} bước thành danh sách`), node('ol', {}, hang)));

  /** Chỗ khoanh còn khuất thì kéo khung học lên sát đầu, màn thấp quá thì kéo thêm vừa đủ thấy chỗ khoanh. */
  function vuaMan() {
    const day = innerHeight - (document.querySelector('.lesson-controls')?.offsetHeight ?? 0) - 12;
    const o = khung.querySelector('.cm-dang').getBoundingClientRect();
    if (o.bottom <= day && o.top >= 80) return;
    const top = scrollY + Math.max(goc.getBoundingClientRect().top - 82, Math.min(o.bottom - day, o.top - 90));
    window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function den(i, cuon = false) {
    if (i < 0 || i > cuoi) return;
    dang = i;
    const b = buoc[i];
    so.textContent = buoc.length > 1 ? `Bước ${i + 1} trên ${buoc.length}` : 'Trên màn hình';
    ten.textContent = b.nut;
    chu.replaceChildren(ghiDoan(b.lam), ...(b.de_y ? [node('p', { class: 'cm-de-y' }, b.de_y)] : []));
    // Vùng quá rộng thì ảnh lớn đã đủ rõ, không cần cận cảnh.
    gan.hidden = b.o[2] > 620 || b.o[3] > 330;
    gan.replaceChildren(node('div', { class: 'cm-phim', style: canCanh(b.o, b.kho) }, anhMan(b, ''), node('span', { class: 'cm-o', style: viTriO(b.o, b.kho) })));
    khung.style.aspectRatio = b.kho.join('/');
    khung.replaceChildren(anhMan(b, b.man + ', khoanh đỏ: ' + b.nut),
      ...buoc.flatMap((k, j) => (j !== i && k.anh === b.anh ? [node('button', { type: 'button', class: 'cm-khac' + gocSo(k.o, k.kho), style: viTriO(k.o, k.kho), tabindex: '-1', 'aria-label': `Bước ${j + 1}: ${k.nut}`, onclick: () => den(j) }, node('span', {}, String(j + 1)))] : [])),
      node('button', { type: 'button', class: 'cm-o cm-dang' + gocSo(b.o, b.kho), style: viTriO(b.o, b.kho),
        'aria-label': i < cuoi ? `Bấm vào ${b.nut} để sang bước ${i + 2}` : b.nut, onclick: () => { if (dang < cuoi) den(dang + 1); } }, node('span', {}, String(i + 1))));
    goiY.textContent = i < cuoi ? 'Bấm vào ô khoanh đỏ trên ảnh để sang bước tiếp theo.' : 'Ảnh chụp Pancake thật, tên và số điện thoại khách đã đổi.';
    lui.disabled = i === 0;
    chuToi.textContent = i === cuoi ? 'Xem lại từ đầu' : 'Bước sau';
    cham.forEach((nut, j) => { nut.setAttribute('aria-current', j === i ? 'step' : 'false'); nut.dataset.xong = String(j < i); });
    if (buoc[i + 1]) new Image().src = duongAnh(buoc[i + 1].anh);
    if (cuon) { goc.scrollIntoView({ block: 'start' }); ten.focus({ preventScroll: true }); }
    else if (goc.isConnected) vuaMan();
  }
  den(0);
  return goc;
}

/** Câu hỏi bấm đúng chỗ trên ảnh chụp thật. Trả về cùng dạng với hinhCon của hình con vật. */
/** Điện thoại: chỉ hiện phần ảnh có các ô để bấm trúng và đọc được chữ. */
function catCau({ vung, kho: [rong, cao] }) {
  const trai = Math.min(...vung.map(({ o }) => o[0])), tren = Math.min(...vung.map(({ o }) => o[1]));
  const phai = Math.max(...vung.map(({ o }) => o[0] + o[2])), duoi = Math.max(...vung.map(({ o }) => o[1] + o[3]));
  const w = Math.min(rong, Math.max(phai - trai + 50, 420, (duoi - tren + 50) / 1.15));
  const h = Math.min(cao, Math.max(duoi - tren + 50, w / 1.9));
  const x = Math.max(0, Math.min(rong - w, (trai + phai - w) / 2)), y = Math.max(0, Math.min(cao - h, (tren + duoi - h) / 2));
  return `--cat:${w}/${h};--phong:${rong / w};--sang:${-x / w};--len:${-y / h}`;
}

export function bamMan(man, khiBam) {
  const chon = new Set();
  const nut = [];
  const khoa = [];
  man.vung.forEach(({ ma, ten, o }, i) => {
    const bam = () => {
      const them = !chon.has(ma);
      if (them) chon.add(ma); else chon.delete(ma);
      for (const b of [nut[i], khoa[i]]) b.setAttribute('aria-pressed', String(them));
      khiBam(ma, ten, them);
    };
    nut.push(node('button', { type: 'button', class: 'cm-khac cm-chon' + gocSo(o, man.kho), 'data-vung': ma, style: viTriO(o, man.kho), 'aria-pressed': 'false', 'aria-label': `${i + 1}. ${ten}`, onclick: bam }, node('span', {}, String(i + 1))));
    khoa.push(node('button', { type: 'button', class: 'animal-key', 'data-vung-key': ma, 'aria-pressed': 'false', onclick: bam }, node('span', { class: 'animal-key-number' }, String(i + 1)), ten));
  });
  return node('div', { class: 'stack', 'data-giu-phim': '' },
    node('div', { class: 'cm-khung', style: `--ti-le:${man.kho.join('/')};${catCau(man)}` }, node('div', { class: 'cm-ruot' }, anhMan(man, 'Ảnh chụp ' + man.ten), nut)),
    node('div', { class: 'animal-keys', role: 'group', 'aria-label': 'Các ô trên màn hình' }, khoa));
}
