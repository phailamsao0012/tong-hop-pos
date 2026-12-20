const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const base = new URL(process.env.SLIDE_URL || 'http://127.0.0.1:8019/dao-tao/slide/');
const lessons = ['N1', 'L01', 'SP05'].map(ma =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'du-lieu', ma + '.json'), 'utf8')));
const external = [];
const errors = [];
const types = new Set();
let slideCount = 0;
let localRequests = 0;
let modelRequests = 0;
let dragged = false;
const captures = new Map();
let minimumUse = 1;
let enabledMotion = false;
const captureRoots = new Map([[1280, process.env.SLIDE_CHUP_1280], [1440, process.env.SLIDE_CHUP_1440]]);


async function makePage(browser, viewport, reducedMotion) {
  const context = await browser.newContext({ viewport, reducedMotion });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin && ['http:', 'https:'].includes(url.protocol)) {
      external.push(url.href);
      return route.abort();
    }
    localRequests++;
    if (url.pathname.endsWith('.glb')) modelRequests++;
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    let state = 41;
    Math.random = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  });
  return page;
}

async function width(page, expected, label) {
  const info = await page.evaluate(() => ({
    screen: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
  }));
  assert.equal(info.screen, expected);
  assert.equal(info.scroll, expected, label);
}

async function layout(page, label) {
  const expected = page.viewportSize().width;
  await width(page, expected, label);
  const metrics = await page.locator('.lesson-workspace').evaluate(work => {
    const card = work.querySelector('.slide-card');
    const body = work.querySelector('.slide-body');
    const blocks = [...work.querySelectorAll('.slide-columns, .switch-panel, .data-table, .lesson-toc, .animal-keys, .quiz-choice')];
    const overflowing = blocks.filter(el => el.scrollWidth > el.clientWidth + 2).map(el => el.className);
    const pins = Array.from(work.querySelectorAll('.animal-pin'), el => el.getBoundingClientRect());
    const overlaps = (a, b, x, y) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > x &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > y;
    const pinCollision = pins.some((pin, index) => pins.slice(index + 1).some(other => overlaps(pin, other, 1, 1)));
    const text = [];
    const walk = document.createTreeWalker(work, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const item = walk.currentNode;
      if (!item.textContent.trim() || item.parentElement.closest('[hidden]')) continue;
      const range = document.createRange();
      range.selectNodeContents(item);
      for (const box of range.getClientRects()) {
        if (box.width > 0 && box.height > 0) text.push({ box, value: item.textContent.trim() });
      }
    }
    const textCollision = text.flatMap(({ box, value }, i) => text.slice(i + 1)
      .filter(other => overlaps(box, other.box, 3, Math.min(box.height, other.box.height) * .40))
      .map(other => [value, other.value]));
    return {
      cardRatio: card.offsetWidth / work.clientWidth,
      bodyRatio: body.offsetWidth / card.clientWidth,
      bodySize: parseFloat(getComputedStyle(body).fontSize),
      overflowing, pinCollision, textCollision,
    };
  });
  assert.deepEqual(metrics.overflowing, [], label + ' · tràn khung');
  assert.equal(metrics.pinCollision, false, label + ' · chấm trên sơ đồ chồng nhau');
  assert.deepEqual(metrics.textCollision, [], label + ' · chữ chồng nhau');
  assert.ok(metrics.bodySize >= 18, label + ' · cỡ thân bài');
  if (expected === 1440) {
    minimumUse = Math.min(minimumUse, metrics.cardRatio, metrics.bodyRatio);
    assert.ok(metrics.cardRatio >= .7 && metrics.bodyRatio >= .7, label + ' · bề ngang dưới 70%');
  }
}

async function takeScreenshot(page, ma, index) {
  const px = page.viewportSize().width;
  const dest = captureRoots.get(px);
  if (!dest) return;
  const dir = path.join(dest, ma);
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({
    path: path.join(dir, String(index + 1).padStart(2, '0') + '.png'),
    fullPage: true, animations: 'disabled', scale: 'css',
  });
  captures.set(px, (captures.get(px) ?? 0) + 1);
}

