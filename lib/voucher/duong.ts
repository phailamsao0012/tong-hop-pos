// Vỏ chung của các đường ghi /api/voucher/*: đăng nhập, quyền trang, và câu Nhật ký không có mã.
import { env } from 'cloudflare:workers';
import { canView } from '@/lib/auth/access';
import { getSessionUser, unauthorized, type SessionUser } from '@/lib/auth/auth';
import { AUDIT_STATUS_HEADER, auditHeaders } from '@/lib/ops/audit';
import type { TraLoi } from '@/lib/voucher/thao-tac';

/** 403 vì cả trang chưa mở, hay chỉ một nút không được bấm: app chỉ khoá màn voucher khi là 'trang' (28/12/2026). */
export const cam = (error: string, loai403: 'trang' | 'nut') => Response.json({ error, loai403 }, { status: 403 });
export const CHUA_MO = 'Tài khoản của bạn chưa được mở trang Voucher.';

/**
 * worker.ts ghi nguyên nội dung gửi lên vào Nhật ký khi câu trả lời không có auditHeaders. Nội dung ở đây có mã đổi được quà, nên MỌI câu trả lời,
 * kể cả câu báo lỗi, phải đi qua hàm này.
 */
export async function guiVoucher<T extends object>(request: Request, viec: string, lam: (db: D1Database, user: SessionUser, vao: Record<string, unknown>) => Promise<TraLoi<T> | Response>): Promise<Response> {
  // Bỏ nửa biểu tượng (ký tự lẻ): encodeURIComponent gặp nó là báo lỗi, câu trả lời mất theo.
  const ghi = (r: Response, cau: string) => { for (const [k, v] of Object.entries(auditHeaders(cau.replace(/[\uD800-\uDFFF]/gu, ''), viec))) r.headers.set(k, v); r.headers.set('Cache-Control', 'private, no-store'); return r; };
  try {
    const user = await getSessionUser();
    if (!user) return ghi(unauthorized(), 'Voucher: chưa đăng nhập');
    if (!canView(user, 'voucher')) return ghi(cam(CHUA_MO, 'trang'), 'Voucher: tài khoản chưa được mở trang');
    if (user.actingAs) return ghi(cam('Đang "Xem như" tài khoản khác. Thoát chế độ này trước.', 'nut'), 'Voucher: đang xem như tài khoản khác');
    const vao = await request.json().catch(() => null) as unknown;
    if (!vao || typeof vao !== 'object' || Array.isArray(vao)) return ghi(Response.json({ error: 'Dữ liệu gửi lên không đúng.' }, { status: 400 }), 'Voucher: dữ liệu gửi lên không đúng');
    const r = await lam(env.DB, user, vao as Record<string, unknown>);
    if (r instanceof Response) return ghi(r, 'Voucher: tìm dồn dập, bị chặn');
    return ghi(Response.json(r.body, { status: r.status ?? 200, headers: r.ma ? { [AUDIT_STATUS_HEADER]: String(r.ma) } : undefined }), r.ghi);
  } catch (error) {
    console.error(`voucher ${viec}`, error);
    return ghi(Response.json({ error: 'Máy chủ đang bận, thử lại sau vài giây.' }, { status: 500 }), 'Voucher: lỗi máy chủ');
  }
}
/** Một ô chữ trong nội dung gửi lên. */
export const chuGui = (x: unknown, dai = 200) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, dai) : '');
