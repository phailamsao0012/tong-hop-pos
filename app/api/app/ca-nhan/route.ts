import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { loadMyProfilePhase1, saveMyAvatar, submitContactChangeRequest } from '@/lib/auth/profile-phase1';
import { allowedPos, NO_POS } from '@/lib/auth/access';
import { audit } from '@/lib/ops/audit';
import { soCuaToi, THANG_RE } from '@/lib/reports/cua-toi';
import { todayVn } from '@/lib/shared/report-time';

// Trang Cá nhân Pha 1 (E1 + E3.5): xem hồ sơ công việc + mã NV (không sửa tên), đổi ảnh đại diện lưu ngay, gửi yêu cầu xin duyệt SĐT/Email.
// ?so=1 (&thang=YYYY-MM, bỏ trống = tháng này): kèm `soThang`, số tháng của chính mình (lib/reports/cua-toi.ts). Không xin thì không tính.
export async function GET(request?: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const p = new URLSearchParams(request ? new URL(request.url).search : ''), today = todayVn(), thang = p.get('thang') || today.slice(0, 7);
  if (!THANG_RE.test(thang)) return Response.json({ error: 'Tháng không hợp lệ.' }, { status: 400 });
  const [profile, soThang] = await Promise.all([
    loadMyProfilePhase1(env.DB, user),
    p.get('so') === '1' ? soCuaToi(env.DB, user.phamVi, allowedPos(user).filter((id) => id !== NO_POS), thang, today) : undefined,
  ]);
  return Response.json(soThang === undefined ? profile : { ...profile, soThang }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.actingAs) return Response.json({ error: 'Chế độ xem thử tài khoản khác không cho phép sửa hồ sơ.' }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    const raw: unknown = await request.json();
    body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    return Response.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  // App iPhone gửi `action` và đọc { ok, profile }; đường này trước chỉ nhận `kind` và trả hồ sơ ở ngay gốc, nên trên app hai việc này luôn báo lỗi (25/12/2026). Nhận cả hai, trả đủ cả hai.
  const viec = body.kind ?? body.action;
  const traHoSo = async () => {
    const profile = await loadMyProfilePhase1(env.DB, user);
    return Response.json({ ...profile, ok: true, profile }, { headers: { 'Cache-Control': 'private, no-store' } });
  };

  if (viec === 'avatar') {
    const res = await saveMyAvatar(env.DB, user.userId, body.avatarDataUrl);
    if (res.error) return Response.json({ error: res.error }, { status: 400 });
    await audit({ action: 'profile.avatar', userId: user.userId, name: user.displayName, request, status: 200 });
    return traHoSo();
  }

  if (viec === 'contact_request' || viec === 'request_contact_change') {
    const res = await submitContactChangeRequest(env.DB, user, { phone: body.phone, email: body.email });
    if (res.error) return Response.json({ error: res.error }, { status: 400 });
    await audit({
      action: 'profile.contact_request',
      detail: [res.request?.phone ? 'phone' : '', res.request?.email ? 'email' : ''].filter(Boolean).join(','),
      userId: user.userId,
      name: user.displayName,
      request,
      status: 200,
    });
    return traHoSo();
  }

  return Response.json({ error: 'Loại thao tác không hợp lệ.' }, { status: 400 });
}
