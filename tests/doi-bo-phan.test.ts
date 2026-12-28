// Bảng "Đổi bộ phận, dự án" (28/12/2026) và bảng Chi tiết theo người ở Vận đơn khi có đổi. Số ảo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as doc, PUT as luu } from '../app/api/doi-bo-phan/route';
import { GET as docBang } from '../app/api/reports/van-don/chi-tiet/route';
import { CT_BO_PHAN, type CtCot, type CtDong } from '../lib/reports/van-don-chi-tiet';
import type { CtBaoCao } from '../lib/reports/van-don-chi-tiet-report';
import { docKhoDoi, kiemDoi, moTaDoi, traDoi, type DongDoi } from '../lib/teams/doi-bo-phan';
import { POS } from '../lib/shared/report-model';

const d = (nguoi: string, tu: string, boPhan: DongDoi['boPhan'], duAn: string | null = null): DongDoi => ({ nguoi, tu, boPhan, duAn });

void test('kiểm danh sách: thiếu người, ngày không có thật, bộ phận lạ, dự án lạ, trùng ngày đều bị từ chối', () => {
  assert.deepEqual(kiemDoi([d('b', '2026-12-05', 'sale'), d('a', '2026-12-09', 'cskh', POS[0].id), d('a', '2026-12-01', 'sale')]).ds?.map((x) => x.nguoi + x.tu.slice(8)), ['a01', 'a09', 'b05']);
  for (const sai of [null, {}, [d('', '2026-12-05', 'sale')], [d('a', '2026-02-30', 'sale')], [d('a', '9999-99-99', 'sale')], [d('a', '', 'sale')], [{ ...d('a', '2026-12-05', 'sale'), boPhan: 'kho' }], [d('a', '2026-12-05', 'sale', 'pos-la')], [d('a', '2026-12-05', 'sale'), d('a', '2026-12-05', 'mkt')]]) assert.ok(kiemDoi(sai).loi, JSON.stringify(sai));
  assert.deepEqual(docKhoDoi('hỏng'), { ban: 0, ds: [], lichSu: [], lui: [] });
});

void test('tra theo ngày lên đơn: trước ngày đổi giữ như cũ, từ ngày đổi trở đi theo dòng gần nhất', () => {
  const tra = traDoi([d('a', '2026-12-10', 'cskh'), d('a', '2026-12-05', 'sale')]);
  assert.deepEqual(['2026-12-04', '2026-12-05', '2026-12-09', '2026-12-10'].map((n) => { const x = tra('a', n); return [x?.dong?.boPhan ?? null, x?.nhan]; }),
    [[null, 'trước 05/12/2026'], ['sale', 'từ 05/12/2026'], ['sale', 'từ 05/12/2026'], ['cskh', 'từ 10/12/2026']]);
  assert.equal(tra('b', '2026-12-10'), null);
  assert.equal(tra(null, '2026-12-10'), null);
  assert.deepEqual(moTaDoi([d('a', '2026-12-05', 'sale')], [d('a', '2026-12-05', 'mkt')], () => 'Người A'), ['Thêm: Người A từ 05/12/2026 là MKT', 'Bỏ: Người A từ 05/12/2026 là Sale']);
});

