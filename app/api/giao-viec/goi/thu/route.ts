import { bossRoute } from '../../me/route';
import { testGoi } from '@/lib/zalo/goi/may-chu';

// Gửi thử ảnh tự chọn: chỉ người nhận tin thử (chủ hệ thống đã chọn). Chỉ chủ hệ thống bấm được.
export async function POST(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { custom?: unknown } | null;
    return testGoi(db, body?.custom);
  }, true);
}
