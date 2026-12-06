'use client';

// Ô Tìm mọi thứ (anh Vũ 04/12/2026, mẫu docs/giao-dien-moi/mau-cmdk-uistacks.md): Ctrl K (⌘K trên Mac) hoặc "/" ở mọi trang.
// Gõ có dấu hay không dấu đều ra: trang (kèm đường dẫn), mục trong trang (đợt 2), bản ghi từ /api/search (nhân viên, khách, đơn, việc V12,
// họp H3, sản phẩm, POS) và team, lệnh làm ngay tại trang (đợt 3, 06/12/2026); dòng cuối "Hỏi AI" (Tab).
// Chốt 5 câu: có Hỏi AI (chỉ người dùng được Hỏi AI), mở Hỏi AI điền sẵn câu và tự gửi, chưa làm phím tắt 2 chữ, không chip, theo sáng/tối của web.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import {
  Boxes,
  CalendarDays,
  Clock,
  FileText,
  LayoutList,
  Loader2,
  Network,
  Package,
  Search,
  Sparkles,
  SquareCheck,
  Store,
  UserRound,
  Users,
  Zap,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { ROUTES, type PageRoute } from '@/lib/shared/duong-dan';
import {
  findNamed,
  findPagesAndBlocks,
  looksNumeric,
  type BlockHit,
  pushRecent,
  taskNo,
} from '@/lib/shared/tim-kiem';
import type { PageBlock } from '@/lib/shared/khoi-trang';
import { findLenh, lenhFirst, type Lenh, type LenhCtx } from '@/lib/shared/lenh';
import {
  MIN_QUERY,
  RECORD_KINDS,
  RECORD_LABEL,
  RECORD_LIMIT,
  type RecordHit,
  type RecordKind,
  type RecordResult,
} from '@/lib/shared/tim-ban-ghi';
import { openStaffProfile } from './staff-profile-link';
import { setNavHint } from './nav-focus';
import { apiGet, apiJson } from './api-fetch';
import { setPosIds } from './pos-store';
import { setPeriodPreset } from './period-store';
import { setHrUnit, setTeam } from './team-store';
import { setTheme } from './ui/theme';
import { clearSnapshots } from './use-api';
import { toast } from './ui-kit';

const RECENT_KEY = 'thp_tim_gan_day';
function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}
function saveRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* trình duyệt chặn bộ nhớ: bỏ qua */
  }
}

/** Mở bằng Ctrl/⌘ K ở mọi nơi, hoặc "/" khi không đang gõ chữ trong ô nhập. */
export function useFindEverythingKey(open: () => void) {
  const ref = useRef(open);
  useEffect(() => {
    ref.current = open;
  });
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null,
        typing =
          !!t &&
          (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) ||
            t.isContentEditable);
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        ref.current();
      } else if (
        e.key === '/' &&
        !typing &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        ref.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

// Danh sách team (ô Team trên thanh lọc) tải một lần mỗi phiên, dùng lại cho các lần mở sau.
type TeamRow = { id: string; name: string; dept: 'sale' | 'cskh' | 'mkt'; office: string | null; people: number };
let teamCache: TeamRow[] | null = null;
const TEAM_VIEW: Record<TeamRow['dept'], string> = { sale: 'sale-teams', cskh: 'cskh-teams', mkt: 'marketing' };
const DEPT_LABEL: Record<TeamRow['dept'], string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'Marketing' };
const RECORD_ICON: Record<RecordKind, typeof UserRound> = {
  staff: UserRound, customer: Users, order: Package, task: SquareCheck, meeting: CalendarDays, product: Boxes, pos: Store,
};

/** Khung ô tìm trên điện thoại bám theo màn đang nhìn (visualViewport), không theo bề rộng trang:
 *  trang có hàng nút rộng hơn màn thì khung cũ lệch trái, chữ bị cắt (đánh giá Ctrl K 06/12/2026). Màn ≥ 640px giữ cách căn giữa cũ. */
function useViewportBox(): CSSProperties | undefined {
  const [box, setBox] = useState<CSSProperties | undefined>();
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      const w = vv?.width ?? document.documentElement.clientWidth;
      if (w >= 640) {
        setBox(undefined);
        return;
      }
      setBox({
        left: (vv?.offsetLeft ?? 0) + 12,
        width: w - 24,
        maxWidth: 'none',
      });
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return box;
}

