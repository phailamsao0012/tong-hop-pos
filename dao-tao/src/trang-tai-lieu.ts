// Trang của từng tài liệu lấy từ Google Sheet, trang Tra cứu và trang nguồn ảnh.
import { maBaiSanPham } from './anh-san-pham';
import { bieuTuong } from './bieu-tuong';
import { jsonAnToan, khungTrang, tenBoPhan, TEN_NGAY, type MucDieuHuong } from './bo-cuc';
import { hinhBai } from './lo-trinh-hoc';
import lienKet from '../slide/du-lieu/lien-ket.json';
import nguonAnh from './nguon-anh.json';
import type { MucBaiHoc } from './noi-dung';
import {
  docBangGia, docCaBenh, docLichVacXin, docPhacDo, docPhanLich,
  type BangGia, type MocNgay, type TaiLieu,
} from './tai-lieu';
import { nhanPhan } from './trang-hoc';
import { esc, foldVi, type HocVien } from './types';
import { boTenThat, haChu, tachDong, tachTen, veVanBan } from './van-ban';

const ghiChu = (chu: string) => `<div class="ghi-chu">${bieuTuong('tin')}<div>${veVanBan(chu)}</div></div>`;

function gap(tieuDe: string, than: string, dau = ''): string {
  return `<details class="gap"><summary>${dau}<span>${tieuDe}</span>${bieuTuong('xuong')}</summary>${than}</details>`;
}

function anhSp(ten: string, lop = ''): string {
  const ma = maBaiSanPham(ten);
  const src = ma ? hinhBai(ma).anh : undefined;
  return src ? `<img${lop} src="${src}" alt="" loading="lazy" decoding="async" />` : `<span class="khong-anh">${bieuTuong('hop')}</span>`;
}

// ======================== KỊCH BẢN ========================

