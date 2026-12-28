// Danh mục con số của ảnh tự chọn (gói báo cáo Zalo từng người, plan 2026-12-07-bao-cao-tuy-chinh bước 1, 2; anh Vũ duyệt 09/12/2026).
// Mỗi con số lấy từ số ảnh sếp của mốc đó (BossData, lib/zalo/boss-data.ts), lọc theo phạm vi của gói trong bộ nhớ: không có câu đọc
// D1 nào ở đây. Phạm vi "Tất cả" ra đúng số ảnh sếp; thu hẹp theo POS / team / người thì cộng các ô người × POS (GoiCell).
// Chỗ số gốc không chia được theo một chiều (KPI theo POS, MKT theo POS, hoàn / hủy theo team) thì ảnh ghi rõ phạm vi thật của số đó.
// Phần này thuần (không đụng cloudflare:workers) để trình duyệt và test dùng chung.
import {
  BOSS_CANCEL_RED, BOSS_CLOSE_RED, BOSS_RETURN_RED, COACH_MIN_BASE, closeRate, coach, coachMkt, money, num, pct, prevWordOf, rateText, rateVsPrev, rateVsText, vsPrev, vsText,
  type BossData, type GoiCell, type PersonRow,
} from '@/lib/zalo/boss-report';
import { POS, posTenSo } from '@/lib/shared/report-model';
import { posCode as posCodeOf } from '@/lib/shared/pos-short';
import type { GoiScope } from '@/lib/zalo/goi/goi';

export type GoiGroup = { key: string; label: string; dept: 'sale' | 'cskh' | 'mkt' | 'vandon' | 'canhbao' };
export const GOI_GROUPS: GoiGroup[] = [
  { key: 'sale-tong', label: 'Sale · tổng của phạm vi', dept: 'sale' },
  { key: 'sale-bang', label: 'Sale · từng người, team, POS', dept: 'sale' },
  { key: 'cskh-tong', label: 'CSKH · tổng của phạm vi', dept: 'cskh' },
  { key: 'cskh-bang', label: 'CSKH · từng người, team, POS', dept: 'cskh' },
  { key: 'mkt', label: 'Marketing', dept: 'mkt' },
  { key: 'vandon', label: 'Vận đơn', dept: 'vandon' },
  { key: 'canhbao', label: 'Cảnh báo', dept: 'canhbao' },
];
export type GoiMetric = { code: string; label: string; group: string };
export const GOI_METRICS: GoiMetric[] = [
  { code: 'sale.dt', label: 'Doanh thu Sale', group: 'sale-tong' },
  { code: 'sale.so', label: 'So hôm qua', group: 'sale-tong' },
  { code: 'sale.don', label: 'Đơn chốt', group: 'sale-tong' },
  { code: 'sale.chia', label: 'Số được chia', group: 'sale-tong' },
  { code: 'sale.tl', label: 'TL chốt', group: 'sale-tong' },
  { code: 'sale.kpi', label: 'KPI tháng', group: 'sale-tong' },
  { code: 'sale.hoan', label: 'Hoàn % (tháng)', group: 'sale-tong' },
  { code: 'sale.huy', label: 'Hủy % (tháng)', group: 'sale-tong' },
  { code: 'sale.nguoi', label: 'Bảng theo người', group: 'sale-bang' },
  { code: 'sale.top', label: 'Top 5', group: 'sale-bang' },
  { code: 'sale.kem', label: 'Cần kèm', group: 'sale-bang' },
  { code: 'sale.team', label: 'Bảng theo team', group: 'sale-bang' },
  { code: 'sale.pos', label: 'Bảng theo POS', group: 'sale-bang' },
  { code: 'cskh.dt', label: 'Doanh thu CSKH', group: 'cskh-tong' },
  { code: 'cskh.so', label: 'So hôm qua', group: 'cskh-tong' },
  { code: 'cskh.don', label: 'Đơn chốt', group: 'cskh-tong' },
  { code: 'cskh.tb', label: 'TB đơn', group: 'cskh-tong' },
  { code: 'cskh.kpi', label: 'KPI tháng', group: 'cskh-tong' },
  { code: 'cskh.nguoi', label: 'Bảng theo người', group: 'cskh-bang' },
  { code: 'cskh.top', label: 'Top 5', group: 'cskh-bang' },
  { code: 'cskh.team', label: 'Bảng theo team', group: 'cskh-bang' },
  { code: 'cskh.pos', label: 'Bảng theo POS', group: 'cskh-bang' },
  { code: 'mkt.dt', label: 'DT New', group: 'mkt' },
  { code: 'mkt.so', label: 'Số new', group: 'mkt' },
  { code: 'mkt.tl', label: 'TL chốt MKT', group: 'mkt' },
  { code: 'mkt.cp', label: 'Chi phí QC', group: 'mkt' },
  { code: 'mkt.cpdt', label: '% chi phí / DT New', group: 'mkt' },
  { code: 'mkt.team', label: 'Bảng theo team MKT', group: 'mkt' },
  { code: 'mkt.top', label: 'Top 5 marketer', group: 'mkt' },
  { code: 'mkt.kem', label: 'Cần kèm MKT', group: 'mkt' },
  { code: 'vd.don', label: 'Đơn chuyển đi', group: 'vandon' },
  { code: 'vd.ds', label: 'Doanh số chuyển đi', group: 'vandon' },
  { code: 'vd.hang', label: 'Theo hãng', group: 'vandon' },
  { code: 'vd.duan', label: 'Theo dự án (tháng)', group: 'vandon' },
  { code: 'canh.tl', get label() { return `TL chốt dưới ${BOSS_CLOSE_RED}%`; }, group: 'canhbao' },
  { code: 'canh.hoan', get label() { return `Hoàn từ ${BOSS_RETURN_RED}%`; }, group: 'canhbao' },
  { code: 'canh.huy', get label() { return `Hủy từ ${BOSS_CANCEL_RED}%`; }, group: 'canhbao' },
];
export const METRIC_CODES: ReadonlySet<string> = new Set(GOI_METRICS.map((m) => m.code));
export const metricLabel = (code: string) => GOI_METRICS.find((m) => m.code === code)?.label ?? code;

