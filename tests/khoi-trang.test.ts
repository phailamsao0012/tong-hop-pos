// Danh mục khối của ô Tìm mọi thứ (Ctrl K đợt 2, 06/12/2026): chống sót hai chiều giữa lib/shared/khoi-trang.ts và mã các trang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAGE_BLOCKS, blockOf } from '../lib/shared/khoi-trang';
import { PAGE_LIST } from '../lib/shared/page-list';

/** File vẽ ra từng trang có danh mục khối (trang hay xem + mục Cài đặt). */
const FILES: Record<string, string[]> = {
  center: ['center-view', 'exec-blocks', 'forecast-card'],
  marketing: ['marketing-view', 'mkt-cskh-card'],
  'mkt-roas': ['mkt-roas-view'],
  compare: ['compare-view'],
  'sale-overview': ['team-overview-view', 'advisor-panel'],
  'cskh-overview': ['team-overview-view'],
  shift: ['shift-view'],
  returns: ['returns-view'],
  'van-don': ['van-don-view', 'van-don-carriers-card', 'cho-xac-nhan-card', 'van-don-chi-tiet-card'],
  pipeline: ['pipeline-view'],
  luong: ['luong-view', 'luong-muc-chung'],
  'thoi-quen-xem': ['thoi-quen-xem-view'],
  'ai-ask': ['ai-ask-view'],
  config: ['dashboard', 'team-sheet-panel', 'staff-name', 'permission-tree-panel', 'marketing-teams-panel', 'hr-sync-panel',
    'kpi-dept-pos-panel', 'targets-panel', 'top-bo-phan', 'doi-bo-phan-panel', 'canh-bao-panel', 'catalog-panel', 'watch-panel'],
};
const src = (f: string) => readFileSync(new URL(`../app/${f}.tsx`, import.meta.url), 'utf8');

void test('mọi khối trong danh mục trỏ tới id có thật trên trang của nó', () => {
  // Tab dùng chung một khối thì cuộn tới `target`.
  const miss = PAGE_BLOCKS.filter((x) => { const id = x.target ?? x.id; return !(FILES[x.view] ?? []).some((f) => src(f).includes(`"${id}"`) || src(f).includes(`'${id}'`)); });
  assert.deepEqual(miss.map((x) => `${x.view}#${x.id}`), []);
});

void test('mọi thẻ khối có id cố định ở các trang đó đều có trong danh mục', () => {
  const known = new Set(PAGE_BLOCKS.map((x) => x.id));
  const miss: string[] = [];
  for (const files of Object.values(FILES))
    for (const f of files)
      for (const m of src(f).matchAll(/<(?:ChartCard|KpiCard|Surface|section|div)\b[^>]*?\bid="([a-z0-9-]+)"/g))
        if (!known.has(m[1]) && f !== 'dashboard') miss.push(`${f}: ${m[1]}`);
  assert.deepEqual(miss, []);
});

void test('id khối: chữ thường, số, gạch ngang; không trùng trong một trang; không trùng tên trang (link #trang cũ)', () => {
  const views = new Set<string>(PAGE_LIST.map((p) => p.id));
  const seen = new Set<string>();
  for (const x of PAGE_BLOCKS) {
    assert.match(x.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, x.id);
    assert.ok(!views.has(x.id), `${x.id} trùng tên trang`);
    assert.ok(views.has(x.view), `${x.view} không phải trang`);
    assert.ok(!seen.has(`${x.view}#${x.id}`), `trùng ${x.view}#${x.id}`);
    seen.add(`${x.view}#${x.id}`);
    assert.equal(x.view === 'config', !!x.section, `${x.id}: khối Cài đặt phải ghi mục, khối trang khác thì không`);
  }
  assert.equal(blockOf('config', '#sao-luu')?.section, 'sys');
  // Tab: có gợi ý mở tab; trang đích đọc đúng khoá gợi ý đó.
  assert.deepEqual(blockOf('ai-ask', 'ai-hom-qua-lech')?.hint, { 'ai-tab': 'day' });
  assert.ok(src('ai-ask-view').includes("takeNavHint('ai-tab')"));
  assert.equal(blockOf('van-don', 'theo-tung-team')?.target, 'vd-sellers');
  assert.ok(src('van-don-view').includes("takeNavHint('van-don.level')"));
  assert.equal(blockOf('center', 'sao-luu'), undefined);
});
