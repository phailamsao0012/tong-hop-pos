// Khung chung của mọi trang: cột điều hướng trái trên máy tính, thanh trên và thanh dưới trên điện thoại.
import { bieuTuong, type TenBieuTuong } from './bieu-tuong';
import { esc, type BoPhan, type HocVien } from './types';

export const TEN_NGAY: Record<number, string> = {
  1: 'Sản phẩm thú y',
  2: 'Bệnh lợn và gọi khách',
  3: 'Bệnh gà và bán hàng',
  4: 'Dùng Pancake',
  5: 'Kiểm tra cuối khoá',
};

export type MucDieuHuong = 'lo-trinh' | 'ngay-1' | 'ngay-2' | 'ngay-3' | 'ngay-4' | 'ngay-5' | 'tra-cuu' | 'quan-ly';

export function tenBoPhan(bp: BoPhan): string {
  return bp === 'sale' ? 'Sale' : 'CSKH';
}

export function jsonAnToan(data: unknown): string {
  return JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
}

export const LOGO = '<span class="hieu-o"><img src="/hoc/hinh/logo.svg" alt="" width="34" height="34" /></span>';
const HIEU = `<a class="hieu" href="/">${LOGO}<span><b>Đào tạo thú y</b><span>Megatech</span></span></a>`;

function nutDoiVai(boPhan: BoPhan): string {
  return `<div class="chon-vai" role="group" aria-label="Xem thử với vai">${(['sale', 'cskh'] as const)
    .map(bp => `<button type="button" data-doi-vai="${bp}" aria-pressed="${bp === boPhan}"${bp === boPhan ? ' class="vai-kich-hoat"' : ''}>${tenBoPhan(bp)}</button>`)
    .join('')}</div>`;
}

const JS_KHUNG = `<script>
(() => {
  const ra = async (nut, den) => {
    nut.disabled = true;
    try { await fetch('/api/dang-xuat', { method: 'POST' }); } catch {}
    location.href = den;
  };
  for (const nut of document.querySelectorAll('[data-dang-xuat]')) nut.addEventListener('click', () => ra(nut, '/dang-nhap'));
  for (const nut of document.querySelectorAll('[data-thoat-admin]')) nut.addEventListener('click', () => ra(nut, '/quan-tri'));
  const vai = [...document.querySelectorAll('[data-doi-vai]')];
  for (const nut of vai) nut.addEventListener('click', async () => {
    if (nut.classList.contains('vai-kich-hoat')) return;
    for (const x of vai) x.disabled = true;
    try {
      const r = await fetch('/api/quan-tri/vai', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ boPhan: nut.dataset.doiVai }),
      });
      if (r.ok) { location.href = location.pathname.startsWith('/tai-lieu/') ? '/' : location.pathname; return; }
    } catch {}
    for (const x of vai) x.disabled = false;
  });
})();
</script>`;

function khungHocVien(hv: HocVien, quanLy: boolean, dangO?: MucDieuHuong): { dau: string; cuoi: string } {
  const muc = (khoa: MucDieuHuong, href: string, ten: string, dau: string) =>
    `<a class="muc-ben${khoa === dangO ? ' dang-o' : ''}" href="${href}"${khoa === dangO ? ' aria-current="page"' : ''}>${dau}${ten}</a>`;
  const ngay = [1, 2, 3, 4, 5].map(n =>
    muc(`ngay-${n}` as MucDieuHuong, `/ngay/${n}`, TEN_NGAY[n], `<span class="so">${n}</span>`)).join('');
  const thoat = hv.laAdmin
    ? `<button type="button" class="nut-icon" data-thoat-admin="1" title="Thoát admin" aria-label="Thoát admin">${bieuTuong('ra')}</button>`
    : `<button type="button" class="nut-icon" data-dang-xuat="1" title="Đăng xuất" aria-label="Đăng xuất">${bieuTuong('ra')}</button>`;
  const ten = hv.laAdmin ? 'Quản trị viên' : hv.hoTen;
  const vai = hv.laAdmin ? `Xem vai ${tenBoPhan(hv.boPhan)}` : `${tenBoPhan(hv.boPhan)} · ${hv.maNv}`;
  const tab = (khoa: MucDieuHuong, href: string, chu: string, ic: TenBieuTuong) => {
    const o = khoa === dangO || (khoa === 'lo-trinh' && dangO?.startsWith('ngay-') && dangO !== 'ngay-5');
    return `<a href="${href}"${o ? ' class="dang-o" aria-current="page"' : ''}>${bieuTuong(ic)}${chu}</a>`;
  };
  return {
    dau: `<header class="dau-dt">${HIEU}<div class="phai">${hv.laAdmin ? nutDoiVai(hv.boPhan) : `<span class="nhan-phan rieng">${tenBoPhan(hv.boPhan)}</span>`}${thoat}</div></header>
  <aside class="ben">
    ${HIEU}
    <nav aria-label="Điều hướng chính">
      ${muc('lo-trinh', '/', 'Lộ trình của bạn', bieuTuong('nha'))}
      <p class="ben-nhom">Năm ngày học</p>
      ${ngay}
      <p class="ben-nhom">Dùng khi gọi khách</p>
      ${muc('tra-cuu', '/tra-cuu', 'Tra cứu nhanh', bieuTuong('tim'))}
      ${quanLy ? muc('quan-ly', '/quan-ly', 'Quản lý học viên', bieuTuong('quan-ly')) : ''}
    </nav>
    <div class="ben-duoi">
      ${hv.laAdmin ? `<div class="doi-vai"><span>Xem thử với vai</span>${nutDoiVai(hv.boPhan)}</div>` : ''}
      <div class="nguoi"><span class="nguoi-chu">${esc((ten.trim().split(' ').at(-1) ?? 'M').charAt(0).toUpperCase())}</span><div><b>${esc(ten)}</b><small>${esc(vai)}</small></div>${thoat}</div>
    </div>
  </aside>`,
    cuoi: `<nav class="tab-duoi" aria-label="Điều hướng">
    ${tab('lo-trinh', '/', 'Lộ trình', 'nha')}${tab('tra-cuu', '/tra-cuu', 'Tra cứu', 'tim')}${tab('ngay-5', '/ngay/5', 'Kiểm tra', 'thi')}${quanLy ? tab('quan-ly', '/quan-ly', 'Quản lý', 'quan-ly') : ''}
  </nav>`,
  };
}

export function khungTrang(tuyChon: {
  tieuDe: string;
  hocVien?: HocVien | null;
  coQuyenQuanLy?: boolean;
  dangO?: MucDieuHuong;
  noiDungHtml: string;
  scriptHtml?: string;
}): string {
  const hv = tuyChon.hocVien;
  const khung = hv ? khungHocVien(hv, Boolean(tuyChon.coQuyenQuanLy), tuyChon.dangO) : { dau: '', cuoi: '' };
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#0c3219" />
  <title>${esc(tuyChon.tieuDe)} · Đào tạo thú y Megatech</title>
  <link rel="icon" href="/hoc/hinh/logo.svg" type="image/svg+xml" />
  <link rel="preload" href="/hoc/khung/chu/be-vietnam-pro-400-latin.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/hoc/khung/nen.css" />
</head>
<body${hv ? ' class="co-ben"' : ''}>
  ${khung.dau}
  ${tuyChon.noiDungHtml}
  ${khung.cuoi}
  ${hv ? JS_KHUNG : ''}
  ${tuyChon.scriptHtml ?? ''}
</body>
</html>`;
}
