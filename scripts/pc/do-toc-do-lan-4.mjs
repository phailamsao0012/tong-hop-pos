#!/usr/bin/env node
// Kịch bản đo tốc độ 4 nhóm câu truy vấn lần 4 (17/12/2026, mục D viec-sua-lan-4.md):
// - Mở SQLite ở chế độ CHỈ ĐỌC (`readOnly: true` ở tầng C-API của node:sqlite + `PRAGMA query_only = ON`),
//   tuyệt đối KHÔNG sửa một byte nào của tệp dữ liệu thật trên PC và KHÔNG in bất kỳ tên khách, SĐT, mã đơn hay doanh thu nào.
// - Đo 1 lượt làm nóng + 5 lượt lấy trung vị (median ms), p95 (ms) và EXPLAIN QUERY PLAN cho đúng 4 câu:
//   1) Tra mã vận đơn (`customer-find.ts` bước 3b: cửa sổ 30 ngày & 120 ngày, kèm kiểm N2 chặn chuỗi chỉ có chữ);
//   2) Danh sách đơn `basis=sent` 1 tháng 6 POS (`raw-orders.ts` trang 1, kèm đối chiếu trang web mặc định M6 không đọc JSON);
//   3) Vận đơn theo ngày × hãng 1 tháng 6 POS (`app-s2-s3.ts` `loadVanDonDailyMatrix`);
//   4) Tìm khách theo đuôi số (`LIKE '%1234'`) và theo tên (`name LIKE '%...'`) trên 6 POS.
//
// Cách chạy trên PC (Windows / macOS / Linux, Node >= 22.5):
//   node scripts/pc/do-toc-do-lan-4.mjs "C:\\thp\\db-thu\\thp.sqlite"
//   node scripts/pc/do-toc-do-lan-4.mjs /duong/dan/toi/thp.sqlite --out=docs/ban-giao-lan-4/ket-qua-do-pc.md
//   node scripts/pc/do-toc-do-lan-4.mjs --synthetic          (tự kiểm cấu trúc câu lệnh trên DB giả lập trong RAM)

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');

const DEFAULT_POS_IDS = [
  'sieu-vo-gao',
  'alpha-agro',
  'bio-japan',
  'mega-farm',
  'viet-lua-vang',
  'agri-one',
];

function isTrackingCodeCandidateQuery(rawQuery) {
  const q = String(rawQuery ?? '').trim();
  if (!q || /\s/.test(q)) return false;
  const upper = q.toUpperCase();
  return /^[A-Z0-9_-]{6,32}$/.test(upper) && /[A-Z]/.test(upper) && /[0-9]/.test(upper);
}

