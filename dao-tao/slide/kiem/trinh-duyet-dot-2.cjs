const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const phienWeb = require('./phien-web.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const base = new URL(process.env.SLIDE_URL || 'http://127.0.0.1:8019/dao-tao/slide/');
const folder = path.join(__dirname, '..', 'du-lieu');
const read = name => JSON.parse(fs.readFileSync(path.join(folder, name + '.json'), 'utf8'));
const catalog = read('danh-muc');
const ids = process.argv.length > 2 ? process.argv.slice(2) : catalog.map(x => x.ma);
const edges = read('lien-ket');
const errors = [];
const outside = [];

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let checked = 0;
  let doseCases = 0;
  let scored = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await context.route(url => ['https:', 'http:'].includes(url.protocol) && url.origin !== base.origin, route => {
      outside.push(route.request().url());
      return route.abort();
    });
    await phienWeb(context, base);
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(new URL('index.html', base).href, { waitUntil: 'domcontentloaded' });
    await page.locator('.course-card').first().waitFor();
    assert.equal(await page.locator('.course-card').count(), catalog.length);
    const actualGraph = await page.locator('#ban-do').evaluate((map) => {
      const choose=map.querySelector('[aria-label="Bài trong bản đồ"]');
      const result={};
      for (const option of choose.options) {
        choose.value=option.value;
        choose.dispatchEvent(new Event('change'));
        result[option.value]=Array.from(map.querySelectorAll('a'),a=>new URL(a.href).searchParams.get('bai')).sort();
      }
      return result;
    });
    const expectedGraph={};
    const available=new Set(catalog.map(c=>c.ma));
    for (const {benh,ma} of edges.filter(e=>available.has(e.benh)&&available.has(e.ma))) {
      (expectedGraph[benh]??=[]).push(ma);
      (expectedGraph[ma]??=[]).push(benh);
    }
    Object.values(expectedGraph).forEach(list=>list.sort());
    assert.deepEqual(actualGraph,expectedGraph);

    for (const ma of ids) {
      const lesson=read(ma);
      assert.ok(await page.locator('#lo-trinh a[href$="?bai='+ma+'"]').count() || page.url().includes('bai.html'), ma);
      await page.goto(new URL('bai.html?bai='+ma,base).href, { waitUntil: 'domcontentloaded' });
      await page.locator('.slide-card h2').waitFor();
      assert.equal(await page.locator('h1').innerText(),lesson.ten);
      for (const px of [1280,1440]) {
        await page.setViewportSize({ width:px, height:900 });
        const result = await page.evaluate(() => {
          const steps=[...document.querySelectorAll('.toc-step')];
          const failures=[];
          const stage=document.querySelector('.slide-body');
          function check(index) {
            if (document.documentElement.scrollWidth > document.documentElement.clientWidth) failures.push([index,'tràn trang']);
            if ([...stage.querySelectorAll('table,.slide-columns,.animal-keys,.dose-form')].some(el=>el.scrollWidth > el.clientWidth+2)) failures.push([index,'tràn khung']);
            const text=[];
            const walk=document.createTreeWalker(stage,NodeFilter.SHOW_TEXT);
            while(walk.nextNode()) {
              const item=walk.currentNode;
              if(!item.textContent.trim() || item.parentElement.closest('[hidden]')) continue;
              const range=document.createRange();
              range.selectNodeContents(item);
              for(const box of range.getClientRects()) if(box.width>0 && box.height>0) text.push(box);
            }
            if (text.some((a,i)=>text.slice(i+1).some(b=>
              Math.min(a.right,b.right)-Math.max(a.left,b.left)>3 &&
              Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>Math.min(a.height,b.height)*.4))) failures.push([index,'chữ đè nhau']);
            const boxes=[...stage.querySelectorAll('.animal-pin')].map(el=>el.getBoundingClientRect());
            if (boxes.some((a,i)=>boxes.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1))) failures.push([index,'chấm đè nhau']);
          }
          steps.forEach((step,i)=>{
            step.click(); check(i+1);
            const switches=[...stage.querySelectorAll('.switcher button')];
            for (const choice of switches) { if (choice.isConnected) { choice.click(); check(i+1); } }
          });
          return { count:steps.length,failures };
        });
        assert.equal(result.count,lesson.slide.length,ma);
        assert.deepEqual(result.failures,[],ma+' '+px);
        checked+=result.count;
      }
      await page.locator('.toc-step').last().click();
      const quiz = page.locator('.quiz');
      const button = name => quiz.getByRole('button', { name, exact: true });
      const begin = button('Bắt đầu');
      const retry = button('Chưa lưu được, bấm để thử lại');
      async function doiMayChu(element) {
        for (let i = 0; i < 3; i++) {
          await element.or(retry).first().waitFor();
          if (await element.isVisible()) return;
          await retry.click();
        }
        await element.waitFor();
      }
      const bank = lesson.cau_hoi.filter(q => !q.on_tap && !q.cho_duyet);
      assert.equal(await begin.count(), Number(bank.length >= 5), ma);
      if (bank.length >= 5) {
        for (const target of [3, 4]) {
          await (target === 3 ? begin : button('Làm lại')).evaluate(el => el.click());
          for (let index = 0; index < 5; index++) {
            const head = quiz.locator('h3');
            await doiMayChu(quiz.locator('form'));
            await head.waitFor();
            assert.equal(await quiz.locator('.review').count(), 0, ma);
            const prompt = await head.innerText();
            const question = bank.find(q => q.de === prompt);
            assert.ok(question, ma + ' ' + prompt);
            await quiz.locator('form').evaluate((form, { q, right }) => {
              if (q.cap) {
                const pairs = new Map(q.cap);
                form.querySelectorAll('select').forEach((el, i) => {
                  const answer = pairs.get(el.getAttribute('aria-label').slice('Ghép với '.length));
                  el.value = right || i ? answer : [...el.options].find(o => o.value && o.value !== answer).value;
                });
              } else if (q.kieu === 'bam-hinh') {
                const good = q.dap_an;
                if (right) for (const val of good) form.querySelector('[data-vung="' + val + '"]').click();
                else form.querySelector('[data-vung]:not([data-vung="' + good[0] + '"])').click();
              } else if (q.truong) {
                form.querySelectorAll('input').forEach((el, i) => { el.value = q.dap_an[i] + Number(!right); });
              } else {
                const choices = q.lua_chon ?? ['Đúng', 'Sai'];
                const correct = new Set(q.dap_an.map(i => choices[i]));
                const inputs = [...form.querySelectorAll('.quiz-choice input')];
                const text = input => input.parentElement.lastChild.textContent;
                if (right) inputs.forEach(input => { input.checked = correct.has(text(input)); });
                else inputs.find(input => !correct.has(text(input))).checked = true;
              }
              form.requestSubmit();
            }, { q: question, right: index < target });
            const next = button(index === 4 ? 'Xem kết quả' : 'Câu tiếp');
            await doiMayChu(next);
            await next.evaluate(el => el.click());
          }
          const result = quiz.locator('[data-ket-qua]');
          await doiMayChu(result);
          assert.equal(await result.getAttribute('data-ket-qua'), String(target), ma);
          assert.equal(await quiz.locator('h3').innerText(), target === 4 ? 'Đã qua bài' : 'Chưa qua bài', ma);
        }
        scored++;
      }

      if (lesson.tinh_lieu_nhan || lesson.tinh_lieu) {
        const results=await page.evaluate(b=>{
          const doseBlock = slide => (slide.khoi ?? [slide]).find(part =>
            ['tinh-lieu', 'tinh-lieu-nhan'].includes(part.kieu));
          const index = b.slide.findIndex(doseBlock);
          const block = doseBlock(b.slide[index]);
          document.querySelectorAll('.toc-step')[index].click();
          const stage = document.querySelector('.slide-body');
          if (!stage.querySelector('.dose-form')) {
            [...stage.querySelectorAll('.switcher button')].find(button => button.textContent === block.tieu_de)?.click();
          }
          const form = stage.querySelector('.dose-form');
          if (!form) throw new Error(b.ma + ': không tìm thấy máy tính liều');
          const [count,weight]=form.querySelectorAll('input[type=number]');
          return [10,25,60].map(kg=>{
            count.value=2;
            weight.value=kg;
            form.requestSubmit();
            if (b.tinh_lieu_nhan) {
              const group=b.tinh_lieu_nhan.nhom[0];
              return [document.querySelector('[data-luong]').dataset.luong.split(',').map(Number),
                [2*kg*group.luong/group.kg_max,2*kg*group.luong/group.kg_min]];
            }
            return [document.querySelector('[data-moi-ngay]').dataset.moiNgay.split(',').map(Number),
              b.tinh_lieu.nhom[0].gam.map(g=>2*kg*g/b.tinh_lieu.moc_kg)];
          });
        },lesson);
        for(const [got,expect] of results) { assert.deepEqual(got,expect,ma); doseCases++; }
      }
      await page.waitForTimeout(60);
    }
    assert.deepEqual(outside,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS', ids.length, 'bài,', checked, 'lượt slide 1280/1440 px,', scored,'bài đủ 5 câu kiểm 3/5 và 4/5,',doseCases,'ca liều, 0 lỗi console/mạng ngoài');
  } finally {
    await browser.close();
  }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
