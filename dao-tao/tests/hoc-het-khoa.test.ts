// Học viên thật đi hết khoá khi sheet chưa có tab BÀI TEST và PANCAKE (việc sửa 22/12, ca D1–D11).
import { env as cfEnv } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layBai, danhMuc } from '../src/bai-du-lieu';
import { cauChamDiem } from '../src/bai-tien-do';
import { damBaoBang } from '../src/db';
import app from '../src/index';
import { anhSanPham, maBaiSanPham } from '../src/anh-san-pham';
import { chonCau, chonDeThi, layNganHang } from '../src/ngan-hang-cau';
import type { GoiSheet } from '../src/noi-dung';
import { docTiLeCau, type Env } from '../src/types';
import sqlBaiHoc from '../migrations/0003_bai_hoc.sql?raw';

const GOC = 'https://dao-tao.test';
const cauGoc = new Map<string, Set<string>>();
for (const { ma } of danhMuc) {
  for (const q of layBai(ma)!.cau_hoi) {
    const luaChon = q.kieu === 'dung-sai' ? ['Đúng', 'Sai'] : q.lua_chon;
    if (!luaChon || q.dap_an?.length !== 1) continue;
    const loi = (q.kieu === 'dung-sai' ? 'Đúng hay sai: ' : '') + (q.de_rieng ?? q.de);
    cauGoc.set(loi, (cauGoc.get(loi) ?? new Set()).add(luaChon[Number(q.dap_an[0])]));
  }
}

const dongCau = (ma: string, chuDe: string, boPhan = 'Chung') =>
  [ma, boPhan, chuDe, `Câu sheet ${ma}?`, 'đúng', 'sai 1', 'sai 2', 'sai 3', 'A', 'vì thế', 'x'];

function sheet(cau: string[][] = [], pancake = false): GoiSheet {
  return {
    guiLuc: '2026-12-22T08:00:00+07:00',
    tabs: [
      { ten: 'SẢN PHẨM ', gid: 1, hang: [['STT', 'TÊN SẢN PHẨM', 'QUY CÁCH', 'HÌNH ẢNH', 'THÔNG TIN'],
        ['1', 'GENTADOX', 'Hộp', 'https://lh3.googleusercontent.com/x', 'Công dụng thử'],
        ['2', 'SẢN PHẨM LẠ', 'Hộp', 'https://lh3.googleusercontent.com/y', 'Công dụng thử']] },
      { ten: 'SALE MYCOS', gid: 2, hang: [['KỊCH BẢN THỬ'], ['1. MỞ ĐẦU\nChào.'], ['2. CHỐT\nChốt.']] },
      { ten: 'KỊCH BẢN', gid: 3, hang: [['', 'NỘI DUNG', 'THOẠI'], ['SAU MUA', 'Chào', 'Thoại thử']] },
      { ten: 'GIÁ CSKH LỢN', gid: 4, hang: [['COMBO', 'GIÁ'], ['Combo thử', 'Giá B']] },
      ...(pancake ? [{ ten: 'PANCAKE', gid: 5, hang: [['BÀI', 'BỘ PHẬN', 'TÊN BÀI', 'BƯỚC', 'LÀM GÌ'],
        ['PK-01', 'Chung', 'Đăng nhập', '1', 'Mở web']] }] : []),
      ...(cau.length ? [{ ten: 'BÀI TEST', gid: 6, hang: [['MÃ', 'BỘ PHẬN', 'CHỦ ĐỀ', 'CÂU HỎI', 'A', 'B', 'C', 'D', 'ĐÁP ÁN', 'GIẢI THÍCH', 'BẬT'], ...cau] }] : []),
    ],
  };
}

const env = (them: Partial<Env> = {}): Env => ({ ...(cfEnv as unknown as Env), ...them });

interface CauDe { thuTu: number; cauHoi: string; dapAn: string[] }
interface Ngay { ngay: number; xong: boolean; khoa: boolean }

