import { CANCEL_RATE_RED, RETURN_RATE_RED } from '@/lib/shared/close-rate';

/** Vàng khi còn cách ngưỡng đỏ không quá 2 điểm (mặc định: vàng từ 5%, đỏ từ 7%, anh Vũ 21/10/2026). */
export const vangHoanTu = () => Math.max(0, Math.round((RETURN_RATE_RED - 2) * 10) / 10);
/** Màu tỉ lệ hoàn. */
export function returnTone(rate: number | null): 'red' | 'amber' | 'green' | 'none' {
  return rate === null ? 'none' : rate >= RETURN_RATE_RED ? 'red' : rate >= vangHoanTu() ? 'amber' : 'green';
}
/** Màu tỉ lệ hủy: đỏ từ ngưỡng hủy (anh Vũ 12/11/2026 "từ 5% trở lên đỏ, ở tất cả"). */
export const cancelTone = (rate: number | null): 'red' | 'green' | 'none' => rate === null ? 'none' : rate >= CANCEL_RATE_RED ? 'red' : 'green';
