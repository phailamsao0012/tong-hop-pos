'use client';
import { AdvisorPanel } from './advisor-panel';

import { usePosIds, usePosStaffFilter } from './pos-store';
import { usePeriod } from './period-store';
import { ICON } from './icons';
import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Check, CheckCircle2, Filter, Megaphone, PackageCheck, Phone, Target, Truck, UsersRound } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { MarketingTeam } from '@/lib/teams/marketing-teams';
import { PeriodToolbar, PosChips } from './overview-view';
import { ChuThich, Th, ChartCard, Definitions, EmptyState, ErrorBox, KpiCard, PageHeader, ProgressBar, SegmentedControl, SkeletonKpis, SortTh, StatusChip, TableWrap, Toolbar, dmy, money, pct, shortMoney, toast, useSort, vi } from './ui-kit';
import { useApi, useUrlLoc } from './use-api';
import { StaleChip } from './stale-chip';
import { TrendNotes } from './overview-trends';
import { MktHeadline } from './mkt-headline';
import { MktTrendPanel } from './mkt-trend-panel';
import { LazyBlock } from './lazy-block';
import { TopBoPhan } from './top-bo-phan';
import { mktScopeLabel, personPick } from '@/lib/shared/mkt-person';
import { useTeam, useMktTeam, setMktTeam, useMktPerson, setMktPerson, setMktPersonPage, useBranch } from './team-store';
import { luuTrang } from '@/app/save-xlsx';
import { NutXuatTheoNgay, useXuatTheoNgay } from './xuat-theo-ngay';
import { trangMkt, trangMktKy, type ChiPhiNgay, type MktNgay } from '@/lib/shared/xuat-theo-ngay';
import { RANK_STAGES, rankByStage, type RankStage, type RankRow } from '@/lib/reports/mkt-rank';
import { SegmentHintNote } from './segment-hint-note';
import { MktProductsCard, MktRecentCard } from './mkt-compact-cards';
import { MktCskhCard } from './mkt-cskh-card';
import { MktCrossCard, type SaleTeamOption } from './mkt-cross-card';
import { MarketerDetailSheet } from './mkt-marketer-detail';
import { CANCEL_RATE_RED, cancelRateClass, chuNguong, CLOSE_RATE_RED, closeRateClass, ratePct, ratePctCapped, RETURN_RATE_RED, returnRateClass } from '@/lib/shared/close-rate';
import { ProductSplitHover, splitUrl } from './mkt-product-hover';
import { NumDetail } from './num-detail';
import { MktCellDialog, type CellPick, type CellValues } from './mkt-cell-dialog';
import type { MktCell } from '@/lib/reports/mkt-cell-orders';
import { POS } from '@/lib/shared/report-model';
import { mktCellDetail, type MktNumbers } from '@/lib/shared/num-detail';
import { COL_GROUPS, cancelReturnDetail, costIndex, deliveredDetail, newNetDetail, newPhonesDetail, whConfirmedDetail, whRate, newReceivedDetail, newReceivedRate, packedDetail, type ColGroup, type RankNums } from '@/lib/shared/mkt-rank-groups';
import { MktSheetBar, SheetLine } from './mkt-sheet-bar';
import { KhiMo, useCoNguoi, useLaNhanVien, useMo, useXemTeam } from './quyen-xem';
import { TOI_GIAN } from './tg/co';
import { ManMarketing, soTheoDon } from './tg/marketing';
import { DsThanh, HangSo, The, TheTab, ChoTai } from './tg/manh';
import { NutChon, NutLocThem, NutXuat } from './tg/nut-loc';
import { VaoKhe } from './tg/khe';
import type { SheetCompare } from '@/lib/shared/mkt-sheet-compare';

type Basis = 'created' | 'confirmed';
type Stage = 'all' | 'unconfirmed' | 'confirmed' | 'packed' | 'confirmed_now' | 'stock' | 'packing' | 'waiting' | 'shipping' | 'shipped' | 'delivered' | 'returned' | 'cancelled' | 'deleted';
type Summary = {
  orders: number; phones: number; gross: number; net: number; selectedRate: number | null; averageOrder: number | null; revenuePerPhone: number | null;
  createdOrders: number; createdPhones: number; createdNewPhones?: number; /** Trong đó SĐT đã chốt (25/11/2026). */ createdNewClosedPhones?: number; confirmedOrders: number; confirmationRate: number | null;
  shippedOrders: number; shippingRate: number | null; deliveredOrders: number; deliveryRate: number | null;
  returnedOrders: number; cancelledOrders: number;
  /** Tiền các đơn hoàn / hủy trong phạm vi đang xem, và doanh thu còn lại sau khi trừ. */ refundNet: number; netAfterRefund: number;
  /** Tách theo người bán: New = không thuộc CSKH (Sale chốt khách mới), CSKH = nhân viên CSKH bán. */
  newOrders: number; newNet: number; newAfterRefund: number; cskhOrders: number; cskhNet: number; cskhAfterRefund: number;
  /** DT đã nhận (27/11/2026): đơn đang ở Đã nhận / Đã thu tiền trong cùng nhóm đơn; New = phần Sale chốt. Số lưu cũ chưa có thì undefined. */ receivedNet?: number; newReceivedNet?: number; newReceivedOrders?: number;
};
// Bảng xếp hạng tách New / CSKH (anh Vũ 14/11/2026, ý sếp: "số đơn không được gộp, doanh thu cũng phải tách new và cskh"):
// Đơn New = đơn chốt do người bán Sale, Đơn CSKH = do người bán CSKH. TL chốt, tỉ lệ đi / hủy / hoàn chỉ tính đơn New (khớp Pancake lọc nhân viên SALE).
type OutStats = { createdNewPhones: number; newConfirmed: number; newWhConfirmed?: number; cskhConfirmed: number; newPacked: number; newCancelled: number; newReturned: number; shipNet: number; shipAfterRefund: number;
  /** Tiền đơn hủy / hoàn New (25/11/2026); số lưu cũ chưa có thì 0. */ newCancelledNet?: number; newReturnedNet?: number;
  /** DT đã nhận phần New (27/11/2026) và số đơn (01/12/2026). */ newReceivedNet?: number; newReceivedOrders?: number;
  newNet: number; newOrders: number; newAfterRefund: number; cskhNet: number; cskhOrders: number; cskhAfterRefund: number };
const outRates = (x: OutStats) => ({ close: ratePctCapped(x.newConfirmed, x.createdNewPhones), go: ratePct(x.newPacked, x.newConfirmed), cancel: ratePct(x.newCancelled, x.newConfirmed), ret: ratePct(x.newReturned, x.newConfirmed) });
const NEW_FIELDS = { createdNewPhones: 0, newConfirmed: 0, cskhConfirmed: 0, newPacked: 0, newCancelled: 0, newReturned: 0, newCancelledNet: 0, newReturnedNet: 0, shipNet: 0, shipAfterRefund: 0 };
type Ranking = Omit<RankRow, 'rankName' | 'stageMetrics'> & { everConfirmed: number; everPacked: number; packedCancelled: number; packedReturned: number; createdNewPhones: number; newConfirmed: number; newWhConfirmed?: number; cskhConfirmed: number; newPacked: number; newCancelled: number; newReturned: number; newCancelledNet?: number; newReturnedNet?: number; shipNet: number; shipAfterRefund: number } & { stageMetrics: Record<RankStage, Partial<Summary> & { orders: number; net: number }> };
type Marketer = Summary & Ranking & { marketerId: string; marketerName: string; marketingTeamName: string };
type MarketingTeamSummary = Summary & Ranking & { marketingTeamId: string; marketingTeamName: string; marketerCount: number };
type Product = { productKey: string; productName: string; orders: number; phones: number; quantity: number; lineTotal: number };
type RecentOrder = { id: string; orderId: string; posId?: string; posName: string; phone: string | null; createdAt: string; confirmedAt: string | null; status: string; marketer: string | null; seller: string | null; care: string | null; net: number; source: string | null; note: string | null };
type Report = {
  period: { start: string; end: string }; basis: Basis; stage: Stage; summary: Summary;
  byMarketer: Marketer[]; byTeam: MarketingTeamSummary[]; stageSummary: Record<RankStage, Partial<Summary> & { orders: number; net: number }>; afterPackSummary?: { everConfirmed: number; everPacked: number; packedCancelled: number; packedReturned: number; newCancelledNet?: number; newReturnedNet?: number }; byProduct: Product[]; recentOrders: RecentOrder[];
  marketerOptions: { id: string; name: string }[]; sellerOptions: { id: string; name: string }[]; careOptions: { id: string; name: string }[];
  sourceOptions: string[];
  productOptions: { key: string; name: string; orders: number }[];
  definitions: Record<string, string>;
};
type SortKey = 'rank' | 'name' | 'team' | 'created' | 'phones' | 'confirmed' | 'rate' | 'whRate' | 'atConfirmed' | 'atPacked' | 'goRate' | 'cancelRate' | 'returnRate' | 'cskhConfirmed' | 'orders' | 'net' | 'newNet' | 'newReceivedNet' | 'shipNet' | 'cskhNet' | 'refund' | 'afterRefund' | 'perPhone' | 'aov' | 'shipped' | 'delivered' | 'delivery' | 'returned' | 'newPhones' | 'cost' | 'roas';
// Số chi phí của bảng gộp, nhóm cột Chi phí: đúng số của /api/marketing/analytics (lib/reports/mkt-analytics.ts), ghép theo id.
type CostRow = MktNumbers & { id: string };
type CostData = { team?: string; current: MktNumbers; people: CostRow[]; teams: CostRow[]; unmatchedSheet?: { name: string; cost: number }[] };
type Nums = RankNums & OutStats;
/** Nhóm cột đang xem: ba nhóm của bảng gộp, hoặc "Tất cả" (cả ba cùng lúc). */
type ViewGroup = ColGroup | 'tatca' | /** Giao diện tối giản: chín cột chính vừa một màn. */ 'gon';
// Bảng xếp hạng gộp chỉ còn ~8 cột: bảng rộng theo nội dung, không kéo giãn hết bề ngang thẻ (anh Vũ 25/11/2026: "khoảng cách các cột bớt ô trống lại").
const RANK_TABLE_STYLE = { width: 'auto' } as const;
const roasText = (n: number | null | undefined) => n === null || n === undefined ? '—' : `${n.toFixed(2).replace('.', ',')}×`;
const roasClass = (n: number | null | undefined) => n === null || n === undefined ? '' : n >= 3 ? 'text-good' : n >= 1.5 ? 'text-warn' : 'text-bad';

/** Số đang hiện ở từng ô bấm được: tổng của khung danh sách phải bằng đúng số này. */
const cellValues = (x: Nums): CellValues => ({
  ve: x.createdNewPhones, chua: x.createdNewPhones - (x.createdNewClosedPhones ?? 0), new: x.newConfirmed, xnKho: x.newWhConfirmed, dt: x.newNet, dtNhan: x.newReceivedNet ?? 0,
  cskh: x.cskhNet, di: x.newPacked, huy: x.newCancelledNet ?? 0, hoan: x.newReturnedNet ?? 0, nhan: x.deliveredOrders,
});