/** Mẫu nhanh (plan mục 5): bấm mẫu rồi sửa. "Sếp (5 ảnh)" không ở đây: đó là bộ ảnh sếp có sẵn trong gói. */
export const GOI_TEMPLATES: { key: string; label: string; dept: GoiScope['dept']; metrics: string[] }[] = [
  { key: 'mentor', label: 'Mentor team', dept: 'sale', metrics: ['sale.dt', 'sale.so', 'sale.tl', 'sale.kpi', 'sale.nguoi', 'sale.kem', 'canh.tl'] },
  { key: 'leader-sale', label: 'Leader Sale', dept: 'sale', metrics: ['sale.dt', 'sale.so', 'sale.don', 'sale.chia', 'sale.tl', 'sale.kpi', 'sale.nguoi', 'sale.kem', 'canh.tl'] },
  { key: 'leader-cskh', label: 'Leader CSKH', dept: 'cskh', metrics: ['cskh.dt', 'cskh.so', 'cskh.don', 'cskh.tb', 'cskh.kpi', 'cskh.nguoi'] },
  { key: 'mkt', label: 'Marketing', dept: 'mkt', metrics: ['mkt.dt', 'mkt.so', 'mkt.tl', 'mkt.cp', 'mkt.cpdt', 'mkt.team', 'mkt.kem'] },
];

/** Chỗ mở khi bấm vào con số trên thẻ trong app (lib/zalo/the-team.ts): trang app và bộ lọc; thang = từ ngày 1. Ảnh không dùng. */
export type GoiRef = { host: string; q?: Record<string, string | undefined>; thang?: true };
export type GoiText = { t: string; red?: boolean; tone?: 'good' | 'bad' | 'muted'; ref?: GoiRef };
export type GoiTile = { label: string; value: string; lines: GoiText[]; red?: boolean; ref?: GoiRef };
export type GoiBlock = { dept?: 'sale' | 'cskh' | 'mkt' | 'vandon' | 'canhbao' } & (
  | { kind: 'tiles'; tiles: GoiTile[] }
  /** con: số dòng bị cắt vì quá dài. */
  | { kind: 'table'; title: string; head: string[]; widths: number[]; rows: GoiText[][]; textCols?: number[]; con?: number }
  | { kind: 'note'; text: string; bad?: boolean; head?: boolean; ref?: GoiRef });
export type GoiBlockDept = 'sale' | 'cskh' | 'mkt' | 'vandon' | 'canhbao';
export type GoiReport = { kind: 'goi'; title: string; sub: string; blocks: GoiBlock[]; foot: string[]; page?: string };

const posName = (id: string) => POS.find((p) => p.id === id)?.name ?? id;
/** Mã POS theo tên trên báo cáo (nhận cả tên cũ). */
export const posOfName = (name: string | undefined) => (name ? POS.find((p) => posTenSo(p).includes(name))?.id : undefined);
const toneOf = (v: number | null, text: string): GoiText['tone'] => (v == null || text === '–' || text === '0' || text === '+0,0%' ? 'muted' : v > 0 ? 'good' : 'bad');
const vsCell = (v: number | null, fmt?: (n: number) => string): GoiText => { const t = vsText(v, fmt); return { t, tone: toneOf(v, t) }; };
const redRate = (r: number | null, base: number) => r != null && base >= COACH_MIN_BASE && r < BOSS_CLOSE_RED;
const aov = (net: number, n: number) => (n ? `${num(net / n / 1000)}k` : '–');
const MAX_ROWS = 15, TOP = 5;
/** Mã hãng của trang chi tiết hãng. */
export const maHang = (ten: string) => (ten === 'Viettel Post' ? 'VTP' : ten === 'Shopee Express' ? 'SPX' : ten);

