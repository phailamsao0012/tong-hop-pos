'use client';
import { createContext, useContext } from 'react';
/** Đang nằm trong thẻ có tab của giao diện tối giản: ChartCard bỏ viền, không vẽ thẻ trong thẻ. */
export const PhangCtx = createContext(false);
/** Lớp vỏ của khối tự vẽ khung: trong thẻ có tab thì không khung, còn lại giữ thẻ như cũ. */
export const useVo = (cu = 'card') => useContext(PhangCtx) ? 'tg-phang' : cu;
