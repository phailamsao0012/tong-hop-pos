'use client';

// Khe trên khung chung để trang bỏ nút và câu mô tả của mình vào (giao diện tối giản): thanh công cụ và dòng chào nằm ở khung,
// nội dung do trang quyết. Trang không có khe (đang trình chiếu, trang không có thanh lọc) thì tự vẽ như cũ.
import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export type TenKhe = 'cau' | 'hanh-dong' | 'cuoi';
const khe: Partial<Record<TenKhe, HTMLElement>> = {};
const nghe = new Set<() => void>();
const dangKy = (f: () => void) => { nghe.add(f); return () => { nghe.delete(f); }; };

export function Khe({ ten, className }: { ten: TenKhe; className?: string }) {
  const ref = useCallback((el: HTMLSpanElement | null) => {
    if (!el) return;
    khe[ten] = el;
    for (const f of nghe) f();
    return () => { if (khe[ten] === el) { delete khe[ten]; for (const f of nghe) f(); } };
  }, [ten]);
  return <span ref={ref} className={className} />;
}

export function useKhe(ten: TenKhe): HTMLElement | null {
  return useSyncExternalStore(dangKy, () => khe[ten] ?? null, () => null);
}

export function VaoKhe({ ten, children }: { ten: TenKhe; children: ReactNode }) {
  const el = useKhe(ten);
  return el ? createPortal(children, el) : null;
}
