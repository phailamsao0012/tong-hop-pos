// Trang đăng nhập, ôn nhanh, thi, kết quả, quản lý. Trang học nằm ở trang-hoc.ts và trang-tai-lieu.ts.
import type { baoCaoBai } from './bai-hoc';
import { bieuTuong } from './bieu-tuong';
import { jsonAnToan, khungTrang, LOGO, tenBoPhan, TEN_NGAY, type MucDieuHuong } from './bo-cuc';
import type { CauSaiKetQua, CauThiTraVe, KetQuaBaiThi, TrangThaiNgay } from './hoc-thi';
import type { CauHoiLoi, ThongTinBanTomTat } from './noi-dung';
import type { DongHocVienQuanLy, DongNhatKyQuanLy } from './quan-ly';
import {
  dinhDangGioVn,
  esc,
  type CauHinhDaoTao,
  type HocVien,
} from './types';

const cuaVao = (form: string) => `<main class="cua-vao">
    <section class="cua-anh">
      <img src="/hoc/hinh/nen/dan-lon.webp" alt="" />
      <div class="hieu">${LOGO}<span><b>Megatech</b><span>Thú y</span></span></div>
      <div><h2>Hiểu con vật, nói đúng với khách</h2>
        <p>Khoá năm ngày cho Sale và CSKH: sản phẩm, bệnh lợn và gà, kịch bản gọi, dùng Pancake.</p></div>
    </section>
    <section class="cua-form"><section>${form}</section></section>
  </main>`;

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

  const noiDungHtml = cuaVao(`<h1>Vào học</h1>
      <p>Nhập đúng như hồ sơ nhân sự của bạn.</p>
      <div id="hop-loi" class="thong-bao tb-loi" role="alert" ${loiSan ? '' : 'hidden'}>${esc(loiSan ?? '')}</div>
      <form id="form-dang-nhap" method="post" action="/dang-nhap" novalidate>
        <div class="nhom-o"><label for="o-ho-ten">Họ và tên</label>
          <input class="o-nhap" id="o-ho-ten" name="hoTen" type="text" autocomplete="name" required placeholder="Nguyễn Văn An" value="${esc(giaTriCu?.hoTen ?? '')}" /></div>
        <div class="nhom-o"><label for="o-ma-nv">Mã nhân viên</label>
          <input class="o-nhap" id="o-ma-nv" name="maNv" type="text" autocomplete="off" autocapitalize="characters" required placeholder="TNV001" value="${esc(giaTriCu?.maNv ?? '')}" /></div>
        <div class="nhom-o"><label for="o-chuc-vu">Chức vụ</label>
          <select class="o-nhap" id="o-chuc-vu" name="chucVu" required><option value="">Chọn chức vụ</option>${tuyChonCv}</select></div>
        <button type="submit" class="nut nut-chinh nut-day" id="nut-vao-hoc">Vào học</button>
      </form>
      <p class="phu"><a href="/quan-tri">Đăng nhập quản trị</a></p>`);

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
  const noiDungHtml = cuaVao(`<h1>Quản trị</h1>
      <p>Xem thử khoá học với vai Sale hoặc CSKH và theo dõi học viên.</p>
      <div id="hop-loi-qt" class="thong-bao tb-loi" role="alert" ${tbLoi ? '' : 'hidden'}>${esc(tbLoi)}</div>
      <form id="form-quan-tri" method="post" action="/quan-tri" novalidate>
        <div class="nhom-o"><label for="o-mat-khau-admin">Mật khẩu admin</label>
          <input class="o-nhap" id="o-mat-khau-admin" name="matKhau" type="password" autocomplete="current-password" required${daBat ? '' : ' disabled'} /></div>
        <button type="submit" class="nut nut-chinh nut-day" id="nut-vao-qt"${daBat ? '' : ' disabled'}>Vào quản trị</button>
      </form>
      <p class="phu"><a href="/dang-nhap">Về trang đăng nhập học viên</a></p>`);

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

