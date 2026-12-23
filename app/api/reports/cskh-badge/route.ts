import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { POS } from '@/lib/shared/report-model';
import { env } from 'cloudflare:workers';
import { cskhBadge } from '@/lib/reports/cskh-badge';
import { giuSan } from '@/lib/shared/heavy-query';

// Giữ sẵn tối đa 30 phút, trả ngay rồi tính lại ở luồng nền, mỗi khoá nhiều nhất 5 phút một lượt vì luồng nền dùng chung với cron
// (23/12/2026: câu đếm khách 24,6 s chiếm luồng của trang khác). `luc` = giờ của số.
const san = giuSan<Awaited<ReturnType<typeof cskhBadge>>>('huy hiệu CSKH', 30 * 60_000, 5 * 60_000);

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
  const r = await san.lay(env.DB, key, () => cskhBadge(pos));
  return Response.json(r.value, { headers: { 'Cache-Control': 'private, max-age=60', ...(r.cu ? { 'x-thp-cu': '1' } : {}) } });
}
