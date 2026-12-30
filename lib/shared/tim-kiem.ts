// Ô Tìm mọi thứ (Ctrl K, anh Vũ 04/12/2026): gõ có dấu hay không dấu đều ra; tìm trang, lệnh, nhân viên, việc.
// Thuần logic, không React. Giao diện ở app/find-everything.tsx.
import { ROUTES, type PageRoute } from './duong-dan';
import { PAGE_LIST } from './page-list';
import { PAGE_BLOCKS, type PageBlock } from './khoi-trang';

const FULL_LABEL = new Map<string, string>(
  PAGE_LIST.map((p) => [p.id, p.label]),
);

/** Chữ để so: bỏ dấu, viết thường, gộp khoảng trắng. */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Từ hay gọi cho từng trang (anh nói thế nào thì gõ thế ấy vẫn ra), kể cả tên chỉ số → trang tính ra số đó. Có test đủ mọi trang. */
export const PAGE_WORDS: Record<string, string[]> = {
  center: ['doanh thu', 'doanh số', 'tổng doanh thu', 'số hôm nay', 'tổng hợp'],
  overview: ['doanh thu pos', 'theo pos', 'từng pos'],
  shift: ['chốt nóng', 'hôm nay', 'trong ngày', 'đơn hôm nay'],
  custom: ['tự chọn cột', 'báo cáo riêng', 'xuất excel'],
  monthly: ['doanh thu tháng', 'báo cáo tháng', 'cuối tháng', 'tổng kết tháng'],
  batches: ['data', 'data cấp', 'chia data'],
  dispatch: ['chia số', 'chia data tự động'],
  uncounted: ['ngoài hậu tố', 'không hậu tố', 'không tính doanh số'],
  products: ['top sản phẩm', 'bán chạy', 'mặt hàng', 'hàng bán', 'danh mục sản phẩm'],
  'sale-overview': [
    'tỉ lệ chốt',
    'doanh số sale',
    'chốt đơn',
    'sale',
    'số được chia',
  ],
  'sale-teams': ['team sale', 'theo team'],
  compare: [
    'so sánh',
    'xếp hạng',
    'bảng xếp hạng',
    'tỉ lệ chốt',
    'top nhân viên',
    'so sánh nhân viên',
  ],
  'sale-analytics': ['phân tích', 'biểu đồ sale'],
  'ly-do-chot': ['lý do không chốt', 'vì sao không chốt', 'ghi chú sale', 'nguyên nhân'],
  'sale-quality': ['chất lượng khách', 'khách xấu', 'số rác'],
  returns: ['hoàn', 'đơn hoàn', 'tỉ lệ hoàn', 'hủy', 'đơn hủy', 'lý do hủy'],
  growth: ['tăng trưởng', 'tiến bộ'],
  'ho-so': ['hồ sơ', 'kỷ lục', 'nhân viên', 'thành tích', 'thâm niên'],
  'sale-kpi': [
    'chỉ tiêu sale',
    'nhập kpi',
    'nhập chỉ tiêu',
    'số được chia',
    'chỉ tiêu tháng',
  ],
  'cskh-overview': ['cskh', 'chăm sóc khách'],
  'cskh-teams': ['team cskh', 'theo team'],
  'cskh-analytics': ['phân tích cskh'],
  origin: ['tự ups', 'từ mkt', 'nguồn khách'],
  calls: [
    'gọi',
    'cuộc gọi',
    'note',
    'note pancake',
    'số cuộc gọi',
    'ghi chú',
    'ghi chú khách',
  ],
  care: ['chăm khách', 'khách của nhân viên'],
  'cskh-kpi': [
    'chỉ tiêu cskh',
    'nhập kpi',
    'nhập chỉ tiêu',
    'cần ngày',
    'chỉ tiêu tháng',
  ],
  marketing: [
    'mkt',
    'marketing',
    'số new',
    'marketer',
    'số về',
    'đơn new',
    'doanh thu new',
    'doanh thu new đã nhận',
  ],
  'mkt-roas': [
    'chi phí quảng cáo',
    'ads',
    'roas',
    'cpqc',
    'quảng cáo',
    'sheet',
    'sheet chi phí',
  ],
  'van-don': [
    'vận đơn',
    'chuyển đi',
    'đơn chuyển đi',
    'giao hàng',
    'tỉ lệ hoàn',
  ],
  pipeline: ['đơn kẹt', 'đơn treo', 'trạng thái đơn', 'chờ xác nhận'],
  customer360: ['tìm khách', '360', 'lịch sử khách'],
  customers: ['khách', 'tìm khách', 'số điện thoại', 'sđt'],
  repurchase: ['mua lại', 'upsell', 'khách cũ', 'khách quay lại'],
  dormant: ['khách cũ', 'lâu chưa mua', 'khách ngủ'],
  'giao-viec': ['giao việc', 'việc', 'task', 'việc của tôi', 'việc tôi'],
  'giao-viec-chat': ['chat', 'nhắn tin'],
  'giao-viec-hop': ['họp', 'cuộc họp', 'lịch họp'],
  'giao-viec-zalo': ['zalo', 'qr', 'qr zalo', 'nối zalo', 'bot', 'gắn zalo'],
  'giao-viec-kpi': ['kpi team', 'chỉ tiêu', 'nhập chỉ tiêu', 'chỉ tiêu tháng'],
  'giao-viec-bao-cao': [
    'báo cáo zalo',
    'người nhận',
    'ai nhận',
    'ai nhận báo cáo',
    'giờ gửi',
    'ảnh sếp',
    'bot báo cáo',
    'cài đặt bot',
    'tên bot',
  ],
  config: [
    'cài đặt',
    'cấu hình',
    'pos',
    'thêm pos',
    'chia team',
    'sao lưu',
    'phân quyền',
    'tài khoản',
    'người dùng',
    'quyền xem',
    'nối pos',
    'đồng bộ',
    'đồng bộ pancake',
  ],
  audit: [
    'nhật ký',
    'ai đã làm',
    'ai đã sửa',
    'lịch sử thao tác',
    'ai xem gì',
    'ai xem',
  ],
  'raw-orders': [
    'đơn',
    'mã đơn',
    'tra mã đơn',
    'pancake',
    'đơn pancake',
    'đơn gốc',
  ],
  security: ['mật khẩu', 'đổi mật khẩu', '2 lớp', 'đăng nhập'],
  'thoi-quen-xem': ['thói quen xem', 'thói quen', 'sếp xem gì', 'lượt xem', 'trang hay xem', 'báo cáo chậm'],
  mentor: ['team của tôi', 'team tôi'],
  luong: [
    'hoa hồng',
    'thưởng',
    'bảng lương',
    'bậc',
    'lương theo dự án',
    'bậc hoa hồng',
    'cơ chế',
    'cơ chế lương',
    'thưởng doanh số',
  ],
  voucher: ['voucher', 'phiếu quà', 'quà tặng', 'đổi quà', 'phát voucher', 'quét voucher', 'kiểm mã voucher', 'mã voucher'],
  'ai-ask': ['hỏi ai', 'trợ lý', 'ai'],
  people: ['nhân sự', 'danh sách nhân viên'],
  person: ['hồ sơ nhân viên', 'thông tin nhân viên'],
  levels: ['cấp bậc', 'lộ trình', 'thăng cấp'],
  org: ['sơ đồ tổ chức', 'tổ chức', 'mục tiêu'],
  recruit: ['tuyển dụng', 'ứng viên'],
};

