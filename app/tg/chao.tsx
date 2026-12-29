'use client';

// Lời chào theo giờ Việt Nam ở trang Tổng thể (giao diện tối giản).
import { useSyncExternalStore } from 'react';

export const loiChao = (gio: number) => gio < 11 ? 'Chào buổi sáng' : gio < 13 ? 'Chào buổi trưa' : gio < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
const gioVn = () => new Date(Date.now() + 7 * 3600000).getUTCHours();
const dangKy = (f: () => void) => { const t = window.setInterval(f, 60000); return () => window.clearInterval(t); };
export function ChaoTheoGio() {
  const gio = useSyncExternalStore(dangKy, gioVn, () => null);
  return <span className="tg-chao" aria-current="page">{gio === null ? 'Tổng thể' : loiChao(gio)}</span>;
}
