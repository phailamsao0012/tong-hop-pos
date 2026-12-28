import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { callChat } from '@/lib/chat/noi-bo';

// Cài đặt → Báo cáo tin nhắn (plan 2026-12-12-nhan-tin-trong-app, C9; luật Apple 1.2). Chỉ chủ hệ thống. Chỉ thấy tin bị báo cáo
// + 5 tin trước / sau (bản chép lúc báo cáo); mỗi lần mở / xử lý được worker ghi nhật ký (classifyApi: chat.report.*).
async function owner() {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };
  if (!isOwner(user) || user.actingAs) return { error: forbidden() };
  return { user };
}
const down = () => Response.json({ error: 'Máy chủ nhắn tin chưa chạy hoặc chưa đặt khoá.' }, { status: 503 });

export async function GET(request: Request) {
  const o = await owner();
  if (o.error) return o.error;
  const all = new URL(request.url).searchParams.get('tat-ca') === '1';
  const res = await callChat<unknown>(`bao-cao${all ? '?tat-ca=1' : ''}`);
  return res ? Response.json(res.data, { status: res.status, headers: { 'Cache-Control': 'no-store' } }) : down();
}

export async function POST(request: Request) {
  const o = await owner();
  if (o.error) return o.error;
  let body: { id?: unknown; action?: unknown; days?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  if (typeof body.id !== 'string' || !['bo-qua', 'xoa-tin', 'khoa'].includes(String(body.action))) return Response.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
  const days = Number(body.days ?? 7);
  const res = await callChat<unknown>('bao-cao', { body: { id: body.id, action: body.action, days: Number.isFinite(days) ? days : 7, by: o.user.userId } });
  return res ? Response.json(res.data, { status: res.status }) : down();
}
