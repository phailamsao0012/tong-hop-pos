// Báo cáo team (sáng, theo mốc) và báo cáo tự chọn dạng thẻ số cho app (anh Vũ 22/12/2026: "báo cáo giờ t không muốn là ảnh, muốn là những thông tin
// có sự liên kết, có thể tương tác", "gửi tin riêng từng tổ không gửi chung", "Mỗi con báo cáo 1 loại"). Dựng từ đúng báo cáo dùng để vẽ ảnh nên số
// trên thẻ và trên ảnh luôn bằng nhau. Báo cáo tự chọn nhiều bộ phận thì tách mỗi bộ phận một thẻ, từ bot của bộ phận đó. Thuần: không đọc D1.
import { cheSdt, type BaoCao, type BaoCaoDong, type BaoCaoMuc, type BaoCaoO, type Sac } from '@/lib/chat/the-bao-cao';
import type { BotId } from '@/lib/chat/bot';
import { millions } from '@/lib/kpi/kpi-pace';
import { addDays } from '@/lib/shared/report-time';
import type { ReportSection } from '@/lib/zalo/report-schedule';
import { MAX_DONG, TRANG, lienCua, noi } from '@/lib/zalo/the-bao-cao';
import { oldNote } from '@/lib/zalo/don-cu';
import { BOSS_CLOSE_RED, COACH_MIN_BASE, money, num, prevWordOf, signed, type BossData } from '@/lib/zalo/boss-report';
import { buildGoiReport, scopeLabel, type GoiBlock, type GoiBlockDept, type GoiRef } from '@/lib/zalo/goi/danh-muc';
import type { GoiScope } from '@/lib/zalo/goi/goi';
import type { MorningReport } from '@/lib/zalo/morning-report';

const hoaDau = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Như ảnh team (1 số lẻ), dưới 1 triệu ghi nghìn: "8,4 tr", "488k". */
const tien = (n: number) => (Math.abs(n) < 1e6 ? money(n) : millions(n));
const phanTram = (v: number | null) => (v == null ? '' : Math.round(v) === 0 ? '0%' : `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}%`);
const sacCua = (v: number | null): { sac?: Sac } => (v == null || Math.round(v) === 0 ? {} : { sac: v > 0 ? 'tot' : 'xau' });
const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const ngayChu = (day: string) => `${THU[new Date(`${day}T00:00:00Z`).getUTCDay()]} ${day.slice(8, 10)}/${day.slice(5, 7)}`;
/** Cắt danh sách theo giới hạn của máy chủ chat và ghi rõ còn bao nhiêu dòng. */
function bang(id: string, ten: string, dong: BaoCaoDong[], them: { hien?: number; ghiChu?: string; con?: number } = {}): BaoCaoMuc[] {
  if (!dong.length) return [];
  const du = Math.max(0, dong.length - MAX_DONG) + (them.con ?? 0), ghiChu = noi(them.ghiChu, du > 0 && `Còn ${num(du)} dòng, xem ở trang của bộ phận`);
  // Tên tài khoản có số điện thoại thì che, như thẻ theo giờ: máy chủ nhắn tin từ chối cả thẻ có số điện thoại.
  return [{ id, kieu: 'dong', ten, dong: dong.slice(0, MAX_DONG).map((x) => ({ ...x, ten: cheSdt(x.ten) })), ...(them.hien && dong.length > them.hien ? { hien: them.hien } : {}), ...(ghiChu ? { ghiChu } : {}) }];
}

