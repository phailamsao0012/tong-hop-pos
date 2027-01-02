'use client';

// Khách theo nhân viên: danh sách khách được phân công kèm ghi chú trao đổi (như mục Khách hàng của Pancake),
// lọc theo nhân viên, "N ngày chưa note", tìm tên/SĐT (chờ 300 ms hoặc Enter); bấm một khách để xem toàn bộ lịch sử ghi chú; xuất Excel.
// Giao diện v2: bảng .tbl có sắp xếp ở tiêu đề (đồng bộ với ô "Sắp xếp"), dòng bấm được bằng bàn phím, xương khi tải,
// panel ghi chú có trạng thái lỗi + thử lại, huỷ request cũ khi đổi khách / đổi bộ lọc.
import { StaffName } from './staff-name';
import { locPos, usePosIds, useStaffInPos } from './pos-store';
import { ICON } from './icons';
import { TOI_GIAN } from './tg/co';
import { ONho, TheTab, tenGon } from './tg/manh';
import { Nut } from './tg/nut-loc';
import { CskhFocusBar, useCskhFocus } from './cskh-focus';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, ExternalLink, FileDown, ListFilter, MapPin, MessageSquareText, RefreshCw, Search, Sprout, Users, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { POS } from '@/lib/shared/report-model';
import { PosChips } from './overview-view';
import { CARE_BASKETS, parseCareBasket, type CareBasket } from '@/lib/reports/care-basket';
import { LOAI_NOTE, tenLoaiNote, type LoaiNote } from '@/lib/reports/can-note';
import { diaChiChiTiet, MIEN_TEN, TINH } from '@/lib/khach/tinh';
import { useApi } from './use-api';
import { LadderMembers, LadderTable, emptyLadderLine, ladderExtras, type LadderLine, type LadderPick } from './ladder-table';
import { StaleChip } from './stale-chip';
import { GoiKhach, useLaNhanVien } from './quyen-xem';
import { guiKhach, type CustomerRef } from './customer-ref';
import { NutVoucherKhach } from './voucher-dien-tu';
import {
  ChuThich, Th,
  Avatar, BackfillNotice, ChartCard, Definitions, EmptyState, ErrorBox, HoverReveal, KpiCard, PageHeader, SkeletonKpis, SkeletonTable, SortTh, StatusChip, TableWrap, Toolbar,
  dmy, dt, money, pct, posVar, scrollToEl, short, shortMoney, timeOnly, TipContent, toast, Tooltip, useSort, vi, type SortState,
} from './ui-kit';
import { saveXlsx } from '@/app/save-xlsx';

type Note = { id: string; author: string; message: string; createdAt: string };
type Row = { tinh: string | null; xa: string | null; diaChi: string | null; id: string; posId: string; posName: string; shopId: string | null; customerId: string; name: string; phone: string | null; assignedId: string | null; assignedName: string | null; level: string | null; orderCount: number; succeedOrders: number; purchased: number; lastOrderAt: string | null; insertedAt: string | null; tags: string[]; noteCount: number; lastNoteAt: string | null; daysSinceNote: number | null; notes: Note[] };
type Staff = { id: string; name: string; department: string | null; assigned: number; neverNoted: number; over7: number; over20: number; notedToday: number; can: number; ownOrders: number; ownNet: number; theoPos?: (Pick<Staff, 'assigned' | 'neverNoted' | 'over7' | 'over20' | 'notedToday' | 'can' | 'ownOrders' | 'ownNet'> & { posId: string })[] };
type Report = { nguoiChon: { id: string; name: string } | null; coDiaChi: boolean; xa: { ten: string; n: number }[]; page: number; size: number; total: number; backfill?: { posId: string; completed: boolean; page: number; done: number; total: number | null; percent: number | null }[]; summary: { total: number; neverNoted: number; over20: number; can: number; buyers: number; purchased: number; closedOrders: number | null; closedNet: number | null; ownOrders?: number; ownNet?: number }; staff: Staff[]; rows: Row[]; definitions: Record<string, string> };
type Employee = { id: string; name: string; department: string | null; posIds?: string[] };
type FullNote = Note & { orderId: string | null; source: string };
const PAGE_SIZE = 50;
// Lọc theo địa chỉ (anh Vũ 30/12/2026). Chọn miền thu hẹp tỉnh, chọn tỉnh thu hẹp xã.
const MIEN_LOC: Record<string, string> = { '': 'Mọi miền', ...MIEN_TEN, chua_ro: 'Chưa rõ tỉnh', chua_co: 'Chưa có địa chỉ' };
const DAY_OPTIONS = ['0', '-1', '3', '7', '14', '20', '30', '60', '90'];
// -1 = chưa note lần nào.
const dayLabel = (d: string) => d === '0' ? 'Tất cả' : d === '-1' ? 'Chưa note lần nào' : `${d} ngày`;
const noteFilterText = (d: number) => d === -1 ? ' · chưa note lần nào' : d ? ` · từ ${d} ngày chưa note` : '';
const SORT_LABELS: Record<string, string> = { note_old: 'Lâu chưa note nhất', note_new: 'Mới note nhất', purchased: 'Đã chi nhiều nhất', last_order: 'Mua gần nhất', name: 'Tên A→Z' };
// Cột sắp xếp trên bảng ↔ tham số sort của API (cùng một trạng thái với ô "Sắp xếp").
const SORT_COLS: Record<string, { key: string; desc: boolean }> = { note_old: { key: 'note', desc: true }, note_new: { key: 'note', desc: false }, purchased: { key: 'purchased', desc: true }, last_order: { key: 'last_order', desc: true }, name: { key: 'name', desc: false } };
const noteDay = (iso: string) => { const d = new Date(`${iso}Z`); const v = new Date(d.getTime() + 7 * 3600000).toISOString(); return `${v.slice(8, 10)}/${v.slice(5, 7)}`; };
// Nhân viên thường tự ghi ngày ở đầu ghi chú ("18/9: …"); khi đó không lặp lại ngày.
const startsWithDate = (m: string) => /^\s*\d{1,2}\s*[/.-]\s*\d{1,2}/.test(m);
/** Tooltip KPI dạng "nhãn · giá trị" cho số liệu chụp tại thời điểm đồng bộ (không theo kỳ nên không dùng nhãn "Kỳ này"). */
const tip = (title: string, rows: [string, string][], how?: string) => (
  <><b>{title}</b>{rows.map(([l, v]) => <span key={l} className="r"><span>{l}</span><span className="num">{v}</span></span>)}{how ? <span className="how block">Cách tính: {how}</span> : null}</>
);
/** Dòng bảng bấm được: Tab tới được, Enter / Space mở; phím bấm trên nút con bên trong không kích hoạt dòng. */
const rowKeys = (fn: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  if (e.target !== e.currentTarget) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
};

/** Giao diện tối giản: danh sách đã nằm trong thẻ có tab nên không vẽ thêm khung và tiêu đề. */
const Khung = (p: ComponentProps<typeof ChartCard>) => TOI_GIAN ? <div className={p.bodyClassName}>{p.children}</div> : <ChartCard {...p} />;

