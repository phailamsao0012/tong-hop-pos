import { env } from 'cloudflare:workers';
import { HR_SECRET_HEADER, secretMatches } from '@/lib/teams/hr-link';
import { pullHr } from '@/lib/teams/hr-sync';

// Web nhân sự báo vừa có thay đổi (đã duyệt): kéo lại bản sao ngay, không chờ lượt kéo đêm (11/12/2026).
export async function POST(request: Request) {
  if (!secretMatches(env.HR_SHARED_SECRET, request.headers.get(HR_SECRET_HEADER))) return Response.json({ error: 'Sai bí mật liên kết.' }, { status: 403 });
  const state = await pullHr();
  return Response.json({ ok: !state.error, changedAt: state.changedAt, error: state.error });
}
