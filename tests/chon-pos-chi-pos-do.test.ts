// Chọn POS là lớp tính đầu tiên (anh Vũ 12/11/2026: "chọn POS nào chỉ tính dữ liệu POS đó và nhân sự POS đó; mọi thông số ở mọi bảng").
// Cách kiểm: thế giới demo đủ 7 POS. Với từng POS X, gọi mọi API trả số (tests/support/pos-scope-routes.ts) chọn đúng POS X
// (1) trên D1 đủ mọi POS và (2) trên bản sao D1 đã xoá hết dòng của POS khác. Route nào bỏ qua bộ lọc POS (lấy số, khách,
// người của POS khác) thì hai lượt lệch nhau và test hỏng. Mỗi lượt chạy ở tiến trình con riêng để cache trong module không lẫn.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';
import { POS } from '../lib/shared/report-model';
import { POS_SCOPE_ROUTES, POS_SCOPE_SKIP } from './support/pos-scope-routes';

type Dump = Record<string, Record<string, { status: number; body: unknown }>>;

type Share = { sel: number; all: number };
/** Lệch được phép, kèm lý do (quyết định riêng của anh Vũ cho đúng bảng đó): norm bỏ phần được phép trước khi so.
 *  Khoá: tên API trong pos-scope-routes.ts. */
const ALLOWED: Record<string, { reason: string; norm: (body: unknown) => unknown }> = {
  'staff-profile': {
    reason: 'pos / posNames = các POS người này có tài khoản (nút chọn POS trong hồ sơ, anh Vũ 07/11/2026); huy hiệu xét toàn công ty và ghi rõ "toàn công ty, mọi POS" (quy tắc POS mục E); số trong hồ sơ vẫn phải khớp',
    norm: (b) => ({ ...(b as object), pos: undefined, posNames: undefined, badges: undefined }),
  },
  'pos-share': {
    reason: 'all = mẫu số mọi POS để chia mục tiêu theo POS (anh Vũ 12/11/2026, câu 2 chọn A); phần của POS đang chọn (sel) vẫn phải khớp',
    norm: (b) => {
      const g = b as { company: Share; byUser: Record<string, Share>; empPos?: Record<string, Share> };
      const sel = (m: Record<string, Share> = {}) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.sel).map(([k, v]) => [k, v.sel]));
      return { ...g, company: g.company.sel, byUser: sel(g.byUser), empPos: sel(g.empPos) };
    },
  },
  // Bậc thang CSKH: anh Vũ 27/11/2026 "nếu bắt nguồn từ pos khác cũng k tính, chỉ ghi ở note nhỏ" → phải đọc đơn đầu ở POS khác
  // để loại khách đó và ghi chú nguồn. Đơn T1, T2… và tên / người cầm khách chỉ lấy ở POS đang chọn: xem tests/care-ladder-pos.test.ts.
  'care-ladder': { reason: 'khách bắt nguồn POS khác: loại và ghi chú theo POS (anh Vũ 27/11/2026)', norm: () => null },
  'care-ladder-list': { reason: 'như care-ladder', norm: () => null },
};

