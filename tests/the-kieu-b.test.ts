// Thẻ báo cáo kiểu B (anh Vũ 23/12/2026: "k thấy được cái nào nên chú ý, cái nào tốt, xấu cái nào cần cải thiện"; anh chọn "khối có tab"):
// mức tốt / theo dõi / xấu, thanh KPI tháng, bảng theo cột, tên ngắn của POS, dòng cảnh báo tách sẵn tên và số, thẻ quá cỡ thì tự bỏ bớt bảng.
// Số ảo, tên ảo; không gọi mạng ngoài. tests/fixtures/the-kieu-b.json là bộ thẻ mẫu app iPhone dùng để vẽ (cùng tệp với plan bản 23, mục G).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateCardPayload, type ZbsCardPayload } from '../chat/lib/kho';
import { docBaoCao } from '../chat/lib/the-bao-cao';
import { MAX_BAO_CAO, MAX_COT, SDT, theCua, vuaCo, type BaoCao, type BaoCaoMuc } from '../lib/chat/the-bao-cao';
import { posShortName } from '../lib/shared/pos-short';
import { POS } from '../lib/shared/report-model';
import { BOSS_PAGES, warningList, warnings, type BossData, type BossPage, type MktPersonRow, type PersonRow } from '../lib/zalo/boss-report';
import { theBaoCao } from '../lib/zalo/the-bao-cao';

const P = POS.map((p) => p.name);
const POS_LA = 'POS ảo chưa có mã';
const ma = (i: number) => `aaaaaaaa-0000-4000-8000-abcdef${String(i).padStart(6, '0')}`;

/** Lượt 17h ngày 27/10/2026 (tháng 31 ngày). Mỗi dòng được chọn để rơi vào đúng một luật mức. */
function soMau(): BossData {
  return {
    day: '2026-10-27', until: '17h', title: '17h thứ Ba 27/10', range: 'số từ 0h tới 17h',
    company: { net: 900e6, orders: 300, yesterday: 800e6 },
    sale: {
      kpi: { goal: 3.1e9, monthNet: 2.48e9, todayNet: 410e6 }, prevNet: 450e6, base: 315, closed: 112, prevBase: 300, prevClosed: 150, packed: 1000, returned: 75, cancelled: 40,
      byPos: [
        { name: P[0], net: 200e6, prevNet: 150e6, orders: 60, base: 100, closed: 30, prevBase: 100, prevClosed: 50 }, // tăng nhưng chốt 30%: xấu
        { name: P[1], net: 120e6, prevNet: 160e6, orders: 50, base: 100, closed: 50, prevBase: 100, prevClosed: 50 }, // giảm: theo dõi
        { name: P[2], net: 80e6, prevNet: 0, orders: 2, base: 10, closed: 2, prevBase: 0, prevClosed: 0 }, // chưa có kỳ trước, chưa đủ 20 số: không mức
        { name: POS_LA, net: 10e6, prevNet: 5e6, orders: 5, base: 5, closed: 5, prevBase: 5, prevClosed: 5 }, // tăng: tốt; POS lạ không có tên ngắn
      ],
      teams: [
        { name: 'Team ảo Bắc', net: 250e6, orders: 70, base: 150, closed: 45, monthNet: 1.5e9, goal: 2e9 },
        { name: 'Ngoài team', net: 10e6, orders: 3, base: 15, closed: 3, monthNet: 50e6, goal: null },
        { name: 'Team ảo Nam', net: 150e6, orders: 42, base: 150, closed: 64, monthNet: 0.98e9, goal: 1.1e9 },
      ],
      people: [
        { id: ma(1), name: 'Người ảo Một SALE', team: 'Team ảo Bắc', net: 90e6, orders: 12, base: 30, closed: 6 },
        { id: ma(2), name: 'Người ảo Hai SALE', team: 'Team ảo Nam', net: 120e6, orders: 20, base: 40, closed: 20 },
        { id: ma(3), name: 'Người ảo Ba SALE', team: '', net: 30e6, orders: 3, base: 10, closed: 1 },
      ],
    },
    cskh: {
      kpi: { goal: 2e9, monthNet: 1.9e9, todayNet: 260e6 }, prevNet: 200e6, orders: 100, prevOrders: 110, base: 0, closed: 0, prevBase: 0, prevClosed: 0,
      byPos: [{ name: P[0], net: 160e6, prevNet: 120e6, orders: 64 }, { name: P[5], net: 100e6, prevNet: 130e6, orders: 36 }],
      teams: [{ name: 'Team ảo CSKH 1', net: 260e6, orders: 100, base: 0, closed: 0, monthNet: 1.9e9, goal: 2e9 }],
      people: [
        { id: ma(11), name: 'Người ảo Bốn CSKH', team: 'Team ảo CSKH 1', net: 150e6, orders: 60, base: 0, closed: 0 },
        { id: ma(12), name: 'Người ảo Năm CSKH', team: 'Team ảo CSKH 1', net: 110e6, orders: 40, base: 0, closed: 0 },
      ],
    },
    mkt: {
      kpi: { goal: null, monthNet: 0, todayNet: 230e6 }, prevNewNet: 250e6, leads: 500, prevLeads: 450, monthLeads: 0, leadsGoal: null, cost: 60e6,
      leadsByPos: [{ code: 'GENTA', n: 300 }, { code: 'MYCOS', n: 200 }],
      teams: [
        { name: 'Team ảo MKT 1', cost: 30e6, newNet: 150e6, prevNewNet: 120e6, leads: 300, prevLeads: 280, closed: 150, leadsGoal: null, monthLeads: 0 },
        { name: 'Team ảo MKT 2', cost: 25e6, newNet: 80e6, prevNewNet: 130e6, leads: 170, prevLeads: 170, closed: 51, leadsGoal: null, monthLeads: 0 },
        { name: 'Team ảo MKT 3', cost: 5e6, newNet: 0, prevNewNet: 0, leads: 30, prevLeads: 0, closed: 15, leadsGoal: null, monthLeads: 0 }, // có chi phí, chưa ra DT New: xấu
      ],
      people: [
        { id: ma(21), name: 'Người ảo Sáu MKT', team: 'Team ảo MKT 1', cost: 20e6, newNet: 100e6, leads: 200, closed: 100 },
        { id: ma(22), name: 'Người ảo Bảy MKT', team: 'Team ảo MKT 2', cost: 25e6, newNet: 80e6, leads: 170, closed: 51 },
      ],
      bySp: [
        { kh: 'sp-a', ten: 'Sản phẩm mẫu A', leads: 300, closed: 150, cost: 30e6 },
        { kh: 'sp-b', ten: 'Sản phẩm mẫu B', leads: 200, closed: 50, cost: 0, prior: true },
      ],
    } as BossData['mkt'],
    pos: [
      { name: P[0], net: 400e6, orders: 130, yesterday: 300e6 }, // tăng: tốt
      { name: P[1], net: 150e6, orders: 60, yesterday: 250e6 }, // giảm 40%, kỳ trước từ 5 triệu: xấu
      { name: P[2], net: 3e6, orders: 2, yesterday: 4.9e6 }, // giảm 39% nhưng kỳ trước dưới 5 triệu: theo dõi
      { name: P[3], net: 250e6, orders: 80, yesterday: 260e6 }, // giảm nhẹ: theo dõi
      { name: POS_LA, net: 97e6, orders: 28, yesterday: 0 }, // chưa có kỳ trước: không mức
    ],
    ship: {
      packed: 400, closed: 380, vtp: 250, spx: 120, others: [{ name: 'GHN', orders: 30 }], net: 980e6,
      nets: [{ name: 'Viettel Post', net: 600e6 }, { name: 'Shopee Express', net: 290e6 }],
      month: [{ name: 'Viettel Post', orders: 7600, delivered: 6100, returned: 380, cancelled: 410 }, { name: 'GHN', orders: 900, delivered: 700, returned: 40, cancelled: 40 }],
      byPos: {
        rows: [{ name: P[0], sale: 900, cskh: 700, other: 12, total: 1612, net: 2.1e9 }, { name: P[4], sale: 400, cskh: 300, other: 0, total: 700, net: 0.9e9 }],
        total: { name: 'Tổng', sale: 1300, cskh: 1000, other: 12, total: 2312, net: 3e9 }, other: [{ label: 'Kho', orders: 12, people: [] }],
      },
    },
    overdueTasks: 3,
  };
}