function khach(e: Env, cookie: string) {
  const goi = async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => {
    const r = await app.fetch(new Request(GOC + path, {
      method, headers: { cookie, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), e);
    return { status: r.status, text: await r.text(), location: r.headers.get('location') };
  };
  const json = async <T>(path: string, body?: unknown, method?: string) => {
    const r = await goi(path, body, method);
    expect(r.status, path + ' ' + r.text).toBe(200);
    return JSON.parse(r.text) as T;
  };
  const dapAn = (c: CauDe, dung = true) => {
    const i = c.dapAn.findIndex(chu => (cauGoc.get(c.cauHoi) ?? new Set(['đúng'])).has(chu));
    expect(i, c.cauHoi).toBeGreaterThanOrEqual(0);
    return dung ? i : (i + 1) % c.dapAn.length;
  };
  const xemHet = async (n: number) => {
    const { muc } = await json<{ muc: { id: string }[] }>(`/api/ngay/${n}`);
    for (const m of muc) await json(`/api/ngay/${n}/xem`, { muc: m.id });
  };
  const onNhanh = async (n: number, soDung = 5) => {
    const de = await json<{ id: string; cau: CauDe[] }>(`/api/ngay/${n}/on-tap`, undefined, 'POST');
    const kq = await json<{ dung: number; xongNgay: boolean; ngayTiep: number }>(`/api/on-tap/${de.id}/nop`, {
      traLoi: de.cau.map((c, i) => ({ thuTu: c.thuTu, chon: dapAn(c, i < soDung) })),
    });
    return { de, kq };
  };
  const ngay = async () => (await json<{ ngay: Ngay[] }>('/api/toi')).ngay;
  return { goi, json, dapAn, xemHet, onNhanh, ngay };
}

async function vao(goiSheet: GoiSheet, maNv = 'TNV001', them: Partial<Env> = {}) {
  const e = env(them);
  const boPhan = maNv === 'TNV002' ? 'cskh' : 'sale';
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (vaoReq) => {
    const url = String(vaoReq instanceof Request ? vaoReq.url : vaoReq);
    return url.includes('/chuc-vu')
      ? Response.json({ chucVu: ['Nhân viên thử'] })
      : Response.json({ khop: true, maNv, hoTen: 'Học Viên Thử', chucVu: 'Nhân viên thử', boPhan, trangThai: 'chinh_thuc' });
  });
  const nap = await app.fetch(new Request(GOC + '/api/sheet', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-sheet-key': 'khoa-sheet-thu-0000000000' },
    body: JSON.stringify(goiSheet),
  }), e);
  expect(nap.status).toBe(200);
  const r = await app.fetch(new Request(GOC + '/api/dang-nhap', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ hoTen: 'Học Viên Thử', maNv, chucVu: 'Nhân viên thử' }),
  }), e);
  expect(r.status).toBe(200);
  return { e, k: khach(e, (r.headers.get('set-cookie') ?? '').split(';')[0]) };
}

