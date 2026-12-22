const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const base = new URL(process.env.SLIDE_URL || 'http://127.0.0.1:8019/dao-tao/slide/');
const folder = path.join(__dirname, '..', 'du-lieu');
const read = name => JSON.parse(fs.readFileSync(path.join(folder, name + '.json'), 'utf-8'));
const catalog = read('danh-muc');
const ids = process.argv.length > 2 ? process.argv.slice(2) : catalog.map(item => item.ma);
const shot = {
  L05: 'Tình huống', L12: 'Bệnh tích và tư liệu', G08: 'Bệnh tích và tư liệu',
  SP01: 'Ảnh và quy cách', N3: 'Sáu ô phải tìm trên nhãn', K02: 'Dấu hiệu',
};
const samples = new Set(['N1', 'L01', 'SP05']);
const secretNote = /\[(?:kiến thức chung|sheet|dòng\b|lịch gà|phác đồ gà|plan\.md)/iu;

function checkSchema(bai) {
  const plain = bai.slide.filter(slide => slide.kieu === 'noi-dung');
  assert.ok(plain.length <= bai.slide.length / 3, bai.ma + ' tỷ lệ chữ trơn');
  for (const slide of plain) {
    assert.ok(slide.dong.join(' ').trim().split(/\s+/).length >= 12, bai.ma + ' ' + slide.tieu_de);
  }
  for (const slide of bai.slide.filter(slide => slide.kieu === 'dau-hieu-theo-vung')) {
    const grouped = Map.groupBy(slide.vung, item => item.ma);
    assert.ok(grouped.size >= 3, bai.ma + ' số vùng');
    for (const [region, list] of grouped) {
      assert.ok(list.map(item => item.mo_ta).join(' ').trim().split(/\s+/).length < 30, bai.ma + ' ' + region);
    }
  }
  if (!samples.has(bai.ma) && /^[LG]/.test(bai.ma)) {
    assert.ok(bai.slide.length >= 10 && bai.slide.length <= 14, bai.ma);
  }
  if (/^SP/.test(bai.ma)) assert.ok(bai.slide.length >= 7 && bai.slide.length <= 10, bai.ma);
}

async function course(page) {
  await page.goto(new URL('index.html', base).href);
  await page.locator('.course-card').first().waitFor();
  assert.equal(await page.locator('.course-card').count(), 56);
  const thumbnails = await page.locator('.course-card img').evaluateAll(images => Promise.all(images.map(async img => {
    img.loading = 'eager';
    await img.decode();
    return img.naturalWidth;
  })));
  assert.equal(thumbnails.length, 56);
  assert.ok(thumbnails.every(width => width > 0));
  await page.getByRole('searchbox', { name: 'Tìm bài học' }).fill('oxytetra');
  assert.equal(await page.locator('.course-card').count(), 1);
  assert.equal(await page.locator('.course-card').getAttribute('data-bai'), 'SP05');
  await page.getByRole('searchbox', { name: 'Tìm bài học' }).fill('ta lon chau phi');
  assert.equal(await page.locator('.course-card').getAttribute('data-bai'), 'L12');
  await page.getByRole('combobox', { name: 'Lọc nhóm bài' }).selectOption('G');
  assert.equal(await page.locator('.course-card').count(), 0);
  await page.getByRole('searchbox', { name: 'Tìm bài học' }).fill('');
  assert.equal(await page.locator('.course-card').count(), 12);
  await page.getByRole('combobox', { name: 'Lọc nhóm bài' }).selectOption('SP');
  assert.equal(await page.locator('.course-card').count(), 19);
}

async function cardResults(page) {
  return page.evaluate(() => {
    const toc = [...document.querySelectorAll('.toc-step')];
    const stage = document.querySelector('.slide-body');
    const failures = [];
    const marker = /\[(?:kiến thức chung|sheet|dòng\b|lịch gà|phác đồ gà|plan\.md)/iu;
    function test(index) {
      if (marker.test(document.body.innerText)) failures.push([index, 'ghi chú hiện']);
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) failures.push([index, 'tràn trang']);
      if ([...stage.querySelectorAll('table,.slide-columns,.switch-panel,.animal-keys,.dose-form')].some(el =>
        el.scrollWidth > el.clientWidth + 2)) failures.push([index, 'tràn khung']);
      const boxes = [...stage.querySelectorAll('.animal-pin')].map(el => el.getBoundingClientRect());
      if (boxes.some((a, i) => boxes.slice(i + 1).some(b =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1))) failures.push([index, 'chấm đè nhau']);
      const text = [];
      const walk = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const item = walk.currentNode;
        if (!item.textContent.trim() || item.parentElement.closest('[hidden]')) continue;
        const range = document.createRange();
        range.selectNodeContents(item);
        for (const box of range.getClientRects()) if (box.width > 0 && box.height > 0) text.push(box);
      }
      if (text.some((a, i) => text.slice(i + 1).some(b =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) * .4))) {
        failures.push([index, 'chữ đè nhau']);
      }
    }
    toc.forEach((step, i) => {
      step.click();
      test(i + 1);
      const checked = new WeakSet();
      for (let n = 0; n < 45; n++) {
        const button = [...stage.querySelectorAll('.switcher button')].find(el => !checked.has(el));
        if (!button) break;
        checked.add(button);
        button.click();
        test(i + 1);
      }
    });
    return { count: toc.length, failures };
  });
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  const errors = [];
  const outside = [];
  let count = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (['https:', 'http:'].includes(url.protocol) && url.origin !== base.origin) {
        outside.push(url.href);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    if (ids.length === 56) await course(page);
    for (const ma of ids) {
      const bai = read(ma);
      checkSchema(bai);
      await page.goto(new URL('bai.html?bai=' + ma, base).href);
      await page.locator('.toc-step').first().waitFor();
      for (const width of [1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const result = await cardResults(page);
        count += result.count;
        assert.equal(result.count, bai.slide.length, ma);
        assert.deepEqual(result.failures, [], ma + ' ' + width);
      }
      const enough = bai.cau_hoi.filter(q => !q.cho_duyet && !q.on_tap).length >= 5;
      const toc = page.locator('.toc-step');
      await toc.last().click();
      assert.equal(await page.getByRole('button', { name: 'Bắt đầu', exact: true }).count(), Number(enough), ma);
      if (!enough) assert.ok(await page.getByText('Bài này chưa có bài kiểm tra', { exact: true }).isVisible(), ma);
      for (const mode of ['Bắt đầu', 'Ôn tập không tính điểm']) {
        const button = page.getByRole('button', { name: mode, exact: true });
        if (await button.count()) {
          await button.click();
          assert.doesNotMatch(await page.locator('.slide-body').innerText(), secretNote, ma);
          break;
        }
      }
      if (shot[ma] && process.env.SLIDE_CHUP_1440) {
        const index = bai.slide.findIndex(slide => slide.tieu_de === shot[ma]);
        assert.ok(index >= 0, ma);
        await toc.nth(index).click();
        await page.locator('.slide-body img').evaluateAll(async images => {
          for (const image of images) {
            image.loading = 'eager';
            await image.decode();
          }
        });
        fs.mkdirSync(process.env.SLIDE_CHUP_1440, { recursive: true });
        await page.screenshot({
          path: path.join(process.env.SLIDE_CHUP_1440, ma + '.png'),
          fullPage: true, animations: 'disabled', scale: 'css',
        });
      }
    }
    assert.deepEqual(errors, [], 'Console');
    assert.deepEqual(outside, [], 'Mạng ngoài');
    console.log('PASS ' + ids.length + ' bài, ' + count + ' lượt slide 1280/1440 px, 0 ghi chú hiện, 0 tràn/đè chữ, 0 lỗi console/mạng ngoài');
    if (ids.length === 56) console.log('PASS 56/56 hình đại diện, tìm theo tên và lọc nhóm');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
