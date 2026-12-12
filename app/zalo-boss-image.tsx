// Ảnh báo cáo cho sếp (5 ảnh theo giờ, Vận đơn tháng, bộ 2 ảnh cũ, ảnh hôm qua 9h30).
// Từ 12/12/2026 vẽ giống hẳn mẫu thẻ ZBS màu xanh lá (anh Vũ: "Giống hẳn mẫu thẻ ZBS"): mỗi ảnh một thẻ, chỉ có các dòng nhãn – số,
// bảng cũ thành nhóm dòng (giữ tên cột ở dòng chú giải), cuối thẻ 2 nút chỉ để nhìn và chú thích cách tính cũ (nguyên văn).
// Ở đây chỉ dựng dữ liệu thẻ (TheDoc); vẽ ở app/zalo-the.tsx, chiều cao ở lib/zalo/the-do.ts. Số và cách tính không đổi.
import React from 'react';
import {
  BOSS_CANCEL_RED, BOSS_CLOSE_RED, BOSS_RETURN_RED, COACH_MIN_BASE, closeRate, coach, coachMkt, leadsSplitLines, money, num, prevWordOf, rateText, rateVsPrev, rateVsText, vsPrev, vsText, warnings,
  pct, bossPagesAt, type BossData, type BossImage, type BossPage, type ShipByPos, type ShipPosRow, type TeamRow } from '@/lib/zalo/boss-report';
import { POS_SHORT } from '@/lib/shared/pos-short';
import { SP_CHUA_RO, spRowsFit, type SpNewRow } from '@/lib/zalo/new-theo-sp';
import { theDate, theDocHeight, theTable, theWarnRow, type TheCell, type TheDoc, type TheRow, type TheSection, type TheSeg, type TheTone } from '@/lib/zalo/the-do';
import { TheView } from '@/app/zalo-the';

export const BOSS_IMAGE_WIDTH = 1080;
const MAX_TEAMS = 12, MAX_POS = 8, MAX_MKT = 7, MAX_SP = 8, TOP = 5;
/** Cộng số về các team MKT lớn hơn tổng (một SĐT về từ nhiều team: mỗi team đếm, tổng đếm 1 lần) → chú thích nhỏ (anh Vũ 16/11/2026). */
export const mktLeadsNote = (d: Pick<BossData, 'mkt'>) => { const sum = d.mkt.teams.reduce((a, t) => a + t.leads, 0); return sum > d.mkt.leads ? `Cộng các team ${num(sum)} số, lớn hơn tổng ${num(d.mkt.leads)} số về: một SĐT về từ nhiều team được đếm ở mỗi team, tổng chỉ đếm 1 lần.` : null; };

/** Số so hôm qua: xanh nếu tăng, đỏ nếu giảm, xám nếu "–" hoặc 0. */
const toneOf = (v: number | null, text: string): TheTone => (v == null || text === '–' || text === '0' || text === '+0,0%' ? 'mut' : v > 0 ? 'up' : 'dn');
const tone = (v: number | null, fmt?: (n: number) => string): TheCell => { const t = vsText(v, fmt); return { t, tone: toneOf(v, t) }; };
const redRate = (r: number | null, base: number) => r != null && base >= COACH_MIN_BASE && r < BOSS_CLOSE_RED;
const rateCell = (r: number | null, base: number, digits = 1): TheCell => ({ t: rateText(r, digits), ...(redRate(r, base) ? { tone: 'dn' as const } : {}) });
const kpiLine = (k: { goal: number | null; monthNet: number }) => (k.goal ? `KPI tháng ${rateText(pct(k.monthNet, k.goal), 0)} · ${money(k.monthNet)}/${money(k.goal)}` : 'Chưa đặt KPI tháng');
/** Dòng "so hôm qua": "+9 tr so hôm qua". */
const vsSegs = (v: number | null, text: string, so: string): TheSeg[] => [{ t: text, tone: toneOf(v, text) }, { t: ` ${so}` }];
const big = (label: string, value: string, subs: TheSeg[][], red = false): TheRow => ({ label, value: [{ t: value, tone: red ? 'dn' : 'a' }], subs: subs.filter((x) => x.length) });
const pctMonth = (t: TeamRow): TheCell => ({ t: t.goal ? rateText(pct(t.monthNet, t.goal), 0) : '–' });
const aov = (net: number, n: number) => (n ? `${num(net / n / 1000)}k` : '–');

