// Hai khung cùng trang Cài đặt báo cáo (Bot báo cáo, Gói báo cáo từng người) sửa chung một gói: khung này lưu thì khung kia cập nhật ngay, không ghi đè nhau.
import type { Goi } from '@/lib/zalo/goi/goi';

type GoiMoi = { id: string; goi: Goi; tu: 'bot' | 'goi' };
const kenh = new EventTarget();
export const baoGoiDoi = (x: GoiMoi) => { kenh.dispatchEvent(new CustomEvent('doi', { detail: x })); };
export function ngheGoiDoi(fn: (x: GoiMoi) => void) {
  const f = (e: Event) => fn((e as CustomEvent<GoiMoi>).detail);
  kenh.addEventListener('doi', f);
  return () => kenh.removeEventListener('doi', f);
}

/** Giờ nhắc việc và số phút nhắc họp có ở hai khung (Bot báo cáo, lịch chung): khung này lưu thì khung kia đọc theo. */
type LichMoi = { gioViec: string; hopTruoc: number; tu: 'bot' | 'chung' };
export const baoLichDoi = (x: LichMoi) => { kenh.dispatchEvent(new CustomEvent('lich', { detail: x })); };
export function ngheLichDoi(fn: (x: LichMoi) => void) {
  const f = (e: Event) => fn((e as CustomEvent<LichMoi>).detail);
  kenh.addEventListener('lich', f);
  return () => kenh.removeEventListener('lich', f);
}