beforeEach(async () => {
  const db = (cfEnv as unknown as Env).DB;
  await damBaoBang(db, true);
  await db.batch(sqlBaiHoc.split(';').map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  await db.batch(['bai_hoc_lan', 'bai_hoc', 'cau_bai_thi', 'bai_thi', 'on_nhanh', 'tien_do', 'phien', 'hoc_vien', 'noi_dung', 'anh', 'nhat_ky']
    .map(bang => db.prepare(`DELETE FROM ${bang}`)));
});
afterEach(() => vi.restoreAllMocks());

const AN_PANCAKE = danhMuc.map(b => b.ma).filter(ma => ma.startsWith('P')).join(',');

describe('đi hết khoá khi sheet chưa có câu hỏi và phần Pancake', () => {
  for (const maNv of ['TNV001', 'TNV002']) {
    it(`${maNv}: D1–D6, qua Ngày 1–4, thi 30 câu`, async () => {
      const { e, k } = await vao(sheet(), maNv);
      expect((await k.goi('/ngay/2')).status).toBe(403);
      for (const n of [1, 2, 3, 4]) {
        await k.xemHet(n);
        const rot = await k.onNhanh(n, 2);
        expect(rot.de.cau).toHaveLength(5);
        expect(JSON.stringify(rot.de)).not.toMatch(/giaiThich|chiSoDung|dapAnDung|maCau/);
        expect(rot.kq.xongNgay).toBe(false);
        const dat = await k.onNhanh(n, 3);
        expect(dat.kq).toMatchObject({ dung: 3, xongNgay: true, ngayTiep: n + 1 });
      }
      expect(await k.ngay()).toMatchObject([
        { xong: true }, { xong: true }, { xong: true }, { xong: true, khoa: false }, { xong: false, khoa: false },
      ]);
      const rieng = maNv === 'TNV001' ? ['PS01', 'PC01'] : ['PC01', 'PS01'];
      const { bai } = await k.json<{ bai: { ma_bai: string }[] }>('/api/bai');
      expect(bai.map(b => b.ma_bai)).toEqual(expect.arrayContaining(['PK01', 'PK10', rieng[0]]));
      expect(bai.map(b => b.ma_bai)).not.toContain(rieng[1]);
      expect((await k.goi(`/hoc/du-lieu/${rieng[1]}.json`)).status).toBe(404);

      const thi = await k.json<{ id: string; cau: CauDe[] }>('/api/thi', undefined, 'POST');
      expect(thi.cau).toHaveLength(30);
      expect(new Set(thi.cau.map(c => c.cauHoi)).size).toBe(30);
      expect(JSON.stringify(thi)).not.toMatch(/giaiThich|chiSoDung|dapAnDung|"ma/);
      const { results } = await e.DB.prepare('SELECT ma_cau FROM cau_bai_thi').all<{ ma_cau: string }>();
      const demBai = new Map<string, number>();
      for (const { ma_cau } of results) {
        const bai = ma_cau.split('-')[1];
        demBai.set(bai, (demBai.get(bai) ?? 0) + 1);
      }
      expect(Math.max(...demBai.values())).toBeLessThanOrEqual(2);

      const soDung = maNv === 'TNV001' ? 24 : 23;
      for (const [i, c] of thi.cau.entries()) {
        await k.json(`/api/thi/${thi.id}/chon`, { thuTu: c.thuTu, chon: k.dapAn(c, i < soDung) });
      }
      const kq = await k.json<{ soDung: number; dat: boolean }>(`/api/thi/${thi.id}/nop`, undefined, 'POST');
      expect(kq).toMatchObject({ soDung, dat: soDung === 24 });
    });
  }

  it('Ngày 4 không có bài nào thì bỏ qua, học xong Ngày 3 là được thi', async () => {
    const { k } = await vao(sheet(), 'TNV001', { BAI_AN: AN_PANCAKE });
    for (const n of [1, 2, 3]) { await k.xemHet(n); await k.onNhanh(n); }
    expect((await k.ngay()).slice(3)).toMatchObject([{ xong: true, khoa: false }, { xong: false, khoa: false }]);
    expect((await k.goi('/')).text).toContain('Đang soạn nội dung, tạm thời không cần học');
    expect((await k.goi('/ngay/4')).text).toContain('đang soạn nội dung');
    expect((await k.goi('/ngay/4/on-tap')).location).toBe('/ngay/4');
  });

  it('D9: có tab PANCAKE thì Ngày 4 trở lại bình thường, người đã đạt vẫn xem được kết quả', async () => {
    const cau = [1, 2, 3, 4, 5].map(i => dongCau(`PK-${i}`, 'Pancake'));
    const { e, k } = await vao(sheet(cau, true));
    for (const n of [1, 2, 3]) { await k.xemHet(n); await k.onNhanh(n); }
    expect((await k.ngay())[3]).toMatchObject({ xong: false, khoa: false });
    expect((await k.ngay())[4]).toMatchObject({ khoa: true });
    expect((await k.goi('/')).text).not.toContain('tạm thời không cần học');
    await k.xemHet(4);
    expect((await k.onNhanh(4)).kq).toMatchObject({ xongNgay: true, ngayTiep: 5 });
    expect((await k.ngay())[4]).toMatchObject({ khoa: false });

    await e.DB.prepare('DELETE FROM on_nhanh WHERE ngay = 4').run();
    await e.DB.prepare(`INSERT INTO bai_thi (id, ma_nv, bo_phan, bat_dau, het_han, nop_luc, so_dung, tong, dat, ban_noi_dung)
      VALUES ('cu', 'TNV001', 'sale', '2026-12-20', '2026-12-20', '2026-12-20', 25, 30, 1, 1)`).run();
    expect((await k.ngay())[4]).toMatchObject({ xong: true, khoa: false });
  });
});

describe('ngân hàng câu', () => {
  const kho = (cau: string[][], boPhan: 'sale' | 'cskh' = 'sale', them: Partial<Env> = {}) =>
    layNganHang(env(them), sheet(cau), boPhan);
  const maTheoChuDe = (ds: ReturnType<typeof kho>, chuDe: string) => ds.filter(c => c.chuDe === chuDe).map(c => c.ma);

  it('D7, D8: sheet đủ 5 câu thì chỉ dùng sheet, 4 câu thì lấy cả hai nguồn, tính riêng từng bộ phận', () => {
    const nam = [1, 2, 3, 4, 5].map(i => dongCau(`S${i}`, 'Sản phẩm'));
    expect(maTheoChuDe(kho(nam), 'Sản phẩm')).toEqual(['S1', 'S2', 'S3', 'S4', 'S5']);
    const bon = maTheoChuDe(kho(nam.slice(1)), 'Sản phẩm');
    expect(bon).toContain('S2');
    expect(bon.some(ma => ma.startsWith('BAI-SP'))).toBe(true);
    const chiSale = [...nam.slice(1), dongCau('SS', 'Sản phẩm', 'Sale')];
    expect(maTheoChuDe(kho(chiSale), 'Sản phẩm')).toHaveLength(5);
    expect(maTheoChuDe(kho(chiSale, 'cskh'), 'Sản phẩm').length).toBeGreaterThan(5);
  });

  it('D10: BAI_AN bỏ hết câu của bài ẩn; câu "chỉ trong bài" không vào đề', () => {
    expect(kho([]).some(c => c.baiMa === 'SP01')).toBe(true);
    expect(kho([], 'sale', { BAI_AN: 'SP01' }).some(c => c.baiMa === 'SP01')).toBe(false);
    expect(kho([]).some(c => c.ma === 'BAI-SP16-5')).toBe(false);
  });

  it('mọi câu trong kho đều đứng một mình được: dài đủ, không trùng lời với câu khác nghĩa', () => {
    const ds = kho([]);
    expect(ds.length).toBeGreaterThan(250);
    for (const c of ds) {
      expect(c.cauHoi, c.ma).not.toMatch(/(trong|liên quan) bài|của sheet|tab Bệnh|\(L\d|vai trò [THM]\b/u);
      expect(c.cauHoi.length, c.ma + ' ' + c.cauHoi).toBeGreaterThan(18);
      expect(c.dapAn.find(d => d.nhan === c.dapAnDung)?.chu).toBe(c.chuDapAnDung);
    }
    const theoLoi = new Map<string, string>();
    for (const c of ds) {
      const cu = theoLoi.get(c.cauHoi);
      if (cu !== undefined) expect(cu, c.cauHoi).toBe(c.nhomCau);
      theoLoi.set(c.cauHoi, c.nhomCau ?? 'riêng');
    }
  });

  it('chia lại phần thiếu theo tỉ lệ, không trùng câu và không lấy hai câu cùng ý', () => {
    const du = kho([]);
    expect(['Sản phẩm', 'Kịch bản', 'Chương trình', 'Pancake']
      .map(cd => chonDeThi(du, docTiLeCau(undefined), 30).filter(c => c.chuDe === cd).length)).toEqual([10, 8, 5, 7]);
    const ds = kho([], 'sale', { BAI_AN: AN_PANCAKE });
    for (let lan = 0; lan < 40; lan++) {
      const de = chonDeThi(ds, docTiLeCau(undefined), 30);
      expect(new Set(de.map(c => c.ma)).size).toBe(30);
      const nhom = de.flatMap(c => c.nhomCau ?? []);
      expect(new Set(nhom).size).toBe(nhom.length);
      expect(['Sản phẩm', 'Kịch bản', 'Chương trình'].map(cd => de.filter(c => c.chuDe === cd).length)).toEqual([13, 10, 7]);
    }
    expect(chonCau(ds.filter(c => c.baiMa === 'SP01'), 5)).toHaveLength(5);
    expect(chonDeThi(ds.slice(0, 12), docTiLeCau(undefined), 30).length).toBeLessThanOrEqual(12);
  });
});

describe('câu hỏi không lộ đáp án (D11)', () => {
  it('đáp án đúng không khác kiểu so với ý sai', () => {
    const viTri = [0, 0, 0, 0];
    for (const { ma } of danhMuc) {
      for (const [i, q] of cauChamDiem(layBai(ma)!).entries()) {
        const chon = q.lua_chon ?? [];
        for (const chu of chon) expect(chu, `${ma} ${q.de}`).not.toMatch(/[^.]\.$/);
        if (chon.length < 3 || q.dap_an?.length !== 1) continue;
        const dung = chon[Number(q.dap_an[0])];
        const sai = chon.filter(x => x !== dung);
        const daiNhat = Math.max(...sai.map(x => x.length));
        const nhan = `${ma} câu ${i + 1}: ${dung}`;
        expect(dung.length <= daiNhat * 1.45 || dung.length - daiNhat < 12, nhan).toBe(true);
        for (const kieu of [/[.!?…]$/, /^\p{Lu}/u, /^\p{Ll}/u]) {
          expect(kieu.test(dung) && !sai.some(x => kieu.test(x)), nhan).toBe(false);
        }
        if (chon.length === 4) viTri[Number(q.dap_an[0])]++;
      }
    }
    const tong = viTri.reduce((a, b) => a + b, 0);
    for (const n of viTri) expect(n / tong).toBeGreaterThan(0.2);
  });
});

describe('ảnh sản phẩm Ngày 1 (D13)', () => {
  it('thay đường dẫn Google bằng ảnh studio, không khớp thì bỏ ảnh', async () => {
    expect(['GENTADOX MAX 100g', 'gentadox', 'Bio-Nano Clean', 'ALLZYM', 'DETOX POWDER', 'Bổ đậm đặc', 'OXYTETRA-50', 'CANXI KHOÁNG'].map(maBaiSanPham))
      .toEqual(['SP02', 'SP01', 'SP18', 'SP17', 'SP08', 'SP12', 'SP05', 'SP15']);
    expect(maBaiSanPham('Kích sữa')).toBeUndefined();
    expect(anhSanPham('GENTADOX', 'https://lh3.googleusercontent.com/x')).toBe('/3d/anh-studio/sp01-gentadox-truoc.png');
    expect(anhSanPham('GENTADOX MAX', 'https://lh3.googleusercontent.com/x')).toBeUndefined();
    expect(anhSanPham('GENTADOX', '/anh/abc')).toBe('/anh/abc');
    const { k } = await vao(sheet());
    const { text } = await k.goi('/ngay/1');
    expect(text).not.toContain('googleusercontent');
    expect(text).toContain('/3d/anh-studio/sp01-gentadox-truoc.png');
  });
});