/** Hàng "Ngoài team" luôn hiện ở cuối (Đầu não 14/11: bảng CSKH từng thiếu hàng này vì bị cắt khi quá số dòng). */
export const teamList = (teams: TeamRow[]) => {
  const outside = teams.find((t) => t.name === 'Ngoài team'), rest = teams.filter((t) => t !== outside);
  return outside ? [...rest.slice(0, MAX_TEAMS - 1), outside] : rest.slice(0, MAX_TEAMS);
};
const saleTeams = (d: BossData) => teamList(d.sale.teams).filter((t) => t.net || t.base || t.orders);
const cskhTeams = (d: BossData) => teamList(d.cskh.teams).filter((t) => t.net || t.orders);
const topSale = (d: BossData, n = TOP) => [...d.sale.people].sort((a, b) => b.net - a.net).slice(0, n);
const topCskh = (d: BossData, n = TOP) => [...d.cskh.people].sort((a, b) => b.net - a.net).slice(0, n);
const topMkt = (d: BossData, n = TOP) => [...d.mkt.people].sort((a, b) => b.newNet - a.newNet).slice(0, n);
const carriers = (d: BossData) => [{ name: 'Viettel Post', orders: d.ship.vtp }, { name: 'Shopee Express', orders: d.ship.spx }, ...(d.ship.others ?? [])].filter((c) => c.orders > 0);

/** Dòng "Khác gồm…" dưới bảng dự án: từng nhóm, số đơn, tên người (anh Vũ 06/12/2026: "nếu có khác phải ghi rõ ràng"). Không có đơn Khác thì null. */
export function shipOtherText(b: ShipByPos): string | null {
  if (!b.total.other) return null;
  const parts = b.other.map((g) => `${g.label} ${num(g.orders)}${g.people.length ? ` (${g.people.map((p) => `${p.name} ${num(p.orders)}`).join(', ')})` : ''}`);
  return `Khác gồm ${num(b.total.other)} đơn: ${parts.join(' · ')}.`;
}

/** Số new theo POS (anh Vũ 04/12/2026): mỗi dòng tối đa bấy nhiêu ký tự, dài hơn thì xuống dòng. */
const SUB_CHARS = 40;
/** Chú thích ký hiệu POS cuối ảnh MKT: chỉ các POS có trên ảnh, theo thứ tự POS_SHORT. */
export const posLegend = (d: BossData) => {
  const used = new Set([...(d.mkt.leadsByPos ?? []), ...d.mkt.teams.slice(0, MAX_MKT).flatMap((t) => t.leadsByPos ?? [])].map((x) => x.code));
  const parts = Object.values(POS_SHORT).filter((p) => used.has(p.code)).map((p) => `${p.code} ${p.name}`);
  return parts.length ? ` Số new theo POS: ${parts.join(', ')}; mỗi POS đếm riêng nên cộng các POS có thể lớn hơn tổng.` : '';
};
/** Bảng TL chốt theo sản phẩm (việc 10): chỉ có khi số có bySp; tối đa MAX_SP dòng (phần dư gộp "sản phẩm khác"). */
const spRows = (d: BossData) => (d.mkt.bySp?.length ? spRowsFit(d.mkt.bySp, MAX_SP) : []);
const spPrior = (d: BossData) => !!d.mkt.bySp?.some((r) => r.prior);
const spCell = (r: SpNewRow, icons?: Record<string, string>): TheCell => ({ t: r.prior ? `${r.ten} *` : r.ten, ...(r.kh && r.kh !== SP_CHUA_RO ? { sp: { kh: r.kh, src: icons?.[r.kh] } } : {}) });
/** Mã sản phẩm có trên ảnh MKT (để route tải trước ảnh sản phẩm). */
export const bossSpCodes = (d: BossData) => spRows(d).map((r) => r.kh).filter((kh) => kh && kh !== SP_CHUA_RO);

/** Đầu thẻ chung: tiêu đề "BÁO CÁO <bộ phận> NGÀY dd/mm/yyyy", câu "Kính gửi Ban giám đốc, …" giữ nguyên dòng phụ cũ (giờ, so với gì, phạm vi). */
function doc(d: BossData, o: { dept: string; pill?: string; sub?: string; sections: TheSection[]; link: string; b2: string; notes: (string | null | undefined | false)[] }): TheDoc {
  const count = bossPagesAt(d.until).length;
  const sub = o.sub ?? `${d.title} · ${d.range} · ${d.until ? `so với 0h tới ${d.until} hôm qua` : `so với ngày ${prevWordOf(d)}`} · tất cả POS`;
  // Chân ảnh cũ: lượt không có ảnh Vận đơn thì "Ảnh n/4"; ảnh trọn ngày hôm qua (9h30) bỏ chữ "Ảnh n/5" (Đầu não 04/12/2026).
  const fix = (n: string) => (d.until ? n.replace(/^Ảnh ([1-4])\/5\. /, `Ảnh $1/${count}. `) : n.replace(/^Ảnh \d\/5\. /, ''));
  return {
    pill: o.pill ?? (d.until ? `0h–${d.until}` : 'Trọn ngày'),
    title: `Báo cáo ${o.dept} ngày ${theDate(d.day)}`,
    greet: [{ t: 'Kính gửi ' }, { t: 'Ban giám đốc', b: true }, { t: `, ${sub}.` }],
    sections: o.sections, b1: `Xem chi tiết: posmegatech.com › ${o.link}`, b2: o.b2,
    notes: o.notes.filter((n): n is string => !!n).map(fix),
  };
}
const pageNo = (d: BossData, n: number) => (d.until ? `Ảnh ${n}/${bossPagesAt(d.until).length}` : 'Tổng kết trọn ngày');
const coachB2 = (n: number) => (n ? `Người cần kèm: ${n} bạn` : 'Không có người cần kèm');

