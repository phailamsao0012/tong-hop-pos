// Số ảo cho mọi loại ảnh báo cáo Zalo (ảnh sếp 5 trang + Vận đơn tháng + kiểu cũ 2 phần, ảnh sáng, ảnh ca, ảnh gói).
// Dùng chung cho test giữ đủ chữ khi vẽ lại kiểu thẻ (anh Vũ 12/12/2026: "phải giữ nguyên cho t") và script chụp ảnh trước/sau.
// Người, team, số đều là số giả.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BossData, BossImage, BossPage, GoiCell } from '../../lib/zalo/boss-report';
import { buildMorningReport, type MorningData, type MorningReport } from '../../lib/zalo/morning-report';
import { buildBossSlotReport, type BossSlotReport } from '../../lib/zalo/slot-report';
import { buildGoiReport, type GoiReport } from '../../lib/zalo/goi/danh-muc';
import { addDays } from '../../lib/shared/report-time';

const P1 = 'sieu-vo-gao', P2 = 'mgt-apex';
const cell = (id: string, teamId: string, team: string, pos: string, net: number, base: number, closed: number): GoiCell =>
  ({ id, name: `Nhân viên ${id} SALE`, teamId, team, pos, net, orders: Math.round(net / 1e6), month: net * 12, prev: net * 0.8, base, closed });
const CELLS: GoiCell[] = [
  cell('a1', 'ta', 'Team Alpha', P1, 18e6, 30, 14), cell('a1', 'ta', 'Team Alpha', P2, 6e6, 9, 3), cell('a2', 'ta', 'Team Alpha', P1, 9e6, 24, 7),
  cell('b1', 'tb', 'Team Beta', P1, 14e6, 22, 12), cell('b2', 'tb', 'Team Beta', P2, 4e6, 21, 5), cell('x1', '', 'Ngoài team', P2, 2e6, 3, 1),
];

