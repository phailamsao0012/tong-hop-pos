// CHỈ CHẠY TRÊN PC. Đợt B "nhanh như Pancake" (anh Vũ duyệt 09/12/2026, plan docs/plans/2026-12-09-nhanh-nhu-pancake):
// chuyển JSON gốc đơn từ cột raw_pos_orders.raw_json sang bảng raw_pos_order_json, rồi VACUUM cho bảng đơn gọn lại.
// Mặc định từ chối DB thật C:\thp\db\thp.sqlite: thử trên BẢN CHÉP trước; DB thật phải thêm --db-that (chỉ khi Đầu não báo).
// Chỉ in số đếm, số giây, mã băm rút gọn. KHÔNG in nội dung đơn, SĐT hay tên người.
//
// Chạy:  npx tsx scripts/pc/tach-raw-json.ts <db> --buoc <bước> [tuỳ chọn]
// Các bước, chạy theo thứ tự; mỗi bước có giới hạn thời gian riêng, quá giờ thì dừng an toàn, chạy lại là đi tiếp:
//   chep      (web vẫn chạy)  chép JSON cột cũ sang bảng mới theo lô rowid, INSERT OR IGNORE (bản sync vừa ghi luôn mới hơn). --phut 90
//   doi-chieu (web vẫn chạy)  đếm đơn có JSON cột cũ mà thiếu ở bảng mới, so từng dòng cột cũ = bảng mới, băm 200 mẫu. --phut 30
//   lam-rong  (web vẫn chạy)  cần doi-chieu đạt trong 6 giờ và --sao-luu <file> (bản chép DB trong 12 giờ, làm trước bước chep là đủ). Làm rỗng cột cũ theo
//                             lô, chỉ dòng có bảng mới giữ đúng JSON đó. --phut 60
//   vacuum    (WEB PHẢI DỪNG) cần cột cũ đã rỗng hết. VACUUM ở tiến trình con, quá --phut (mặc định 40) thì giết tiến trình con:
//                             VACUUM chưa xong thì DB giữ nguyên như trước. Sau đó quick_check riêng bảng đơn (--phut-kiem 15) và đếm dòng.
//   tra-lai   (đường quay lại) chép JSON từ bảng mới về cột cũ, để chạy lại bản web trước đợt B. --phut 90
// Tuỳ chọn chung: --lo 2000 (số dòng mỗi lô), --nghi 30 (mili giây nghỉ giữa lô), --do-login <url> --dung-login-giay 3 (đo web
// mỗi 50 lô, chậm thì dừng), --db-that.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { RAW_JSON_TABLE_SQL } from '../../lib/pancake/raw-json';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const str = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const num = (name: string, def: number) => { const v = str(name); return v === null ? def : Number(v); };
const step = str('--buoc') ?? '';
if (!file || !existsSync(file)) { console.error('Thiếu hoặc sai đường dẫn DB.'); process.exit(2); }
if (/[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file) && !args.includes('--db-that')) {
  console.error('Đây là DB thật. Thử trên bản chép trước; muốn chạy DB thật thì thêm --db-that (chỉ khi có lệnh).');
  process.exit(2);
}
const DEFAULT_MIN: Record<string, number> = { chep: 90, 'doi-chieu': 30, 'lam-rong': 60, vacuum: 40, 'tra-lai': 90, 'vacuum-con': 0, 'kiem-con': 0 };
if (!(step in DEFAULT_MIN)) { console.error('--buoc phải là: chep, doi-chieu, lam-rong, vacuum, tra-lai'); process.exit(2); }
const minutes = num('--phut', DEFAULT_MIN[step]);
const deadline = Date.now() + minutes * 60000;
const batch = num('--lo', 2000), pauseMs = num('--nghi', 30);
const stateFile = `${file}.tach-raw-json.json`;
type State = { chep?: number; chepStartSize?: number; lamRong?: number; traLai?: number; doiChieu?: { at: string; ok: boolean } };
const readState = (): State => { try { return JSON.parse(readFileSync(stateFile, 'utf8')) as State; } catch { return {}; } };
const saveState = (s: State) => writeFileSync(stateFile, JSON.stringify(s, null, 1));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0);

