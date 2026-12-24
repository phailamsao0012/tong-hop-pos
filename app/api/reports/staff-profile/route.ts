import { env } from 'cloudflare:workers';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { isOwner } from '@/lib/auth/access';
import { DATE_RE, todayVn } from '@/lib/shared/report-time';
import { ngoaiPhamVi } from '@/lib/shared/seg-lens';
import { longOrNow } from '@/lib/ops/long-response';
import { profilePeople, staffProfile } from '@/lib/reports/staff-profile';
import { staffProfilePeriod } from '@/lib/reports/staff-profile-period';
import { profileLane } from '@/lib/reports/profile-lane';
import { buildProfileCache, periodFromCache, profileCacheOn, profileFromCache, readProfileCache, sharedBooksMemo } from '@/lib/reports/staff-profile-cache';

// Trang Hồ sơ nhân sự (lib/reports/staff-profile.ts): chỉ chủ hệ thống xem (anh Vũ 09/11/2026: "quyền xem mặc định chỉ tôi và anh Nghĩa").
// ?list=1 → danh sách người; ?id=… → hồ sơ một người.
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  // Hồ sơ một người, thứ hạng và sổ huy hiệu là số cả công ty, có lưu lại dùng chung: không theo bộ phận đang chọn ở thanh trên.
  return ngoaiPhamVi(() => hoSo(request, user.userId));
}

async function hoSo(request: Request, userId: string) {
  const params = new URL(request.url).searchParams;
  if (params.get('list') === '1') return Response.json({ people: await profilePeople(env.DB) }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  const id = (params.get('id') ?? '').trim().slice(0, 100);
  const pos = (params.get('pos') ?? '').split(',').map((p) => p.trim()).filter(Boolean).slice(0, 20);
  if (!id) return Response.json({ error: 'Thiếu mã nhân sự.' }, { status: 400 });
  const today = todayVn();
  // Bảng nhớ Hồ sơ (tính sẵn ban đêm, lib/reports/staff-profile-cache.ts): có thì trả ngay; trống / hỏng / tắt thì tính như cũ.
  const cacheOn = profileCacheOn(env);
  const cached = cacheOn ? await readProfileCache(env.DB, id) : null;
  // ?period=1&start=&end=: số của người này trong một kỳ (khối "Theo kỳ" đầu hồ sơ, gọi riêng để hồ sơ không chậm thêm).
  if (params.get('period') === '1') {
    const start = params.get('start') ?? '', end = params.get('end') ?? '';
    if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end)
      return Response.json({ error: 'Khoảng ngày không hợp lệ.' }, { status: 400 });
    const span = (Date.parse(end) - Date.parse(start)) / 86400000;
    if (cached) {
      const r = await periodFromCache(env.DB, cached, start, end, today, pos).catch((error: unknown) => { console.warn('hồ sơ tính sẵn: đọc kỳ lỗi', error instanceof Error ? error.message : error); return null; });
      if (r) return Response.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    if (span > 370) return Response.json({ error: 'Kỳ dài hơn 1 năm chỉ xem được khi đã có bản tính sẵn (tính ban đêm); chọn kỳ ngắn hơn hoặc đợi sáng mai.' }, { status: 400 });
    // Kỳ dài hơn 62 ngày: tính nền một lượt, nhớ 30 phút như báo cáo Marketing kỳ dài (lib/ops/long-job.ts).
    return longOrNow(request, userId, start, end, async () => ({ status: 200, body: await staffProfilePeriod(env.DB, id, start, end, today, pos) }));
  }
  // ?fresh=1: tính lại ngay và ghi đè bản tính sẵn của người này (trình duyệt gọi sau khi đã hiện bản tính sẵn; nút "Tính lại").
  if (cacheOn && params.get('fresh') === '1') {
    const built = await profileLane(`fresh|${id}`, () => buildProfileCache(env.DB, id, today)).catch((error: unknown) => { console.warn('hồ sơ tính sẵn: tính lại lỗi', error instanceof Error ? error.message : error); return null; });
    const fromBuilt = built ? profileFromCache(built, today, pos) : null;
    if (fromBuilt) return Response.json(fromBuilt, { headers: { 'Cache-Control': 'private, no-store' } });
  } else if (cached) {
    const fromCache = profileFromCache(cached, today, pos);
    if (fromCache) return Response.json(fromCache, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  // Tính trực tiếp: một lần mỗi lúc, cùng người cùng POS thì chờ chung (lib/reports/profile-lane.ts, plan việc tồn 04/12/2026).
  const live = await profileLane(`live|${id}|${pos.join(',')}`, async () => staffProfile(env.DB, id, today, pos, cacheOn ? await sharedBooksMemo(env.DB, today) : undefined));
  return Response.json(live, { headers: { 'Cache-Control': 'private, max-age=300' } });
}
