// Phần máy chủ của trang gói báo cáo (Giao việc → Cài đặt báo cáo, 09/12/2026): danh sách để tick, lưu gói, xem trước, gửi thử.
// Xem trước và gửi thử dùng số ảnh sếp đã lưu gần nhất (kho ảnh Zalo giữ 3 ngày), không quét đơn gốc ban ngày.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { parseWebTeams, WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { listContacts, writeZaloSetting, DEFAULT_ZALO_SETTINGS, type Contact } from '@/lib/zalo/zalo-work';
import { REPORT_SCHEDULE_KEY, parseReportSchedule, type ReportSchedule } from '@/lib/zalo/report-schedule';
import { bossReportData } from '@/lib/zalo/boss-data';
import { BOSS_PAGES, BOSS_YESTERDAY_PAGES, bossImages, type BossData, type BossImage } from '@/lib/zalo/boss-report';
import { buildMorningReport, morningText, type MorningReport } from '@/lib/zalo/morning-report';
import { formatIdleAlert, formatList, formatMeetingMessage, formatOverdue, type Task } from '@/lib/zalo/zalo-work';
import { lowRateText } from '@/lib/zalo/low-rate';
import { bossFiveOn } from '@/lib/zalo/zalo-tick';
import type { GoiTeam } from '@/lib/zalo/goi/goi';
import { ownerContacts } from '@/lib/zalo/alert-recipients';

import { kenhPhotoSender, kenhTextSender, kenhTheSender, nguoiNhanDuoc } from '@/lib/zalo/kenh';
import type { BotId } from '@/lib/chat/bot';
import { addDays, todayVn } from '@/lib/shared/report-time';
import { saveMorningImage } from '@/lib/zalo/morning-store';
import { GOI_KEY, cleanGoi, goiTimeOptions, type Goi, type GoiCustom, type GoiStore } from '@/lib/zalo/goi/goi';
import { loadGoiStore } from '@/lib/zalo/goi/chep';
import { buildGoiReport, goiText } from '@/lib/zalo/goi/danh-muc';
import { theGoi } from '@/lib/zalo/the-team';
import { goiPages } from '@/lib/zalo/goi/trang';
import { sendGoiReport, type ZaloPhotoSend } from '@/lib/zalo/zalo-tick';

export async function loadSchedule(db: D1Database): Promise<ReportSchedule> {
  return parseReportSchedule((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REPORT_SCHEDULE_KEY).first<{ value: string }>())?.value);
}

/** Ảnh trong kho ảnh Zalo (khoá zalo_img:<mã>): khoảng khoá theo chỉ mục chính, không quét cả app_settings. */
const IMG_KEYS = "key>='zalo_img:' AND key<'zalo_img;'";
/** Số ảnh sếp đã lưu gần nhất (ảnh theo giờ). Demo chưa có ảnh nào thì tính số ảo của giờ hiện tại (D1 demo, không phải web thật). */
export async function latestBossData(db: D1Database, now = Date.now()): Promise<{ data: BossData; at: string } | null> {
  const row = await db.prepare(`SELECT value,updated_at FROM app_settings WHERE ${IMG_KEYS} AND json_extract(value,'$.kind')='bossReport' AND json_extract(value,'$.data.until') IS NOT NULL ORDER BY updated_at DESC LIMIT 1`)
    .first<{ value: string; updated_at: string }>().catch(() => null);
  if (row) { try { return { data: (JSON.parse(row.value) as BossImage).data, at: row.updated_at }; } catch { /* ảnh hỏng: coi như chưa có */ } }
  if (env.DEMO_MODE !== '1') return null;
  // Demo: số ảo nằm ở những ngày đã tạo sẵn, lấy trọn một ngày có đơn để xem trước có số.
  const last = await db.prepare('SELECT MAX(created_at) AS at FROM raw_pos_orders').first<{ at: string | null }>().catch(() => null);
  // Ngày có đơn cuối thường còn dở (đơn chưa kịp chốt): lấy ngày trước đó.
  const day = last?.at ? addDays(new Date(Date.parse(last.at.endsWith('Z') ? last.at : `${last.at}Z`) + 7 * 3600000).toISOString().slice(0, 10), -1) : todayVn(now);
  return { data: await bossReportData(day, '23', false, Date.parse(`${day}T23:00:00+07:00`), db), at: new Date(now).toISOString() };
}

