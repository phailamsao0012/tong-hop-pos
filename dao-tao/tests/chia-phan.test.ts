// Web chia Chung / Sale / CSKH theo tên tab, trang tài liệu đọc từ sheet, bài gọi điện (việc 22/12 13h43).
import { env as cfEnv } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { danhMuc, layBai } from '../src/bai-du-lieu';
import { damBaoBang } from '../src/db';
import app from '../src/index';
import loTrinh from '../src/lo-trinh.json';
import type { GoiSheet, TabSheet } from '../src/noi-dung';
import { docBangGia, docCaBenh, docLichVacXin, docPhacDo, docPhanLich, dsTaiLieu } from '../src/tai-lieu';
import type { Env } from '../src/types';
import { boTenThat, haChu, veVanBan } from '../src/van-ban';
import sqlBaiHoc from '../migrations/0003_bai_hoc.sql?raw';

const GOC = 'https://dao-tao.test';
const tab = (ten: string, hang: string[][]): TabSheet => ({ ten, gid: 0, hang });

const TAB_GIA = tab('GIÁ CSKH LỢN', [
  ['Thông báo thử', '', '', '', '', ''],
  ['THUỐC THỬ A\n(Hộp 5 gói)', '', '', 'GOOD KILL', '', ''],
  ['COMBO', 'QUÀ TẶNG', 'GIÁ', 'COMBO', 'QUÀ TẶNG', 'GIÁ'],
  ['1 hộp', '', '10,000 ₫', '1 chai', '', '20,000 ₫'],
  ['2 hộp tặng 1 gói', '', '18,000 ₫', '', '', ''],
]);
const SHEET: GoiSheet = {
  guiLuc: '2026-12-22T08:00:00+07:00',
  tabs: [
    tab('SẢN PHẨM ', [['STT', 'TÊN SẢN PHẨM', 'QUY CÁCH', 'HÌNH ẢNH', 'THÔNG TIN'], ['1', 'GENTADOX', 'Hộp', '', 'Công dụng thử']]),
    tab('KỊCH BẢN', [['', 'NỘI DUNG', 'THOẠI'], ['SAU MUA', 'Chào', 'CHUNG-KB Em tên là Trần Thử Thú Y vừa kết nối']]),
    tab('SALE MYCOS', [['KỊCH BẢN'], ['1. MỞ ĐẦU\nRIENG-SALE']]),
    tab('CSKH MYCOS', [['MYCOS', '', ''], ['COMBO', 'QUÀ TẶNG', 'GIÁ'], ['RIENG-CSKH', '', '5,000 ₫']]),
    TAB_GIA,
    tab('GIÁ CSKH GÀ', [['Thuốc gà', '', ''], ['COMBO', 'QUÀ TẶNG', 'GIÁ'], ['1 hộp', '', '7,000 ₫']]),
    tab('BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC', [['STT', 'BỆNH', 'CÁCH XỬ LÝ'], ['1', 'Heo con đi ngoài', 'CHUNG-CA tách riêng'], ['2', 'Gà khò khè', 'Giữ ấm']]),
    tab('VACINE CHO LỢN', [['NGÀY TUỔI', 'VẮC XIN'], ['1 - 3 ngày tuổi', 'Tiêm sắt'], ['14 ngày tuổi', 'SUYỄN\nCIRCO']]),
    tab('KỊCH BẢN VÔ GẠO ', [['KỊCH BẢN VÔ GẠO'], ['CHUNG-GAO Chào bác'], ['Hỏi ruộng']]),
    tab('LỊCH CHĂM GÀ', [['LỊCH ÚM GÀ'], ['NGÀY TUỔI', 'VIỆC', 'CÁCH LÀM'], ['1', 'Úm ấm', '33 độ'], ['', 'Cho uống', 'điện giải'], ['- Không để gió lùa']]),
    tab('PHÁC ĐỒ GÀ', [['BỆNH', 'TRIỆU CHỨNG', 'PHÒNG', 'ĐIỀU TRỊ'], ['Hen', 'Khò khè', 'Giữ ấm', 'Thuốc A'], ['Coryza', 'Sưng mặt', '', ''], ['Cầu trùng', 'Phân máu', 'Khô nền', 'Thuốc B']]),
  ],
};
const CHUNG = ['san-pham', 'kich-ban-goi', 'ca-thuong-gap', 'vac-xin-lon', 'vo-gao', 'lich-cham-ga', 'phac-do-ga'];
const RIENG = { sale: ['sale-mycos'], cskh: ['cskh-mycos', 'gia-lon', 'gia-ga'] };
const BAI_RIENG = { sale: ['SM01', 'SM02', 'SM03'], cskh: ['CG01'] };
const BAI_GOI = ['KB01', 'KB02', 'KB03', 'KB04', 'KB05'];

const env = (them: Partial<Env> = {}): Env => ({ ...(cfEnv as unknown as Env), MO_KHOA_THEO_NGAY: '0', ...them });

