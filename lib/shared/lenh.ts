// Ô Tìm mọi thứ đợt 3 bước 7: nhóm "Lệnh" — việc làm ngay tại trang đang mở, không chuyển trang
// (đổi kỳ, chọn POS, chọn bộ phận, sáng / tối, trình chiếu, cách tính, tải lại, đồng bộ ngay, đăng xuất).
// Hàm thuần: chỉ chọn lệnh khớp chữ gõ; việc chạy lệnh nằm ở app/find-everything.tsx.
import { PRESETS } from '@/lib/shared/periods';
import { POS, posTenSo } from '@/lib/shared/report-model';
import { normalizeQuery, scoreText } from '@/lib/shared/tim-kiem';

export type Lenh = {
  id: string;
  label: string;
  words: string[];
  /** Cần Enter lần hai để chạy (xác nhận ngay trong ô, không dùng hộp thoại trình duyệt). */
  confirm?: string;
};
export type LenhCtx = {
  /** Chủ hệ thống: được chạy đồng bộ ngay. */
  owner: boolean;
  /** Được đổi bộ phận Tất cả / Sale / CSKH (tài khoản không khoá bộ phận, trang không phải trang riêng bộ phận). */
  teamFree: boolean;
  /** POS tài khoản được xem (null = mọi POS). */
  posIds: string[] | null;
};

const KY = ['today', 'yesterday', 'thisWeek', 'lastWeek', 'week', 'month', 'lastMonth', 'quarter', 'year'] as const;
const KY_WORDS = ['đổi kỳ', 'chọn kỳ', 'kỳ xem', 'khoảng ngày', 'đổi ngày'];

/** Mọi lệnh người này được dùng. */
export function allLenh(ctx: LenhCtx): Lenh[] {
  const out: Lenh[] = KY.map((k) => ({ id: `ky:${k}`, label: `Xem kỳ ${PRESETS[k]}`, words: [PRESETS[k], ...KY_WORDS] }));
  const pos = POS.filter((p) => !ctx.posIds || ctx.posIds.includes(p.id));
  if (pos.length > 1) {
    out.push({ id: 'pos:all', label: 'Chọn tất cả POS', words: ['tất cả pos', 'mọi pos', 'chọn pos', 'bỏ chọn pos'] });
    for (const p of pos) out.push({ id: `pos:${p.id}`, label: `Chỉ xem POS ${p.name}`, words: [...posTenSo(p), `pos ${p.name}`, 'chọn pos'] });
  }
  if (ctx.teamFree) {
    out.push(
      { id: 'team:all', label: 'Xem cả Sale và CSKH', words: ['tất cả bộ phận', 'chọn bộ phận', 'đổi bộ phận', 'sale và cskh'] },
      { id: 'team:sale', label: 'Chỉ xem bộ phận Sale', words: ['bộ phận sale', 'chọn bộ phận', 'đổi bộ phận', 'xem sale'] },
      { id: 'team:cskh', label: 'Chỉ xem bộ phận CSKH', words: ['bộ phận cskh', 'chọn bộ phận', 'đổi bộ phận', 'xem cskh'] },
    );
  }
  // Chữ chung chỉ gồm chữ không nghiêng về sáng hay tối, để "nền tối" ra đúng Giao diện tối.
  const theme = ['sáng tối', 'giao diện', 'đổi màu nền'];
  out.push(
    { id: 'theme:light', label: 'Giao diện sáng', words: ['sáng', 'nền sáng', 'chế độ sáng', 'light mode', ...theme] },
    { id: 'theme:dark', label: 'Giao diện tối', words: ['tối', 'nền tối', 'chế độ tối', 'dark mode', ...theme] },
    { id: 'theme:system', label: 'Giao diện theo máy', words: ['theo hệ thống', ...theme] },
    { id: 'present', label: 'Trình chiếu toàn màn hình', words: ['trình chiếu', 'toàn màn hình', 'chiếu lên tivi', 'present'] },
    { id: 'cach-tinh', label: 'Mở Cách tính (tỷ lệ chốt, hoàn, mua thành công)', words: ['cách tính', 'công thức', 'cách tính tỉ lệ'] },
    { id: 'reload', label: 'Tải lại trang này', words: ['tải lại', 'làm mới', 'refresh', 'f5'] },
  );
  if (ctx.owner)
    out.push({ id: 'sync', label: 'Đồng bộ tất cả POS ngay', words: ['đồng bộ ngay', 'chạy đồng bộ', 'kéo đơn ngay', 'cập nhật số ngay'], confirm: 'Nhấn Enter lần nữa để đồng bộ tất cả POS ngay' });
  out.push({ id: 'logout', label: 'Đăng xuất', words: ['đăng xuất', 'thoát', 'log out', 'logout'], confirm: 'Nhấn Enter lần nữa để đăng xuất' });
  return out;
}

export type LenhHit = { lenh: Lenh; score: number };
const LENH_MIN = 55;

/** Lệnh khớp chữ gõ, điểm cao trước (tối đa `limit`). Chữ một ký tự không ra lệnh. */
export function findLenh(query: string, ctx: LenhCtx, limit = 4): LenhHit[] {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  // Điểm bằng nhau thì giữ thứ tự danh sách (Hôm nay, Hôm qua, Tuần này… như thanh Kỳ).
  return allLenh(ctx)
    .map((lenh, i) => ({ lenh, score: scoreText(q, lenh.label, lenh.words), i }))
    .filter((h) => h.score >= LENH_MIN)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map(({ lenh, score }) => ({ lenh, score }));
}

/** Nhóm Lệnh đứng trên nhóm Trang khi lệnh khớp ít nhất ngang trang đầu (gõ "đăng xuất", "tháng trước"). */
export const lenhFirst = (hits: LenhHit[], topPageScore: number) => !!hits.length && hits[0].score >= topPageScore;
