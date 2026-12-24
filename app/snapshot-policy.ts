// Luật lưu số "lần cuối" trong trình duyệt (app/use-api.ts; nhanh như Pancake A1, anh Vũ duyệt 09/12/2026).
// Chỉ lưu bản GET báo cáo; không lưu dữ liệu nhân sự, lương, tài khoản, nhật ký, tuyển dụng, mã voucher (số nhạy cảm không nằm lại trên máy).
// Không import React để test chạy được trên Node.

/** Bản lưu quá 24 giờ thì bỏ (trước 09/12/2026 là 7 ngày). */
export const SNAPSHOT_MAX_AGE_MS = 24 * 3600000;

const NEVER = /^\/api\/(hr|hr-sync|luong|users|auth|audit|recruit|staff-settings|staff-status|backup|config|import|raw|data|telegram|zalo|giao-viec|ai|voucher|reports\/(staff-profile|staff-detail|customer-detail|customer360))(\/|\?|$)/;

/** Có lưu bản của URL này không (URL tương đối bắt đầu bằng /api/). */
export function snapshotAllowed(url: string): boolean {
  return url.startsWith('/api/') && !NEVER.test(url);
}
