'use client';

// Dấu "Đủ tới HH:MM" của mục Cuộc gọi (24/12/2026): chữ và lời giải thích do máy chủ soạn (lib/reports/du-toi.ts).
import type { DuToi } from '@/lib/reports/du-toi';
import { StatusChip, useTip } from './ui-kit';

export function DuToiChip({ duToi, className = '' }: { duToi: DuToi | null | undefined; className?: string }) {
  const hook = useTip(duToi ? <span className="block whitespace-normal">{duToi.giai}</span> : null, { side: 'bottom', auto: true });
  if (!duToi) return null;
  const cls = duToi.muc === 'chu-y' ? '!bg-warn-bg !text-warn' : '';
  return (
    <button type="button" {...hook.props} onClick={(e) => { e.stopPropagation(); hook.show(e.currentTarget, true); }} className={`inline-flex max-w-full rounded-full text-left ${className}`}>
      <StatusChip tone={duToi.muc === 'tot' ? 'green' : 'gray'} className={`!whitespace-normal tabular-nums tracking-normal ${cls}`}>{duToi.chu}</StatusChip>{hook.node}
    </button>
  );
}
/** ISO → HH:MM giờ VN, làm tròn xuống phút. */
export const gioVn = (iso: string) => new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(11, 16);
