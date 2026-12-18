#!/usr/bin/env node
// Bộ kiểm thử nghiệm thu web đào tạo (plan.md mục 9). Chạy với Node >= 22, không cần cài gì thêm.
// node chay.mjs --web-tong http://127.0.0.1:5199 --dao-tao http://127.0.0.1:5296 --key <DAO_TAO_KEY thử> --sheet-key <SHEET_KEY thử> [--chi a|b] [--repo ../../../..] [--anh]
// Web tổng thử: CSDL đã nạp drizzle/*.sql + hr-gia.sql, DAO_TAO_KEY = --key.
// Web đào tạo thử: CHE_DO_THU=1, WEB_TONG_URL = --web-tong, DAO_TAO_KEY = --key, SHEET_KEY = --sheet-key, QUAN_LY_MA_NV=TNV005,
//   DIEM_DAT=80, SO_CAU_THI=30, PHUT_THI=30, SO_LAN_THI=3, CHO_THI_LAI_GIO=24, MO_KHOA_THEO_NGAY=1, HIEN_TAB_BENH=0, HIEN_PHAC_DO=0, CSDL trống.
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
const WT = arg('web-tong'), DT = arg('dao-tao'), KEY = arg('key'), SKEY = arg('sheet-key');
const CHI = arg('chi', 'ab'), REPO = arg('repo', join(here, '../../../..'));
if (!WT || !DT || !KEY || !SKEY) { console.error('Thiếu --web-tong / --dao-tao / --key / --sheet-key'); process.exit(2); }

const ca = JSON.parse(readFileSync(join(here, 'ca-xac-minh.json'), 'utf8'));
const sheet = JSON.parse(readFileSync(join(here, 'sheet-gia.json'), 'utf8'));
const vec = JSON.parse(readFileSync(join(here, 'ky-vector.json'), 'utf8'));

const ketQua = [];
const ghi = (ma, dat, chiTiet = '') => { ketQua.push({ ma, dat, chiTiet }); console.log(`${dat === null ? '⚠ KIỂM TAY' : dat ? '✓ ĐẠT    ' : '✗ CHƯA ĐẠT'} ${ma} ${chiTiet}`); };
const thu = async (ma, fn) => { try { await fn(); } catch (e) { ghi(ma, false, 'lỗi chạy: ' + (e?.message ?? e)); } };

// ---------- Ký HMAC (A2) ----------
const ky = (ts, m, p, b) => createHmac('sha256', KEY).update(`${ts}\n${m}\n${p}\n${b}`).digest('hex');
for (const v of vec.vector) {
  const c = createHmac('sha256', vec.khoa).update(`${v.ts}\n${v.phuongThuc}\n${v.duongDan}\n${v.than}`).digest('hex');
  if (c !== v.chuKy) { console.error('ky-vector.json sai, dừng'); process.exit(2); }
}
const goiWT = async (m, p, body, { ts, sig, raw } = {}) => {
  const b = body === undefined ? '' : JSON.stringify(body);
  const t = String(ts ?? Math.floor(Date.now() / 1000));
  const h = { 'content-type': 'application/json', 'x-dao-tao-ts': t, 'x-dao-tao-sig': sig ?? ky(t, m, p, b) };
  if (raw) delete h['x-dao-tao-sig'];
  const r = await fetch(WT + p, { method: m, headers: h, body: m === 'GET' ? undefined : b });
  return { status: r.status, text: await r.text() };
};
const subset = (sub, obj) => Object.entries(sub).every(([k, v]) => obj?.[k] === v);