/** Viết tắt hay gõ → chữ đầy đủ (so sau khi bỏ dấu). */
const SHORT: Record<string, string> = {
  dt: 'doanh thu',
  ds: 'doanh so',
  tl: 'ti le',
  bc: 'bao cao',
  cp: 'chi phi',
  nv: 'nhan vien',
  kh: 'khach hang',
  sp: 'san pham',
  gv: 'giao viec',
  hh: 'hoa hong',
  ty: 'ti',
  vd: 'van don',
};
/** Chữ gõ thêm vào không mang nghĩa trang (bỏ khi còn chữ khác). */
const FILLER = new Set(['tim', 'xem', 'o', 'dau', 'cho', 'trang', 'cua']);
/** Chữ gõ đã bỏ dấu, nở viết tắt, bỏ chữ đệm. */
export function normalizeQuery(query: string): string {
  const words = foldVi(query)
    .split(' ')
    .filter(Boolean)
    .flatMap((w) => (SHORT[w] ?? w).split(' '));
  const kept = words.filter((w) => !FILLER.has(w));
  return (kept.length ? kept : words).join(' ');
}

export type FindHit = { kind: 'page'; route: PageRoute; score: number };

/** Điểm khớp: trùng tên > trùng từ hay gọi > tên bắt đầu bằng chữ gõ > đầu một từ > nằm giữa > chỉ khớp từ hay gọi / bộ phận. 0 là không khớp. */
export function scoreText(
  query: string,
  label: string,
  extra: string[] = [],
): number {
  const q = foldVi(query);
  if (!q) return 0;
  const l = foldVi(label),
    ex = extra.map(foldVi),
    words = q.split(' ');
  if (l === q) return 100;
  if (ex.includes(q)) return 95;
  if (l.startsWith(q)) return 98 - Math.min(l.length - q.length, 40) / 2;
  if ((' ' + l).includes(' ' + q)) return 80;
  if (l.includes(q)) return 60;
  if (ex.some((e) => e.startsWith(q))) return 55;
  const hay = ' ' + [l, ...ex].join(' | ').replace(/[^a-z0-9|]+/g, ' ') + ' ';
  if (words.every((w) => hay.includes(' ' + w)))
    return 30 + Math.min(words.length, 5);
  return 0;
}

/** Trang chính của nhóm (Tổng quan, hoặc trang lẻ) đứng trước trang con khi cùng điểm. */
const isMain = (r: PageRoute) =>
  r.trail.length === 1 || foldVi(r.trail.at(-1)!) === 'tong quan';

