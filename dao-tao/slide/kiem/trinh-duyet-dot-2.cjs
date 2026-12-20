const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (['https:', 'http:'].includes(url.protocol) && url.origin !== base.origin) {
        outside.push(url.href);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(new URL('index.html', base).href);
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
      await page.goto(new URL('bai.html?bai='+ma,base).href);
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
      const scoring = await page.evaluate(bai => {
        const btns = document.querySelectorAll('.toc-step');
        btns[btns.length-1].click();
        const quiz=document.querySelector('.quiz');
        const bank=bai.cau_hoi.filter(q=>!q.on_tap&&!q.cho_duyet);
        const begin=[...quiz.querySelectorAll('button')].find(b=>b.textContent==='Bắt đầu');
        if (!begin) return { active:false, amount:bank.length };
        begin.click();
        return { active:true, amount:bank.length, question:quiz.querySelector('h3')?.textContent,
          uncertain:!!quiz.querySelector('.review') };
      },lesson);
      assert.equal(scoring.active,scoring.amount>0,ma);
      assert.ok(!scoring.uncertain,ma);
      if (scoring.amount>=5) {
        const checks = await page.evaluate(bai=>{
          const quiz=document.querySelector('.quiz');
          const click=t=>[...quiz.querySelectorAll('button')].find(b=>b.textContent===t)?.click();
          const scores=[];
          for (const target of [3,4]) {
            if (target===4) click('Làm lại');
            for(let index=0;index<5;index++) {
              const q=bai.cau_hoi.find(q=>q.de===quiz.querySelector('h3').textContent&&!q.cho_duyet&&!q.on_tap);
              if (!q) return ['Không nhận ra câu hỏi'];
              const right=index<target;
              const form=quiz.querySelector('form');
              if (q.dap_an_chu) form.querySelector('textarea').value=right?q.dap_an_chu:'Câu đối chiếu kiểm thử';
              else if(q.kieu==='ghep-cap') form.querySelectorAll('select').forEach((el,i)=>{el.value=right||i?q.cap[i][1]:q.cap[1][1]});
              else if(q.kieu==='bam-hinh') for(const val of right?q.dap_an:q.dap_an.slice(0,1)) form.querySelector('[data-vung="'+val+'"]').click();
              else if(q.kieu==='tinh-lieu') form.querySelectorAll('input').forEach((el,i)=>{el.value=q.dap_an[i]+Number(!right)});
              else form.querySelectorAll('input').forEach((el,i)=>{el.checked=(right?q.dap_an:[q.dap_an[0]===0?1:0]).includes(i)});
              form.requestSubmit();
              click(index===4?'Xem kết quả':'Câu tiếp');
            }
            scores.push([quiz.querySelector('[data-ket-qua]')?.dataset.ketQua,quiz.querySelector('h3').textContent]);
          }
          return scores;
        },lesson);
        assert.deepEqual(checks,[['3','Chưa qua bài'],['4','Đã qua bài']],ma);
        scored++;
      }

      if (lesson.tinh_lieu_nhan || lesson.tinh_lieu) {
        const results=await page.evaluate(b=>{
          const index=b.slide.findIndex(s=>['tinh-lieu','tinh-lieu-nhan'].includes(s.kieu));
          document.querySelectorAll('.toc-step')[index].click();
          const form=document.querySelector('.dose-form');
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
