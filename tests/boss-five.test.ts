// Báo cáo sếp 5 ảnh (anh Vũ 27/11/2026: "gửi 4 ảnh, 1 ảnh sale, 1 ảnh cskh, 1 ảnh mkt, 1 ảnh tổng quan, nếu được thêm vận đơn nữa").
// Số ảo của thế giới demo; không có số thật, tên người thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { saveContact } from '../lib/zalo/zalo-work';
import { BOSS_FIVE_KEY, BOSS_PAGES, bossImages, type BossData } from '../lib/zalo/boss-report';

const vn = (s: string) => Date.parse(`${s}+07:00`);
const blank = (day: string, hour: string, morning: boolean): BossData => ({ day, until: morning ? null : `${Number(hour)}h`, title: 't', range: 'r', company: { net: 0, orders: 0, yesterday: 0 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, base: 0, closed: 0, prevBase: 0, prevClosed: 0, packed: 0, returned: 0, cancelled: 0, teams: [], people: [] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, orders: 0, prevOrders: 0, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 0 }, leads: 0, monthLeads: 0, leadsGoal: null, cost: 0, teams: [], people: [] },
  pos: [], ship: { packed: 0, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 });

void test('5 ảnh: thứ tự Tổng quan, Sale, CSKH, MKT, Vận đơn; chưa bật thì 2 ảnh kiểu cũ', () => {
  // Ảnh Vận đơn chỉ có trong lượt 17h (ý sếp 05/12/2026); mốc khác 4 ảnh, gửi thử (allPages) vẫn đủ 5.
  const noon = bossImages(blank('2026-11-27', '12', false), true);
  assert.deepEqual(noon.map((x) => x.img.page), ['tong', 'sale', 'cskh', 'mkt']);
  assert.deepEqual(noon.slice(1).map((x) => x.text.slice(0, 3)), ['2/4', '3/4', '4/4']);
  assert.equal(bossImages(blank('2026-11-27', '12', false), true, undefined, true).length, 5);
  const d = blank('2026-11-27', '17', false);
  const five = bossImages(d, true);
  assert.deepEqual(five.map((x) => x.img.page), ['tong', 'sale', 'cskh', 'mkt', 'vandon']);
  assert.match(five[0].text, /Báo cáo tổng quan/);
  assert.deepEqual(five.slice(1).map((x) => x.text.slice(0, 3)), ['2/5', '3/5', '4/5', '5/5']);
  assert.equal(new Set(five.map((x) => x.label)).size, 5, 'nhãn hàng chờ gửi lại khác nhau');
  const old = bossImages(d, false);
  assert.deepEqual(old.map((x) => [x.img.part, x.img.page]), [[1, undefined], [2, undefined]]);
});

void test('ảnh CSKH: tiền đơn cũ âm ghi một dấu trừ, không ghi "+−"', async () => {
  const { BossImageView } = await import('../app/zalo-boss-image');
  const d = blank('2026-10-27', '17', false), p = (name: string, net: number) => ({ name, team: 'Team ảo', net: 1e6, orders: 1, base: 0, closed: 0, old: { orders: 1, net } });
  d.cskh = { ...d.cskh, old: { orders: 2, net: 27e5 }, people: [p('NV ảo a', 3e6), p('NV ảo b', -3e5)] };
  const html = renderToStaticMarkup(React.createElement(BossImageView, { img: bossImages(d, true)[2].img }));
  assert.ok(html.includes('+3 tr') && html.includes('−300k') && !html.includes('+−'));
});

