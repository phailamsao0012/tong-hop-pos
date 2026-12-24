// Mọi báo cáo có đụng tới ghi chú khách: thêm ghi chú ĐÃ XOÁ vào đâu thì kết quả vẫn y như cũ, bỏ dấu xoá thì kết quả phải đổi
// (plan 2026-12-17-ghi-chu-trong-ngay mục 11.8, 25/12/2026). Mã, tên, số đều là số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as staffDetail } from '../app/api/reports/staff-detail/route';
import { parseAccess } from '../lib/auth/access';
import { advisorReasonQuery, advisorReport } from '../lib/bot/advisor';
import { handleCommand } from '../lib/bot/bot';
import { callsHistory } from '../lib/reports/calls-history';
import { buildCallsDay, demCuocNhanh, ensureCallsDailyTables } from '../lib/reports/calls-daily';
import { callsReport } from '../lib/reports/calls-report';
import { customerNotesFull } from '../lib/reports/care-notes';
import { careReport } from '../lib/reports/care-report';
import { loadCustomerTimeline } from '../lib/reports/customer-timeline';
import { mentorReport } from '../lib/teams/staff-scope';
import { POS } from '../lib/shared/report-model';

const NGAY = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], LUC = Date.parse('2026-12-24T09:00:00Z'), ALL = POS.map((p) => p.id);
type Don = { id: string; pos: string; ma: string; khach: string; phone: string; nv: string; at: string };

