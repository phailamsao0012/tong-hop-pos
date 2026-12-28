'use client';

// Bộ lọc Bao gồm / Loại trừ đang chọn (việc 3, plan 14 việc 09/12/2026), dùng chung các trang có nút "Bộ lọc" ở hàng Đang xem
// (lib/shared/bo-loc-trang.ts, khoá 'loc'). Giữ nguyên khi chuyển trang; như bộ lọc trạng thái, KHÔNG nhớ qua lần mở web sau.
// Chỉ gắn ?loc= vào API của trang có nút (useBarOwns('loc')), để trang khác không lặng lẽ hiện số đã lọc.
import { useSyncExternalStore } from 'react';
import { locKey, type LocField, type LocMode, type LocRule } from '@/lib/shared/loc-filter';
import { useBarOwns } from './dang-xem-ctx';

let rules: LocRule[] = [];
/** Tên hiện của giá trị đã chọn ("f:value" → tên), chỉ để vẽ viên tóm tắt; không gửi lên máy chủ. */
const labels = new Map<string, string>();
export const locLabel = (f: LocField, v: string) => labels.get(`${f}:${v}`) ?? v;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const emit = () => { for (const l of listeners) l(); };
const EMPTY: LocRule[] = [];

export function setLocRules(next: LocRule[]) {
  rules = next.filter((r) => r.v.length);
  emit();
}
/** Đặt lại một trường: values rỗng = bỏ trường đó. */
export function setLocField(f: LocField, m: LocMode, values: string[], names: Record<string, string> = {}) {
  for (const [v, n] of Object.entries(names)) labels.set(`${f}:${v}`, n);
  const rest = rules.filter((r) => r.f !== f);
  setLocRules(values.length ? [...rest, { f, m, v: values }] : rest);
}
export function useLocRules(): LocRule[] {
  return useSyncExternalStore(subscribe, () => rules, () => EMPTY);
}
/** Tham số loc của trang đang mở ('' khi trang không có nút Bộ lọc hoặc chưa chọn gì). */
export function useLocParam(): string {
  const own = useBarOwns('loc');
  const r = useLocRules();
  return own ? locKey(r) : '';
}
/** API nhận ?loc= (trang Đơn hàng tự gắn vì gọi fetch thẳng). */
const AWARE = /^\/api\/reports\/(overview|van-don|van-don\/cho|van-don\/chi-tiet|van-don-carriers|chuyen-hom-nay)(\?|$)/;
export function withLoc(url: string | null, loc: string): string | null {
  if (!url || !loc || !AWARE.test(url) || /[?&]loc=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}loc=${encodeURIComponent(loc)}`;
}