async function openLesson(page, lesson) {
  await page.goto(new URL('bai.html?bai=' + lesson.ma, base).href);
  await page.locator('.slide-card h2').waitFor();
  assert.equal(await page.locator('h1').innerText(), lesson.ten);
}

async function browseSlides(page, lesson) {
  await openLesson(page, lesson);
  for (const [index, slide] of lesson.slide.entries()) {
    const label = lesson.ma + ' ' + slide.tieu_de;
    assert.equal(await page.locator('.slide-card h2').innerText(), slide.tieu_de);
    await layout(page, label);
    assert.equal(await page.getByText('Chờ duyệt chuyên môn', { exact: true }).count(), Number(Boolean(slide.cho_duyet)));
    if (slide.kieu === 'dau-hieu-theo-vung') {
      await page.locator('[data-vung-key="mat"]').click();
      await layout(page, label + ' · Mắt');
    }
    await takeScreenshot(page, lesson.ma, index);
    const toggles = page.locator('.switcher button');
    for (let i = 0; i < await toggles.count(); i++) {
      await toggles.nth(i).click();
      await layout(page, label + ' · phần ' + i);
    }
    slideCount++;
    const next = page.getByRole('button', { name: 'Tiếp →' });
    if (await next.isEnabled()) await next.click();
  }
}

async function dose(page) {
  const cases = [
    [0, 20, 50, [40, 120], [2, 4], [2, 6]],
    [0, 1, 100, [4, 12], [1, 1], [1, 1]],
    [1, 100, 2, [8, 20], [1, 1], [1, 1]],
    [1, 250, 2.5, [25, 62.5], [1, 2], [2, 4]],
    [0, 50, 100, [200, 600], [6, 18], [10, 30]],
  ];
  await openLesson(page, lessons[2]);
  await page.evaluate(() => localStorage.setItem('megatech-bai:SP05', JSON.stringify({ slide: 4 })));
  await page.reload();
  for (const [group, count, kg, day, three, five] of cases) {
    await page.getByLabel('Đối tượng').selectOption(String(group));
    await page.getByLabel('Số con').fill(String(count));
    await page.getByLabel('Cân nặng trung bình (kg)').fill(String(kg));
    await page.getByRole('button', { name: 'Tính liều', exact: true }).click();
    assert.equal(await page.locator('[data-moi-ngay]').getAttribute('data-moi-ngay'), day.join(','));
    assert.equal(await page.locator('[data-lieu-trinh="3"]').getAttribute('data-goi'), three.join(','));
    assert.equal(await page.locator('[data-lieu-trinh="5"]').getAttribute('data-goi'), five.join(','));
  }
  console.log('PASS máy tính liều 5/5 ca');
}

async function answer(page, question, good) {
  types.add(question.kieu);
  if (question.kieu === 'ghep-cap') {
    const rows = page.locator('.match-row');
    for (const [i, [, label]] of question.cap.entries()) {
      const value = !good && i === 0 ? question.cap[1][1] : label;
      if (!dragged && good && i === 0) {
        const token = page.locator('.match-token').filter({ hasText: value }).first();
        const transfer = await page.evaluateHandle(() => new DataTransfer());
        await token.dispatchEvent('dragstart', { dataTransfer: transfer });
        await rows.nth(i).dispatchEvent('drop', { dataTransfer: transfer });
        assert.equal(await rows.nth(i).locator('select').inputValue(), value);
        dragged = true;
      } else await rows.nth(i).locator('select').selectOption({ value });
    }
  } else if (question.kieu === 'bam-hinh') {
    for (const region of good ? question.dap_an : question.dap_an.slice(0, 1)) {
      await page.locator('[data-vung="' + region + '"]').click();
    }
  } else if (question.kieu === 'tinh-lieu') {
    for (const [i, value] of question.dap_an.entries()) {
      await page.getByLabel(question.truong[i], { exact: true }).fill(String(value + Number(!good)));
    }
  } else {
    const values = good ? question.dap_an : [question.dap_an.includes(0) ? 1 : 0];
    for (const value of values) {
      await page.keyboard.press(String(value + 1));
      assert.ok(await page.locator('.quiz-choice input[value="' + value + '"]').isChecked());
    }
  }
  if (await page.locator('.quiz-choice').count()) await page.keyboard.press('Enter');
  else await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  assert.equal(await page.locator('[data-grade-text]').innerText(), good ? 'Đúng' : 'Chưa đúng');
  assert.ok((await page.locator('.quiz-feedback').innerText()).includes(question.giai_thich));
  await layout(page, 'Phản hồi ' + question.kieu);
}

