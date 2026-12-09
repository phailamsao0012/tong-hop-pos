'use client';
import { usePosIds } from './pos-store';

import { currentStaffProfile, setProfileEnabled, subscribeStaffProfile } from './staff-profile-link';
import { focusAfterNav, setNavHint, takeNavHint } from './nav-focus';
import { blockOf, type PageBlock } from '@/lib/shared/khoi-trang';
import { FindEverything, useFindEverythingKey } from './find-everything';
import { deptHome, routeOf, routeOfPath, type PageRoute } from '@/lib/shared/duong-dan';
import { Spotlight } from './spotlight';
import { Fragment, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Activity,
  Undo2,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Database,
  Truck,
  LayoutDashboard,
  Megaphone,
  Save,
  Search,
  Settings2,
  ScrollText,
  Eye,
  SlidersHorizontal,
  UsersRound,
} from 'lucide-react';
import { AlertTriangle, LogOut, Maximize2, X, ChevronLeft, Menu, PhoneCall, HeartHandshake, House, TrendingUp, UserCheck, Sparkles, ShieldCheck, Package, Shuffle, UserX, IdCard, Wallet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { demoData } from '@/lib/shared/demo-data';
import type { SessionUser } from '@/lib/auth/auth';
















import { SecurityPanel } from './security-panel';

import { StaffStatusPanel, StatusPainter } from './staff-name';
import { TEAM_LABELS, useMktTeam, setHrUnit, setPageDept, setTeam, useHrUnit, useTeamChoice } from './team-store';
import { useBranch } from './team-store';
import { noteCritterPage } from './loading-critter/pick';
import { CritterSettingPanel } from './loading-critter/setting';
import { EmptyState, ErrorBox, FoldBlock, PageHeader, SkeletonTable, SyncPill, ThemeSwitch, PageTitleCtx, Toaster, Toolbar, motionOK, timeOnly, toast, useMotionOK, setUiMoiCharts } from './ui-kit';
import { watchSystemTheme } from './ui/theme';

import {
  batchRows,
  customerProfiles,
  dormantGroup,
  employeeComparison,
  employeeOptions,
  employeeName,
  posName,
  productRows,
  reportScope,
  upsellSummary,
} from '@/lib/reports/report-metrics';
import { installApiFetch } from './api-fetch';
import { setScope } from './access-store';
import { DEPT_LAYOUT, firstDeptOf, layoutFor } from '@/lib/shared/nav-structure';
import { PAGE_LIST, type PageId } from '@/lib/shared/page-list';
import { ROLE_LABELS, canExport, canView, canViewForecast, isOwner } from '@/lib/auth/access';
import {
  POS,
  PRODUCTS,
  customerKey,
  isUnconnectedNewPos,
  type Dataset,
  type Filters,
  type Order,
} from '@/lib/shared/report-model';

// Mỗi trang là một gói mã riêng, chỉ tải khi mở (trang đầu nhẹ hơn nhiều); mã của trang đã mở được giữ lại.
const ReturnsView = lazy(() => import('./returns-view').then((m) => ({ default: m.ReturnsView })));
const GrowthView = lazy(() => import('./growth-view').then((m) => ({ default: m.GrowthView })));
const StaffProfilePage = lazy(() => import('./staff-profile').then((m) => ({ default: m.StaffProfilePage })));
const LuongView = lazy(() => import('./luong-view').then((m) => ({ default: m.LuongView })));
const LuongSettingsPanel = lazy(() => import('./luong-settings-panel').then((m) => ({ default: m.LuongSettingsPanel })));
const GiaoViecView = lazy(() => import('./giao-viec-view').then(m => ({ default: m.GiaoViecView })));
const GiaoViecChatView = lazy(() => import('./giao-viec-chat-view').then(m => ({ default: m.GiaoViecChatView })));
const GiaoViecHopView = lazy(() => import('./giao-viec-hop-view').then(m => ({ default: m.GiaoViecHopView })));
const GiaoViecZaloView = lazy(() => import('./giao-viec-zalo-view').then(m => ({ default: m.GiaoViecZaloView })));
const GiaoViecKpiView = lazy(() => import('./giao-viec-kpi-view').then(m => ({ default: m.GiaoViecKpiView })));
const GiaoViecBaoCaoView = lazy(() => import('./giao-viec-bao-cao-view').then(m => ({ default: m.GiaoViecBaoCaoView })));
const UsersPanel = lazy(() => import('./users-panel').then((m) => ({ default: m.UsersPanel })));
const OverviewView = lazy(() => import('./overview-view').then((m) => ({ default: m.OverviewView })));
const SchedulerPanel = lazy(() => import('./scheduler-panel').then((m) => ({ default: m.SchedulerPanel })));
const BackupPanel = lazy(() => import('./backup-panel').then((m) => ({ default: m.BackupPanel })));
const LichNangPanel = lazy(() => import('./lich-nang-panel').then((m) => ({ default: m.LichNangPanel })));
const BatchesView = lazy(() => import('./cskh-view').then((m) => ({ default: m.BatchesView })));
const CustomersView = lazy(() => import('./cskh-view').then((m) => ({ default: m.CustomersView })));
const RepurchaseView = lazy(() => import('./cskh-view').then((m) => ({ default: m.RepurchaseView })));
const MonthlyView = lazy(() => import('./monthly-view').then((m) => ({ default: m.MonthlyView })));
const ShiftView = lazy(() => import('./shift-view').then((m) => ({ default: m.ShiftView })));
const CompareView = lazy(() => import('./compare-view').then((m) => ({ default: m.CompareView })));
const RawOrdersView = lazy(() => import('./raw-orders-view').then((m) => ({ default: m.RawOrdersView })));
const CustomersPage = lazy(() => import('./customers-view').then((m) => ({ default: m.CustomersPage })));
const PipelineView = lazy(() => import('./pipeline-view').then((m) => ({ default: m.PipelineView })));
const VanDonView = lazy(() => import('./van-don-view').then((m) => ({ default: m.VanDonView })));
const CenterView = lazy(() => import('./center-view').then((m) => ({ default: m.CenterView })));
const CallsView = lazy(() => import('./calls-view').then((m) => ({ default: m.CallsView })));
import { MetricChangesCard } from './metric-settings';
import { ThemMenu } from './them-menu';
import { useMediaQuery } from './use-media';
import { DangXemBar, DangXemOwner } from './dang-xem-bar';
import { boLocCua, type BoLoc } from '@/lib/shared/bo-loc-trang';
import { PRESETS, type PresetKey } from '@/lib/shared/periods';
import { SettingsHub, SettingsSectionHeader, sectionOf, useSettingsPills, type SettingsSection } from './settings-hub';
import { PageHeadMoi } from './trang-moi';
import { savedSettingsSection, useStayOnReload } from './stay-on-reload';
import { IdleLock, IdleLockOff, Watermark } from './idle-lock';
import { idleLockOff, idleLockPaused } from '@/lib/auth/idle-pause';
const TeamOverviewView = lazy(() => import('./team-overview-view').then((m) => ({ default: m.TeamOverviewView })));
const OriginView = lazy(() => import('./origin-view').then((m) => ({ default: m.OriginView })));
const CareView = lazy(() => import('./care-view').then((m) => ({ default: m.CareView })));
const CustomReportView = lazy(() => import('./custom-report-view').then((m) => ({ default: m.CustomReportView })));
const ProductsView = lazy(() => import('./products-view').then((m) => ({ default: m.ProductsView })));
const Customer360View = lazy(() => import('./customer360-view').then((m) => ({ default: m.Customer360View })));
const MktRoasView = lazy(() => import('./mkt-roas-view').then((m) => ({ default: m.MktRoasView })));
const UncountedView = lazy(() => import('./uncounted-view').then((m) => ({ default: m.UncountedView })));
const SaleAnalyticsView = lazy(() => import('./sale-analytics-view').then((m) => ({ default: m.SaleAnalyticsView })));
const SaleQualityView = lazy(() => import('./sale-quality-view').then((m) => ({ default: m.SaleQualityView })));
const CskhAnalyticsView = lazy(() => import('./cskh-analytics-view').then((m) => ({ default: m.CskhAnalyticsView })));
const CskhKpiView = lazy(() => import('./cskh-kpi-view').then((m) => ({ default: m.CskhKpiView })));
const SaleKpiView = lazy(() => import('./cskh-kpi-view').then((m) => ({ default: m.SaleKpiView })));
const TeamGroupsView = lazy(() => import('./team-groups-view').then((m) => ({ default: m.TeamGroupsView })));
const MarketingView = lazy(() => import('./marketing-view').then((m) => ({ default: m.MarketingView })));
const HrSyncPanel = lazy(() => import('./hr-sync-panel').then((m) => ({ default: m.HrSyncPanel })));
const MarketingTeamsPanel = lazy(() => import('./marketing-teams-panel').then((m) => ({ default: m.MarketingTeamsPanel })));
const TeamSheetPanel = lazy(() => import('./team-sheet-panel').then((m) => ({ default: m.TeamSheetPanel })));
const PermissionTreePanel = lazy(() => import('./permission-tree-panel').then((m) => ({ default: m.PermissionTreePanel })));
const AiAskView = lazy(() => import('./ai-ask-view').then((m) => ({ default: m.AiAskView })));
const DispatchView = lazy(() => import('./dispatch-view').then((m) => ({ default: m.DispatchView })));
const AuditView = lazy(() => import('./audit-view').then((m) => ({ default: m.AuditView })));
const ThoiQuenXemView = lazy(() => import('./thoi-quen-xem-view').then((m) => ({ default: m.ThoiQuenXemView })));
const CatalogPanel = lazy(() => import('./catalog-panel').then((m) => ({ default: m.CatalogPanel })));
const TargetsPanel = lazy(() => import('./targets-panel').then((m) => ({ default: m.TargetsPanel })));
const DeptPosKpiPanel = lazy(() => import('./kpi-dept-pos-panel').then((m) => ({ default: m.DeptPosKpiPanel })));
const HolidaysPanel = lazy(() => import('./kpi-dept-pos-panel').then((m) => ({ default: m.HolidaysPanel })));
const AlertPanel = lazy(() => import('./alert-panel').then((m) => ({ default: m.AlertPanel })));
const WatchPanel = lazy(() => import('./watch-panel').then((m) => ({ default: m.WatchPanel })));
import { clearSnapshots, setSnapshotScope, useRefreshStatus } from './use-api';
import { SkeletonKpis } from './ui-kit';
import { RefreshStick } from './stickman/slot';
import { AiBotGlyph } from './ai-bot';
import { ShellMoiNav } from './shell-moi';
import { OverviewMoiView } from './overview-moi-view';
import { LongWaitNote } from './long-wait';
import { usePeriod } from './period-store';
import { useViewLog } from './view-log-client';

const MentorView = lazy(() => import('./mentor-view').then((m) => ({ default: m.MentorView })));

type View = 'giao-viec' | 'giao-viec-chat' | 'giao-viec-hop' | 'giao-viec-zalo' | 'giao-viec-kpi' | 'giao-viec-bao-cao'
  | 'ai-ask'
  | 'mentor'
  | 'tasks'
  | 'returns'
  | 'growth'
  | 'ho-so'
  | 'luong'
  | 'center'
  | 'overview'
  | 'overview-moi'
  | 'dormant'
  | 'shift'
  | 'custom'
  | 'compare'
  | 'batches'
  | 'customers'
  | 'repurchase'
  | 'monthly'
  | 'pipeline'
  | 'van-don'
  | 'calls'
  | 'origin'
  | 'cskh-overview'
  | 'sale-overview'
  | 'care'
  | 'cskh-kpi'
  | 'sale-kpi'
  | 'sale-teams'
  | 'cskh-teams'
  | 'cskh-analytics'
  | 'sale-analytics'
  | 'sale-quality'
  | 'mkt-roas'
  | 'uncounted'
  | 'customer360'
  | 'products'
  | 'people'
  | 'person'
  | 'levels'
  | 'org'
  | 'marketing'
  | 'recruit'
  | 'security'
  | 'raw-orders'
  | 'audit'
  | 'thoi-quen-xem'
  | 'dispatch'
  | 'config';
/** Trang đã lọc được theo một team web nhân sự (?hrTeam=, 10/10/2026). Trang khác hiện dòng nhắc "chưa lọc được theo team". */
const UNIT_VIEWS: string[] = ['overview', 'sale-overview', 'cskh-overview', 'sale-teams', 'cskh-teams', 'van-don', 'marketing'];
type Preset = {
  id: string;
  title: string;
  config: {
    filters: Filters;
    metrics: string[];
    display: 'table' | 'chart';
    sort: string;
  };
  updatedAt: string;
};
type Alert = {
  enabled: boolean;
  threshold: number;
  minReceived: number;
  cooldownMinutes: number;
  shiftStart: string;
  shiftEnd: string;
  repeat: boolean;
  chatId: string;
  employeeIds: string[];
};
type Shop = {
  id: string;
  name: string;
  shopId: string;
  status: string;
  lastSyncAt: string | null;
  historyStart: string | null;
  lastError: string | null;
  invalidSavedId?: boolean;
};
type Connection = {
  status: 'missing_key' | 'verified' | 'api_error' | 'network_error';
  message: string;
  shops: { id: string; name: string }[];
};
type Inspection = {
  posId: string;
  totalOrders: number | null;
  earliestCreatedAt: string | null;
  sampledOrders: number;
  pageSizeProbe?: { requested: number; returned: number; reported: number | null; success: boolean };
  detailOrdersChecked?: number;
  detailConfirmationValueInHistory?: number;
  historyItemEvents?: number;
  historyItemShape?: string;
  historyItemFields?: string[];
  historyCoverage?: {
    itemSnapshotBeforeConfirmation: number;
    discountBeforeConfirmation: number;
    itemEventAfterConfirmation: number;
  };
  customersReadable?: boolean;
  totalCustomers?: number | null;
  sampledCustomers?: number;
  customerCoverage?: { phone: number; assignedUser: number; assignmentTime: number };
  customerFields?: string[];
  coverage: {
    phone: number;
    seller: number;
    sellerAssignmentTime: number;
    careAssignmentTime: number;
    statusHistory: number;
    firstConfirmationEvent: number;
    firstConfirmationValueInHistory: number;
  };
  orderFields?: string[];
  otherHistoryFields?: string[];
};
type RawSyncRow = {
  posId: string;
  records: number;
  earliestCreatedAt?: string | null;
  latestCreatedAt?: string | null;
  fetchedAt: string | null;
  withConfirmation: number;
  withSeller: number;
  withAssignmentTime: number;
  backfillCursor?: { month: string; page: number; pageSize?: number; completed?: boolean } | null;
};
type RawOrder = {
  orderId: string;
  phone: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  statusCode: number | null;
  sellerId: string | null;
  sellerAssignedAt: string | null;
  currentTotal: number | null;
  firstConfirmedAt: string | null;
};
type RawOrdersPage = {
  page: number;
  hasMore: boolean;
  orders: RawOrder[];
};
type LiveReport = {
  source: 'pancake_order_assignment_proxy';
  period: { start: string; end: string };
  updatedAt: string | null;
  summary: {
    received: number;
    closed: number;
    rate: number | null;
    hotOrders: number;
    currentConfirmedValue: number;
    activityOrders: number;
    activityCurrentValue: number;
  };
  employees: Array<{
    id: string;
    name: string;
    received: number;
    closed: number;
    rate: number | null;
    hotOrders: number;
    currentConfirmedValue: number;
    activityOrders: number;
    activityCurrentValue: number;
  }>;
  hours: Array<{ hour: string; orders: number }>;
  monthly: {
    deliveredOrders: number;
    deliveredRevenue: number;
    averageDeliveredValue: number | null;
    returnedOrders: number;
    returnedValue: number;
    cancelledOrders: number;
    statusRule: string;
  };
  coverage: {
    sourceOrders: number;
    withAssignment: number;
    withConfirmation: number;
    assignmentSource: string;
    valueSource: string;
  };
};
type AssignmentImportRow = {
  id: string;
  posId: string;
  phone: string;
  employeeId: string;
  assignedAt: string;
  batchId: string;
};
type AssignmentImportPreview = {
  fileName: string;
  rows: AssignmentImportRow[];
  errors: string[];
};
type Detail = {
  title: string;
  phones: string[];
  orders: Order[];
  months?: { month: string; orders: number; revenue: number }[];
  valueKind?: 'hot' | 'net';
};
// Tên trang ở lib/shared/page-list.ts (dùng chung cho đường dẫn và Ô Tìm mọi thứ); ở đây chỉ gắn biểu tượng.
const NAV_ICONS: Record<PageId, typeof Activity> = {
  mentor: UsersRound,
  returns: Undo2,
  growth: TrendingUp,
  'ho-so': IdCard,
  luong: Wallet,
  'ai-ask': AiBotGlyph as unknown as typeof Activity,
  center: LayoutDashboard,
  overview: BarChart3,
  shift: Activity,
  custom: BarChart3,
  compare: UsersRound,
  batches: Database,
  customers: UsersRound,
  repurchase: Activity,
  dormant: UsersRound,
  monthly: CalendarDays,
  pipeline: Truck,
  'van-don': Truck,
  calls: PhoneCall,
  origin: Megaphone,
  'cskh-overview': LayoutDashboard,
  'sale-overview': LayoutDashboard,
  care: UsersRound,
  'cskh-kpi': Settings2,
  'sale-kpi': Settings2,
  dispatch: Shuffle,
  'sale-teams': UsersRound,
  'cskh-teams': UsersRound,
  'cskh-analytics': Activity,
  'sale-analytics': Activity,
  'sale-quality': Activity,
  'mkt-roas': Megaphone,
  uncounted: UserX,
  customer360: UsersRound,
  products: Package,
  people: UsersRound,
  person: UsersRound,
  levels: Activity,
  org: Activity,
  marketing: Megaphone,
  recruit: UsersRound,
  'raw-orders': Database,
  'giao-viec': UsersRound,
  'giao-viec-chat': UsersRound,
  'giao-viec-hop': UsersRound,
  'giao-viec-zalo': UsersRound,
  'giao-viec-kpi': UsersRound,
  'giao-viec-bao-cao': UsersRound,
  config: Settings2,
  audit: ScrollText,
  'thoi-quen-xem': Eye,
  security: Settings2,
};
const navigation: { id: View; label: string; icon: typeof Activity }[] = [
  ...PAGE_LIST.map((p) => ({ id: p.id as View, label: p.label, icon: NAV_ICONS[p.id] })),
  // Tổng quan kiểu mới: chỉ có khi bật cờ THP_UI_MOI (bản demo giao diện, plan 2026-11-26-tong-quan-kieu-moi).
  { id: 'overview-moi', label: 'Tổng quan', icon: LayoutDashboard },
];
// Các bộ phận và nhóm tab lấy từ khung điều hướng chung.
type NavGroup = { title: string; ids: View[]; accent?: boolean; color: string; icon: typeof Activity; solo?: boolean; depts?: string[] };
const DEPT_ICONS: Record<string, typeof Activity> = { sale: UsersRound, cskh: HeartHandshake, mkt: Megaphone, 'van-don': Truck, khach: UserCheck, 'giao-viec': UsersRound, 'cai-dat': Settings2 };
// Trang riêng của Sale / CSKH (trang dùng chung với bộ phận khác như Lý do hoàn thì không tính): chọn bộ phận kia ở thanh trên thì chỉ tính người thuộc cả hai.
const DEPT_PAGE_KEYS = ['sale', 'cskh', 'mkt', 'van-don'];
const PAGE_DEPT = new Map<string, 'sale' | 'cskh'>(DEPT_LAYOUT.flatMap((d) => d.key === 'sale' || d.key === 'cskh'
  ? d.sections.flatMap((s) => s.tabs.map(([id]) => id)).filter((id) => DEPT_LAYOUT.filter((o) => o.sections.some((s) => s.tabs.some(([t]) => t === id))).length === 1).map((id) => [id, d.key as 'sale' | 'cskh'] as const)
  : []));
const deptViews = (keys: string[]) => DEPT_LAYOUT.filter((d) => keys.includes(d.key)).flatMap((d) => d.sections.flatMap((s) => s.tabs.map(([id]) => id as View)));
// Con người (nhân sự, cấp bậc, tổ chức & mục tiêu, tuyển dụng) đã chuyển sang web nhân sự từ 01/10/2026; mục menu dẫn sang đó.
const CRM_URL = 'https://crm.tonghopposmegatech.io.vn';
const CRM_VIEWS: Partial<Record<string, string>> = { people: 'performance', person: 'performance', org: 'performance', levels: 'performance', recruit: 'recruit' };
/** Nhóm một dòng trên menu mà có nhiều trang: hàng tab trên đầu trang như bộ phận (không đổi đường dẫn). */
const TAB_GROUPS: { title: string; ids: View[]; labels?: Partial<Record<View, string>> }[] = [
  // Tên tab ngắn để tên trang không lặp ba lần (menu, thanh trên, tab); Ctrl K vẫn tìm theo tên cũ (PAGE_LIST không đổi).
  { title: 'Điều hành', ids: ['center', 'overview', 'products'], labels: { center: 'Tổng thể', overview: 'Theo POS' } },
  { title: 'Báo cáo & AI', ids: ['monthly', 'custom', 'uncounted'] },
];
const NAV_GROUPS: NavGroup[] = [
  { title: 'Team của tôi', ids: ['mentor'], color: 'var(--primary)', icon: UsersRound, solo: true },
  // Khung mới G2 (anh Vũ ok 06/12/2026): menu ≤ 12 dòng. Tổng quan POS và Sản phẩm thành tab của Điều hành; Báo cáo & AI một dòng có tab.
  // Địa chỉ trang không đổi (các trang này không nằm trong DEPT_LAYOUT nên đường dẫn vẫn là /tong-quan-pos, /san-pham...).
  { title: 'Điều hành', ids: ['center', 'overview', 'products'], color: 'var(--primary)', icon: House, solo: true },
  { title: 'Bộ phận', ids: deptViews(['sale', 'cskh', 'mkt', 'van-don']), accent: true, color: 'var(--warn)', icon: UsersRound, depts: ['sale', 'cskh', 'mkt', 'van-don'] },
  // Mục Lương riêng (anh Vũ 30/11/2026: "lương riêng 1 bảng nhé, đừng dồn vào cskh và sale"): chỉ chủ hệ thống thấy (OWNER_VIEWS).
  { title: 'Lương', ids: ['luong'], color: 'var(--t-green)', icon: Wallet, solo: true },
  // Data được cấp tạm ẩn khỏi menu (25/09/2026: chưa cần); trang vẫn còn, mở lại bằng cách thêm 'batches' vào tab của Sale.
  { title: 'Khách hàng', ids: deptViews(['khach']), depts: ['khach'], color: 'var(--t-teal)', icon: UserCheck },
  { title: 'Báo cáo & AI', ids: ['monthly', 'custom', 'uncounted'], color: 'var(--t-orange)', icon: Sparkles, solo: true },
  { title: 'Giao việc', ids: deptViews(['giao-viec']), depts: ['giao-viec'], color: 'var(--primary)', icon: UsersRound },
  { title: 'Hệ thống', ids: deptViews(['cai-dat']), depts: ['cai-dat'], color: 'var(--ink-3)', icon: ShieldCheck },
];
const vi = new Intl.NumberFormat('vi-VN');
const money = (n: number) => `${vi.format(Math.round(n))} ₫`;
const pct = (n: number | null) =>
  n === null ? 'Chưa có dữ liệu' : `${n.toFixed(1).replace('.', ',')}%`;
const dateText = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date(iso))
    : 'Chưa có';
