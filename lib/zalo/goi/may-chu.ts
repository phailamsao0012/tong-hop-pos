// Phần máy chủ của trang gói báo cáo (Giao việc → Cài đặt báo cáo, 09/12/2026): danh sách để tick, lưu gói, xem trước, gửi thử.
// Xem trước và gửi thử dùng số ảnh sếp đã lưu gần nhất (kho ảnh Zalo giữ 3 ngày), không quét đơn gốc ban ngày.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { parseWebTeams, WEB_TEAMS_KEY } from '@/lib/teams/web-teams';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { listContacts, writeZaloSetting, DEFAULT_ZALO_SETTINGS, type Contact } from '@/lib/zalo/zalo-work';
import { REPORT_SCHEDULE_KEY, parseReportSchedule, type ReportSchedule } from '@/lib/zalo/report-schedule';
import { bossReportData } from '@/lib/zalo/boss-data';
import type { BossData, BossImage } from '@/lib/zalo/boss-report';
import { ownerContacts } from '@/lib/zalo/alert-recipients';

import { sendZaloPhoto, createZaloSender } from '@/lib/zalo/zalo';
import { addDays, todayVn } from '@/lib/shared/report-time';
import { saveMorningImage } from '@/lib/zalo/morning-store';
import { GOI_KEY, cleanGoi, goiTimeOptions, type Goi, type GoiCustom, type GoiStore } from '@/lib/zalo/goi/goi';
import { loadGoiStore } from '@/lib/zalo/goi/chep';
import { buildGoiReport, goiText } from '@/lib/zalo/goi/danh-muc';
import { goiPages } from '@/lib/zalo/goi/trang';
import { sendGoiReport, type ZaloPhotoSend } from '@/lib/zalo/zalo-tick';

export async function loadSchedule(db: D1Database): Promise<ReportSchedule> {
  return parseReportSchedule((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(REPORT_SCHEDULE_KEY).first<{ value: string }>())?.value);
}

/** Số ảnh sếp đã lưu gần nhất (ảnh theo giờ). Demo chưa có ảnh nào thì tính số ảo của giờ hiện tại (D1 demo, không phải web thật). */
export async function latestBossData(db: D1Database, now = Date.now()): Promise<{ data: BossData; at: string } | null> {
  const row = await db.prepare("SELECT value,updated_at FROM app_settings WHERE key LIKE 'zalo_img:%' AND json_extract(value,'$.kind')='bossReport' ORDER BY updated_at DESC LIMIT 1")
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
  return {
    people: contacts.map((c) => ({ id: c.id, name: c.name, kind: c.kind, dept: c.dept || '', team: c.team_name || '', zalo: !!c.chat_id, userId: c.user_id ?? null })),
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
export async function testGoi(db: D1Database, custom: unknown, now = Date.now(), photo?: ZaloPhotoSend, sendText?: (chatId: string, text: string) => Promise<void>) {
  const schedule = await loadSchedule(db);
  const c: GoiCustom | null = cleanGoi({ custom }, schedule, false).custom;
  if (!c || !c.metrics.length) throw new Error('Chưa chọn con số nào.');
  const settings = { ...DEFAULT_ZALO_SETTINGS, ...JSON.parse((await db.prepare("SELECT value FROM app_settings WHERE key='zalo_settings_v1'").first<{ value: string }>())?.value ?? '{}') as object };
  const trial = Array.isArray(settings.alertTrialUsers) ? settings.alertTrialUsers as string[] : [];
  const to = await ownerContacts(db, await listContacts(db), trial);
  if (!to.length) throw new Error('Chưa chọn người nhận tin thử (Danh bạ Zalo → người nhận tin thử), hoặc người đó chưa nối Zalo.');
  const latest = await latestBossData(db, now);
  if (!latest) throw new Error('Chưa có số ảnh sếp nào trong 3 ngày qua để gửi thử.');
  const report = buildGoiReport(latest.data, c.scope, c.metrics)!;
  report.title = `[Thử] ${report.title}`;
  const send = photo ?? ((chatId: string, url: string, caption: string) => sendZaloPhoto(env.ZALO_BOT_TOKEN, chatId, url, caption, db, now));
  const text = sendText ?? createZaloSender(db, now);
  await sendGoiReport(db, to, report, c.kind, 'gửi thử ảnh tự chọn', now, send, async (x, t) => { if (x.chat_id) await text(x.chat_id, t); });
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
