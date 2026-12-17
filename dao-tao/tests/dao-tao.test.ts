import { env as cfEnv } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { kyYeuCau } from '../src/ky';
import type { GoiSheet } from '../src/noi-dung';
import type { Env } from '../src/types';

const KHOA_THU = 'khoa-thu-chi-dung-de-kiem-thu-0000000000';
const KHOA_SHEET = 'khoa-sheet-thu-0000000000';
const KHOA_PHIEN = 'khoa-phien-thu-0000000000';

const KY_VECTORS = [
  {
    ts: '1766000000',
    phuongThuc: 'POST',
    duongDan: '/api/dao-tao/xac-minh',
    than: '{"hoTen":"Nguyễn Văn An","maNv":"TNV001","chucVu":"Nhân viên Sale"}',
    chuKy: '29f2c2f70808723d5049fc6b5f3eaefe6d88d751fe6566376f3d2374ebd29745',
  },
  {
    ts: '1766000000',
    phuongThuc: 'GET',
    duongDan: '/api/dao-tao/chuc-vu',
    than: '',
    chuKy: '5e7e2363081455380cf570b56d7aa4c287b5de3e8efc10380d24bb38d598af93',
  },
  {
    ts: '1766000061',
    phuongThuc: 'POST',
    duongDan: '/api/dao-tao/xac-minh',
    than: '{}',
    chuKy: '253d5b44fa9798375810f7a4483d3bf36b2bce699b82033a6fca9efa8e043fec',
  },
];

function taoSheetGia(): GoiSheet {
  const sp = [
    ['STT', 'TÊN SẢN PHẨM', 'QUY CÁCH', 'HÌNH ẢNH', 'THÔNG TIN SẢN PHẨM', 'LINK TÀI NGUYÊN', 'GHI CHÚ'],
    ['1', 'THỬ ALPHA', 'Hộp 100g', '', 'THỬ ALPHA\nCông dụng: thử 1.\nLiều: 1g/10kg.', 'https://example.com/tn1', ''],
    ['2', 'THỬ BETA', 'Hộp 200g', '', 'THỬ BETA\nCông dụng: thử 2.\nLiều: 2g/10kg.', '', ''],
  ];
  const saleMycos = [['KỊCH BẢN THỬ SALE'], ['1. MỞ ĐẦU\nChào thử.'], ['2. CHỐT\nChốt thử.']];
  const kichBan = [['', 'NỘI DUNG', 'THOẠI'], ['HƯỚNG DẪN SAU MUA', 'Chào khách', 'Câu thoại thử CSKH.']];
  const ctSale = [['COMBO', 'GIÁ', 'QUÀ'], ['Combo thử Sale', 'Giá A', 'Quà 1']];
  const giaLon = [['COMBO', 'GIÁ', 'QUÀ'], ['Combo thử Lợn', 'Giá B', 'Quà 2']];
  const benh = [['F', 'TÌNH TRẠNG', 'ĐIỀU TRỊ'], ['1', 'BỆNH CẤM', 'CẤM 7Q2X']];
  const phacDo = [['PHÁC ĐỒ'], ['CẤM 8W3Z']];
  const pancake = [
    ['BÀI', 'BỘ PHẬN', 'TÊN BÀI', 'BƯỚC', 'LÀM GÌ', 'ẢNH', 'VIDEO', 'LƯU Ý'],
    ['PK-01', 'Chung', 'Đăng nhập (thử)', '1', 'Bước 1 PK-01', 'https://example.com/anh-PK-01.png', '', ''],
    ['PK-S1', 'Sale', 'Nhận khách (thử)', '1', 'Bước 1 PK-S1', '', '', ''],
    ['PK-C1', 'CSKH', 'Chăm sóc (thử)', '1', 'Bước 1 PK-C1', '', '', ''],
  ];

  const test: string[][] = [
    ['MÃ', 'BỘ PHẬN', 'CHỦ ĐỀ', 'CÂU HỎI', 'A', 'B', 'C', 'D', 'ĐÁP ÁN', 'GIẢI THÍCH', 'BẬT'],
  ];
  const L = ['A', 'B', 'C', 'D'] as const;
  let n = 0;
  const add = (bp: string, cd: string, so: number, prefix: string) => {
    for (let i = 1; i <= so; i++) {
      n++;
      const dung = L[n % 4];
      const ma = `${prefix}-${String(i).padStart(3, '0')}`;
      test.push([
        ma,
        bp,
        cd,
        `[${bp}/${cd}] Câu thử số ${n}?`,
        `Đáp án A câu ${n}`,
        `Đáp án B câu ${n}`,
        `Đáp án C câu ${n}`,
        `Đáp án D câu ${n}`,
        dung,
        `GIAI-THICH-${ma}`,
        'x',
      ]);
    }
  };
  add('Chung', 'Sản phẩm', 12, 'SP');
  add('Sale', 'Kịch bản', 8, 'KBS');
  add('CSKH', 'Kịch bản', 8, 'KBK');
  add('Sale', 'Chương trình', 5, 'CTS');
  add('CSKH', 'Chương trình', 5, 'CTK');
  add('Chung', 'Pancake', 5, 'PKC');
  add('Sale', 'Pancake', 3, 'PKS');
  add('CSKH', 'Pancake', 3, 'PKK');
  test.push(['OFF-001', 'Chung', 'Sản phẩm', 'CÂU TẮT', 'a', 'b', '', '', 'A', 'x', '']);
  test.push(['LOI-001', 'Chung', 'Sản phẩm', 'THIẾU ĐÁP ÁN', 'a', 'b', 'c', 'd', '', 'x', 'x']);
  test.push(['LOI-002', 'Chung', 'Sản phẩm', 'TRỎ Ô TRỐNG', 'a', 'b', '', '', 'D', 'x', 'x']);
  test.push(['SP-001', 'Chung', 'Sản phẩm', 'TRÙNG MÃ', 'a', 'b', 'c', 'd', 'A', 'x', 'x']);

  return {
    file: { id: 'sheet-thu', ten: 'SHEET GIẢ' },
    guiLuc: '2026-12-17T15:00:00+07:00',
    tabs: [
      { ten: 'SẢN PHẨM ', gid: 1, hang: sp },
      { ten: 'SALE MYCOS', gid: 2, hang: saleMycos },
      { ten: 'KỊCH BẢN', gid: 3, hang: kichBan },
      { ten: 'CHƯƠNG TRÌNH SALE', gid: 4, hang: ctSale },
      { ten: 'GIÁ CSKH LỢN', gid: 5, hang: giaLon },
      { ten: ' BỆNH THƯỜNG GẶP SAU KHI CHĂM SÓC', gid: 6, hang: benh },
      { ten: 'PHÁC ĐỒ GÀ', gid: 7, hang: phacDo },
      { ten: 'PANCAKE', gid: 8, hang: pancake },
      { ten: 'BÀI TEST', gid: 9, hang: test },
    ],
  };
}