const db = new DatabaseSync(file);
// Web có lúc giữ khoá ghi hơn 10 s (lần chạy thật 09/12/2026: "database is locked" sau 74 s): chờ tới 60 s, lô vẫn khoá thì thử lại.
db.exec('PRAGMA busy_timeout=60000');
db.exec(RAW_JSON_TABLE_SQL);
const one = (sql: string, ...p: (string | number)[]) => db.prepare(sql).get(...p) as Record<string, number | string | null>;
const maxRowid = Number(one('SELECT COALESCE(MAX(rowid),0) AS m FROM raw_pos_orders').m);

const loginUrl = str('--do-login'), loginStopS = num('--dung-login-giay', 3);
async function webSlow() {
  if (!loginUrl) return false;
  const s0 = Date.now();
  try { await fetch(loginUrl, { signal: AbortSignal.timeout(15000) }); } catch { /* lỗi mạng = chậm */ }
  return (Date.now() - s0) / 1000 > loginStopS;
}

/** Chạy theo lô rowid từ `from` tới hết; trả rowid đã xong và lý do dừng (null = xong hết). */
async function walk(from: number, sql: string, label: string): Promise<{ done: number; stop: string | null; changed: number }> {
  const stmt = db.prepare(sql);
  let at = from, changed = 0, n = 0;
  while (at < maxRowid) {
    if (Date.now() > deadline) return { done: at, stop: `hết ${minutes} phút`, changed };
    if (n % 50 === 0 && n > 0) {
      if (await webSlow()) return { done: at, stop: 'web chậm', changed };
      db.exec('PRAGMA wal_checkpoint(PASSIVE)');
      console.log(`${label}: rowid ${at}/${maxRowid}, đổi ${changed} dòng, ${secs()} s`);
    }
    const to = Math.min(at + batch, maxRowid);
    // Câu SELECT (đối chiếu) cộng cột n; câu ghi cộng số dòng đổi.
    for (let attempt = 1; ; attempt++) {
      try {
        changed += sql.trimStart().startsWith('SELECT') ? Number((stmt.get(at, to) as { n: number }).n) : Number(stmt.run(at, to).changes);
        break;
      } catch (e) {
        if (!/locked|busy/i.test(String(e)) || attempt >= 5) throw e;
        console.log(`${label}: DB đang khoá ở rowid ${at}, thử lại lần ${attempt + 1}`);
        await sleep(5000);
      }
    }
    at = to; n++;
    if (pauseMs) await sleep(pauseMs);
  }
  return { done: at, stop: null, changed };
}
const left = () => Number(one('SELECT COUNT(*) AS n FROM raw_pos_orders WHERE raw_json IS NOT NULL').n);

if (step === 'chep') {
  const st = readState();
  // Ghi cỡ DB lúc bắt đầu chép (trước khi bảng mới làm DB phình): bước lam-rong so bản sao lưu với cỡ này.
  if (!st.chepStartSize) saveState({ ...st, chepStartSize: statSync(file).size });
  const r = await walk(st.chep ?? 0, `INSERT OR IGNORE INTO raw_pos_order_json (id,raw_json)
    SELECT id,raw_json FROM raw_pos_orders WHERE rowid>? AND rowid<=? AND raw_json IS NOT NULL`, 'chép');
  saveState({ ...readState(), chep: r.done });
  console.log(r.stop ? `DỪNG (${r.stop}) ở rowid ${r.done}; chạy lại để đi tiếp.` : 'CHÉP XONG.', `Chép ${r.changed} dòng, ${secs()} s.`);
  process.exit(r.stop ? 3 : 0);
}