const TRANG: BossPage[] = BOSS_PAGES.map((p) => p.page);
const mucCua = (b: BaoCao, id: string): BaoCaoMuc => { const m = b.muc.find((x) => x.id === id); assert.ok(m, `thiếu mục ${id}`); return m; };
const bang = (b: BaoCao, id: string) => { const m = mucCua(b, id); assert.ok(m.kieu === 'dong', `${id} không phải bảng`); return m; };
const canhBao = (b: BaoCao) => { const m = mucCua(b, 'chu-y'); assert.ok(m.kieu === 'chu-y'); return m.dong; };
const oSo = (b: BaoCao, nhan: string) => { const m = b.muc[0]; assert.ok(m.kieu === 'o'); const o = m.o.find((x) => x.nhan === nhan); assert.ok(o, `thiếu ô ${nhan}`); return o; };
const boDen = <T extends { den?: string }>({ den: _den, ...x }: T) => x;
const sach = (b: BaoCao) => JSON.parse(JSON.stringify(b)) as BaoCao;
const co = (b: BaoCao) => Buffer.byteLength(JSON.stringify(b));
/** Thẻ đi đúng đường thật tới app: theCua (web) rồi máy chủ chat kiểm. */
const qua = (b: BaoCao) => (validateCardPayload('zbs', JSON.parse(JSON.stringify(theCua(b)))).payload as ZbsCardPayload).baoCao as BaoCao;

void test('ô số: mức theo luật đang có, lý do của mức xấu, thanh KPI tháng tính cả ngày của số; trường cũ giữ nguyên', () => {
  const d = soMau(), tong = theBaoCao(d, 'tong'), sale = theBaoCao(d, 'sale');
  // Tăng so cùng giờ hôm qua = tốt, giảm = theo dõi. Thanh KPI: 2,48 tỷ / 3,1 tỷ = 80%; phải đạt tới hết ngày 27 của tháng 31 ngày = 87,1% nên đang chậm.
  assert.deepEqual(boDen(oSo(tong, 'Doanh thu công ty')), { nhan: 'Doanh thu công ty', so: '900 tr', phan: 'cong-ty', lech: '+100 tr', sac: 'tot', phu: '300 đơn chốt', tt: 'tot' });
  assert.deepEqual(boDen(oSo(tong, 'Sale')), { nhan: 'Sale', so: '410 tr', phan: 'bo-phan', lech: '−40 tr', sac: 'xau', phu: 'KPI tháng 80% · 2,48 tỷ/3,1 tỷ', kpi: { dat: 80, can: 87.1, cham: true, t: '2,48 tỷ/3,1 tỷ' }, tt: 'theo-doi' });
  assert.deepEqual(oSo(tong, 'CSKH').kpi, { dat: 95, can: 87.1, t: '1,9 tỷ/2 tỷ' }, 'đạt 95% trên mức phải đạt 87,1%: không chậm');
  assert.equal(oSo(tong, 'CSKH').tt, 'tot');
  assert.deepEqual([oSo(tong, 'MKT (DT New)').kpi, oSo(tong, 'MKT (DT New)').tt], [undefined, 'theo-doi'], 'chưa đặt KPI tháng thì không có thanh');
  assert.deepEqual(oSo(sale, 'Doanh thu Sale').kpi, oSo(tong, 'Sale').kpi, 'thẻ Sale và thẻ Tổng quan cùng một thanh KPI');
  // Chạm ngưỡng đỏ = xấu, kèm lý do ngắn. Không chạm thì không có lý do.
  assert.deepEqual(boDen(oSo(sale, 'Tỉ lệ chốt')), { nhan: 'Tỉ lệ chốt', so: '35,6%', phan: 'chot', lech: '−14,4%', sac: 'xau', phu: '112/315 số đã chốt', do: true, ly: 'dưới 40%', tt: 'xau' });
  assert.deepEqual(boDen(oSo(sale, 'Hoàn (tháng)')), { nhan: 'Hoàn (tháng)', so: '75', phan: 'di-hoan-huy', phu: '7,5% đơn đi của Sale', do: true, ly: 'từ 7% là đỏ', tt: 'xau' });
  assert.deepEqual(boDen(oSo(sale, 'Hủy (tháng)')), { nhan: 'Hủy (tháng)', so: '40', phan: 'di-hoan-huy', phu: '4,0% đơn đi của Sale' });
  assert.deepEqual(boDen(oSo(sale, 'Đơn đi (tháng)')), { nhan: 'Đơn đi (tháng)', so: '1.000', phan: 'di-hoan-huy', phu: 'từ ngày 1 tới giờ này' });
  d.sale.cancelled = 50;
  assert.deepEqual([oSo(theBaoCao(d, 'sale'), 'Hủy (tháng)').ly, oSo(theBaoCao(d, 'vandon'), 'Hủy (tháng)').tt], ['từ 5% là đỏ', 'xau']);
  // Vượt KPI: thanh ghi đúng số đã đạt, không chậm. Báo cáo trọn ngày 26/10: phải đạt tính tới hết ngày 26.
  const vuot = soMau(); vuot.sale.kpi = { goal: 1e9, monthNet: 1.25e9, todayNet: 10e6 };
  assert.deepEqual(oSo(theBaoCao(vuot, 'sale'), 'Doanh thu Sale').kpi, { dat: 125, can: 87.1, t: '1,25 tỷ/1 tỷ' });
  const sang: BossData = { ...soMau(), day: '2026-10-26', until: null, title: 'Tổng kết thứ Hai 26/10', range: 'số trọn ngày 26/10' };
  assert.deepEqual(oSo(theBaoCao(sang, 'sale'), 'Doanh thu Sale').kpi, { dat: 80, can: 83.9, cham: true, t: '2,48 tỷ/3,1 tỷ' });
});