async function attempt(page, lesson, mistakes) {
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const text = await page.locator('.quiz h3').innerText();
    const question = lesson.cau_hoi.find(q => q.de === text);
    assert.ok(question, text);
    seen.push(text);
    await layout(page, 'Câu hỏi ' + question.kieu);
    await answer(page, question, i >= mistakes);
    if (i === 0) {
      await page.getByRole('button', { name: 'Xem lại slide này' }).click();
      assert.equal(await page.locator('.slide-card h2').innerText(), lesson.slide[question.slide_lien_quan - 1].tieu_de);
      while (await page.locator('.quiz').count() === 0) await page.getByRole('button', { name: 'Tiếp →' }).click();
      assert.equal(await page.locator('.quiz h3').innerText(), text);
    }
    await page.getByRole('button', { name: i === 4 ? 'Xem kết quả' : 'Câu tiếp' }).click();
  }
  assert.equal(await page.locator('[data-ket-qua]').getAttribute('data-ket-qua'), String(5 - mistakes));
  assert.equal(await page.locator('.quiz h3').innerText(), mistakes <= 1 ? 'Đã qua bài' : 'Chưa qua bài');
  const review = page.getByRole('button', { name: 'Xem lại slide', exact: true });
  assert.equal(await review.count(), mistakes);
  if (mistakes) {
    const q = lesson.cau_hoi.find(question => question.de === seen[0]);
    await review.first().click();
    assert.equal(await page.locator('.slide-card h2').innerText(), lesson.slide[q.slide_lien_quan - 1].tieu_de);
    await page.locator('.toc-step').last().click();
  }
  return seen;
}

async function quiz(page) {
  for (const lesson of lessons) {
    await openLesson(page, lesson);
    await page.evaluate(({ ma, length }) => localStorage.setItem('megatech-bai:' + ma, JSON.stringify({ slide: length - 1 })),
      { ma: lesson.ma, length: lesson.slide.length });
    await page.reload();
    await page.getByRole('button', { name: 'Bắt đầu' }).click();
    const first = await attempt(page, lesson, 2);
    assert.equal(await page.evaluate(ma => JSON.parse(localStorage.getItem('megatech-bai:' + ma)).qua_bai, lesson.ma), undefined);
    await page.getByRole('button', { name: 'Làm lại' }).click();
    const second = await attempt(page, lesson, 1);
    assert.notDeepEqual(second, first);
    assert.equal(new Set([...first, ...second]).size, lesson.cau_hoi.length);
    assert.equal(await page.evaluate(ma => JSON.parse(localStorage.getItem('megatech-bai:' + ma)).qua_bai, lesson.ma), true);
  }
  assert.equal(types.size, 6);
  console.log('PASS câu hỏi 6/6 kiểu, 3/5 trượt, 4/5 qua, thử lại và xem lại slide');
}

