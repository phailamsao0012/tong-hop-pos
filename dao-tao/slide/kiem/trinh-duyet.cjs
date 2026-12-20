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
let maxWords = 0;

async function makePage(browser, viewport, reducedMotion) {
  const context = await browser.newContext({ viewport, reducedMotion, hasTouch: viewport.width === 360 });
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

async function contentLength(page, label) {
  const words = await page.locator('.slide-body').evaluate(body => {
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const chunks = [];
    while (walk.nextNode()) {
      const text = walk.currentNode;
      if (!text.parentElement.closest('button, label, figcaption, .review')) chunks.push(text.textContent);
    }
    return (chunks.join(' ').match(/[\p{L}\p{N}]+(?:[.,/–-][\p{L}\p{N}]+)*/gu) || []).length;
  });
  assert.ok(words <= 60, label + ' có ' + words + ' từ trong thân slide');
  maxWords = Math.max(maxWords, words);
}

async function openLesson(page, lesson) {
  await page.goto(new URL('bai.html?bai=' + lesson.ma, base).href);
  await page.locator('.slide-card h2').waitFor();
  assert.equal(await page.locator('h1').innerText(), lesson.ten);
}

async function browseSlides(page, lesson, px) {
  await openLesson(page, lesson);
  for (const slide of lesson.slide) {
    assert.equal(await page.locator('.slide-card h2').innerText(), slide.tieu_de);
    await width(page, px, lesson.ma + ' ' + slide.tieu_de);
    if (px === 360) await contentLength(page, lesson.ma + ' ' + slide.tieu_de);
    assert.equal(await page.getByText('Chờ duyệt chuyên môn', { exact: true }).count(), Number(Boolean(slide.cho_duyet)));
    const toggles = page.locator('.switcher button');
    for (let i = 0; i < await toggles.count(); i++) {
      await toggles.nth(i).click();
      await width(page, px, lesson.ma + ' ' + slide.tieu_de + ' phần ' + i);
      if (px === 360) await contentLength(page, lesson.ma + ' ' + slide.tieu_de + ' phần ' + i);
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
    await page.getByRole('button', { name: 'Tính liều' }).click();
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
    for (const value of values) await page.locator('.quiz-choice input[value="' + value + '"]').check();
  }
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  assert.equal(await page.locator('.quiz-feedback [role="status"]').innerText(), good ? 'Đúng' : 'Chưa đúng');
  assert.ok((await page.locator('.quiz-feedback').innerText()).includes(question.giai_thich));
  await width(page, 360, 'Phản hồi ' + question.kieu);
}

async function attempt(page, lesson, mistakes) {
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const text = await page.locator('.quiz h3').innerText();
    const question = lesson.cau_hoi.find(q => q.de === text);
    assert.ok(question, text);
    seen.push(text);
    await width(page, 360, 'Câu hỏi ' + question.kieu);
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

async function main() {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const mobile = await makePage(browser, { width: 360, height: 800 }, 'reduce');
    await mobile.goto(new URL('index.html', base).href);
    await mobile.locator('.course-card').last().waitFor();
    assert.equal(await mobile.locator('.course-card').count(), 3);
    await width(mobile, 360, 'Trang khoá học');
    await mobile.getByRole('button', { name: 'OXYTETRA 50', exact: true }).tap();
    await mobile.locator('#ban-do').getByRole('link', { name: 'Mở bài Mycos' }).click();
    await mobile.locator('.slide-card h2').waitFor();
    assert.equal(await mobile.locator('h1').innerText(), 'Mycos');
    await mobile.locator('.quiet-link').click();

    for (const lesson of lessons) {
      await mobile.locator('.course-card[data-bai="' + lesson.ma + '"] h2 a').click();
      await mobile.locator('.slide-card h2').waitFor();
      await browseSlides(mobile, lesson, 360);
      await mobile.locator('.quiet-link').click();
    }

    await mobile.goto(new URL('index.html', base).href);
    await mobile.getByRole('button', { name: 'Mycos', exact: true }).tap();
    await mobile.locator('#ban-do').getByRole('link', { name: 'Mở bài OXYTETRA 50' }).click();
    await mobile.waitForURL('**/bai.html?bai=SP05');

    await openLesson(mobile, lessons[1]);
    await mobile.evaluate(() => localStorage.setItem('megatech-bai:L01', '{"slide":9}'));
    await mobile.reload();
    await mobile.locator('.slide-body').getByRole('link', { name: 'OXYTETRA 50' }).click();
    await mobile.waitForURL('**/bai.html?bai=SP05');
    await mobile.evaluate(() => localStorage.setItem('megatech-bai:SP05', '{"slide":2}'));
    await mobile.reload();
    await mobile.locator('.slide-body').getByRole('link', { name: 'Mycos (L01)' }).click();
    await mobile.waitForURL('**/bai.html?bai=L01');

    await mobile.evaluate(() => localStorage.setItem('megatech-bai:N1', '{"slide":0}'));
    await openLesson(mobile, lessons[0]);
    await mobile.keyboard.press('ArrowRight');
    assert.equal(await mobile.locator('.count').innerText(), '2 / 12');
    await mobile.reload();
    assert.equal(await mobile.locator('.count').innerText(), '2 / 12');
    await mobile.locator('.slide-card').evaluate(card => {
      const touch = x => new Touch({ identifier: 1, target: card, clientX: x, clientY: 110 });
      card.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(250)] }));
      card.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(120)] }));
    });
    assert.equal(await mobile.locator('.count').innerText(), '3 / 12');

    await openLesson(mobile, lessons[1]);
    await mobile.evaluate(() => localStorage.setItem('megatech-bai:L01', '{"slide":4}'));
    await mobile.reload();
    await mobile.keyboard.press('Tab');
    for (const pin of await mobile.locator('.animal-pin').all()) {
      await pin.focus();
      assert.equal(await pin.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle), 'solid');
      await mobile.keyboard.press('Enter');
      assert.equal(await pin.getAttribute('aria-pressed'), 'true');
      await width(mobile, 360, 'Vùng cơ thể');
    }
    assert.equal(await mobile.evaluate(() => document.getAnimations().length), 0);
    await mobile.evaluate(() => localStorage.setItem('megatech-bai:SP05', '{"slide":0}'));
    await openLesson(mobile, lessons[2]);
    for (const label of ['Mặt sau', 'Góc nghiêng', 'Mặt trước']) {
      await mobile.getByRole('button', { name: label }).click();
      assert.match(await mobile.locator('.product-stage img').getAttribute('alt'), new RegExp(label));
    }
    assert.equal(modelRequests, 0);
    await mobile.getByRole('button', { name: 'Xoay 3D' }).click();
    await mobile.waitForFunction(() => document.querySelector('model-viewer')?.loaded === true, null, { timeout: 30000 });
    assert.equal(modelRequests, 1);
    await width(mobile, 360, 'Mô hình 3D');
    await mobile.getByRole('button', { name: 'Mặt sau' }).click();
    assert.match(await mobile.locator('model-viewer').getAttribute('camera-orbit'), /180deg/);
    await mobile.getByRole('button', { name: 'Xem ảnh studio' }).click();
    assert.equal(await mobile.locator('model-viewer').count(), 0);
    console.log('PASS điều hướng và mô hình tải khi bấm');
    await dose(mobile);
    await quiz(mobile);
    await mobile.goto(new URL('index.html', base).href);
    await mobile.waitForFunction(() => document.querySelector('#tien-do strong')?.textContent === '3/3');
    const desktop = await makePage(browser, { width: 1280, height: 900 }, 'no-preference');
    for (const lesson of lessons) await browseSlides(desktop, lesson, 1280);
    console.log('PASS ' + slideCount + ' lượt slide ở 360 và 1280 px, thân slide tối đa ' + maxWords + ' từ');
    assert.deepEqual(external, [], 'Request ngoài origin');
    assert.deepEqual(errors, [], 'Lỗi console');
    console.log('PASS ' + localRequests + ' request cục bộ, 0 request mạng ngoài, 0 lỗi console');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