void test('5 ảnh vẽ được với số demo và số rỗng; chiều cao đủ cho số dòng; tổng POS ảnh Tổng quan = doanh thu công ty', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const { BossImageView, bossImageHeight } = await import('../app/zalo-boss-image');
    const d = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00:00'), db);
    assert.equal(d.pos.reduce((a, p) => a + p.net, 0), d.company.net);
    for (const data of [d, blank('2026-10-16', '17', false)]) {
      for (const { img } of bossImages(data, true)) {
        const html = renderToStaticMarkup(React.createElement(BossImageView, { img }));
        const label = BOSS_PAGES.find((p) => p.page === img.page)!.label;
        assert.ok(html.includes(label === 'Tổng quan' ? 'Tổng quan' : label), `${img.page}: có tiêu đề`);
        assert.ok(bossImageHeight(img) > 600 && bossImageHeight(img) < 4000, `${img.page}: chiều cao ${bossImageHeight(img)}`);
      }
    }
    // Ảnh Vận đơn 17h: số cả tháng theo dự án × Sale / CSKH, có dòng Tổng cộng; tổng đơn khớp bảng theo hãng.
    const ship = bossImages(d, true)[4].img, shipHtml = renderToStaticMarkup(React.createElement(BossImageView, { img: ship }));
    assert.ok(d.ship.byPos, 'có số theo dự án');
    assert.match(shipHtml, /THEO DỰ ÁN/); assert.match(shipHtml, /Tổng cộng/); assert.match(shipHtml, /TỔNG CẢ THÁNG/);
    assert.equal(d.ship.byPos.total.total, (d.ship.month ?? []).reduce((a, r) => a + r.orders, 0));
    assert.equal(d.ship.byPos.total.total, d.ship.byPos.total.sale + d.ship.byPos.total.cskh + d.ship.byPos.total.other);
    assert.equal(d.ship.byPos.total.other, d.ship.byPos.other.reduce((a, g) => a + g.orders, 0), 'Khác gồm: cộng các nhóm = cột Khác');
    // Ảnh mốc khác 17h ghi "Ảnh n/4".
    const at12 = await bossReportData('2026-10-16', '12', false, vn('2026-10-16T12:00:00'), db);
    assert.match(renderToStaticMarkup(React.createElement(BossImageView, { img: bossImages(at12, true)[1].img })), /Ảnh 2\/4\./);
    assert.match(renderToStaticMarkup(React.createElement(BossImageView, { img: bossImages(d, true)[1].img })), /Ảnh 2\/5\./);
    // Ảnh Sale có bảng theo team và top người khi có số; nhiều dòng thì cao hơn ảnh rỗng.
    const sale = bossImages(d, true)[1].img, empty = bossImages(blank('2026-10-16', '17', false), true)[1].img;
    const html = renderToStaticMarkup(React.createElement(BossImageView, { img: sale }));
    assert.match(html, /SALE THEO TEAM/); assert.match(html, /TOP 5 SALE/);
    assert.ok(bossImageHeight(sale) >= bossImageHeight(empty));
    // Ảnh kiểu cũ vẫn vẽ (ảnh đang chờ gửi lại sau khi đổi bản).
    for (const { img } of bossImages(d, false)) assert.ok(renderToStaticMarkup(React.createElement(BossImageView, { img })).length > 100);
  } finally { raw.close(); }
});

void test('CSKH đơn chốt hôm qua = số đơn chốt của báo cáo cùng giờ hôm trước (trước 12/12/2026 luôn 0 nên ô ghi "–")', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const d15 = await bossReportData('2026-10-15', '17', false, vn('2026-10-15T17:00:00'), db);
    const d16 = await bossReportData('2026-10-16', '17', false, vn('2026-10-16T17:00:00'), db);
    assert.ok(d15.cskh.orders > 0, 'số demo có đơn CSKH');
    assert.equal(d16.cskh.prevOrders, d15.cskh.orders);
  } finally { raw.close(); }
});

