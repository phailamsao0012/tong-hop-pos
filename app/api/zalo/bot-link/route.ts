import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { normalizeBotLink, readBotLink, saveBotLink } from '@/lib/zalo/bot-link';

// Link bot Zalo cho khung "Nối Zalo" (lib/zalo/bot-link.ts): ai mở được khung đều đọc; chỉ chủ hệ thống đặt hoặc xoá.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  return Response.json({ link: await readBotLink(env.DB), canEdit: isOwner(user) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const body = await request.json().catch(() => null) as { link?: unknown } | null;
  const link = normalizeBotLink(body?.link);
  if (link === null) return Response.json({ error: 'Link không đúng. Dán link bot Zalo dạng https://zalo.me/…' }, { status: 400 });
  await saveBotLink(env.DB, link);
  return Response.json({ link, canEdit: true });
}
