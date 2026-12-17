import { env } from 'cloudflare:workers';
import { kiemChuKyYeuCau } from '@/lib/dao-tao/ky';
import { xacMinhNhanSu } from '@/lib/dao-tao/xac-minh';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const than = await request.text();
  const khoa = (env as unknown as { DAO_TAO_KEY?: string }).DAO_TAO_KEY;
  const auth = kiemChuKyYeuCau(request, khoa, than);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: NO_STORE });
  }
  let vao: unknown;
  try {
    vao = JSON.parse(than);
  } catch {
    return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400, headers: NO_STORE });
  }
  const kq = await xacMinhNhanSu(env.DB, vao);
  return Response.json(kq.body, { status: kq.status, headers: NO_STORE });
}
