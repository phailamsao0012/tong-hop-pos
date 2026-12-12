// Ảnh báo cáo 8h gửi leader qua Zalo (mẫu anh Vũ chốt 02/11/2026), cũng là ảnh ca 12h/17h/22h của từng team.
// Từ 12/12/2026 vẽ giống hẳn mẫu thẻ ZBS màu xanh lá (anh Vũ: "Giống hẳn mẫu thẻ ZBS"): chỉ có các dòng nhãn – số, bỏ biểu đồ đường
// (thông tin 7 ngày giữ ở 2 dòng "So hôm trước" và "So … tuần trước"). Chữ và số lấy từ cùng một MorningReport (như morningText).
import { millions } from '@/lib/kpi/kpi-pace';
import { morningDeltaLabel, type MorningReport } from '@/lib/zalo/morning-report';
import type { ReportSection } from '@/lib/zalo/report-schedule';
import { kpi2RowText } from '@/lib/zalo/kpi2-report';
import { theDate, theDocHeight, type TheDoc, type TheRow, type TheSection, type TheSeg, type TheTone } from '@/lib/zalo/the-do';
import { TheView } from '@/app/zalo-the';

export const MORNING_IMAGE_WIDTH = 720;

const toneOf = (v: number | null): TheTone => (v === null || Math.round(v) === 0 ? 'mut' : v > 0 ? 'up' : 'dn');
/** Phông không có ▲▼: "▲ 12%" thành "tăng 12%", "▼ 4%" thành "giảm 4%". */
const words = (label: string) => label.replace(/^▲ /, 'tăng ').replace(/^▼ /, 'giảm ');
/** Cắt danh sách tên thành các dòng phụ ngắn (không mất tên nào). */
function wrap(parts: string[], max = 44): string[] {
  const out: string[] = [];
  for (const p of parts) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + p.length + 2 <= max) out[last] += `, ${p}`;
    else out.push(p);
  }
  return out;
}

export function morningDoc(r: MorningReport): TheDoc {
  const hide = (s: ReportSection) => !!r.hidden?.includes(s);
  const sale = r.dept !== 'cskh';
  const sections: TheSection[] = [];
  const top: TheRow[] = [
    { label: r.headline, value: [{ t: millions(r.yesterday), tone: 'a' }] },
    { label: `So ${r.prevLabel}`, value: [{ t: words(morningDeltaLabel(r.vsPrev)), tone: toneOf(r.vsPrev) }] },
    { label: `So ${r.lastWeekLabel}`, value: [{ t: words(morningDeltaLabel(r.vsLastWeek)), tone: toneOf(r.vsLastWeek) }] },
  ];
  if (!hide('tiles')) {
    for (const t of r.tiles) {
      const delta = words(t.deltaLabel);
      top.push({ label: t.label, value: [{ t: t.value }, ...(delta ? [{ t: ' · ' }, { t: delta, tone: toneOf(t.delta) }] : [])] });
    }
  }
  sections.push({ rows: top });
  if (!hide('kpi')) {
    if (r.kpi) {
      const k = r.kpi;
      sections.push({ head: `KPI tháng ${k.month}`, rows: [
        { label: 'Đã đạt', value: [{ t: `${millions(k.done)} / ${millions(k.goal)}` }, { t: ' · ' }, { t: `${Math.round(k.percent)}%`, tone: 'a' }] },
        { label: 'So tiến độ tới hôm qua', value: [{ t: `${k.paceDiff >= 0 ? 'Vượt' : 'Chậm'} ${millions(Math.abs(k.paceDiff))}`, tone: k.paceDiff >= 0 ? 'up' : 'dn' }] },
        ...(k.needPerDay === null ? [] : [{ label: 'Cần mỗi ngày', value: [{ t: `Cần ${millions(k.needPerDay)}/ngày` }] }]),
      ] });
    } else sections.push({ rows: [{ label: 'KPI tháng:', value: [{ t: 'chưa đặt cho team', tone: 'mut' }] }] });
    if (r.kpi2?.length) {
      sections.push({ head: 'Chỉ tiêu tháng · xanh kịp tiến độ, cam chậm', rows: r.kpi2.map((row): TheRow => {
        const text = kpi2RowText(row, false);
        return { label: row.label, value: [{ t: text.startsWith(`${row.label} `) ? text.slice(row.label.length + 1) : text, tone: row.ahead === null ? 'mut' : row.ahead ? 'up' : 'warn' }] };
      }) });
    }
  }
  const best: TheRow[] = [], people: TheRow[] = [];
  if (!hide('best')) {
    if (r.best.length) r.best.forEach((p, i) => best.push({ label: `${i + 1}. ${p.name}`, value: [{ t: `${millions(p.net)} · ${p.orders} đơn`, tone: 'a' }] }));
    else best.push({ label: 'Tốt nhất', value: [{ t: 'Chưa ai có đơn' }] });
  }
  if (!hide('coach')) {
    people.push(r.coach.length
      ? { label: 'Cần kèm', value: [{ t: `${r.coach.length} người 0 đơn`, tone: 'dn' }], subs: wrap(r.coach).map((t): TheSeg[] => [{ t }]) }
      : { label: 'Cần kèm', value: [{ t: 'Ai cũng có đơn', tone: 'up' }] });
  }
  if (!hide('tasks')) {
    people.push({ label: 'Việc', value: [r.overdue.length || r.dueToday.length
      ? { t: `${r.overdue.length} quá hạn · ${r.dueToday.length} tới hạn hôm nay`, tone: r.overdue.length ? 'warn' : undefined }
      : { t: 'Không có việc quá hạn' }] });
  }
  if (best.length) sections.push({ head: r.best.length ? 'Tốt nhất' : undefined, rows: best });
  if (people.length) sections.push({ rows: people });
  return {
    pill: sale ? 'Sale' : 'CSKH',
    title: `Báo cáo ${r.team} ngày ${theDate(r.week[6].day)}`,
    greet: [{ t: 'Kính gửi ' }, { t: `Leader ${r.team}`, b: true }, { t: `, ${r.title}.` }],
    sections,
    b1: `Xem chi tiết: posmegatech.com › ${sale ? 'Sale' : 'CSKH'}`,
    b2: r.coach.length ? `Người cần kèm: ${r.coach.length} bạn` : 'Ai cũng có đơn',
    notes: [r.footer],
  };
}

/** Chiều cao ảnh theo đúng các dòng có trong thẻ (mục bị bỏ ở Cài đặt báo cáo thì không có dòng). */
export const morningImageHeight = (r: MorningReport) => theDocHeight(morningDoc(r), MORNING_IMAGE_WIDTH);
export const MorningImage = ({ r }: { r: MorningReport }) => <TheView doc={morningDoc(r)} width={MORNING_IMAGE_WIDTH} />;
