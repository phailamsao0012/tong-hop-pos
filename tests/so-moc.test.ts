// Sổ mốc báo cáo (lib/zalo/so-moc.ts, 25/12/2026): báo cáo theo giờ hụt thì các lượt sau tự gửi lại, ai nhận rồi không nhận lần hai. Số, tên đều ảo; không gọi mạng.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SO_MOC_KEY, docSoMoc, mocPhaiLam, type DongMoc } from '../lib/zalo/so-moc';
import { BOT_CAI_DAT_KEY, BOT_IM_KEY, macDinhBot } from '../lib/chat/bot-cai-dat';
import type { BaoCao } from '../lib/chat/the-bao-cao';
import { BOSS_FIVE_KEY, type BossData } from '../lib/zalo/boss-report';
import { GOI_KEY, emptyGoi, type Goi } from '../lib/zalo/goi/goi';
import { PHOTO_WAIT_KEY } from '../lib/zalo/photo-wait';
import { maybeZaloTick } from '../lib/zalo/zalo-tick';
import { saveContact, writeZaloSetting } from '../lib/zalo/zalo-work';
import { emptyDb } from './support/d1-sqlite';

const so = (day = '2026-10-27', until: string | null = '10h'): BossData => ({ day, until, title: 't', range: 'r', company: { net: 9e6, orders: 9, yesterday: 8e6 },
  sale: { kpi: { goal: null, monthNet: 0, todayNet: 5e6 }, prevNet: 4e6, base: 20, closed: 5, prevBase: 20, prevClosed: 6, packed: 100, returned: 8, cancelled: 2, teams: [{ name: 'Team ảo', net: 5e6, orders: 5, base: 20, closed: 5 }], people: [{ id: 'a', name: 'NV ảo SALE', team: 'Team ảo', net: 5e6, orders: 5, base: 20, closed: 5 }] },
  cskh: { kpi: { goal: null, monthNet: 0, todayNet: 4e6 }, prevNet: 4e6, orders: 4, prevOrders: 3, base: 0, closed: 0, prevBase: 0, prevClosed: 0, teams: [], people: [{ id: 'b', name: 'NV ảo CSKH', team: 'Team ảo 2', net: 4e6, orders: 4, base: 0, closed: 0 }] },
  mkt: { kpi: { goal: null, monthNet: 0, todayNet: 2e6 }, leads: 20, monthLeads: 0, leadsGoal: null, cost: 1e6, teams: [], people: [] },
  pos: [{ name: 'Gentadox', net: 9e6, orders: 9, yesterday: 8e6 }], ship: { packed: 12, closed: 0, vtp: 0, spx: 0 }, overdueTasks: 0 } as unknown as BossData);

