import { env as cfEnv } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { damBaoBang } from '../src/db';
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

function taoBangDapAn(sheet: GoiSheet): Map<string, string> {
  const bang = new Map<string, string>();
  const tabTest = sheet.tabs.find((t) => t.ten === 'BÀI TEST')!.hang;
  for (const r of tabTest.slice(1)) {
    const opts: Record<string, string> = { A: r[4], B: r[5], C: r[6], D: r[7] };
    if (!bang.has(r[3])) bang.set(r[3], opts[r[8]] ?? '');
  }
  return bang;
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

function giaLapWebTong(): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
    const bodyStr = typeof init?.body === 'string' ? init.body : '{}';
    const vao = JSON.parse(bodyStr) as { maNv?: string; chucVu?: string };
    const hoSo: Record<string, { hoTen: string; chucVu: string; boPhan: 'sale' | 'cskh' }> = {
      TNV001: { hoTen: 'Nguyễn Văn An', chucVu: 'Nhân viên Sale', boPhan: 'sale' },
      TNV002: { hoTen: 'Trần Thị Bình', chucVu: 'Nhân viên CSKH', boPhan: 'cskh' },
      TNV005: { hoTen: 'Hoàng Văn Em', chucVu: 'Leader', boPhan: 'sale' },
    };
    const ma = (vao.maNv ?? '').trim().toUpperCase();
    const hs = hoSo[ma];
    if (hs && vao.chucVu === hs.chucVu) {
      return Response.json({
        khop: true,
        maNv: ma,
        hoTen: hs.hoTen,
        chucVu: hs.chucVu,
        boPhan: hs.boPhan,
        trangThai: 'chinh_thuc',
      });
    }
    return Response.json({ khop: false });
  });
}

async function napSheetVaDangNhap(
  env: Env,
  sheet: GoiSheet,
  hoTen: string,
  maNv: string,
  chucVu: string,
  gioIso?: string,
): Promise<string> {
  await app.fetch(
    new Request('https://daotao.posmegatech.com/api/sheet', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sheet-key': KHOA_SHEET,
        ...(gioIso ? { 'x-gio-thu': gioIso } : {}),
      },
      body: JSON.stringify(sheet),
    }),
    env,
  );
  const rDn = await app.fetch(
    new Request('https://daotao.posmegatech.com/api/dang-nhap', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(gioIso ? { 'x-gio-thu': gioIso } : {}),
      },
      body: JSON.stringify({ hoTen, maNv, chucVu }),
    }),
    env,
  );
  expect(rDn.status).toBe(200);
  return (rDn.headers.get('set-cookie') ?? '').split(';')[0];
}

async function hoanThanh4Ngay(
  env: Env,
  cookie: string,
  bangDapAn: Map<string, string>,
  gioIso?: string,
): Promise<void> {
  const h = (them: Record<string, string> = {}) => ({
    cookie,
    ...(gioIso ? { 'x-gio-thu': gioIso } : {}),
    ...them,
  });
  for (const n of [1, 2, 3, 4]) {
    const rNgay = await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/ngay/${n}`, { headers: h() }),
      env,
    );
    expect(rNgay.status).toBe(200);
    const jNgay = (await rNgay.json()) as { muc: { id: string }[] };
    for (const m of jNgay.muc) {
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/ngay/${n}/xem`, {
          method: 'POST',
          headers: h({ 'content-type': 'application/json' }),
          body: JSON.stringify({ muc: m.id }),
        }),
        env,
      );
    }
    const rOn = await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/ngay/${n}/on-tap`, {
        method: 'POST',
        headers: h(),
      }),
      env,
    );
    const jOn = (await rOn.json()) as {
      id: string;
      cau: { thuTu: number; cauHoi: string; dapAn: string[] }[];
    };
    const traLoi = jOn.cau.map((c) => ({
      thuTu: c.thuTu,
      chon: c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? ''),
    }));
    const rNop = await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/on-tap/${jOn.id}/nop`, {
        method: 'POST',
        headers: h({ 'content-type': 'application/json' }),
        body: JSON.stringify({ traLoi }),
      }),
      env,
    );
    expect(((await rNop.json()) as { xongNgay: boolean }).xongNgay).toBe(true);
  }
}

