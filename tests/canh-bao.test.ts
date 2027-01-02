// Cảnh báo đặt tay (28/12/2026): ngưỡng, số tối thiểu, phạm vi team và POS, không gửi trùng, tắt thì không gửi, ngưỡng chung cả web. Số ảo.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET, POST, PUT } from '../app/api/canh-bao/route';
import { GET as docSo } from '../app/api/canh-bao/so/route';
import { scopeApi } from '../lib/auth/access';
import { getSessionUser } from '../lib/auth/auth';
import { luotCanhBao } from '../lib/canh-bao/gui';
import { docKho, khoaNguong } from '../lib/canh-bao/kho';
import { biBao, canhBaoMoi, CHI_SO_CB, gopTin, khungCua, kiemCauHinh, macDinhCb, moTaSua, nguongCua, soanTin, type CanhBao, type CauHinhCb, type NguoiNhan, type SoNguoi } from '../lib/canh-bao/luat';
import { tenThe, theCanhBao } from '../lib/canh-bao/the';
import { dongGon, theCua } from '../lib/chat/the-bao-cao';
import { docBaoCao } from '../chat/lib/the-bao-cao';
import { khungCanh } from '../lib/zalo/bot-may-chu';
import { soNguoi } from '../lib/canh-bao/so';
import { batChotSale, docKhoaCanhBao, traKhoaCanhBao } from '../lib/canh-bao/dat-chot-sale';
import { RATE_THRESHOLDS } from '../lib/reports/metrics';
import { CLOSE_RATE_RED, datNguong, NGUONG_MAC_DINH } from '../lib/shared/close-rate';
import { cancelTone, returnTone } from '../lib/shared/return-tone';

afterEach(() => { datNguong(NGUONG_MAC_DINH); logout(); });
const n = (id: string, v: number, mau: number | null = 50, team: string[] = []): SoNguoi => ({ id, ten: `Người ${id}`, v, mau, team });
const cb = (v: Partial<CanhBao> = {}): CanhBao => ({ ...canhBaoMoi('thu'), ...v });
const ids = (ds: { id: string }[]) => ds.map((x) => x.id).join('');