async function navigate(page) {
  await page.goto(new URL('index.html', base).href);
  await page.locator('.course-card').last().waitFor();
  assert.equal(await page.locator('.course-card').count(), 3);
  await width(page, page.viewportSize().width, 'Trang khoá học');
  for (const lesson of lessons) {
    await page.locator('.course-card[data-bai="' + lesson.ma + '"] h2 a').click();
    await page.locator('.slide-card h2').waitFor();
    assert.equal(await page.locator('h1').innerText(), lesson.ten);
    await page.locator('.quiet-link').click();
  }
  await page.getByRole('button', { name: 'OXYTETRA 50', exact: true }).click();
  await page.locator('#ban-do').getByRole('link', { name: 'Mở bài Mycos' }).click();
  await page.waitForURL('**/bai.html?bai=L01');
  await page.locator('.quiet-link').click();
  await page.getByRole('button', { name: 'Mycos', exact: true }).click();
  await page.locator('#ban-do').getByRole('link', { name: 'Mở bài OXYTETRA 50' }).click();
  await page.waitForURL('**/bai.html?bai=SP05');

  await openLesson(page, lessons[1]);
  await page.locator('.toc-step').nth(9).click();
  await page.locator('.slide-body').getByRole('link', { name: 'OXYTETRA 50' }).click();
  await page.waitForURL('**/bai.html?bai=SP05');
  await page.locator('.toc-step').nth(2).click();
  await page.locator('.slide-body').getByRole('link', { name: 'Mycos (L01)' }).click();
  await page.waitForURL('**/bai.html?bai=L01');

  await openLesson(page, lessons[0]);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.progress-line .count').innerText(), '2 / 12');
  await page.reload();
  assert.equal(await page.locator('.progress-line .count').innerText(), '2 / 12');
  const toc = page.getByRole('navigation', { name: 'Mục lục bài' });
  assert.equal(await toc.locator('[data-viewed="true"]').count(), 2);
  await page.getByRole('button', { name: 'Ẩn mục lục' }).click();
  assert.ok(await toc.isHidden());
  await page.getByRole('button', { name: 'Hiện mục lục' }).click();
  assert.ok(await toc.isVisible());
  await toc.locator('button').first().click();
  assert.equal(await toc.locator('[aria-current="step"]').count(), 1);

  await openLesson(page, lessons[1]);
  await page.locator('.toc-step').nth(4).click();
  await page.keyboard.press('Tab');
  for (const pin of await page.locator('.animal-pin').all()) {
    await pin.focus();
    assert.equal(await pin.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle), 'solid');
    await page.keyboard.press('Enter');
    const region = await pin.getAttribute('data-vung');
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-vung-key="' + region + '"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByText('Chưa có ảnh ca thật', { exact: true }).count(), 1);
    await layout(page, 'Vùng cơ thể ' + region);
  }
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
}

async function gallery(page) {
  await openLesson(page, lessons[2]);
  await page.locator('.toc-step').first().click();
  for (const label of ['Mặt sau', 'Góc nghiêng', 'Mặt trước']) {
    await page.getByRole('button', { name: label }).click();
    assert.match(await page.locator('.product-stage img').getAttribute('alt'), new RegExp(label));
  }
  assert.equal(modelRequests, 0);
  await page.getByRole('button', { name: 'Xoay 3D' }).click();
  await page.waitForFunction(() => document.querySelector('model-viewer')?.loaded === true, null, { timeout: 30000 });
  assert.equal(modelRequests, 1);
  await layout(page, 'Mô hình 3D');
  await page.getByRole('button', { name: 'Mặt sau' }).click();
  assert.match(await page.locator('model-viewer').getAttribute('camera-orbit'), /180deg/);
  await page.getByRole('button', { name: 'Xem ảnh studio' }).click();
  assert.equal(await page.locator('model-viewer').count(), 0);
}