const BASES: Record<Basis, string> = { created: 'Theo ngày tạo đơn', confirmed: 'Theo ngày xác nhận' };
const STAGES: Record<Stage, string> = {
  packed: 'Đóng hàng trở đi',
  all: 'Mọi đơn chưa xóa', unconfirmed: 'Mới / chờ xác nhận', confirmed: 'Đơn đã chốt (kể cả hủy sau đó)', confirmed_now: 'Hiện đang: đã xác nhận',
  stock: 'Chờ hàng / in / đã in', packing: 'Đang đóng hàng', waiting: 'Chờ chuyển hàng', shipping: 'Đã gửi hàng · đang giao',
  shipped: 'Đã cho ĐVVC / trạng thái sau đó', delivered: 'Đã nhận / đã thu tiền', returned: 'Đang hoàn / đã hoàn', cancelled: 'Đã hủy', deleted: 'Đã xóa',
};
const SORTS: Record<SortKey, string> = {
  rank: 'Hạng theo mốc',
  name: 'Tên marketer', team: 'Team Marketing', created: 'Đơn tạo', phones: 'Số điện thoại', confirmed: 'Đơn xác nhận', rate: 'TL chốt', whRate: 'Kho XN / Số về', atConfirmed: 'Đơn chốt New', cskhConfirmed: 'Đơn chốt CSKH', atPacked: 'Đơn đi (New)', goRate: 'Tỉ lệ đi', cancelRate: 'Tỉ lệ hủy', returnRate: 'Tỉ lệ hoàn', orders: 'Đơn theo mốc', net: 'Doanh thu', newNet: 'Doanh thu chốt', newReceivedNet: 'DT New đã nhận', shipNet: 'Doanh thu chuyển', cskhNet: 'Doanh thu CSKH', refund: 'Tiền hoàn / hủy', afterRefund: 'Doanh thu sau hoàn hủy', perPhone: 'Doanh thu / SĐT',
  aov: 'AOV', shipped: 'Đã cho ĐVVC', delivered: 'Đã nhận', delivery: 'Tỷ lệ giao thành công', returned: 'Hoàn / hủy',
  newPhones: 'Số về', cost: 'Chi phí', roas: 'ROAS',
};
const TEAM_SORTS = { ...SORTS, name: 'Tên team', team: 'Tên team' };

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { id: string; name: string }[] }) {
  return <Select value={value} items={{ __all: `Tất cả ${label}`, ...Object.fromEntries(options.map((x) => [x.id, x.name])) }} onValueChange={(v) => onChange(String(v))}>
    <SelectTrigger className="min-w-44 max-w-72" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="__all">Tất cả {label}</SelectItem>{options.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
  </Select>;
}

function MarketingTeamSelect({ teams, value, onChange, label = 'Team Marketing', onPos }: { teams: MarketingTeam[]; value: string; onChange: (value: string) => void; label?: string; onPos?: ((id: string) => boolean) | null }) {
  // Đang chọn POS: chỉ đếm và chỉ hiện team có người trên POS đó (anh Vũ 04/11/2026).
  const count = (t: MarketingTeam) => onPos ? t.memberIds.filter(onPos).length : t.memberIds.length;
  teams = onPos ? teams.filter((t) => count(t) > 0 || t.id === value) : teams;
  return <Select value={value} items={{ __all: 'Tất cả team MKT', __unassigned: 'Chưa phân nhóm', ...Object.fromEntries(teams.map((t) => [t.id, `${t.name} · ${count(t)} người`])) }} onValueChange={(v) => onChange(String(v))}>
    <SelectTrigger className="min-w-48" aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="__all">Tất cả team MKT</SelectItem><SelectItem value="__unassigned">Chưa phân nhóm</SelectItem>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} · {count(t)} người</SelectItem>)}</SelectContent>
  </Select>;
}

