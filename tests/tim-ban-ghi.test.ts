// Ô Tìm mọi thứ đợt 3 bước 5: API tìm bản ghi. Quyền 4 vai, che SĐT, đơn chỉ tra đúng mã, không quét raw_pos_orders theo chữ, tốc độ trên số ảo.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { emptyDb } from './support/d1-sqlite';
import { findRecords, recordPlan, type RecordResult } from '../lib/shared/tim-ban-ghi';

type Who = Parameters<typeof findRecords>[1];
let raw: DatabaseSync, db: D1Database;
const sqls: string[] = [];
const now = '2026-12-01T00:00:00.000Z';
const owner: Who = { role: 'owner', views: null, posIds: null, team: 'all' };
const director: Who = { role: 'director', views: ['customers', 'raw-orders', 'products'], posIds: null, team: 'all' };
// Leader chỉ một POS, chỉ các trang Sale (không có Khách hàng, Đơn nguồn, Hồ sơ).
const lead: Who = { role: 'lead', views: ['sale-overview', 'products'], posIds: ['thuy-san'], team: 'all' };
// Nhân viên CSKH được xem Khách hàng ở một POS.
const staff: Who = { role: 'staff', views: ['customers', 'raw-orders'], posIds: ['bio-nano'], team: 'all' };
const employees = async () => [
  { user_id: 'nv-1', name: 'Nhân Viên Ảo Một SALE', department: 'Sale', active: 1 },
  { user_id: 'nv-2', name: 'Nhân Viên Ảo Hai CSKH', department: 'CSKH', active: 1 },
  { user_id: 'nv-3', name: 'Người Đã Nghỉ SALE', department: 'Sale', active: 0 },
];
const run = (q: string, who: Who, boss = false) => findRecords(q, who, { db, employees, workBoss: async () => boss });
const ids = (r: RecordResult) => Object.values(r).flat().map((h) => `${h.kind}:${h.id}`);

before(() => {
  const setup = emptyDb();
  raw = setup.raw;
  const prepare = setup.db.prepare.bind(setup.db);
  db = setup.db;
  db.prepare = ((sql: string) => { sqls.push(sql); return prepare(sql); }) as typeof db.prepare;
  for (const [pos, phone, name] of [['thuy-san', '0901000111', 'Khách Ảo An'], ['bio-nano', '0901000222', 'Khách Ảo Bình'], ['bio-nano', '0901000333', 'Khách Ảo An Bio']])
    raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,name,updated_at) VALUES (?,?,?,?,?)').run(`${pos}:${phone}`, pos, phone, name, now);
  for (const [pos, code, phone] of [['thuy-san', '12345', '0901000111'], ['bio-nano', '67890', '0901000222']])
    raw.prepare('INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_name,created_at,fetched_at) VALUES (?,?,?,?,?,?,?,?)').run(`${pos}:${code}`, pos, 's1', code, phone, 'Khách Ảo', now, now);
  for (const [pos, pid, name] of [['thuy-san', 'p1', 'Men Ảo Thủy Sản'], ['bio-nano', 'p2', 'Men Ảo Bio'], ['bio-nano', 'p3', 'Men Ảo Bio']])
    raw.prepare('INSERT INTO pos_products (id,pos_id,product_id,variation_id,product_name,fetched_at) VALUES (?,?,?,?,?,?)').run(`${pos}:${pid}`, pos, pid, pid, name, now);
  raw.prepare("INSERT INTO zalo_tasks (id,no,title,assignee_id,assigner_id,created_at,updated_at) VALUES ('t1',1,'Việc ảo','a','b',?,?)").run(now, now);
  raw.prepare("INSERT INTO zalo_meetings (id,no,title,start_at,created_by,created_at,updated_at) VALUES ('m1',1,'Họp ảo',?,'b',?,?)").run(now, now, now);
});
after(() => raw.close());

