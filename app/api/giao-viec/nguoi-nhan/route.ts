import { bossRoute } from '../me/route';
import { listContacts, writeZaloSetting } from '@/lib/zalo/zalo-work';
import { REPORT_RECIPIENTS_KEY, loadRecipients, validateRecipients } from '@/lib/zalo/report-recipients';

// Ai nhận báo cáo nào (Giao việc → Cài đặt báo cáo, anh Vũ 04/12/2026). Xem: người được giao việc. Lưu: chỉ chủ hệ thống.
// Hàng = sếp và leader đang hoạt động, đã nối Zalo. director: sếp có tài khoản vai trò Giám đốc (mặc định nhận báo cáo sáng / ca từng team).
export async function GET(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const contacts = (await listContacts(db)).filter((c) => c.active && c.chat_id && (c.kind === 'boss' || c.kind === 'leader'));
    const userIds = contacts.map((c) => c.user_id).filter((x): x is string => !!x);
    const directors = userIds.length
      ? new Set((await db.prepare(`SELECT id FROM users WHERE disabled=0 AND role='director' AND id IN (${userIds.map(() => '?').join(',')})`).bind(...userIds).all<{ id: string }>()).results.map((r) => r.id))
      : new Set<string>();
    return {
      people: contacts.map((c) => ({ id: c.id, name: c.name, kind: c.kind, team: c.team_name || '', director: c.kind === 'boss' && !!c.user_id && directors.has(c.user_id) })),
      recipients: await loadRecipients(db),
      owner: user.role === 'owner',
    };
  });
}

export async function PUT(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { recipients?: unknown } | null;
    const ids = new Set((await listContacts(db)).map((c) => c.id));
    const recipients = validateRecipients(body?.recipients, ids);
    await writeZaloSetting(db, REPORT_RECIPIENTS_KEY, recipients);
    return { ok: true, recipients };
  }, true);
}
