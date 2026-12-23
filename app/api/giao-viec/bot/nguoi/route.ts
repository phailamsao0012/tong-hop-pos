import { bossRoute } from '../../me/route';
import { datNguoi } from '@/lib/zalo/bot-may-chu';

// Thêm, bỏ người nhận của một bot. Chỉ chủ hệ thống.
export async function POST(request: Request) {
  return bossRoute(request, async (db) => datNguoi(db, (await request.json().catch(() => null) as Record<string, unknown> | null) ?? {}), true);
}