const luc = (t: string, d = '2026-10-27') => Date.parse(`${d}T${t}:00+07:00`);
const NGAY = [0, 1, 2, 3, 4, 5, 6], BON = ['tong', 'sale', 'cskh', 'mkt'];
/** Hai sếp ảo nhận trong app, hai mốc 8h và 10h, 9h30 nhận số hôm qua. loi: đọc số lỗi; hongThe / hongAnh: máy chủ chat không nhận. */
async function may() {
  const { raw, db: goc } = emptyDb({ DEMO_MODE: '1' });
  // Báo cáo hỏng ghi console.error; bài kiểm cố tình làm hỏng nên không in ra.
  const a = await saveContact(goc, { name: 'Sếp ảo A', kind: 'boss' }), b = await saveContact(goc, { name: 'Sếp ảo B', kind: 'boss' });
  raw.prepare("UPDATE zalo_contacts SET chat_id=id, user_id='u-'||id").run();
  const dat = (k: string, v: unknown) => writeZaloSetting(goc, k, v);
  await dat('zalo_tick_v1', { morningTest: 'anh-1' }); await dat(BOSS_FIVE_KEY, 1);
  await dat('zalo_kenh_v1', { [a.id]: 'app', [b.id]: 'app' });
  const goi: Goi = { ...emptyGoi(), boss: { times: ['08:00', '10:00', '12:00'], days: NGAY }, bossYesterday: { times: ['09:30'], days: NGAY } };
  await dat(GOI_KEY, { v: 1, at: '', people: { [a.id]: goi, [b.id]: goi } });
  const f = {
    raw, a, b, dat, goi, loi: false, hongThe: (_chat: string, _x: BaoCao): boolean => false, hongAnh: false, cho: null as Promise<void> | null, hoi: [] as string[],
    the: [] as { chat: string; b: BaoCao }[], anh: [] as string[], chu: [] as { chat: string; text: string }[], db: goc,
    /** Web tắt rồi bật lại: trí nhớ của tiến trình cũ mất, dữ liệu còn. */
    batLai() { f.db = { prepare: goc.prepare.bind(goc), batch: goc.batch.bind(goc) } as unknown as D1Database; },
    cua: (id: string) => f.the.filter((x) => x.chat === id).map((x) => x.b.loai),
    xoa() { f.the.length = 0; f.anh.length = 0; f.chu.length = 0; f.hoi.length = 0; },
    so: () => docSoMoc((raw.prepare('SELECT value FROM app_settings WHERE key=?').get(SO_MOC_KEY) as { value: string } | undefined)?.value, '2026-10-27'),
    tick: (t: string, d?: string, them: { photoWait?: boolean } = {}) => maybeZaloTick(luc(t, d), {
      db: f.db, send: async (chat, text) => { f.chu.push({ chat, text }); return undefined as never; }, snapshot: async () => null, ...them,
      sendPhoto: async (chat) => { if (f.hongAnh) return false; f.anh.push(chat); return true; },
      sendThe: async (chat, x) => { if (f.hongThe(chat, x)) return false; f.the.push({ chat, b: x }); return true; },
      bossData: async (_d, h, homQua) => { f.hoi.push(`${h}${homQua ? ' hôm qua' : ''}`); await f.cho; if (f.loi) throw new Error('đọc số quá lâu'); return so('2026-10-27', homQua ? null : `${Number(h.slice(0, 2))}h`); },
    }),
  };
  return f;
}
const gio = (h: number, m: number) => `${String(h + Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Bài kiểm cố tình làm hỏng: không in lỗi ra màn hình. */
const im = (ten: string, fn: () => Promise<void>) => void test(ten, async (t) => { t.mock.method(console, 'error', () => {}); t.mock.method(console, 'log', () => {}); await fn(); });

im('đọc số lỗi một lần: phút sau gửi đủ, số vẫn cắt tại giờ hẹn, mỗi người đúng một lần', async () => {
  const f = await may();
  await f.tick('07:59'); f.loi = true;
  await f.tick('08:00'); assert.equal(f.the.length, 0); assert.deepEqual(f.so().moc['08:00'].con, ['sep']);
  f.loi = false; await f.tick('08:01');
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)], [BON, BON]);
  assert.deepEqual(new Set(f.hoi), new Set(['08']), 'làm lại vẫn hỏi số tới 8h');
  for (const m of [2, 3, 5, 12, 30, 59]) await f.tick(gio(8, m));
  assert.equal(f.the.length, 8, 'không gửi lần hai'); assert.equal(f.chu.length, 0);
});

im('lỗi mãi: chỉ đọc lại ở phút 0, 1, 4, 14, 29, 54, rồi mỗi người một tin ngắn không kèm số, sau đó thôi', async () => {
  const f = await may(); f.loi = true;
  const lan: number[] = [];
  for (let m = 0; m <= 90; m++) { const n = f.hoi.length; await f.tick(gio(8, m)); if (f.hoi.length > n && m !== 0) lan.push(m); else if (m === 0) lan.push(0); if (m === 53) assert.equal(f.chu.length, 0); }
  assert.deepEqual(lan.filter((m) => m <= 60), [0, 1, 4, 14, 29, 54]);
  const nhan = f.chu.filter((x) => /8h/.test(x.text));
  assert.deepEqual(nhan.map((x) => x.chat).sort(), [f.a.id, f.b.id].sort()); assert.match(nhan[0].text, /^Báo cáo 8h chưa gửi được/);
  assert.equal(f.the.length, 0);
});

im('web tắt đúng giờ: bật lại trong 60 phút thì gửi, từ 60 phút trở đi thì bỏ, không nhắn gì', async () => {
  const f = await may(); await f.tick('07:59'); f.batLai();
  await f.tick('08:25'); assert.deepEqual(f.cua(f.a.id), BON);
  await f.tick('08:26'); assert.equal(f.the.length, 8);
  const g = await may(); await g.tick('07:59'); g.batLai();
  await g.tick('09:00'); await g.tick('09:05'); assert.deepEqual([g.the.length, g.chu.length, g.hoi.length], [0, 0, 0]);
});

im('tắt lỡ hai mốc: làm lần lượt từ mốc cũ, mỗi mốc một lần', async () => {
  const f = await may(); await f.tick('09:20'); f.batLai();
  await f.tick('10:05'); assert.deepEqual([...new Set(f.hoi)], ['09:30 hôm qua'], 'mốc 9h30 trước');
  await f.tick('10:06'); assert.ok(f.hoi.some((x) => x === '10'));
  const n = f.the.length; await f.tick('10:07'); await f.tick('10:20'); assert.equal(f.the.length, n);
  assert.deepEqual(f.cua(f.a.id), ['sale', 'mkt', ...BON]);
});

im('hai lượt chạy chồng: chỉ một lượt gửi', async () => {
  const f = await may(); let mo!: () => void; f.cho = new Promise((r) => { mo = r; });
  const mot = f.tick('08:00'), hai = f.tick('08:00'), ba = f.tick('08:01');
  await new Promise((r) => setTimeout(r, 30)); mo(); await Promise.all([mot, hai, ba]);
  assert.equal(f.the.length, 8); await f.tick('08:02'); assert.equal(f.the.length, 8);
});

im('web chết giữa lúc gửi: bật lại chỉ gửi phần chưa tới, người đã nhận không nhận lại', async () => {
  const f = await may(); let dem = 0;
  // Chết sau thẻ thứ ba: lời gửi thứ tư treo mãi, tiến trình cũ không làm gì thêm.
  const chay = maybeZaloTick(luc('08:00'), { db: f.db, send: async () => undefined as never, snapshot: async () => null, sendPhoto: async () => true,
    sendThe: (chat, x) => (dem++ < 3 ? (f.the.push({ chat, b: x }), Promise.resolve(true)) : new Promise<boolean>(() => {})), bossData: async () => so('2026-10-27', '8h') });
  await Promise.race([chay, new Promise((r) => setTimeout(r, 120))]);
  assert.equal(f.the.length, 3); f.batLai();
  await f.tick('08:03');
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)].map((x) => [...x].sort()), [BON, BON].map((x) => [...x].sort()));
});

im('máy chủ chat hỏng: thẻ vào hàng chờ, sống lại thì gửi thẻ một lần, không đọc lại số', async () => {
  const f = await may(); f.hongThe = () => true; f.hongAnh = true;
  await f.tick('08:00'); assert.equal(f.the.length, 0); const n = f.hoi.length;
  const hang = () => JSON.parse((f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(PHOTO_WAIT_KEY) as { value: string }).value) as unknown[];
  assert.equal(hang().length, 8); assert.deepEqual(f.so().moc['08:00'].con, []);
  f.hongThe = () => false; f.hongAnh = false;
  await f.tick('08:03', undefined, { photoWait: true });
  assert.deepEqual([f.cua(f.a.id), f.cua(f.b.id)], [BON, BON]); assert.equal(f.anh.length, 0);
  await f.tick('08:06', undefined, { photoWait: true }); assert.equal(f.the.length, 8); assert.equal(f.hoi.length, n); assert.equal(hang().length, 0);
});

im('tạm im: mốc đã qua không gửi bù; giờ vừa thêm trong cài đặt không gửi bù', async () => {
  const f = await may(); await f.dat(BOT_IM_KEY, { den: new Date(luc('08:30')).toISOString() });
  const im1 = (f.raw.prepare('SELECT value FROM app_settings WHERE key=?').get(BOT_IM_KEY) as { value: string }).value; assert.ok(im1);
  await f.tick('08:00'); await f.tick('08:31'); await f.tick('08:32');
  assert.deepEqual([f.the.length, f.chu.length], [0, 0]);
  const g = await may(); await g.dat('zalo_report_v1', { boss: { times: ['12:00'], yesterdayTime: null } });
  for (const m of [0, 1, 2]) await g.tick(gio(8, m));
  assert.equal(g.the.length, 0);
  await g.dat('zalo_report_v1', { boss: { times: ['08:00', '12:00'], yesterdayTime: null } });
  await g.tick('08:03'); await g.tick('08:10'); assert.equal(g.the.length, 0);
});

im('lên bản giữa ngày: mốc bản web trước đã gửi (sổ cũ zalo_tick_v1) thì không gửi lại', async () => {
  const f = await may(); await f.dat('zalo_tick_v1', { morningTest: 'anh-1', day: '2026-10-27', boss: { '08:00': '2026-10-27' }, morning: '2026-10-27', overdue: '2026-10-27' });
  await f.tick('08:20'); await f.tick('08:21'); assert.deepEqual([f.the.length, f.chu.length], [0, 0]);
});

im('sang ngày: sổ làm lại từ đầu, mốc dở của hôm trước không gửi sang hôm sau', async () => {
  const f = await may(); f.loi = true; await f.tick('12:00'); f.loi = false;
  await f.tick('00:05', '2026-10-28'); assert.equal(f.the.length, 0);
  await f.tick('08:00', '2026-10-28'); assert.deepEqual(f.cua(f.a.id), BON);
});

im('tắt bot giữa hai lần làm lại: không gửi bot đó, sổ vẫn đóng', async () => {
  const f = await may(); f.loi = true; await f.tick('08:00'); f.loi = false;
  await f.dat(BOT_CAI_DAT_KEY, { v: 1, bots: { sale: { ...macDinhBot('sale'), bat: false } } });
  await f.tick('08:01'); assert.deepEqual(f.cua(f.a.id), ['tong', 'cskh', 'mkt']); assert.deepEqual(f.so().moc['08:00'].con, []);
});

void test('phút không có việc chỉ đọc một câu, không ghi', async () => {
  const f = await may(); await f.tick('07:50'); let n = 0; const db = f.db;
  f.db = { prepare: (sql: string) => { n++; return db.prepare(sql); }, batch: db.batch.bind(db) } as unknown as D1Database;
  await f.tick('07:51'); assert.equal(n, 1); assert.equal(f.raw.prepare('SELECT 1 FROM app_settings WHERE key=?').get(SO_MOC_KEY), undefined);
});

void test('chọn mốc: đúng phút trước, rồi mốc cũ nhất; quá số lần hoặc quá hạn thì thôi', () => {
  const dong = (x: Partial<DongMoc>): DongMoc => ({ luc: luc('09:30'), lan: 1, may: 'x', con: ['sep'], da: {}, ...x });
  const chon = (t: string, moc: Record<string, DongMoc>, truoc: number | null = null) => mocPhaiLam({ day: '2026-10-27', time: t, now: luc(t), mocs: ['09:30', '09:45', '10:00'], so: { day: '2026-10-27', moc }, truoc, co: () => true, song: () => false });
  assert.deepEqual(chon('10:00', {}), ['10:00', '09:30', '09:45']);
  assert.deepEqual(chon('10:00', {}, luc('09:59')), ['10:00'], 'web chạy suốt mà không có dòng: lúc đó chưa tới giờ gì');
  assert.deepEqual(chon('09:33', { '09:30': dong({ lan: 2, luc: luc('09:31') }) }), [], 'chưa nghỉ đủ 3 phút');
  assert.deepEqual(chon('09:34', { '09:30': dong({ lan: 2, luc: luc('09:31') }) }), ['09:30']);
  assert.deepEqual(chon('10:29', { '09:30': dong({ lan: 6 }) }, luc('10:28')), []);
  assert.deepEqual(chon('10:30', { '09:30': dong({}) }, luc('10:29')), []);
});