const FOOT1 = `So hôm qua: cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước), xanh là nhiều hơn, đỏ là ít hơn, hôm qua bằng 0 ghi "–". Đơn: đơn chốt của nhân viên Sale / CSKH tại POS đó (đơn tài khoản MKT tự chốt không nằm ở đây). TL chốt Sale: đơn lên trong khoảng giờ đã chốt ÷ đơn lên. Số new: số điện thoại mới chia cho Sale; TL chốt MKT = đơn New chốt ÷ số new. Chi phí "–": team chưa có chi phí trên sheet. Đỏ: chốt dưới ${BOSS_CLOSE_RED}%. Doanh thu theo ngày tạo đơn; đã chốt là chốt (đơn tạo hôm trước, chốt sáng nay trước 8h vẫn tính cho hôm trước).`;

/** Bộ 2 ảnh cũ, ảnh 1 (còn vẽ cho ảnh đang chờ gửi lại sau khi đổi bản). */
function part1(d: BossData): TheDoc {
  const pw = prevWordOf(d), so = `so ${pw}`;
  const saleRate = closeRate(d.sale), saleRateVs = rateVsPrev(d.sale), saleVs = vsPrev(d.sale.kpi.todayNet, d.sale.prevNet);
  const cskhVs = vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet), mktVs = vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet), leadsVs = vsPrev(d.mkt.leads, d.mkt.prevLeads);
  const saleRows = (d.sale.byPos ?? []).slice(0, MAX_POS).map((p): TheCell[] => {
    const r = closeRate(p), rv = rateVsPrev(p);
    return [{ t: p.name }, { t: money(p.net) }, tone(vsPrev(p.net, p.prevNet)), { t: num(p.orders) }, rateCell(r, p.base), { t: rateVsText(rv), tone: toneOf(rv, rateVsText(rv)) }];
  });
  const cskhRows = (d.cskh.byPos ?? []).slice(0, MAX_POS).map((p): TheCell[] => [{ t: p.name }, { t: money(p.net) }, { t: num(p.orders) }, { t: p.orders ? `${num(p.net / p.orders / 1000)}k` : '–' }, tone(vsPrev(p.net, p.prevNet))]);
  const mktRows = d.mkt.teams.slice(0, MAX_MKT).map((t): TheCell[] => {
    const r = closeRate({ base: t.leads, closed: t.closed }), lv = vsPrev(t.leads, t.prevLeads), lt = vsText(lv, num);
    return [{ t: t.name }, { t: t.cost ? money(t.cost) : '–' }, { t: money(t.newNet) }, tone(vsPrev(t.newNet, t.prevNewNet)), { t: num(t.leads), extra: { t: lt, tone: toneOf(lv, lt) } }, rateCell(r, t.leads)];
  });
  const lt = vsText(leadsVs, num);
  return doc(d, {
    dept: 'tổng quan', link: 'Tổng quan', b2: pageNo(d, 1), notes: [mktLeadsNote(d), FOOT1],
    sections: [
      { rows: [
        big('Sale', money(d.sale.kpi.todayNet), [[...vsSegs(saleVs, vsText(saleVs), so), { t: ' · TL chốt ' }, { t: rateText(saleRate), ...(saleRate != null && saleRate < BOSS_CLOSE_RED ? { tone: 'dn' as const } : {}) }, { t: ' ' }, { t: rateVsText(saleRateVs), tone: toneOf(saleRateVs, rateVsText(saleRateVs)) }]]),
        big('CSKH', money(d.cskh.kpi.todayNet), [[...vsSegs(cskhVs, vsText(cskhVs), so), { t: ` · ${num(d.cskh.orders)} đơn` }]]),
        big('MKT (DT New)', money(d.mkt.kpi.todayNet), [[...vsSegs(mktVs, vsText(mktVs), so), { t: ` · Số new ${num(d.mkt.leads)} ` }, { t: lt, tone: toneOf(leadsVs, lt) }, { t: leadsVs == null ? '' : ' số' }]]),
      ] },
      theTable('Sale theo POS', ['POS', 'Doanh thu', `DT so ${pw}`, 'Đơn', 'TL chốt', `TLC so ${pw}`], saleRows),
      theTable('CSKH theo POS', ['POS', 'Doanh thu', 'Đơn', 'TB đơn', `So ${pw}`], cskhRows),
      theTable('Marketing theo team', ['Team MKT', 'Chi phí', 'DT New', `DT so ${pw}`, 'Số new', 'TL chốt'], mktRows),
    ],
  });
}