export function theTeam(r: MorningReport): BaoCao {
  const co = (s: ReportSection) => !r.hidden?.includes(s);
  const lien = lienCua(r.ngay, r.slot !== null), q = { team: r.teamId ?? undefined, dept: r.dept };
  // Chưa biết mã team (số lưu cũ) thì mở trang bộ phận.
  const team = (ky?: string) => (r.teamId ? lien('sale-team', q, ky) : lien(r.dept, {}, ky));
  const cua = (id: string | undefined) => (id ? { den: lien('nhan-vien', { id, dept: r.dept }) } : {});
  const muc: BaoCaoMuc[] = [];

  const o: BaoCaoO[] = [{
    nhan: r.headline, so: tien(r.yesterday), ...(r.vsPrev == null ? {} : { lech: phanTram(r.vsPrev), ...sacCua(r.vsPrev) }), den: team(),
    phu: noi(r.vsPrev == null ? `chưa có số ${r.prevLabel}` : `so ${r.prevLabel}`, r.vsLastWeek != null && `${phanTram(r.vsLastWeek)} so ${r.lastWeekLabel}`),
  }];
  if (co('tiles')) for (const t of r.tiles) {
    const tl = t.label === 'Tỉ lệ chốt', n = t.delta == null ? null : Math.round(t.delta), dv = t.unit === '%' ? '%' : t.unit === 'điểm' ? ' điểm' : '';
    o.push({ nhan: t.label, so: t.value, ...(n == null ? {} : { lech: n === 0 ? `0${dv}` : `${n > 0 ? '+' : '−'}${num(Math.abs(n))}${dv}`, ...sacCua(n) }), den: team(),
      ...(tl && r.chia.base ? { phu: `${num(Math.min(r.chia.base, r.chia.closed))}/${num(r.chia.base)} số đã chốt` } : {}),
      ...(tl && r.chia.base >= COACH_MIN_BASE && (r.chia.closed / r.chia.base) * 100 < BOSS_CLOSE_RED ? { do: true } : {}) });
  }
  if (co('kpi')) o.push(r.kpi
    ? { nhan: `KPI tháng ${r.kpi.month}`, so: `${Math.round(r.kpi.percent)}%`, lech: `${r.kpi.paceDiff >= 0 ? '+' : '−'}${tien(Math.abs(r.kpi.paceDiff))}`, sac: r.kpi.paceDiff >= 0 ? 'tot' : 'xau',
      phu: noi('so tiến độ', `${tien(r.kpi.done)}/${tien(r.kpi.goal)}`, r.kpi.needPerDay != null && `cần ${tien(r.kpi.needPerDay)}/ngày`), den: team('month') }
    : { nhan: 'KPI tháng', so: 'Chưa đặt' });
  if (r.old) o.push({ nhan: 'Chốt đơn cũ', so: `${num(r.old.orders)} đơn`, phu: tien(r.old.net), den: team() });
  muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o });

  // Tên việc, tên họp do người dùng gõ: che số điện thoại và cắt ngắn, để máy chủ chat không trả lại cả thẻ.
  const viec = (list: { who: string; title: string }[]) => list.map((t) => cheSdt(noi(t.who, t.title)).slice(0, 180)).filter(Boolean);
  if (co('tasks') && r.overdue.length) muc.push({ id: 'chu-y', kieu: 'chu-y', ten: `Việc quá hạn: ${num(r.overdue.length)}`, dong: viec(r.overdue).slice(0, MAX_DONG).map((t) => ({ t, den: lien('viec') })) });
  if (co('tasks')) muc.push(...bang('toi-han', `Tới hạn hôm nay: ${num(r.dueToday.length)}`, r.dueToday.map((t) => ({ ten: cheSdt(t.title).slice(0, 100) || 'Việc chưa có tên', ...(t.who ? { phu: cheSdt(t.who) } : {}), den: lien('viec') })), { hien: 5 }));
  if (co('meetings')) muc.push(...bang('hop', 'Họp hôm nay', r.meetings.map((t) => ({ ten: hoaDau(cheSdt(t).slice(0, 100)) }))));

  if (co('kpi')) muc.push(...bang('chi-tieu', 'Chỉ tiêu tháng', r.kpi2.map((k) => ({
    ten: k.label, so: k.rate ? `${k.done == null ? '–' : `${Math.round(k.done)}%`}/${Math.round(k.goal)}%` : `${num(k.done ?? 0)}/${num(k.goal)}`,
    ...(k.ahead == null ? {} : { chip: { t: k.rate ? (k.ahead ? 'Đạt' : 'Chưa đạt') : `${Math.round(k.percent ?? 0)}%`, ...(k.ahead ? {} : { xau: true }) } }), den: team('month') })), { ghiChu: 'Đỏ: chậm so với số ngày đã qua của tháng' }));

  if (co('best') && r.staff?.length) {
    const t = r.staffTotal;
    muc.push(...bang('nguoi', 'Từng nhân viên trong team', r.staff.map((p) => ({ ten: p.name, so: tien(p.net), ...cua(p.id),
      phu: noi(`${num(p.orders)} đơn`, p.old?.orders ? `đơn cũ ${signed(p.old.net, tien)}` : null, p.goal ? `KPI tháng ${Math.round((p.monthNet / p.goal) * 100)}%` : 'chưa đặt KPI', p.missing ? `thiếu ${tien(p.missing)}` : null) })),
    { hien: 10, ghiChu: t ? noi(`Tổng team: ${tien(t.net)}`, `${num(t.orders)} đơn`, t.goal ? `KPI tháng ${tien(t.monthNet)}/${tien(t.goal)}` : null, t.missing ? `thiếu ${tien(t.missing)}` : null) : '' }));
  } else if (co('best')) muc.push(...bang('nguoi', 'Tốt nhất', r.best.map((p) => ({ ten: p.name, so: tien(p.net), phu: noi(`${num(p.orders)} đơn`, p.old?.orders ? `đơn cũ ${signed(p.old.net, tien)}` : null), ...cua(p.id) }))));
  if (co('coach') && !r.staff) muc.push(...bang('can-kem', 'Cần kèm: chưa có đơn nào', r.coach.map((ten) => ({ ten })), { hien: 6 }));

  if (co('chart') && r.chart) {
    // Theo mốc: các ngày trước là số cùng giờ, trang chi tiết là số trọn ngày nên không cho bấm (bấm ra số khác). Ngày không có số thì bỏ.
    const tuan = r.week.map((d, i) => ({ ...d, truoc: r.weekBefore[i] ?? 0 })).filter((d) => r.slot === null || d.net > 0 || d.day === r.ngay).reverse();
    muc.push(...bang('tuan', r.slot === null ? '7 ngày gần nhất' : `7 ngày gần nhất, cùng tới ${r.slot}`, tuan.map((d) => {
      const v = d.truoc > 0 ? ((d.net - d.truoc) / d.truoc) * 100 : null, mo = lienCua(d.day, d.day === r.ngay && r.slot !== null);
      return { ten: ngayChu(d.day), so: tien(d.net), ...(v == null ? {} : { lech: phanTram(v), ...sacCua(v), phu: `so ${ngayChu(addDays(d.day, -7)).slice(-5)}` }),
        ...(r.slot === null || d.day === r.ngay ? { den: r.teamId ? mo('sale-team', q) : mo(r.dept) } : {}) };
    }), { hien: 3 }));
  }

  const [ten, soCua] = r.title.split(' · '), trang = TRANG[r.dept];
  return { v: 1, loai: r.dept, ngay: r.ngay, tieuDe: `${r.team}: ${ten.charAt(0).toLowerCase()}${ten.slice(1)}`.slice(0, 120), phu: hoaDau(soCua ?? ''), muc,
    ghiChu: noi(r.footer, r.old && `Chốt đơn cũ: ${oldNote(r.oldDay)}, không cộng vào doanh số ở trên`), nut: [{ ten: trang.nut, den: lien(trang.den) }] };
}