/** onOpenRoas chỉ có khi người xem được trang Chi phí & ROAS; không có thì không hiện khối số chính (chi phí, ROAS). */
export function MarketingView({ onManageTeams, onOpenRoas }: { onManageTeams?: () => void; onOpenRoas?: () => void }) {
  const { preset, start, end, setPreset, setStart, setEnd } = usePeriod();
  const [posIds, setPosIds] = usePosIds();
  const team = useTeam();
  // Mặc định theo ngày tạo đơn (anh Vũ 27/11/2026: doanh thu MKT theo ngày tạo); vẫn chọn được theo ngày xác nhận.
  const [basis, setBasis] = useState<Basis>('created');
  const [stage, setStage] = useState<Stage>('confirmed');
  const [rankStage, setRankStage] = useState<RankStage>('confirmed');
  const [otherStages, setOtherStages] = useState(false);
  const selectedMkt = useMktTeam();
  // Một người đang xem nằm ở bộ lọc chung của trang (anh Vũ 29/12/2026: "k có chế độ xem 1 người hả"), mọi khối cùng đọc một chỗ.
  const person = useMktPerson();
  const marketerId = person?.id ?? '__all';
  useEffect(() => { setMktPersonPage(true); return () => setMktPersonPage(false); }, []);
  const branch = useBranch();
  const marketingTeamId = selectedMkt?.id ?? '__all';
  const [rankingMode, setRankingMode] = useState<'marketer' | 'team'>('marketer');
  // Bảng xếp hạng gộp (25/11/2026): một bảng, nút chọn nhóm cột Chốt | Chi phí | Giao hàng.
  // "Tất cả" (anh Vũ 26/11/2026: "t nhớ nó dài lắm mà"): hiện cả ba nhóm trên một bảng, cuộn ngang trong khung bảng.
  // Mặc định "Tất cả" (anh Vũ 27/11/2026 8h23: "ok để Tất cả cột làm mặc định"); không nhớ lựa chọn giữa các lần mở như trước.
  const [colGroup, setColGroup] = useState<ViewGroup>(TOI_GIAN ? 'gon' : 'tatca');
  const [sheet, setSheet] = useState<SheetCompare | null>(null);
  const [marketingTeams, setMarketingTeams] = useState<MarketingTeam[]>([]);
  const setMarketingTeamId = (id: string) => setMktTeam(id === '__all' ? null : { id, name: marketingTeams.find((t) => t.id === id)?.name ?? (id === '__unassigned' ? 'Không thuộc team MKT' : 'đã chọn') });
  const [sellerId, setSellerId] = useState('__all');
  const [careId, setCareId] = useState('__all');
  const [productKey, setProductKey] = useState('__all');
  const [source, setSource] = useState('__all');
  // Team Sale (anh Vũ 12/11/2026): lọc cả trang theo đơn do team Sale đó xác nhận; chọn team Sale thì ẩn chi phí.
  const [saleTeam, setSaleTeam] = useState('__all');
  // Bấm tên marketer mở khung chi tiết (anh Vũ 12/11/2026); hồ sơ là nút trong khung.
  const [detailId, setDetailId] = useState<string | null>(null);
  // Bấm ô ở bảng xếp hạng: khung danh sách đơn / số của ô đó (anh Vũ duyệt 11/12/2026 "ok popup đơn chốt").
  const [pick, setPick] = useState<CellPick | null>(null);
  const laNhanVien = useLaNhanVien(), mo = useMo(), coMkt = useCoNguoi()('mkt'), xemTeam = useXemTeam();
  const saleTeamList = useApi<{ teams: SaleTeamOption[] }>('/api/teams?list=1&team=sale', { keep: true });
  const sort = useSort<SortKey>('rank'), datSap = sort.setKey;
  // Chọn POS nào chỉ hiện người có tài khoản trên POS đó (anh Vũ 04/11/2026: "chỉ có tên của các thành viên trong pos đó thôi");
  // tổng đơn duy nhất giữ nguyên như các mục khác (#113).
  const onPos = usePosStaffFilter();
  const saleTeams = useMemo(() => (saleTeamList.data?.teams ?? []).filter((t) => !onPos || t.memberRefs.some((m) => onPos(m.id))), [saleTeamList.data, onPos]);
  useEffect(() => {
    void fetch('/api/marketing-teams', { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<{ teams: MarketingTeam[] }> : { teams: [] }).then((body) => setMarketingTeams(body.teams)).catch(() => undefined);
  }, []);

  const url = useMemo(() => {
    const p = new URLSearchParams({ start, end, posIds: posIds.join(','), basis, stage, marketingTeamId });
    if (marketingTeamId !== '__all') p.set('mktTeam', marketingTeamId);
    if (branch) p.set('branch', branch);
    // Nút Sale / CSKH đầu trang lọc theo người bán trên đơn (anh Vũ 12/10/2026: trước đây trang này bỏ qua nút nên Sale, CSKH ra cùng một số).
    if (team !== 'all') p.set('team', team);
    if (marketerId !== '__all') p.set('marketerId', marketerId);
    if (sellerId !== '__all') p.set('sellerId', sellerId);
    if (careId !== '__all') p.set('careId', careId);
    if (productKey !== '__all') p.set('productKey', productKey);
    if (source !== '__all') p.set('source', source);
    if (saleTeam !== '__all') p.set('saleTeam', saleTeam);
    return `/api/reports/marketing?${p}`;
  }, [start, end, posIds, team, basis, stage, branch, marketingTeamId, marketerId, sellerId, careId, productKey, source, saleTeam]);
  const { data, at, stale, loading, error, reload } = useApi<Report>(url, { keep: false });
  const productUrl = splitUrl(url);
  // Chi phí chỉ khi người xem được trang Chi phí & ROAS và không lọc team Sale (chi phí là của Marketing); chỉ tải khi mở nhóm Chi phí hoặc sắp theo chi phí.
  const noCost = !onOpenRoas || saleTeam !== '__all';
  const costOn = !noCost && (colGroup === 'chiphi' || colGroup === 'tatca' || colGroup === 'gon' || sort.key === 'cost' || sort.key === 'roas');
  const costUrl = useMemo(() => {
    if (!costOn) return null;
    const p = new URLSearchParams({ start, end, posIds: posIds.join(',') });
    if (team !== 'all') p.set('team', team);
    if (marketerId !== '__all') p.set('marketerId', marketerId); else if (marketingTeamId !== '__all') p.set('teamId', marketingTeamId);
    return `/api/marketing/analytics?${p}`;
  }, [costOn, start, end, posIds, team, marketingTeamId, marketerId]);
  const costApi = useApi<CostData>(costUrl, { keep: true });
  const costPeople = useMemo(() => costIndex(costApi.data?.people), [costApi.data]);
  const costTeams = useMemo(() => costIndex(costApi.data?.teams), [costApi.data]);
  // Xem Tất cả: DT chốt nhóm Chi phí là DT New (như cột DT chốt bảng trên cũ); nút Sale / CSKH thì là doanh thu bộ phận đó.
  const costSeg = costApi.data?.team ?? 'all';
  const s = data?.summary;
  const totalLabel = mktScopeLabel(person, selectedMkt ? { id: selectedMkt.id, name: marketingTeams.find((t) => t.id === selectedMkt.id)?.name ?? selectedMkt.name } : null);
  const sortedRows = useMemo(() => sort.apply((data?.byMarketer ?? []).filter((r) => !onPos || onPos(r.marketerId)).map((r) => ({ ...r, ...(!otherStages ? r.stageMetrics[rankStage] : {}) })), (r, k) => {
    switch (k) {
      case 'name': return r.marketerName;
      case 'team': return r.marketingTeamName;
      case 'created': return r.createdOrders;
      case 'phones': return r.createdPhones;
      case 'confirmed': return r.confirmedOrders;
      case 'rate': return outRates(r).close;
      case 'whRate': return whRate(r) ?? -1;
      case 'atConfirmed': return r.newConfirmed;
      case 'cskhConfirmed': return r.cskhConfirmed;
      case 'atPacked': return r.newPacked;
      case 'goRate': return outRates(r).go;
      case 'cancelRate': return outRates(r).cancel;
      case 'returnRate': return outRates(r).ret;
      case 'orders': return r.orders;
      case 'net': return r.net;
      case 'newNet': return r.newNet;
      case 'newReceivedNet': return r.newReceivedNet ?? -1;
      case 'shipNet': return r.shipNet;
      case 'cskhNet': return r.cskhNet;
      case 'refund': return r.refundNet;
      case 'afterRefund': return r.netAfterRefund;
      case 'perPhone': return r.revenuePerPhone;
      case 'aov': return r.averageOrder;
      case 'shipped': return r.shippedOrders;
      case 'delivered': return r.deliveredOrders;
      case 'delivery': return r.deliveryRate;
      case 'returned': return r.returnedOrders + r.cancelledOrders;
      case 'newPhones': return r.createdNewPhones;
      case 'cost': return costPeople.get(r.marketerId)?.cost ?? -1;
      case 'roas': return costPeople.get(r.marketerId)?.roas ?? -1;
      default: return 0;
    }
  }), [data, sort, rankStage, otherStages, onPos, costPeople]);
  const sortedTeamRows = useMemo(() => sort.apply((data?.byTeam ?? []).map((r) => {
    if (!onPos) return r;
    // Số marketer chỉ đếm người trên POS; team không còn ai trên POS và không có đơn thì ẩn.
    const configured = marketingTeams.find((t) => t.id === r.marketingTeamId);
    const inTeam = (id: string) => configured ? configured.memberIds.includes(id) : !marketingTeams.some((t) => t.memberIds.includes(id));
    const members = (data?.byMarketer ?? []).filter((m) => inTeam(m.marketerId) && onPos(m.marketerId)).length;
    const onPosMembers = configured ? configured.memberIds.filter(onPos).length : members;
    return onPosMembers || members || r.createdOrders || r.orders ? { ...r, marketerCount: members } : null;
  }).filter((r): r is NonNullable<typeof r> => !!r).map((r) => ({ ...r, ...(!otherStages ? r.stageMetrics[rankStage] : {}) })), (r, k) => {
    switch (k) {
      case 'name': case 'team': return r.marketingTeamName;
      case 'created': return r.createdOrders;
      case 'phones': return r.createdPhones;
      case 'confirmed': return r.confirmedOrders;
      case 'rate': return outRates(r).close;
      case 'whRate': return whRate(r) ?? -1;
      case 'atConfirmed': return r.newConfirmed;
      case 'cskhConfirmed': return r.cskhConfirmed;
      case 'atPacked': return r.newPacked;
      case 'goRate': return outRates(r).go;
      case 'cancelRate': return outRates(r).cancel;
      case 'returnRate': return outRates(r).ret;
      case 'orders': return r.orders;
      case 'net': return r.net;
      case 'newNet': return r.newNet;
      case 'newReceivedNet': return r.newReceivedNet ?? -1;
      case 'shipNet': return r.shipNet;
      case 'cskhNet': return r.cskhNet;
      case 'refund': return r.refundNet;
      case 'afterRefund': return r.netAfterRefund;
      case 'perPhone': return r.revenuePerPhone;
      case 'aov': return r.averageOrder;
      case 'shipped': return r.shippedOrders;
      case 'delivered': return r.deliveredOrders;
      case 'delivery': return r.deliveryRate;
      case 'returned': return r.returnedOrders + r.cancelledOrders;
      case 'newPhones': return r.createdNewPhones;
      case 'cost': return costTeams.get(r.marketingTeamId)?.cost ?? -1;
      case 'roas': return costTeams.get(r.marketingTeamId)?.roas ?? -1;
      default: return 0;
    }
  }), [data, sort, rankStage, otherStages, onPos, marketingTeams, costTeams]);
  const setMarketerId = (id: string) => setMktPerson(personPick(id, [...(data?.marketerOptions ?? []), ...(data?.byMarketer ?? []).map((x) => ({ id: x.marketerId, name: x.marketerName }))], marketingTeams));
  // Mở bằng đường dẫn chỉ có mã: điền tên và team khi đã tải xong, để thanh lọc và dòng báo phía trên hiện đúng tên.
  useEffect(() => {
    if (!person || person.name && person.team) return;
    const full = personPick(person.id, data?.marketerOptions ?? [], marketingTeams);
    if (full && (full.name && !person.name || full.team && !person.team)) setMktPerson({ ...full, name: person.name || full.name });
  }, [person, data, marketingTeams]);
  // Hạng theo DT chốt (trước gọi DT New) rồi đơn New ở mốc đang chọn (đơn CSKH không cộng vào hạng).
  const newOnly = <T extends { orders: number; net: number; newOrders?: number; newNet?: number }>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, orders: v.newOrders ?? 0, net: v.newNet ?? 0 }])) as Record<RankStage, T>;
  const rows = rankByStage(sortedRows.map((r) => ({ ...r, rankName: r.marketerName, stageMetrics: newOnly(otherStages ? { ...r.stageMetrics, [stage]: { orders: r.orders, net: r.net, newOrders: r.newOrders, newNet: r.newNet } } : r.stageMetrics) })), otherStages ? stage : rankStage, 'net')
    .map((r) => ({ ...r, ...(!otherStages ? r.stageMetrics[rankStage] : {}) }));
  const teamRows = rankByStage(sortedTeamRows.map((r) => ({ ...r, rankName: r.marketingTeamName, stageMetrics: newOnly(otherStages ? { ...r.stageMetrics, [stage]: { orders: r.orders, net: r.net, newOrders: r.newOrders, newNet: r.newNet } } : r.stageMetrics) })), otherStages ? stage : rankStage, 'net')
    .map((r) => ({ ...r, ...(!otherStages ? r.stageMetrics[rankStage] : {}) }));
  if (sort.key !== 'rank') {
    const marketerOrder = new Map(sortedRows.map((r, i) => [r.marketerId, i]));
    const teamOrder = new Map(sortedTeamRows.map((r, i) => [r.marketingTeamId, i]));
    rows.sort((a, b) => marketerOrder.get(a.marketerId)! - marketerOrder.get(b.marketerId)!);
    teamRows.sort((a, b) => teamOrder.get(a.marketingTeamId)! - teamOrder.get(b.marketingTeamId)!);
  }
  const rankingSummary = { ...s, ...(!otherStages ? data?.stageSummary[rankStage] : {}) } as Summary;
  const rankColumns = (r: { stageRate: number | null; rankShift: number }) => <>
    {!otherStages && rankStage !== 'confirmed' && <td className={`n ${r.rankShift > 0 ? 'text-primary' : r.rankShift < 0 ? 'text-bad' : 'text-ink-3'}`} title="Cách tính: hạng Chốt trừ hạng ở mốc đang chọn.">{r.rankShift > 0 ? `▲ ${r.rankShift}` : r.rankShift < 0 ? `▼ ${-r.rankShift}` : '–'}</td>}
  </>;

  // ROAS để cột cuối nhóm Chi phí (anh Vũ 25/11/2026: "roas là thông số k quan trọng, cho xuống cuối cùng").
  // Bảng gộp (anh Vũ 25/11/2026): nhóm cột Chốt | Chi phí | Giao hàng; Hạng, Đổi hạng, Marketer luôn hiện. Cột cũ bỏ khỏi bảng nằm trong khung rê chuột.
  // Số và công thức giữ nguyên: Chốt / Giao hàng lấy từ /api/reports/marketing (như trước), Chi phí lấy từ /api/marketing/analytics (như bảng Marketer cũ ở khối trên).
  const detailScope = start === end ? dmy(start) : `${dmy(start)}–${dmy(end)}`;
  const dialogScope = `${detailScope} · ${posIds.length && posIds.length < POS.length ? POS.filter((x) => posIds.includes(x.id)).map((x) => x.name).join(', ') : 'Mọi POS'}`;
  const sub = (text: string, title?: string) => <span className="block w-0 min-w-full whitespace-normal text-[11px] font-normal text-ink-3" title={title}>{text}</span>;
  const GROUP_COLS = 7;
  /** all = đang xem "Tất cả": nhóm Chi phí bỏ cột DT chốt (đã có ở nhóm Chốt). */
  const headsOf = (g: ColGroup, all: boolean) => g === 'chot' ? <>
    {/* Bỏ cột Số đã chốt, thay bằng Số về (anh Vũ 08/12/2026: "số chốt với đơn new là 1 mà… cái cần là số về, số chốt, đơn new"). Số đã chốt còn trong khung rê chuột. */}
    <SortTh k="newPhones" label="Số về" hint="SĐT khác nhau trên đơn tạo trong kỳ đã chia cho Sale, là mẫu số của TL chốt. Rê chuột: trong đó đã chốt, chưa chốt, đơn tạo." sort={sort} />
    <SortTh k="atConfirmed" label="Đơn New" hint="Đơn chốt do người bán Sale (New): đã xác nhận, xếp vào kỳ theo mốc ngày đang chọn, kể cả sau đó hủy / hoàn (đã chốt là chốt); trừ đơn xoá." sort={sort} />
    <SortTh k="rate" label="TL chốt" hint={`Đơn New ÷ SĐT trên đơn chia cho Sale, tối đa 100% (xem theo ngày xác nhận thì đơn chốt có thể gồm đơn tạo từ kỳ trước). Dưới ${chuNguong(CLOSE_RATE_RED)}% tô đỏ.`} sort={sort} />
    <SortTh k="whRate" label="Kho XN / Số về" hint="Đơn New kho đã nhận (sang Đang đóng hàng trở đi, kể cả hủy / hoàn sau đó) ÷ Số về, tối đa 100%. Đơn Sale mới chốt mà kho chưa nhận đóng thì chưa tính. Dòng nhỏ: số đơn. Bấm để xem từng đơn." sort={sort} />
    <SortTh k="newNet" label="DT chốt" hint="Tiền mọi đơn New đã chốt trong kỳ, kể cả đơn hủy / hoàn sau đó (đã chốt là chốt). Dòng nhỏ: sau hoàn hủy. Rê chuột: tiền hoàn hủy, DT / SĐT, AOV." sort={sort} />
    <SortTh k="newReceivedNet" label="DT New đã nhận" hint="Tiền các đơn New đã chốt mà khách đã nhận hàng / đã trả tiền (trạng thái Đã nhận, Đã thu tiền). Luôn ≤ DT chốt. Dòng nhỏ: % của DT chốt, số đơn." sort={sort} />
    {/* Đơn CSKH + DT CSKH gộp một cột hai dòng (01/12/2026) để thêm cột DT New đã nhận mà bảng không rộng hơn. Sắp theo số đơn CSKH: ô chọn sắp xếp. */}
    <SortTh k="cskhNet" label="DT CSKH" hint="Đơn chốt do người bán CSKH, cùng cách đếm, không cộng vào Đơn New. Số lớn: tiền; dòng nhỏ: số đơn CSKH, sau hoàn hủy." sort={sort} />
  </> : g === 'chiphi' ? <>
    <SortTh k="cost" label="Chi phí" hint="Chi phí QC trên sheet CPQC (và nhập tay) theo ngày. Số như bảng Marketer cũ ở khối số chính." sort={sort} />
    {!all && <Th className="n" hint="DT chốt theo ngày tạo đơn (đơn New khi xem Tất cả), cùng số dùng tính ROAS.">DT chốt</Th>}
    <Th className="n" hint="Chi phí ÷ đơn New của người có chi phí.">CP / đơn New</Th>
    <Th className="n" hint="Chi phí ÷ số của người có chi phí.">CP / số</Th>
    <Th className="n" hint="Chi phí ÷ DT chốt của người có chi phí.">% CP / DT chốt</Th>
    <Th className="n" hint="Chi phí ÷ DT New đã nhận của người có chi phí. Đã nhận = đơn New đã chốt, tạo trong kỳ, đang ở Đã nhận / Đã thu tiền. Đơn đang giao chưa tính, nên kỳ gần đây tỉ lệ này cao hơn thật. Bấm số để mở danh sách đơn.">% CP / DT đã nhận</Th>
    <SortTh k="roas" label="ROAS" hint="DT chốt của người có chi phí ÷ chi phí. Xanh từ 3×, vàng từ 1,5×, đỏ dưới 1,5×." sort={sort} />
  </> : <>
    <SortTh k="atPacked" label="Đơn đi" hint="Đơn New đã vào Đang đóng hàng trở đi (đóng hàng, chờ lấy, đã gửi, đã nhận, hoàn, hủy sau đóng hàng). Rê chuột: Đã cho ĐVVC." sort={sort} />
    <SortTh k="shipNet" label="DT chuyển" hint="Tiền các đơn ở cột Đơn đi (đã đóng hàng trở đi), kể cả đơn hủy / hoàn sau đó; luôn ≤ DT chốt. Dòng nhỏ đã trừ hoàn hủy." sort={sort} />
    <SortTh k="goRate" label="Tỉ lệ đi" hint="Đơn đi ÷ Đơn New." sort={sort} />
    <SortTh k="cancelRate" label="Hủy" hint={`Số lớn: tiền đơn New đã chốt rồi hủy khi chưa giao ĐVVC. Dòng nhỏ: tỉ lệ hủy = số đơn đó ÷ Đơn New, từ ${chuNguong(CANCEL_RATE_RED)}% tô đỏ. Sắp xếp theo tỉ lệ.`} sort={sort} />
    <SortTh k="returnRate" label="Hoàn" hint={`Số lớn: tiền đơn New đang hoàn / đã hoàn + hủy sau khi đã giao ĐVVC. Dòng nhỏ: tỉ lệ hoàn = số đơn đó ÷ Đơn New, từ ${chuNguong(RETURN_RATE_RED)}% tô đỏ. Sắp xếp theo tỉ lệ.`} sort={sort} />
    <SortTh k="delivered" label="Đã nhận" hint="Đơn đã nhận / đã thu tiền theo mốc. Rê chuột: % giao thành công." sort={sort} />
  </>;
  const gonHeads = <>
    <SortTh k="newPhones" label="Số về" hint="SĐT khác nhau trên đơn tạo trong kỳ đã chia cho Sale." sort={sort} />
    <SortTh k="atConfirmed" label="Đơn New" hint="Đơn Sale chốt, kể cả hủy hoặc hoàn sau đó." sort={sort} />
    <SortTh k="rate" label="Tỷ lệ chốt" hint={`Đơn New chia số về, tối đa 100%. Dưới ${chuNguong(CLOSE_RATE_RED)}% tô đỏ.`} sort={sort} />
    <SortTh k="newNet" label="Sale chốt" hint="Tiền đơn New, kể cả hủy hoặc hoàn sau đó." sort={sort} />
    <SortTh k="newReceivedNet" label="Đã nhận" hint="Tiền đơn New khách đã nhận hoặc đã trả tiền." sort={sort} />
    <SortTh k="cskhNet" label="CSKH chốt" hint="Tiền đơn có Marketer do CSKH chốt, không cộng vào Sale chốt." sort={sort} />
    {!noCost && <><SortTh k="cost" label="Chi phí" hint="Theo sheet CPQC và nhập tay." sort={sort} /><Th className="n" hint="Chi phí chia đơn New.">Phí một đơn</Th><Th className="n" hint="Chi phí chia số về.">Phí một số</Th></>}
  </>;
  const groupHeads = colGroup === 'gon' ? gonHeads : colGroup === 'tatca' ? <>{headsOf('chot', true)}{!noCost && headsOf('chiphi', true)}{headsOf('giao', true)}</> : headsOf(colGroup, false);
  const dash = (n: number, why?: string) => Array.from({ length: n }, (_, i) => <td key={i} className="n text-ink-3" title={why}>—</td>);
  type SheetRow = SheetCompare['byMarketer'] extends Map<string, infer V> ? V : never;
  // Bấm "Xem đơn đã nhận" trong khung DT New đã nhận: giữ mọi bộ lọc, chỉ đổi Trạng thái sang Đã nhận / đã thu tiền (và lọc marketer của dòng); danh sách ở mục Đơn gần nhất.
  const openReceived = (id: string | null) => {
    setStage('delivered');
    if (id) setMarketerId(id);
    toast('Đã lọc trạng thái Đã nhận / đã thu tiền. Danh sách đơn ở mục Đơn gần nhất cuối trang.');
  };
  /** Bấm ô % CP / DT đã nhận: danh sách đơn cộng đúng bằng mẫu số, tức cùng phạm vi với cột chi phí (ngày tạo đơn, POS, team, người có chi phí). */
  const moDaNhan = (cost: CostRow, name: string, rowKey?: string) => {
    if (!rowKey || cost.costShareReceived == null) return undefined;
    const q = new URLSearchParams({ start, end, posIds: posIds.join(','), basis: 'created', stage: 'confirmed' });
    if (team !== 'all') q.set('team', team);
    if (marketingTeamId !== '__all') q.set('mktTeam', marketingTeamId);
    if (marketerId !== '__all') q.set('marketerId', marketerId);
    const nguoi = rowKey.startsWith('m:') ? [] : (costApi.data?.people ?? []).filter((x) => x.cost > 0).map((x) => x.id);
    return () => setPick({ row: rowKey, name, cell: 'dtNhan', values: { dtNhan: cost.coveredReceived ?? 0 }, rieng: { query: q.toString(), nguoi, nhan: 'Đã chốt, theo ngày tạo đơn, người có chi phí' } });
  };
  /** split: mã marketer / null (dòng tổng) cho khung tách sản phẩm; undefined = không có (team, người ngoài POS). */
  const tien = TOI_GIAN ? shortMoney : money;
  const cellsOf = (g: ColGroup, all: boolean, x: Nums, name: string, cost: CostRow | null | undefined, sh?: SheetRow, split?: string | null, rowKey?: string) => {
    const r = outRates(x), ctx = { name, scope: detailScope };
    // Ô tiền theo mốc (DT chốt, DT New đã nhận, DT CSKH) chỉ mở khi đang xem một mốc xếp hạng: danh sách tính theo đúng mốc đó.
    const open = (cell: MktCell) => (rowKey && !(otherStages && (cell === 'dt' || cell === 'dtNhan' || cell === 'cskh')) ? () => setPick({ row: rowKey, name, cell, values: cellValues(x) }) : undefined);
    if (g === 'chot') return <>
      <td className="n font-semibold"><NumDetail spec={newPhonesDetail(x, ctx)} onOpen={open('ve')} more={split === undefined ? undefined : () => <ProductSplitHover url={productUrl} marketerId={split} field="phones"><span className="text-[11px] font-semibold text-primary">Tách theo sản phẩm ›</span></ProductSplitHover>}>{vi.format(x.createdNewPhones)}</NumDetail></td>
      <td className="n" title={`${vi.format(x.newConfirmed)} đơn New · trên ${vi.format(x.createdNewClosedPhones ?? 0)} số đã chốt`}><NumDetail spec={null} onOpen={open('new')}>{vi.format(x.newConfirmed)}</NumDetail></td>
      <td className={`n ${closeRateClass(r.close)}`} title={`${vi.format(x.newConfirmed)} đơn New / ${vi.format(x.createdNewPhones)} SĐT chia cho Sale`}>{r.close === null ? '—' : pct(r.close)}</td>
      {x.newWhConfirmed === undefined ? <td className="n text-ink-3" title="Số lưu từ trước khi có cột này, tải lại để xem">—</td> : <td className="n font-semibold"><NumDetail spec={whConfirmedDetail(x, ctx)} onOpen={open('xnKho')}>{whRate(x) === null ? '—' : pct(whRate(x)!)}</NumDetail>{sub(`${vi.format(x.newWhConfirmed)} đơn`)}</td>}
      <td className="n"><NumDetail spec={newNetDetail(x, ctx)} onOpen={open('dt')}>{tien(x.newNet)}</NumDetail>{sub(`sau hoàn hủy ${shortMoney(x.newAfterRefund)}`, `${vi.format(x.newOrders)} đơn · sau hoàn hủy ${money(x.newAfterRefund)}`)}</td>
      {x.newReceivedNet === undefined ? <td className="n text-ink-3" title="Số lưu từ trước khi có cột này, tải lại để xem">—</td> : <td className="n" title={`${money(x.newReceivedNet)} ÷ ${money(x.newNet)} DT chốt = ${pct(newReceivedRate(x), 1)}`}>
        <NumDetail spec={newReceivedDetail(x, ctx)} onOpen={open('dtNhan')} more={split === undefined ? undefined : () => <button type="button" className="tap self-start text-[11px] font-semibold text-primary hover:underline" onClick={() => openReceived(split)}>Xem đơn đã nhận ›</button>}>{tien(x.newReceivedNet)}</NumDetail>
        {sub(`${pct(newReceivedRate(x), 0)} DT chốt${x.newReceivedOrders === undefined ? '' : ` · ${vi.format(x.newReceivedOrders)} đơn`}`)}</td>}
      <td className="n"><NumDetail spec={null} onOpen={open('cskh')}>{tien(x.cskhNet)}</NumDetail>{sub(`${vi.format(x.cskhConfirmed)} đơn`, `${vi.format(x.cskhConfirmed)} đơn chốt CSKH`)}{sub(`sau hoàn hủy ${shortMoney(x.cskhAfterRefund)}`, `${vi.format(x.cskhOrders)} đơn · sau hoàn hủy ${money(x.cskhAfterRefund)}`)}</td>
    </>;
    if (g === 'chiphi') {
      const cols = all ? GROUP_COLS - 1 : GROUP_COLS;
      if (noCost) return dash(cols, 'Không hiện chi phí khi lọc team Sale (chi phí là của Marketing).');
      if (!cost) return dash(cols, costApi.loading ? 'Đang tải chi phí…' : 'Không có dòng chi phí');
      const share = cost.costShare == null ? null : cost.costShare * 100;
      const cmp = !!sheet && !!sh, ok = !!sh && cmp && sh.counted && !sh.noSheet;
      return <>
        <td className="n"><NumDetail spec={mktCellDetail('cost', cost, ctx)}>{shortMoney(cost.cost)}</NumDetail>{sh && cmp && sub(`CP sheet ${shortMoney(sh.sheet.cost)}`, `Chi phí QC marketer ghi trên sheet: ${money(sh.sheet.cost)}`)}</td>
        {!all && <td className="n"><NumDetail spec={mktCellDetail(costSeg === 'all' ? 'newNet' : 'net', cost, ctx)}>{shortMoney(costSeg === 'all' ? cost.newNet ?? 0 : cost.net)}</NumDetail>
          {sh && cmp && (!sh.counted ? <span className="block text-[11px] font-normal text-warn">không so (chưa có hậu tố MKT)</span> : sh.noSheet ? <span className="block text-[11px] font-normal text-ink-3">sheet chưa ghi</span> : <SheetLine sheet={sh.sheet.revenue} pos={sh.posNet} fmt={shortMoney} />)}</td>}
        <td className="n"><NumDetail spec={mktCellDetail('cpc', cost, ctx)}>{cost.costPerClosed === null ? '—' : shortMoney(cost.costPerClosed)}</NumDetail>{sh && ok && <SheetLine label="đơn sheet" sheet={sh.sheet.orders} pos={sh.posClosed} fmt={(n) => vi.format(n)} />}</td>
        <td className="n"><NumDetail spec={mktCellDetail('cpl', cost, ctx)}>{cost.costPerLead === null ? '—' : shortMoney(cost.costPerLead)}</NumDetail>{sh && ok && <SheetLine label="số sheet" sheet={sh.sheet.phones} pos={sh.posPhones} fmt={(n) => vi.format(n)} />}</td>
        <td className="n"><NumDetail spec={mktCellDetail('share', cost, ctx)}>{share === null ? '—' : pct(share)}</NumDetail></td>
        <td className="n"><NumDetail spec={mktCellDetail('shareNhan', cost, { ...ctx, ordersHint: true })} onOpen={moDaNhan(cost, name, rowKey)}>{cost.costShareReceived == null ? '—' : pct(cost.costShareReceived * 100)}</NumDetail></td>
        <td className={`n ${roasClass(cost.roas)}`}><NumDetail spec={mktCellDetail('roas', cost, ctx)}>{roasText(cost.roas)}</NumDetail></td>
      </>;
    }
    return <>
      <td className="n"><NumDetail spec={packedDetail(x, ctx)} onOpen={open('di')}>{vi.format(x.newPacked)}</NumDetail></td>
      <td className="n">{tien(x.shipNet)}{sub(`sau hoàn hủy ${shortMoney(x.shipAfterRefund)}`, `${vi.format(x.newPacked)} đơn đi · sau hoàn hủy ${money(x.shipAfterRefund)}`)}</td>
      <td className="n" title={`${vi.format(x.newPacked)} đơn đi / ${vi.format(x.newConfirmed)} đơn New`}>{r.go === null ? '—' : pct(r.go)}</td>
      {/* Ô hủy / hoàn: tiền ở trên, % ở dưới (anh Vũ 25/11/2026: "muốn thấy cả 2 nma k muốn thêm cột"). % vẫn tô đỏ theo ngưỡng cũ. */}
      <td className="n"><NumDetail spec={cancelReturnDetail('cancel', x, ctx)} onOpen={open('huy')}>{tien(x.newCancelledNet ?? 0)}</NumDetail><span className={`block text-[11px] font-semibold ${cancelRateClass(r.cancel) || 'text-ink-3'}`} title={`${vi.format(x.newCancelled)} đơn hủy / ${vi.format(x.newConfirmed)} đơn New`}>{r.cancel === null ? '—' : pct(r.cancel)}</span></td>
      <td className="n"><NumDetail spec={cancelReturnDetail('return', x, ctx)} onOpen={open('hoan')}>{tien(x.newReturnedNet ?? 0)}</NumDetail><span className={`block text-[11px] font-semibold ${returnRateClass(r.ret) || 'text-ink-3'}`} title={`${vi.format(x.newReturned)} đơn hoàn / ${vi.format(x.newConfirmed)} đơn New`}>{r.ret === null ? '—' : pct(r.ret)}</span></td>
      <td className="n"><NumDetail spec={deliveredDetail(x, ctx)} onOpen={open('nhan')}>{vi.format(x.deliveredOrders)}</NumDetail></td>
    </>;
  };
  const gonCells = (x: Nums, name: string, cost: CostRow | null | undefined, split?: string | null, rowKey?: string) => {
    const r = outRates(x), ctx = { name, scope: detailScope }, moc = (cell: MktCell) => otherStages && ['dt', 'dtNhan', 'cskh'].includes(cell);
    const open = (cell: MktCell) => (rowKey && !moc(cell) ? () => setPick({ row: rowKey, name, cell, values: cellValues(x) }) : undefined);
    const tron = (n: number | null) => (n === null ? '—' : vi.format(Math.round(n)));
    return <>
      <td className="n"><NumDetail spec={newPhonesDetail(x, ctx)} onOpen={open('ve')} more={split === undefined ? undefined : () => <ProductSplitHover url={productUrl} marketerId={split} field="phones"><span className="text-[11px] font-semibold text-primary">Tách theo sản phẩm ›</span></ProductSplitHover>}>{vi.format(x.createdNewPhones)}</NumDetail></td>
      <td className="n"><NumDetail spec={null} onOpen={open('new')}>{vi.format(x.newConfirmed)}</NumDetail></td>
      <td className={`n ${closeRateClass(r.close)}`} title={`${vi.format(x.newConfirmed)} đơn New ÷ ${vi.format(x.createdNewPhones)} số về`}>{r.close === null ? '—' : pct(r.close)}</td>
      <td className="n font-semibold"><NumDetail spec={newNetDetail(x, ctx)} onOpen={open('dt')}>{shortMoney(x.newNet)}</NumDetail></td>
      <td className="n">{x.newReceivedNet === undefined ? '—' : <NumDetail spec={newReceivedDetail(x, ctx)} onOpen={open('dtNhan')} more={split === undefined ? undefined : () => <button type="button" className="tap self-start text-[11px] font-semibold text-primary hover:underline" onClick={() => openReceived(split)}>Xem đơn đã nhận ›</button>}>{shortMoney(x.newReceivedNet)}</NumDetail>}</td>
      <td className="n" title={`${vi.format(x.cskhConfirmed)} đơn chốt, sau hoàn hủy ${shortMoney(x.cskhAfterRefund)}`}><NumDetail spec={null} onOpen={open('cskh')}>{shortMoney(x.cskhNet)}</NumDetail></td>
      {!noCost && (cost ? <><td className="n"><NumDetail spec={mktCellDetail('cost', cost, ctx)}>{shortMoney(cost.cost)}</NumDetail></td><td className="n"><NumDetail spec={mktCellDetail('cpc', cost, ctx)}>{tron(cost.costPerClosed)}</NumDetail></td><td className="n"><NumDetail spec={mktCellDetail('cpl', cost, ctx)}>{tron(cost.costPerLead)}</NumDetail></td></> : dash(3, costApi.loading ? 'Đang tải chi phí…' : 'Không có dòng chi phí'))}
    </>;
  };
  const groupCells = (x: Nums, name: string, cost: CostRow | null | undefined, sh?: SheetRow, split?: string | null, rowKey?: string) => colGroup === 'gon' ? gonCells(x, name, cost, split, rowKey) : colGroup === 'tatca'
    ? <>{cellsOf('chot', true, x, name, cost, sh, split, rowKey)}{!noCost && cellsOf('chiphi', true, x, name, cost, sh, split, rowKey)}{cellsOf('giao', true, x, name, cost, sh, split, rowKey)}</>
    : cellsOf(colGroup, false, x, name, cost, sh, split, rowKey);
  const outTotal: OutStats = { ...NEW_FIELDS, ...data?.afterPackSummary, createdNewPhones: s?.createdNewPhones ?? 0, newNet: rankingSummary.newNet ?? 0, newReceivedNet: rankingSummary.newReceivedNet, newReceivedOrders: rankingSummary.newReceivedOrders, newOrders: rankingSummary.newOrders ?? 0, newAfterRefund: rankingSummary.newAfterRefund ?? 0, cskhNet: rankingSummary.cskhNet ?? 0, cskhOrders: rankingSummary.cskhOrders ?? 0, cskhAfterRefund: rankingSummary.cskhAfterRefund ?? 0 };

  // Người ngoài POS này (mục F): marketer có đơn trên POS đang chọn nhưng không có tài khoản trên POS đó (bảng đã ẩn họ).
  const outside = onPos ? (data?.byMarketer ?? []).filter((r) => !onPos(r.marketerId)) : [];
  const os = outside.reduce((a, r) => ({ created: a.created + r.createdOrders, phones: a.phones + r.createdPhones, everConfirmed: a.everConfirmed + r.everConfirmed, everPacked: a.everPacked + r.everPacked,
    packedCancelled: a.packedCancelled + r.packedCancelled, packedReturned: a.packedReturned + r.packedReturned, orders: a.orders + r.orders, net: a.net + r.net, newNet: a.newNet + r.newNet, newReceivedNet: a.newReceivedNet + (r.newReceivedNet ?? 0), newReceivedOrders: a.newReceivedOrders + (r.newReceivedOrders ?? 0), cskhNet: a.cskhNet + r.cskhNet,
    newOrders: a.newOrders + r.newOrders, cskhOrders: a.cskhOrders + r.cskhOrders, newAfterRefund: a.newAfterRefund + r.newAfterRefund, cskhAfterRefund: a.cskhAfterRefund + r.cskhAfterRefund,
    createdNewPhones: a.createdNewPhones + r.createdNewPhones, createdNewClosedPhones: a.createdNewClosedPhones + (r.createdNewClosedPhones ?? 0), newConfirmed: a.newConfirmed + r.newConfirmed, newWhConfirmed: a.newWhConfirmed + (r.newWhConfirmed ?? 0), cskhConfirmed: a.cskhConfirmed + r.cskhConfirmed, newPacked: a.newPacked + r.newPacked, newCancelled: a.newCancelled + r.newCancelled, newReturned: a.newReturned + r.newReturned, newCancelledNet: a.newCancelledNet + (r.newCancelledNet ?? 0), newReturnedNet: a.newReturnedNet + (r.newReturnedNet ?? 0), shipNet: a.shipNet + r.shipNet, shipAfterRefund: a.shipAfterRefund + r.shipAfterRefund,
    refundNet: a.refundNet + r.refundNet, after: a.after + r.netAfterRefund, shipped: a.shipped + r.shippedOrders, delivered: a.delivered + r.deliveredOrders, returned: a.returned + r.returnedOrders, cancelled: a.cancelled + r.cancelledOrders }),
    { created: 0, phones: 0, everConfirmed: 0, everPacked: 0, packedCancelled: 0, packedReturned: 0, orders: 0, net: 0, newNet: 0, newReceivedNet: 0, newReceivedOrders: 0, cskhNet: 0, newOrders: 0, cskhOrders: 0, newAfterRefund: 0, cskhAfterRefund: 0, ...NEW_FIELDS, newWhConfirmed: 0, createdNewClosedPhones: 0, refundNet: 0, after: 0, shipped: 0, delivered: 0, returned: 0, cancelled: 0 });
  const outsideNums: Nums = { ...os, createdOrders: os.created, shippedOrders: os.shipped, deliveredOrders: os.delivered, deliveryRate: os.shipped ? os.delivered / os.shipped * 100 : null,
    revenuePerPhone: os.phones ? os.net / os.phones : null, averageOrder: os.orders ? os.net / os.orders : null };
  const outsideRow = outside.length && (os.created || os.everConfirmed || os.net || os.newConfirmed || os.cskhConfirmed) ? <tr className="text-ink-2" title={`Đơn trên POS đang chọn của ${outside.map((r) => r.marketerName).join(', ')} (không có tài khoản trên POS này)`}>
    <td className="num text-ink-3">–</td>{!otherStages && rankStage !== 'confirmed' && <td className="n">–</td>}
    <td className="max-w-56 whitespace-normal italic">Người ngoài POS này<span className="block text-[11px] font-normal not-italic text-ink-3">{vi.format(outside.length)} marketer không có tài khoản trên POS đang chọn</span></td>
    {groupCells(outsideNums, 'Người ngoài POS này', null)}
  </tr> : null;
  // Dòng tổng: số như dòng Tổng cũ (Đơn tạo, Đã cho ĐVVC, Đã nhận theo tổng trang; DT / SĐT, AOV theo mốc xếp hạng).
  const totalNums: Nums = { ...outTotal, createdOrders: s?.createdOrders ?? 0, createdNewClosedPhones: s?.createdNewClosedPhones ?? 0, shippedOrders: s?.shippedOrders ?? 0, deliveredOrders: s?.deliveredOrders ?? 0,
    deliveryRate: s?.deliveryRate ?? null, revenuePerPhone: rankingSummary.revenuePerPhone ?? null, averageOrder: rankingSummary.averageOrder ?? null };
  // Dòng đầu file: đang lọc gì (anh Vũ 29/12/2026).
  const tenCua = (id: string, ds?: { id: string; name: string }[]) => ds?.find((x) => x.id === id)?.name ?? 'đang chọn';
  const locFile = [`POS: ${posIds.length && posIds.length < POS.length ? POS.filter((x) => posIds.includes(x.id)).map((x) => x.name).join(', ') : 'tất cả'}`, person || selectedMkt ? totalLabel : 'Tất cả marketer', BASES[basis],
    ...(team !== 'all' ? [`người bán: ${team === 'cskh' ? 'CSKH' : 'Sale'}`] : []), ...(saleTeam !== '__all' ? [`team Sale: ${tenCua(saleTeam, saleTeams)}`] : []),
    ...(sellerId !== '__all' ? [`Sale: ${tenCua(sellerId, data?.sellerOptions)}`] : []), ...(careId !== '__all' ? [`CSKH: ${tenCua(careId, data?.careOptions)}`] : []),
    ...(productKey !== '__all' ? [`sản phẩm: ${data?.productOptions.find((x) => x.key === productKey)?.name ?? 'đang chọn'}`] : []), ...(source !== '__all' ? [`nguồn: ${source}`] : [])].join(' · ');
  const tongFile = { tong: { ...totalNums, refundNet: rankingSummary.refundNet ?? 0, netAfterRefund: rankingSummary.netAfterRefund ?? 0, createdPhones: s?.createdPhones ?? 0, returnedOrders: s?.returnedOrders ?? 0, cancelledOrders: s?.cancelledOrders ?? 0 },
    ngoaiPos: outsideRow ? { ...outsideNums, createdPhones: os.phones, refundNet: os.refundNet, netAfterRefund: os.after, returnedOrders: os.returned, cancelledOrders: os.cancelled } : null };
  const urlNgay = useUrlLoc(`${url}&theoNgay=1${otherStages ? '' : `&moc=${rankStage}`}`);
  const urlPhiNgay = useUrlLoc(noCost ? null : `/api/marketing/analytics?${new URLSearchParams({ start, end, posIds: posIds.join(','), theoNgay: '1', ...(team !== 'all' ? { team } : {}), ...(marketerId !== '__all' ? { marketerId } : marketingTeamId !== '__all' ? { teamId: marketingTeamId } : {}) })}`);
  const taiNgay = async (lay: <T>(u: string) => Promise<T>) => {
    const [so, phi] = await Promise.all([lay<{ rows: MktNgay[] }>(urlNgay!), urlPhiNgay ? lay<{ chiPhiNgay: ChiPhiNgay[] }>(urlPhiNgay) : null]);
    return trangMkt({ rows: so.rows, people: rows, chiPhi: phi?.chiPhiNgay ?? null, theoXacNhan: basis === 'confirmed', start, end, loc: locFile, mocXep: STAGES[otherStages ? stage : rankStage], ...tongFile });
  };
  const exportExcel = async () => {
    if (!data) return;
    luuTrang(await import('xlsx'), trangMktKy({ people: rows, teams: teamRows, motNguoi: !!person || laNhanVien, ...tongFile, start, end, loc: locFile,
      sp: data.byProduct.map((r) => ({ ten: r.productName, don: r.orders, sdt: r.phones, sl: r.quantity, tien: r.lineTotal })), spTong: { don: s?.orders ?? 0, sdt: s?.phones ?? 0, tien: s?.net ?? 0 } }),
    `marketing-pancake_${start}_${end}.xlsx`);
    toast('Đã xuất báo cáo Marketing từ dữ liệu Pancake.');
  };

  const kXep = rankingMode === 'team' ? (teamRows.length ? <>
            {!TOI_GIAN && <p className="mb-3 text-xs text-ink-3">Bấm tên team để xem thành viên. SĐT được đếm duy nhất trong từng team; hàng tổng đếm duy nhất trên toàn bộ phạm vi lọc.</p>}
            <TableWrap><table className="tbl compact" style={TOI_GIAN ? undefined : RANK_TABLE_STYLE}><thead><tr><Th title="Cách tính: DT chốt tại mốc giảm dần, rồi số đơn New, rồi tên. Đơn CSKH không tính vào hạng.">Hạng</Th>{!otherStages && rankStage !== 'confirmed' && <Th className="n">Đổi hạng</Th>}<SortTh k="name" label="Team Marketing" sort={sort} align="left" /><Th className="n">Marketer</Th>{groupHeads}</tr></thead>
              <tbody>{teamRows.map((r) => <tr key={r.marketingTeamId}><td className="num text-ink-3">{r.rank}</td>{rankColumns(r)}<td><button type="button" className="font-semibold text-primary underline-offset-2 hover:underline tap" onClick={() => { setMarketingTeamId(r.marketingTeamId); setMarketerId('__all'); setRankingMode('marketer'); }}>{r.marketingTeamName}</button></td><td className="n">{vi.format(r.marketerCount)}</td>{groupCells(r, r.marketingTeamName, costTeams.get(r.marketingTeamId), undefined, undefined, `t:${r.marketingTeamId}`)}</tr>)}</tbody>
              <tfoot><tr><td><span className="sr-only">Tổng</span></td>{!otherStages && rankStage !== 'confirmed' && <td className="n">–</td>}<td>Tổng đơn duy nhất</td><td className="n">{vi.format(rows.length)}</td>{groupCells(totalNums, 'Tổng đơn duy nhất', costApi.data?.current ? { ...costApi.data.current, id: '__total' } : null, undefined, null, 'all')}</tr></tfoot></table></TableWrap>
          </> : <EmptyState text="Không có team hoặc đơn Marketing trong phạm vi đang chọn." />) : rows.length ? <TableWrap><table className="tbl compact" style={TOI_GIAN ? undefined : RANK_TABLE_STYLE}><thead><tr><Th title="Cách tính: DT chốt tại mốc giảm dần, rồi số đơn New, rồi tên. Đơn CSKH không tính vào hạng.">Hạng</Th>{!otherStages && rankStage !== 'confirmed' && <Th className="n">Đổi hạng</Th>}<SortTh k="name" label="Marketer · team" sort={sort} align="left" />{groupHeads}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.marketerId} className={marketerId === r.marketerId ? 'bg-tint-2' : ''}><td className="num text-ink-3">{r.rank}</td>{rankColumns(r)}<td className="max-w-56 whitespace-normal font-medium">
              <span className="flex items-start gap-1">
                {/* Nút lọc như tab Marketer cũ ở khối trên: lọc cả trang (khối số chính + bảng) theo người này; bấm lại để bỏ. */}
                <button type="button" onClick={() => setMarketerId(marketerId === r.marketerId ? '__all' : r.marketerId)} aria-pressed={marketerId === r.marketerId} aria-label={marketerId === r.marketerId ? `Bỏ lọc ${r.marketerName}` : `Lọc cả trang theo ${r.marketerName}`} title={marketerId === r.marketerId ? 'Bỏ lọc' : 'Lọc cả trang theo người này'}
                  className={`grid size-6 shrink-0 place-items-center rounded-md tap hover:bg-tint-2 hover:text-primary ${marketerId === r.marketerId ? 'text-primary' : 'text-ink-3'}`}>{marketerId === r.marketerId ? <Check size={14} /> : <Filter size={13} />}</button>
                <span className="min-w-0"><button type="button" className="text-left font-medium underline-offset-2 hover:text-primary hover:underline tap" title="Xem chi tiết marketer" onClick={() => setDetailId(r.marketerId)}>{r.marketerName}</button><span className="block text-[11px] font-normal text-ink-3">{r.marketingTeamName}</span></span>
              </span></td>{groupCells(r, r.marketerName, costPeople.get(r.marketerId), sheet?.byMarketer.get(r.marketerId), r.marketerId, `m:${r.marketerId}`)}</tr>)}{outsideRow}</tbody>
            <tfoot><tr><td><span className="sr-only">Tổng</span></td>{!otherStages && rankStage !== 'confirmed' && <td className="n">–</td>}<td>Tổng đơn duy nhất<span className="block text-[11px] font-normal text-ink-3">{person ? totalLabel : marketingTeamId === '__all' ? (xemTeam ? 'Team của bạn' : 'Mọi team') : marketingTeamId === '__unassigned' ? 'Chưa phân nhóm' : marketingTeams.find((t) => t.id === marketingTeamId)?.name ?? 'Team đã chọn'}</span></td>{groupCells(totalNums, 'Tổng đơn duy nhất', costApi.data?.current ? { ...costApi.data.current, id: '__total' } : null, undefined, null, 'all')}</tr></tfoot></table></TableWrap> : <EmptyState text="Không có đơn gắn Marketer trong phạm vi đang chọn." />;
  // Bản tối giản: một nút Lọc đơn cho các ô lọc ít dùng, một nút Xuất cho hai kiểu file.
  const xuatNgay = useXuatTheoNgay({ start, end, tenFile: `marketing-theo-ngay_${start}_${end}.xlsx`, tai: taiNgay });
  const xoaLoc = () => {
    setMarketingTeamId('__all'); setMarketerId('__all'); setSellerId('__all'); setCareId('__all'); setProductKey('__all');
    setSource('__all'); setStage('confirmed'); setBasis('created'); setRankStage('confirmed'); setOtherStages(false); if (TOI_GIAN) setSaleTeam('__all');
  };
  if (TOI_GIAN) {
    const kCheo = <MktCrossCard start={start} end={end} posIds={posIds} saleTeams={saleTeams} mktTeams={marketingTeams.filter((t) => !onPos || t.memberIds.some((id) => onPos(id)))} onPick={(st, mt) => { setSaleTeam(st ?? '__all'); if (mt) { setMarketingTeamId(mt); setMarketerId('__all'); } window.scrollTo({ top: 0, behavior: 'smooth' }); }} />;
    const nguoi = (ds: { id: string; name: string }[] | undefined) => (ds ?? []).filter((x) => !onPos || onPos(x.id));
    // Bộ lọc chi phí không chia được: màn đầu chuyển hẳn sang số của đơn.
    const rieng = [sellerId, careId, productKey, source].filter((v) => v !== '__all').length + (basis !== 'created' ? 1 : 0) + (stage !== 'confirmed' ? 1 : 0);
    const chonLoc = (nhan: string, node: React.ReactNode) => <label>{nhan}{node}</label>;
    const topDuoc = !selectedMkt && !person && mo('/api/top?boPhan=mkt'), xep = [...rows].sort((a, b) => b.newNet - a.newNet).slice(0, 6);
    const kTop = !s || !coMkt || topDuoc ? null
      : <The id="top-mkt" ten="Marketer" i="Theo doanh thu Sale chốt, theo bộ lọc đang chọn.">{xep.length ? <DsThanh ds={xep.map((r) => ({ key: r.marketerId, ten: r.marketerName, so: shortMoney(r.newNet), ti: r.newNet / (xep[0].newNet || 1) * 100, goi: `${vi.format(r.newConfirmed)} đơn New, ${vi.format(r.createdNewPhones)} số về`, onClick: () => setDetailId(r.marketerId) }))} /> : <p className="tg-trong">Chưa có số.</p>}</The>;
    const kChiPhi = colGroup === 'chiphi' || colGroup === 'tatca';
    return (
      <div aria-busy={loading && !!data}>
        <PageHeader eyebrow={`${dmy(start)} – ${dmy(end)}`} title="Tổng quan Marketing" subtitle="Chi phí từ sheet CPQC Daily và nhập tay; đơn, số, doanh thu từ Pancake. Người bán thuộc Sale thì đơn là New"
          actions={<>
            <NutLocThem so={rieng + (saleTeam !== '__all' ? 1 : 0)} onXoa={xoaLoc}>
              {chonLoc('Tính theo', <Select value={basis} items={BASES} onValueChange={(v) => setBasis(v as Basis)}><SelectTrigger aria-label="Mốc thời gian"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(BASES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>)}
              {chonLoc('Trạng thái', <Select value={stage} items={STAGES} onValueChange={(v) => { setStage(v as Stage); setOtherStages(v !== 'confirmed'); }}><SelectTrigger aria-label="Trạng thái đơn"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(STAGES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>)}
              {mo('/api/teams?list=1&team=sale') && chonLoc('Team Sale', <FilterSelect label="team Sale" value={saleTeam} onChange={setSaleTeam} options={saleTeams} />)}
              {chonLoc('Sale', <FilterSelect label="Sale" value={sellerId} onChange={setSellerId} options={nguoi(data?.sellerOptions)} />)}
              {chonLoc('CSKH', <FilterSelect label="CSKH" value={careId} onChange={setCareId} options={nguoi(data?.careOptions)} />)}
              {chonLoc('Sản phẩm', <FilterSelect label="sản phẩm" value={productKey} onChange={setProductKey} options={(data?.productOptions ?? []).map((x) => ({ id: x.key, name: x.name }))} />)}
              {chonLoc('Nguồn', <FilterSelect label="nguồn" value={source} onChange={setSource} options={(data?.sourceOptions ?? []).map((v) => ({ id: v, name: v }))} />)}
            </NutLocThem>
            <NutXuat disabled={!data || xuatNgay.dang} ds={[{ ten: 'Excel', chay: () => void exportExcel() }, ...(rows.length && coMkt ? [{ ten: 'Theo từng ngày', chay: () => void xuatNgay.xuat() }] : [])]} />
            {onManageTeams && <button type="button" className="btn sm" onClick={onManageTeams} title="Quản lý team Marketing"><UsersRound size={14} /> Team</button>}
          </>} />
        <VaoKhe ten="cuoi">
          <StaleChip at={at} stale={stale} loading={loading} error={data ? error : null} onRetry={reload} />
          {rieng > 0 && onOpenRoas && <span className="tg-vien-nho vang" title="Chi phí không chia được theo bộ lọc đơn đang chọn, nên màn đầu chỉ có số của đơn.">Không có chi phí</span>}
        </VaoKhe>
        {topDuoc && <TopBoPhan dept="mkt" id="top-mkt" start={start} end={end} posIds={posIds} />}
        {error && !data ? <ErrorBox error={error} onRetry={reload} /> : !data || !s ? <ChoTai /> : <>
          <ManMarketing start={start} end={end} posIds={posIds} marketerId={marketerId === '__all' ? null : marketerId} teamId={marketingTeamId === '__all' ? null : marketingTeamId} saleTeam={saleTeam === '__all' ? null : saleTeam}
            onOpen={onOpenRoas} rieng={rieng > 0} s={s} tiLeChot={outRates(totalNums).close} nhanDon={STAGES[stage]} moc={BASES[basis]} top={kTop} hai={mo('/api/reports/marketing/cskh') ? { query: url.split('?')[1] ?? '', onPick: setPick } : null} />
          <TheTab ids={{ 'xep-hang-marketer': 'xep-hang', 'mkt-cskh-chot': 'cskh' }} tabs={[
            coMkt && { id: 'xep-hang', ten: 'Xếp hạng', noi: <div id="xep-hang-marketer" className="flex flex-col gap-3">
              <div className="tg-hang-nut">
                <SegmentedControl<'marketer' | 'team'> size="sm" ariaLabel="Cấp xếp hạng" value={rankingMode} onChange={(v) => { setRankingMode(v); if (v === 'team' && sort.key === 'team') datSap('newNet'); }} options={[{ value: 'marketer', label: 'Người' }, { value: 'team', label: 'Team' }]} />
                <SegmentedControl<ViewGroup> size="sm" ariaLabel="Nhóm cột" value={colGroup} onChange={setColGroup} options={[{ value: 'gon', label: 'Gọn' }, ...COL_GROUPS.filter((g) => g.value !== 'chiphi' || !noCost), { value: 'tatca', label: 'Tất cả' }]} />
                <span className="ml-auto flex gap-2">
                  {!otherStages && <NutChon icon={Target} ten="Xếp theo mốc" value={rankStage} macDinh="confirmed" onChange={(v) => { setRankStage(v); datSap('rank'); }} options={RANK_STAGES.map((k) => ({ value: k, label: ({ confirmed: 'Chốt', packed: 'Đóng hàng', shipped: 'Đã gửi', delivered: 'Đã nhận' })[k] }))} i="Hạng theo doanh thu Sale chốt ở mốc này, rồi tới số đơn New. Đơn CSKH không tính vào hạng." />}
                  <NutChon icon={BarChart3} ten="Sắp xếp" value={sort.key} macDinh="rank" onChange={(v) => datSap(v)} options={(Object.entries(rankingMode === 'team' ? TEAM_SORTS : SORTS) as [SortKey, string][]).filter(([k]) => (rankingMode !== 'team' || k !== 'team') && (!noCost || (k !== 'cost' && k !== 'roas'))).map(([value, label]) => ({ value, label }))} />
                </span>
              </div>
              {kChiPhi && rankingMode === 'marketer' && !noCost && <MktSheetBar start={start} end={end} posIds={posIds} unmatchedSheet={costApi.data?.unmatchedSheet} onSheet={setSheet} />}
              <div className={`tg-bang ${colGroup === 'gon' ? 'tg-khit' : ''}`}>{kXep}</div>
            </div> },
            !!onOpenRoas && { id: 'tach', ten: person || !coMkt ? 'Sản phẩm, ngày' : 'Team, sản phẩm', noi: <MktHeadline chiTach start={start} end={end} posIds={posIds} onOpen={onOpenRoas} marketerId={marketerId === '__all' ? null : marketerId} onMarketer={(id) => setMarketerId(id ?? '__all')}
              teamId={marketingTeamId === '__all' ? null : marketingTeamId} onTeam={(id) => { setMarketingTeamId(id ?? '__all'); setMarketerId('__all'); }} saleTeam={saleTeam === '__all' ? null : saleTeam} /> },
            coMkt && mo('/api/reports/marketing/cskh') && { id: 'cskh', ten: 'CSKH chốt', noi: <MktCskhCard query={url.split('?')[1] ?? ''} basis={basis} scopeLabel={dialogScope} onPos={onPos} only={person ? { id: person.id, name: totalLabel } : null} totalLabel={totalLabel} onPick={setPick} /> },
            saleTeam === '__all' && mo('/api/marketing/trend') && { id: 'xu-huong', ten: 'Xu hướng', noi: <><MktTrendPanel start={start} end={end} posIds={posIds} marketerId={marketerId} teamId={marketingTeamId} />{!onOpenRoas && !person && mo('/api/reports/trend-cards') && <TrendNotes depts={['mkt']} mktTeam={marketingTeamId} />}</> },
            { id: 'san-pham', ten: 'Sản phẩm bán', noi: <MktProductsCard rows={data.byProduct} totalOrders={s.orders} totalNet={s.net} /> },
            !person && mo('/api/marketing/cross') && { id: 'team-sale', ten: 'Team Sale', noi: kCheo },
            { id: 'don', ten: coMkt ? 'Đơn gần nhất' : 'Theo đơn', noi: <><HangSo ds={soTheoDon(s)} />{coMkt && <MktRecentCard rows={data.recentOrders} basis={basis} />}</> },
            !person && mo('/api/reports/advisor') && { id: 'du-doan', ten: 'Dự đoán', noi: <AdvisorPanel dept="mkt" /> },
          ]} />
          <Definitions className="mt-4" items={data.definitions} />
        </>}
        <MktCellDialog pick={pick} query={url.split('?')[1] ?? ''} stage={otherStages ? 'confirmed' : rankStage} stageLabel={STAGES[otherStages ? 'confirmed' : rankStage]} scopeLabel={dialogScope} onClose={() => setPick(null)} onPick={(c) => setPick((p) => p && { ...p, cell: c })} />
        <MarketerDetailSheet marketerId={detailId} onClose={() => setDetailId(null)} posIds={posIds} page={{ start, end }} saleTeams={saleTeams} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Chi phí QC + đơn marketer trên Pancake" title="Tổng quan Marketing"
        subtitle="Chi phí quảng cáo lấy từ Google Sheet CPQC Daily (và chi phí nhập tay); đơn, số, doanh thu lấy từ Pancake POS."
        badge={<StatusChip tone="green">Sheet CPQC + Pancake POS</StatusChip>}
        actions={onManageTeams ? <button type="button" className="btn" onClick={onManageTeams}><UsersRound size={14} /> Quản lý team MKT</button> : undefined} />
      <PeriodToolbar preset={preset} start={start} end={end}
        onPreset={setPreset}
        onStart={setStart} onEnd={setEnd}
        loading={loading} onReload={reload} onExport={exportExcel} exportDisabled={!data}
        truocXuat={<NutXuatTheoNgay start={start} end={end} disabled={!data || !rows.length} tenFile={`marketing-theo-ngay_${start}_${end}.xlsx`} tai={taiNgay} />} />
      <PosChips posIds={posIds} onChange={setPosIds} />
      <KhiMo duong="/api/teams?list=1&team=sale"><div className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] font-semibold text-ink-2">Team Sale</span>
        <Select value={saleTeam} items={{ __all: 'Tất cả team Sale', ...Object.fromEntries(saleTeams.map((t) => [t.id, t.name])) }} onValueChange={(v) => setSaleTeam(String(v))}>
          <SelectTrigger className="min-w-48" aria-label="Team Sale"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="__all">Tất cả team Sale</SelectItem>{saleTeams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
        </Select>
        {saleTeam !== '__all' && (TOI_GIAN ? <ChuThich>Chỉ đơn do người của team này bấm xác nhận · không hiện chi phí (chi phí là của Marketing)</ChuThich> : <span className="text-[11.5px] text-ink-3">Chỉ đơn do người của team này bấm xác nhận · không hiện chi phí (chi phí là của Marketing)</span>)}
      </div></KhiMo>
      <SegmentHintNote />
      {onOpenRoas && <MktHeadline start={start} end={end} posIds={posIds} onOpen={onOpenRoas}
        marketerId={marketerId === '__all' ? null : marketerId} onMarketer={(id) => setMarketerId(id ?? '__all')}
        teamId={marketingTeamId === '__all' ? null : marketingTeamId} onTeam={(id) => { setMarketingTeamId(id ?? '__all'); setMarketerId('__all'); }}
        saleTeam={saleTeam === '__all' ? null : saleTeam} onDetail={setDetailId} />}
      {/* Ngay dưới Số chính Marketing (anh Vũ 29/12/2026: "ở đâu ấy chứ"). */}
      <KhiMo duong="/api/reports/marketing/cskh"><MktCskhCard query={url.split('?')[1] ?? ''} basis={basis} scopeLabel={dialogScope} onPos={onPos} only={person ? { id: person.id, name: totalLabel } : null} totalLabel={totalLabel} onPick={setPick} /></KhiMo>
      <MktCellDialog pick={pick} query={url.split('?')[1] ?? ''} stage={otherStages ? 'confirmed' : rankStage} stageLabel={STAGES[otherStages ? 'confirmed' : rankStage]}
          scopeLabel={dialogScope} onClose={() => setPick(null)} onPick={(c) => setPick((p) => p && { ...p, cell: c })} />
      <MarketerDetailSheet marketerId={detailId} onClose={() => setDetailId(null)} posIds={posIds} page={{ start, end }} saleTeams={saleTeams} />
      {saleTeam === '__all' && <KhiMo duong="/api/marketing/trend"><MktTrendPanel start={start} end={end} posIds={posIds} marketerId={marketerId} teamId={marketingTeamId} /></KhiMo>}
      {!person && <KhiMo duong="/api/reports/advisor"><AdvisorPanel dept="mkt" /></KhiMo>}
      {/* Bỏ số lặp (đợt S, 06/12/2026): DT MKT giữ ở thẻ "Số chính Marketing"; khối theo kỳ chỉ hiện khi không có thẻ đó. */}
      {!onOpenRoas && !person && <KhiMo duong="/api/reports/trend-cards"><TrendNotes depts={['mkt']} mktTeam={marketingTeamId} /></KhiMo>}
      <Toolbar>
        <span className="px-1 text-[12.5px] font-semibold text-ink-2">Cách tính</span>
        {!laNhanVien && coMkt && <MarketingTeamSelect teams={marketingTeams} onPos={onPos} value={marketingTeamId} onChange={(v) => { setMarketingTeamId(v); setMarketerId('__all'); }} />}
        <Select value={basis} items={BASES} onValueChange={(v) => setBasis(v as Basis)}>
          <SelectTrigger className="min-w-48" aria-label="Mốc thời gian"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(BASES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
        </Select>
        {!laNhanVien && coMkt && <FilterSelect label="marketer" value={marketerId} onChange={setMarketerId} options={(data?.marketerOptions ?? []).filter((x) => !onPos || onPos(x.id))} />}
        <FilterSelect label="Sale" value={sellerId} onChange={setSellerId} options={(data?.sellerOptions ?? []).filter((x) => !onPos || onPos(x.id))} />
        <FilterSelect label="CSKH" value={careId} onChange={setCareId} options={(data?.careOptions ?? []).filter((x) => !onPos || onPos(x.id))} />
        <Select value={productKey} items={{ __all: 'Tất cả sản phẩm', ...Object.fromEntries((data?.productOptions ?? []).map((x) => [x.key, x.name])) }} onValueChange={(v) => setProductKey(String(v))}>
          <SelectTrigger className="min-w-56" aria-label="Sản phẩm"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="__all">Tất cả sản phẩm</SelectItem>{(data?.productOptions ?? []).map((x) => <SelectItem key={x.key} value={x.key}>{x.name} · {vi.format(x.orders)} đơn</SelectItem>)}</SelectContent>
        </Select>
      </Toolbar>
      <Toolbar>
        <span className="px-1 text-[12.5px] font-semibold text-ink-2">Nguồn đơn</span>
        <FilterSelect label="nguồn đơn" value={source} onChange={setSource} options={(data?.sourceOptions ?? []).map((v) => ({ id: v, name: v }))} />
        <span className="text-xs text-ink-3">Page, bài viết và mã quảng cáo chưa có trường chuẩn cho toàn bộ lịch sử đơn.</span>
        <button type="button" className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-2 hover:bg-surface-2" onClick={xoaLoc}>Xóa bộ lọc</button>
      </Toolbar>

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data ? <SkeletonKpis count={6} /> : s ? <>
        {/* 8 ô (thêm DT đã nhận, 27/11/2026): 4 cột tới 1899px (2 hàng đủ chỗ), từ 1900px (118.75rem, viết rem để Tailwind xếp đúng sau xl:) một hàng 8 cột, không ô trống. */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 min-[118.75rem]:grid-cols-8">
          <KpiCard id="mkt-orders" icon={Megaphone} tone="green" label={STAGES[stage]} value={vi.format(s.orders)} note={BASES[basis]} tooltip="Số đơn có Marketer trên Pancake, theo mốc thời gian và trạng thái đang chọn." />
          <KpiCard icon={Phone} tone="blue" label="SĐT trên đơn" value={vi.format(s.phones)} note="SĐT duy nhất · không phải tổng lead" tooltip="Chỉ đếm số điện thoại xuất hiện trên đơn Pancake của marketer." />
          <KpiCard id="mkt-rate" icon={CheckCircle2} tone="teal" label="Tỷ lệ xác nhận" value={pct(s.confirmationRate)} note="Đơn đã xác nhận ÷ đơn tạo · số đơn ở phễu bên dưới" />
          <KpiCard id="mkt-revenue" icon={ICON.revenue} tone="lime" label="Doanh thu theo mốc" value={shortMoney(s.net)} note={`AOV ${money(s.averageOrder)}`} />
          {s.receivedNet !== undefined && <KpiCard icon={ICON.revenue} tone="green" label="DT đã nhận" value={shortMoney(s.receivedNet)} note={`${pct(s.net ? s.receivedNet / s.net * 100 : null, 0)} doanh thu theo mốc`} tooltip="Trong các đơn của ô Doanh thu theo mốc, tổng tiền đơn đang ở Đã nhận / Đã thu tiền." />}
          <KpiCard icon={ICON.revenue} tone="blue" label="Doanh thu / SĐT" value={money(s.revenuePerPhone)} note="Trên số điện thoại có đơn theo mốc" />
          <KpiCard icon={Truck} tone="orange" label="Đã cho ĐVVC" value={vi.format(s.shippedOrders)} note={`${pct(s.shippingRate)} trên đơn xác nhận`} />
          <KpiCard icon={PackageCheck} tone="purple" label="Đã nhận / thu tiền" value={vi.format(s.deliveredOrders)} note={`${pct(s.deliveryRate)} trên đơn đã gửi`} />
        </div>

        {!selectedMkt && !person && <LazyBlock id="top-mkt"><KhiMo duong="/api/top?boPhan=mkt"><TopBoPhan dept="mkt" id="top-mkt" start={start} end={end} posIds={posIds} /></KhiMo></LazyBlock>}

        <ChartCard id="pheu-mkt" icon={Target} title="Phễu đơn Marketing" subtitle="Cohort đơn có Marketer được tạo trong kỳ · trạng thái hiện tại trên Pancake">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Đơn tạo', s.createdOrders, s.createdOrders ? 100 : null, 'gray'], ['Đã xác nhận', s.confirmedOrders, s.confirmationRate, 'blue'],
              ['Đã cho ĐVVC', s.shippedOrders, s.createdOrders ? s.shippedOrders / s.createdOrders * 100 : null, 'orange'],
              ['Đã nhận / thu tiền', s.deliveredOrders, s.createdOrders ? s.deliveredOrders / s.createdOrders * 100 : null, 'green'],
              ['Hoàn / hủy', s.returnedOrders + s.cancelledOrders, s.createdOrders ? (s.returnedOrders + s.cancelledOrders) / s.createdOrders * 100 : null, 'red'],
            ].map(([label, value, rate, tone]) => <div key={String(label)} className="rounded-xl border border-line bg-surface-2 p-4">
              <div className="text-xs font-medium text-ink-3">{label}</div><div className="num mt-1 text-2xl text-ink">{vi.format(Number(value))}</div>
              <div className="mt-2 flex items-center gap-2"><ProgressBar value={Number(rate ?? 0)} max={100} width={72} color={`var(--t-${tone})`} /><span className="num text-xs text-ink-3">{rate === null ? '–' : pct(Number(rate))}</span></div>
            </div>)}
          </div>
        </ChartCard>

        <ChartCard id="xep-hang-marketer" icon={BarChart3} title={rankingMode === 'team' ? 'Xếp hạng team Marketing' : 'Xếp hạng marketer'} subtitle={`Chỉ số theo mốc: ${STAGES[otherStages ? stage : rankStage]} · phễu theo đơn tạo trong kỳ`}
          action={<div className="flex flex-wrap items-center gap-2">
            <fieldset className="vien-c sm"><legend className="sr-only">Mốc xếp hạng</legend>
              {RANK_STAGES.map((key) => <button key={key} type="button" aria-pressed={!otherStages && rankStage === key} onClick={() => { setRankStage(key); setOtherStages(false); sort.setKey('rank'); }}>{({ confirmed: 'Chốt', packed: 'Đóng hàng', shipped: 'Đã gửi', delivered: 'Đã nhận' })[key]}</button>)}
            </fieldset>
            <Select value={stage} items={STAGES} onValueChange={(v) => { setStage(v as Stage); setOtherStages(true); }}>
              <SelectTrigger className="min-w-32" aria-label="Mốc khác"><span>Mốc khác</span></SelectTrigger>
              <SelectContent>{Object.entries(STAGES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <fieldset className="vien-c sm"><legend className="sr-only">Cấp xếp hạng</legend>
              <button type="button" aria-pressed={rankingMode === 'team'} onClick={() => { setRankingMode('team'); if (sort.key === 'team') sort.setKey('newNet'); }}>Theo team</button>
              <button type="button" aria-pressed={rankingMode === 'marketer'} onClick={() => setRankingMode('marketer')}>Theo nhân viên</button>
            </fieldset>
            {!laNhanVien && coMkt && <MarketingTeamSelect teams={marketingTeams} onPos={onPos} value={marketingTeamId} label="Lọc team trong xếp hạng" onChange={(v) => { setMarketingTeamId(v); setMarketerId('__all'); }} />}
            <Select value={sort.key} items={rankingMode === 'team' ? TEAM_SORTS : SORTS} onValueChange={(v) => sort.setKey(v as SortKey)}><SelectTrigger className="min-w-44" aria-label="Sắp xếp xếp hạng Marketing"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(rankingMode === 'team' ? TEAM_SORTS : SORTS).filter(([k]) => (rankingMode !== 'team' || k !== 'team') && (!noCost || (k !== 'cost' && k !== 'roas'))).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          </div>}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-semibold text-ink-2">Xem nhóm cột</span>
            <SegmentedControl<ViewGroup> size="sm" ariaLabel="Nhóm cột bảng xếp hạng" value={colGroup} onChange={setColGroup} options={[{ value: 'tatca' as const, label: 'Tất cả' }, ...COL_GROUPS.filter((g) => g.value !== 'chiphi' || !noCost)]} />
            {(colGroup === 'chiphi' || (colGroup === 'tatca' && !noCost)) && (TOI_GIAN ? <ChuThich>Chi phí theo ngày trên sheet; doanh thu tính ROAS theo ngày tạo đơn, như khối số chính (không đổi theo mốc Đóng hàng / Đã gửi / Đã nhận).</ChuThich> : <span className="text-[11.5px] text-ink-3">Chi phí theo ngày trên sheet; doanh thu tính ROAS theo ngày tạo đơn, như khối số chính (không đổi theo mốc Đóng hàng / Đã gửi / Đã nhận).</span>)}
          </div>
          {(colGroup === 'chiphi' || colGroup === 'tatca') && rankingMode === 'marketer' && !noCost && <MktSheetBar start={start} end={end} posIds={posIds} unmatchedSheet={costApi.data?.unmatchedSheet} onSheet={setSheet} />}
          {s && kXep}
          {!noCost && (colGroup === 'chiphi' || colGroup === 'tatca') && <p className="mt-2 text-xs text-ink-3">% CP / DT đã nhận: đơn đang giao chưa tính là đã nhận, nên kỳ gần đây tỉ lệ này cao hơn thật.</p>}
        </ChartCard>

        {!person && <KhiMo duong="/api/marketing/cross"><MktCrossCard start={start} end={end} posIds={posIds} saleTeams={saleTeams} mktTeams={marketingTeams.filter((t) => !onPos || t.memberIds.some((id) => onPos(id)))}
          onPick={(st, mt) => { setSaleTeam(st ?? '__all'); if (mt) { setMarketingTeamId(mt); setMarketerId('__all'); } window.scrollTo({ top: 0, behavior: 'smooth' }); }} /></KhiMo>}
        <MktProductsCard rows={data.byProduct} totalOrders={s.orders} totalNet={s.net} />
        <MktRecentCard rows={data.recentOrders} basis={basis} />
        <Definitions items={data.definitions} />
        <div className="flex justify-end"><StaleChip at={at} stale={stale} loading={loading} /></div>
      </> : !error ? <EmptyState text="Chưa có dữ liệu Marketing từ Pancake." /> : null}
    </div>
  );
}
