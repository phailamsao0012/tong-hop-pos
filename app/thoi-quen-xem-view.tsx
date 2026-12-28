'use client';

// Thói quen xem (chủ hệ thống, sổ đêm bước 2, anh Vũ 06/12/2026): ai mở trang nào, chọn kỳ / POS / team nào, nhìn thông số nào,
// báo cáo nào chậm. Dữ liệu từ sổ lượt xem (lib/ops/view-log.ts), giữ 180 ngày. Dùng để chọn thứ cần tính sẵn ban đêm.
import { useState } from 'react';
import { Clock, Eye, Filter, Gauge, MousePointerClick } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PAGE_LIST } from '@/lib/shared/page-list';
import { PRESETS, isPreset } from '@/lib/shared/periods';
import type { HabitData } from '@/lib/ops/view-log';
import { useApi } from './use-api';
import { ChartCard, EmptyState, ErrorBox, PageHeader, SkeletonTable, TableWrap, Th, Toolbar, dt, vi } from './ui-kit';

const DAYS = [7, 30, 90] as const;
const PAGE_LABEL = new Map<string, string>(PAGE_LIST.map((p) => [p.id, p.label]));
const pageName = (v: string) => PAGE_LABEL.get(v) ?? v;
const TEAM_NAME: Record<string, string> = { all: 'Tất cả', sale: 'Sale', cskh: 'CSKH', mkt: 'MKT' };
const periodName = (p: string) => !p ? '—' : isPreset(p) ? PRESETS[p] : p.includes('..') ? p.split('..').map((d) => d.split('-').reverse().slice(0, 2).join('/')).join(' – ') : p;
const posName = (p: string) => !p ? 'Mọi POS' : `${p.split(',').length} POS`;
const teamName = (t: string) => { if (!t) return '—'; const [k, unit] = t.split(':'); return `${TEAM_NAME[k] ?? k}${unit ? ' · 1 team' : ''}`; };
const secs = (ms: number | null) => ms === null ? '—' : ms < 1000 ? `${vi.format(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} giây`;

