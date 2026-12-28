import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { todayVn } from '@/lib/shared/report-time';
import { staffTenure } from '@/lib/teams/tenure';
import { versionedMemo } from '@/lib/shared/heavy-query';

// Lưu sẵn 5 phút, tính lại khi có lượt đồng bộ ghi dữ liệu mới; nhiều người mở cùng lúc thì tính một lần (tốc độ bước 1, 08/12/2026).
const memo = versionedMemo<Awaited<ReturnType<typeof staffTenure>>>(5 * 60000);

// Thâm niên T0, T1… của mọi nhân viên (cạnh tên trong các bảng). Chỉ trả ngày vào và số tháng, không trả trường nhạy cảm.
export async function GET() {
  if (!(await getSessionUser())) return unauthorized();
  const today = todayVn();
  return Response.json({ today, people: await memo(env.DB, today, () => staffTenure(env.DB, today)) }, { headers: { 'Cache-Control': 'private, max-age=3600' } });
}
