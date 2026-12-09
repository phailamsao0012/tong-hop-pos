'use client';

// Đơn nguồn Pancake POS: kiểm tra, đối soát và đánh giá độ đầy đủ dữ liệu đơn đã đồng bộ.
import { useLocParam } from './loc-store';
import { useBarOwns, useKhiDoi } from './dang-xem-bar';
import { usePosIds, useStaffInPos } from './pos-store';
import { usePeriod } from './period-store';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { SearchBar, GroupedRows, searchParams } from './search-bar';
import { PosBadge } from './pos-badge';
import { AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, Copy, Database, ExternalLink, FileWarning, History, RefreshCw, Truck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { PageHeadMoi } from './trang-moi';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { setOrderOrigin, useOrderOrigin } from './order-origin-filter';
import { POS_CHON } from '@/lib/shared/report-model';
import { PeriodFields } from './overview-view';
import { useTeam } from './team-store';
import { takeNavHint } from './nav-focus';
import { Th, ChartCard, ErrorBox, EmptyState, KpiCard, PageHeader, STATUS_VARS, SkeletonTable, StatusChip, TableWrap, orderStatusTone, Toolbar, dt, money, pct, posName, posVar, scrollToEl, timeOnly, toast, vi } from './ui-kit';

type SyncRow = { posId: string; records: number; withConfirmation: number; withSeller: number; withAssignmentTime: number; lastSyncAt: string | null; lastError: string | null; status: string; errors24h: number; backfillCursor: { month: string; completed?: boolean } | null; earliestCreatedAt: string | null; latestCreatedAt: string | null };
type Order = { marketerId: string | null; marketerName: string | null; orderOrigin: 'self' | 'mkt'; id: string; orderId: string; posId: string; posName: string; phone: string | null; customer: string | null; createdAt: string | null; updatedAt: string | null; fetchedAt: string; statusCode: number | null; statusName: string; sellerName: string | null; sellerAssignedAt: string | null; currentTotal: number | null; net: number | null; firstConfirmedAt: string | null; closerName: string | null; deliveredAt: string | null; historyLimited: boolean; hasRaw: boolean; source: string | null };
type List = { marketers: { marketerId: string; marketerName: string }[]; page: number; size: number; hasMore: boolean; orders: Order[]; note: string };
type Detail = Order & {
  shopId: string | null; pancakeUrl: string | null; subStatus: number | null; careName: string | null; returnedAt: string | null; cancelledAt: string | null; lastStatusAt: string | null; creatorName: string | null; marketerName: string | null;
  gross: number | null; discount: number | null; shippingFee: number | null; cod: number | null; moneyToCollect: number | null; quantity: number | null; note: string | null; tags: { name: string }[]; warehouse: string | null;
  address: string | null; province: string | null; receiver: string | null; returnedReason: string | null; trackingLink: string | null; orderLink: string | null; partner: { partner_name?: string; extend_code?: string } | null;
  prepaid: number | null; transferMoney: number | null; cash: number | null; partnerFee: number | null; surcharge: number | null; isLive: boolean; adsSource: string | null; utm: { source: string | null; campaign: string | null; medium: string | null };
  checks: { created: boolean; assigned: boolean; confirmed: boolean; history: boolean; raw: boolean };
  items: { name: string; quantity: number; price: number; discount: number; total: number; returned: number; bonus: boolean }[];
  history: { from: number | null; to: number | null; fromName: string | null; toName: string | null; by: string | null; at: string | null }[];
  raw: Record<string, unknown> | null;
};
type Employee = { id: string; name: string; department: string | null; posIds?: string[] };
const GROUPS: Record<string, string> = { '': 'Tất cả trạng thái', new: 'Mới', confirmed: 'Đã chốt (chờ XN, đã XN)', shipping: 'Chuyển hàng (đóng hàng, đã gửi)', delivered: 'Giao thành công', returned: 'Hoàn', cancelled: 'Hủy / xóa', unconfirmed: 'Đã chốt nhưng thiếu mốc XN', limited: 'Thiếu lịch sử / JSON gốc' };
const CHECKS: [keyof Detail['checks'], string][] = [['created', 'Có dữ liệu tạo đơn'], ['assigned', 'Có mốc giao người bán'], ['confirmed', 'Có mốc xác nhận'], ['history', 'Có lịch sử trạng thái'], ['raw', 'Có JSON gốc']];
const statusTone = orderStatusTone;
const groupOf = (code: number | null) => code === null ? 'new' : code === 0 ? 'new' : [8, 9, 2].includes(code) ? 'shipping' : [3, 16].includes(code) ? 'delivered' : [4, 5, 15].includes(code) ? 'returned' : [6, 7].includes(code) ? 'cancelled' : 'confirmed';

/** Tiêu đề mục nhỏ trong panel chi tiết. */
function SectionHead({ children, aside }: { children: string; aside?: React.ReactNode }) {
  return <div className="mb-2 flex items-center justify-between gap-2"><h4 className="text-[10.5px] font-semibold uppercase tracking-[.07em] text-ink-3">{children}</h4>{aside}</div>;
}
/** Nút sao chép nhỏ: đổi thành dấu tick 1,5 s sau khi chép. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`btn sm icon ${done ? 'text-good' : 'text-ink-3'}`} title={label} aria-label={label}
      onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); toast('Đã sao chép'); window.setTimeout(() => setDone(false), 1500); }); }}>
      {done ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

export function RawOrdersView({ onSyncNow, syncing, uiMoi = false }: { onSyncNow?: () => void; syncing?: boolean; /** Cờ THP_UI_MOI: bật thì bố cục kiểu mới, tắt thì y như cũ. */ uiMoi?: boolean }) {
  const team = useTeam();
  const { orderOrigin, marketerId } = useOrderOrigin(team);
  const [posIds, setPosIds] = usePosIds();
  // Kỳ theo bộ lọc ngày chung của web (lọc theo ngày tạo đơn); "Từ đầu" thay cho bỏ lọc ngày.
  const period = usePeriod();
  // Bấm một đoạn ở biểu đồ Trạng thái đơn theo ngày (Tổng quan POS): xem riêng ngày tạo đó và trạng thái đó, bỏ được để về kỳ chung.
  const [day, setDay] = useState<string | null>(() => takeNavHint('raw.day') ?? null);
  const start = day ?? period.start, end = day ?? period.end;
  const [group, setGroup] = useState(() => { const g = takeNavHint('raw.group'); return g && g in GROUPS ? g : ''; });
  const [sellerId, setSellerId] = useState('');
  const [hintQ] = useState(() => takeNavHint('raw.q') ?? '');
  const [q, setQ] = useState(hintQ);
  const [qDraft, setQDraft] = useState(hintQ);
  const [groupBy, setGroupBy] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [list, setList] = useState<List | null>(null);
  const [sync, setSync] = useState<SyncRow[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const posEmployees = useStaffInPos(employees);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null); // đơn đang mở (kể cả khi chi tiết chưa về)
  const [detailError, setDetailError] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef<AbortController | null>(null);
  const detailReq = useRef<AbortController | null>(null);
  const loc = useLocParam();
  useEffect(() => { setPage(1); setList(null); }, [orderOrigin, marketerId, team, loc]);

  useEffect(() => { void fetch(`/api/employees?team=${team}`).then((r) => r.ok ? r.json() as Promise<Employee[]> : []).then((rows) => setEmployees(rows)).catch(() => undefined); }, [team]);
  const loadSync = useCallback(async () => { try { const r = await fetch('/api/sync/pos', { cache: 'no-store' }); if (r.ok) setSync(await r.json() as SyncRow[]); } catch { /* bỏ qua */ } }, []);
  // Hủy request cũ khi đổi bộ lọc / trang liên tiếp: chỉ kết quả của lựa chọn mới nhất được hiện.
  const load = useCallback(async (manual = false) => {
    reqRef.current?.abort();
    const ctrl = new AbortController();
    reqRef.current = ctrl;
    setLoading(true); setError(null);
    try {
      const params = searchParams({ posIds: posIds.join(','), page: String(page), size: String(size), group, sellerId, q, team, orderOrigin, marketerId });
      if (start) params.set('start', start);
      if (end) params.set('end', end);
      if (loc) params.set('loc', loc);
      const r = await fetch(`/api/raw/orders?${params}`, { cache: 'no-store', signal: ctrl.signal });
      const body = await r.json() as List & { error?: string };
      if (ctrl.signal.aborted) return;
      if (!r.ok) throw new Error(body.error ?? 'Không đọc được đơn nguồn.');
      setList(body);
      if (manual) toast(`Đã tải lại danh sách đơn nguồn · ${vi.format(body.orders.length)} đơn ở trang ${body.page}`);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'Không đọc được đơn nguồn.');
      if (manual) toast('Không tải lại được đơn nguồn.', { kind: 'error' });
    } finally { if (!ctrl.signal.aborted) setLoading(false); }
  }, [posIds, page, size, group, sellerId, q, start, end, team, orderOrigin, marketerId, loc]);
  useEffect(() => { void load(); return () => reqRef.current?.abort(); }, [load]);
  useEffect(() => { void loadSync(); }, [loadSync]);
  const open = async (id: string) => {
    detailReq.current?.abort();
    const ctrl = new AbortController();
    detailReq.current = ctrl;
    setShowRaw(false); setDetailId(id); setDetailError(null);
    if (window.innerWidth < 1280) window.setTimeout(() => scrollToEl(document.getElementById('order-detail')), 300);
    try {
      const r = await fetch(`/api/raw/orders/detail?id=${encodeURIComponent(id)}`, { cache: 'no-store', signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (!r.ok) throw new Error('Không đọc được chi tiết đơn.');
      setDetail(await r.json() as Detail);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setDetail(null); setDetailError(e instanceof Error ? e.message : 'Không đọc được chi tiết đơn.');
    }
  };
  const close = () => { detailReq.current?.abort(); setDetail(null); setDetailId(null); setDetailError(null); };
  const rowKey = (id: string) => (e: KeyboardEvent<HTMLTableRowElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void open(id); } };
  const reset = () => setPage(1);
  // Đổi kỳ ở hàng Đang xem cũng về trang 1 và bỏ ngày đang xem riêng, như đổi kỳ trong trang.
  useKhiDoi(`${period.preset}|${period.start}|${period.end}`, () => { reset(); setDay(null); });
  const barKy = useBarOwns('ky');
  const scoped = sync.filter((s) => posIds.includes(s.posId));
  const tot = scoped.reduce((a, s) => ({ records: a.records + s.records, assigned: a.assigned + s.withAssignmentTime, confirmed: a.confirmed + s.withConfirmation, errors: a.errors + s.errors24h }), { records: 0, assigned: 0, confirmed: 0, errors: 0 });
  const lastSync = scoped.map((s) => s.lastSyncAt).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b))).at(-1) ?? null;
  const pendingHistory = scoped.filter((s) => s.backfillCursor && !s.backfillCursor.completed);
  const panelOpen = !!detailId;
  const rawText = detail?.raw ? JSON.stringify(detail.raw, null, 2) : '';

  // [khối chung] Các khối dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, chỉ chỗ đặt khác nhau.
  const kpiRow = () => (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <KpiCard icon={Database} tone="green" label="Tổng đơn đã lưu" value={vi.format(tot.records)} countUp rawValue={tot.records} format={(n) => vi.format(Math.round(n))} note={`${scoped.length} POS · từ ${scoped.map((s) => s.earliestCreatedAt).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)))[0]?.slice(0, 10) ?? '—'}`}
          tooltip={{ period: `${scoped.length} POS đang chọn`, current: `${vi.format(tot.records)} đơn`, definition: 'Tổng số đơn Pancake đã đồng bộ về máy chủ (mọi trạng thái, mọi thời điểm tạo).' }} />
        <KpiCard icon={Truck} tone="blue" label="Đơn có mốc giao người bán" value={vi.format(tot.assigned)} countUp rawValue={tot.assigned} format={(n) => vi.format(Math.round(n))} note={`${pct(tot.records ? tot.assigned / tot.records * 100 : null)} trên tổng`}
          tooltip={{ current: `${vi.format(tot.assigned)} / ${vi.format(tot.records)} đơn`, definition: 'Đơn có thời điểm giao cho nhân viên bán (dùng để tính số nhận trong ca).' }} />
        <KpiCard icon={CheckCircle2} tone="teal" label="Đơn có mốc xác nhận" value={vi.format(tot.confirmed)} countUp rawValue={tot.confirmed} format={(n) => vi.format(Math.round(n))} note={`${pct(tot.records ? tot.confirmed / tot.records * 100 : null)} trên tổng (đơn mới chưa xác nhận không tính)`}
          tooltip={{ current: `${vi.format(tot.confirmed)} / ${vi.format(tot.records)} đơn`, definition: 'Đơn có thời điểm xác nhận lần đầu (mốc chốt đơn). Đơn mới chưa xác nhận không được tính.' }} />
        <KpiCard icon={History} tone="orange" label="POS đang lấy lịch sử" value={vi.format(pendingHistory.length)} note={pendingHistory.length ? pendingHistory.map((s) => `${posName(s.posId)}: ${s.backfillCursor?.month}`).join(' · ') : 'Đã đủ lịch sử'} onClick={() => { reset(); setGroup('limited'); }} active={group === 'limited'}
          tooltip={{ current: `${pendingHistory.length} POS`, definition: 'Bấm để lọc các đơn còn thiếu lịch sử trạng thái hoặc JSON gốc.' }} />
        <KpiCard icon={AlertTriangle} tone={tot.errors ? 'red' : 'gray'} label="Lỗi đồng bộ 24 giờ" value={vi.format(tot.errors)} note={scoped.filter((s) => s.lastError).map((s) => `${posName(s.posId)}: ${s.lastError?.slice(0, 40)}`).join(' · ') || 'Không có lỗi đang treo'}
          tooltip={{ current: `${vi.format(tot.errors)} lỗi`, definition: 'Số lượt đồng bộ lỗi trong 24 giờ qua của các POS đang chọn; ghi chú là lỗi gần nhất còn treo.' }} />
      </div>
  );
  const periodBar = () => (
      !barKy && <Toolbar>
        <PeriodFields preset={period.preset} start={period.start} end={period.end} onPreset={(v) => { reset(); setDay(null); period.setPreset(v); }}
          onStart={(v) => { reset(); setDay(null); period.setStart(v); }} onEnd={(v) => { reset(); setDay(null); period.setEnd(v); }} />
      </Toolbar>
  );
  const dayNote = (day: string) => (
      <p className="notice flex flex-wrap items-center gap-2">Đang xem đơn tạo ngày {dt(`${day}T00:00:00+07:00`)}{group ? ` · ${GROUPS[group]}` : ''} (mở từ biểu đồ Trạng thái đơn).
        <button type="button" className="btn sm" onClick={() => { reset(); setDay(null); setGroup(''); }}>Về kỳ {dt(`${period.start}T00:00:00+07:00`)} – {dt(`${period.end}T00:00:00+07:00`)}</button></p>
  );
  const searchEl = () => (
      <SearchBar onGroupChange={setGroupBy} pageKey="raw-orders" placeholder="Tìm theo mã đơn, SĐT hoặc tên khách" onTextChange={setQDraft} onSearch={() => { reset(); setQ(qDraft.trim()); }} value={{ text: qDraft, filters: { group, sellerId, posIds: posIds.join(','), orderOrigin: orderOrigin === 'all' ? '' : orderOrigin, marketerId }, groupBy }}
        groups={[{ value: 'status', label: 'Trạng thái' }, { value: 'pos', label: 'POS' }]}
        filters={[
          { key: 'group', label: 'Trạng thái', options: Object.entries(GROUPS).filter(([key]) => key).map(([value, label]) => ({ value, label })) },
          { key: 'sellerId', label: 'Nhân viên', options: posEmployees.map(e => ({ value: e.id, label: e.name })) },
          { key: 'posIds', label: 'POS', multiple: true, options: POS_CHON.map(p => ({ value: p.id, label: p.name })) },
          ...(team === 'cskh' ? [{ key: 'orderOrigin', label: 'Nguồn đơn CSKH', options: [{ value: 'self', label: 'Tự ups' }, { value: 'mkt', label: 'Từ MKT' }] }, { key: 'marketerId', label: 'Marketer', options: (list?.marketers ?? []).map(m => ({ value: m.marketerId, label: m.marketerName })) }] : []),
        ]}
        onChange={v => { reset(); setQDraft(v.text); setQ(v.text.trim()); setGroup(v.filters.group || ''); setSellerId(v.filters.sellerId || ''); if ((v.filters.posIds || '') !== posIds.join(',')) setPosIds((v.filters.posIds || '').split(',').filter(Boolean)); if (team === 'cskh' && ((v.filters.orderOrigin || 'all') !== orderOrigin || (v.filters.marketerId || '') !== marketerId)) setOrderOrigin(v.filters.orderOrigin === 'mkt' ? 'mkt' : v.filters.orderOrigin === 'self' ? 'self' : 'all', v.filters.marketerId); setGroupBy(v.groupBy); }} />
  );
  const hintEl = () => (
      <p className="text-xs text-ink-3">Nhóm theo Người lên đơn chưa khả dụng vì danh sách hiện chưa trả trường này.</p>
  );
  // [hết khối chung]
  // Đầu trang, hộp lỗi, danh sách và chi tiết đơn vẽ MỘT lần cho cả hai bố cục (bên trong có hàm đọc ref: tải lại, mở / đóng đơn).
  // Thanh đầu trang và bảng là JSX viết thẳng trong thân component (không qua hàm gọi lúc vẽ), dùng chung cho hai bố cục:
  // nút / dòng gọi load, open (đọc ref) nằm trong JSX trực tiếp như bản cũ nên react-compiler không báo lỗi.
  const headEl = (
        <><span className="num text-xs text-ink-3">Cập nhật lần cuối: {dt(lastSync, true)}</span><Button variant="outline" onClick={() => { void load(true); void loadSync(); }} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Tải lại</Button>{onSyncNow && <Button onClick={onSyncNow} disabled={syncing}><RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />{syncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}</Button>}</>
  );
  // Thanh chọn kỳ vẽ MỘT lần cho cả hai bố cục (đổi kỳ gọi reset, đọc ref; gọi hai chỗ thì react-compiler báo lỗi).
  const periodEl = periodBar();
  const errorEl = error ? (
      <ErrorBox error={error} onRetry={() => void load()} />
  ) : null;
  const listEl = (
        <ChartCard id="raw-list" icon={Database} title={`Danh sách đơn nguồn${list ? ` · trang ${list.page}` : ''}`} subtitle={list?.note}
          action={
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-xs text-ink-3">Hiển thị</span>
              <Select value={String(size)} items={{ '25': '25', '50': '50', '100': '100' }} onValueChange={(v) => { reset(); setSize(Number(v)); }}><SelectTrigger className="w-20" aria-label="Số dòng mỗi trang"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="25">25</SelectItem><SelectItem value="50">50</SelectItem><SelectItem value="100">100</SelectItem></SelectContent></Select>
              <Button size="icon-sm" variant="outline" aria-label="Trang trước" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></Button>
              <span className="num text-xs text-ink-2">Trang {page}</span>
              <Button size="icon-sm" variant="outline" aria-label="Trang sau" disabled={!list?.hasMore || loading} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></Button>
            </div>
          }>
          {list && !list.orders.length && !loading ? <EmptyState text="Không có đơn phù hợp bộ lọc." /> : !list && loading ? <SkeletonTable rows={8} cols={8} /> : (
            <TableWrap minWidth={960} className="transition-opacity duration-[var(--dur)]">
              <table className="tbl" aria-busy={loading || undefined}>
                <thead><tr><Th className="n">#</Th><Th>Mã đơn</Th><Th>POS</Th><Th>Khách</Th><Th>Thời gian tạo</Th><Th>Nhân viên bán</Th>{team === 'cskh' && <Th>Nguồn / Marketer</Th>}<Th>Xác nhận lúc</Th><Th>Trạng thái</Th><Th className="n">Tổng tiền</Th><Th>Độ đầy đủ</Th></tr></thead>
                <tbody>
                  {<GroupedRows rows={list?.orders ?? []} columns={team === 'cskh' ? 11 : 10} keyOf={groupBy ? o => groupBy === 'status' ? o.statusName : o.posName : undefined} summary={rows => <>{vi.format(rows.length)} đơn · {money(rows.reduce((sum, o) => sum + (o.net ?? 0), 0))}</>}>{(o, i) => {
                    const full = !!o.sellerAssignedAt && (!!o.firstConfirmedAt || groupOf(o.statusCode) === 'new' || groupOf(o.statusCode) === 'cancelled') && !o.historyLimited && o.hasRaw;
                    const on = detailId === o.id;
                    return (
                      <tr key={o.id} tabIndex={0} role="button" aria-current={on ? 'true' : undefined} aria-label={`Mở chi tiết đơn ${o.orderId}`} className={`cursor-pointer focus-visible:outline-none ${on ? '[&>td]:bg-tint-2 [&>td:first-child]:shadow-[inset_2px_0_0_var(--primary)]' : ''}`} onClick={() => void open(o.id)} onKeyDown={rowKey(o.id)}>
                        <td className="n mut text-xs">{(page - 1) * size + i + 1}</td>
                        <td className="num font-semibold text-ink">{o.orderId}</td>
                        <td className="text-xs"><PosBadge posId={o.posId} size={16} className="mr-1.5" />{o.posName}</td>
                        <td className="text-xs"><div>{o.customer || '—'}</div><div className="num text-ink-3">{o.phone ?? ''}</div></td>
                        <td className="num text-xs font-medium text-ink-2">{dt(o.createdAt, true)}</td>
                        <td className="text-xs">{o.sellerName ?? '—'}</td>
                        {team === 'cskh' && <td><StatusChip tone={o.orderOrigin === 'mkt' ? 'blue' : 'green'}>{o.marketerName || 'Tự ups'}</StatusChip></td>}
                        <td className="num text-xs font-medium text-ink-2">{o.firstConfirmedAt ? dt(o.firstConfirmedAt, true) : '—'}</td>
                        <td><StatusChip tone={statusTone(o.statusCode)}>{o.statusName}</StatusChip></td>
                        <td className="n">{money(o.net)}</td>
                        <td className="text-xs">{full ? <span className="inline-flex items-center gap-1 text-good"><CheckCircle2 size={13} />Đầy đủ</span> : <span className="inline-flex items-center gap-1 text-warn"><FileWarning size={13} />{!o.hasRaw ? 'Thiếu JSON gốc' : o.historyLimited ? 'Thiếu lịch sử' : !o.sellerAssignedAt ? 'Chưa giao người bán' : 'Thiếu mốc XN'}</span>}</td>
                      </tr>
                    );
                  }}</GroupedRows>}
                </tbody>
              </table>
            </TableWrap>
          )}
        </ChartCard>
  );
  // Khung chi tiết đơn: JSX viết thẳng (không qua hàm gọi lúc vẽ), vì nút Thử lại gọi open (đọc ref).
  const detailNode = panelOpen ? (
          <div id="order-detail" className="scroll-mt-16">
            <ChartCard icon={Database} title="Chi tiết đơn hàng" subtitle={detail ? `${detail.posName} · đồng bộ lúc ${dt(detail.fetchedAt, true)}` : 'Đang tải…'} loading={!detail && !detailError}
              action={<div className="flex items-center gap-1.5">{detail?.pancakeUrl && <a href={detail.pancakeUrl} target="_blank" rel="noreferrer" className="btn primary sm">Mở trên Pancake <ExternalLink size={12} /></a>}<button type="button" className="btn sm icon text-ink-3" onClick={close} title="Đóng" aria-label="Đóng chi tiết"><X size={14} /></button></div>}>
              {detailError && <ErrorBox error={detailError} onRetry={() => { if (detailId) void open(detailId); }} />}
              {detail && (
                <div className="space-y-5 text-[13px]">
                  <div className="rounded-xl bg-surface-2 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2"><StatusChip tone={statusTone(detail.statusCode)}>{detail.statusName}</StatusChip><span className="num text-lg text-ink">#{detail.orderId}</span><CopyButton text={detail.orderId} label="Sao chép mã đơn" /></div>
                      <div className="text-xs text-ink-3"><PosBadge posId={detail.posId} size={16} className="align-middle" /> {detail.posName} · Tổng tiền <strong className="num text-[13px] text-ink">{money(detail.net)}</strong></div>
                    </div>
                  </div>
                  <div>
                    <SectionHead>Thông tin đơn hàng</SectionHead>
                    <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] [&>dd]:min-w-0 [&>dd]:break-words [&>dt]:text-ink-3">
                      <dt>Khách hàng</dt><dd>{detail.customer || '—'} · <span className="num">{detail.phone ?? '—'}</span></dd>
                      <dt>Địa chỉ giao</dt><dd>{detail.address ?? '—'}{detail.province ? ` (${detail.province})` : ''}</dd>
                      <dt>Thời gian tạo</dt><dd className="num">{dt(detail.createdAt, true)}</dd>
                      <dt>Nhân viên bán</dt><dd>{detail.sellerName ?? '—'}{detail.sellerAssignedAt ? <span className="text-xs text-ink-3"> · giao lúc <span className="num">{dt(detail.sellerAssignedAt, true)}</span></span> : ''}</dd>
                      <dt>Người chốt</dt><dd>{detail.closerName ?? '—'}{detail.firstConfirmedAt ? <span className="text-xs text-ink-3"> · xác nhận <span className="num">{dt(detail.firstConfirmedAt, true)}</span></span> : ''}</dd>
                      <dt>CSKH / Marketer</dt><dd>{detail.careName ?? '—'} / {detail.marketerName ?? '—'}</dd>
                      <dt>Nguồn đơn</dt><dd>{detail.source ?? '—'}{detail.isLive ? ' · Livestream' : ''}{detail.adsSource ? ` · ${detail.adsSource}` : ''}</dd>
                      <dt>Vận chuyển</dt><dd>{detail.partner?.partner_name ?? '—'}{detail.partner?.extend_code ? <> · <span className="num">{detail.partner.extend_code}</span></> : ''}{detail.trackingLink ? <> · <a className="link" href={detail.trackingLink} target="_blank" rel="noreferrer">theo dõi</a></> : null}{detail.deliveredAt ? <span className="text-xs text-ink-3"> · giao TC <span className="num">{dt(detail.deliveredAt, true)}</span></span> : ''}</dd>
                      {detail.returnedReason && <><dt>Lý do hoàn</dt><dd>{detail.returnedReason}</dd></>}
                      <dt>Tiền</dt><dd className="num font-medium text-ink-2">Doanh thu <span className="text-ink">{money(detail.net)}</span> · giảm giá/quà {money(Number(detail.gross ?? 0) - Number(detail.net ?? 0))} · ship {money(detail.shippingFee)} · COD {money(detail.cod)}{detail.prepaid ? ` · trả trước ${money(detail.prepaid)}` : ''}</dd>
                      <dt>Ghi chú / thẻ</dt><dd className="whitespace-pre-wrap">{detail.note || '—'} {detail.tags.map((t) => <StatusChip key={t.name} tone="gray" className="mr-1">#{t.name}</StatusChip>)}</dd>
                    </dl>
                  </div>
                  <div>
                    <SectionHead>{`Sản phẩm (${detail.items.length})`}</SectionHead>
                    {detail.items.length ? (
                      <ul className="divide-y divide-line rounded-lg border border-line text-xs">
                        {detail.items.map((i, k) => <li key={k} className="flex justify-between gap-2 px-2.5 py-1.5 transition-colors duration-[var(--dur)] hover:bg-surface-2"><span className="min-w-0 break-words">{i.name}{i.bonus ? <StatusChip tone="lime" className="ml-1">tặng</StatusChip> : ''} <span className="num text-ink-3">× {i.quantity}</span>{i.returned ? <span className="num text-bad"> · hoàn {i.returned}</span> : ''}</span><span className="num whitespace-nowrap">{money(i.total)}</span></li>)}
                      </ul>
                    ) : <p className="text-xs text-ink-3">Chưa có dòng sản phẩm.</p>}
                  </div>
                  <div>
                    {(() => { const c = detail.checks; const n = Object.values(c).filter(Boolean).length; const p = Math.round(n / CHECKS.length * 100); return (
                      <>
                        <SectionHead aside={<strong className={`num text-[13px] ${p === 100 ? 'text-good' : p >= 60 ? 'text-warn' : 'text-bad'}`}>{p}%</strong>}>Độ đầy đủ lịch sử</SectionHead>
                        <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label="Độ đầy đủ"><span className={`block h-full rounded-full transition-[width] duration-700 ease-[var(--ease)] ${p === 100 ? 'bg-good' : p >= 60 ? 'bg-warn' : 'bg-bad'}`} style={{ width: `${p}%` }} /></span>
                        <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
                          {CHECKS.map(([k, l]) => <li key={k} className={`flex items-center gap-1 ${c[k] ? 'text-good' : 'text-warn'}`}>{c[k] ? <CheckCircle2 size={13} /> : <FileWarning size={13} />}{l}</li>)}
                        </ul>
                      </>
                    ); })()}
                  </div>
                  <div>
                    <SectionHead>Lịch sử trạng thái</SectionHead>
                    {detail.history.length ? (
                      <ol className="relative ml-2 space-y-2 border-l border-line pl-4 text-xs">
                        {detail.history.map((h, k) => (
                          <li key={k} className="relative flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="absolute -left-[21px] top-1 inline-block size-2.5 rounded-full border-2 border-surface" style={{ background: STATUS_VARS[groupOf(h.to)] }} aria-hidden="true" />
                            <span className="num w-24 shrink-0 text-ink-3">{dt(h.at, true)}</span>
                            <span className="min-w-0">{h.fromName ? <span className="text-ink-3">{h.fromName} → </span> : ''}<strong>{h.toName}</strong></span>
                            {h.by && <span className="ml-auto text-ink-3">{h.by}</span>}
                          </li>
                        ))}
                      </ol>
                    ) : <p className="text-xs text-ink-3">Pancake không trả lịch sử cho đơn này.</p>}
                    <p className="mt-1.5 text-[11px] text-ink-3">Cập nhật gần nhất trên Pancake: <span className="num">{dt(detail.updatedAt, true)}</span></p>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="btn sm" aria-expanded={showRaw} aria-controls="order-raw-json" onClick={() => setShowRaw(!showRaw)}>{showRaw ? 'Ẩn dữ liệu gốc' : 'Xem dữ liệu gốc (JSON Pancake)'}</button>
                      {showRaw && rawText && <CopyButton text={rawText} label="Sao chép JSON" />}
                    </div>
                    {showRaw && (
                      <pre id="order-raw-json" tabIndex={0} className="mt-2 max-h-80 overflow-auto overscroll-contain rounded-lg border border-sb-line bg-sb p-3 text-[11px] leading-relaxed text-lime [font-variant-numeric:tabular-nums] whitespace-pre">
                        {rawText || 'Đơn này được đồng bộ trước khi lưu JSON gốc; sẽ có sau lượt lấy lịch sử tiếp theo.'}
                      </pre>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-3">Lần đồng bộ đơn: <span className="num">{timeOnly(detail.fetchedAt)} {dt(detail.fetchedAt)}</span></p>
                </div>
              )}
            </ChartCard>
          </div>
  ) : null;

  // ===== Bố cục kiểu mới (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì nhánh này không chạy. =====
  // Trên xuống: đầu trang (PageHeadMoi: chọn kỳ; Tải lại, Đồng bộ ngay) → một hàng 5 ô số (giữ ô cũ: bấm lọc danh sách, rê chuột xem cách tính;
  // lưới 5 cột từ lg, ô lẻ cuối giãn hai cột trên màn hẹp) → ô tìm / lọc → bảng chính Danh sách đơn nguồn (bấm đơn mở chi tiết GIỮA màn
  // thay cột bên phải). Trang không có tỷ lệ chốt / hoàn / hủy nên không có dải "Cần xem".
  if (uiMoi) {
    const posLabel = posIds.length <= 3 ? posIds.map(posName).join(', ') : `${vi.format(posIds.length)} POS`;
    const scope = `${start ? dt(`${start}T00:00:00+07:00`) : '…'} – ${end ? dt(`${end}T00:00:00+07:00`) : '…'} · ${posLabel} · đối soát dữ liệu đơn đã đồng bộ, đơn nguồn thật, chưa tính KPI · cập nhật ${dt(lastSync, true)}`;
    return (
      <div className="min-w-0 space-y-4">
        <PageHeadMoi title="Đơn nguồn Pancake POS" scope={scope} tools={periodEl} right={headEl} />
        <div className="min-w-0 lg:[&>div]:grid-cols-5 max-lg:[&>div>:last-child]:col-span-2 [&_.note]:line-clamp-2 [&>div>*>span.mt-1]:!min-h-0">{kpiRow()}</div>
        {day && dayNote(day)}
        {searchEl()}
        {hintEl()}
        {errorEl}
        {listEl}
        {/* Đóng khung chỉ bỏ chọn đơn (không gọi close() vì close đọc ref lúc vẽ); yêu cầu chi tiết đang tải tự xong. */}
        <Sheet open={panelOpen} onOpenChange={(o) => { if (!o) { setDetail(null); setDetailId(null); setDetailError(null); } }}>
          <SheetContent className="gap-0 overflow-y-auto p-3 sm:max-w-3xl" showCloseButton={false}>
            <SheetTitle className="sr-only">Chi tiết đơn hàng</SheetTitle>
            {detailNode}
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={`${start ? dt(`${start}T00:00:00+07:00`) : '…'} – ${end ? dt(`${end}T00:00:00+07:00`) : '…'}`} title="Đơn nguồn Pancake POS" badge={<StatusChip tone="green">Đơn nguồn thật · chưa tính KPI</StatusChip>}
        subtitle="Đối soát dữ liệu đơn đã đồng bộ"
        actions={headEl} />
      {kpiRow()}
      {periodEl}
      {day && dayNote(day)}
      {searchEl()}
      {hintEl()}
      {errorEl}
      <div className={`grid gap-4 ${panelOpen ? 'xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : ''}`}>
        {listEl}
        {detailNode}
      </div>
    </div>
  );
}
