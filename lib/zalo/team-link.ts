// Gắn Zalo cho Mentor / Leader ngay ở trang Chia team (anh Vũ 03/11/2026).
// Mỗi tài khoản đăng nhập có một người nhận việc Zalo (kind 'leader'), gắn với team đầu tiên được bấm.
// Team không có Leader vẫn chạy bình thường: không bắt buộc gắn ai.
// Từ 06/11/2026 (anh Vũ: "ưu tiên nối zalo trước" tài khoản web): Mentor / Leader là người trong team, nối Zalo theo người,
// lưu user_id = 'pos:<mã người POS>' (không cần tài khoản web). Người nhận cũ gắn theo tài khoản vẫn chạy.
export const posKey = (posId: string | null | undefined) => posId ? `pos:${posId}` : null;
const ownsTeam = (key: string | null | undefined, t: { mentorUserId?: string | null; leaderUserId?: string | null; mentorPosId?: string | null; leaderPosId?: string | null }) =>
  !!key && (key === t.mentorUserId || key === t.leaderUserId || key === posKey(t.mentorPosId) || key === posKey(t.leaderPosId));
import {
  MARKETING_TEAMS_KEY,
  VANDON_TEAMS_KEY,
  parseMarketingTeams,
} from '@/lib/teams/marketing-teams';
import {
  WEB_TEAMS_KEY,
  parseWebTeams,
  type WebTeam,
} from '@/lib/teams/web-teams';
import {
  createPairCode,
  saveContact,
  type Contact,
} from '@/lib/zalo/zalo-work';

export type TeamZaloState = {
  userId: string;
  linked: boolean;
  teamName: string;
};

/** Trạng thái Zalo của các tài khoản đã có người nhận việc. */
export async function teamZaloStates(db: D1Database): Promise<TeamZaloState[]> {
  const rows = (
    await db
      .prepare(
        "SELECT user_id,chat_id,team_name FROM zalo_contacts WHERE kind='leader' AND active=1 AND user_id IS NOT NULL ORDER BY created_at",
      )
      .all<Pick<Contact, 'user_id' | 'chat_id' | 'team_name'>>()
  ).results;
  const out = new Map<string, TeamZaloState>();
  for (const r of rows) {
    const was = out.get(r.user_id!);
    if (!was || (!was.linked && r.chat_id))
      out.set(r.user_id!, {
        userId: r.user_id!,
        linked: !!r.chat_id,
        teamName: r.team_name,
      });
  }
  return [...out.values()];
}

/** Tạo (hoặc dùng lại) người nhận việc của tài khoản rồi cấp mã nối 6 số. */
export async function linkTeamZalo(
  db: D1Database,
  input: {
    userId: string;
    name: string;
    teamId: string;
    teamName: string;
    /** '' cho team MKT: chưa có báo cáo số MKT, vẫn nhận việc qua Zalo. */
    dept: 'sale' | 'cskh' | '';
  },
  now = Date.now(),
) {
  const found = await db
    .prepare(
      "SELECT * FROM zalo_contacts WHERE kind='leader' AND active=1 AND user_id=? ORDER BY chat_id IS NULL, created_at LIMIT 1",
    )
    .bind(input.userId)
    .first<Contact>();
  const contact =
    found ??
    (await saveContact(
      db,
      {
        kind: 'leader',
        name: input.name.slice(0, 60),
        user_id: input.userId,
        team_id: input.teamId,
        team_name: input.teamName,
        dept: input.dept,
        active: 1,
      },
      now,
    ));
  if (contact.chat_id)
    return { linked: true as const, teamName: contact.team_name };
  return {
    linked: false as const,
    code: await createPairCode(db, contact.id, now),
    teamName: contact.team_name,
  };
}

/** Gắn Zalo cho Mentor / Leader của một team đã lưu. Trả lỗi bằng chữ khi không hợp lệ. */
export async function linkSavedTeamZalo(
  db: D1Database,
  teamId: unknown,
  userId: unknown,
  now = Date.now(),
) {
  const rows = (
    await db
      .prepare('SELECT key,value FROM app_settings WHERE key IN (?,?,?)')
      .bind(WEB_TEAMS_KEY, MARKETING_TEAMS_KEY, VANDON_TEAMS_KEY)
      .all<{ key: string; value: string }>()
  ).results;
  const value = (key: string) => rows.find((r) => r.key === key)?.value;
  // Team MKT cũng gắn được Zalo cho Mentor / Leader (anh Vũ 03/11/2026).
  const team =
    parseWebTeams(value(WEB_TEAMS_KEY)).find((t) => t.id === teamId) ??
    [...parseMarketingTeams(value(MARKETING_TEAMS_KEY)), ...parseMarketingTeams(value(VANDON_TEAMS_KEY))]
      .filter((t) => t.id === teamId)
      .map((t) => ({ ...t, dept: '' as const }))[0];
  if (!team) return { error: 'Lưu cách chia team trước rồi mới gắn Zalo.' };
  if (
    typeof userId !== 'string' ||
    !ownsTeam(userId, team)
  )
    return {
      error: 'Người này chưa được lưu làm Mentor hoặc Leader của team.',
    };
  const account = userId.startsWith('pos:')
    ? await db
        .prepare("SELECT ? AS id,MAX(name) AS name FROM pos_users WHERE user_id=? AND name<>'' HAVING COUNT(*)>0")
        .bind(userId, userId.slice(4))
        .first<{ id: string; name: string }>()
    : await db
        .prepare(
          "SELECT id,COALESCE(NULLIF(name,''),email) AS name FROM users WHERE id=? AND disabled=0",
        )
        .bind(userId)
        .first<{ id: string; name: string }>();
  if (!account) return { error: 'Tài khoản không còn dùng được.' };
  return {
    team,
    result: await linkTeamZalo(
      db,
      {
        userId: account.id,
        name: account.name,
        teamId: team.id,
        teamName: team.name,
        dept: team.dept,
      },
      now,
    ),
  };
}