/** Một bộ số đủ mọi bảng: nhiều POS, nhiều team, Ngoài team, người cần kèm, số new theo POS, TL chốt theo sản phẩm, Vận đơn theo dự án có "Khác". */
export function bossMau(until: string | null = '17h'): BossData {
  return {
    day: '2026-12-11', until, title: until ? `${until} thứ Năm 11/12` : 'sáng thứ Sáu 12/12', range: until ? `số từ 0h tới ${until}` : 'số trọn ngày 11/12',
    company: { net: 236e6, orders: 212, yesterday: 251e6 },
    sale: {
      kpi: { goal: 3.6e9, monthNet: 1.31e9, todayNet: 148e6 }, base: 260, closed: 118, prevBase: 240, prevClosed: 117, packed: 1820, returned: 141, cancelled: 77, prevNet: 139e6,
      teams: [
        { name: 'Team Alpha', net: 61e6, orders: 54, base: 96, closed: 48, monthNet: 520e6, goal: 1.4e9 },
        { name: 'Team Beta', net: 52e6, orders: 41, base: 92, closed: 33, monthNet: 430e6, goal: 1.2e9 },
        { name: 'Team Gamma', net: 33e6, orders: 22, base: 70, closed: 36, monthNet: 340e6, goal: 1e9 },
        { name: 'Ngoài team', net: 2e6, orders: 1, base: 2, closed: 1, monthNet: 20e6, goal: null },
      ],
      people: [
        { name: 'Nguyễn Demo A SALE', team: 'Team Alpha', net: 24e6, orders: 19, base: 32, closed: 19 },
        { name: 'Trần Demo B SALE', team: 'Team Beta', net: 21e6, orders: 16, base: 30, closed: 16 },
        { name: 'Lê Demo C SALE', team: 'Team Gamma', net: 18e6, orders: 13, base: 26, closed: 13 },
        { name: 'Phạm Demo D SALE', team: 'Team Alpha', net: 15e6, orders: 11, base: 28, closed: 11 },
        { name: 'Hoàng Demo E SALE', team: 'Team Beta', net: 12e6, orders: 9, base: 22, closed: 9 },
        { name: 'Vũ Demo F SALE', team: 'Team Beta', net: 6e6, orders: 5, base: 31, closed: 6 },
      ],
      cells: CELLS, goals: { a1: 600e6, b1: 500e6 },
      byPos: [
        { name: 'MGT - GENTADOX', net: 72e6, prevNet: 64e6, orders: 58, base: 120, closed: 58, prevBase: 110, prevClosed: 52 },
        { name: 'MGT - APEX', net: 41e6, prevNet: 46e6, orders: 33, base: 86, closed: 31, prevBase: 80, prevClosed: 34 },
        { name: 'Mycos Suis', net: 35e6, prevNet: 29e6, orders: 27, base: 54, closed: 29, prevBase: 50, prevClosed: 31 },
      ],
    },
    cskh: {
      kpi: { goal: 2.4e9, monthNet: 880e6, todayNet: 71e6 }, orders: 64, prevOrders: 70, base: 0, closed: 0, prevBase: 0, prevClosed: 0, prevNet: 83e6,
      teams: [
        { name: 'CSKH Hà Nội', net: 41e6, orders: 37, base: 0, closed: 0, monthNet: 510e6, goal: 1.3e9 },
        { name: 'CSKH Thái Nguyên', net: 30e6, orders: 27, base: 0, closed: 0, monthNet: 370e6, goal: 1.1e9 },
      ],
      people: [
        { name: 'Đỗ Demo G CSKH', team: 'CSKH Hà Nội', net: 14e6, orders: 12, base: 0, closed: 0 },
        { name: 'Bùi Demo H CSKH', team: 'CSKH Thái Nguyên', net: 11e6, orders: 9, base: 0, closed: 0 },
        { name: 'Đặng Demo I CSKH', team: 'CSKH Hà Nội', net: 9e6, orders: 8, base: 0, closed: 0 },
      ],
      cells: [],
      byPos: [
        { name: 'MGT - GENTADOX', net: 38e6, prevNet: 41e6, orders: 33 },
        { name: 'Mycos Suis', net: 33e6, prevNet: 42e6, orders: 31 },
      ],
    },
    mkt: {
      kpi: { goal: 2e9, monthNet: 690e6, todayNet: 92e6 }, leads: 260, monthLeads: 2900, leadsGoal: 8000, cost: 31e6, prevNewNet: 88e6, prevLeads: 244,
      leadsByPos: [{ code: 'GENTA', n: 120 }, { code: 'APEX', n: 86 }, { code: 'MYCOS', n: 54 }, { code: 'HH2', n: 6 }],
      teams: [
        { name: 'MKT Đông', cost: 14e6, newNet: 44e6, leads: 128, closed: 60, leadsGoal: null, monthLeads: 0, prevNewNet: 40e6, prevLeads: 120, leadsByPos: [{ code: 'GENTA', n: 70 }, { code: 'APEX', n: 40 }, { code: 'MYCOS', n: 18 }, { code: 'HH2', n: 6 }] },
        { name: 'MKT Tây', cost: 11e6, newNet: 31e6, leads: 90, closed: 30, leadsGoal: null, monthLeads: 0, prevNewNet: 33e6, prevLeads: 96, leadsByPos: [{ code: 'GENTA', n: 50 }, { code: 'APEX', n: 40 }] },
        { name: 'MKT Nam', cost: 0, newNet: 17e6, leads: 48, closed: 28, leadsGoal: null, monthLeads: 0, prevNewNet: 15e6, prevLeads: 40, leadsByPos: [{ code: 'MYCOS', n: 36 }, { code: 'APEX', n: 12 }] },
      ],
      people: [
        { id: 'm1', name: 'Marketer Demo 1 MKT', team: 'MKT Đông', cost: 8e6, newNet: 26e6, leads: 70, closed: 36 },
        { id: 'm2', name: 'Marketer Demo 2 MKT', team: 'MKT Tây', cost: 6e6, newNet: 19e6, leads: 52, closed: 14 },
        { id: 'm3', name: 'Marketer Demo 3 MKT', team: 'MKT Nam', cost: 0, newNet: 17e6, leads: 48, closed: 28 },
        { id: 'm4', name: 'Marketer Demo 4 MKT', team: 'MKT Đông', cost: 6e6, newNet: 18e6, leads: 58, closed: 24 },
      ],
      bySp: [
        { kh: 'GEN', ten: 'Gentadox', cost: 12e6, leads: 110, closed: 50 },
        { kh: 'APX', ten: 'Apex', cost: 9e6, leads: 80, closed: 26, prior: 1 },
        { kh: 'MYC', ten: 'Mycos Suis', cost: 6e6, leads: 50, closed: 26 },
        { kh: '?', ten: 'Chưa rõ sản phẩm', cost: 4e6, leads: 20, closed: 6 },
      ],
    },
    pos: [
      { name: 'MGT - GENTADOX', net: 110e6, orders: 91, yesterday: 105e6 },
      { name: 'MGT - APEX', net: 58e6, orders: 52, yesterday: 66e6 },
      { name: 'Mycos Suis', net: 68e6, orders: 69, yesterday: 80e6 },
    ],
    ship: {
      packed: 186, closed: 212, vtp: 120, spx: 58, others: [{ name: 'GHN', orders: 8 }], net: 214e6,
      nets: [{ name: 'Viettel Post', net: 140e6 }, { name: 'Shopee Express', net: 66e6 }, { name: 'GHN', net: 8e6 }],
      month: [{ name: 'Viettel Post', orders: 1210, delivered: 990, returned: 88, cancelled: 41 }, { name: 'Shopee Express', orders: 560, delivered: 470, returned: 43, cancelled: 30 }, { name: 'GHN', orders: 50, delivered: 40, returned: 10, cancelled: 6 }],
      byPos: {
        rows: [
          { name: 'Gentadox', sale: 640, cskh: 290, other: 12, total: 942, net: 1.02e9 },
          { name: 'Apex', sale: 380, cskh: 160, other: 4, total: 544, net: 590e6 },
          { name: 'Mycos Suis', sale: 230, cskh: 104, other: 0, total: 334, net: 360e6 },
        ],
        total: { name: 'Tổng cộng', sale: 1250, cskh: 554, other: 16, total: 1820, net: 1.97e9 },
        other: [{ label: 'Quản lý', orders: 10, people: [{ name: 'Quản lý Demo', orders: 10 }] }, { label: 'Chưa rõ bộ phận', orders: 6, people: [] }],
      },
    },
    overdueTasks: 2,
  };
}

