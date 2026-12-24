// Gộp thẻ báo cáo trùng (24/12/2026), phần bổ sung sau review: sổ đã gửi, gói một team, bot tắt, ảnh kiểu cũ và mốc trùng ở trang cài đặt gói.
// Số và tên ảo. Bài chính: gop-the-trung.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHAN_BOT, macDinhBot, macDinhMap } from '../lib/chat/bot-cai-dat';
import type { BaoCao } from '../lib/chat/the-bao-cao';
import { POS } from '../lib/shared/report-model';
import { bossImages, type BossData } from '../lib/zalo/boss-report';
import { GOI_METRICS, buildGoiReport } from '../lib/zalo/goi/danh-muc';
import { emptyGoi, gioTrungChung, type GoiScope } from '../lib/zalo/goi/goi';
import { DEFAULT_GOP } from '../lib/zalo/gop';
import { gomAnh } from '../lib/zalo/gop-gui';
import { theGoi } from '../lib/zalo/the-team';
import { themGoi } from '../lib/zalo/zalo-tick';
import type { Contact } from '../lib/zalo/zalo-work';
import { emptyDb } from './support/d1-sqlite';
const MA = GOI_METRICS.map((m) => m.code), P = POS.map((p) => p.id);
const o = (dept: string, id: string, pos: string) => ({ id, name: `NV ảo ${id}`, teamId: `t-${dept}`, team: `Team ảo ${dept}`, pos, net: 5e6, orders: 5, month: 9e6, prev: 4e6, base: 20, closed: 5 });
const d = { day: '2026-10-27', until: '17h', title: 't', range: 'r', company: { net: 9e6, orders: 9, yesterday: 8e6 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, prevNet: 4e6, base: 20, closed: 5, prevBase: 20, prevClosed: 6, packed: 100, returned: 8, cancelled: 2, teams: [], people: [{ id: 'a', name: 'NV ảo a', team: 'Team ảo sale', net: 5e6, orders: 5, base: 20, closed: 5 }], cells: [o('sale', 'a', P[0])] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 4e6 }, prevNet: 4e6, orders: 4, prevOrders: 3, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [{ id: 'b', name: 'NV ảo b', team: 'Team ảo cskh', net: 4e6, orders: 4, base: 0, closed: 0 }], cells: [o('cskh', 'b', P[1])] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 2e6 }, leads: 20, monthLeads: 0, leadsGoal: null, cost: 1e6, teams: [], people: [] },
  pos: [{ name: 'Gentadox', net: 9e6, orders: 9, yesterday: 8e6 }], ship: { packed: 12, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 } as unknown as BossData;
