import { bossRoute } from '../me/route';
import { listContacts, readZaloSetting, writeZaloSetting } from '@/lib/zalo/zalo-work';
import { REPORT_SCHEDULE_KEY, parseReportSchedule } from '@/lib/zalo/report-schedule';
import { REPORT_RECIPIENTS_KEY, directorUserIds, loadRecipients, validateRecipients } from '@/lib/zalo/report-recipients';

// Ai nhận báo cáo nào (Giao việc → Cài đặt báo cáo, anh Vũ 04/12/2026). Xem: người được giao việc. Lưu: chỉ chủ hệ thống.
// Hàng = sếp và leader đang hoạt động, đã nối Zalo. director: sếp có tài khoản vai trò Giám đốc (mặc định nhận báo cáo sáng / ca từng team).
// bossTimes / yesterdayTime: lịch ảnh sếp hiện tại, để chọn ảnh nào, mốc nào cho từng người (07/12/2026); chỉ chọn trong các mốc đang có.
const bossSchedule = async (db: D1Database) => parseReportSchedule(await readZaloSetting<unknown>(db, REPORT_SCHEDULE_KEY, null)).boss;
export async function GET(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const contacts = (await listContacts(db)).filter((c) => c.active && c.chat_id && (c.kind === 'boss' || c.kind === 'leader'));
    const userIds = contacts.map((c) => c.user_id).filter((x): x is string => !!x);
    const directors = await directorUserIds(db, userIds);
    return {
      people: contacts.map((c) => ({ id: c.id, name: c.name, kind: c.kind, team: c.team_name || '', director: c.kind === 'boss' && !!c.user_id && directors.has(c.user_id) })),
      recipients: await loadRecipients(db),
      ...await bossSchedule(db).then((b) => ({ bossTimes: [...b.times].sort(), yesterdayTime: b.yesterdayTime })),
      owner: user.role === 'owner',
    };
  });
}

export async function PUT(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { recipients?: unknown } | null;
    const ids = new Set((await listContacts(db)).map((c) => c.id));
    const recipients = validateRecipients(body?.recipients, ids, (await bossSchedule(db)).times);
    await writeZaloSetting(db, REPORT_RECIPIENTS_KEY, recipients);
    return { ok: true, recipients };
  }, true);
}
