// Giữ sẵn số rồi tính lại ở nền (23/12/2026, plan 2026-12-22-kiem-so): mốc 60 giây / 10 phút / ngày mới, tách theo bộ POS, giờ tính trả kèm.
import assert from 'node:assert/strict';
import { env } from 'cloudflare:workers';
import { mock, test } from 'node:test';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { GET as badge } from '../app/api/reports/cskh-badge/route';
import { buildVanDonS3Bundle, hamVanDonS3, loadCarrierDetailS3b, resetVanDonS3San, xoaVanDonS3San } from '../lib/reports/app-s2-s3';
import { resetSentPartnerWarm } from '../lib/reports/van-don-sent';
import { backgroundTimeoutMs, giuSan } from '../lib/shared/heavy-query';
import { POS } from '../lib/shared/report-model';
import { addDays } from '../lib/shared/report-time';

const NOW = Date.parse('2026-10-12T09:00:00Z');
const tick = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

void test('giuSan: dưới 60 giây dùng lại, tới 10 phút trả số cũ và tính nền một lượt, quá 10 phút hoặc sang ngày mới thì chờ', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const { db } = emptyDb(), san = giuSan<number>('thử');
    let runs = 0;
    const nen: boolean[] = [];
    const job = async () => { nen.push(backgroundTimeoutMs() !== undefined); await new Promise((r) => setImmediate(r)); return ++runs; };
    const lay = (key = 'k') => san.lay(db, key, job);
    const [a, b] = await Promise.all([lay(), lay()]);
    assert.deepEqual([a, b], [{ value: 1, luc: NOW, cu: false }, { value: 1, luc: NOW, cu: false }], 'cùng lúc: tính một lần');
    mock.timers.tick(59_999);
    assert.deepEqual(await lay(), { value: 1, luc: NOW, cu: false });
    assert.equal(runs, 1);
    mock.timers.tick(1);
    assert.deepEqual(await Promise.all([lay(), lay(), lay()]), Array(3).fill({ value: 1, luc: NOW, cu: true }), 'từ 60 giây: trả ngay số cũ kèm giờ cũ');
    await tick();
    assert.equal(runs, 2, 'ba người hỏi chỉ tính lại một lượt');
    assert.deepEqual(nen, [false, true], 'lượt tính lại đi luồng nền');
    assert.deepEqual(await lay(), { value: 2, luc: NOW + 60_000, cu: false });
    mock.timers.tick(600_000);
    assert.equal((await lay()).cu, true, 'đúng 10 phút: còn trả ngay');
    await tick();
    mock.timers.tick(600_001);
    assert.deepEqual(await lay(), { value: 4, luc: NOW + 60_000 + 1_200_001, cu: false }, 'quá 10 phút: chờ số mới');
    // 23:59:30 giờ VN → 0:00:20 hôm sau: mới 50 giây nhưng khác ngày.
    mock.timers.setTime(Date.parse('2026-10-12T16:59:30Z'));
    assert.equal((await lay()).value, 5);
    mock.timers.tick(50_000);
    assert.deepEqual(await lay(), { value: 6, luc: Date.parse('2026-10-12T17:00:20Z'), cu: false }, 'sang ngày mới: chờ số mới');
    assert.equal((await lay('khác')).value, 7, 'khoá khác tính riêng');
    assert.equal((await san.lay(emptyDb().db, 'k', job)).value, 8, 'DB khác tính riêng');
  } finally { mock.timers.reset(); }
});

void test('giuSan: tính nền lỗi thì giữ số cũ kèm giờ cũ; lượt bắt đầu hôm qua không trả cho hôm nay', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const err = mock.method(console, 'error', () => undefined);
  try {
    const { db } = emptyDb(), san = giuSan<number>('thử');
    await san.lay(db, 'k', async () => 1);
    mock.timers.tick(120_000);
    const hong = async () => { throw new Error('hỏng'); };
    await san.lay(db, 'k', hong); await tick();
    assert.equal(err.mock.callCount(), 1);
    assert.deepEqual(await san.lay(db, 'k', async () => 2), { value: 1, luc: NOW, cu: true });
    await tick();
    mock.timers.tick(700_000);
    await assert.rejects(san.lay(db, 'k', hong), /hỏng/, 'quá hạn mà lỗi thì báo lỗi, không trả số quá cũ');

    mock.timers.setTime(Date.parse('2026-10-12T16:59:59Z'));
    let xong!: (n: number) => void;
    const homQua = san.lay(db, 'đêm', () => new Promise<number>((r) => { xong = r; }));
    mock.timers.tick(2000);
    assert.equal((await san.lay(db, 'đêm', async () => 20)).value, 20);
    xong(10); assert.equal((await homQua).value, 10);
    assert.equal((await san.lay(db, 'đêm', async () => 30)).value, 20, 'lượt cũ về sau không đè số mới');
  } finally { err.mock.restore(); mock.timers.reset(); }
});

