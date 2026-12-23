// Gói báo cáo Zalo từng người (plan docs/plans/2026-12-07-bao-cao-tuy-chinh, anh Vũ duyệt 09/12/2026 15h20: "t chọn từng người một, t sẽ
// cho họ xem được báo cáo gì, chứ hiện tại đang chọn không theo ý t, sửa cứng phần này cho t").
// Luật "sửa cứng": ai nhận gì là do anh tick theo từng người. Bot không tự suy người nhận hay nội dung theo vai trò / team nữa:
// người không có trong gói không nhận gì. Lần đầu lên bản, gói được chép từ đúng những gì từng người đang nhận (fromCurrent),
// lưu một lần ở app_settings GOI_KEY; từ đó chỉ đổi khi anh sửa ở Giao việc → Cài đặt báo cáo.
// Phần này thuần (không đọc D1, không import env) để trình duyệt và test dùng chung.
import type { ReportSchedule } from '@/lib/zalo/report-schedule';
import { METRIC_CODES, caCongTy } from '@/lib/zalo/goi/danh-muc';
import { BOT_BAO_CAO, laBotBaoCao, type BotBaoCao } from '@/lib/chat/bot-cai-dat';

export const GOI_KEY = 'zalo_report_goi_v1';
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const GOI_DEPTS = ['sale', 'cskh', 'mkt', 'vandon', 'all'] as const;
export type GoiDept = (typeof GOI_DEPTS)[number];
export const GOI_KINDS = ['anh', 'chu', 'ca-hai'] as const;
export type GoiKind = (typeof GOI_KINDS)[number];

/** Giờ ("HH:MM") và thứ (0 = Chủ nhật … 6) một loại tin được gửi cho người này. Rỗng = không gửi. */
export type GoiSched = { times: string[]; days: number[] };
export type GoiTeam = { id: string; name: string; dept: string };
/** Phạm vi ảnh tự chọn: bộ phận, POS (rỗng = mọi POS), team và người (cả hai rỗng = cả bộ phận). */
export type GoiScope = { dept: GoiDept; pos: string[]; teams: GoiTeam[]; people: { id: string; name: string }[] };
export type GoiCustom = { scope: GoiScope; metrics: string[]; times: string[]; days: number[]; kind: GoiKind };
export type Goi = {
  /** Báo cáo team (ảnh báo cáo sáng / báo cáo ca như leader đang nhận) của đúng các team này. */
  teams: GoiTeam[];
  morning: GoiSched;
  slots: GoiSched;
  /** Bộ ảnh sếp theo giờ (2 hoặc 5 ảnh như đang gửi) và ảnh Sale + MKT trọn ngày hôm qua. */
  boss: GoiSched;
  bossYesterday: GoiSched;
  /** Nhận những bot nào trong 5 bot báo cáo theo giờ (cài đặt bot 23/12/2026). Không có = đủ 5 bot như trước. */
  bossBots?: BotBaoCao[];
  /** Nhắc việc quá hạn, nhắc họp, báo nhân viên lâu không nhận số, cảnh báo chốt thấp / chốt theo nguồn. */
  overdue: boolean;
  meeting: boolean;
  idle: boolean;
  alerts: boolean;
  /** Ảnh tự chọn từng con số (null = không có). */
  custom: GoiCustom | null;
};
export type GoiStore = { v: 1; at: string; people: Record<string, Goi> };

const TIME_RE = /^([01]\d|2[0-3]):(00|15|30|45)$/;
export const none = (): GoiSched => ({ times: [], days: [...ALL_DAYS] });
export const emptyGoi = (): Goi => ({ teams: [], morning: none(), slots: none(), boss: none(), bossYesterday: none(), overdue: false, meeting: false, idle: false, alerts: false, custom: null });

/** Người này nhận loại tin có lịch s vào giờ time của ngày day (YYYY-MM-DD, giờ VN) không. */
export const sendsAt = (s: GoiSched | null | undefined, time: string, day: string) =>
  !!s && s.times.includes(time) && s.days.includes(new Date(`${day}T00:00:00Z`).getUTCDay());
export const sendsAny = (s: GoiSched | null | undefined) => !!s && s.times.length > 0 && s.days.length > 0;
/** Các mốc mà thẻ tự chọn của gói trùng thẻ báo cáo theo giờ (hoặc thẻ trọn ngày hôm qua): gói xem cả công ty, không phải kiểu chỉ chữ, cùng giờ và
 *  chung ít nhất một thứ. Ở các mốc này người nhận trong app chỉ nhận thẻ theo giờ của bot đó (lib/zalo/gop-gui.ts); trang cài đặt gói ghi rõ. */
export function gioTrungChung(g: Pick<Goi, 'boss' | 'bossYesterday' | 'custom'>): string[] {
  const c = g.custom;
  if (!c || c.kind === 'chu' || !c.metrics.length || !caCongTy(c.scope)) return [];
  const trung = (s: GoiSched, t: string) => s.times.includes(t) && c.days.some((d) => s.days.includes(d));
  return c.times.filter((t) => trung(g.boss, t) || trung(g.bossYesterday, t)).sort();
}

