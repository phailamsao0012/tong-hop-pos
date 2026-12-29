'use client';

// Màn Điều hành (giai đoạn 2b · 26/09/2026): ba khối trả lời "tháng này có đi đúng hướng không":
// tiến độ doanh thu cộng dồn so mục tiêu + dự báo cuối tháng, ba bộ phận so cùng kỳ tháng trước, và việc cần xử lý kèm tóm tắt tự động.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePref } from './overview-trends';
import { AlertTriangle, ArrowRight, ChevronRight, Sparkles, Target, UsersRound } from 'lucide-react';
import { AiBot } from './ai-bot';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { TOI_GIAN } from './tg/co';
import { useApi } from './use-api';
import { todayVn } from '@/lib/shared/report-time';
import { ChartCard, DeltaPill, ErrorBox, SkeletonTable, ThinkingLine, delta, money, pct, shortMoney, useMotionOK } from './ui-kit';

export type Exec = {
  month: string; today: string; day: number; daysInMonth: number; prevStart: string; prevEnd: string; prevCutoff?: string | null;
  daily: { day: string; orders: number; net: number }[];
  total: { orders: number; net: number }; prevTotal: { orders: number; net: number };
  teams: { key: string; label: string; current: { orders: number; net: number }; previous: { orders: number; net: number } }[];
  definitions: Record<string, string>;
};
export type AttentionItem = { level: 'high' | 'medium' | 'info'; text: string; view?: string };

// Màu nhóm lấy từ token nên tự đổi theo chế độ sáng/tối; nhóm đầu dùng màu nhấn.
const TEAM_COLORS: Record<string, string> = { sale: 'var(--series-1)', cskh: 'var(--series-2)', mkt: 'var(--series-3)' };
const tr = (n: number) => Math.round(n / 1e4) / 100; // triệu, 2 số lẻ

/** month: tháng của kỳ đang chọn (YYYY-MM); bỏ trống = tháng này. */
export function useExec(posIds: string[], month?: string) {
  const api = useApi<Exec>(useMemo(() => `/api/reports/exec?${new URLSearchParams({ posIds: posIds.join(','), ...(month ? { month } : {}) })}`, [posIds, month]), { refreshMs: 5 * 60000 });
  // Đổi sang tháng trước: không giữ số tháng cũ trong lúc chờ, kẻo vẫn thấy tháng này kèm dự báo (anh Vũ 07/11/2026).
  const now = todayVn().slice(0, 7);
  const want = month && month < now ? month : now;
  return api.data && api.data.month !== want ? { ...api, data: null } : api;
}

