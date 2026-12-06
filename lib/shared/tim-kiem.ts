// Ô Tìm mọi thứ (Ctrl K, anh Vũ 04/12/2026): gõ có dấu hay không dấu đều ra; tìm trang, lệnh, nhân viên, việc.
// Thuần logic, không React. Giao diện ở app/find-everything.tsx.
import { ROUTES, type PageRoute } from './duong-dan';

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

/** Từ hay gọi cho từng trang (anh nói thế nào thì gõ thế ấy vẫn ra). */
export const PAGE_WORDS: Record<string, string[]> = {
  luong: ['hoa hồng', 'thưởng', 'bảng lương', 'bậc'],
  'giao-viec-zalo': ['zalo', 'qr', 'nối zalo', 'bot'],
  'giao-viec-bao-cao': [
    'báo cáo zalo',
    'người nhận',
    'ai nhận',
    'giờ gửi',
    'ảnh sếp',
  ],
  'giao-viec-kpi': ['kpi team', 'chỉ tiêu'],
  'sale-kpi': ['chỉ tiêu sale', 'nhập kpi'],
  'cskh-kpi': ['chỉ tiêu cskh', 'nhập kpi'],
  'mkt-roas': ['chi phí quảng cáo', 'ads', 'roas', 'cpqc'],
  marketing: ['mkt', 'số new', 'marketer'],
  calls: ['gọi', 'cuộc gọi', 'note'],
  returns: ['hoàn', 'đơn hoàn'],
  'van-don': ['vận đơn', 'chuyển đi', 'giao hàng'],
  'ho-so': ['hồ sơ', 'kỷ lục', 'nhân viên'],
  security: ['mật khẩu', '2 lớp', 'đăng nhập'],
  audit: ['nhật ký', 'ai đã làm'],
  'thoi-quen-xem': ['thói quen', 'sếp xem gì', 'lượt xem', 'trang hay xem'],
  config: ['cài đặt', 'cấu hình', 'pos', 'chia team'],
  shift: ['chốt nóng', 'hôm nay', 'trong ngày'],
  customers: ['khách', 'số điện thoại', 'sđt'],
  'ai-ask': ['hỏi ai', 'trợ lý'],
  'raw-orders': ['đơn', 'mã đơn', 'pancake'],
};

export type FindHit = { kind: 'page'; route: PageRoute; score: number };

/** Điểm khớp: tên bắt đầu bằng chữ gõ > đầu một từ > nằm giữa > chỉ khớp từ hay gọi / bộ phận. 0 là không khớp. */
export function scoreText(
  query: string,
  label: string,
  extra: string[] = [],
): number {
  const q = foldVi(query);
  if (!q) return 0;
  const l = foldVi(label),
    words = q.split(' ');
  if (l.startsWith(q)) return 100 - Math.min(l.length - q.length, 40) / 4;
  if ((' ' + l).includes(' ' + q)) return 80;
  if (l.includes(q)) return 60;
  const hay = [l, ...extra.map(foldVi)].join(' | ');
  if (extra.some((e) => foldVi(e).startsWith(q))) return 50;
  if (words.every((w) => hay.includes(w))) return 30;
  return 0;
}

/** Trang khớp chữ gõ, chỉ trang người đó được xem; mỗi trang một dòng (trang có ở nhiều bộ phận: giữ chỗ khớp nhất). */
export function findPages(
  query: string,
  can: (view: string) => boolean,
  limit = 8,
): FindHit[] {
  const best = new Map<string, FindHit>();
  for (const r of ROUTES) {
    if (!can(r.view)) continue;
    const label = r.trail.at(-1)!,
      score = scoreText(query, label, [
        ...r.trail.slice(0, -1),
        ...(PAGE_WORDS[r.view] ?? []),
      ]);
    if (!score) continue;
    const key = r.view,
      old = best.get(key);
    if (!old || score > old.score)
      best.set(key, { kind: 'page', route: r, score });
  }
  return [...best.values()]
    .sort(
      (a, b) => b.score - a.score || a.route.path.localeCompare(b.route.path),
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
