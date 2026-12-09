import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyDb } from './support/d1-sqlite';
import { demCuocTheoNgay, TRANG_GHI_CHU } from '../lib/reports/calls-count';
import { callsTodayShared } from '../lib/reports/cskh-badge';
import { callsReport } from '../lib/reports/calls-report';

// Số ảo, tên ảo. created_at lưu UTC không có Z như customer_notes; VN = UTC+7.
const vnAt = (day: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h - 7, m)).toISOString().slice(0, 19);
};
const ins = (raw: { exec(sql: string): void }, rows: [id: string, author: string | null, customer: string, at: string, message: string][]) => {
  const v = rows.map(([id, a, c, at, m]) => `('${id}','p','${c}',${a === null ? 'NULL' : `'${a}'`},'${m}','${at}','${at}')`).join(',');
  raw.exec(`INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ${v}`);
};

void test('đếm cuộc theo người × ngày: gộp, khách chen giữa, sáng chiều, knm, giữ số ghi chú và số khách như cũ', async () => {
  const f = emptyDb();
  try {
    const d = '2026-11-20';
    ins(f.raw, [
      ['n1', 'a', 'A', vnAt(d, '08:00'), 'Hỏi thăm ao'],
      ['n2', 'a', 'A', vnAt(d, '08:10'), 'Gọi lại, khách đồng ý'],
      ['n3', 'a', 'B', vnAt(d, '08:20'), 'knmx2'],
      ['n4', 'a', 'A', vnAt(d, '08:25'), 'Tư vấn thêm'],
      ['n5', 'a', 'A', vnAt(d, '15:00'), 'Gọi lại theo hẹn'],
      ['n6', 'b', 'C', vnAt(d, '09:00'), 'knm'],
      ['n7', null, 'C', vnAt(d, '09:00'), 'x'],
      ['n8', null, 'C', vnAt(d, '09:05'), 'x'],
      ['n9', 'a', 'A', vnAt('2026-11-21', '08:00'), 'Ngày sau'],
    ]);
    const rows = await demCuocTheoNgay(f.db, { posIds: ['p'], start: d, end: '2026-11-21', now: Date.UTC(2026, 11, 1) });
    const of = (author: string, day: string) => rows.find((r) => r.authorId === author && r.day === day)!;
    const a = of('a', d);
    assert.deepEqual([a.notes, a.customers, a.tong.cuoc, a.tong.khongNgheMay, a.tong.goiDuoc], [5, 2, 4, 1, 3]);
    const b = of('b', d);
    assert.deepEqual([b.tong.cuoc, b.tong.khongNgheMay], [1, 1]);
    // Không rõ người viết: mỗi ghi chú một cuộc.
    assert.equal(of('', d).tong.cuoc, 2);
    assert.equal(of('a', '2026-11-21').tong.cuoc, 1);
    // Thứ tự cố định: ngày tăng dần rồi mã người viết.
    assert.deepEqual(rows.map((r) => `${r.day}|${r.authorId}`), [`${d}|`, `${d}|a`, `${d}|b`, '2026-11-21|a']);
  } finally { f.raw.close(); }
});

void test('ngày nhiều hơn một trang: phân trang theo (created_at, id) không mất không trùng, kể cả cùng một giây', async () => {
  const f = emptyDb();
  try {
    const d = '2026-11-20', at = vnAt(d, '10:00');
    const n = TRANG_GHI_CHU + 3;
    const rows: [string, string, string, string, string][] = [];
    for (let i = 0; i < n; i++) rows.push([`k${String(i).padStart(6, '0')}`, 'a', `C${i}`, at, `Nội dung ${i}`]);
    for (let i = 0; i < rows.length; i += 500) ins(f.raw, rows.slice(i, i + 500));
    const out = await demCuocTheoNgay(f.db, { posIds: ['p'], start: d, end: d, now: Date.UTC(2026, 11, 1) });
    assert.equal(out.length, 1);
    assert.equal(out[0].notes, n);
    assert.equal(out[0].customers, n);
    assert.equal(out[0].tong.cuoc, n);
  } finally { f.raw.close(); }
});

void test('bảng Cuộc gọi: trường cũ giữ cách tính, thêm số cuộc; xếp theo số cuộc', async () => {
  const f = emptyDb();
  try {
    f.raw.exec("INSERT INTO pos_shops(id,name,shop_id) VALUES ('p','POS ảo','1'); INSERT INTO pos_users(id,pos_id,user_id,name,fetched_at) VALUES ('p:a','p','a','Người ảo CSKH','2026-11-09'),('p:b','p','b','Người ảo 2 CSKH','2026-11-09')");
    const d = '2026-11-09';
    ins(f.raw, [
      ['n1', 'a', 'A', vnAt(d, '08:00'), 'a1'], ['n2', 'a', 'A', vnAt(d, '08:05'), 'a2'], ['n3', 'a', 'A', vnAt(d, '08:10'), 'a3'],
      ['n4', 'b', 'B', vnAt(d, '08:00'), 'b1'], ['n5', 'b', 'C', vnAt(d, '08:05'), 'knm'],
    ]);
    const r = await callsReport({ posIds: ['p'], start: d, end: d, team: 'all', unit: null });
    const a = r.staff.find((s) => s.authorId === 'a')!, b = r.staff.find((s) => s.authorId === 'b')!;
    assert.deepEqual([a.notes, a.customers, a.cuoc, a.activeDays], [3, 1, 1, 1]);
    assert.deepEqual([b.notes, b.customers, b.cuoc, b.khongNgheMay, b.goiDuoc], [2, 2, 2, 1, 1]);
    assert.equal(a.byDay[d].cuoc, 1);
    assert.equal(r.staff[0].authorId, 'b');
  } finally { f.raw.close(); }
});

void test('huy hiệu menu: số cuộc hôm nay nhớ chung 2 phút, hết hạn thì đọc lại', async () => {
  const f = emptyDb();
  try {
    const now = Date.UTC(2026, 10, 20, 5, 0); // 12h00 giờ VN
    const d = '2026-11-20';
    f.raw.exec("INSERT INTO pos_users(id,pos_id,user_id,name,department,fetched_at) VALUES ('p:a','p','a','Người ảo CSKH','CSKH','2026-11-09')");
    ins(f.raw, [['n1', 'a', 'A', vnAt(d, '08:00'), 'a1'], ['n2', 'a', 'A', vnAt(d, '08:05'), 'a2']]);
    const first = await callsTodayShared(f.db, ['p'], now);
    ins(f.raw, [['n3', 'a', 'B', vnAt(d, '09:00'), 'b1']]);
    assert.equal(await callsTodayShared(f.db, ['p'], now + 60000), first, 'trong 2 phút dùng lại số đã nhớ');
    assert.equal(await callsTodayShared(f.db, ['p'], now + 2 * 60000), first + 1, 'hết 2 phút đọc lại');
  } finally { f.raw.close(); }
});