const COT: Record<BossPage, Record<string, string[]>> = {
  tong: { pos: ['POS', 'Doanh thu', 'So hôm qua', 'Đơn', 'TB đơn'] },
  sale: { pos: ['POS', 'Doanh thu', 'So hôm qua', 'Đơn', 'Số chia', 'Chốt'], team: ['Team', 'Doanh thu', 'Đơn', 'Số chia', 'Chốt', 'KPI'], nguoi: ['Nhân viên', 'Doanh thu', 'Đơn', 'Số chia', 'Chốt'] },
  cskh: { pos: ['POS', 'Doanh thu', 'So hôm qua', 'Đơn', 'TB đơn'], team: ['Team', 'Doanh thu', 'Đơn', 'TB đơn', 'KPI'], nguoi: ['Nhân viên', 'Doanh thu', 'Đơn', 'TB đơn'] },
  mkt: { team: ['Team', 'DT New', 'So hôm qua', 'Chi', 'Số new', 'Chốt'], 'san-pham': ['Sản phẩm', 'Đơn chốt', 'Số new', 'Chi', 'Chốt'], nguoi: ['Marketer', 'DT New', 'Số new', 'Chi', 'Chốt'] },
  // Vận đơn: cột giữ chữ "chuyển đi" (Đơn chuyển đi, Doanh số chuyển đi), không ghi "Đơn đi" là số khác của Sale.
  vandon: { 'du-an': ['Dự án', 'Chuyển đi', 'Sale', 'CSKH', 'Khác', 'DS chuyển đi'], hang: ['Hãng', 'Chuyển đi', 'Tỉ trọng', 'DS chuyển đi'], 'hang-thang': ['Hãng', 'Chuyển đi', 'Đã nhận', 'Hoàn', 'Hủy'] },
};
const TAB: Record<string, string> = { pos: 'POS', team: 'Team', nguoi: 'Nhân viên', 'san-pham': 'Sản phẩm', 'du-an': 'Dự án', hang: 'Hãng', 'hang-thang': 'Hãng tháng' };

void test('bảng theo cột: bảng nào của 5 thẻ cũng có tiêu đề cột, nhãn tab và đủ ô ở mọi dòng; qua máy chủ chat không mất gì', () => {
  const d = soMau();
  for (const page of TRANG) {
    const b = theBaoCao(d, page), bangs = b.muc.filter((m) => m.kieu === 'dong');
    assert.deepEqual(Object.fromEntries(bangs.map((m) => [m.id, m.cot])), COT[page], `${page}: tên cột`);
    for (const m of bangs) {
      assert.equal(m.tab, page === 'mkt' && m.id === 'nguoi' ? 'Marketer' : TAB[m.id], `${page}/${m.id}: nhãn tab`);
      assert.ok(m.cot && m.cot.length >= 2 && m.cot.length <= MAX_COT && m.cot.every((t) => t.length > 0 && t.length <= 24), `${page}/${m.id}: tiêu đề cột`);
      assert.ok(m.tab && m.tab.length <= 16, `${page}/${m.id}: nhãn tab vừa thanh tab`);
      for (const r of m.dong) {
        assert.equal(r.c?.length, m.cot.length - 1, `${page}/${m.id}/${r.ten}: đủ ô`);
        for (const c of r.c!) assert.ok(c.t.length > 0 && c.t.length <= 24 && !SDT.test(c.t), `${page}/${m.id}/${r.ten}: ô "${c.t}"`);
        // Số chính của khuôn cũ vẫn đúng bằng ô đầu của bảng (bỏ chữ "đơn"): app cũ và app mới đọc cùng một số.
        assert.equal(r.c![0].t, r.so!.replace(/ đơn$/, ''), `${page}/${m.id}/${r.ten}`);
      }
    }
    assert.deepEqual(qua(b), sach(theCua(b).baoCao as BaoCao), `${page}: máy chủ chat giữ nguyên`);
    assert.ok(co(qua(b)) < 8 * 1024, `${page}: thẻ ít dòng phải nhẹ`);
  }
  // Báo cáo trọn ngày: cột so sánh ghi đúng ngày đem so.
  const sang: BossData = { ...d, day: '2026-10-26', until: null, title: 'Tổng kết thứ Hai 26/10', range: 'số trọn ngày 26/10' };
  assert.equal(bang(theBaoCao(sang, 'tong'), 'pos').cot![2], 'So 25/10');
  assert.equal(bang(theBaoCao(sang, 'mkt'), 'team').cot![2], 'So 25/10');
});