void test('gửi thử 5 ảnh chỉ cho một người ("to"), sếp không nhận; bật BOSS_FIVE_KEY thì lịch gửi sếp 5 ảnh', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  const boss = await saveContact(db, { name: 'Sếp demo', kind: 'boss' });
  // Người nhận thử: một liên hệ không phải sếp (leader ảo, đủ trường hợp lệ như tests/zalo-tick.test.ts).
  const owner = await saveContact(db, { name: 'Leader demo', kind: 'leader', team_id: 'team-demo', team_name: 'Team demo', dept: 'sale' });
  raw.prepare('UPDATE zalo_contacts SET chat_id=id').run();
  // Ca này soi từng ảnh rời: tắt ghép ảnh (ghép kiểm ở tests/zalo-gop.test.ts).
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_gop_v1','{\"on\":false}','2026-10-27T00:00:00Z')").run();
  const photos: { chat: string; caption: string }[] = [];
  const sendPhoto = async (chat: string, _url: string, caption: string) => { photos.push({ chat, caption }); return true; };
  const send = async () => {};
  const bossData = async (day: string, hour: string, morning: boolean) => blank(day, hour, morning);
  const { sendBossReportNow, maybeZaloTick } = await import('../lib/zalo/zalo-tick');
  const out = await sendBossReportNow(db, '2026-11-27', '12', { sendPhoto, send, bossData, five: true, to: owner.id });
  assert.equal(out.length, 5);
  assert.ok(photos.every((p) => p.chat === owner.id), 'chỉ người được gửi thử');
  assert.ok(!photos.some((p) => p.chat === boss.id));
  assert.equal(new Set(photos.map((p) => p.chat)).size, 1, 'không liên hệ nào khác nhận');
  // Chưa bật: gửi ngay cho sếp vẫn 2 ảnh.
  photos.length = 0;
  assert.equal((await sendBossReportNow(db, '2026-11-27', '12', { sendPhoto, send, bossData })).length, 2);
  // Chưa bật khoá: lịch 12h gửi sếp 2 ảnh kiểu cũ.
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('zalo_tick_v1','{\"morningTest\":\"anh-1\"}','2026-11-27T00:00:00Z')").run();
  const snapshot = async () => ({ total: 0, orders: 0, people: {} });
  photos.length = 0;
  await maybeZaloTick(vn('2026-11-27T12:00:00'), { db, send, sendPhoto, bossData, snapshot });
  assert.equal(photos.filter((p) => p.chat === boss.id).length, 2, 'chưa bật: 2 ảnh');
  // Bật khoá: lịch 17h gửi sếp 5 ảnh.
  raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?, '1', '2026-11-27T00:00:00Z')").run(BOSS_FIVE_KEY);
  photos.length = 0;
  await maybeZaloTick(vn('2026-11-27T17:00:00'), { db, send, sendPhoto, bossData, snapshot });
  const toBoss = photos.filter((p) => p.chat === boss.id);
  assert.equal(toBoss.length, 5);
  assert.match(toBoss[4].caption, /^5\/5 · Vận đơn/);
  raw.close();
});

void test('số new theo POS (04/12/2026): ảnh MKT ghi dòng nhỏ dưới số new và ô SỐ NEW, chú thích mã POS; bỏ cột DT đã nhận; số ảo', async () => {
  const { leadsSplit, leadsSplitText, BOSS_YESTERDAY_PAGES } = await import('../lib/zalo/boss-report');
  const { BossImageView, bossImageHeight } = await import('../app/zalo-boss-image');
  // Chỉ POS có số, nhiều trước.
  const split = leadsSplit([{ code: 'GENTA', n: 30 }, { code: 'APEX', n: 0 }, { code: 'HH2', n: 10 }, { code: 'MYCOS', n: 60 }]);
  assert.deepEqual(split.map((x) => x.code), ['MYCOS', 'GENTA', 'HH2']);
  assert.equal(leadsSplitText(split), 'MYCOS 60 · GENTA 30 · HH2 10');
  assert.equal(leadsSplitText(undefined), '');
  const base = blank('2026-12-04', '12', false);
  const team = { name: 'Team ảo', cost: 1_000_000, newNet: 5_000_000, leads: 90, closed: 40, leadsGoal: null, monthLeads: 900, receivedNet: 777_000_000 };
  const plain: BossData = { ...base, mkt: { ...base.mkt, leads: 90, teams: [team] } };
  const withPos: BossData = { ...base, mkt: { ...base.mkt, leads: 90, leadsByPos: split, teams: [{ ...team, leadsByPos: split }] } };
  const page = (d: BossData) => bossImages(d, true).find((x) => x.img.page === 'mkt')!.img;
  const html = renderToStaticMarkup(React.createElement(BossImageView, { img: page(withPos) }));
  assert.ok(!html.includes('DT đã nhận') && !html.includes('777 tr'), 'bỏ cột DT đã nhận');
  // Mã POS dài hơn từ 07/12/2026 (GENTA, MYCOS) nên dòng có thể xuống dòng: kiểm từng mục có ở cả 2 chỗ.
  for (const part of ['MYCOS 60', 'GENTA 30', 'HH2 10']) assert.equal(html.split(part).length - 1, 2, `${part}: dưới số new của team và dưới ô SỐ NEW`);
  assert.match(html, /MYCOS Mycos Suis/); assert.match(html, /GENTA Gentadox/); assert.match(html, /HH2 Hô hấp 2/);
  assert.ok(!html.includes('APEX Apex'), 'chú thích chỉ POS có số');
  assert.ok(bossImageHeight(page(withPos)) > bossImageHeight(page(plain)), 'hàng cao hơn và chú thích dài hơn');
  const old = renderToStaticMarkup(React.createElement(BossImageView, { img: page(plain) }));
  assert.ok(!old.includes('Số new theo POS'), 'số lưu cũ: không có dòng theo POS');
  // Ảnh hôm qua 9h30: chỉ Sale và MKT, đánh số 1/2, 2/2, không theo khoá 5 ảnh.
  const y = bossImages(blank('2026-12-03', '09', true), false, BOSS_YESTERDAY_PAGES);
  assert.deepEqual(y.map((x) => x.img.page), ['sale', 'mkt']);
  assert.deepEqual(y.map((x) => x.text.slice(0, 3)), ['1/2', '2/2']);
  const yHtml = renderToStaticMarkup(React.createElement(BossImageView, { img: y[1].img }));
  assert.ok(!/Ảnh \d\/5/.test(yHtml), 'ảnh hôm qua không ghi "Ảnh 4/5"');
});