/** Dòng đầu là tên sản phẩm viết hoa, ví dụ "GENTADOX - KHÁNG SINH…" hoặc "HƯỚNG DẪN SỬ DỤNG DOXY TYLO". */
function tenSanPhamDauDong(thoai: string): { ten: string; phu: string; than: string } | null {
  const [dau, ...con] = thoai.trim().split('\n');
  const gon = dau.replace(/\s+/g, ' ').replace(/FLO ?- ?DOXY/i, 'FLO-DOXY').replace(/^HƯỚNG DẪN SỬ DỤNG /, '').trim();
  const m = /^([\p{Lu}\d][\p{Lu}\d -]{3,24}?)\s*(?:$|[-–(]\s*(.*?)\)?$)/u.exec(gon);
  if (!m || thoai.length <= 380) return null;
  // Phần chú thích có khi viết liền cả đoạn công dụng trong ngoặc: tách ra thân bài cho dễ đọc.
  const [phu, ...congDung] = (m[2] ?? '').split(/\s\(/);
  return { ten: m[1], phu: haChu(phu.replace(/[,.]+$/, '')), than: [...congDung.join(' (').split(/ - (?=\p{Lu})/u).filter(Boolean).map(x => `- ${x}`), ...con].join('\n') };
}

/** "KHÁCH HÀNG: …" mở một lượt khách nói, các đoạn sau là lời mình trả lời. */
function veTinhHuong(chu: string): string {
  const [, ...luot] = chu.split(/KHÁCH HÀNG:\s*/);
  return luot.map(l => {
    const [khach, ...minh] = l.trim().split('\n');
    return gap(`Khách nói: “${esc(khach.trim().replace(/\.$/, ''))}”`,
      `<div class="trong"><div class="bong-chat"><span class="ai">Bạn trả lời</span>${veVanBan(minh.join('\n'))}</div></div>`, bieuTuong('hoi'));
  }).join('');
}

function veKichBan(muc: MucBaiHoc): string {
  let html = '';
  let dangMo = false;
  for (const d of muc.dongKichBan ?? []) {
    if (d.noiDung || !dangMo) {
      const [ten, ...viec] = tachDong(d.noiDung);
      html += `${dangMo ? '</div>' : ''}<div class="luot">${ten ? `<h3>${esc(haChu(ten))}</h3>` : ''}${viec.length ? `<div class="viec">${veVanBan(viec.join('\n'))}</div>` : ''}`;
      dangMo = true;
    }
    if (d.thoai) {
      const sp = tenSanPhamDauDong(d.thoai);
      html += sp
        ? gap(`${esc(sp.ten)}${sp.phu ? `<small>${esc(sp.phu)}</small>` : ''}`, veVanBan(sp.than), anhSp(sp.ten))
        : `<div class="bong-chat"><span class="ai">Bạn nói</span>${veVanBan(d.thoai)}</div>`;
    }
    if (d.ghiChu) html += /KHÁCH HÀNG:/.test(d.ghiChu) ? veTinhHuong(d.ghiChu) : ghiChu(d.ghiChu);
  }
  return html + (dangMo ? '</div>' : '');
}

function veBuocChu(muc: MucBaiHoc): string {
  const dong = muc.noiDung.split('\n');
  const than = muc.nhom && dong[0].trim() === muc.nhom ? dong.slice(1) : dong;
  return `<div class="the">${veVanBan(than.join('\n'))}</div>`;
}

const TEN_GIAI_DOAN: [RegExp, string, string][] = [
  [/huong dan sau mua/, 'Gọi khi khách vừa nhận hàng', 'Chào khách, hỏi đàn, hướng dẫn dùng thuốc, xin Zalo'],
  [/theo doi hieu qua/, 'Gọi lại sau 3–5 ngày', 'Hỏi đàn đỡ chưa, giới thiệu thêm sản phẩm hợp tình trạng'],
  [/cham soc dinh ky/, 'Chăm định kỳ 7–10 ngày', 'Hỏi thăm, xin đánh giá, gửi thông tin phòng bệnh'],
  [/^ups sau/, 'Mời đặt thêm', 'Khi khách đã thấy hiệu quả'],
  [/xu ly van de/, 'Khách phàn nàn, từ chối', 'Hàng lỗi, chê giá, dùng chưa đỡ, chuyển bác sĩ'],
];

function tenMuc(muc: MucBaiHoc, tl: TaiLieu): { ten: string; phu: string } {
  const goc = muc.tieuDe.replace(/^.*? · /, '').replace(/^\d+\.\s*/, '');
  const co = tl.kieu === 'kich-ban' && TEN_GIAI_DOAN.find(([mau]) => mau.test(foldVi(goc)));
  return co ? { ten: co[1], phu: co[2] } : tachTen(goc);
}

/** Tài liệu nhiều phần: mục lục bên trái, mỗi lần đọc một phần. */
function veNhieuMuc(tl: TaiLieu, daXem: ReadonlySet<string>): string {
  const ten = tl.muc.map(m => tenMuc(m, tl));
  return `<div class="tl-hai-cot">
    <nav class="muc-luc the" aria-label="Mục lục">${tl.muc.map((m, i) => `<button type="button" data-mo="${i}"${i === 0 ? ' aria-current="true"' : ''}>
      <span class="so">${i + 1}</span><span>${esc(ten[i].ten)}</span><span data-da-xem="${esc(m.id)}"${daXem.has(m.id) ? '' : ' hidden'}>${bieuTuong('xong')}</span></button>`).join('')}</nav>
    <div>${tl.muc.map((m, i) => `<section class="gd" data-gd="${i}"${i === 0 ? '' : ' hidden'}>
      <header><h2>${esc(ten[i].ten)}</h2>${ten[i].phu ? `<p>${esc(ten[i].phu)}</p>` : ''}</header>
      ${m.dongKichBan ? veKichBan(m) : m.buoc ? veBuocPancake(m) : veBuocChu(m)}</section>`).join('')}</div>
  </div>`;
}

function veBuocPancake(muc: MucBaiHoc): string {
  return `<ol class="ds-buoc">${(muc.buoc ?? []).map(b => `<li class="the"><h3>Bước ${esc(b.soBuoc)}</h3><p>${esc(b.lamGi)}</p>
    ${b.anh ? `<a href="${esc(b.anh)}" target="_blank" rel="noopener"><img src="${esc(b.anh)}" alt="Màn hình bước ${esc(b.soBuoc)}" loading="lazy" /></a>` : ''}
    ${b.video ? `<a class="nut nut-phu nut-nho" href="${esc(b.video)}" target="_blank" rel="noopener noreferrer">Xem video</a>` : ''}
    ${b.luuY ? ghiChu(b.luuY) : ''}</li>`).join('')}</ol>`;
}

// ======================== SẢN PHẨM ========================

function veSanPham(tl: TaiLieu): string {
  const the = tl.muc.map(m => `<button type="button" class="the-sp" data-hop="${esc(m.id)}">
    ${anhSp(m.tieuDe)}<span><b>${esc(m.tieuDe)}</b>${m.quyCach ? `<small>${esc(m.quyCach.replace(/\s+/g, ' ').replace(/^- /, ''))}</small>` : ''}</span></button>`).join('');
  const hop = tl.muc.map(m => {
    const ma = maBaiSanPham(m.tieuDe);
    return `<dialog class="hop" id="hop-${esc(m.id)}" data-muc="${esc(m.id)}" aria-labelledby="ten-${esc(m.id)}">
      <div class="hop-dau">${anhSp(m.tieuDe)}<h2 id="ten-${esc(m.id)}">${esc(m.tieuDe)}</h2>
        <button type="button" class="nut-icon" data-dong aria-label="Đóng">${bieuTuong('dong')}</button></div>
      <div class="hop-than">${m.quyCach ? `<p><b>Quy cách:</b> ${esc(m.quyCach)}</p>` : ''}${veVanBan(m.noiDung)}${m.ghiChu ? ghiChu(m.ghiChu) : ''}</div>
      ${ma ? `<div class="hop-chan"><span></span><a class="nut nut-chinh" href="/hoc/bai.html?bai=${ma}">Học bài sản phẩm này${bieuTuong('mui-ten')}</a></div>` : ''}
    </dialog>`;
  }).join('');
  return `${oTim('Tìm sản phẩm hoặc triệu chứng')}<div class="luoi-sp" data-ds-tim>${the}</div>${KHONG_THAY}${hop}`;
}

const oTim = (nhan: string, them = '') => `<div class="loc-ca"><label><span class="an-mat">${nhan}</span>
  <input class="o-nhap" type="search" data-o-tim placeholder="${nhan}" /></label>${them}</div>`;
const KHONG_THAY = '<p class="thong-bao tb-xam" data-khong-thay hidden>Không có mục nào khớp. Thử gõ ngắn hơn, ví dụ một triệu chứng.</p>';

// ======================== CA BỆNH, LỊCH, PHÁC ĐỒ ========================

function veCaBenh(tl: TaiLieu): string {
  const ca = docCaBenh(tl.tab);
  const loc = `<div class="nhom-chon" role="group" aria-label="Lọc theo vật nuôi">${[['', 'Tất cả'], ['lon', 'Lợn'], ['ga', 'Gà, vịt']]
    .map(([v, t]) => `<button type="button" data-loc="${v}" aria-pressed="${v === ''}">${t}</button>`).join('')}</div>`;
  return `${oTim('Gõ triệu chứng khách kể, ví dụ: bỏ ăn, tiêu chảy', loc)}
  <div class="ds-ca" data-ds-tim>${ca.map(c => `<details class="gap" data-vat="${c.vat}"><summary><span class="so-ca">${esc(c.so)}</span><span>${esc(c.hoi)}</span>${bieuTuong('xuong')}</summary>
    <div class="trong">${c.tra ? veVanBan(c.tra) : '<p>Ca này chưa có hướng xử lý. Chuyển bác sĩ thú y của công ty.</p>'}</div></details>`).join('')}</div>${KHONG_THAY}`;
}

function veMoc(moc: MocNgay[], donVi = 'ngày tuổi'): string {
  return `<div class="dong-moc">${moc.map(m => `<div class="moc"><p class="ngay-tuoi">${esc(m.ngay.replace(/\s*→\s*/, ' → '))}<small>${donVi}</small></p><span class="truc"></span>
    <div class="viec-moc">${m.viec.map(v => `<b>${esc(v.ten)}</b>${tachDong(v.chiTiet).map(d => `<p>${esc(d)}</p>`).join('')}`).join('')}</div></div>`).join('')}</div>`;
}

function veLichGa(tl: TaiLieu): string {
  return docPhanLich(tl.tab).map((p, i) => `<section class="phan-tl" id="phan-${i + 1}"><h2>${esc(p.ten)}</h2>${veMoc(p.moc)}
    ${p.luuY.length ? ghiChu(p.luuY.map(l => `- ${l}`).join('\n')) : ''}</section>`).join('');
}

function vePhacDo(tl: TaiLieu): string {
  return `<div class="luoi-benh">${docPhacDo(tl.tab).map(n => `<article class="the-benh">
    <header><h3>${n.benh.map(b => esc(b.ten)).join(' · ')}</h3></header>
    <div class="ba-o"><div><h4>Triệu chứng</h4>${n.benh.map(b => `${n.benh.length > 1 ? `<p><b>${esc(b.ten)}</b></p>` : ''}${veVanBan(b.trieuChung)}`).join('')}</div>
      <div><h4>Phòng bệnh</h4>${veVanBan(n.phong)}</div><div><h4>Điều trị</h4>${veVanBan(n.dieuTri)}</div></div>
  </article>`).join('')}</div>`;
}

// ======================== BẢNG GIÁ ========================

const tenBangGia = (b: BangGia) => tachTen(b.ten.replace(/^(?:CSKH|CTBH) /, '').replace(/\s*-\s*\)/, ')'));

