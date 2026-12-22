// Hai kiểu nội dung của bài gọi điện: đọc hội thoại mẫu và gọi thử từng lượt.
import { hoaDau, node } from './ui.js';

const AI = { ban: 'Bạn', khach: 'Khách' };
const bong = ({ ai, loi }) => (AI[ai]
  ? node('li', { class: 'loi loi-' + ai }, node('span', { class: 'ai' }, AI[ai]), node('p', {}, loi))
  : node('li', { class: 'loi-viec' }, loi));

function tron(ds) {
  return ds.map(muc => [Math.random(), muc]).sort((a, b) => a[0] - b[0]).map(([, muc]) => muc);
}

function hoiThoai(block) {
  return node('ol', { class: 'hoi-thoai' }, block.luot.map(bong));
}

/** Mỗi lượt khách nói một câu, người học chọn câu trả lời. Chọn chưa hợp thì nghe vì sao rồi chọn lại, không bị trừ điểm. */
function luyenGoi(block) {
  const khung = node('div', { class: 'luyen-goi', 'data-giu-phim': '' });

  function goi() {
    let luot = 0;
    let dungNgay = 0;
    const day = node('ol', { class: 'hoi-thoai', 'aria-live': 'polite' });
    const ban = node('div', { class: 'ban-dieu-khien' });
    const dem = node('span', { class: 'count' });
    khung.replaceChildren(
      node('div', { class: 'dau-goi' }, node('div', {}, node('b', {}, block.khach), node('span', {}, block.boi_canh)), dem), day, ban);

    function hoi() {
      const buoc = block.buoc[luot];
      let lanDau = true;
      dem.textContent = 'Lượt ' + (luot + 1) + '/' + block.buoc.length;
      if (buoc.khach) day.append(bong({ ai: 'khach', loi: buoc.khach }));
      const loi = node('p', { class: 'vi-sao', role: 'status' });
      const nut = tron(buoc.chon).map(chon => {
        const b = node('button', { type: 'button', onclick() {
          if (chon.dung) {
            if (lanDau) dungNgay++;
            day.append(bong({ ai: 'ban', loi: chon.loi }));
            if (chon.vi_sao) day.append(node('li', { class: 'loi-viec dung' }, chon.vi_sao));
            luot++;
            if (luot < block.buoc.length) hoi(); else ket();
            day.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          } else {
            lanDau = false;
            b.disabled = true;
            b.classList.add('chua-hop');
            loi.textContent = 'Chưa hợp. ' + chon.vi_sao;
            b.after(loi); // lý do nằm ngay dưới câu vừa chọn, điện thoại không phải cuộn xuống tìm
          }
        } }, chon.loi);
        return b;
      });
      ban.replaceChildren(node('p', { class: 'cau-lenh' }, buoc.hoi ?? 'Bạn nói gì?'), node('div', { class: 'chon-loi' }, nut), loi);
    }

    function ket() {
      dem.textContent = 'Đã gọi xong';
      ban.replaceChildren(node('div', { class: 'ket-goi' },
        node('p', {}, node('b', {}, 'Chọn đúng ngay ' + dungNgay + '/' + block.buoc.length + ' lượt. '), hoaDau(block.ket ?? '')),
        node('button', { type: 'button', class: 'button secondary', onclick: goi }, 'Gọi lại lần nữa')));
    }
    hoi();
  }
  goi();
  return khung;
}

export const slideGoiDien = { 'hoi-thoai': hoiThoai, 'luyen-goi': luyenGoi };