function vnDayStartUtc(day) {
  const ms = Date.parse(`${day}T00:00:00+07:00`);
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

function addDays(day, delta) {
  const ms = Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function buildSyntheticDb(orderCount = 12_000, customerCount = 8_000) {
  const db = new DatabaseSync(':memory:');
  const drizzleDir = join(REPO_ROOT, 'drizzle');
  const files = readdirSync(drizzleDir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    db.exec(readFileSync(join(drizzleDir, f), 'utf8'));
  }
  db.exec('CREATE TABLE IF NOT EXISTS raw_pos_order_json (id TEXT PRIMARY KEY NOT NULL, raw_json TEXT)');

  const insShop = db.prepare('INSERT OR IGNORE INTO pos_shops (id, name, shop_id, status) VALUES (?, ?, ?, ?)');
  for (const [idx, pid] of DEFAULT_POS_IDS.entries()) {
    insShop.run(pid, `POS ${idx + 1}`, String(100 + idx), 'connected');
  }

  const insCust = db.prepare(
    'INSERT INTO pos_customers (id, pos_id, customer_id, name, phone, assigned_user_id, order_count, purchased_amount, fetched_at) VALUES (?, ?, ?, ?, ?, ?, 1, 500000, ?)',
  );
  const insOrder = db.prepare(
    `INSERT INTO raw_pos_orders (id, pos_id, shop_id, source_order_id, phone, customer_id, customer_name, created_at, first_sent_at, status_code, seller_id, current_total, net_total, fetched_at)
     VALUES (?, ?, '1', ?, ?, ?, ?, ?, ?, ?, 'nv_mau', 650000, 650000, ?)`,
  );
  const insJson = db.prepare('INSERT INTO raw_pos_order_json (id, raw_json) VALUES (?, ?)');
  const carriers = ['Viettel Post', 'SPX Express', 'J&T Express', 'Giao Hàng Nhanh', 'GHTK'];

  const baseMs = Date.parse('2026-12-17T03:00:00Z');
  db.exec('BEGIN');
  for (let i = 0; i < customerCount; i++) {
    const pid = DEFAULT_POS_IDS[i % DEFAULT_POS_IDS.length];
    const phone = `090${String(1_000_000 + i).slice(-7)}`;
    insCust.run(`${pid}:CUS-${i}`, pid, `CUS-${i}`, `Khach Mau Thu ${i}`, phone, 'nv_mau', '2026-12-17T00:00:00Z');
  }
  for (let i = 0; i < orderCount; i++) {
    const pid = DEFAULT_POS_IDS[i % DEFAULT_POS_IDS.length];
    const at = new Date(baseMs - (i % 90) * 86_400_000 - (i % 600) * 1000).toISOString();
    const id = `${pid}:DH${100_000 + i}`;
    const phone = `090${String(1_000_000 + (i % customerCount)).slice(-7)}`;
    const carrier = carriers[i % carriers.length];
    const tracking = `VTP${100_000 + i}VN`;
    insOrder.run(id, pid, `DH${100_000 + i}`, phone, `CUS-${i % customerCount}`, `Khach Mau Thu ${i % customerCount}`, at, at, (i % 5) + 1, at);
    insJson.run(id, JSON.stringify({ partner: { partner_name: carrier, extend_code: tracking }, note: 'mau' }));
  }
  db.exec('COMMIT');
  db.exec('PRAGMA query_only = ON');
  return { db, label: `RAM giả lập (${orderCount} đơn, ${customerCount} khách — CHỈ DÙNG TỰ KIỂM CÚ PHÁP)` };
}

function openTargetDb(args) {
  if (args.includes('--synthetic')) {
    return buildSyntheticDb();
  }
  const positional = args.find((a) => !a.startsWith('--'));
  const dbPath = positional ?? process.env.THP_DB ?? 'C:\\thp\\db-thu\\thp.sqlite';
  if (!existsSync(dbPath)) {
    console.error(`Không tìm thấy tệp SQLite tại: ${dbPath}`);
    console.error('Cách dùng: node scripts/pc/do-toc-do-lan-4.mjs <đường-dẫn-thp.sqlite> [--out=ket-qua.md]');
    console.error('Hoặc tự kiểm cú pháp trên RAM: node scripts/pc/do-toc-do-lan-4.mjs --synthetic');
    process.exit(2);
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  db.exec('PRAGMA query_only = ON');
  return { db, label: 'Bản sao SQLite chỉ đọc (readOnly: true)' };
}

function median(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function benchSelect(db, sql, binds, runs = 5) {
  const stmt = db.prepare(sql);
  const warmRows = stmt.all(...binds);
  const times = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    stmt.all(...binds);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const planRows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...binds);
  const plan = planRows.map((r) => String(r.detail ?? '')).join(' → ').replaceAll('|', '/');
  return {
    rowCountBucket: warmRows.length === 0 ? '0' : warmRows.length <= 20 ? '1..20' : warmRows.length <= 51 ? '21..51' : '>51',
    medianMs: median(times),
    p95Ms: times[times.length - 1],
    minMs: times[0],
    plan,
  };
}

const args = process.argv.slice(2);
const outArg = args.find((a) => a.startsWith('--out='))?.slice('--out='.length) ?? null;
const { db, label } = openTargetDb(args);

try {
  // Kiểm chứng N2: chuỗi chỉ có chữ (tên không dấu viết liền) phải bị chặn TRƯỚC khi xuống SQL tra mã vận đơn.
  if (isTrackingCodeCandidateQuery('nguyenvanthao') !== false || isTrackingCodeCandidateQuery('0901234567') !== false) {
    throw new Error('Lỗi N2: điều kiện lọc mã vận đơn chưa chặn chuỗi chỉ chữ hoặc chỉ số.');
  }
  if (isTrackingCodeCandidateQuery('SPXVN059990') !== true) {
    throw new Error('Lỗi N2: điều kiện lọc mã vận đơn không nhận mã hợp lệ có cả chữ và số.');
  }

  const shops = db.prepare('SELECT id FROM pos_shops ORDER BY id LIMIT 6').all().map((r) => String(r.id));
  const posIds = shops.length > 0 ? shops : DEFAULT_POS_IDS;
  const ph = posIds.map(() => '?').join(',');

  // Tự lấy mốc ngày mới nhất có đơn gửi để đo đúng 1 tháng dữ liệu thật trên bản sao PC (không in mốc hay số đơn ra ngoài nếu không cần).
  const latestRow = db.prepare('SELECT substr(MAX(first_sent_at), 1, 10) AS d FROM raw_pos_orders WHERE first_sent_at IS NOT NULL').get();
  const anchorDay = latestRow?.d && /^\d{4}-\d{2}-\d{2}$/.test(String(latestRow.d))
    ? String(latestRow.d)
    : new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

  const monthStartDay = addDays(anchorDay, -30);
  const day120Ago = addDays(anchorDay, -120);
  const startUtc30 = vnDayStartUtc(monthStartDay);
  const startUtc120 = vnDayStartUtc(day120Ago);
  const endUtcTomorrow = vnDayStartUtc(addDays(anchorDay, 1));

  const hasJsonTable = !!db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='raw_pos_order_json' LIMIT 1")
    .get();
  const rjJoin = hasJsonTable ? 'LEFT JOIN raw_pos_order_json rj_o ON rj_o.id=o.id' : '';
  const rjExpr = hasJsonTable ? 'COALESCE(rj_o.raw_json,o.raw_json)' : 'o.raw_json';
  const rjScalar = hasJsonTable
    ? 'COALESCE((SELECT j.raw_json FROM raw_pos_order_json j WHERE j.id=raw_pos_orders.id),raw_pos_orders.raw_json)'
    : 'raw_pos_orders.raw_json';
  const hasRawExpr = hasJsonTable
    ? '(raw_pos_orders.raw_json IS NOT NULL OR EXISTS (SELECT 1 FROM raw_pos_order_json j WHERE j.id=raw_pos_orders.id))'
    : '(raw_pos_orders.raw_json IS NOT NULL)';

  const cases = [
    {
      id: '1a',
      name: 'Tra mã vận đơn — cửa sổ 30 ngày (N2: chỉ chạy khi có CẢ chữ + số)',
      sql: `SELECT o.id,o.pos_id,o.source_order_id,o.phone,o.customer_id,o.customer_name,o.created_at,o.status_code,o.seller_id,o.care_id,o.creator_id,o.first_confirmed_at,o.first_confirmed_by,o.current_total,o.total_discount,o.net_total,o.total_quantity
            FROM raw_pos_orders o ${rjJoin}
            WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=?
              AND UPPER(COALESCE(json_extract(${rjExpr},'$.partner.extend_code'),'')) LIKE ? ESCAPE '\\'
            ORDER BY o.first_sent_at DESC LIMIT 15`,
      binds: [...posIds, startUtc30, 'SPXVN000999%'],
    },
    {
      id: '1b',
      name: 'Tra mã vận đơn — mở rộng 30..120 ngày khi 30 ngày trống',
      sql: `SELECT o.id,o.pos_id,o.source_order_id,o.phone,o.customer_id,o.customer_name,o.created_at,o.status_code,o.seller_id,o.care_id,o.creator_id,o.first_confirmed_at,o.first_confirmed_by,o.current_total,o.total_discount,o.net_total,o.total_quantity
            FROM raw_pos_orders o ${rjJoin}
            WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<?
              AND UPPER(COALESCE(json_extract(${rjExpr},'$.partner.extend_code'),'')) LIKE ? ESCAPE '\\'
            ORDER BY o.first_sent_at DESC LIMIT 15`,
      binds: [...posIds, startUtc120, startUtc30, 'SPXVN000999%'],
    },
    {
      id: '2a',
      name: 'Danh sách đơn basis=sent 1 tháng 6 POS (trang 1, 50 dòng, kèm hãng & mã vận đơn)',
      sql: `SELECT marketer_id,id,source_order_id,pos_id,phone,customer_name,created_at,updated_at,status_code,seller_id,seller_assigned_at,current_total,net_total,first_confirmed_at,first_confirmed_by,delivered_at,history_limited,${hasRawExpr} AS has_raw,order_source,fetched_at,
              COALESCE(json_extract(${rjScalar},'$.partner.partner_name'), json_extract(${rjScalar},'$.partner_name'), json_extract(${rjScalar},'$.partner.name')) AS carrier_name,
              json_extract(${rjScalar},'$.partner.extend_code') AS tracking_code
            FROM raw_pos_orders
            WHERE pos_id IN (${ph}) AND first_sent_at IS NOT NULL AND status_code<>7 AND first_sent_at>=? AND first_sent_at<?
            ORDER BY first_sent_at DESC, id DESC LIMIT 51 OFFSET 0`,
      binds: [...posIds, startUtc30, endUtcTomorrow],
    },
    {
      id: '2b',
      name: 'Danh sách đơn web mặc định 1 tháng 6 POS (M6: không đọc raw_pos_order_json)',
      sql: `SELECT marketer_id,id,source_order_id,pos_id,phone,customer_name,created_at,updated_at,status_code,seller_id,seller_assigned_at,current_total,net_total,first_confirmed_at,first_confirmed_by,delivered_at,history_limited,${hasRawExpr} AS has_raw,order_source,fetched_at,
              NULL AS carrier_name, NULL AS tracking_code
            FROM raw_pos_orders
            WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<?
            ORDER BY created_at DESC, id DESC LIMIT 51 OFFSET 0`,
      binds: [...posIds, startUtc30, endUtcTomorrow],
    },
    {
      id: '3',
      name: 'Vận đơn theo ngày × hãng 1 tháng 6 POS (loadVanDonDailyMatrix)',
      sql: `SELECT substr(datetime(o.first_sent_at, '+7 hours'), 1, 10) AS day,
              TRIM(COALESCE(json_extract(${rjExpr},'$.partner.partner_name'), json_extract(${rjExpr},'$.partner_name'), json_extract(${rjExpr},'$.partner.name'), '')) AS partner,
              COUNT(*) AS orders,
              COALESCE(SUM(COALESCE(o.net_total, o.current_total - COALESCE(o.total_discount, 0))), 0) AS net
            FROM raw_pos_orders o ${rjJoin}
            WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
            GROUP BY 1, 2`,
      binds: [...posIds, startUtc30, endUtcTomorrow],
    },
    {
      id: '4a',
      name: 'Tìm khách theo 4 số đuôi SĐT trên 6 POS (LIKE \'%6789\')',
      sql: `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at
            FROM pos_customers
            WHERE pos_id IN (${ph}) AND phone LIKE ? ESCAPE '\\'
            LIMIT 30`,
      binds: [...posIds, '%6789'],
    },
    {
      id: '4b',
      name: 'Tìm khách theo đầu số di động trên 6 POS (INDEXED BY idx_pos_customers_phone)',
      sql: `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at
            FROM pos_customers INDEXED BY idx_pos_customers_phone
            WHERE pos_id IN (${ph}) AND phone>=? AND phone<?
            LIMIT 30`,
      binds: [...posIds, '09012', '09013'],
    },
    {
      id: '4c',
      name: 'Tìm khách theo tên trên 6 POS (name LIKE \'%Nguyen%\')',
      sql: `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at
            FROM pos_customers
            WHERE pos_id IN (${ph}) AND phone IS NOT NULL AND (name LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')
            LIMIT 25`,
      binds: [...posIds, '%Nguyễn%', '%Nguyen%'],
    },
  ];

  const lines = [
    '# Kết quả đo tốc độ 4 nhóm truy vấn lần 4 (chế độ CHỈ ĐỌC)',
    '',
    `- Nguồn DB: ${label}`,
    `- Số POS đo: ${posIds.length} POS`,
    '- Chế độ mở tệp: `DatabaseSync(..., { readOnly: true })` + `PRAGMA query_only = ON` (0 ghi xuống đĩa, 0 in dữ liệu khách/đơn/doanh thu).',
    '- Kiểm chốt N2: `isTrackingCodeCandidateQuery("nguyenvanthao") === false` (0 câu SQL tra vận đơn khi gõ chữ không có số).',
    '- Phương pháp: 1 lượt làm nóng + 5 lượt đo, lấy trung vị (`median ms`) và lượt chậm nhất (`p95/max ms`).',
    '',
    '| Mã | Câu truy vấn | Trung vị (ms) | Chậm nhất (ms) | Cỡ kết quả | EXPLAIN QUERY PLAN |',
    '|---|---|---:|---:|---|---|',
  ];

  for (const c of cases) {
    const r = benchSelect(db, c.sql, c.binds, 5);
    lines.push(`| ${c.id} | ${c.name} | ${r.medianMs.toFixed(2)} | ${r.p95Ms.toFixed(2)} | ${r.rowCountBucket} | \`${r.plan}\` |`);
  }

  const output = `${lines.join('\n')}\n`;
  process.stdout.write(output);
  if (outArg) {
    writeFileSync(resolve(process.cwd(), outArg), output, 'utf8');
  }
} finally {
  db.close();
}
