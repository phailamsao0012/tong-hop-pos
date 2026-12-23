// Báo cáo sếp dạng thẻ số cho app (anh Vũ 22/12/2026: "báo cáo giờ t không muốn là ảnh, muốn là những thông tin có sự liên kết, có thể tương tác,
// ấn vào là ra thông tin chi tiết, có thể chuyển tiếp cho nhân sự khác"). Cùng số, cùng cách tính với ảnh (app/zalo-boss-image.tsx, boss-report.ts);
// thẻ không phải ảnh nên danh sách người ghi đủ (tối đa 30), không chỉ 5 người đầu. Kiểu dữ liệu: lib/chat/the-bao-cao.ts.
// Đường dẫn app:// : tong-quan, sale, cskh, mkt, van-don (app cũ đã mở được) và nhan-vien, sale-team, hang, don, viec (app từ Build 21; app cũ chỉ bấm được 2 nút).
// period cho app cũ; ngay = ngày của số, app mới dùng ngay nên mở thẻ hôm trước vẫn ra đúng ngày đó.
import type { BaoCao, BaoCaoDong, BaoCaoMuc, BaoCaoO, Sac } from '@/lib/chat/the-bao-cao';
import { maHang, posOfName as posIdOf } from '@/lib/zalo/goi/danh-muc';
import { SP_CHUA_RO } from '@/lib/zalo/new-theo-sp';
import { oldNote } from '@/lib/zalo/don-cu';
import {
  BOSS_CANCEL_RED, BOSS_CLOSE_RED, BOSS_RETURN_RED, COACH_MIN_BASE, OUTSIDE_TEAM, carrierLabel, closeRate, coach, coachMkt, leadsSplitText, money, num, oldDayOf, pct, prevWordOf,
  rateText, rateVsPrev, rateVsText, vsPrev, vsText, warningList, type BossData, type BossPage, type TeamRow, type WarningAt,
} from '@/lib/zalo/boss-report';

/** app_settings: {"on":false} thì báo cáo trong app quay lại dạng ảnh. Mặc định bật. */
export const THE_KEY = 'bao_cao_the_v1';
export const theBat = (raw: unknown) => { try { return (JSON.parse(String(raw)) as { on?: unknown } | null)?.on !== false; } catch { return true; } };

/** Đường dẫn app:// của một báo cáo. Báo cáo trong ngày mở "hôm nay", báo cáo trọn ngày (8h, 10h15) mở "hôm qua": app cũ chỉ hiểu period. */
export const lienCua = (ngay: string, trongNgay: boolean) => (host: string, q: Record<string, string | undefined> = {}, ky: string = trongNgay ? 'today' : 'yesterday') =>
  `app://${host}?${[['period', ky], ['ngay', ngay], ...Object.entries(q)].flatMap(([k, v]) => (v ? [`${k}=${encodeURIComponent(v)}`] : [])).join('&')}`;

export const MAX_DONG = 30;
export const TRANG: Record<BossPage, { ten: string; den: string; nut: string }> = {
  tong: { ten: 'Tổng quan', den: 'tong-quan', nut: 'Mở Tổng quan' }, sale: { ten: 'Sale', den: 'sale', nut: 'Mở trang Sale' }, cskh: { ten: 'CSKH', den: 'cskh', nut: 'Mở trang CSKH' },
  mkt: { ten: 'Marketing', den: 'mkt', nut: 'Mở trang Marketing' }, vandon: { ten: 'Vận đơn', den: 'van-don', nut: 'Mở trang Vận đơn' },
};
const sacCua = (v: number | null, chu: string): { sac?: Sac } => (v == null || chu === '0' || chu === '–' ? {} : { sac: v >= 0 ? 'tot' : 'xau' });
const lech = (v: number | null, fmt?: (n: number) => string) => { const t = vsText(v, fmt); return t === '–' ? {} : { lech: t, ...sacCua(v, t) }; };
const lechTl = (v: number | null) => (v == null ? {} : { lech: rateVsText(v), ...sacCua(v, rateVsText(v)) });
const tb = (net: number, n: number) => (n ? `TB ${num(net / n / 1000)}k/đơn` : '');
export const noi = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' · ');
const doTl = (r: number | null, base: number) => r != null && base >= COACH_MIN_BASE && r < BOSS_CLOSE_RED;
const chot = (r: number | null, base: number) => (r == null ? {} : { chip: { t: `Chốt ${rateText(r)}`, ...(doTl(r, base) ? { xau: true } : {}) } });
const kpi = (k: { goal: number | null; monthNet: number }) => (k.goal ? `KPI tháng ${rateText(pct(k.monthNet, k.goal), 0)} · ${money(k.monthNet)}/${money(k.goal)}` : 'Chưa đặt KPI tháng');