/** Màn 9: Ôn nhanh 5 câu cuối mỗi ngày (/ngay/:n/on-tap). */
export function trangOnTapNgay(
  hocVien: HocVien,
  coQuyenQuanLy: boolean,
  ngay: number,
  trangThai: TrangThaiNgay,
): string {
  const noiDungHtml = `<main class="khung-hep">
    <nav class="duong-dan-muc"><a href="/">Lộ trình</a><span>/</span><a href="/ngay/${ngay}">Ngày ${ngay}: ${TEN_NGAY[ngay]}</a></nav>
    <header class="dau-tl"><h1>Ôn nhanh Ngày ${ngay}</h1>
      <p>Đúng từ 3/5 câu là đạt${trangThai.tongMuc > 0 && trangThai.soDaXem < trangThai.tongMuc ? `. Bạn còn ${trangThai.tongMuc - trangThai.soDaXem} mục tài liệu chưa đọc của ngày này` : ''}. Làm lại bao nhiêu lần cũng được.</p></header>
    <div id="on-ket-qua" role="status" hidden></div>
    <div id="on-trang-thai" class="thong-bao tb-xam">Đang lấy câu hỏi...</div>
    <div id="on-ds-cau" class="ds-cau-on"></div>
    <div id="on-chan" class="hang-nut-on" hidden>
      <button type="button" class="nut nut-chinh" id="nut-nop-on">Nộp bài</button>
      <button type="button" class="nut nut-chinh" id="nut-lam-de-moi" hidden>Làm đề khác</button>
      <a class="nut nut-phu" href="/ngay/${ngay}">Về Ngày ${ngay}</a>
    </div>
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
        oTt.textContent = 'Đang lấy câu hỏi...';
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
            return '<div class="the cau-on">' +
              '<p class="so-cau-on">Câu ' + c.thuTu + '/' + j.cau.length + '</p>' +
              '<p class="de-on">' + escHtml(c.cauHoi) + '</p>' +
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
          const tiep = j.xongNgay
            ? ' Bạn đã qua Ngày ' + NGAY + '. <a class="nut nut-chinh nut-nho" href="/ngay/' + j.ngayTiep + '">Sang Ngày ' + j.ngayTiep + '</a>'
            : datOn
              ? ' Đủ điểm ôn nhanh rồi. Đọc nốt tài liệu còn thiếu của Ngày ' + NGAY + ' để mở ngày tiếp theo.'
              : ' Cần đúng từ 3/5 câu. Bấm "Làm đề khác" để thử lại.';
          oKq.innerHTML = '<b>Đúng ' + j.dung + '/' + j.tong + ' câu.</b>' + tiep;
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
          nutNop.textContent = 'Nộp bài';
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
    dangO: `ngay-${ngay}` as MucDieuHuong,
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

  const lichSuHtml = thongTin.lichSu.length === 0 ? '' : `<section class="phan-tl"><h2>Các lần thi của bạn</h2>
      <div class="khung-bang"><table class="bang">
        <thead><tr><th>Lần</th><th>Nộp lúc</th><th>Đúng</th><th>Kết quả</th><th></th></tr></thead>
        <tbody>${thongTin.lichSu.map((l, idx) => `<tr>
          <td>${thongTin.lichSu.length - idx}</td>
          <td>${esc(dinhDangGioVn(l.nopLuc))}</td>
          <td>${l.soDung}/${l.tong} câu</td>
          <td><span class="huy-hieu ${l.dat ? 'hh-xong' : 'hh-loi'}">${l.dat ? 'Đạt' : 'Chưa đạt'}</span></td>
          <td><a href="/thi/${esc(l.id)}/ket-qua">Xem câu sai</a></td>
        </tr>`).join('')}</tbody>
      </table></div></section>`;

  const canDung = Math.ceil((cauHinh.soCauThi * cauHinh.diemDat) / 100);
  const oLuat = (so: string, chu: string) => `<div><b>${so}</b><span>${chu}</span></div>`;
  const noiDungHtml = `<main class="khung-hep">
    <header class="dau-tl"><h1>Kiểm tra cuối khoá</h1><p>Câu hỏi lấy từ cả bốn ngày học, phần chung và phần riêng ${tenBoPhan(hocVien.boPhan)}.</p></header>
    ${thongBaoTrangThai}
    <section class="luat-thi">
      ${oLuat(`${cauHinh.soCauThi} câu`, 'Trắc nghiệm, chọn một đáp án')}
      ${oLuat(`${cauHinh.phutThi} phút`, 'Hết giờ tự nộp')}
      ${oLuat(`${canDung}/${cauHinh.soCauThi} câu`, 'Đúng từng này là đạt')}
      ${oLuat(laAdmin ? 'Không giới hạn' : `${thongTin.soLanConLai}/${cauHinh.soLanThi} lượt`, laAdmin ? 'Lượt thi thử của quản trị' : `Còn lại, mỗi lượt cách nhau ${cauHinh.choThiLaiGio} giờ`)}
    </section>
    <p class="nhac-thi">Mỗi câu chọn xong được lưu ngay. Lỡ đóng trang thì mở lại làm tiếp, đồng hồ vẫn chạy.</p>
    <div id="loi-bat-dau" class="thong-bao tb-loi" role="alert" hidden></div>
    <div class="hang-nut-on">
      ${thongTin.dangLamId
        ? `<a class="nut nut-chinh" href="/thi/${esc(thongTin.dangLamId)}">Làm tiếp bài đang dở</a>`
        : `<button type="button" class="nut nut-chinh" id="nut-bat-dau-thi"${coTheThi ? '' : ' disabled'}>Bắt đầu thi</button>`}
      <a class="nut nut-phu" href="/">Về lộ trình</a>
    </div>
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
    tieuDe: 'Kiểm tra cuối khoá',
    hocVien,
    coQuyenQuanLy,
    dangO: 'ngay-5',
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

  const noiDungHtml = `<main class="khung-chinh khung-thi">
    <div class="thanh-thi">
      <div><b id="tieu-de-cau">Câu 1 / ${bai.cau.length}</b><span id="trang-thai-luu">Sẵn sàng</span></div>
      <div class="dong-ho-thi" id="dong-ho-thi" role="timer">--:--</div>
      <button type="button" class="nut nut-chinh nut-nho" id="nut-mo-xac-nhan">Nộp bài</button>
    </div>
    <div class="hai-cot-thi">
      <section class="the">
        <div id="loi-thi" class="thong-bao tb-loi" role="alert" hidden></div>
        <div id="noi-dung-cau-hoi" class="de-on"></div>
        <div id="khung-lua-chon" class="ds-dap-an"></div>
        <div class="chan-cau">
          <button type="button" class="nut nut-phu" id="nut-cau-truoc">Câu trước</button>
          <button type="button" class="nut nut-chinh" id="nut-cau-sau">Câu sau</button>
        </div>
      </section>
      <aside class="the"><p class="dem-thi" id="dem-da-lam">0/${bai.cau.length} câu đã chọn</p><div class="luoi-so-cau" id="luoi-so-cau"></div></aside>
    </div>
    <div class="lop-phu" id="hop-xac-nhan-nop" hidden>
      <div class="hop-thoai hop-nho" role="dialog" aria-modal="true" aria-labelledby="xn-tieu-de">
        <h2 id="xn-tieu-de">Nộp bài kiểm tra?</h2>
        <p id="xn-mo-ta"></p>
        <div class="hang-nut-on">
          <button type="button" class="nut nut-chinh" id="nut-xac-nhan-nop">Nộp bài</button>
          <button type="button" class="nut nut-phu" id="nut-huy-nop">Làm tiếp</button>
        </div>
      </div>
    </div>
  </main>`;

  const scriptHtml = `<script>
    (function(){
      const BAI_ID = ${jsonAnToan(bai.id)};
      const DS_CAU = ${jsonAnToan(bai.cau)};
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
          ? 'Còn ' + chuaLam + ' câu chưa chọn. Nộp rồi thì không sửa được nữa.'
          : 'Bạn đã chọn đủ ' + DS_CAU.length + ' câu. Nộp rồi thì không sửa được nữa.';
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
    dangO: 'ngay-5',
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
  const dsSaiHtml = ketQua.sai.length === 0
    ? '<p class="thong-bao tb-xong">Bạn trả lời đúng hết các câu trong đề.</p>'
    : `<div class="ds-cau-on">${ketQua.sai.map((s: CauSaiKetQua) => `<article class="the cau-sai">
        <p class="de-on">${esc(s.cauHoi)}</p>
        <p class="dap-an-dung">${bieuTuong('xong')}<span>${esc(s.dapAnDung)}</span></p>
        ${s.giaiThich && s.giaiThich !== s.dapAnDung ? `<p class="giai-thich">${esc(s.giaiThich)}</p>` : ''}
      </article>`).join('')}</div>`;

  const canDung = Math.ceil((ketQua.tong * diemDat) / 100);
  const noiDungHtml = `<main class="khung-hep">
    <nav class="duong-dan-muc"><a href="/">Lộ trình</a><span>/</span><a href="/ngay/5">Kiểm tra cuối khoá</a></nav>
    <section class="ket-qua-thi${ketQua.dat ? ' dat' : ''}">
      <p>${ketQua.dat ? 'Bạn đã đạt' : 'Chưa đạt'}</p>
      <h1>${ketQua.soDung}/${ketQua.tong} câu đúng</h1>
      <p>${phanTram}%, cần đúng từ ${canDung} câu. Mã nhân viên ${esc(ketQua.maNv)}, nộp lúc ${esc(dinhDangGioVn(ketQua.nopLuc))}.</p>
      <div class="hang-nut-on"><a class="nut nut-sang" href="/">Về lộ trình</a>${coQuyenQuanLy ? '<a class="nut nut-sang" href="/quan-ly">Về Quản lý</a>' : ''}</div>
    </section>
    <section class="phan-tl"><h2>${ketQua.sai.length ? `${ketQua.sai.length} câu cần xem lại` : 'Câu cần xem lại'}</h2>${dsSaiHtml}</section>
  </main>`;

  return khungTrang({
    tieuDe: 'Kết quả bài kiểm tra',
    hocVien,
    coQuyenQuanLy,
    dangO: 'ngay-5',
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
          ? '<p style="margin:0;color:var(--phu)">Chưa có học viên nào khớp bộ lọc.</p>'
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
                              ? '<span class="huy-hieu hh-xong">Đạt</span>'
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
      <p style="margin:0 0 14px;font-size:14px;color:var(--phu)">Hệ thống lưu tối đa 10 bản gần nhất để có thể quay lại ngay khi cần.</p>
      <div id="tb-doi-ban" class="thong-bao tb-loi" hidden></div>
      ${
        duLieu.dsBan.length === 0
          ? '<p style="margin:0;color:var(--phu)">Nội dung đang được cập nhật (chưa có bản nào được đẩy lên).</p>'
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
                              ? '<span class="huy-hieu hh-xong">Đang dùng</span>'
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
                  <td style="font-size:13px;color:var(--phu)">${esc(JSON.stringify(d.chiTiet))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  const noiDungHtml = `<main class="khung-chinh">
    <div class="dau-muc dau-ql"><h1>Quản lý học viên</h1>
      ${hocVien.laAdmin ? '<button type="button" class="nut nut-nguy nut-nho" id="nut-xoa-thu-admin">Xoá dữ liệu thử của tôi</button>' : ''}</div>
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
    dangO: 'quan-ly',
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
    noiDungHtml: `<main class="khung-hep trang-bao">${bieuTuong('tin')}<h1>${esc(tieuDe)}</h1><p>${esc(noiDung)}</p><a class="nut nut-chinh" href="/">Về lộ trình</a></main>`,
  });
}
