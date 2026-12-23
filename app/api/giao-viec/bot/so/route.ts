import { bossRoute } from '../../me/route';
import { guiSo, soBot } from '@/lib/zalo/bot-may-chu';

// Phím "Số bây giờ" (?id=sale): số từ 0h tới lúc hỏi, giữ 5 phút. Không gửi gì. Ai xem được trang Giao việc thì hỏi được, như /xem.
export async function GET(request: Request) {
  return bossRoute(request, (db) => soBot(db, new URL(request.url).searchParams.get('id')));
}

// {id}: đặt thẻ số đó vào phòng bot của chính người bấm để chuyển tiếp. Trả {roomId, msgId}.
export async function POST(request: Request) {
  return bossRoute(request, async (db, _actor, user) => guiSo(db, (await request.json().catch(() => null) as Record<string, unknown> | null) ?? {}, user.userId));
}