/** Giờ chọn được cho từng loại tin: chỉ các mốc đang có trong lịch chung (không thêm mốc mới, plan bước 3). */
export function goiTimeOptions(schedule: ReportSchedule) {
  return {
    morning: [schedule.morning.time],
    slots: [...schedule.slots.times],
    boss: [...schedule.boss.times],
    bossYesterday: schedule.boss.yesterdayTime ? [schedule.boss.yesterdayTime] : [],
    custom: [...new Set([...schedule.boss.times, ...(schedule.boss.yesterdayTime ? [schedule.boss.yesterdayTime] : [])])].sort(),
  };
}

const cleanTimes = (v: unknown, allowed: readonly string[]) => {
  if (!Array.isArray(v)) return null;
  if (v.some((t) => typeof t !== 'string' || !TIME_RE.test(t) || !allowed.includes(t))) return null;
  return [...new Set(v as string[])].sort();
};
const cleanDays = (v: unknown) => {
  if (!Array.isArray(v) || v.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return null;
  return [...new Set(v as number[])].sort((a, b) => a - b);
};
const cleanSched = (v: unknown, allowed: readonly string[], strict: boolean): GoiSched | null => {
  const o = (v && typeof v === 'object' ? v : {}) as { times?: unknown; days?: unknown };
  const times = cleanTimes(o.times ?? [], allowed), days = cleanDays(o.days ?? ALL_DAYS);
  if (!times || !days) { if (strict) throw new Error('Giờ hoặc ngày gửi không hợp lệ: chỉ chọn trong các mốc đang có.'); return null; }
  return { times, days };
};
const str = (v: unknown, max = 120) => (typeof v === 'string' && v.length <= max ? v : null);
const cleanTeams = (v: unknown, strict: boolean): GoiTeam[] => {
  if (!Array.isArray(v)) { if (strict && v !== undefined) throw new Error('Danh sách team không hợp lệ.'); return []; }
  const out: GoiTeam[] = [];
  for (const t of v.slice(0, 60)) {
    const o = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
    const id = str(o.id), name = str(o.name), dept = str(o.dept, 20) ?? '';
    if (!id || name === null) { if (strict) throw new Error('Danh sách team không hợp lệ.'); continue; }
    if (!out.some((x) => x.id === id)) out.push({ id, name, dept });
  }
  return out;
};
function cleanCustom(v: unknown, allowed: readonly string[], strict: boolean): GoiCustom | null {
  if (v === null || v === undefined) return null;
  const fail = (m: string) => { if (strict) throw new Error(m); return null; };
  const o = (typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const sc = (o.scope && typeof o.scope === 'object' ? o.scope : {}) as Record<string, unknown>;
  const dept = (GOI_DEPTS as readonly unknown[]).includes(sc.dept) ? (sc.dept as GoiDept) : null;
  if (!dept) return fail('Bộ phận của ảnh tự chọn không hợp lệ.');
  const pos = Array.isArray(sc.pos) ? [...new Set(sc.pos.filter((x): x is string => typeof x === 'string' && x.length <= 80))].slice(0, 20) : [];
  const people: { id: string; name: string }[] = [];
  for (const p of Array.isArray(sc.people) ? sc.people.slice(0, 60) : []) {
    const r = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    const id = str(r.id), name = str(r.name);
    if (id && name !== null && !people.some((x) => x.id === id)) people.push({ id, name });
  }
  const metrics = Array.isArray(o.metrics) ? [...new Set(o.metrics.filter((m): m is string => typeof m === 'string' && METRIC_CODES.has(m)))] : [];
  if (strict && Array.isArray(o.metrics) && metrics.length !== new Set(o.metrics).size) return fail('Có con số không còn trong danh mục, tải lại trang rồi lưu lại.');
  const times = cleanTimes(o.times ?? [], allowed), days = cleanDays(o.days ?? ALL_DAYS);
  if (!times || !days) return fail('Giờ hoặc ngày gửi ảnh tự chọn không hợp lệ: chỉ chọn trong các mốc đang có.');
  const kind = (GOI_KINDS as readonly unknown[]).includes(o.kind) ? (o.kind as GoiKind) : 'anh';
  if (strict && metrics.length && !times.length) return fail('Ảnh tự chọn đã có con số nhưng chưa chọn giờ nhận.');
  return { scope: { dept, pos, teams: cleanTeams(sc.teams, strict), people }, metrics, times, days, kind };
}

/** Một gói: strict = dữ liệu trang gửi lên (sai thì báo lỗi), không strict = đọc từ D1 (phần hỏng bỏ qua, không làm lỡ lượt gửi). */
export function cleanGoi(v: unknown, schedule: ReportSchedule, strict = false): Goi {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : null) as Record<string, unknown> | null;
  if (!o) { if (strict) throw new Error('Gói báo cáo không hợp lệ.'); return emptyGoi(); }
  const opt = goiTimeOptions(schedule);
  // Giờ đã lưu mà lịch chung bỏ mốc đó: khi đọc thì bỏ giờ đó (không gửi lệch giờ), khi lưu thì báo lỗi.
  const keep = (s: unknown, allowed: string[]) => {
    if (strict) return cleanSched(s, allowed, true)!;
    const r = (s && typeof s === 'object' ? s : {}) as { times?: unknown; days?: unknown };
    const times = Array.isArray(r.times) ? r.times.filter((t): t is string => typeof t === 'string' && allowed.includes(t)) : [];
    return cleanSched({ times, days: r.days }, allowed, false) ?? none();
  };
  const flag = (k: string) => { const b = o[k]; if (b === undefined) return false; if (typeof b !== 'boolean') { if (strict) throw new Error('Gói báo cáo không hợp lệ.'); return false; } return b; };
  let custom: GoiCustom | null = null;
  if (strict) custom = cleanCustom(o.custom, opt.custom, true);
  else {
    const c = (o.custom && typeof o.custom === 'object' ? o.custom : null) as Record<string, unknown> | null;
    custom = c ? cleanCustom({ ...c, times: Array.isArray(c.times) ? c.times.filter((t) => typeof t === 'string' && opt.custom.includes(t)) : [] }, opt.custom, false) : null;
  }
  if (strict && o.bossBots !== undefined && (!Array.isArray(o.bossBots) || o.bossBots.some((b) => !laBotBaoCao(b)))) throw new Error('Danh sách bot người này nhận không hợp lệ.');
  const bots = Array.isArray(o.bossBots) ? BOT_BAO_CAO.filter((b) => (o.bossBots as unknown[]).includes(b)) : null;
  // Bỏ hết 5 bot = không nhận báo cáo theo giờ.
  const khong = bots?.length === 0;
  return {
    teams: cleanTeams(o.teams, strict),
    morning: keep(o.morning, opt.morning), slots: keep(o.slots, opt.slots), boss: khong ? none() : keep(o.boss, opt.boss), bossYesterday: khong ? none() : keep(o.bossYesterday, opt.bossYesterday),
    ...(bots && !khong && bots.length < BOT_BAO_CAO.length ? { bossBots: bots } : {}),
    overdue: flag('overdue'), meeting: flag('meeting'), idle: flag('idle'), alerts: flag('alerts'), custom,
  };
}

/** Đọc khoá đã lưu; chưa có (chưa chép lần đầu) thì null. */
export function parseGoiStore(raw: unknown, schedule: ReportSchedule): GoiStore | null {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return null; } }
  if (!v || typeof v !== 'object' || (v as { v?: unknown }).v !== 1) return null;
  const people: Record<string, Goi> = {};
  const src = (v as { people?: unknown }).people;
  if (src && typeof src === 'object' && !Array.isArray(src)) for (const [id, g] of Object.entries(src)) people[id] = cleanGoi(g, schedule);
  const at = (v as { at?: unknown }).at;
  return { v: 1, at: typeof at === 'string' ? at : '', people };
}

