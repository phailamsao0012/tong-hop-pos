'use client';

// Cột biểu tượng bên trái (giao diện tối giản, Bản A): mỗi mục menu một biểu tượng, tên hiện khi rê chuột hoặc đi tới bằng phím Tab.
// Mục nào hiện là do dashboard.tsx tính theo quyền (navGroups), cột này chỉ vẽ lại đúng danh sách đó. Nút trên cùng mở menu có chữ.
import { ListChecks, PanelLeftOpen, type LucideIcon } from 'lucide-react';
import { Tooltip } from '../ui/tooltip';
import { dongCot, type MucCot, type NhomCot } from './muc-cot';

function Nut({ ten, icon: Icon, on, bam }: { ten: string; icon: LucideIcon; on?: boolean; bam: () => void }) {
  return (
    <Tooltip content={ten} side="right">
      <button type="button" className={on ? 'on' : ''} aria-label={ten} aria-current={on ? 'page' : undefined} onClick={bam}><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></button>
    </Tooltip>
  );
}

export function CotBieuTuong<V extends string>({ groups, view, activeDept, onSelect, onMoRong, chan }: {
  groups: NhomCot<V>[]; view: V; activeDept: string | undefined; onSelect: (id: V, deptKey?: string) => void;
  /** Mở menu có chữ. */ onMoRong: () => void;
  /** Nút tài khoản ở cuối cột. */ chan?: React.ReactNode;
}) {
  const { tren, duoi } = dongCot(groups, view, activeDept);
  const nut = (m: MucCot<V>) => <Nut key={m.deptKey ?? m.id} ten={m.label} icon={m.deptKey === 'giao-viec' ? ListChecks : m.icon as LucideIcon} on={m.on} bam={() => onSelect(m.id, m.deptKey)} />;
  return (
    <nav className="tg-cot" aria-label="Menu chính">
      <span className="tg-logo"><span className="sr-only">MEGATECH</span></span>
      <div className="tg-vien"><Nut ten="Mở menu có chữ" icon={PanelLeftOpen} bam={onMoRong} /></div>
      <div className="tg-vien tg-chinh">{tren.map(nut)}</div>
      <div className="tg-vien tg-duoi">{duoi.map(nut)}{chan}</div>
    </nav>
  );
}
