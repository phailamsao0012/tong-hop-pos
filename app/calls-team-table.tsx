'use client';

// Cuộc gọi CSKH "Theo team" (anh Vũ duyệt plan 14 việc 09/12/2026, việc 2): team con ở Cài đặt → Chia team, cộng lại số từng người
// của bảng "Theo nhân viên" (cùng kỳ, POS, bộ lọc), không đọc thêm gì. Bấm ▸ để xổ từng người.
import { Fragment, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { groupCallsByTeam, type CallsPerson } from '@/lib/reports/calls-team';
import { EmptyState, SkeletonTable, TableWrap, Th, vi } from './ui-kit';
import { useApi } from './use-api';

type ListTeam = { id: string; name: string; dept: string; memberRefs: { id: string; name: string }[] };
const oneDecimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const hoursText = (h: number | null | undefined) => h == null ? '—' : `TB ${oneDecimal.format(h)}/9`;

export function CallsTeamTable<P extends CallsPerson>({ rows, onPerson }: { rows: P[]; onPerson: (p: P) => void }) {
  const teams = useApi<{ teams: ListTeam[] }>('/api/teams?list=1&team=cskh', { keep: true });
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (!teams.data) return <SkeletonTable rows={4} cols={6} />;
  const grouped = groupCallsByTeam(rows, teams.data.teams.filter((t) => t.dept === 'cskh').map((t) => ({ id: t.id, name: t.name, memberIds: t.memberRefs.map((m) => m.id) })));
  if (!grouped.length) return <EmptyState text="Không có nhân viên nào trong bộ lọc đang chọn." />;
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <TableWrap maxHeight="36rem" minWidth={620} stickyFirst>
      <table className="tbl compact">
        <thead><tr>
          <Th>Team</Th><Th className="n">Người</Th><Th className="n">Cuộc gọi</Th>
          <Th className="n" hint="Cuộc gọi của team ÷ số người của team có trong bảng.">TB/người</Th>
          <Th className="n" hint="Trung bình Giờ có ghi (trên 9 giờ làm) của các người trong team.">Giờ có ghi TB</Th>
          <Th className="n" hint="Data đang cầm: số khách đang được chia cho người trong team (mục Khách hàng Pancake).">Khách được chia</Th>
        </tr></thead>
        <tbody>
          {grouped.map((t) => {
            const on = open.has(t.id);
            return (
              <Fragment key={t.id}>
                <tr className="cursor-pointer" onClick={() => toggle(t.id)} aria-expanded={on}>
                  <td className="font-semibold text-ink"><span className="flex items-center gap-1"><ChevronRight size={14} className={`shrink-0 transition-transform ${on ? 'rotate-90' : ''}`} aria-hidden />{t.name}</span></td>
                  <td className="n">{vi.format(t.people)}</td>
                  <td className="n">{vi.format(t.calls)}</td>
                  <td className="n">{oneDecimal.format(t.perPerson)}</td>
                  <td className="n">{hoursText(t.gioCoGhiTB)}</td>
                  <td className="n">{vi.format(t.assigned)}</td>
                </tr>
                {on && t.members.map((m) => (
                  <tr key={`${t.id}:${m.authorId}`} className="cursor-pointer [&>td]:bg-surface-2" onClick={() => onPerson(m)}>
                    <td className="pl-7 text-ink-2">{m.name}</td>
                    <td className="n text-ink-3">{m.activeDays} ngày gọi</td>
                    <td className="n">{vi.format(m.calls)}</td>
                    <td className="n text-ink-3">{m.activeDays ? `${oneDecimal.format(m.calls / m.activeDays)}/ngày` : '—'}</td>
                    <td className="n">{hoursText(m.gioCoGhiTB)}</td>
                    <td className="n">{vi.format(m.assigned)}</td>
                  </tr>
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </TableWrap>
  );
}