const noiQua = (qua: string) => (/^(?:giảm|tặng)/i.test(qua) ? qua : `Tặng ${qua}`);

function veGia(tl: TaiLieu): string {
  const { thongBao, bang } = docBangGia(tl.tab);
  const nhom = [...new Set(bang.map(b => b.nhom))];
  const the = (b: BangGia) => {
    const { ten, phu } = tenBangGia(b);
    return `<article class="the-gia"><header>${anhSp(b.ten)}<div><h3>${esc(ten)}</h3>${[phu, b.ghiChu].filter(Boolean).map(x => `<p>${esc(haChu(x))}</p>`).join('')}</div></header>
      <ul>${b.dong.map(d => `<li><b>${esc(d.mua)}</b><span class="gia">${esc(d.gia)}</span>${d.qua ? `<span class="qua">${esc(noiQua(d.qua))}</span>` : ''}${d.ghiChu ? `<span class="qua">${esc(d.ghiChu)}</span>` : ''}</li>`).join('')}</ul></article>`;
  };
  const cauHoi = bang.map(b => ({
    ten: tenBangGia(b).ten,
    dong: b.dong.filter(d => /^\d[\d.]* đ$/.test(d.gia)).map(d => ({ mua: d.mua, gia: d.gia, qua: d.qua ? noiQua(d.qua) : '' })),
  })).filter(b => b.dong.length >= 3);
  return `${thongBao ? ghiChu(thongBao).replace('ghi-chu', 'ghi-chu thong-tin-moi') : ''}
    ${nhom.map(n => `<section class="nhom-gia">${n ? `<h2>${esc(n)}</h2>` : ''}<div class="luoi-gia">${bang.filter(b => b.nhom === n).map(the).join('')}</div></section>`).join('')}
    <section class="luyen" id="luyen-gia" aria-live="polite" hidden></section>
    <script type="application/json" id="bang-luyen">${jsonAnToan(cauHoi)}</script>`;
}