/** Gói của một người; không có trong kho = không nhận gì (luật sửa cứng). */
export const goiOf = (store: GoiStore | null, id: string): Goi => store?.people[id] ?? emptyGoi();

/** Người này có nhận báo cáo theo giờ của bot này không (chưa xét giờ, thứ). */
export const nhanBot = (g: Goi, bot: string) => !g.bossBots || (g.bossBots as string[]).includes(bot);

/** Tóm tắt một câu cho trang cài đặt: "Báo cáo team X lúc 8h, 12h · Ảnh sếp 6 giờ · Nhắc việc". */
export function goiSummary(g: Goi, label = (t: string) => `${Number(t.slice(0, 2))}h${t.endsWith(':00') ? '' : t.slice(3)}`) {
  const parts: string[] = [];
  const when = (s: GoiSched) => `${s.times.map(label).join(', ')}${s.days.length < 7 ? ` (${s.days.length} ngày/tuần)` : ''}`;
  if (g.teams.length && (sendsAny(g.morning) || sendsAny(g.slots))) parts.push(`Báo cáo ${g.teams.map((t) => t.name).join(', ')} lúc ${when({ times: [...g.morning.times, ...g.slots.times].sort(), days: g.morning.times.length ? g.morning.days : g.slots.days })}`);
  if (sendsAny(g.boss)) parts.push(`Báo cáo sếp${g.bossBots ? ` (${g.bossBots.length} bot)` : ''} lúc ${when(g.boss)}`);
  if (sendsAny(g.bossYesterday)) parts.push(`Số hôm qua lúc ${when(g.bossYesterday)}`);
  if (g.custom && g.custom.metrics.length && g.custom.times.length) parts.push(`Ảnh tự chọn ${g.custom.metrics.length} con số lúc ${when(g.custom)}`);
  if (g.overdue) parts.push('Nhắc việc');
  if (g.meeting) parts.push('Nhắc họp');
  if (g.idle) parts.push('Báo nhân viên lâu không nhận số');
  if (g.alerts) parts.push('Cảnh báo chốt thấp');
  return parts.length ? parts.join(' · ') : 'Không nhận gì';
}