void test('dòng của bảng: mức theo luật đang có, ô so kỳ trước tô theo mức, ô chốt xấu tô nền, tên ngắn POS, team đi kèm tên', () => {
  const d = soMau(), the = Object.fromEntries(TRANG.map((p) => [p, theBaoCao(d, p)])) as Record<BossPage, BaoCao>;
  const dong = (page: BossPage, id: string) => bang(the[page], id).dong.map(boDen);
  assert.deepEqual(dong('tong', 'pos'), [
    { ten: 'MGT - GENTADOX', so: '400 tr', lech: '+100 tr', sac: 'tot', phu: '130 đơn · TB 3.077k/đơn', tt: 'tot', ngan: 'Gentadox', c: [{ t: '400 tr' }, { t: '+100 tr', sac: 'tot' }, { t: '130' }, { t: '3.077k' }] },
    { ten: 'MGT - APEX', so: '150 tr', lech: '−100 tr', sac: 'xau', phu: '60 đơn · TB 2.500k/đơn', tt: 'xau', ngan: 'Apex', c: [{ t: '150 tr' }, { t: '−100 tr', sac: 'xau' }, { t: '60' }, { t: '2.500k' }] },
    { ten: 'MGT - THUỶ SẢN', so: '3 tr', lech: '−2 tr', sac: 'xau', phu: '2 đơn · TB 1.500k/đơn', tt: 'theo-doi', ngan: 'Thuỷ sản', c: [{ t: '3 tr' }, { t: '−2 tr', sac: 'theo-doi' }, { t: '2' }, { t: '1.500k' }] },
    { ten: 'MGT - DOXY TYLO', so: '250 tr', lech: '−10 tr', sac: 'xau', phu: '80 đơn · TB 3.125k/đơn', tt: 'theo-doi', ngan: 'Doxy Tylo', c: [{ t: '250 tr' }, { t: '−10 tr', sac: 'theo-doi' }, { t: '80' }, { t: '3.125k' }] },
    { ten: POS_LA, so: '97 tr', phu: '28 đơn · TB 3.464k/đơn', c: [{ t: '97 tr' }, { t: '–' }, { t: '28' }, { t: '3.464k' }] },
  ]);
  assert.deepEqual(dong('sale', 'pos'), [
    { ten: 'MGT - GENTADOX', so: '200 tr', lech: '+50 tr', sac: 'tot', phu: '60 đơn · 100 số chia', chip: { t: 'Chốt 30,0%', xau: true }, tt: 'xau', ngan: 'Gentadox', c: [{ t: '200 tr' }, { t: '+50 tr', sac: 'tot' }, { t: '60' }, { t: '100' }, { t: '30,0%', nen: true }] },
    { ten: 'MGT - APEX', so: '120 tr', lech: '−40 tr', sac: 'xau', phu: '50 đơn · 100 số chia', chip: { t: 'Chốt 50,0%' }, tt: 'theo-doi', ngan: 'Apex', c: [{ t: '120 tr' }, { t: '−40 tr', sac: 'theo-doi' }, { t: '50' }, { t: '100' }, { t: '50,0%' }] },
    { ten: 'MGT - THUỶ SẢN', so: '80 tr', phu: '2 đơn · 10 số chia', chip: { t: 'Chốt 20,0%' }, ngan: 'Thuỷ sản', c: [{ t: '80 tr' }, { t: '–' }, { t: '2' }, { t: '10' }, { t: '20,0%' }] },
    { ten: POS_LA, so: '10 tr', lech: '+5 tr', sac: 'tot', phu: '5 đơn · 5 số chia', chip: { t: 'Chốt 100,0%' }, tt: 'tot', c: [{ t: '10 tr' }, { t: '+5 tr', sac: 'tot' }, { t: '5' }, { t: '5' }, { t: '100,0%' }] },
  ]);
  // Team: "Ngoài team" đứng cuối; chỉ có mức xấu (chốt dưới 40% từ 20 số), team chưa đặt KPI thì ô KPI là gạch.
  assert.deepEqual(dong('sale', 'team'), [
    { ten: 'Team ảo Bắc', so: '250 tr', phu: '70 đơn · 150 số chia · KPI tháng 75%', chip: { t: 'Chốt 30,0%', xau: true }, tt: 'xau', c: [{ t: '250 tr' }, { t: '70' }, { t: '150' }, { t: '30,0%', nen: true }, { t: '75%' }] },
    { ten: 'Team ảo Nam', so: '150 tr', phu: '42 đơn · 150 số chia · KPI tháng 89%', chip: { t: 'Chốt 42,7%' }, c: [{ t: '150 tr' }, { t: '42' }, { t: '150' }, { t: '42,7%' }, { t: '89%' }] },
    { ten: 'Ngoài team', so: '10 tr', phu: '3 đơn · 15 số chia', chip: { t: 'Chốt 20,0%' }, c: [{ t: '10 tr' }, { t: '3' }, { t: '15' }, { t: '20,0%' }, { t: '–' }] },
  ]);
  // Nhân viên: xếp theo doanh thu, team nằm ở nhom (người chưa vào team thì không có).
  assert.deepEqual(dong('sale', 'nguoi'), [
    { ten: 'Người ảo Hai SALE', so: '120 tr', phu: 'Team ảo Nam · 20 đơn · 40 số chia', chip: { t: 'Chốt 50,0%' }, nhom: 'Team ảo Nam', c: [{ t: '120 tr' }, { t: '20' }, { t: '40' }, { t: '50,0%' }] },
    { ten: 'Người ảo Một SALE', so: '90 tr', phu: 'Team ảo Bắc · 12 đơn · 30 số chia', chip: { t: 'Chốt 20,0%', xau: true }, nhom: 'Team ảo Bắc', tt: 'xau', c: [{ t: '90 tr' }, { t: '12' }, { t: '30' }, { t: '20,0%', nen: true }] },
    { ten: 'Người ảo Ba SALE', so: '30 tr', phu: '3 đơn · 10 số chia', chip: { t: 'Chốt 10,0%' }, c: [{ t: '30 tr' }, { t: '3' }, { t: '10' }, { t: '10,0%' }] },
  ]);
  assert.deepEqual(dong('cskh', 'pos'), [
    { ten: 'MGT - GENTADOX', so: '160 tr', lech: '+40 tr', sac: 'tot', phu: '64 đơn · TB 2.500k/đơn', tt: 'tot', ngan: 'Gentadox', c: [{ t: '160 tr' }, { t: '+40 tr', sac: 'tot' }, { t: '64' }, { t: '2.500k' }] },
    { ten: 'MGT - MYCOS SUIS', so: '100 tr', lech: '−30 tr', sac: 'xau', phu: '36 đơn · TB 2.778k/đơn', tt: 'theo-doi', ngan: 'Mycos Suis', c: [{ t: '100 tr' }, { t: '−30 tr', sac: 'theo-doi' }, { t: '36' }, { t: '2.778k' }] },
  ]);
  assert.deepEqual(dong('cskh', 'team'), [{ ten: 'Team ảo CSKH 1', so: '260 tr', phu: '100 đơn · TB 2.600k/đơn · KPI tháng 95%', c: [{ t: '260 tr' }, { t: '100' }, { t: '2.600k' }, { t: '95%' }] }]);
  assert.deepEqual(dong('cskh', 'nguoi')[0], { ten: 'Người ảo Bốn CSKH', so: '150 tr', phu: 'Team ảo CSKH 1 · 60 đơn · TB 2.500k/đơn', nhom: 'Team ảo CSKH 1', c: [{ t: '150 tr' }, { t: '60' }, { t: '2.500k' }] });
  // Marketing theo team: xấu khi chốt dưới ngưỡng hoặc có chi phí mà chưa ra DT New (cùng luật với dòng "Cần chú ý").
  assert.deepEqual(dong('mkt', 'team'), [
    { ten: 'Team ảo MKT 1', so: '150 tr', lech: '+30 tr', sac: 'tot', phu: 'Chi 30 tr · 300 số new (+20)', chip: { t: 'Chốt 50,0%' }, tt: 'tot', c: [{ t: '150 tr' }, { t: '+30 tr', sac: 'tot' }, { t: '30 tr' }, { t: '300' }, { t: '50,0%' }] },
    { ten: 'Team ảo MKT 2', so: '80 tr', lech: '−50 tr', sac: 'xau', phu: 'Chi 25 tr · 170 số new (0)', chip: { t: 'Chốt 30,0%', xau: true }, tt: 'xau', c: [{ t: '80 tr' }, { t: '−50 tr', sac: 'theo-doi' }, { t: '25 tr' }, { t: '170' }, { t: '30,0%', nen: true }] },
    { ten: 'Team ảo MKT 3', so: '0', phu: 'Chi 5 tr · 30 số new', chip: { t: 'Chốt 50,0%' }, tt: 'xau', c: [{ t: '0' }, { t: '–' }, { t: '5 tr' }, { t: '30' }, { t: '50,0%' }] },
  ]);
  assert.deepEqual(dong('mkt', 'san-pham'), [
    { ten: 'Sản phẩm mẫu A', so: '150 đơn', phu: '300 số new · Chi 30 tr', chip: { t: 'Chốt 50,0%' }, c: [{ t: '150' }, { t: '300' }, { t: '30 tr' }, { t: '50,0%' }] },
    { ten: 'Sản phẩm mẫu B *', so: '50 đơn', phu: '200 số new · Chi –', chip: { t: 'Chốt 25,0%', xau: true }, tt: 'xau', c: [{ t: '50' }, { t: '200' }, { t: '–' }, { t: '25,0%', nen: true }] },
  ]);
  assert.deepEqual(dong('mkt', 'nguoi')[1], { ten: 'Người ảo Bảy MKT', so: '80 tr', phu: 'Team ảo MKT 2 · 170 số new · Chi 25 tr', chip: { t: 'Chốt 30,0%', xau: true }, nhom: 'Team ảo MKT 2', tt: 'xau', c: [{ t: '80 tr' }, { t: '170' }, { t: '25 tr' }, { t: '30,0%', nen: true }] });
  // Vận đơn không xét mức: không dòng nào có tt.
  assert.deepEqual(dong('vandon', 'du-an'), [
    { ten: 'MGT - GENTADOX', so: '1.612 đơn', phu: 'Sale 900 · CSKH 700 · Khác 12 · 2,1 tỷ', ngan: 'Gentadox', c: [{ t: '1.612' }, { t: '900' }, { t: '700' }, { t: '12' }, { t: '2,1 tỷ' }] },
    { ten: 'MGT - MEGAROOT', so: '700 đơn', phu: 'Sale 400 · CSKH 300 · 900 tr', ngan: 'Megaroot', c: [{ t: '700' }, { t: '400' }, { t: '300' }, { t: '0' }, { t: '900 tr' }] },
  ]);
  assert.deepEqual(dong('vandon', 'hang'), [
    { ten: 'Viettel Post', so: '250 đơn', phu: '63% · 600 tr', c: [{ t: '250' }, { t: '63%' }, { t: '600 tr' }] },
    { ten: 'Shopee Express', so: '120 đơn', phu: '30% · 290 tr', c: [{ t: '120' }, { t: '30%' }, { t: '290 tr' }] },
    { ten: 'GHN', so: '30 đơn', phu: '8%', c: [{ t: '30' }, { t: '8%' }, { t: '–' }] },
  ]);
  assert.deepEqual(dong('vandon', 'hang-thang')[0], { ten: 'Viettel Post', so: '7.600 đơn', phu: 'Đã nhận 6.100 · Hoàn 380 · Hủy 410', c: [{ t: '7.600' }, { t: '6.100' }, { t: '380' }, { t: '410' }] });
  for (const m of the.vandon.muc) if (m.kieu === 'dong') assert.ok(m.dong.every((r) => !r.tt));
  // Mọi POS đang có: cột tên hiện đúng tên ngắn đã duyệt, ten vẫn là tên đủ, bấm vào vẫn mở đúng POS. POS lạ: không có tên ngắn, không gắn mã POS.
  const du: BossData = { ...d, pos: POS.map((p) => ({ name: p.name, net: 1e6, orders: 1, yesterday: 0 })) };
  assert.deepEqual(bang(theBaoCao(du, 'tong'), 'pos').dong.map((r) => [r.ten, r.ngan, new URL(r.den!).searchParams.get('pos')]), POS.map((p) => [p.name, posShortName(p.id), p.id]));
  assert.deepEqual(POS.map((p) => posShortName(p.id)), ['Gentadox', 'Apex', 'Thuỷ sản', 'Doxy Tylo', 'Megaroot', 'Mycos Suis', 'Hô hấp 2']);
  const la = bang(the.tong, 'pos').dong.at(-1)!;
  assert.deepEqual([la.ten, 'ngan' in la, new URL(la.den!).searchParams.has('pos')], [POS_LA, false, false]);
});