export function ThoiQuenXemView() {
  const [days, setDays] = useState<(typeof DAYS)[number]>(30);
  const [userId, setUserId] = useState('all');
  const qs = new URLSearchParams({ days: String(days) });
  if (userId !== 'all') qs.set('userId', userId);
  const { data, loading, error, reload } = useApi<HabitData>(`/api/view-habits?${qs}`, { keep: false });

  const maxHour = Math.max(1, ...(data?.hours ?? []).map((h) => h.n));
  const empty = data && !data.total.opens && !data.total.api;
  const skel = !data && loading;

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Hệ thống" title="Thói quen xem" subtitle="Trang nào được mở, với kỳ / POS / team nào, thông số nào được bấm hoặc nhìn lâu, báo cáo nào chậm. Dùng để chọn số cần tính sẵn ban đêm. Giữ 180 ngày." />
      <Toolbar>
        <fieldset className="m-0 flex items-center gap-1 border-0 p-0">
          <legend className="sr-only">Khoảng ngày</legend>
          {DAYS.map((d) => <Button key={d} size="sm" variant={d === days ? 'default' : 'outline'} aria-pressed={d === days} onClick={() => setDays(d)}>{d} ngày</Button>)}
        </fieldset>
        <Select value={userId} items={{ all: 'Mọi người', ...Object.fromEntries((data?.users ?? []).map((u) => [u.id, u.name])) }} onValueChange={(v) => setUserId(v ?? 'all')}>
          <SelectTrigger className="min-w-44" aria-label="Người xem"><SelectValue placeholder="Người xem" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi người</SelectItem>
            {(data?.users ?? []).map((u) => <SelectItem key={u.id} value={u.id}>{u.name} · {vi.format(u.opens)} lượt</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="num ml-auto text-xs text-ink-3" aria-live="polite">
          {data ? `${vi.format(data.total.opens)} lượt mở trang · ${vi.format(data.total.api)} lần gọi báo cáo` : ''}{loading ? ' · đang tải…' : ''}
        </span>
      </Toolbar>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {empty && !loading && <EmptyState text={`Chưa có lượt xem nào trong ${days} ngày qua. Sổ bắt đầu ghi từ khi bản này lên web.`} />}

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard icon={Eye} id="trang-hay-mo" title="Trang hay mở" subtitle="Lượt mở · số người · thời gian tải xong (trung vị)">
          {skel && <SkeletonTable rows={6} cols={4} />}
          {data && data.pages.length > 0 && (
            <TableWrap maxHeight={420} sticky>
              <table className="tbl">
                <thead><tr><Th>Trang</Th><Th className="n">Lượt mở</Th><Th className="n">Người</Th><Th className="n">Tải xong</Th><Th>Lần cuối</Th></tr></thead>
                <tbody>{data.pages.map((p) => (
                  <tr key={p.view}><td className="font-medium">{pageName(p.view)}</td><td className="num n">{vi.format(p.opens)}</td><td className="num n">{vi.format(p.users)}</td><td className="num n">{secs(p.medianMs)}</td><td className="num mut text-xs">{dt(p.lastAt, true)}</td></tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
          {data && !data.pages.length && !loading && <EmptyState text="Chưa có lượt mở trang." />}
        </ChartCard>

        <ChartCard icon={Filter} id="bo-loc-hay-chon" title="Bộ lọc hay chọn" subtitle="Trang × kỳ × POS × team, đếm cả lượt mở và lượt đổi bộ lọc">
          {skel && <SkeletonTable rows={6} cols={5} />}
          {data && data.filters.length > 0 && (
            <TableWrap maxHeight={420} sticky>
              <table className="tbl">
                <thead><tr><Th>Trang</Th><Th>Kỳ</Th><Th>POS</Th><Th>Team</Th><Th className="n">Lượt</Th></tr></thead>
                <tbody>{data.filters.map((f, i) => (
                  <tr key={i}><td className="font-medium">{pageName(f.view)}</td><td>{periodName(f.period)}</td><td title={f.pos}>{posName(f.pos)}</td><td>{teamName(f.team)}</td><td className="num n">{vi.format(f.n)}</td></tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
          {data && !data.filters.length && !loading && <EmptyState text="Chưa có bộ lọc nào được ghi." />}
        </ChartCard>

        <ChartCard icon={MousePointerClick} id="thong-so-duoc-xem" title="Thông số được xem" subtitle="Bấm vào thẻ số · nhìn thẻ số trên màn quá 5 giây">
          {skel && <SkeletonTable rows={6} cols={4} />}
          {data && data.metrics.length > 0 && (
            <TableWrap maxHeight={420} sticky>
              <table className="tbl">
                <thead><tr><Th>Trang</Th><Th>Thông số</Th><Th className="n">Bấm</Th><Th className="n">Nhìn lâu</Th></tr></thead>
                <tbody>{data.metrics.map((m, i) => (
                  <tr key={i}><td className="font-medium">{pageName(m.view)}</td><td className="text-xs" title={m.metric}>{m.label}</td><td className="num n">{vi.format(m.clicks)}</td><td className="num n">{vi.format(m.seen)}</td></tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
          {data && !data.metrics.length && !loading && <EmptyState text="Chưa có thông số nào được bấm hoặc nhìn lâu." />}
        </ChartCard>

        <ChartCard icon={Gauge} id="bao-cao-cham" title="Báo cáo chậm" subtitle="Thời gian máy chủ trả số: trung vị (p50), 9/10 lần nhanh hơn (p90), lâu nhất">
          {skel && <SkeletonTable rows={6} cols={5} />}
          {data && data.slow.length > 0 && (
            <TableWrap maxHeight={420} sticky>
              <table className="tbl">
                <thead><tr><Th>Báo cáo</Th><Th className="n">Lần gọi</Th><Th className="n">p50</Th><Th className="n">p90</Th><Th className="n">Lâu nhất</Th></tr></thead>
                <tbody>{data.slow.map((s) => (
                  <tr key={s.path}><td className="text-xs">{s.path}</td><td className="num n">{vi.format(s.n)}</td><td className="num n">{secs(s.p50)}</td><td className={`num n ${s.p90 >= 5000 ? 'font-semibold text-red-600' : ''}`}>{secs(s.p90)}</td><td className="num n">{secs(s.max)}</td></tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
          {data && !data.slow.length && !loading && <EmptyState text="Chưa có lần gọi báo cáo nào được ghi." />}
        </ChartCard>
      </div>

      <ChartCard icon={Clock} id="gio-hay-xem" title="Giờ hay xem" subtitle="Lượt mở trang theo giờ Việt Nam">
        {skel && <SkeletonTable rows={2} cols={6} />}
        {data && (
          <div className="flex h-36 items-end gap-1" aria-label="Lượt mở trang theo giờ">
            {data.hours.map((h) => (
              <div key={h.hour} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1" title={`${h.hour}h: ${vi.format(h.n)} lượt`}>
                <div className="flex w-full flex-1 items-end"><div className="w-full rounded-t-[4px] bg-primary" style={{ height: `${Math.round(h.n / maxHour * 100)}%`, minHeight: h.n ? 2 : 0 }} /></div>
                <span className="num text-[10px] text-ink-3">{h.hour % 3 === 0 ? h.hour : ''}</span>
              </div>
            ))}
          </div>
        )}
      </ChartCard>
    </div>
  );
}