void test('giuSan: kéo tải lại thì chờ số mới, quá giờ chờ hoặc tính lỗi thì vẫn có số cũ; moiMs riêng cho câu nặng', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const err = mock.method(console, 'error', () => undefined);
  try {
    const { db } = emptyDb(), san = giuSan<number>('thử', 30 * 60_000, 5 * 60_000);
    await san.lay(db, 'k', async () => 1);
    mock.timers.tick(299_999);
    let runs = 0;
    const job = async () => { runs++; return 2; };
    assert.equal((await san.lay(db, 'k', job, 1000)).value, 1);
    assert.equal(runs, 0, 'dưới moiMs: không tính lại dù kéo tải lại');
    mock.timers.tick(1);
    assert.deepEqual(await san.lay(db, 'k', job, 1000), { value: 2, luc: NOW + 300_000, cu: false }, 'chờ kịp: trả số mới');
    mock.timers.tick(300_000);
    let xong!: (n: number) => void;
    assert.deepEqual(await san.lay(db, 'k', () => new Promise<number>((r) => { xong = r; }), 20), { value: 2, luc: NOW + 300_000, cu: true }, 'quá giờ chờ: trả số cũ');
    xong(3); await tick();
    assert.equal((await san.lay(db, 'k', job)).value, 3, 'lượt tính chậm vẫn được giữ lại');
    mock.timers.tick(300_000);
    assert.deepEqual(await san.lay(db, 'k', async () => { throw new Error('hỏng'); }, 1000), { value: 3, luc: NOW + 600_000, cu: true });
    assert.equal(err.mock.callCount(), 1);
  } finally { err.mock.restore(); mock.timers.reset(); }
});

