// Gợi ý người trong POS khi thêm vào Danh bạ Zalo (anh Vũ 17/12/2026, plan chung E6). Tên, mã đều giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import {
  contactOfGoiY,
  foldVi,
  groupGoiY,
  loadGoiY,
  matchGoiY,
  type GoiYRow,
} from '../lib/zalo/goi-y-nguoi';

const row = (
  p: Partial<GoiYRow> & { pos_user_id: string; employee_name: string },
): GoiYRow => ({
  employee_id: null,
  team: 'sale',
  department: 'Team A',
  code: null,
  status: 'dang_lam',
  emp_status: 'dang_lam',
  left_on: null,
  ...p,
});
const TODAY = '2026-12-17';

void test('foldVi bỏ dấu, đ thành d', () => {
  assert.equal(foldVi('  Nguyễn  Đức Anh '), 'nguyen duc anh');
});

void test('groupGoiY gộp nhiều tài khoản POS của một người, bỏ người đã nghỉ', () => {
  const list = groupGoiY(
    [
      row({
        pos_user_id: 'u1',
        employee_id: 'e1',
        employee_name: 'Trần Thị Bích',
        code: 'NV001',
      }),
      row({
        pos_user_id: 'u2',
        employee_id: 'e1',
        employee_name: 'Trần Thị Bích',
        code: 'NV001',
      }),
      row({
        pos_user_id: 'u3',
        employee_id: 'e2',
        employee_name: 'Lê Văn Cường',
        status: 'da_nghi',
      }),
      row({
        pos_user_id: 'u4',
        employee_id: 'e3',
        employee_name: 'Phạm Dũng',
        emp_status: 'da_nghi',
      }),
      row({
        pos_user_id: 'u5',
        employee_id: 'e4',
        employee_name: 'Hoàng Em',
        left_on: '2026-12-01',
      }),
      row({ pos_user_id: 'u6', employee_name: 'An Chưa Hồ Sơ' }),
    ],
    new Map([
      ['u1', ['p1']],
      ['u2', ['p2']],
    ]),
    TODAY,
  );
  assert.deepEqual(
    list.map((g) => g.name),
    ['An Chưa Hồ Sơ', 'Trần Thị Bích'],
  );
  const bich = list[1];
  assert.deepEqual(bich.posUserIds, ['u1', 'u2']);
  assert.equal(bich.posNames.length, 2);
  assert.equal(list[0].key, 'pos:u6');
});

void test('matchGoiY: 1 chữ đã ra gợi ý, mã NV trước, không dấu vẫn khớp, tối đa 8', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    key: `k${i}`,
    name: `Nguyễn Văn ${String.fromCharCode(65 + i)}`,
    code: `NV${100 + i}`,
    dept: 'sale',
    unit: '',
    posUserIds: [`u${i}`],
    posNames: [],
  }));
  const list = [
    ...many,
    {
      key: 'x',
      name: 'Ngân Hà',
      code: 'N01',
      dept: 'cskh',
      unit: '',
      posUserIds: ['ux'],
      posNames: [],
    },
  ];
  assert.equal(matchGoiY(list, 'n').length, 8);
  assert.equal(matchGoiY(list, 'n01')[0].key, 'x');
  assert.equal(matchGoiY(list, 'nv105')[0].name, 'Nguyễn Văn F');
  assert.equal(matchGoiY(list, 'ngan')[0].key, 'x');
  assert.equal(matchGoiY(list, 'van c')[0].name, 'Nguyễn Văn C');
  assert.deepEqual(matchGoiY(list, '   '), []);
});

void test('contactOfGoiY: trùng mã người bán POS hoặc trùng tên thì báo Đã có; bỏ qua sếp và người ngoài', () => {
  const g = {
    key: 'e1',
    name: 'Trần Thị Bích',
    code: 'NV001',
    dept: 'sale',
    unit: '',
    posUserIds: ['u1', 'u2'],
    posNames: [],
  };
  const c = (id: string, name: string, kind: string, ids: string[] = []) => ({
    id,
    name,
    kind,
    pos_seller_ids: JSON.stringify(ids),
  });
  assert.equal(contactOfGoiY(g, [c('a', 'Khác', 'staff', ['u2'])])?.id, 'a');
  assert.equal(contactOfGoiY(g, [c('b', 'tran thi bich', 'leader')])?.id, 'b');
  assert.equal(
    contactOfGoiY(g, [
      c('c', 'Trần Thị Bích', 'ngoai'),
      c('d', 'Trần Thị Bích', 'boss', ['u1']),
    ]),
    null,
  );
  assert.equal(
    contactOfGoiY(g, [
      { id: 'e', name: 'Ai đó', kind: 'staff', pos_seller_ids: 'hỏng' },
    ]),
    null,
  );
});

void test('loadGoiY đọc bản sao nhân sự + tài khoản POS', async () => {
  const { raw, db } = emptyDb({ DEMO_MODE: '1' });
  raw
    .prepare(
      "INSERT INTO hr_employees (id,code,full_name,status) VALUES ('e1','NV001','Trần Thị Bích','dang_lam'),('e2','NV002','Lê Văn Cường','da_nghi')",
    )
    .run();
  raw
    .prepare(
      "INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES ('u1','e1','Trần Thị Bích','sale','Team A','dang_lam'),('u2','e2','Lê Văn Cường','cskh','Team B','dang_lam')",
    )
    .run();
  raw
    .prepare(
      "INSERT INTO pos_users (id,pos_id,user_id,name,fetched_at) VALUES ('p1:u1','p1','u1','Bích','2026-12-17T00:00:00Z')",
    )
    .run();
  const list = await loadGoiY(db, TODAY);
  assert.equal(list.length, 1);
  assert.equal(list[0].code, 'NV001');
  assert.deepEqual(list[0].posUserIds, ['u1']);
});
