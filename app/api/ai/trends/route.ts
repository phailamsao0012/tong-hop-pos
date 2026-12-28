import { forbidden, getSessionUser, unauthorized } from '@/lib/auth/auth';
import { canView, isOwner } from '@/lib/auth/access';
import { currentTrendNotes, refreshTrendNotes } from '@/lib/ai/ai-trends';
import { POS } from '@/lib/shared/report-model';
import { heavyPost } from '@/lib/ops/lich-nang-post';

// Nhận xét xu hướng mỗi sáng theo bộ phận (lib/ai-trends.ts). Ai xem được Tổng quan POS thấy cả 4 bộ phận;
// người khác chỉ thấy bộ phận có trang mình được xem (Tổng quan Sale, Tổng quan CSKH, Marketing, Vận đơn).
const DEPT_VIEW = { sale: 'sale-overview', cskh: 'cskh-overview', mkt: 'marketing', vandon: 'van-don' } as const;

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  // Số là của cả công ty (6 POS): tài khoản chỉ được xem một phần POS thì không nhận.
  if (user.posIds && POS.some((p) => !user.posIds!.includes(p.id))) return Response.json({ notes: {}, charts: {}, changes: {}, scoped: true }, { headers: { 'Cache-Control': 'private, no-store' } });
  const s = await currentTrendNotes(new URL(request.url).origin);
  const all = canView(user, 'overview');
  const ok = ([d]: [string, unknown]) => all || canView(user, DEPT_VIEW[d as keyof typeof DEPT_VIEW]);
  const notes = s.notes ? Object.fromEntries(Object.entries(s.notes).filter(ok)) : undefined;
  const charts = Object.fromEntries(Object.entries(s.charts).filter(ok));
  const changes = s.changes ? Object.fromEntries(Object.entries(s.changes).filter(ok)) : undefined;
  return Response.json({ ...s, notes, charts, changes, error: isOwner(user) ? s.error : undefined }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!isOwner(user)) return forbidden('Chỉ chủ hệ thống viết lại nhận xét.');
  return heavyPost(request, 'trends', () => refreshTrendNotes());
}