void test('số new theo POS nhiều POS (04/12/2026): xuống dòng, không cắt "…", ghi đủ mọi POS; số ảo', async () => {
  const { leadsSplit, leadsSplitLines } = await import('../lib/zalo/boss-report');
  const { BossImageView, bossImageHeight } = await import('../app/zalo-boss-image');
  const seven = leadsSplit([{ code: 'SVG', n: 130 }, { code: 'APEX', n: 12 }, { code: 'TS', n: 61 }, { code: 'BN', n: 36 }, { code: 'ROOT', n: 6 }, { code: 'OXY', n: 70 }, { code: 'HH2', n: 25 }]);
  const lines = leadsSplitLines(seven, 32);
  assert.ok(lines.length >= 2 && lines.every((l) => l.length <= 32), 'mỗi dòng không quá 32 ký tự');
  assert.equal(lines.join(' · '), 'SVG 130 · OXY 70 · TS 61 · BN 36 · HH2 25 · APEX 12 · ROOT 6', 'đủ 7 POS, đúng thứ tự');
  assert.deepEqual(leadsSplitLines(undefined, 32), []);
  assert.deepEqual(leadsSplitLines([{ code: 'OXY', n: 5 }], 32), ['OXY 5']);
  const base = blank('2026-12-04', '12', false);
  const team = { name: 'Team ảo', cost: 0, newNet: 0, leads: 340, closed: 0, leadsGoal: null, monthLeads: 0 };
  const one: BossData = { ...base, mkt: { ...base.mkt, leads: 340, leadsByPos: seven.slice(0, 2), teams: [{ ...team, leadsByPos: seven.slice(0, 2) }] } };
  const many: BossData = { ...base, mkt: { ...base.mkt, leads: 340, leadsByPos: seven, teams: [{ ...team, leadsByPos: seven }] } };
  const page = (d: BossData) => bossImages(d, true).find((x) => x.img.page === 'mkt')!.img;
  const html = renderToStaticMarkup(React.createElement(BossImageView, { img: page(many) }));
  for (const p of seven) assert.ok(html.includes(`${p.code} ${p.n}`), `có ${p.code} ${p.n}`);
  assert.ok(bossImageHeight(page(many)) > bossImageHeight(page(one)), 'nhiều dòng thì ảnh cao hơn');
});

void test('số báo cáo sếp: mốc giờ lẻ 10:30 và số new theo POS từ trang Marketing (thế giới demo)', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  try {
    await loginAs(raw, 'owner');
    const { bossReportData } = await import('../lib/zalo/boss-data');
    const d = await bossReportData('2026-10-16', '10:30', false, vn('2026-10-16T11:00:00'), db);
    assert.equal(d.until, '10h30'); assert.match(d.title, /^10h30 /); assert.equal(d.range, 'số từ 0h tới 10h30');
    const full = await bossReportData('2026-10-16', '22', false, vn('2026-10-16T22:00:00'), db);
    const byPos = full.mkt.leadsByPos ?? [];
    assert.ok(byPos.every((x, i) => x.n > 0 && (i === 0 || byPos[i - 1].n >= x.n)), 'chỉ POS có số, nhiều trước');
    // Mỗi POS đếm SĐT riêng: cộng các POS không nhỏ hơn tổng; có số new thì có ít nhất một POS.
    assert.ok(byPos.reduce((a, x) => a + x.n, 0) >= full.mkt.leads);
    if (full.mkt.leads > 0) assert.ok(byPos.length > 0);
    for (const t of full.mkt.teams) assert.ok((t.leadsByPos ?? []).reduce((a, x) => a + x.n, 0) >= t.leads, t.name);
  } finally { raw.close(); }
});