/** Trang khớp chữ gõ, chỉ trang người đó được xem; mỗi trang một dòng (trang có ở nhiều bộ phận: giữ chỗ khớp nhất). */
export function findPages(
  query: string,
  can: (view: string) => boolean,
  limit = 8,
): FindHit[] {
  const q = normalizeQuery(query);
  const best = new Map<string, FindHit>();
  if (!q) return [];
  for (const r of ROUTES) {
    if (!can(r.view)) continue;
    const full = FULL_LABEL.get(r.view),
      extra = [...r.trail.slice(0, -1), ...(PAGE_WORDS[r.view] ?? [])],
      score = Math.max(
        scoreText(q, r.trail.at(-1)!, full ? [...extra, full] : extra),
        full ? scoreText(q, full, extra) : 0,
      );
    if (!score) continue;
    const old = best.get(r.view);
    if (!old || score > old.score)
      best.set(r.view, { kind: 'page', route: r, score });
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(isMain(b.route)) - Number(isMain(a.route)) ||
        a.route.path.localeCompare(b.route.path),
    )
    .slice(0, limit);
}

/** Lọc danh sách có tên (nhân viên, việc...) theo chữ gõ, giữ tối đa limit dòng. */
export function findNamed<T>(
  query: string,
  rows: T[],
  text: (r: T) => string,
  limit = 8,
): T[] {
  return rows
    .map((r) => ({ r, s: scoreText(query, text(r)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.r);
}

/** "V12", "việc 12" → 12; "H3", "họp 3" → số họp. */
export function taskNo(
  query: string,
): { kind: 'task' | 'meeting'; no: number } | null {
  const m = /^(v|viec|h|hop)\s*(\d{1,6})$/.exec(foldVi(query));
  return m
    ? { kind: m[1].startsWith('h') ? 'meeting' : 'task', no: Number(m[2]) }
    : null;
}

/** Chữ gõ trông như số điện thoại hay mã đơn (toàn số, ≥ 4 chữ số). */
export const looksNumeric = (q: string) => /^\+?\d[\d .-]{3,}$/.test(q.trim());

/** "Mở gần đây": tối đa 5 trang, mới nhất trước, không trùng. */
export function pushRecent(list: string[], path: string, max = 5): string[] {
  return [path, ...list.filter((p) => p !== path)].slice(0, max);
}

export type BlockHit = { kind: 'block'; block: PageBlock; route: PageRoute; score: number };

/** Khối khớp dưới mức này chỉ hiện khi không có trang nào khớp (tránh "doanh thu" kéo ra cả chục khối). */
const BLOCK_MIN = 40;

/** Khối trong trang khớp chữ gõ (Ctrl K đợt 2): chỉ khối ở trang người đó được xem. Điểm thấp hơn trang cùng tên nửa điểm. */
export function findBlocks(
  query: string,
  can: (view: string) => boolean,
  limit = 6,
): BlockHit[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const out: BlockHit[] = [];
  for (const block of PAGE_BLOCKS) {
    if (!can(block.view)) continue;
    const route = ROUTES.find((r) => r.view === block.view);
    if (!route) continue;
    const page = FULL_LABEL.get(block.view) ?? route.trail.at(-1)!;
    const score = Math.max(
      scoreText(q, block.label, block.words),
      scoreText(q, `${page} ${block.label}`),
    );
    if (score) out.push({ kind: 'block', block, route, score: score - 0.5 });
  }
  return out
    .sort((a, b) => b.score - a.score || a.route.path.localeCompare(b.route.path))
    .slice(0, limit);
}

/**
 * Kết quả trang và khối theo đúng thứ tự hiện trong ô: `lead` (khối đứng trên nhóm Trang), `pages`, rồi `blocks` (khối còn lại, dưới nhóm Trang).
 * Chỉ khối thắng trang đầu mới được đứng trên, tối đa 2, để trang đúng không bị đẩy khỏi 3 dòng đầu.
 */
export function findPagesAndBlocks(
  query: string,
  can: (view: string) => boolean,
): { pages: FindHit[]; lead: BlockHit[]; blocks: BlockHit[] } {
  const pages = findPages(query, can, 8),
    q = normalizeQuery(query);
  const all = findBlocks(query, can, 6);
  const found = pages.length ? all.filter((b) => b.score >= BLOCK_MIN) : all;
  const top = pages[0];
  if (!top) return { pages, lead: found, blocks: [] };
  // Khối đứng trên khi điểm cao hơn trang đầu, hoặc khi chữ gõ khớp mạnh tên khối (≥ 90) mà tên trang đầu khớp yếu hơn, tức trang chỉ
  // khớp nhờ từ hay gọi (gõ "sao lưu": trang Cài đặt có từ "sao lưu" nhưng người gõ muốn tới khối Sao lưu đêm). Trang trùng tên vẫn đứng trước.
  const full = FULL_LABEL.get(top.route.view),
    pageOwn = Math.max(scoreText(q, top.route.trail.at(-1)!), full ? scoreText(q, full) : 0);
  const wins = (b: BlockHit) => b.score > top.score || (b.score >= 90 && pageOwn < 90 && pageOwn < b.score);
  const lead: BlockHit[] = [];
  for (const b of found) {
    if (lead.length < 2 && wins(b)) lead.push(b);
    else break;
  }
  return { pages, lead, blocks: found.slice(lead.length) };
}