void test('ngưỡng: chốt báo khi dưới, hoàn báo từ ngưỡng, so bằng số chưa làm tròn, nặng nhất trước', () => {
  assert.equal(ids(biBao(cb({ mau: 10 }), 40, [n('a', 39.96), n('b', 40), n('c', 12)])), 'ca');
  assert.equal(ids(biBao(cb({ chiSo: 'hoan', mau: 10 }), 7, [n('a', 7), n('b', 6.99), n('c', 9)])), 'ca');
});
void test('số tối thiểu: ít hơn thì không báo; đặt 0 vẫn cần ít nhất 1; chỉ số không có mẫu thì bỏ qua', () => {
  assert.equal(ids(biBao(cb({ mau: 10 }), 40, [n('a', 1, 9), n('b', 1, 10)])), 'b');
  assert.equal(ids(biBao(cb({ mau: 0 }), 40, [n('a', 0, 0), n('b', 0, 1)])), 'b');
  assert.equal(ids(biBao(cb({ chiSo: 'goi', boPhan: 'cskh', mau: 99 }), 30, [n('a', 0, null), n('b', 30, null)])), 'a');
});
void test('phạm vi team: chỉ xét người của team đã chọn', () => {
  const ds = [n('a', 1, 50, ['t1']), n('b', 1, 50, ['t2']), n('c', 1)];
  assert.equal(ids(biBao(cb({ team: ['t1'] }), 40, ds)), 'a');
  assert.equal(biBao(cb(), 40, ds).length, 3);
});
void test('ai nhận gì: nhân viên số của mình, leader người trong team, sếp cả bộ phận, mỗi người một tin', () => {
  const ds = [n('a', 10), n('b', 20), n('l', 30), n('x', 35)];
  const nhan: NguoiNhan[] = [
    { uid: 'ua', ten: 'A', vai: 'nhan_vien', minh: ['a'], xem: ['a'] }, { uid: 'ul', ten: 'L', vai: 'leader', minh: ['l'], xem: ['a', 'b', 'l'] }, { uid: 'us', ten: 'S', vai: 'sep', minh: [], xem: [] }];
  assert.deepEqual(soanTin(cb({ leader: false }), 40, ds, nhan), []);
  const tin = soanTin(cb({ nhanVien: true, leader: true, sep: true }), 40, ds, nhan), cua = (u: string) => gopTin(tin).filter((t) => t.uid === u).map((t) => t.text);
  assert.deepEqual(['ua', 'ul', 'us'].map((u) => cua(u).length), [1, 1, 1]);
  assert.ok(cua('ua')[0].includes('10%') && !cua('ua')[0].includes('Người'), 'nhân viên không thấy tên ai khác');
  assert.ok(cua('ul')[0].includes('Người a') && cua('ul')[0].includes('Người b') && !cua('ul')[0].includes('Người x') && cua('ul')[0].includes('của bạn'));
  assert.ok(cua('us')[0].includes('4 người') && cua('us')[0].includes('Người x'));
});
void test('giờ gửi: đúng khung, trễ tối đa 15 phút, tắt hoặc không chọn ai nhận thì không', () => {
  const a = cb({ bat: true, gio: ['10:00', '17:00'] });
  assert.deepEqual(['09:59', '10:00', '10:14', '10:15', '17:03'].map((g) => khungCua(a, g)), [null, '10:00', '10:00', null, '17:00']);
  assert.equal(khungCua({ ...a, bat: false }, '10:00'), null);
  assert.equal(khungCua({ ...a, leader: false }, '10:00'), null);
});
void test('mặc định: mọi cảnh báo tắt, không gửi nhân viên, ngưỡng đúng số đang dùng; cấu hình sai bị từ chối', () => {
  const md = macDinhCb();
  assert.ok(md.ds.every((a) => !a.bat && !a.nhanVien));
  assert.deepEqual(md.nguong, { chot: 40, hoan: 7, huy: 5 });
  assert.deepEqual(kiemCauHinh(JSON.parse(JSON.stringify(md))), md);
  assert.deepEqual(docKho('hỏng').cauHinh, md);
  const sai = (v: object): unknown => ({ ...md, ds: [{ ...md.ds[0], ...v }] });
  for (const x of [null, { ...md, nguong: { chot: 101, hoan: 7, huy: 5 } }, sai({ boPhan: 'mkt' }), sai({ gio: ['23:00'] }), sai({ mau: 1.5 }), sai({ bat: 'có' }), sai({ id: 'A B' }), { ...md, ds: [md.ds[0], md.ds[0]] }]) assert.equal(kiemCauHinh(x), null);
});
void test('đổi ngưỡng chung thì chỗ tô màu của web đổi theo, khoá bản lưu báo cáo cũng đổi', () => {
  assert.deepEqual([CLOSE_RATE_RED, khoaNguong(), returnTone(7), cancelTone(5)], [40, '', 'red', 'red']);
  datNguong({ chot: 35, hoan: 9, huy: 6 });
  assert.deepEqual([CLOSE_RATE_RED, RATE_THRESHOLDS.warn, RATE_THRESHOLDS.good, khoaNguong()], [35, 35, 35, '|ng35,9,6']);
  assert.notEqual(returnTone(8), 'red');
  assert.notEqual(cancelTone(5), 'red');
});

