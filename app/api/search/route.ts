import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { checkSearchLimit } from '@/lib/shared/search-limit';
import { findRecords, recordPlan } from '@/lib/shared/tim-ban-ghi';
import { listEmployees } from '@/lib/teams/employees';
import { isBoss } from '@/lib/zalo/zalo-work';

// Ô Tìm mọi thứ: bản ghi (nhân viên, khách, đơn, việc, họp, sản phẩm, POS) cho một chữ gõ. Quyền và chỉ mục: lib/shared/tim-ban-ghi.ts.
// Không ghi chữ người dùng gõ vào nhật ký hay sổ lượt xem.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 60);
  const plan = recordPlan(q, user);
  // Khách và đơn dùng chung hạn mức tìm với ô tìm ở trang Khách hàng / Đơn nguồn.
  if (plan.has('customer') || plan.has('order')) {
    const limited = await checkSearchLimit(env, user.userId);
    if (limited) return limited;
  }
  const result = await findRecords(q, user, {
    db: env.DB,
    employees: async () => (await listEmployees(user.team)).results,
    workBoss: () => isBoss(env.DB, user),
  });
  return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