void test('cột chỉ có khi có số: Đơn cũ của CSKH, Khác và doanh số chuyển đi của Vận đơn', () => {
  const d = soMau();
  assert.deepEqual(bang(theBaoCao(d, 'cskh'), 'nguoi').cot, ['Nhân viên', 'Doanh thu', 'Đơn', 'TB đơn']);
  d.cskh.people[1].old = { orders: 2, net: 6e6 };
  const cu = bang(theBaoCao(d, 'cskh'), 'nguoi');
  assert.deepEqual(cu.cot, ['Nhân viên', 'Doanh thu', 'Đơn', 'TB đơn', 'Đơn cũ']);
  assert.deepEqual(cu.dong.map((r) => [r.ten, r.c!.at(-1)!.t, r.c!.length]), [['Người ảo Bốn CSKH', '–', 4], ['Người ảo Năm CSKH', '+6 tr', 4]]);

  const v = soMau();
  v.ship.byPos = { ...v.ship.byPos!, rows: v.ship.byPos!.rows.map((r) => ({ ...r, other: 0 })), total: { ...v.ship.byPos!.total, other: 0 }, other: [] };
  v.ship.nets = [];
  const b = theBaoCao(v, 'vandon'), duAn = bang(b, 'du-an');
  assert.deepEqual([duAn.cot, duAn.ghiChu, duAn.dong[0].c], [['Dự án', 'Chuyển đi', 'Sale', 'CSKH', 'DS chuyển đi'], undefined, [{ t: '1.612' }, { t: '900' }, { t: '700' }, { t: '2,1 tỷ' }]]);
  assert.deepEqual([bang(b, 'hang').cot, bang(b, 'hang').dong[0].c], [['Hãng', 'Chuyển đi', 'Tỉ trọng'], [{ t: '250' }, { t: '63%' }]]);
  // Số lưu cũ chưa có bảng dự án và bảng tháng: thẻ chỉ còn bảng theo hãng, vẫn hợp lệ.
  delete v.ship.byPos; delete v.ship.month;
  const it = theBaoCao(v, 'vandon');
  assert.deepEqual(it.muc.map((m) => m.id), ['so', 'hang']);
  assert.ok(qua(it));
});

