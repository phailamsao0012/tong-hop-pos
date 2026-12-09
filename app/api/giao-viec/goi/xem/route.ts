import { bossRoute } from '../../me/route';
import { previewGoi } from '@/lib/zalo/goi/may-chu';

// Xem trước ảnh tự chọn của gói trên số ảnh sếp đã lưu gần nhất. Không gửi tin nào.
export async function POST(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { custom?: unknown } | null;
    return previewGoi(db, body?.custom);
  });
}
