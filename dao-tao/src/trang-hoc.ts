// Trang chủ và trang của từng ngày học.
import { bieuTuong } from './bieu-tuong';
import { khungTrang, tenBoPhan, TEN_NGAY, type MucDieuHuong } from './bo-cuc';
import { viecTiepTheo, type LanHoc, type MucHoc, type NgayHoc } from './lo-trinh-hoc';
import type { PhanHoc } from './tai-lieu';
import { esc, type BoPhan, type HocVien } from './types';

const ANH_SP = ['03', '10', '19', '05'].map(so => `<img src="/hoc/hinh/sp/sp${so}.webp" alt="" loading="lazy" />`).join('');
const ANH_NGAY: Record<number, string> = {
  1: `<div class="anh-ngay sp">${ANH_SP}</div>`,
  2: '<div class="anh-ngay"><img src="/hoc/hinh/nen/chuong-lon.webp" alt="" loading="lazy" /></div>',
  3: '<div class="anh-ngay"><img src="/hoc/hinh/nen/ga-van.webp" alt="" loading="lazy" /></div>',
  4: '<div class="anh-ngay man"><img src="/hoc/hinh/pancake-hoi-thoai.svg" alt="" loading="lazy" /></div>',
  5: `<div class="anh-ngay ic-to">${bieuTuong('thi')}</div>`,
};
const MO_TA_NGAY: Record<number, string> = {
  1: 'Biết từng sản phẩm dùng để làm gì, dùng bao nhiêu và ngưng mấy ngày trước khi bán.',
  2: 'Nhận ra bệnh lợn qua lời khách kể, rồi gọi đúng kịch bản từ lúc khách nhận hàng tới lúc đặt thêm.',
  3: 'Nhận ra bệnh gà hay gặp, nắm lịch chăm gà và nói đúng chương trình đang bán.',
  4: 'Tìm khách, ghi chú, gắn thẻ và lên đơn trên Pancake.',
  5: 'Một bài tổng hợp để kết thúc khoá học.',
};

export const nhanPhan = (phan: PhanHoc) => (phan === 'chung'
  ? '<span class="nhan-phan">Chung</span>' : `<span class="nhan-phan rieng">Riêng ${tenBoPhan(phan)}</span>`);

const phanTram = (xong: number, tong: number) => (tong > 0 ? Math.round((xong / tong) * 100) : 0);
const thanh = (pt: number) => `<div class="thanh-tien-do"><span style="width:${pt}%"></span></div>`;

function gopPhan(lt: NgayHoc[], phan: PhanHoc): { tong: number; xong: number } {
  const lan = lt.flatMap(n => n.lan.filter(l => l.phan === phan));
  return { tong: lan.reduce((t, l) => t + l.tong, 0), xong: lan.reduce((t, l) => t + l.xong, 0) };
}

function oPhan(lt: NgayHoc[], phan: PhanHoc, ten: string, moTa: string): string {
  const { tong, xong } = gopPhan(lt, phan);
  return `<div class="o-phan${phan === 'chung' ? '' : ' rieng'}">
    <h2>${ten}</h2><span class="con-so">${xong}<small>/${tong} mục</small></span>
    <p>${moTa}</p>${thanh(phanTram(xong, tong))}
  </div>`;
}

