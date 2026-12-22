const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const phienWeb = require('./phien-web.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const base = new URL(process.env.SLIDE_URL || 'http://127.0.0.1:8019/dao-tao/slide/');
const folder = path.join(__dirname, '..', 'du-lieu');
const catalog = JSON.parse(fs.readFileSync(path.join(folder, 'danh-muc.json'), 'utf8'));

async function main() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL === '' ? {} : { channel: process.env.CHROME_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await phienWeb(page.context(), base);
    let count = 0;
    for (const { ma } of catalog) {
      const { slide } = JSON.parse(fs.readFileSync(path.join(folder, ma + '.json'), 'utf-8'));
      if (!slide.some(item => item.anh?.length)) continue;
      await page.goto(new URL('bai.html?bai=' + ma, base).href, { waitUntil: 'domcontentloaded' });
      await page.locator('.toc-step').first().waitFor();
      for (const [index, item] of slide.entries()) {
        if (!item.anh?.length) continue;
        await page.locator('.toc-step').nth(index).click();
        const images = page.locator('.slide-body .case-photo img[data-anh-tep]');
        assert.equal(await images.count(), item.anh.length, ma + ' slide ' + (index + 1));
        for (const [position, asset] of item.anh.entries()) {
          const image = images.nth(position);
          assert.equal(await image.getAttribute('data-anh-tep'), asset.tep);
          if (item.anh.length > 1) await page.locator('.case-photo-thumb').nth(position).click();
          await image.scrollIntoViewIfNeeded();
          await image.evaluate(el => el.decode());
          assert.ok(await image.isVisible(), asset.tep);
          if (asset.benh_tich) {
            assert.match(await image.evaluate(el => getComputedStyle(el).filter), /blur\(/, asset.tep);
          }
          count++;
        }
      }
    }
    assert.equal(count, 65, 'Số ảnh đã được duyệt phạm vi');
    console.log('PASS 65/65 thẻ ảnh hiện và nạp được trên đúng slide');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
