import { env } from 'cloudflare:workers';
import { staffNames, teamSources } from '@/lib/teams/teams-api';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { groupTeams, mentorMap, type DeptRow, type TeamRow } from '@/lib/teams/hr-teams';
import { mktTeams } from '@/lib/teams/mkt-teams-source';
import { accountsOf } from '@/lib/shared/mkt-person';
import { todayVn } from '@/lib/shared/report-time';
import { WEB_TEAMS_KEY, WEB_TEAM_ID, overlayWebTeams, parseWebTeams } from '@/lib/teams/web-teams';
import type { HrTeamGroup } from '@/lib/teams/hr-teams';

// Team Sale / CSKH theo web nhân sự: ?team=sale|cskh → các team, Leader, Mentor, Trưởng phòng và tài khoản POS của từng người (người đã nghỉ không tính).
// ?list=1: chỉ danh sách team của cả Sale và CSKH (mã, tên, chi nhánh, bộ phận, số người) cho ô chọn team trên thanh lọc; tài khoản bị giới hạn
// một bộ phận chỉ nhận team của bộ phận đó (scopeApi đã ghi ?team=).
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  // Mentor / Leader đã gán team: chỉ nhận đúng các team mình cầm (trang KPI chỉ xem team mình, anh Vũ 07/12/2026).
  const scope = user.teamScope ? new Set(user.teamScope.ids) : null;
  const mineOnly = <T extends { id: string }>(list: T[]) => scope ? list.filter((t) => scope.has(t.id)) : list;
  const params = new URL(request.url).searchParams;
  const asked = params.get('team');
  const day = todayVn();
  const [rows, depts, offices, mentors, settings] = await teamSources(day);
  const officeMap = new Map((offices.results as { id: string; name: string }[]).map((o) => [o.id, o.name]));
  const mentorOf = mentorMap(mentors.results as { team_id: string; name: string }[]);
  // Team chia trên web tổng (lib/web-teams.ts) ghép đè lên team web nhân sự, trừ khi nguồn team đặt là web nhân sự.
  const values = new Map((settings.results as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  const saved = values.get('team_source') === 'hr' ? [] : parseWebTeams(values.get(WEB_TEAMS_KEY));
  const nameOf = saved.length || asked !== 'sale' && asked !== 'cskh' ? await staffNames() : new Map<string, string>();
  const member = (id: string) => ({ posUserId: id, name: nameOf.get(id) ?? id, level: null, title: null, isLeader: false, active: true, joinedOn: null });
  const overlay = (team: 'sale' | 'cskh') => overlayWebTeams(
    groupTeams(rows.results as TeamRow[], depts.results as DeptRow[], officeMap, team, mentorOf),
    saved.filter((t) => t.dept === team).map((t): HrTeamGroup => ({ id: t.id, name: t.name, parent: null, office: t.office, leader: null, head: null, mentor: null, members: t.memberIds.map(member).sort((a, b) => a.name.localeCompare(b.name, 'vi')) })),
  );
  const group = (team: 'sale' | 'cskh') => overlay(team).teams;
  if (params.get('list') === '1') {
    const depts: ('sale' | 'cskh')[] = asked === 'sale' || asked === 'cskh' ? [asked] : ['sale', 'cskh'];
    // Đã chia team ở Cài đặt → Chia team thì ô Team chỉ hiện đúng các team đó (anh Vũ 03/11/2026: "toàn tên lạ"), không kèm team cũ của web nhân sự.
    const teams: ListTeam[] = depts.flatMap((dept) => { const o = saved.some((t) => t.dept === dept) ? onlyWeb(overlay(dept)) : overlay(dept); return o.teams.filter((t) => t.id !== 'none').map((t) => listTeam(t.id, t.name, t.office, dept, t.mentor ?? null, t.members.map((m) => ({ id: m.posUserId, name: m.name })), o.parent.get(t.id) ?? null)); });
    if (asked !== 'sale' && asked !== 'cskh') {
      const mkt = await mktTeams(env.DB);
      teams.push(...mkt.teams.map((t) => listTeam(t.id, t.name, t.office ?? null, 'mkt', t.mentor ?? null, t.memberNames ? t.memberNames.flatMap((name) => { const acc = accountsOf(name, t.memberAccounts); return acc.length ? acc.map((a) => ({ id: '', name, acc: a })) : [{ id: '', name }]; }) : t.memberIds.map((id) => ({ id, name: nameOf.get(id) ?? id })))));
    }
    return Response.json({ teams: mineOnly(teams) }, { headers: { 'Cache-Control': 'private, max-age=60' } });
  }
  const team = asked === 'cskh' ? 'cskh' : 'sale';
  return Response.json({ team, teams: mineOnly(group(team)), linked: rows.results.length > 0 || saved.length > 0 }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}

/** acc: tài khoản POS của người lấy tên theo web nhân sự (id để trống nên ô POS không ẩn họ), để bấm tên xem riêng ở trang Marketing. */
type Ref = { id: string; name: string; acc?: string };
type ListTeam = { id: string; name: string; office: string | null; dept: 'sale' | 'cskh' | 'mkt'; people: number; mentor: string | null; members: string[]; memberRefs: Ref[]; group: string | null };
/** Một dòng trong ô chọn team; members là tên thành viên để xổ ra xem (anh Vũ 22/10/2026). Một người có tài khoản ở nhiều POS chỉ tính một lần. */
/** group: thư mục mẹ ở ô Team (team web tổng nằm dưới team web nhân sự chứa họ).
 *  memberRefs: mã tài khoản kèm tên, để ô Team chỉ hiện người của POS đang chọn (anh Vũ 02/11/2026). */
function listTeam(id: string, name: string, office: string | null, dept: ListTeam['dept'], mentor: string | null, refs: Ref[], group: string | null = null): ListTeam {
  const members = [...new Set(refs.map((r) => r.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  return { id, name, office, dept, people: members.length, mentor, members, memberRefs: refs.filter((r) => r.name), group };
}

/** Chỉ giữ team chia trên web tổng (mã wt_), bỏ thư mục mẹ theo team web nhân sự. */
function onlyWeb<G extends { id: string }>(o: { teams: G[]; parent: Map<string, string> }) {
  return { teams: o.teams.filter((t) => WEB_TEAM_ID.test(t.id)), parent: new Map<string, string>() };
}