function dongNgay(n: NgayHoc, dangHoc: boolean): string {
  const { ngay, khoa, xong, chuaCoNoiDung } = n.tt;
  const pt = phanTram(n.xong, n.tong);
  const phan = chuaCoNoiDung
    ? '<p class="dong-phan"><span class="huy-hieu hh-xam">Đang soạn</span><span>Đang soạn nội dung, tạm thời không cần học.</span></p>'
    : n.lan.map(l => `<p class="dong-phan">${nhanPhan(l.phan)}<span>${esc(l.chuong.map(c => c.ten).join(' · '))}</span></p>`).join('') ||
      `<p class="dong-phan"><span class="nhan-phan">Chung</span><span>${MO_TA_NGAY[ngay]}</span></p>`;
  const nut = (chu: string, loai: string) => `<a class="nut ${loai} nut-nho" href="/ngay/${ngay}">${chu}</a>`;
  let canh = '';
  if (khoa) canh = `<p class="khoa">${bieuTuong('khoa')}<span>Học xong Ngày ${ngay - 1} để mở</span></p>`;
  else if (ngay === 5) canh = xong ? `<span class="huy-hieu hh-xong">${bieuTuong('xong')}Đã đạt</span>${nut('Xem kết quả', 'nut-phu')}` : nut('Vào phòng thi', 'nut-chinh');
  else if (!chuaCoNoiDung) {
    canh = `${xong ? `<span class="huy-hieu hh-xong">${bieuTuong('xong')}Đã qua ngày</span>` : ''}
      <span class="phan-tram">${pt}%<small> · ${n.xong}/${n.tong} mục</small></span>${thanh(pt)}
      ${nut(xong ? 'Xem lại' : n.xong > 0 ? 'Học tiếp' : 'Vào học', xong ? 'nut-phu' : 'nut-chinh')}`;
  }
  return `<article class="the-ngay${khoa ? ' khoa' : ''}${dangHoc ? ' dang-hoc' : ''}">
    ${ANH_NGAY[ngay]}
    <div class="than-ngay"><h3><span>Ngày ${ngay}</span>${TEN_NGAY[ngay]}</h3>${phan}</div>
    <div class="canh-ngay">${canh}</div>
  </article>`;
}

export function trangChu(hocVien: HocVien, coQuyenQuanLy: boolean, lt: NgayHoc[], coNoiDung: boolean): string {
  const tiep = viecTiepTheo(lt);
  const tong = lt.reduce((t, n) => t + n.tong, 0);
  const xong = lt.reduce((t, n) => t + n.xong, 0);
  const dangHoc = lt.find(n => !n.tt.khoa && !n.tt.xong && !n.tt.chuaCoNoiDung)?.tt.ngay;
  const ten = hocVien.laAdmin ? 'Chế độ quản trị' : `Chào ${esc(hocVien.hoTen)}`;
  const bp = tenBoPhan(hocVien.boPhan);
  const noiDungHtml = `<main class="khung-chinh">
    ${coNoiDung ? '' : '<div class="thong-bao tb-xam">Nội dung đang được cập nhật từ Google Sheet.</div>'}
    <section class="mo-dau">
      <img src="/hoc/hinh/nen/dan-lon.webp" alt="" fetchpriority="high" />
      <div class="mo-dau-chu">
        <p>${ten}. ${tiep.batDau ? 'Bắt đầu từ' : 'Học tiếp'} ${tiep.nhan}</p>
        <h1>${esc(tiep.ten)}</h1>
        <div class="hang-nut">
          <a class="nut nut-sang" href="${esc(tiep.href)}">${tiep.batDau ? 'Bắt đầu học' : tiep.href.startsWith('/ngay/') ? 'Mở' : 'Học tiếp'}${bieuTuong('mui-ten')}</a>
          <span>Đã xong ${xong}/${tong} mục của khoá ${bp}</span>
        </div>
      </div>
    </section>
    <section class="hai-phan" aria-label="Hai phần của khoá học">
      ${oPhan(lt, 'chung', 'Phần chung', 'Sale và CSKH cùng học: sản phẩm, bệnh, kịch bản gọi')}
      ${oPhan(lt, hocVien.boPhan, `Phần riêng ${bp}`, hocVien.boPhan === 'sale' ? 'Kịch bản bán Mycos và thao tác của Sale' : 'Giá, combo, quà tặng và thao tác của CSKH')}
    </section>
    <div class="dau-muc"><h2>Năm ngày học</h2><p>Xong ngày trước thì ngày sau mở</p></div>
    <section class="ds-ngay">${lt.map(n => dongNgay(n, n.tt.ngay === dangHoc)).join('')}</section>
  </main>`;
  return khungTrang({ tieuDe: 'Lộ trình của bạn', hocVien, coQuyenQuanLy, dangO: 'lo-trinh', noiDungHtml });
}

const dauXong = (m: MucHoc) => `<span class="dau-xong${m.xong ? ' xong' : m.dang ? ' dang' : ''}">${bieuTuong('xong')}</span>`;

