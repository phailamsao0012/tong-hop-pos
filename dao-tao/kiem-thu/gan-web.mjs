import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { quetPhamVi } from './pham-vi.mjs';

const pw = process.env.PLAYWRIGHT_PATH ? pathToFileURL(resolve(process.env.PLAYWRIGHT_PATH)).href : 'playwright';
const { chromium } = await import(pw);
const root = new URL('../', import.meta.url);
const read = async (name) => JSON.parse(await readFile(new URL('slide/du-lieu/' + name + '.json', root)));
const list = await read('danh-muc');
const lessons = new Map(await Promise.all(list.map(async ({ ma }) => [ma, await read(ma)])));
const local = value => {
  const url = new URL(value);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.protocol, 'http:');
  return url.origin;
};
const base = local(process.env.DAO_TAO_THU_URL ?? 'http://127.0.0.1:5296');
const flags = local(process.env.DAO_TAO_CO_URL ?? 'http://127.0.0.1:5298');
const db = new DatabaseSync(process.env.D1_THU_SQLITE, { readOnly: true });
const fixture = JSON.parse(await readFile(process.env.SHEET_GIA));
const screenshots = resolve(process.env.ANH_BAN_GIAO ?? fileURLToPath(new URL('anh-ban-giao/bai-hoc', root)));
await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const passed = new Map();
function pass(id, summary) { passed.set(id, summary); console.log('PASS', id, summary); }

