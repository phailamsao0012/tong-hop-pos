import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { GET as getChucVu } from '../app/api/dao-tao/chuc-vu/route';
import { POST as postXacMinh } from '../app/api/dao-tao/xac-minh/route';
import {
  HEADER_DAO_TAO_SIG,
  HEADER_DAO_TAO_TS,
  kyYeuCau,
  xoaNhoChuKy,
} from '../lib/dao-tao/ky';
import { xoaNhoChongDo } from '../lib/dao-tao/xac-minh';
import { emptyDb } from './support/d1-sqlite';

const KIEM_THU_DIR = join(
  import.meta.dirname,
  '..',
  'docs/plans/2026-12-17-dao-tao/kiem-thu',
);

const KY_VECTOR_MAC_DINH = {
  khoa: 'khoa-thu-chi-dung-de-kiem-thu-0000000000',
  vector: [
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
  ],
};

const HR_GIA_SQL_MAC_DINH = `
DELETE FROM hr_assignments WHERE id LIKE 'tg_%';
DELETE FROM hr_employees WHERE id LIKE 'tg_%';
DELETE FROM hr_departments WHERE id LIKE 'tg_%';
DELETE FROM hr_titles WHERE id LIKE 'tg_%';
DELETE FROM hr_levels WHERE id LIKE 'tg_%';

INSERT INTO hr_departments (id,name,parent_id,kind,office_id,director_employee_id,active) VALUES
 ('tg_kd','Khối Kinh doanh',NULL,'block',NULL,NULL,1),
 ('tg_sale','Phòng Sale','tg_kd','department',NULL,NULL,1),
 ('tg_sale_t1','Team Bắc 1','tg_sale','team',NULL,NULL,1),
 ('tg_cskh','Phòng CSKH','tg_kd','department',NULL,NULL,1),
 ('tg_cskh_hn','Team Hà Nội','tg_cskh','team',NULL,NULL,1),
 ('tg_kt','Phòng Kế toán',NULL,'department',NULL,NULL,1),
 ('tg_mkt','Phòng Marketing',NULL,'department',NULL,NULL,1);

INSERT INTO hr_titles (id,name) VALUES
 ('tg_t_sale','Nhân viên Sale'),('tg_t_cskh','Nhân viên CSKH'),('tg_t_kt','Kế toán viên'),
 ('tg_t_nv','Nhân viên'),('tg_t_mkt','Nhân viên MKT'),('tg_t_cu','Chức danh không ai dùng');

INSERT INTO hr_levels (id,name,rank,is_manager) VALUES
 ('tg_lv_nv','Nhân viên',1,0),('tg_lv_ld','Leader',3,1),('tg_lv_mt','Mentor',2,0);

INSERT INTO hr_employees (id,code,full_name,email,phone,office_id,joined_on,status,left_on,main_user_id) VALUES
 ('tg_e01','TNV001','Nguyễn Văn An',NULL,NULL,NULL,'2026-01-05','chinh_thuc',NULL,NULL),
 ('tg_e02','TNV002','Trần Thị Bình',NULL,NULL,NULL,'2026-11-20','thu_viec',NULL,NULL),
 ('tg_e03','TNV003','Lê Văn Cường',NULL,NULL,NULL,'2025-06-01','da_nghi','2026-01-15',NULL),
 ('tg_e04','TNV004','Phạm Thị Dung',NULL,NULL,NULL,'2025-03-01','chinh_thuc',NULL,NULL),
 ('tg_e05','TNV005','Hoàng Văn Em',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e06','TNV006','Đỗ Thị Giang',NULL,NULL,NULL,'2025-02-01','chinh_thuc','2026-01-01',NULL),
 ('tg_e07','TNV007','Vũ Văn Hải',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e08','TNV008','Bùi Thị Lan',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e09','TNV009','Ngô Văn Minh',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e10','TNV010','Đặng Thị Ngọc',NULL,NULL,NULL,'2025-02-01','chinh_thuc',NULL,NULL),
 ('tg_e11','TNV011','Lý Văn Phúc',NULL,NULL,NULL,'2025-02-01','chinh_thuc','2099-12-31',NULL);

INSERT INTO hr_assignments (id,employee_id,department_id,level_id,title_id,manager_employee_id,is_primary,start_on,end_on) VALUES
 ('tg_a01','tg_e01','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2026-01-05',NULL),
 ('tg_a02','tg_e02','tg_cskh_hn','tg_lv_nv','tg_t_cskh',NULL,1,'2026-11-20',NULL),
 ('tg_a03','tg_e03','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-06-01','2026-01-15'),
 ('tg_a04','tg_e04','tg_kt','tg_lv_nv','tg_t_kt',NULL,1,'2025-03-01',NULL),
 ('tg_a05','tg_e05','tg_sale_t1','tg_lv_ld','tg_t_sale',NULL,1,'2025-02-01',NULL),
 ('tg_a06','tg_e06','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01',NULL),
 ('tg_a07','tg_e07','tg_cskh','tg_lv_nv','tg_t_nv',NULL,1,'2025-02-01',NULL),
 ('tg_a08a','tg_e08','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01','2026-01-01'),
 ('tg_a08b','tg_e08','tg_cskh_hn','tg_lv_mt','tg_t_cskh',NULL,1,'2026-01-02',NULL),
 ('tg_a09','tg_e09','tg_mkt','tg_lv_nv','tg_t_mkt',NULL,1,'2025-02-01',NULL),
 ('tg_a10','tg_e10',NULL,'tg_lv_nv','tg_t_cskh',NULL,1,'2025-02-01',NULL),
 ('tg_a11','tg_e11','tg_sale_t1','tg_lv_nv','tg_t_sale',NULL,1,'2025-02-01',NULL);
`;

