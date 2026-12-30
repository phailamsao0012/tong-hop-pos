'use client';

// Ô chọn tháng: ô có sẵn của trình duyệt ghi "December 2026" theo ngôn ngữ máy. Giao diện tối giản dùng nút ghi "Tháng 12/2026".
import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { TOI_GIAN } from './co';

export function ChonThang({ id, value, onChange, max, nhan, className = 'w-auto' }: { id?: string; value: string; onChange: (v: string) => void; max?: string; nhan: string; className?: string }) {
  const [mo, setMo] = useState(false), [nam, setNam] = useState(() => Number(value.slice(0, 4)));
  if (!TOI_GIAN) return <Input id={id} type="month" className={className} aria-label={nhan} value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} />;
  const chu = `Tháng ${Number(value.slice(5, 7))}/${value.slice(0, 4)}`;
  return (
    <Popover open={mo} onOpenChange={(o) => { setMo(o); if (o) setNam(Number(value.slice(0, 4))); }}>
      <PopoverTrigger render={<button type="button" id={id} className="btn sm" aria-label={`${nhan}: ${chu}`} />}><CalendarDays size={14} aria-hidden="true" />{chu}</PopoverTrigger>
      <PopoverContent align="end" className="tg-lich-thang">
        <div><button type="button" aria-label="Năm trước" onClick={() => setNam(nam - 1)}><ChevronLeft size={16} /></button><b className="num">{nam}</b>
          <button type="button" aria-label="Năm sau" disabled={!!max && `${nam + 1}-01` > max} onClick={() => setNam(nam + 1)}><ChevronRight size={16} /></button></div>
        <div>{Array.from({ length: 12 }, (_, i) => { const v = `${nam}-${String(i + 1).padStart(2, '0')}`; return <button key={v} type="button" aria-pressed={v === value} disabled={!!max && v > max} onClick={() => { setMo(false); onChange(v); }}>Tháng {i + 1}</button>; })}</div>
      </PopoverContent>
    </Popover>
  );
}
