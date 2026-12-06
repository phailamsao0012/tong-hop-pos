import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BO_LOC, BO_LOC_TEN, BO_LOC_TRANG, boLocCua, type BoLoc } from '../lib/shared/bo-loc-trang';
import { ROUTES } from '../lib/shared/duong-dan';
import { existsSync, readFileSync } from 'node:fs';

void test('mọi trang có đường dẫn đều khai bộ lọc ở hàng Đang xem', () => {
  for (const r of ROUTES) assert.ok(r.view in BO_LOC_TRANG, `thiếu khai bộ lọc cho trang ${r.view}`);
});

void test('chỉ dùng tên bộ lọc đã định, không lặp', () => {
  for (const [view, list] of Object.entries(BO_LOC_TRANG)) {
    assert.equal(new Set(list).size, list.length, `${view} khai trùng bộ lọc`);
    for (const f of list) assert.ok(BO_LOC.includes(f), `${view}: bộ lọc lạ ${f}`);
  }
  for (const f of BO_LOC) assert.ok(BO_LOC_TEN[f]);
});

void test('trang có lọc team hay văn phòng thì cũng có kỳ hoặc POS; trang lạ coi như không lọc', () => {
  for (const [view, list] of Object.entries(BO_LOC_TRANG))
    if (list.includes('team') || list.includes('van-phong')) assert.ok(list.includes('pos'), view);
  assert.deepEqual(boLocCua('khong-co-trang-nay'), []);
  assert.deepEqual(boLocCua('config'), []);
});

// Đầu não 06/12/2026: trang có đọc bộ lọc chung nào (gửi posIds, start/end, status, team, văn phòng lên máy chủ) thì bảng phải khai bộ lọc đó,
// để sau này thêm trang không sót. Đọc mã: dashboard.tsx nối trang → component → file, file dùng kho bộ lọc nào thì trang phải khai.
void test('trang đọc kho bộ lọc chung nào thì bảng khai bộ lọc đó', () => {
  const dash = readFileSync('app/dashboard.tsx', 'utf8');
  const lazyFile = new Map<string, string>();
  for (const m of dash.matchAll(/const (\w+) = lazy\(\(\) => import\('\.\/([\w-]+)'\)/g)) lazyFile.set(m[1], m[2]);
  const viewFiles = new Map<string, Set<string>>();
  for (const m of dash.matchAll(/view === '([\w-]+)'[^<\n]*?<(\w+)/g)) {
    const f = lazyFile.get(m[2]);
    if (f) viewFiles.set(m[1], (viewFiles.get(m[1]) ?? new Set()).add(f));
  }
  assert.ok(viewFiles.size >= 30, 'đọc được cách nối trang trong dashboard.tsx');
  const RULES: [BoLoc, RegExp][] = [
    ['ky', /usePeriod\(/],
    ['pos', /usePosIds\(|usePosStaffFilter\(/],
    ['trang-thai', /\/api\/reports\/(overview|shift|product-groups|staff-compare|cskh-origin)/],
    ['team', /useHrUnit\(/],
    ['van-phong', /useBranch\(/],
  ];
  // Một file chứa nhiều trang (cskh-view: Mua lại, Khách lâu chưa mua, Data được cấp): kho chỉ trang khác trong file dùng.
  const NGOAI_LE = new Set(['dormant cskh-view ky', 'dormant cskh-view trang-thai', 'repurchase cskh-view trang-thai']);
  const sot: string[] = [];
  for (const [view, files] of viewFiles)
    for (const f of files) {
      const p = `app/${f}.tsx`;
      if (!existsSync(p)) continue;
      const src = readFileSync(p, 'utf8');
      for (const [loc, re] of RULES)
        if (re.test(src) && !boLocCua(view).includes(loc) && !NGOAI_LE.has(`${view} ${f} ${loc}`)) sot.push(`${view} (${f}.tsx) đọc ${loc}`);
    }
  assert.deepEqual(sot, [], 'thêm bộ lọc vào lib/shared/bo-loc-trang.ts');
});
