// Chép gói lần đầu từ đúng những gì từng người đang nhận (gói báo cáo Zalo từng người, anh Vũ duyệt 09/12/2026). Chạy một lần khi
// chưa có khoá GOI_KEY: lượt cron đầu tiên sau khi lên bản, hoặc lần đầu mở trang cài đặt. Sau đó chỉ anh sửa.
import type { Contact } from '@/lib/zalo/zalo-work';
import type { WebTeam } from '@/lib/teams/web-teams';
import { receives, type RecipientMap } from '@/lib/zalo/report-recipients';
import { reportTargets } from '@/lib/zalo/team-link';
import type { ReportSchedule, Repeat } from '@/lib/zalo/report-schedule';
import { ALL_DAYS, GOI_KEY, emptyGoi, parseGoiStore, type Goi, type GoiStore } from '@/lib/zalo/goi/goi';
import { WEB_TEAMS_KEY, parseWebTeams } from '@/lib/teams/web-teams';
import { listContacts } from '@/lib/zalo/zalo-work';
import { directorUserIds, loadRecipients } from '@/lib/zalo/report-recipients';
import { mktLeaderContacts } from '@/lib/zalo/alert-recipients';
import { mktTeams } from '@/lib/teams/mkt-teams-source';

const daysOfRepeat = (r: Repeat) => (r.mode === 'days' ? [...r.days] : [...ALL_DAYS]);

/**
 * Gói chép từ đúng những gì từng người đang nhận lúc lên bản (anh Vũ: "để không ai mất ảnh"): bảng "Ai nhận báo cáo nào"
 * (lib/zalo/report-recipients.ts, mặc định theo vai trò), team của Mentor / Leader và Giám đốc (reportTargets), lịch chung.
 * Lặp "một lần vào ngày …" của lịch chung vẫn do lịch chung giữ (gói để đủ 7 ngày).
 * sales: người nhận cảnh báo chốt thấp khi tắt chạy thử (leader team Sale); mkt: Leader / Mentor team MKT (mktLeaderContacts).
 */
export function fromCurrent(input: {
  contacts: Contact[]; teams: WebTeam[]; recipients: RecipientMap; directorUserIds: Set<string>; schedule: ReportSchedule;
  mktLeaderIds: Set<string>;
}): Record<string, Goi> {
  const { contacts, teams, recipients, directorUserIds, schedule, mktLeaderIds } = input;
  const active = contacts.filter((c) => c.active);
  const director = (c: Contact) => c.kind === 'boss' && !!c.user_id && directorUserIds.has(c.user_id);
  const leaders = active.filter((c) => c.kind === 'leader');
  const bosses = active.filter((c) => c.kind === 'boss' && c.chat_id);
  // Như vòng báo cáo team trong zalo-tick: leader theo team mình phụ trách; sếp Giám đốc được tick báo cáo sáng / ca nhận mọi team.
  const pickBoss = (b: Contact, dir: boolean) => receives(recipients, b, 'morning', dir) || receives(recipients, b, 'slots', dir);
  const targets = reportTargets(leaders, teams, bosses.filter((b) => pickBoss(b, director(b))));
  const out: Record<string, Goi> = {};
  for (const c of active) {
    const g = emptyGoi(), dir = director(c);
    const mine = targets.filter((t) => t.id === c.id && t.team_id);
    for (const t of mine) if (!g.teams.some((x) => x.id === t.team_id)) g.teams.push({ id: t.team_id!, name: t.team_name, dept: t.dept });
    if (g.teams.length && receives(recipients, c, 'morning', dir)) g.morning = { times: [schedule.morning.time], days: daysOfRepeat(schedule.morning.repeat) };
    if (g.teams.length && receives(recipients, c, 'slots', dir)) g.slots = { times: [...schedule.slots.times], days: daysOfRepeat(schedule.slots.repeat) };
    if (receives(recipients, c, 'bossTimes', dir)) g.boss = { times: [...schedule.boss.times], days: [...ALL_DAYS] };
    if (receives(recipients, c, 'bossYesterday', dir) && schedule.boss.yesterdayTime) g.bossYesterday = { times: [schedule.boss.yesterdayTime], days: [...ALL_DAYS] };
    g.overdue = receives(recipients, c, 'overdue', dir);
    g.meeting = receives(recipients, c, 'meeting', dir);
    // Báo nhân viên lâu không nhận số: leader Sale (như vòng idle cũ); cảnh báo: leader team Sale và Leader / Mentor team MKT.
    g.idle = c.kind === 'leader' && c.dept === 'sale' && !!c.team_id;
    g.alerts = (c.kind === 'leader' && g.teams.some((t) => t.dept === 'sale')) || mktLeaderIds.has(c.id);
    out[c.id] = g;
  }
  return out;
}


/** Kho gói đang dùng. Chưa có thì chép từ cách nhận hiện tại và ghi một lần (INSERT … DO NOTHING: hai lượt cùng lúc không ghi đè nhau). */
export async function loadGoiStore(db: D1Database, schedule: ReportSchedule, now = Date.now()): Promise<GoiStore> {
  const read = async () => parseGoiStore((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(GOI_KEY).first<{ value: string }>())?.value ?? null, schedule);
  const have = await read();
  if (have) return have;
  const store = await currentAsStore(db, schedule, now);
  await db.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING').bind(GOI_KEY, JSON.stringify(store), new Date(now).toISOString()).run();
  return (await read()) ?? store;
}

/** Cách nhận hiện tại (trước khi có gói) dưới dạng kho gói; không ghi gì. */
export async function currentAsStore(db: D1Database, schedule: ReportSchedule, now = Date.now()): Promise<GoiStore> {
  const contacts = await listContacts(db);
  const teamsRow = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>();
  const userIds = contacts.filter((c) => c.kind === 'boss' && c.user_id).map((c) => c.user_id!);
  const mkt = await mktTeams(db).then((r) => r.teams).catch(() => []);
  const people = fromCurrent({
    contacts, teams: parseWebTeams(teamsRow?.value), recipients: await loadRecipients(db), directorUserIds: await directorUserIds(db, userIds), schedule,
    mktLeaderIds: new Set(mktLeaderContacts(contacts, mkt).map((c) => c.id)),
  });
  return { v: 1, at: new Date(now).toISOString(), people };
}
