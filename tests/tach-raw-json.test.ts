import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Script đêm Đợt B (anh Vũ duyệt 09/12/2026): chạy đủ các bước trên một DB file ảo.
const script = new URL('../scripts/pc/tach-raw-json.ts', import.meta.url).pathname;
const tsx = new URL('../node_modules/.bin/tsx', import.meta.url).pathname;
const run = (file: string, ...a: string[]) => spawnSync(tsx, [script, file, ...a, '--nghi', '0'], { encoding: 'utf8' });

void test('chép theo lô, đối chiếu, làm rỗng cần sao lưu, VACUUM giữ số dòng; trả lại đưa JSON về cột cũ', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tach-'));
  try {
    const file = join(dir, 'thu.sqlite');
    const db = new DatabaseSync(file);
    const mig = new URL('../drizzle/', import.meta.url);
    for (const f of readdirSync(mig).filter((f) => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, mig), 'utf8').replaceAll('--> statement-breakpoint', ''));
    db.exec('PRAGMA journal_mode=WAL');
    const ins = db.prepare("INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,fetched_at,raw_json) VALUES (?,'p','1',?,'2026-10-15',?)");
    for (let i = 0; i < 3000; i++) ins.run(`p:${i}`, String(i), i % 10 === 9 ? null : JSON.stringify({ id: i, note: 'x'.repeat(50) }));
    // Đơn sync vừa ghi bản mới vào bảng riêng: chép không được đè.
    db.prepare('INSERT INTO raw_pos_order_json (id,raw_json) VALUES (?,?)').run('p:5', '{"id":5,"moi":1}');
    db.close();

    // Sao lưu làm trước bước chép (DB sau chép phình thêm bảng JSON); làm rỗng phải chấp nhận bản này.
    const backup = join(dir, 'sao-luu.sqlite'); copyFileSync(file, backup);
    // Lần đầu chỉ cho 0 phút: dừng ngay, chạy lại đi tiếp.
    assert.equal(run(file, '--buoc', 'chep', '--lo', '700', '--phut', '0').status, 3);
    const c = run(file, '--buoc', 'chep', '--lo', '700');
    assert.equal(c.status, 0, c.stderr);
    // p:5 cột cũ khác bảng mới: đối chiếu phải báo lệch, chưa cho làm rỗng.
    assert.equal(run(file, '--buoc', 'doi-chieu').status, 3);
    assert.equal(run(file, '--buoc', 'lam-rong', '--sao-luu', file).status, 2);
    const fix = new DatabaseSync(file); fix.prepare("UPDATE raw_pos_orders SET raw_json=NULL WHERE id='p:5'").run(); fix.close();
    const d = run(file, '--buoc', 'doi-chieu');
    assert.equal(d.status, 0, d.stdout + d.stderr);
    assert.match(d.stdout, /ĐỐI CHIẾU ĐẠT/);
    assert.equal(run(file, '--buoc', 'lam-rong').status, 2, 'thiếu sao lưu thì từ chối');
    // Bản sao quá nhỏ so với DB lúc bắt đầu chép thì từ chối.
    const tiny = join(dir, 'nho.sqlite'); writeFileSync(tiny, 'bản sao hỏng');
    assert.equal(run(file, '--buoc', 'lam-rong', '--sao-luu', tiny).status, 2);
    assert.ok(JSON.parse(readFileSync(`${file}.tach-raw-json.json`, 'utf8')).chepStartSize > 0);
    const l = run(file, '--buoc', 'lam-rong', '--sao-luu', backup, '--lo', '700');
    assert.equal(l.status, 0, l.stderr);
    const v = run(file, '--buoc', 'vacuum');
    assert.equal(v.status, 0, v.stdout + v.stderr);
    assert.match(v.stdout, /khớp; kiểm bảng đơn: ok/);
    const after = new DatabaseSync(file, { readOnly: true });
    const n = after.prepare('SELECT (SELECT COUNT(*) FROM raw_pos_orders WHERE raw_json IS NOT NULL) AS inrow, (SELECT COUNT(*) FROM raw_pos_order_json) AS side, (SELECT raw_json FROM raw_pos_order_json WHERE id=\'p:5\') AS p5').get();
    after.close();
    assert.deepEqual({ ...n }, { inrow: 0, side: 2700, p5: '{"id":5,"moi":1}' });
    const back = run(file, '--buoc', 'tra-lai');
    assert.equal(back.status, 0, back.stderr);
    const b = new DatabaseSync(file, { readOnly: true });
    assert.equal(b.prepare('SELECT COUNT(*) AS n FROM raw_pos_orders WHERE raw_json IS NOT NULL').get()!.n, 2700);
    b.close();
    // DB thật bị chặn nếu thiếu --db-that.
    assert.equal(spawnSync(tsx, [script, 'C:\\thp\\db\\thp.sqlite', '--buoc', 'chep'], { encoding: 'utf8' }).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