const put = (body: unknown) => PUT(new Request('https://x/api/canh-bao', { method: 'PUT', body: JSON.stringify(body) }));
const post = (body: unknown) => POST(new Request('https://x/api/canh-bao', { method: 'POST', body: JSON.stringify(body) }));
type Kho = { ban: number; cauHinh: CauHinhCb; lichSu: { chu: string }[]; coLui: boolean };
void test('số ảo: chỉ chủ hệ thống; lưu, giữ bản, hoàn tác; gửi đúng giờ một lần, không trùng, tắt thì thôi', { timeout: 180000 }, async () => {
  const luc = Date.parse('2026-12-08T08:00:00.000Z'); // 15:00 giờ Việt Nam
  const { raw, db } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], luc);
  for (const vai of ['director', 'lead', 'mentor', 'staff'] as const) {
    await loginAs(raw, vai, { views: ['config'], team: 'sale' });
    assert.equal((await GET()).status, 403, vai);
    assert.equal((await put({})).status, 403, vai);
    assert.equal((await docSo(new Request('https://x/api/canh-bao/so?chiSo=chot&boPhan=sale'))).status, 403, vai);
    assert.ok(scopeApi((await getSessionUser())!, 'GET', new URL('https://x/api/canh-bao/so')).blocked, `${vai}: chặn từ cổng`);
  }
  const chu = await loginAs(raw, 'owner');
  const k0 = await (await GET()).json() as Kho;
  assert.deepEqual([k0.ban, k0.coLui, k0.cauHinh], [0, false, macDinhCb()]);

  // Phạm vi POS: số của một POS không vượt số mọi POS và khác tập người khi POS không có ai.
  const tat = await soNguoi(db, 'chot', 'sale', [], '2026-12-08', luc), mot = await soNguoi(db, 'chot', 'sale', ['bio-nano'], '2026-12-08', luc);
  assert.ok(tat.length > 0 && tat.every((x) => x.team && x.mau !== null));
  assert.ok(mot.every((x) => (tat.find((t) => t.id === x.id)?.mau ?? 0) >= (x.mau ?? 0)));
  assert.ok(mot.reduce((t, x) => t + (x.mau ?? 0), 0) < tat.reduce((t, x) => t + (x.mau ?? 0), 0));
  for (const c of ['hoan', 'huy', 'kpi'] as const) for (const b of CHI_SO_CB[c].boPhan) await soNguoi(db, c, b, [], '2026-12-08', luc);
  await soNguoi(db, 'goi', 'cskh', [], '2026-12-08', luc); await soNguoi(db, 'gia', 'mkt', [], '2026-12-08', luc);

  // Ngưỡng 100%, từ 1 số: chắc chắn có người bị báo. Chỉ gửi sếp.
  const moi: CauHinhCb = { nguong: { ...k0.cauHinh.nguong, chot: 100 }, ds: [{ ...canhBaoMoi('chot-sale', 'chot', 'sale', ['15:00']), mau: 1, leader: false, sep: true, bat: true }] };
  const da: { uid: string; text?: string; bot?: string; zbs?: unknown; tomTat?: string }[] = [], gui = (ok = true) => (uid: string, m: { text?: string; bot?: string; zbs?: unknown; tomTat?: string }) => { da.push({ uid, ...m }); return Promise.resolve(ok); };
  assert.equal(await luotCanhBao(db, luc, gui()), 0, 'chưa bật gì thì không gửi');
  const k1r = await put({ ban: 0, cauHinh: moi }), k1 = await k1r.json() as Kho;
  assert.deepEqual([k1r.status, k1.ban, k1.coLui, CLOSE_RATE_RED], [200, 1, true, 100]);
  assert.match(k1.lichSu[0].chu, /40% thành 100%/);
  assert.equal((await put({ ban: 0, cauHinh: moi })).status, 409, 'bản cũ không ghi đè');
  assert.equal((await put({ ban: 1, cauHinh: { ...moi, ds: [{ ...moi.ds[0], team: ['la'] }] } })).status, 400);

  assert.equal(await luotCanhBao(db, luc - 60_000, gui()), 0, 'chưa tới giờ');
  assert.equal(await luotCanhBao(db, luc, gui(false)), 0, 'gửi hỏng thì chưa tính');
  // Gửi hỏng: mỗi người thử thẻ rồi thử chữ.
  assert.deepEqual([da.length % 2, da.filter((d) => d.zbs).length, da.filter((d) => d.text).length], [0, da.length / 2, da.length / 2]);
  const hong = da.length / 2; assert.ok(hong >= 1); da.length = 0;
  const so = await luotCanhBao(db, luc + 60_000, gui());
  assert.equal(so, hong, 'phút sau gửi lại');
  assert.deepEqual([new Set(da.map((d) => d.uid)).size, da.every((d) => d.bot === 'canh-bao'), da.some((d) => d.uid === chu)], [da.length, true, true]);
  const the = da.find((d) => d.uid === chu)!, bc = (the.zbs as { baoCao: unknown }).baoCao;
  assert.equal(the.text, undefined, 'có thẻ thì không kèm chữ, tránh hai tin');
  assert.match(the.tomTat ?? '', /^Dưới 100%: \d+ người$/);
  assert.deepEqual(docBaoCao(bc), bc, 'máy chủ chat nhận nguyên thẻ');
  assert.equal(await luotCanhBao(db, luc + 120_000, gui()), 0, 'cùng khung không gửi trùng');
  assert.equal(await luotCanhBao(db, luc + 86_400_000 - 3_600_000, gui()), 0, 'ngày sau, chưa tới giờ');

  const k2 = await (await put({ ban: 1, cauHinh: { ...moi, ds: [{ ...moi.ds[0], bat: false }] } })).json() as Kho;
  assert.equal(await luotCanhBao(db, luc + 86_400_000, gui()), 0, 'tắt thì không gửi');
  const lui = await (await post({ viec: 'lui', ban: k2.ban })).json() as Kho;
  assert.deepEqual([lui.cauHinh.ds[0].bat, lui.cauHinh.nguong.chot, lui.coLui], [true, 100, true]);
  const lui2 = await (await post({ viec: 'lui', ban: lui.ban })).json() as Kho;
  assert.deepEqual([lui2.cauHinh, lui2.coLui, CLOSE_RATE_RED], [macDinhCb(), false, 40]);
  assert.equal((await post({ viec: 'lui', ban: lui2.ban })).status, 400);
  assert.equal((await post({ viec: 'thu', id: 'khong-co' })).status, 400);
});
void test('câu lịch sử nói đúng chỗ đổi', () => {
  const cu = macDinhCb(), moi = structuredClone(cu); moi.ds[0].nhanVien = true; moi.ds[3].nguong = 25; moi.ds.pop();
  assert.deepEqual(moTaSua(cu, moi), ['Tỉ lệ chốt Sale: bật gửi chính nhân viên', 'Số cuộc gọi trong ngày CSKH: ngưỡng 30 cuộc thành 25 cuộc', 'Xoá Chi phí cho một số MKT']);
});