// ---------- báo cáo tự chọn ----------
const TU: Record<string, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'MKT', pos: 'POS', kpi: 'KPI', qc: 'QC', tl: 'TL', tb: 'TB', dt: 'DT' };
/** Nhãn chữ hoa trên ảnh → chữ thường trên thẻ: "DOANH THU SALE" → "Doanh thu Sale". */
const thuong = (t: string) => hoaDau(t.toLowerCase().split(' ').map((x) => TU[x] ?? x).join(' ')).replace('DT new', 'DT New');
/** Cột nào là số chính của dòng, các cột còn lại viết thành chữ nhỏ. */
const COT_CHINH = ['Doanh thu', 'DT New', 'Tổng đơn', 'Đơn chuyển đi'];
const COT: Record<string, (t: string) => string> = {
  'Đơn': (t) => `${t} đơn`, 'Số chia': (t) => `${t} số chia`, 'Số new': (t) => `${t} số new`, 'TB đơn': (t) => `TB ${t}/đơn`, 'Chi phí': (t) => `Chi ${t}`,
  'DS chuyển đi': (t) => `Doanh số ${t}`, 'Doanh số chuyển đi': (t) => `Doanh số ${t}`,
};
const NHOM: Record<GoiBlockDept, { bot: BotId; ten: string; trang: keyof typeof TRANG }> = {
  sale: { bot: 'sale', ten: 'Sale', trang: 'sale' }, cskh: { bot: 'cskh', ten: 'CSKH', trang: 'cskh' }, mkt: { bot: 'mkt', ten: 'Marketing', trang: 'mkt' },
  vandon: { bot: 'vandon', ten: 'Vận đơn', trang: 'vandon' }, canhbao: { bot: 'canh-bao', ten: 'Cảnh báo', trang: 'sale' },
};
const MAX_O = 6;