/** Bộ 2 ảnh cũ, ảnh 2. */
function part2(d: BossData): TheDoc {
  const w = warnings(d);
  const sc = coach(d.sale.people)[0], mc = coachMkt(d.mkt.people)[0];
  const coachRow = (name: string, rate: number, count: number): TheRow => ({ label: 'Cần kèm', value: [{ t: name, tone: 'dn' }], subs: [[{ t: rateText(rate, 0), tone: 'dn' }, { t: ` / ${num(count)} số` }]] });
  const none = (t: string): TheRow => ({ label: 'Cần kèm', value: [{ t, tone: 'mut' }] });
  const people = (rows: string[]): TheRow[] => (rows.length ? rows.map((t) => { const [name, ...rest] = t.split(' · '); return { label: name, value: [{ t: rest.join(' · ') }] }; }) : [{ label: 'Chưa có số', value: [] }]);
  const others = (d.ship.others ?? []);
  return doc(d, {
    dept: 'chi tiết & cảnh báo', link: 'Điều hành', b2: coachB2(coach(d.sale.people).length + coachMkt(d.mkt.people).length), notes: ['Cần kèm: người chốt thấp nhất (dưới 40%) trong người có từ 20 số; MKT: TL chốt = đơn New chốt ÷ số new, từ 20 số new. Top Marketing ghi DT New và TL chốt. Mọi số tính lại từ đơn gốc như trang Điều hành, không dùng số AI.'],
    sections: [
      { head: 'Cần chú ý', rows: (w.length ? w : ['Không có gì cần chú ý']).map((t) => theWarnRow(t, !!w.length)) },
      { head: 'Top người · Sale', rows: [...people(topSale(d, 3).map((p, i) => `${i + 1}. ${p.name} · ${money(p.net)} · ${rateText(closeRate(p), 0)}`)), sc ? coachRow(sc.name, sc.rate, sc.base) : none('Không có')] },
      { head: 'Top người · CSKH', rows: [...people(topCskh(d, 3).map((p, i) => `${i + 1}. ${p.name} · ${money(p.net)}`)), none('Không xét tỉ lệ chốt CSKH')] },
      { head: 'Top người · Marketing', rows: [...people(topMkt(d, 3).map((p, i) => `${i + 1}. ${p.name} · ${money(p.newNet)} · ${rateText(closeRate({ base: p.leads, closed: p.closed ?? 0 }), 0)}`)), mc ? coachRow(mc.name, mc.rate, mc.leads) : none('Không có')] },
      { head: 'Đơn đi & vận đơn', rows: [
        big('Đơn gửi đi', num(d.ship.packed), [[{ t: `${num(d.ship.closed)} đơn chốt` }]]),
        { label: 'Viettel Post', value: [{ t: num(d.ship.vtp) }], subs: [[{ t: 'đơn gửi' }]] },
        { label: 'Shopee Express', value: [{ t: num(d.ship.spx) }], subs: [[{ t: 'đơn gửi' }]] },
        { label: 'Hãng khác', value: [{ t: num(others.reduce((a, o) => a + o.orders, 0)) }], subs: [[{ t: others.map((o) => `${o.name} ${num(o.orders)}`).join(' · ') || 'không có' }]] },
      ] },
    ],
  });
}