async function vao(boPhan: 'sale' | 'cskh', them: Partial<Env> = {}) {
  const e = env(them);
  const maNv = boPhan === 'cskh' ? 'TNV002' : 'TNV001';
  vi.spyOn(globalThis, 'fetch').mockImplementation(async req => (String(req instanceof Request ? req.url : req).includes('/chuc-vu')
    ? Response.json({ chucVu: ['Nhân viên thử'] })
    : Response.json({ khop: true, maNv, hoTen: 'Học Viên Thử', chucVu: 'Nhân viên thử', boPhan, trangThai: 'chinh_thuc' })));
  const goi = (path: string, cookie = '', body?: unknown, them2: Record<string, string> = {}) => app.fetch(new Request(GOC + path, {
    method: body === undefined ? 'GET' : 'POST', redirect: 'manual', headers: { cookie, 'content-type': 'application/json', ...them2 },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }), e);
  expect((await goi('/api/sheet', '', SHEET, { 'x-sheet-key': 'khoa-sheet-thu-0000000000' })).status).toBe(200);
  const r = await goi('/api/dang-nhap', '', { hoTen: 'Học Viên Thử', maNv, chucVu: 'Nhân viên thử' });
  const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
  return async (path: string, body?: unknown) => {
    const kq = await goi(path, cookie, body);
    return { status: kq.status, noi: kq.headers.get('location'), text: await kq.text() };
  };
}