if (step === 'doi-chieu') {
  const missing = Number(one(`SELECT COUNT(*) AS n FROM raw_pos_orders o WHERE o.raw_json IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM raw_pos_order_json j WHERE j.id=o.id)`).n);
  const counts = one('SELECT (SELECT COUNT(*) FROM raw_pos_orders) AS orders, (SELECT COUNT(*) FROM raw_pos_order_json) AS side');
  console.log(`đơn ${counts.orders}, bảng mới ${counts.side}, cột cũ còn JSON ${left()}, thiếu ở bảng mới ${missing}`);
  const r = await walk(0, `SELECT COUNT(*) AS n FROM raw_pos_orders o JOIN raw_pos_order_json j ON j.id=o.id
    WHERE o.rowid>? AND o.rowid<=? AND o.raw_json IS NOT NULL AND o.raw_json<>j.raw_json`, 'so');
  const differ = r.stop ? -1 : r.changed;
  const samples = db.prepare(`SELECT o.raw_json AS a, (SELECT j.raw_json FROM raw_pos_order_json j WHERE j.id=o.id) AS b
    FROM raw_pos_orders o WHERE o.rowid IN (SELECT rowid FROM raw_pos_orders WHERE raw_json IS NOT NULL ORDER BY random() LIMIT 200)`).all() as { a: string; b: string | null }[];
  const hash = (v: string | null) => (v === null ? 'null' : createHash('sha256').update(v).digest('hex').slice(0, 12));
  const badSamples = samples.filter((s) => hash(s.a) !== hash(s.b)).length;
  console.log(`mẫu băm: ${samples.length} mẫu, lệch ${badSamples}${samples[0] ? `, ví dụ ${hash(samples[0].a)}` : ''}`);
  const ok = !r.stop && missing === 0 && differ === 0 && badSamples === 0;
  saveState({ ...readState(), doiChieu: { at: new Date().toISOString(), ok } });
  console.log(r.stop ? `DỪNG (${r.stop}), chưa so hết.` : `lệch toàn bộ: ${differ}`, ok ? 'ĐỐI CHIẾU ĐẠT.' : 'ĐỐI CHIẾU CHƯA ĐẠT.', `${secs()} s`);
  process.exit(ok ? 0 : 3);
}

if (step === 'lam-rong') {
  const st = readState();
  if (!st.doiChieu?.ok || Date.now() - Date.parse(st.doiChieu.at) > 6 * 3600000) { console.error('Chưa có đối chiếu đạt trong 6 giờ.'); process.exit(2); }
  const backup = str('--sao-luu');
  // Bản sao lưu làm TRƯỚC bước chép là đủ (sau chép DB phình thêm cỡ bảng JSON): so với cỡ DB lúc bắt đầu chép.
  const size = st.chepStartSize ?? statSync(file).size;
  if (!backup || !existsSync(backup) || Date.now() - statSync(backup).mtimeMs > 12 * 3600000 || statSync(backup).size < size * 0.9) {
    console.error('Cần --sao-luu <bản chép DB trong 12 giờ, cỡ ≥ 90% DB lúc bắt đầu chép>.'); process.exit(2);
  }
  const r = await walk(st.lamRong ?? 0, `UPDATE raw_pos_orders SET raw_json=NULL WHERE rowid>? AND rowid<=? AND raw_json IS NOT NULL
    AND EXISTS (SELECT 1 FROM raw_pos_order_json j WHERE j.id=raw_pos_orders.id AND j.raw_json=raw_pos_orders.raw_json)`, 'làm rỗng');
  saveState({ ...readState(), lamRong: r.done });
  console.log(r.stop ? `DỪNG (${r.stop}) ở rowid ${r.done}; chạy lại để đi tiếp.` : 'LÀM RỖNG XONG.', `Rỗng ${r.changed} dòng, cột cũ còn ${left()}, ${secs()} s.`);
  process.exit(r.stop ? 3 : 0);
}

