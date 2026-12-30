'use client';
import { createContext, useContext } from 'react';
/** Đang nằm trong thẻ có tab của giao diện tối giản: ChartCard bỏ viền, không vẽ thẻ trong thẻ. Chuỗi là tên tab: khối trùng tên tab thì không nhắc lại tên. */
export const PhangCtx = createContext<boolean | string>(false);
/** Chỗ trên hàng tab nhận dấu i và nút của khối trùng tên tab. */
export const KheTabCtx = createContext<HTMLElement | null>(null);
const gon = (s: string) => s.toLowerCase().replace(/^(theo|toàn bộ|cả) /, '').replace(/\s*[·(].*$/, '').trim();
/** Tên khối chỉ nhắc lại tên tab: trùng hẳn, hoặc chứa trọn tên tab từ hai chữ trở lên. */
export const trungTab = (ten: string, tab: boolean | string) => typeof tab === 'string' && (gon(ten) === gon(tab) || (gon(tab).includes(' ') && gon(ten).includes(gon(tab))));
/** Lớp vỏ của khối tự vẽ khung: trong thẻ có tab thì không khung, còn lại giữ thẻ như cũ. */
export const useVo = (cu = 'card') => useContext(PhangCtx) ? 'tg-phang' : cu;
