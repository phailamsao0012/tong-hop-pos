import { bossRoute } from '../../me/route';
import { previewItem } from '@/lib/zalo/goi/may-chu';

// Nút "Xem" cạnh từng mục của gói báo cáo: đúng tin người đó sẽ nhận, chưa gửi ai (ảnh lưu kho 3 ngày để trang hiện). Không quét đơn gốc.
export async function POST(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { kind?: unknown; teams?: unknown; custom?: unknown } | null;
    return previewItem(db, { kind: body?.kind ?? 'custom', teams: body?.teams, custom: body?.custom });
  });
}