// ---------- PHẦN A ----------
async function phanA() {
  console.log('\n== PHẦN A: web tổng ==');
  for (const c of ca.ca) await thu(c.ma, async () => {
    const r = await goiWT('POST', '/api/dao-tao/xac-minh', c.vao);
    if (c.http) return ghi(c.ma, r.status === c.http, `mong ${c.http}, nhận ${r.status}`);
    const j = JSON.parse(r.text);
    if (c.ra.khop === false) return ghi(c.ma, r.status === 200 && r.text.trim() === '{"khop":false}', `(${c.lyDo}) nhận ${r.status} ${r.text.slice(0, 80)}`);
    ghi(c.ma, r.status === 200 && subset(c.ra, j), `nhận ${r.text.slice(0, 120)}`);
  });
  await thu('A4-chuc-vu', async () => {
    const r = await goiWT('GET', '/api/dao-tao/chuc-vu');
    const ds = JSON.parse(r.text).chucVu ?? [];
    const thieu = ca.chucVuMongDoi.filter((x) => !ds.includes(x));
    const thua = ca.chucVuKhongDuocCo.filter((x) => ds.includes(x));
    ghi('A4-chuc-vu', r.status === 200 && !thieu.length && !thua.length, `thiếu ${thieu} thừa ${thua}`);
  });
  await thu('A10', async () => {
    const a = await goiWT('POST', '/api/dao-tao/xac-minh', ca.ca[0].vao, { raw: true });
    const b = await goiWT('POST', '/api/dao-tao/xac-minh', ca.ca[0].vao, { sig: 'ab'.repeat(32) });
    ghi('A10', a.status === 401 && b.status === 401, `không ký ${a.status}, ký sai ${b.status}`);
    ghi('A10-503', null, 'tắt DAO_TAO_KEY ở web tổng rồi gọi lại phải ra 503');
  });
  await thu('A11', async () => {
    const cu = await goiWT('POST', '/api/dao-tao/xac-minh', ca.ca[0].vao, { ts: Math.floor(Date.now() / 1000) - 61 });
    await new Promise((r) => setTimeout(r, 1100)); // tránh trùng giây với X01 (cùng thân, cùng chữ ký = gửi lại)
    const t = String(Math.floor(Date.now() / 1000)); const b = JSON.stringify(ca.ca[0].vao); const s = ky(t, 'POST', '/api/dao-tao/xac-minh', b);
    const l1 = await goiWT('POST', '/api/dao-tao/xac-minh', ca.ca[0].vao, { ts: t, sig: s });
    const l2 = await goiWT('POST', '/api/dao-tao/xac-minh', ca.ca[0].vao, { ts: t, sig: s });
    ghi('A11', cu.status === 401 && l1.status === 200 && l2.status === 401, `lệch giờ ${cu.status}, lần 1 ${l1.status}, gửi lại ${l2.status}`);
  });
  await thu('A12', async () => {
    const st = [];
    for (let i = 0; i < 6; i++) st.push((await goiWT('POST', '/api/dao-tao/xac-minh', { hoTen: 'Sai Tên ' + i, maNv: 'TNV011', chucVu: 'Nhân viên Sale' })).status);
    ghi('A12', st.slice(0, 5).every((x) => x === 200) && st[5] === 429, `chuỗi ${st}`);
  });
}

