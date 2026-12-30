'use client';

// Nút nhỏ của trang trên thanh công cụ: chọn một trong vài mục, chọn kỳ so sánh, xuất file. Mở ra mới thấy danh sách nên thanh chỉ có chữ ngắn.
import { useState, type ReactNode } from 'react';
import { ArrowLeftRight, Check, Download, ListFilter, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { InfoTip } from '../ui-kit';

export function Nut({ icon: Icon, chu, ten, bat, disabled, children }: { icon: LucideIcon; chu: string; ten: string; /** Đang khác mặc định. */ bat?: boolean; disabled?: boolean; children: (dong: () => void) => ReactNode }) {
  const [mo, setMo] = useState(false);
  return (
    <Popover open={mo} onOpenChange={setMo}>
      <PopoverTrigger render={<button type="button" className={`btn sm ${bat ? 'is-warn' : ''}`} aria-label={`${ten}: ${chu}`} title={ten} disabled={disabled} />}><Icon size={14} aria-hidden="true" /><span className="max-w-56 truncate">{chu}</span></PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-48 max-w-[calc(100vw-24px)] gap-0.5 p-1.5">{children(() => setMo(false))}</PopoverContent>
    </Popover>
  );
}
type Muc<T extends string> = { value: T; label: string; goi?: string };
function DsMuc<T extends string>({ value, options, onChange }: { value: T; options: Muc<T>[]; onChange: (v: T) => void }) {
  return <>{options.map((o) => <button key={o.value} type="button" className="tg-muc" aria-pressed={o.value === value} title={o.goi} onClick={() => onChange(o.value)}><Check size={14} aria-hidden="true" />{o.label}</button>)}</>;
}
/** `macDinh` là mục không lọc gì: chọn mục khác thì nút đổi màu để thấy đang lọc. */
export function NutChon<T extends string>({ icon, ten, value, options, onChange, macDinh, i }: { icon: LucideIcon; ten: string; value: T; options: Muc<T>[]; onChange: (v: T) => void; macDinh?: T; i?: ReactNode }) {
  return <Nut icon={icon} ten={ten} bat={macDinh !== undefined && value !== macDinh} chu={options.find((o) => o.value === value)?.label ?? ten}>{(dong) => <>
    <p className="tg-muc-ten">{ten}{i && <InfoTip text={i} />}</p><DsMuc value={value} options={options} onChange={(v) => { onChange(v); dong(); }} /></>}</Nut>;
}
const SO_SANH: Muc<string>[] = [{ value: 'previous', label: 'Kỳ trước' }, { value: 'year', label: 'Cùng kỳ năm trước' }, { value: 'custom', label: 'Chọn ngày' }, { value: 'none', label: 'Không so' }];
export function NutSoSanh({ value, onChange, tu, den, onTu, onDen }: { value: string; onChange: (v: string) => void; tu: string; den: string; onTu: (v: string) => void; onDen: (v: string) => void }) {
  return <Nut icon={ArrowLeftRight} ten="So với" bat={value !== 'previous'} chu={SO_SANH.find((o) => o.value === value)?.label ?? 'So sánh'}>{(dong) => <>
    <p className="tg-muc-ten">So với</p><DsMuc value={value} options={SO_SANH} onChange={(v) => { onChange(v); if (v !== 'custom') dong(); }} />
    {value === 'custom' && <div className="flex gap-2 p-2"><input type="date" className="field" aria-label="So sánh từ" value={tu} onChange={(e) => onTu(e.target.value)} /><input type="date" className="field" aria-label="So sánh đến" value={den} onChange={(e) => onDen(e.target.value)} /></div>}
  </>}</Nut>;
}
export function NutXuat({ ds, disabled }: { ds: { ten: string; chay: () => void }[]; disabled?: boolean }) {
  return <Nut icon={Download} ten="Xuất file" chu="Xuất" disabled={disabled}>{(dong) => ds.map((r) => <button key={r.ten} type="button" className="tg-muc tron" onClick={() => { dong(); r.chay(); }}>{r.ten}</button>)}</Nut>;
}
/** Các ô lọc ít dùng của trang gom vào một nút; `so` là số ô đang lọc. */
export function NutLocThem({ so, onXoa, children }: { so: number; onXoa: () => void; children: ReactNode }) {
  return <Nut icon={ListFilter} ten="Lọc đơn" chu={so ? `Lọc đơn (${so})` : 'Lọc đơn'} bat={so > 0}>{(dong) => <div className="tg-loc-don">{children}{so > 0 && <button type="button" className="tg-muc tron" onClick={() => { onXoa(); dong(); }}>Xóa lọc</button>}</div>}</Nut>;
}