void test('chủ hệ thống: đủ loại, SĐT đủ số, đơn đúng mã', async () => {
  const r = await run('khách ảo an', owner);
  assert.deepEqual(r.customer?.map((h) => h.id).sort(), ['bio-nano:0901000333', 'thuy-san:0901000111']);
  assert.match(r.customer![0].sub!, /0901000/);
  assert.deepEqual(ids(await run('12345', owner)).filter((x) => x.startsWith('order')), ['order:thuy-san:12345']);
  assert.deepEqual((await run('0901000222', owner)).customer?.map((h) => h.id), ['bio-nano:0901000222']);
  assert.deepEqual((await run('nhân viên ảo', owner)).staff?.map((h) => h.id), ['nv-1', 'nv-2'], 'người đã nghỉ không hiện');
  assert.deepEqual((await run('men ảo bio', owner)).product?.map((h) => h.title), ['Men Ảo Bio'], 'gộp theo tên sản phẩm');
  assert.deepEqual((await run('thủy sản', owner)).pos?.map((h) => h.id), ['thuy-san']);
});

void test('giám đốc: thấy đủ SĐT như chủ hệ thống', async () => {
  assert.match((await run('khách ảo bình', director)).customer![0].sub!, /0901000222/);
});

void test('leader 1 POS, không có trang khách/đơn/hồ sơ: không thấy khách, đơn, nhân viên; sản phẩm và POS chỉ trong POS mình', async () => {
  const r = await run('khách ảo an', lead);
  assert.equal(r.customer, undefined);
  assert.equal((await run('12345', lead)).order, undefined);
  assert.equal((await run('nhân viên ảo', lead)).staff, undefined);
  assert.deepEqual((await run('men ảo', lead)).product?.map((h) => h.title), ['Men Ảo Thủy Sản']);
  assert.equal((await run('bio', lead)).pos, undefined);
});

void test('nhân viên 1 POS: khách và đơn chỉ trong POS mình, SĐT che', async () => {
  const r = await run('khách ảo an', staff);
  assert.deepEqual(r.customer?.map((h) => h.title), ['Khách Ảo An Bio']);
  assert.doesNotMatch(r.customer![0].sub!, /0901000333/);
  assert.doesNotMatch(JSON.stringify(r), /0901000333/, 'SĐT không nằm ở bất cứ trường nào trả về');
  assert.equal((await run('12345', staff)).order, undefined, 'đơn POS khác không lộ');
  assert.deepEqual((await run('67890', staff)).order?.map((h) => h.id), ['bio-nano:67890']);
  assert.doesNotMatch((await run('67890', staff)).order![0].sub!, /0901000222/);
  assert.equal((await run('0901000111', staff)).customer, undefined, 'SĐT POS khác không lộ');
});

void test('việc V1, họp H1 chỉ cho người được giao việc', async () => {
  assert.deepEqual((await run('V1', owner, true)).task?.map((h) => h.id), ['t1']);
  assert.deepEqual((await run('h1', owner, true)).meeting?.map((h) => h.id), ['m1']);
  assert.equal((await run('V1', staff, false)).task, undefined);
});

void test('Mentor và tài khoản giới hạn team không nhận khách, đơn, nhân viên', () => {
  const mentor = { role: 'mentor', views: ['customers', 'raw-orders', 'ho-so'], posIds: null, team: 'all' } as Who;
  const scoped = { ...owner, role: 'lead', teamScope: { dept: 'sale', ids: ['wt_a'] } } as unknown as Who;
  for (const who of [mentor, scoped]) for (const k of ['customer', 'order', 'staff'] as const) assert.equal(recordPlan('khách 12345', who).has(k), false);
});

void test('đơn chỉ tra đúng mã: không câu nào đọc raw_pos_orders theo LIKE; chữ quá ngắn hay quá dài không gọi D1', async () => {
  sqls.length = 0;
  for (const q of ['khách ảo', '12345', '0901000111', 'ab12', 'men']) await run(q, owner);
  const rawSql = sqls.filter((s) => /raw_pos_orders/.test(s));
  assert.ok(rawSql.length > 0);
  for (const s of rawSql) { assert.doesNotMatch(s, /LIKE/i); assert.match(s, /WHERE id IN/); }
  sqls.length = 0;
  await run('a', owner);
  await run('x'.repeat(61), owner);
  assert.equal(sqls.length, 0);
});

void test('trả lời ≤ 150 ms trên số ảo (trung bình 20 lần)', async () => {
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) await run(i % 2 ? 'khách ảo an' : '12345', owner, true);
  const avg = (performance.now() - t0) / 20;
  assert.ok(avg <= 150, `${avg.toFixed(1)} ms`);
  console.log(`tìm bản ghi: ${avg.toFixed(1)} ms / lần`);
});