void test('ghi chú đã xoá: thêm vào đâu thì mọi báo cáo vẫn y như cũ; bỏ dấu xoá thì báo cáo nào cũng đổi', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: LUC });
  t.mock.method(console, 'error', () => {}); // chưa có mốc quét theo người: trang Cuộc gọi báo ra log, không liên quan bài này
  const { raw, db } = await demoWorld(NGAY, LUC);
  try {
    const owner = await loginAs(raw, 'owner'), user = { ...parseAccess({ role: 'owner' }), userId: owner };
    raw.exec("UPDATE raw_pos_orders SET customer_id='kh-'||id WHERE customer_id IS NULL");
    const don = (raw.prepare(`SELECT o.id, o.pos_id AS pos, o.source_order_id AS ma, o.customer_id AS khach, o.phone, o.seller_id AS nv, o.created_at AS at FROM raw_pos_orders o
      WHERE o.phone<>'' AND o.seller_id IN (SELECT pos_user_id FROM hr_pos_team WHERE team IN ('sale','cskh')) ORDER BY o.created_at, o.id`).all() as Don[]);
    assert.ok(don.length > 100);
    const khach = raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,note_count,last_note_at,fetched_at) VALUES (?,?,?,?,?,?,1,?,?) ON CONFLICT DO NOTHING');
    const ghi = raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,phone,author_id,message,order_id,created_at,fetched_at,removed_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
    const gio = (iso: string, phut: number) => new Date(Date.parse(iso.replace(' ', 'T').slice(0, 19) + 'Z') + phut * 60_000).toISOString().slice(0, 19), xong = '2026-12-24T09:00:00';
    for (const [i, d] of don.entries()) {
      khach.run(`${d.pos}:${d.khach}`, d.pos, d.khach, 'Khách ảo', d.phone, d.nv, gio(d.at, 1), xong);
      ghi.run(`n${i}`, d.pos, d.khach, d.phone, d.nv, 'Khách hỏi giá', d.ma, gio(d.at, 1), xong, null);
    }
    // Người viết không khớp nhân viên nào: trang Cuộc gọi và /dongbo đếm riêng.
    ghi.run('la', don[0].pos, don[0].khach, don[0].phone, 'nguoi-la', 'ảo', null, gio(don[0].at, 3), xong, null);
    const mau = don.find((d) => raw.prepare("SELECT 1 FROM hr_pos_team WHERE pos_user_id=? AND team='cskh'").get(d.nv) && d.at >= '2026-12-23T17:00:00')!, sale = don.find((d) => raw.prepare("SELECT 1 FROM hr_pos_team WHERE pos_user_id=? AND team='sale'").get(d.nv))!;
    // Mentor chính là người bán `mau`: khung khách của Mentor chỉ hiện ghi chú của người mình.
    raw.prepare("UPDATE hr_employees SET main_user_id='mentor-ao' WHERE id=(SELECT employee_id FROM hr_pos_team WHERE pos_user_id=?)").run(mau.nv);
    const mentor = { ...parseAccess({ role: 'mentor' }), userId: 'mentor-ao' }, ky = { start: NGAY[0], end: NGAY[3] };
    // Đơn chưa chốt của `sale` có lý do lấy từ ghi chú khách; đơn đã rời "Mới" của kỳ thì cố vấn đọc ghi chú.
    raw.prepare("UPDATE raw_pos_orders SET status_code=0 WHERE id=?").run(sale.id);
    raw.prepare("UPDATE raw_pos_orders SET status_code=6, first_closed_at=? WHERE id=?").run(mau.at, mau.id);
    raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,name,seller_id,orders,updated_at) VALUES (?,?,?,?,?,1,?) ON CONFLICT(id) DO NOTHING').run(`${mau.pos}:${mau.phone}`, mau.pos, mau.phone, 'Khách ảo', mau.nv, xong);

    const chup = async () => {
      raw.exec("DELETE FROM app_settings WHERE key LIKE 'calls_coverage%'");
      const goi = async (team: 'all' | 'sale' | 'cskh') => { const { coverage, ...r } = await callsReport({ posIds: ALL, ...ky, team, unit: null }, LUC); return { ...r, la: [coverage.unknownAuthorNotes, coverage.unknownAuthors] }; };
      const q = advisorReasonQuery(ALL, ky.start, ky.end, '');
      return {
        'Cuộc gọi': await goi('all'), 'Cuộc gọi Sale': (await goi('sale')).staff, 'Cuộc gọi CSKH': (await goi('cskh')).staff,
        'Lịch sử một người': await callsHistory(mau.nv, ky.start, ky.end, ALL, LUC),
        'Khách theo nhân viên': await careReport({ posIds: ALL, assigned: mau.nv, q: '', minDays: 0, size: 200, page: 1, sort: 'note_old' }),
        'Khung ghi chú khách': await customerNotesFull(mau.pos, mau.khach),
        'Dòng thời gian khách': await loadCustomerTimeline(db, user, mau.phone, []),
        'Chi tiết nhân viên': ((await (await staffDetail(new Request(`http://local/api/reports/staff-detail?${new URLSearchParams({ ...ky, team: 'all', sellerId: sale.nv })}`))).json()) as { orders: { id: string; customerNote: unknown }[] }).orders,
        'Khách của Mentor': await (await mentorReport(db, mentor, new Request(`http://local/api/reports/customer-detail?${new URLSearchParams({ ...ky, customerId: `${mau.pos}:${mau.khach}` })}`))).json(),
        'Cố vấn': (await advisorReport(db, { ...ky, posIds: ALL, team: 'all', unit: null }, ['cskh'])).viz.cskh,
        'Lý do của cố vấn': raw.prepare(q.sql).all(...q.binds).map((r) => ({ ...r })),
        '/dongbo': await handleCommand('/dongbo'),
      };
    };
    const truoc = await chup();
    // Dữ liệu dựng phải chạm tới từng báo cáo, nếu không phép so bên dưới không có ý nghĩa.
    assert.ok(truoc['Khung ghi chú khách'].notes.length && truoc['Dòng thời gian khách']!.notes && (truoc['Khách của Mentor'] as { notes: unknown[] }).notes.length, 'khách mẫu phải có ghi chú');
    assert.ok(truoc['Chi tiết nhân viên'].some((o) => o.customerNote) && truoc['Cố vấn']!.notes! > 0 && truoc['Lý do của cố vấn'].some((r) => /hỏi giá/.test(String((r as { messages: string }).messages))));

    // Mỗi khách thêm một ghi chú đã xoá, mới hơn ghi chú thật và cách 40 phút (đủ thành một cuộc riêng nếu bị đếm).
    for (const [i, d] of don.entries()) ghi.run(`x${i}`, d.pos, d.khach, d.phone, d.nv, 'ĐÃ XOÁ', d.ma, gio(d.at, 41), xong, '2026-12-24T08:00:00');
    ghi.run('la-x', don[0].pos, don[0].khach, don[0].phone, 'nguoi-la-2', 'ĐÃ XOÁ', null, gio(don[0].at, 43), xong, '2026-12-24T08:00:00');
    const sau = await chup();
    for (const k of Object.keys(truoc) as (keyof typeof truoc)[]) assert.deepEqual(sau[k], truoc[k], `${k}: ghi chú đã xoá làm đổi kết quả`);
    assert.doesNotMatch(JSON.stringify(sau), /ĐÃ XOÁ/);

    // Sổ đêm của các ngày đã qua cũng không tính, và bằng đếm thẳng.
    await ensureCallsDailyTables(db);
    const dem = () => demCuocNhanh(db, { posIds: ALL, start: NGAY[0], end: NGAY[2], now: LUC }), thang = await dem();
    for (const d of NGAY.slice(0, 3)) await buildCallsDay(db, d, LUC);
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM calls_daily_days').get()!.n, 3);
    assert.deepEqual(await dem(), thang);

    raw.exec('UPDATE customer_notes SET removed_at=NULL');
    const song = await chup();
    assert.deepEqual((Object.keys(truoc) as (keyof typeof truoc)[]).filter((k) => JSON.stringify(song[k]) === JSON.stringify(truoc[k])), [], 'các báo cáo này không đọc tới ghi chú vừa thêm');
  } finally { logout(); raw.close(); }
});
