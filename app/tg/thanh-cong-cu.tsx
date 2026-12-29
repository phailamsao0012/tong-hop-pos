import type { ReactNode } from 'react';
import { TOI_GIAN } from './co';

/** Khung của thanh công cụ (tab của trang, bộ lọc, nút, hàng cửa hàng). Tắt cờ thì không thêm phần tử nào. */
export function ThanhCongCu({ children }: { children: ReactNode }) {
  return TOI_GIAN ? <div className="tg-cong-cu">{children}</div> : <>{children}</>;
}
