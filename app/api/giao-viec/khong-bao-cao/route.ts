import { bossRoute } from '../me/route';
import { auditNgoai } from '@/lib/zalo/zalo-work';
import { addKhongBaoCao, khongBaoCaoView, removeKhongBaoCao } from '@/lib/zalo/khong-bao-cao';

// Người đã nghỉ, không đưa vào báo cáo Zalo (Cài đặt báo cáo, anh Vũ duyệt 11/12/2026). Chỉ chủ hệ thống xem và sửa; mỗi lần sửa ghi nhật ký.
export async function GET(request: Request) {
  return bossRoute(request, (db) => khongBaoCaoView(db), true);
}

export async function POST(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const body = await request.json().catch(() => null) as { code?: unknown } | null;
    const r = await addKhongBaoCao(db, body?.code);
    if (r.added) await auditNgoai(db, { action: 'giao-viec.khong-bao-cao.them', target: 'zalo_khong_bao_cao_v1', detail: `Thêm mã ${r.added}`, userId: user.userId });
    return khongBaoCaoView(db);
  }, true);
}

export async function DELETE(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const r = await removeKhongBaoCao(db, new URL(request.url).searchParams.get('code'));
    if (r.removed) await auditNgoai(db, { action: 'giao-viec.khong-bao-cao.bo', target: 'zalo_khong_bao_cao_v1', detail: `Bỏ mã ${r.removed}`, userId: user.userId });
    return khongBaoCaoView(db);
  }, true);
}