/** Chỗ lệch đầu tiên giữa hai JSON (đường dẫn + hai giá trị), để báo lỗi dễ đọc. */
function firstDiff(a: unknown, b: unknown, path = '$'): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)?.slice(0, 120)} ≠ ${JSON.stringify(b)?.slice(0, 120)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: kiểu khác`;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return `${path}.length: ${a.length} ≠ ${b.length}`;
  const keys = new Set([...Object.keys(a), ...Object.keys(b as object)]);
  for (const k of keys) {
    const d = firstDiff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}

function run(args: string[]) {
  return new Promise<Dump>((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv.filter((a) => !a.startsWith('--test')), join(import.meta.dirname, 'support/pos-scope-dump.ts'), ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [], err: Buffer[] = [];
    child.stdout.on('data', (b: Buffer) => out.push(b));
    child.stderr.on('data', (b: Buffer) => err.push(b));
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`tiến trình con lỗi (${code}): ${Buffer.concat(err).toString().slice(-2000)}`));
      try { resolve(JSON.parse(Buffer.concat(out).toString()) as Dump); } catch (e) { reject(e as Error); }
    });
  });
}

void test('mọi route GET dưới app/api/reports có trong danh sách kiểm POS hoặc có lý do bỏ qua', () => {
  const root = join(import.meta.dirname, '..', 'app');
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : e.name === 'route.ts' ? [join(dir, e.name)] : []);
  const listed = new Set(Object.values(POS_SCOPE_ROUTES).map((u) => u.split('?')[0]));
  const missing = walk(join(root, 'api', 'reports')).map((f) => '/' + relative(root, f).replace(/\\/g, '/').replace(/\/route\.ts$/, ''))
    .filter((p) => !listed.has(p) && !(p in POS_SCOPE_SKIP));
  assert.deepEqual(missing, [], 'route báo cáo mới phải thêm vào tests/support/pos-scope-routes.ts');
});

void test('chọn từng POS: mọi API chỉ ra số của POS đó (so với D1 chỉ còn POS đó)', { timeout: 300000 }, async (t) => {
  // Kỳ xem 06–08/12; hai ngày tháng 11 làm lịch sử (đơn đã nhận, khách mua lại).
  const days = ['2026-12-06', '2026-12-07', '2026-12-08'];
  const nowIso = '2026-12-08T09:00:00.000Z';
  const { raw, db } = await demoWorld(['2026-11-20', '2026-11-21', ...days], Date.parse(nowIso));
  // Demo sinh SĐT riêng từng POS; cho 1/4 số đơn mỗi POS dùng SĐT của POS kế bên để có khách mua ở nhiều POS (chỗ dễ lộ số POS khác nhất).
  const phonesOf = (pos: string) => raw.prepare("SELECT DISTINCT phone FROM raw_pos_orders WHERE pos_id=? AND phone<>'' ORDER BY phone").all(pos).map((r) => String(r.phone));
  const borrowed = POS.map((_, i) => phonesOf(POS[(i + 1) % POS.length].id));
  POS.forEach((p, i) => {
    const ids = raw.prepare('SELECT id FROM raw_pos_orders WHERE pos_id=? ORDER BY id').all(p.id).map((r) => String(r.id));
    ids.forEach((id, j) => { if (j % 4 === 0 && borrowed[i].length) raw.prepare('UPDATE raw_pos_orders SET phone=? WHERE id=?').run(borrowed[i][(j / 4) % borrowed[i].length], id); });
  });
  for (const p of POS) for (const m of ['2026-11', '2026-12']) await buildCustomerStatsMonth(db, p.id, m);
  // Nhân sự POS đó: người bán / chăm sóc / marketer không có đơn ở một POS thì bỏ tài khoản ở POS đó (lượt "chỉ POS X" bỏ luôn dòng team của họ).
  raw.exec(`DELETE FROM pos_users WHERE NOT EXISTS (SELECT 1 FROM raw_pos_orders o WHERE o.pos_id=pos_users.pos_id AND pos_users.user_id IN (o.seller_id,o.care_id,o.marketer_id))
    AND EXISTS (SELECT 1 FROM raw_pos_orders o WHERE pos_users.user_id IN (o.seller_id,o.care_id,o.marketer_id))`);
  // Khách được phân công (pos_customers) cho Chăm sóc khách / bậc thang: người chăm sóc của đơn mới nhất.
  raw.exec(`INSERT INTO pos_customers (id,pos_id,customer_id,phone,assigned_user_id,fetched_at)
    SELECT pos_id||':'||phone, pos_id, 'c-'||phone, phone, (SELECT o2.care_id FROM raw_pos_orders o2 WHERE o2.pos_id=o.pos_id AND o2.phone=o.phone AND o2.care_id<>'' ORDER BY o2.created_at DESC LIMIT 1), '${nowIso}'
    FROM raw_pos_orders o WHERE phone IS NOT NULL AND phone<>'' GROUP BY pos_id, phone`);
  const id = await loginAs(raw, 'owner');
  // Người / khách có đơn ở POS X, ưu tiên ai có đơn ở nhiều POS nhất (dễ lộ số của POS khác nhất).
  const top = (col: string, pos: string) => String(raw.prepare(`SELECT ${col} AS v FROM raw_pos_orders WHERE ${col} IS NOT NULL AND ${col}<>''
    AND ${col} IN (SELECT ${col} FROM raw_pos_orders WHERE pos_id=?) GROUP BY ${col} ORDER BY COUNT(DISTINCT pos_id) DESC, COUNT(*) DESC, ${col} LIMIT 1`).get(pos)?.v ?? '');
  const vars: Record<string, Record<string, string>> = {};
  for (const p of POS) vars[p.id] = { S: days[0], E: days[2], T: days[2], M: days[2].slice(0, 7), P: p.id, SELLER: top('seller_id', p.id), CARE: top('care_id', p.id), MKT: top('marketer_id', p.id), PHONE: top('phone', p.id) };
  const dir = mkdtempSync(join(tmpdir(), 'pos-scope-'));
  try {
    const world = join(dir, 'world.sqlite');
    raw.exec(`VACUUM INTO '${world}'`);
    raw.close();
    const copy = (name: string) => { const f = join(dir, `${name}.sqlite`); copyFileSync(world, f); return f; };
    const json = JSON.stringify(vars);
    const [full, ...alone] = await Promise.all([
      run([copy('all'), '*', `tok-${id}`, nowIso, json]),
      ...POS.map((p) => run([copy(p.id), p.id, `tok-${id}`, nowIso, json])),
    ]);
    const leaks: string[] = [], bad: string[] = [];
    let compared = 0;
    POS.forEach((p, i) => {
      for (const name of Object.keys(POS_SCOPE_ROUTES)) {
        const a = full[p.id][name], b = alone[i][p.id][name];
        if (a.status !== 200) { bad.push(`${p.id} ${name} ${a.status} ${JSON.stringify(a.body).slice(0, 200)}`); continue; }
        compared++;
        const norm = ALLOWED[name]?.norm ?? ((x: unknown) => x);
        const d = a.status === b.status ? firstDiff(norm(a.body), norm(b.body)) : `status ${a.status} ≠ ${b.status}`;
        if (d) leaks.push(`${p.id} ${name}: ${d}`);
      }
    });
    t.diagnostic(`${compared} lượt so; không 200: ${bad.length}`);
    for (const b of bad) t.diagnostic(b);
    assert.deepEqual(bad, [], 'API phải trả 200 khi chọn một POS');
    assert.deepEqual(leaks, [], 'số của POS khác lọt vào khi chỉ chọn một POS');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