function theMuc(m: MucHoc): string {
  const hinh = m.anh
    ? `<span class="hinh${m.ma.startsWith('SP') ? ' sp' : ''}"><img src="${m.anh}" alt="" loading="lazy" decoding="async" /></span>`
    : `<span class="hinh">${bieuTuong(m.bieuTuong)}</span>`;
  return `<a class="the-bai${m.loai === 'tai-lieu' ? ' tai-lieu' : ''}" href="${esc(m.href)}" data-muc="${esc(m.ma)}">
    ${hinh}<span><b>${esc(m.ten)}</b><small>${esc(m.phu)}</small></span>${dauXong(m)}
  </a>`;
}

function veLan(l: LanHoc, boPhan: BoPhan): string {
  const bp = tenBoPhan(boPhan);
  const [ten, moTa] = l.phan === 'chung' ? ['Phần chung', 'Sale và CSKH cùng học'] : [`Phần riêng ${bp}`, `Chỉ ${bp} học`];
  return `<section class="lan${l.phan === 'chung' ? '' : ' rieng'}">
    <div class="dau-lan"><h2>${ten}</h2><p>${moTa}</p><span class="dem">${l.xong}/${l.tong} mục đã xong</span></div>
    ${l.chuong.map(c => `<h3 class="ten-chuong">${esc(c.ten)}</h3><div class="luoi-bai">${c.muc.map(theMuc).join('')}</div>`).join('')}
  </section>`;
}

function canLam({ tt, lan }: NgayHoc): string {
  const taiLieu = lan.flatMap(l => l.chuong).flatMap(c => c.muc).filter(m => m.loai === 'tai-lieu');
  const dong = (xong: boolean, chu: string) => `<li${xong ? ' class="xong"' : ''}>${bieuTuong(xong ? 'vong-xong' : 'vong')}<span>${chu}</span></li>`;
  const diem = tt.diemOnTapCaoNhat;
  return `<div class="can-lam"><b>${tt.xong ? 'Bạn đã qua ngày này' : 'Qua ngày này khi'}</b><ul>
    ${tt.tongMuc > 0 ? dong(tt.soDaXem >= tt.tongMuc, `Đọc hết tài liệu: ${taiLieu.filter(m => m.xong).length}/${taiLieu.length}`) : ''}
    ${dong(diem !== null && diem >= 3, `Ôn nhanh đúng từ 3/5 câu${diem === null ? '' : ` (cao nhất ${diem}/5)`}`)}
  </ul></div>`;
}

const ANH_BIA: Record<number, string[]> = { 1: ['ngay-1'], 2: ['ngay-2'], 3: ['ga-trong', 'ga-van', 'ga-hoa'], 4: ['chuong-lon'] };

export function trangNgay(hocVien: HocVien, coQuyenQuanLy: boolean, n: NgayHoc): string {
  const { ngay } = n.tt;
  const noiDungHtml = `<main class="khung-chinh">
    <section class="bia-ngay">
      <div class="bia-anh">${ANH_BIA[ngay].map(a => `<img src="/hoc/hinh/nen/${a}.webp" alt="" />`).join('')}</div>
      <div><p>Ngày ${ngay} · ${n.xong}/${n.tong} mục đã xong</p><h1>${TEN_NGAY[ngay]}</h1><p>${MO_TA_NGAY[ngay]}</p></div>
      ${canLam(n)}
    </section>
    ${n.lan.map(l => veLan(l, hocVien.boPhan)).join('')}
    <section class="chan-ngay">
      <div><h2>Ôn nhanh Ngày ${ngay}</h2><p>5 câu lấy từ các bài trong ngày, làm lại bao nhiêu lần cũng được.</p></div>
      <a class="nut nut-chinh" href="/ngay/${ngay}/on-tap">Làm 5 câu${bieuTuong('mui-ten')}</a>
    </section>
  </main>`;
  return khungTrang({
    tieuDe: `Ngày ${ngay}: ${TEN_NGAY[ngay]}`, hocVien, coQuyenQuanLy, dangO: `ngay-${ngay}` as MucDieuHuong, noiDungHtml,
  });
}
