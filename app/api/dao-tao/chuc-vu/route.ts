import { env } from 'cloudflare:workers';
import { kiemChuKyYeuCau } from '@/lib/dao-tao/ky';
import { layDanhSachChucVu } from '@/lib/dao-tao/xac-minh';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const khoa = (env as unknown as { DAO_TAO_KEY?: string }).DAO_TAO_KEY;
  const auth = kiemChuKyYeuCau(request, khoa, '');
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: NO_STORE });
  }
  const kq = await layDanhSachChucVu(env.DB);
  return Response.json(kq, { status: 200, headers: NO_STORE });
}