type CaXacMinh = {
  ma: string;
  vao: Record<string, unknown>;
  ra?: Record<string, unknown>;
  http?: number;
  lyDo?: string;
};

const CA_XAC_MINH_MAC_DINH: {
  ca: CaXacMinh[];
  chucVuMongDoi: string[];
  chucVuKhongDuocCo: string[];
} = {
  ca: [
    { ma: 'X01', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên Sale' }, ra: { khop: true, maNv: 'TNV001', hoTen: 'Nguyễn Văn An', boPhan: 'sale', trangThai: 'chinh_thuc' } },
    { ma: 'X02', vao: { hoTen: 'Nguyễn Văn An', maNv: '  tnv001 ', chucVu: 'Nhân viên Sale' }, ra: { khop: true, maNv: 'TNV001', boPhan: 'sale' } },
    { ma: 'X03', vao: { hoTen: 'nguyen van an', maNv: 'TNV001', chucVu: 'nhan vien sale' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X04', vao: { hoTen: 'NGUYỄN   VĂN  AN', maNv: 'TNV001', chucVu: 'Nhân Viên SALE' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X05', vao: { hoTen: 'Nguyễn An', maNv: 'TNV001', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'sai_ten' },
    { ma: 'X06', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên CSKH' }, ra: { khop: false }, lyDo: 'sai_chuc_vu' },
    { ma: 'X07', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Nhân viên' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X08', vao: { hoTen: 'Trần Thị Bình', maNv: 'TNV002', chucVu: 'Nhân viên CSKH' }, ra: { khop: true, boPhan: 'cskh', trangThai: 'thu_viec' } },
    { ma: 'X09', vao: { hoTen: 'Lê Văn Cường', maNv: 'TNV003', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'da_nghi' },
    { ma: 'X10', vao: { hoTen: 'Phạm Thị Dung', maNv: 'TNV004', chucVu: 'Kế toán viên' }, ra: { khop: false }, lyDo: 'khong_thuoc_sale_cskh' },
    { ma: 'X11', vao: { hoTen: 'Hoàng Văn Em', maNv: 'TNV005', chucVu: 'Leader' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X12', vao: { hoTen: 'Hoàng Văn Em', maNv: 'TNV005', chucVu: 'Nhân viên Sale' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X13', vao: { hoTen: 'Đỗ Thị Giang', maNv: 'TNV006', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'da_nghi' },
    { ma: 'X14', vao: { hoTen: 'Vũ Văn Hải', maNv: 'TNV007', chucVu: 'Nhân viên' }, ra: { khop: true, boPhan: 'cskh' } },
    { ma: 'X15', vao: { hoTen: 'Bùi Thị Lan', maNv: 'TNV008', chucVu: 'Mentor' }, ra: { khop: true, boPhan: 'cskh' } },
    { ma: 'X16', vao: { hoTen: 'Bùi Thị Lan', maNv: 'TNV008', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'sai_chuc_vu' },
    { ma: 'X17', vao: { hoTen: 'Ngô Văn Minh', maNv: 'TNV009', chucVu: 'Nhân viên MKT' }, ra: { khop: false }, lyDo: 'khong_thuoc_sale_cskh' },
    { ma: 'X18', vao: { hoTen: 'Đặng Thị Ngọc', maNv: 'TNV010', chucVu: 'Nhân viên CSKH' }, ra: { khop: true, boPhan: 'cskh' } },
    { ma: 'X19', vao: { hoTen: 'Lý Văn Phúc', maNv: 'TNV011', chucVu: 'Nhân viên Sale' }, ra: { khop: true, boPhan: 'sale' } },
    { ma: 'X20', vao: { hoTen: 'Người Không Có', maNv: 'TNV999', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'khong_co_ma' },
    { ma: 'X21', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV00', chucVu: 'Nhân viên Sale' }, ra: { khop: false }, lyDo: 'khong_co_ma' },
    { ma: 'X22', vao: { hoTen: '', maNv: 'TNV001', chucVu: 'Nhân viên Sale' }, http: 400 },
    { ma: 'X23', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV001' }, http: 400 },
    { ma: 'X24', vao: { hoTen: 'Nguyễn Văn An', maNv: 'TNV001', chucVu: 'Chức danh không ai dùng' }, ra: { khop: false }, lyDo: 'sai_chuc_vu' },
  ],
  chucVuMongDoi: [
    'Kế toán viên',
    'Leader',
    'Mentor',
    'Nhân viên',
    'Nhân viên CSKH',
    'Nhân viên MKT',
    'Nhân viên Sale',
  ],
  chucVuKhongDuocCo: ['Chức danh không ai dùng'],
};

const KHOA_THU = existsSync(join(KIEM_THU_DIR, 'ky-vector.json'))
  ? (JSON.parse(readFileSync(join(KIEM_THU_DIR, 'ky-vector.json'), 'utf8')) as typeof KY_VECTOR_MAC_DINH)
  : KY_VECTOR_MAC_DINH;

const HR_SQL = existsSync(join(KIEM_THU_DIR, 'hr-gia.sql'))
  ? readFileSync(join(KIEM_THU_DIR, 'hr-gia.sql'), 'utf8')
  : HR_GIA_SQL_MAC_DINH;

const BO_CA = existsSync(join(KIEM_THU_DIR, 'ca-xac-minh.json'))
  ? (JSON.parse(readFileSync(join(KIEM_THU_DIR, 'ca-xac-minh.json'), 'utf8')) as typeof CA_XAC_MINH_MAC_DINH)
  : CA_XAC_MINH_MAC_DINH;

let seqTs = 0;
function taoYeuCau(
  phuongThuc: 'GET' | 'POST',
  duongDan: string,
  vao?: unknown,
  tuChinh: { ts?: string; sig?: string | null; khoa?: string } = {},
): Request {
  const than = phuongThuc === 'GET' || vao === undefined ? '' : JSON.stringify(vao);
  // Tránh trùng chữ ký giữa các ca liên tiếp trong cùng giây Unix.
  const baseSec = Math.floor(Date.now() / 1000);
  const ts = tuChinh.ts ?? String(baseSec - (seqTs++ % 30));
  const headers: Record<string, string> = {
    [HEADER_DAO_TAO_TS]: ts,
  };
  if (phuongThuc === 'POST') headers['content-type'] = 'application/json';
  if (tuChinh.sig !== null) {
    headers[HEADER_DAO_TAO_SIG] =
      tuChinh.sig ?? kyYeuCau(tuChinh.khoa ?? KHOA_THU.khoa, ts, phuongThuc, duongDan, than);
  }
  return new Request(`https://posmegatech.com${duongDan}`, {
    method: phuongThuc,
    headers,
    ...(phuongThuc === 'GET' ? {} : { body: than }),
  });
}

void test('A2: hàm ký khớp 100% bộ vector chữ ký HMAC', () => {
  for (const v of KHOA_THU.vector) {
    assert.equal(
      kyYeuCau(KHOA_THU.khoa, v.ts, v.phuongThuc, v.duongDan, v.than),
      v.chuKy,
    );
  }
});

void test('A10 & A11: kiểm khoá 503, chữ ký sai 401, lệch giờ > 60s và chống gửi lại trong 2 phút', async () => {
  xoaNhoChuKy();
  xoaNhoChongDo();
  const { raw } = emptyDb({});
  raw.exec(HR_SQL);

  delete (env as unknown as Record<string, unknown>).DAO_TAO_KEY;
  const r503 = await postXacMinh(taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao));
  assert.equal(r503.status, 503);

  (env as unknown as Record<string, unknown>).DAO_TAO_KEY = KHOA_THU.khoa;

  const rThieu = await postXacMinh(
    taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao, { sig: null }),
  );
  assert.equal(rThieu.status, 401);

  const rSai = await postXacMinh(
    taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao, { sig: 'ab'.repeat(32) }),
  );
  assert.equal(rSai.status, 401);

  const tsCu = String(Math.floor(Date.now() / 1000) - 61);
  const rLech = await postXacMinh(
    taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao, { ts: tsCu }),
  );
  assert.equal(rLech.status, 401);

  const tsDung = String(Math.floor(Date.now() / 1000));
  const than = JSON.stringify(BO_CA.ca[0].vao);
  const sigDung = kyYeuCau(KHOA_THU.khoa, tsDung, 'POST', '/api/dao-tao/xac-minh', than);
  const l1 = await postXacMinh(
    taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao, { ts: tsDung, sig: sigDung }),
  );
  const l2 = await postXacMinh(
    taoYeuCau('POST', '/api/dao-tao/xac-minh', BO_CA.ca[0].vao, { ts: tsDung, sig: sigDung }),
  );
  assert.equal(l1.status, 200);
  assert.equal(l2.status, 401);
});

void test('A3 & A4 & A9 & A12: qua toàn bộ 24 ca đối chiếu, chức vụ A-Z, chống dò 429 và không lộ họ tên ra log', async () => {
  xoaNhoChuKy();
  xoaNhoChongDo();
  const { raw } = emptyDb({ DAO_TAO_KEY: KHOA_THU.khoa });
  raw.exec(HR_SQL);

  const logs: string[] = [];
  const oldInfo = console.info;
  console.info = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };

  try {
    for (const c of BO_CA.ca) {
      // Tạo thân riêng kèm khoảng trắng vô hại hoặc ts/vao khác nhau để chữ ký không đụng replay khi cùng vao.
      const than = JSON.stringify(c.vao) + ' '.repeat(seqTs++ % 5);
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = kyYeuCau(KHOA_THU.khoa, ts, 'POST', '/api/dao-tao/xac-minh', than);
      const req = new Request('https://posmegatech.com/api/dao-tao/xac-minh', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [HEADER_DAO_TAO_TS]: ts,
          [HEADER_DAO_TAO_SIG]: sig,
        },
        body: than,
      });
      const res = await postXacMinh(req);
      const text = await res.text();
      if (c.http) {
        assert.equal(res.status, c.http, `Ca ${c.ma} mong HTTP ${c.http}, nhận ${res.status}`);
        continue;
      }
      assert.equal(res.status, 200, `Ca ${c.ma} HTTP ${res.status}: ${text}`);
      if (c.ra?.khop === false) {
        assert.equal(text, '{"khop":false}', `Ca ${c.ma} (${c.lyDo}) thân không khớp từng byte: ${text}`);
      } else if (c.ra) {
        const j = JSON.parse(text) as Record<string, unknown>;
        for (const [k, v] of Object.entries(c.ra)) {
          assert.equal(j[k], v, `Ca ${c.ma} trường ${k}: mong ${String(v)}, nhận ${String(j[k])}`);
        }
      }
    }

    // A4: danh sách chức vụ
    const rCv = await getChucVu(taoYeuCau('GET', '/api/dao-tao/chuc-vu'));
    assert.equal(rCv.status, 200);
    const dsCv = ((await rCv.json()) as { chucVu: string[] }).chucVu;
    assert.deepEqual(dsCv, BO_CA.chucVuMongDoi);
    for (const cam of BO_CA.chucVuKhongDuocCo) {
      assert.ok(!dsCv.includes(cam), `Không được chứa chức vụ: ${cam}`);
    }

    // A12: sai 5 lần trả 200 {"khop":false}, lần thứ 6 trả 429
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await postXacMinh(
        taoYeuCau('POST', '/api/dao-tao/xac-minh', {
          hoTen: `Sai Tên ${i}`,
          maNv: 'TNV011',
          chucVu: 'Nhân viên Sale',
        }),
      );
      statuses.push(r.status);
    }
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);

    // Nhật ký có ghi lyDo nhưng tuyệt đối không ghi họ tên người gõ
    assert.ok(logs.some((l) => l.includes('[dao-tao] xac-minh ma=TNV001 khop=0 lyDo=sai_ten')));
    assert.ok(logs.every((l) => !l.includes('Nguyễn Văn An') && !l.includes('Sai Tên')));
  } finally {
    console.info = oldInfo;
  }
});