const dateTimeText = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date(iso))
    : '—';
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
const startOfMonth = (day: string) => `${day.slice(0, 7)}-01`;
const priorMonth = (day: string) => {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};
const defaultAlert: Alert = {
  enabled: false,
  threshold: 40,
  minReceived: 20,
  cooldownMinutes: 60,
  shiftStart: '08:00',
  shiftEnd: '12:00',
  repeat: false,
  chatId: '',
  employeeIds: [],
};
const emptyData: Dataset = {
  assignments: [], orders: [], customers: [], updatedAt: null,
  mode: 'empty', historyStart: null,
};
const metricOptions = [
  ['received', 'Số đã nhận'],
  ['closed', 'Số đã chốt'],
  ['rate', 'Tỷ lệ chốt nóng'],
  ['hotOrders', 'Số đơn chốt nóng'],
  ['hotValue', 'Giá trị chốt nóng'],
  ['deliveredRevenue', 'Doanh thu giao thành công'],
  ['repeatCustomers', 'Khách mua lại'],
  ['managedCustomers', 'Khách đang phụ trách'],
] as const;
const metricValue = (key: string, s: ReturnType<typeof reportScope>) =>
  key === 'rate'
    ? pct(s.rate)
    : key === 'hotValue' || key === 'deliveredRevenue'
      ? money(s[key])
      : vi.format(Number(s[key as keyof typeof s] ?? 0));
const liveMetricNumber = (key: string, employee: LiveReport['employees'][number]) =>
  key === 'received' ? employee.received
    : key === 'closed' ? employee.closed
      : key === 'rate' ? employee.rate ?? -1
        : key === 'hotOrders' ? employee.hotOrders
          : key === 'hotValue' ? employee.currentConfirmedValue
            : null;
const liveMetricValue = (key: string, employee: LiveReport['employees'][number]) => {
  const value = liveMetricNumber(key, employee);
  if (value === null) return 'Chưa tính';
  if (key === 'rate') return pct(employee.rate);
  if (key === 'hotValue') return money(value);
  return vi.format(value);
};
// Nhãn và định dạng số (vi-VN) cho tooltip biểu đồ Báo cáo tùy chỉnh theo chỉ số đang sắp xếp.
const metricLabel = (key: string) => metricOptions.find(([k]) => k === key)?.[1] ?? 'Giá trị';
const metricText = (key: string, value: number) => key === 'rate' ? (value < 0 ? 'Chưa tính' : pct(value)) : key === 'hotValue' || key === 'deliveredRevenue' ? money(value) : vi.format(value);

const parseCsv = (text: string) => {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell.trim()); cell = ''; }
    else if (char === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (char !== '\r') cell += char;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((values) => values.some(Boolean));
};
const normalizeHeader = (value: string) => value.trim().toLowerCase()
  .replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const assignmentHeader = (value: string) => {
  const key = normalizeHeader(value.replace(/^\uFEFF/, ''));
  const aliases: Record<string, string> = {
    pos: 'pos_id', pos_id: 'pos_id', cua_hang: 'pos_id',
    phone: 'phone', so_dien_thoai: 'phone', sdt: 'phone',
    employee_id: 'employee_id', nhan_vien: 'employee_id', nhan_vien_nhan: 'employee_id',
    assigned_at: 'assigned_at', thoi_diem_cap: 'assigned_at', ngay_gio_cap: 'assigned_at',
    batch_id: 'batch_id', ma_dot: 'batch_id', dot_cap: 'batch_id',
  };
  return aliases[key] ?? key;
};
const assignmentDate = (value: string) => {
  const source = value.trim();
  const viDate = source.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (viDate) {
    const [, d, m, y, h, min, sec = '00'] = viDate;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${min}:${sec}+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?$/.test(source)) {
    const normalized = source.replace(' ', 'T');
    return /(?:Z|[+-]\d{2}:?\d{2})$/.test(normalized) ? normalized : `${normalized}${normalized.length === 16 ? ':00' : ''}+07:00`;
  }
  return null;
};
const assignmentPosId = (value: string) => {
  const key = normalizeHeader(value);
  return POS.find((pos) => pos.id === value.trim() || normalizeHeader(pos.name) === key)?.id ?? null;
};
const previewAssignmentCsv = (text: string, fileName: string): AssignmentImportPreview => {
  const records = parseCsv(text);
  if (!records.length) return { fileName, rows: [], errors: ['Tệp trống.'] };
  const headers = records[0].map(assignmentHeader);
  const required = ['pos_id', 'phone', 'employee_id', 'assigned_at', 'batch_id'];
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) return { fileName, rows: [], errors: [`Thiếu cột: ${missing.join(', ')}.`] };
  const rows: AssignmentImportRow[] = [], errors: string[] = [];
  records.slice(1).forEach((values, index) => {
    const data = Object.fromEntries(headers.map((header, column) => [header, values[column]?.trim() ?? '']));
    const posId = assignmentPosId(data.pos_id), assignedAt = assignmentDate(data.assigned_at);
    const phone = data.phone.replace(/[^0-9+]/g, '');
    if (!posId || !phone || !data.employee_id || !assignedAt || !data.batch_id) {
      errors.push(`Dòng ${index + 2}: POS, số điện thoại, nhân viên, thời điểm cấp hoặc mã đợt chưa hợp lệ.`);
      return;
    }
    rows.push({
      id: `${data.batch_id}:${data.employee_id}:${phone}:${assignedAt}`,
      posId, phone, employeeId: data.employee_id, assignedAt, batchId: data.batch_id,
    });
  });
  if (rows.length > 10000) errors.unshift('Tệp vượt 10.000 dòng; hãy chia nhỏ trước khi nhập.');
  return { fileName, rows: rows.slice(0, 10000), errors: errors.slice(0, 100) };
};

