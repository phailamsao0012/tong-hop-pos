import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUTES,
  buildRoutes,
  routeOf,
  routeOfPath,
  slugVi,
  deptHome,
} from '../lib/shared/duong-dan';
import { DEPT_LAYOUT } from '../lib/shared/nav-structure';
import { PAGE_LIST } from '../lib/shared/page-list';

void test('bỏ dấu tiếng Việt thành đường dẫn', () => {
  assert.equal(slugVi('Cài đặt báo cáo'), 'cai-dat-bao-cao');
  assert.equal(slugVi('Chi phí & ROAS'), 'chi-phi-va-roas');
  assert.equal(slugVi('Trong ngày · chốt nóng'), 'trong-ngay-chot-nong');
  assert.equal(slugVi('Đơn nguồn Pancake'), 'don-nguon-pancake');
});

void test('mỗi trang trên menu có đường dẫn, không trùng', () => {
  const paths = ROUTES.map((r) => r.path);
  assert.equal(
    new Set(paths).size,
    paths.length,
    'không hai trang chung một đường dẫn',
  );
  for (const p of PAGE_LIST)
    assert.ok(routeOf(p.id), `thiếu đường dẫn cho ${p.id}`);
  for (const d of DEPT_LAYOUT)
    for (const s of d.sections)
      for (const [id] of s.tabs)
        assert.ok(routeOf(id, d.key)?.path.startsWith('/'));
  for (const r of ROUTES) assert.match(r.path, /^\/[a-z0-9-]+(\/[a-z0-9-]+)?$/);
});

void test('đường dẫn mở lại đúng trang, đúng bộ phận', () => {
  assert.equal(
    routeOf('giao-viec-bao-cao')?.path,
    '/giao-viec/cai-dat-bao-cao',
  );
  assert.deepEqual(routeOf('giao-viec-bao-cao')?.trail, [
    'Giao việc',
    'Cài đặt báo cáo',
  ]);
  assert.equal(routeOf('sale-overview')?.path, '/sale/tong-quan');
  assert.equal(routeOf('growth', 'cskh')?.path, '/cskh/tang-truong');
  assert.equal(
    routeOf('growth', 'khong-co')?.path,
    '/sale/tang-truong',
    'bộ phận lạ thì lấy chỗ đầu tiên',
  );
  for (const r of ROUTES) {
    const back = routeOfPath(r.path);
    assert.equal(back?.view, r.view);
    assert.equal(back?.dept, r.dept);
  }
  assert.equal(routeOfPath('/Sale/Tong-Quan/')?.view, 'sale-overview');
  assert.equal(routeOfPath('/'), undefined);
  assert.equal(routeOfPath('/khong-co-trang-nay'), undefined);
});

void test('trang lẻ ngoài bộ phận có đường dẫn một chặng', () => {
  const r = buildRoutes([
    { id: 'luong', label: 'Lương' },
    { id: 'sale-overview', label: 'Tổng quan Sale' },
  ]);
  assert.equal(r.find((x) => x.view === 'luong')?.path, '/luong');
  assert.equal(
    r.filter((x) => x.view === 'sale-overview').length,
    1,
    'trang đã có trong bộ phận thì không thêm đường lẻ',
  );
});

void test('chặng bộ phận về tab đầu tiên được xem', () => {
  assert.equal(deptHome('sale', () => true)?.view, 'sale-overview');
  assert.equal(
    deptHome('sale', (id) => id !== 'sale-overview')?.view,
    'sale-teams',
  );
  assert.equal(
    deptHome('sale', () => false),
    undefined,
  );
});
