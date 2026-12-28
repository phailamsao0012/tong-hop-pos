// Tài khoản đăng nhập nối với người nào trên POS. Tách khỏi lib/reports/order-access.ts (28/12/2026) để phiên đăng nhập và mọi đường dùng chung một cách nối.
import { todayVn } from '@/lib/shared/report-time';

/** Lấy danh sách mã tài khoản Pancake POS (pos_user_id) của chính người dùng đang đăng nhập. */
export async function ownPosUserIds(db: D1Database, user: { userId: string; email?: string }, today = todayVn()): Promise<string[]> {
  const out = new Set<string>();
  const empRows = await db
    .prepare("SELECT id FROM hr_employees WHERE main_user_id=? AND status<>'da_nghi' AND (left_on IS NULL OR left_on>=?)")
    .bind(user.userId, today)
    .all<{ id: string }>()
    .catch(() => ({ results: [] as { id: string }[] }));

  let empId = empRows.results.length === 1 ? empRows.results[0].id : null;
  if (!empId) {
    const saved = await db
      .prepare('SELECT value FROM app_settings WHERE key=?')
      .bind(`user_employee:${user.userId}`)
      .first<{ value: string }>()
      .catch(() => null);
    if (saved?.value) empId = saved.value;
  }

  if (empId) {
    const posRows = await db
      .prepare("SELECT pos_user_id FROM hr_pos_team WHERE employee_id=? AND status<>'da_nghi'")
      .bind(empId)
      .all<{ pos_user_id: string }>()
      .catch(() => ({ results: [] as { pos_user_id: string }[] }));
    for (const r of posRows.results) if (r.pos_user_id) out.add(r.pos_user_id);
  }

  if (user.email) {
    const byEmail = await db
      .prepare('SELECT DISTINCT user_id FROM pos_users WHERE lower(email)=lower(?)')
      .bind(user.email)
      .all<{ user_id: string }>()
      .catch(() => ({ results: [] as { user_id: string }[] }));
    for (const r of byEmail.results) if (r.user_id) out.add(r.user_id);
  }
  return [...out];
}
