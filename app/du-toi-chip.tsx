'use client';

// Dấu "Đã đếm đủ tới HH:MM" của mục Cuộc gọi (24/12/2026): chữ và lời giải thích do máy chủ soạn (lib/reports/du-toi.ts).
import { Info } from 'lucide-react';
import type { DuToi } from '@/lib/reports/du-toi';
import { StatusChip, useTip } from './ui-kit';

export function DuToiChip({ duToi, className = '' }: { duToi: DuToi | null | undefined; className?: string }) {
  const hook = useTip(duToi ? <span className="block whitespace-normal">{duToi.giai}</span> : null, { side: 'bottom', auto: true });
  if (!duToi) return null;
  const cls = duToi.muc === 'chu-y' ? '!bg-warn-bg !text-warn' : '';
  return (
    <button type="button" {...hook.props} onClick={(e) => { e.stopPropagation(); hook.tap(e.currentTarget); }} className={`inline-flex max-w-full items-center rounded-full text-left max-md:min-h-8 pointer-coarse:min-h-8 ${className}`}>
      <StatusChip tone={duToi.muc === 'tot' ? 'green' : 'gray'} className={`!whitespace-normal !px-2.5 !py-1 !text-[12.5px] !leading-tight tabular-nums tracking-normal ${cls}`}>{duToi.chu}<Info size={13} className="shrink-0 opacity-70" aria-hidden="true" /></StatusChip>{hook.node}
    </button>
  );
}
