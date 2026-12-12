// Danh bạ + team cho máy chủ chat (plan 2026-12-12-nhan-tin-trong-app, C3 + C7). Web tổng chỉ ĐỌC: tài khoản đang hoạt động
// (không gồm Chờ duyệt, dùng thử, bị khoá), tên, chức danh, team. Không trả email, SĐT hay trường nhạy cảm nào.
import { env } from 'cloudflare:workers';
import { ensureAuthSchema } from '@/lib/auth/auth-schema';
import { parseWebTeams, WEB_TEAMS_KEY, type WebTeam } from '@/lib/teams/web-teams';

export const CHAT_BAD_WORDS_KEY = 'chat_bad_words';

export type ChatPerson = { uid: string; name: string; title: string | null; team: string | null };
export type ChatTeam = { key: string; name: string; uids: string[]; leaderUids: string[] };
type UserIn = { id: string; name: string; title: string | null; employee_id: string | null };
type PosTeamIn = { pos_user_id: string; employee_id: string; team: string; title: string | null; leader_employee_id: string | null };

const NO_TEAM = /^(chưa vào team|none|)$/i;

/** Ghép tài khoản ↔ hồ sơ nhân sự ↔ tài khoản POS thành danh bạ + nhóm theo team. Team chia trên web tổng ưu tiên, người còn lại theo team web nhân sự. */
export function buildChatDirectory(input: { users: UserIn[]; posTeam: PosTeamIn[]; webTeams: WebTeam[] }): { people: ChatPerson[]; teams: ChatTeam[] } {
  const empUser = new Map<string, string>();
  for (const u of input.users) if (u.employee_id) empUser.set(u.employee_id, u.id);
  const posUser = new Map<string, string>();
  for (const p of input.posTeam) { const u = empUser.get(p.employee_id); if (u) posUser.set(p.pos_user_id, u); }
  const userIds = new Set(input.users.map((u) => u.id));
  const teamOf = new Map<string, string>();
  const teams: ChatTeam[] = [];
  const placed = new Set<string>();
  for (const t of input.webTeams) {
    const uids = [...new Set(t.memberIds.map((id) => posUser.get(id)).filter((x): x is string => !!x))];
    const leaders = [t.leaderUserId, t.mentorUserId].filter((x): x is string => !!x && userIds.has(x));
    for (const id of [t.leaderPosId, t.mentorPosId]) { const u = id ? posUser.get(id) : undefined; if (u) leaders.push(u); }
    for (const u of uids) { placed.add(u); if (!teamOf.has(u)) teamOf.set(u, t.name); }
    if (uids.length) teams.push({ key: t.id, name: t.name, uids, leaderUids: [...new Set(leaders)].filter((u) => uids.includes(u) || userIds.has(u)) });
  }
  const hr = new Map<string, { uids: Set<string>; leaders: Set<string> }>();
  for (const p of input.posTeam) {
    const u = posUser.get(p.pos_user_id);
    if (!u || placed.has(u) || NO_TEAM.test(p.team.trim())) continue;
    if (!teamOf.has(u)) teamOf.set(u, p.team);
    const g = hr.get(p.team) ?? { uids: new Set<string>(), leaders: new Set<string>() };
    g.uids.add(u);
    const lead = p.leader_employee_id ? empUser.get(p.leader_employee_id) : undefined;
    if (lead) g.leaders.add(lead);
    hr.set(p.team, g);
  }
  for (const [name, g] of hr) {
    for (const l of g.leaders) g.uids.add(l);
    teams.push({ key: `hr:${name}`, name, uids: [...g.uids], leaderUids: [...g.leaders] });
  }
  const titleOf = new Map<string, string>();
  for (const p of input.posTeam) { const u = posUser.get(p.pos_user_id); if (u && p.title && !titleOf.has(u)) titleOf.set(u, p.title); }
  const people = input.users.map((u) => ({ uid: u.id, name: u.name, title: titleOf.get(u.id) ?? (u.title || null), team: teamOf.get(u.id) ?? null }));
  return { people, teams };
}

export async function loadChatDirectory() {
  await ensureAuthSchema();
  const db = env.DB;
  const [users, posTeam, webTeams, bad] = await Promise.all([
    db.prepare(`SELECT u.id, u.name, u.title, COALESCE((SELECT e.id FROM hr_employees e WHERE e.main_user_id=u.id LIMIT 1),(SELECT value FROM app_settings WHERE key='user_employee:'||u.id)) AS employee_id
      FROM users u WHERE u.disabled=0 AND u.status<>'cho_duyet' AND COALESCE(u.is_demo,0)=0`).all<UserIn>(),
    db.prepare("SELECT pos_user_id, employee_id, team, title, leader_employee_id FROM hr_pos_team WHERE status<>'da_nghi'").all<PosTeamIn>().catch(() => ({ results: [] as PosTeamIn[] })),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>(),
    db.prepare('SELECT value FROM app_settings WHERE key=?').bind(CHAT_BAD_WORDS_KEY).first<{ value: string }>(),
  ]);
  const dir = buildChatDirectory({ users: users.results, posTeam: posTeam.results, webTeams: parseWebTeams(webTeams?.value) });
  let badWords: string[] = [];
  try { const parsed: unknown = JSON.parse(bad?.value ?? '[]'); if (Array.isArray(parsed)) badWords = parsed.filter((w): w is string => typeof w === 'string'); } catch { /* bỏ qua */ }
  return { ...dir, badWords, updatedAt: new Date().toISOString() };
}

export async function saveChatBadWords(words: string[]) {
  const clean = [...new Set(words.map((w) => w.trim()).filter((w) => w && w.length <= 40))].slice(0, 500);
  await env.DB.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at')
    .bind(CHAT_BAD_WORDS_KEY, JSON.stringify(clean), new Date().toISOString()).run();
  return clean;
}
export async function chatBadWords() {
  const row = await env.DB.prepare('SELECT value FROM app_settings WHERE key=?').bind(CHAT_BAD_WORDS_KEY).first<{ value: string }>();
  try { const v: unknown = JSON.parse(row?.value ?? '[]'); return Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : []; } catch { return []; }
}
