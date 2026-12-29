'use client';

// Nút "Xuất theo ngày" cạnh nút Xuất Excel (anh Vũ 29/12/2026): chỉ gọi máy chủ khi bấm, dựng file mỗi dòng một người một ngày.
import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { luuTrang } from '@/app/save-xlsx';
import type { Trang } from '@/lib/shared/trang-excel';
import { CAU_QUA_DAI, kyQuaDai } from '@/lib/shared/xuat-theo-ngay';
import { toast } from './ui-kit';

type Lay = <T>(url: string) => Promise<T>;
const lay: Lay = async <T,>(url: string) => {
  const res = await fetch(url, { cache: 'no-store' }), data = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Máy chủ trả lỗi ${res.status}.`);
  return data;
};

type Can = { start: string; end: string; tenFile: string; disabled?: boolean; tai: (lay: Lay) => Promise<Trang[]> };
/** Phần chạy của nút, cho chỗ gom mọi kiểu xuất vào một nút. */
export function useXuatTheoNgay({ start, end, tenFile, tai }: Can) {
  const [dang, setDang] = useState(false);
  const xuat = async () => {
    if (kyQuaDai(start, end)) { toast(CAU_QUA_DAI, { kind: 'error' }); return; }
    setDang(true);
    try {
      const [XLSX, trangs] = await Promise.all([import('xlsx'), tai(lay)]), dong = trangs[0].rows.length - 1;
      if (!dong) { toast('Kỳ này chưa có dòng nào để xuất.', { kind: 'error' }); return; }
      luuTrang(XLSX, trangs, tenFile);
      toast(`Đã xuất ${dong} dòng, mỗi dòng một người một ngày.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không xuất được, thử lại.', { kind: 'error' });
    } finally { setDang(false); }
  };
  return { dang, xuat };
}
export function NutXuatTheoNgay(p: Can) {
  const { dang, xuat } = useXuatTheoNgay(p), { disabled } = p;
  return <Button variant="outline" onClick={() => void xuat()} disabled={disabled || dang} aria-busy={dang || undefined} title="File Excel mỗi dòng một người, một ngày"><CalendarDays size={14} />{dang ? 'Đang xuất…' : 'Xuất theo ngày'}</Button>;
}
