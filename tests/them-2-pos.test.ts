// Thêm POS (01/12/2026): HÔ HẤP - COMBO 2. 02/12/2026 bỏ POS MGT (cửa hàng tổng trên Pancake, đưa vào sẽ cộng trùng). Dữ liệu ảo (thế giới demo), không số thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { setPancakeTransport } from '../lib/pancake/pancake';
import { DEFAULT_BUDGET, runScheduledSync } from '../lib/pancake/sync';
import { resetSegmentReadyMemo } from '../lib/reports/stats';
import { overviewReport } from '../lib/reports/overview-report';
import { POS, POS_GOC, isUnconnectedNewPos } from '../lib/shared/report-model';
import { posIcon } from '../lib/shared/pos-icons';
import { POS_SHORT } from '../lib/shared/pos-short';
import { POS_BEFORE_0112, restoreSavedPos, savedPosValue } from '../lib/shared/pos-saved';
import { allowedPos, parseAccess } from '../lib/auth/access';
import { matchShops } from '../lib/pancake/shop-map';
import { parsePos } from '../lib/bot/bot-parse';

const DAY = '2026-10-03';
const NEW = ['ho-hap-combo-2'];
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

void test('danh sách POS: 7 POS, không có MGT (cửa hàng tổng), mã không trùng, đủ màu --pos-1..7 sáng và tối', () => {
  assert.equal(POS.length, 7);
  assert.ok(!POS.some((p) => (p.id as string) === 'mgt'), 'không còn POS MGT');
  assert.ok(!read('app/globals.css').includes('--pos-8'), 'bỏ màu --pos-8');
  assert.equal(new Set(POS.map((p) => p.id)).size, POS.length);
  assert.deepEqual(POS.slice(6).map((p) => [p.id, p.name]), [['ho-hap-combo-2', 'MGT - HÔ HẤP & COMBO 2']]);
  assert.equal(POS.find((p) => p.id === 'mgt-apex')?.name, 'MGT - APEX');
  const css = read('app/globals.css');
  for (let i = 1; i <= POS.length; i++) {
    assert.equal(css.match(new RegExp(`--pos-${i}:#[0-9a-f]{6}`, 'g'))?.length, 2, `--pos-${i} có ở cả nền sáng và tối`);
    assert.ok(css.includes(`--color-pos-${i}: var(--pos-${i})`), `--color-pos-${i}`);
  }
  for (const p of POS) assert.ok(POS_SHORT[p.id], `${p.id}: thiếu tên ngắn trong pos-short`);
});

