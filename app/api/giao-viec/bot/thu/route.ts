import { bossRoute } from '../../me/route';
import { thuBot } from '@/lib/zalo/bot-may-chu';

// Gửi thử vào app của chính người bấm. Chỉ chủ hệ thống.
export async function POST(request: Request) {
  return bossRoute(request, async (db, _actor, user) => thuBot(db, (await request.json().catch(() => null) as Record<string, unknown> | null) ?? {}, user.userId), true);
}
