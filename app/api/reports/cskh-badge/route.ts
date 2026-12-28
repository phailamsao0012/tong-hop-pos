import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { env } from 'cloudflare:workers';
import { cskhBadge } from '@/lib/reports/cskh-badge';
import { versionedMemo } from '@/lib/shared/heavy-query';

// Lưu sẵn 5 phút, tính lại khi có lượt đồng bộ ghi dữ liệu mới; cùng lúc nhiều người mở thì tính một lần (tốc độ bước 1, 08/12/2026).
const memo = versionedMemo<Awaited<ReturnType<typeof cskhBadge>>>(5 * 60000);

// Hai con số nhỏ hiện dưới nhóm CSKH trên menu: cuộc gọi (ghi chú) hôm nay và khách quá 20 ngày chưa note (của nhân viên CSKH).
// Theo POS đang chọn (quy tắc POS, anh Vũ 12/11/2026); thiếu posIds = mọi POS.
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const valid = new Set<string>(POS.map((x) => x.id));
  const requested = (new URL(request.url).searchParams.get('posIds') ?? '').split(',').filter(Boolean);
  if (requested.some((id) => !valid.has(id))) return Response.json({ error: 'POS không hợp lệ.' }, { status: 400 });
  const pos = requested.length === valid.size ? [] : requested;
  // Khoá gồm cả seg / wscope (đổi phạm vi team của teamFilter).
  const u = new URL(request.url).searchParams;
  const key = `${pos.join(',')}|${u.get('seg') ?? ''}|${u.get('wscope') ?? ''}`;
  return Response.json(await memo(env.DB, key, () => cskhBadge(pos)), { headers: { 'Cache-Control': 'private, max-age=60' } });
}
