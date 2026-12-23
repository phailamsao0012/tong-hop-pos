import { bossRoute } from '../../me/route';
import { xemBot } from '@/lib/zalo/bot-may-chu';

// Xem trước tin của một bot (?id=sale, thêm &kieu=anh để lấy ảnh). Không gửi gì.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  return bossRoute(request, (db) => xemBot(db, q.get('id'), q.get('kieu') === 'anh'));
}