async function post(page, path, data = {}) { return page.request.post(path, { data }); }
async function ok(response) {
  assert.ok(response.ok(), response.url() + ' ' + response.status() + ' ' + (await response.text()).slice(0, 250));
  return response.json();
}
async function context(url = base) {
  return browser.newContext({ baseURL: url, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
}
async function login(page, maNv) {
  if (maNv === 'ADMIN') {
    await ok(await post(page, '/api/quan-tri/dang-nhap', { matKhau: process.env.ADMIN_MAT_KHAU }));
    return;
  }
  const [hoTen, chucVu] = {
    TNV001: ['Nguyễn Văn An', 'Nhân viên Sale'],
    TNV002: ['Trần Thị Bình', 'Nhân viên CSKH'],
    TNV005: ['Hoàng Văn Em', 'Leader'],
  }[maNv];
  await ok(await post(page, '/api/dang-nhap', { maNv, hoTen, chucVu }));
}
async function shot(page, name) {
  await page.screenshot({ path: resolve(screenshots, name + '.png'), animations: 'disabled', scale: 'css' });
}

async function duNgay1(page) {
  const tab = fixture.tabs.find(t => t.ten.trim() === 'BÀI TEST').hang;
  const bank = new Map(tab.slice(1).map(r => [r[3], r[{ A: 4, B: 5, C: 6, D: 7 }[r[8]]]]));
  const day = await ok(await page.request.get('/api/ngay/1'));
  for (const m of day.muc) await ok(await post(page, '/api/ngay/1/xem', { muc: m.id }));
  const quiz = await ok(await post(page, '/api/ngay/1/on-tap'));
  const traLoi = quiz.cau.map(q => ({ thuTu: q.thuTu, chon: q.dapAn.indexOf(bank.get(q.cauHoi)) }));
  const done = await ok(await post(page, '/api/on-tap/' + quiz.id + '/nop', { traLoi }));
  assert.equal(done.dung, 5);
  return done.xongNgay;
}

async function open(page, ma, slide) {
  await page.goto('/hoc/bai.html?bai=' + ma);
  const toc = page.locator('.toc-step');
  await toc.first().waitFor({ timeout: 10_000 });
  if (slide !== undefined) await toc.nth(slide < 0 ? slide : slide - 1).click();
}
const quizButton = (page, name) => page.locator('.quiz').getByRole('button', { name, exact: true });

function keyFor(ma, de) {
  const q = lessons.get(ma).cau_hoi.find(item => item.de === de);
  assert.ok(q, ma + ': ' + de);
  return q;
}
function correctOptions(q) {
  const options = q.lua_chon ?? ['Đúng', 'Sai'];
  return q.dap_an.map(i => options[i]);
}
function answerFor(ma, q, right) {
  const source = keyFor(ma, q.de);
  if (q.ve_trai) {
    const labels = q.ve_trai.map(label => source.cap.find(([left]) => left === label)[1]);
    if (!right) labels[0] = q.ve_phai.find(label => label !== labels[0]);
    return labels;
  }
  if (q.truong) return source.dap_an.map((n, i) => n + Number(!right && i === 0));
  if (q.con || q.man) return right ? source.dap_an : ['sai-trong-kiem-thu'];
  if (!q.lua_chon) return [];
  const labels = correctOptions(source);
  return right ? labels.map(label => q.lua_chon.indexOf(label)) : [q.lua_chon.findIndex(label => !labels.includes(label))];
}
async function submit(page, id, q, values) {
  return post(page, '/api/bai/lan/' + id + '/chon', { cau: q.id, chon: values });
}
async function quizApi(page, ma, n, extra = false) {
  const attempt = await ok(await post(page, '/api/bai/' + ma + '/bat-dau'));
  assert.equal(attempt.cau.length, 5);
  assert.doesNotMatch(JSON.stringify(attempt), /"(dap_an|dap_an_chu|giai_thich|cap)":/);
  if (extra) {
    const invalid = await post(page, '/api/bai/lan/' + attempt.id + '/chon', { cau: 999, chon: [0] });
    assert.equal(invalid.status(), 400);
    pass('B10', 'câu ngoài đề → 400');
  }
  for (const [i, q] of attempt.cau.entries()) {
    const a = await ok(await submit(page, attempt.id, q, answerFor(ma, q, i < n)));
    assert.equal(a.dung, i < n, ma + ' ' + q.de);
    if (extra && i === 0) {
      const repeated = await submit(page, attempt.id, q, answerFor(ma, q, false));
      assert.equal(repeated.status(), 409);
      assert.equal((await repeated.json()).ket_qua.dung, true);
      pass('B8', 'gửi lại → 409, giữ lần chấm đầu');
    }
  }
  const end = '/api/bai/lan/' + attempt.id + '/nop';
  const results = await Promise.all([post(page, end).then(ok), post(page, end).then(ok)]);
  assert.deepEqual(results[0], results[1], 'Hai lần nộp cùng đề phải trả cùng kết quả');
  assert.equal(results[0].dung, n);
  return attempt.id;
}

async function quizMouse(page, ma, score, restart = false, ngatMang = false, daMo = false) {
  if (!restart && !daMo) await open(page, ma, -1);
  await quizButton(page, restart ? 'Làm lại' : 'Bắt đầu').click();
  const head = page.locator('.quiz h3');
  for (let i = 0; i < 5; i++) {
    await head.waitFor();
    const source = keyFor(ma, await head.innerText());
    const form = page.locator('.quiz form');
    assert.equal(await form.locator('textarea,input[type=text]').count(), 0);
    const right = i < score;
    if (source.cap) {
      for (const [index, [from, to]] of source.cap.entries()) {
        const select = form.getByLabel('Ghép với ' + from, { exact: true });
        await select.selectOption(right || index !== 0 ? to : source.cap.find(([, other]) => other !== to)[1]);
      }
    } else {
      assert.ok(!source.truong && !source.con && !source.man, 'Chọn bài nghiệm thu bằng chuột');
      const correct = correctOptions(source);
      const labels = form.locator('.quiz-choice');
      const texts = await form.locator('.quiz-choice input').evaluateAll(inputs =>
        inputs.map(input => input.parentElement.lastChild.textContent));
      if (right) {
        for (const option of correct) {
          const index = texts.indexOf(option);
          assert.ok(index >= 0, option);
          await labels.nth(index).click();
        }
      } else {
        const index = texts.findIndex(label => !correct.includes(label));
        assert.ok(index >= 0);
        await labels.nth(index).click();
      }
    }
    if (ngatMang && i === 0) {
      const failOnce = route => route.abort('internetdisconnected');
      await page.route('**/chon', failOnce, { times: 1 });
      await quizButton(page, 'Kiểm tra').click();
      await quizButton(page, 'Chưa lưu được, bấm để thử lại').waitFor();
      assert.equal(await head.innerText(), source.de);
      await quizButton(page, 'Chưa lưu được, bấm để thử lại').click();
    } else {
      await quizButton(page, 'Kiểm tra').click();
    }
    const feedback = page.locator('[data-grade-text]');
    await feedback.waitFor();
    assert.equal(await feedback.innerText(), right ? 'Đúng' : 'Chưa đúng', source.de);
    await quizButton(page, i === 4 ? 'Xem kết quả' : 'Câu tiếp').click();
  }
  await page.locator('.quiz-result').waitFor();
  assert.equal(await page.locator('[data-ket-qua]').getAttribute('data-ket-qua'), String(score));
  assert.equal(await head.innerText(), score >= 4 ? 'Đã qua bài' : 'Chưa qua bài');
}

const row = (ma, bai) => db.prepare('SELECT * FROM bai_hoc WHERE ma_nv = ? AND ma_bai = ?').get(ma, bai);
const lessonRows = (table, ma) => db.prepare(`SELECT * FROM ${table} WHERE ma_nv = ? ORDER BY rowid`).all(ma);

try {
  const guest = await (await context()).newPage();
  const redirect = await guest.request.get('/hoc/bai.html?bai=L01', { maxRedirects: 0 });
  assert.equal(redirect.status(), 302);
  assert.equal(redirect.headers().location, '/dang-nhap');
  await guest.goto('/hoc/bai.html?bai=L01');
  assert.equal(new URL(guest.url()).pathname, '/dang-nhap');
  await shot(guest, '08-chua-dang-nhap');
  pass('B1', '302 → /dang-nhap');
  assert.equal((await guest.request.get('/hoc/du-lieu/L01.json')).status(), 401);
  pass('B2', 'JSON chưa đăng nhập → 401');

  const admin = await (await context()).newPage();
  await login(admin, 'ADMIN');
  for (const { ma } of list) {
    const data = await ok(await admin.request.get('/hoc/du-lieu/' + ma + '.json'));
    assert.equal(data.ma, ma);
    assert.deepEqual(data.slide, lessons.get(ma).slide);
    assert.doesNotMatch(JSON.stringify(data.cau_hoi), /"(dap_an|dap_an_chu|giai_thich|cap)":/);
  }
  pass('B3', '55/55 JSON bài không có trường đáp án');

  const an = await (await context()).newPage();
  await login(an, 'TNV001');
  await ok(await an.request.post('/api/sheet', { data: fixture, headers: { 'x-sheet-key': process.env.SHEET_KEY } }));
  assert.equal(await duNgay1(an), true);
  pass('B12', 'công tắc 0: hoàn thành Ngày 1 theo luật cũ, mở L01');
  await an.goto('/ngay/1');
  assert.equal(await an.locator('.the-bai-hoc').count(), 24);
  await shot(an, '01-ngay-1');
  await an.getByRole('searchbox', { name: 'Tìm bài học' }).fill('oxytetra');
  assert.equal(await an.locator('.the-bai-hoc:visible').getAttribute('data-bai'), 'SP05');
  await open(an, 'L01', 4);
  await shot(an, '02-dang-hoc');
  await an.waitForFunction(() => document.querySelector('.toc-step[aria-current=step]')?.ariaLabel.startsWith('4.'));
  for (let i = 0; i < 7 && row('TNV001', 'L01')?.slide !== 3; i++) await new Promise(r => setTimeout(r, 1000));
  assert.equal(row('TNV001', 'L01').slide, 3);
  await post(an, '/api/dang-xuat');
  const newAn = await (await context()).newPage();
  await login(newAn, 'TNV001');
  await open(newAn, 'L01');
  assert.match(await newAn.locator('.toc-step[aria-current=step]').getAttribute('aria-label'), /^4\./);
  pass('B4', 'đăng nhập qua context mới, mở lại slide 4');

  await quizMouse(newAn, 'L02', 4, false, true);
  const first = row('TNV001', 'L02');
  assert.equal(first.qua_bai, 1);
  assert.equal(first.diem_cao, 4);
  assert.ok(first.qua_luc);
  await shot(newAn, '03-da-qua');
  pass('B5', '4/5, đã qua, có ngày qua, thử lại được sau khi ngắt mạng');

  const lanTruoc = row('TNV001', 'L03')?.so_lan ?? 0;
  await quizMouse(newAn, 'L03', 3);
  const fail = row('TNV001', 'L03');
  assert.equal(fail.qua_bai, 0);
  assert.equal(fail.so_lan, lanTruoc + 1);
  await shot(newAn, '04-chua-qua');
  pass('B6', '3/5, chưa qua, một lần làm');

  const attempt = await quizApi(newAn, 'L02', 2, true);
  const later = row('TNV001', 'L02');
  assert.equal(later.qua_bai, 1);
  assert.equal(later.diem_cao, 4);
  assert.equal(later.so_lan, first.so_lan + 1);
  assert.equal(later.qua_luc, first.qua_luc);
  pass('B7', '2/5 sau khi qua không hạ điểm, giữ ngày qua đầu tiên');

  const binh = await (await context()).newPage();
  await login(binh, 'TNV002');
  assert.equal((await post(binh, '/api/bai/lan/' + attempt + '/nop')).status(), 404);
  pass('B9', 'nộp đề của người khác → 404');

  await open(newAn, 'N1', -1);
  assert.ok(await newAn.getByText('Bài này chưa có bài kiểm tra', { exact: true }).isVisible());
  const low = await post(newAn, '/api/bai/SP09/bat-dau');
  assert.equal(low.status(), 422);
  const statuses = await ok(await newAn.request.get('/api/bai'));
  assert.equal(statuses.bai.filter(b => b.co_kiem_tra).length, 54);
  const beforePractice = row('TNV001', 'N1')?.so_lan ?? 0;
  const practice = await ok(await post(newAn, '/api/bai/N1/bat-dau', { on_tap: true }));
  for (const q of practice.cau) await ok(await submit(newAn, practice.id, q, answerFor('N1', q, true)));
  assert.equal((await ok(await post(newAn, '/api/bai/lan/' + practice.id + '/nop'))).on_tap, true);
  assert.equal(row('TNV001', 'N1')?.so_lan ?? 0, beforePractice);
  pass('B11', 'N1/SP09 chưa có bài kiểm tra, 54 bài chấm điểm, ôn tập không ghi điểm');

  const flagPage = await (await context(flags)).newPage();
  await ok(await flagPage.request.post('/api/sheet', { data: fixture, headers: { 'x-sheet-key': process.env.SHEET_KEY } }));
  await login(flagPage, 'TNV001');
  assert.equal(await duNgay1(flagPage), false);
  assert.equal((await flagPage.request.get('/api/ngay/2')).status(), 403);
  pass('B13', 'công tắc 1: đủ phần cũ, thiếu bài bắt buộc vẫn khoá Ngày 2');
  await flagPage.goto('/ngay/1');
  assert.equal(await flagPage.locator('.the-bai-hoc').count(), 23);
  assert.equal(await flagPage.locator('[data-bai=SP09]').count(), 0);
  assert.equal((await flagPage.request.get('/hoc/du-lieu/SP09.json')).status(), 404);
  assert.equal((await ok(await flagPage.request.get('/api/bai'))).bai.length, 55);
  pass('B14', 'SP09 ẩn, 55 bài hiển thị (54 bài chấm điểm)');

  const tracked = [];
  admin.on('request', request => tracked.push(new URL(request.url())));
  await open(admin, 'G04');
  const toc = admin.locator('.toc-step');
  for (let i = 0; i < await toc.count(); i++) await toc.nth(i).click();
  await quizMouse(admin, 'G04', 4, false, false, true);
  const calls = tracked.filter(url => /^(\/api\/|\/hoc\/du-lieu\/|\/hoc\/bai\.html$)/.test(url.pathname)).length;
  assert.ok(calls <= 40);
  pass('B23', calls + ' lượt Worker khi học và nộp bài');
  const daLam = row('ADMIN', 'L04')?.so_lan ?? 0;
  for (let i = 0; i < 4; i++) await quizApi(admin, 'L04', 4);
  assert.equal(row('ADMIN', 'L04').so_lan, daLam + 4);
  await admin.goto('/');
  await shot(admin, '07-admin');
  pass('B15', 'admin học bài Ngày 3 và làm lại 4 lần');

  await quizMouse(admin, 'L04', 4);
  await quizMouse(admin, 'L05', 4);
  await quizMouse(admin, 'G02', 4);
  await quizMouse(admin, 'SP06', 4);
  pass('C5', '5 bài G04, L04, L05, G02, SP06 làm bằng chuột, không ô gõ chữ');

  const userRows = [...lessonRows('bai_hoc', 'TNV001'), ...lessonRows('bai_hoc_lan', 'TNV001')];
  await admin.goto('/quan-ly');
  admin.once('dialog', dialog => dialog.accept());
  const clean = admin.waitForResponse(r => new URL(r.url()).pathname === '/api/quan-tri/xoa-thu');
  await admin.getByRole('button', { name: 'Xoá dữ liệu thử của tôi' }).click();
  await ok(await clean);
  assert.equal(lessonRows('bai_hoc', 'ADMIN').length + lessonRows('bai_hoc_lan', 'ADMIN').length, 0);
  assert.deepEqual([...lessonRows('bai_hoc', 'TNV001'), ...lessonRows('bai_hoc_lan', 'TNV001')], userRows);
  pass('B16', 'nút dọn admin xoá cả hai bảng cho ADMIN, giữ nguyên học viên');

  const manager = await (await context()).newPage();
  await login(manager, 'TNV005');
  await manager.goto('/quan-ly');
  await shot(manager, '05-quan-ly');
  await manager.getByRole('link', { name: 'Nguyễn Văn An', exact: true }).click();
  await manager.locator('#chi-tiet-bai').waitFor();
  await shot(manager, '06-chi-tiet-hoc-vien');
  const report = await ok(await manager.request.get('/api/quan-ly/bai-hoc'));
  const hv = report.hoc_vien.find(h => h.ma_nv === 'TNV001');
  assert.equal(hv.da_qua, lessonRows('bai_hoc', 'TNV001').filter(b => b.qua_bai).length);
  assert.match(await manager.locator('#chi-tiet-bai').innerText(), /L02.*Đã qua/s);
  assert.match(await (await manager.request.get('/api/quan-ly/hoc-vien.csv')).text(), /Bài đã qua,Học bài lần cuối/);
  assert.equal(report.chua_qua.length, 5);
  pass('B17', 'bảng, chi tiết, top 5 và CSV khớp D1');
  assert.equal((await binh.request.get('/api/quan-ly/bai-hoc')).status(), 403);
  assert.equal((await binh.request.get('/api/quan-ly/bai-hoc.csv')).status(), 403);
  pass('B18', 'học viên gọi báo cáo JSON/CSV → 403');

  const errors = [];
  const external = [];
  admin.on('pageerror', error => errors.push(error.message));
  admin.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await admin.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (/^https?:$/.test(url.protocol) && url.origin !== base) { external.push(url.href); return route.abort(); }
    return route.continue();
  });
  let photos = 0;
  for (const [ma, lesson] of lessons) {
    await open(admin, ma);
    const result = await admin.evaluate(async () => {
      let images = 0;
      let overflow = 0;
      for (const button of document.querySelectorAll('.toc-step')) {
        button.click();
        overflow += Number(document.documentElement.scrollWidth > innerWidth);
        for (const image of document.querySelectorAll('.case-photo img[data-anh-tep]')) {
          image.loading = 'eager';
          await image.decode();
          if (image.naturalWidth && image.getBoundingClientRect().width) images++;
        }
      }
      return { images, overflow };
    });
    assert.equal(result.overflow, 0, ma);
    assert.equal(result.images, lesson.slide.reduce((n, slide) => n + (slide.anh?.length ?? 0), 0), ma);
    photos += result.images;
  }
  assert.equal(photos, 32);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  pass('B19', '55 bài, 32/32 ảnh ca thật, 0 lỗi console, tải ngoài, tràn ngang');

  await open(admin, 'SP05', 1);
  await admin.getByRole('button', { name: 'Xoay 3D' }).click();
  const model = admin.locator('model-viewer');
  await admin.waitForFunction(() => document.querySelector('model-viewer')?.loaded, undefined, { timeout: 20_000 });
  const orbit = await model.evaluate(el => el.getCameraOrbit().theta);
  await admin.getByRole('button', { name: lessons.get('SP05').media.anh[1].ten, exact: true }).click();
  await admin.waitForFunction(theta => Math.abs(document.querySelector('model-viewer').getCameraOrbit().theta - theta) > .3, orbit);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  pass('B20', 'SP05 tải GLB và đổi góc camera');

  await quetPhamVi(pass);
  console.log('TỔNG', passed.size, 'ca B/C chạy bằng trình duyệt và API');
} finally {
  await browser.close();
  db.close();
}
