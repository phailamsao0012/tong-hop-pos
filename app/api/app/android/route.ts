import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { banDangPhat, traLoiBan } from '@/lib/shared/ban-android';

/** Bản Android mới nhất. App gửi ?maBan=<versionCode đang chạy> để biết có bản mới, có bắt buộc cập nhật không. */
export async function GET(request: Request) {
  if (!(await getSessionUser())) return unauthorized();
  const s = new URL(request.url).searchParams.get('maBan');
  if (s !== null && !/^\d{1,9}$/.test(s)) return Response.json({ error: 'Mã bản không hợp lệ.' }, { status: 400 });
  return Response.json(traLoiBan(await banDangPhat(env.APK), s === null ? null : Number(s)), { headers: { 'Cache-Control': 'private, no-store' } });
}