function MultiFilter({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: { id: string; name: string }[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="min-w-36 justify-between"
          />
        }
      >
        {label}
        {selected.length ? ` (${selected.length})` : ''}
        <SlidersHorizontal size={15} />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 overflow-y-auto p-3">
        <p className="mb-2 px-1 text-xs font-semibold text-ink-3">
          {label}
        </p>
        <button
          className="mb-2 text-sm font-medium text-primary"
          onClick={() => onChange([])}
        >
          Chọn tất cả
        </button>
        {options.map((o) => (
          <label
            key={o.id}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-2 hover:bg-surface-2"
          >
            <Checkbox
              checked={selected.includes(o.id)}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...selected, o.id]
                    : selected.filter((id) => id !== o.id),
                )
              }
            />
            <span className="text-sm">{o.name}</span>
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
type NavItem = { id: View; label: string; icon: typeof Activity; match?: View[]; deptKey?: string };
type NavCounts = Partial<Record<View, { value: number; hot?: boolean; title: string }>>;
/** Menu trái theo nhóm: thanh lime cố định ở mục đang chọn, viên hover chạy theo con trỏ, nhóm gập/mở (nhớ theo trình duyệt), CSKH luôn mở. */
function SidebarNav({ groups, view, activeDept, onSelect, navOpen, onToggleGroup, counts }: {
  groups: { title: string; items: NavItem[]; accent?: boolean; color: string; icon: typeof Activity; solo?: boolean }[]; view: View; activeDept: string | undefined; onSelect: (id: View, deptKey?: string) => void;
  navOpen: Record<string, boolean>; onToggleGroup: (title: string) => void; counts: NavCounts;
}) {
  const { setOpenMobile } = useSidebar();
  const root = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const hov = useRef<HTMLSpanElement>(null);
  // Thanh lime: đo vị trí mục đang chọn so với khung menu (không phụ thuộc cuộn), đo lại khi đổi trang / gập nhóm / đổi cỡ.
  const place = useCallback(() => {
    const r = root.current, bar = ind.current; if (!r || !bar) return;
    const item = r.querySelector<HTMLElement>('.nav-item.is-active');
    if (!item) { r.classList.remove('has-ind'); return; }
    const a = r.getBoundingClientRect(), b = item.getBoundingClientRect();
    bar.style.top = `${b.top - a.top}px`; bar.style.height = `${b.height}px`;
    r.classList.add('has-ind');
  }, []);
  useLayoutEffect(place, [view, navOpen, groups, place]);
  useEffect(() => {
    const r = root.current; if (!r || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place); ro.observe(r);
    document.fonts?.ready.then(place).catch(() => undefined);
    return () => ro.disconnect();
  }, [place]);
  const hideHov = () => hov.current?.classList.remove('on');
  const moveHov = (e: ReactMouseEvent<HTMLDivElement>) => {
    const r = root.current, pill = hov.current; if (!r || !pill) return;
    const item = (e.target as HTMLElement).closest<HTMLElement>('.nav-item');
    if (!item || item.classList.contains('is-active')) { hideHov(); return; }
    const a = r.getBoundingClientRect(), b = item.getBoundingClientRect();
    pill.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px)`;
    pill.style.width = `${b.width}px`; pill.style.height = `${b.height}px`;
    pill.classList.add('on');
  };
  return (
    <div ref={root} className="nav-root" onMouseOver={moveHov} onMouseLeave={hideHov} onFocus={hideHov}>
      <span ref={ind} className="nav-ind" aria-hidden="true" />
      <span ref={hov} className="nav-hov" aria-hidden="true" />
      {groups.map((g) => {
        const open = g.solo || g.accent || (navOpen[g.title] ?? true);
        const listId = `nav-${g.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}`;
        const chip = <span className="mod-chip" style={{ background: g.color }} aria-hidden="true"><g.icon size={11} strokeWidth={2.2} /></span>;
        if (g.solo) {
          const n = g.items[0];
          return (
            <div key={g.title} className="nav-group mb-2">
              <button type="button" className={`nav-item nav-solo ${(n.match ? n.match.includes(view) : view === n.id) ? 'is-active' : ''}`} aria-current={(n.match ? n.match.includes(view) : view === n.id) ? 'page' : undefined}
                onClick={() => { onSelect(n.id, n.deptKey); setOpenMobile(false); }}>{chip}<span>{n.label}</span></button>
            </div>
          );
        }
        return (
          <div key={g.title} className={`nav-group mb-2 ${g.accent ? 'accent' : ''}`}>
            {g.accent
              ? <div className="nav-title"><span className="flex min-w-0 items-center gap-2">{chip}<span className="truncate">{g.title}</span></span></div>
              : (
                <button type="button" className="nav-title" aria-expanded={open} aria-controls={listId} onClick={() => onToggleGroup(g.title)}>
                  <span className="flex min-w-0 items-center gap-2">{chip}<span className="truncate">{g.title}</span></span><ChevronDown size={13} className="chev" aria-hidden="true" />
                </button>
              )}
            {open && (
              <ul id={listId} className="m-0 flex list-none flex-col gap-px p-0">
                {g.items.map((n) => {
                  const c = n.match ? (n.match.includes('tasks') ? counts.tasks : undefined) : counts[n.id];
                  const on = n.deptKey ? n.deptKey === activeDept : view === n.id || !!n.match?.includes(view);
                  return (
                    <li key={n.deptKey ?? n.id}>
                      <button type="button" className={`nav-item ${on ? 'is-active' : ''}`} aria-current={on ? 'page' : undefined}
                        onClick={() => { onSelect(n.id, n.deptKey); setOpenMobile(false); }}>
                        <n.icon size={15} aria-hidden="true" /><span>{n.label}</span>
                        {c && c.value > 0 && <span className={`cnt ${c.hot ? 'hot' : ''}`} title={c.title}>{vi.format(c.value)}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
/** Nút đóng ngăn kéo menu trên điện thoại (Sheet của sidebar ẩn nút mặc định). */
function DrawerClose() {
  const { setOpenMobile, isMobile } = useSidebar();
  if (!isMobile) return null;
  return <button type="button" aria-label="Đóng menu" onClick={() => setOpenMobile(false)} className="ml-auto grid size-8 place-items-center rounded-lg text-sb-ink-2 transition-colors duration-[var(--dur)] hover:bg-sb-accent hover:text-white focus-visible:outline-2 focus-visible:outline-lime"><X size={16} /></button>;
}
/** Khung trạng thái cuối sidebar: đếm POS đồng bộ tốt / lỗi, bấm mở Cấu hình & kết nối. */
function SidebarStatus({ good, bad, sub, onOpen }: { good: number; bad: { name: string; reason: string }[]; sub: string; onOpen?: () => void }) {
  const { setOpenMobile } = useSidebar();
  const tone = bad.length === 0 ? 'bg-good' : bad.length >= 3 ? 'bg-bad' : 'bg-warn';
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag type={onOpen ? 'button' : undefined} onClick={onOpen ? () => { onOpen(); setOpenMobile(false); } : undefined}
      title={bad.length ? `Cần xem: ${bad.map((b) => `${b.name} (${b.reason})`).join(', ')}` : 'Mọi POS đã kết nối đều đồng bộ trong 15 phút qua'}
      className={`block w-full rounded-xl bg-sb-box p-3.5 text-left text-[12.5px] text-sb-ink transition-colors duration-[var(--dur)] ${onOpen ? 'hover:bg-sb-accent focus-visible:outline-2 focus-visible:outline-lime' : ''}`}>
      <span className="flex items-center gap-2 font-medium"><span className={`inline-block size-[7px] rounded-full ${tone}`} aria-hidden="true" />{good}/{POS.length} POS đang hoạt động</span>
      <span className="mt-0.5 block text-[11px] text-sb-ink-2">{bad.length ? `Cần xem: ${bad.map((b) => b.name).join(', ')}` : sub}</span>
    </Tag>
  );
}
const TABS: [View, string, typeof Activity][] = [['center', 'Điều hành', LayoutDashboard], ['overview', 'Doanh thu', BarChart3], ['shift', 'Trong ngày', Activity], ['customers', 'Khách', UsersRound]];
/** Thanh tab dưới cùng trên điện thoại; "Thêm" mở ngăn kéo menu (state openMobile của SidebarProvider). Chỉ hiện trang người xem có quyền. */
function MobileTabBar({ view, onSelect, can }: { view: View; onSelect: (v: View) => void; can: (id: string) => boolean }) {
  const { setOpenMobile } = useSidebar();
  return (
    <nav className="tabbar md:hidden" aria-label="Điều hướng nhanh">
      {TABS.filter(([id]) => can(id)).map(([id, label, Icon]) => (
        <button key={id} type="button" onClick={() => onSelect(id)} aria-current={view === id ? 'page' : undefined} className={`tab ${view === id ? 'is-active' : ''}`}><Icon size={20} aria-hidden="true" />{label}</button>
      ))}
      <button type="button" onClick={() => setOpenMobile(true)} className="tab" aria-label="Mở menu đầy đủ"><Menu size={20} aria-hidden="true" />Thêm</button>
    </nav>
  );
}
function Surface({
  title,
  description,
  children,
  action,
  className = '',
  id,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  /** id DOM để ô Tìm mọi thứ cuộn tới (lib/shared/khoi-trang.ts). */
  id?: string;
}) {
  return (
    <section id={id} className={`card min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4 max-sm:px-4">
        <div className="min-w-0">
          <h2 data-ui="surface-title" className="display text-xl font-semibold tracking-[-.02em] text-ink">{title}</h2>
          {description && (
            <p className="mt-0.5 text-[12.5px] text-ink-3">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div className="p-5 max-sm:p-4">{children}</div>
    </section>
  );
}
installApiFetch();

/** uiMoi: cờ THP_UI_MOI (máy chủ đọc, app/page.tsx truyền xuống). Tắt thì giao diện y như cũ. */
/** snapshotAt: giờ chụp số liệu của bản chỉ xem (THP_SNAPSHOT_AT, app/page.tsx); không có thì không hiện dòng giờ chụp. */
export default function Dashboard({ user, initialView, initialPath, demo = false, uiMoi = false, snapshotAt = null }: { user: SessionUser; initialView?: string; initialPath?: string; demo?: boolean; uiMoi?: boolean; snapshotAt?: string | null }) {
  const [workBoss, setWorkBoss] = useState(false);
  useEffect(() => { let live = true; fetch('/api/giao-viec/me', { cache: 'no-store' }).then(r => r.json() as Promise<{ boss?: boolean }>).then(d => { if (live) setWorkBoss(d.boss === true); }).catch(() => {}); return () => { live = false; }; }, []);
  // KPI team: chủ hệ thống đặt; leader / mentor / giám đốc xem KPI team mình cầm (05/11/2026). Các tab Giao việc khác theo người được giao việc.
  // Trang nhân sự (people, person, org, levels, recruit) ở web nhân sự: bản demo không có web đó nên ô tìm không đưa ra (G1b bước 3, 06/12/2026).
  const canNavigate = useCallback((id: string) => demo && id in CRM_VIEWS ? false : id === 'giao-viec-kpi' ? workBoss || ['director', 'lead', 'mentor'].includes(user.role) : id.startsWith('giao-viec') ? workBoss : canView(user, id), [workBoss, user, demo]);
  setSnapshotScope(user.userId);
  // Trang mở thẳng bằng ?view= chỉ biết ở trình duyệt: phần phụ thuộc trang hiện tại ngoài Suspense (thanh tab bộ phận) vẽ sau khi gắn để khớp HTML máy chủ.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  // Cờ bo góc biểu đồ (barRadius, ui-kit): đặt ngay khi vẽ để biểu đồ lần đầu đã đúng kiểu; cùng giá trị nên gọi lại không sao.
  setUiMoiCharts(uiMoi);
  // Giao diện mới đợt 3: khung nổi (Dialog, Sheet, Popover, Select, Menu) portal ra <body>, nằm ngoài .ui-moi; gắn cờ ở <html> để globals.css phủ được. Cờ tắt thì không gắn.
  useEffect(() => { if (!uiMoi) return; const root = document.documentElement; root.classList.add('ui-moi-root'); return () => root.classList.remove('ui-moi-root'); }, [uiMoi]);
  // App iOS mở thẳng một trang qua ?view=…; trang không có quyền sẽ về Điều khiển trung tâm như thường.
  // Mỗi trang có đường dẫn như thư mục (anh Vũ 04/12/2026), ví dụ /giao-viec/cai-dat-bao-cao: mở thẳng, F5, Quay lại đều đúng trang.
  // Link cũ ?view=… và #… vẫn chạy (đường dẫn trống hoặc lạ thì đọc như trước).
  const [startRoute] = useState(() => { const p = typeof window === 'undefined' ? initialPath : window.location.pathname; return p ? routeOfPath(p) : undefined; });
  const [view, setView] = useState<View>(() => {
    const fromPath = startRoute && (startRoute.view.startsWith('giao-viec') || canView(user, startRoute.view)) ? startRoute.view : undefined;
    const v = fromPath ?? (typeof window === 'undefined' ? initialView : new URLSearchParams(window.location.search).get('view'));
    if (user.role === 'mentor' && !user.teamScope) return v === 'security' ? v : 'mentor';
    if (v === 'overview-moi' && !uiMoi) return 'center';
    if (!v && uiMoi && canView(user, 'overview-moi')) return 'overview-moi';
    return v && navigation.some((n) => n.id === v) && !(v in CRM_VIEWS) ? (v as View) : 'center';
  });
  setPageDept(PAGE_DEPT.get(view) ?? null);
  // Mở thẳng đường dẫn trang nhân sự (vd /nhan-su): chuyển sang trang đó trên web nhân sự, không rơi về Điều hành (G1b bước 3).
  useEffect(() => {
    if (!demo && startRoute && startRoute.view in CRM_VIEWS && canView(user, startRoute.view)) window.location.replace(`${CRM_URL}/?view=${CRM_VIEWS[startRoute.view]}`);
  }, [demo, startRoute, user]);
  // Bấm tên ở bảng nào cũng sang trang Hồ sơ nhân sự (anh Vũ 09/11/2026); chỉ chủ hệ thống. Nhớ trang cũ cho nút Quay lại.
  const profileOn = canView(user, 'ho-so');
  useLayoutEffect(() => { setProfileEnabled(profileOn); }, [profileOn]);
  const profileTarget = useSyncExternalStore(subscribeStaffProfile, currentStaffProfile, () => null);
  const [profileBack, setProfileBack] = useState<View | null>(null);
  const lastProfileAt = useRef(profileTarget?.at ?? 0);
  useEffect(() => {
    if (!profileTarget || profileTarget.at === lastProfileAt.current) return;
    lastProfileAt.current = profileTarget.at;
    if (view !== 'ho-so') { setProfileBack(view); setView('ho-so'); window.scrollTo({ top: 0 }); }
  }, [profileTarget, view]);
  const [openDept, setOpenDept] = useState<string | undefined>(() => startRoute?.dept);
  const deptOf = (v: View) => firstDeptOf(v, openDept);
  const activeDept = deptOf(view)?.key;
  useEffect(() => {
    const readHash = () => {
      const id = window.location.hash.slice(1);
      if (navigation.some((n) => n.id === id) && !(id in CRM_VIEWS) && canView(user, id) && (id !== 'overview-moi' || uiMoi)) setView(id as View);
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, [user, uiMoi]);
  // Đổi trang thì đổi đường dẫn trên thanh địa chỉ (lần đầu thay tại chỗ, bỏ ?view= cũ; các lần sau thêm vào lịch sử để nút Quay lại đi đúng trang).
  const firstSync = useRef(true);
  // Mở tới một khối (ô Tìm mọi thứ đợt 2): đường dẫn mới mang #ma-khoi để F5 và dán link vẫn tới đúng khối.
  const pendingHash = useRef<string | null>(null);
  useEffect(() => {
    const r = routeOf(view, activeDept);
    if (!r) return;
    const url = new URL(window.location.href), had = url.searchParams.has('view');
    url.searchParams.delete('view');
    if (firstSync.current) {
      firstSync.current = false;
      if (url.pathname !== r.path || had) { url.pathname = r.path; window.history.replaceState(window.history.state, '', url); }
      return;
    }
    if (url.pathname !== r.path) { url.pathname = r.path; url.hash = pendingHash.current ?? ''; window.history.pushState(null, '', url); }
    pendingHash.current = null;
  }, [view, activeDept]);
  useEffect(() => {
    const onPop = () => {
      const r = routeOfPath(window.location.pathname);
      if (!r || !(r.view.startsWith('giao-viec') || canView(user, r.view)) || r.view in CRM_VIEWS) return;
      setOpenDept(r.dept); setView(r.view as View);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [user]);
  // Ô Tìm mọi thứ: Ctrl K / ⌘K hoặc "/" ở mọi trang, hay bấm ô Tìm ở thanh trên.
  const [findOpen, setFindOpen] = useState(false);
  useFindEverythingKey(() => setFindOpen(true));
  // Vai trò bắt buộc 2 lớp mà chưa bật: chỉ được vào trang Bảo mật cho tới khi bật xong.
  const gated = user.mfaRequired && !user.mfaEnabled && view !== 'security';
  // Báo trang vừa mở cho nhật ký hoạt động (một dòng mỗi lần đổi trang).
  useEffect(() => { if (gated || user.role === 'mentor' && !user.teamScope) return; void fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ view }), keepalive: true }).catch(() => undefined); }, [view, gated, user.role, user.teamScope]);
  // Con vật chờ tải: mỗi lần mở trang (kể cả quay lại trang cũ) bốc con mới.
  useEffect(() => { noteCritterPage(view); }, [view]);
  const [searchQuery, setSearchQuery] = useState('');
  const team = useTeamChoice();
  const selectedUnit = useHrUnit();
  const hrUnit = selectedUnit?.branchOnly ? null : selectedUnit;
  const mktLens = useMktTeam();
  const branch = useBranch();
  // Sổ lượt xem (sổ đêm bước 2): lượt mở trang kèm bộ lọc, đổi bộ lọc, thông số bấm / nhìn. Cùng điều kiện với nhật ký hoạt động.
  const logPeriod = usePeriod();
  const [logPos] = usePosIds();
  useViewLog(view, {
    period: logPeriod.preset === 'custom' ? `${logPeriod.start}..${logPeriod.end}` : logPeriod.preset,
    posIds: logPos,
    team: hrUnit && hrUnit.id.length <= 80 ? `${team}:${hrUnit.id}` : team,
    dept: activeDept ?? '',
  }, !(gated || user.role === 'mentor' && !user.teamScope));
  // Chế độ trình chiếu: toàn màn hình, ẩn khung, phóng chữ; ← → chuyển trang báo cáo, Esc thoát.
  const [presenting, setPresenting] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Toàn màn hình là bất đồng bộ: theo dõi fullscreenchange để nút "Toàn màn hình" ẩn đúng lúc (đọc DOM trong lúc render thì không cập nhật).
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    onFs();
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const motionOn = useMotionOK();
  const PRESENT_VIEWS: View[] = ['center', 'overview', 'shift', 'marketing', 'compare', 'pipeline', 'batches', 'customers', 'repurchase', 'dormant', 'monthly'];
  const startPresenting = () => {
    setPresenting(true); setSidebarOpen(false);
    if (!PRESENT_VIEWS.includes(view)) setView('center');
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const stopPresenting = () => {
    setPresenting(false); setSidebarOpen(true);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  };
  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || (e.target as HTMLElement | null)?.isContentEditable) return;
      const i = PRESENT_VIEWS.indexOf(view);
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); setView(PRESENT_VIEWS[(i + 1) % PRESENT_VIEWS.length]); window.scrollTo({ top: 0 }); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); setView(PRESENT_VIEWS[(i - 1 + PRESENT_VIEWS.length) % PRESENT_VIEWS.length]); window.scrollTo({ top: 0 }); }
      else if (e.key === 'Escape') stopPresenting();
    };
    const onFs = () => { if (!document.fullscreenElement) stopPresenting(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, view]);
  // Nhóm menu đang mở (nhớ theo trình duyệt) và số nhanh của nhóm CSKH.
  // Khởi tạo rỗng để HTML máy chủ và lần render đầu trên máy khách giống nhau (tránh lỗi hydration); đọc localStorage sau khi mount.
  const [navOpen, setNavOpen] = useState<Record<string, boolean>>({});
  const navHydrated = useRef(false);
  useEffect(() => { try { setNavOpen(JSON.parse(localStorage.getItem('thp_nav_open') ?? '{}')); } catch { /* bỏ qua */ } navHydrated.current = true; }, []);
  useEffect(() => { if (!navHydrated.current) return; try { localStorage.setItem('thp_nav_open', JSON.stringify(navOpen)); } catch { /* bỏ qua */ } }, [navOpen]);
  useEffect(() => watchSystemTheme(), []);
  // Phạm vi xem của tài khoản: POS và nhóm bị khóa theo quyền; trang không được cấp thì chuyển về trang đầu tiên được cấp.
  // Mentor / Leader (Cài đặt → Team): khóa theo bộ phận của team phụ trách.
  const lockedTeam = user.teamScope && user.teamScope.dept !== 'all' ? user.teamScope.dept : user.team;
  useEffect(() => {
    setScope({ posIds: user.posIds, team: lockedTeam });
    if (lockedTeam !== 'all') setTeam(lockedTeam);
  }, [user.posIds, lockedTeam]);
  // Nút Tất cả / Sale / CSKH chỉ ở trang chung (Tổng quan…); vào riêng Sale, CSKH, Marketing, Vận đơn thì ẩn nút và bỏ lựa chọn,
  // trang tự tính theo bộ phận của nó (anh Vũ 04/11/2026: "khi tôi ấn vào bộ phận sale riêng, thì bỏ cái đó đi").
  const deptPage = !!activeDept && DEPT_PAGE_KEYS.includes(activeDept);
  // Hàng "Đang xem" (khung mới G2): trang khai bộ lọc nào ở lib/shared/bo-loc-trang.ts thì hàng giữ bộ lọc đó, ô chọn trong trang tự ẩn.
  const barFilters = boLocCua(view);
  // Màn hình TV của Điều hành chỉ có ở màn từ 1280px (center-view.tsx).
  const tvRoom = useMediaQuery('(min-width: 1280px)');
  const barOn = !presenting && user.role !== 'mentor' && barFilters.length > 0;
  const barKey = barOn ? barFilters.join(',') : '';
  const barOwns = useMemo(() => new Set<BoLoc>(barKey ? (barKey.split(',') as BoLoc[]) : []), [barKey]);
  useEffect(() => { if (deptPage && lockedTeam === 'all' && !hrUnit && team !== 'all') setTeam('all'); }, [deptPage, view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!canView(user, view)) {
      const first = NAV_GROUPS.flatMap((g) => g.ids).find((id) => canView(user, id));
      if (first) setView(first);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const [cskhBadge, setCskhBadge] = useState<{ callsToday: number; over20: number } | null>(null);
  // Số trên menu CSKH theo POS đang chọn (quy tắc POS, anh Vũ 12/11/2026).
  const [badgePos] = usePosIds();
  const badgePosKey = badgePos.join(',');
  useEffect(() => {
    if (user.role === 'mentor' && !user.teamScope) return;
    const tick = () => {
      void fetch(`/api/reports/cskh-badge?posIds=${encodeURIComponent(badgePosKey)}`, { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<{ callsToday: number; over20: number }> : null).then((b) => { if (b) setCskhBadge(b); }).catch(() => undefined); };
    // Tab ẩn thì không hỏi (A4, 09/12/2026); hiện lại sau hơn 2 phút thì hỏi ngay một lần.
    let last = Date.now();
    const visibleTick = () => { if (document.visibilityState === 'visible' && Date.now() - last >= 120000) { last = Date.now(); tick(); } };
    tick(); const t = setInterval(visibleTick, 120000); document.addEventListener('visibilitychange', visibleTick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visibleTick); };
  }, [user.role, user.teamScope, badgePosKey]);
  const [data, setData] = useState<Dataset>(emptyData);
  const [filters, setFilters] = useState<Filters>(() => ({
    start: today(),
    end: today(),
    posIds: [],
    employeeIds: [],
    productIds: [],
  }));
  const [period, setPeriod] = useState('today');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [customerDetail, setCustomerDetail] = useState<
    ReturnType<typeof customerProfiles>[number] | null
  >(null);
  const [search, setSearch] = useState('');
  const [dormant, setDormant] = useState('Tất cả');
  const [metrics, setMetrics] = useState<string[]>([
    'received',
    'closed',
    'rate',
    'hotOrders',
    'hotValue',
  ]);
  const [display, setDisplay] = useState<'table' | 'chart'>('table');
  const [sort, setSort] = useState('closed');
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [alert, setAlert] = useState<Alert>(defaultAlert);
  const [shops, setShops] = useState<Shop[]>(
    POS.map((p) => ({
      ...p,
      shopId: '',
      status: 'pending',
      lastSyncAt: null,
      historyStart: null,
      lastError: null,
    })),
  );
  // Thông báo trong trang: thành công tự tắt sau 6 giây, lỗi đứng lại tới khi bấm đóng.
  const [message, setMessage] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const notify = (text: string, kind: 'ok' | 'error' = 'ok') => setMessage({ text, kind });
  useEffect(() => {
    if (!message || message.kind !== 'ok') return;
    const t = window.setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(t);
  }, [message]);
  const [dataWarning, setDataWarning] = useState('');
  const [connection, setConnection] = useState<Connection | null>(null);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [inspections, setInspections] = useState<Record<string, Inspection>>({});
  const [inspectingPos, setInspectingPos] = useState<string | null>(null);
  const [rawSync, setRawSync] = useState<Record<string, RawSyncRow>>({});
  const [rawPosId, setRawPosId] = useState<string>('bio-nano');
  const [rawStart, setRawStart] = useState('');
  const [rawEnd, setRawEnd] = useState('');
  const [rawPage, setRawPage] = useState(1);
  const [rawRefresh, setRawRefresh] = useState(0);
  const [rawOrders, setRawOrders] = useState<RawOrdersPage | null>(null);
  const [rawOrdersLoading, setRawOrdersLoading] = useState(false);
  const [rawOrdersError, setRawOrdersError] = useState('');
  const [autoSyncing, setAutoSyncing] = useState(false);
  const [lastAutoSyncAt, setLastAutoSyncAt] = useState<string | null>(null);
  const autoSyncActive = useRef(false);
  const backfillActive = useRef(false);
  const [assignmentPreview, setAssignmentPreview] = useState<AssignmentImportPreview | null>(null);
  const [importingAssignments, setImportingAssignments] = useState(false);
  const [assignmentImportMessage, setAssignmentImportMessage] = useState('');
  const [syncingPos, setSyncingPos] = useState<string | null>(null);
  const [backfillingPos, setBackfillingPos] = useState<string | null>(null);
  const [backfillCount, setBackfillCount] = useState(0);
  const backfillStop = useRef(false);
  const [stoppingBackfill, setStoppingBackfill] = useState(false);

  // Vỏ web chỉ cần giờ đồng bộ: bản nhẹ (07/12/2026). Số đếm đơn nguồn chỉ trang Cài đặt hiện, nên chỉ ở đó mới lấy bản đủ;
  // bản nhẹ gộp vào số đếm đã có, không xoá.
  const viewRef = useRef(view);
  viewRef.current = view;
  const refreshRawSync = async () => {
    try {
      const full = viewRef.current === 'config';
      const response = await fetch(full ? '/api/sync/pos' : '/api/sync/pos?lite=1', { cache: 'no-store' });
      if (!response.ok) return;
      const rows = await response.json() as RawSyncRow[];
      setRawSync((prev) => Object.fromEntries(rows.map((r) => [r.posId, { ...prev[r.posId], ...r }])));
    } catch { /* The source warehouse may not yet be available. */ }
  };
  const syncRecentAll = async (manual = false) => {
    if (autoSyncActive.current || backfillActive.current) return;
    autoSyncActive.current = true;
    setAutoSyncing(true);
    let updated = 0, failed = 0;
    try {
      for (const pos of POS) {
        try {
          const response = await fetch('/api/sync/pos', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ posId: pos.id, action: 'recent' }),
          });
          if (!response.ok) throw new Error();
          updated++;
        } catch { failed++; }
      }
      await refreshRawSync();
      const completedAt = new Date().toISOString();
      setLastAutoSyncAt(completedAt);
      setRawRefresh((value) => value + 1);
      if (manual) {
        if (failed) notify(`Đã cập nhật ${updated}/${POS.length} POS; ${failed} POS chưa phản hồi và sẽ thử lại sau 5 phút.`, 'error');
        else toast(`Đã cập nhật số liệu từ ${updated} POS`);
      }
    } finally {
      autoSyncActive.current = false;
      setAutoSyncing(false);
    }
  };
  const readAssignmentFile = async (file: File | undefined) => {
    if (!file) return;
    setAssignmentImportMessage('');
    if (file.size > 2_000_000) {
      setAssignmentPreview({ fileName: file.name, rows: [], errors: ['Tệp vượt 2 MB.'] });
      return;
    }
    try { setAssignmentPreview(previewAssignmentCsv(await file.text(), file.name)); }
    catch { setAssignmentPreview({ fileName: file.name, rows: [], errors: ['Không đọc được tệp CSV.'] }); }
  };
  const importAssignments = async () => {
    if (!assignmentPreview?.rows.length || assignmentPreview.errors.length) return;
    setImportingAssignments(true);
    setAssignmentImportMessage('');
    let imported = 0;
    try {
      for (const pos of POS) {
        const rows = assignmentPreview.rows.filter((row) => row.posId === pos.id);
        for (let start = 0; start < rows.length; start += 500) {
          const response = await fetch('/api/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ posId: pos.id, assignments: rows.slice(start, start + 500), orders: [], customers: [] }),
          });
          const result = await response.json() as { error?: string };
          if (!response.ok) throw new Error(result.error || `Không nhập được dữ liệu ${pos.name}.`);
          imported += Math.min(500, rows.length - start);
        }
      }
      const response = await fetch('/api/data', { cache: 'no-store' });
      const loaded = await response.json() as Dataset & { error?: string };
      if (!response.ok) throw new Error(loaded.error || 'Đã nhập nhưng chưa tải lại được báo cáo.');
      setData(loaded);
      setAssignmentImportMessage(`Đã nhập ${vi.format(imported)} dòng lịch sử cấp số. Dữ liệu được ghi lại theo mã đợt và không nhân đôi khi nhập lại cùng tệp.`);
    } catch (error) {
      setAssignmentImportMessage(error instanceof Error ? error.message : 'Không nhập được lịch sử cấp số.');
    } finally { setImportingAssignments(false); }
  };
  const downloadAssignmentTemplate = () => {
    const csv = '\uFEFFpos_id,phone,employee_id,assigned_at,batch_id\n' +
      'bio-nano,0900000000,ma_nhan_vien,16/09/2026 08:00,DOT-20260916-SANG\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'mau-data-duoc-cap.csv'; link.click();
    URL.revokeObjectURL(url);
  };
  useEffect(() => {
    if (view !== 'raw-orders') return;
    const controller = new AbortController();
    const params = new URLSearchParams({ posId: rawPosId, page: String(rawPage) });
    if (rawStart) params.set('start', rawStart);
    if (rawEnd) params.set('end', rawEnd);
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setRawOrdersLoading(true);
      setRawOrdersError('');
      setRawOrders(null);
    });
    void fetch(`/api/raw/orders?${params}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as RawOrdersPage & { error?: string };
        if (!response.ok) throw new Error(result.error || 'Chưa đọc được đơn nguồn.');
        setRawOrders(result);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setRawOrdersError(error instanceof Error ? error.message : 'Chưa đọc được đơn nguồn.');
      })
      .finally(() => { if (!controller.signal.aborted) setRawOrdersLoading(false); });
    return () => controller.abort();
  }, [view, rawPosId, rawPage, rawStart, rawEnd, rawRefresh]);
  // Dòng "Cập nhật…" (chân menu, tiêu đề trang) lấy giờ đồng bộ từ /api/sync/pos. Trước đây gọi /api/reports/live khi mở web và
  // mỗi 5 phút: câu nặng chỉ để lấy một mốc giờ (gom một lần, bước 1, 10/10/2026).
  const syncPilot = async (posId: string) => {
    setSyncingPos(posId);
    try {
      const response = await fetch('/api/sync/pos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ posId }),
      });
      const result = await response.json() as { error?: string; records?: number };
      if (!response.ok) throw new Error(result.error || 'Không lấy được đơn POS.');
      await refreshRawSync();
      notify(`Đã lưu ${result.records ?? 0} đơn nguồn mới nhất của ${posName(posId)}. Chưa dùng để tính tỷ lệ chốt nóng.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không lấy được đơn POS.', 'error');
    } finally { setSyncingPos(null); }
  };
  const backfillPages = async (posId: string, maxPages = 1, restart = false) => {
    if (autoSyncActive.current) return;
    backfillActive.current = true;
    setBackfillingPos(posId);
    setBackfillCount(0);
    backfillStop.current = false;
    setStoppingBackfill(false);
    let saved = 0, pagesRead = 0;
    try {
      let cursor: { month: string; page: number; pageSize?: number; completed?: boolean } | undefined;
      for (let page = 0; page < maxPages; page++) {
        const response = await fetch('/api/sync/pos', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ posId, action: page === 0 && restart ? 'restart' : 'backfill' }),
        });
        const result = await response.json() as {
          error?: string; records?: number; pagesFetched?: number; cursor?: typeof cursor; completed?: boolean;
        };
        if (!response.ok) throw new Error(result.error || 'Chưa lấy được trang lịch sử.');
        saved += result.records ?? 0;
        pagesRead += result.pagesFetched ?? 1;
        cursor = result.cursor;
        setBackfillCount(pagesRead);
        if ((page + 1) % 10 === 0) await refreshRawSync();
        if (result.completed || cursor?.completed || backfillStop.current) break;
      }
      await refreshRawSync();
      notify(cursor?.completed
        ? `Đã đi hết lịch sử có thể đọc của ${posName(posId)}; cần đối chiếu độ đầy đủ trước khi tính báo cáo.`
        : `Đã lưu ${saved} đơn lịch sử của ${posName(posId)}; tiếp tục từ tháng ${cursor?.month ?? 'chưa rõ'}, trang ${cursor?.page ?? 1}.`);
    } catch (error) {
      await refreshRawSync();
      notify(`${error instanceof Error ? error.message : 'Chưa lấy được trang lịch sử.'} Đã lưu ${saved} đơn trong lần chạy này; tiến độ được giữ để tiếp tục.`, 'error');
    } finally {
      backfillActive.current = false;
      setBackfillingPos(null);
      setBackfillCount(0);
      setStoppingBackfill(false);
      backfillStop.current = false;
    }
  };

  const checkConnection = async () => {
    setCheckingConnection(true);
    try {
      const response = await fetch('/api/connection', { cache: 'no-store' });
      const result = await response.json() as Connection & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Không kiểm tra được API.');
      setConnection(result);
    } catch {
      setConnection({
        status: 'network_error',
        message: 'Không kiểm tra được API. Vui lòng tải lại trang.',
        shops: [],
      });
    } finally {
      setCheckingConnection(false);
    }
  };
  const inspectPos = async (posId: string) => {
    setInspectingPos(posId);
    try {
      const response = await fetch(`/api/connection/inspect?posId=${encodeURIComponent(posId)}`, { cache: 'no-store' });
      const result = await response.json() as Inspection & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Không khảo sát được POS.');
      setInspections((all) => ({ ...all, [posId]: result }));
      notify('Đã đọc mẫu đơn thật từ Pancake POS. Báo cáo chốt nóng chưa được tính.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không khảo sát được POS.', 'error');
    } finally {
      setInspectingPos(null);
    }
  };

  useEffect(() => {
    if (user.role === 'mentor' && !user.teamScope) return;
    fetch('/api/data')
      .then(async (r) => {
        const result = await r.json() as unknown;
        if (!r.ok) {
          setDataWarning((result as {error?:string}).error ?? 'Chưa tải được dữ liệu POS.');
          return null;
        }
        return result;
      })
      .then((result) => {
        const loaded = result as Dataset | null;
        if (loaded?.mode === 'live') {
          setData(loaded);
          const day = today();
          setFilters((f) => ({ ...f, start: day, end: day }));
          const issues: string[] = [];
          if ((loaded.quality?.connectedPos ?? 0) < POS.length)
            issues.push(
              `mới kết nối ${loaded.quality?.connectedPos ?? 0}/${POS.length} POS`,
            );
          if (loaded.quality?.missingConfirmed)
            issues.push(
              `${loaded.quality.missingConfirmed} đơn thiếu mốc xác nhận`,
            );
          if (loaded.quality?.limitedHistory)
            issues.push('chưa đủ lịch sử 2 năm');
          if (!loaded.assignments.length)
            issues.push('chưa có lịch sử số được cấp');
          if (!loaded.orders.length)
            issues.push('chưa có dữ liệu mốc chốt để tính KPI');
          if (
            loaded.quality?.oldestSyncAt &&
            Date.now() - Date.parse(loaded.quality.oldestSyncAt) > 10 * 60000
          )
            issues.push('dữ liệu đồng bộ đã cũ');
          setDataWarning(
            issues.length
              ? `Số liệu POS chưa chính thức: ${issues.join('; ')}.`
              : '',
          );
        } else if (loaded?.mode === 'empty') {
          setData(emptyData);
          const day = today();
          setFilters((f) => ({ ...f, start: day, end: day }));
          setDataWarning('Chưa đồng bộ lịch sử số được cấp và mốc chốt vào báo cáo. Các chỉ số dưới đây chưa có dữ liệu thật; xem kết quả khảo sát API ở Cấu hình & kết nối.');
        }
      })
      .catch(() => setDataWarning('Chưa tải được dữ liệu POS.'));
    fetch('/api/presets')
      .then((r) => (r.ok ? r.json() : []))
      .then((result) => setPresets(result as Preset[]))
      .catch(() => {});
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((result) => {
        const loaded = result as { alert: Alert; shops: Shop[] } | null;
        if (loaded) {
          setAlert(loaded.alert);
          setShops(loaded.shops);
        }
      })
      .catch(() => {});
    void Promise.resolve().then(() => checkConnection());
    void Promise.resolve().then(() => refreshRawSync());
  }, [user.role, user.teamScope]);
  useEffect(() => { if (view === 'config') void refreshRawSync(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  // Đồng bộ định kỳ do bộ lập lịch trên Cloudflare đảm nhiệm (5 phút/lần); trình duyệt chỉ làm mới số liệu.
  useEffect(() => {
    if (user.role === 'mentor' && !user.teamScope) return;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      setRawRefresh((value) => value + 1);
      void refreshRawSync();
    };
    const interval = window.setInterval(run, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', run);
    };
  }, [user.role, user.teamScope]);
  const scope = useMemo(() => reportScope(data, filters), [data, filters]);
  const assignmentsReady = data.mode === 'demo' || data.assignments.length > 0;
  const hotKpisReady =
    data.mode === 'demo' ||
    (data.assignments.length > 0 && data.orders.length > 0);
  const availableEmployees = useMemo(() => employeeOptions(data), [data]);
  const rawCoverage = useMemo(() => {
    const selected = filters.posIds.length
      ? filters.posIds
      : POS.map((pos) => pos.id);
    return selected.reduce((total, posId) => ({
      assignments: total.assignments + (rawSync[posId]?.withAssignmentTime ?? 0),
      confirmations: total.confirmations + (rawSync[posId]?.withConfirmation ?? 0),
    }), { assignments: 0, confirmations: 0 });
  }, [filters.posIds, rawSync]);
  const reportEmployees = availableEmployees;
  const shiftSummary = {
    received: scope.received,
    closed: scope.closed,
    rate: scope.rate,
    hotOrders: scope.hotOrders,
    currentConfirmedValue: scope.hotValue,
    activityOrders: scope.activityHotOrders,
    activityCurrentValue: scope.activityHotValue,
  };
  const shiftReady = hotKpisReady;
  const employees = useMemo(
    () => data.mode === 'empty' ? [] : employeeComparison(data, filters),
    [data, filters],
  );
  const profiles = useMemo(
    () =>
      customerProfiles(
        data,
        filters,
        data.mode === 'demo' ? '2026-09-15' : today(),
      ),
    [data, filters],
  );
  const batches = useMemo(() => batchRows(data, filters), [data, filters]);
  const products = useMemo(() => productRows(data, filters), [data, filters]);
  const upsell = useMemo(() => upsellSummary(data, filters), [data, filters]);
  const title = navigation.find((n) => n.id === view)?.label ?? '';
  // Tên trang đã hiện ở thanh trên: PageHeader trong trang trùng tên thì không vẽ lần nữa (khung mới G2, tên trang ≤ 2 lần).
  const pageNames = useMemo(() => {
    const r = mounted ? routeOf(view, activeDept) : undefined;
    const last = r?.trail[r.trail.length - 1];
    const dept = r?.dept ? r.trail[0] : undefined;
    return mounted ? [title, ...(last ? [last, ...(dept ? [`${last} ${dept}`] : [])] : [])] : [];
  }, [mounted, view, activeDept, title]);
  const lastSyncIso = Object.values(rawSync).map((r) => r.fetchedAt).filter(Boolean).sort().at(-1) ?? null;
  const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  const SELF_HEADED: View[] = ['luong', 'giao-viec', 'giao-viec-chat', 'giao-viec-hop', 'giao-viec-zalo', 'giao-viec-kpi', 'giao-viec-bao-cao', 'mentor', 'returns', 'growth', 'ho-so', 'tasks', 'custom', 'center', 'overview', 'overview-moi', 'customers', 'dormant', 'repurchase', 'batches', 'monthly', 'shift', 'compare', 'raw-orders', 'pipeline', 'van-don', 'calls', 'origin', 'cskh-overview', 'sale-overview', 'care', 'cskh-kpi', 'sale-kpi', 'sale-teams', 'cskh-teams', 'cskh-analytics', 'sale-analytics', 'sale-quality', 'mkt-roas', 'customer360', 'products', 'people', 'person', 'levels', 'org', 'marketing', 'recruit', 'security', 'audit', 'thoi-quen-xem', 'dispatch', 'ai-ask', 'uncounted'];
  const changeFilters = (patch: Partial<Filters>) =>
    setFilters((f) => ({ ...f, ...patch }));
  const setPeriodChoice = (choice: string) => {
    setPeriod(choice);
    const day = data.mode === 'demo' ? '2026-09-15' : today();
    if (choice === 'today') changeFilters({ start: day, end: day });
    if (choice === 'month')
      changeFilters({ start: startOfMonth(day), end: day });
    if (choice === 'lastMonth') {
      const m = priorMonth(day);
      const end = new Date(`${m}-01T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1);
      end.setUTCDate(0);
      changeFilters({ start: `${m}-01`, end: end.toISOString().slice(0, 10) });
    }
    if (choice === 'week') {
      const d = new Date(`${day}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 6);
      changeFilters({ start: d.toISOString().slice(0, 10), end: day });
    }
  };
  const drill = (
    key: 'received' | 'closed' | 'hotOrders' | 'hotValue' | 'activity',
  ) =>
    setDetail({
      title:
        key === 'received'
          ? 'Số điện thoại đã nhận'
          : key === 'closed'
            ? 'Số điện thoại đã chốt'
            : key === 'activity'
              ? 'Hoạt động chốt trong kỳ'
              : 'Đơn chốt nóng trong tệp',
      phones:
        key === 'received'
          ? scope.cohortPhones
          : key === 'closed'
            ? scope.closedPhones
            : key === 'activity'
              ? scope.activityPhones
              : scope.closedPhones,
      orders: key === 'activity' ? scope.activityOrders : scope.cohortOrders,
    });
  const savePreset = async () => {
    if (!presetName.trim()) {
      notify('Nhập tên báo cáo trước khi lưu.', 'error');
      return;
    }
    const response = await fetch('/api/presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: presetName,
        config: { filters, metrics, display, sort },
      }),
    });
    if (!response.ok) {
      notify('Chưa lưu được báo cáo. Vui lòng thử lại.', 'error');
      return;
    }
    const preset = (await response.json()) as Preset;
    setPresets((p) => [preset, ...p]);
    setPresetName('');
    notify('Đã lưu cấu hình báo cáo.');
  };
  const saveAlert = async () => {
    const response = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'alert', alert }),
    });
    if (response.ok) notify('Đã lưu quy tắc cảnh báo. Chỉ kích hoạt gửi sau khi kết nối dữ liệu và bot.');
    else notify('Chưa lưu được quy tắc cảnh báo.', 'error');
  };
  const saveShop = async (id: string, shopId: string) => {
    const response = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'shop', id, shopId }),
    });
    const result = await response.json() as { error?: string };
    if (response.ok) {
      setShops((all) => all.map((s) => s.id === id
        ? { ...s, invalidSavedId: false, shopId }
        : s));
      notify(shopId
        ? 'Đã lưu Shop ID. Dữ liệu báo cáo chỉ xuất hiện sau khi chạy đồng bộ.'
        : 'Đã xóa giá trị lưu nhầm trong ô Shop ID.');
    } else notify(result.error || 'Chưa lưu được Shop ID.', 'error');
  };

  // Sức khoẻ đồng bộ từng POS cho khung cuối sidebar và viên "Đồng bộ": lỗi hoặc quá 15 phút chưa lấy đơn thì báo.
  const posHealth = POS.map((p) => {
    const fetched = rawSync[p.id]?.fetchedAt ?? null;
    const err = shops.find((sh) => sh.id === p.id)?.lastError ?? null;
    const stale = !fetched || Date.now() - Date.parse(fetched) > 15 * 60000;
    // POS thêm sau chưa ghép Shop ID (01/12/2026): "chưa kết nối", không tính là lỗi / chậm.
    if (isUnconnectedNewPos(p.id, fetched, err)) return { id: p.id, name: p.name, fetched, reason: 'chưa kết nối', bad: false, unconnected: true };
    return { id: p.id, name: p.name, fetched, reason: err ? 'lỗi API' : !fetched ? 'chưa đồng bộ' : stale ? `cũ ${Math.round((Date.now() - Date.parse(fetched)) / 60000)} phút` : '', bad: Boolean(err) || stale, unconnected: false };
  });
  const badPos = posHealth.filter((p) => p.bad);
  const syncState: 'ok' | 'warn' | 'bad' = badPos.length === 0 ? 'ok' : badPos.length >= 3 ? 'bad' : 'warn';
  // Dấu hiệu làm mới số liệu: vạch chạy dưới thanh trên, ô "Đang làm mới…", người que chạy chơi trên ô số (không làm mờ thẻ, 22/10/2026); xong thì báo "Mới HH:MM" 6 giây.
  const refresh = useRefreshStatus();
  const [justFresh, setJustFresh] = useState<string | null>(null);
  useEffect(() => {
    if (!refresh.freshAt || refresh.busy) return;
    setJustFresh(refresh.freshAt);
    const t = window.setTimeout(() => setJustFresh(null), 6000);
    return () => window.clearTimeout(t);
  }, [refresh.freshAt, refresh.busy]);
  const refreshClass = refresh.busy ? 'is-refreshing' : justFresh ? 'is-refreshed' : '';
  const syncDetail = (
    <>
      <b>Đồng bộ Pancake theo POS</b>
      {posHealth.map((p) => <span key={p.id} className="r"><span>{p.name}</span><span className={p.bad ? 'text-warn' : ''}>{p.fetched ? timeOnly(p.fetched) : '—'}{p.reason ? ` · ${p.reason}` : ''}</span></span>)}
      <span className="how block">Bộ lập lịch Cloudflare lấy đơn mới 5 phút/lần; quá 15 phút chưa lấy được thì báo vàng.</span>
    </>
  );
  const visibleDepts = useMemo(() => {
    const depts = DEPT_LAYOUT.filter((d) => d.sections.some((s) => s.tabs.some(([id]) => id !== 'tasks' && canNavigate(id))));
    return depts.length ? depts : DEPT_LAYOUT.slice(0, 1);
  }, [canNavigate]);
  const navGroups = useMemo(() => NAV_GROUPS.filter((g) => g.ids.some((id) => canNavigate(id))).map((g) => ({
    title: g.title, accent: g.accent, color: g.color, icon: g.icon, solo: g.solo,
    items: g.depts
      ? visibleDepts.filter((d) => g.depts!.includes(d.key)).map((d) => ({ d, tabs: layoutFor(d.key, (id) => canNavigate(id)).flatMap((s) => s.tabs) })).filter((x) => x.tabs.length)
        .map(({ d, tabs }) => ({ id: tabs[0][0] as View, label: d.label, icon: DEPT_ICONS[d.key], deptKey: d.key, match: tabs.map(([id]) => id as View) }))
      : g.ids.filter((id) => canNavigate(id)).map((id) => { const n = navigation.find((x) => x.id === id)!; return id === 'people' ? { ...n, match: ['people', 'person'] as View[] } : n; }),
  })).filter((g) => g.items.length).map((g) => {
    // Nhóm chỉ còn một mục (Khách hàng, Giao việc, Cài đặt) hiện thẳng mục đó; nhóm một dòng có tab (Điều hành, Báo cáo & AI) gom các trang vào một mục.
    if (g.solo && g.items.length > 1) return { ...g, items: [{ ...g.items[0], label: g.title, match: g.items.flatMap((n: NavItem) => n.match ?? [n.id]) }] as NavItem[] };
    return { ...g, items: g.items as NavItem[], solo: g.solo || (g.items.length === 1 && !g.accent) };
  }), [canNavigate, visibleDepts]);
  const navCounts: NavCounts = {
    ...(cskhBadge && canView(user, 'calls') ? { calls: { value: cskhBadge.callsToday, title: 'Cuộc gọi CSKH hôm nay' }, care: { value: cskhBadge.over20, hot: true, title: 'Khách quá 20 ngày chưa note' } } : {}),
  };
  const goTo = (id: View, deptKey?: string) => {
    if (!canView(user, id)) return;
    setOpenDept(firstDeptOf(id, deptKey ?? activeDept)?.key);
    // Phần Con người đã chuyển sang web nhân sự: mở thẳng trang tương ứng bên đó.
    if (id in CRM_VIEWS && demo) { window.alert('Bản demo không kèm web nhân sự. Team, Leader, Trưởng phòng xem ở Sale hoặc CSKH → Theo team.'); return; }
    if (id in CRM_VIEWS) { window.location.href = `${CRM_URL}/?view=${CRM_VIEWS[id]}`; return; }
    setView(id);
    if (id === 'monthly' && period === 'today') setPeriodChoice('month');
    window.scrollTo({ top: 0 });
  };
  // Cài đặt gọn lại (anh Vũ 31/10/2026): trang đầu là mục lục, bấm mục mới mở phần chỉnh.
  const [cfgSection, setCfgSection] = useState<SettingsSection | null>(null);
  const openSettings = (section: SettingsSection) => { setCfgSection(section); goTo('config'); };
  // Chủ hệ thống: F5 đứng nguyên trang, mục Cài đặt và chỗ đang cuộn (anh Vũ 04/11/2026).
  const stay = isOwner(user) && !user.actingAs;
  useStayOnReload(stay, view, cfgSection);
  useEffect(() => { if (stay) { const c = savedSettingsSection('config'); if (c && view === 'config') setCfgSection(c as SettingsSection); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Ô Tìm mọi thứ đợt 2 (06/12/2026): mở trang của khối, mở mục Cài đặt nếu cần, cuộn tới khối và nháy viền 2 giây.
  const openBlock = (blk: PageBlock, deptKey?: string) => {
    if (blk.section) setCfgSection(blk.section);
    if (view === blk.view) { const url = new URL(window.location.href); url.hash = blk.id; window.history.replaceState(window.history.state, '', url); }
    else pendingHash.current = blk.id;
    goTo(blk.view as View, deptKey);
    focusAfterNav(blk.target ?? blk.id, blk.hint);
  };
  // Tab con (Hỏi AI, Vận đơn): trang đọc gợi ý tab lúc dựng, nên khi F5 / dán link phải đặt gợi ý trước khi trang con dựng lần đầu.
  useState(() => { if (typeof window !== 'undefined') { const r = routeOfPath(window.location.pathname), blk = r && blockOf(r.view, window.location.hash); if (blk?.hint) setNavHint(blk.hint); } });
  // Địa chỉ có #ma-khoi (F5, dán link, Quay lại): đặt sau phần giữ mục Cài đặt khi F5 để mục của khối thắng.
  useEffect(() => {
    const readBlock = () => {
      const r = routeOfPath(window.location.pathname), blk = r && blockOf(r.view, window.location.hash);
      if (!blk || !canNavigate(blk.view)) return;
      if (blk.section) setCfgSection(blk.section);
      focusAfterNav(blk.target ?? blk.id);
    };
    readBlock();
    window.addEventListener('hashchange', readBlock);
    return () => window.removeEventListener('hashchange', readBlock);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pills = useSettingsPills(view === 'config' && isOwner(user));
  const updatedText = !gated && view === 'raw-orders'
    ? dateText(rawSync[rawPosId]?.fetchedAt ?? null)
    : data.mode === 'empty' ? dateTimeText(lastSyncIso)
    : data.mode === 'demo' ? 'minh họa' : dateText(data.updatedAt);

  // [khối chung Cài đặt] Khối "Kết nối POS" dùng chung cho bố cục cũ và bố cục kiểu mới (cờ THP_UI_MOI): cùng JSX, dựng MỘT lần
  // (trong khối có nút ghi backfillStop.current) rồi hai bố cục cùng đặt biến này. Chỉ dựng khi đang mở mục Dữ liệu Pancake.
  const cfgPosConnect = view === 'config' && cfgSection === 'data' ? (<Surface
            id="ket-noi-pos"
            title={`Kết nối ${POS.length} POS`}
            description="Kiểm tra API trước, sau đó chọn đúng mã cửa hàng cho từng POS"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
              <div data-ui="tile-in" className="rounded-xl border border-line bg-surface-2 p-4 text-sm md:col-span-2 2xl:col-span-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <strong>Trạng thái API Pancake POS</strong>
                  <Button variant="outline" onClick={checkConnection} disabled={checkingConnection}>
                    {checkingConnection ? 'Đang kiểm tra...' : 'Kiểm tra API'}
                  </Button>
                </div>
                <p className="mt-2 text-ink-2">
                  {connection?.message ?? 'Đang kiểm tra cấu hình bí mật của web...'}
                </p>
                {connection?.status === 'missing_key' && (
                  <p className="mt-2 text-ink-2">
                    Đặt biến bí mật <strong>PANCAKE_POS_API_KEY</strong> cho Worker bằng lệnh
                    {' '}<code>wrangler secret put PANCAKE_POS_API_KEY</code> (API key tạo tại Pancake POS →
                    Cài đặt → Nâng cao → Kết nối bên thứ ba → Webhook/API).
                  </p>
                )}
                {connection?.status === 'verified' && (
                  <p className="mt-2 text-ink-2">
                    Chọn Shop ID từ danh sách bên dưới. Bước đồng bộ số nhận, lịch sử chốt
                    và đơn cần xác định dữ liệu nguồn trước khi số liệu được dùng chính thức.
                  </p>
                )}
                <a
                  className="mt-2 inline-block font-medium text-primary underline"
                  href="https://docs.pancake.biz/pos/st-f13/st-p2?lang=vi"
                  target="_blank" rel="noreferrer"
                >
                  Hướng dẫn lấy API key của Pancake POS
                </a>
              </div>
              {shops.map((s) => (
                <div
                  key={s.id}
                  className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-line p-3 [&>div:first-child]:min-w-0 [&>div:first-child]:flex-1 [&>div:first-child]:basis-full"
                >
                  <div>
                    <strong className="block text-sm">{s.name}</strong>
                    <span className="text-xs text-ink-3">
                      {s.status === 'connected'
                        ? `Đồng bộ ${dateText(s.lastSyncAt)} · lịch sử từ ${s.historyStart ?? 'chưa rõ'}`
                        : 'Chưa có báo cáo chốt nóng'}
                    </span>
                    {s.invalidSavedId && (
                      <p className="mt-1 text-xs font-medium text-warn">
                        Giá trị đã lưu không phải Shop ID dạng số. Nếu đó là API key,
                        hãy xóa khỏi ô này và thay key trong Pancake POS.
                      </p>
                    )}
                    {inspections[s.id] && (
                      <p className="mt-1 text-xs text-ink-2">
                        API có {vi.format(inspections[s.id].totalOrders ?? 0)} đơn;
                        mẫu {inspections[s.id].sampledOrders} đơn có{' '}
                        {inspections[s.id].coverage.phone} số điện thoại,{' '}
                        {inspections[s.id].coverage.seller} người bán,{' '}
                        {inspections[s.id].coverage.firstConfirmationEvent} mốc xác nhận.
                        Lịch sử bắt đầu từ {dateText(inspections[s.id].earliestCreatedAt)}.
                      </p>
                    )}
                    {inspections[s.id]?.pageSizeProbe?.success && (
                      <p className="mt-1 text-xs text-ink-2">
                        Thử trang 100 đơn: API trả {inspections[s.id].pageSizeProbe!.returned}
                        {' '}đơn{inspections[s.id].pageSizeProbe!.reported
                          ? `, cỡ trang báo về ${inspections[s.id].pageSizeProbe!.reported}` : ''}.
                      </p>
                    )}
                    {inspections[s.id] && (
                      <p className="mt-1 text-xs text-warn">
                        Trong mẫu có {inspections[s.id].coverage.sellerAssignmentTime}/
                        {inspections[s.id].sampledOrders} mốc giao người bán và{' '}
                        {inspections[s.id].coverage.firstConfirmationValueInHistory}/
                        {inspections[s.id].sampledOrders} bản lịch sử chứa giá trị ở trạng thái xác nhận.
                        {' '}Chi tiết đơn: {inspections[s.id].detailConfirmationValueInHistory ?? 0}/
                        {inspections[s.id].detailOrdersChecked ?? 0} có giá trị tại mốc đó.
                        Vẫn cần nguồn tệp số đã cấp để tính tỷ lệ.
                      </p>
                    )}
                    {inspections[s.id]?.otherHistoryFields?.length ? (
                      <details className="mt-1 text-xs text-ink-3">
                        <summary className="cursor-pointer">Tên trường lịch sử API để đối chiếu</summary>
                        <p className="mt-1 break-words">{inspections[s.id].otherHistoryFields!.join(', ')}</p>
                      </details>
                    ) : null}
                    {inspections[s.id]?.historyCoverage && (
                      <p className="mt-1 text-xs text-ink-2">
                        Sự kiện thay đổi món hàng trước khi xác nhận:{' '}
                        {inspections[s.id].historyCoverage!.itemSnapshotBeforeConfirmation}/
                        {inspections[s.id].sampledOrders} đơn; sự kiện giảm giá trước mốc:{' '}
                        {inspections[s.id].historyCoverage!.discountBeforeConfirmation}/
                        {inspections[s.id].sampledOrders}. Chưa kết luận được giá trị đơn tại lúc chốt.
                      </p>
                    )}
                    {inspections[s.id]?.historyItemFields?.length ? (
                      <details className="mt-1 text-xs text-ink-3">
                        <summary className="cursor-pointer">Tên trường món hàng trong lịch sử API</summary>
                        <p className="mt-1 break-words">{inspections[s.id].historyItemFields!.join(', ')}</p>
                      </details>
                    ) : null}
                    {inspections[s.id]?.customersReadable && inspections[s.id].customerCoverage && (
                      <p className="mt-1 text-xs text-ink-2">
                        Khách hàng API: {vi.format(inspections[s.id].totalCustomers ?? 0)} bản ghi;
                        mẫu {inspections[s.id].sampledCustomers ?? 0} có{' '}
                        {inspections[s.id].customerCoverage!.phone} số điện thoại,{' '}
                        {inspections[s.id].customerCoverage!.assignedUser} người được giao và{' '}
                        {inspections[s.id].customerCoverage!.assignmentTime} thời điểm giao.
                      </p>
                    )}
                    {inspections[s.id]?.customersReadable && inspections[s.id].customerFields?.length ? (
                      <details className="mt-1 text-xs text-ink-3">
                        <summary className="cursor-pointer">Tên trường khách hàng API để đối chiếu</summary>
                        <p className="mt-1 break-words">{inspections[s.id].customerFields!.join(', ')}</p>
                      </details>
                    ) : null}
                    {(rawSync[s.id]?.records ?? 0) > 0 && (
                      <p className="mt-1 text-xs font-medium text-primary">
                        Đã lưu {vi.format(rawSync[s.id].records)} đơn nguồn;
                        {' '}{vi.format(rawSync[s.id].withConfirmation)} có mốc xác nhận,
                        {' '}{vi.format(rawSync[s.id].withSeller)} có người bán,
                        {' '}{vi.format(rawSync[s.id].withAssignmentTime)} có thời điểm phân công ·
                        {' '}kiểm tra {dateText(rawSync[s.id].fetchedAt)}
                      </p>
                    )}
                    {(rawSync[s.id]?.records ?? 0) > 0 && (
                      <p className="mt-1 text-xs text-ink-2">
                        Kho đơn nguồn: {dateText(rawSync[s.id].earliestCreatedAt ?? null)}
                        {' '}– {dateText(rawSync[s.id].latestCreatedAt ?? null)}.
                      </p>
                    )}
                    {rawSync[s.id]?.backfillCursor && (
                      <p className="mt-1 text-xs text-ink-2">
                        {rawSync[s.id].backfillCursor?.completed
                          ? 'Đã đi hết các tháng lịch sử API'
                          : `Lịch sử đang ở ${rawSync[s.id].backfillCursor?.month}, trang ${rawSync[s.id].backfillCursor?.page} (${rawSync[s.id].backfillCursor?.pageSize ?? 50} đơn/trang)`}
                      </p>
                    )}
                    {s.shopId && (
                      backfillingPos === s.id ? (
                        <button
                          className="mt-1 text-xs font-semibold text-warn underline disabled:opacity-50"
                          disabled={stoppingBackfill}
                          onClick={() => { backfillStop.current = true; setStoppingBackfill(true); }}
                        >
                          {stoppingBackfill ? 'Sẽ dừng sau trang hiện tại' : 'Dừng sau trang hiện tại'}
                        </button>
                      ) : rawSync[s.id]?.backfillCursor?.completed ? (
                        <button
                          className="mt-1 text-xs font-semibold text-primary underline disabled:opacity-50"
                          disabled={Boolean(backfillingPos)}
                          onClick={() => backfillPages(s.id, 10000, true)}
                        >
                          Đọc lại lịch sử để cập nhật trường mới (giữ trang này mở)
                        </button>
                      ) : (
                        <button
                          className="mt-1 text-xs font-semibold text-primary underline disabled:opacity-50"
                          disabled={Boolean(backfillingPos)}
                          onClick={() => backfillPages(s.id, 10000)}
                        >
                          Chạy tiếp đến hết lịch sử (giữ trang này mở)
                        </button>
                      )
                    )}
                  </div>
                  {connection?.status === 'verified' && connection.shops.length ? (
                    <select
                      aria-label={`Shop ID ${s.name}`}
                      className="field h-8 w-auto text-[12.5px]"
                      value={s.shopId}
                      onChange={(e) => setShops((all) => all.map((x) =>
                        x.id === s.id ? { ...x, shopId: e.target.value } : x))}
                    >
                      <option value="">Chọn cửa hàng</option>
                      {connection.shops.map((shop) => (
                        <option key={shop.id} value={shop.id}>{shop.name} · {shop.id}</option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      aria-label={`Shop ID ${s.name}`}
                      placeholder="Shop ID dạng số"
                      inputMode="numeric"
                      value={s.shopId}
                      onChange={(e) => setShops((all) => all.map((x) =>
                        x.id === s.id ? { ...x, shopId: e.target.value } : x))}
                    />
                  )}
                  <Button
                    variant="outline"
                    onClick={() => saveShop(s.id, s.shopId)}
                  >
                    {s.invalidSavedId && !s.shopId ? 'Xóa giá trị' : 'Lưu ID'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!s.shopId || syncingPos === s.id || backfillingPos === s.id}
                    onClick={() => syncPilot(s.id)}
                  >
                    {syncingPos === s.id ? 'Đang lưu' : 'Lấy 50 đơn'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!s.shopId || Boolean(backfillingPos) || Boolean(rawSync[s.id]?.backfillCursor?.completed)}
                    onClick={() => backfillPages(s.id, 10)}
                  >
                    {backfillingPos === s.id ? `Đang lấy ${backfillCount} trang` : 'Lấy 10 trang lịch sử'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!s.shopId || inspectingPos === s.id}
                    onClick={() => inspectPos(s.id)}
                  >
                    {inspectingPos === s.id ? 'Đang đọc' : 'Khảo sát'}
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-ink-3">
              Đơn được lưu theo POS + mã đơn để không nhân đôi khi lấy lại.
              Đây là dữ liệu nguồn; báo cáo chốt nóng cần lịch sử số được giao,
              người chốt và giá trị tại lần xác nhận đầu tiên.
            </p>
          </Surface>) : null;

  // [hết khối chung Cài đặt]

  // ===== Bố cục kiểu mới trang Cài đặt (cờ THP_UI_MOI; plan "giao diện mới cả trang trong" 27/11/2026). Cờ tắt thì hàm này không được gọi. =====
  // Trang đầu: đầu trang PageHeadMoi → mục lục SettingsHub như cũ. Đang mở một mục: đầu trang PageHeadMoi (tên mục, một dòng phạm vi)
  // → hàng nút tròn chọn mục (chính SettingsHub, cùng onOpen) → khối chính của mục → các phần phụ dài thu gọn bằng FoldBlock.
  // id khối (tai-khoan, lich-dong-bo, canh-bao-telegram, sao-luu) giữ như bố cục cũ để ô Tìm mọi thứ cuộn tới được.
  const cfgOpen = (section: SettingsSection) => section === 'me' ? goTo('security') : setCfgSection(section);
  const cfgMoi = (sec: SettingsSection | null) => {
    if (sec === null) return (
      <div className="min-w-0 space-y-4">
        <PageHeadMoi title="Cài đặt" scope="Cài đặt chung của công ty và của riêng bạn · bấm một mục để mở phần chỉnh" />
        <SettingsHub pills={pills} onOpen={cfgOpen} />
      </div>
    );
    const sc = sectionOf(sec), pill = pills[sec];
    const fold = (key: string, title: string, child: React.ReactNode, summary?: string) => (
      <FoldBlock key={key} title={title} summary={summary} storageKey={`ui-moi:cai-dat:${key}`}>{child}</FoldBlock>
    );
    const main = sec === 'team' ? <TeamSheetPanel />
      : sec === 'luong' ? <LuongSettingsPanel />
      : sec === 'kpi' ? <><DeptPosKpiPanel canEdit={isOwner(user)} /><TargetsPanel canEdit={isOwner(user)} /></>
      : sec === 'data' ? cfgPosConnect
      : sec === 'alert' ? <div id="canh-bao-telegram"><AlertPanel Surface={Surface} /></div>
      : sec === 'sys' ? <div id="sao-luu"><BackupPanel Surface={Surface} /></div>
      : sec === 'look' ? <CritterSettingPanel Surface={Surface} demo={demo} />
      : null;
    const folds = sec === 'team' ? [
      fold('team-status', 'Trạng thái nhân viên', <StaffStatusPanel />),
      fold('team-perm', 'Sơ đồ quyền', <PermissionTreePanel />),
      fold('team-mkt', 'Team Marketing', <MarketingTeamsPanel />),
      fold('team-users', 'Tài khoản & phân quyền', <div id="tai-khoan"><UsersPanel currentUser={user} Surface={Surface} /></div>, pill?.text),
      fold('team-hr', 'Liên kết web nhân sự', <HrSyncPanel />),
    ] : sec === 'kpi' ? [
      fold('kpi-holidays', 'Ngày lễ cố định trong năm', <HolidaysPanel canEdit={isOwner(user)} />),
      fold('kpi-metric', 'Cách tính tỷ lệ chốt, hoàn, mua thành công', <MetricChangesCard />),
    ] : sec === 'data' ? [
      fold('data-sched', 'Đồng bộ nền', <div id="lich-dong-bo"><SchedulerPanel Surface={Surface} /></div>, pill?.text),
      fold('data-catalog', 'Danh mục dữ liệu Pancake có thể kéo về', <CatalogPanel />),
    ] : sec === 'alert' ? [
      fold('alert-watch', 'Canh gác 24/7', <WatchPanel />),
    ] : [];
    return (
      <div className="min-w-0 space-y-4">
        <PageHeadMoi title={sc.name} scope={`Cài đặt · ${sc.sub}${pill ? ` · ${pill.text}` : ''}`} />
        <SettingsHub pills={pills} onOpen={cfgOpen} row={{ active: sec, onAll: () => setCfgSection(null) }} />
        {main && <div className="min-w-0 space-y-5">{main}</div>}
        {folds.length > 0 && <div className="grid min-w-0 gap-3">{folds}</div>}
      </div>
    );
  };

  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
      {!uiMoi && <Sidebar collapsible="offcanvas" className="border-r-0">
        <SidebarHeader data-no-st className="px-4 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="MEGATECH" width={34} height={34} className="size-[34px] rounded-[9px] shadow-[0_2px_10px_rgba(0,0,0,.25)]" />
            <div className="min-w-0">
              <strong className="block text-[15px] font-bold leading-tight tracking-[.03em] text-sb-ink">MEGATECH</strong>
              <span className="block text-[11px] text-sb-ink-2">Tổng hợp POS · CSKH & Sale</span>
            </div>
            <DrawerClose />
          </div>
        </SidebarHeader>
        <SidebarContent className="px-2.5">
          <SidebarNav groups={navGroups} view={view} activeDept={activeDept} onSelect={goTo} navOpen={navOpen} counts={navCounts}
            onToggleGroup={(title) => setNavOpen((o) => ({ ...o, [title]: !(o[title] ?? true) }))} />
        </SidebarContent>
        <SidebarFooter className="px-3 pb-4 pt-1">
          <div className="mb-2 flex items-center justify-between gap-2 sm:hidden"><span className="text-[11px] text-[var(--sb-ink-2)]">Giao diện</span><ThemeSwitch /></div>
          <SidebarStatus good={posHealth.filter((p) => !p.bad && !p.unconnected).length} bad={badPos.map((p) => ({ name: p.name, reason: p.reason }))}
            sub={data.mode === 'demo'
              ? 'Chờ kết nối nguồn dữ liệu'
              : data.mode === 'empty'
                ? lastSyncIso ? `Cập nhật ${dateTimeText(lastSyncIso)}` : 'Chờ đồng bộ dữ liệu báo cáo'
              : `Cập nhật ${dateText(data.updatedAt)}`}
            onOpen={canView(user, 'config') ? () => openSettings('data') : undefined} />
        </SidebarFooter>
      </Sidebar>}
      <SidebarInset className={`min-w-0 bg-canvas ${uiMoi ? 'ui-moi' : ''}`}>
        {uiMoi && !presenting && <ShellMoiNav home={canView(user, 'overview-moi') ? navigation.find((n) => n.id === 'overview-moi')! : null} groups={navGroups} view={view} activeDept={activeDept}
          onSelect={(id, deptKey) => goTo(id as View, deptKey)} counts={navCounts} />}
        <Spotlight />
        <StatusPainter />
        {/* Bản thử (giao diện mới / demo / bản chụp chỉ xem): không khoá màn hình với ai, gỡ cả trạng thái đã khoá cũ (lib/auth/idle-pause.ts, 27/11/2026); web thật như cũ. */}
        {idleLockOff({ uiMoi, demo, snapshotAt }) ? <IdleLockOff /> : <IdleLock paused={idleLockPaused({ presenting, owner: user.role === 'owner', uiMoi, demo, snapshotAt })} owner={user.role === 'owner'} onLogout={async () => { await clearSnapshots(); await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login'; }} />}
        {user.role !== 'owner' && <Watermark text={`${user.displayName} · ${user.email} · ${today()}`} />}
        {/* Thanh trên gọn (khung mới G2, anh Vũ ok 06/12/2026): menu, tên trang, tìm, đồng bộ, "Thêm", tài khoản. Bộ lọc xuống hàng "Đang xem". */}
        {!presenting && <header className="topbar">
          {!uiMoi && <SidebarTrigger className="shrink-0 text-ink-2" aria-label="Mở / đóng menu" />}
          {(() => {
            const r = mounted ? routeOf(view, activeDept) : undefined;
            const home = r?.dept && r.trail.length > 1 ? deptHome(r.dept, canNavigate) : undefined;
            const trail = r?.trail ?? [title];
            return (
              <nav aria-label="Trang đang mở" className="page-trail">
                {trail.map((t, i) => <Fragment key={t}>{i > 0 && <ChevronRight size={15} className="shrink-0 text-ink-4" aria-hidden="true" />}{i === 0 && trail.length > 1 && home && home.view !== view
                  ? <button type="button" className="link tap shrink-0 text-ink-3 hover:text-ink" onClick={() => goTo(home.view as View, home.dept)}>{t}</button>
                  : <span className={i === trail.length - 1 ? 'min-w-0 truncate text-ink' : 'shrink-0 text-ink-3'} aria-current={i === trail.length - 1 ? 'page' : undefined}>{t}</span>}</Fragment>)}
              {mounted && barFilters.includes('ky') && <span className="num ml-1 hidden shrink-0 text-[12px] font-normal text-ink-3 lg:inline">{logPeriod.preset !== 'custom' && logPeriod.preset in PRESETS ? `${PRESETS[logPeriod.preset as PresetKey]} · ` : ''}{logPeriod.start.split('-').reverse().slice(0, 2).join('/')}{logPeriod.end !== logPeriod.start ? ` – ${logPeriod.end.split('-').reverse().join('/')}` : ''}</span>}
              </nav>
            );
          })()}
          {user.role !== 'mentor' && <>
          <button type="button" className="field relative ml-auto hidden w-full min-w-0 max-w-xs cursor-text items-center gap-2 pl-2.5 text-left text-ink-3 md:flex lg:max-w-sm" onClick={() => setFindOpen(true)} aria-label="Tìm mọi thứ (Ctrl K)">
            <Search size={14} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">Tìm trang, nhân viên, khách, đơn…</span>
            <kbd className="shrink-0 rounded border border-line px-1.5 text-[11px]">Ctrl K</kbd>
          </button>
          <button type="button" className="btn icon ml-auto md:hidden" title="Tìm mọi thứ" aria-label="Tìm mọi thứ" onClick={() => setFindOpen(true)}><Search size={15} /></button>
          <SyncPill lastSyncAt={lastSyncIso} state={syncState} detail={syncDetail} busy={refresh.busy} className="hidden lg:inline-flex" />
          </>}
          {user.role === 'mentor' && <span className="ml-auto" />}
          <ThemMenu onPresent={user.role !== 'mentor' ? startPresenting : undefined} onTv={view === 'center' && tvRoom ? () => window.dispatchEvent(new Event('thp-tv')) : undefined} showMetrics={user.role !== 'mentor'}
              onCopyPath={() => { const r = routeOf(view, activeDept); const blk = blockOf(view, window.location.hash); const url = window.location.origin + (r?.path ?? window.location.pathname) + (blk ? `#${blk.id}` : ''); void navigator.clipboard?.writeText(url).then(() => toast('Đã sao chép đường dẫn')).catch(() => toast(url)); }} />
          <div className="user">
            <button type="button" title="Bảo mật tài khoản" aria-label="Bảo mật tài khoản" onClick={() => setView('security')} className="grid size-[26px] max-md:size-8 pointer-coarse:size-8 place-items-center rounded-full bg-primary text-[10.5px] font-semibold tracking-[.02em] text-primary-ink transition-colors duration-[var(--dur)] hover:bg-primary-2">{initials(user.displayName)}</button>
            <div className="hidden max-w-40 whitespace-nowrap leading-[1.15] 2xl:block [&>div]:truncate" title={`${ROLE_LABELS[user.role]}${user.title ? ` · ${user.title}` : ''}`}>
              <div className="text-xs font-semibold text-ink">{user.displayName}</div>
              <div className="text-[10.5px] text-ink-3">{user.title || ROLE_LABELS[user.role]}</div>
            </div>
            <button type="button" title="Đăng xuất" aria-label="Đăng xuất" className="out"
              onClick={async () => { await clearSnapshots(); await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/login'; }}>
              <LogOut size={15} />
            </button>
          </div>
        </header>}
        {user.actingAs && (
          <button type="button" className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] z-50 rounded-full md:bottom-3 border border-line bg-surface/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-float backdrop-blur"
            onClick={async () => { await clearSnapshots(); await fetch('/api/auth/act-as', { method: 'DELETE' }); window.location.href = '/'; }}>
            Thoát xem như
          </button>
        )}
        {presenting && (
          <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface/95 px-2 py-1.5 text-[13px] text-ink shadow-float backdrop-blur">
            <button type="button" className="rounded-full p-1.5 transition-colors duration-[var(--dur)] hover:bg-surface-2" title="Trang trước (←)" aria-label="Trang trước" onClick={() => { const i = PRESENT_VIEWS.indexOf(view); setView(PRESENT_VIEWS[(i - 1 + PRESENT_VIEWS.length) % PRESENT_VIEWS.length]); window.scrollTo({ top: 0 }); }}><ChevronLeft size={16} /></button>
            <span className="px-2 font-medium">{title}</span>
            <span className="num text-xs text-ink-3">{PRESENT_VIEWS.indexOf(view) + 1} / {PRESENT_VIEWS.length}</span>
            <button type="button" className="rounded-full p-1.5 transition-colors duration-[var(--dur)] hover:bg-surface-2" title="Trang sau (→)" aria-label="Trang sau" onClick={() => { const i = PRESENT_VIEWS.indexOf(view); setView(PRESENT_VIEWS[(i + 1) % PRESENT_VIEWS.length]); window.scrollTo({ top: 0 }); }}><ChevronRight size={16} /></button>
            <span className="mx-1 h-4 w-px bg-line-2" />
            {!fullscreen && <button type="button" className="rounded-full p-1.5 transition-colors duration-[var(--dur)] hover:bg-surface-2" title="Toàn màn hình" aria-label="Toàn màn hình" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}><Maximize2 size={15} /></button>}
            <button type="button" className="rounded-full p-1.5 transition-colors duration-[var(--dur)] hover:bg-bad-bg hover:text-bad" title="Thoát trình chiếu (Esc)" aria-label="Thoát trình chiếu" onClick={stopPresenting}><X size={16} /></button>
          </div>
        )}
        {!presenting && !uiMoi && <MobileTabBar view={view} onSelect={goTo} can={canNavigate} />}
        <div className="refresh-bar" hidden={!refresh.busy} aria-hidden="true"><i /></div>
        <LongWaitNote />
        <RefreshStick busy={refresh.busy} />
        <main className={`${refreshClass} ${presenting ? 'w-full px-8 pb-20 pt-6' : 'mx-auto w-full max-w-[1360px] 2xl:max-w-[2400px] px-4 pt-4 pb-[calc(88px+env(safe-area-inset-bottom,0px))] sm:pt-6 md:px-6 md:pb-12'}`} style={presenting ? { zoom: 1.15 } : undefined}>
          <DangXemOwner value={barOwns}><PageTitleCtx.Provider value={pageNames}>
          {snapshotAt && <p className="snapshot-line mb-3" role="note">Số liệu chụp lúc {dateTimeText(snapshotAt)} · bản chỉ xem, không cập nhật thêm</p>}
          {team !== 'all' && !hrUnit && !['config', 'audit', 'thoi-quen-xem'].includes(view) && (
            <div className="notice warn mb-4 items-center justify-between" role="status">
              <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
              {PAGE_DEPT.get(view) && PAGE_DEPT.get(view) !== team ? <span><strong>Trang {TEAM_LABELS[PAGE_DEPT.get(view)!]} đang chọn {TEAM_LABELS[team]}</strong>: chỉ tính người vừa thuộc {TEAM_LABELS[PAGE_DEPT.get(view)!]} vừa thuộc {TEAM_LABELS[team]}. Bấm &quot;Tất cả&quot; hoặc &quot;{TEAM_LABELS[PAGE_DEPT.get(view)!]}&quot; ở thanh trên để xem số.</span>
              : <span><strong>Đang lọc riêng nhóm {TEAM_LABELS[team]}</strong> — mọi số trên trang chỉ tính đơn, khách và data do nhân viên {team === 'sale' ? 'Sale / bán hàng' : 'CSKH'} phụ trách, nên sẽ thấp hơn Pancake. Bấm "Tất cả" ở thanh trên (hoặc nút bên phải) để so với Pancake.</span>}
              <button type="button" className="link tap ml-auto shrink-0 text-xs font-semibold underline" onClick={() => setTeam('all')}>Xem tất cả</button>
            </div>
          )}
          {mktLens && <output className="notice warn mb-4">Đang xem team MKT {mktLens.name}: chỉ tính đơn có Marketer thuộc team này, Sale và CSKH là người chốt các đơn đó.</output>}
          {branch && <div className="notice warn mb-4" role="status">Trang này chưa lọc đầy đủ theo chi nhánh: các khối MKT, xu hướng và Theo team vẫn có thể hiện số Tổng.</div>}
          {hrUnit && !['config', 'audit', 'thoi-quen-xem'].includes(view) && (
            <div className="notice warn mb-4 items-center justify-between" role="status">
              <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
              {UNIT_VIEWS.includes(view)
                ? <span><strong>Đang xem riêng team {hrUnit.name}</strong> — số trên trang chỉ tính người đang thuộc team này {hrUnit.id.startsWith('wt_') ? 'theo bảng chia team ở Cài đặt' : 'bên web nhân sự'} (theo team hiện tại: người chuyển team thì số các kỳ trước đi theo team mới; người đã nghỉ không tính).</span>
                : <span><strong>Trang này chưa lọc được theo team</strong> — đang hiện số cả nhóm {TEAM_LABELS[team]}, không riêng team {hrUnit.name}. Xem theo team ở Tổng quan Sale / CSKH, Tổng quan POS, Theo team và Vận đơn.</span>}
              <button type="button" className="link tap ml-auto shrink-0 text-xs font-semibold underline" onClick={() => setHrUnit(null)}>Bỏ chọn team</button>
            </div>
          )}
          {(() => {
            // Hàng tab của nhóm một dòng (Điều hành: Điều hành · Tổng quan POS · Sản phẩm; Báo cáo & AI).
            const g = TAB_GROUPS.find((x) => x.ids.includes(view));
            const tabs = g?.ids.filter((id) => canNavigate(id)) ?? [];
            if (!g || tabs.length < 2 || presenting) return null;
            return (
              <nav className="dept-tabs mb-4" aria-label={`Các trang của ${g.title}`}>
                {tabs.map((id) => <button key={id} type="button" className={`dept-tab ${view === id ? 'is-active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => goTo(id)}>{g.labels?.[id] ?? navigation.find((n) => n.id === id)?.label}</button>)}
              </nav>
            );
          })()}
          {(() => {
            const d = deptOf(view);
            const sections = d ? layoutFor(d.key, (id) => canNavigate(id)) : [];
            if (!d || !sections.length || presenting) return null;
            const Icon = DEPT_ICONS[d.key];
            return (
              <nav className="dept-tabs mb-4" aria-label={`Các trang của bộ phận ${d.label}`}>
                <span className="dept-name"><Icon size={15} aria-hidden="true" />{d.label}</span>
                {sections.map((section) => (
                  <Fragment key={section.key}>
                    {/* Không hiện tên nhóm (Hôm nay, Báo cáo...): anh Vũ 21/10/2026 tưởng là nút mà bấm không được. */}
                    {section.tabs.map(([id, label]) => {
                      const c = navCounts[id as View];
                      return (
                        <button key={id} type="button" className={`dept-tab ${view === id ? 'is-active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => goTo(id as View, d.key)}>
                          {label}{c && c.value > 0 && <span className={`cnt ${c.hot ? 'hot' : ''}`} title={c.title}>{vi.format(c.value)}</span>}
                        </button>
                      );
                    })}
                  </Fragment>
                ))}
              </nav>
            );
          })()}
          {barOn && mounted && <DangXemBar filters={barFilters} section={activeDept}
            deptLabel={deptPage ? DEPT_LAYOUT.find((d) => d.key === activeDept)?.label : undefined}
            canBoPhan={user.team === 'all'} canTeam={canView(user, 'sale-teams') || canView(user, 'cskh-teams') || canView(user, 'van-don')} />}
          {/* Cài đặt kiểu mới tự có đầu trang (PageHeadMoi) nên không vẽ thêm tiêu đề chung (tránh hai chữ "Cài đặt" chồng nhau). */}
          {!SELF_HEADED.includes(view) && !(uiMoi && view === 'config') && (
            <PageHeader
              eyebrow={['overview', 'customers', 'repurchase', 'dormant', 'batches'].includes(view) ? 'Số liệu Pancake POS tại thời điểm đồng bộ'
                : filters.start === filters.end
                ? dateText(`${filters.start}T00:00:00+07:00`)
                : `${filters.start.split('-').reverse().join('/')} – ${filters.end.split('-').reverse().join('/')}`}
              title={title}
              actions={!['overview', 'customers', 'repurchase', 'dormant', 'batches'].includes(view) ? (
                <div className="rounded-xl border border-card-line bg-surface px-3.5 py-2 text-[12.5px] text-ink-2 shadow-card">Cập nhật: <strong className="num text-ink">{updatedText}</strong></div>
              ) : undefined}
            />
          )}
          {!['luong', 'giao-viec', 'giao-viec-chat', 'giao-viec-hop', 'giao-viec-zalo', 'giao-viec-kpi', 'giao-viec-bao-cao', 'mentor', 'growth', 'ho-so', 'custom', 'config', 'center', 'raw-orders', 'overview', 'overview-moi', 'customers', 'repurchase', 'dormant', 'batches', 'monthly', 'shift', 'compare', 'pipeline', 'van-don', 'calls', 'origin', 'cskh-overview', 'sale-overview', 'care', 'cskh-kpi', 'sale-kpi', 'sale-teams', 'cskh-teams', 'cskh-analytics', 'sale-analytics', 'sale-quality', 'mkt-roas', 'customer360', 'products', 'people', 'person', 'levels', 'org', 'marketing', 'recruit', 'security', 'audit', 'thoi-quen-xem', 'dispatch', 'ai-ask', 'uncounted'].includes(view) && (
            <Toolbar className="mb-5">
              <span className="px-1.5 text-[12.5px] font-semibold text-ink-2">
                Bộ lọc
              </span>
              <Select
                value={period}
                items={{ today: 'Hôm nay', week: '7 ngày qua', month: 'Tháng này', lastMonth: 'Tháng trước', custom: 'Tùy chọn' }}
                onValueChange={(v) => setPeriodChoice(String(v))}
              >
                <SelectTrigger className="min-w-36" aria-label="Kỳ báo cáo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Hôm nay</SelectItem>
                  <SelectItem value="week">7 ngày qua</SelectItem>
                  <SelectItem value="month">Tháng này</SelectItem>
                  <SelectItem value="lastMonth">Tháng trước</SelectItem>
                  <SelectItem value="custom">Tùy chọn</SelectItem>
                </SelectContent>
              </Select>
              {period === 'custom' && (
                <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto sm:flex-none">
                  <Input
                    aria-label="Từ ngày"
                    type="date"
                    value={filters.start}
                    onChange={(e) => changeFilters({ start: e.target.value })}
                    className="w-40"
                  />
                  <span className="text-ink-4" aria-hidden="true">→</span>
                  <Input
                    aria-label="Đến ngày"
                    type="date"
                    value={filters.end}
                    onChange={(e) => changeFilters({ end: e.target.value })}
                    className="w-40"
                  />
                </div>
              )}
              <MultiFilter
                label="POS"
                options={[...POS]}
                selected={filters.posIds}
                onChange={(v) => changeFilters({ posIds: v })}
              />
              <MultiFilter
                label="Nhân viên"
                options={reportEmployees}
                selected={filters.employeeIds}
                onChange={(v) => changeFilters({ employeeIds: v })}
              />
              <MultiFilter
                label="Sản phẩm"
                options={data.mode === 'empty' ? [] : [...PRODUCTS]}
                selected={filters.productIds}
                onChange={(v) => changeFilters({ productIds: v })}
              />
            </Toolbar>
          )}
          {message && (
            <div role={message.kind === 'error' ? 'alert' : 'status'} className={`notice ${message.kind} mb-5`}>
              <span className="min-w-0 flex-1">{message.text}</span>
              <button type="button" className="x" aria-label="Đóng" onClick={() => setMessage(null)}><X size={14} /></button>
            </div>
          )}

          {gated && <SecurityPanel user={user} gate />}
          <Suspense fallback={<div className="space-y-4" aria-busy="true"><SkeletonKpis count={4} /><div className="skel h-64 w-full rounded-2xl" /></div>}>
          {!gated && canView(user, view) && view === 'returns' && <ReturnsView uiMoi={uiMoi} onOpen={() => { if (!canView(user, 'raw-orders')) { toast('Bạn không có quyền xem trang này.', { kind: 'error' }); return; } focusAfterNav('raw-list', { 'raw.group': 'returned' }); setView('raw-orders'); }} />}
          {!gated && view === 'center' && <CenterView canForecast={canViewForecast(user)} canRegenerateAi={isOwner(user)} onNavigate={(v) => { setView(v as View); window.scrollTo({ top: 0 }); }} />}
          {!gated && view === 'overview' && <OverviewView onNavigate={(v) => goTo(v as View)} canRewriteAi={isOwner(user)} uiMoi={uiMoi} />}
          {!gated && uiMoi && view === 'overview-moi' && <OverviewMoiView onNavigate={(v) => goTo(v as View)} userName={user.displayName} />}
          {!gated && view === 'shift' && <ShiftView uiMoi={uiMoi} />}
          {!gated && view === 'custom' && <CustomReportView uiMoi={uiMoi} />}
          {!gated && view === 'compare' && <CompareView uiMoi={uiMoi} />}
          {!gated && canView(user, view) && view === 'growth' && <GrowthView key={activeDept} navDept={activeDept} uiMoi={uiMoi} />}
          {!gated && canView(user, view) && view === 'luong' && <LuongView onOpenSettings={!user.actingAs ? () => openSettings('luong') : undefined} />}
          {!gated && canView(user, view) && view === 'ho-so' && <StaffProfilePage uiMoi={uiMoi} onBack={profileBack ? () => { setView(profileBack); setProfileBack(null); } : undefined} />}
          {!gated && view === 'batches' && <BatchesView />}
          {!gated && view === 'raw-orders' && <RawOrdersView onSyncNow={() => { void syncRecentAll(true); }} syncing={autoSyncing} uiMoi={uiMoi} />}
          {!gated && view === 'customers' && <CustomersPage key={searchQuery} initialQ={searchQuery} canExport={canExport(user)} uiMoi={uiMoi} />}
          {!gated && view === 'dormant' && <CustomersView mode="dormant" canExport={canExport(user)} uiMoi={uiMoi} />}
          {!gated && view === 'repurchase' && <RepurchaseView uiMoi={uiMoi} />}
          {!gated && view === 'monthly' && <MonthlyView onNavigate={(v) => goTo(v as View)} uiMoi={uiMoi} />}
          {!gated && view === 'pipeline' && <PipelineView uiMoi={uiMoi} />}
          {!gated && view === 'van-don' && <VanDonView uiMoi={uiMoi} />}
          {!gated && view === 'calls' && <CallsView canExport={canExport(user)} uiMoi={uiMoi} />}
          {!gated && view === 'origin' && <OriginView uiMoi={uiMoi} />}
          {!gated && view === 'cskh-overview' && <TeamOverviewView key="cskh" team="cskh" kpi={canView(user, 'cskh-kpi')} uiMoi={uiMoi} onNavigate={(v) => { setView(v as View); window.scrollTo({ top: 0 }); }} />}
          {!gated && view === 'sale-overview' && <TeamOverviewView key="sale" team="sale" uiMoi={uiMoi} onNavigate={(v) => { setView(v as View); window.scrollTo({ top: 0 }); }} />}
          {/* Bỏ hẳn Việc của tôi (anh Vũ 31/10/2026: "xóa hẳn ngay cái việc của tôi"): khối này đọc D1 nhiều nhất kỳ 17/10. */}
          {!gated && view === 'mentor' && canView(user, 'mentor') && <MentorView />}
          {!gated && view === 'care' && <CareView uiMoi={uiMoi} />}
          {!gated && view === 'cskh-kpi' && canView(user, 'cskh-kpi') && <CskhKpiView owner={isOwner(user)} uiMoi={uiMoi} />}
          {!gated && view === 'sale-kpi' && canView(user, 'sale-kpi') && <SaleKpiView owner={isOwner(user)} uiMoi={uiMoi} />}
          {!gated && view === 'sale-teams' && <TeamGroupsView key="sale" team="sale" owner={isOwner(user)} uiMoi={uiMoi} />}
          {!gated && view === 'cskh-teams' && <TeamGroupsView key="cskh" team="cskh" owner={isOwner(user)} uiMoi={uiMoi} />}
          {!gated && view === 'cskh-analytics' && <CskhAnalyticsView uiMoi={uiMoi} />}
          {!gated && view === 'sale-analytics' && <SaleAnalyticsView uiMoi={uiMoi} />}
          {!gated && view === 'sale-quality' && <SaleQualityView uiMoi={uiMoi} />}
          {!gated && view === 'mkt-roas' && <MktRoasView owner={user.role === 'owner'} uiMoi={uiMoi} />}
          {!gated && view === 'uncounted' && <UncountedView uiMoi={uiMoi} />}
          {!gated && view === 'customer360' && <Customer360View uiMoi={uiMoi} />}
          {!gated && view === 'products' && <ProductsView uiMoi={uiMoi} />}
          {!gated && view === 'marketing' && <MarketingView uiMoi={uiMoi} onManageTeams={isOwner(user) ? () => openSettings('team') : undefined} onOpenRoas={canView(user, 'mkt-roas') ? () => goTo('mkt-roas') : undefined} />}
          {!gated && view === 'security' && <SecurityPanel user={user} uiMoi={uiMoi} />}
          {!gated && view === 'ai-ask' && isOwner(user) && <AiAskView onNavigate={(v) => goTo(v as View)} />}
          {!gated && workBoss && view === 'giao-viec' && <GiaoViecView uiMoi={uiMoi} />}
          {!gated && workBoss && view === 'giao-viec-chat' && <GiaoViecChatView uiMoi={uiMoi} />}
          {!gated && workBoss && view === 'giao-viec-hop' && <GiaoViecHopView uiMoi={uiMoi} />}
          {!gated && workBoss && view === 'giao-viec-zalo' && <GiaoViecZaloView uiMoi={uiMoi} />}
          {!gated && canNavigate('giao-viec-kpi') && view === 'giao-viec-kpi' && <GiaoViecKpiView owner={isOwner(user)} onOpen={(v) => goTo(v)} uiMoi={uiMoi} />}
          {!gated && workBoss && view === 'giao-viec-bao-cao' && <GiaoViecBaoCaoView uiMoi={uiMoi} />}
          {!gated && view === 'audit' && isOwner(user) && <AuditView uiMoi={uiMoi} />}
          {!gated && view === 'thoi-quen-xem' && isOwner(user) && <ThoiQuenXemView />}
          {!gated && view === 'dispatch' && isOwner(user) && <DispatchView />}
          {!gated && uiMoi && view === 'config' && isOwner(user) && cfgMoi(cfgSection)}
          {!gated && !uiMoi && view === 'config' && isOwner(user) && cfgSection === null && (
            <SettingsHub pills={pills} onOpen={(section) => section === 'me' ? goTo('security') : setCfgSection(section)} />
          )}
          {!gated && !uiMoi && view === 'config' && isOwner(user) && cfgSection !== null && (
            <div className="space-y-5">
              <SettingsSectionHeader section={cfgSection} onBack={() => setCfgSection(null)} pill={pills[cfgSection]} />
              {cfgSection === 'team' && <><TeamSheetPanel /><StaffStatusPanel /><PermissionTreePanel /><MarketingTeamsPanel /><div id="tai-khoan"><UsersPanel currentUser={user} Surface={Surface} /></div><HrSyncPanel /></>}
              {cfgSection === 'luong' && <LuongSettingsPanel />}
              {cfgSection === 'kpi' && <><DeptPosKpiPanel canEdit={isOwner(user)} /><TargetsPanel canEdit={isOwner(user)} /><HolidaysPanel canEdit={isOwner(user)} /><MetricChangesCard /></>}
          {cfgSection === 'data' && cfgPosConnect}
              {cfgSection === 'data' && <><div id="lich-dong-bo"><SchedulerPanel Surface={Surface} /></div><CatalogPanel /></>}
              {cfgSection === 'alert' && <><div id="canh-bao-telegram"><AlertPanel Surface={Surface} /></div><WatchPanel /></>}
              {cfgSection === 'sys' && <><div id="lich-tinh-nang"><LichNangPanel Surface={Surface} /></div><div id="sao-luu"><BackupPanel Surface={Surface} /></div></>}
              {cfgSection === 'look' && <CritterSettingPanel Surface={Surface} demo={demo} />}
            </div>
          )}
          </Suspense>
          </PageTitleCtx.Provider></DangXemOwner>
        </main>
      </SidebarInset>
      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail?.title}</DialogTitle>
            <DialogDescription>
              {detail?.phones.length ?? 0} số điện thoại ·{' '}
              {detail?.orders.length ?? 0} đơn liên quan
            </DialogDescription>
          </DialogHeader>
          {detail?.months && (
            <div className="rounded-xl bg-surface-2 p-3">
              <h3 className="mb-2 text-sm font-semibold">Kết quả theo tháng</h3>
              {detail.months.length ? (
                detail.months.map((m) => (
                  <div
                    key={m.month}
                    className="flex justify-between border-t py-2 text-sm"
                  >
                    <span>
                      {m.month} · {m.orders} đơn
                    </span>
                    <strong>{money(m.revenue)}</strong>
                  </div>
                ))
              ) : (
                <p className="text-sm text-ink-3">
                  Chưa có đơn giao thành công sau đợt cấp.
                </p>
              )}
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>POS</TableHead>
                <TableHead>Số điện thoại</TableHead>
                <TableHead>Đơn liên quan</TableHead>
                <TableHead className="text-right">
                  {detail?.valueKind === 'net'
                    ? 'Tiền hàng thuần'
                    : 'Giá trị chốt'}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail?.phones.map((key) => {
                const orders = detail.orders.filter(
                  (o) => customerKey(o.posId, o.phone) === key,
                );
                return (
                  <TableRow key={key}>
                    <TableCell>{posName(key.split(':')[0])}</TableCell>
                    <TableCell>{key.split(':')[1]}</TableCell>
                    <TableCell>
                      {orders.length ? orders.map((o) => o.id).join(', ') : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      {money(
                        orders.reduce(
                          (n, o) =>
                            n +
                            (detail?.valueKind === 'net'
                              ? o.netMerchandise
                              : o.hotValue),
                          0,
                        ),
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!customerDetail}
        onOpenChange={(open) => !open && setCustomerDetail(null)}
      >
        <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{customerDetail?.name}</DialogTitle>
            <DialogDescription>
              {customerDetail?.phone} ·{' '}
              {customerDetail && posName(customerDetail.posId)} ·{' '}
              {customerDetail && employeeName(customerDetail.employeeId)}
            </DialogDescription>
          </DialogHeader>
          {customerDetail && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-surface-2 p-4 text-sm">
                <div>
                  <span className="block text-ink-3">Tổng tiền</span>
                  <strong>{money(customerDetail.total)}</strong>
                </div>
                <div>
                  <span className="block text-ink-3">Số đơn</span>
                  <strong>{customerDetail.count}</strong>
                </div>
                <div>
                  <span className="block text-ink-3">Upsell</span>
                  <strong>{customerDetail.upsell} lần</strong>
                </div>
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Sản phẩm đã mua</h3>
                <p className="text-sm">
                  {customerDetail.products.length
                    ? customerDetail.products
                        .map((p) => `${p.name}: ${p.quantity}`)
                        .join(' · ')
                    : 'Chưa có đơn giao thành công'}
                </p>
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Lịch sử mua</h3>
                {customerDetail.purchases.length ? (
                  customerDetail.purchases.map((o) => (
                    <div
                      key={o.id}
                      className="flex justify-between border-b py-2 text-sm"
                    >
                      <span>
                        {dateText(o.createdAt)} · {o.id}
                      </span>
                      <strong>{money(o.netMerchandise)}</strong>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-ink-3">
                    Chưa từng mua.
                  </p>
                )}
              </div>
              <div>
                <h3 className="mb-2 font-semibold">Ghi chú</h3>
                <p className="text-sm text-ink-3">
                  {customerDetail.note || 'Chưa có ghi chú.'}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {findOpen && <FindEverything open onOpenChange={setFindOpen} can={canNavigate} scope={{ owner: isOwner(user) && !user.actingAs, teamFree: user.team === 'all' && lockedTeam === 'all' && !deptPage, posIds: user.posIds }}
        onBlock={(blk, r) => openBlock(blk, r.dept)}
        onRoute={(r: PageRoute) => { if (r.view === 'customers') { const q = takeNavHint('cust.q'); if (q) setSearchQuery(q); } goTo(r.view as View, r.dept); }} />}
      <Toaster />
    </SidebarProvider>
  );
}