void test('ngưỡng riêng: cảnh báo chốt theo số của nó, ngưỡng chung và màu đỏ giữ nguyên; bản lưu cũ không có ngưỡng riêng vẫn theo chung', () => {
  const c = macDinhCb(), rieng = { ...c, ds: c.ds.map((a) => (a.id === 'chot-sale' ? { ...a, rieng: true as const, nguong: 38 } : a)) };
  assert.deepEqual([nguongCua(c, c.ds[0]), nguongCua(rieng, rieng.ds[0]), rieng.nguong.chot], [40, 38, 40]);
  assert.deepEqual(kiemCauHinh(JSON.parse(JSON.stringify(rieng))), rieng);
  assert.equal(kiemCauHinh({ ...rieng, ds: [{ ...rieng.ds[0], rieng: 'có' }] }), null);
  assert.deepEqual([moTaSua(c, rieng), moTaSua(rieng, c)], [['Tỉ lệ chốt Sale: ngưỡng riêng 40% thành 38%'], ['Tỉ lệ chốt Sale: về ngưỡng chung']]);
});
void test('script PC: chỉ bật đúng cảnh báo chốt Sale, chạy thử không ghi, trả lại đúng như cũ', async () => {
  const { db } = await demoWorld(['2026-12-07'], Date.parse('2026-12-07T10:00:00Z')), cu = await docKhoaCanhBao(db);
  assert.equal(cu.value, null);
  const thu = await batChotSale(db, 38, { ghi: false });
  assert.deepEqual([thu.dangBat, (await docKhoaCanhBao(db)).value], [['Tỉ lệ chốt Sale'], null]);
  await batChotSale(db, 38, { ghi: true });
  const k = docKho((await docKhoaCanhBao(db)).value), a = k.cauHinh.ds[0];
  assert.deepEqual([a.id, a.nguong, a.rieng, a.mau, a.gio, a.nhanVien, a.leader, a.sep, a.bat], ['chot-sale', 38, true, 10, ['10:00', '15:00', '17:00'], false, true, true, true]);
  assert.deepEqual([k.cauHinh.nguong, k.cauHinh.ds.slice(1)], [macDinhCb().nguong, macDinhCb().ds.slice(1)]);
  assert.deepEqual((await batChotSale(db, 38, { ghi: true })).sua, [], 'chạy lại không đổi gì');
  await traKhoaCanhBao(db, cu, true);
  assert.equal((await docKhoaCanhBao(db)).value, null);
});