void test('Vận đơn app: kỳ trong tháng không đọc DB, khác bộ POS tính riêng, số bằng tính thẳng, cron tính sẵn', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const today = '2026-10-12', monthStart = '2026-10-01';
    const { raw, db } = await demoWorld(Array.from({ length: 14 }, (_, i) => addDays('2026-09-29', i)), NOW);
    raw.exec("UPDATE raw_pos_orders SET first_sent_at=COALESCE(first_sent_at,created_at), status_code=CASE WHEN status_code IN (0,1,7) THEN 2 ELSE status_code END");
    let cau = 0;
    const goc = db.prepare.bind(db);
    (db as { prepare: unknown }).prepare = (s: string) => { cau++; return goc(s); };
    const dem = async <T>(f: () => Promise<T>) => { const t = cau; const v = await f(); return [v, cau - t] as const; };
    const all = POS.map((p) => p.id), motPos = (raw.prepare('SELECT pos_id FROM raw_pos_orders GROUP BY 1 ORDER BY COUNT(*) DESC').get() as { pos_id: string }).pos_id;
    const bo = (ids: string[], s = monthStart, e = today) => buildVanDonS3Bundle(db, ids, today, monthStart, s, e);

    // Cron: chưa đi hết tên hãng thì chưa tính; đi hết thì tính sẵn.
    resetSentPartnerWarm(); resetVanDonS3San();
    const log = mock.method(console, 'log', () => undefined);
    let luot = 0;
    while (!(await hamVanDonS3(db, NOW, 0))) assert.ok(++luot < 50);
    assert.equal(log.mock.calls.filter((c) => /^đọc sẵn tên hãng: đi hết \d+ đơn trong [\d.]+ giây$/.test(String(c.arguments[0]))).length, 1);
    log.mock.restore();
    assert.equal(await hamVanDonS3(db, NOW + 60_000, 0), false, 'chưa đủ 3 phút');

    const [b, n] = await dem(() => bo(all));
    assert.equal(n, 0, 'cron đã tính sẵn: người mở đầu không đọc DB');
    assert.equal(b.luc, new Date(NOW).toISOString());
    assert.ok(b.monthCarriers.total.orders > 0);
    const [ky, nKy] = await dem(() => bo([...all].reverse(), '2026-10-05', '2026-10-06'));
    assert.equal(nKy, 0, 'cùng bộ POS khác thứ tự, kỳ trong tháng: lọc từ phần tháng');
    const [ct, nCt] = await dem(() => loadCarrierDetailS3b(db, all, '2026-10-05', '2026-10-06', 'Khác', { today, monthStart }));
    assert.equal(nCt, 0);
    assert.equal(ct.summary.orders, ky.periodCarriers.rows.find((r) => r.carrier === 'Khác')?.orders ?? 0, 'bấm vào hãng ra đúng số trên bảng');
    const [mot, nMot] = await dem(() => bo([motPos]));
    assert.ok(nMot > 0, 'người chỉ có một POS không dùng bản của tất cả POS');
    assert.ok(mot.monthCarriers.total.orders < b.monthCarriers.total.orders);
    assert.equal(mot.monthByPos.rows.length, 1);
    const [, nNgoai] = await dem(() => bo(all, '2026-09-29', '2026-10-02'));
    assert.ok(nNgoai > 0, 'kỳ ra ngoài tháng: đọc riêng');

    // Đơn mới vào: lần hỏi đầu trả số cũ kèm giờ cũ, lần sau số mới, bằng đúng cách tính thẳng.
    raw.prepare("UPDATE raw_pos_orders SET first_sent_at='2026-10-12T08:00:00', fetched_at='2026-10-12T09:01:00.000Z' WHERE id=(SELECT id FROM raw_pos_orders WHERE first_sent_at<'2026-09-30T17:00:00' LIMIT 1)").run();
    mock.timers.tick(180_000);
    const cu = await bo(all);
    assert.equal(cu.monthCarriers.total.orders, b.monthCarriers.total.orders);
    assert.equal(cu.luc, b.luc, 'số cũ ghi giờ cũ');
    for (let i = 0; i < 40 && (await bo(all)).luc === b.luc; i++) await new Promise((r) => setTimeout(r, 25));
    const moi = await bo(all);
    assert.equal(moi.monthCarriers.total.orders, b.monthCarriers.total.orders + 1);
    xoaVanDonS3San(db);
    assert.deepEqual(plain(moi), plain(await bo(all)));
    assert.equal(await hamVanDonS3(db, NOW + 180_000, 0), true, 'đủ 3 phút: cron tính lại');
  } finally { mock.timers.reset(); }
});

void test('huy hiệu CSKH: trả ngay số cũ có đánh dấu và giờ, quá 30 phút thì chờ', async () => {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  try {
    const { raw, db } = emptyDb();
    Object.assign(env as object, { DB: db });
    await loginAs(raw, 'owner');
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at,department) VALUES (?,?,?,?,1,?,?)').run('u', POS[0].id, 'u1', 'Người Ảo CSKH', '2026-01-01', 'CSKH');
    // Huy hiệu đếm cùng ô Cần note: khách từng mua kháng sinh.
    const them = (id: string) => {
      raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,last_note_at,fetched_at) VALUES (?,?,?,?,?,?,?,?)').run(id, POS[0].id, id, 'Khách ảo', id, 'u1', null, '2026-01-01');
      raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,products_json,updated_at) VALUES (?,?,?,?,?)').run(`${POS[0].id}:${id}`, POS[0].id, id, JSON.stringify([{ name: 'Gentadox', total: 500 }]), '2026-01-01');
    };
    const hoi = async () => { const r = await badge(new Request('http://local/api/reports/cskh-badge')); assert.equal(r.status, 200); return { cu: r.headers.get('x-thp-cu'), ...(await r.json() as { over20: number; luc: string }) }; };
    them('c1');
    const a = await hoi();
    assert.deepEqual([a.over20, a.cu, a.luc], [1, null, new Date(NOW).toISOString()]);
    them('c2');
    mock.timers.tick(29 * 60_000);
    const b = await hoi();
    assert.deepEqual([b.over20, b.cu, b.luc], [1, '1', a.luc]);
    for (let i = 0; i < 40 && (await hoi()).cu; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal((await hoi()).over20, 2);
    them('c3');
    mock.timers.tick(31 * 60_000);
    const c = await hoi();
    assert.deepEqual([c.over20, c.cu], [3, null], 'quá 30 phút: chờ số mới');
  } finally { mock.timers.reset(); }
});