// ---------- PHẦN B ----------
const DAY = 864e5;
let gio = Date.now();
const iso = () => new Date(gio).toISOString();
const bat = []; // mọi thân trả về, để quét chuỗi cấm
class Nguoi {
  constructor(vao) { this.vao = vao; this.cookie = ''; }
  async goi(m, p, body, extra = {}) {
    const h = { 'x-gio-thu': iso(), ...(this.cookie ? { cookie: this.cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...extra };
    const r = await fetch(DT + p, { method: m, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    const sc = r.headers.getSetCookie?.() ?? [];
    for (const c of sc) if (c.startsWith('dt_phien=')) { this.cookie = c.split(';')[0]; this.setCookie = c; }
    const text = await r.text(); bat.push(text);
    let json = null; try { json = JSON.parse(text); } catch { /* HTML */ }
    return { status: r.status, text, json };
  }
  dangNhap() { return this.goi('POST', '/api/dang-nhap', this.vao); }
}
const An = () => new Nguoi({ hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên Sale' });
const Binh = () => new Nguoi({ hoTen: 'Trần Thị Bình', maNv: 'TNV002', chucVu: 'Nhân viên CSKH' });
const Em = () => new Nguoi({ hoTen: 'Hoàng Văn Em', maNv: 'TNV005', chucVu: 'Leader' });
const Hai = () => new Nguoi({ hoTen: 'Vũ Văn Hải', maNv: 'TNV007', chucVu: 'Nhân viên' });

// Khoá đáp án từ sheet giả: chữ câu hỏi -> { chu đáp án đúng, chủ đề, bộ phận, mã }
const bank = new Map();
const testTab = sheet.tabs.find((t) => t.ten.trim() === 'BÀI TEST').hang;
for (const r of testTab.slice(1)) {
  const [ma, bp, cd, q, a, b, c, d, dung, gt, bat_] = r;
  const opts = { A: a, B: b, C: c, D: d };
  if (!bank.has(q)) bank.set(q, { ma, bp, cd, dung: opts[dung], gt, bat: bat_ === 'x' });
}
const traLoi = (cau, soDung) => cau.map((c, i) => {
  const k = bank.get(c.cauHoi); const iDung = c.dapAn.indexOf(k?.dung);
  return { thuTu: c.thuTu, chon: i < soDung ? iDung : (iDung + 1) % c.dapAn.length };
});
const xongNgay = async (u, n) => {
  const r = await u.goi('GET', `/api/ngay/${n}`);
  for (const m of r.json?.muc ?? []) await u.goi('POST', `/api/ngay/${n}/xem`, { muc: m.id });
  const o = await u.goi('POST', `/api/ngay/${n}/on-tap`);
  const nop = await u.goi('POST', `/api/on-tap/${o.json.id}/nop`, { traLoi: traLoi(o.json.cau, 5) });
  return nop.json?.xongNgay;
};
const dayDuSheet = (sua) => { const s = structuredClone(sheet); sua?.(s); return s; };
const guiSheet = (body, key = SKEY) => fetch(DT + '/api/sheet', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sheet-key': key, 'x-gio-thu': iso() }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const sucKhoe = () => fetch(DT + '/suc-khoe').then((r) => r.json());

async function phanB() {
  console.log('\n== PHẦN B: web đào tạo ==');
  await thu('B22', async () => {
    const sai = await guiSheet(sheet, 'sai-khoa');
    const l1 = await guiSheet(sheet); const b1 = (await sucKhoe()).ban;
    const l2 = await guiSheet(sheet); const b2 = (await sucKhoe()).ban;
    ghi('B22', sai.status === 401 && l1.status === 200 && l2.status === 200 && l2.json?.moi === false && b1 === b2, `sai khoá ${sai.status}, lần 2 moi=${l2.json?.moi}`);
  });
  await thu('B23', async () => {
    const truoc = (await sucKhoe()).ban;
    const r = await guiSheet(dayDuSheet((s) => { s.tabs = s.tabs.filter((t) => t.ten.trim() !== 'SẢN PHẨM'); }));
    ghi('B23', r.status === 422 && (await sucKhoe()).ban === truoc, `nhận ${r.status}`);
  });
  ghi('B24', true, 'tab "SẢN PHẨM " có dấu cách cuối vẫn được nhận (đã ngầm kiểm ở B22)');

  const an = An(), an2 = An(), binh = Binh(), em = Em(), hai = Hai(), la = new Nguoi({ hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên CSKH' });
  await thu('B1', async () => {
    const r = await an.dangNhap(); const toi = await an.goi('GET', '/api/toi');
    const c = an.setCookie ?? '';
    ghi('B1', r.status === 200 && /HttpOnly/i.test(c) && /Secure/i.test(c) && toi.json?.boPhan === 'sale', `cookie: ${c.replace(/=[^;]+/, '=…')}`);
  });
  await thu('B2', async () => {
    const r = await la.dangNhap();
    ghi('B2', r.status === 401 && r.json?.error === 'Thông tin chưa khớp hồ sơ nhân sự. Kiểm tra lại hoặc liên hệ HR.', `${r.status} ${r.json?.error}`);
  });
  ghi('B3', null, 'tắt web tổng thử rồi đăng nhập: phải 503 "Chưa kiểm tra được hồ sơ…"');
  await thu('B5', async () => {
    const vo = new Nguoi({});
    const st = [];
    for (const [m, p] of [['GET', '/api/toi'], ['GET', '/api/ngay/1'], ['POST', '/api/thi'], ['GET', '/api/quan-ly/hoc-vien']]) st.push((await vo.goi(m, p)).status);
    const trang = await vo.goi('GET', '/');
    ghi('B5', st.every((x) => x === 401) && [301, 302, 303, 307].includes(trang.status), `api ${st}, trang / ${trang.status}`);
  });
  await thu('B6', async () => {
    await binh.dangNhap(); const toi = await binh.goi('GET', '/api/toi'); const n2 = await binh.goi('GET', '/api/ngay/2');
    const k = toi.json?.ngay ?? [];
    ghi('B6', k.find((x) => x.ngay === 1)?.khoa === false && [2, 3, 4, 5].every((n) => k.find((x) => x.ngay === n)?.khoa === true) && n2.status === 403, `ngày 2: ${n2.status}`);
  });
  await thu('B7-B8', async () => {
    const r = await binh.goi('GET', '/api/ngay/1');
    for (const m of r.json.muc) await binh.goi('POST', '/api/ngay/1/xem', { muc: m.id });
    const o = await binh.goi('POST', '/api/ngay/1/on-tap');
    const n2 = await binh.goi('POST', `/api/on-tap/${o.json.id}/nop`, { traLoi: traLoi(o.json.cau, 2) });
    ghi('B8', n2.json?.xongNgay === false && n2.json?.dung === 2, JSON.stringify(n2.json));
    const o2 = await binh.goi('POST', '/api/ngay/1/on-tap');
    const n3 = await binh.goi('POST', `/api/on-tap/${o2.json.id}/nop`, { traLoi: traLoi(o2.json.cau, 3) });
    const mo2 = await binh.goi('GET', '/api/ngay/2');
    ghi('B7', n3.json?.xongNgay === true && mo2.status === 200, `xongNgay=${n3.json?.xongNgay}, ngày 2 ${mo2.status}`);
  });
  await thu('B9', async () => {
    await xongNgay(an, 1);
    const s = (await an.goi('GET', '/api/ngay/2')).text, c = (await binh.goi('GET', '/api/ngay/2')).text;
    ghi('B9', s.includes('KỊCH BẢN THỬ SALE') && !s.includes('Câu thoại thử CSKH') && c.includes('Câu thoại thử CSKH') && !c.includes('KỊCH BẢN THỬ SALE'), '');
  });
  await thu('V1', async () => {
    // Việc sửa lần 2: tab KỊCH BẢN VÔ GẠO hiện ở Ngày 2 cho cả Sale và CSKH, không lọt sang ngày khác.
    const s = (await an.goi('GET', '/api/ngay/2')).text, c = (await binh.goi('GET', '/api/ngay/2')).text;
    const n1 = (await an.goi('GET', '/api/ngay/1')).text + (await binh.goi('GET', '/api/ngay/1')).text;
    const co = (t) => t.includes('9V4G') && t.includes('Kịch bản Vô gạo (lúa)');
    ghi('V1a', co(s) && co(c) && !n1.includes('9V4G'), `sale ${co(s)}, cskh ${co(c)}, ngày 1 lọt ${n1.includes('9V4G')}`);
    const js = JSON.parse(s), jc = JSON.parse(c);
    const cuoi = (j) => { const m = j.muc ?? []; const i = m.findIndex((x) => JSON.stringify(x).includes('9V4G')); return i > 0 && m.slice(i).every((x) => JSON.stringify(x).includes('Vô gạo')); };
    ghi('V1b', cuoi(js) && cuoi(jc), 'mục Vô gạo đứng sau kịch bản bộ phận, ở cuối Ngày 2');
    // Mục Vô gạo tính vào "xem hết mục": ôn nhanh đúng 5/5 mà chưa xem mục Vô gạo thì chưa xong Ngày 2, Ngày 3 còn khoá.
    for (const m of (js.muc ?? []).filter((x) => !JSON.stringify(x).includes('Vô gạo'))) await an.goi('POST', '/api/ngay/2/xem', { muc: m.id });
    const o = await an.goi('POST', '/api/ngay/2/on-tap');
    const nop = o.status === 200 ? await an.goi('POST', `/api/on-tap/${o.json.id}/nop`, { traLoi: traLoi(o.json.cau, 5) }) : null;
    const n3 = await an.goi('GET', '/api/ngay/3');
    ghi('V1c', (o.status >= 400 || nop?.json?.xongNgay === false) && n3.status === 403, `ôn nhanh ${o.status}, xongNgay=${nop?.json?.xongNgay}, ngày 3 ${n3.status}`);
  });
  await thu('B10b', async () => {
    for (const u of [an, binh]) for (const n of [2, 3]) await xongNgay(u, n);
    const s = (await an.goi('GET', '/api/ngay/4')).text, c = (await binh.goi('GET', '/api/ngay/4')).text;
    ghi('B10b', s.includes('PK-S1') && !s.includes('PK-C1') && s.includes('PK-01') && c.includes('PK-C1') && !c.includes('PK-S1') && s.includes('anh-PK-01'), '');
    for (const u of [an, binh]) await xongNgay(u, 4);
  });
  let thiAn;
  await thu('B11', async () => {
    thiAn = (await an.goi('POST', '/api/thi')).json;
    const cau = thiAn.cau.map((c) => bank.get(c.cauHoi));
    const dem = (cd) => cau.filter((x) => x?.cd === cd).length;
    const ok = thiAn.cau.length === 30 && cau.every((x) => x && x.bat && ['Chung', 'Sale'].includes(x.bp) && !/^(OFF|LOI)/.test(x.ma)) &&
      new Set(thiAn.cau.map((c) => c.cauHoi)).size === 30 && dem('Sản phẩm') === 10 && dem('Kịch bản') === 8 && dem('Chương trình') === 5 && dem('Pancake') === 7;
    ghi('B11', ok, `số câu ${thiAn.cau.length}; SP ${dem('Sản phẩm')} KB ${dem('Kịch bản')} CT ${dem('Chương trình')} PK ${dem('Pancake')}`);
  });
  await thu('B12', async () => {
    const raw = JSON.stringify(thiAn); const html = (await an.goi('GET', `/thi/${thiAn.id}`)).text;
    const lo = /GIAI-THICH|dapAnDung|"dung"|correct/i;
    ghi('B12', !lo.test(raw) && !lo.test(html), '');
  });
  await thu('B14', async () => {
    const lai = (await an.goi('POST', '/api/thi')).json;
    ghi('B14', lai.id === thiAn.id && lai.hetHan === thiAn.hetHan, '');
  });
  await thu('B16-dat', async () => {
    for (const t of traLoi(thiAn.cau, 24)) await an.goi('POST', `/api/thi/${thiAn.id}/chon`, t);
    const k = (await an.goi('POST', `/api/thi/${thiAn.id}/nop`)).json;
    ghi('B16-dat', k?.soDung === 24 && k?.dat === true, JSON.stringify({ soDung: k?.soDung, dat: k?.dat }));
  });
  await thu('B19', async () => { const r = await an.goi('POST', '/api/thi'); ghi('B19', r.status === 409, `${r.status}`); });
  let thiEm;
  await thu('B13', async () => {
    await em.dangNhap(); for (const n of [1, 2, 3, 4]) await xongNgay(em, n);
    thiEm = (await em.goi('POST', '/api/thi')).json;
    const a = thiAn.cau.map((c) => c.cauHoi + c.dapAn.join('|')).join('#'), b = thiEm.cau.map((c) => c.cauHoi + c.dapAn.join('|')).join('#');
    ghi('B13', a !== b, '');
  });
  const lanThiEm = [];
  await thu('B16-truot', async () => {
    for (const t of traLoi(thiEm.cau, 23)) await em.goi('POST', `/api/thi/${thiEm.id}/chon`, t);
    const k = (await em.goi('POST', `/api/thi/${thiEm.id}/nop`)).json; lanThiEm.push(gio);
    ghi('B16-truot', k?.soDung === 23 && k?.dat === false, JSON.stringify({ soDung: k?.soDung, dat: k?.dat }));
    ghi('B20', k?.sai?.length === 7 && k.sai.every((x) => /^GIAI-THICH-/.test(x.giaiThich) && x.dapAnDung), `số câu sai ${k?.sai?.length}`);
  });
  await thu('B21', async () => {
    const r1 = await binh.goi('POST', `/api/thi/${thiAn.id}/chon`, { thuTu: 1, chon: 0 });
    const r2 = await binh.goi('GET', `/api/thi/${thiAn.id}/ket-qua`);
    ghi('B21', [403, 404].includes(r1.status) && [403, 404].includes(r2.status), `${r1.status} ${r2.status}`);
  });
  await thu('B26-B15', async () => {
    const t = (await binh.goi('POST', '/api/thi')).json;
    await binh.goi('POST', `/api/thi/${t.id}/chon`, traLoi(t.cau, 30)[0]);
    await guiSheet(dayDuSheet((s) => { for (const r of s.tabs.find((x) => x.ten === 'BÀI TEST').hang.slice(1)) r[3] = 'ĐÃ SỬA ' + r[3]; }));
    const lai = (await binh.goi('POST', '/api/thi')).json;
    ghi('B26', lai.cau.map((c) => c.cauHoi).join('#') === t.cau.map((c) => c.cauHoi).join('#'), '');
    gio += 31 * 60e3;
    const muon = await binh.goi('POST', `/api/thi/${t.id}/chon`, traLoi(t.cau, 30)[1]);
    const k = (await binh.goi('POST', `/api/thi/${t.id}/nop`)).json;
    ghi('B15', muon.status === 409 && k?.soDung === 1, `chọn muộn ${muon.status}, soDung ${k?.soDung}`);
    await guiSheet(sheet);
  });
  await thu('B17-B18', async () => {
    const t0 = lanThiEm[0];
    gio = t0 + 3600e3; await em.dangNhap();
    const som = await em.goi('POST', '/api/thi');
    ghi('B17', som.status === 409 && !!som.json?.thiLaiLuc, `${som.status} ${som.json?.thiLaiLuc ?? ''}`);
    for (const h of [25, 50]) {
      gio = t0 + h * 3600e3; await em.dangNhap();
      const t = (await em.goi('POST', '/api/thi')).json;
      for (const a of traLoi(t.cau, 0)) await em.goi('POST', `/api/thi/${t.id}/chon`, a);
      await em.goi('POST', `/api/thi/${t.id}/nop`);
    }
    gio = t0 + 75 * 3600e3; await em.dangNhap();
    const het = await em.goi('POST', '/api/thi');
    ghi('B18', het.status === 409, `${het.status} ${het.json?.error ?? ''}`);
  });
  await thu('B4', async () => {
    await an.dangNhap(); await an2.dangNhap();
    const cu = await an.goi('GET', '/api/toi');
    ghi('B4', cu.status === 401, `phiên cũ ${cu.status}`);
  });
  await thu('B25-B27-B28', async () => {
    const cl = await em.goi('GET', '/api/quan-ly/cau-loi');
    const ma = (cl.json?.cauLoi ?? []).map((x) => x.ma);
    ghi('B25', cl.status === 200 && ['LOI-001', 'LOI-002', 'SP-001'].every((x) => ma.includes(x)) && !ma.includes('OFF-001'), `${ma}`);
    const k1 = await an2.goi('GET', '/api/quan-ly/hoc-vien'), k2 = await an2.goi('GET', '/quan-ly'), q = await em.goi('GET', '/api/quan-ly/hoc-vien');
    ghi('B27', k1.status === 403 && k2.status === 403 && q.status === 200 && (q.json?.hocVien ?? []).some((x) => x.maNv === 'TNV001' && x.dat === true), `${k1.status} ${k2.status} ${q.status}`);
    const nk = await em.goi('GET', '/api/quan-ly/nhat-ky?maNv=TNV001');
    const v = new Set((nk.json?.dong ?? []).map((x) => x.viec));
    const can = ['dang_nhap', 'phien_bi_thay', 'xem_muc', 'xong_ngay', 'on_tap', 'bat_dau_thi', 'chon_dap_an', 'nop_bai'];
    const nk2 = await em.goi('GET', '/api/quan-ly/nhat-ky');
    const v2 = new Set((nk2.json?.dong ?? []).map((x) => x.viec));
    const can2 = ['dang_nhap_khong_khop', 'nhan_sheet', 'tu_choi_sheet', 'quan_ly_xem'];
    ghi('B28', can.every((x) => v.has(x)) && can2.every((x) => v2.has(x)), `thiếu: ${[...can.filter((x) => !v.has(x)), ...can2.filter((x) => !v2.has(x))]}`);
  });
  await thu('B10', async () => {
    const all = bat.join('\n');
    ghi('V1d', !(await an.goi('GET', '/api/ngay/3')).text.includes('9V4G') && !(await an.goi('GET', '/api/ngay/4')).text.includes('9V4G'), 'Ngày 3, 4 không có nội dung Vô gạo');
    ghi('B10', !all.includes('7Q2X') && !all.includes('8W3Z'), 'tab Bệnh/Phác đồ không lộ ra bất kỳ thân trả về nào');
  });
  await thu('B9b-Hai', async () => { const r = await hai.dangNhap(); const t = await hai.goi('GET', '/api/toi'); ghi('B9b', r.status === 200 && t.json?.boPhan === 'cskh', 'người Phòng CSKH trực tiếp vào lộ trình CSKH'); });
  if (has('anh')) await thu('B29', b29); else ghi('B29', null, 'chạy lại với --anh (cần Playwright) để đo 12 màn ở 360px');
  ghi('B31', null, 'trên bản thật (không CHE_DO_THU), gửi X-Gio-Thu ngày mai: giờ trên trang thi không đổi');
}

async function b29() {
  const { chromium } = await import('playwright');
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 360, height: 780 } });
  const u = Em(); await u.dangNhap();
  const [k, v] = u.cookie.split('=');
  await pg.context().addCookies([{ name: k, value: v, url: DT }]);
  const loi = [];
  for (const p of ['/dang-nhap', '/', '/ngay/1', '/ngay/2', '/ngay/3', '/ngay/4', '/ngay/5', '/quan-ly']) {
    await pg.goto(DT + p, { waitUntil: 'networkidle' });
    const w = await pg.evaluate(() => document.documentElement.scrollWidth);
    if (w > 360) loi.push(`${p}=${w}px`);
  }
  await br.close();
  ghi('B29', !loi.length, loi.join(' '));
}

function b30() {
  const goc = ['dao-tao', 'lib/dao-tao', 'app/api/dao-tao'].map((x) => join(REPO, x));
  const lo = [];
  const di = (d) => { let ds = []; try { ds = readdirSync(d); } catch { return; } for (const f of ds) { if (f === 'node_modules' || f.startsWith('.wrangler')) continue; const p = join(d, f); const st = statSync(p); if (st.isDirectory()) di(p); else if (st.size < 2e6) { const t = readFileSync(p, 'utf8'); if (/(^|\D)0[35789]\d{8}(\D|$)/.test(t)) lo.push(p + ': số điện thoại'); if (/(sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)/.test(t)) lo.push(p + ': khoá'); if (/\d{1,3}[.,]\d{3}[.,]\d{3}\s?(đ|vnđ|VNĐ)/.test(t)) lo.push(p + ': giá tiền'); } } };
  goc.forEach(di);
  ghi('B30', !lo.length, lo.slice(0, 5).join(' | ') || 'không thấy số điện thoại, khoá, giá tiền');
  ghi('B30-ten', null, 'Claude dò thêm tên/mã nhân viên thật bằng danh sách trên PC (không để trong repo công khai)');
}

if (CHI.includes('a')) await phanA();
if (CHI.includes('b')) { await phanB(); b30(); }
const d = ketQua.filter((x) => x.dat === true).length, c = ketQua.filter((x) => x.dat === false).length, t = ketQua.filter((x) => x.dat === null).length;
console.log(`\nTỔNG: ${d} đạt, ${c} chưa đạt, ${t} kiểm tay`);
process.exit(c ? 1 : 0);
