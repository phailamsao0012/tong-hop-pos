import { bossRoute } from '../../me/route';
import { datIm } from '@/lib/zalo/bot-may-chu';

// Tạm im mọi bot: {den: giờ ISO, 'vo-han' hoặc null = bật lại}. Chỉ chủ hệ thống.
export async function POST(request: Request) {
  return bossRoute(request, async (db) => datIm(db, (await request.json().catch(() => null) as Record<string, unknown> | null) ?? {}), true);
}