/** Tên POS đang xem, ghi cạnh tên trang (sếp 30/12/2026). */
const posDangXem = (ids: string[]) => ids.length >= POS.length ? 'Tất cả POS' : ids.length > 2 ? `${ids.length} POS` : POS.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ');

export function CareView() {
  const laNhanVien = useLaNhanVien();
  const team = 'cskh'; // trang này chỉ hiện nhân viên CSKH (bỏ qua nút Tất cả/Sale/CSKH ở thanh trên)
  const [posIds, setPosIds] = usePosIds();
  const [assignedLocal, setAssigned] = useState('all');
  const focus = useCskhFocus();
  const assigned = focus?.id ?? assignedLocal;
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [minDays, setMinDays] = useState(0);
  // Cần note (01/01/2027): bấm ô thì lọc danh sách và mở hàng chọn theo hàng đã mua; mặc định kháng sinh.
  const [canNote, setCanNote] = useState(false);
  const [loaiNote, setLoaiNote] = useState<LoaiNote>('ks');
  const [basket, setBasket] = useState<CareBasket>('all');
  const [mien, setMien] = useState('');
  const [tinh, setTinh] = useState('');
  const [xa, setXa] = useState('');
  const [dcGo, setDcGo] = useState('');
  const [dcTim, setDcTim] = useState('');
  const [sort, setSort] = useState('note_old');
  const [page, setPage] = useState(1);
  const [viewAll, setViewAll] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  const [notes, setNotes] = useState<FullNote[] | null>(null);
  const [notesState, setNotesState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [notesError, setNotesError] = useState<string | null>(null);
  const noteCtrl = useRef<AbortController | null>(null);

  useEffect(() => { void fetch(`/api/employees?team=${team}`).then((r) => r.ok ? r.json() as Promise<Employee[]> : []).then(setEmployees).catch(() => undefined); }, [team]);
  // Ô tìm: chờ 300 ms sau phím cuối rồi mới tìm (Enter tìm ngay).
  useEffect(() => { const t = window.setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const t = window.setTimeout(() => setDcTim(dcGo.trim()), 300); return () => clearTimeout(t); }, [dcGo]);
  useEffect(() => { setPage(1); }, [posIds, assigned, query, minDays, sort, team, basket, mien, tinh, xa, dcTim, canNote, loaiNote]);
  const params = useCallback((size: number, pg: number) => new URLSearchParams({ posIds: posIds.join(','), assigned, q: query, minDays: String(minDays), sort, size: String(size), page: String(pg), team, ...(loaiNote !== 'ks' ? { loaiNote } : {}), ...(canNote ? { canNote: '1' } : {}), ...(basket !== 'all' ? { basket } : {}), ...(mien ? { mien } : {}), ...(tinh ? { tinh } : {}), ...(xa ? { xa } : {}), ...(dcTim && mien !== 'chua_co' ? { diaChi: dcTim } : {}) }), [posIds, assigned, query, minDays, sort, team, basket, mien, tinh, xa, dcTim, canNote, loaiNote]);
  const chuCanNote = canNote ? ` · cần note${loaiNote === 'all' ? '' : ` (${tenLoaiNote(loaiNote).toLowerCase()})`}` : '';
  const batCanNote = (bat: boolean) => { setCanNote(bat); if (bat) setSort('note_old'); };
  const locDiaChi = [tinh ? '' : mien && MIEN_LOC[mien], xa, tinh, mien !== 'chua_co' && dcTim ? `"${dcTim}"` : ''].filter(Boolean).join(', ');
  const boDiaChi = () => { setMien(''); setTinh(''); setXa(''); setDcGo(''); setDcTim(''); };
  const tinhChon = TINH.filter((t) => !mien || t.mien === mien);
  // Số "lần cuối" hiện ngay từ trình duyệt (useApi), máy chủ trả số mới thì thay; đổi bộ lọc / gõ tìm / đổi trang thì tải lại theo URL mới (request cũ bị huỷ).
  const url = useMemo(() => `/api/reports/care?${params(viewAll ? 5000 : PAGE_SIZE, viewAll ? 1 : page)}`, [params, page, viewAll]);
  const { data: report, at, stale, loading, error, reload: refetch } = useApi<Report>(url);
  // "Tải lại" báo toast khi tải xong không lỗi (như trước).
  const manualRef = useRef(false);
  const reload = () => { manualRef.current = true; refetch(); };
  useEffect(() => { if (!loading && manualRef.current) { manualRef.current = false; if (!error) toast('Đã cập nhật danh sách khách'); } }, [loading, error]);

  // Mở panel ghi chú: xoá nội dung cũ ngay, huỷ request của khách trước, lỗi thì hiện hộp "Thử lại".
  const open = async (row: Row, scroll = true) => {
    noteCtrl.current?.abort();
    const ac = new AbortController(); noteCtrl.current = ac;
    setSelected(row); setNotes(null); setNotesError(null); setNotesState('loading');
    if (scroll && window.innerWidth < 1280) setTimeout(() => scrollToEl(document.getElementById('care-detail')), 50);
    try {
      const r = await fetch(`/api/reports/care/notes?${new URLSearchParams({ posId: row.posId, customerId: row.customerId })}`, { cache: 'no-store', signal: ac.signal });
      const body = await r.json().catch(() => ({})) as { notes?: FullNote[]; error?: string };
      if (ac.signal.aborted) return;
      if (!r.ok) throw new Error(body.error ?? `Máy chủ trả lỗi ${r.status}.`);
      setNotes(body.notes ?? []); setNotesState('idle');
    } catch (e) {
      if (ac.signal.aborted) return;
      setNotesError(e instanceof Error ? e.message : 'Không tải được ghi chú.'); setNotesState('error');
    }
  };
  const close = () => { noteCtrl.current?.abort(); setSelected(null); setNotes(null); setNotesState('idle'); setNotesError(null); };
  useEffect(() => () => noteCtrl.current?.abort(), []);

  const exportExcel = async () => {
    setExporting(true); setExportError(null);
    try {
      const r = await fetch(`/api/reports/care?${params(20000, 1)}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('Không tải được dữ liệu để xuất.');
      const body = await r.json() as Report;
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      const staffName = assigned === 'all' ? 'Tất cả nhân viên' : assigned === '__none' ? 'Chưa phân công' : employees.find((e) => e.id === assigned)?.name ?? assigned;
      const noteCell = (n?: Note) => n ? `${dt(n.createdAt, true)} · ${n.author}: ${n.message}` : '';
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        [`Khách theo nhân viên · ${staffName}${noteFilterText(minDays)}${chuCanNote}${basket !== 'all' ? ` · ${CARE_BASKETS[basket]}` : ''}${locDiaChi ? ` · ${locDiaChi}` : ''} · xuất ${dt(new Date().toISOString().slice(0, 19), true)}`],
        [`${vi.format(body.total)} khách${body.total > 20000 ? ' (chỉ xuất 20.000 dòng đầu theo thứ tự đang chọn)' : ''}`], [],
        ['Tên khách hàng', 'SĐT', 'Tỉnh', 'Xã', 'Địa chỉ', 'POS', 'Phân công cho', 'Lần note cuối', 'Số ngày chưa note', 'Số ghi chú', 'Ghi chú mới nhất', 'Ghi chú trước đó', 'Ghi chú trước nữa', 'Thẻ khách hàng', 'Đã nhận (đơn)', 'Số tiền đã chi', 'Lần mua cuối', 'Tổng đơn', 'Tạo hồ sơ'],
        ...body.rows.map((r) => [r.name, r.phone ?? '', r.tinh ?? '', r.xa ?? '', r.diaChi ?? '', r.posName, r.assignedName ?? '', r.lastNoteAt ? dt(r.lastNoteAt, true) : 'Chưa note', r.daysSinceNote ?? 'Chưa note', r.noteCount, noteCell(r.notes[0]), noteCell(r.notes[1]), noteCell(r.notes[2]), r.tags.join(', '), r.succeedOrders, r.purchased, r.lastOrderAt ? dt(r.lastOrderAt, true) : '', r.orderCount, r.insertedAt ? dt(r.insertedAt) : '']),
      ]), 'Khách hàng');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...(locDiaChi ? [[`Địa chỉ: ${locDiaChi}`]] : []), ['Nhân viên', 'Bộ phận', 'Data đang cầm', 'Note hôm nay', 'Chưa note lần nào', 'Quá 7 ngày', 'Quá 20 ngày', `Cần note (${tenLoaiNote(loaiNote).toLowerCase()})`, 'Đơn tự chốt', 'Doanh thu tự chốt'], ...body.staff.map((s) => [s.name, s.department ?? '', s.assigned, s.notedToday, s.neverNoted, s.over7, s.over20, s.can, s.ownOrders, s.ownNet])]), 'Theo nhân viên');
      saveXlsx(XLSX, wb, `khach-theo-nv_${staffName.replace(/\s+/g, '-')}${minDays === -1 ? '_chua-note' : minDays ? `_${minDays}ngay` : ''}.xlsx`, { ten: 'Khách theo nhân viên', loc: locPos(posIds) });
    } catch (e) { setExportError(e instanceof Error ? e.message : 'Không xuất được Excel.'); }
    finally { setExporting(false); }
  };

  const pages = report ? Math.max(1, Math.ceil(report.total / PAGE_SIZE)) : 1;
  const staffSort = useSort<'assigned' | 'notedToday' | 'need' | 'ownNet' | 'name'>('need');
  const staffRows = useMemo(() => staffSort.apply((report?.staff ?? []).filter((s) => !focus || s.id === focus.id), (s, k) => k === 'name' ? s.name : k === 'need' ? s.can : s[k]), [report, staffSort.key, staffSort.desc]); // eslint-disable-line react-hooks/exhaustive-deps
  const listSort: SortState = {
    key: SORT_COLS[sort]?.key ?? '', desc: SORT_COLS[sort]?.desc,
    toggle: (k: string) => setSort(k === 'note' ? (sort === 'note_old' ? 'note_new' : 'note_old') : k),
    mark: () => '',
  };
  const oneStaff = assigned !== 'all' && assigned !== '__none';
  const assignedLabel = assigned === 'all' ? 'Tất cả nhân viên' : assigned === '__none' ? 'Chưa phân công' : employees.find((e) => e.id === assigned)?.name ?? (report?.nguoiChon?.id === assigned ? report.nguoiChon.name : 'Nhân viên');
  const posEmployees = useStaffInPos(employees);
  const staffOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of posEmployees) map.set(e.id, e.name);
    for (const s of report?.staff ?? []) if (!map.has(s.id)) map.set(s.id, s.name);
    // Bảng nhân viên co theo bộ lọc địa chỉ: người đang chọn vẫn phải còn tên trong ô chọn.
    if (report?.nguoiChon && !map.has(report.nguoiChon.id)) map.set(report.nguoiChon.id, report.nguoiChon.name);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'));
  }, [posEmployees, report]);
  const [moTab, setMoTab] = useState({ id: 'khach', lan: 0 }); // chọn một người ở bảng nhân viên thì quay về danh sách khách
  const searching = loading && q.trim() !== '' && q.trim() === query;

  const [moPos, setMoPos] = useState<string | null>(null); // nhân viên đang mở số từng POS
  const veKhach = () => setMoTab((m) => ({ id: 'khach', lan: m.lan + 1 }));
  const oNguoi = (
        <Select value={assigned} items={{ all: 'Tất cả nhân viên', ...Object.fromEntries(staffOptions), __none: 'Chưa phân công' }} onValueChange={(v) => setAssigned(String(v))}>
          <SelectTrigger className="min-w-44" aria-label="Nhân viên phân công"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Tất cả nhân viên</SelectItem>{staffOptions.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}<SelectItem value="__none">Chưa phân công</SelectItem></SelectContent>
        </Select>
  );
  const oSoNgay = (
        <Input type="number" min={0} className="w-24" placeholder="Số ngày" aria-label="Số ngày khác" value={minDays > 0 ? minDays : ''} onChange={(e) => setMinDays(Math.max(0, Number(e.target.value) || 0))} />
  );
  const oMua = (
        <Select value={basket} items={CARE_BASKETS} onValueChange={(v) => setBasket(parseCareBasket(String(v)))}>
          <SelectTrigger className="min-w-44" aria-label="Lọc theo hàng khách đã mua"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(CARE_BASKETS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
        </Select>
  );
  const oXep = (
        <Select value={sort} items={SORT_LABELS} onValueChange={(v) => setSort(String(v))}>
          <SelectTrigger className="min-w-40" aria-label="Sắp xếp"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(SORT_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
        </Select>
  );
  const oTim = (
        <form className="relative min-w-52 flex-1" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <Input className="pl-8 pr-20" placeholder="Tìm tên hoặc SĐT" aria-label="Tìm tên hoặc SĐT" value={q} onChange={(e) => setQ(e.target.value)} />
          {searching && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-ink-3">Đang tìm…</span>}
        </form>
  );
  const oMien = (
        <Select value={mien} items={MIEN_LOC} onValueChange={(v) => { const m = String(v); setMien(m); if (m && TINH.find((t) => t.ten === tinh)?.mien !== m) { setTinh(''); setXa(''); } }}>
            <SelectTrigger className="min-w-36" aria-label="Miền"><SelectValue /></SelectTrigger>
            <SelectContent>{['', 'bac', 'trung', 'nam', 'chua_ro', 'chua_co'].map((k) => <SelectItem key={k} value={k}>{MIEN_LOC[k]}</SelectItem>)}</SelectContent>
          </Select>
  );
  const oTinh = (
        <Select value={tinh} items={{ '': 'Mọi tỉnh', ...Object.fromEntries(TINH.map((t) => [t.ten, t.ten])) }} onValueChange={(v) => { setTinh(String(v)); setXa(''); }} disabled={!tinhChon.length}>
            <SelectTrigger className="min-w-40" aria-label="Tỉnh"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="">Mọi tỉnh</SelectItem>{tinhChon.map((t) => <SelectItem key={t.ten} value={t.ten}>{t.ten}</SelectItem>)}</SelectContent>
          </Select>
  );
  const oXa = (
        <Select value={xa} items={{ '': tinh ? 'Mọi xã' : 'Chọn tỉnh trước', ...(xa ? { [xa]: xa } : {}) }} onValueChange={(v) => setXa(String(v))} disabled={!tinh}>
            <SelectTrigger className="min-w-44" aria-label="Xã"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="">Mọi xã</SelectItem>{(report?.xa ?? []).map((x) => <SelectItem key={x.ten} value={x.ten}>{x.ten} <span className="num text-ink-3">{vi.format(x.n)}</span></SelectItem>)}</SelectContent>
          </Select>
  );
  const oDc = (
        <div className="relative min-w-52 flex-1">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <Input className="pl-8" placeholder="Tìm trong địa chỉ" aria-label="Tìm trong địa chỉ" value={dcGo} disabled={mien === 'chua_co'} onChange={(e) => setDcGo(e.target.value)} />
          </div>
  );
  const hangLoai = (
        <fieldset className="tg-loai-note" aria-label="Cần note theo hàng đã mua">
          {LOAI_NOTE.map(([k, ten]) => <button key={k} type="button" aria-pressed={loaiNote === k} onClick={() => setLoaiNote(k)}>{ten}</button>)}
        </fieldset>
  );
  const bangNv = (
              <TableWrap maxHeight={TOI_GIAN ? 'max(22rem, calc(100dvh - 446px))' : '18rem'} minWidth={720}>
                <table className="tbl">
                  <thead><tr><SortTh k="name" label="Nhân viên" sort={staffSort} align="left" /><SortTh k="assigned" label="Data cầm" sort={staffSort} /><Th className="text-left">{TOI_GIAN ? <span className="tg-note-nhan">{NOTE_TG.map((m) => <span key={m.chu}><i style={{ background: m.mau }} />{m.chu}</span>)}</span> : 'Tình trạng note'}</Th><SortTh k="need" label="Cần note" sort={staffSort} /><Th className="n">Chưa note lần nào</Th><SortTh k="notedToday" label="Note hôm nay" sort={staffSort} /><SortTh k="ownNet" label={TOI_GIAN ? 'Doanh thu tự chốt' : 'DT tự chốt'} sort={staffSort} /></tr></thead>
                  <tbody>
                    {staffRows.map((s) => {
                      const on = assigned === s.id; const pick = () => { setAssigned(on ? 'all' : s.id); if (!on) veKhach(); };
                      const nhieuPos = TOI_GIAN && posIds.length > 1 && !!s.theoPos?.length, mo = nhieuPos && moPos === s.id;
                      return (
                        <Fragment key={s.id}>
                        <tr tabIndex={0} aria-selected={on} onClick={pick} onKeyDown={rowKeys(pick)} className={`cursor-pointer focus-visible:-outline-offset-2 ${on ? '[&>td]:bg-tint-2' : ''}`}>
                          <td className="font-medium text-ink"><span className="inline-flex items-center gap-2">{nhieuPos && <button type="button" className="tg-mo-pos" aria-expanded={mo} aria-label={`Số từng POS của ${s.name}`} onClick={(e) => { e.stopPropagation(); setMoPos(mo ? null : s.id); }}><ChevronRight size={14} aria-hidden="true" /></button>}<StaffName id={s.id} name={TOI_GIAN ? tenGon(s.name) : s.name} /><HoverReveal><span className="btn sm">{on ? 'Bỏ lọc' : 'Lọc'}<ChevronRight size={12} /></span></HoverReveal></span></td>
                          <td className="n">{vi.format(s.assigned)}</td>
                          <td><NoteBar s={s} /></td>
                          <td className="n">{s.can
                            ? <button type="button" className="num text-bad underline" title={`Khách cần note của ${s.name}`}
                                onClick={(e) => { e.stopPropagation(); setAssigned(s.id); setMinDays(0); batCanNote(true); veKhach(); }}>{vi.format(s.can)}</button>
                            : <span className="mut">0</span>}</td>
                          <td className="n">{s.neverNoted
                            ? <button type="button" className="num text-primary underline" title="Xem danh sách khách chưa note lần nào của nhân viên này"
                                onClick={(e) => { e.stopPropagation(); setAssigned(s.id); setMinDays(-1); setCanNote(false); veKhach(); }}>{vi.format(s.neverNoted)}</button>
                            : <span className="mut">0</span>}</td>
                          <td className="n">{vi.format(s.notedToday)}</td>
                          <td className="n" title={`${vi.format(s.ownOrders)} đơn tự chốt`}>{shortMoney(s.ownNet)}</td>
                        </tr>
                        {mo && s.theoPos!.map((x) => (
                          <tr key={x.posId} className="tg-dong-pos">
                            <td>{POS.find((p) => p.id === x.posId)?.name ?? x.posId}</td>
                            <td className="n">{vi.format(x.assigned)}</td>
                            <td><NoteBar s={{ ...s, ...x }} /></td>
                            <td className="n">{vi.format(x.can)}</td>
                            <td className="n">{vi.format(x.neverNoted)}</td>
                            <td className="n">{vi.format(x.notedToday)}</td>
                            <td className="n" title={`${vi.format(x.ownOrders)} đơn tự chốt`}>{shortMoney(x.ownNet)}</td>
                          </tr>
                        ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </TableWrap>
  );
  const dsKhach = report && (
          <div className={`grid gap-4 ${selected ? '2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]' : ''}`}>
            <Khung icon={MessageSquareText} title={`Danh sách khách${report.total === report.summary.total ? '' : ` · ${vi.format(report.total)}`}`} subtitle={`${assignedLabel}${noteFilterText(minDays)}${chuCanNote}${basket !== 'all' ? ` · ${CARE_BASKETS[basket]}` : ''}${locDiaChi ? ` · ${locDiaChi}` : ''}${query ? ` · "${query}"` : ''} · bấm một dòng để xem toàn bộ ghi chú`}
              action={<span className="num text-xs text-ink-3">{viewAll ? 'Toàn bộ' : `Trang ${report.page}/${pages}`}</span>} bodyClassName="transition-opacity duration-[var(--dur)]">
              {report.rows.length ? (
                <TableWrap maxHeight={TOI_GIAN ? 'max(22rem, calc(100dvh - 496px))' : '42rem'} minWidth={600}>
                  {/* 5 cột để vừa màn hình, không phải kéo ngang: Khách (tên · POS · SĐT) · Ghi chú (kèm thẻ) · Phân công · Mua hàng · Chưa note. */}
                  <table className="tbl table-fixed">
                    <colgroup><col className="w-[22%]" /><col />{report.coDiaChi && <col className="w-[18%]" />}{!oneStaff && <col className="w-[13%]" />}<col className="w-[15%]" /><col className="w-[11%]" /></colgroup>
                    <thead><tr><SortTh k="name" label="Khách hàng" sort={listSort} align="left" /><Th>Ghi chú trao đổi</Th>{report.coDiaChi && <Th>Địa chỉ</Th>}{!oneStaff && <Th>Phân công</Th>}<SortTh k="purchased" label="Mua hàng" sort={listSort} /><SortTh k="note" label="Chưa note" sort={listSort} /></tr></thead>
                    <tbody>
                      {report.rows.map((r) => {
                        const on = selected?.id === r.id;
                        const noteTone = r.daysSinceNote === null || r.daysSinceNote >= 20 ? 'text-bad' : r.daysSinceNote >= 7 ? 'text-warn' : 'text-primary';
                        return (
                          <tr key={r.id} tabIndex={0} aria-selected={on} onClick={() => void open(r)} onKeyDown={rowKeys(() => void open(r))} className={`cursor-pointer [&>td]:align-top focus-visible:-outline-offset-2 ${on ? '[&>td]:bg-tint-2' : ''}`}>
                            <td className="whitespace-normal">
                              <div className="flex items-start gap-2">
                                <Avatar name={r.name || r.phone || '?'} size="sm" />
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-ink" title={r.name}>{r.name || <span className="text-ink-3">Không tên</span>}</div>
                                  <div className="flex flex-wrap items-center gap-x-1.5 text-[11px]"><span style={{ color: posVar(r.posId) }}>{r.posName}</span><span className="text-ink-4">·</span><span className="num text-ink-2">{r.phone ?? '—'}</span><GoiKhach khach={r} /></div>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-normal">
                              {r.notes.length ? (
                                <div className="space-y-1">
                                  {r.notes.slice(0, 2).map((n) => (
                                    <div key={n.id} className="flex items-start gap-1.5 text-xs" title={`${n.author} · ${dt(n.createdAt, true)}\n${n.message}`}>
                                      <Avatar name={n.author || '?'} size="sm" />
                                      <span className="line-clamp-2">{!startsWithDate(n.message) && <span className="num text-primary">{noteDay(n.createdAt)}: </span>}{n.message}</span>
                                    </div>
                                  ))}
                                  {r.noteCount > 2 && <div className="pl-8 text-[11px] text-ink-3">… <span className="num">{vi.format(r.noteCount)}</span> ghi chú, bấm để xem hết</div>}
                                </div>
                              ) : <StatusChip tone="red">Chưa note</StatusChip>}
                              {r.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{r.tags.slice(0, 3).map((t) => <span key={t} className="rounded-[4px] border border-line-2 bg-surface-2 px-1.5 py-0.5 text-[11px] uppercase text-ink-2" title={t}>{t.length > 22 ? `${t.slice(0, 22)}…` : t}</span>)}{r.tags.length > 3 && <span className="num text-[11px] text-ink-3">+{r.tags.length - 3}</span>}</div>}
                            </td>
                            {report.coDiaChi && <td className="whitespace-normal text-xs" title={r.diaChi ?? undefined}>
                              {r.tinh || r.xa || r.diaChi ? <><div className="text-ink">{[r.xa, r.tinh].filter(Boolean).join(', ') || 'Chưa rõ tỉnh'}</div><div className="line-clamp-2 text-ink-3">{diaChiChiTiet(r.diaChi, r.xa, r.tinh)}</div></> : <span className="text-ink-4">—</span>}
                            </td>}
                            {!oneStaff && <td className="whitespace-normal text-xs">{r.assignedName ? <span title={r.assignedName}>{TOI_GIAN ? tenGon(r.assignedName) : r.assignedName}</span> : <span className="text-ink-3">Chưa phân công</span>}</td>}
                            <td className="n whitespace-normal">
                              <div>{r.purchased ? money(r.purchased) : <span className="font-normal text-ink-4">—</span>}</div>
                              <div className="text-[11px] font-normal text-ink-3"><span className="num">{vi.format(r.succeedOrders)}</span> đơn{r.lastOrderAt ? <> · <span className="num">{dmy(r.lastOrderAt)}</span></> : null}</div>
                            </td>
                            <td className={`n whitespace-nowrap ${noteTone}`}>{r.daysSinceNote === null ? 'Chưa note' : r.daysSinceNote === 0 ? 'Hôm nay' : <><span className="num">{r.daysSinceNote}</span> ngày</>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableWrap>
              ) : <EmptyState text={query ? `Không có khách nào khớp "${query}".` : 'Không có khách nào khớp bộ lọc.'} />}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                <span>{viewAll
                  ? <>Hiển thị <span className="num">{vi.format(report.rows.length)}</span> / <span className="num">{vi.format(report.total)}</span>{report.total > 5000 ? ' (tối đa 5.000 một lượt, xuất Excel để lấy đủ)' : ''}</>
                  : <>Hiển thị <span className="num">{vi.format((report.page - 1) * PAGE_SIZE + 1)}–{vi.format(Math.min(report.total, report.page * PAGE_SIZE))}</span> / <span className="num">{vi.format(report.total)}</span></>}</span>
                <div className="flex gap-1">
                  {!viewAll && <><Button size="sm" variant="outline" aria-label="Trang trước" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={14} />Trước</Button>
                  <Button size="sm" variant="outline" aria-label="Trang sau" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>Sau<ChevronRight size={14} /></Button></>}
                  <Button size="sm" variant={viewAll ? 'default' : 'outline'} aria-pressed={viewAll} onClick={() => { setViewAll(!viewAll); setPage(1); }}>{viewAll ? 'Theo trang' : 'Xem toàn bộ'}</Button>
                </div>
              </div>
            </Khung>
            {selected && (
              <div id="care-detail" className="scroll-mt-16">
                <ChartCard icon={MessageSquareText} title={selected.name || selected.phone || 'Khách hàng'} subtitle={`${selected.posName} · ${selected.phone ?? 'không có SĐT'} · ${selected.assignedName ? `phân công: ${selected.assignedName}` : 'chưa phân công'}`}
                  action={<span className="flex flex-wrap items-center gap-2"><GoiKhach khach={selected} />{selected.phone && <NutVoucherKhach key={selected.id} ten={selected.name} sdt={selected.phone} gui={guiKhach(selected as CustomerRef)} />}<Button size="sm" variant="ghost" onClick={close}>Đóng</Button></span>}>
                  <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-[10px] bg-surface-2 px-3 py-2"><div className="text-ink-3">Đã nhận · đã chi</div><div className="text-ink"><span className="num text-[13px]">{vi.format(selected.succeedOrders)}</span> đơn · <span className="num text-[13px]">{money(selected.purchased)}</span></div></div>
                    <div className="rounded-[10px] bg-surface-2 px-3 py-2"><div className="text-ink-3">Lần mua cuối</div><div className="num text-[13px] text-ink">{selected.lastOrderAt ? dt(selected.lastOrderAt, true) : '—'}</div></div>
                    <div className="rounded-[10px] bg-surface-2 px-3 py-2"><div className="text-ink-3">Lần note cuối</div><div className="num text-[13px] text-ink">{selected.lastNoteAt ? dt(selected.lastNoteAt, true) : 'Chưa note'}</div></div>
                    <div className="rounded-[10px] bg-surface-2 px-3 py-2"><div className="text-ink-3">Thẻ</div><div className="font-semibold text-ink">{selected.tags.join(', ') || '—'}</div></div>
                    {(selected.diaChi || selected.tinh) && <div className="col-span-2 rounded-[10px] bg-surface-2 px-3 py-2"><div className="text-ink-3">Địa chỉ</div><div className="text-ink">{selected.diaChi ?? [selected.xa, selected.tinh].filter(Boolean).join(', ')}</div></div>}
                  </div>
                  {selected.shopId && <a className="link mb-3 inline-flex items-center gap-1 text-xs" href={`https://pos.pancake.vn/shop/${selected.shopId}/customer?search=${encodeURIComponent(selected.phone ?? selected.name)}`} target="_blank" rel="noreferrer">Mở trên Pancake<ExternalLink size={11} aria-hidden="true" /></a>}
                  {notesState === 'loading' && <div className="space-y-3" aria-busy="true" aria-label="Đang tải ghi chú">{[0, 1, 2].map((i) => <div key={i} className="flex gap-2"><Avatar name="?" size="sm" className="opacity-30" /><div className="min-w-0 flex-1 space-y-1.5"><span className="skel h-3 w-32" /><span className="skel h-3.5 w-full" /><span className="skel h-3.5 w-2/3" /></div></div>)}</div>}
                  {notesState === 'error' && <ErrorBox error={notesError ?? 'Không tải được ghi chú.'} onRetry={() => void open(selected, false)} />}
                  {notes && !notes.length && <EmptyState text="Khách này chưa có ghi chú nào." />}
                  {notes && notes.length > 0 && (
                    <ol className="max-h-[32rem] space-y-3 overflow-auto pr-1">
                      {notes.map((n) => (
                        <li key={n.id} className="flex gap-2">
                          <Avatar name={n.author || '?'} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs"><span className="font-semibold text-ink">{n.author || 'Không rõ'}</span><span className="num whitespace-nowrap text-[11px] text-ink-3">{timeOnly(n.createdAt)} {dt(n.createdAt)}</span></div>
                            <div className="whitespace-pre-wrap text-[13px] text-ink">{n.message}</div>
                            {n.orderId && <div className="text-[11px] text-ink-3">Gắn với đơn <span className="num">#{n.orderId}</span></div>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </ChartCard>
              </div>
            )}
          </div>
  );

  if (TOI_GIAN) {
    const sm = report?.summary, can = sm?.can ?? 0, phan = (n: number) => sm?.total ? `${Math.round(n / sm.total * 100)}% khách` : undefined;
    const soDc = [mien, tinh, xa, mien !== 'chua_co' && dcTim].filter(Boolean).length;
    return (
      <div className="tg-kpi">
        <PageHeader eyebrow={posDangXem(posIds)} title="Khách theo nhân viên" subtitle="Khách được phân công và ghi chú trao đổi, như mục Khách hàng Pancake"
          actions={<><StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} /><Button variant="outline" onClick={() => void exportExcel()} disabled={!report || exporting}><FileDown size={14} />{exporting ? 'Đang xuất…' : 'Xuất'}</Button></>} />
        {focus && <CskhFocusBar />}
        <PosChips posIds={posIds} onChange={setPosIds} />
        <search className="tg-loc-hang">
          {oTim}
          {!laNhanVien && !focus && oNguoi}
          <Nut icon={ListFilter} ten="Chưa note từ" chu={minDays === 0 ? 'Mọi ghi chú' : minDays === -1 ? 'Chưa note lần nào' : `Chưa note ${minDays} ngày`} bat={minDays !== 0}>{(dong) => <>
            {DAY_OPTIONS.map((d) => <button key={d} type="button" className="tg-muc" aria-pressed={String(minDays) === d} onClick={() => { setMinDays(Number(d)); dong(); }}><Check size={14} aria-hidden="true" />{d === '0' ? 'Mọi ghi chú' : d === '-1' ? 'Chưa note lần nào' : `Chưa note ${d} ngày`}</button>)}
            <div className="p-2">{oSoNgay}</div></>}</Nut>
          {oMua}
          {oXep}
          {report?.coDiaChi && <Nut icon={MapPin} ten="Địa chỉ" chu={locDiaChi || 'Địa chỉ'} bat={soDc > 0}>{(dong) => <div className="tg-loc-don">{oMien}{oTinh}{oXa}{oDc}{soDc > 0 && <button type="button" className="tg-muc tron" onClick={() => { boDiaChi(); dong(); }}>Bỏ lọc địa chỉ</button>}</div>}</Nut>}
        </search>
        {error && !report && <ErrorBox error={error} onRetry={reload} />}
        {exportError && <ErrorBox error={exportError} onRetry={() => void exportExcel()} />}
        {!report ? !error && <SkeletonTable rows={10} cols={6} /> : sm && <>
          <BackfillNotice backfill={report.backfill} />
          <div className="tg-o5" aria-busy={loading}>
            <ONho icon={Users} ten="Khách" so={vi.format(sm.total)} phu={assigned === 'all' ? 'theo bộ lọc' : tenGon(assignedLabel)} goi="Số khách được phân công khớp bộ lọc hiện tại." />
            <ONho icon={MessageSquareText} ten="Cần note" so={vi.format(can)} lop={can ? 'text-bad' : ''} nhan={{ chu: canNote ? 'đang lọc' : tenLoaiNote(loaiNote) }} phu={phan(can)} onClick={() => batCanNote(!canNote)}
              goi={canNote ? undefined : tip('Cần note', [], report.definitions.canNote)} />
            <ONho icon={Wallet} ten="Đã từng mua" so={vi.format(sm.buyers)} phu={phan(sm.buyers)} goi="Khách đã có đơn thành công theo hồ sơ khách Pancake, ai bán cũng tính." />
            <ONho icon={ICON.revenue} ten="Doanh thu đơn chốt" so={sm.closedNet === null ? '—' : short(sm.closedNet)} phu={sm.closedNet === null ? 'Lọc hẹp hơn để tính' : `${vi.format(sm.closedOrders ?? 0)} đơn`}
              goi={tip('Doanh thu đơn chốt', [['Doanh số theo hồ sơ', money(sm.purchased)]], 'Đơn chốt (sau giảm giá và quà) của các khách trong bộ lọc, ai bán cũng tính. Doanh số theo hồ sơ là số tiền đã chi Pancake ghi trên hồ sơ khách.')} />
            <ONho icon={ICON.revenue} ten="Tự chốt" so={short(sm.ownNet ?? 0)} phu={`${vi.format(sm.ownOrders ?? 0)} đơn${sm.closedNet ? ` · ${pct((sm.ownNet ?? 0) / sm.closedNet * 100, 0)}` : ''}`} goi="Đơn chốt do chính người đang cầm khách đứng tên bán. Phần trăm tính trên Doanh thu đơn chốt." />
          </div>
          {canNote && hangLoai}
          <TheTab mo={moTab} tabs={[
            { id: 'khach', ten: 'Khách', so: report.total, noi: dsKhach },
            staffRows.length > 0 && { id: 'nhan-vien', ten: 'Theo nhân viên', so: staffRows.length, noi: bangNv },
            oneStaff && { id: 'mua-tiep', ten: 'Mua tiếp', noi: <CareLadderBlock assigned={assigned} name={assignedLabel} posIds={posIds} /> },
          ]} />
        </>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="CSKH" title="Khách theo nhân viên" subtitle="Khách được phân công và ghi chú trao đổi, như mục Khách hàng Pancake"
        actions={<><StaleChip stale={stale} at={at} loading={loading} error={report ? error : null} onRetry={reload} /><Button variant="outline" onClick={() => void exportExcel()} disabled={!report || exporting}><FileDown size={14} />{exporting ? 'Đang xuất…' : 'Xuất Excel danh sách'}</Button></>} />
      <CskhFocusBar />
      <Toolbar>
        {!laNhanVien && <>
        <span className="px-1 text-sm font-semibold text-ink-2">Phân công</span>
        {oNguoi}</>}
        <span className="px-1 text-sm font-semibold text-ink-2">Chưa note từ</span>
        <Select value={DAY_OPTIONS.includes(String(minDays)) ? String(minDays) : 'custom'} items={{ ...Object.fromEntries(DAY_OPTIONS.map((d) => [d, dayLabel(d)])), custom: `${minDays} ngày` }} onValueChange={(v) => { if (v !== 'custom') setMinDays(Number(v)); }}>
          <SelectTrigger className="min-w-28" aria-label="Số ngày chưa note"><SelectValue /></SelectTrigger>
          <SelectContent>{DAY_OPTIONS.map((d) => <SelectItem key={d} value={d}>{dayLabel(d)}</SelectItem>)}</SelectContent>
        </Select>
        {oSoNgay}
        <span className="px-1 text-sm font-semibold text-ink-2">Đã mua</span>
        {oMua}
        <span className="px-1 text-sm font-semibold text-ink-2">Sắp xếp</span>
        {oXep}
        {oTim}
        <Button variant="ghost" size="sm" onClick={reload} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />Tải lại</Button>
        {report?.coDiaChi && <div className="flex w-full flex-wrap items-center gap-2">
          <span className="px-1 text-sm font-semibold text-ink-2">Địa chỉ</span>
          {oMien}
          {oTinh}
          {oXa}
          {oDc}
          {locDiaChi && <Button variant="ghost" size="sm" onClick={boDiaChi}>Bỏ lọc địa chỉ</Button>}
        </div>}
      </Toolbar>
      <PosChips posIds={posIds} onChange={setPosIds} />
      {error && !report && <ErrorBox error={error} onRetry={reload} />}
      {exportError && <ErrorBox error={exportError} onRetry={() => void exportExcel()} />}
      {!report && !error && (
        <>
          <SkeletonKpis count={5} className="sm:grid-cols-3 xl:grid-cols-5" />
          <ChartCard icon={MessageSquareText} title="Danh sách khách" subtitle="Đang tải…"><SkeletonTable rows={8} cols={7} /></ChartCard>
        </>
      )}
      {report && (
        <>
          <BackfillNotice backfill={report.backfill} />
          <div className="grid grid-cols-2 gap-3 transition-opacity duration-[var(--dur)] sm:gap-4 sm:grid-cols-3 xl:grid-cols-5" aria-busy={loading}>
            <KpiCard icon={Users} tone="green" label="Khách theo bộ lọc" value={vi.format(report.summary.total)} countUp rawValue={report.summary.total} note={assignedLabel}
              tooltip={tip('Khách theo bộ lọc', [['Số khách', `${vi.format(report.summary.total)} khách`], ['Phân công', assignedLabel]], 'Số khách được phân công khớp bộ lọc hiện tại (nhân viên, ngày chưa note, POS, từ khoá).')} />
            <KpiCard icon={MessageSquareText} tone={report.summary.can ? 'red' : 'green'} label="Cần note" value={vi.format(report.summary.can)} countUp rawValue={report.summary.can}
              note={tenLoaiNote(loaiNote)}
              onClick={() => batCanNote(!canNote)} active={canNote}
              tooltip={tip('Cần note', [], report.definitions.canNote)} />
            <KpiCard icon={Wallet} tone="teal" label="Khách đã từng mua" value={vi.format(report.summary.buyers)} countUp rawValue={report.summary.buyers} note={report.summary.total ? `${Math.round(report.summary.buyers / report.summary.total * 100)}% khách` : '—'}
              tooltip={tip('Khách đã từng mua', [['Số khách', `${vi.format(report.summary.buyers)} khách`], ['Doanh số theo hồ sơ', money(report.summary.purchased)]], `Trong số khách được phân công (Data cầm), bao nhiêu khách đã từng có đơn thành công theo hồ sơ khách Pancake — ai bán cũng tính (thường là Sale bán đơn đầu rồi chuyển khách cho CSKH). Khác ô "Khách NV đã bán thành công" ở trang Mua lại & Upsell: ô đó chỉ đếm đơn do chính nhân viên đứng tên bán. ${report.definitions.source}`)} />
            <KpiCard icon={ICON.revenue} tone="blue" label="Doanh thu đơn chốt" value={report.summary.closedNet === null ? '—' : shortMoney(report.summary.closedNet)} note={report.summary.closedNet === null ? 'Bộ lọc quá rộng để tính' : `${vi.format(report.summary.closedOrders ?? 0)} đơn chốt · sau giảm giá · doanh số ${shortMoney(report.summary.purchased)} theo hồ sơ`}
              tooltip={tip('Doanh thu đơn chốt', [['Đơn chốt', report.summary.closedNet === null ? '—' : money(report.summary.closedNet)], ['Số đơn', vi.format(report.summary.closedOrders ?? 0)], ['Doanh số theo hồ sơ', money(report.summary.purchased)]], 'Tổng tiền đơn chốt (sau giảm giá và quà) của các khách trong bộ lọc, theo định nghĩa "Phân công cho NV" của Pancake. Doanh số theo hồ sơ = số tiền đã chi Pancake ghi trên hồ sơ khách. Ai bán cũng tính; xem ô "Doanh thu tự chốt" để chỉ tính đơn của chính nhân viên.')} />
            <KpiCard icon={ICON.revenue} tone="purple" label="Doanh thu tự chốt" value={shortMoney(report.summary.ownNet ?? 0)} note={`${vi.format(report.summary.ownOrders ?? 0)} đơn do chính người cầm data bán${report.summary.closedNet ? ` · ${pct((report.summary.ownNet ?? 0) / report.summary.closedNet * 100, 0)} doanh thu đơn chốt` : ''}`}
              tooltip={tip('Doanh thu tự chốt', [['Tự chốt', money(report.summary.ownNet ?? 0)], ['Số đơn', vi.format(report.summary.ownOrders ?? 0)], ['Doanh thu đơn chốt (ai bán cũng tính)', report.summary.closedNet === null ? '—' : money(report.summary.closedNet)]], 'Chỉ đơn chốt (sau giảm giá) mà chính nhân viên đang cầm khách đứng tên bán trên Pancake. Không tính đơn người khác bán cho cùng khách, kể cả người cầm trước đã nghỉ hoặc chuyển data.')} />
          </div>
          {canNote && hangLoai}
          {staffRows.length > 0 && (
            <ChartCard icon={Users} title={`Theo nhân viên · ${staffRows.length} người${locDiaChi ? ` · ${locDiaChi}` : ''}`} subtitle="Bấm một dòng để lọc danh sách theo nhân viên đó · bấm tiêu đề cột để sắp xếp">
              {bangNv}
            </ChartCard>
          )}
          {oneStaff && <CareLadderBlock assigned={assigned} name={assignedLabel} posIds={posIds} />}
          {dsKhach}
          <Definitions items={report.definitions} />
        </>
      )}
    </div>
  );
}

type LadderRes = { data: number; noDelivered: number; other: number; approx: number; steps: number; groups: (LadderLine & { label: string })[]; total: LadderLine; definitions: Record<string, string>;
  /** Khách từng mua ở POS khác trước (đơn đã nhận đầu tiên trên mọi POS ở POS không chọn): vẫn tính, chỉ ghi để biết (anh Vũ 12/12/2026 thay luật 27/11). */ fromOther?: { posId: string; name: string; customers: number }[] };

/** Data đang cầm của một nhân viên: khách mua lần đầu (đã nhận) nhóm gì, bao nhiêu khách mua tiếp lần 2, 3… (yêu cầu 29/09/2026). */
function CareLadderBlock({ assigned, name, posIds }: { assigned: string; name: string; posIds: string[] }) {
  const base = `/api/reports/care/ladder?${new URLSearchParams({ assigned, posIds: posIds.join(',') })}`;
  const api = useApi<LadderRes>(base);
  const r = api.data;
  const [pick, setPick] = useState<LadderPick | null>(null);
  return (
    <ChartCard icon={Sprout} title={`Data của ${name}: mua lần đầu gì, mua tiếp mấy lần`} loading={api.loading && !r} info={r ? Object.values(r.definitions).join(' ') : undefined}
      subtitle="T0 = đơn đầu tiên khách đã nhận hàng ở POS đang chọn, xếp theo thẻ sản phẩm của POS · T1 = lần mua thứ 2, T2 = lần thứ 3… (đơn đã nhận ở POS đang chọn, ai bán cũng tính) · mỗi ô: số khách, % so với T0, % so với bậc trước, sau bao lâu (trung vị) · bấm số để xem danh sách khách chưa mua / đã mua và xuất Excel">
      {api.error && !r ? <ErrorBox error={api.error} onRetry={api.reload} /> : !r ? <SkeletonTable rows={3} cols={8} /> : (
        <>
          <LadderTable first="Đơn đầu (T0)" steps={r.steps} rows={r.groups.map((g) => ({ key: g.label, label: g.label, line: g }))}
            extra={[{ ...ladderExtras.cross, head: 'Up sang thẻ khác' }, ladderExtras.own, ladderExtras.later]} total={{ label: `Tổng ${r.groups.filter((g) => !emptyLadderLine(g)).length} thẻ`, line: r.total }}
            after={{ label: 'Chưa có đơn đã nhận ở POS này', n: r.noDelivered }} onPick={setPick} picked={pick} />
          {pick && <LadderMembers key={`${assigned}|${pick.row}|${pick.step}`} baseUrl={base} pick={pick} onClose={() => setPick(null)} title={`khach-${name}`} />}
          <ChuThich className="m-0 mt-2 text-[12px] font-medium text-ink-2">T0 = đơn đầu tại POS đang chọn (đơn đã nhận đầu tiên của khách ở POS đó; khách từng mua ở POS khác trước vẫn tính, theo đơn đầu ở POS này).</ChuThich>
          <p className="m-0 mt-1 text-[12px] text-ink-3">Data đang cầm {vi.format(r.data)} khách = {vi.format(r.total.t0)} khách có đơn đã nhận ở POS đang chọn (trong bảng) + {vi.format(r.noDelivered)} khách chưa có đơn đã nhận ở POS này{r.other ? ` · ${vi.format(r.other)} khách đơn đầu là sản phẩm khác (không tính)` : ''}.{r.approx ? ` Data lớn: ${vi.format(r.approx)} đơn chưa gắn thẻ nên chưa xét tên sản phẩm (đang tính vào "sản phẩm khác") — gắn thẻ đơn đầy đủ để số chính xác hơn.` : ''}</p>
          {!!r.fromOther?.length && (
            <p className="m-0 mt-1 text-[12px] text-ink-3">
              Trong đó {vi.format(r.fromOther.reduce((a, x) => a + x.customers, 0))} khách từng mua ở POS khác trước (vẫn tính, chỉ để biết): {r.fromOther.map((x) => `${x.name} ${vi.format(x.customers)}`).join(' · ')}.
            </p>
          )}
        </>
      )}
    </ChartCard>
  );
}

/** Ba đoạn của thanh ghi chú ở giao diện tối giản: tông xanh, chỉ phần quá hạn (quá 20 ngày hoặc chưa note, mọi khách) màu đỏ nhạt. */
const NOTE_TG = [{ chu: 'Trong 7 ngày', mau: '#186932' }, { chu: '7 đến 20 ngày', mau: '#8fb69a' }, { chu: 'Quá hạn', mau: '#e9a9a3' }];

/** Tình trạng note của một nhân viên gộp vào một thanh (yêu cầu 01/10/2026): trong hạn (≤ 7 ngày) · 7–20 ngày · quá 20 ngày · chưa note. */
function NoteBar({ s }: { s: Staff }) {
  const ok7 = Math.max(0, s.assigned - s.neverNoted - s.over7), mid = Math.max(0, s.over7 - s.over20);
  const parts = [
    { n: ok7, label: 'Note trong 7 ngày', color: 'var(--good)' },
    { n: mid, label: 'Note 7–20 ngày trước', color: 'var(--warn)' },
    { n: s.over20, label: 'Quá 20 ngày chưa note', color: 'var(--bad)' },
    { n: s.neverNoted, label: 'Chưa note lần nào', color: 'var(--ink-4)' },
  ];
  const total = Math.max(1, s.assigned);
  const doan = TOI_GIAN ? [ok7, mid, s.over20 + s.neverNoted].map((n, i) => ({ n, label: NOTE_TG[i].chu, color: NOTE_TG[i].mau })) : parts;
  return (
    <Tooltip content={<TipContent title={`Note · ${s.name}`} rows={parts.map((p) => [p.label, `${vi.format(p.n)} khách · ${pct(p.n / total * 100, 0)}`] as [string, string])} />}>
      <span tabIndex={0} className="block min-w-48 cursor-help">
        <span className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden="true">{doan.map((p) => p.n ? <span key={p.label} style={{ width: `${p.n / total * 100}%`, background: p.color }} /> : null)}</span>
        {!TOI_GIAN && <span className="mt-1 block text-[11px] text-ink-3"><span className="num text-good">{vi.format(ok7)}</span> trong 7 ngày · <span className="num text-warn">{vi.format(mid)}</span> 7–20 ngày · <span className="num text-bad">{vi.format(s.over20)}</span> quá 20 · <span className="num">{vi.format(s.neverNoted)}</span> chưa note</span>}
      </span>
    </Tooltip>
  );
}