/** Tiến độ tháng: cộng dồn thực tế, đường mục tiêu (0 → mục tiêu), nét đứt dự báo tới cuối tháng. */
export function MonthPace({ exec, goal, onOpen, chiHinh = false }: { exec: ReturnType<typeof useExec>; goal: number; onOpen?: () => void; /** Số đã có ở trên trang: chỉ vẽ biểu đồ. */ chiHinh?: boolean }) {
  const motionOn = useMotionOK();
  const d = exec.data;
  const calc = useMemo(() => {
    if (!d) return null;
    const byDay = new Map(d.daily.map((r) => [Number(r.day.slice(8, 10)), r.net]));
    let run = 0;
    const done = d.total.net;
    const perDay = d.day ? done / d.day : 0;
    const forecast = perDay * d.daysInMonth;
    const rows = Array.from({ length: d.daysInMonth }, (_, i) => {
      const n = i + 1;
      if (n <= d.day) run += byDay.get(n) ?? 0;
      return {
        n, label: `${n}/${Number(d.month.slice(5, 7))}`,
        actual: n <= d.day ? tr(run) : null,
        forecast: n >= d.day ? tr(done + perDay * (n - d.day)) : null,
        target: goal ? tr(goal * n / d.daysInMonth) : null,
      };
    });
    const left = d.daysInMonth - d.day;
    return { rows, done, forecast, perDay, need: goal && left > 0 ? Math.max(0, goal - done) / left : null, left };
  }, [d, goal]);
  return (
    <ChartCard id="tien-do-thang" icon={Target} title="Tiến độ tháng · doanh thu cộng dồn" loading={!d && !exec.error}
      subtitle={d ? `Tháng ${Number(d.month.slice(5, 7))}/${d.month.slice(0, 4)} · ngày ${d.day}/${d.daysInMonth} · đơn chốt theo ngày tạo đơn` : undefined}
      info={d?.definitions.pace} more={onOpen ? { label: 'Báo cáo tháng', onClick: onOpen } : undefined}>
      {exec.error && !d ? <ErrorBox error={exec.error} onRetry={exec.reload} /> : !d || !calc ? <><ThinkingLine /><SkeletonTable rows={4} cols={3} /></> : (
        <div className={chiHinh ? '' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]'}>
          <ChartContainer className="h-64 w-full aspect-auto" config={{ actual: { label: 'Thực tế (triệu ₫)', color: 'var(--series-1)' }, forecast: { label: 'Dự báo', color: 'var(--series-1)' }, target: { label: 'Mục tiêu', color: 'var(--ink-3)' } }}>
            <ComposedChart data={calc.rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => `${v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} tỷ` : `${Math.round(v)} tr`}`} />
              <ChartTooltip cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const r = payload[0].payload as (typeof calc.rows)[number];
                return (
                  <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-md">
                    <b className="text-ink">Ngày {r.label}</b>
                    {r.actual !== null && <div>Thực tế cộng dồn: <b className="num">{money(r.actual * 1e6)}</b></div>}
                    {r.actual === null && r.forecast !== null && <div>Dự báo: <b className="num">{money(r.forecast * 1e6)}</b></div>}
                    {r.target !== null && <div className="text-ink-3">Mục tiêu tới ngày này: <span className="num">{money(r.target * 1e6)}</span></div>}
                  </div>
                );
              }} />
              {goal > 0 && <Line type="linear" dataKey="target" stroke="var(--color-target)" strokeDasharray="5 5" strokeWidth={2} dot={false} isAnimationActive={false} />}
              {goal > 0 && <ReferenceLine y={tr(goal)} stroke="var(--ink-4)" strokeDasharray="2 4" label={{ value: `Mục tiêu ${shortMoney(goal)}`, position: 'insideTopLeft', fill: 'var(--ink-3)', fontSize: 11 }} />}
              <Area type="monotone" dataKey="actual" stroke="var(--color-actual)" fill="var(--chart-fill)" strokeWidth={2} isAnimationActive={motionOn} connectNulls={false} activeDot={{ r: 4.5, stroke: 'var(--surface)', strokeWidth: 2 }} />
              <Line type="linear" dataKey="forecast" stroke="var(--color-forecast)" strokeDasharray="4 4" strokeWidth={2} strokeOpacity={0.55} dot={false} isAnimationActive={false} connectNulls={false} />
            </ComposedChart>
          </ChartContainer>
          {!chiHinh && <dl className="m-0 grid grid-cols-2 gap-3 text-[12.5px] lg:grid-cols-1">
            <div><dt className="text-ink-3">Đã đạt</dt><dd className="m-0"><b className="num text-lg text-ink">{shortMoney(calc.done)}</b>{goal > 0 && <span className="ml-1 text-ink-2">{pct(calc.done / goal * 100, 0)} mục tiêu</span>}</dd>
              {goal > 0 && <dd className="m-0 text-ink-3">Còn {shortMoney(Math.max(0, goal - calc.done))} tới mục tiêu tháng</dd>}</div>
            {/* Dự báo cuối tháng chỉ ghi ở "Cần xử lý" (đợt S, 06/12/2026); ở đây còn nét đứt trên biểu đồ. */}
            <div><dt className="text-ink-3">{calc.need !== null ? `Cần mỗi ngày (${calc.left} ngày còn lại)` : 'Trung bình mỗi ngày'}</dt><dd className="m-0"><b className="num text-ink">{shortMoney(calc.need ?? calc.perDay)}</b>{calc.need !== null && <span className="ml-1 text-ink-3">đang {shortMoney(calc.perDay)}/ngày</span>}</dd></div>
            <div><dt className="text-ink-3">So cùng kỳ tháng trước</dt><dd className="m-0 flex items-center gap-1.5"><span className="num text-ink">{shortMoney(d.prevTotal.net)}</span><DeltaPill value={delta(d.total.net, d.prevTotal.net)} /></dd></div>
            {!goal && <p className="col-span-full m-0 text-[11.5px] text-ink-3">Chưa đặt mục tiêu tháng cho các POS này (Cấu hình → Mục tiêu tháng) nên chưa vẽ đường mục tiêu.</p>}
          </dl>}
        </div>
      )}
    </ChartCard>
  );
}

/** Ba bộ phận: thanh đậm = tháng này (từ đầu tháng), thanh mờ = cùng số ngày tháng trước. */
export function TeamsCompare({ exec, onOpen }: { exec: ReturnType<typeof useExec>; onOpen?: (key: string) => void }) {
  const d = exec.data;
  const max = d ? Math.max(1, ...d.teams.flatMap((t) => [t.current.net, t.previous.net])) : 1;
  return (
    <ChartCard id="ba-bo-phan" icon={UsersRound} title="Ba bộ phận · từ đầu tháng" subtitle={d ? `Thanh mờ = cùng kỳ tháng trước (${d.prevStart.slice(8)}–${d.prevEnd.slice(8)}/${d.prevStart.slice(5, 7)}${d.prevCutoff ? `, ngày cuối tới ${d.prevCutoff}` : ''})` : undefined}
      info={d?.definitions.teams} loading={!d && !exec.error}>
      {exec.error && !d ? <ErrorBox error={exec.error} onRetry={exec.reload} /> : !d ? <SkeletonTable rows={3} cols={2} /> : (
        <ul className="m-0 list-none space-y-4 p-0">
          {d.teams.map((t) => (
            <li key={t.key}>
              <button type="button" onClick={() => onOpen?.(t.key)} className="block w-full rounded-lg p-1 text-left hover:bg-tint-2">
                <span className="flex items-baseline justify-between gap-2 text-[13px]">
                  <b className="text-ink">{t.label}</b>
                  <span className="flex items-center gap-1.5"><span className="num font-semibold text-ink">{shortMoney(t.current.net)}</span><DeltaPill variant="plain" value={delta(t.current.net, t.previous.net)} /></span>
                </span>
                <span className="mt-1.5 block h-3 overflow-hidden rounded-full bg-surface-2"><i className="block h-full rounded-full" style={{ width: `${t.current.net / max * 100}%`, background: TEAM_COLORS[t.key] }} /></span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full"><i className="block h-full rounded-full opacity-35" style={{ width: `${t.previous.net / max * 100}%`, background: TEAM_COLORS[t.key] }} /></span>
                <span className="mt-1 block text-[11px] text-ink-3">{t.current.orders.toLocaleString('vi-VN')} đơn chốt · tháng trước {shortMoney(t.previous.net)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

/** Việc cần xử lý (xếp theo mức độ) + tóm tắt tự động theo quy tắc (chưa dùng AI). */
export type AiSummaryView = { date: string; status: string; text?: string; at: string; error?: string } | null;
/** Hỏi giờ hẹn khi bấm Tạo lúc cao điểm (lịch tính nặng, việc 4 09/12/2026). */
export type AiDeferAsk = { text: string; slots: readonly string[]; onPick: (slot: string) => void; onCancel: () => void };
export function Attention({ items, summary, onNavigate, ai, onRegenerate, aiNote, aiAsk }: { items: AttentionItem[]; summary: string[]; onNavigate: (view: string) => void; ai?: AiSummaryView; onRegenerate?: () => void; aiNote?: string; aiAsk?: AiDeferAsk | null }) {
  const order = { high: 0, medium: 1, info: 2 } as const;
  const sorted = [...items].sort((a, b) => order[a.level] - order[b.level]);
  const [all, setAll] = useState(false);
  const shown = all ? sorted : sorted.slice(0, 8);
  return (
    <ChartCard id="can-xu-ly" icon={AlertTriangle} title={TOI_GIAN ? 'AI tóm tắt' : `Cần xử lý${sorted.length ? ` · ${sorted.length}` : ''}`} subtitle={TOI_GIAN ? 'AI viết từ số tổng hợp hôm qua và từ đầu tháng. Tự tạo từ 6h mỗi sáng. Nên đối chiếu số trước khi quyết định' : 'Xếp theo mức độ · bấm để mở trang liên quan'}>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="grid gap-3 self-start">
        {ai?.status === 'done' && ai.text && (
          <div className="rounded-xl border border-[var(--ring)] bg-tint p-3 text-[12.5px] leading-relaxed text-ink">
            <p className="m-0 mb-1 flex items-center gap-1.5 font-semibold text-primary"><AiBot size={20} mood="happy" />AI tóm tắt sáng {ai.date.slice(8, 10)}/{ai.date.slice(5, 7)}
              {onRegenerate && <button type="button" className="ml-auto text-[11px] font-medium text-ink-3 hover:text-primary" onClick={onRegenerate}>Tạo lại</button>}</p>
            <div className="whitespace-pre-line">{ai.text}</div>
            <p className="tg-an m-0 mt-1.5 text-[10.5px] text-ink-4">AI viết từ số tổng hợp hôm qua và từ đầu tháng. Nên đối chiếu số trước khi quyết định.</p>
          </div>
        )}
        {ai && ai.status !== 'done' && onRegenerate && (
          <p className="m-0 flex items-center gap-2 text-[12px] text-ink-3"><AiBot size={20} mood={ai.status === 'running' ? 'thinking' : 'idle'} />{ai.status === 'running' ? 'AI đang viết tóm tắt sáng nay…' : `Tóm tắt AI lỗi: ${ai.error ?? ''}`}<button type="button" className="font-medium text-primary hover:underline" onClick={onRegenerate}>Tạo lại</button></p>
        )}
        {aiAsk && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2 p-2.5 text-[12px] text-ink-2">
            <span className="min-w-0 flex-1">{aiAsk.text}: máy đang bận phục vụ người xem. Chạy lúc</span>
            {aiAsk.slots.map((s) => <button key={s} type="button" className="btn sm" onClick={() => aiAsk.onPick(s)}>{s.replace(':00', 'h')}</button>)}
            <button type="button" className="link tap text-[12px]" onClick={aiAsk.onCancel}>Thôi</button>
          </div>
        )}
        {/* Không có tóm tắt cho phạm vi này (vd chọn thiếu POS): ghi rõ lý do thay vì để trống. */}
        {aiNote && <p className="m-0 flex items-center gap-2 text-[12px] text-ink-3"><AiBot size={20} />{aiNote}</p>}
        {!ai && !aiNote && onRegenerate && <p className="m-0 flex items-center gap-2 text-[12px] text-ink-3"><AiBot size={20} />{TOI_GIAN ? 'Chưa có.' : 'Chưa có tóm tắt AI (tự tạo từ 6h mỗi sáng, ngoài giờ cao điểm).'}<button type="button" className="font-medium text-primary hover:underline" onClick={onRegenerate}>Tạo ngay</button></p>}
        {summary.length > 0 && (
          <div className="self-start rounded-xl bg-[linear-gradient(135deg,var(--sb),var(--sb-accent))] p-3 text-[12.5px] leading-relaxed text-white">
            <p className="m-0 mb-1 flex items-center gap-1.5 font-semibold text-[var(--lime)]"><Sparkles size={13} />Tóm tắt tự động</p>
            <ul className="m-0 list-disc space-y-0.5 pl-4">{summary.map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="tg-an m-0 mt-1.5 text-[10.5px] opacity-70">Tính theo quy tắc từ số liệu trên trang, chưa dùng AI.</p>
          </div>
        )}
        </div>
        {sorted.length ? (
          <ul className="m-0 list-none space-y-1 p-0">
            {shown.map((it) => (
              <li key={it.text}>
                <button type="button" disabled={!it.view} onClick={() => it.view && onNavigate(it.view)}
                  className="tap flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] hover:bg-tint-2 disabled:hover:bg-transparent">
                  <i className={`mt-1.5 size-2 shrink-0 rounded-full ${it.level === 'high' ? 'bg-[var(--bad)]' : it.level === 'medium' ? 'bg-[var(--warn)]' : 'bg-[var(--ink-4)]'}`} />
                  <span className="min-w-0 flex-1 text-ink">{it.text}</span>
                  {it.view && <ArrowRight size={13} className="mt-0.5 shrink-0 text-ink-4" />}
                </button>
              </li>
            ))}
            {sorted.length > 8 && <li><button type="button" onClick={() => setAll(!all)} className="tap px-2 py-1 text-[12px] font-medium text-primary hover:underline">{all ? 'Thu gọn' : `Xem thêm ${sorted.length - 8} việc`}</button></li>}
          </ul>
        ) : TOI_GIAN ? null : <p className="m-0 text-[12.5px] text-ink-3">Không có việc gì cần xử lý ngay.</p>}
      </div>
    </ChartCard>
  );
}

/**
 * Khối phụ gập sẵn ở Điều hành (khung mới G2 bước 5, anh Vũ ok 06/12/2026): một hàng tiêu đề có số tóm tắt, bấm mở.
 * Nội dung vẫn dựng sẵn khi gập (ẩn bằng hidden) nên số tải như cũ, mở ra thấy ngay; mở/gập nhớ theo máy (usePref).
 * Ctrl K hoặc link #khối trỏ vào một khối bên trong thì tự mở (nav-focus.ts gửi sự kiện 'thp-gap-open').
 */
export function GapBlock({ id, title, summary, children }: { id: string; title: string; summary?: string; children: ReactNode }) {
  const [state, setState] = usePref<'mo' | 'gap'>(`thp.dieu-hanh.${id}`, 'gap', ['mo', 'gap']);
  const open = state === 'mo';
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const onOpen = () => setState('mo');
    el.addEventListener('thp-gap-open', onOpen);
    return () => el.removeEventListener('thp-gap-open', onOpen);
  }, [setState]);
  return (
    <div ref={ref} data-gap-closed={open ? undefined : ''} className="space-y-4">
      <button type="button" aria-expanded={open} aria-controls={`gap-${id}`} onClick={() => setState(open ? 'gap' : 'mo')}
        className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-card-line bg-surface px-4 py-3 text-left shadow-card transition-colors duration-[var(--dur)] hover:bg-surface-2">
        <ChevronRight size={16} className={`shrink-0 text-ink-3 transition-transform duration-[var(--dur)] ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
        <span className="display shrink-0 text-[15px] font-semibold text-ink">{title}</span>
        {summary && <span className="num min-w-0 truncate text-[12.5px] text-ink-3">{summary}</span>}
        <span className="ml-auto shrink-0 text-[12px] font-medium text-primary">{open ? 'Thu gọn' : 'Mở'}</span>
      </button>
      <div id={`gap-${id}`} hidden={!open} className="space-y-4">{children}</div>
    </div>
  );
}
