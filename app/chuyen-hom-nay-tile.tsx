'use client';

// Ô "Hôm nay đã chuyển đi N đơn tới HH:MM · hôm qua cùng giờ M" (anh Vũ duyệt plan 14 việc 09/12/2026, việc 11) ở Vận đơn và Tổng quan.
// Đếm theo giờ gửi lần đầu của hôm nay, không theo kỳ đang chọn; POS đang chọn; tách theo đơn vị vận chuyển. Bấm ô hoặc một ĐVVC: danh sách đơn.
import { useState } from 'react';
import { Send } from 'lucide-react';
import type { SentOrder, SentToday } from '@/lib/reports/chuyen-hom-nay';
import type { CarrierKey } from '@/lib/reports/van-don-carriers';
import { STATUS_NAMES } from '@/lib/pancake/order-status';
import { useVo } from './tg/phang';
import { TOI_GIAN } from './tg/co';
import { InfoTip, DeltaPill, EmptyState, SkeletonTable, TableWrap, Th, delta, money, timeOnly, vi } from './ui-kit';
import { useApi } from './use-api';

export function SentTodayTile({ posIds }: { posIds: string[] }) {
  const q = new URLSearchParams({ posIds: posIds.join(',') });
  const { data, denied } = useApi<SentToday>(`/api/reports/chuyen-hom-nay?${q}`, { keep: true });
  const [open, setOpen] = useState<'all' | CarrierKey | null>(null);
  const list = useApi<{ orders: SentOrder[]; more: boolean }>(open ? `/api/reports/chuyen-hom-nay?${q}&list=1${open !== 'all' ? `&carrier=${encodeURIComponent(open)}` : ''}` : null, { keep: false });
  const pick = (k: 'all' | CarrierKey) => setOpen(open === k ? null : k);
  const vo = useVo('rounded-xl border border-line bg-surface');
  if (denied) return null;
  return (
    <section className={`${vo} p-4`} aria-label="Đơn chuyển đi hôm nay">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={() => pick('all')} aria-pressed={open === 'all'} className="flex min-w-0 items-center gap-3 text-left tap">
          <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><Send className="size-4" aria-hidden /></span>
          <span className="min-w-0">
            {!data ? <span className="block h-5 w-56 animate-pulse rounded bg-surface-2" /> : TOI_GIAN ? <span className="block text-[13px] text-ink-2">Gửi hôm nay <b className="num text-lg text-ink">{vi.format(data.today)}</b> đơn</span> : <>
              <span className="block text-[15px] text-ink">Hôm nay đã chuyển đi <b className="num text-lg">{vi.format(data.today)}</b> đơn tới {data.until}</span>
              <span className="block text-[12.5px] text-ink-3">Hôm qua cùng giờ {vi.format(data.yesterday)} đơn · đếm theo giờ gửi lần đầu, không theo kỳ đang chọn</span>
            </>}
          </span>
        </button>
        {data && (data.today || data.yesterday) ? <DeltaPill value={delta(data.today, data.yesterday)} label={TOI_GIAN ? 'hôm qua' : 'so hôm qua cùng giờ'} /> : null}
        {TOI_GIAN && data && <InfoTip text={`Tới ${data.until}. Hôm qua cùng giờ ${vi.format(data.yesterday)} đơn. Đếm theo giờ gửi lần đầu, không theo kỳ đang chọn.`} />}
        {data && <div className="flex flex-wrap gap-1.5">
          {data.carriers.map((c) => (
            <button key={c.carrier} type="button" onClick={() => pick(c.carrier)} aria-pressed={open === c.carrier}
              className={`rounded-full border px-3 py-1 text-[12.5px] tap ${open === c.carrier ? 'border-primary bg-primary/10 text-ink' : 'border-line text-ink-2'}`}
              title={`Hôm qua cùng giờ ${vi.format(c.yesterday)} đơn`}>
              {c.carrier} <b className="num text-ink">{vi.format(c.today)}</b>
            </button>
          ))}
        </div>}
      </div>
      {open && (
        <div className="mt-3">
          <div className="mb-2 flex items-center justify-between gap-2"><strong className="text-[13px] text-ink">Đơn đã chuyển đi hôm nay{open !== 'all' ? ` · ${open}` : ''}</strong><button type="button" className="btn sm" onClick={() => setOpen(null)}>Đóng</button></div>
          {!list.data ? <SkeletonTable rows={4} /> : !list.data.orders.length ? <EmptyState text="Chưa có đơn chuyển đi hôm nay." /> : (
            <TableWrap><table className="tbl compact">
              <thead><tr><Th>Giờ gửi</Th><Th>Mã đơn</Th><Th>ĐVVC</Th><Th>Trạng thái</Th><Th className="n">Doanh số chuyển đi</Th></tr></thead>
              <tbody>{list.data.orders.map((o) => <tr key={o.id}><td className="num">{timeOnly(`${o.sentAt}Z`)}</td><td>{o.orderId}</td><td>{o.carrier}</td><td>{STATUS_NAMES[o.status] ?? 'Chưa rõ'}</td><td className="n">{money(o.net)}</td></tr>)}</tbody>
            </table></TableWrap>
          )}
          {list.data?.more && <p className="m-0 mt-1 text-[12px] text-ink-3">Hiện 300 đơn mới gửi nhất.</p>}
        </div>
      )}
    </section>
  );
}

/** Danh sách đơn đã chuyển đi hôm nay của một đơn vị vận chuyển (hoặc tất cả), cho màn đầu gọn. */
export function DonHomNay({ posIds, hang }: { posIds: string[]; hang: 'all' | CarrierKey }) {
  const { data } = useApi<{ orders: SentOrder[]; more: boolean }>(`/api/reports/chuyen-hom-nay?${new URLSearchParams({ posIds: posIds.join(',') })}&list=1${hang !== 'all' ? `&carrier=${encodeURIComponent(hang)}` : ''}`, { keep: false });
  if (!data) return <SkeletonTable rows={4} />;
  if (!data.orders.length) return <EmptyState text="Hôm nay chưa có đơn" />;
  return <><TableWrap maxHeight="28rem" sticky><table className="tbl compact">
    <thead><tr><Th>Giờ gửi</Th><Th>Mã đơn</Th><Th>Hãng</Th><Th>Trạng thái</Th><Th className="n">Giá trị</Th></tr></thead>
    <tbody>{data.orders.map((o) => <tr key={o.id}><td className="num">{timeOnly(`${o.sentAt}Z`)}</td><td>{o.orderId}</td><td>{o.carrier}</td><td>{STATUS_NAMES[o.status] ?? 'Chưa rõ'}</td><td className="n">{money(o.net)}</td></tr>)}</tbody>
  </table></TableWrap>{data.more && <p className="m-0 mt-1 text-[12px] text-ink-3">300 đơn mới nhất</p>}</>;
}