void test('hàng nút POS: 7 nút vẫn một dòng ở 1366 nhờ tên ngắn, tên đủ cho trình đọc màn hình và tooltip', () => {
  // Ước độ rộng (chữ 12,5px đậm vừa ≈ 7,5px / ký tự; mỗi nút thêm viền, lề, biểu tượng 22px, dấu tích ≈ 61px; khe 6px; "POS:" và "Tất cả" ≈ 70px).
  // 1366 − sidebar 15,5rem (248px) − lề trang 2 × 24px = 1070px.
  const width = (names: string[]) => names.reduce((a, n) => a + n.length * 7.5 + 61, 0) + (names.length + 1) * 6 + 70;
  const short = POS.map((p) => posIcon(p.id)?.short ?? p.name);
  assert.ok(width(short) <= 1070, `tên ngắn rộng ${width(short)}px`);
  assert.equal(new Set(short).size, POS.length, 'tên ngắn không trùng');
  const view = read('app/pos-vien.tsx');
  assert.match(view, /className="pn-f">\{p\.name\}<\/span><span className="pn-s" aria-hidden="true">/);
  assert.match(view, /<div className="poschips /);
  const css = read('app/globals.css');
  assert.match(css, /\.poschips \{ container-type: inline-size; \}/);
  assert.match(css, /@container \(max-width: \d+rem\)/);
});

void test('POS đã lưu trong trình duyệt: đủ 6 POS cũ hoặc "all" thành đủ 7 POS; chọn một phần thì giữ nguyên; mã mgt cũ bị bỏ qua', () => {
  const all = POS.map((p) => p.id);
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112], all, true), all, 'khoá cũ lưu đủ 6 POS = Tất cả');
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112].reverse(), all, true), all);
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112], all), [...POS_BEFORE_0112], 'khoá mới: bỏ chọn POS mới thì giữ nguyên');
  assert.deepEqual(restoreSavedPos('all', all), all);
  assert.deepEqual(restoreSavedPos(null, all), all);
  assert.deepEqual(restoreSavedPos(['khong-co'], all), all);
  assert.deepEqual(restoreSavedPos(['oxytetra', 'mgt-apex'], all), ['mgt-apex', 'oxytetra']);
  // 02/12/2026: máy đã lưu mã 'mgt' (bản 01/12) thì bỏ qua, không lỗi, không kéo theo MGT - APEX.
  assert.deepEqual(restoreSavedPos(['mgt'], all), all, 'chỉ còn mã mgt cũ = Tất cả');
  assert.deepEqual(restoreSavedPos(['mgt', 'bio-nano'], all), ['bio-nano']);
  assert.deepEqual(restoreSavedPos(['mgt', 'ho-hap-combo-2', ...POS_BEFORE_0112], all), all);
  assert.deepEqual(restoreSavedPos(POS_BEFORE_0112.slice(0, 5), all, true), POS_BEFORE_0112.slice(0, 5));
  assert.equal(savedPosValue(all, all), 'all');
  assert.deepEqual(savedPosValue(['ho-hap-combo-2', 'bio-nano'], all), ['ho-hap-combo-2', 'bio-nano']);
  assert.deepEqual(savedPosValue([...POS_BEFORE_0112], all), [...POS_BEFORE_0112]);
});

void test('Tổng quan: tổng công ty = cộng đủ 7 POS; tổng tăng đúng phần POS mới, số từng POS cũ không đổi', async () => {
  resetSegmentReadyMemo();
  const { raw } = await demoWorld([DAY], Date.parse('2026-10-04T03:00:00Z'));
  try {
    const all = await overviewReport({ posIds: POS.map((p) => p.id), start: DAY, end: DAY });
    const rows = all.current.byPos;
    for (const id of NEW) assert.ok((rows.find((r) => r.posId === id)?.closedOrders ?? 0) > 0, `${id}: có đơn chốt ảo`);
    assert.equal(all.current.total.closedNet, rows.reduce((a, r) => a + r.closedNet, 0), 'doanh thu tổng = cộng 7 POS');
    assert.equal(all.current.total.closedOrders, rows.reduce((a, r) => a + r.closedOrders, 0), 'đơn chốt tổng = cộng 7 POS');
    const oldIds = POS.map((p) => p.id).filter((id) => !NEW.includes(id));
    const old = await overviewReport({ posIds: oldIds, start: DAY, end: DAY });
    const added = rows.filter((r) => NEW.includes(r.posId)).reduce((a, r) => a + r.closedNet, 0);
    assert.equal(all.current.total.closedNet - old.current.total.closedNet, added, 'tổng tăng đúng phần của POS mới');
    for (const r of old.current.byPos) {
      const same = rows.find((x) => x.posId === r.posId);
      assert.equal(same?.closedNet, r.closedNet, r.posId);
      assert.equal(same?.closedOrders, r.closedOrders, r.posId);
    }
  } finally { raw.close(); }
});

