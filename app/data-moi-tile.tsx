'use client';

// Ô "Data mới tháng này" ở Tổng quan Sale (việc 7, plan 14 việc anh Vũ duyệt 09/12/2026). Data mới = SĐT mới chia cho Sale, cùng cách đếm
// với "Số new" trang Marketing. Số lấy từ sổ đêm (lib/reports/data-moi.ts) nên tháng này tính tới hết hôm qua. Bấm ô: bảng 12 tháng
// theo POS hoặc theo team MKT.
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { DataMoiReport } from '@/lib/reports/data-moi';
import { ChuThich, DeltaPill, EmptyState, SegmentedControl, SkeletonTable, TableWrap, Th, delta, posName, vi } from './ui-kit';
import { useApi } from './use-api';
import { useVo } from './tg/phang';
import { HangSo } from './tg/manh';

type Body = DataMoiReport & { teamNames: Record<string, string> };
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const monthLabel = (m: string) => `T${Number(m.slice(5, 7))}/${m.slice(0, 4)}`;

export function DataMoiTile({ posIds }: { posIds: string[] }) {
  const q = new URLSearchParams({ posIds: posIds.join(',') });
  const { data, denied } = useApi<Body>(`/api/reports/data-moi?${q}`, { keep: true });
  const vo = useVo('rounded-xl border border-line bg-surface p-4'), phang = vo === 'tg-phang'; // nằm trong tab thì mở sẵn bảng
  const [open, setOpen] = useState(phang);
  const [by, setBy] = useState<'pos' | 'team'>('pos');
  if (denied) return null;
  const cur = data?.current, prev = data?.prevSame;
  const noBook = !!data && (!cur || cur.missingPos.length === posIds.length);
  const teamIds = data ? [...new Set(data.months.flatMap((m) => Object.keys(m.byTeam)))]
    .sort((a, b) => (data.months[0]?.byTeam[b] ?? 0) - (data.months[0]?.byTeam[a] ?? 0)) : [];
  const cols = by === 'pos' ? posIds.map((id) => ({ id, name: posName(id) })) : teamIds.map((id) => ({ id, name: data?.teamNames[id] ?? id }));
  return (
    <section className={vo} aria-label="Data mới tháng này">
      {phang ? cur && <HangSo ds={[{ ten: `${dm(cur.start)} – ${dm(cur.until)}`, so: noBook ? '–' : vi.format(cur.total), d: prev && !noBook && (cur.total || prev.total) ? delta(cur.total, prev.total) : null, goi: 'SĐT mới chia cho Sale, như Số new trang Marketing. Tính ban đêm, tới hết hôm qua.' },
        ...(prev ? [{ ten: 'Tháng trước cùng kỳ', so: vi.format(prev.total) }] : [])]} /> : <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 items-center gap-3 text-left tap">
          <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><UserPlus className="size-4" aria-hidden /></span>
          <span className="min-w-0">
            {!data ? <span className="block h-5 w-56 animate-pulse rounded bg-surface-2" /> : !cur ? (
              <span className="block text-[15px] text-ink">Data mới tháng này: hôm nay là ngày 1, sổ tháng này có từ sáng mai</span>
            ) : <>
              <span className="block text-[15px] text-ink">Data mới tháng này <b className="num text-lg">{noBook ? '–' : vi.format(cur.total)}</b> số ({dm(cur.start)} – {dm(cur.until)})</span>
              <span className="block text-[12.5px] text-ink-3">
                {prev ? `Tháng trước cùng kỳ (${dm(prev.start)} – ${dm(prev.until)}) ${vi.format(prev.total)} số · ` : ''}SĐT mới chia cho Sale, như Số new trang Marketing · tính ban đêm, tới hết hôm qua
              </span>
            </>}
          </span>
        </button>
        {cur && prev && !noBook && (cur.total || prev.total) ? <DeltaPill value={delta(cur.total, prev.total)} label="so tháng trước cùng kỳ" /> : null}
      </div>}
      {data && noBook && <p className="m-0 mt-2 text-[12.5px] text-ink-3">Sổ Data mới chưa dựng xong (chỉ tính ban đêm 22h–6h). Sáng mai sẽ có số.</p>}
      {open && data && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-[13px] text-ink">{phang ? '12 tháng' : 'Data mới 12 tháng'}</strong>
            <div className="flex items-center gap-2">
              <SegmentedControl<'pos' | 'team'> size="sm" ariaLabel="Chia theo" value={by} onChange={setBy} options={[{ value: 'pos', label: 'Theo POS' }, { value: 'team', label: 'Theo team MKT' }]} />
              {!phang && <button type="button" className="btn sm" onClick={() => setOpen(false)}>Đóng</button>}
            </div>
          </div>
          {!data.months.length ? <SkeletonTable rows={4} /> : !cols.length ? <EmptyState text="Chưa có số." /> : (
            <TableWrap><table className="tbl compact">
              <thead><tr><Th>Tháng</Th>{cols.map((c) => <Th key={c.id} className="n">{c.name}</Th>)}<Th className="n">{by === 'pos' ? 'Cộng các POS' : 'Cộng các team'}</Th></tr></thead>
              <tbody>{data.months.map((m) => {
                const vals = cols.map((c) => (by === 'pos' ? m.byPos[c.id] : m.byTeam[c.id]));
                const sum = by === 'pos' ? m.total : vals.reduce<number>((a, b) => a + (b ?? 0), 0);
                return (
                  <tr key={m.month}>
                    <td>{monthLabel(m.month)}{m.partial ? <span className="text-ink-3"> (tới {dm(m.until)})</span> : null}</td>
                    {vals.map((v, i) => <td key={cols[i].id} className="n">{v == null ? (by === 'pos' && m.missingPos.includes(cols[i].id) ? <span className="text-ink-3">chưa có</span> : '0') : vi.format(v)}</td>)}
                    <td className="n"><b>{vi.format(sum)}</b></td>
                  </tr>
                );
              })}</tbody>
            </table></TableWrap>
          )}
          <ChuThich rieng className="m-0 text-[12px] text-ink-3">
            Mỗi POS, mỗi team đếm SĐT khác nhau riêng: một SĐT về ở 2 POS (hoặc 2 team) đếm ở cả hai, nên cột Cộng có thể lớn hơn số trang Marketing chọn cùng lúc nhiều POS.
            Tháng vừa qua được tính lại mỗi đêm trong 10 ngày đầu tháng (đơn cuối tháng còn được chia trễ).
          </ChuThich>
        </div>
      )}
    </section>
  );
}
