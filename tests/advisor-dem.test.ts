// Khối Dự đoán & khuyến nghị tính một lần ban đêm (07/12/2026, lib/reports/advisor-dem.ts): bản lưu phải bằng đúng số tính trực tiếp cùng lúc,
// và route ban ngày chỉ đọc bản lưu, không chạy câu nào trên bảng đơn / sổ, kể cả khi chưa có bản.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn } from '../lib/shared/report-time';
import { advisorReport } from '../lib/bot/advisor';
import { ADVISOR_SHAPES, advisorDemKey, advisorDemNightly, advisorPosSets, readAdvisorDem } from '../lib/reports/advisor-dem';

const TODAY = todayVn();
const YESTERDAY = addDays(TODAY, -1);
const ALL = POS.map((p) => p.id);
/** 04h40 giờ VN hôm nay: trong cửa sổ tính đêm. */
const NIGHT = new Date(`${TODAY}T04:40:00+07:00`);

function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}
const HEAVY = /raw_pos_orders|raw_pos_order_items|customer_notes|stats_daily|stats_hourly|pos_users|hr_pos_team/;

void test('khoá bản tính sẵn: chỉ tất cả POS hoặc một POS; bộ phận theo thứ tự cố định', () => {
  assert.equal(advisorDemKey(ALL.slice().reverse(), 'all', ['vandon', 'sale']), JSON.stringify(['all', 'all', ['sale', 'vandon']]));
  assert.equal(advisorDemKey([ALL[2]], 'sale', ['sale']), JSON.stringify([ALL[2], 'sale', ['sale']]));
  assert.equal(advisorDemKey(ALL.slice(0, 2), 'all', ['sale']), null);
  assert.equal(advisorDemKey(['khong-co'], 'all', ['sale']), null);
  assert.equal(advisorDemKey(ALL, 'all', []), null);
  assert.equal(advisorPosSets().length * ADVISOR_SHAPES.length, (POS.length + 1) * 5);
});

void test('tính đêm: chỉ trong 04h30–06h; bản lưu bằng số tính trực tiếp; route ban ngày chỉ đọc', async () => {
  const days = [-30, -9, -2, -1, 0].map((d) => addDays(TODAY, d));
  const { db, raw } = await demoWorld(days, Date.now());
  try {
    await loginAs(raw, 'owner');
    const { GET } = await import('../app/api/reports/advisor/route');
    const url = (q: string) => new Request(`http://local/api/reports/advisor?${q}`);
    const full = 'team=all&depts=sale,cskh,mkt,vandon';

    // Chưa có bản: không tính sống, không chạy câu nặng.
    let rec = recordSql(db);
    let res = await GET(url(full));
    rec.restore();
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'missing' });
    assert.deepEqual(rec.seen.filter((s) => HEAVY.test(s)), []);

    // Ngoài cửa sổ đêm không tính.
    assert.equal(await advisorDemNightly(db, new Date(`${TODAY}T09:00:00+07:00`)), 0);
    assert.equal(await advisorDemNightly(db, new Date(`${TODAY}T06:00:00+07:00`)), 0);

    // Trong cửa sổ: tính dần tới đủ mọi bản (ngân sách lớn để xong một lượt).
    const writes = await advisorDemNightly(db, NIGHT, 600000);
    assert.equal(writes, advisorPosSets().length * ADVISOR_SHAPES.length);
    assert.equal(await advisorDemNightly(db, NIGHT, 600000), 0, 'đã đủ thì lượt sau không tính lại');

    // Bản lưu = số tính trực tiếp cùng lúc (cùng hàm, kỳ Hôm qua).
    for (const posIds of [ALL, [ALL[3]]]) for (const shape of ADVISOR_SHAPES) {
      const saved = await readAdvisorDem(db, advisorDemKey(posIds, shape.team, shape.depts)!);
      assert.ok(saved, JSON.stringify(shape));
      assert.equal(saved.day, YESTERDAY);
      const direct = await advisorReport(db, { start: YESTERDAY, end: YESTERDAY, preset: 'yesterday', posIds, team: shape.team, unit: null }, shape.depts);
      assert.deepEqual(saved.body, JSON.parse(JSON.stringify(direct)), `${posIds.length} POS ${JSON.stringify(shape)}`);
    }

    // Route ban ngày: trả bản lưu, không chạy câu nào trên bảng đơn / sổ.
    rec = recordSql(db);
    res = await GET(url(`${full}&start=2026-01-01&end=2026-01-31`));
    rec.restore();
    const body = await res.json() as { status: string; day: string; items: unknown[] };
    assert.equal(body.status, 'ok');
    assert.equal(body.day, YESTERDAY);
    assert.ok(body.items.length > 0);
    assert.deepEqual(rec.seen.filter((s) => HEAVY.test(s)), []);
    assert.ok(rec.seen.some((s) => s.includes('FROM advisor_dem')));

    // Một POS đọc bản của POS đó; nhiều POS nhưng không đủ, chi nhánh, lăng kính MKT: báo phạm vi, không tính.
    res = await GET(url(`posIds=${ALL[3]}&team=sale&depts=sale`));
    assert.equal((await res.json() as { status: string }).status, 'ok');
    for (const q of [`posIds=${ALL.slice(0, 2).join(',')}&${full}`, `${full}&mktTeam=team-a`]) {
      rec = recordSql(db);
      res = await GET(url(q));
      rec.restore();
      assert.deepEqual(await res.json(), { status: 'scope' }, q);
      assert.deepEqual(rec.seen.filter((s) => HEAVY.test(s)), [], q);
    }
    assert.equal((await GET(url('depts=no'))).status, 403);

    // Leader đã gán team: bản tính đêm là số cả bộ phận nên không mở (28/12/2026).
    const chung = async () => (await (await GET(url('team=sale&depts=sale'))).json() as { status: string; chung?: boolean });
    assert.equal((await chung()).chung, undefined);
    const saleLead = () => loginAs(raw, 'lead', { team: 'sale', views: ['sale-overview'] });
    await saleLead();
    // Leader chưa gán team không còn xem cả bộ phận (28/12/2026).
    assert.equal((await GET(url('team=sale&depts=sale'))).status, 403);
    const lead = await saleLead();
    raw.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1',?,'2026-12-25') ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .run(JSON.stringify([{ id: 'wt_00000000-0000-4000-8000-000000000001', name: 'Team ảo', dept: 'sale', memberIds: ['s'], leaderUserId: lead }]));
    assert.equal((await GET(url('team=sale&depts=sale'))).status, 403, 'Leader đã gán team: số cả bộ phận không mở nữa');
  } finally { logout(); raw.close(); }
});

void test('route advisor không nạp hàm tính', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../app/api/reports/advisor/route.ts', import.meta.url), 'utf8');
  assert.ok(!/advisorReport|lib\/bot\/advisor/.test(src));
});