export type GoiPerson = { id: string; name: string; kind: Contact['kind']; dept: string; team: string; zalo: boolean; userId: string | null };
export type GoiOptions = {
  people: GoiPerson[]; store: GoiStore; times: ReturnType<typeof goiTimeOptions>;
  /** Team để chọn: báo cáo team (Sale / CSKH, trang Chia team) và phạm vi ảnh tự chọn (thêm team MKT). */
  teams: { id: string; name: string; dept: string }[];
  pos: { id: string; name: string }[];
  /** Người để chọn trong phạm vi ảnh tự chọn (mã POS người bán / marketer), lấy từ số ảnh sếp gần nhất. */
  staff: { id: string; name: string; dept: 'sale' | 'cskh' | 'mkt'; team: string }[];
  dataAt: string | null;
};

/** Nhóm hiện trên trang Gói báo cáo: tài khoản web Chủ hệ thống hoặc Giám đốc luôn ở nhóm Sếp; còn lại theo loại liên hệ. */
export const goiGroupKind = (kind: Contact['kind'], role: string | null | undefined): Contact['kind'] => (role === 'owner' || role === 'director' ? 'boss' : kind);

export async function goiOptions(db: D1Database, now = Date.now()): Promise<GoiOptions> {
  const schedule = await loadSchedule(db);
  const store = await loadGoiStore(db, schedule, now);
  const contacts = (await listContacts(db)).filter((c) => c.active && (c.kind !== 'staff' || !!store.people[c.id]));
  const web = parseWebTeams((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>())?.value);
  const mkt = await mktTeams(db).then((r) => r.teams).catch(() => []);
  const latest = await latestBossData(db, now).catch(() => null);
  const staff = new Map<string, GoiOptions['staff'][number]>();
  if (latest) {
    for (const dept of ['sale', 'cskh'] as const) for (const c of latest.data[dept].cells ?? []) if (!staff.has(`${dept}:${c.id}`)) staff.set(`${dept}:${c.id}`, { id: c.id, name: c.name, dept, team: c.team });
    for (const p of latest.data.mkt.people) if (p.id) staff.set(`mkt:${p.id}`, { id: p.id, name: p.name, dept: 'mkt', team: p.team });
  }
  // Nhóm hiển thị: liên hệ gắn tài khoản Chủ hệ thống / Giám đốc luôn ở nhóm Sếp, kể cả liên hệ tạo kiểu leader khi đồng bộ team (10/12/2026).
  // Chỉ đổi cách xếp nhóm trên trang, không đổi zalo_contacts, gói đã tick hay người nhận.
  const userIds = [...new Set(contacts.map((c) => c.user_id).filter((id): id is string => !!id))];
  const roles = new Map(userIds.length ? (await db.prepare(`SELECT id, role FROM users WHERE disabled=0 AND id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds)
    .all<{ id: string; role: string }>()).results.map((u) => [u.id, u.role] as const) : []);
  return {
    people: contacts.map((c) => ({ id: c.id, name: c.name, kind: goiGroupKind(c.kind, c.user_id ? roles.get(c.user_id) : undefined), dept: c.dept || '', team: c.team_name || '', zalo: !!c.chat_id, userId: c.user_id ?? null })),
    store, times: goiTimeOptions(schedule),
    teams: teamList(web, mkt, contacts, store),
    pos: POS.map((p) => ({ id: p.id, name: p.name })),
    staff: [...staff.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    dataAt: latest?.at ?? null,
  };
}

/** Lưu gói của một người (chỉ chủ hệ thống). Đọc lại kho ngay trước khi ghi để không đè gói người khác vừa lưu. */
export async function saveGoi(db: D1Database, id: unknown, goi: unknown, now = Date.now()) {
  if (typeof id !== 'string' || !id) throw new Error('Thiếu người nhận.');
  const contacts = await listContacts(db);
  if (!contacts.some((c) => c.id === id)) throw new Error('Người này không có trong danh bạ Zalo.');
  const schedule = await loadSchedule(db);
  const clean: Goi = cleanGoi(goi, schedule, true);
  // Người nhận ngoài không nhận việc / họp: bỏ nhắc việc quá hạn và nhắc họp.
  if (contacts.find((c) => c.id === id)?.kind === 'ngoai') { clean.overdue = false; clean.meeting = false; }
  const store = await loadGoiStore(db, schedule, now);
  const next: GoiStore = { v: 1, at: new Date(now).toISOString(), people: { ...store.people, [id]: clean } };
  await writeZaloSetting(db, GOI_KEY, next);
  return clean;
}

/** Xem trước ảnh tự chọn: lưu ảnh (kho 3 ngày) để trang hiện qua /api/zalo/anh/<mã>. Không gửi gì. */
export async function previewGoi(db: D1Database, custom: unknown, now = Date.now()) {
  const schedule = await loadSchedule(db);
  const c = cleanGoi({ custom }, schedule, false).custom;
  if (!c || !c.metrics.length) throw new Error('Chưa chọn con số nào.');
  const latest = await latestBossData(db, now);
  if (!latest) throw new Error('Chưa có số ảnh sếp nào trong 3 ngày qua để xem trước. Đợi tới mốc ảnh sếp kế tiếp.');
  const report = buildGoiReport(latest.data, c.scope, c.metrics)!;
  const pages = [];
  for (const p of goiPages(report)) pages.push(await saveMorningImage(db, p, now));
  return { pages, text: goiText(report), at: latest.at };
}

/** Gửi thử ảnh tự chọn: CHỈ người nhận tin thử (chủ hệ thống anh chọn ở Danh bạ Zalo, anh Vũ 08/12/2026: "duy nhất t thôi"). */
export async function testGoi(db: D1Database, custom: unknown, now = Date.now(), photo?: ZaloPhotoSend, sendText?: (chatId: string, text: string, bot?: BotId) => Promise<void>) {
  const schedule = await loadSchedule(db);
  const c: GoiCustom | null = cleanGoi({ custom }, schedule, false).custom;
  if (!c || !c.metrics.length) throw new Error('Chưa chọn con số nào.');
  const settings = { ...DEFAULT_ZALO_SETTINGS, ...JSON.parse((await db.prepare("SELECT value FROM app_settings WHERE key='zalo_settings_v1'").first<{ value: string }>())?.value ?? '{}') as object };
  const trial = Array.isArray(settings.alertTrialUsers) ? settings.alertTrialUsers as string[] : [];
  const to = await ownerContacts(db, await nguoiNhanDuoc(db, await listContacts(db)), trial);
  if (!to.length) throw new Error('Chưa chọn người nhận tin thử (Danh bạ Zalo → người nhận tin thử), hoặc người đó chưa nối Zalo / chưa nhận trong app.');
  const latest = await latestBossData(db, now);
  if (!latest) throw new Error('Chưa có số ảnh sếp nào trong 3 ngày qua để gửi thử.');
  const report = buildGoiReport(latest.data, c.scope, c.metrics)!;
  report.title = `[Thử] ${report.title}`;
  const send = photo ?? kenhPhotoSender({ db }, now);
  const text = sendText ?? kenhTextSender({ db }, now);
  await sendGoiReport(db, to, report, c.kind, 'gửi thử ảnh tự chọn', now, send, async (x, t, bot) => { if (x.chat_id) await text(x.chat_id, t, bot); },
    photo ? undefined : { ds: theGoi(latest.data, c.scope, c.metrics, '[Thử] '), gui: kenhTheSender({ db }) });
  return { to: to.map((x) => x.name) };
}

/** Team để chọn: team Sale / CSKH ở Chia team, team MKT, và team cũ gắn ở danh bạ Zalo hoặc đã có trong gói (không mất team đang nhận). */
function teamList(web: { id: string; name: string; dept: string }[], mkt: { id: string; name: string }[], contacts: Contact[], store: GoiStore) {
  const out = new Map<string, { id: string; name: string; dept: string }>();
  for (const t of web) out.set(t.id, { id: t.id, name: t.name, dept: t.dept });
  for (const t of mkt) out.set(t.id, { id: t.id, name: t.name, dept: 'mkt' });
  for (const c of contacts) if (c.team_id && (c.dept === 'sale' || c.dept === 'cskh') && !out.has(c.team_id)) out.set(c.team_id, { id: c.team_id, name: c.team_name || c.team_id, dept: c.dept });
  for (const g of Object.values(store.people)) for (const t of g.teams) if (!out.has(t.id)) out.set(t.id, { ...t });
  return [...out.values()].sort((a, b) => a.dept.localeCompare(b.dept) || a.name.localeCompare(b.name, 'vi'));
}

export const XEM_KINDS = ['boss', 'bossYesterday', 'morning', 'slots', 'overdue', 'meeting', 'idle', 'alerts', 'custom'] as const;
export type XemKind = (typeof XEM_KINDS)[number];
/** labels: tên mục dưới từng ảnh nhỏ ở khung xem trước (cùng thứ tự pages), ví dụ "CSKH - Team A". */
export type XemResult = { pages: string[]; labels: string[]; texts: string[]; note: string };
const DEPT_LABEL: Record<string, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing', vandon: 'Vận đơn' };
/** Tên mục của một trang ảnh sếp: trang 5 ảnh theo nhãn trang, kiểu 2 ảnh cũ là Tổng quan / Chi tiết. */
export const bossPageLabel = (img: BossImage) => BOSS_PAGES.find((p) => p.page === img.page)?.label ?? (img.part === 1 ? 'Tổng quan' : 'Chi tiết');
/** Tên mục ảnh team: "CSKH - Team A". */
export const teamPageLabel = (t: { name: string; dept?: string }) => (t.dept && DEPT_LABEL[t.dept] ? `${DEPT_LABEL[t.dept]} - ${t.name}` : t.name);
const vnTime = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().replace('T', ' ').slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2');

/** Mẫu dữ liệu báo cáo team khi kho chưa có ảnh của team đó (số mẫu, ghi rõ là mẫu). */
function sampleMorning(team: GoiTeam, slot: string | null, today: string): MorningReport {
  const days = Array.from({ length: 14 }, (_, i) => ({ day: addDays(today, i - 14), net: 18_000_000 + ((i * 7) % 5) * 2_000_000, orders: 20 + (i % 4), created: 50, createdClosed: 22 }));
  return buildMorningReport({ team: team.name, dept: team.dept === 'cskh' ? 'cskh' : 'sale', today, days, monthNet: 240_000_000, goal: 600_000_000, workingDays: 26,
    people: [{ name: 'Nhân viên mẫu 1', net: 9_000_000, orders: 10, monthNet: 120_000_000, goal: 200_000_000 }, { name: 'Nhân viên mẫu 2', net: 6_000_000, orders: 7, monthNet: 80_000_000, goal: 200_000_000 }, { name: 'Nhân viên mẫu 3', net: 3_000_000, orders: 4, monthNet: 40_000_000, goal: null }],
    overdue: [{ who: 'Nhân viên mẫu 2', title: 'Gọi lại khách cũ' }], dueToday: [], ...(slot ? { slotHour: slot.slice(0, 2) } : {}) });
}

/** "Xem" cạnh từng mục của gói (anh Vũ 09/12/2026: "có demo xem trước khi tích vào luôn"): đúng tin người đó sẽ nhận, chưa gửi ai.
 *  Ảnh: lấy ảnh đã lưu gần nhất trong kho 3 ngày; chưa có thì vẽ từ số ảnh sếp đã lưu hoặc số mẫu. Không quét đơn gốc. */
export async function previewItem(db: D1Database, input: { kind?: unknown; teams?: unknown; custom?: unknown }, now = Date.now()): Promise<XemResult> {
  const kind = (XEM_KINDS as readonly unknown[]).includes(input.kind) ? (input.kind as XemKind) : null;
  if (!kind) throw new Error('Mục xem không hợp lệ.');
  if (kind === 'custom') { const r = await previewGoi(db, input.custom, now); return { pages: r.pages, labels: r.pages.map((_, i) => r.pages.length > 1 ? `Ảnh tự chọn ${i + 1}/${r.pages.length}` : 'Ảnh tự chọn'), texts: [], note: `Số của mốc ảnh sếp gần nhất (${vnTime(r.at)}).` }; }
  const today = todayVn(now);
  const save = async (imgs: Parameters<typeof saveMorningImage>[1][]) => { const ids: string[] = []; for (const i of imgs) ids.push(await saveMorningImage(db, i, now)); return ids; };
  if (kind === 'boss' || kind === 'bossYesterday') {
    const yRow = kind === 'bossYesterday' ? await db.prepare(`SELECT value,updated_at FROM app_settings WHERE ${IMG_KEYS} AND json_extract(value,'$.kind')='bossReport' AND json_extract(value,'$.data.until') IS NULL ORDER BY updated_at DESC LIMIT 1`).first<{ value: string; updated_at: string }>().catch(() => null) : null;
    const saved = yRow ? { data: (JSON.parse(yRow.value) as BossImage).data, at: yRow.updated_at } : await latestBossData(db, now);
    if (!saved) throw new Error('Chưa có số ảnh sếp nào trong 3 ngày qua. Đợi tới mốc ảnh sếp kế tiếp.');
    const list = kind === 'bossYesterday' ? bossImages(saved.data, true, BOSS_YESTERDAY_PAGES) : bossImages(saved.data, await bossFiveOn(db));
    const note = kind === 'bossYesterday' && !yRow ? `Chưa có ảnh hôm qua trong kho: đây là các trang ảnh hôm qua vẽ từ số ảnh sếp gần nhất (${vnTime(saved.at)}).` : `Số của ảnh sếp lưu lúc ${vnTime(saved.at)}. ${list.length} ảnh, chữ kèm mỗi ảnh ở dưới.`;
    return { pages: await save(list.map((x) => x.img)), labels: list.map((x) => `${bossPageLabel(x.img)}${kind === 'bossYesterday' ? ' (hôm qua)' : ''}`), texts: list.map((x) => x.text), note };
  }
  if (kind === 'morning' || kind === 'slots') {
    const teams = (Array.isArray(input.teams) ? input.teams : []).slice(0, 6).filter((t): t is GoiTeam => !!t && typeof t === 'object' && typeof (t as GoiTeam).id === 'string' && typeof (t as GoiTeam).name === 'string');
    if (!teams.length) throw new Error('Chọn ít nhất một team để xem báo cáo team.');
    const pages: string[] = [], labels: string[] = [], texts: string[] = [], notes: string[] = [];
    for (const t of teams) {
      labels.push(teamPageLabel(t));
      const row = await db.prepare(`SELECT key,value,updated_at FROM app_settings WHERE ${IMG_KEYS} AND json_extract(value,'$.kind') IS NULL AND json_extract(value,'$.team')=? AND json_extract(value,'$.headline') ${kind === 'morning' ? "='Doanh số hôm qua'" : "LIKE 'Doanh số tới%'"} ORDER BY updated_at DESC LIMIT 1`)
        .bind(t.name).first<{ key: string; value: string; updated_at: string }>().catch(() => null);
      if (row) { pages.push(row.key.slice('zalo_img:'.length)); texts.push(morningText(JSON.parse(row.value) as MorningReport)); notes.push(`${t.name}: ảnh đã gửi lúc ${vnTime(row.updated_at)}`); continue; }
      const r = sampleMorning(t, kind === 'slots' ? '12:00' : null, today);
      pages.push(...await save([r])); texts.push(morningText(r)); notes.push(`${t.name}: chưa có ảnh trong 3 ngày qua, đây là ảnh mẫu (số mẫu)`);
    }
    return { pages, labels, texts, note: notes.join(' · ') };
  }
  const task = (no: number, title: string, due: string): Task => ({ id: String(no), no, title, detail: '', assignee_id: '', assigner_id: '', parent_id: null, urgent: 0, due_date: due, status: 'dang_lam' as Task['status'], reason: '', created_at: '', updated_at: '', done_at: null });
  const sample: Record<Exclude<XemKind, 'boss' | 'bossYesterday' | 'morning' | 'slots' | 'custom'>, string[]> = {
    overdue: ['⚠️ Việc tới hạn hôm nay / quá hạn\n' + formatList([task(12, 'Gọi lại khách mẫu', today)]), 'Chậm tiến độ team\n' + formatOverdue([task(9, 'Nhân viên mẫu: Gửi báo giá', addDays(today, -2))])],
    meeting: ['Nhắc họp\n' + formatMeetingMessage({ id: 'm', no: 3, title: 'Họp team mẫu', place: 'Phòng họp', start_at: new Date(now + 3600000).toISOString(), note: '', created_by: '', cancelled_at: null })],
    idle: [formatIdleAlert('Nhân viên mẫu SALE', 75, '09:15')],
    alerts: [lowRateText('Team mẫu', '10:30', [{ sellerId: 'a', name: 'Nhân viên mẫu 1', base: 12, closed: 3, rate: 25 }, { sellerId: 'b', name: 'Nhân viên mẫu 2', base: 10, closed: 3, rate: 30 }])],
  };
  return { pages: [], labels: [], texts: sample[kind], note: 'Tin chữ mẫu (tên và số mẫu), đúng dạng tin người này sẽ nhận.' };
}