const pv = (x: Partial<GoiScope> = {}): GoiScope => ({ dept: 'all', pos: [], teams: [], people: [], ...x });
const laRieng = (b: BaoCao) => b.phu.includes('Phạm vi:');
const nguoi = (id: string, kind = 'boss') => ({ id, name: id, kind, chat_id: 'chat-chung', dept: 'sale' }) as unknown as Contact;
function lap(them: Partial<Parameters<typeof gomAnh>[0]> = {}) {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' }), the: string[] = [], anh: string[] = [];
  const gop = gomAnh({ db, now: Date.parse('2026-10-27T17:00:00+07:00'), settings: { ...DEFAULT_GOP, on: false }, chuThich: 'c', tach: () => true,
    photo: async (_c, _u, _t, bot) => { anh.push(String(bot)); return true; }, sendText: async () => {}, the: async (_c, b) => { the.push(`${laRieng(b) ? 'riêng' : 'giờ'}:${b.loai}`); return true; }, ...them });
  return { raw, gop, the, anh };
}
void test('thẻ riêng bị gộp không vào sổ đã gửi, không vào lịch sử chat', async () => {
  const f = lap(), c = nguoi('leader', 'leader');
  // Lịch sử chat có khoá ngoài tới danh bạ.
  f.raw.exec('PRAGMA foreign_keys=OFF');
  for (const { img, text, label } of bossImages(d, true, undefined, true)) f.gop.them(c, { report: img, text, label });
  themGoi(f.gop, [c], buildGoiReport(d, pv(), MA)!, 'anh', 'ảnh tự chọn 17h', theGoi(d, pv(), MA), true);
  const ket = await f.gop.gui();
  assert.deepEqual(ket.map((k) => k.bots[0]), ['tong', 'sale', 'cskh', 'mkt', 'vandon']);
  assert.ok(!ket.some((k) => k.labels.includes('ảnh tự chọn 17h')));
  f.raw.close();
});
void test('ảnh sếp kiểu cũ (không trang) không dựng được thẻ thì gửi ảnh, không im', async () => {
  const f = lap(), list = bossImages(d, false);
  for (const { img, text, label } of list) f.gop.them(nguoi('sep'), { report: img, text, label });
  await f.gop.gui();
  assert.deepEqual([f.the.length, f.anh.length], [0, list.length]);
  f.raw.close();
});
void test('bot bật nhưng mọi mục tắt thì gửi ảnh', async () => {
  const bots = macDinhMap(); bots.sale = { ...macDinhBot('sale'), phan: PHAN_BOT.sale.map((p) => ({ id: p.id, bat: false })) };
  const f = lap({ bots });
  for (const { img, text, label } of bossImages(d, true)) if (img.page === 'sale') f.gop.them(nguoi('sep'), { report: img, text, label });
  await f.gop.gui();
  assert.deepEqual([f.the, f.anh], [[], ['sale']]);
  f.raw.close();
});
void test('hai dòng danh bạ chung một chat, gói một team đã gửi không làm mất thẻ gói cả công ty', async () => {
  const f = lap(), team = pv({ teams: [{ id: 't-sale', name: 'Team ảo sale', dept: 'sale' }] });
  themGoi(f.gop, [nguoi('x')], buildGoiReport(d, team, MA)!, 'anh', 'gói team', theGoi(d, team, MA), false);
  themGoi(f.gop, [nguoi('y')], buildGoiReport(d, pv(), MA)!, 'anh', 'gói cả công ty', theGoi(d, pv(), MA), true);
  await f.gop.gui();
  assert.equal(f.the.filter((t) => t === 'riêng:sale').length, 2);
  f.raw.close();
});
void test('gioTrungChung chung một phần thứ trong tuần thì vẫn báo trùng', () => {
  const g = { ...emptyGoi(), boss: { times: ['08:00'], days: [1, 2] }, custom: { scope: pv(), metrics: MA, times: ['08:00'], days: [2, 3], kind: 'anh' as const } };
  assert.deepEqual(gioTrungChung(g), ['08:00']);
});
void test('gioTrungChung xếp theo giờ', () => {
  const g = { ...emptyGoi(), boss: { times: ['08:00', '12:00'], days: [1] }, custom: { scope: pv(), metrics: MA, times: ['12:00', '08:00'], days: [1], kind: 'anh' as const } };
  assert.deepEqual(gioTrungChung(g), ['08:00', '12:00']);
});
void test('bot tắt thì thẻ của bot đó trong gói cả công ty không gửi', async () => {
  const bots = macDinhMap(); bots.sale = { ...macDinhBot('sale'), bat: false };
  const f = lap({ bots });
  themGoi(f.gop, [nguoi('sep')], buildGoiReport(d, pv(), MA)!, 'anh', 'gói', theGoi(d, pv(), MA), true);
  await f.gop.gui();
  assert.deepEqual(f.the, ['riêng:cskh', 'riêng:mkt', 'riêng:vandon']);
  f.raw.close();
});
void test('gói đã gộp bớt mà thẻ còn lại gửi lỗi thì phải thành ảnh, không coi là đã gửi xong', async () => {
  const the: string[] = [];
  const f = lap({ the: async (_c, b) => { if (laRieng(b) && b.loai === 'vandon') return false; the.push(`${laRieng(b) ? 'riêng' : 'giờ'}:${b.loai}`); return true; } });
  for (const { img, text, label } of bossImages(d, true, undefined, true)) if (img.page !== 'vandon') f.gop.them(nguoi('sep'), { report: img, text, label });
  themGoi(f.gop, [nguoi('sep')], buildGoiReport(d, pv(), MA)!, 'anh', 'gói', theGoi(d, pv(), MA), true);
  await f.gop.gui();
  assert.deepEqual(the, ['giờ:tong', 'giờ:sale', 'giờ:cskh', 'giờ:mkt']);
  assert.ok(f.anh.length > 0, 'phần Vận đơn vẫn tới tay người nhận bằng ảnh');
  f.raw.close();
});
