'use client';

// Ngữ cảnh "trang này để hàng Đang xem giữ bộ lọc nào" (tách khỏi dang-xem-bar.tsx để use-api đọc được mà không vòng import).
import { createContext, useContext } from 'react';
import type { BoLoc } from '@/lib/shared/bo-loc-trang';

export const OwnCtx = createContext<ReadonlySet<BoLoc>>(new Set());
export const DangXemOwner = OwnCtx.Provider;
export function useBarOwns(f: BoLoc): boolean {
  return useContext(OwnCtx).has(f);
}