void test('cảnh báo: câu cũ giữ nguyên từng chữ; thẻ kiểu B có thêm tên, team và số tách sẵn, POS dùng tên ngắn', () => {
  const d = soMau();
  const CAU = [
    'Sale MGT - GENTADOX: tỉ lệ chốt 30,0% (dưới 40%)',
    'Sale Người ảo Một SALE (Team ảo Bắc): chốt 20% trên 30 số',
    'Sale: tỉ lệ hoàn 7,5% trên đơn đi (từ 7% là đỏ)',
    'Team ảo MKT 3: chi 5 tr mà chưa ra doanh thu New',
    'MGT - APEX: doanh thu giảm 40% so cùng giờ hôm qua',
    '3 việc quá hạn (Giao việc)',
  ];
  assert.deepEqual(warnings(d), CAU, 'câu trên ảnh và app cũ không đổi');
  // Phần tách sẵn giữ tên POS đủ (kèm pos để thẻ đổi sang tên ngắn); dòng của một người chỉ còn tên người, team sang nhom.
  assert.deepEqual(warningList(d).map(({ ten, so, nhom, pos }) => ({ ten, so, ...(nhom ? { nhom } : {}), ...(pos ? { pos } : {}) })), [
    { ten: 'Sale · MGT - GENTADOX', so: 'chốt 30,0%', pos: 'MGT - GENTADOX' },
    { ten: 'Người ảo Một SALE', so: 'chốt 20% / 30 số', nhom: 'Team ảo Bắc' },
    { ten: 'Sale · tỉ lệ hoàn', so: '7,5%' },
    { ten: 'Team ảo MKT 3', so: 'chi 5 tr, chưa ra DT New' },
    { ten: 'MGT - APEX · doanh thu', so: '▼ 40%', pos: 'MGT - APEX' },
    { ten: 'Giao việc', so: '3 việc quá hạn' },
  ]);
  const tong = canhBao(theBaoCao(d, 'tong'));
  assert.deepEqual(tong.map(boDen), [
    { t: CAU[0], ten: 'Sale · Gentadox', so: 'chốt 30,0%' },
    { t: CAU[1], ten: 'Người ảo Một SALE', nhom: 'Team ảo Bắc', so: 'chốt 20% / 30 số' },
    { t: CAU[2], ten: 'Sale · tỉ lệ hoàn', so: '7,5%' },
    { t: CAU[3], ten: 'Team ảo MKT 3', so: 'chi 5 tr, chưa ra DT New' },
    { t: CAU[4], ten: 'Apex · doanh thu', so: '▼ 40%' },
    { t: CAU[5], ten: 'Giao việc', so: '3 việc quá hạn' },
  ]);
  // Bấm vào vẫn mở đúng chỗ như trước: POS, người, danh sách đơn hoàn, trang Marketing, Giao việc.
  const cho = (den: string) => { const u = new URL(den), q = u.searchParams; return [u.hostname, q.get('pos') ?? q.get('id') ?? q.get('group')].filter(Boolean).join(' '); };
  assert.deepEqual(tong.map((x) => cho(x.den!)), ['sale sieu-vo-gao', `nhan-vien ${ma(1)}`, 'don di-hoan', 'mkt', 'tong-quan mgt-apex', 'viec']);
  assert.deepEqual(canhBao(theBaoCao(d, 'sale')).map(boDen), [{ t: 'Người ảo Một SALE (Team ảo Bắc): chốt 20% trên 30 số', ten: 'Người ảo Một SALE', nhom: 'Team ảo Bắc', so: '20% / 30 số' }]);
  assert.deepEqual(canhBao(theBaoCao(d, 'mkt')).map(boDen), [{ t: 'Người ảo Bảy MKT (Team ảo MKT 2): chốt 30% trên 170 số new', ten: 'Người ảo Bảy MKT', nhom: 'Team ảo MKT 2', so: '30% / 170 số new' }]);
  // Báo cáo trọn ngày: câu cũ ghi ngày đem so, phần tách sẵn không đổi.
  const sang: BossData = { ...d, day: '2026-10-26', until: null, title: 'Tổng kết thứ Hai 26/10', range: 'số trọn ngày 26/10' };
  assert.deepEqual(warningList(sang).filter((w) => w.trang === 'tong').map((w) => [w.t, w.ten, w.so]), [['MGT - APEX: doanh thu giảm 40% so ngày 25/10', 'MGT - APEX · doanh thu', '▼ 40%']]);
});

/** Thẻ đông người, tên dài: 44 người (thẻ cắt còn 30), 7 POS, 6 team. */
function soDong(): BossData {
  const d = soMau(), dai = (i: number, duoi: string) => `Người ảo tên rất dài số ${String(i).padStart(2, '0')} ${duoi}`, team = (i: number) => `Team ảo khu vực miền Bắc số ${1 + (i % 6)}`;
  d.pos = POS.map((p, i) => ({ name: p.name, net: (40 + i * 30) * 1e6, orders: 20 + i, yesterday: (60 + i * 20) * 1e6 }));
  d.sale.byPos = POS.map((p, i) => ({ name: p.name, net: (30 + i * 20) * 1e6, prevNet: (40 + i * 10) * 1e6, orders: 20 + i, base: 60 + i, closed: 20 + i, prevBase: 60, prevClosed: 30 }));
  d.sale.teams = Array.from({ length: 6 }, (_, i) => ({ name: team(i), net: (50 + i) * 1e6, orders: 30 + i, base: 90 + i, closed: 30 + i, monthNet: 1e9, goal: 2e9 }));
  d.sale.people = Array.from({ length: 44 }, (_, i): PersonRow => ({ id: ma(100 + i), name: dai(i, 'SALE'), team: team(i), net: (60 - i) * 1e6, orders: 9, base: 30, closed: i % 3 ? 15 : 6 }));
  d.cskh.byPos = POS.map((p, i) => ({ name: p.name, net: (30 + i * 20) * 1e6, prevNet: (40 + i * 10) * 1e6, orders: 20 + i }));
  d.cskh.teams = d.sale.teams.map((t) => ({ ...t, base: 0, closed: 0 }));
  d.cskh.people = Array.from({ length: 44 }, (_, i): PersonRow => ({ id: ma(200 + i), name: dai(i, 'CSKH'), team: team(i), net: (60 - i) * 1e6, orders: 9, base: 0, closed: 0, old: { orders: 1, net: 2e6 } }));
  d.mkt.teams = Array.from({ length: 6 }, (_, i) => ({ name: team(i), cost: 9e6, newNet: (30 + i) * 1e6, prevNewNet: 25e6, leads: 90 + i, prevLeads: 80, closed: 30, leadsGoal: null, monthLeads: 0, leadsByPos: [{ code: 'GENTA', n: 50 }, { code: 'MYCOS', n: 40 + i }] }));
  d.mkt.people = Array.from({ length: 44 }, (_, i): MktPersonRow => ({ id: ma(300 + i), name: dai(i, 'MKT'), team: team(i), cost: 3e6, newNet: (60 - i) * 1e6, leads: 40 + i, closed: 12 }));
  d.mkt.bySp = Array.from({ length: 30 }, (_, i) => ({ kh: `sp-${i}`, ten: `Sản phẩm mẫu có tên dài số ${i} gói 100g`, leads: 60 + i, closed: 20 + i, cost: 2e6 })) as BossData['mkt']['bySp'];
  return d;
}