void test('số ảo: chỉ chủ hệ thống sửa, đổi theo ngày, số bấm vào khớp danh sách đơn ở cả hai cách xem', { timeout: 120000 }, async () => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  const put = (body: object) => luu(new Request('https://x/api/doi-bo-phan', { method: 'PUT', body: JSON.stringify(body) }));
  const posIds = POS.slice(0, 3).map((p) => p.id).join(','), ky = `start=2026-12-06&end=2026-12-08&posIds=${posIds}`;
  const goi = async (them = '') => { const r = await docBang(new Request(`https://x/api/reports/van-don/chi-tiet?${ky}${them}`)); assert.equal(r.status, 200, await r.clone().text()); return r.json(); };
  try {
    await loginAs(raw, 'director');
    assert.equal((await doc()).status, 403);
    assert.equal((await put({ ban: 0, ds: [] })).status, 403);
    await loginAs(raw, 'owner');
    const truoc = await goi() as CtBaoCao, sale = truoc.khoi.find((k) => k.ma === 'sale')!, ai = sale.nguoi[0], moi = POS[2].id;
    assert.ok(ai.daLen.don > 0);
    const kho = await (await doc()).json() as { ban: number; nguoi: { id: string }[] };
    assert.ok(kho.nguoi.some((n) => n.id === ai.ma));
    assert.equal((await put({ ban: 0, ds: [d('nguoi-la', '2026-12-08', 'cskh')] })).status, 400);
    assert.equal((await put({ ban: 0, ds: [d(ai.ma, '2026-12-08', 'cskh', moi)] })).status, 200);
    assert.equal((await put({ ban: 0, ds: [] })).status, 409, 'máy khác giữ bản cũ thì không ghi đè');

    const sau = await goi() as CtBaoCao, o = (b: CtBaoCao, bp: string) => b.khoi.find((k) => k.ma === bp)?.nguoi.find((n) => n.ma === ai.ma);
    const cu = o(sau, 'sale'), cskh = o(sau, 'cskh');
    assert.equal(cskh?.quang, 'từ 08/12/2026');
    assert.equal(cu?.quang, 'trước 08/12/2026');
    assert.equal((cu?.daLen.don ?? 0) + (cskh?.daLen.don ?? 0), ai.daLen.don, 'đổi bộ phận không làm mất hay thêm đơn');
    assert.deepEqual(sau.khoi.find((k) => k.ma === 'cskh')!.duAn.filter((p) => p.nguoi.some((n) => n.ma === ai.ma)).map((p) => p.ma), [moi]);
    const cong = (b: CtBaoCao) => CT_BO_PHAN.reduce((s, x) => s + (b.khoi.find((k) => k.ma === x.ma)?.tong.daLen.don ?? 0), b.ngoai.daLen);
    assert.equal(cong(sau), cong(truoc));

    // Mỗi ô bấm được phải mở ra đúng số đơn đang hiện, kể cả khi xem theo dự án chính và dòng không có đuôi.
    const tong = async (cot: CtCot, bp: string, them: string) => (await goi(`&cot=${cot}&bp=${bp}${them}`) as { tong: number }).tong;
    const so = async (n: CtDong, bp: string, them: string) => { for (const c of ['chuyenDi', 'daLen', 'daLenTruHoan'] as const) assert.equal(await tong(c, bp, `${them}&nguoi=${n.ma}`), n[c].don, `${bp} ${n.ma} ${c}${them}`); };
    for (const k of sau.khoi) {
      for (const p of k.duAn) { assert.equal(await tong('chuyenDi', k.ma, `&duan=${p.ma}`), p.tong.chuyenDi.don); assert.equal(await tong('daLen', k.ma, `&duan=${p.ma}`), p.tong.daLen.don); }
      for (const n of k.nguoi.slice(0, 3)) await so(n, k.ma, '');
      await so(k.duAn[0].nguoi[0], k.ma, `&duan=${k.duAn[0].ma}`);
    }
    assert.equal(await tong('daLen', 'ngoai', ''), sau.ngoai.daLen);
    for (const n of sau.ngoai.nguoi.slice(0, 3)) await so(n, 'ngoai', '');

    const lui = await put({ ban: 1, viec: 'lui' });
    assert.equal(lui.status, 200);
    assert.deepEqual(((await lui.json()) as { ds: unknown[] }).ds, []);
    assert.deepEqual(await goi(), truoc, 'hoàn tác thì bảng về đúng như trước');
  } finally { logout(); }
});

void test('đổi bảng này thì bản nhớ báo cáo cũ hết dùng', () => {
  assert.match(readFileSync('worker.ts', 'utf8'), /VERSION_SETTING_KEYS = \[[^\]]*\bDOI_KEY\b/);
});
