// Dựng sẵn HTML 12 màn ở máy chủ (không React, không CDN ngoài, JS trình duyệt nhỏ gọn viết tay).
import { CSS_DAO_TAO } from './css';
import { anhSanPham, duongDanAnhBai } from './anh-san-pham';
import { anhDaiDien, danhMuc } from './bai-du-lieu';
import type { baoCaoBai } from './bai-hoc';
import type { TienDoBai } from './bai-tien-do';
import type { CauSaiKetQua, CauThiTraVe, KetQuaBaiThi, TrangThaiNgay } from './hoc-thi';
import type {
  BangDuLieu,
  CauHoiLoi,
  MucBaiHoc,
  ThongTinBanTomTat,
} from './noi-dung';
import type { DongHocVienQuanLy, DongNhatKyQuanLy } from './quan-ly';
import {
  dinhDangGioVn,
  esc,
  type CauHinhDaoTao,
  type HocVien,
} from './types';

const TEN_5_NGAY: Record<number, { tieuDe: string; moTa: string }> = {
  1: {
    tieuDe: 'Sản phẩm Thú y',
    moTa: 'Kiến thức nền và 19 sản phẩm: công dụng, liều dùng, số ngày ngưng thuốc theo nhãn.',
  },
  2: {
    tieuDe: 'Kịch bản tư vấn & chăm sóc',
    moTa: 'Bệnh thường gặp trên lợn và kịch bản hội thoại của bộ phận bạn.',
  },
  3: {
    tieuDe: 'Chương trình bán hàng',
    moTa: 'Bệnh thường gặp trên gà và bảng combo, chính sách giá, quà tặng.',
  },
  4: {
    tieuDe: 'Sử dụng Pancake POS',
    moTa: 'Thao tác hội thoại, gắn thẻ, ghi chú cuộc gọi, lên đơn và bảo mật dữ liệu khách.',
  },
  5: {
    tieuDe: 'Bài kiểm tra cuối khoá',
    moTa: 'Làm đề trắc nghiệm tổng hợp chấm điểm tự động tại máy chủ.',
  },
};

function tenBoPhan(bp: 'sale' | 'cskh'): string {
  return bp === 'sale' ? 'Sale' : 'CSKH';
}

function jsonAnToanTrongScript(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026');
}

function khungTrang(tuyChon: {
  tieuDe: string;
  hocVien?: HocVien | null;
  coQuyenQuanLy?: boolean;
  laTrangQuanLy?: boolean;
  noiDungHtml: string;
  scriptHtml?: string;
}): string {
  const hv = tuyChon.hocVien;
  const laAdmin = Boolean(hv?.laAdmin);
  const thanhDau = hv
    ? `<header class="dau-trang">
        <div class="dau-trang-trong">
          <a class="thuong-hieu" href="/">
            <span class="logo-o">M</span>
            <span class="ten-web">Đào tạo Thú y<small>Megatech · Khoá 5 ngày</small></span>
          </a>
          <div class="cum-tai-khoan">
            <span class="nhan-nguoi-dung">${
              laAdmin
                ? `Quản trị viên (${tenBoPhan(hv.boPhan)})`
                : `${esc(hv.hoTen)} · ${esc(hv.maNv)} (${tenBoPhan(hv.boPhan)})`
            }</span>
            ${tuyChon.coQuyenQuanLy && !tuyChon.laTrangQuanLy ? '<a class="nut nut-phu nut-nho" href="/quan-ly">Quản lý</a>' : ''}
            ${
              laAdmin
                ? ''
                : '<button type="button" class="nut nut-phu nut-nho" id="nut-dang-xuat">Đăng xuất</button>'
            }
          </div>
        </div>
      </header>`
    : `<header class="dau-trang">
        <div class="dau-trang-trong">
          <span class="thuong-hieu">
            <span class="logo-o">M</span>
            <span class="ten-web">Đào tạo Thú y<small>Megatech · Khoá 5 ngày</small></span>
          </span>
        </div>
      </header>`;

  const thanhVaiAdmin =
    hv && laAdmin && !tuyChon.laTrangQuanLy
      ? `<div class="thanh-vai-admin" role="region" aria-label="Chế độ xem thử của quản trị viên">
          <div class="thanh-vai-trong">
            <div class="cum-vai">
              <span class="nhan-vai">Đang xem thử với vai:</span>
              <div class="nhom-nut-vai" role="group" aria-label="Chọn bộ phận xem thử">
                <button type="button" class="nut-chon-vai${hv.boPhan === 'sale' ? ' vai-kich-hoat' : ''}" data-doi-vai="sale" aria-pressed="${hv.boPhan === 'sale' ? 'true' : 'false'}">Sale</button>
                <button type="button" class="nut-chon-vai${hv.boPhan === 'cskh' ? ' vai-kich-hoat' : ''}" data-doi-vai="cskh" aria-pressed="${hv.boPhan === 'cskh' ? 'true' : 'false'}">CSKH</button>
              </div>
            </div>
            <button type="button" class="nut nut-phu nut-nho" data-thoat-admin="1">Thoát admin</button>
          </div>
        </div>`
      : '';

  const jsDangXuat = hv
    ? `<script>
      (function(){
        const b = document.getElementById('nut-dang-xuat');
        if (b) {
          b.addEventListener('click', async function(){
            b.disabled = true;
            try { await fetch('/api/dang-xuat', { method: 'POST' }); } catch (_e) {}
            window.location.href = '/dang-nhap';
          });
        }
        document.querySelectorAll('[data-thoat-admin]').forEach(function(nut){
          nut.addEventListener('click', async function(){
            nut.disabled = true;
            try { await fetch('/api/dang-xuat', { method: 'POST' }); } catch (_e) {}
            window.location.href = '/quan-tri';
          });
        });
        document.querySelectorAll('[data-doi-vai]').forEach(function(nut){
          nut.addEventListener('click', async function(){
            const bp = nut.getAttribute('data-doi-vai');
            if (!bp || nut.classList.contains('vai-kich-hoat')) return;
            document.querySelectorAll('[data-doi-vai]').forEach(function(x){ x.disabled = true; });
            try {
              const r = await fetch('/api/quan-tri/vai', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ boPhan: bp })
              });
              if (r.ok) {
                window.location.href = window.location.pathname;
                return;
              }
            } catch (_e) {}
            document.querySelectorAll('[data-doi-vai]').forEach(function(x){ x.disabled = false; });
          });
        });
      })();
    </script>`
    : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(tuyChon.tieuDe)} · Đào tạo Megatech</title>
  <style>${CSS_DAO_TAO}</style>
</head>
<body>
  ${thanhDau}
  ${thanhVaiAdmin}
  ${tuyChon.noiDungHtml}
  ${jsDangXuat}
  ${tuyChon.scriptHtml ?? ''}