if (step === 'tra-lai') {
  const st = readState();
  const r = await walk(st.traLai ?? 0, `UPDATE raw_pos_orders SET raw_json=(SELECT j.raw_json FROM raw_pos_order_json j WHERE j.id=raw_pos_orders.id)
    WHERE rowid>? AND rowid<=? AND raw_json IS NULL AND EXISTS (SELECT 1 FROM raw_pos_order_json j WHERE j.id=raw_pos_orders.id)`, 'trả lại');
  saveState({ ...readState(), traLai: r.done, lamRong: 0 });
  console.log(r.stop ? `DỪNG (${r.stop}) ở rowid ${r.done}; chạy lại để đi tiếp.` : 'TRẢ LẠI XONG.', `${r.changed} dòng, ${secs()} s.`);
  process.exit(r.stop ? 3 : 0);
}

if (step === 'vacuum-con') { db.exec('VACUUM'); process.exit(0); }
if (step === 'kiem-con') {
  const rows = db.prepare('PRAGMA quick_check(raw_pos_orders)').all() as { quick_check: string }[];
  console.log(`quick_check raw_pos_orders: ${rows.map((r) => r.quick_check).slice(0, 3).join('; ')}`);
  process.exit(rows.length === 1 && rows[0].quick_check === 'ok' ? 0 : 4);
}

if (step === 'vacuum') {
  try { await fetch('http://127.0.0.1:8787/__pc/health', { signal: AbortSignal.timeout(3000) }); console.error('Web còn chạy ở 8787: dừng web trước.'); process.exit(2); }
  catch { /* web đã dừng */ }
  if (left() > 0) { console.error(`Cột cũ còn ${left()} dòng JSON: chạy lam-rong cho xong trước.`); process.exit(2); }
  const before = one('SELECT (SELECT COUNT(*) FROM raw_pos_orders) AS orders, (SELECT COUNT(*) FROM raw_pos_order_json) AS side');
  const sizeBefore = statSync(file).size;
  db.close();
  const child = (sub: string, limitMin: number) => new Promise<number | 'het-gio'>((resolve) => {
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], file, '--buoc', sub, ...(args.includes('--db-that') ? ['--db-that'] : [])], { stdio: 'inherit' });
    const timer = setTimeout(() => { p.kill(); resolve('het-gio'); }, limitMin * 60000);
    p.on('exit', (code) => { clearTimeout(timer); resolve(code ?? 1); });
  });
  console.log(`VACUUM bắt đầu, DB ${(sizeBefore / 1e9).toFixed(2)} GB, giới hạn ${minutes} phút.`);
  const v = await child('vacuum-con', minutes);
  if (v !== 0) { console.error(v === 'het-gio' ? 'VACUUM quá giờ, đã dừng: DB giữ nguyên như trước VACUUM.' : `VACUUM lỗi (mã ${v}): DB giữ nguyên.`); process.exit(3); }
  console.log(`VACUUM xong ${secs()} s, DB còn ${(statSync(file).size / 1e9).toFixed(2)} GB.`);
  const k = await child('kiem-con', num('--phut-kiem', 15));
  const check = new DatabaseSync(file, { readOnly: true });
  const after = check.prepare('SELECT (SELECT COUNT(*) FROM raw_pos_orders) AS orders, (SELECT COUNT(*) FROM raw_pos_order_json) AS side').get() as typeof before;
  check.close();
  const same = after.orders === before.orders && after.side === before.side;
  console.log(`số dòng trước ${before.orders}/${before.side}, sau ${after.orders}/${after.side}: ${same ? 'khớp' : 'LỆCH'}; kiểm bảng đơn: ${k === 0 ? 'ok' : k === 'het-gio' ? 'quá giờ (VACUUM vẫn đã xong)' : 'LỖI'}`);
  process.exit(same && k === 0 ? 0 : 4);
}