type Agg = { net: number; orders: number; month: number; prev: number; base: number; closed: number };
const zero = (): Agg => ({ net: 0, orders: 0, month: 0, prev: 0, base: 0, closed: 0 });
const add = (a: Agg, c: Agg) => { a.net += c.net; a.orders += c.orders; a.month += c.month; a.prev += c.prev; a.base += c.base; a.closed += c.closed; return a; };
const groupBy = (cells: GoiCell[], key: (c: GoiCell) => string, name: (c: GoiCell) => string) => {
  const m = new Map<string, Agg & { key: string; name: string; team: string }>();
  for (const c of cells) { const k = key(c); const x = m.get(k) ?? { ...zero(), key: k, name: name(c), team: c.team }; add(x, c); m.set(k, x); }
  return [...m.values()].sort((a, b) => b.net - a.net);
};

/** Người Sale trong phạm vi để xét "Cần kèm", cảnh báo: ai bị ẩn tên ở báo cáo sếp thì cũng không nêu tên ở gói riêng. */
const saleKem = (d: BossData, people: ReturnType<typeof groupBy>): PersonRow[] => {
  const an = new Set(d.sale.people.filter((p) => p.an).map((p) => p.id));
  return people.map((p) => ({ id: p.key, name: p.name, team: p.team, net: p.net, orders: p.orders, base: p.base, closed: p.closed, ...(an.has(p.key) ? { an: true as const } : {}) }));
};

/** Ô của bộ phận nằm trong phạm vi: POS (rỗng = mọi POS) và team / người (cả hai rỗng = cả bộ phận). */
export function scopeCells(cells: GoiCell[], scope: Pick<GoiScope, 'pos' | 'teams' | 'people'>) {
  const teams = new Set(scope.teams.map((t) => t.id)), people = new Set(scope.people.map((p) => p.id));
  const who = teams.size || people.size;
  return cells.filter((c) => (!scope.pos.length || scope.pos.includes(c.pos)) && (!who || teams.has(c.teamId) || people.has(c.id)));
}
const narrowed = (s: Pick<GoiScope, 'pos' | 'teams' | 'people'>) => !!(s.pos.length || s.teams.length || s.people.length);
const whoNarrowed = (s: Pick<GoiScope, 'teams' | 'people'>) => !!(s.teams.length || s.people.length);
/** Gói xem cả công ty: không lọc team, không lọc người, POS để trống hoặc chọn đủ mọi POS. Thẻ riêng của gói như vậy cùng số với thẻ báo cáo theo giờ
 *  của cùng bot, nên người nhận trong app không nhận hai thẻ một lượt (lib/zalo/gop-gui.ts, 23/12/2026). */
export const caCongTy = (s: Pick<GoiScope, 'pos' | 'teams' | 'people'>) => !whoNarrowed(s) && (!s.pos.length || POS.every((p) => s.pos.includes(p.id)));

/** Chữ phạm vi trên ảnh: "Team X, Sale 01 · POS MGT - DOXY TYLO" / "cả bộ phận · mọi POS". */
export function scopeLabel(s: Pick<GoiScope, 'pos' | 'teams' | 'people'>) {
  const who = [...s.teams.map((t) => t.name), ...s.people.map((p) => p.name)];
  return `${who.length ? who.join(', ') : 'cả bộ phận'} · ${s.pos.length ? `POS ${s.pos.map(posName).join(', ')}` : 'mọi POS'}`;
}

/** Tổng Sale / CSKH của phạm vi. Phạm vi "Tất cả": đúng ô tổng của ảnh sếp. Thu hẹp: cộng ô người × POS (số lưu cũ không có ô thì null). */
function deptTotal(d: BossData, dept: 'sale' | 'cskh', scope: GoiScope): (Agg & { prevBase: number | null; prevClosed: number | null }) | null {
  const x = d[dept];
  if (!narrowed(scope)) return { net: x.kpi.todayNet, orders: dept === 'sale' ? (x.byPos ?? []).reduce((a, p) => a + p.orders, 0) : d.cskh.orders, month: x.kpi.monthNet, prev: x.prevNet ?? 0, base: x.base, closed: x.closed, prevBase: x.prevBase, prevClosed: x.prevClosed };
  if (!x.cells) return null;
  const a = scopeCells(x.cells, scope).reduce((acc, c) => add(acc, c), zero());
  // TL chốt so hôm qua chỉ có theo POS (không theo người): chỉ lọc POS thì cộng dòng POS, có lọc người / team thì không so.
  let prevBase: number | null = null, prevClosed: number | null = null;
  if (!whoNarrowed(scope) && dept === 'sale') {
    const names = new Set(scope.pos.map(posName));
    const rows = (d.sale.byPos ?? []).filter((p) => names.has(p.name));
    prevBase = rows.reduce((s, p) => s + p.prevBase, 0); prevClosed = rows.reduce((s, p) => s + p.prevClosed, 0);
  }
  return { ...a, prevBase, prevClosed };
}