beforeEach(async () => {
  const db = (cfEnv as unknown as Env).DB;
  await damBaoBang(db, true);
  await db.batch(sqlBaiHoc.split(';').map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  await db.batch(['bai_hoc_lan', 'bai_hoc', 'cau_bai_thi', 'bai_thi', 'on_nhanh', 'tien_do', 'phien', 'hoc_vien', 'noi_dung', 'anh', 'nhat_ky']
    .map(bang => db.prepare(`DELETE FROM ${bang}`)));
});
afterEach(() => vi.restoreAllMocks());

describe('chia phần theo tên tab', () => {
  it('tab ghi Sale hoặc CSKH là phần riêng, mọi tab khác hai bên cùng học', () => {
    for (const bp of ['sale', 'cskh'] as const) {
      expect(dsTaiLieu(env(), SHEET, bp).map(t => t.slug).sort()).toEqual([...CHUNG, ...RIENG[bp]].sort());
    }
  });

  for (const bp of ['sale', 'cskh'] as const) {
    const kia = bp === 'sale' ? 'cskh' : 'sale';
    it(`${bp}: mở được mọi trang của mình, không mở được trang của ${kia}`, async () => {
      const mo = await vao(bp);
      for (const slug of [...CHUNG, ...RIENG[bp]]) expect((await mo(`/tai-lieu/${slug}`)).status, slug).toBe(200);
      for (const slug of RIENG[kia]) expect((await mo(`/tai-lieu/${slug}`)).status, slug).toBe(404);
      const trang = (await Promise.all(['/', '/ngay/1', '/ngay/2', '/ngay/3', '/tra-cuu', '/api/ngay/2', '/api/ngay/3'].map(p => mo(p)))).map(t => t.text).join('\n');
      for (const slug of RIENG[bp]) expect(trang, slug).toContain(`/tai-lieu/${slug}`);
      for (const slug of RIENG[kia]) expect(trang, slug).not.toContain(slug);
      expect(trang).not.toContain(`RIENG-${kia.toUpperCase()}`);
    });

    it(`${bp}: 5 bài gọi điện chung và bài riêng của mình, không lấy được bài của ${kia}`, async () => {
      const mo = await vao(bp);
      const { bai, quan_tri } = JSON.parse((await mo('/api/bai')).text) as { bai: { ma_bai: string; ngay: number; ten: string }[]; quan_tri: boolean };
      expect(quan_tri).toBe(false);
      const ma = bai.map(b => b.ma_bai);
      expect(ma).toEqual(expect.arrayContaining([...BAI_GOI, ...BAI_RIENG[bp]]));
      for (const m of BAI_RIENG[kia]) {
        expect(ma).not.toContain(m);
        expect((await mo(`/hoc/du-lieu/${m}.json`)).status, m).toBe(404);
        expect((await mo(`/api/bai/${m}/tien-do`, { da_xem: [0] })).status, m).toBe(404);
      }
    });
  }

  it('trang giá: bỏ GOOD KILL, tách phần tặng, không hiện tên thật trong lời thoại', async () => {
    const mo = await vao('cskh');
    const gia = (await mo('/tai-lieu/gia-lon')).text;
    expect(gia).toContain('10.000 đ');
    expect(gia).not.toMatch(/good ?kill/i);
    expect(gia).not.toContain('20.000 đ');
    const kb = (await mo('/tai-lieu/kich-ban-goi')).text;
    expect(kb).toContain('[Tên bạn] Thú Y');
    expect(kb).not.toContain('Trần Thử');
  });

  it('/hoc về lộ trình; bảng bệnh nào dùng thuốc nào mở được cho cả hai bên', async () => {
    const mo = await vao('sale');
    for (const p of ['/hoc', '/hoc/', '/hoc/index.html']) expect((await mo(p)).noi, p).toBe('/');
    const { status, text } = await mo('/benh-san-pham');
    expect(status).toBe(200);
    expect(text).toContain('OXYTETRA 50');
    expect(text).toContain('/hoc/bai.html?bai=L01');
    expect(text).not.toMatch(/good ?kill/i);
  });

  it('chưa mở khoá thì không học trước được; tài liệu vẫn tra được để dùng khi gọi khách nhưng không tính là đã học', async () => {
    const mo = await vao('sale', { MO_KHOA_THEO_NGAY: '1' });
    expect((await mo('/ngay/2')).status).toBe(403);
    expect((await mo('/tai-lieu/sale-mycos')).status).toBe(200);
    expect((await mo('/api/tai-lieu/sale-mycos/xong', {})).status).toBe(403);
    expect((await mo('/hoc/bai.html?bai=KB01')).status).toBe(403);
    expect((await mo('/ngay/2')).text).not.toContain('RIENG-SALE');
  });
});

describe('đọc các tab của sheet', () => {
  it('bảng giá, lịch, phác đồ, ca bệnh', () => {
    const { thongBao, bang } = docBangGia(TAB_GIA);
    expect(thongBao).toBe('Thông báo thử');
    expect(bang).toHaveLength(1);
    expect(bang[0].dong).toEqual([
      { mua: '1 hộp', qua: '', gia: '10.000 đ', ghiChu: '' },
      { mua: '2 hộp', qua: '1 gói', gia: '18.000 đ', ghiChu: '' },
    ]);
    const lay = (ten: string) => SHEET.tabs.find(t => t.ten === ten)!;
    expect(docLichVacXin(lay('VACINE CHO LỢN')).map(m => [m.ngay, m.viec.length])).toEqual([['1–3', 1], ['14', 2]]);
    const [um] = docPhanLich(lay('LỊCH CHĂM GÀ'));
    expect(um.moc[0].viec.map(v => v.ten)).toEqual(['Úm ấm', 'Cho uống']);
    expect(um.luuY).toEqual(['Không để gió lùa']);
    expect(docPhacDo(lay('PHÁC ĐỒ GÀ')).map(n => n.benh.map(b => b.ten))).toEqual([['Hen', 'Coryza'], ['Cầu trùng']]);
    expect(docCaBenh(lay('BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC')).map(c => c.vat)).toEqual(['lon', 'ga']);
  });

  it('chữ hoa về chữ thường, tên người mẫu thành ô điền tên, mã HTML bị vô hiệu', () => {
    expect(haChu('TRỊ ECOLI BẰNG GENTADOX')).toBe('Trị E. coli bằng GENTADOX');
    expect(boTenThat('Em tên là Nguyễn Văn Thú Y')).toBe('Em tên là [Tên bạn] Thú Y');
    expect(veVanBan('- <img src=x onerror=alert(1)>')).not.toContain('<img');
  });
});

describe('bài gọi điện', () => {
  const goiDien = danhMuc.map(b => b.ma).filter(ma => /^(KB|SM|CG)/.test(ma));

  it('đúng 9 bài, bài nào cũng có gọi thử với một câu hợp nhất mỗi lượt', () => {
    expect(goiDien.sort()).toEqual([...BAI_GOI, ...BAI_RIENG.sale, ...BAI_RIENG.cskh].sort());
    for (const ma of goiDien) {
      expect(loTrinh.find(b => b.ma === ma)?.bat_buoc, ma).toBe(true);
      const khoi = layBai(ma)!.slide.flatMap(s => s.khoi as unknown as { kieu: string; buoc?: { chon: { loi: string; dung?: boolean; vi_sao: string }[] }[] }[]);
      const luyen = khoi.filter(k => k.kieu === 'luyen-goi');
      expect(luyen.length, ma).toBeGreaterThan(0);
      for (const { chon } of luyen.flatMap(k => k.buoc!)) {
        expect(chon.filter(c => c.dung)).toHaveLength(1);
        expect(chon.every(c => c.vi_sao)).toBe(true);
      }
      // Tab giá và tên gói mua chỉ nằm trong sheet, không vào repo công khai.
      expect(JSON.stringify(layBai(ma)), ma).not.toMatch(/combo|quà tặng|\d{2,3}[.,]\d{3}\s?(?:đ|₫|vnđ)/i);
    }
  });

  it('trả lời sai thì được xem đáp án đúng, câu ghép thì thấy cặp đúng', async () => {
    const mo = await vao('sale');
    const { id, cau } = JSON.parse((await mo('/api/bai/KB01/bat-dau', {})).text) as { id: string; cau: { id: number; lua_chon?: string[]; ve_trai?: string[]; ve_phai?: string[] }[] };
    expect(cau).toHaveLength(5);
    for (const q of cau) {
      const gui = q.ve_trai ? q.ve_trai.map(() => q.ve_phai![0]) : [0];
      const kq = JSON.parse((await mo(`/api/bai/lan/${id}/chon`, { cau: q.id, chon: gui })).text) as { dung: boolean; dap_an?: number[]; cap_dung?: string[][] };
      if (q.ve_trai) expect(kq.cap_dung).toHaveLength(q.ve_trai.length);
      else if (q.lua_chon) expect(kq.dap_an).toHaveLength(1);
    }
  });
});