/** Các ảnh sếp cần giữ chữ: 5 trang lượt 17h, Vận đơn kiểu cũ (số lưu trước 06/12), ảnh 9h30 trọn ngày, 2 phần kiểu cũ. */
export function bossImagesMau(): { name: string; img: BossImage }[] {
  const d = bossMau('17h'), sang = bossMau(null);
  const oldShip: BossData = { ...d, ship: { ...d.ship, byPos: undefined } };
  const pages: BossPage[] = ['tong', 'sale', 'cskh', 'mkt', 'vandon'];
  return [
    ...pages.map((page) => ({ name: `sep-${page}`, img: { page, data: d } as BossImage })),
    { name: 'sep-vandon-cu', img: { page: 'vandon', data: oldShip } as BossImage },
    { name: 'sep-sale-sang', img: { page: 'sale', data: sang } as BossImage },
    { name: 'sep-mkt-sang', img: { page: 'mkt', data: sang } as BossImage },
    { name: 'sep-phan1', img: { part: 1, data: d } as BossImage },
    { name: 'sep-phan2', img: { part: 2, data: d } as BossImage },
  ];
}

function morningData(over: Partial<MorningData> = {}): MorningData {
  const days = Array.from({ length: 14 }, (_, i) => ({ day: addDays('2026-12-11', i - 13), net: 20e6 + i * 1e6, orders: 20, created: 50, createdClosed: 20 }));
  days[13] = { day: '2026-12-11', net: 30e6, orders: 30, created: 60, createdClosed: 30 };
  return {
    team: 'Team Alpha', dept: 'sale', today: '2026-12-12', days, monthNet: 330e6, goal: 900e6, workingDays: null,
    people: [{ name: 'Nguyễn Demo A SALE', net: 20e6, orders: 20 }, { name: 'Trần Demo B SALE', net: 10e6, orders: 10 }, { name: 'Lê Demo C SALE', net: 0, orders: 0 }],
    overdue: [{ who: 'Nguyễn Demo A SALE', title: 'Gọi lại khách' }], dueToday: [{ who: 'Trần Demo B SALE', title: 'Chốt đơn cũ' }],
    kpi2: [{ label: 'Số chia', done: 420, goal: 1200, percent: 35, ahead: false, rate: false }, { label: 'TL chốt', done: 46, goal: 45, percent: 102, ahead: true, rate: true }],
    ...over,
  } as MorningData;
}
export function morningMau(): { name: string; r: MorningReport }[] {
  const full = buildMorningReport(morningData());
  const noGoal = buildMorningReport(morningData({ goal: null, kpi2: [], days: morningData().days.slice(-3) }));
  return [
    { name: 'sang-du', r: full },
    { name: 'sang-chua-kpi', r: noGoal },
    { name: 'sang-bo-muc', r: { ...full, hidden: ['tiles', 'best'] } },
    { name: 'ca-team-12h', r: buildMorningReport(morningData({ slotHour: '12:00', today: '2026-12-11', meetings: ['Họp team 14h'] })) },
    { name: 'ca-team-cskh', r: buildMorningReport(morningData({ dept: 'cskh', team: 'CSKH Hà Nội', slotHour: '17:00', today: '2026-12-11' })) },
  ];
}