/** KPI tháng của phạm vi: cả bộ phận; team (không lọc POS) = cộng KPI hàng team; người = KPI tài khoản. Lọc POS thì không có (KPI không chia theo POS). */
function kpiOf(d: BossData, dept: 'sale' | 'cskh', scope: GoiScope, monthNet: number): { goal: number; monthNet: number } | null {
  const x = d[dept];
  if (!narrowed(scope)) return x.kpi.goal ? { goal: x.kpi.goal, monthNet: x.kpi.monthNet } : null;
  if (scope.pos.length) return null;
  let goal = 0;
  for (const t of scope.teams) goal += x.teams.find((r) => r.name === t.name)?.goal ?? 0;
  for (const p of scope.people) goal += x.goals?.[p.id] ?? 0;
  return goal > 0 ? { goal, monthNet } : null;
}
const kpiTile = (k: { goal: number; monthNet: number } | null, label: string, why: string): GoiTile => k
  ? { label, value: rateText(pct(k.monthNet, k.goal), 0), lines: [{ t: `${money(k.monthNet)}/${money(k.goal)}` }, { t: `còn ${money(Math.max(0, k.goal - k.monthNet))}` }] }
  : { label, value: '–', lines: [{ t: why, tone: 'muted' }] };

/** Ảnh tự chọn của một gói từ số ảnh sếp của mốc đó. Không chọn con số nào thì null. toiDa: số dòng tối đa mỗi bảng (thẻ trong app dài hơn ảnh). */
export function buildGoiReport(d: BossData, scope: GoiScope, metrics: readonly string[], toiDa = MAX_ROWS): GoiReport | null {
  const on = new Set(metrics.filter((m) => METRIC_CODES.has(m)));
  if (!on.size) return null;
  const pw = prevWordOf(d), so = `so ${pw}`;
  const blocks: GoiBlock[] = [], foot: string[] = [];
  // Mỗi khối ghi bộ phận của nó: trang chỉ có khối Vận đơn mang tiêu đề "Báo cáo bộ phận Vận đơn" (sếp 13/12/2026, lib/zalo/goi/trang.ts).
  let cur: GoiBlockDept | undefined;
  const put = (b: GoiBlock) => blocks.push({ ...b, dept: cur });
  const tiles: GoiTile[] = [];
  const flush = () => { while (tiles.length) put({ kind: 'tiles', tiles: tiles.splice(0, 3) }); };
  const noCells = (dept: 'sale' | 'cskh') => narrowed(scope) && !d[dept].cells;
  const label = scopeLabel(scope);
  const mu = (n: number) => (n > toiDa ? { con: n - toiDa } : {});
  // Gói một POS thì chỗ mở cũng lọc POS đó; app chỉ lọc được một POS nên gói nhiều POS mở mọi POS.
  const pos1 = scope.pos.length === 1 ? scope.pos[0] : undefined;
  const nv = (id: string | undefined, dept: 'sale' | 'cskh' | 'mkt'): GoiRef | undefined => (id ? { host: 'nhan-vien', q: { id, dept, pos: pos1 } } : undefined);
  const doi = (id: string | undefined, dept: 'sale' | 'cskh'): GoiRef => (id && id !== '~' ? { host: 'sale-team', q: { team: id, dept, pos: pos1 } } : { host: dept, q: { pos: pos1 } });
  const donSale = (group: 'di-hoan' | 'di-huy'): GoiRef => ({ host: 'don', q: { group, basis: 'confirmed', team: 'sale' }, thang: true });
  /** Ô tổng: gói đúng một người mở người đó, đúng một team mở team đó, còn lại mở trang bộ phận. */
  const tong = (dept: 'sale' | 'cskh'): GoiRef => (scope.people.length === 1 && !scope.teams.length ? nv(scope.people[0].id, dept)! : doi(scope.teams.length === 1 && !scope.people.length ? scope.teams[0].id : undefined, dept));

  for (const dept of ['sale', 'cskh'] as const) {
    const has = (k: string) => on.has(`${dept}.${k}`);
    if (![...on].some((m) => m.startsWith(`${dept}.`))) continue;
    cur = dept;
    const name = dept === 'sale' ? 'SALE' : 'CSKH';
    if (noCells(dept)) { put({ kind: 'note', text: `${name}: số lưu của mốc này chưa có chi tiết theo người × POS, chưa lọc được phạm vi.`, bad: true }); continue; }
    const t = deptTotal(d, dept, scope)!;
    if (has('dt') || has('so')) {
      const v = vsPrev(t.net, t.prev);
      tiles.push({ label: `DOANH THU ${name}`, value: money(t.net), lines: has('so') ? [{ t: `${vsText(v)} ${so}`, tone: toneOf(v, vsText(v)) }] : [], ref: tong(dept) });
    }
    if (has('don')) tiles.push({ label: 'ĐƠN CHỐT', value: num(t.orders), lines: [], ref: tong(dept) });
    if (dept === 'sale' && has('chia')) tiles.push({ label: 'SỐ ĐƯỢC CHIA', value: num(t.base), lines: [{ t: 'đơn lên trong khoảng giờ' }], ref: tong(dept) });
    if (dept === 'sale' && has('tl')) {
      const r = closeRate(t), lines: GoiText[] = [{ t: `${num(Math.min(t.base, t.closed))}/${num(t.base)} số đã chốt` }];
      if (t.prevBase != null) { const x = rateVsPrev({ base: t.base, closed: t.closed, prevBase: t.prevBase, prevClosed: t.prevClosed ?? 0 }); lines.unshift({ t: `${rateVsText(x)} ${so}`, tone: toneOf(x, rateVsText(x)) }); }
      tiles.push({ label: 'TỈ LỆ CHỐT', value: rateText(r), lines, red: redRate(r, t.base), ref: tong(dept) });
    }
    if (dept === 'cskh' && has('tb')) tiles.push({ label: 'TB ĐƠN', value: aov(t.net, t.orders), lines: [{ t: 'doanh thu ÷ đơn' }], ref: tong(dept) });
    if (has('kpi')) tiles.push({ ...kpiTile(kpiOf(d, dept, scope, t.month), 'KPI THÁNG', scope.pos.length ? 'KPI không chia theo POS' : 'chưa đặt KPI'), ref: { ...tong(dept), thang: true } });
    if (dept === 'sale' && (has('hoan') || has('huy'))) {
      const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
      if (has('hoan')) tiles.push({ label: 'HOÀN (THÁNG)', value: rateText(ret), lines: [{ t: `${num(d.sale.returned)}/${num(d.sale.packed)} đơn đi` }, { t: 'cả bộ phận Sale, từ ngày 1' }], red: ret != null && ret >= BOSS_RETURN_RED, ref: donSale('di-hoan') });
      if (has('huy')) tiles.push({ label: 'HỦY (THÁNG)', value: rateText(can), lines: [{ t: `${num(d.sale.cancelled)}/${num(d.sale.packed)} đơn đi` }, { t: 'cả bộ phận Sale, từ ngày 1' }], red: can != null && can >= BOSS_CANCEL_RED, ref: donSale('di-huy') });
    }
    flush();
    const cells = d[dept].cells ? scopeCells(d[dept].cells!, scope) : null;
    const people = cells ? groupBy(cells, (c) => c.id, (c) => c.name)
      : d[dept].people.map((p) => ({ ...zero(), key: p.id ?? '', name: p.name, team: p.team, net: p.net, orders: p.orders, base: p.base, closed: p.closed })).sort((a, b) => b.net - a.net);
    const personRows = (list: typeof people, numbered: boolean): GoiText[][] => list.map((p, i) => {
      const r = closeRate(p), name = numbered ? `${i + 1}. ${p.name}` : p.name;
      const dau: GoiText = { t: name, ref: nv(p.key, dept) };
      return dept === 'sale'
        ? [dau, { t: p.team }, { t: money(p.net) }, { t: num(p.orders) }, { t: num(p.base) }, { t: rateText(r, 0), red: redRate(r, p.base) }]
        : [dau, { t: p.team }, { t: money(p.net) }, { t: num(p.orders) }, { t: aov(p.net, p.orders) }];
    });
    const head = dept === 'sale' ? ['Nhân viên', 'Team', 'Doanh thu', 'Đơn', 'Số chia', 'TL chốt'] : ['Nhân viên', 'Team', 'Doanh thu', 'Đơn', 'TB đơn'];
    const widths = dept === 'sale' ? [28, 22, 15, 10, 12, 13] : [32, 24, 16, 12, 16];
    if (has('nguoi')) put({ kind: 'table', title: `${name} THEO NGƯỜI`, head, widths, rows: personRows(people.slice(0, toiDa), false), textCols: [0, 1], ...mu(people.length) });
    if (has('top')) put({ kind: 'table', title: `TOP ${TOP} ${name}`, head, widths, rows: personRows(people.slice(0, TOP), true), textCols: [0, 1] });
    if (dept === 'sale' && has('kem')) {
      const c = coach(saleKem(d, people))[0];
      put({ kind: 'note', text: c ? `Cần kèm: ${c.name} · chốt ${rateText(c.rate, 0)} / ${num(c.base)} số` : 'Cần kèm: không có', bad: !!c, ref: nv(c?.id, 'sale') });
    }
    if (has('team')) {
      const teams = cells ? groupBy(cells, (c) => c.teamId || '~', (c) => c.team) : d[dept].teams.map((t) => ({ ...zero(), key: '~', name: t.name, team: t.name, net: t.net, orders: t.orders, base: t.base, closed: t.closed, month: t.monthNet }));
      const goalOf = (n: string) => (scope.pos.length ? null : d[dept].teams.find((t) => t.name === n)?.goal ?? null);
      const rows: GoiText[][] = teams.slice(0, toiDa).map((t) => {
        const r = closeRate(t), g = goalOf(t.name), k: GoiText = { t: g ? rateText(pct(t.month, g), 0) : '–' }, dau: GoiText = { t: t.name, ref: doi(t.key, dept) };
        return dept === 'sale' ? [dau, { t: money(t.net) }, { t: num(t.orders) }, { t: num(t.base) }, { t: rateText(r), red: redRate(r, t.base) }, k]
          : [dau, { t: money(t.net) }, { t: num(t.orders) }, { t: aov(t.net, t.orders) }, k];
      });
      put({ kind: 'table', title: `${name} THEO TEAM`, head: dept === 'sale' ? ['Team', 'Doanh thu', 'Đơn', 'Số chia', 'TL chốt', 'KPI tháng'] : ['Team', 'Doanh thu', 'Đơn', 'TB đơn', 'KPI tháng'],
        widths: dept === 'sale' ? [32, 16, 10, 13, 14, 15] : [36, 18, 12, 16, 18], rows, ...mu(teams.length) });
    }
    if (has('pos')) {
      const byPos = cells ? groupBy(cells, (c) => c.pos, (c) => posName(c.pos)) : (d[dept].byPos ?? []).map((p) => ({ ...zero(), key: posOfName(p.name) ?? '', name: p.name, team: '', net: p.net, orders: p.orders, prev: p.prevNet, base: 'base' in p ? Number(p.base) : 0, closed: 'closed' in p ? Number(p.closed) : 0 }));
      const rows: GoiText[][] = byPos.slice(0, toiDa).map((p) => {
        const r = closeRate(p), dau: GoiText = { t: p.name, ref: { host: dept, q: { pos: p.key || undefined } } };
        return dept === 'sale' ? [dau, { t: money(p.net) }, vsCell(vsPrev(p.net, p.prev)), { t: num(p.orders) }, { t: rateText(r), red: redRate(r, p.base) }]
          : [dau, { t: money(p.net) }, vsCell(vsPrev(p.net, p.prev)), { t: num(p.orders) }, { t: aov(p.net, p.orders) }];
      });
      put({ kind: 'table', title: `${name} THEO POS`, head: dept === 'sale' ? ['POS', 'Doanh thu', `So ${pw}`, 'Đơn', 'TL chốt'] : ['POS', 'Doanh thu', `So ${pw}`, 'Đơn', 'TB đơn'],
        widths: [36, 17, 17, 12, 18], rows, ...mu(byPos.length) });
    }
  }
  if (on.has('sale.tl') || on.has('sale.chia') || on.has('sale.nguoi') || on.has('sale.top')) foot.push('TL chốt Sale = đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số được chia).');
  if (on.has('sale.kpi') || on.has('cskh.kpi')) foot.push('KPI tháng: đã đạt từ ngày 1 ÷ KPI tháng (KPI đặt theo người / team, không chia theo POS).');

  // Marketing: số theo team MKT và marketer (mọi POS); lọc POS chỉ áp cho Số new (đếm theo từng POS).
  if ([...on].some((m) => m.startsWith('mkt.'))) {
    flush(); cur = 'mkt';
    const mktRef: GoiRef = { host: 'mkt', q: { pos: pos1 } };
    const names = new Set(scope.teams.map((t) => t.name)), ids = new Set(scope.people.map((p) => p.id)), pnames = new Set(scope.people.map((p) => p.name));
    const teamRows = names.size || ids.size ? d.mkt.teams.filter((t) => names.has(t.name)) : d.mkt.teams;
    const people = names.size || ids.size ? d.mkt.people.filter((p) => names.has(p.team) || (p.id ? ids.has(p.id) : pnames.has(p.name))) : d.mkt.people;
    const whole = !names.size && !ids.size;
    const dt = whole ? d.mkt.kpi.todayNet : (names.size ? teamRows.reduce((a, t) => a + t.newNet, 0) : 0) + people.filter((p) => !names.has(p.team)).reduce((a, p) => a + p.newNet, 0);
    const prevDt = whole ? d.mkt.prevNewNet ?? 0 : teamRows.reduce((a, t) => a + (t.prevNewNet ?? 0), 0);
    const posCodes = new Set(scope.pos.map((id) => POS.find((p) => p.id === id)?.id ?? id));
    const posLeads = scope.pos.length && whole ? (d.mkt.leadsByPos ?? []).filter((r) => [...posCodes].some((id) => posCodeOf(id) === r.code)).reduce((a, r) => a + r.n, 0) : null;
    const leads = posLeads ?? (whole ? d.mkt.leads : (names.size ? teamRows.reduce((a, t) => a + t.leads, 0) : 0) + people.filter((p) => !names.has(p.team)).reduce((a, p) => a + p.leads, 0));
    const closed = whole ? d.mkt.teams.reduce((a, t) => a + t.closed, 0) : (names.size ? teamRows.reduce((a, t) => a + t.closed, 0) : 0) + people.filter((p) => !names.has(p.team)).reduce((a, p) => a + (p.closed ?? 0), 0);
    const cost = whole ? d.mkt.cost : (names.size ? teamRows.reduce((a, t) => a + t.cost, 0) : 0) + people.filter((p) => !names.has(p.team)).reduce((a, p) => a + p.cost, 0);
    if (on.has('mkt.dt')) { const v = whole || names.size ? vsPrev(dt, prevDt) : null; tiles.push({ label: 'DT NEW', value: money(dt), lines: whole || names.size ? [{ t: `${vsText(v)} ${so}`, tone: toneOf(v, vsText(v)) }] : [], ref: mktRef }); }
    if (on.has('mkt.so')) tiles.push({ label: 'SỐ NEW', value: num(leads), lines: posLeads != null ? [{ t: `POS đã chọn` }] : [], ref: mktRef });
    if (on.has('mkt.tl')) { const r = closeRate({ base: leads, closed }); tiles.push({ label: 'TL CHỐT MKT', value: posLeads != null ? '–' : rateText(r), lines: [{ t: posLeads != null ? 'không chia theo POS' : `${num(closed)} đơn New / ${num(leads)} số` }], red: posLeads == null && redRate(r, leads), ref: mktRef }); }
    if (on.has('mkt.cp')) tiles.push({ label: 'CHI PHÍ QC', value: cost ? money(cost) : '–', lines: [{ t: cost ? 'theo sheet chi phí' : 'chưa có chi phí' }], ref: mktRef });
    if (on.has('mkt.cpdt')) tiles.push({ label: '% CHI PHÍ / DT NEW', value: cost && dt ? rateText(pct(cost, dt), 0) : '–', lines: [{ t: 'chi phí QC ÷ DT New' }], ref: mktRef });
    flush();
    if (on.has('mkt.team')) put({ kind: 'table', title: 'MARKETING THEO TEAM', head: ['Team MKT', 'Chi phí', 'DT New', `So ${pw}`, 'Số new', 'TL chốt'], widths: [26, 13, 14, 16, 14, 17],
      ...mu(teamRows.length), rows: teamRows.slice(0, toiDa).map((t) => { const r = closeRate({ base: t.leads, closed: t.closed }); return [{ t: t.name, ref: mktRef }, { t: t.cost ? money(t.cost) : '–' }, { t: money(t.newNet) }, vsCell(vsPrev(t.newNet, t.prevNewNet)), { t: num(t.leads) }, { t: rateText(r), red: redRate(r, t.leads) }]; }) });
    if (on.has('mkt.top')) put({ kind: 'table', title: `TOP ${TOP} MARKETING`, head: ['Marketer', 'Team', 'Chi phí', 'DT New', 'Số new', 'TL chốt'], widths: [34, 20, 12, 12, 10, 12], textCols: [0, 1],
      rows: [...people].sort((a, b) => b.newNet - a.newNet).slice(0, TOP).map((p, i) => { const r = closeRate({ base: p.leads, closed: p.closed ?? 0 }); return [{ t: `${i + 1}. ${p.name}`, ref: nv(p.id, 'mkt') }, { t: p.team }, { t: p.cost ? money(p.cost) : '–' }, { t: money(p.newNet) }, { t: num(p.leads) }, { t: rateText(r, 0), red: redRate(r, p.leads) }]; }) });
    if (on.has('mkt.kem')) { const c = coachMkt(people)[0]; put({ kind: 'note', text: c ? `Cần kèm MKT: ${c.name} · chốt ${rateText(c.rate, 0)} / ${num(c.leads)} số new` : 'Cần kèm MKT: không có', bad: !!c, ref: nv(c?.id, 'mkt') }); }
    foot.push(`Marketing: số new = SĐT mới chia cho Sale; TL chốt = đơn New chốt ÷ số new.${scope.pos.length ? ' Số MKT (trừ Số new) tính mọi POS.' : ''} Cộng số new các team có thể lớn hơn tổng (một SĐT về từ nhiều team).`);
  }

  // Vận đơn: số trong khoảng giờ là mọi dự án; bảng theo dự án lọc theo POS đã chọn.
  if ([...on].some((m) => m.startsWith('vd.'))) {
    flush(); cur = 'vandon';
    if (on.has('vd.don')) tiles.push({ label: 'ĐƠN CHUYỂN ĐI', value: num(d.ship.packed), lines: [{ t: d.range }, { t: 'mọi dự án' }], ref: { host: 'van-don' } });
    if (on.has('vd.ds')) tiles.push({ label: 'DOANH SỐ CHUYỂN ĐI', value: d.ship.net != null ? money(d.ship.net) : '–', lines: [{ t: d.range }, { t: 'mọi dự án' }], ref: { host: 'van-don' } });
    flush();
    if (on.has('vd.hang')) {
      const list = [{ name: 'Viettel Post', orders: d.ship.vtp }, { name: 'Shopee Express', orders: d.ship.spx }, ...(d.ship.others ?? [])].filter((c) => c.orders > 0);
      const nets = new Map((d.ship.nets ?? []).map((x) => [x.name, x.net]));
      put({ kind: 'table', title: 'THEO HÃNG VẬN CHUYỂN', head: ['Hãng', 'Đơn chuyển đi', 'Doanh số chuyển đi'], widths: [40, 28, 32], rows: list.map((c) => [{ t: c.name, ref: { host: 'hang', q: { ma: maHang(c.name) } } }, { t: num(c.orders) }, { t: nets.has(c.name) ? money(nets.get(c.name)!) : '–' }]) });
    }
    if (on.has('vd.duan')) {
      const names = new Set(scope.pos.map(posName));
      const rows = (d.ship.byPos?.rows ?? []).filter((r) => !names.size || names.has(r.name));
      put({ kind: 'table', title: 'ĐƠN XUẤT ĐI THEO DỰ ÁN · TỪ NGÀY 1', head: ['Dự án', 'Sale', 'CSKH', 'Tổng đơn', 'DS chuyển đi'], widths: [34, 15, 15, 16, 20],
        rows: rows.map((r) => [{ t: r.name, ref: { host: 'van-don', q: { pos: posOfName(r.name) }, thang: true } }, { t: num(r.sale) }, { t: num(r.cskh) }, { t: num(r.total) }, { t: money(r.net) }]) });
    }
    foot.push('Đơn chuyển đi, Doanh số chuyển đi: đơn giao cho hãng vận chuyển (theo ngày chuyển đi), số riêng của Vận đơn, không cộng vào doanh thu.');
  }

  // Cảnh báo trong phạm vi.
  if (on.has('canh.tl') || on.has('canh.hoan') || on.has('canh.huy')) {
    flush(); cur = 'canhbao';
    const w: { t: string; ref?: GoiRef }[] = [];
    if (on.has('canh.tl')) {
      const cells = d.sale.cells ? scopeCells(d.sale.cells, scope) : null;
      if (cells && whoNarrowed(scope)) {
        for (const t of groupBy(cells, (c) => c.teamId || '~', (c) => c.team)) { const r = closeRate(t); if (redRate(r, t.base)) w.push({ t: `Sale ${t.name}: chốt ${rateText(r)} trên ${num(t.base)} số (dưới ${BOSS_CLOSE_RED}%)`, ref: doi(t.key, 'sale') }); }
      } else {
        const names = new Set(scope.pos.map(posName));
        for (const p of d.sale.byPos ?? []) { const r = closeRate(p); if ((!names.size || names.has(p.name)) && redRate(r, p.base)) w.push({ t: `Sale ${p.name}: chốt ${rateText(r)} (dưới ${BOSS_CLOSE_RED}%)`, ref: { host: 'sale', q: { pos: posOfName(p.name) } } }); }
      }
      const people = cells ? saleKem(d, groupBy(cells, (c) => c.id, (c) => c.name)) : d.sale.people;
      for (const p of coach(people).slice(0, 3)) w.push({ t: `Sale ${p.name} (${p.team}): chốt ${rateText(p.rate, 0)} trên ${num(p.base)} số`, ref: nv(p.id, 'sale') });
    }
    const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
    if (on.has('canh.hoan') && ret != null && ret >= BOSS_RETURN_RED) w.push({ t: `Sale: hoàn ${rateText(ret)} trên đơn đi tháng này (cả bộ phận)`, ref: donSale('di-hoan') });
    if (on.has('canh.huy') && can != null && can >= BOSS_CANCEL_RED) w.push({ t: `Sale: hủy ${rateText(can)} trên đơn đi tháng này (cả bộ phận)`, ref: donSale('di-huy') });
    put({ kind: 'note', text: 'CẢNH BÁO', head: true });
    for (const x of (w.length ? w : [{ t: 'Không có cảnh báo trong phạm vi', ref: undefined }]).slice(0, 8)) put({ kind: 'note', text: x.t, bad: !!w.length, ref: x.ref });
  }
  flush();
  foot.push(`So ${pw}: cùng khoảng giờ hôm qua (ảnh trọn ngày: trọn ngày trước). Doanh thu theo ngày tạo đơn, đã chốt là chốt. Phạm vi: ${label}.`);
  return { kind: 'goi', title: `MEGATECH · ${scope.dept === 'all' ? 'Báo cáo riêng' : DEPT_TITLE[scope.dept]}`, sub: `${d.title} · ${d.range} · ${label}`, blocks, foot };
}
const DEPT_TITLE: Record<Exclude<GoiScope['dept'], 'all'>, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing', vandon: 'Báo cáo bộ phận Vận đơn' };

/** Tin chữ (kiểu gửi "Chữ" / "Cả hai", và bản chữ kèm ảnh). */
export function goiText(r: GoiReport) {
  const out = [`📊 ${r.title}`, r.sub];
  for (const b of r.blocks) {
    if (b.kind === 'tiles') for (const t of b.tiles) out.push(`${t.label[0]}${t.label.slice(1).toLowerCase()}: ${t.value}${t.lines.length ? ` (${t.lines.map((l) => l.t).join(', ')})` : ''}`);
    else if (b.kind === 'note') out.push(b.head ? `${b.text}:` : b.bad ? `⚠️ ${b.text}` : b.text);
    else { out.push(`${b.title}:`); for (const row of b.rows.slice(0, 8)) out.push(`• ${row.map((c) => c.t).join(' · ')}`); }
  }
  return out.join('\n').slice(0, 2000);
}
