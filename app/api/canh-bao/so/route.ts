import { env } from 'cloudflare:workers';
import { isOwner } from '@/lib/auth/access';
import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { docNguoiNhan } from '@/lib/canh-bao/kho';
import { CHI_SO_CB, CHI_SO_IDS } from '@/lib/canh-bao/luat';
import { soNguoi } from '@/lib/canh-bao/so';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';

// Số lúc này của từng người và các tài khoản có thể nhận: trang Cảnh báo tự lọc theo ngưỡng đang gõ (28/12/2026). ?chiSo&boPhan&pos=a,b
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden();
  const p = new URL(request.url).searchParams, chiSo = CHI_SO_IDS.find((c) => c === p.get('chiSo')), boPhan = chiSo && CHI_SO_CB[chiSo].boPhan.find((b) => b === p.get('boPhan'));
  const pos = (p.get('pos') ?? '').split(',').filter(Boolean);
  if (!chiSo || !boPhan || pos.some((x) => !POS.some((s) => s.id === x))) return Response.json({ error: 'Chỉ số, bộ phận hoặc POS không hợp lệ.' }, { status: 400 });
  const [ds, nhan] = await Promise.all([soNguoi(env.DB, chiSo, boPhan, pos, todayVn()), docNguoiNhan(env.DB)]);
  return Response.json({ ds, nhan, luc: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } });
}