function overview(d: BossData): TheDoc {
  const so = `so ${prevWordOf(d)}`;
  const cv = vsPrev(d.company.net, d.company.yesterday), saleVs = vsPrev(d.sale.kpi.todayNet, d.sale.prevNet);
  const cskhVs = vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet), mktVs = vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet);
  const w = warnings(d);
  const posRows = d.pos.slice(0, MAX_POS).map((p): TheCell[] => [{ t: p.name }, { t: money(p.net) }, tone(vsPrev(p.net, p.yesterday)), { t: num(p.orders) }, { t: aov(p.net, p.orders) }]);
  return doc(d, {
    dept: 'tổng quan', link: 'Tổng quan', b2: w.length ? `Cần chú ý: ${w.length} mục` : 'Không có gì cần chú ý',
    notes: ['Ảnh 1/5. Doanh thu công ty = cộng các POS. So hôm qua: cùng khoảng giờ hôm qua (báo cáo trọn ngày: trọn ngày trước), xanh nhiều hơn, đỏ ít hơn. KPI tháng: đã đạt từ đầu tháng ÷ KPI tháng. Chi tiết từng bộ phận ở ảnh 2–5.'],
    sections: [
      { rows: [
        big('Doanh thu công ty', money(d.company.net), [[...vsSegs(cv, vsText(cv), so), { t: ` · ${num(d.company.orders)} đơn chốt` }]]),
        big('Sale', money(d.sale.kpi.todayNet), [[...vsSegs(saleVs, vsText(saleVs), so), { t: ` · ${kpiLine(d.sale.kpi)}` }]]),
        big('CSKH', money(d.cskh.kpi.todayNet), [[...vsSegs(cskhVs, vsText(cskhVs), so), { t: ` · ${kpiLine(d.cskh.kpi)}` }]]),
        big('MKT (DT New)', money(d.mkt.kpi.todayNet), [[...vsSegs(mktVs, vsText(mktVs), so), { t: ` · ${kpiLine(d.mkt.kpi)}` }]]),
      ] },
      theTable('Doanh thu theo POS', ['POS', 'Doanh thu', `So ${prevWordOf(d)}`, 'Đơn', 'TB đơn'], posRows),
      { head: 'Cần chú ý', rows: (w.length ? w : ['Không có gì cần chú ý']).map((t) => theWarnRow(t, !!w.length)) },
    ],
  });
}

function salePage(d: BossData): TheDoc {
  const pw = prevWordOf(d), so = `so ${pw}`;
  const rate = closeRate(d.sale), rv = rateVsPrev(d.sale), nv = vsPrev(d.sale.kpi.todayNet, d.sale.prevNet);
  const pos = (d.sale.byPos ?? []).slice(0, MAX_POS).map((p): TheCell[] => {
    const r = closeRate(p), x = rateVsPrev(p);
    return [{ t: p.name }, { t: money(p.net) }, tone(vsPrev(p.net, p.prevNet)), { t: num(p.orders) }, rateCell(r, p.base), { t: rateVsText(x), tone: toneOf(x, rateVsText(x)) }];
  });
  const teams = saleTeams(d).map((t): TheCell[] => [{ t: t.name }, { t: money(t.net) }, { t: num(t.orders) }, { t: num(t.base) }, rateCell(closeRate(t), t.base), pctMonth(t)]);
  const top = topSale(d).map((p, i): TheCell[] => [{ t: `${i + 1}. ${p.name}` }, { t: p.team }, { t: money(p.net) }, { t: num(p.orders) }, rateCell(closeRate(p), p.base, 0)]);
  const c = coach(d.sale.people)[0];
  return doc(d, {
    dept: 'Sale', pill: 'Sale', link: 'Sale', b2: coachB2(coach(d.sale.people).length),
    notes: [`Ảnh 2/5. TL chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới ${BOSS_CLOSE_RED}% (từ ${COACH_MIN_BASE} số). Cần kèm: người chốt thấp nhất dưới ${BOSS_CLOSE_RED}% trong người có từ ${COACH_MIN_BASE} số. KPI tháng: đã đạt ÷ KPI tháng của team.`],
    sections: [
      { rows: [
        big('Doanh thu Sale', money(d.sale.kpi.todayNet), [[...vsSegs(nv, vsText(nv), so), { t: ` · ${kpiLine(d.sale.kpi)}` }]]),
        big('Tỉ lệ chốt', rateText(rate), [[...vsSegs(rv, rateVsText(rv), so), { t: ` · ${num(Math.min(d.sale.base, d.sale.closed))}/${num(d.sale.base)} số đã chốt` }]], redRate(rate, d.sale.base)),
        big('Đơn đi (tháng)', num(d.sale.packed), [[{ t: `Hoàn ${num(d.sale.returned)} · Hủy ${num(d.sale.cancelled)} · tính từ ngày 1 tới mốc này` }]]),
        c ? { label: 'Cần kèm', value: [{ t: c.name, tone: 'dn' }], subs: [[{ t: `chốt ${rateText(c.rate, 0)} / ${num(c.base)} số` }]] } : { label: 'Cần kèm', value: [{ t: 'không có', tone: 'mut' }] },
      ] },
      theTable('Sale theo POS', ['POS', 'Doanh thu', `DT so ${pw}`, 'Đơn', 'TL chốt', `TLC so ${pw}`], pos),
      theTable('Sale theo team', ['Team', 'Doanh thu', 'Đơn', 'Số chia', 'TL chốt', 'KPI tháng'], teams),
      theTable(`Top ${TOP} Sale`, ['Nhân viên', 'Team', 'Doanh thu', 'Đơn', 'TL chốt'], top),
    ],
  });
}

