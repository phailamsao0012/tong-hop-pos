// Lệnh nạp mã trên PC (scripts/pc/nap-ma-voucher.mjs): bảng giống hệt lib/voucher/bang.ts, kiểm kỹ trước khi ghi, không in mã nào. Mọi mã ở đây đều giả.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { BANG_VOUCHER } from '../lib/voucher/bang';
import { maAo } from '../lib/demo/voucher';

type Bo = { id: number; ten: string; dau: string; tuKhoa: string[]; han: string; so: number; ma: string };
/** Mã giả khác nhau ít nhất 2 ký tự, như danh sách thật. */
const MA = maAo().reduce<string[]>((ds, m) => (ds.every((x) => Array.from(x).filter((c, i) => c !== m[i]).length > 1) ? [...ds, m] : ds), []);
const bo = (id: number, tu: number, so = 5, x: Partial<Bo> = {}): Bo => ({ id, ten: `Quà ${id}`, dau: `XX-Y${id}-`, tuKhoa: ['quà'], han: '2027-02-15', so, ma: MA.slice(tu, tu + so).join(' '), ...x });
const dau = (ds: Bo[]) => createHash('sha256').update(ds.map((b) => `${b.id}|${b.dau}|${b.han}|${b.ma}`).join('\n')).digest('hex');
const COT = "SELECT type,name,tbl_name,sql FROM sqlite_master WHERE tbl_name LIKE 'voucher_%' ORDER BY name";

function dung(t: TestContext) {
  const thu = mkdtempSync(join(tmpdir(), 'nap-voucher-')), db = join(thu, 'web.sqlite'), tep = join(thu, 'ma.json');
  t.after(() => rmSync(thu, { recursive: true, force: true }));
  const d = new DatabaseSync(db);
  d.exec('CREATE TABLE raw_pos_orders (id TEXT PRIMARY KEY); CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT)'); d.close();
  const chay = (ds: Bo[], o: { ghi?: boolean; sha?: string } = {}) => {
    writeFileSync(tep, JSON.stringify({ bo: ds, sha256: o.sha ?? dau(ds) }));
    const r = spawnSync(process.execPath, ['scripts/pc/nap-ma-voucher.mjs', '--db', db, '--tep', tep, ...(o.ghi === false ? [] : ['--ghi'])], { encoding: 'utf8' });
    const ra = `${r.stdout}${r.stderr}`;
    for (const m of MA) assert.ok(!ra.includes(m), 'không in mã nào');
    return { ma: r.status, ra };
  };
  const doc = <T>(sql: string) => { const x = new DatabaseSync(db, { readOnly: true }); try { return x.prepare(sql).all() as T[]; } finally { x.close(); } };
  return { chay, doc, db };
}

void test('tạo bảng giống hệt lib/voucher/bang.ts, nạp đủ tờ đúng thứ tự, chạy lại không ghi gì', (t) => {
  const f = dung(t), ds = [bo(1, 0), bo(2, 5)];
  const r = f.chay(ds);
  assert.equal(r.ma, 0, r.ra); assert.match(r.ra, /bộ 1 có 5 tờ, hạn 2027-02-15; bộ 2 có 5 tờ/);
  const mau = new DatabaseSync(':memory:'); for (const s of BANG_VOUCHER) mau.exec(s);
  assert.deepEqual(f.doc(COT).map((x) => ({ ...(x as object) })), mau.prepare(COT).all().map((x) => ({ ...x }))); mau.close();
  assert.deepEqual(f.doc<{ ma: string; bo: number; stt: number; don_phat: null }>('SELECT ma,bo,stt,don_phat FROM voucher_ma ORDER BY bo,stt').map((x) => `${x.bo}-${x.stt}-${x.ma}-${String(x.don_phat)}`), MA.slice(0, 10).map((m, i) => `${i < 5 ? 1 : 2}-${(i % 5) + 1}-${m}-null`));
  assert.deepEqual(f.doc<{ tu_khoa: string }>('SELECT tu_khoa FROM voucher_bo').map((x) => JSON.parse(x.tu_khoa) as string[]), [['quà'], ['quà']]);
  // Đã phát, đã sửa tên quà rồi chạy lại: không đụng tới.
  const d = new DatabaseSync(f.db); d.exec(`UPDATE voucher_ma SET don_phat='p:1' WHERE bo=1 AND stt=1; UPDATE voucher_bo SET ten='Tên mới' WHERE id=1`); d.close();
  const lai = f.chay(ds);
  assert.equal(lai.ma, 0); assert.match(lai.ra, /không ghi gì/);
  assert.equal(f.doc<{ n: number }>("SELECT COUNT(*) AS n FROM voucher_ma WHERE don_phat='p:1'")[0].n, 1); assert.equal(f.doc<{ ten: string }>('SELECT ten FROM voucher_bo WHERE id=1')[0].ten, 'Tên mới');
  // Thêm một bộ mới sau này.
  assert.equal(f.chay([bo(3, 10)]).ma, 0); assert.equal(f.doc<{ n: number }>('SELECT COUNT(*) AS n FROM voucher_ma')[0].n, 15);
});