const JS_LUYEN_GIA = `
  const khung = document.getElementById('luyen-gia');
  if (khung) {
    const bang = JSON.parse(document.getElementById('bang-luyen').textContent);
    const tron = ds => ds.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const the = (ten, lop, chu) => { const e = document.createElement(ten); if (lop) e.className = lop; if (chu) e.textContent = chu; return e; };
    const SO_CAU = 8;
    let cau = [], vi = 0, dung = 0;
    const soan = () => {
      const moi = [];
      for (const b of tron(bang.flatMap(b => b.dong.map(d => ({ b, d }))))) {
        const { b: bg, d } = b;
        const hoiQua = d.qua && moi.length % 2 === 1;
        const lay = x => (hoiQua ? x.qua : x.gia);
        const khac = [...new Set([...tron(bg.dong), ...tron(bang.flatMap(x => x.dong))].map(lay))].filter(x => x && x !== lay(d)).slice(0, 3);
        if (khac.length < 3 || moi.some(m => m.ten === bg.ten && m.mua === d.mua)) continue;
        moi.push({ ten: bg.ten, mua: d.mua, dung: lay(d), chon: tron([lay(d), ...khac]), hoi: hoiQua ? 'được thêm gì?' : 'giá bao nhiêu?', them: hoiQua ? d.gia : d.qua });
        if (moi.length === SO_CAU) break;
      }
      cau = moi; vi = 0; dung = 0;
    };
    const ve = () => {
      khung.replaceChildren();
      const dau = the('div', 'dau');
      dau.append(the('span', '', 'Luyện báo giá'), the('span', '', vi < cau.length ? 'Câu ' + (vi + 1) + '/' + cau.length + ', đúng ' + dung : ''));
      khung.append(dau);
      if (vi >= cau.length) {
        khung.append(the('p', 'hoi', 'Bạn báo đúng ' + dung + '/' + cau.length + ' câu.'));
        const lai = the('button', 'nut nut-sang', 'Luyện lượt khác');
        lai.type = 'button';
        lai.onclick = () => { soan(); ve(); };
        khung.append(lai);
        return;
      }
      const c = cau[vi];
      khung.append(the('p', 'hoi', c.ten + '. Khách lấy ' + c.mua + ', ' + c.hoi));
      const chon = the('div', 'chon'), ket = the('p', 'ket'), tiep = the('button', 'nut nut-sang', vi + 1 < cau.length ? 'Câu tiếp' : 'Xem kết quả');
      tiep.type = 'button';
      tiep.hidden = true;
      tiep.onclick = () => { vi++; ve(); };
      for (const x of c.chon) {
        const nut = the('button', '', x);
        nut.type = 'button';
        nut.onclick = () => {
          for (const n of chon.children) { n.disabled = true; if (n.textContent === c.dung) n.classList.add('dung'); }
          if (x === c.dung) dung++; else nut.classList.add('sai');
          ket.textContent = (x === c.dung ? 'Đúng. ' : 'Chưa đúng, là ' + c.dung + '. ') + c.them;
          tiep.hidden = false;
          tiep.focus({ preventScroll: true });
        };
        chon.append(nut);
      }
      khung.append(chon, ket, tiep);
    };
    soan();
    if (cau.length >= 4) { khung.hidden = false; ve(); }
  }`;

