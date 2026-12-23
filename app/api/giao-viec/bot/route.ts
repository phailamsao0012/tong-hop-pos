import { bossRoute } from '../me/route';
import { luuBot, trangBot } from '@/lib/zalo/bot-may-chu';

// Cài đặt từng bot báo cáo (Giao việc → Cài đặt báo cáo, và app). Xem: người được giao việc. Lưu: chỉ chủ hệ thống.
export async function GET(request: Request) {
  return bossRoute(request, (db, _actor, user) => trangBot(db, user.role === 'owner'));
}

export async function PUT(request: Request) {
  return bossRoute(request, async (db) => luuBot(db, (await request.json().catch(() => null) as Record<string, unknown> | null) ?? {}), true);
}
