import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findNamed,
  findPages,
  foldVi,
  looksNumeric,
  pushRecent,
  scoreText,
  taskNo,
} from '../lib/shared/tim-kiem';

const all = () => true;

void test('gõ không dấu vẫn ra', () => {
  assert.equal(foldVi('  Cài   Đặt '), 'cai dat');
  assert.equal(
    findPages('cai dat bao cao', all)[0]?.route.view,
    'giao-viec-bao-cao',
  );
  assert.equal(
    findPages('Cài đặt báo cáo', all)[0]?.route.view,
    'giao-viec-bao-cao',
  );
});

void test('từ hay gọi đưa tới đúng trang', () => {
  assert.ok(findPages('hoa hong', all).some((h) => h.route.view === 'luong'));
  assert.ok(
    findPages('qr', all).some((h) => h.route.view === 'giao-viec-zalo'),
  );
  assert.ok(
    findPages('ai nhan', all).some((h) => h.route.view === 'giao-viec-bao-cao'),
  );
});

void test('khớp đầu tên xếp trên khớp giữa', () => {
  assert.ok(scoreText('kpi', 'KPI team') > scoreText('kpi', 'Nhập KPI'));
  assert.ok(
    scoreText('kpi', 'Nhập KPI') >
      scoreText('kpi', 'Lương', ['kpi thưởng']) - 1,
  );
  assert.equal(scoreText('', 'KPI'), 0);
  assert.equal(scoreText('xyz', 'KPI'), 0);
});

void test('chỉ hiện trang người đó được xem, mỗi trang một dòng', () => {
  const hits = findPages('tang truong', (v) => v !== 'luong');
  assert.equal(hits.filter((h) => h.route.view === 'growth').length, 1);
  assert.equal(
    findPages('luong', (v) => v !== 'luong').some(
      (h) => h.route.view === 'luong',
    ),
    false,
  );
  assert.ok(findPages('a', all).length <= 8);
});

void test('lọc danh sách có tên', () => {
  const rows = [{ n: 'Nguyễn Văn A' }, { n: 'Trần Thị B' }, { n: 'Lê Văn C' }];
  assert.deepEqual(
    findNamed('van', rows, (r) => r.n).map((r) => r.n),
    ['Nguyễn Văn A', 'Lê Văn C'],
  );
  assert.deepEqual(
    findNamed('tran', rows, (r) => r.n).map((r) => r.n),
    ['Trần Thị B'],
  );
});

void test('mã việc, mã họp, số', () => {
  assert.deepEqual(taskNo('V12'), { kind: 'task', no: 12 });
  assert.deepEqual(taskNo('việc 7'), { kind: 'task', no: 7 });
  assert.deepEqual(taskNo('H3'), { kind: 'meeting', no: 3 });
  assert.equal(taskNo('vận đơn'), null);
  assert.ok(looksNumeric('0912 345'));
  assert.ok(!looksNumeric('kpi'));
});

void test('mở gần đây giữ 5 chỗ, mới nhất trước', () => {
  let l: string[] = [];
  for (const p of ['/a', '/b', '/c', '/a', '/d', '/e', '/f'])
    l = pushRecent(l, p);
  assert.deepEqual(l, ['/f', '/e', '/d', '/a', '/c']);
});