void test('thẻ quá cỡ: tự bỏ dần bảng theo cột của mục nhiều dòng nhất, không mất số nào; thẻ đông người vẫn tới app đủ bảng', () => {
  const d = soDong();
  for (const page of TRANG) {
    const b = theBaoCao(d, page), gui = theCua(b).baoCao as BaoCao;
    assert.ok(co(gui) <= MAX_BAO_CAO - 1024, `${page}: ${co(gui)} byte`);
    assert.deepEqual(qua(b), sach(gui), `${page}: máy chủ chat giữ nguyên`);
    // 44 người, tên dài: vẫn còn đủ bảng theo cột, không phải bỏ bớt.
    assert.ok(gui.muc.every((m) => m.kieu !== 'dong' || (m.cot && m.dong.every((r) => r.c?.length === m.cot!.length - 1))), `${page}: còn đủ bảng theo cột`);
  }
  const sale = theBaoCao(d, 'sale'), nho = theBaoCao(soMau(), 'sale');
  assert.equal(vuaCo(nho), nho, 'thẻ vừa cỡ thì trả lại nguyên thẻ');
  assert.equal(vuaCo(sale), sale);
  // Ép cỡ nhỏ dần: mục nhiều dòng nhất mất bảng trước (nguoi 30 dòng, rồi pos 7 dòng, rồi team 6 dòng), các mục khác chưa bị đụng tới.
  const boCot = (m: BaoCaoMuc): BaoCaoMuc => { if (m.kieu !== 'dong') return m; const { cot: _cot, ...con } = m; return { ...con, dong: m.dong.map(({ c: _c, ngan: _ngan, ...r }) => r) }; };
  const mat = (b: BaoCao) => b.muc.filter((m) => m.kieu === 'dong' && !m.cot).map((m) => m.id);
  const b1 = vuaCo(sale, co(sale) - 1);
  assert.deepEqual(mat(b1), ['nguoi']);
  assert.deepEqual(b1, { ...sale, muc: sale.muc.map((m) => (m.id === 'nguoi' ? boCot(m) : m)) }, 'bỏ cot, c, ngan; mọi trường cũ còn nguyên');
  const nguoi = bang(b1, 'nguoi');
  assert.deepEqual([nguoi.tab, nguoi.hien, nguoi.ghiChu, nguoi.dong.length, boDen(nguoi.dong[0])], ['Nhân viên', 5, 'Còn 14 dòng, xem ở trang Sale', 30, { ten: 'Người ảo tên rất dài số 00 SALE', so: '60 tr', phu: 'Team ảo khu vực miền Bắc số 1 · 9 đơn · 30 số chia', chip: { t: 'Chốt 20,0%', xau: true }, nhom: 'Team ảo khu vực miền Bắc số 1', tt: 'xau' }]);
  const b2 = vuaCo(sale, co(b1) - 1);
  assert.deepEqual(mat(b2), ['pos', 'nguoi']);
  assert.ok(bang(b2, 'pos').dong.every((r) => !('ngan' in r) && !('c' in r) && r.ten.startsWith('MGT - ')), 'bảng POS về khuôn cũ thì hiện lại tên đủ');
  assert.deepEqual(mat(vuaCo(sale, co(b2) - 1)), ['pos', 'team', 'nguoi']);
  // Không còn bảng nào để bỏ thì dừng, trả thẻ khuôn cũ (máy chủ chat sẽ từ chối nếu vẫn quá cỡ, web gửi ảnh thay như trước).
  const het = vuaCo(sale, 1);
  assert.deepEqual(het, { ...sale, muc: sale.muc.map(boCot) });
  assert.equal(vuaCo(het, 1), het);
  // Thẻ vượt cỡ thật (10 bảng 30 dòng, ô nào cũng dài): theCua bỏ bớt bảng tới khi máy chủ chat nhận.
  const o24 = { t: 'á'.repeat(24) };
  const to: BaoCao = { v: 1, loai: 'sale', ngay: '2026-10-27', tieuDe: 'Báo cáo Sale 17h thứ Ba 27/10', phu: 'Số từ 0h tới 17h', nut: [{ ten: 'Mở trang Sale', den: 'app://sale?period=today&ngay=2026-10-27' }],
    muc: Array.from({ length: 10 }, (_, i): BaoCaoMuc => ({ id: `m${i}`, kieu: 'dong', ten: `Bảng ${i}`, tab: `Bảng ${i}`, cot: ['Tên', 'A', 'B', 'C', 'D'], dong: Array.from({ length: 30 - i }, (_, j) => ({ ten: `Dòng ảo ${j}`, so: '1 tr', c: [o24, o24, o24, o24] })) })) };
  assert.ok(co(to) > MAX_BAO_CAO);
  assert.throws(() => docBaoCao(sach(to)), /quá dài/);
  const vua = qua(to), conBang = vua.muc.filter((m) => m.kieu === 'dong' && m.cot).map((m) => m.id);
  assert.ok(co(vua) <= MAX_BAO_CAO - 1024);
  assert.ok(conBang.length > 0 && conBang.length < 10, `còn ${conBang.length} bảng theo cột`);
  assert.deepEqual(conBang, vua.muc.slice(10 - conBang.length).map((m) => m.id), 'bảng ít dòng hơn được giữ');
  assert.deepEqual(vua.muc.map((m) => (m.kieu === 'dong' ? m.dong.map((r) => [r.ten, r.so]) : [])), to.muc.map((m) => (m.kieu === 'dong' ? m.dong.map((r) => [r.ten, r.so]) : [])), 'không mất dòng, không mất số');
});

const THE_MAU = JSON.parse(readFileSync(new URL('./fixtures/the-kieu-b.json', import.meta.url), 'utf8')) as Record<string, BaoCao>;

void test('bộ thẻ mẫu của app: đủ 8 thẻ, thẻ nào cũng qua máy chủ chat nguyên vẹn; thẻ khuôn cũ vẫn qua', () => {
  assert.deepEqual(Object.keys(THE_MAU), ['sale', 'tong', 'cu', 'thatTong', 'thatSale', 'thatCskh', 'thatMkt', 'thatVandon']);
  assert.deepEqual(Object.values(THE_MAU).map((b) => b.loai), ['sale', 'tong', 'sale', 'tong', 'sale', 'cskh', 'mkt', 'vandon']);
  for (const [ten, b] of Object.entries(THE_MAU)) {
    assert.deepEqual(docBaoCao(sach(b)), b, `${ten}: máy chủ chat không bỏ, không sửa trường nào`);
    assert.deepEqual(qua(b), b, `${ten}: đi đủ đường web → máy chủ chat`);
    assert.ok(co(b) < MAX_BAO_CAO - 1024, ten);
  }
  // Thẻ "cu" là khuôn trước 23/12: không có trường mới nào, app vẽ kiểu B với dòng kiểu cũ.
  assert.ok(!/"(tt|ly|kpi|nhom|ngan|c|cot|tab)":/.test(JSON.stringify(THE_MAU.cu)));
  // Năm thẻ tên dài dựng từ đúng mã máy chủ: bảng POS có tên ngắn, bảng người có team.
  for (const ten of ['thatTong', 'thatSale', 'thatCskh']) assert.ok(bang(THE_MAU[ten], 'pos').dong.every((r) => r.ngan && r.ngan !== r.ten && r.ngan.length <= 12), ten);
  for (const ten of ['thatSale', 'thatCskh', 'thatMkt']) assert.ok(bang(THE_MAU[ten], 'nguoi').dong.every((r) => r.nhom && r.c), ten);
});

