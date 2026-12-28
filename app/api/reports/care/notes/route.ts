import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { customerNotesFull, khachTrongPhamVi } from '@/lib/reports/care-notes';

// Toàn bộ ghi chú trao đổi của một khách (mới nhất trước), như khung xổ xuống ở cột Ghi chú trao đổi của Pancake.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URL(request.url).searchParams;
  const posId = (p.get('posId') ?? '').slice(0, 50), customerId = (p.get('customerId') ?? '').slice(0, 100);
  if (!posId || !customerId) return Response.json({ error: 'Thiếu khách hàng.' }, { status: 400 });
  // wscope do scopeApi ghi cho tài khoản Mentor / Leader đã gán team: chỉ đọc được khách có trong bảng của mình.
  if (p.has('wscope') && !(await khachTrongPhamVi(posId, customerId, user.role === 'staff'))) return Response.json({ error: 'Khách này ngoài phạm vi tài khoản của bạn.' }, { status: 403 });
  return Response.json(await customerNotesFull(posId, customerId), { headers: { 'Cache-Control': 'private, no-store' } });
}
