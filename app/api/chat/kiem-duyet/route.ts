import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { callChat } from '@/lib/chat/noi-bo';

// Cài đặt → Tài khoản → Báo cáo tin nhắn → Ảnh chờ kiểm (plan 2026-12-12-nhan-tin-trong-app, mục 9a). Chỉ chủ hệ thống.
// GET: ảnh máy quét không chắc (hoặc máy quét tắt lúc gửi), người bị khoá gửi ảnh, máy quét có chạy không.
// POST {kind:'anh', msgId, action:'cho-qua'|'chan'} · {kind:'mo-khoa', uid}. Worker ghi nhật ký mọi POST.
async function guard() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return isOwner(user) && !user.actingAs ? null : forbidden();
}
const down = () => Response.json({ error: 'Máy chủ nhắn tin chưa chạy hoặc chưa đặt khoá.' }, { status: 503 });

export async function GET() {
  const error = await guard();
  if (error) return error;
  const res = await callChat<unknown>('kiem-duyet');
  return res ? Response.json(res.data, { status: res.status, headers: { 'Cache-Control': 'no-store' } }) : down();
}

export async function POST(request: Request) {
  const error = await guard();
  if (error) return error;
  let body: { kind?: unknown; msgId?: unknown; action?: unknown; uid?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const res = body.kind === 'mo-khoa' && typeof body.uid === 'string' ? await callChat<unknown>('mo-khoa-anh', { body: { uid: body.uid } })
    : body.kind === 'anh' && typeof body.msgId === 'string' && (body.action === 'cho-qua' || body.action === 'chan') ? await callChat<unknown>('kiem-duyet', { body: { msgId: body.msgId, action: body.action } })
    : undefined;
  if (res === undefined) return Response.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
  return res ? Response.json(res.data, { status: res.status }) : down();
}