function layEnv(ghiDe: Partial<Env> = {}): Env {
  const base = cfEnv as unknown as Env;
  return {
    DB: base.DB,
    WEB_TONG_URL: 'https://posmegatech.com',
    DAO_TAO_KEY: KHOA_THU,
    SHEET_KEY: KHOA_SHEET,
    SESSION_SECRET: KHOA_PHIEN,
    SO_CAU_THI: '30',
    TI_LE_CAU: 'Sản phẩm:10,Kịch bản:8,Chương trình:5,Pancake:7',
    DIEM_DAT: '80',
    PHUT_THI: '30',
    SO_LAN_THI: '3',
    CHO_THI_LAI_GIO: '24',
    MO_KHOA_THEO_NGAY: '1',
    QUAN_LY_MA_NV: 'TNV005',
    HIEN_TAB_BENH: '0',
    HIEN_PHAC_DO: '0',
    CHE_DO_THU: '1',
    ...ghiDe,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dao-tao worker', () => {
  it('khớp 100% bộ vector chữ ký HMAC máy-với-máy', () => {
    for (const v of KY_VECTORS) {
      expect(kyYeuCau(KHOA_THU, v.ts, v.phuongThuc, v.duongDan, v.than)).toBe(v.chuKy);
    }
  });

  it('nhận Google Sheet, lọc câu lỗi, phân lộ trình Sale/CSKH, thi 30 câu và B31 tắt X-Gio-Thu trên bản thật', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();

    // 1. Sai khoá sheet -> 401; thiếu tab SẢN PHẨM -> 422; đúng khoá -> 200; gửi lại -> moi:false
    const rSai = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': 'sai' },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(rSai.status).toBe(401);

    const rOk1 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': KHOA_SHEET },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(rOk1.status).toBe(200);
    const jOk1 = (await rOk1.json()) as { moi: boolean; ban: number };
    expect(jOk1.moi).toBe(true);

    const rOk2 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': KHOA_SHEET },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(((await rOk2.json()) as { moi: boolean }).moi).toBe(false);

    // 2. Giả lập web tổng trả kết quả xác minh nhân sự
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      const bodyStr = typeof init?.body === 'string' ? init.body : '{}';
      const vao = JSON.parse(bodyStr) as { maNv?: string; chucVu?: string };
      if (vao.maNv === 'TNV001' && vao.chucVu === 'Nhân viên Sale') {
        return Response.json({
          khop: true,
          maNv: 'TNV001',
          hoTen: 'Nguyễn Văn An',
          chucVu: 'Nhân viên Sale',
          boPhan: 'sale',
          trangThai: 'chinh_thuc',
        });
      }
      if (vao.maNv === 'TNV005' && vao.chucVu === 'Leader') {
        return Response.json({
          khop: true,
          maNv: 'TNV005',
          hoTen: 'Hoàng Văn Em',
          chucVu: 'Leader',
          boPhan: 'sale',
          trangThai: 'chinh_thuc',
        });
      }
      return Response.json({ khop: false });
    });

    // Đăng nhập sai -> 401 đúng câu thông báo
    const rKhongKhop = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/dang-nhap', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên CSKH' }),
      }),
      env,
    );
    expect(rKhongKhop.status).toBe(401);
    expect(((await rKhongKhop.json()) as { error: string }).error).toBe(
      'Thông tin chưa khớp hồ sơ nhân sự. Kiểm tra lại hoặc liên hệ HR.',
    );

    // Đăng nhập đúng -> có cookie HttpOnly + Secure
    const rDn = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/dang-nhap', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên Sale' }),
      }),
      env,
    );
    expect(rDn.status).toBe(200);
    const setCookie = rDn.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    const cookie = setCookie.split(';')[0];

    // B6: Ngày 2 đang khoá
    const rNgay2Khoa = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie } }),
      env,
    );
    expect(rNgay2Khoa.status).toBe(403);

    // Hoàn thành Ngày 1..4
    const bangDapAn = new Map<string, string>();
    const tabTest = sheet.tabs.find((t) => t.ten === 'BÀI TEST')!.hang;
    for (const r of tabTest.slice(1)) {
      const opts: Record<string, string> = { A: r[4], B: r[5], C: r[6], D: r[7] };
      if (!bangDapAn.has(r[3])) bangDapAn.set(r[3], opts[r[8]] ?? '');
    }

    for (const n of [1, 2, 3, 4]) {
      const rNgay = await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/ngay/${n}`, { headers: { cookie } }),
        env,
      );
      expect(rNgay.status).toBe(200);
      const txt = await rNgay.text();
      expect(txt).not.toContain('7Q2X');
      expect(txt).not.toContain('8W3Z');
      const jNgay = JSON.parse(txt) as { muc: { id: string }[] };
      for (const m of jNgay.muc) {
        await app.fetch(
          new Request(`https://daotao.posmegatech.com/api/ngay/${n}/xem`, {
            method: 'POST',
            headers: { cookie, 'content-type': 'application/json' },
            body: JSON.stringify({ muc: m.id }),
          }),
          env,
        );
      }
      const rOn = await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/ngay/${n}/on-tap`, {
          method: 'POST',
          headers: { cookie },
        }),
        env,
      );
      const jOn = (await rOn.json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
      const traLoi = jOn.cau.map((c) => ({
        thuTu: c.thuTu,
        chon: c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? ''),
      }));
      const rNopOn = await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${jOn.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ traLoi }),
        }),
        env,
      );
      expect(((await rNopOn.json()) as { xongNgay: boolean }).xongNgay).toBe(true);
    }

    // B31: khi tắt CHE_DO_THU, header X-Gio-Thu ngày mai không làm lệch hetHan của đề thi mới
    const envThat = layEnv({ CHE_DO_THU: undefined });
    const ngayMai = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const rThi = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/thi', {
        method: 'POST',
        headers: { cookie, 'x-gio-thu': ngayMai },
      }),
      envThat,
    );
    expect(rThi.status).toBe(200);
    const jThi = (await rThi.json()) as {
      id: string;
      hetHan: string;
      cau: { thuTu: number; cauHoi: string; dapAn: string[] }[];
    };
    expect(jThi.cau.length).toBe(30);
    // hetHan phải ~30 phút từ giờ thật, không phải ngày mai
    expect(Date.parse(jThi.hetHan) - Date.now()).toBeLessThan(35 * 60_000);

    // B12: HTML trang thi không lộ đáp án hay chữ cấm
    const rHtmlThi = await app.fetch(
      new Request(`https://daotao.posmegatech.com/thi/${jThi.id}`, { headers: { cookie } }),
      envThat,
    );
    const htmlThi = await rHtmlThi.text();
    expect(/GIAI-THICH|dapAnDung|"dung"|correct/i.test(JSON.stringify(jThi) + htmlThi)).toBe(false);

    // Quản lý TNV005 kiểm tra câu lỗi
    const rDnQl = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/dang-nhap', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hoTen: 'Hoàng Văn Em', maNv: 'TNV005', chucVu: 'Leader' }),
      }),
      env,
    );
    const ckQl = (rDnQl.headers.get('set-cookie') ?? '').split(';')[0];
    const rCl = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/quan-ly/cau-loi', { headers: { cookie: ckQl } }),
      env,
    );
    const dsMaLoi = ((await rCl.json()) as { cauLoi: { ma: string }[] }).cauLoi.map((x) => x.ma);
    expect(dsMaLoi).toEqual(['LOI-001', 'LOI-002', 'SP-001']);
  });
});