function cskhPage(d: BossData): TheDoc {
  const pw = prevWordOf(d), so = `so ${pw}`;
  const nv = vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet), ov = vsPrev(d.cskh.orders, d.cskh.prevOrders);
  const pos = (d.cskh.byPos ?? []).slice(0, MAX_POS).map((p): TheCell[] => [{ t: p.name }, { t: money(p.net) }, tone(vsPrev(p.net, p.prevNet)), { t: num(p.orders) }, { t: aov(p.net, p.orders) }]);
  const teams = cskhTeams(d).map((t): TheCell[] => [{ t: t.name }, { t: money(t.net) }, { t: num(t.orders) }, { t: aov(t.net, t.orders) }, pctMonth(t)]);
  const top = topCskh(d).map((p, i): TheCell[] => [{ t: `${i + 1}. ${p.name}` }, { t: p.team }, { t: money(p.net) }, { t: num(p.orders) }, { t: aov(p.net, p.orders) }]);
  return doc(d, {
    dept: 'CSKH', pill: 'CSKH', link: 'CSKH', b2: pageNo(d, 3),
    notes: ['Ảnh 3/5. Đơn: đơn chốt của nhân viên CSKH. TB đơn: doanh thu ÷ đơn. KPI tháng: đã đạt ÷ KPI tháng của team. CSKH không xét tỉ lệ chốt.'],
    sections: [
      { rows: [
        big('Doanh thu CSKH', money(d.cskh.kpi.todayNet), [[...vsSegs(nv, vsText(nv), so), { t: ` · ${kpiLine(d.cskh.kpi)}` }]]),
        big('Đơn chốt', num(d.cskh.orders), [vsSegs(ov, vsText(ov, num), so)]),
        big('TB đơn', aov(d.cskh.kpi.todayNet, d.cskh.orders), [[{ t: 'doanh thu ÷ đơn' }]]),
      ] },
      theTable('CSKH theo POS', ['POS', 'Doanh thu', `So ${pw}`, 'Đơn', 'TB đơn'], pos),
      theTable('CSKH theo team', ['Team', 'Doanh thu', 'Đơn', 'TB đơn', 'KPI tháng'], teams),
      theTable(`Top ${TOP} CSKH`, ['Nhân viên', 'Team', 'Doanh thu', 'Đơn', 'TB đơn'], top),
    ],
  });
}

function mktPage(d: BossData, spIcons?: Record<string, string>): TheDoc {
  const pw = prevWordOf(d), so = `so ${pw}`;
  const nv = vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet), lv = vsPrev(d.mkt.leads, d.mkt.prevLeads);
  const closedAll = d.mkt.teams.reduce((a, t) => a + t.closed, 0), rate = closeRate({ base: d.mkt.leads, closed: closedAll });
  // Bỏ cột DT đã nhận trên ảnh Zalo (anh Vũ 04/12/2026; trang web vẫn giữ). Dưới số new: số new theo POS.
  const teams = d.mkt.teams.slice(0, MAX_MKT).map((t): TheCell[] => {
    const r = closeRate({ base: t.leads, closed: t.closed }), x = vsPrev(t.leads, t.prevLeads), xt = vsText(x, num);
    return [{ t: t.name }, { t: t.cost ? money(t.cost) : '–' }, { t: money(t.newNet) }, tone(vsPrev(t.newNet, t.prevNewNet)), { t: num(t.leads), extra: { t: xt, tone: toneOf(x, xt) }, subs: leadsSplitLines(t.leadsByPos, SUB_CHARS) }, rateCell(r, t.leads)];
  });
  const sp = spRows(d).map((r): TheCell[] => { const rt = pct(r.closed, r.leads); return [spCell(r, spIcons), { t: r.cost ? money(r.cost) : '–' }, { t: num(r.leads) }, { t: num(r.closed) }, r.kh === SP_CHUA_RO ? { t: '–' } : rateCell(rt, r.leads)]; });
  const top = topMkt(d).map((p, i): TheCell[] => [{ t: `${i + 1}. ${p.name}` }, { t: p.team }, { t: p.cost ? money(p.cost) : '–' }, { t: money(p.newNet) }, { t: num(p.leads) }, rateCell(closeRate({ base: p.leads, closed: p.closed ?? 0 }), p.leads, 0)]);
  const c = coachMkt(d.mkt.people)[0];
  const legend = posLegend(d);
  return doc(d, {
    dept: 'Marketing', pill: 'Marketing', link: 'Marketing', b2: coachB2(coachMkt(d.mkt.people).length),
    notes: [
      mktLeadsNote(d),
      d.mkt.bySp && spPrior(d) && '* sản phẩm theo ngày gần nhất có chi phí (sheet hôm nay chưa về)',
      d.mkt.bySp && 'Số new chia theo sản phẩm marketer chạy (sheet CPQC), ước tính khi chạy nhiều sản phẩm. Đơn chốt: đơn New có món đó (đơn nhiều món tính từng món). Chưa rõ: chưa có dòng sheet hoặc tên không khớp.',
      `Ảnh 4/5. DT New: doanh thu đơn New. Số new: số điện thoại mới chia cho Sale; TL chốt = đơn New chốt ÷ số new. Chi phí "–": chưa có chi phí trên sheet. Đỏ: chốt dưới ${BOSS_CLOSE_RED}% (từ ${COACH_MIN_BASE} số new).${legend}`,
    ],
    sections: [
      { rows: [
        big('DT New', money(d.mkt.kpi.todayNet), [[...vsSegs(nv, vsText(nv), so), { t: ` · ${kpiLine(d.mkt.kpi)}` }]]),
        big('Số new', num(d.mkt.leads), [[...vsSegs(lv, vsText(lv, num), so), { t: ` · TL chốt ${rateText(rate)}` }], ...leadsSplitLines(d.mkt.leadsByPos, SUB_CHARS).map((t): TheSeg[] => [{ t }])]),
        big('Chi phí QC', d.mkt.cost ? money(d.mkt.cost) : '–', [[{ t: d.mkt.cost && d.mkt.kpi.todayNet ? `${rateText(pct(d.mkt.cost, d.mkt.kpi.todayNet), 0)} DT New` : 'chưa có chi phí' }]]),
        c ? { label: 'Cần kèm', value: [{ t: c.name, tone: 'dn' }], subs: [[{ t: `chốt ${rateText(c.rate, 0)} / ${num(c.leads)} số new` }]] } : { label: 'Cần kèm', value: [{ t: 'không có', tone: 'mut' }] },
      ] },
      theTable('Marketing theo team', ['Team MKT', 'Chi phí', 'DT New', `DT so ${pw}`, 'Số new', 'TL chốt'], teams),
      ...(d.mkt.bySp ? [theTable('TL chốt theo sản phẩm', ['Sản phẩm', 'Chi phí', 'Số new', 'Đơn chốt', 'TL chốt'], sp)] : []),
      theTable(`Top ${TOP} Marketing`, ['Marketer', 'Team', 'Chi phí', 'DT New', 'Số new', 'TL chốt'], top),
    ],
  });
}

