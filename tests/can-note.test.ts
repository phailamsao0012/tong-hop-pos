// "Cần note" đếm theo hàng đã mua (sếp 01/01/2027): mặc định khách từng mua kháng sinh, bỏ sát khuẩn. Tên khách, số đều ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOAI_NOTE, canNoteSql, daMua, docLoaiNote, type LoaiNote } from '../lib/reports/can-note';
import { careReport, parseCareParams, type CareOpts } from '../lib/reports/care-report';
import { emptyDb } from './support/d1-sqlite';

const sp = (...ten: (string | [string, number])[]) => ten.map((x) => typeof x === 'string' ? { name: x, total: 500 } : { name: x[0], total: x[1] });
/** Tên hàng theo cách viết trên đơn; cột cuối: có phải kháng sinh không. */
const HANG: [ReturnType<typeof sp>, boolean][] = [
  [sp('GENTADOX 100g'), true], [sp('Doxytylo 100g'), true], [sp('Doxy Tylo'), true], [sp('Flo - Doxy 1kg'), true], [sp('Combo Oxytetra + Bổ đậm đặc'), true], [sp('OXY + BỔ HUYẾT'), true], [sp('BIO-NANO SHIELD'), true],
  [sp('GOOD KILL'), false], [sp('Goodkill 1L'), false], [sp('Godkill'), false], [sp('BENCID 1 lít'), false], [sp('BIO-NANO CLEAN'), false], [sp('SK + GK'), false], [sp('Men tỏi', 'Điện giải'), false],
  [sp('BENCID 1 lít', 'Gentadox'), true], [sp('BENCID 1 lít', ['Gentadox', 0]), false], [sp(), false],
];
const POSS = ['bio-nano', 'thuy-san'], NGUOI = ['cs1', 'cs2'];

function kho() {
  const { raw, db } = emptyDb();
  let n = 0;
  const truoc = (ngay: number) => new Date(Date.now() - ngay * 86400000).toISOString().slice(0, 19);
  for (const u of NGUOI) for (const p of POSS) raw.prepare("INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,'x')").run(`${p}:${u}`, p, u, `${u} ảo CSKH`);
  for (const pos of POSS) for (const [i, [hang]] of HANG.entries()) for (const note of [null, truoc(40), truoc(3)]) {
    const phone = `09${String(++n).padStart(8, '0')}`;
    raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,last_note_at,fetched_at) VALUES (?,?,?,?,?,?,?,'x')").run(`c${n}`, pos, `c${n}`, `Khách ảo ${n}`, phone, NGUOI[i % 2], note);
    if (hang.length) raw.prepare("INSERT INTO customer_stats (id,pos_id,phone,products_json,updated_at) VALUES (?,?,?,?,'x')").run(`${pos}:${phone}`, pos, phone, JSON.stringify(hang));
  }
  // Khách không có SĐT và dữ liệu hỏng: không được làm vỡ câu đếm.
  raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,name,assigned_user_id,fetched_at) VALUES ('kp','bio-nano','kp','Khách ảo','cs1','x')").run();
  raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,fetched_at) VALUES ('hong','bio-nano','hong','Khách ảo','0999999999','cs1','x')").run();
  raw.prepare("INSERT INTO customer_stats (id,pos_id,phone,products_json,updated_at) VALUES ('bio-nano:0999999999','bio-nano','0999999999','gentadox hỏng','x')").run();
  return { raw, db };
}
const xem = (o: Partial<CareOpts> = {}) => careReport({ posIds: POSS, assigned: 'all', q: '', minDays: 0, size: 500, page: 1, sort: 'note_old', ...o });

void test('nhận đúng tên hàng: 6 kháng sinh, mọi kiểu viết; sát khuẩn, men, bổ, món tặng không tính', () => {
  for (const [hang, ks] of HANG) assert.equal(daMua(hang, 'ks'), ks, JSON.stringify(hang));
  assert.ok(daMua(sp('Flo - Doxy'), 'flo-doxy') && !daMua(sp('Flo - Doxy'), 'gentadox') && daMua([], 'all'));
  assert.deepEqual(['gentadox', 'all', 'la', null, "' OR 1"].map(docLoaiNote), ['gentadox', 'all', 'ks', 'ks', 'ks']);
  for (const [l] of LOAI_NOTE) assert.equal(canNoteSql(l).split('?').length, 2, 'đúng một mốc quá hạn');
});

void test('số trên ô = tổng cột nhân viên = số dòng danh sách, ở từng loại hàng, từng cửa hàng, từng người', async () => {
  const { raw } = kho();
  for (const [loaiNote] of LOAI_NOTE) for (const posIds of [POSS, ...POSS.map((p) => [p])]) {
    const mo = await xem({ posIds, loaiNote }), loc = await xem({ posIds, loaiNote, canNote: true }), ten = `${loaiNote} ${posIds.join()}`;
    const dung = posIds.length * HANG.filter(([h]) => daMua(h, loaiNote)).length * 2 + (loaiNote === 'all' && posIds.includes('bio-nano') ? 2 : 0);
    assert.equal(mo.summary.can, dung, ten);
    assert.deepEqual([loc.summary.can, loc.total, loc.rows.length], [dung, dung, dung], ten);
    assert.equal(mo.staff.reduce((a, s) => a + s.can, 0), dung, ten);
    for (const s of mo.staff) {
      const r = await xem({ posIds, loaiNote, canNote: true, assigned: s.id });
      assert.deepEqual([r.summary.can, r.total], [s.can, s.can], `${ten} ${s.id}`);
      assert.equal(s.theoPos.reduce((a, x) => a + x.can, 0), s.can);
    }
  }
  raw.close();
});

void test('mặc định là kháng sinh; khách lâu chưa note lên đầu; số cũ "chưa note", "quá 20 ngày" giữ nguyên', async () => {
  const { raw } = kho();
  const o = parseCareParams(new URLSearchParams('canNote=1&size=500')) as CareOpts & { loaiNote: LoaiNote };
  assert.deepEqual([o.loaiNote, o.canNote], ['ks', true]);
  const r = await careReport(o), a = await xem({ loaiNote: 'all' }), k = await xem();
  const ngay = r.rows.map((x) => x.daysSinceNote ?? Infinity);
  assert.deepEqual(ngay, [...ngay].sort((x, y) => y - x || 0));
  assert.ok(ngay.every((n) => n > 20));
  assert.equal(a.summary.can, a.summary.neverNoted + a.summary.over20, 'Tất cả = cách đếm cũ');
  assert.deepEqual([k.summary.neverNoted, k.summary.over20, k.summary.total], [a.summary.neverNoted, a.summary.over20, a.summary.total]);
  raw.close();
});