void test('thẻ tỉ lệ chốt: đúng người trong tin chữ, thấp nhất trước, tỉ lệ đỏ, tên gọn; máy chủ chat nhận nguyên; app cũ đọc 5 dòng', () => {
  const ds = [n('a', 32.54, 25), n('b', 12, 40), n('l', 30, 10), n('x', 35)].map((x) => ({ ...x, ten: `NV0${x.id === 'a' ? 1 : 2} -  Người  ${x.id} SALE ` }));
  const nhan: NguoiNhan[] = [{ uid: 'ul', ten: 'L', vai: 'leader', minh: ['l'], xem: ['a', 'b', 'l'] }, { uid: 'us', ten: 'S', vai: 'sep', minh: [], xem: [] }, { uid: 'ua', ten: 'A', vai: 'nhan_vien', minh: ['a'], xem: ['a'] }];
  const a = cb({ nhanVien: true, sep: true }), tin = gopTin(soanTin(a, 38, ds, nhan)), cua = (u: string) => theCanhBao(a, 38, tin.find((t) => t.uid === u)!, '2027-01-02', '15:00')!;
  const l = cua('ul'), bang = l.muc.find((m) => m.kieu === 'dong')!, o = l.muc[0];
  assert.ok(bang.kieu === 'dong' && o.kieu === 'o');
  assert.deepEqual([l.tieuDe, l.phu, o.o.map((x) => `${x.nhan} ${x.so}`)], ['Tỉ lệ chốt Sale', '15:00, 02/01', ['Dưới 38% 2 người', 'Của bạn 30%']]);
  assert.deepEqual(bang.dong.map((d) => [d.ten, d.c]), [['NV02 Người b', [{ t: '12% / 40', sac: 'xau' }]], ['NV01 Người a', [{ t: '32,5% / 25', sac: 'xau' }]]]);
  assert.ok(!JSON.stringify(l).includes('Người x'), 'leader không thấy người ngoài team');
  assert.ok(JSON.stringify(cua('us')).includes('Người x'));
  assert.deepEqual([cua('ua').tieuDe, cua('ua').muc.length, JSON.stringify(cua('ua')).includes('Người')], ['Tỉ lệ chốt của bạn', 1, false]);
  for (const u of ['ul', 'us', 'ua']) assert.deepEqual(docBaoCao(theCua(cua(u)).baoCao), cua(u));
  assert.deepEqual(dongGon(cua('us')).slice(0, 2), [{ label: 'Dưới 38%', value: '4 người' }, { label: 'NV02 Người b', value: '12%', alert: true }]);
  const dong = theCanhBao(a, 38, { bao: Array.from({ length: 33 }, (_, i) => n(`p${i}`, i)) }, '2027-01-02', '15:00')!.muc[1];
  assert.ok(dong.kieu === 'dong' && dong.dong.length === 30 && dong.ghiChu === 'Còn 3 người');
  assert.equal(theCanhBao(cb({ chiSo: 'hoan' }), 7, { bao: ds }, '2027-01-02', '15:00'), null, 'cảnh báo khác vẫn gửi chữ');
  assert.deepEqual([tenThe('NV171 - Tên Mẫu SALE'), tenThe('Tên Mẫu - SALE'), tenThe('Sale')], ['NV171 Tên Mẫu', 'Tên Mẫu', 'Sale']);
});
void test('dòng phụ Bot Cảnh báo: khung tắt thì không gửi giờ ra, khung thật giữ nguyên', () => {
  assert.deepEqual([khungCanh('23:59', '00:00'), khungCanh('23:58', '23:59'), khungCanh('08:30', '21:30')], [{}, {}, { canhTu: '08:30', canhToi: '21:30' }]);
});