export function slotMau(): { name: string; r: BossSlotReport }[] {
  const teams = [
    { team: 'Team Alpha', total: 21e6, cumulative: 61e6 }, { team: 'Team Beta', total: 17e6, cumulative: 52e6 },
    { team: 'Team Gamma', total: 9e6, cumulative: 33e6 }, { team: 'CSKH Hà Nội', total: 12e6, cumulative: 41e6 },
  ];
  return [
    { name: 'ca-17h', r: buildBossSlotReport('Ca chiều', '17:00', '2026-12-11', teams) },
    { name: 'ca-22h-bo-luy-ke', r: buildBossSlotReport('Ca tối', '22:30', '2026-12-11', teams, true) },
  ];
}

export function goiMau(): { name: string; r: GoiReport }[] {
  const d = bossMau('17h');
  const all = (dept: 'sale' | 'cskh' | 'mkt', prefix: string[]) => buildGoiReport(d, { dept, pos: [], teams: [], people: [] }, prefix)!;
  return [
    { name: 'goi-sale', r: all('sale', ['sale.dt', 'sale.so', 'sale.don', 'sale.chia', 'sale.tl', 'sale.kpi', 'sale.hoan', 'sale.huy', 'sale.nguoi', 'sale.top', 'sale.kem', 'sale.team', 'sale.pos', 'canh.tl', 'canh.hoan', 'canh.huy']) },
    { name: 'goi-cskh', r: all('cskh', ['cskh.dt', 'cskh.so', 'cskh.don', 'cskh.tb', 'cskh.kpi', 'cskh.nguoi', 'cskh.top', 'cskh.team', 'cskh.pos', 'vd.don', 'vd.ds', 'vd.hang', 'vd.duan']) },
    { name: 'goi-mkt', r: all('mkt', ['mkt.dt', 'mkt.so', 'mkt.tl', 'mkt.cp', 'mkt.cpdt', 'mkt.team', 'mkt.top', 'mkt.kem']) },
  ];
}

/** Chữ trên ảnh, tách thành từng từ (bỏ dấu câu đứng riêng). So bằng túi từ: ảnh mới phải có đủ mọi từ ảnh cũ, đủ số lần. */
export function anhTu(el: React.ReactElement): string[] {
  const html = renderToStaticMarkup(el).replace(/<style[\s\S]*?<\/style>/g, '');
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
  return text.split(/\s+/).filter((w) => w && !/^[·.,:;/()–—\-|*]+$/.test(w));
}

/** Nhiều dòng (8 POS, 12 team Sale, 7 team MKT, 9 sản phẩm): kiểm chiều cao ảnh đủ chỗ khi bảng dài. */
export function bossNhieu(): BossData {
  const d = bossMau('17h');
  const pos = Array.from({ length: 8 }, (_, i) => ({ name: `POS demo ${i + 1}`, net: (40 - i * 3) * 1e6, prevNet: 30e6, orders: 30 - i, base: 60, closed: 20 + i * 2, prevBase: 50, prevClosed: 25 }));
  const teams = Array.from({ length: 13 }, (_, i) => ({ name: i === 12 ? 'Ngoài team' : `Team demo ${i + 1}`, net: (30 - i) * 1e6, orders: 20, base: 50, closed: 18 + i, monthNet: 300e6, goal: 900e6 }));
  return {
    ...d,
    pos: pos.map((p) => ({ name: p.name, net: p.net, orders: p.orders, yesterday: p.prevNet })),
    sale: { ...d.sale, byPos: pos, teams },
    cskh: { ...d.cskh, byPos: pos.map((p) => ({ name: p.name, net: p.net, prevNet: p.prevNet, orders: p.orders })), teams: teams.map((t) => ({ ...t, name: t.name.replace('Team', 'CSKH') })) },
    mkt: { ...d.mkt, teams: Array.from({ length: 7 }, (_, i) => ({ ...d.mkt.teams[i % 3], name: `MKT demo ${i + 1}` })),
      bySp: Array.from({ length: 9 }, (_, i) => ({ kh: `SP${i}`, ten: `Sản phẩm demo ${i + 1}`, cost: 3e6, leads: 30, closed: 10 + i })) },
  };
}