void test('chưa có --ghi thì chỉ kiểm: không tạo bảng, không ghi', (t) => {
  const f = dung(t), r = f.chay([bo(1, 0)], { ghi: false });
  assert.equal(r.ma, 0); assert.match(r.ra, /cần thêm 5 tờ/); assert.match(r.ra, /chưa ghi gì/); assert.deepEqual(f.doc(COT), []);
});

void test('tệp sai thì dừng, không ghi gì: chép sai mã, sai thứ tự, thiếu mã, trùng, hai mã gần giống, sai hạn, sai database', (t) => {
  const f = dung(t), dung1 = bo(1, 0), ma = dung1.ma.split(' ');
  const sai = (ds: Bo[], cau: RegExp, sha?: string) => { const r = f.chay(ds, { sha }); assert.equal(r.ma, 1, r.ra); assert.match(r.ra, cau); assert.deepEqual(f.doc(COT), []); };
  sai([{ ...dung1, ma: [MA[20], ...ma.slice(1)].join(' ') }], /dấu kiểm không khớp/, dau([dung1]));
  sai([{ ...dung1, ma: [ma[1], ma[0], ...ma.slice(2)].join(' ') }], /dấu kiểm không khớp/, dau([dung1]));
  sai([{ ...dung1, ma: ma.slice(1).join(' ') }], /có 4 mã, cần 5/);
  sai([dung1, bo(2, 4)], /mã 1-5 và 2-1 trùng nhau/);
  sai([{ ...dung1, so: 6, ma: `${dung1.ma} ${ma[0].replace(/[A-Z]/, (c) => (c === 'A' ? 'C' : 'A'))}` }], /chỉ khác một ký tự/);
  sai([{ ...dung1, ma: ['ABCDEF', ...ma.slice(1)].join(' ') }], /mã thứ 1 không đúng dạng/);
  sai([{ ...dung1, han: '2027-02-30' }], /ngày hết hạn/); sai([{ ...dung1, han: '2027-13-01' }], /ngày hết hạn/); sai([{ ...dung1, dau: 'xx' }], /phần đầu mã/); sai([dung1, { ...bo(2, 5), dau: 'XX-Y1-' }], /trùng phần đầu/);
  const d = new DatabaseSync(f.db); d.exec('DROP TABLE raw_pos_orders'); d.close();
  sai([dung1], /không phải database của web tổng/);
});

void test('đã nạp rồi mà đưa danh sách khác cho cùng một bộ thì không ghi đè', (t) => {
  const f = dung(t);
  f.chay([bo(1, 0)]);
  const r = f.chay([bo(1, 10)]); assert.equal(r.ma, 1); assert.match(r.ra, /Không ghi đè/);
  const trung = f.chay([bo(4, 3)]); assert.equal(trung.ma, 1); assert.match(trung.ra, /đã có trong bộ 1/);
  // Bộ mới có mã chỉ lệch một ký tự với tờ đã nạp của bộ khác: gõ nhầm một ký tự là ra tờ của người khác, nên không nhận.
  const [dau0] = MA, gan = `${dau0.slice(0, 5)}${dau0[5] === '3' ? '4' : '3'}`, lech = f.chay([{ ...bo(4, 10), ma: [...MA.slice(10, 14), gan].join(' ') }]);
  assert.equal(lech.ma, 1); assert.match(lech.ra, /mã 4-5 chỉ khác một ký tự với tờ 1-1 đã có trong database/); assert.ok(!lech.ra.includes(gan), 'không in mã');
  assert.equal(f.doc<{ n: number }>('SELECT COUNT(*) AS n FROM voucher_ma')[0].n, 5);
});