/** Thẻ của một gói tự chọn, mỗi bộ phận một thẻ. Không chọn con số nào thì rỗng. dau: chữ đứng đầu tên thẻ ("[Thử] ").
 *  Dựng thẻ lỗi thì cũng rỗng, để lượt gửi vẫn còn ảnh như cũ. */
export function theGoi(d: BossData, scope: GoiScope, metrics: readonly string[], dau = ''): BaoCao[] {
  try { return dungTheGoi(d, scope, metrics, dau); } catch (e) { console.error('zalo goi: dựng thẻ lỗi, gửi ảnh thay', e instanceof Error ? e.message : e); return []; }
}
function dungTheGoi(d: BossData, scope: GoiScope, metrics: readonly string[], dau: string): BaoCao[] {
  const r = buildGoiReport(d, scope, metrics, MAX_DONG);
  if (!r) return [];
  const lien = lienCua(d.day, !!d.until), mo = (x?: GoiRef) => (x ? { den: lien(x.host, x.q, x.thang ? 'month' : undefined) } : {});
  const soVoi = ` so ${prevWordOf(d)}`;
  // Cảnh báo ở đây đều là của Sale: có thẻ Sale thì nằm trong thẻ Sale, không thì là một thẻ riêng của Bot Cảnh báo.
  const coSale = r.blocks.some((b) => b.dept === 'sale'), nhom = new Map<GoiBlockDept, GoiBlock[]>();
  for (const b of r.blocks) { const k = b.dept === 'canhbao' && coSale ? 'sale' : b.dept ?? 'sale'; nhom.set(k, [...nhom.get(k) ?? [], b]); }
  return [...nhom].map(([k, blocks]): BaoCao => {
    const n = NHOM[k], trang = TRANG[n.trang], o: BaoCaoO[] = [], chuY: { t: string; den?: string }[] = [], bangs: BaoCaoMuc[] = [], ghi: string[] = [];
    // Bảng theo người đã xếp từ cao xuống và hiện sẵn 5 dòng đầu, nên không lặp lại bảng Top 5.
    const coNguoi = blocks.some((b) => b.kind === 'table' && b.title.endsWith('THEO NGƯỜI'));
    for (const b of blocks) {
      if (b.kind === 'tiles') for (const t of b.tiles) {
        // Khoảng giờ đã ghi ở đầu thẻ, không lặp trong từng ô.
        const so = t.lines.find((l) => l.t.endsWith(soVoi)), v = so?.t.slice(0, -soVoi.length), phu = t.lines.filter((l) => l !== so && l.t !== d.range).map((l) => l.t).join(' · ');
        o.push({ nhan: thuong(t.label), so: t.value, ...(v && v !== '–' ? { lech: v, ...(so!.tone === 'good' ? { sac: 'tot' as const } : so!.tone === 'bad' ? { sac: 'xau' as const } : {}) } : {}),
          ...(phu ? { phu: phu.slice(0, 120) } : {}), ...(t.red ? { do: true } : {}), ...mo(t.ref) });
      } else if (b.kind === 'note') {
        // Một người vừa ở "Cần kèm" vừa ở "Cảnh báo" thì ghi một dòng.
        const x = { t: cheSdt(b.text).slice(0, 200), ...mo(b.ref) };
        if (!b.bad) { if (!b.head) ghi.push(b.text); } else if (!x.den || !chuY.some((y) => y.den === x.den)) chuY.push(x);
      } else if (!(coNguoi && b.title.startsWith('TOP '))) {
        const chinh = b.head.findIndex((h) => COT_CHINH.includes(h));
        bangs.push(...bang(`bang-${bangs.length + 1}`, thuong(b.title), b.rows.map((row): BaoCaoDong => {
          const dong: BaoCaoDong = { ten: row[0].t.slice(0, 100), ...mo(row[0].ref) }, phu: string[] = [];
          for (const [i, c] of row.entries()) {
            const h = b.head[i];
            if (i === 0 || c.t === '–') continue;
            if (i === chinh) dong.so = h === 'Tổng đơn' || h === 'Đơn chuyển đi' ? `${c.t} đơn` : c.t;
            else if (h.startsWith('So ')) { dong.lech = c.t; if (c.tone === 'good') dong.sac = 'tot'; else if (c.tone === 'bad') dong.sac = 'xau'; }
            else if (h === 'TL chốt') dong.chip = { t: `Chốt ${c.t}`, ...(c.red ? { xau: true } : {}) };
            else phu.push(b.textCols?.includes(i) ? c.t : (COT[h] ?? ((t: string) => `${h} ${t}`))(c.t));
          }
          return phu.length ? { ...dong, phu: phu.join(' · ').slice(0, 200) } : dong;
        }), { hien: 5, con: b.con }));
      }
    }
    const muc: BaoCaoMuc[] = [];
    // Máy chủ nhận tối đa 6 ô mỗi mục. Chỉ thẻ Sale chọn đủ mới có 7 ô: hai ô cuối (Hoàn, Hủy từ đầu tháng) xuống mục riêng.
    const cat = o.length > MAX_O ? Math.min(MAX_O, o.length - 2) : o.length;
    if (o.length) muc.push({ id: 'so', kieu: 'o', ten: 'Số chính', o: o.slice(0, cat) });
    if (o.length > cat) muc.push({ id: 'so-thang', kieu: 'o', ten: 'Hoàn, hủy từ đầu tháng', o: o.slice(cat, cat + MAX_O) });
    if (chuY.length) muc.push({ id: 'chu-y', kieu: 'chu-y', ten: 'Cần chú ý', dong: chuY.slice(0, MAX_DONG) });
    muc.push(...bangs);
    if (!muc.length) muc.push({ id: 'ket-qua', kieu: 'dong', ten: n.ten, dong: (ghi.length ? ghi.splice(0) : ['Không có số trong phạm vi']).map((ten) => ({ ten: ten.slice(0, 100) })) });
    return { v: 1, loai: n.bot, ngay: d.day, tieuDe: `${dau}${d.until ? `Báo cáo riêng ${n.ten} ${d.title}` : `${n.ten}: ${d.title}`}`.slice(0, 120),
      phu: `${hoaDau(d.range)}. Phạm vi: ${k === 'vandon' && !scope.pos.length ? 'mọi dự án' : cheSdt(scopeLabel(scope))}`.slice(0, 240), muc, ghiChu: noi(...ghi, chanCua(k, r.foot)).slice(0, 800),
      nut: [{ ten: trang.nut, den: lien(trang.den) }] };
  });
}
/** Chú thích cách tính chỉ lấy câu của bộ phận đó. */
const chanCua = (k: GoiBlockDept, foot: string[]) => foot.filter((f) => (f.startsWith('Marketing:') ? k === 'mkt' : f.startsWith('Đơn chuyển đi') ? k === 'vandon' : f.startsWith('TL chốt Sale') ? k === 'sale' || k === 'canhbao'
  : f.startsWith('KPI tháng') ? k === 'sale' || k === 'cskh' : k !== 'vandon')).map((f) => f.replace(/ Phạm vi: .*$/, '').replace('(ảnh trọn ngày: trọn ngày trước)', '(báo cáo trọn ngày: trọn ngày trước)')).join(' ');