async function clinicalPhoto(page) {
  // A one-pixel browser fixture tests metadata and reveal behaviour without adding a case photo.
  const lesson = structuredClone(lessons[1]);
  const sample = { tep: 'fixture.png', dau_hieu: 'Kiểm thử chú thích', nguon: 'Kiểm thử nguồn', giay_phep: 'Kiểm thử giấy phép', duyet: false, benh_tich: true, vung: 'mat', the: 'Cấp tính' };
  lesson.slide[4].anh = [sample, { ...sample, tep: 'missing-license.png', giay_phep: '' }];
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMIDQ0FAAICAQAgdqf7AAAAAElFTkSuQmCC', 'base64');
  const requested = [];
  await page.route('**/du-lieu/L01.json', route => route.fulfill({ json: lesson }));
  await page.route('**/anh-that/L01/*.png', route => {
    requested.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: pixel });
  });
  await openLesson(page, lesson);
  await page.locator('.toc-step').nth(4).click();
  await page.locator('[data-vung-key="mat"]').click();
  assert.equal(await page.locator('.case-photo').count(), 1);
  assert.equal(await page.locator('.case-photo-caption dl > div').count(), 3);
  assert.equal(await page.locator('.case-photo-caption .review').count(), 1);
  const img = page.locator('.case-photo-covered img');
  assert.equal(await img.getAttribute('loading'), 'lazy');
  assert.match(await img.evaluate(el => getComputedStyle(el).filter), /blur/);
  const trigger = page.getByRole('button', { name: 'Xem ảnh · Kiểm thử chú thích' });
  await trigger.click();
  const modal = page.getByRole('dialog', { name: 'Ảnh ca thật' });
  await modal.waitFor();
  assert.equal(await modal.locator('img').evaluate(el => getComputedStyle(el).filter), 'none');
  await page.keyboard.press('Escape');
  assert.equal(await modal.count(), 0);
  assert.ok(await trigger.evaluate(el => el === document.activeElement));
  assert.ok(requested.some(url => url.endsWith('/fixture.png')));
  assert.ok(requested.every(url => !url.endsWith('/missing-license.png')));
  await page.getByRole('button', { name: 'Theo thể', exact: true }).click();
  assert.equal(await page.locator('.case-photo').count(), 1);
  await page.getByRole('button', { name: 'Mạn tính', exact: true }).click();
  assert.equal(await page.getByText('Chưa có ảnh ca thật').count(), 1);
  await page.unroute('**/du-lieu/L01.json');
  await page.unroute('**/anh-that/L01/*.png');
}

async function main() {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const px of [1280, 1440]) {
      const page = await makePage(browser, { width: px, height: 900 }, 'reduce');
      for (const lesson of lessons) await browseSlides(page, lesson);
      if (px === 1440) {
        await page.evaluate(() => localStorage.clear());
        await navigate(page);
        await gallery(page);
        await clinicalPhoto(page);
        console.log('PASS điều hướng, phím, mục lục, mô hình và linh kiện ảnh ca thật');
        await dose(page);
        await quiz(page);
        await page.goto(new URL('index.html', base).href);
        await page.waitForFunction(() => document.querySelector('#tien-do strong')?.textContent === '3/3');
      }
      await page.context().close();
    }
    const wide = await makePage(browser, { width: 1920, height: 1080 }, 'no-preference');
    for (const lesson of lessons) {
      await openLesson(wide, lesson);
      await layout(wide, lesson.ma + ' · màn rộng');
      await wide.keyboard.press('ArrowRight');
      enabledMotion ||= await wide.locator('.slide-card').evaluate(card => card.getAnimations().length > 0);
    }
    assert.ok(enabledMotion, 'Chuyển slide cần có hiệu ứng khi bật chuyển động');
    for (const [px, dest] of captureRoots) if (dest) assert.equal(captures.get(px), 38);
    assert.equal(slideCount, 76);
    console.log('PASS 76 lượt slide ở 1280 và 1440 px, 3 bài mở ở 1920 px, tối thiểu ' + (100 * minimumUse).toFixed(1) + '% bề ngang');
    console.log('Ảnh chụp ' + JSON.stringify(Object.fromEntries(captures)));
    assert.deepEqual(external, [], 'Request ngoài origin');
    assert.deepEqual(errors, [], 'Lỗi console');
    console.log('PASS ' + localRequests + ' request cục bộ, 0 request mạng ngoài, 0 lỗi console');
  } finally {
    await browser.close();
  }
}

if (process.env.SLIDE_KIEM_DOT_1 === '1') {
  main().catch(error => { console.error(error); process.exitCode = 1; });
} else {
  require('./trinh-duyet-dot-2.cjs');
}