void test('đồng bộ nền: 6 POS gốc đã ghép + POS mới chưa ghép → không gọi danh sách cửa hàng, không tự thêm dòng pos_shops cho POS mới', async () => {
  const { raw, db } = emptyDb();
  const paths: string[] = [];
  // Pancake giả: danh sách cửa hàng có đủ tên mọi POS (mã ảo từ 101), các đường khác trả rỗng.
  setPancakeTransport(async (url) => {
    paths.push(url.pathname);
    return url.pathname.endsWith('/shops')
      ? Response.json({ success: true, shops: POS.map((p, i) => ({ id: 101 + i, name: p.name })) })
      : Response.json({ success: true, data: [], total_entries: 0 });
  });
  const run = () => runScheduledSync({ DB: db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date('2026-10-17T03:00:00Z'), 5000, { ...DEFAULT_BUDGET, backfillCap: 0 });
  const newRows = () => Number(raw.prepare("SELECT COUNT(*) AS n FROM pos_shops WHERE id IN ('mgt','ho-hap-combo-2')").get()!.n);
  try {
    assert.deepEqual([...POS_GOC], POS.slice(0, 6).map((p) => p.id));
    POS_GOC.forEach((id, i) => raw.prepare("INSERT INTO pos_shops (id,name,shop_id,status,enabled) VALUES (?,?,?,'connected',0)").run(id, id, String(i + 1)));
    await run();
    await run();
    assert.ok(!paths.some((p) => p.endsWith('/shops')), `không gọi danh sách cửa hàng: ${paths.join(', ')}`);
    assert.equal(newRows(), 0, 'không tự thêm POS mới');
    // POS gốc mất Shop ID: lượt sau vẫn tự ghép lại đúng POS đó (như cũ), nhưng không đụng 2 POS mới.
    raw.prepare("UPDATE pos_shops SET shop_id=NULL WHERE id='bio-nano'").run();
    await run();
    assert.ok(paths.some((p) => p.endsWith('/shops')));
    assert.equal(raw.prepare("SELECT shop_id FROM pos_shops WHERE id='bio-nano'").get()!.shop_id, String(101 + POS.findIndex((p) => p.id === 'bio-nano')));
    assert.equal(newRows(), 0, 'ghép lại POS gốc không kéo theo POS mới');
  } finally { raw.close(); }
});

void test('POS mới chưa ghép là "chưa kết nối", không phải lỗi; POS gốc chưa đồng bộ vẫn là lỗi', () => {
  assert.equal(isUnconnectedNewPos('ho-hap-combo-2', null), true);
  assert.equal(isUnconnectedNewPos('ho-hap-combo-2', null, null), true);
  assert.equal(isUnconnectedNewPos('ho-hap-combo-2', '2026-12-01T15:40:00'), false, 'đã đồng bộ thì theo dõi như POS khác');
  assert.equal(isUnconnectedNewPos('ho-hap-combo-2', null, 'lỗi giả'), false, 'có lỗi thì vẫn báo');
  assert.equal(isUnconnectedNewPos('mgt-apex', null), false, 'POS gốc chưa đồng bộ vẫn báo');
});

void test('bỏ POS MGT (02/12/2026): mã mgt còn trong pos_ids_json bị bỏ qua; cửa hàng tổng MGT không ghép vào POS nào; bot "mgt" là MGT - APEX', () => {
  const a = parseAccess({ role: 'director', pos_ids_json: JSON.stringify([...POS_GOC, 'mgt', 'ho-hap-combo-2']) });
  assert.deepEqual(allowedPos(a), [...POS_GOC, 'ho-hap-combo-2']);
  assert.deepEqual(allowedPos(parseAccess({ role: 'lead', pos_ids_json: JSON.stringify(['mgt', 'bio-nano']) })), ['bio-nano']);
  assert.equal(matchShops([{ id: '7', name: 'MGT' }]).size, 0, 'cửa hàng tổng MGT không ghép');
  const m = matchShops([{ id: '2', name: 'MGT - APEX' }, { id: '7', name: 'MGT' }, { id: '8', name: 'HÔ HẤP - COMBO 2' }]);
  assert.equal(m.get('mgt-apex')?.id, '2');
  assert.equal(m.get('ho-hap-combo-2')?.id, '8');
  assert.ok(![...m.values()].some((s) => s.id === '7'));
  assert.deepEqual(parsePos(['mgt']).posIds, ['mgt-apex']);
  assert.deepEqual(parsePos(['apex']).posIds, ['mgt-apex']);
});
