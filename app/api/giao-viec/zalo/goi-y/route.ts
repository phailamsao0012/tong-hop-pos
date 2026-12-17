import { bossRoute } from '../../me/route';
import { loadGoiY } from '@/lib/zalo/goi-y-nguoi';
import { todayVn } from '@/lib/shared/report-time';

// Gợi ý người trong POS đang làm việc cho nút Thêm người ở Danh bạ Zalo (anh Vũ 17/12/2026, plan chung E6).
// Chỉ người được vào Giao việc mới gọi được (bossRoute); không trả email, số điện thoại.
export async function GET(request: Request) {
  return bossRoute(request, async (db) => ({
    people: await loadGoiY(db, todayVn()),
  }));
}
