'use client';
import { vanDonLabel } from '@/lib/shared/van-don-label';
import { usePosIds } from './pos-store';
import { POS } from '@/lib/shared/report-model';
import { useTeam, useHrUnit, useBranch, useMktTeam, withUnit, unitFor } from './team-store';
import { useApi, useLazySeen } from './use-api';
import { staffGap, bucketBars, reasonBars, type AdvisorReport } from '@/lib/bot/advisor';
import { todayVn, addDays } from '@/lib/shared/report-time';
import type { ReactNode } from 'react';
import { ChuThich, InfoTip, short, shortMoney } from './ui-kit';
import { useVo } from './tg/phang';
import { TOI_GIAN } from './tg/co';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import type { DisplayInsight } from '@/lib/ai/ai-insight';
import type { TrendDept } from '@/lib/reports/trend-period';

export function AdvisorPanel({ dept }: { dept?: TrendDept }) {
  const label = (text: string) => dept === 'vandon' ? vanDonLabel(text) : text;
  const [posIds] = usePosIds();
  const selected = useTeam(), hrUnit = useHrUnit();
  const branch = useBranch(), mkt = useMktTeam();
  const team = dept === 'sale' || dept === 'cskh' ? dept : selected;
  // Bản tính đêm, kỳ cố định Hôm qua (lib/reports/advisor-dem.ts, anh Vũ 07/12/2026): không gửi kỳ của trang.
  const p = new URLSearchParams({ posIds: posIds.join(','), team, depts: dept ?? 'sale,cskh,mkt,vandon' });
  if (branch) p.set('branch', branch);
  if (mkt) p.set('mktTeam', mkt.id);
  const url = withUnit(`/api/reports/advisor?${p}`, unitFor(hrUnit, team));
  // Khung này thường ở dưới màn hình đầu: chỉ gọi khi kéo gần tới (28/10/2026).
  const [ref, seen] = useLazySeen<HTMLElement>();
  const res = useApi<AdvisorDemResponse>(url, { defer: !seen });
  const { error, loading, reload } = res;
  const data = res.data?.status === 'ok' ? res.data : null;
  // Phân tích sâu là của toàn công ty: chỉ khi chọn đủ mọi POS (quy tắc POS mục E, anh Vũ 12/11/2026).
  const allPos = posIds.length === POS.length;
  const deep = useApi<{ insight: DisplayInsight | null }>(allPos ? '/api/ai/insights' : null, { defer: !seen });
  const vo = useVo('rounded-2xl border border-line bg-surface p-4');
  const number = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const percent = (n: number) => `${(n * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  const why = (title: string) => data?.items.filter(i => i.title === title).map(i => i.why).join(' ') ?? '';
  const sale = data?.viz.sale, care = data?.viz.cskh, marketing = data?.viz.mkt;
  const gap = sale ? staffGap(sale.have, sale.need) : null;
  const chip = (text: string, warn = false, green = false) => <span className={`rounded-md px-2 py-1 text-[11px] ${warn ? 'text-warn bg-warn-bg' : green ? 'text-primary bg-tint' : 'text-ink-3 bg-tint'}`}>{label(text)}</span>;
  // Mục chưa đủ số / tin cậy thấp thu về một dòng ở cuối, bấm mới mở (đánh giá giao diện 06/12/2026, G1b bước 5).
  const tile = (title: string, status: ReactNode, content: ReactNode, note: string, explanation: ReactNode, thin = false) => thin ? <details className="order-last min-w-0 rounded-xl border border-line px-3 py-2 sm:col-span-2 xl:col-span-3">
    <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm"><span className="font-medium text-ink-2">{label(title)}</span>{status}</summary>
    <div className="mt-3 space-y-3">{content}<p className="text-xs text-ink-3">{label(note)}</p><div className="space-y-1 text-xs text-ink-3">{explanation}</div></div>
  </details> : TOI_GIAN ? <div className="tg-oc">
    <h3>{label(title)}<InfoTip text={<><p>{label(note)}</p>{explanation}</>} /></h3>{status}{content}
  </div> : <div className="min-w-0 rounded-xl border border-line p-3 space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-semibold">{label(title)}</h3>{status}</div>
    {content}<p className="text-xs text-ink-3">{label(note)}</p>
    <details className="text-xs text-ink-3"><summary className="cursor-pointer text-primary">Cách tính</summary><div className="mt-2 space-y-1">{explanation}</div></details>
  </div>;
  return <section ref={ref} id="du-doan-khuyen-nghi" className={`${vo} ${TOI_GIAN ? 'p-4 ' : ''}space-y-3`}>
    {/* Tiêu đề và kỳ chung một dòng (anh Vũ 21/10/2026). */}
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h2 className="font-semibold text-ink">Dự đoán & khuyến nghị</h2>
      {data && <ChuThich className="text-xs text-ink-3">{advisorDemNote(data.builtAt, data.day)}{data.chung ? ' · số của cả bộ phận, không riêng team của bạn' : ''}</ChuThich>}
    </div>
    {res.data?.status === 'scope' && <p className="text-sm text-ink-3">Phân tích chỉ có khi xem tất cả POS hoặc một POS.</p>}
    {res.data?.status === 'missing' && <p className="text-sm text-ink-3">Sẽ có sau lần tính đêm nay.</p>}
    {loading && !res.data && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Đang tải khuyến nghị">{[1, 2, 3].map(n => <div key={n} className="h-48 animate-pulse rounded-xl bg-tint" />)}</div>}
    {error && <button type="button" onClick={reload} className="text-sm underline">Chưa tải được khuyến nghị · Thử lại</button>}
    {data && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {sale && gap && tile('Sức chứa Sale', <span className={gap.kind === 'over' || gap.kind === 'even' ? 'text-primary' : ''}>{chip(gap.kind === 'unknown' ? 'Chưa đủ số' : gap.kind === 'even' ? 'Vừa đủ' : `${gap.kind === 'over' ? 'Dư' : 'Thiếu'} khoảng ${number(gap.n)} người`, gap.kind === 'short', gap.kind === 'over' || gap.kind === 'even')}</span>,
        <div className="space-y-3">{[{ title: 'Đang có', n: sale.have, main: true }, ...(sale.need === null ? [] : [{ title: 'Cần ~', n: sale.need, main: false }])].map(b => <div key={b.title}>
          <p className="num mb-1 text-sm">{b.title} {number(b.n)}</p><div className="h-3 rounded bg-surface-3"><div className={`h-full rounded ${b.main ? 'bg-primary' : 'bg-tint'}`} style={{ width: `${b.n / Math.max(sale.have, sale.need ?? 0, 1) * 100}%` }} /></div>
        </div>)}</div>, [sale.load === null ? '' : `Tải hiện tại ${number(sale.load)} số/người/ngày`, sale.leadsDaily === null ? '' : `${number(sale.leadsDaily)} số về mỗi ngày`].filter(Boolean).join(' · '), label(why('Sức chứa Sale')), gap.kind === 'unknown')}
      {sale && tile('Tỷ lệ chốt theo tải mỗi ngày', sale.best ? chip(`Tốt nhất ${sale.best} số`) : chip('Chưa đủ số'),
        <div className="grid grid-cols-4 gap-2">{bucketBars(sale.buckets, sale.best).map(b => <div key={b.label} className="min-w-0 text-center">
          <div className="flex h-36 flex-col justify-end gap-1">{b.enough ? <><span className="num text-xs">{percent(b.rate!)}</span><div className={`mx-auto w-full max-w-12 rounded-t ${b.best ? 'bg-primary' : 'bg-primary/30'}`} style={{ height: `${b.height * 96}px` }} /></> : <div className="rounded border border-dashed border-line p-1 text-[11px] text-ink-3">chưa đủ số</div>}</div><p className="num mt-2 text-xs">{b.label}</p>
        </div>)}</div>, 'Số được chia cho một Sale trong một ngày, 60 ngày đã kết thúc', <><p>Lịch sử tải Sale: 60 ngày đã kết thúc.</p>{sale.buckets.map(b => <p key={b.label}>{b.label}: {label(why(`Tỷ lệ chốt theo tải ${b.label}`))}</p>)}</>, !sale.best)}
      {care && tile('Sức chứa CSKH', chip('Chưa đủ số để khuyên tuyển'), <div><p className="num text-2xl font-semibold">{care.notesPerPerson === null ? 'Chưa đủ số' : care.notesPerPerson.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</p><p className="text-xs text-ink-3">note/ngày/người · {number(care.have)} CSKH</p></div>, `${number(care.notes)} ghi chú trong ${number(care.days)} ngày`, label(why('Sức chứa CSKH')), care.notesPerPerson === null)}
      {marketing && tile(marketing.done ? `DT New tháng ${marketing.month?.slice(5)}/${marketing.month?.slice(0, 4)}` : 'DT New dự đoán cuối tháng', marketing.done ? chip('Đã hết tháng') : marketing.forecast === null ? chip('Chưa đủ số') : chip(`Đạt ${percent(marketing.forecast ? marketing.actual / marketing.forecast : 0)} dự đoán`, true),
        <div className="space-y-2"><p className="num text-2xl font-semibold">{marketing.done ? shortMoney(marketing.actual) : marketing.forecast === null ? 'Chưa đủ số' : shortMoney(marketing.forecast)}</p>
          {marketing.path && <ChartContainer config={{ actual: { label: 'Đã có', color: 'var(--primary)' }, forecast: { label: 'Dự đoán', color: 'var(--primary)' } }} className="h-36 w-full aspect-auto">
            <LineChart data={marketing.path} margin={{ left: 0, right: 8, top: 4 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(8, 10)} minTickGap={16} tick={{ fontSize: 11 }} />
              <YAxis width={50} tick={{ fontSize: 11 }} tickFormatter={(n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} tỷ` : n >= 1e6 ? `${Math.round(n / 1e6)} tr` : short(n)} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(d) => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}`} formatter={(v, name) => `${name === 'forecast' ? 'Dự đoán' : 'Đã có'}: ${shortMoney(Number(v))}`} />} />
              <Line dataKey="actual" stroke="var(--primary)" strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls={false} />
              <Line dataKey="forecast" stroke="var(--primary)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} connectNulls={false} />
            </LineChart>
          </ChartContainer>}
          {marketing.forecast !== null && <div className="num flex flex-wrap justify-between gap-2 text-xs"><span>— Đã có {shortMoney(marketing.actual)}</span><span>- - Còn dự kiến {shortMoney(marketing.forecast - marketing.actual)}</span></div>}
        </div>, marketing.done ? 'Đơn New do Sale xử lý, cộng dồn cả tháng' : `Đơn New do Sale xử lý, tháng ${marketing.month ? `${marketing.month.slice(5)}/${marketing.month.slice(0, 4)}` : 'này'}; nét liền là tiến độ, nét đứt là dự đoán tới cuối tháng`, <>{data.items.filter(i => i.dept === 'mkt').map(i => <p key={i.title}>{label(i.why)}</p>)}</>, !marketing.done && marketing.forecast === null)}
      {data.reasons && tile('Lý do không mua', chip(data.reasons.coverage === null || data.reasons.coverage < .3 ? 'Ít ghi chú, chỉ tham khảo' : `${percent(data.reasons.coverage)} có ghi chú phân loại được`, data.reasons.coverage === null || data.reasons.coverage < .3),
        <div className="space-y-2">{reasonBars(data.reasons.groups).map(g => <div key={g.reason} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs"><span className="break-words">{label(g.reason)}</span><div className="h-2 rounded bg-surface-3"><div className={`h-full rounded ${g.reason === 'Khác' ? 'bg-ink-3' : 'bg-primary'}`} style={{ width: `${g.share * 100}%` }} /></div><span className="num">{number(g.count)} đơn</span></div>)}</div>, `${number(data.reasons.total)} đơn hủy/hoàn/không xác nhận`, <>{data.reasons.classified}/{data.reasons.total} đơn. {label(data.reasonScope)}</>, data.reasons.coverage === null || data.reasons.coverage < .3)}
    </div>}
    {!allPos && <ChuThich className="text-xs text-ink-3">Phân tích sâu là số toàn công ty, chỉ hiện khi chọn đủ {POS.length} POS.</ChuThich>}
          {allPos && !deep.error && deep.data && <div className="space-y-2 text-sm">
      {!deep.data.insight ? <p className="text-xs text-ink-3">Phân tích sâu: hôm nay chưa có</p> : <>
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">Phân tích sâu sáng nay</h3>{chip('Chỉ chủ hệ thống')}</div>
        <ChuThich className="text-xs text-ink-3">{label(deep.data.insight.summary)}</ChuThich>
        {deep.data.insight.items.filter(i => !dept || i.dept === dept || i.dept === 'company').map((i, index) => i.confidence === 'thấp' ? <details key={index} className="rounded-xl border border-line px-3 py-2 text-xs text-ink-3">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2"><span className="font-medium text-ink-2">{label(i.title)}</span>{chip('tin cậy thấp')}</summary>
          <div className="mt-2 space-y-1"><p className="text-sm text-ink">{label(i.action)}</p><p>{label(i.detail)}</p>{!i.verified && <p>Chưa kiểm được số</p>}{i.evidence.map((e, n) => <p key={n}>{label(e.text || 'Số trong gói hôm nay')}</p>)}</div>
        </details> : <div key={index} className="rounded-xl border border-line p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{label(i.title)}</p>{chip(`tin cậy ${i.confidence}`)}</div>
          <p>{label(i.action)}</p>
          <details className="text-xs text-ink-3"><summary className="cursor-pointer text-primary">Vì sao</summary><div className="mt-2 space-y-1"><p>{label(i.detail)}</p>{!i.verified && <p>Chưa kiểm được số</p>}{i.evidence.map((e, n) => <p key={n}>{label(e.text || 'Số trong gói hôm nay')}</p>)}<p>Toàn công ty, 60 ngày tới hôm qua; không theo bộ lọc trang</p></div></details>
        </div>)}
      </>}
    </div>}
  </section>;
}

type AdvisorDemResponse = { status: 'scope' | 'missing' } | ({ status: 'ok'; day: string; builtAt: string; /** Người xem chỉ được xem một team, còn số là của cả bộ phận. */ chung?: boolean } & AdvisorReport);
/** "Tính lúc hh:mm ngày dd/mm · số tới hết hôm qua (dd/mm) · không theo kỳ đang chọn" (giờ VN). */
function advisorDemNote(builtAt: string, day: string, today = todayVn()) {
  const vn = new Date(Date.parse(builtAt) + 7 * 3600000).toISOString();
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `Tính lúc ${vn.slice(11, 16)} ngày ${dm(vn.slice(0, 10))} · số tới hết ${day === addDays(today, -1) ? 'hôm qua' : 'ngày'} ${dm(day)} · không theo kỳ đang chọn`;
}