export function theBaoCao(d: BossData, page: BossPage): BaoCao {
  const lien = lienCua(d.day, !!d.until);
  const thang = (host: string, q?: Record<string, string | undefined>) => lien(host, q, 'month');
  /** Danh sách đơn đi của Sale từ ngày 1, đúng cách đếm của ô số (nhóm di* ở lib/pancake/raw-orders.ts). */
  const donDi = (group: 'di' | 'di-hoan' | 'di-huy') => thang('don', { group, basis: 'confirmed', team: 'sale' });
  const nguoi = (id: string | undefined, dept: string) => (id ? { den: lien('nhan-vien', { id, dept }) } : {});
  const o = (nhan: string, so: string, them: Partial<BaoCaoO> = {}): BaoCaoO => ({ nhan, so, ...them });
  const dongMuc = (id: string, ten: string, dong: BaoCaoDong[], them: { hien?: number; ghiChu?: string } = {}): BaoCaoMuc[] => {
    if (!dong.length) return [];
    const du = dong.length - MAX_DONG;
    const ghiChu = noi(them.ghiChu, du > 0 && `Còn ${du} dòng, xem ở trang ${TRANG[page].ten}`);
    return [{ id, kieu: 'dong', ten, dong: dong.slice(0, MAX_DONG), ...(them.hien && dong.length > them.hien ? { hien: them.hien } : {}), ...(ghiChu ? { ghiChu } : {}) }];
  };
  const chuY = (ten: string, dong: { t: string; den?: string }[]): BaoCaoMuc[] => (dong.length ? [{ id: 'chu-y', kieu: 'chu-y', ten, dong }] : []);
  const canh = (w: WarningAt) => {
    if (w.trang === 'viec') return lien('viec');
    if (w.don) return donDi(w.don === 'returned' ? 'di-hoan' : 'di-huy');
    if (w.id) return lien('nhan-vien', { id: w.id, dept: w.trang });
    return lien(w.trang === 'tong' ? 'tong-quan' : w.trang, { pos: posIdOf(w.pos) });
  };
  const teamId = new Map([...(d.sale.cells ?? []).map((c) => [`sale ${c.team}`, c.teamId] as const), ...(d.cskh.cells ?? []).map((c) => [`cskh ${c.team}`, c.teamId] as const)]);
  const teamDong = (dept: 'sale' | 'cskh', t: TeamRow): BaoCaoDong => {
    const r = closeRate(t), id = teamId.get(`${dept} ${t.name}`);
    return { ten: t.name, so: money(t.net), phu: noi(`${num(t.orders)} đơn`, dept === 'sale' ? `${num(t.base)} số chia` : tb(t.net, t.orders), t.goal ? `KPI tháng ${rateText(pct(t.monthNet, t.goal), 0)}` : null),
      ...(dept === 'sale' ? chot(r, t.base) : {}), den: id ? lien('sale-team', { team: id, dept }) : lien(dept) };
  };
  // "Ngoài team" luôn đứng cuối, như ảnh.
  const teams = (list: TeamRow[]) => [...list.filter((t) => t.name !== OUTSIDE_TEAM), ...list.filter((t) => t.name === OUTSIDE_TEAM)].filter((t) => t.net || t.base || t.orders);
  const theoTien = <T extends { net: number; orders: number; base: number }>(list: T[]) => list.filter((p) => p.net || p.orders || p.base).sort((a, b) => b.net - a.net);
  const ret = pct(d.sale.returned, d.sale.packed), can = pct(d.sale.cancelled, d.sale.packed);
  const hoan = (nhan: string, phan: string): BaoCaoO => o(nhan, num(d.sale.returned), { phan, phu: `${rateText(ret)} đơn đi của Sale`, ...(ret != null && ret >= BOSS_RETURN_RED ? { do: true } : {}), den: donDi('di-hoan') });
  const huy = (nhan: string, phan: string): BaoCaoO => o(nhan, num(d.sale.cancelled), { phan, phu: `${rateText(can)} đơn đi của Sale`, ...(can != null && can >= BOSS_CANCEL_RED ? { do: true } : {}), den: donDi('di-huy') });
  // Thẻ Vận đơn không có số so sánh, chỉ có số trong khoảng giờ và số từ ngày 1.
  const so = page === 'vandon' ? `số tháng tính từ 01/${d.day.slice(5, 7)}` : d.until ? 'so cùng giờ hôm qua' : `so ngày ${prevWordOf(d)}`;

  const muc: BaoCaoMuc[] = [];
  let ghiChu = '', nut2: { ten: string; den: string } | null = null;
  if (page === 'tong') {
    muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: [
      o('Doanh thu công ty', money(d.company.net), { phan: 'cong-ty', ...lech(vsPrev(d.company.net, d.company.yesterday)), phu: `${num(d.company.orders)} đơn chốt`, den: lien('tong-quan') }),
      o('Sale', money(d.sale.kpi.todayNet), { phan: 'bo-phan', ...lech(vsPrev(d.sale.kpi.todayNet, d.sale.prevNet)), phu: kpi(d.sale.kpi), den: lien('sale') }),
      o('CSKH', money(d.cskh.kpi.todayNet), { phan: 'bo-phan', ...lech(vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet)), phu: kpi(d.cskh.kpi), den: lien('cskh') }),
      o('MKT (DT New)', money(d.mkt.kpi.todayNet), { phan: 'bo-phan', ...lech(vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet)), phu: kpi(d.mkt.kpi), den: lien('mkt') }),
    ] });
    muc.push(...chuY('Cần chú ý', warningList(d).map((w) => ({ t: w.t, den: canh(w) }))));
    muc.push(...dongMuc('pos', 'Doanh thu theo POS', d.pos.map((p) => ({ ten: p.name, so: money(p.net), ...lech(vsPrev(p.net, p.yesterday)), phu: noi(`${num(p.orders)} đơn`, tb(p.net, p.orders)), den: lien('tong-quan', { pos: posIdOf(p.name) }) }))));
    ghiChu = 'Doanh thu công ty = cộng các POS, theo ngày tạo đơn. KPI tháng: đã đạt từ đầu tháng ÷ KPI tháng.';
    nut2 = { ten: TRANG.sale.nut, den: lien('sale') };
  } else if (page === 'sale') {
    const rate = closeRate(d.sale);
    muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: [
      o('Doanh thu Sale', money(d.sale.kpi.todayNet), { phan: 'doanh-thu', ...lech(vsPrev(d.sale.kpi.todayNet, d.sale.prevNet)), phu: kpi(d.sale.kpi), den: lien('sale') }),
      o('Tỉ lệ chốt', rateText(rate), { phan: 'chot', ...lechTl(rateVsPrev(d.sale)), phu: `${num(Math.min(d.sale.base, d.sale.closed))}/${num(d.sale.base)} số đã chốt`, ...(doTl(rate, d.sale.base) ? { do: true } : {}), den: lien('sale') }),
      o('Đơn đi (tháng)', num(d.sale.packed), { phan: 'di-hoan-huy', phu: 'từ ngày 1 tới giờ này', den: donDi('di') }), hoan('Hoàn (tháng)', 'di-hoan-huy'), huy('Hủy (tháng)', 'di-hoan-huy'),
    ] });
    muc.push(...chuY('Cần kèm', coach(d.sale.people).slice(0, 5).map((p) => ({ t: `${p.name} (${p.team}): chốt ${rateText(p.rate, 0)} trên ${num(p.base)} số`, ...nguoi(p.id, 'sale') }))));
    muc.push(...dongMuc('pos', 'Sale theo POS', (d.sale.byPos ?? []).map((p) => { const r = closeRate(p); return { ten: p.name, so: money(p.net), ...lech(vsPrev(p.net, p.prevNet)), phu: noi(`${num(p.orders)} đơn`, `${num(p.base)} số chia`), ...chot(r, p.base), den: lien('sale', { pos: posIdOf(p.name) }) }; })));
    muc.push(...dongMuc('team', 'Sale theo team', teams(d.sale.teams).map((t) => teamDong('sale', t))));
    muc.push(...dongMuc('nguoi', 'Từng nhân viên Sale', theoTien(d.sale.people).map((p) => { const r = closeRate(p); return { ten: p.name, so: money(p.net), phu: noi(p.team, `${num(p.orders)} đơn`, `${num(p.base)} số chia`), ...chot(r, p.base), ...nguoi(p.id, 'sale') }; }), { hien: 5 }));
    ghiChu = `Tỉ lệ chốt: đơn lên trong khoảng giờ đã chốt ÷ đơn lên (số chia). Đỏ: chốt dưới ${BOSS_CLOSE_RED}% (từ ${COACH_MIN_BASE} số).`;
  } else if (page === 'cskh') {
    const old = d.cskh.old?.orders ? d.cskh.old : null;
    muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: [
      o('Doanh thu CSKH', money(d.cskh.kpi.todayNet), { phan: 'doanh-thu', ...lech(vsPrev(d.cskh.kpi.todayNet, d.cskh.prevNet)), phu: kpi(d.cskh.kpi), den: lien('cskh') }),
      o('Đơn chốt', num(d.cskh.orders), { phan: 'don-chot', ...lech(vsPrev(d.cskh.orders, d.cskh.prevOrders), num), phu: tb(d.cskh.kpi.todayNet, d.cskh.orders), den: lien('cskh') }),
      ...(old ? [o('Chốt đơn cũ', `${num(old.orders)} đơn`, { phan: 'don-cu', phu: money(old.net), den: lien('cskh') })] : []),
    ] });
    muc.push(...dongMuc('pos', 'CSKH theo POS', (d.cskh.byPos ?? []).map((p) => ({ ten: p.name, so: money(p.net), ...lech(vsPrev(p.net, p.prevNet)), phu: noi(`${num(p.orders)} đơn`, tb(p.net, p.orders)), den: lien('cskh', { pos: posIdOf(p.name) }) }))));
    muc.push(...dongMuc('team', 'CSKH theo team', teams(d.cskh.teams).map((t) => teamDong('cskh', t))));
    muc.push(...dongMuc('nguoi', 'Từng nhân viên CSKH', theoTien(d.cskh.people).map((p) => ({ ten: p.name, so: money(p.net), phu: noi(p.team, `${num(p.orders)} đơn`, tb(p.net, p.orders), p.old?.orders ? `đơn cũ +${money(p.old.net)}` : null), ...nguoi(p.id, 'cskh') })), { hien: 5 }));
    ghiChu = `Đơn: đơn chốt của nhân viên CSKH. CSKH không xét tỉ lệ chốt.${old ? ` Chốt đơn cũ: ${oldNote(oldDayOf(d))}, không cộng vào doanh thu ở trên.` : ''}`;
  } else if (page === 'mkt') {
    const rate = closeRate({ base: d.mkt.leads, closed: d.mkt.teams.reduce((a, t) => a + t.closed, 0) });
    muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: [
      o('DT New', money(d.mkt.kpi.todayNet), { phan: 'dt-new', ...lech(vsPrev(d.mkt.kpi.todayNet, d.mkt.prevNewNet)), phu: kpi(d.mkt.kpi), den: lien('mkt') }),
      o('Số new', num(d.mkt.leads), { phan: 'so-new', ...lech(vsPrev(d.mkt.leads, d.mkt.prevLeads), num), phu: leadsSplitText(d.mkt.leadsByPos).slice(0, 120), den: lien('mkt') }),
      o('Tỉ lệ chốt', rateText(rate), { phan: 'chot', phu: 'đơn New chốt ÷ số new', ...(doTl(rate, d.mkt.leads) ? { do: true } : {}), den: lien('mkt') }),
      o('Chi phí QC', d.mkt.cost ? money(d.mkt.cost) : '–', { phan: 'chi-phi', phu: d.mkt.cost && d.mkt.kpi.todayNet ? `${rateText(pct(d.mkt.cost, d.mkt.kpi.todayNet), 0)} DT New` : 'chưa có chi phí', den: lien('mkt') }),
    ] });
    muc.push(...chuY('Cần kèm', coachMkt(d.mkt.people).slice(0, 5).map((p) => ({ t: `${p.name} (${p.team}): chốt ${rateText(p.rate, 0)} trên ${num(p.leads)} số new`, ...nguoi(p.id, 'mkt') }))));
    muc.push(...dongMuc('team', 'Marketing theo team', d.mkt.teams.map((t) => {
      const r = closeRate({ base: t.leads, closed: t.closed }), x = vsText(vsPrev(t.leads, t.prevLeads), num);
      return { ten: t.name, so: money(t.newNet), ...lech(vsPrev(t.newNet, t.prevNewNet)), phu: noi(`Chi ${t.cost ? money(t.cost) : '–'}`, `${num(t.leads)} số new${x === '–' ? '' : ` (${x})`}`, leadsSplitText(t.leadsByPos)).slice(0, 200), ...chot(r, t.leads), den: lien('mkt') };
    })));
    muc.push(...dongMuc('san-pham', 'Tỉ lệ chốt theo sản phẩm', (d.mkt.bySp ?? []).map((r) => {
      const ro = r.kh !== SP_CHUA_RO, t = ro ? pct(r.closed, r.leads) : null;
      return { ten: r.prior ? `${r.ten} *` : r.ten, so: `${num(r.closed)} đơn`, phu: noi(`${num(r.leads)} số new`, `Chi ${r.cost ? money(r.cost) : '–'}`), ...chot(t, r.leads), den: lien('mkt') };
    }), { hien: 6, ghiChu: noi('Số new chia theo sản phẩm marketer chạy, là số ước tính', d.mkt.bySp?.some((r) => r.prior) && '* theo ngày gần nhất có chi phí') }));
    muc.push(...dongMuc('nguoi', 'Từng marketer', d.mkt.people.filter((p) => p.newNet || p.leads || p.cost).sort((a, b) => b.newNet - a.newNet).map((p) => ({ ten: p.name, so: money(p.newNet), phu: noi(p.team, `${num(p.leads)} số new`, `Chi ${p.cost ? money(p.cost) : '–'}`), ...chot(closeRate({ base: p.leads, closed: p.closed ?? 0 }), p.leads), ...nguoi(p.id, 'mkt') })), { hien: 5 }));
    ghiChu = `DT New: doanh thu đơn New. Số new: số điện thoại mới chia cho Sale. Đỏ: chốt dưới ${BOSS_CLOSE_RED}% (từ ${COACH_MIN_BASE} số new).`;
  } else {
    const b = d.ship.byPos, tu = `từ 01/${d.day.slice(5, 7)}`;
    muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: [
      o(d.until ? 'Đơn chuyển đi hôm nay' : 'Đơn chuyển đi trong ngày', num(d.ship.packed), { phan: 'chuyen-di', ...(d.ship.net != null ? { phu: `Doanh số chuyển đi ${money(d.ship.net)}` } : {}), den: lien('van-don') }),
      ...(b ? [o('Đơn chuyển đi (tháng)', num(b.total.total), { phan: 'chuyen-di', phu: tu, den: thang('van-don') }), o('Doanh số chuyển đi (tháng)', money(b.total.net), { phan: 'chuyen-di', phu: tu, den: thang('van-don') })] : []),
      hoan('Hoàn (tháng)', 'hoan-huy'), huy('Hủy (tháng)', 'hoan-huy'),
    ] });
    if (b) {
      muc.push(...dongMuc('du-an', `Theo dự án, ${tu}`, b.rows.map((r) => ({ ten: r.name, so: `${num(r.total)} đơn`, phu: noi(`Sale ${num(r.sale)}`, `CSKH ${num(r.cskh)}`, r.other ? `Khác ${num(r.other)}` : null, money(r.net)), den: thang('van-don', { pos: posIdOf(r.name) }) })),
        { ghiChu: b.total.other ? `Khác gồm ${num(b.total.other)} đơn: ${b.other.map((g) => `${g.label} ${num(g.orders)}`).join(' · ')}` : '' }));
    }
    const nets = new Map((d.ship.nets ?? []).map((x) => [x.name, x.net]));
    const list = [{ name: 'Viettel Post', orders: d.ship.vtp }, { name: 'Shopee Express', orders: d.ship.spx }, ...(d.ship.others ?? [])].filter((c) => c.orders > 0), tong = list.reduce((a, c) => a + c.orders, 0);
    muc.push(...dongMuc('hang', 'Theo hãng, trong khoảng giờ báo cáo', list.map((c) => ({ ten: carrierLabel(c.name), so: `${num(c.orders)} đơn`, phu: noi(rateText(pct(c.orders, tong), 0), nets.has(c.name) && money(nets.get(c.name)!)), den: lien('hang', { ma: maHang(c.name) }) }))));
    muc.push(...dongMuc('hang-thang', `Theo hãng, ${tu}`, (d.ship.month ?? []).map((c) => ({ ten: c.name, so: `${num(c.orders)} đơn`, phu: noi(`Đã nhận ${num(c.delivered)}`, `Hoàn ${num(c.returned)}`, `Hủy ${num(c.cancelled)}`), den: thang('hang', { ma: maHang(c.name) }) }))));
    ghiChu = 'Đơn chuyển đi: đơn giao cho hãng vận chuyển lần đầu, theo ngày chuyển đi, số riêng của Vận đơn, không cộng vào doanh thu. Đã nhận, Hoàn, Hủy theo hãng là trạng thái hiện tại.';
  }
  const t = TRANG[page];
  return { v: 1, loai: page, ngay: d.day, tieuDe: d.until ? `Báo cáo ${t.ten} ${d.title}` : `${t.ten}: ${d.title}`, phu: `${d.range.charAt(0).toUpperCase()}${d.range.slice(1)}, ${so}`, muc, ghiChu, nut: [{ ten: t.nut, den: page === 'vandon' && d.ship.byPos ? thang(t.den) : lien(t.den) }, ...(nut2 ? [nut2] : [])] };
}