const JS_TIM = `
  const boDau = s => s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replaceAll('đ', 'd');
  const oTim = document.querySelector('[data-o-tim]');
  const loc = [...document.querySelectorAll('[data-loc]')];
  if (oTim) {
    const muc = [...document.querySelector('[data-ds-tim]').children];
    const chu = muc.map(m => boDau(m.textContent + ' ' + (m.dataset.hop ? document.getElementById('hop-' + m.dataset.hop).textContent : '')));
    let vat = '';
    const chay = () => {
      const tu = boDau(oTim.value).split(/\\s+/).filter(Boolean);
      muc.forEach((m, i) => { m.hidden = !tu.every(t => chu[i].includes(t)) || Boolean(vat && m.dataset.vat !== vat); });
      document.querySelector('[data-khong-thay]').hidden = muc.some(m => !m.hidden);
    };
    oTim.addEventListener('input', chay);
    for (const nut of loc) nut.addEventListener('click', () => {
      vat = nut.dataset.loc;
      for (const n of loc) n.setAttribute('aria-pressed', String(n === nut));
      chay();
    });
  }`;

const JS_DOC = `
  const { slug, muc, tiep, khoa } = JSON.parse(document.getElementById('dl-tai-lieu').textContent);
  const daXem = new Set(muc.filter(m => m.xem).map(m => m.id));
  const loi = document.getElementById('loi-tai-lieu');
  const nut = document.getElementById('nut-doc-xong');
  const dem = document.getElementById('dem-doc');
  const tab = [...document.querySelectorAll('[data-mo]')];
  let dangMo = 0;
  const veNut = () => {
    if (!nut) return;
    dem.textContent = daXem.size >= muc.length ? 'Bạn đã đọc xong tài liệu này' : muc.length > 1 ? 'Đã đọc ' + daXem.size + '/' + muc.length + ' mục' : 'Đọc xong thì đánh dấu để tính vào tiến độ';
    const con = tab.length > 0 && muc.some((m, i) => i !== dangMo && !daXem.has(m.id));
    nut.firstChild.textContent = daXem.size >= muc.length ? tiep.nhan : con ? 'Đọc xong, sang mục tiếp' : 'Đọc xong';
  };
  const ghi = async id => {
    loi.hidden = true;
    const r = await fetch('/api/tai-lieu/' + slug + '/xong', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(id ? { muc: id } : {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Chưa lưu được tiến độ, bấm lại giúp mình.');
    for (const m of muc) if (!id || m.id === id) {
      daXem.add(m.id);
      const dau = document.querySelector('[data-da-xem="' + m.id + '"]');
      if (dau) dau.hidden = false;
    }
  };
  const mo = i => {
    dangMo = i;
    tab.forEach((t, k) => t.setAttribute('aria-current', String(k === i)));
    document.querySelectorAll('[data-gd]').forEach((g, k) => { g.hidden = k !== i; });
    veNut();
  };
  tab.forEach((t, i) => t.addEventListener('click', () => { mo(i); scrollTo({ top: 0 }); }));
  const chuaDoc = tab.length ? muc.findIndex(m => !m.xem) : 0;
  if (chuaDoc > 0) mo(chuaDoc);
  veNut();
  nut?.addEventListener('click', async () => {
    if (daXem.size >= muc.length) { location.href = tiep.href; return; }
    nut.disabled = true;
    try {
      await ghi(tab.length ? muc[dangMo].id : '');
      const ke = tab.length ? [...muc.keys()].map(k => (dangMo + 1 + k) % muc.length).find(k => !daXem.has(muc[k].id)) : undefined;
      if (ke === undefined) location.href = tiep.href;
      else { mo(ke); scrollTo({ top: 0 }); }
    } catch (e) { loi.textContent = e.message; loi.hidden = false; }
    nut.disabled = false;
  });
  for (const t of document.querySelectorAll('[data-hop]')) t.addEventListener('click', () => {
    const hop = document.getElementById('hop-' + t.dataset.hop);
    hop.showModal();
    if (!khoa && !daXem.has(hop.dataset.muc)) ghi(hop.dataset.muc).then(veNut, () => {});
  });
  for (const hop of document.querySelectorAll('dialog.hop')) hop.addEventListener('click', e => {
    if (e.target === hop || e.target.closest('[data-dong]')) hop.close();
  });`;

