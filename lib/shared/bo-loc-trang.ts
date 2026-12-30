// Mỗi trang dùng bộ lọc chung nào (khung mới G2, anh Vũ ok 06/12/2026). Hàng "Đang xem" (app/dang-xem-bar.tsx) đọc bảng này:
// bộ lọc trang có dùng thì bấm được, trang không dùng thì mờ đi kèm câu "Trang này không lọc theo …", trang không dùng bộ lọc nào thì ẩn cả hàng.
// Bảng chỉ nói trang ĐANG dùng bộ lọc nào (đọc từ mã trang), không đổi cách tính hay câu hỏi gửi lên máy chủ. Có test: mọi trang trong ROUTES đều phải có dòng ở đây.

export const BO_LOC = ['ky', 'pos', 'bo-phan', 'van-phong', 'team', 'trang-thai', 'loc'] as const;
export type BoLoc = (typeof BO_LOC)[number];

export const BO_LOC_TEN: Record<BoLoc, string> = {
  ky: 'kỳ',
  pos: 'POS',
  'bo-phan': 'bộ phận',
  'van-phong': 'văn phòng',
  team: 'team',
  'trang-thai': 'trạng thái đơn',
  // Bộ lọc Bao gồm / Loại trừ giống Pancake (việc 3, plan 14 việc 09/12/2026): app/loc-filter.tsx.
  loc: 'bộ lọc bao gồm / loại trừ',
};

const K = 'ky', P = 'pos', B = 'bo-phan', V = 'van-phong', T = 'team', S = 'trang-thai', L = 'loc';

/** Trang → các bộ lọc chung trang đó dùng. [] = trang không lọc (Cài đặt, Giao việc, Nhân sự...). */
export const BO_LOC_TRANG: Record<string, readonly BoLoc[]> = {
  // Điều hành, POS
  center: [K, P, B, S],
  overview: [K, P, B, V, T, S],
  custom: [K, P, B, S],
  monthly: [P, B, S],
  compare: [K, P, B, S],
  products: [K, P, B],
  uncounted: [K, P, B],
  'raw-orders': [K, P, B, L],
  pipeline: [K, P, B],
  // Sale
  'sale-overview': [K, P, B, V, T, S, L],
  'sale-teams': [K, P, B, V, T, S],
  'sale-analytics': [K, P, B, S],
  'ly-do-chot': [K, P, B],
  'sale-quality': [K, P, B],
  returns: [K, P, B],
  shift: [P, B, S],
  'sale-kpi': [P, B, S],
  // CSKH
  'cskh-overview': [K, P, B, V, T, S, L],
  'cskh-teams': [K, P, B, V, T, S],
  'cskh-analytics': [K, P, B],
  origin: [K, P, B],
  calls: [K, P, B],
  care: [P, B],
  'cskh-kpi': [P, B, S],
  // Marketing, Vận đơn
  marketing: [K, P, B, V, T],
  'mkt-roas': [K, P, B],
  'van-don': [K, P, B, V, T, L],
  // Khách hàng
  customer360: [P, B],
  customers: [P, B],
  repurchase: [K, P, B],
  dormant: [P, B],
  batches: [K, P, B, S],
  // Người, lương
  growth: [P, B],
  'ho-so': [P, B],
  // Lương một tháng luôn tính trên mọi POS (28/12/2026).
  luong: [],
  // Voucher giấy đếm theo tờ, cả công ty: không theo kỳ, không theo POS.
  voucher: [],
  mentor: [P, S],
  // Không lọc chung: trang có bộ lọc riêng hoặc không có số theo kỳ.
  'giao-viec': [],
  'giao-viec-chat': [],
  'giao-viec-hop': [],
  'giao-viec-zalo': [],
  // KPI team đọc POS, bộ phận, văn phòng, team chung để tính tiến độ (app/giao-viec-kpi-view.tsx).
  'giao-viec-kpi': [P, B, V, T, S],
  'giao-viec-bao-cao': [],
  config: [],
  audit: [],
  'thoi-quen-xem': [],
  security: [],
  'ai-ask': [],
  dispatch: [],
  people: [],
  person: [],
  levels: [],
  org: [],
  recruit: [],
};

/** Bộ lọc chung của một trang; trang chưa có trong bảng coi như không lọc. */
export function boLocCua(view: string): readonly BoLoc[] {
  return BO_LOC_TRANG[view] ?? [];
}