</body>
</html>`;
}

function veBangDuLieu(bang: BangDuLieu): string {
  return `<div class="khung-bang">
    <table class="bang">
      <thead>
        <tr>${bang.tieuDeCot.map((c) => `<th>${esc(c || '—')}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${bang.hang
          .map(
            (r) =>
              `<tr>${r.map((cell) => `<td>${esc(cell).replaceAll('\n', '<br />')}</td>`).join('')}</tr>`,
          )
          .join('')}
      </tbody>
    </table>
  </div>`;
}

/** Màn 1 & 2: Đăng nhập (/dang-nhap). */
export function trangDangNhap(
  dsChucVu: string[],
  loiSan?: string | null,
  giaTriCu?: { hoTen?: string; maNv?: string; chucVu?: string },
): string {
  const tuyChonCv = dsChucVu
    .map(
      (cv) =>
        `<option value="${esc(cv)}"${giaTriCu?.chucVu === cv ? ' selected' : ''}>${esc(cv)}</option>`,
    )
    .join('');

  const noiDungHtml = `<main class="khung-hep">
    <section class="the">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
        <span class="logo-o" style="width:44px;height:44px;font-size:21px">M</span>
        <div>
          <h1 style="margin:0;font-size:21px">Đào tạo Nhân sự Thú y</h1>
          <p style="margin:2px 0 0;font-size:14px;color:var(--chu-phu)">Dành cho nhân viên Sale &amp; CSKH</p>
        </div>
      </div>
      <p style="margin:0 0 16px;font-size:15px;color:var(--chu-phu)">
        Nhập đúng <strong>Họ và tên</strong>, <strong>Mã nhân viên</strong> và <strong>Chức vụ</strong> theo hồ sơ nhân sự để vào lộ trình học 5 ngày.
      </p>
      <div id="hop-loi" class="thong-bao tb-loi" ${loiSan ? '' : 'hidden'}>${esc(loiSan ?? '')}</div>
      <form id="form-dang-nhap" method="post" action="/dang-nhap" novalidate>
        <div class="nhom-o">
          <label for="o-ho-ten">Họ và tên</label>
          <input class="o-nhap" id="o-ho-ten" name="hoTen" type="text" autocomplete="name" required placeholder="Ví dụ: Nguyễn Văn An" value="${esc(giaTriCu?.hoTen ?? '')}" />
        </div>
        <div class="nhom-o">
          <label for="o-ma-nv">Mã nhân viên</label>
          <input class="o-nhap" id="o-ma-nv" name="maNv" type="text" autocomplete="off" required placeholder="Ví dụ: TNV001" value="${esc(giaTriCu?.maNv ?? '')}" />
        </div>
        <div class="nhom-o">
          <label for="o-chuc-vu">Chức vụ</label>
          <select class="o-nhap" id="o-chuc-vu" name="chucVu" required>
            <option value="">— Chọn chức vụ —</option>
            ${tuyChonCv}
          </select>
        </div>
        <button type="submit" class="nut nut-chinh nut-day" id="nut-vao-hoc">Xác minh &amp; Vào học</button>
      </form>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--vien);text-align:center;font-size:13px">
        <a href="/quan-tri" style="color:var(--chu-phu)">Quản trị</a>
      </div>
    </section>
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const form = document.getElementById('form-dang-nhap');
      const hopLoi = document.getElementById('hop-loi');
      const nut = document.getElementById('nut-vao-hoc');
      if (!form || !hopLoi || !nut) return;
      function hienLoi(chu) {
        hopLoi.textContent = chu;
        hopLoi.hidden = false;
      }
      form.addEventListener('submit', async function(ev){
        ev.preventDefault();
        hopLoi.hidden = true;
        const hoTen = document.getElementById('o-ho-ten').value.trim();
        const maNv = document.getElementById('o-ma-nv').value.trim();
        const chucVu = document.getElementById('o-chuc-vu').value.trim();
        if (!hoTen || !maNv || !chucVu) {
          hienLoi('Vui lòng nhập đủ Họ và tên, Mã nhân viên và chọn Chức vụ.');
          return;
        }
        nut.disabled = true;
        const nhanGoc = nut.textContent;
        nut.textContent = 'Đang kiểm tra hồ sơ...';
        try {
          const r = await fetch('/api/dang-nhap', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ hoTen: hoTen, maNv: maNv, chucVu: chucVu })
          });
          const j = await r.json().catch(function(){ return {}; });
          if (r.ok && j.ok) {
            window.location.href = '/';
            return;
          }
          hienLoi(j.error || 'Chưa kiểm tra được hồ sơ, thử lại sau ít phút.');
        } catch (_e) {
          hienLoi('Lỗi kết nối mạng. Vui lòng bấm lại để thử lại.');
        } finally {
          nut.disabled = false;
          nut.textContent = nhanGoc;
        }
      });
    })();
  </script>`;

  return khungTrang({ tieuDe: 'Đăng nhập', noiDungHtml, scriptHtml });
}

/** V2.1: Trang đăng nhập chế độ Admin (/quan-tri). */
export function trangQuanTri(daBat: boolean, loiSan?: string | null): string {
  const tbLoi = !daBat ? 'Chưa bật chế độ admin.' : (loiSan ?? '');
  const noiDungHtml = `<main class="khung-hep">
    <section class="the">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
        <span class="logo-o" style="width:44px;height:44px;font-size:21px">M</span>
        <div>
          <h1 style="margin:0;font-size:21px">Đăng nhập Quản trị</h1>
          <p style="margin:2px 0 0;font-size:14px;color:var(--chu-phu)">Chế độ quản lý &amp; xem thử lộ trình đào tạo</p>
        </div>
      </div>
      <div id="hop-loi-qt" class="thong-bao tb-loi" ${tbLoi ? '' : 'hidden'}>${esc(tbLoi)}</div>
      <form id="form-quan-tri" method="post" action="/quan-tri" novalidate>
        <div class="nhom-o">
          <label for="o-mat-khau-admin">Mật khẩu admin</label>
          <input class="o-nhap" id="o-mat-khau-admin" name="matKhau" type="password" autocomplete="current-password" required placeholder="Nhập mật khẩu admin"${daBat ? '' : ' disabled'} />
        </div>
        <button type="submit" class="nut nut-chinh nut-day" id="nut-vao-qt"${daBat ? '' : ' disabled'}>Vào</button>
      </form>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--vien);text-align:center;font-size:13px">
        <a href="/dang-nhap" style="color:var(--chu-phu)">← Quay lại đăng nhập học viên</a>
      </div>
    </section>
  </main>`;

  const scriptHtml = daBat
    ? `<script>
      (function(){
        const form = document.getElementById('form-quan-tri');
        const hopLoi = document.getElementById('hop-loi-qt');
        const nut = document.getElementById('nut-vao-qt');
        const oMk = document.getElementById('o-mat-khau-admin');
        if (!form || !hopLoi || !nut || !oMk) return;
        function hienLoi(chu) {
          hopLoi.textContent = chu;
          hopLoi.hidden = false;
        }
        form.addEventListener('submit', async function(ev){
          ev.preventDefault();
          hopLoi.hidden = true;
          const matKhau = oMk.value;
          if (!matKhau) {
            hienLoi('Mật khẩu không đúng.');
            return;
          }
          nut.disabled = true;
          const nhanGoc = nut.textContent;
          nut.textContent = 'Đang xác thực...';
          try {
            const r = await fetch('/api/quan-tri/dang-nhap', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ matKhau: matKhau })
            });
            const j = await r.json().catch(function(){ return {}; });
            if (r.ok && j.ok) {
              window.location.href = '/';
              return;
            }
            hienLoi(j.error || 'Mật khẩu không đúng.');
          } catch (_e) {
            hienLoi('Lỗi kết nối mạng. Vui lòng thử lại.');
          } finally {
            nut.disabled = false;
            nut.textContent = nhanGoc;
          }
        });
      })();
    </script>`
    : '';

  return khungTrang({ tieuDe: 'Quản trị', noiDungHtml, scriptHtml });
}

/** Màn 3: Trang chủ học viên (/). */
export function trangChu(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  dsNgay: TrangThaiNgay[],
  thamKhao: BangDuLieu[],
  coNoiDung: boolean,
  baiTheoNgay: { tong: number; qua: number }[],
): string {
  const soNgayXong = dsNgay.filter((x) => x.xong).length;
  const theNgayHtml = dsNgay
    .map((n) => {
      const info = TEN_5_NGAY[n.ngay];
      const huyHieu = n.chuaCoNoiDung
        ? '<span class="huy-hieu hh-xam">Đang soạn</span>'
        : n.xong
        ? '<span class="huy-hieu hh-xong">Đã xong ✓</span>'
        : n.khoa
          ? '<span class="huy-hieu hh-xam">🔒 Khoá</span>'
          : `<span class="huy-hieu hh-xam">Đang học · ${n.phanTram}%</span>`;

      const thanh = n.chuaCoNoiDung
        ? '<div class="thong-bao tb-xam" style="margin:0;font-size:14px">Đang soạn nội dung, tạm thời không cần học.</div>'
        : n.ngay <= 4
          ? `<div>
              <div style="display:flex;justify-content:space-between;font-size:13px;color:var(--chu-phu);margin-bottom:5px">
                <span>${n.tongMuc > 0 ? `Đã xem ${n.soDaXem}/${n.tongMuc} mục` : 'Học bài rồi làm ôn nhanh'}</span>
                <span>${n.phanTram}%${n.diemOnTapCaoNhat !== null ? ` · Ôn nhanh: ${n.diemOnTapCaoNhat}/5` : ''}</span>
              </div>
              <div class="thanh-tien-do"><span style="width:${n.phanTram}%"></span></div>
            </div>`
          : `<div style="font-size:14px;color:var(--chu-phu)">${
              n.xong ? 'Đã vượt qua bài kiểm tra cuối khoá.' : 'Hoàn thành bài kiểm tra 30 câu để kết thúc khoá học.'
            }</div>`;

      const bai = baiTheoNgay[n.ngay - 1];
      const hanhDong = n.khoa
        ? `<div class="thong-bao tb-xam" style="margin:0;font-size:14px">🔒 Học xong Ngày ${n.ngay - 1} để mở</div>`
        : `<div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="nut ${n.xong ? 'nut-phu' : 'nut-chinh'}" style="flex:1" href="/ngay/${n.ngay}">
              ${n.ngay === 5 ? (n.xong ? 'Xem kết quả thi' : 'Vào phòng thi') : n.xong ? 'Xem lại bài học' : 'Vào học ngay'}
            </a>
            ${n.ngay <= 4 ? `<a class="nut nut-phu" href="/ngay/${n.ngay}/on-tap">Ôn nhanh</a>` : ''}
          </div>`;

      return `<article class="the the-ngay${n.khoa ? ' the-ngay-khoa' : ''}">
        <div>
          <div class="tieu-de-the-ngay">
            <div>
              <div class="so-ngay">Ngày ${n.ngay}</div>
              <h2 style="margin:4px 0 6px;font-size:18px">${esc(info.tieuDe)}</h2>
            </div>
            ${huyHieu}
          </div>
          <p style="margin:0;font-size:14px;color:var(--chu-phu)">${esc(info.moTa)}</p>
        </div>
        ${thanh}
        ${bai.tong > 0 ? `<p class="dem-bai-ngay">Bài học: đã qua ${bai.qua} trên ${bai.tong}</p>` : ''}
        ${n.chuaCoNoiDung ? '' : hanhDong}
      </article>`;
    })
    .join('');

  const thamKhaoHtml =
    thamKhao.length > 0
      ? `<section class="the" style="margin-top:20px">
          <h2 style="margin:0 0 6px;font-size:18px">Tài liệu tham khảo nhanh</h2>
          <p style="margin:0 0 12px;font-size:14px;color:var(--chu-phu)">Bảng lịch vaccine và chăm sóc định kỳ dùng khi trao đổi với khách chăn nuôi.</p>
          ${thamKhao
            .map(
              (b) => `<details style="margin-top:10px">
                <summary style="cursor:pointer;font-weight:600;padding:8px 0">${esc(b.tenBang)}</summary>
                <div style="margin-top:8px">${veBangDuLieu(b)}</div>
              </details>`,
            )
            .join('')}
        </section>`
      : '';

  const noiDungHtml = `<main class="khung-chinh">
    <section class="the">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h1 style="margin:0;font-size:22px">Xin chào, ${esc(hocVien.hoTen)}</h1>
          <p style="margin:4px 0 0;color:var(--chu-phu);font-size:15px">
            Bộ phận: <strong>${tenBoPhan(hocVien.boPhan)}</strong> · Chức vụ: <strong>${esc(hocVien.chucVu)}</strong> · Hoàn thành: <strong>${soNgayXong}/5 ngày</strong>
          </p>
        </div>
        <span class="huy-hieu ${soNgayXong === 5 ? 'hh-xong' : 'hh-xam'}">
          ${soNgayXong === 5 ? 'Đã hoàn thành khoá đào tạo ✓' : `Tiến độ ${soNgayXong}/5 ngày`}
        </span>
      </div>
      ${!coNoiDung ? '<div class="thong-bao tb-xam" style="margin:14px 0 0">Nội dung đang được cập nhật từ Google Sheet.</div>' : ''}
    </section>

    <section class="luoi-ngay">
      ${theNgayHtml}
    </section>
    ${thamKhaoHtml}
  </main>`;

  return khungTrang({
    tieuDe: 'Trang chủ lộ trình 5 ngày',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
  });
}

/** Màn 4 & 5: Ngày 1 — Danh sách & Chi tiết sản phẩm (/ngay/1). */
export function khungBaiHoc(ids: string[], tienDo: Map<string, TienDoBai>): string {
  const anh = anhDaiDien as Record<string, { tep: string; nguon?: string; giay_phep?: string }>;
  const cards = ids.map(ma => {
    const { ten, phut } = danhMuc.find(item => item.ma === ma)!;
    const td = tienDo.get(ma);
    const nhan = td?.qua_bai ? 'Đã qua' : td ? 'Đang học' : 'Chưa học';
    const art = anh[ma];
    return `<article class="the-bai-hoc" data-bai="${ma}" data-tim-bai="${esc(ma + ' ' + ten)}">
      <img src="${esc(duongDanAnhBai(ma))}" alt="" loading="lazy" decoding="async"
        ${art.nguon ? `title="${esc(art.nguon + ' · ' + art.giay_phep)}"` : ''} />
      <div class="than-the-bai">
        <p class="dem-bai-ngay">${ma} · ${phut} phút</p>
        <h3>${esc(ten)}</h3>
        <span class="huy-hieu ${td?.qua_bai ? 'hh-xong' : 'hh-xam'}">${nhan}</span>
        <a class="nut nut-phu" href="/hoc/bai.html?bai=${ma}">${td ? 'Học tiếp' : 'Học'}</a>
      </div>
    </article>`;
  }).join('');
  return `<section class="the khung-bai-hoc" aria-labelledby="tieu-de-bai-hoc">
    <div class="dau-khung-bai"><h2 id="tieu-de-bai-hoc">Bài học</h2>
      <label>Tìm bài học<input class="o-nhap" id="tim-bai-hoc" type="search" placeholder="Nhập tên hoặc mã bài" /></label>
    </div>
    <div class="luoi-bai-hoc">${cards}</div>
    <p role="status" id="khong-co-bai-hoc" hidden>Không tìm thấy bài học.</p>
    <script>
      (() => {
        const search = document.querySelector('#tim-bai-hoc');
        const cards = [...document.querySelectorAll('[data-tim-bai]')];
        const fold = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
        search.addEventListener('input', () => {
          const query = fold(search.value);
          for (const card of cards) card.hidden = !fold(card.dataset.timBai).includes(query);
          document.querySelector('#khong-co-bai-hoc').hidden = cards.some(card => !card.hidden);
        });
      })();
    </script>
  </section>`;
}

export function trangNgay1(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  mucSheet: (MucBaiHoc & { daXem: boolean })[],
  trangThai: TrangThaiNgay,
  moSanMucId?: string | null,
  khungBai = '',
): string {
  const muc = mucSheet.map((m) => ({ ...m, anh: anhSanPham(m.tieuDe, m.anh) }));
  const dsTheHtml =
    muc.length === 0
      ? '<div class="the"><p style="margin:0;color:var(--chu-phu)">Nội dung đang được cập nhật.</p></div>'
      : `<div class="luoi-san-pham" id="luoi-sp">
          ${muc
            .map((m) => {
              const anhHtml = m.anh
                ? `<div class="khung-anh-sp"><img src="${esc(m.anh)}" alt="${esc(m.tieuDe)}" loading="lazy" /></div>`
                : '';
              return `<button type="button" class="the the-sp" data-id="${esc(m.id)}" data-ten="${esc(m.tieuDe.toLowerCase())}">
                ${anhHtml}
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;width:100%">
                  <strong style="font-size:17px">${esc(m.tieuDe)}</strong>
                  <span class="huy-hieu ${m.daXem ? 'hh-xong' : 'hh-xam'}" data-nhan-xem="${esc(m.id)}">${m.daXem ? 'Đã xem ✓' : 'Chưa xem'}</span>
                </div>
                ${m.quyCach ? `<div style="font-size:14px;color:var(--chu-phu)">Quy cách: <strong>${esc(m.quyCach)}</strong></div>` : ''}
                <div style="font-size:14px;color:var(--xanh);font-weight:600">Bấm để xem chi tiết →</div>
              </button>`;
            })
            .join('')}
        </div>`;

  const noiDungHtml = `<main class="khung-chinh">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <span>Ngày 1: Sản phẩm Thú y</span></nav>
    <section class="the">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h1 style="margin:0;font-size:21px">Ngày 1: Sản phẩm Thú y (Chung)</h1>
          <p style="margin:4px 0 0;font-size:14px;color:var(--chu-phu)">Bấm vào từng sản phẩm để học liều dùng, công dụng và thời gian ngưng thuốc.</p>
        </div>
        <a class="nut nut-chinh" href="/ngay/1/on-tap">Làm 5 câu ôn nhanh Ngày 1</a>
      </div>
      <div style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;font-size:14px;color:var(--chu-phu);margin-bottom:5px">
          <span id="chu-tien-do">Tiến độ đã xem: ${trangThai.phanTram}%</span>
          <span>${trangThai.xong ? 'Đã hoàn thành Ngày 1 ✓' : 'Cần xem hết sản phẩm + ôn nhanh ≥ 3/5'}</span>
        </div>
        <div class="thanh-tien-do"><span id="thanh-pt" style="width:${trangThai.phanTram}%"></span></div>
      </div>
      <div style="margin-top:14px">
        <input class="o-nhap" id="o-tim-sp" type="search" placeholder="Tìm nhanh sản phẩm theo tên..." aria-label="Tìm sản phẩm theo tên" />
      </div>
      <div id="loi-xem" class="thong-bao tb-loi" style="margin-top:12px" hidden></div>
    </section>

    ${khungBai}
    ${dsTheHtml}
    <p id="khong-tim-thay" class="thong-bao tb-xam" style="margin-top:14px" hidden>Không tìm thấy sản phẩm nào khớp từ khoá.</p>

    <div class="lop-phu" id="hop-chi-tiet" hidden>
      <div class="hop-thoai" role="dialog" aria-modal="true" aria-labelledby="ct-ten">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
          <div>
            <div style="font-size:13px;font-weight:700;color:var(--xanh);text-transform:uppercase">Chi tiết sản phẩm</div>
            <h2 id="ct-ten" style="margin:4px 0 0;font-size:21px"></h2>
          </div>
          <button type="button" class="nut nut-phu nut-nho" id="dong-chi-tiet">Đóng</button>
        </div>
        <p id="ct-quy-cach" style="margin:8px 0 0;font-size:15px;color:var(--chu-phu)"></p>
        <div id="ct-khung-anh" style="margin-top:12px" hidden>
          <img id="ct-anh" src="" alt="" style="max-height:240px;border-radius:10px;border:1px solid var(--vien)" />
        </div>
        <div id="ct-noi-dung" style="margin-top:14px;display:flex;flex-direction:column;gap:8px"></div>
        <div id="ct-tai-nguyen" style="margin-top:14px" hidden>
          <a id="ct-link" class="nut nut-phu nut-nho" href="#" target="_blank" rel="noopener noreferrer">Mở tài liệu / ảnh gốc sản phẩm ↗</a>
        </div>
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--vien)">
          <span id="ct-trang-thai-luu" style="font-size:14px;color:var(--xanh);align-self:center">Đã đánh dấu đã xem ✓</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="nut nut-chinh" id="nut-sp-tiep">Sản phẩm tiếp →</button>
          </div>
        </div>
      </div>
    </div>
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const DS = ${jsonAnToanTrongScript(muc)};
      const MO_SAN = ${jsonAnToanTrongScript(moSanMucId ?? null)};
      let dangMoIdx = -1;
      const hop = document.getElementById('hop-chi-tiet');
      const ctTen = document.getElementById('ct-ten');
      const ctQuyCach = document.getElementById('ct-quy-cach');
      const ctKhungAnh = document.getElementById('ct-khung-anh');
      const ctAnh = document.getElementById('ct-anh');
      const ctNoiDung = document.getElementById('ct-noi-dung');
      const ctTaiNguyen = document.getElementById('ct-tai-nguyen');
      const ctLink = document.getElementById('ct-link');
      const ctLuu = document.getElementById('ct-trang-thai-luu');
      const nutTiep = document.getElementById('nut-sp-tiep');
      const loiXem = document.getElementById('loi-xem');

      async function goiXem(id) {
        ctLuu.textContent = 'Đang lưu tiến độ...';
        loiXem.hidden = true;
        try {
          const r = await fetch('/api/ngay/1/xem', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ muc: id })
          });
          const j = await r.json().catch(function(){ return {}; });
          if (!r.ok) throw new Error(j.error || 'Chưa lưu được tiến độ.');
          ctLuu.textContent = 'Đã đánh dấu đã xem ✓';
          const pt = typeof j.phanTram === 'number' ? j.phanTram : 0;
          document.getElementById('chu-tien-do').textContent = 'Tiến độ đã xem: ' + pt + '%';
          document.getElementById('thanh-pt').style.width = pt + '%';
          const nhan = document.querySelector('[data-nhan-xem="' + id + '"]');
          if (nhan) {
            nhan.className = 'huy-hieu hh-xong';
            nhan.textContent = 'Đã xem ✓';
          }
        } catch (e) {
          ctLuu.textContent = 'Chưa lưu được';
          loiXem.innerHTML = '';
          const span = document.createElement('span');
          span.textContent = (e && e.message ? e.message : 'Lỗi kết nối') + ' ';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'nut nut-phu nut-nho';
          btn.textContent = 'Thử lại';
          btn.onclick = function(){ goiXem(id); };
          loiXem.appendChild(span);
          loiXem.appendChild(btn);
          loiXem.hidden = false;
        }
      }

      function moChiTiet(idx) {
        if (idx < 0 || idx >= DS.length) return;
        dangMoIdx = idx;
        const sp = DS[idx];
        ctTen.textContent = sp.tieuDe;
        ctQuyCach.textContent = sp.quyCach ? ('Quy cách: ' + sp.quyCach) : '';
        if (sp.anh) {
          ctAnh.src = sp.anh;
          ctAnh.alt = sp.tieuDe;
          ctKhungAnh.hidden = false;
        } else {
          ctKhungAnh.hidden = true;
        }
        ctNoiDung.innerHTML = '';
        String(sp.noiDung || '').split(/\\r?\\n/).filter(Boolean).forEach(function(doan){
          const p = document.createElement('p');
          p.style.margin = '0';
          p.style.padding = '8px 10px';
          p.style.background = '#f7faf8';
          p.style.borderRadius = '8px';
          p.textContent = doan;
          ctNoiDung.appendChild(p);
        });
        if (sp.linkTaiNguyen) {
          ctLink.href = sp.linkTaiNguyen;
          ctTaiNguyen.hidden = false;
        } else {
          ctTaiNguyen.hidden = true;
        }
        nutTiep.textContent = idx + 1 < DS.length ? 'Sản phẩm tiếp →' : 'Sang 5 câu ôn nhanh →';
        hop.hidden = false;
        goiXem(sp.id);
      }

      document.querySelectorAll('.the-sp').forEach(function(el, idx){
        el.addEventListener('click', function(){ moChiTiet(idx); });
      });
      document.getElementById('dong-chi-tiet')?.addEventListener('click', function(){ hop.hidden = true; });
      hop?.addEventListener('click', function(ev){ if (ev.target === hop) hop.hidden = true; });
      nutTiep?.addEventListener('click', function(){
        if (dangMoIdx + 1 < DS.length) moChiTiet(dangMoIdx + 1);
        else window.location.href = '/ngay/1/on-tap';
      });

      const oTim = document.getElementById('o-tim-sp');
      const ktt = document.getElementById('khong-tim-thay');
      oTim?.addEventListener('input', function(){
        const tu = oTim.value.trim().toLowerCase();
        let hien = 0;
        document.querySelectorAll('.the-sp').forEach(function(el){
          const ten = el.getAttribute('data-ten') || '';
          const khop = !tu || ten.indexOf(tu) >= 0;
          el.style.display = khop ? '' : 'none';
          if (khop) hien++;
        });
        if (ktt) ktt.hidden = DS.length === 0 || hien > 0;
      });

      if (MO_SAN) {
        const idx = DS.findIndex(function(x){ return x.id === MO_SAN; });
        if (idx >= 0) moChiTiet(idx);
      }
    })();
  </script>`;

  return khungTrang({
    tieuDe: 'Ngày 1: Sản phẩm Thú y',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 6 & 7: Ngày 2 — Kịch bản của bộ phận mình (/ngay/2). */
export function trangNgay2(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  muc: (MucBaiHoc & { daXem: boolean })[],
  trangThai: TrangThaiNgay,
  khungBai = '',
): string {
  let nhomTruoc = '';
  const danhSachSidebarHtml = muc
    .map((m, idx) => {
      const tenNhom = m.nhom?.trim() || '';
      const nhanNhomHtml =
        tenNhom && tenNhom !== nhomTruoc
          ? `<div style="font-size:12px;font-weight:800;color:var(--xanh);text-transform:uppercase;letter-spacing:0.04em;margin:${idx === 0 ? '0' : '10px'} 0 2px;padding:0 4px">${esc(tenNhom)}</div>`
          : '';
      if (tenNhom) nhomTruoc = tenNhom;
      const nhanGon =
        tenNhom && m.tieuDe.startsWith(`${tenNhom} · `)
          ? m.tieuDe.slice(`${tenNhom} · `.length)
          : m.tieuDe;
      return `${nhanNhomHtml}<button type="button" class="nut-chon-buoc${idx === 0 ? ' dang-chon' : ''}" data-buoc-idx="${idx}">
        <span>${esc(nhanGon)}</span>
        <span class="huy-hieu ${m.daXem ? 'hh-xong' : 'hh-xam'}" data-nhan-buoc="${esc(m.id)}">${m.daXem ? '✓' : idx + 1}</span>
      </button>`;
    })
    .join('');

  const noiDungBuocHtml =
    muc.length === 0
      ? khungBai ? '' : '<section class="the" style="margin-top:14px"><p style="margin:0;color:var(--chu-phu)">Nội dung đang được cập nhật.</p></section>'
      : `<div class="bo-cuc-buoc">
          <aside class="the danh-sach-buoc" aria-label="Danh sách bước kịch bản">
            ${danhSachSidebarHtml}
          </aside>
          <section class="the" id="khung-noi-dung-buoc"></section>
        </div>`;

  const noiDungHtml = `<main class="khung-chinh">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <span>Ngày 2: Kịch bản (${tenBoPhan(hocVien.boPhan)})</span></nav>
    <section class="the">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h1 style="margin:0;font-size:21px">Ngày 2: Kịch bản ${tenBoPhan(hocVien.boPhan)}</h1>
          <p style="margin:4px 0 0;font-size:14px;color:var(--chu-phu)">Đọc lần lượt từng bước hội thoại và bấm "Bước tiếp" để hoàn thành.</p>
        </div>
        <a class="nut nut-chinh" href="/ngay/2/on-tap">Làm 5 câu ôn nhanh Ngày 2</a>
      </div>
      <div style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;font-size:14px;color:var(--chu-phu);margin-bottom:5px">
          <span id="chu-tien-do">Đã xem: ${trangThai.phanTram}%</span>
          <span>Bộ phận ${tenBoPhan(hocVien.boPhan)}</span>
        </div>
        <div class="thanh-tien-do"><span id="thanh-pt" style="width:${trangThai.phanTram}%"></span></div>
      </div>
      <div id="loi-luu" class="thong-bao tb-loi" style="margin-top:12px" hidden></div>
    </section>
    ${khungBai}
    ${noiDungBuocHtml}
  </main>`;

  const scriptHtml =
    muc.length === 0
      ? ''
      : `<script>
        (function(){
          const DS = ${jsonAnToanTrongScript(muc)};
          let idxHienTai = 0;
          const khung = document.getElementById('khung-noi-dung-buoc');
          const loiLuu = document.getElementById('loi-luu');

          function escHtml(s) {
            return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
          }

          async function luuXem(id) {
            loiLuu.hidden = true;
            try {
              const r = await fetch('/api/ngay/2/xem', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ muc: id })
              });
              const j = await r.json().catch(function(){ return {}; });
              if (!r.ok) throw new Error(j.error || 'Chưa lưu được tiến độ.');
              const pt = typeof j.phanTram === 'number' ? j.phanTram : 0;
              document.getElementById('chu-tien-do').textContent = 'Đã xem: ' + pt + '%';
              document.getElementById('thanh-pt').style.width = pt + '%';
              const nhan = document.querySelector('[data-nhan-buoc="' + id + '"]');
              if (nhan) { nhan.className = 'huy-hieu hh-xong'; nhan.textContent = '✓'; }
            } catch (e) {
              loiLuu.innerHTML = escHtml(e && e.message ? e.message : 'Lỗi kết nối.') + ' <button type="button" class="nut nut-phu nut-nho" id="thu-lai-b2">Thử lại</button>';
              loiLuu.hidden = false;
              document.getElementById('thu-lai-b2')?.addEventListener('click', function(){ luuXem(id); });
            }
          }

          function veBuoc(idx) {
            idxHienTai = idx;
            const b = DS[idx];
            document.querySelectorAll('.nut-chon-buoc').forEach(function(n, i){
              n.classList.toggle('dang-chon', i === idx);
            });
            let than = '';
            if (Array.isArray(b.dongKichBan) && b.dongKichBan.length > 0) {
              than = '<div class="khung-bang" style="margin-top:12px"><table class="bang"><thead><tr><th>Giai đoạn</th><th>Nội dung</th><th>Câu thoại mẫu</th></tr></thead><tbody>' +
                b.dongKichBan.map(function(d){
                  return '<tr><td><strong>' + escHtml(d.giaiDoan) + '</strong></td><td>' + escHtml(d.noiDung) + '</td><td>' + escHtml(d.thoai).replace(/\\n/g,'<br />') + '</td></tr>';
                }).join('') + '</tbody></table></div>';
            } else {
              const dong = String(b.noiDung || '').split(/\\r?\\n/).filter(Boolean).filter(function(d, i){
                return !(i === 0 && b.nhom && d.trim() === String(b.nhom).trim());
              });
              than = '<div style="margin-top:12px;display:flex;flex-direction:column;gap:10px">' +
                dong.map(function(d){
                  return '<div style="padding:12px 14px;background:#f7faf8;border-radius:10px;border-left:3px solid var(--xanh)">' + escHtml(d) + '</div>';
                }).join('') + '</div>';
            }
            const nhanTiep = idx + 1 < DS.length ? 'Bước tiếp →' : 'Hoàn thành &amp; Ôn nhanh Ngày 2 →';
            const tieuDeHien =
              b.nhom && String(b.tieuDe || '').indexOf(b.nhom + ' · ') === 0
                ? String(b.tieuDe).slice((b.nhom + ' · ').length)
                : b.tieuDe;
            khung.innerHTML =
              '<div style="font-size:13px;font-weight:700;color:var(--xanh);text-transform:uppercase">' + escHtml(b.nhom || ('Bước ' + (idx + 1) + '/' + DS.length)) + '</div>' +
              '<h2 style="margin:4px 0 0;font-size:20px">' + escHtml(tieuDeHien) + '</h2>' +
              than +
              '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--vien)">' +
                '<button type="button" class="nut nut-phu" id="nut-buoc-truoc"' + (idx === 0 ? ' disabled' : '') + '>← Bước trước</button>' +
                '<button type="button" class="nut nut-chinh" id="nut-buoc-tiep">' + nhanTiep + '</button>' +
              '</div>';
            document.getElementById('nut-buoc-truoc')?.addEventListener('click', function(){ if (idxHienTai > 0) veBuoc(idxHienTai - 1); });
            document.getElementById('nut-buoc-tiep')?.addEventListener('click', function(){
              if (idxHienTai + 1 < DS.length) veBuoc(idxHienTai + 1);
              else window.location.href = '/ngay/2/on-tap';
            });
            luuXem(b.id);
          }

          document.querySelectorAll('.nut-chon-buoc').forEach(function(n){
            n.addEventListener('click', function(){
              veBuoc(Number(n.getAttribute('data-buoc-idx') || 0));
            });
          });
          veBuoc(0);
        })();
      </script>`;

  return khungTrang({
    tieuDe: `Ngày 2: Kịch bản ${tenBoPhan(hocVien.boPhan)}`,
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 5: Ngày 3 — Chương trình bán hàng (/ngay/3). */
export function trangNgay3(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  muc: (MucBaiHoc & { daXem: boolean })[],
  trangThai: TrangThaiNgay,
  khungBai = '',
): string {
  const thanHtml =
    muc.length === 0
      ? khungBai ? '' : `<section class="the" style="margin-top:14px">
          <h2 style="margin:0 0 6px;font-size:18px">Đang soạn</h2>
          <p style="margin:0;color:var(--chu-phu)">Nội dung chương trình bán hàng cho bộ phận ${tenBoPhan(hocVien.boPhan)} đang được cập nhật.</p>
        </section>`
      : muc
          .map(
            (m) => `<section class="the" style="margin-top:14px" data-bang-id="${esc(m.id)}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
                <h2 style="margin:0;font-size:19px">${esc(m.tieuDe)}</h2>
                <span class="huy-hieu ${m.daXem ? 'hh-xong' : 'hh-xam'}" data-nhan-ct="${esc(m.id)}">${m.daXem ? 'Đã xem ✓' : 'Đang xem'}</span>
              </div>
              ${m.bang ? veBangDuLieu(m.bang) : `<p style="margin:0">${esc(m.noiDung)}</p>`}
            </section>`,
          )
          .join('');

  const noiDungHtml = `<main class="khung-chinh">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <span>Ngày 3: Chương trình bán hàng (${tenBoPhan(hocVien.boPhan)})</span></nav>
    <section class="the">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h1 style="margin:0;font-size:21px">Ngày 3: Chương trình bán hàng (${tenBoPhan(hocVien.boPhan)})</h1>
          <p style="margin:4px 0 0;font-size:14px;color:var(--chu-phu)">Xem kỹ các gói combo và quà tặng; trên điện thoại có thể vuốt ngang trong khung bảng.</p>
        </div>
        <a class="nut nut-chinh" href="/ngay/3/on-tap">Làm 5 câu ôn nhanh Ngày 3</a>
      </div>
      <div style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;font-size:14px;color:var(--chu-phu);margin-bottom:5px">
          <span id="chu-tien-do">Đã xem: ${trangThai.phanTram}%</span>
          <span>Bộ phận ${tenBoPhan(hocVien.boPhan)}</span>
        </div>
        <div class="thanh-tien-do"><span id="thanh-pt" style="width:${trangThai.phanTram}%"></span></div>
      </div>
      <div id="loi-ct" class="thong-bao tb-loi" style="margin-top:12px" hidden></div>
    </section>
    ${khungBai}
    ${thanHtml}
  </main>`;

  const scriptHtml =
    muc.length === 0
      ? ''
      : `<script>
        (function(){
          const IDS = ${jsonAnToanTrongScript(muc.map((m) => m.id))};
          const loi = document.getElementById('loi-ct');
          async function danhDauHet() {
            loi.hidden = true;
            try {
              for (const id of IDS) {
                const r = await fetch('/api/ngay/3/xem', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ muc: id })
                });
                const j = await r.json().catch(function(){ return {}; });
                if (!r.ok) throw new Error(j.error || 'Chưa lưu được tiến độ.');
                const pt = typeof j.phanTram === 'number' ? j.phanTram : 0;
                document.getElementById('chu-tien-do').textContent = 'Đã xem: ' + pt + '%';
                document.getElementById('thanh-pt').style.width = pt + '%';
                const n = document.querySelector('[data-nhan-ct="' + id + '"]');
                if (n) { n.className = 'huy-hieu hh-xong'; n.textContent = 'Đã xem ✓'; }
              }
            } catch (e) {
              loi.innerHTML = '';
              const s = document.createElement('span');
              s.textContent = (e && e.message ? e.message : 'Lỗi kết nối') + ' ';
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'nut nut-phu nut-nho';
              b.textContent = 'Thử lại';
              b.onclick = danhDauHet;
              loi.appendChild(s);
              loi.appendChild(b);
              loi.hidden = false;
            }
          }
          danhDauHet();
        })();
      </script>`;

  return khungTrang({
    tieuDe: `Ngày 3: Chương trình bán hàng`,
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 8: Ngày 4 — Hướng dẫn dùng Pancake (/ngay/4). */
export function trangNgay4(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  muc: (MucBaiHoc & { daXem: boolean })[],
  trangThai: TrangThaiNgay,
  khungBai = '',
): string {
  const thanHtml =
    muc.length === 0
      ? khungBai ? '' : '<section class="the" style="margin-top:14px"><p style="margin:0;color:var(--chu-phu)">Nội dung đang được cập nhật.</p></section>'
      : `<div class="bo-cuc-buoc">
          <aside class="the danh-sach-buoc" aria-label="Danh sách bài Pancake">
            ${muc
              .map(
                (m, idx) => `<button type="button" class="nut-chon-buoc${idx === 0 ? ' dang-chon' : ''}" data-bai-idx="${idx}">
                  <span>${esc(m.tieuDe)}</span>
                  <span class="huy-hieu ${m.daXem ? 'hh-xong' : 'hh-xam'}" data-nhan-pk="${esc(m.id)}">${m.daXem ? '✓' : idx + 1}</span>
                </button>`,
              )
              .join('')}
          </aside>
          <section class="the" id="khung-bai-pk"></section>
        </div>
        <div class="lop-phu" id="hop-phong-anh" hidden>
          <div class="hop-thoai" style="max-width:900px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <strong>Ảnh minh hoạ thao tác Pancake</strong>
              <button type="button" class="nut nut-phu nut-nho" id="dong-phong-anh">Đóng</button>
            </div>
            <img id="anh-phong-to" src="" alt="Ảnh phóng to" style="width:100%;border-radius:10px;border:1px solid var(--vien)" />
          </div>
        </div>`;

  const noiDungHtml = `<main class="khung-chinh">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <span>Ngày 4: Dùng Pancake (${tenBoPhan(hocVien.boPhan)})</span></nav>
    <section class="the">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h1 style="margin:0;font-size:21px">Ngày 4: Hướng dẫn dùng Pancake</h1>
          <p style="margin:4px 0 0;font-size:14px;color:var(--chu-phu)">Phần chung và nghiệp vụ riêng cho ${tenBoPhan(hocVien.boPhan)}. ${muc.length ? 'Bấm vào ảnh chụp màn hình để phóng to.' : 'Học các bài dưới đây rồi làm 5 câu ôn nhanh.'}</p>
        </div>
        <a class="nut nut-chinh" href="/ngay/4/on-tap">Làm 5 câu ôn nhanh Ngày 4</a>
      </div>
      ${muc.length ? `<div style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;font-size:14px;color:var(--chu-phu);margin-bottom:5px">
          <span id="chu-tien-do">Đã xem: ${trangThai.phanTram}%</span>
          <span>Chung + ${tenBoPhan(hocVien.boPhan)}</span>
        </div>
        <div class="thanh-tien-do"><span id="thanh-pt" style="width:${trangThai.phanTram}%"></span></div>
      </div>` : ''}
      <div id="loi-pk" class="thong-bao tb-loi" style="margin-top:12px" hidden></div>
    </section>
    ${khungBai}
    ${thanHtml}
  </main>`;

  const scriptHtml =
    muc.length === 0
      ? ''
      : `<script>
        (function(){
          const DS = ${jsonAnToanTrongScript(muc)};
          let idxHienTai = 0;
          const khung = document.getElementById('khung-bai-pk');
          const hopAnh = document.getElementById('hop-phong-anh');
          const anhPhong = document.getElementById('anh-phong-to');
          const loiPk = document.getElementById('loi-pk');

          function escHtml(s) {
            return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
          }

          async function luuXem(id) {
            loiPk.hidden = true;
            try {
              const r = await fetch('/api/ngay/4/xem', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ muc: id })
              });
              const j = await r.json().catch(function(){ return {}; });
              if (!r.ok) throw new Error(j.error || 'Chưa lưu được tiến độ.');
              const pt = typeof j.phanTram === 'number' ? j.phanTram : 0;
              document.getElementById('chu-tien-do').textContent = 'Đã xem: ' + pt + '%';
              document.getElementById('thanh-pt').style.width = pt + '%';
              const n = document.querySelector('[data-nhan-pk="' + id + '"]');
              if (n) { n.className = 'huy-hieu hh-xong'; n.textContent = '✓'; }
            } catch (e) {
              loiPk.innerHTML = escHtml(e && e.message ? e.message : 'Lỗi kết nối') + ' <button type="button" class="nut nut-phu nut-nho" id="thu-lai-pk">Thử lại</button>';
              loiPk.hidden = false;
              document.getElementById('thu-lai-pk')?.addEventListener('click', function(){ luuXem(id); });
            }
          }

          function veBai(idx) {
            idxHienTai = idx;
            const bai = DS[idx];
            document.querySelectorAll('[data-bai-idx]').forEach(function(el, i){
              el.classList.toggle('dang-chon', i === idx);
            });
            const dsBuoc = Array.isArray(bai.buoc) ? bai.buoc : [];
            const htmlBuoc = dsBuoc.map(function(b){
              const videoBtn = b.video
                ? '<div style="margin-top:8px"><a class="nut nut-phu nut-nho" href="' + escHtml(b.video) + '" target="_blank" rel="noopener noreferrer">Xem video hướng dẫn ↗</a></div>'
                : '';
              const anhBox = b.anh
                ? '<div class="anh-buoc-pk" data-zoom-src="' + escHtml(b.anh) + '">' +
                    '<img src="' + escHtml(b.anh) + '" alt="Bước ' + escHtml(b.soBuoc) + '" />' +
                    '<div style="padding:6px 10px;font-size:13px;color:var(--chu-phu)">🔍 Bấm ảnh để phóng to</div>' +
                  '</div>'
                : '';
              const luuYBox = b.luuY
                ? '<div class="luu-y-pk"><strong>Lưu ý lỗi hay gặp:</strong> ' + escHtml(b.luuY) + '</div>'
                : '';
              return '<div class="buoc-pk">' +
                '<div class="dau-buoc-pk"><span class="so-buoc-pk">' + escHtml(b.soBuoc) + '</span><strong>Bước ' + escHtml(b.soBuoc) + '</strong></div>' +
                '<div style="font-size:16px">' + escHtml(b.lamGi) + '</div>' +
                anhBox + videoBtn + luuYBox +
              '</div>';
            }).join('');

            const nhanTiep = idx + 1 < DS.length ? 'Bài tiếp →' : 'Hoàn thành &amp; Ôn nhanh Ngày 4 →';
            khung.innerHTML =
              '<div style="font-size:13px;font-weight:700;color:var(--xanh);text-transform:uppercase">' + escHtml(bai.nhom || 'Hướng dẫn Pancake') + '</div>' +
              '<h2 style="margin:4px 0 12px;font-size:20px">' + escHtml(bai.tieuDe) + '</h2>' +
              htmlBuoc +
              '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--vien)">' +
                '<button type="button" class="nut nut-phu" id="pk-truoc"' + (idx === 0 ? ' disabled' : '') + '>← Bài trước</button>' +
                '<button type="button" class="nut nut-chinh" id="pk-tiep">' + nhanTiep + '</button>' +
              '</div>';

            khung.querySelectorAll('[data-zoom-src]').forEach(function(el){
              el.addEventListener('click', function(){
                anhPhong.src = el.getAttribute('data-zoom-src') || '';
                hopAnh.hidden = false;
              });
            });
            document.getElementById('pk-truoc')?.addEventListener('click', function(){ if (idxHienTai > 0) veBai(idxHienTai - 1); });
            document.getElementById('pk-tiep')?.addEventListener('click', function(){
              if (idxHienTai + 1 < DS.length) veBai(idxHienTai + 1);
              else window.location.href = '/ngay/4/on-tap';
            });
            luuXem(bai.id);
          }

          document.querySelectorAll('[data-bai-idx]').forEach(function(el){
            el.addEventListener('click', function(){ veBai(Number(el.getAttribute('data-bai-idx') || 0)); });
          });
          document.getElementById('dong-phong-anh')?.addEventListener('click', function(){ hopAnh.hidden = true; });
          hopAnh?.addEventListener('click', function(ev){ if (ev.target === hopAnh) hopAnh.hidden = true; });
          veBai(0);
        })();
      </script>`;

  return khungTrang({
    tieuDe: 'Ngày 4: Hướng dẫn dùng Pancake',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 9: Ôn nhanh 5 câu cuối mỗi ngày (/ngay/:n/on-tap). */
export function trangOnTapNgay(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  ngay: number,
  trangThai: TrangThaiNgay,
): string {
  const tenNgay = TEN_5_NGAY[ngay]?.tieuDe ?? `Ngày ${ngay}`;
  const noiDungHtml = `<main class="khung-chinh" style="max-width:780px">
    <nav class="duong-dan-muc">
      <a href="/">Trang chủ</a> <span>/</span> <a href="/ngay/${ngay}">Ngày ${ngay}: ${esc(tenNgay)}</a> <span>/</span> <span>Ôn nhanh 5 câu</span>
    </nav>
    <section class="the">
      <h1 style="margin:0;font-size:21px">Ôn nhanh Ngày ${ngay}: ${esc(tenNgay)}</h1>
      <p style="margin:6px 0 0;font-size:15px;color:var(--chu-phu)">
        Trả lời đúng từ <strong>3/5 câu</strong> trở lên${
          trangThai.tongMuc > 0 ? ` và xem hết các mục bài học (${trangThai.soDaXem}/${trangThai.tongMuc} mục)` : ''
        } để hoàn thành Ngày ${ngay}. Bạn được ôn lại không giới hạn.
      </p>
      <div id="on-ket-qua" style="margin-top:14px" hidden></div>
      <div id="on-trang-thai" class="thong-bao tb-xam" style="margin-top:14px">Đang tải 5 câu hỏi ôn nhanh...</div>
      <div id="on-ds-cau" style="margin-top:14px;display:flex;flex-direction:column;gap:14px"></div>
      <div id="on-chan" style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap" hidden>
        <button type="button" class="nut nut-chinh" id="nut-nop-on">Nộp 5 câu ôn nhanh</button>
        <button type="button" class="nut nut-phu" id="nut-lam-de-moi" hidden>Ôn lại đề khác</button>
        <a class="nut nut-phu" href="/ngay/${ngay}">Quay lại bài học Ngày ${ngay}</a>
      </div>
    </section>
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const NGAY = ${ngay};
      let deHienTai = null;
      const chonMap = {};
      const oTt = document.getElementById('on-trang-thai');
      const oDs = document.getElementById('on-ds-cau');
      const oChan = document.getElementById('on-chan');
      const oKq = document.getElementById('on-ket-qua');
      const nutNop = document.getElementById('nut-nop-on');
      const nutMoi = document.getElementById('nut-lam-de-moi');

      function escHtml(s) {
        return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      }

      async function taiDe() {
        oKq.hidden = true;
        oDs.innerHTML = '';
        oChan.hidden = true;
        nutNop.hidden = false;
        nutNop.disabled = false;
        nutMoi.hidden = true;
        oTt.className = 'thong-bao tb-xam';
        oTt.textContent = 'Đang tải 5 câu hỏi ôn nhanh...';
        oTt.hidden = false;
        for (const k of Object.keys(chonMap)) delete chonMap[k];

        try {
          const r = await fetch('/api/ngay/' + NGAY + '/on-tap', { method: 'POST' });
          const j = await r.json().catch(function(){ return {}; });
          if (!r.ok) throw new Error(j.error || 'Chưa tải được câu hỏi.');
          deHienTai = j;
          oTt.hidden = true;
          const kyHieu = ['A', 'B', 'C', 'D'];
          oDs.innerHTML = (j.cau || []).map(function(c){
            return '<div class="the" style="margin:0">' +
              '<div style="font-size:13px;font-weight:700;color:var(--xanh)">Câu ' + c.thuTu + '/' + j.cau.length + '</div>' +
              '<div style="font-weight:600;margin-top:4px;white-space:pre-line">' + escHtml(c.cauHoi) + '</div>' +
              '<div class="ds-dap-an">' +
                c.dapAn.map(function(da, idx){
                  return '<button type="button" class="lua-chon" data-cau="' + c.thuTu + '" data-idx="' + idx + '">' +
                    '<span class="ky-hieu-da">' + (kyHieu[idx] || (idx + 1)) + '</span>' +
                    '<span>' + escHtml(da) + '</span>' +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>';
          }).join('');

          oDs.querySelectorAll('.lua-chon').forEach(function(btn){
            btn.addEventListener('click', function(){
              const thuTu = Number(btn.getAttribute('data-cau'));
              const idx = Number(btn.getAttribute('data-idx'));
              chonMap[thuTu] = idx;
              oDs.querySelectorAll('[data-cau="' + thuTu + '"]').forEach(function(b){
                b.classList.toggle('da-chon', Number(b.getAttribute('data-idx')) === idx);
              });
            });
          });
          oChan.hidden = false;
        } catch (e) {
          oTt.className = 'thong-bao tb-loi';
          oTt.innerHTML = escHtml(e && e.message ? e.message : 'Lỗi kết nối.') + ' <button type="button" class="nut nut-phu nut-nho" id="thu-lai-on">Thử lại</button>';
          document.getElementById('thu-lai-on')?.addEventListener('click', taiDe);
        }
      }

      nutNop.addEventListener('click', async function(){
        if (!deHienTai) return;
        const traLoi = (deHienTai.cau || []).map(function(c){
          return { thuTu: c.thuTu, chon: typeof chonMap[c.thuTu] === 'number' ? chonMap[c.thuTu] : -1 };
        });
        nutNop.disabled = true;
        nutNop.textContent = 'Đang chấm điểm...';
        try {
          const r = await fetch('/api/on-tap/' + deHienTai.id + '/nop', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ traLoi: traLoi })
          });
          const j = await r.json().catch(function(){ return {}; });
          if (!r.ok) throw new Error(j.error || 'Chưa nộp được bài ôn nhanh.');
          const datOn = j.dung >= Math.min(3, j.tong || 5);
          oKq.className = 'thong-bao ' + (j.xongNgay ? 'tb-xong' : datOn ? 'tb-xam' : 'tb-loi');
          let tiep = '';
          if (j.xongNgay) {
            tiep = ' Đã hoàn thành Ngày ' + NGAY + '! <a class="nut nut-chinh nut-nho" style="margin-left:8px" href="/ngay/' + j.ngayTiep + '">Sang Ngày ' + j.ngayTiep + ' →</a>';
          } else if (datOn) {
            tiep = ' Bạn đã đạt điểm ôn nhanh, hãy xem nốt các mục bài học còn thiếu của Ngày ' + NGAY + ' để mở ngày tiếp theo.';
          } else {
            tiep = ' Chưa đạt mốc 3/5 câu. Hãy bấm "Ôn lại đề khác" để thử lại.';
          }
          oKq.innerHTML = '<strong>Kết quả: Đúng ' + j.dung + '/' + j.tong + ' câu.</strong>' + tiep;
          oKq.hidden = false;
          nutNop.hidden = true;
          nutMoi.hidden = false;
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (e) {
          oKq.className = 'thong-bao tb-loi';
          oKq.textContent = e && e.message ? e.message : 'Lỗi kết nối khi nộp bài.';
          oKq.hidden = false;
        } finally {
          nutNop.disabled = false;
          nutNop.textContent = 'Nộp 5 câu ôn nhanh';
        }
      });

      nutMoi.addEventListener('click', taiDe);
      taiDe();
    })();
  </script>`;

  return khungTrang({
    tieuDe: `Ôn nhanh Ngày ${ngay}`,
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 7 (mục 5.5): Ngày 5 — Giải thích luật thi & Bắt đầu thi (/ngay/5). */
export function trangNgay5(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  cauHinh: CauHinhDaoTao,
  thongTin: {
    dangLamId: string | null;
    daDat: boolean;
    soLanDaThi: number;
    soLanConLai: number;
    thiLaiLuc: string | null;
    lichSu: { id: string; nopLuc: string; soDung: number; tong: number; dat: boolean }[];
  },
): string {
  const laAdmin = Boolean(hocVien.laAdmin);
  const coTheThi = laAdmin
    ? true
    : Boolean(
        thongTin.dangLamId || (!thongTin.daDat && thongTin.soLanConLai > 0 && !thongTin.thiLaiLuc),
      );

  const thongBaoTrangThai = laAdmin
    ? `<div class="thong-bao tb-xong">Chế độ Admin: Bạn được thi thử không giới hạn số lần và không phải chờ ${cauHinh.choThiLaiGio} giờ (vai đang thử: <strong>${tenBoPhan(hocVien.boPhan)}</strong>).</div>`
    : thongTin.daDat
      ? '<div class="thong-bao tb-xong">Bạn đã <strong>ĐẠT</strong> bài kiểm tra cuối khoá. Không cần thi lại.</div>'
      : thongTin.thiLaiLuc
        ? `<div class="thong-bao tb-xam">Bạn vừa hoàn thành lượt thi trước. Giờ được phép thi lại: <strong>${esc(dinhDangGioVn(thongTin.thiLaiLuc))}</strong>.</div>`
        : thongTin.soLanConLai <= 0
          ? `<div class="thong-bao tb-loi">Bạn đã dùng hết ${cauHinh.soLanThi} lần thi tối đa. Vui lòng liên hệ quản lý để được hướng dẫn.</div>`
          : '';

  const lichSuHtml =
    thongTin.lichSu.length === 0
      ? ''
      : `<section class="the" style="margin-top:16px">
          <h2 style="margin:0 0 10px;font-size:18px">Lịch sử các lần thi của bạn</h2>
          <div class="khung-bang">
            <table class="bang">
              <thead><tr><th>Lần</th><th>Thời điểm nộp</th><th>Số câu</th><th>Kết quả</th><th>Chi tiết</th></tr></thead>
              <tbody>
                ${thongTin.lichSu
                  .map(
                    (l, idx) => `<tr>
                      <td>Lần ${thongTin.lichSu.length - idx}</td>
                      <td>${esc(dinhDangGioVn(l.nopLuc))}</td>
                      <td><strong>${l.soDung}/${l.tong}</strong> (${Math.round((l.soDung * 100) / (l.tong || 1))}%)</td>
                      <td><span class="huy-hieu ${l.dat ? 'hh-xong' : 'hh-loi'}">${l.dat ? 'Đạt ✓' : 'Chưa đạt'}</span></td>
                      <td><a href="/thi/${esc(l.id)}/ket-qua">Xem câu sai &amp; giải thích</a></td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>`;

  const noiDungHtml = `<main class="khung-chinh" style="max-width:760px">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <span>Ngày 5: Bài kiểm tra cuối khoá</span></nav>
    <section class="the">
      <div style="font-size:13px;font-weight:700;color:var(--xanh);text-transform:uppercase">Ngày 5 · Bộ phận ${tenBoPhan(hocVien.boPhan)}</div>
      <h1 style="margin:4px 0 10px;font-size:22px">Quy định bài kiểm tra cuối khoá</h1>
      ${thongBaoTrangThai}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin:14px 0">
        <div style="padding:12px;background:#f7faf8;border-radius:10px;border:1px solid var(--vien)">
          <div style="font-size:13px;color:var(--chu-phu)">Số lượng câu hỏi</div>
          <strong style="font-size:19px">${cauHinh.soCauThi} câu trắc nghiệm</strong>
        </div>
        <div style="padding:12px;background:#f7faf8;border-radius:10px;border:1px solid var(--vien)">
          <div style="font-size:13px;color:var(--chu-phu)">Thời gian làm bài</div>
          <strong style="font-size:19px">${cauHinh.phutThi} phút</strong>
        </div>
        <div style="padding:12px;background:#f7faf8;border-radius:10px;border:1px solid var(--vien)">
          <div style="font-size:13px;color:var(--chu-phu)">Mốc điểm đạt</div>
          <strong style="font-size:19px">${cauHinh.diemDat}% (${Math.ceil((cauHinh.soCauThi * cauHinh.diemDat) / 100)}/${cauHinh.soCauThi} câu)</strong>
        </div>
        <div style="padding:12px;background:#f7faf8;border-radius:10px;border:1px solid var(--vien)">
          <div style="font-size:13px;color:var(--chu-phu)">Lượt thi còn lại</div>
          <strong style="font-size:19px">${laAdmin ? 'Không giới hạn' : `${thongTin.soLanConLai}/${cauHinh.soLanThi} lần`}</strong>
        </div>
      </div>
      <ul style="margin:0 0 16px;padding-left:20px;color:var(--chu-phu);font-size:15px">
        <li>Đề gồm các chủ đề: Sản phẩm, Kịch bản ${tenBoPhan(hocVien.boPhan)}, Chương trình bán hàng và Pancake.</li>
        <li>Mỗi đáp án chọn được lưu ngay lên máy chủ; mở lại trang sẽ tiếp tục bài đang làm.</li>
        <li>Nếu chưa đạt, cần chờ tối thiểu <strong>${cauHinh.choThiLaiGio} giờ</strong> trước lần thi kế tiếp.</li>
      </ul>
      <div id="loi-bat-dau" class="thong-bao tb-loi" hidden></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        ${
          thongTin.dangLamId
            ? `<a class="nut nut-chinh" href="/thi/${esc(thongTin.dangLamId)}">Tiếp tục bài đang làm →</a>`
            : `<button type="button" class="nut nut-chinh" id="nut-bat-dau-thi"${coTheThi ? '' : ' disabled'}>Bắt đầu thi</button>`
        }
        <a class="nut nut-phu" href="/">Về trang chủ</a>
      </div>
    </section>
    ${lichSuHtml}
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const nut = document.getElementById('nut-bat-dau-thi');
      const loi = document.getElementById('loi-bat-dau');
      if (!nut) return;
      nut.addEventListener('click', async function(){
        loi.hidden = true;
        nut.disabled = true;
        const goc = nut.textContent;
        nut.textContent = 'Đang khởi tạo đề thi...';
        try {
          const r = await fetch('/api/thi', { method: 'POST' });
          const j = await r.json().catch(function(){ return {}; });
          if (!r.ok || !j.id) throw new Error(j.error || 'Chưa tạo được bài thi.');
          window.location.href = '/thi/' + j.id;
        } catch (e) {
          loi.textContent = e && e.message ? e.message : 'Lỗi kết nối.';
          loi.hidden = false;
          nut.disabled = false;
          nut.textContent = goc;
        }
      });
    })();
  </script>`;

  return khungTrang({
    tieuDe: 'Ngày 5: Bài kiểm tra cuối khoá',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/**
 * Màn 10: Đang thi (/thi/:id).
 * LƯU Ý B12: Toàn bộ HTML/CSS/JS của màn này TUYỆT ĐỐI KHÔNG chứa các chuỗi đáp án/giải thích hay từ khoá cấm của B12.
 */
export function trangDangThi(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  bai: { id: string; hetHan: string; cau: CauThiTraVe[] },
  gioMayChuMs: number,
): string {
  const giayConLai = Math.max(0, Math.floor((Date.parse(bai.hetHan) - gioMayChuMs) / 1000));

  const noiDungHtml = `<main class="khung-chinh" style="max-width:860px">
    <section class="the">
      <div class="thanh-thi">
        <div>
          <div style="font-size:13px;color:var(--chu-phu)">Bài kiểm tra cuối khoá · ${tenBoPhan(hocVien.boPhan)}</div>
          <strong id="tieu-de-cau" style="font-size:18px">Câu 1 / ${bai.cau.length}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span id="trang-thai-luu" style="font-size:13px;color:var(--chu-phu)">Đã sẵn sàng</span>
          <div class="dong-ho-thi" id="dong-ho-thi">--:--</div>
        </div>
      </div>

      <div id="loi-thi" class="thong-bao tb-loi" hidden></div>

      <div id="noi-dung-cau-hoi" style="font-size:18px;font-weight:600;margin:10px 0 14px"></div>
      <div id="khung-lua-chon" class="ds-dap-an"></div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--vien)">
        <div style="display:flex;gap:8px">
          <button type="button" class="nut nut-phu" id="nut-cau-truoc">← Trước</button>
          <button type="button" class="nut nut-phu" id="nut-cau-sau">Sau →</button>
        </div>
        <button type="button" class="nut nut-chinh" id="nut-mo-xac-nhan">Nộp bài</button>
      </div>
    </section>

    <section class="the">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--chu-phu)">
        <span>Danh sách câu hỏi (ô tô xanh là đã chọn)</span>
        <span id="dem-da-lam">0/${bai.cau.length} câu đã chọn</span>
      </div>
      <div class="luoi-so-cau" id="luoi-so-cau"></div>
    </section>

    <div class="lop-phu" id="hop-xac-nhan-nop" hidden>
      <div class="hop-thoai" role="dialog" aria-modal="true" aria-labelledby="xn-tieu-de" style="max-width:440px">
        <h2 id="xn-tieu-de" style="margin:0 0 8px;font-size:19px">Xác nhận nộp bài kiểm tra</h2>
        <p id="xn-mo-ta" style="margin:0 0 16px;color:var(--chu-phu);font-size:15px"></p>
        <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">
          <button type="button" class="nut nut-phu" id="nut-huy-nop">Quay lại làm tiếp</button>
          <button type="button" class="nut nut-chinh" id="nut-xac-nhan-nop">Xác nhận nộp bài</button>
        </div>
      </div>
    </div>
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const BAI_ID = ${jsonAnToanTrongScript(bai.id)};
      const DS_CAU = ${jsonAnToanTrongScript(bai.cau)};
      let giayCon = ${giayConLai};
      let viTri = 0;
      let dangNop = false;

      const elTieuDe = document.getElementById('tieu-de-cau');
      const elCauHoi = document.getElementById('noi-dung-cau-hoi');
      const elLuaChon = document.getElementById('khung-lua-chon');
      const elLuoi = document.getElementById('luoi-so-cau');
      const elDem = document.getElementById('dem-da-lam');
      const elDongHo = document.getElementById('dong-ho-thi');
      const elLuu = document.getElementById('trang-thai-luu');
      const elLoi = document.getElementById('loi-thi');
      const hopXn = document.getElementById('hop-xac-nhan-nop');
      const xnMoTa = document.getElementById('xn-mo-ta');

      function escHtml(s) {
        return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      }

      function capNhatDongHo() {
        const phut = Math.floor(giayCon / 60);
        const giay = giayCon % 60;
        elDongHo.textContent = String(phut).padStart(2, '0') + ':' + String(giay).padStart(2, '0');
        elDongHo.classList.toggle('sap-het', giayCon <= 180);
      }

      async function luuChon(thuTu, chon) {
        elLuu.textContent = 'Đang lưu...';
        elLoi.hidden = true;
        try {
          const r = await fetch('/api/thi/' + BAI_ID + '/chon', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ thuTu: thuTu, chon: chon })
          });
          const j = await r.json().catch(function(){ return {}; });
          if (!r.ok) {
            if (r.status === 409) {
              thucHienNop();
              return;
            }
            throw new Error(j.error || 'Chưa lưu được lựa chọn.');
          }
          elLuu.textContent = 'Đã lưu câu ' + thuTu;
        } catch (e) {
          elLuu.textContent = 'Lỗi lưu';
          elLoi.innerHTML = escHtml(e && e.message ? e.message : 'Lỗi kết nối') + ' <button type="button" class="nut nut-phu nut-nho" id="thu-lai-chon">Thử lại</button>';
          elLoi.hidden = false;
          document.getElementById('thu-lai-chon')?.addEventListener('click', function(){ luuChon(thuTu, chon); });
        }
      }

      function veLuoiSo() {
        const daLam = DS_CAU.filter(function(x){ return typeof x.chon === 'number'; }).length;
        elDem.textContent = daLam + '/' + DS_CAU.length + ' câu đã chọn';
        elLuoi.innerHTML = DS_CAU.map(function(c, i){
          const lop = 'o-so-cau' + (typeof c.chon === 'number' ? ' da-lam' : '') + (i === viTri ? ' hien-tai' : '');
          return '<button type="button" class="' + lop + '" data-goto="' + i + '">' + c.thuTu + '</button>';
        }).join('');
        elLuoi.querySelectorAll('[data-goto]').forEach(function(b){
          b.addEventListener('click', function(){ veCau(Number(b.getAttribute('data-goto'))); });
        });
      }

      function veCau(idx) {
        if (idx < 0 || idx >= DS_CAU.length) return;
        viTri = idx;
        const c = DS_CAU[idx];
        const nhan = ['A', 'B', 'C', 'D'];
        elTieuDe.textContent = 'Câu ' + c.thuTu + ' / ' + DS_CAU.length;
        elCauHoi.textContent = c.cauHoi;
        elLuaChon.innerHTML = c.dapAn.map(function(chu, i){
          const daChon = c.chon === i;
          return '<button type="button" class="lua-chon' + (daChon ? ' da-chon' : '') + '" data-opt="' + i + '">' +
            '<span class="ky-hieu-da">' + (nhan[i] || (i + 1)) + '</span>' +
            '<span>' + escHtml(chu) + '</span>' +
          '</button>';
        }).join('');
        elLuaChon.querySelectorAll('[data-opt]').forEach(function(btn){
          btn.addEventListener('click', function(){
            const chon = Number(btn.getAttribute('data-opt'));
            c.chon = chon;
            veCau(viTri);
            luuChon(c.thuTu, chon);
          });
        });
        document.getElementById('nut-cau-truoc').disabled = idx === 0;
        document.getElementById('nut-cau-sau').disabled = idx === DS_CAU.length - 1;
        veLuoiSo();
      }

      async function thucHienNop() {
        if (dangNop) return;
        dangNop = true;
        hopXn.hidden = true;
        elLuu.textContent = 'Đang nộp bài...';
        try {
          const r = await fetch('/api/thi/' + BAI_ID + '/nop', { method: 'POST' });
          if (!r.ok) {
            const j = await r.json().catch(function(){ return {}; });
            throw new Error(j.error || 'Chưa nộp được bài.');
          }
          window.location.href = '/thi/' + BAI_ID + '/ket-qua';
        } catch (e) {
          dangNop = false;
          elLoi.textContent = e && e.message ? e.message : 'Lỗi kết nối khi nộp bài. Hãy bấm Nộp bài lại.';
          elLoi.hidden = false;
        }
      }

      document.getElementById('nut-cau-truoc').addEventListener('click', function(){ veCau(viTri - 1); });
      document.getElementById('nut-cau-sau').addEventListener('click', function(){ veCau(viTri + 1); });
      document.getElementById('nut-mo-xac-nhan').addEventListener('click', function(){
        const daLam = DS_CAU.filter(function(x){ return typeof x.chon === 'number'; }).length;
        const chuaLam = DS_CAU.length - daLam;
        xnMoTa.textContent = chuaLam > 0
          ? ('Bạn đã chọn ' + daLam + '/' + DS_CAU.length + ' câu (còn ' + chuaLam + ' câu chưa chọn). Bạn có chắc muốn nộp bài ngay không?')
          : ('Bạn đã hoàn thành đủ ' + DS_CAU.length + '/' + DS_CAU.length + ' câu. Xác nhận nộp bài và chấm điểm?');
        hopXn.hidden = false;
      });
      document.getElementById('nut-huy-nop').addEventListener('click', function(){ hopXn.hidden = true; });
      document.getElementById('nut-xac-nhan-nop').addEventListener('click', thucHienNop);

      capNhatDongHo();
      veCau(0);

      const boDem = setInterval(function(){
        giayCon -= 1;
        if (giayCon <= 0) {
          giayCon = 0;
          capNhatDongHo();
          clearInterval(boDem);
          thucHienNop();
          return;
        }
        capNhatDongHo();
      }, 1000);
    })();
  </script>`;

  return khungTrang({
    tieuDe: 'Đang làm bài kiểm tra',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
    scriptHtml,
  });
}

/** Màn 11: Kết quả bài thi (/thi/:id/ket-qua). */
export function trangKetQuaThi(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  ketQua: KetQuaBaiThi,
  diemDat: number,
): string {
  const phanTram = Math.round((ketQua.soDung * 100) / (ketQua.tong || 1));
  const dsSaiHtml =
    ketQua.sai.length === 0
      ? '<div class="thong-bao tb-xong" style="margin-top:14px">Xuất sắc! Bạn đã trả lời đúng toàn bộ câu hỏi trong đề thi.</div>'
      : `<div style="margin-top:16px;display:flex;flex-direction:column;gap:12px">
          ${ketQua.sai
            .map(
              (s: CauSaiKetQua, idx: number) => `<article class="the" style="margin:0;border-left:4px solid var(--do)">
                <div style="font-size:13px;font-weight:700;color:var(--do)">Câu cần xem lại #${idx + 1}</div>
                <div style="font-weight:600;margin:4px 0 10px">${esc(s.cauHoi)}</div>
                <div style="padding:9px 12px;border-radius:8px;background:var(--xanh-nen);color:var(--xanh);font-size:15px">
                  <strong>Đáp án đúng:</strong> ${esc(s.dapAnDung)}
                </div>
                ${
                  s.giaiThich
                    ? `<div style="margin-top:8px;font-size:14px;color:var(--chu-phu)"><strong>Giải thích:</strong> ${esc(s.giaiThich)}</div>`
                    : ''
                }
              </article>`,
            )
            .join('')}
        </div>`;

  const noiDungHtml = `<main class="khung-chinh" style="max-width:840px">
    <nav class="duong-dan-muc"><a href="/">Trang chủ</a> <span>/</span> <a href="/ngay/5">Ngày 5: Bài kiểm tra</a> <span>/</span> <span>Kết quả</span></nav>
    <section class="the" style="border-top:5px solid ${ketQua.dat ? 'var(--xanh)' : 'var(--do)'}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <div style="font-size:14px;color:var(--chu-phu)">Mã nhân viên: <strong>${esc(ketQua.maNv)}</strong> · Nộp lúc ${esc(dinhDangGioVn(ketQua.nopLuc))}</div>
          <h1 style="margin:6px 0;font-size:26px">Điểm số: ${ketQua.soDung}/${ketQua.tong} (${phanTram}%)</h1>
          <p style="margin:0;font-size:15px;color:var(--chu-phu)">Yêu cầu đạt từ ${diemDat}% trở lên.</p>
        </div>
        <span class="huy-hieu ${ketQua.dat ? 'hh-xong' : 'hh-loi'}" style="font-size:17px;padding:8px 18px">
          ${ketQua.dat ? 'ĐẠT ✓' : 'CHƯA ĐẠT'}
        </span>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
        <a class="nut nut-chinh" href="/">Về trang chủ</a>
        <a class="nut nut-phu" href="/ngay/5">Quay lại Ngày 5</a>
        ${coQuyenQuanLy ? '<a class="nut nut-phu" href="/quan-ly">Về trang Quản lý</a>' : ''}
      </div>
    </section>

    <section style="margin-top:18px">
      <h2 style="margin:0;font-size:19px">Danh sách câu sai &amp; giải thích (${ketQua.sai.length} câu)</h2>
      ${dsSaiHtml}
    </section>
  </main>`;

  return khungTrang({
    tieuDe: 'Kết quả bài kiểm tra',
    hocVien,
    coQuyenQuanLy,
    noiDungHtml,
  });
}

/** Màn 12: Trang Quản lý (/quan-ly). */
export function trangQuanLy(
  hocVien: HocVien,
  duLieu: {
    tab: 'hoc-vien' | 'noi-dung' | 'cau-loi' | 'nhat-ky';
    boPhanLoc: string;
    trangThaiLoc: string;
    maNvNhatKy: string;
    dsHocVien: DongHocVienQuanLy[];
    baoCao: Awaited<ReturnType<typeof baoCaoBai>> | null;
    baiCua?: string;
    dsBan: ThongTinBanTomTat[];
    cauLoi: CauHoiLoi[];
    canhBaoDe: string[];
    nhatKy: DongNhatKyQuanLy[];
  },
): string {
  const hvDaLoc = duLieu.dsHocVien.filter((h) => {
    if (duLieu.boPhanLoc && h.boPhan !== duLieu.boPhanLoc) return false;
    if (duLieu.trangThaiLoc === 'dat' && !h.dat) return false;
    if (duLieu.trangThaiLoc === 'chua_dat' && (h.dat || h.soLanThi === 0)) return false;
    if (duLieu.trangThaiLoc === 'chua_thi' && h.soLanThi > 0) return false;
    return true;
  });

  let noiDungTab = '';
  if (duLieu.tab === 'hoc-vien') {
    const baoCao = duLieu.baoCao!;
    const chiTiet = duLieu.baiCua && baoCao.hoc_vien.find(h => h.ma_nv === duLieu.baiCua);
    const td = new Map(chiTiet ? chiTiet.bai.map(bai => [bai.ma_bai, bai]) : []);
    const bangChiTiet = chiTiet ? `<section class="the bao-cao-bai" id="chi-tiet-bai">
      <div class="dau-khung-bai"><h2>Bài học của ${esc(chiTiet.ho_ten)}</h2><a href="/quan-ly">Đóng chi tiết</a></div>
      <p class="dem-bai-ngay">Đã qua ${chiTiet.da_qua} trên ${chiTiet.tong} bài</p>
      <div class="khung-bang"><table class="bang">
        <thead><tr><th>Bài học</th><th>Trạng thái</th><th>Số lần làm</th><th>Điểm cao nhất</th><th>Ngày qua</th></tr></thead>
        <tbody>${baoCao.bai.map(bai => {
          const t = td.get(bai.ma);
          const nhan = !bai.co_kiem_tra ? 'Chưa có bài kiểm tra' : t?.qua_bai ? 'Đã qua' : t ? 'Đang học' : 'Chưa học';
          return `<tr><th scope="row">${esc(bai.ma)} · ${esc(bai.ten)}</th><td>${nhan}</td>
            <td>${t?.so_lan ?? 0}</td><td>${t?.so_lan ? t.diem_cao + '/5' : '—'}</td>
            <td>${t?.qua_luc ? esc(dinhDangGioVn(t.qua_luc)) : '—'}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
    </section>` : '';
    const chuaQua = `<section class="the bao-cao-bai" aria-labelledby="bai-nhieu-nguoi-chua-qua">
      <h2 id="bai-nhieu-nguoi-chua-qua">Bài nhiều người chưa qua</h2>
      ${baoCao.chua_qua.length
        ? `<ol>${baoCao.chua_qua.map(bai => `<li>${esc(bai.ma)} · ${esc(bai.ten)} <strong>${bai.so_nguoi} người</strong></li>`).join('')}</ol>`
        : '<p>Chưa có học viên chưa qua bài.</p>'}
    </section>`;
    noiDungTab = `<section class="the">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <h2 style="margin:0;font-size:19px">Tiến độ &amp; kết quả học viên (${hvDaLoc.length})</h2>
        <a class="nut nut-chinh nut-nho" href="/api/quan-ly/hoc-vien.csv">Tải CSV học viên</a>
      </div>
      <form class="hang-loc" method="get" action="/quan-ly">
        <input type="hidden" name="tab" value="hoc-vien" />
        <select class="o-nhap" name="boPhan" style="width:auto;min-width:150px">
          <option value="">Tất cả bộ phận</option>
          <option value="sale"${duLieu.boPhanLoc === 'sale' ? ' selected' : ''}>Bộ phận Sale</option>
          <option value="cskh"${duLieu.boPhanLoc === 'cskh' ? ' selected' : ''}>Bộ phận CSKH</option>
        </select>
        <select class="o-nhap" name="trangThai" style="width:auto;min-width:160px">
          <option value="">Tất cả trạng thái</option>
          <option value="dat"${duLieu.trangThaiLoc === 'dat' ? ' selected' : ''}>Đã Đạt</option>
          <option value="chua_dat"${duLieu.trangThaiLoc === 'chua_dat' ? ' selected' : ''}>Thi chưa đạt</option>
          <option value="chua_thi"${duLieu.trangThaiLoc === 'chua_thi' ? ' selected' : ''}>Đang học / Chưa thi</option>
        </select>
        <button type="submit" class="nut nut-phu nut-nho">Lọc</button>
      </form>
      ${
        hvDaLoc.length === 0
          ? '<p style="margin:0;color:var(--chu-phu)">Chưa có học viên nào khớp bộ lọc.</p>'
          : `<div class="khung-bang">
              <table class="bang">
                <thead>
                  <tr>
                    <th>Mã NV</th>
                    <th>Họ và tên</th>
                    <th>Bộ phận</th>
                    <th>Ngày đang học</th>
                    <th>Bài đã qua</th>
                    <th>Học bài lần cuối</th>
                    <th>Lần thi</th>
                    <th>Điểm cao nhất</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  ${hvDaLoc
                    .map(
                      (h) => `<tr>
                        <td><strong>${esc(h.maNv)}</strong></td>
                        <td><a href="/quan-ly?baiCua=${encodeURIComponent(h.maNv)}#chi-tiet-bai">${esc(h.hoTen)}</a></td>
                        <td>${tenBoPhan(h.boPhan)}</td>
                        <td>Ngày ${h.ngayDangHoc}</td>
                        <td>${h.baiDaQua}/${h.tongBai}</td>
                        <td>${h.hocBaiLanCuoi ? esc(dinhDangGioVn(h.hocBaiLanCuoi)) : '—'}</td>
                        <td>${h.soLanThi}</td>
                        <td>${h.diemCaoNhat === null ? '—' : `${h.diemCaoNhat}%`}</td>
                        <td>
                          ${
                            h.dat
                              ? '<span class="huy-hieu hh-xong">Đạt ✓</span>'
                              : h.soLanThi > 0
                                ? '<span class="huy-hieu hh-loi">Chưa đạt</span>'
                                : '<span class="huy-hieu hh-xam">Đang học</span>'
                          }
                          ${h.baiThiMoiNhatId ? ` <a style="font-size:13px;margin-left:6px" href="/thi/${esc(h.baiThiMoiNhatId)}/ket-qua">Xem bài</a>` : ''}
                        </td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>${bangChiTiet}${chuaQua}`;
  } else if (duLieu.tab === 'noi-dung') {
    noiDungTab = `<section class="the">
      <h2 style="margin:0 0 6px;font-size:19px">Phiên bản nội dung Google Sheet</h2>
      <p style="margin:0 0 14px;font-size:14px;color:var(--chu-phu)">Hệ thống lưu tối đa 10 bản gần nhất để có thể quay lại ngay khi cần.</p>
      <div id="tb-doi-ban" class="thong-bao tb-loi" hidden></div>
      ${
        duLieu.dsBan.length === 0
          ? '<p style="margin:0;color:var(--chu-phu)">Nội dung đang được cập nhật (chưa có bản nào được đẩy lên).</p>'
          : `<div class="khung-bang">
              <table class="bang">
                <thead>
                  <tr><th>Bản</th><th>Tên Sheet</th><th>Giờ nhận</th><th>Sản phẩm</th><th>Câu hỏi bật</th><th>Câu lỗi</th><th>Thao tác</th></tr>
                </thead>
                <tbody>
                  ${duLieu.dsBan
                    .map(
                      (b) => `<tr>
                        <td><strong>#${b.id}</strong></td>
                        <td>${esc(b.tenFile)}</td>
                        <td>${esc(dinhDangGioVn(b.nhanLuc))}</td>
                        <td>${b.soSanPham}</td>
                        <td>${b.soCauHoi}</td>
                        <td>${b.soCauLoi}</td>
                        <td>
                          ${
                            b.dangDung
                              ? '<span class="huy-hieu hh-xong">Đang dùng ✓</span>'
                              : `<button type="button" class="nut nut-phu nut-nho" data-doi-ban="${b.id}">Dùng bản trước này</button>`
                          }
                        </td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>`;
  } else if (duLieu.tab === 'cau-loi') {
    noiDungTab = `<section class="the">
      <h2 style="margin:0 0 8px;font-size:19px">Câu hỏi sai định dạng bị bỏ qua (${duLieu.cauLoi.length})</h2>
      ${duLieu.canhBaoDe
        .map((cb) => `<div class="thong-bao tb-loi">${esc(cb)}</div>`)
        .join('')}
      ${
        duLieu.cauLoi.length === 0
          ? '<div class="thong-bao tb-xong" style="margin:0">Tất cả câu hỏi đang bật trong tab BÀI TEST đều hợp lệ.</div>'
          : `<div class="khung-bang">
              <table class="bang">
                <thead><tr><th>Mã câu hỏi</th><th>Lý do bị bỏ qua</th></tr></thead>
                <tbody>
                  ${duLieu.cauLoi
                    .map((c) => `<tr><td><strong>${esc(c.ma)}</strong></td><td>${esc(c.lyDo)}</td></tr>`)
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>`;
  } else {
    noiDungTab = `<section class="the">
      <h2 style="margin:0 0 10px;font-size:19px">Nhật ký hoạt động (500 dòng mới nhất)</h2>
      <form class="hang-loc" method="get" action="/quan-ly">
        <input type="hidden" name="tab" value="nhat-ky" />
        <input class="o-nhap" type="text" name="maNv" placeholder="Lọc theo Mã NV (vd: TNV001)" value="${esc(duLieu.maNvNhatKy)}" style="width:auto;min-width:210px" />
        <button type="submit" class="nut nut-phu nut-nho">Lọc mã NV</button>
        ${duLieu.maNvNhatKy ? '<a class="nut nut-phu nut-nho" href="/quan-ly?tab=nhat-ky">Xoá lọc</a>' : ''}
      </form>
      <div class="khung-bang">
        <table class="bang">
          <thead><tr><th>Thời gian</th><th>Mã NV</th><th>Thao tác</th><th>Chi tiết</th></tr></thead>
          <tbody>
            ${duLieu.nhatKy
              .map(
                (d) => `<tr>
                  <td style="white-space:nowrap">${esc(dinhDangGioVn(d.luc))}</td>
                  <td><strong>${esc(d.maNv ?? '—')}</strong></td>
                  <td><code>${esc(d.viec)}</code></td>
                  <td style="font-size:13px;color:var(--chu-phu)">${esc(JSON.stringify(d.chiTiet))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  const noiDungHtml = `<main class="khung-chinh">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
      <h1 style="margin:0;font-size:22px">Quản lý đào tạo</h1>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <a class="nut nut-phu nut-nho" href="/">← Về giao diện học viên</a>
        ${
          hocVien.laAdmin
            ? '<button type="button" class="nut nut-phu nut-nho" id="nut-xoa-thu-admin" style="color:var(--do);border-color:var(--do-vien)">Xoá dữ liệu thử của tôi</button><button type="button" class="nut nut-phu nut-nho" data-thoat-admin="1">Thoát admin</button>'
            : ''
        }
      </div>
    </div>
    <div id="tb-quan-tri-ql" class="thong-bao tb-xong" hidden></div>
    <nav class="thanh-tab" aria-label="Các mục quản lý">
      <a class="nut-tab${duLieu.tab === 'hoc-vien' ? ' kich-hoat' : ''}" href="/quan-ly?tab=hoc-vien">Học viên (${duLieu.dsHocVien.length})</a>
      <a class="nut-tab${duLieu.tab === 'noi-dung' ? ' kich-hoat' : ''}" href="/quan-ly?tab=noi-dung">Nội dung (${duLieu.dsBan.length})</a>
      <a class="nut-tab${duLieu.tab === 'cau-loi' ? ' kich-hoat' : ''}" href="/quan-ly?tab=cau-loi">Câu hỏi lỗi (${duLieu.cauLoi.length})</a>
      <a class="nut-tab${duLieu.tab === 'nhat-ky' ? ' kich-hoat' : ''}" href="/quan-ly?tab=nhat-ky">Nhật ký</a>
    </nav>
    ${noiDungTab}
  </main>`;

  const scriptDoiBan =
    duLieu.tab === 'noi-dung'
      ? `
          const tb = document.getElementById('tb-doi-ban');
          document.querySelectorAll('[data-doi-ban]').forEach(function(btn){
            btn.addEventListener('click', async function(){
              const ban = Number(btn.getAttribute('data-doi-ban'));
              btn.disabled = true;
              btn.textContent = 'Đang chuyển...';
              try {
                const r = await fetch('/api/quan-ly/noi-dung/doi-ban', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ ban: ban })
                });
                const j = await r.json().catch(function(){ return {}; });
                if (!r.ok) throw new Error(j.error || 'Chưa chuyển được bản nội dung.');
                window.location.reload();
              } catch (e) {
                if (tb) {
                  tb.textContent = e && e.message ? e.message : 'Lỗi kết nối.';
                  tb.hidden = false;
                }
                btn.disabled = false;
                btn.textContent = 'Dùng bản trước này';
              }
            });
          });`
      : '';

  const scriptXoaThu = hocVien.laAdmin
    ? `
          const nutXoa = document.getElementById('nut-xoa-thu-admin');
          const hopTb = document.getElementById('tb-quan-tri-ql');
          if (nutXoa && hopTb) {
            nutXoa.addEventListener('click', async function(){
              nutXoa.disabled = true;
              const goc = nutXoa.textContent;
              nutXoa.textContent = 'Đang xoá...';
              hopTb.hidden = true;
              try {
                const r = await fetch('/api/quan-tri/xoa-thu', { method: 'POST' });
                const j = await r.json().catch(function(){ return {}; });
                if (!r.ok) throw new Error(j.error || 'Chưa xoá được dữ liệu thử.');
                hopTb.className = 'thong-bao tb-xong';
                hopTb.textContent = 'Đã xoá toàn bộ tiến độ, ôn nhanh và bài thi thử của Admin. Dữ liệu học viên giữ nguyên.';
                hopTb.hidden = false;
              } catch (e) {
                hopTb.className = 'thong-bao tb-loi';
                hopTb.textContent = e && e.message ? e.message : 'Lỗi kết nối.';
                hopTb.hidden = false;
              } finally {
                nutXoa.disabled = false;
                nutXoa.textContent = goc;
              }
            });
          }`
    : '';

  const scriptHtml =
    scriptDoiBan || scriptXoaThu
      ? `<script>(function(){${scriptDoiBan}${scriptXoaThu}})();</script>`
      : '';

  return khungTrang({
    tieuDe: 'Quản lý đào tạo',
    hocVien,
    coQuyenQuanLy: true,
    laTrangQuanLy: true,
    noiDungHtml,
    scriptHtml,
  });
}

export function trangThongBaoLoi(
  tieuDe: string,
  noiDung: string,
  hocVien?: HocVien | null,
  coQuyenQuanLy?: boolean,
): string {
  return khungTrang({
    tieuDe,
    hocVien,
    coQuyenQuanLy,
    noiDungHtml: `<main class="khung-hep">
      <section class="the">
        <h1 style="margin:0 0 8px;font-size:20px">${esc(tieuDe)}</h1>
        <p style="margin:0 0 16px;color:var(--chu-phu)">${esc(noiDung)}</p>
        <a class="nut nut-chinh" href="/">Về trang chủ</a>
      </section>
    </main>`,
  });
}