function than(tl: TaiLieu, daXem: ReadonlySet<string>): string {
  switch (tl.kieu) {
    case 'san-pham': return veSanPham(tl);
    case 'ca-benh': return veCaBenh(tl);
    case 'vac-xin': return veMoc(docLichVacXin(tl.tab));
    case 'lich-ga': return veLichGa(tl);
    case 'phac-do': return vePhacDo(tl);
    case 'gia': return veGia(tl);
    case 'bang': return tl.muc.map(veBang).join('');
    case 'pancake': return tl.muc.map(veBuocPancake).join('');
    default: return tl.muc.length > 1 ? veNhieuMuc(tl, daXem) : tl.muc.map(m => (m.dongKichBan ? veKichBan(m) : veBuocChu(m))).join('');
  }
}

function veBang(m: MucBaiHoc): string {
  if (!m.bang) return veBuocChu(m);
  return `<div class="khung-bang"><table class="bang"><thead><tr>${m.bang.tieuDeCot.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${m.bang.hang.map(r => `<tr>${r.map(c => `<td>${esc(boTenThat(c)).replaceAll('\n', '<br />')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** Lịch và bảng giá có khi đọc lẻ ra rỗng (sheet đổi khuôn): khi đó hiện nguyên bảng, không để trang trắng. */
function thanAnToan(tl: TaiLieu, daXem: ReadonlySet<string>): string {
  const rong = (tl.kieu === 'gia' && docBangGia(tl.tab).bang.length === 0) || (tl.kieu === 'lich-ga' && docPhanLich(tl.tab).length === 0)
    || (tl.kieu === 'vac-xin' && docLichVacXin(tl.tab).length === 0);
  return rong ? tl.muc.map(veBang).join('') : than(tl, daXem);
}

export function trangTaiLieu(
  hocVien: HocVien, coQuyenQuanLy: boolean, tl: TaiLieu, daXem: ReadonlySet<string>, khoaNgay: boolean, tiep: { nhan: string; href: string },
): string {
  const noiDungHtml = `<main class="khung-chinh">
    <nav class="duong-dan-muc" aria-label="Đường dẫn"><a href="/">Lộ trình</a><span>/</span><a href="/ngay/${tl.ngay}">Ngày ${tl.ngay}: ${TEN_NGAY[tl.ngay]}</a></nav>
    <header class="dau-tl"><div>${nhanPhan(tl.boPhan)}</div><h1>${esc(tl.ten)}</h1><p>${esc(tl.moTa)}</p></header>
    ${thanAnToan(tl, daXem)}
    <div id="loi-tai-lieu" class="thong-bao tb-loi" role="alert" hidden></div>
    <div class="chan-tl">${khoaNgay
      ? `<span class="noi">Bạn đang đọc trước. Học xong Ngày ${tl.ngay - 1} thì mục này mới tính vào tiến độ.</span>`
      : `<span class="noi" id="dem-doc"></span><button type="button" class="nut nut-chinh" id="nut-doc-xong"><span>Đọc xong</span>${bieuTuong('mui-ten')}</button>`}</div>
    <script type="application/json" id="dl-tai-lieu">${jsonAnToan({
      slug: tl.slug, khoa: khoaNgay, tiep, muc: tl.muc.map(m => ({ id: m.id, xem: daXem.has(m.id) })),
    })}</script>
  </main>`;
  return khungTrang({
    tieuDe: tl.ten, hocVien, coQuyenQuanLy, dangO: `ngay-${tl.ngay}` as MucDieuHuong, noiDungHtml,
    scriptHtml: `<script>(() => {${JS_DOC}${JS_TIM}${tl.kieu === 'gia' ? JS_LUYEN_GIA : ''}})();</script>`,
  });
}

/** Mọi tài liệu của một bộ phận ở một chỗ, mở được cả khi ngày học còn khoá. */
export function trangTraCuu(hocVien: HocVien, coQuyenQuanLy: boolean, ds: TaiLieu[]): string {
  const the = (t: TaiLieu) => `<a class="the-bai tai-lieu" href="/tai-lieu/${t.slug}"><span class="hinh">${bieuTuong(t.bieuTuong)}</span>
    <span><b>${esc(t.ten)}</b><small>${esc(t.moTa)}</small></span>${bieuTuong('mui-ten')}</a>`;
  const bp = tenBoPhan(hocVien.boPhan);
  const lan = (phan: 'chung' | 'rieng', ten: string, moTa: string) => {
    const muc = ds.filter(t => (t.boPhan === 'chung') === (phan === 'chung'));
    return muc.length ? `<section class="lan${phan === 'rieng' ? ' rieng' : ''}"><div class="dau-lan"><h2>${ten}</h2><p>${moTa}</p></div><div class="luoi-bai">${muc.map(the).join('')}</div></section>` : '';
  };
  return khungTrang({
    tieuDe: 'Tra cứu nhanh', hocVien, coQuyenQuanLy, dangO: 'tra-cuu',
    noiDungHtml: `<main class="khung-chinh">
      <header class="dau-tl"><h1>Tra cứu nhanh</h1><p>Mở ra xem ngay khi đang nói chuyện với khách. Nội dung lấy từ sheet của công ty, sheet sửa thì ở đây đổi theo.</p></header>
      ${ds.length ? '' : '<p class="thong-bao tb-xam">Nội dung đang được cập nhật.</p>'}
      <a class="dai-tra" href="/benh-san-pham">${bieuTuong('tim')}<span><b>Bệnh nào dùng thuốc nào</b><small>${soBenh} bệnh, thuốc theo nhãn và sản phẩm hỗ trợ đi kèm</small></span>${bieuTuong('mui-ten')}</a>
      ${lan('chung', 'Phần chung', 'Sale và CSKH cùng dùng')}
      ${lan('rieng', `Phần riêng ${bp}`, `Chỉ ${bp} thấy`)}
      <p class="nguon">Ảnh trại và ảnh ca bệnh: <a href="/nguon-anh">xem nguồn ảnh</a></p>
    </main>`,
  });
}

const soBenh = new Set(lienKet.map(x => x.benh)).size;
const VAI = [['T', 'Thuốc theo nhãn'], ['H', 'Hỗ trợ hồi phục'], ['M', 'Sát trùng chuồng'], [null, 'Liên quan']] as const;

/** Tìm theo tên bệnh hoặc tên thuốc, bấm vào là mở đúng bài. */
export function trangBenhSanPham(hocVien: HocVien, coQuyenQuanLy: boolean, tenBai: ReadonlyMap<string, string>): string {
  const hang = [...new Set(lienKet.map(x => x.benh))].filter(ma => tenBai.has(ma)).map(ma => {
    const nhom = VAI.map(([vai, ten]) => {
      const sp = lienKet.filter(x => x.benh === ma && (x.vai ?? null) === vai && tenBai.has(x.ma));
      return sp.length ? `<div><small>${ten}</small>${sp.map(x => `<a href="/hoc/bai.html?bai=${x.ma}">${esc(tenBai.get(x.ma)!)}</a>`).join('')}</div>` : '';
    }).join('');
    const anh = hinhBai(ma).anh;
    return `<li class="hang-benh">${anh ? `<img src="${anh}" alt="" loading="lazy" decoding="async" />` : ''}
      <h2><a href="/hoc/bai.html?bai=${ma}">${esc(tenBai.get(ma)!)}</a></h2><div class="thuoc">${nhom}</div></li>`;
  }).join('');
  return khungTrang({
    tieuDe: 'Bệnh nào dùng thuốc nào', hocVien, coQuyenQuanLy, dangO: 'tra-cuu',
    noiDungHtml: `<main class="khung-chinh">
      <nav class="duong-dan-muc" aria-label="Đường dẫn"><a href="/tra-cuu">Tra cứu nhanh</a></nav>
      <header class="dau-tl"><h1>Bệnh nào dùng thuốc nào</h1><p>Gõ tên bệnh hoặc tên thuốc. Ca nặng, chết nhiều con vẫn chuyển bác sĩ thú y của công ty.</p></header>
      ${oTim('Ví dụ: sưng phù đầu, BOGARU')}
      <ul class="ds-benh" data-ds-tim>${hang}</ul>
      ${KHONG_THAY}
    </main>`,
    scriptHtml: `<script>(() => {${JS_TIM}})();</script>`,
  });
}

export function trangNguonAnh(hocVien: HocVien, coQuyenQuanLy: boolean): string {
  return khungTrang({
    tieuDe: 'Nguồn ảnh', hocVien, coQuyenQuanLy,
    noiDungHtml: `<main class="khung-chinh">
      <header class="dau-tl"><h1>Nguồn ảnh</h1><p>Ảnh sản phẩm là của công ty. Ảnh trại và ảnh ca bệnh lấy từ các nguồn cho phép dùng lại, đã cắt và thu nhỏ.</p></header>
      <div class="khung-bang"><table class="bang"><thead><tr><th>Ảnh dùng ở đâu</th><th>Nguồn</th><th>Giấy phép</th></tr></thead><tbody>
      ${nguonAnh.map(n => `<tr><td>${esc(n.dung)}</td><td><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.ten)}</a></td><td>${esc(n.giay_phep)}</td></tr>`).join('')}
      </tbody></table></div>
    </main>`,
  });
}
