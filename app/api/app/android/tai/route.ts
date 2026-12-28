import { env } from 'cloudflare:workers';
import { getSessionUser, unauthorized } from '@/lib/auth/auth';
import { audit } from '@/lib/ops/audit';
import { banDangPhat, DUONG_TAI } from '@/lib/shared/ban-android';

/** Tải tệp cài Android, chỉ người đã đăng nhập; mỗi lượt tải ghi nhật ký. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const b = await banDangPhat(env.APK), than = b && env.APK?.mo(b.tep);
  if (!b || !than) return Response.json({ error: 'Chưa có bản cài Android.' }, { status: 404 });
  await audit({ action: 'app.tai-android', userId: user.userId, email: user.email, name: user.displayName, target: DUONG_TAI, detail: `Tải app Android bản ${b.tenBan} (${b.maBan})`, status: 200, request });
  return new Response(than, { headers: { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': String(b.dungLuong), 'Content-Disposition': `attachment; filename="MEGATECH-${b.tenBan}.apk"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