/**
 * Nối Zalo ngay ở trang Tài khoản (anh Vũ 07/11/2026: "cho nối zalo ở cả phần tài khoản đi").
 * Người nhận gắn theo tài khoản web; tài khoản đang là Mentor / Leader của team nào thì nhận báo cáo team đó,
 * chưa phụ trách team nào thì vẫn nhận việc qua Zalo.
 */
export async function linkAccountZalo(db: D1Database, userId: unknown, now = Date.now()) {
  if (typeof userId !== 'string' || !userId) return { error: 'Thiếu tài khoản.' };
  const account = await db
    .prepare("SELECT id,COALESCE(NULLIF(name,''),email) AS name FROM users WHERE id=? AND disabled=0")
    .bind(userId)
    .first<{ id: string; name: string }>();
  if (!account) return { error: 'Tài khoản không còn dùng được.' };
  const saved = await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>();
  const team = parseWebTeams(saved?.value).find((t) => ownsTeam(account.id, t));
  return {
    account,
    result: await linkTeamZalo(db, { userId: account.id, name: account.name, teamId: team?.id ?? '', teamName: team?.name ?? '', dept: team?.dept ?? '' }, now),
  };
}

/**
 * Báo cáo Zalo gửi theo team (anh Vũ 03/11/2026: "leader mentor đều được nhận"): người nhận gắn với tài khoản web
 * nhận báo cáo của MỌI team mình là Mentor hoặc Leader ở trang Chia team; người nhận cũ (không gắn tài khoản,
 * hoặc chưa phụ trách team nào) nhận theo team của mình như trước. Mỗi phần tử là người nhận, mang team cần báo.
 */
export function reportTargets(
  contacts: Contact[],
  teams: WebTeam[],
  directors: Contact[] = [],
): Contact[] {
  const list = contacts.flatMap((c) => {
    const mine = c.user_id
      ? teams.filter((t) => ownsTeam(c.user_id, t))
      : [];
    if (!mine.length) return c.team_id ? [c] : [];
    return mine.map((t) => ({
      ...c,
      team_id: t.id,
      team_name: t.name,
      dept: t.dept,
    }));
  });
  // Giám đốc kinh doanh (anh Vũ 03/11/2026: "cả giám đốc kinh doanh là anh Nghĩa nữa") nhận ảnh của mọi team.
  const all = new Map<
    string,
    Pick<Contact, 'team_id' | 'team_name' | 'dept'>
  >();
  for (const t of teams)
    all.set(t.id, { team_id: t.id, team_name: t.name, dept: t.dept });
  for (const c of list)
    if (!all.has(c.team_id!))
      all.set(c.team_id!, {
        team_id: c.team_id,
        team_name: c.team_name,
        dept: c.dept,
      });
  return [
    ...list,
    ...directors.flatMap((d) => [...all.values()].map((t) => ({ ...d, ...t }))),
  ];
}

/** leaders: người nhận kind 'leader'; bosses: người nhận kind 'boss' (mặc định chỉ ai có tài khoản vai trò Giám đốc mới nhận từng team).
 *  pick (Ai nhận báo cáo nào, 04/12/2026): chọn sếp nào nhận bản từng team; director = sếp đó có vai trò Giám đốc. */
export async function loadReportTargets(
  db: D1Database,
  leaders: Contact[],
  bosses: Contact[] = [],
  pick: (boss: Contact, director: boolean) => boolean = (_b, director) => director,
) {
  const saved = await db
    .prepare('SELECT value FROM app_settings WHERE key=?')
    .bind(WEB_TEAMS_KEY)
    .first<{ value: string }>();
  const ids = bosses.map((b) => b.user_id).filter((x): x is string => !!x);
  const directorIds = ids.length
    ? new Set(
        (
          await db
            .prepare(
              `SELECT id FROM users WHERE disabled=0 AND role='director' AND id IN (${ids.map(() => '?').join(',')})`,
            )
            .bind(...ids)
            .all<{ id: string }>()
        ).results.map((r) => r.id),
      )
    : new Set<string>();
  return reportTargets(
    leaders,
    parseWebTeams(saved?.value),
    bosses.filter((b) => pick(b, !!b.user_id && directorIds.has(b.user_id))),
  );
}
