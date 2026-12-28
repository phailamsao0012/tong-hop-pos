import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { fetchChatRaw } from '@/lib/chat/noi-bo';

// Ảnh trong hàng kiểm duyệt (?msg=<mã tin>): chỉ chủ hệ thống, chỉ ảnh đang chờ kiểm / đã chặn (máy chủ chat tự giới hạn), có nhật ký.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user) || user.actingAs) return forbidden();
  const msg = new URL(request.url).searchParams.get('msg') ?? '';
  if (!/^m_[0-9A-Z]{18}$/.test(msg)) return Response.json({ error: 'Mã tin không hợp lệ.' }, { status: 400 });
  const res = await fetchChatRaw(`anh/${msg}`);
  if (!res) return Response.json({ error: 'Máy chủ nhắn tin chưa chạy hoặc chưa đặt khoá.' }, { status: 503 });
  if (!res.ok) return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  return new Response(res.body, { headers: { 'Content-Type': res.headers.get('content-type') ?? 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
