// MFA bắt buộc (chủ hệ thống, giám đốc; lib/auth/mfa.ts mfaRequiredFor): chưa bật thì chỉ được dùng phần đăng nhập / bảo mật
// (/api/auth/*, để tự bật MFA), mọi API dữ liệu khác bị chặn ở máy chủ, không chỉ ở giao diện (dashboard.tsx `gated`).
export const MFA_BLOCKED_ERROR = 'Tài khoản cần bật xác thực hai lớp (Bảo mật tài khoản) trước khi xem dữ liệu.';

/** Phiên này có bị chặn API dữ liệu vì chưa bật MFA bắt buộc không. */
export const mfaBlocks = (u: { mfaRequired: boolean; mfaEnabled: boolean }) => u.mfaRequired && !u.mfaEnabled;

// Tài khoản Chờ duyệt (12/12/2026, plan app iOS S1): tự tạo trên app, chưa được chủ hệ thống duyệt. Chỉ dùng được /api/auth/*
// (xem mình là ai, đăng xuất, xoá tài khoản); mọi API dữ liệu khác bị chặn ở máy chủ.
export const PENDING_BLOCKED_ERROR = 'Tài khoản đang chờ chủ hệ thống duyệt, chưa xem được số liệu.';
export const pendingBlocks = (u: { status?: string }) => u.status === 'cho_duyet';

/** Cổng API dữ liệu ở worker.ts (sau khi đã có phiên): trả lời chặn, hoặc null = cho đi tiếp tới phân quyền theo trang / POS. */
export function sessionGate(u: { mfaRequired: boolean; mfaEnabled: boolean; status?: string }): { status: 403; body: Record<string, unknown> } | null {
  if (mfaBlocks(u)) return { status: 403, body: { error: MFA_BLOCKED_ERROR, mfaRequired: true } };
  if (pendingBlocks(u)) return { status: 403, body: { error: PENDING_BLOCKED_ERROR, status: 'cho_duyet' } };
  return null;
}