/** Dashboard chỉ gắn ô này khi đang mở, nên mỗi lần mở là ô trống và "Mở gần đây" mới. */
export function FindEverything({
  open,
  onOpenChange,
  can,
  onRoute,
  onBlock,
  scope,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Người đang đăng nhập được mở trang này không (cùng luật với menu). */
  can: (view: string) => boolean;
  /** Mở một trang (đổi trang và đường dẫn). */
  onRoute: (route: PageRoute) => void;
  /** Mở một khối trong trang (đợt 2): đổi trang, mở mục Cài đặt nếu cần, cuộn tới khối và nháy 2 giây. */
  onBlock: (block: PageBlock, route: PageRoute) => void;
  /** Lệnh được dùng (đợt 3): chủ hệ thống, được đổi bộ phận, POS được xem. */
  scope: LenhCtx;
}) {
  const [q, setQ] = useState('');
  const [recent] = useState(readRecent);
  const [rec, setRec] = useState<{ q: string; r: RecordResult } | null>(null);
  const [teams, setTeams] = useState<TeamRow[] | null>(teamCache);
  // Lệnh cần Enter lần hai (đăng xuất, đồng bộ): mã lệnh đang chờ xác nhận, kèm chữ gõ lúc đó; gõ chữ khác thì huỷ.
  const [armedAt, setArmedAt] = useState<{ id: string; q: string } | null>(null);
  const box = useViewportBox();
  const query = q.trim();

  // Bản ghi: gọi /api/search khi gõ ≥ 2 ký tự, sau 150 ms ngừng gõ; lời gọi cũ bị huỷ.
  useEffect(() => {
    if (query.length < MIN_QUERY) return;
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      apiGet<RecordResult>(`/api/search?q=${encodeURIComponent(query)}`, ctl.signal)
        .then((r) => setRec({ q: query, r }))
        .catch(() => { if (!ctl.signal.aborted) setRec({ q: query, r: {} }); });
    }, 150);
    return () => { window.clearTimeout(t); ctl.abort(); };
  }, [query]);
  const canTeams = can('sale-teams') || can('cskh-teams') || can('van-don');
  useEffect(() => {
    if (!canTeams || teams || query.length < MIN_QUERY) return;
    let live = true;
    void apiJson<{ teams: TeamRow[] }>('/api/teams?list=1')
      .catch(() => ({ teams: [] as TeamRow[] }))
      .then((d) => {
        teamCache = d.teams;
        if (live) setTeams(d.teams);
      });
    return () => {
      live = false;
    };
  }, [canTeams, teams, query]);

  const canAsk = can('ai-ask');
  const found = useMemo(
    () =>
      query
        ? findPagesAndBlocks(query, can)
        : { pages: [], lead: [], blocks: [] },
    [query, can],
  );
  const pages = found.pages,
    blocks = [...found.lead, ...found.blocks];
  const { owner, teamFree, posIds } = scope;
  const cmds = useMemo(() => findLenh(query, { owner, teamFree, posIds }), [query, owner, teamFree, posIds]);
  const cmdsFirst = lenhFirst(cmds, pages[0]?.score ?? 0);
  const recentRoutes = useMemo(
    () =>
      recent
        .map((p) => ROUTES.find((r) => r.path === p))
        .filter((r): r is PageRoute => !!r && can(r.view)),
    [recent, can],
  );
  const records = rec && rec.q === query ? rec.r : null;
  const recBusy = query.length >= MIN_QUERY && !records;
  const armed = armedAt && armedAt.q === query ? armedAt.id : null;
  // Dòng đang chọn (Enter mở dòng này). Bản ghi về sau trang và lệnh: nếu trên nó không có dòng nào (gõ V12, mã đơn, tên khách)
  // thì chuyển chọn xuống bản ghi đầu, để Enter không rơi vào dòng Hỏi AI (kiểm đợt 3, 06/12/2026).
  const [picked, setPicked] = useState({ v: '', key: '' });
  const teamHits = useMemo(
    () =>
      query.length >= MIN_QUERY && teams
        ? findNamed(query, teams.filter((t) => can(TEAM_VIEW[t.dept])), (t) => t.name, RECORD_LIMIT)
        : [],
    [query, teams, can],
  );
  const numeric = looksNumeric(query);

  const close = () => onOpenChange(false);
  const go = (r: PageRoute, hint?: Record<string, string>) => {
    if (hint) setNavHint(hint);
    const next = pushRecent(readRecent(), r.path);
    saveRecent(next);
    close();
    onRoute(r);
  };
  const goBlock = (blk: PageBlock, r: PageRoute) => {
    saveRecent(pushRecent(readRecent(), r.path));
    close();
    onBlock(blk, r);
  };
  const byView = (view: string) => ROUTES.find((r) => r.view === view);
  const askAi = () => {
    const r = byView('ai-ask');
    if (r && query)
      go(r, { 'ai-tab': 'chat', 'ai-question': query, 'ai-send': '1' });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab' && !e.shiftKey && canAsk && query) {
      e.preventDefault();
      askAi();
    }
  };
  const openRecord = (h: RecordHit) => {
    if (h.kind === 'staff') {
      close();
      openStaffProfile(h.id, h.title);
      return;
    }
    if (h.kind === 'pos') setPosIds([h.id]);
    const r = byView(h.view);
    if (r && can(h.view)) go(r, h.hint);
  };
  const openTeam = (t: TeamRow) => {
    if (t.dept !== 'mkt') setHrUnit({ id: t.id, name: t.name, dept: t.dept });
    const r = byView(TEAM_VIEW[t.dept]);
    if (r) go(r);
  };
  const runLenh = (l: Lenh) => {
    if (l.confirm && armed !== l.id) {
      setArmedAt({ id: l.id, q: query });
      return;
    }
    close();
    const [kind, arg] = l.id.split(':');
    if (kind === 'ky') setPeriodPreset(arg);
    else if (kind === 'pos') setPosIds(arg === 'all' ? [] : [arg]);
    else if (kind === 'team') setTeam(arg as 'all' | 'sale' | 'cskh');
    else if (kind === 'theme') setTheme(arg as 'light' | 'dark' | 'system');
    // Trình chiếu và Cách tính: bấm đúng nút sẵn có trên thanh trên, để chạy cùng một đường như khi bấm tay.
    else if (kind === 'present') document.querySelector<HTMLElement>('[aria-label="Trình chiếu toàn màn hình"]')?.click();
    else if (kind === 'cach-tinh') window.setTimeout(() => document.querySelector<HTMLElement>('[aria-label="Cách tính"]')?.click(), 50);
    else if (kind === 'reload') window.location.reload();
    else if (kind === 'sync')
      void apiJson('/api/sync/scheduler', 'POST')
        .then(() => toast('Đã chạy một lượt đồng bộ tất cả POS.'))
        .catch((e: unknown) => toast(e instanceof Error ? e.message : 'Không chạy được đồng bộ.', { kind: 'error' }));
    else if (kind === 'logout')
      void clearSnapshots()
        .then(() => apiJson('/api/auth/logout', 'POST'))
        .catch(() => undefined)
        .finally(() => { window.location.href = '/login'; });
  };
  const customers = byView('customers');
  const hasCustomer = !!records?.customer?.length;
  // "Tìm khách" chỉ khi chữ gõ không khớp trang hay khối (giống tên người) hoặc là số, và bản ghi chưa ra khách (đợt 3).
  const showCustomer =
    query.length >= 2 &&
    !hasCustomer &&
    !!customers &&
    can('customers') &&
    (numeric || (!pages.length && !blocks.length && !taskNo(query)));
  const recordKinds = records ? RECORD_KINDS.filter((k) => records[k]?.length) : [];
  const firstRecord = recordKinds.length ? `rec-${recordKinds[0]}-${records![recordKinds[0]]![0].id}` : '';
  const aboveRecords = pages.length + blocks.length + (cmdsFirst ? cmds.length : 0);
  // Người dùng (hay cmdk) chọn dòng nào thì ghi kèm khoá chữ gõ + bản ghi đầu; khoá đổi (bản ghi vừa về) thì nhảy xuống bản ghi đầu.
  const selKey = `${query}|${firstRecord}`;
  const sel = picked.key === selKey ? picked.v : firstRecord && !aboveRecords ? firstRecord : picked.v;
  const nothing = !pages.length && !blocks.length && !cmds.length && !recordKinds.length && !teamHits.length;
  const showSkeleton = !!query && recBusy && nothing;
  const pageGroup = pages.length > 0 && (
    <CommandGroup heading="Trang">
      {pages.map(({ route: r }) => (
        <PageItem
          key={r.path}
          r={r}
          icon={<FileText aria-hidden="true" />}
          onSelect={() => go(r)}
        />
      ))}
    </CommandGroup>
  );
  const blockItems = (list: BlockHit[]) =>
    list.map(({ block: blk, route: r }) => (
      <CommandItem
        key={`${blk.view}#${blk.id}`}
        value={`${r.path}#${blk.id}`}
        onSelect={() => goBlock(blk, r)}
        className="py-2"
      >
        <LayoutList aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-ink-3">{r.trail.join(' › ')} › </span>
          {blk.label}
        </span>
        <small className="hidden max-w-[45%] shrink truncate font-mono text-[11px] text-ink-3 sm:block">
          {r.path}#{blk.id}
        </small>
      </CommandItem>
    ));
  const cmdGroup = cmds.length > 0 && (
    <CommandGroup heading="Lệnh">
      {cmds.map(({ lenh: l }) => (
        <CommandItem key={l.id} value={`lenh-${l.id}`} onSelect={() => runLenh(l)} className="py-2">
          <Zap className={armed === l.id ? 'text-danger' : ''} aria-hidden="true" />
          <span className={`min-w-0 flex-1 truncate ${armed === l.id ? 'font-semibold text-danger' : ''}`}>
            {armed === l.id ? l.confirm : l.label}
          </span>
          <small className="shrink-0 text-ink-3">{armed === l.id ? 'Enter' : 'tại trang này'}</small>
        </CommandItem>
      ))}
    </CommandGroup>
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tìm mọi thứ"
      description="Tìm trang, mục trong trang, nhân viên, khách, đơn, việc, lệnh"
      className="top-[10%] grid-cols-[minmax(0,1fr)] max-sm:translate-x-0 sm:top-1/3 sm:max-w-xl"
      style={box}
    >
      <CommandPrimitive
        shouldFilter={false}
        loop
        value={sel}
        onValueChange={(v) => setPicked({ v, key: selKey })}
        onKeyDown={onKeyDown}
        className="flex size-full min-w-0 flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground"
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          {recBusy ? (
            <Loader2
              size={16}
              className="shrink-0 animate-spin text-ink-3"
              aria-label="Đang tìm"
            />
          ) : (
            <Search
              size={16}
              className="shrink-0 text-ink-3"
              aria-hidden="true"
            />
          )}
          <CommandPrimitive.Input
            value={q}
            onValueChange={setQ}
            placeholder="Tìm trang, nhân viên, khách, đơn, V12, lệnh…"
            aria-label="Tìm mọi thứ"
            className="h-12 w-full min-w-0 bg-transparent text-[15px] outline-hidden placeholder:text-ink-3"
          />
          <kbd className="hidden shrink-0 rounded border border-line px-1.5 text-[11px] text-ink-3 sm:inline">
            Esc
          </kbd>
        </div>
        <CommandList className="max-h-[min(60dvh,440px)] overscroll-contain p-1">
          {query && !showSkeleton && !recBusy && (
            <CommandEmpty>
              Không thấy “{query}”. Thử gõ ít chữ hơn, hoặc không dấu.
            </CommandEmpty>
          )}
          {!query && recentRoutes.length > 0 && (
            <CommandGroup heading="Mở gần đây">
              {recentRoutes.map((r) => (
                <PageItem
                  key={r.path}
                  r={r}
                  icon={<Clock aria-hidden="true" />}
                  onSelect={() => go(r)}
                />
              ))}
            </CommandGroup>
          )}
          {!query && (
            <CommandGroup heading="Gợi ý">
              {ROUTES.filter(
                (r, i, all) =>
                  can(r.view) &&
                  all.findIndex((x) => x.view === r.view) === i &&
                  !recent.includes(r.path),
              )
                .slice(0, 6)
                .map((r) => (
                  <PageItem
                    key={r.path}
                    r={r}
                    icon={<FileText aria-hidden="true" />}
                    onSelect={() => go(r)}
                  />
                ))}
            </CommandGroup>
          )}
          {found.lead.length > 0 && (
            <CommandGroup heading="Mục trong trang">
              {blockItems(found.lead)}
            </CommandGroup>
          )}
          {cmdsFirst && cmdGroup}
          {pageGroup}
          {found.blocks.length > 0 && (
            <CommandGroup
              heading={found.lead.length ? 'Mục khác trong trang' : 'Mục trong trang'}
            >
              {blockItems(found.blocks)}
            </CommandGroup>
          )}
          {recordKinds.filter((k) => k !== 'pos').map((k) => {
            const Icon = RECORD_ICON[k];
            return (
              <CommandGroup key={k} heading={RECORD_LABEL[k]}>
                {records![k]!.map((h) => (
                  <CommandItem key={`${k}-${h.id}`} value={`rec-${k}-${h.id}`} onSelect={() => openRecord(h)} className="py-2">
                    <Icon aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{h.title}</span>
                    {h.sub && <small className="max-w-[50%] shrink truncate text-ink-3">{h.sub}</small>}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
          {teamHits.length > 0 && (
            <CommandGroup heading="Team">
              {teamHits.map((t) => (
                <CommandItem key={`team-${t.dept}-${t.id}`} value={`team-${t.dept}-${t.id}`} onSelect={() => openTeam(t)} className="py-2">
                  <Network aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <small className="shrink-0 text-ink-3">
                    {DEPT_LABEL[t.dept]}{t.office ? ` · ${t.office}` : ''} · {t.people} người
                  </small>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {recordKinds.filter((k) => k === 'pos').map((k) => {
            const Icon = RECORD_ICON[k];
            return (
              <CommandGroup key={k} heading={RECORD_LABEL[k]}>
                {records![k]!.map((h) => (
                  <CommandItem key={`${k}-${h.id}`} value={`rec-${k}-${h.id}`} onSelect={() => openRecord(h)} className="py-2">
                    <Icon aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{h.title}</span>
                    {h.sub && <small className="max-w-[50%] shrink truncate text-ink-3">{h.sub}</small>}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
          {showCustomer && (
            <CommandGroup heading="Tìm thêm">
              <CommandItem
                value="khach"
                onSelect={() => go(customers, { 'cust.q': query })}
              >
                <Users aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">
                  Tìm khách “{query}”
                </span>
                <small className="shrink-0 text-ink-3">
                  {numeric ? 'theo số điện thoại' : 'theo tên'}
                </small>
              </CommandItem>
            </CommandGroup>
          )}
          {!cmdsFirst && cmdGroup}
          {canAsk && query && (
            <CommandGroup heading="Hỏi AI">
              <CommandItem value="hoi-ai" onSelect={askAi} className="py-2">
                <Sparkles className="text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">
                  Hỏi AI: “{query}”
                </span>
                <kbd className="ml-auto shrink-0 rounded border border-line px-1.5 text-[11px] text-ink-3">
                  Tab
                </kbd>
              </CommandItem>
            </CommandGroup>
          )}
          {showSkeleton && (
            <div className="space-y-2 p-2" aria-hidden="true">
              {[70, 55, 62, 45].map((w) => (
                <div key={w} className="flex items-center gap-2">
                  <span className="size-4 rounded bg-muted" />
                  <span
                    className="h-3.5 animate-pulse rounded bg-muted"
                    style={{ width: `${w}%` }}
                  />
                </div>
              ))}
            </div>
          )}
        </CommandList>
        <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-[11.5px] text-ink-3">
          <span className="min-w-0 truncate">↑ ↓ Chọn · ↵ Mở{canAsk ? ' · Tab Hỏi AI' : ''}</span>
          <span className="hidden sm:inline">Mở ở mọi trang: Ctrl K</span>
        </div>
      </CommandPrimitive>
    </CommandDialog>
  );
}


function PageItem({
  r,
  icon,
  onSelect,
}: {
  r: PageRoute;
  icon: ReactNode;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={r.path} onSelect={onSelect} className="py-2">
      {icon}
      <span className="min-w-0 flex-1 truncate">
        {r.trail.length > 1 && (
          <span className="text-ink-3">
            {r.trail.slice(0, -1).join(' › ')} ›{' '}
          </span>
        )}
        {r.trail.at(-1)}
      </span>
      <small className="hidden max-w-[45%] shrink truncate font-mono text-[11px] text-ink-3 sm:block">
        {r.path}
      </small>
    </CommandItem>
  );
}