beforeEach(async () => {
  const db = (cfEnv as unknown as Env).DB;
  await damBaoBang(db, true);
  await db.batch([
    db.prepare('DELETE FROM cau_bai_thi'),
    db.prepare('DELETE FROM bai_thi'),
    db.prepare('DELETE FROM on_nhanh'),
    db.prepare('DELETE FROM tien_do'),
    db.prepare('DELETE FROM phien'),
    db.prepare('DELETE FROM hoc_vien'),
    db.prepare('DELETE FROM noi_dung'),
    db.prepare('DELETE FROM anh'),
    db.prepare('DELETE FROM nhat_ky'),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('dao-tao worker', () => {
  it('khớp 100% bộ vector chữ ký HMAC máy-với-máy', () => {
    for (const v of KY_VECTORS) {
      expect(kyYeuCau(KHOA_THU, v.ts, v.phuongThuc, v.duongDan, v.than)).toBe(v.chuKy);
    }
  });

  it('nhận Google Sheet, chống trùng SHA-256, lọc câu lỗi và ẩn tuyệt đối tab Bệnh/Phác đồ', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();
    giaLapWebTong();

    const rSai = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': 'sai' },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(rSai.status).toBe(401);

    const thieuSp = structuredClone(sheet);
    thieuSp.tabs = thieuSp.tabs.filter((t) => t.ten.trim() !== 'SẢN PHẨM');
    const r422 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': KHOA_SHEET },
        body: JSON.stringify(thieuSp),
      }),
      env,
    );
    expect(r422.status).toBe(422);

    const rOk1 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': KHOA_SHEET },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(rOk1.status).toBe(200);
    expect(((await rOk1.json()) as { moi: boolean }).moi).toBe(true);

    const rOk2 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/sheet', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sheet-key': KHOA_SHEET },
        body: JSON.stringify(sheet),
      }),
      env,
    );
    expect(((await rOk2.json()) as { moi: boolean }).moi).toBe(false);

    const ckQl = await napSheetVaDangNhap(env, sheet, 'Hoàng Văn Em', 'TNV005', 'Leader');
    const rCl = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/quan-ly/cau-loi', {
        headers: { cookie: ckQl },
      }),
      env,
    );
    const dsMaLoi = ((await rCl.json()) as { cauLoi: { ma: string }[] }).cauLoi.map((x) => x.ma);
    expect(dsMaLoi).toEqual(['LOI-001', 'LOI-002', 'SP-001']);

    const trangChuHtml = await (
      await app.fetch(new Request('https://daotao.posmegatech.com/', { headers: { cookie: ckQl } }), env)
    ).text();
    expect(trangChuHtml).not.toContain('7Q2X');
    expect(trangChuHtml).not.toContain('8W3Z');
  });

  it('mở khoá theo ngày: đòi hỏi xem đủ mục VÀ ôn nhanh >= 3/5 mới mở ngày kế tiếp', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();
    const bangDapAn = taoBangDapAn(sheet);
    giaLapWebTong();

    const cookie = await napSheetVaDangNhap(env, sheet, 'Trần Thị Bình', 'TNV002', 'Nhân viên CSKH');

    // Ban đầu: Ngày 1 mở, Ngày 2–5 khoá
    const rToi1 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/toi', { headers: { cookie } }),
      env,
    );
    const jToi1 = (await rToi1.json()) as { ngay: { ngay: number; khoa: boolean; xong: boolean }[] };
    expect(jToi1.ngay.map((x) => x.khoa)).toEqual([false, true, true, true, true]);
    expect(
      (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie } }),
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/thi', {
            method: 'POST',
            headers: { cookie },
          }),
          env,
        )
      ).status,
    ).toBe(403);

    // Trường hợp 1: ôn nhanh đạt 4/5 nhưng mới xem 1/2 sản phẩm -> chưa xong Ngày 1
    const jNgay1 = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/1', { headers: { cookie } }),
        env,
      )
    ).json()) as { muc: { id: string }[] };
    await app.fetch(
      new Request('https://daotao.posmegatech.com/api/ngay/1/xem', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ muc: jNgay1.muc[0].id }),
      }),
      env,
    );
    const de1 = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/1/on-tap', {
          method: 'POST',
          headers: { cookie },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    const tl4 = de1.cau.map((c, idx) => {
      const iDung = c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? '');
      return { thuTu: c.thuTu, chon: idx < 4 ? iDung : (iDung + 1) % c.dapAn.length };
    });
    const nopChuaXemHet = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${de1.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ traLoi: tl4 }),
        }),
        env,
      )
    ).json()) as { dung: number; xongNgay: boolean };
    expect(nopChuaXemHet.dung).toBe(4);
    expect(nopChuaXemHet.xongNgay).toBe(false);

    // Xem nốt sản phẩm thứ 2 -> tự chuyển sang xong Ngày 1 và mở Ngày 2
    const xemNot = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/1/xem', {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ muc: jNgay1.muc[1].id }),
        }),
        env,
      )
    ).json()) as { phanTram: number };
    expect(xemNot.phanTram).toBe(100);
    const jToiSau = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/toi', { headers: { cookie } }),
        env,
      )
    ).json()) as { ngay: { ngay: number; xong: boolean; khoa: boolean }[] };
    expect(jToiSau.ngay[0].xong).toBe(true);
    expect(jToiSau.ngay[1].khoa).toBe(false);
    expect(
      (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie } }),
          env,
        )
      ).status,
    ).toBe(200);

    // Trường hợp 2 ở Ngày 2: xem đủ mục nhưng ôn nhanh chỉ 2/5 -> chưa xong; ôn lại 3/5 -> xong
    const jNgay2 = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie } }),
        env,
      )
    ).json()) as { muc: { id: string }[] };
    for (const m of jNgay2.muc) {
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/xem', {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ muc: m.id }),
        }),
        env,
      );
    }
    const de2Truot = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/on-tap', {
          method: 'POST',
          headers: { cookie },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    const tl2 = de2Truot.cau.map((c, idx) => {
      const iDung = c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? '');
      return { thuTu: c.thuTu, chon: idx < 2 ? iDung : (iDung + 1) % c.dapAn.length };
    });
    const kq2 = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${de2Truot.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ traLoi: tl2 }),
        }),
        env,
      )
    ).json()) as { dung: number; xongNgay: boolean };
    expect(kq2).toMatchObject({ dung: 2, xongNgay: false });
    expect(
      (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/3', { headers: { cookie } }),
          env,
        )
      ).status,
    ).toBe(403);

    const de2Dat = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/on-tap', {
          method: 'POST',
          headers: { cookie },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    const tl3 = de2Dat.cau.map((c, idx) => {
      const iDung = c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? '');
      return { thuTu: c.thuTu, chon: idx < 3 ? iDung : (iDung + 1) % c.dapAn.length };
    });
    const kq3 = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${de2Dat.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ traLoi: tl3 }),
        }),
        env,
      )
    ).json()) as { dung: number; xongNgay: boolean };
    expect(kq3).toMatchObject({ dung: 3, xongNgay: true });
    expect(
      (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/3', { headers: { cookie } }),
          env,
        )
      ).status,
    ).toBe(200);
  });

  it('chấm thi tự động: 24/30 (80%) Đạt & chặn thi lại, chặn chọn sau hết giờ + 30s, B12 và B31', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();
    const bangDapAn = taoBangDapAn(sheet);
    giaLapWebTong();

    const t0 = Date.parse('2026-12-18T08:00:00Z');
    const cookieAn = await napSheetVaDangNhap(
      env,
      sheet,
      'Nguyễn Văn An',
      'TNV001',
      'Nhân viên Sale',
      new Date(t0).toISOString(),
    );
    await hoanThanh4Ngay(env, cookieAn, bangDapAn, new Date(t0).toISOString());

    // B31: khi tắt CHE_DO_THU, header X-Gio-Thu ngày mai không làm lệch hetHan
    const envThat = layEnv({ CHE_DO_THU: undefined });
    const rThi = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/thi', {
        method: 'POST',
        headers: { cookie: cookieAn, 'x-gio-thu': new Date(Date.now() + 48 * 3_600_000).toISOString() },
      }),
      envThat,
    );
    expect(rThi.status).toBe(200);
    const deAn = (await rThi.json()) as {
      id: string;
      hetHan: string;
      cau: { thuTu: number; cauHoi: string; dapAn: string[] }[];
    };
    expect(deAn.cau.length).toBe(30);
    expect(Date.parse(deAn.hetHan) - Date.now()).toBeLessThan(35 * 60_000);

    // B12: JSON và HTML trang thi không lộ đáp án hay giải thích
    const htmlThi = await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/thi/${deAn.id}`, { headers: { cookie: cookieAn } }),
        envThat,
      )
    ).text();
    expect(/GIAI-THICH|dapAnDung|"dung"|correct/i.test(JSON.stringify(deAn) + htmlThi)).toBe(false);

    // Chọn đúng 24/30 câu (80%) -> Đạt
    for (let i = 0; i < deAn.cau.length; i++) {
      const c = deAn.cau[i];
      const iDung = c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? '');
      const chon = i < 24 ? iDung : (iDung + 1) % c.dapAn.length;
      const rChon = await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${deAn.id}/chon`, {
          method: 'POST',
          headers: { cookie: cookieAn, 'content-type': 'application/json' },
          body: JSON.stringify({ thuTu: c.thuTu, chon }),
        }),
        envThat,
      );
      expect(rChon.status).toBe(200);
    }

    const kqAn = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${deAn.id}/nop`, {
          method: 'POST',
          headers: { cookie: cookieAn },
        }),
        envThat,
      )
    ).json()) as { soDung: number; tong: number; dat: boolean; sai: { giaiThich: string; dapAnDung: string }[] };
    expect(kqAn.soDung).toBe(24);
    expect(kqAn.tong).toBe(30);
    expect(kqAn.dat).toBe(true);
    expect(kqAn.sai.length).toBe(6);
    expect(kqAn.sai.every((s) => s.dapAnDung && s.giaiThich.startsWith('GIAI-THICH-'))).toBe(true);

    // Đã Đạt -> gọi tạo bài thi lại phải bị chặn 409
    const rThiLai = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/thi', {
        method: 'POST',
        headers: { cookie: cookieAn },
      }),
      envThat,
    );
    expect(rThiLai.status).toBe(409);

    // Kiểm quá hạn + 30 giây trên học viên TNV002: chọn câu mới bị chặn 409, nộp chấm câu đã lưu
    const cookieBinh = await napSheetVaDangNhap(
      env,
      sheet,
      'Trần Thị Bình',
      'TNV002',
      'Nhân viên CSKH',
      new Date(t0).toISOString(),
    );
    await hoanThanh4Ngay(env, cookieBinh, bangDapAn, new Date(t0).toISOString());
    const deBinh = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/thi', {
          method: 'POST',
          headers: { cookie: cookieBinh, 'x-gio-thu': new Date(t0).toISOString() },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };

    // Lưu đúng 1 câu lúc còn giờ
    const c1 = deBinh.cau[0];
    await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/thi/${deBinh.id}/chon`, {
        method: 'POST',
        headers: {
          cookie: cookieBinh,
          'content-type': 'application/json',
          'x-gio-thu': new Date(t0 + 60_000).toISOString(),
        },
        body: JSON.stringify({ thuTu: c1.thuTu, chon: c1.dapAn.indexOf(bangDapAn.get(c1.cauHoi) ?? '') }),
      }),
      env,
    );

    // Sau 31 phút (> 30 phút + 30 giây): chọn thêm bị từ chối 409, nộp chỉ tính 1 câu đã lưu
    const quaGioIso = new Date(t0 + 31 * 60_000).toISOString();
    const c2 = deBinh.cau[1];
    const rChonMuon = await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/thi/${deBinh.id}/chon`, {
        method: 'POST',
        headers: {
          cookie: cookieBinh,
          'content-type': 'application/json',
          'x-gio-thu': quaGioIso,
        },
        body: JSON.stringify({ thuTu: c2.thuTu, chon: c2.dapAn.indexOf(bangDapAn.get(c2.cauHoi) ?? '') }),
      }),
      env,
    );
    expect(rChonMuon.status).toBe(409);

    const kqMuon = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${deBinh.id}/nop`, {
          method: 'POST',
          headers: { cookie: cookieBinh, 'x-gio-thu': quaGioIso },
        }),
        env,
      )
    ).json()) as { soDung: number; dat: boolean };
    expect(kqMuon.soDung).toBe(1);
    expect(kqMuon.dat).toBe(false);
  });

  it('khoá thi lại 24 giờ và chặn cứng khi hết 3 lần thi tối đa', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();
    const bangDapAn = taoBangDapAn(sheet);
    giaLapWebTong();

    const t0 = Date.parse('2026-12-18T09:00:00Z');
    let cookie = await napSheetVaDangNhap(
      env,
      sheet,
      'Hoàng Văn Em',
      'TNV005',
      'Leader',
      new Date(t0).toISOString(),
    );
    await hoanThanh4Ngay(env, cookie, bangDapAn, new Date(t0).toISOString());

    // Lần 1 lúc t0: làm đúng 23/30 (76.7% < 80%) -> Chưa đạt
    const de1 = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/thi', {
          method: 'POST',
          headers: { cookie, 'x-gio-thu': new Date(t0).toISOString() },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    for (let i = 0; i < de1.cau.length; i++) {
      const c = de1.cau[i];
      const iDung = c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? '');
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${de1.id}/chon`, {
          method: 'POST',
          headers: {
            cookie,
            'content-type': 'application/json',
            'x-gio-thu': new Date(t0).toISOString(),
          },
          body: JSON.stringify({
            thuTu: c.thuTu,
            chon: i < 23 ? iDung : (iDung + 1) % c.dapAn.length,
          }),
        }),
        env,
      );
    }
    const kq1 = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${de1.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'x-gio-thu': new Date(t0 + 10 * 60_000).toISOString() },
        }),
        env,
      )
    ).json()) as { soDung: number; dat: boolean; sai: unknown[] };
    expect(kq1.soDung).toBe(23);
    expect(kq1.dat).toBe(false);
    expect(kq1.sai.length).toBe(7);

    // Thử thi lại sau 2 giờ (< 24 giờ) -> bị chặn 409 kèm mốc giờ được thi lại thiLaiLuc
    const rSom = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/thi', {
        method: 'POST',
        headers: { cookie, 'x-gio-thu': new Date(t0 + 2 * 3_600_000).toISOString() },
      }),
      env,
    );
    expect(rSom.status).toBe(409);
    const jSom = (await rSom.json()) as { error: string; thiLaiLuc?: string };
    expect(Boolean(jSom.thiLaiLuc)).toBe(true);

    // Lần 2 (sau 25 giờ) và Lần 3 (sau 50 giờ): đều trượt
    for (const gioCongThem of [25, 50]) {
      const moc = new Date(t0 + gioCongThem * 3_600_000).toISOString();
      cookie = await napSheetVaDangNhap(env, sheet, 'Hoàng Văn Em', 'TNV005', 'Leader', moc);
      const rDe = await app.fetch(
        new Request('https://daotao.posmegatech.com/api/thi', {
          method: 'POST',
          headers: { cookie, 'x-gio-thu': moc },
        }),
        env,
      );
      expect(rDe.status).toBe(200);
      const de = (await rDe.json()) as { id: string };
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/thi/${de.id}/nop`, {
          method: 'POST',
          headers: { cookie, 'x-gio-thu': moc },
        }),
        env,
      );
    }

    // Sau 75 giờ (đã đủ 24 giờ từ lần 3, nhưng hết 3 lượt tối đa) -> bị chặn 409 báo liên hệ quản lý
    const moc75 = new Date(t0 + 75 * 3_600_000).toISOString();
    cookie = await napSheetVaDangNhap(env, sheet, 'Hoàng Văn Em', 'TNV005', 'Leader', moc75);
    const rHetLuot = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/thi', {
        method: 'POST',
        headers: { cookie, 'x-gio-thu': moc75 },
      }),
      env,
    );
    expect(rHetLuot.status).toBe(409);
    const jHetLuot = (await rHetLuot.json()) as { error: string; thiLaiLuc?: string };
    expect(jHetLuot.thiLaiLuc).toBeUndefined();
    expect(jHetLuot.error).toContain('quản lý');
  });

  it('V1a: tab "KỊCH BẢN VÔ GẠO " hiện ở cuối Ngày 2 cho cả Sale & CSKH (mã 9V4G), không lộ sang Ngày 1/3/4 và tính vào mở khoá', async () => {
    const env = layEnv();
    const sheet = taoSheetGia();
    sheet.tabs.push({
      ten: 'KỊCH BẢN VÔ GẠO ',
      gid: 798038742,
      hang: [
        ['KỊCH BẢN THỬ VÔ GẠO'],
        ['1. MỞ ĐẦU VÔ GẠO\nChào khách trồng lúa, mã kiểm thử 9V4G.'],
        ['2. KHAI THÁC ĐÒNG TRỔ\nHỏi diện tích và giai đoạn lúa trổ.'],
        ['3. CHỐT VÔ GẠO\nHướng dẫn liều phun giúp chắc hạt.'],
      ],
    });
    const bangDapAn = taoBangDapAn(sheet);
    giaLapWebTong();

    const ckSale = await napSheetVaDangNhap(env, sheet, 'Nguyễn Văn An', 'TNV001', 'Nhân viên Sale');
    const ckCskh = await napSheetVaDangNhap(env, sheet, 'Trần Thị Bình', 'TNV002', 'Nhân viên CSKH');

    // Hoàn thành Ngày 1 cho cả Sale và CSKH để mở Ngày 2
    for (const ck of [ckSale, ckCskh]) {
      const r1 = await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/1', { headers: { cookie: ck } }),
        env,
      );
      const t1 = await r1.text();
      expect(t1).not.toContain('9V4G');
      for (const m of (JSON.parse(t1) as { muc: { id: string }[] }).muc) {
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/1/xem', {
            method: 'POST',
            headers: { cookie: ck, 'content-type': 'application/json' },
            body: JSON.stringify({ muc: m.id }),
          }),
          env,
        );
      }
      const de1 = (await (
        await app.fetch(
          new Request('https://daotao.posmegatech.com/api/ngay/1/on-tap', {
            method: 'POST',
            headers: { cookie: ck },
          }),
          env,
        )
      ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${de1.id}/nop`, {
          method: 'POST',
          headers: { cookie: ck, 'content-type': 'application/json' },
          body: JSON.stringify({
            traLoi: de1.cau.map((c) => ({
              thuTu: c.thuTu,
              chon: c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? ''),
            })),
          }),
        }),
        env,
      );
    }

    // Kiểm Ngày 2 của cả Sale và CSKH: đều có 9V4G + "Kịch bản Vô gạo (lúa)" đặt SAU kịch bản bộ phận
    for (const [ck, chuBoPhan] of [
      [ckSale, 'KỊCH BẢN THỬ SALE'],
      [ckCskh, 'Câu thoại thử CSKH'],
    ] as const) {
      const r2 = await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie: ck } }),
        env,
      );
      expect(r2.status).toBe(200);
      const t2 = await r2.text();
      expect(t2).toContain(chuBoPhan);
      expect(t2).toContain('9V4G');
      expect(t2).toContain('Kịch bản Vô gạo (lúa)');
      const j2 = JSON.parse(t2) as { muc: { id: string; tieuDe: string }[] };
      const viTriBoPhan = j2.muc.findIndex((m) => !m.id.startsWith('kb-vo-gao-'));
      const viTriVoGaoDau = j2.muc.findIndex((m) => m.id.startsWith('kb-vo-gao-'));
      expect(viTriBoPhan).toBe(0);
      expect(viTriVoGaoDau).toBeGreaterThan(0);
      expect(j2.muc.filter((m) => m.id.startsWith('kb-vo-gao-')).length).toBe(3);
    }

    // Chỉ xem kịch bản Sale mà CHƯA xem 3 bước Vô gạo -> dù ôn nhanh 5/5 vẫn chưa mở Ngày 3
    const j2Sale = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie: ckSale } }),
        env,
      )
    ).json()) as { muc: { id: string }[] };
    for (const m of j2Sale.muc.filter((x) => !x.id.startsWith('kb-vo-gao-'))) {
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/xem', {
          method: 'POST',
          headers: { cookie: ckSale, 'content-type': 'application/json' },
          body: JSON.stringify({ muc: m.id }),
        }),
        env,
      );
    }
    const de2Sale = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/on-tap', {
          method: 'POST',
          headers: { cookie: ckSale },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    const nopChuaXemVoGao = (await (
      await app.fetch(
        new Request(`https://daotao.posmegatech.com/api/on-tap/${de2Sale.id}/nop`, {
          method: 'POST',
          headers: { cookie: ckSale, 'content-type': 'application/json' },
          body: JSON.stringify({
            traLoi: de2Sale.cau.map((c) => ({
              thuTu: c.thuTu,
              chon: c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? ''),
            })),
          }),
        }),
        env,
      )
    ).json()) as { xongNgay: boolean };
    expect(nopChuaXemVoGao.xongNgay).toBe(false);

    // Xem nốt 3 bước Vô gạo -> hoàn thành Ngày 2, mở Ngày 3; kiểm Ngày 3 & Ngày 4 không có 9V4G
    for (const m of j2Sale.muc.filter((x) => x.id.startsWith('kb-vo-gao-'))) {
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/2/xem', {
          method: 'POST',
          headers: { cookie: ckSale, 'content-type': 'application/json' },
          body: JSON.stringify({ muc: m.id }),
        }),
        env,
      );
    }
    const r3 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/ngay/3', { headers: { cookie: ckSale } }),
      env,
    );
    expect(r3.status).toBe(200);
    const t3 = await r3.text();
    expect(t3).not.toContain('9V4G');
    for (const m of (JSON.parse(t3) as { muc: { id: string }[] }).muc) {
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/3/xem', {
          method: 'POST',
          headers: { cookie: ckSale, 'content-type': 'application/json' },
          body: JSON.stringify({ muc: m.id }),
        }),
        env,
      );
    }
    const de3 = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/ngay/3/on-tap', {
          method: 'POST',
          headers: { cookie: ckSale },
        }),
        env,
      )
    ).json()) as { id: string; cau: { thuTu: number; cauHoi: string; dapAn: string[] }[] };
    await app.fetch(
      new Request(`https://daotao.posmegatech.com/api/on-tap/${de3.id}/nop`, {
        method: 'POST',
        headers: { cookie: ckSale, 'content-type': 'application/json' },
        body: JSON.stringify({
          traLoi: de3.cau.map((c) => ({
            thuTu: c.thuTu,
            chon: c.dapAn.indexOf(bangDapAn.get(c.cauHoi) ?? ''),
          })),
        }),
      }),
      env,
    );
    const r4 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/ngay/4', { headers: { cookie: ckSale } }),
      env,
    );
    expect(r4.status).toBe(200);
    expect(await r4.text()).not.toContain('9V4G');
  });

  it('V1b: sheet không có tab KỊCH BẢN VÔ GẠO (hoặc tab trống) thì Ngày 2 vẫn hiện đủ và hoàn thành như cũ', async () => {
    const env = layEnv();
    const sheetKhongCo = taoSheetGia();
    const bangDapAn = taoBangDapAn(sheetKhongCo);
    giaLapWebTong();

    const ckSale = await napSheetVaDangNhap(
      env,
      sheetKhongCo,
      'Nguyễn Văn An',
      'TNV001',
      'Nhân viên Sale',
    );
    await hoanThanh4Ngay(env, ckSale, bangDapAn);

    const r2 = await app.fetch(
      new Request('https://daotao.posmegatech.com/api/ngay/2', { headers: { cookie: ckSale } }),
      env,
    );
    expect(r2.status).toBe(200);
    const t2 = await r2.text();
    expect(t2).toContain('KỊCH BẢN THỬ SALE');
    expect(t2).not.toContain('Kịch bản Vô gạo (lúa)');

    const jToi = (await (
      await app.fetch(
        new Request('https://daotao.posmegatech.com/api/toi', { headers: { cookie: ckSale } }),
        env,
      )
    ).json()) as { ngay: { ngay: number; xong: boolean }[] };
    expect(jToi.ngay.find((x) => x.ngay === 2)?.xong).toBe(true);
  });
});