void test('máy chủ chat: phần thêm của kiểu B mà hỏng thì bỏ riêng phần đó, thẻ vẫn đi như khuôn cũ; số điện thoại ở đâu cũng bị chặn', () => {
  type Tho = Record<string, unknown>;
  const goc = theCua(theBaoCao(soMau(), 'sale')).baoCao as BaoCao;
  const sua = (f: (b: BaoCao, muc: (id: string) => Tho & { dong: Tho[]; o: Tho[] }) => void) => {
    const b = sach(goc); f(b, (id) => b.muc.find((m) => m.id === id) as unknown as Tho & { dong: Tho[]; o: Tho[] });
    return docBaoCao(b);
  };
  const khuonCu = (m: BaoCaoMuc): BaoCaoMuc => { if (m.kieu !== 'dong') return m; const { cot: _cot, ...con } = m; return { ...con, dong: m.dong.map(({ c: _c, ngan: _ngan, ...r }) => r) }; };
  const chiMat = (b: BaoCao, id: string) => assert.deepEqual(b, { ...goc, muc: goc.muc.map((m) => (m.id === id ? khuonCu(m) : m)) }, `chỉ mục ${id} về khuôn cũ`);
  assert.deepEqual(docBaoCao(sach(goc)), goc);

  // Bảng theo cột chỉ giữ khi đủ: một dòng thiếu ô, thừa ô, ô rỗng, ô không phải vật, tiêu đề rỗng, 1 hoặc 8 tiêu đề đều bỏ cả bảng của mục đó (cot, c, ngan).
  chiMat(sua((_b, muc) => { (muc('pos').dong[1].c as unknown[]).pop(); }), 'pos');
  chiMat(sua((_b, muc) => { (muc('pos').dong[0].c as unknown[]).push({ t: 'thừa' }); }), 'pos');
  chiMat(sua((_b, muc) => { (muc('nguoi').dong[2].c as Tho[])[1].t = '  '; }), 'nguoi');
  chiMat(sua((_b, muc) => { (muc('team').dong[0].c as unknown[])[0] = 'chữ trần'; }), 'team');
  chiMat(sua((_b, muc) => { delete muc('team').dong[1].c; }), 'team');
  chiMat(sua((_b, muc) => { (muc('pos').cot as string[])[2] = ''; }), 'pos');
  chiMat(sua((_b, muc) => { muc('pos').cot = ['POS']; }), 'pos');
  chiMat(sua((_b, muc) => { muc('pos').cot = Array.from({ length: MAX_COT + 1 }, (_, i) => `Cột ${i}`); for (const r of muc('pos').dong) r.c = Array.from({ length: MAX_COT }, () => ({ t: '1' })); }), 'pos');
  chiMat(sua((_b, muc) => { muc('pos').cot = 'POS, Doanh thu'; }), 'pos');
  // Đủ 7 cột thì nhận.
  const bay = sua((_b, muc) => { muc('pos').cot = Array.from({ length: MAX_COT }, (_, i) => `Cột ${i}`); for (const r of muc('pos').dong) r.c = Array.from({ length: MAX_COT - 1 }, () => ({ t: '1' })); });
  assert.deepEqual([bang(bay, 'pos').cot!.length, bang(bay, 'pos').dong[0].c!.length, bang(bay, 'pos').dong[0].ngan], [7, 6, 'Gentadox']);
  // Dòng không có bảng mà gửi kèm tên ngắn hay ô: bỏ.
  const le = sua((_b, muc) => { delete muc('nguoi').cot; });
  chiMat(le, 'nguoi');

  // Mức, màu ô, thanh KPI sai kiểu: bỏ riêng trường đó.
  const sai = sua((_b, muc) => {
    muc('so').o[0].tt = 'do'; muc('so').o[1].tt = 3; muc('pos').dong[0].tt = 'TOT';
    const c = muc('pos').dong[0].c as Tho[]; c[1].sac = 'do'; c[4].nen = 'co'; c[0].la = 1;
    muc('so').o[0].kpi = { dat: -1, can: 50 }; muc('so').o[1].kpi = 'chữ';
  });
  assert.deepEqual([oSo(sai, 'Doanh thu Sale').tt, oSo(sai, 'Doanh thu Sale').kpi, oSo(sai, 'Tỉ lệ chốt').tt, 'kpi' in oSo(sai, 'Tỉ lệ chốt')], [undefined, undefined, undefined, false]);
  assert.deepEqual([bang(sai, 'pos').dong[0].tt, bang(sai, 'pos').dong[0].c], [undefined, [{ t: '200 tr' }, { t: '+50 tr' }, { t: '60' }, { t: '100' }, { t: '30,0%' }]]);
  assert.deepEqual(bang(sai, 'pos').cot, bang(goc, 'pos').cot, 'ô sai màu không làm mất bảng');
  // Thanh KPI: thiếu một trong hai số thì bỏ; số lẻ làm tròn một số lẻ; quá lớn thì chặn trần.
  const k = (v: unknown) => oSo(sua((_b, muc) => { muc('so').o[0].kpi = v; }), 'Doanh thu Sale').kpi;
  assert.deepEqual([k({ dat: 80 }), k({ can: 80 }), k({ dat: '80', can: 87 }), k({ dat: Number.NaN, can: 87 }), k(null), k([80, 87])], [undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual(k({ dat: 80.04, can: 87.06, cham: 'co', t: '  2,48 tỷ/3,1 tỷ  ', la: 1 }), { dat: 80, can: 87.1, t: '2,48 tỷ/3,1 tỷ' });
  assert.deepEqual(k({ dat: 123456, can: 250, cham: true }), { dat: 9999, can: 100, cham: true });
  assert.deepEqual(k({ dat: 0, can: 0 }), { dat: 0, can: 0 });

  // Chữ dài thì cắt theo giới hạn từng trường, không từ chối thẻ.
  const dai = sua((_b, muc) => {
    muc('so').o[1].ly = 'l'.repeat(60); muc('pos').tab = 't'.repeat(30); (muc('pos').cot as string[])[1] = 'c'.repeat(40); (muc('pos').dong[0].c as Tho[])[0].t = 'o'.repeat(40);
    muc('pos').dong[0].ngan = 'n'.repeat(60); muc('nguoi').dong[0].nhom = 'h'.repeat(90); muc('chu-y').dong[0].ten = 'a'.repeat(150); muc('chu-y').dong[0].nhom = 'b'.repeat(90); muc('chu-y').dong[0].so = 's'.repeat(60);
  });
  const cy = canhBao(dai)[0];
  assert.deepEqual([oSo(dai, 'Tỉ lệ chốt').ly!.length, bang(dai, 'pos').tab!.length, bang(dai, 'pos').cot![1].length, bang(dai, 'pos').dong[0].c![0].t.length, bang(dai, 'pos').dong[0].ngan!.length, bang(dai, 'nguoi').dong[0].nhom!.length, cy.ten!.length, cy.nhom!.length, cy.so!.length],
    [40, 16, 24, 24, 40, 60, 100, 60, 40]);

  // Số điện thoại đầy đủ ở bất kỳ trường mới nào: từ chối cả thẻ (web sẽ gửi ảnh thay).
  const SO = '0912 345 678';
  const chan: ((muc: (id: string) => Tho & { dong: Tho[]; o: Tho[] }) => void)[] = [
    (muc) => { (muc('pos').dong[0].c as Tho[])[0].t = SO; },
    (muc) => { muc('so').o[1].ly = `gọi ${SO}`; },
    (muc) => { muc('so').o[0].kpi = { dat: 1, can: 1, t: SO }; },
    (muc) => { muc('nguoi').dong[0].nhom = `Team ${SO}`; },
    (muc) => { muc('pos').dong[0].ngan = SO; },
    (muc) => { (muc('pos').cot as string[])[1] = SO; },
    (muc) => { muc('pos').tab = SO; },
    (muc) => { muc('chu-y').dong[0].ten = `Khách ${SO}`; },
    (muc) => { muc('chu-y').dong[0].nhom = SO; },
    (muc) => { muc('chu-y').dong[0].so = SO; },
  ];
  for (const [i, f] of chan.entries()) assert.throws(() => sua((_b, muc) => f(muc)), /số điện thoại/, `chỗ thứ ${i + 1}`);
});
