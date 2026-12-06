'use client';

// Ô Tìm mọi thứ (anh Vũ 04/12/2026, mẫu docs/giao-dien-moi/mau-cmdk-uistacks.md): Ctrl K (⌘K trên Mac) hoặc "/" ở mọi trang.
// Gõ có dấu hay không dấu đều ra: trang (kèm đường dẫn), nhân viên, việc (V12), khách, đơn; dòng đầu "Hỏi AI" (Tab).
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
  CalendarDays,
  Clock,
  FileText,
  LayoutList,
  Loader2,
  Package,
  Search,
  Sparkles,
  SquareCheck,
  UserRound,
  Users,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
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
import { openStaffProfile } from './staff-profile-link';
import { setNavHint } from './nav-focus';
import { apiJson } from './api-fetch';

type Emp = {
  id: string;
  name: string;
  department: string | null;
  active: boolean;
};
type TaskRow = { id: string; no: number; title: string };
type MeetingRow = { id: string; no: number; title: string; start_at: string };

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

// Danh sách nhân viên / việc tải một lần mỗi phiên, dùng lại cho các lần mở sau.
let empCache: Emp[] | null = null,
  taskCache: TaskRow[] | null = null,
  meetingCache: MeetingRow[] | null = null;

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
  canProfile,
  workBoss,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Người đang đăng nhập được mở trang này không (cùng luật với menu). */
  can: (view: string) => boolean;
  /** Mở một trang (đổi trang và đường dẫn). */
  onRoute: (route: PageRoute) => void;
  /** Mở một khối trong trang (đợt 2): đổi trang, mở mục Cài đặt nếu cần, cuộn tới khối và nháy 2 giây. */
  onBlock: (block: PageBlock, route: PageRoute) => void;
  canProfile: boolean;
  workBoss: boolean;
}) {
  const [q, setQ] = useState('');
  const [recent] = useState(readRecent);
  const [emps, setEmps] = useState<Emp[] | null>(empCache);
  const [tasks, setTasks] = useState<TaskRow[] | null>(taskCache);
  const [meetings, setMeetings] = useState<MeetingRow[] | null>(meetingCache);
  const box = useViewportBox();
  const query = q.trim();

  useEffect(() => {
    if (!canProfile || emps) return;
    let live = true;
    void apiJson<Emp[]>('/api/employees')
      .catch(() => [] as Emp[])
      .then((d) => {
        empCache = d;
        if (live) setEmps(d);
      });
    return () => {
      live = false;
    };
  }, [canProfile, emps]);
  const wantTask = taskNo(query)?.kind === 'task';
  useEffect(() => {
    if (!workBoss || !wantTask || tasks) return;
    let live = true;
    void apiJson<{ tasks: TaskRow[] }>('/api/giao-viec')
      .catch(() => ({ tasks: [] as TaskRow[] }))
      .then((d) => {
        taskCache = d.tasks;
        if (live) setTasks(d.tasks);
      });
    return () => {
      live = false;
    };
  }, [workBoss, wantTask, tasks]);
  const wantMeeting = taskNo(query)?.kind === 'meeting';
  useEffect(() => {
    if (!workBoss || !wantMeeting || meetings) return;
    let live = true;
    void apiJson<{ meetings: MeetingRow[] }>('/api/giao-viec/hop')
      .catch(() => ({ meetings: [] as MeetingRow[] }))
      .then((d) => {
        meetingCache = d.meetings;
        if (live) setMeetings(d.meetings);
      });
    return () => {
      live = false;
    };
  }, [workBoss, wantMeeting, meetings]);
  const loading =
    (canProfile && !emps) ||
    (workBoss && wantTask && !tasks) ||
    (workBoss && wantMeeting && !meetings);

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
  const recentRoutes = useMemo(
    () =>
      recent
        .map((p) => ROUTES.find((r) => r.path === p))
        .filter((r): r is PageRoute => !!r && can(r.view)),
    [recent, can],
  );
  const people = useMemo(
    () =>
      query && emps
        ? findNamed(
            query,
            emps.filter((e) => e.active),
            (e) => e.name,
            5,
          )
        : [],
    [query, emps],
  );
  const task = useMemo(() => {
    const t = taskNo(query);
    return t?.kind === 'task' ? tasks?.find((x) => x.no === t.no) : undefined;
  }, [query, tasks]);
  const meeting = useMemo(() => {
    const t = taskNo(query);
    return t?.kind === 'meeting'
      ? meetings?.find((x) => x.no === t.no)
      : undefined;
  }, [query, meetings]);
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
  const customers = byView('customers'),
    orders = byView('raw-orders');
  // "Tìm khách" chỉ khi chữ gõ không khớp trang nào (giống tên người) hoặc là số (đợt 1 sửa Ctrl K, 06/12/2026).
  const showCustomer =
    query.length >= 2 &&
    !!customers &&
    can('customers') &&
    (numeric || (!pages.length && !blocks.length && !taskNo(query)));
  const showSkeleton =
    !!query && loading && !pages.length && !blocks.length && !people.length;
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

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tìm mọi thứ"
      description="Tìm trang, nhân viên, việc, khách, đơn"
      className="top-[10%] grid-cols-[minmax(0,1fr)] max-sm:translate-x-0 sm:top-1/3 sm:max-w-xl"
      style={box}
    >
      <CommandPrimitive
        shouldFilter={false}
        loop
        onKeyDown={onKeyDown}
        className="flex size-full min-w-0 flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground"
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          {loading ? (
            <Loader2
              size={16}
              className="shrink-0 animate-spin text-ink-3"
              aria-label="Đang tải"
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
            placeholder="Tìm trang, nhân viên, việc V12, khách, đơn…"
            aria-label="Tìm mọi thứ"
            className="h-12 w-full bg-transparent text-[15px] outline-hidden placeholder:text-ink-3"
          />
          <kbd className="hidden shrink-0 rounded border border-line px-1.5 text-[11px] text-ink-3 sm:inline">
            Esc
          </kbd>
        </div>
        <CommandList className="max-h-[min(60vh,440px)] p-1">
          {query && !showSkeleton && (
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
          {pageGroup}
          {found.blocks.length > 0 && (
            <CommandGroup
              heading={found.lead.length ? 'Mục khác trong trang' : 'Mục trong trang'}
            >
              {blockItems(found.blocks)}
            </CommandGroup>
          )}
          {(task ||
            meeting ||
            people.length > 0 ||
            showCustomer ||
            (numeric && orders && can('raw-orders'))) && (
            <CommandSeparator className="my-1" />
          )}
          {(task ||
            meeting ||
            people.length > 0 ||
            showCustomer ||
            (numeric && orders && can('raw-orders'))) && (
            <CommandGroup heading="Bản ghi">
              {task &&
                (() => {
                  const gv = byView('giao-viec');
                  return gv && can('giao-viec') ? (
                    <CommandItem
                      value={`task-${task.id}`}
                      onSelect={() => go(gv, { 'gv.task': task.id })}
                    >
                      <SquareCheck aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="num">V{task.no}</strong> ·{' '}
                        {task.title}
                      </span>
                      <small className="shrink-0 text-ink-3">Giao việc</small>
                    </CommandItem>
                  ) : null;
                })()}
              {meeting &&
                (() => {
                  const hop = byView('giao-viec-hop');
                  return hop && can('giao-viec-hop') ? (
                    <CommandItem
                      value={`meeting-${meeting.id}`}
                      onSelect={() => go(hop, { 'gv.meeting': meeting.id })}
                    >
                      <CalendarDays aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="num">H{meeting.no}</strong> ·{' '}
                        {meeting.title}
                      </span>
                      <small className="shrink-0 text-ink-3">Họp</small>
                    </CommandItem>
                  ) : null;
                })()}
              {people.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`emp-${e.id}`}
                  onSelect={() => {
                    close();
                    openStaffProfile(e.id, e.name);
                  }}
                >
                  <UserRound aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  <small className="shrink-0 text-ink-3">Hồ sơ nhân sự</small>
                </CommandItem>
              ))}
              {showCustomer && (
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
              )}
              {numeric && orders && can('raw-orders') && (
                <CommandItem
                  value="don"
                  onSelect={() => go(orders, { 'raw.q': query })}
                >
                  <Package aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">
                    Tìm đơn “{query}”
                  </span>
                  <small className="shrink-0 text-ink-3">
                    mã đơn, số điện thoại
                  </small>
                </CommandItem>
              )}
            </CommandGroup>
          )}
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
          <span>↑ ↓ Chọn · ↵ Mở{canAsk ? ' · Tab Hỏi AI' : ''}</span>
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
