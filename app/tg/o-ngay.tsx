'use client';

// Ô chọn ngày viết đủ ngày/tháng/năm: ô ngày của trình duyệt viết theo ngôn ngữ của máy nên có máy hiện tháng trước ngày.
import { useRef } from 'react';
import { CalendarDays } from 'lucide-react';

export function ONgay({ ten, value, min, max, onChange }: { ten: string; value: string; min?: string; max?: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const mo = () => { try { ref.current?.showPicker(); } catch { /* trình duyệt cũ: gõ thẳng vào ô */ } };
  return (
    <span className="btn sm tg-o-ngay">
      <CalendarDays size={14} aria-hidden="true" /><span className="num" aria-hidden="true">{value ? value.split('-').reverse().join('/') : ten}</span>
      <input ref={ref} type="date" aria-label={ten} title={ten} value={value} min={min} max={max} onClick={mo} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </span>
  );
}