/** Ảnh Vận đơn 17h (ý sếp 05/12/2026): số TỔNG CẢ THÁNG, đơn xuất đi từng dự án, chia Sale / CSKH theo người lên đơn. */
function shipMonthPage(d: BossData, b: ShipByPos): TheDoc {
  const hasOther = b.total.other > 0, first = `01/${d.day.slice(5, 7)}`;
  const line = (r: ShipPosRow, bold: boolean): TheCell[] => {
    const t: TheTone | undefined = bold ? 'a' : undefined;
    return [{ t: r.name, tone: t }, { t: num(r.sale), tone: t }, { t: num(r.cskh), tone: t }, ...(hasOther ? [{ t: num(r.other), tone: t }] : []), { t: num(r.total), tone: t }, { t: money(r.net), tone: t }];
  };
  const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
  const month = d.ship.month ?? [];
  const until = d.until ?? 'hết ngày';
  const red = (ret != null && ret >= BOSS_RETURN_RED) || (can != null && can >= BOSS_CANCEL_RED);
  return doc(d, {
    dept: `vận đơn tháng ${Number(d.day.slice(5, 7))}`, pill: 'Vận đơn', link: 'Vận đơn', b2: pageNo(d, 5),
    sub: `${d.title} · số TỔNG CẢ THÁNG, từ ${first} tới ${until} hôm nay · tất cả dự án`,
    notes: [shipOtherText(b), `Ảnh 5/5. Đơn xuất đi = đơn giao cho hãng vận chuyển lần đầu trong tháng (theo ngày chuyển đi), số riêng của Vận đơn, không cộng vào doanh thu. Sale / CSKH tính theo người lên đơn${hasOther ? '; Khác là người lên đơn không thuộc Sale hay CSKH' : ''}. Hoàn / Hủy (tháng): trên đơn đi của Sale từ ${first}. Bảng theo hãng: Đã nhận / Hoàn / Hủy là trạng thái hiện tại.`],
    sections: [
      { rows: [
        big('Đơn xuất đi (tháng)', num(b.total.total), [[{ t: `từ ${first}` }]]),
        big('DS chuyển đi (tháng)', money(b.total.net), [[{ t: `từ ${first}` }]]),
        big(`Hôm nay 0h–${until}`, num(d.ship.packed), [[{ t: 'đơn xuất đi' }]]),
        big('Hoàn / Hủy (tháng)', `${num(d.sale.returned)} / ${num(d.sale.cancelled)}`, [[{ t: `${rateText(ret)} / ${rateText(can)}`, ...(red ? { tone: 'dn' as const } : {}) }]], red),
      ] },
      theTable(`Theo dự án · từ ${first}`, ['Dự án', 'Sale', 'CSKH', ...(hasOther ? ['Khác'] : []), 'Tổng đơn', 'DS chuyển đi'], [...b.rows.map((r) => line(r, false)), line(b.total, true)]),
      ...(month.length ? [theTable(`Theo hãng · từ ${first}`, ['Hãng', 'Đơn xuất đi', 'Đã nhận', 'Hoàn', 'Hủy'], month.map((c): TheCell[] => [{ t: c.name }, { t: num(c.orders) }, { t: num(c.delivered) }, { t: num(c.returned) }, { t: num(c.cancelled) }]))] : []),
    ],
  });
}

