import { bossRoute } from '../me/route';
import { goiOptions, saveGoi } from '@/lib/zalo/goi/may-chu';

// Gói báo cáo Zalo từng người (Giao việc → Cài đặt báo cáo, anh Vũ duyệt 09/12/2026). Xem: người được giao việc. Lưu: chỉ chủ hệ thống.
export async function GET(request: Request) {
  return bossRoute(request, async (db, _actor, user) => {
    const o = await goiOptions(db);
    // Người nhận ngoài (10/12/2026): chỉ chủ hệ thống thấy.
    return { ...o, people: o.people.filter((p) => user.role === 'owner' || p.kind !== 'ngoai'), owner: user.role === 'owner' };
  });
}

export async function PUT(request: Request) {
  return bossRoute(request, async (db) => {
    const body = await request.json().catch(() => null) as { id?: unknown; goi?: unknown } | null;
    return { ok: true, goi: await saveGoi(db, body?.id, body?.goi) };
  }, true);
}