function shipPage(d: BossData): TheDoc {
  if (d.ship.byPos) return shipMonthPage(d, d.ship.byPos);
  const list = carriers(d), total = list.reduce((a, c) => a + c.orders, 0);
  const netOf = new Map((d.ship.nets ?? []).map((x) => [x.name, x.net]));
  const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
  // Bảng tháng theo hãng (anh Vũ 01/12/2026). Số lưu cũ không có ship.month thì bỏ bảng.
  const month = d.ship.month ?? [];
  const monthFoot = month.length ? ' Bảng TỪ NGÀY 1 THEO HÃNG: đơn chuyển đi từ ngày 1 tới mốc này, mọi người lên đơn; Đã nhận / Hoàn / Hủy là trạng thái hiện tại của các đơn đó.' : '';
  return doc(d, {
    dept: 'vận đơn', pill: 'Vận đơn', link: 'Vận đơn', b2: pageNo(d, 5),
    notes: [`Ảnh 5/5. Đơn chuyển đi, Doanh số chuyển đi: đơn giao cho hãng vận chuyển trong ${d.range} (theo ngày chuyển đi, số riêng của Vận đơn, không cộng vào doanh thu). DS chuyển đi = doanh số chuyển đi. Hoàn / Hủy (tháng): trên đơn đi của Sale TỪ NGÀY 1 tới mốc này.${monthFoot}`],
    sections: [
      { rows: [
        big('Đơn chuyển đi', num(d.ship.packed), [[{ t: d.range }]]),
        big('DS chuyển đi', d.ship.net != null ? money(d.ship.net) : '–', [[{ t: d.range }]]),
        big('Hoàn (tháng)', num(d.sale.returned), [[{ t: `${rateText(ret)} · từ ngày 1` }]], ret != null && ret >= BOSS_RETURN_RED),
        big('Hủy (tháng)', num(d.sale.cancelled), [[{ t: `${rateText(can)} · từ ngày 1` }]], can != null && can >= BOSS_CANCEL_RED),
      ] },
      theTable('Theo hãng vận chuyển', ['Hãng', 'Đơn chuyển đi', 'Doanh số chuyển đi', 'Phần đơn'], list.map((c): TheCell[] => [{ t: c.name }, { t: num(c.orders) }, { t: netOf.has(c.name) ? money(netOf.get(c.name)!) : '–' }, { t: rateText(pct(c.orders, total), 0) }])),
      ...(month.length ? [theTable('Từ ngày 1 theo hãng', ['Hãng', 'Đơn chuyển đi', 'Đã nhận', 'Hoàn', 'Hủy'], month.map((c): TheCell[] => [{ t: c.name }, { t: num(c.orders) }, { t: num(c.delivered) }, { t: num(c.returned) }, { t: num(c.cancelled) }]))] : []),
    ],
  });
}

const PAGES: Record<BossPage, (d: BossData, spIcons?: Record<string, string>) => TheDoc> = { tong: overview, sale: salePage, cskh: cskhPage, mkt: mktPage, vandon: shipPage };
/** Dữ liệu thẻ của một ảnh sếp. */
export const bossDoc = (img: BossImage, spIcons?: Record<string, string>): TheDoc =>
  (img.page ? PAGES[img.page](img.data, spIcons) : img.part === 1 ? part1(img.data) : part2(img.data));
export const bossImageHeight = (img: BossImage) => theDocHeight(bossDoc(img), BOSS_IMAGE_WIDTH);

/** spIcons: ảnh sản phẩm { mã: data URI } (app/zalo-sp-icons.ts); thiếu mã nào thì dòng đó chỉ ghi mã chữ. */
export function BossImageView({ img, spIcons }: { img: BossImage; spIcons?: Record<string, string> }) {
  return <TheView doc={bossDoc(img, spIcons)} width={BOSS_IMAGE_WIDTH} />;
}
